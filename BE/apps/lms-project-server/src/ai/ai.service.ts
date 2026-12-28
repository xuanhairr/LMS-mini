import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface ChatMessage {
  role: "user" | "assistant" | "model";
  content: string;
}

export interface GeneratedQuizQuestion {
  question: string;
  options: string[];
  correctAnswer: number;
  explanation?: string;
}

export interface RubricCriterion {
  name: string;
  weight: number;
  description?: string;
}

export interface AiGradeResult {
  score: number;
  maxScore: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  criteriaScores?: Array<{
    name: string;
    weight: number;
    score: number;
    comment: string;
  }>;
}

@Injectable()
export class AiService {
  private readonly defaultModels = [
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.8-flash",
    "gemini-flash-latest",
  ];

  constructor(private readonly configService: ConfigService) {}

  private getApiKey(): string {
    const key =
      this.configService.get<string>("GEMINI_API_KEY") ||
      process.env.GEMINI_API_KEY ||
      "";
    if (!key.trim()) {
      throw new ServiceUnavailableException(
        "Chưa cấu hình GEMINI_API_KEY trên máy chủ."
      );
    }
    return key.trim();
  }

  private getCandidateModels(): string[] {
    const configured =
      this.configService.get<string>("GEMINI_MODEL") ||
      process.env.GEMINI_MODEL;
    if (configured?.trim()) {
      return [
        configured.trim(),
        ...this.defaultModels.filter((m) => m !== configured.trim()),
      ];
    }
    return this.defaultModels;
  }

