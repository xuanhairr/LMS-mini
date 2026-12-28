import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AiService, ChatMessage } from "./ai.service";
import { DefaultAuthGuard } from "../auth/defaultAuth.guard";

@Controller("ai")
@UseGuards(DefaultAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post("chat")
  async chat(
    @Body()
    body: {
      message: string;
      history?: ChatMessage[];
      context?: string;
    }
  ) {
    if (!body?.message?.trim()) {
      throw new BadRequestException("Vui lòng nhập nội dung câu hỏi.");
    }
    const reply = await this.aiService.chat(
      body.message.trim(),
      body.history || [],
      body.context
    );
    return { reply };
  }

  @Post("summarize")
  async summarize(
    @Body()
    body: {
      title?: string;
      content: string;
      question?: string;
    }
  ) {
    if (!body?.content?.trim()) {
      throw new BadRequestException("Thiếu nội dung bài học để tóm tắt.");
    }
    const result = await this.aiService.summarizeLesson(
      body.title?.trim() || "Bài học",
      body.content.trim(),
      body.question?.trim()
    );
    return { result };
  }

  @Post("generate-quiz")
  async generateQuiz(
    @Req() req: any,
    @Body()
    body: {
      topic: string;
      content?: string;
      count?: number;
    }
  ) {
    const roles: string[] = req?.user?.roles || [];
    const allowed = roles.some((r) =>
      ["ADMIN", "HEAD_STAFF", "STAFF", "TEACHER"].includes(r)
    );
    if (!allowed) {
      throw new ForbiddenException(
        "Chỉ Giảng viên hoặc Quản trị viên mới được tạo câu hỏi bằng AI."
      );
    }

    if (!body?.topic?.trim() && !body?.content?.trim()) {
      throw new BadRequestException(
        "Vui lòng nhập chủ đề hoặc nội dung bài học."
      );
    }

    const questions = await this.aiService.generateQuiz(
      body.topic?.trim() || "Bài học",
      body.content?.trim() || "",
      body.count || 5
    );
    return { questions };
  }

  @Post("grade-essay")
  async gradeEssay(
    @Req() req: any,
    @Body()
    body: {
      question: string;
      studentAnswer: string;
      rubric?: string;
      maxScore?: number;
      criteria?: Array<{ name: string; weight: number; description?: string }>;
    }
  ) {
    const roles: string[] = req?.user?.roles || [];
    const allowed = roles.some((r) =>
      ["ADMIN", "HEAD_STAFF", "STAFF", "TEACHER"].includes(r)
    );
    if (!allowed) {
      throw new ForbiddenException(
        "Chỉ Giảng viên hoặc Quản trị viên mới được sử dụng chấm điểm AI."
      );
    }

    if (!body?.question?.trim() || !body?.studentAnswer?.trim()) {
      throw new BadRequestException(
        "Vui lòng nhập đầy đủ đề bài và bài làm của học viên."
      );
    }

    const result = await this.aiService.gradeEssay(
      body.question.trim(),
      body.studentAnswer.trim(),
      body.rubric?.trim(),
      body.maxScore,
      body.criteria
    );
    return { result };
  }
}
