import React, { useEffect, useRef, useState } from "react";
import {
  Button,
  Card,
  Drawer,
  Input,
  InputNumber,
  List,
  Space,
  Tabs,
  Tag,
  Typography,
  message,
} from "antd";
import {
  RobotOutlined,
  SendOutlined,
  ClearOutlined,
  CloseOutlined,
  FileTextOutlined,
  QuestionCircleOutlined,
  CheckCircleOutlined,
  PlusOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

interface ChatItem {
  role: "user" | "assistant";
  content: string;
}

interface QuizQuestionItem {
  question: string;
  options: string[];
  correctAnswer: number;
  explanation?: string;
}

interface RubricCriterion {
  name: string;
  weight: number;
  description?: string;
}

interface GradeResultItem {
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

const DEFAULT_CRITERIA: RubricCriterion[] = [
  { name: "Đúng kiến thức", weight: 50, description: "Trả lời đúng trọng tâm, chính xác" },
  { name: "Lập luận & đầy đủ ý", weight: 25, description: "Giải thích rõ ràng, có dẫn chứng" },
  { name: "Trình bày & thuật ngữ", weight: 15, description: "Mạch lạc, dùng đúng thuật ngữ" },
  { name: "Sáng tạo / mở rộng", weight: 10, description: "Ví dụ thực tế hoặc liên hệ tốt" },
];

const WELCOME_MESSAGE: ChatItem = {
  role: "assistant",
  content:
    "Xin chào! Tôi là trợ lý học tập AI của Học viện Katori Edu. Bạn cần tôi hỗ trợ giải đáp kiến thức, tóm tắt bài học hay ôn tập hôm nay?",
};

export const AiAssistantWidget: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const [open, setOpen] = useState(false);

  // Chat state
  const [input, setInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<ChatItem[]>([WELCOME_MESSAGE]);
  const endRef = useRef<HTMLDivElement>(null);

  // Summarize state
  const [sumTitle, setSumTitle] = useState("");
  const [sumContent, setSumContent] = useState("");
  const [sumQuestion, setSumQuestion] = useState("");
  const [sumResult, setSumResult] = useState("");
  const [sumLoading, setSumLoading] = useState(false);

  // Generate Quiz state
  const [quizTopic, setQuizTopic] = useState("");
  const [quizContent, setQuizContent] = useState("");
  const [quizCount, setQuizCount] = useState<number>(5);
  const [quizResult, setQuizResult] = useState<QuizQuestionItem[]>([]);
  const [quizLoading, setQuizLoading] = useState(false);

  // Grade Essay state
  const [gradeQuestion, setGradeQuestion] = useState("");
  const [gradeRubric, setGradeRubric] = useState("");
  const [gradeAnswer, setGradeAnswer] = useState("");
  const [gradeMaxScore, setGradeMaxScore] = useState<number>(10);
  const [gradeCriteria, setGradeCriteria] = useState<RubricCriterion[]>(DEFAULT_CRITERIA);
  const [gradeResult, setGradeResult] = useState<GradeResultItem | null>(null);
  const [gradeLoading, setGradeLoading] = useState(false);

  const totalWeight = gradeCriteria.reduce((sum, c) => sum + (Number(c.weight) || 0), 0);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatLoading, open]);

  if (!isAuthenticated || !user) return null;

  const isStaffOrTeacher = (user.roles || []).some((r: string) =>
    ["ADMIN", "HEAD_STAFF", "STAFF", "TEACHER"].includes(r)
  );

  const handleSend = async () => {
    const text = input.trim();
    if (!text || chatLoading) return;

    const nextMessages: ChatItem[] = [
      ...messages,
      { role: "user", content: text },
    ];
    setMessages(nextMessages);
    setInput("");
    setChatLoading(true);

    try {
      const res = await apiFetch<{ reply: string }>("/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          message: text,
          history: messages.filter((m) => m !== WELCOME_MESSAGE),
          context: `Người dùng: ${user.fullName || user.username}, vai trò: ${(
            user.roles || []
          ).join(", ")}`,
        }),
      });
      const reply =
        res?.data?.reply ||
        (res as any)?.reply ||
        res?.message ||
        "Xin lỗi, tôi chưa thể trả lời lúc này.";
      setMessages([...nextMessages, { role: "assistant", content: reply }]);
    } catch (err: any) {
      message.error(err?.message || "Không thể kết nối tới trợ lý AI.");
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          content: "Đã xảy ra lỗi khi gọi Gemini AI. Vui lòng thử lại sau.",
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSummarize = async () => {
    if (!sumContent.trim()) {
      message.warning("Vui lòng nhập nội dung bài học.");
      return;
    }
    setSumLoading(true);
    setSumResult("");
    try {
      const res = await apiFetch<{ result: string }>("/ai/summarize", {
        method: "POST",
        body: JSON.stringify({
          title: sumTitle.trim() || "Bài học",
          content: sumContent.trim(),
          question: sumQuestion.trim() || undefined,
        }),
      });
      setSumResult(res?.data?.result || (res as any)?.result || "");
    } catch (err: any) {
      message.error(err?.message || "Không thể tóm tắt bài học.");
    } finally {
      setSumLoading(false);
    }
  };

  const handleGenerateQuiz = async () => {
    if (!quizTopic.trim() && !quizContent.trim()) {
      message.warning("Vui lòng nhập chủ đề hoặc nội dung.");
      return;
    }
    setQuizLoading(true);
    setQuizResult([]);
    try {
      const res = await apiFetch<{ questions: QuizQuestionItem[] }>(
        "/ai/generate-quiz",
        {
          method: "POST",
          body: JSON.stringify({
            topic: quizTopic.trim() || "Bài học",
            content: quizContent.trim(),
            count: quizCount,
          }),
        }
      );
      const list =
        res?.data?.questions || (res as any)?.questions || [];
      setQuizResult(Array.isArray(list) ? list : []);
    } catch (err: any) {
      message.error(err?.message || "Không thể tạo câu hỏi trắc nghiệm.");
    } finally {
      setQuizLoading(false);
    }
  };

  const handleGradeEssay = async () => {
    if (!gradeQuestion.trim() || !gradeAnswer.trim()) {
      message.warning("Vui lòng nhập đầy đủ đề bài và bài làm.");
      return;
    }
    setGradeLoading(true);
    setGradeResult(null);
    try {
      const res = await apiFetch<{ result: GradeResultItem }>(
        "/ai/grade-essay",
        {
          method: "POST",
          body: JSON.stringify({
            question: gradeQuestion.trim(),
            rubric: gradeRubric.trim() || undefined,
            studentAnswer: gradeAnswer.trim(),
            maxScore: gradeMaxScore,
            criteria: gradeCriteria,
          }),
        }
      );
      setGradeResult(res?.data?.result || (res as any)?.result || null);
    } catch (err: any) {
      message.error(err?.message || "Không thể chấm điểm bằng AI.");
    } finally {
      setGradeLoading(false);
    }
  };

  const tabItems = [
    {
      key: "chat",
      label: "Chat",
      children: (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            height: "calc(100vh - 140px)",
          }}
        >
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 10,
              paddingRight: 4,
            }}
          >
            {messages.map((item, idx) => {
              const isUser = item.role === "user";
              return (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    justifyContent: isUser ? "flex-end" : "flex-start",
                  }}
                >
                  <div
                    style={{
                      maxWidth: "88%",
                      padding: "10px 14px",
                      borderRadius: 12,
                      whiteSpace: "pre-wrap",
                      lineHeight: 1.5,
                      fontSize: 14,
                      background: isUser ? "#1B5FA7" : "#F3F6FA",
                      color: isUser ? "#FFFFFF" : "#1F2937",
                    }}
                  >
                    {item.content}
                  </div>
                </div>
              );
            })}
            {chatLoading && (
              <div style={{ display: "flex", justifyContent: "flex-start" }}>
                <div
                  style={{
                    padding: "10px 14px",
                    borderRadius: 12,
                    background: "#F3F6FA",
                    color: "#6B7280",
                    fontSize: 14,
                  }}
                >
                  Đang suy nghĩ...
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
          <Space.Compact style={{ width: "100%", marginTop: 12 }}>
            <Input
              placeholder="Nhập câu hỏi của bạn..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPressEnter={handleSend}
              disabled={chatLoading}
            />
            <Button
              type="primary"
              icon={<SendOutlined />}
              loading={chatLoading}
              onClick={handleSend}
            />
          </Space.Compact>
        </div>
      ),
    },
    {
      key: "summarize",
      label: (
        <span>
          <FileTextOutlined /> Tóm tắt
        </span>
      ),
      children: (
        <Space direction="vertical" style={{ width: "100%" }} size={10}>
          <Input
            placeholder="Tiêu đề bài học (tùy chọn)"
            value={sumTitle}
            onChange={(e) => setSumTitle(e.target.value)}
          />
          <Input.TextArea
            rows={5}
            placeholder="Dán nội dung bài học cần tóm tắt..."
            value={sumContent}
            onChange={(e) => setSumContent(e.target.value)}
          />
          <Input
            placeholder="Câu hỏi cụ thể về bài học (tùy chọn)"
            value={sumQuestion}
            onChange={(e) => setSumQuestion(e.target.value)}
          />
          <Button
            type="primary"
            block
            loading={sumLoading}
            onClick={handleSummarize}
          >
            Tóm tắt / Giải đáp bằng AI
          </Button>
          {sumResult && (
            <Card size="small" title="Kết quả từ AI">
              <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
                {sumResult}
              </div>
            </Card>
          )}
        </Space>
      ),
    },
    ...(isStaffOrTeacher
      ? [
          {
            key: "quiz",
            label: (
              <span>
                <QuestionCircleOutlined /> Tạo Quiz
              </span>
            ),
            children: (
              <Space direction="vertical" style={{ width: "100%" }} size={10}>
                <Input
                  placeholder="Chủ đề bài học"
                  value={quizTopic}
                  onChange={(e) => setQuizTopic(e.target.value)}
                />
                <Input.TextArea
                  rows={4}
                  placeholder="Nội dung tham khảo (tùy chọn)"
                  value={quizContent}
                  onChange={(e) => setQuizContent(e.target.value)}
                />
                <Space>
                  <Typography.Text>Số câu hỏi:</Typography.Text>
                  <InputNumber
                    min={1}
                    max={15}
                    value={quizCount}
                    onChange={(v) => setQuizCount(Number(v) || 5)}
                  />
                </Space>
                <Button
                  type="primary"
                  block
                  loading={quizLoading}
                  onClick={handleGenerateQuiz}
                >
                  Tạo câu hỏi trắc nghiệm AI
                </Button>
                {quizResult.length > 0 && (
                  <List
                    size="small"
                    bordered
                    dataSource={quizResult}
                    renderItem={(q, i) => (
                      <List.Item>
                        <div style={{ width: "100%" }}>
                          <Typography.Text strong>
                            Câu {i + 1}: {q.question}
                          </Typography.Text>
                          <div style={{ marginTop: 6 }}>
                            {q.options.map((opt, idx) => (
                              <div key={idx} style={{ fontSize: 13 }}>
                                {idx === q.correctAnswer ? (
                                  <Tag color="success">
                                    {String.fromCharCode(65 + idx)}. {opt}
                                  </Tag>
                                ) : (
                                  <span>
                                    {String.fromCharCode(65 + idx)}. {opt}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                          {q.explanation && (
                            <Typography.Text
                              type="secondary"
                              style={{ fontSize: 12 }}
                            >
                              Giải thích: {q.explanation}
                            </Typography.Text>
                          )}
                        </div>
                      </List.Item>
                    )}
                  />
                )}
              </Space>
            ),
          },
          {
            key: "grade",
            label: (
              <span>
                <CheckCircleOutlined /> Chấm AI
              </span>
            ),
            children: (
              <Space direction="vertical" style={{ width: "100%" }} size={10}>
                <Input.TextArea
                  rows={2}
                  placeholder="Đề bài / Câu hỏi tự luận"
                  value={gradeQuestion}
                  onChange={(e) => setGradeQuestion(e.target.value)}
                />
                <Input.TextArea
                  rows={2}
                  placeholder="Đáp án tham khảo / ghi chú thêm (tùy chọn)"
                  value={gradeRubric}
                  onChange={(e) => setGradeRubric(e.target.value)}
                />
                <Card
                  size="small"
                  title={
                    <Space>
                      <span>Tiêu chí & Trọng số (Rubric)</span>
                      <Tag color={totalWeight === 100 ? "success" : "warning"}>
                        Tổng: {totalWeight}%
                      </Tag>
                    </Space>
                  }
                  extra={
                    <Button
                      size="small"
                      type="dashed"
                      icon={<PlusOutlined />}
                      onClick={() =>
                        setGradeCriteria([
                          ...gradeCriteria,
                          { name: "", weight: 0, description: "" },
                        ])
                      }
                    >
                      Thêm
                    </Button>
                  }
                >
                  <Space direction="vertical" style={{ width: "100%" }} size={6}>
                    {gradeCriteria.map((c, idx) => (
                      <div
                        key={idx}
                        style={{ display: "flex", gap: 6, alignItems: "center" }}
                      >
                        <Input
                          size="small"
                          placeholder="Tên tiêu chí"
                          value={c.name}
                          onChange={(e) => {
                            const next = [...gradeCriteria];
                            next[idx] = { ...c, name: e.target.value };
                            setGradeCriteria(next);
                          }}
                        />
                        <InputNumber
                          size="small"
                          min={0}
                          max={100}
                          addonAfter="%"
                          style={{ width: 92 }}
                          value={c.weight}
                          onChange={(v) => {
                            const next = [...gradeCriteria];
                            next[idx] = { ...c, weight: Number(v) || 0 };
                            setGradeCriteria(next);
                          }}
                        />
                        <Button
                          size="small"
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() =>
                            setGradeCriteria(
                              gradeCriteria.filter((_, i) => i !== idx)
                            )
                          }
                        />
                      </div>
                    ))}
                  </Space>
                </Card>
                <Input.TextArea
                  rows={4}
                  placeholder="Bài làm của học viên..."
                  value={gradeAnswer}
                  onChange={(e) => setGradeAnswer(e.target.value)}
                />
                <Space>
                  <Typography.Text>Thang điểm tối đa:</Typography.Text>
                  <InputNumber
                    min={1}
                    max={100}
                    value={gradeMaxScore}
                    onChange={(v) => setGradeMaxScore(Number(v) || 10)}
                  />
                </Space>
                <Button
                  type="primary"
                  block
                  loading={gradeLoading}
                  onClick={handleGradeEssay}
                >
                  Chấm điểm & Nhận xét bằng AI
                </Button>
                {gradeResult && (
                  <Card
                    size="small"
                    title={
                      <Space>
                        <span>Kết quả chấm AI</span>
                        <Tag color="blue">
                          {gradeResult.score} / {gradeResult.maxScore} điểm
                        </Tag>
                      </Space>
                    }
                  >
                    <Typography.Paragraph style={{ marginBottom: 8 }}>
                      <strong>Nhận xét:</strong> {gradeResult.feedback}
                    </Typography.Paragraph>
                    {gradeResult.criteriaScores &&
                      gradeResult.criteriaScores.length > 0 && (
                        <div style={{ marginBottom: 8 }}>
                          <Typography.Text strong>Điểm từng tiêu chí:</Typography.Text>
                          <div style={{ marginTop: 4 }}>
                            {gradeResult.criteriaScores.map((cs, i) => (
                              <div key={i} style={{ fontSize: 13, marginBottom: 4 }}>
                                <Tag color="processing">
                                  {cs.name} ({cs.weight}%): {cs.score}/{gradeResult.maxScore}
                                </Tag>
                                {cs.comment && (
                                  <span style={{ color: "#4B5563" }}>
                                    {cs.comment}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    {gradeResult.strengths?.length > 0 && (
                      <div style={{ marginBottom: 6 }}>
                        <Typography.Text strong style={{ color: "#16A34A" }}>
                          Điểm mạnh:
                        </Typography.Text>
                        <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                          {gradeResult.strengths.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {gradeResult.improvements?.length > 0 && (
                      <div>
                        <Typography.Text strong style={{ color: "#D97706" }}>
                          Cần cải thiện:
                        </Typography.Text>
                        <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                          {gradeResult.improvements.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </Card>
                )}
              </Space>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      {!open && (
        <Button
          type="primary"
          shape="circle"
          size="large"
          icon={<RobotOutlined style={{ fontSize: 22 }} />}
          onClick={() => setOpen(true)}
          aria-label="Mở trợ lý học tập AI"
          style={{
            position: "fixed",
            right: 24,
            bottom: 24,
            width: 56,
            height: 56,
            zIndex: 1000,
            boxShadow: "0 8px 24px rgba(27, 95, 167, 0.35)",
            background: "linear-gradient(135deg, #1B5FA7 0%, #2F80C8 100%)",
            border: "none",
          }}
        />
      )}

      <Drawer
        title={
          <Space>
            <RobotOutlined style={{ color: "#1B5FA7", fontSize: 18 }} />
            <Typography.Text strong>Trợ lý học tập AI</Typography.Text>
          </Space>
        }
        placement="right"
        width={460}
        open={open}
        onClose={() => setOpen(false)}
        closeIcon={<CloseOutlined />}
        extra={
          <Button
            type="text"
            size="small"
            icon={<ClearOutlined />}
            onClick={() => setMessages([WELCOME_MESSAGE])}
          >
            Xóa chat
          </Button>
        }
        styles={{
          body: {
            padding: "8px 16px 16px",
            height: "100%",
          },
        }}
      >
        <Tabs defaultActiveKey="chat" items={tabItems} />
      </Drawer>
    </>
  );
};

export default AiAssistantWidget;