  private async callGemini(
    contents: Array<{ role?: string; parts: Array<{ text: string }> }>,
    systemInstruction?: string,
    temperature = 0.7
  ): Promise<string> {
    const apiKey = this.getApiKey();
    const models = this.getCandidateModels();
    let lastError = "";

    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const body: Record<string, any> = {
        contents,
        generationConfig: {
          temperature,
        },
      };

      if (systemInstruction) {
        body.systemInstruction = {
          parts: [{ text: systemInstruction }],
        };
      }

      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        if (res.status === 404 || res.status === 503 || res.status === 429) {
          lastError = `Model ${model} HTTP ${res.status}`;
          continue;
        }

        const data: any = await res.json();
        if (!res.ok) {
          lastError = data?.error?.message || `HTTP ${res.status}`;
          throw new InternalServerErrorException(
            `Lỗi Gemini API: ${lastError}`
          );
        }

        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: any) => p.text || "")
            .join("")
            .trim() || "";

        if (!text) {
          throw new InternalServerErrorException(
            "Gemini API không trả về nội dung."
          );
        }
        return text;
      } catch (err: any) {
        if (
          err instanceof InternalServerErrorException ||
          err instanceof ServiceUnavailableException
        ) {
          throw err;
        }
        lastError = err?.message || "Unknown error";
      }
    }

    throw new InternalServerErrorException(
      `Không thể kết nối tới Gemini API (${lastError || "không rõ lỗi"}).`
    );
  }

  async chat(
    message: string,
    history: ChatMessage[] = [],
    context?: string
  ): Promise<string> {
    const systemInstruction = [
      "Bạn là trợ lý học tập AI của Học viện Katori Edu (hệ thống LMS).",
      "Hãy trả lời ngắn gọn, rõ ràng, thân thiện bằng tiếng Việt.",
      "Ưu tiên hỗ trợ giải đáp kiến thức học tập, hướng dẫn sử dụng LMS, ôn tập bài học.",
      context ? `Ngữ cảnh hiện tại: ${context}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const contents = [
      ...history.slice(-10).map((m) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.content }],
      })),
      { role: "user", parts: [{ text: message }] },
    ];

    return this.callGemini(contents, systemInstruction);
  }

  async summarizeLesson(
    title: string,
    content: string,
    question?: string
  ): Promise<string> {
    const systemInstruction =
      "Bạn là trợ giảng AI. Hãy tóm tắt hoặc giải đáp bài học bằng tiếng Việt, trình bày mạch lạc theo các ý chính dễ hiểu.";

    const prompt = question?.trim()
      ? `Bài học: "${title}"\nNội dung:\n${content}\n\nCâu hỏi của học viên: ${question}`
      : `Hãy tóm tắt ngắn gọn và nêu các ý chính cần nhớ của bài học sau:\nTiêu đề: "${title}"\nNội dung:\n${content}`;

    return this.callGemini(
      [{ role: "user", parts: [{ text: prompt }] }],
      systemInstruction
    );
  }

  async generateQuiz(
    topic: string,
    content: string,
    count = 5
  ): Promise<GeneratedQuizQuestion[]> {
    const safeCount = Math.min(Math.max(Number(count) || 5, 1), 15);
    const systemInstruction =
      "Bạn là chuyên gia ra đề trắc nghiệm. CHỈ trả về JSON array hợp lệ, không kèm markdown code block hay giải thích bên ngoài.";

    const prompt = `Hãy tạo ${safeCount} câu hỏi trắc nghiệm bằng tiếng Việt về chủ đề "${topic}" dựa trên nội dung sau:
${content || topic}

Yêu cầu định dạng JSON array:
[
  {
    "question": "Nội dung câu hỏi",
    "options": ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"],
    "correctAnswer": 0,
    "explanation": "Giải thích ngắn gọn"
  }
]
Trong đó correctAnswer là chỉ số (0, 1, 2 hoặc 3) của đáp án đúng trong mảng options.`;

    const raw = await this.callGemini(
      [{ role: "user", parts: [{ text: prompt }] }],
      systemInstruction
    );

    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    try {
      const parsed = JSON.parse(cleaned);
      if (!Array.isArray(parsed)) {
        throw new Error("Response is not an array");
      }
      return parsed.map((q: any) => ({
        question: String(q.question || ""),
        options: Array.isArray(q.options)
          ? q.options.slice(0, 4).map((o: any) => String(o))
          : [],
        correctAnswer:
          typeof q.correctAnswer === "number" &&
          q.correctAnswer >= 0 &&
          q.correctAnswer <= 3
            ? q.correctAnswer
            : 0,
        explanation: q.explanation ? String(q.explanation) : undefined,
      }));
    } catch {
      throw new InternalServerErrorException(
        "AI trả về định dạng JSON chưa hợp lệ, vui lòng thử lại."
      );
    }
  }

  async gradeEssay(
    question: string,
    studentAnswer: string,
    rubric?: string,
    maxScore = 10,
    criteria?: RubricCriterion[]
  ): Promise<AiGradeResult> {
    const safeMax = Math.min(Math.max(Number(maxScore) || 10, 1), 100);
    const validCriteria = Array.isArray(criteria)
      ? criteria
          .filter((c) => c?.name?.trim() && Number(c?.weight) > 0)
          .map((c) => ({
            name: c.name.trim(),
            weight: Number(c.weight),
            description: c.description?.trim() || "",
          }))
      : [];

    const criteriaBlock =
      validCriteria.length > 0
        ? `Bộ tiêu chí chấm điểm (Rubric):\n${validCriteria
            .map(
              (c, i) =>
                `${i + 1}. ${c.name} (${c.weight}%)${
                  c.description ? `: ${c.description}` : ""
                }`
            )
            .join("\n")}\nHãy chấm từng tiêu chí trên thang ${safeMax}, sau đó tính tổng điểm có trọng số.\n`
        : "";

    const systemInstruction =
      "Bạn là giảng viên chấm bài tự luận công tâm, nhất quán. CHỈ trả về JSON object hợp lệ, không kèm markdown code block hay văn bản bên ngoài.";

    const prompt = `Hãy chấm điểm câu trả lời tự luận của học viên bằng tiếng Việt.
Đề bài / Câu hỏi: ${question}
${criteriaBlock}${rubric ? `Đáp án tham khảo / ghi chú thêm: ${rubric}\n` : ""}Bài làm của học viên: ${studentAnswer}
Thang điểm tối đa: ${safeMax}

Trả về JSON object đúng định dạng:
{
  "score": 8.5,
  "feedback": "Nhận xét tổng quan ngắn gọn, rõ ràng",
  "strengths": ["Điểm mạnh 1", "Điểm mạnh 2"],
  "improvements": ["Điểm cần cải thiện 1", "Điểm cần cải thiện 2"],
  "criteriaScores": [
    {
      "name": "Tên tiêu chí",
      "weight": 50,
      "score": 8.5,
      "comment": "Nhận xét ngắn cho tiêu chí này"
    }
  ]
}`;

    const raw = await this.callGemini(
      [{ role: "user", parts: [{ text: prompt }] }],
      systemInstruction,
      0.2
    );

    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    try {
      const parsed = JSON.parse(cleaned);
      const rawScore = Number(parsed.score);
      const score = Number.isFinite(rawScore)
        ? Math.min(Math.max(Math.round(rawScore * 10) / 10, 0), safeMax)
        : 0;
      const criteriaScores = Array.isArray(parsed.criteriaScores)
        ? parsed.criteriaScores.map((c: any) => ({
            name: String(c.name || ""),
            weight: Number(c.weight) || 0,
            score: Number.isFinite(Number(c.score))
              ? Math.min(Math.max(Math.round(Number(c.score) * 10) / 10, 0), safeMax)
              : 0,
            comment: String(c.comment || ""),
          }))
        : undefined;

      return {
        score,
        maxScore: safeMax,
        feedback: String(parsed.feedback || ""),
        strengths: Array.isArray(parsed.strengths)
          ? parsed.strengths.map((s: any) => String(s))
          : [],
        improvements: Array.isArray(parsed.improvements)
          ? parsed.improvements.map((s: any) => String(s))
          : [],
        criteriaScores,
      };
    } catch {
      throw new InternalServerErrorException(
        "AI trả về định dạng JSON chấm điểm chưa hợp lệ, vui lòng thử lại."
      );
    }
  }
}
