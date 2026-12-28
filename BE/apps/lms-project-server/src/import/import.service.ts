import { Injectable, NotFoundException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { PrismaService } from "../prisma/prisma.service";

export interface ImportRowResult {
  row: number;
  label: string;
  status: "success" | "skipped" | "error";
  message: string;
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_ROLES = new Set(["ADMIN", "HEAD_STAFF", "STAFF", "TEACHER", "STUDENT"]);

/**
 * Strip display suffix from Excel dropdown values:
 * "gv_tuan - ThS. Trần Minh Tuấn" -> "gv_tuan"
 * "CA6 - Ca 6 (17:30-19:30)" -> "CA6"
 */
function extractCodeOrId(val: any): string {
  const s = String(val ?? "").trim();
  if (!s) return "";
  const idx = s.indexOf(" - ");
  return idx > 0 ? s.slice(0, idx).trim() : s;
}

function mapClassStatus(raw: any, fallback = "gathering"): string {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return fallback;
  if (["đang tuyển sinh", "tuyển sinh", "gathering"].includes(s)) return "gathering";
  if (["đang diễn ra", "đang học", "active"].includes(s)) return "active";
  if (["đã kết thúc", "kết thúc", "hoàn thành", "finished"].includes(s)) return "finished";
  if (["đã hủy", "hủy", "cancelled", "canceled"].includes(s)) return "cancelled";
  return fallback;
}

function mapShiftActive(raw: any): boolean {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return true;
  if (["ngừng hoạt động", "ngung hoat dong", "tạm ngưng", "không", "false", "0", "no", "inactive"].includes(s)) {
    return false;
  }
  return true;
}

function mapLessonStatus(raw: any): string {
  const s = String(raw ?? "").trim().toLowerCase();
  if (!s) return "published";
  if (["đã xuất bản", "xuất bản", "mở", "published"].includes(s)) return "published";
  if (["bản nháp", "nháp", "draft"].includes(s)) return "draft";
  if (["lưu trữ", "ẩn", "archived"].includes(s)) return "archived";
  return "published";
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function parseDateValue(val: any): Date | null {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  if (typeof val === "number") {
    // Excel serial date
    const ms = Math.round((val - 25569) * 86400 * 1000);
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : d;
  }
  const s = String(val).trim();
  if (!s) return null;
  // Support DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    const d = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function parseDays(val: any): number[] {
  if (!val) return [];
  const raw = String(val)
    .split(/[,\s;]+/)
    .map((x) => Number(x.replace(/[^0-9]/g, "")))
    .filter((n) => n >= 2 && n <= 8);
  return Array.from(new Set(raw)).sort((a, b) => a - b);
}

@Injectable()
export class ImportService {
  constructor(private readonly prisma: PrismaService) {}

  async importShifts(rows: any[]) {
    const results: ImportRowResult[] = [];
    let success = 0;
    let error = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const rowNum = i + 2; // Excel row (header = row 1)
      const code = String(r.code || "").trim().toUpperCase();
      const name = String(r.name || "").trim();
      const startTime = String(r.startTime || "").trim();
      const endTime = String(r.endTime || "").trim();
      const isActive = mapShiftActive(r.isActive);

      if (!code || !name || !startTime || !endTime) {
        error++;
        results.push({
          row: rowNum,
          label: code || name || `Dòng ${rowNum}`,
          status: "error",
          message: "Thiếu mã ca, tên ca, giờ bắt đầu hoặc giờ kết thúc.",
        });
        continue;
      }

      if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
        error++;
        results.push({
          row: rowNum,
          label: code,
          status: "error",
          message: "Định dạng giờ phải là HH:mm (ví dụ: 08:30).",
        });
        continue;
      }

      if (toMinutes(endTime) <= toMinutes(startTime)) {
        error++;
        results.push({
          row: rowNum,
          label: code,
          status: "error",
          message: `Giờ kết thúc (${endTime}) phải lớn hơn giờ bắt đầu (${startTime}).`,
        });
        continue;
      }

      try {
        await this.prisma.shift.upsert({
          where: { code },
          update: { name, startTime, endTime, isActive },
          create: { code, name, startTime, endTime, isActive },
        });
        success++;
        results.push({
          row: rowNum,
          label: code,
          status: "success",
          message: `Đã lưu ca học "${name}" (${startTime} - ${endTime}).`,
        });
      } catch (e: any) {
        error++;
        results.push({
          row: rowNum,
          label: code,
          status: "error",
          message: e?.message || "Lỗi khi lưu ca học.",
        });
      }
    }

    return {
      summary: { total: rows.length, success, skipped: 0, error },
      results,
    };
  }

  private async resolveCourse(courseTitle: string) {
    if (!courseTitle) return null;
    const all = await this.prisma.course.findMany({
      select: { id: true, title: true },
    });
    const lower = courseTitle.toLowerCase();
    return all.find((c) => (c.title || "").trim().toLowerCase() === lower) || null;
  }

  private async resolveTeacher(identifier: string) {
    if (!identifier) return null;
    const lower = identifier.toLowerCase();
    const teachers = await this.prisma.user.findMany({
      where: { roles: { has: "TEACHER" } },
      select: { id: true, username: true, email: true, fullName: true },
    });
    return (
      teachers.find(
        (t) =>
          (t.username || "").toLowerCase() === lower ||
          (t.email || "").toLowerCase() === lower
      ) || null
    );
  }

  private async resolveShift(shiftCode: string) {
    if (!shiftCode) return null;
    return this.prisma.shift.findUnique({
      where: { code: shiftCode.trim().toUpperCase() },
    });
  }

  async importClasses(rows: any[], managerId?: string) {
    const results: ImportRowResult[] = [];
    let success = 0;
    let skipped = 0;
    let error = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const rowNum = i + 2;
      const title = String(r.title || "").trim();
      const courseTitle = String(r.courseTitle || "").trim();
      const teacherIdentifier = extractCodeOrId(r.teacherIdentifier);
      const startDate = parseDateValue(r.startDate);
      const endDate = parseDateValue(r.endDate);
      const shiftCode = extractCodeOrId(r.shiftCode).toUpperCase();
      const dayOfWeek = parseDays(r.dayOfWeek);
      const sessionCount = Number(r.sessionCount) > 0 ? Number(r.sessionCount) : 12;
      const status = mapClassStatus(r.status, "gathering");

      if (!title || !courseTitle || !teacherIdentifier) {
        error++;
        results.push({
          row: rowNum,
          label: title || `Dòng ${rowNum}`,
          status: "error",
          message: "Thiếu Tên lớp, Tên khóa học hoặc Username/Email giảng viên.",
        });
        continue;
      }

      if (!startDate || !endDate || endDate < startDate) {
        error++;
        results.push({
          row: rowNum,
          label: title,
          status: "error",
          message: "Ngày bắt đầu/kết thúc không hợp lệ hoặc ngày kết thúc nhỏ hơn ngày bắt đầu.",
        });
        continue;
      }

      const existing = await this.prisma.class.findFirst({ where: { title } });
      if (existing) {
        skipped++;
        results.push({
          row: rowNum,
          label: title,
          status: "skipped",
          message: `Lớp "${title}" đã tồn tại — bỏ qua.`,
        });
        continue;
      }

      const course = await this.resolveCourse(courseTitle);
      if (!course) {
        error++;
        results.push({
          row: rowNum,
          label: title,
          status: "error",
          message: `Không tìm thấy khóa học "${courseTitle}".`,
        });
        continue;
      }

      const teacher = await this.resolveTeacher(teacherIdentifier);
      if (!teacher) {
        error++;
        results.push({
          row: rowNum,
          label: title,
          status: "error",
          message: `Không tìm thấy giảng viên "${teacherIdentifier}".`,
        });
        continue;
      }

      const shift = shiftCode ? await this.resolveShift(shiftCode) : null;
      if (shiftCode && !shift) {
        error++;
        results.push({
          row: rowNum,
          label: title,
          status: "error",
          message: `Không tìm thấy mã ca học "${shiftCode}".`,
        });
        continue;
      }

      try {
        const cls = await this.prisma.class.create({
          data: {
            title,
            courseId: course.id,
            teacherId: teacher.id,
            managerId: managerId || undefined,
            startDate,
            endDate,
            sessionCount,
            status,
          },
        });

        if (shift || dayOfWeek.length > 0) {
          await this.prisma.classSchedule.create({
            data: {
              classId: cls.id,
              dayOfWeek: dayOfWeek.length > 0 ? dayOfWeek : [2, 4],
              shift: shift?.code || undefined,
              startTime: shift?.startTime || undefined,
              endTime: shift?.endTime || undefined,
            },
          });
        }

        success++;
        results.push({
          row: rowNum,
          label: title,
          status: "success",
          message: `Đã tạo lớp "${title}" (${course.title}, GV: ${teacher.fullName || teacher.username}).`,
        });
      } catch (e: any) {
        error++;
        results.push({
          row: rowNum,
          label: title,
          status: "error",
          message: e?.message || "Lỗi khi tạo lớp học.",
        });
      }
    }

    return {
      summary: { total: rows.length, success, skipped, error },
      results,
    };
  }

  async importClassesWithStudents(rows: any[], managerId?: string) {
    const results: ImportRowResult[] = [];
    let success = 0;
    let skipped = 0;
    let error = 0;

    // Cache students for fast lookup
    const allStudents = await this.prisma.user.findMany({
      where: { roles: { has: "STUDENT" } },
      select: { id: true, username: true, email: true, fullName: true },
    });

    const classCache = new Map<string, any>();

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const rowNum = i + 2;
      const classTitle = String(r.classTitle || "").trim();
      const studentIdentifier = extractCodeOrId(r.studentIdentifier);

      if (!classTitle) {
        error++;
        results.push({
          row: rowNum,
          label: `Dòng ${rowNum}`,
          status: "error",
          message: "Thiếu Tên lớp.",
        });
        continue;
      }

      // Ensure class exists (or create from row metadata)
      let cls = classCache.get(classTitle.toLowerCase());
      if (!cls) {
        cls = await this.prisma.class.findFirst({ where: { title: classTitle } });
        if (!cls) {
          const courseTitle = String(r.courseTitle || "").trim();
          const teacherIdentifier = extractCodeOrId(r.teacherIdentifier);
          const startDate = parseDateValue(r.startDate);
          const endDate = parseDateValue(r.endDate);
          const shiftCode = extractCodeOrId(r.shiftCode).toUpperCase();
          const dayOfWeek = parseDays(r.dayOfWeek);
          const status = mapClassStatus(r.status, "active");

          const course = await this.resolveCourse(courseTitle);
          const teacher = await this.resolveTeacher(teacherIdentifier);
          const shift = shiftCode ? await this.resolveShift(shiftCode) : null;

          if (!course || !teacher || !startDate || !endDate || endDate < startDate) {
            error++;
            results.push({
              row: rowNum,
              label: `${classTitle} / ${studentIdentifier || "-"}`,
              status: "error",
              message: !course
                ? `Lớp "${classTitle}" chưa có & không tìm thấy khóa học "${courseTitle}".`
                : !teacher
                ? `Lớp "${classTitle}" chưa có & không tìm thấy giảng viên "${teacherIdentifier}".`
                : "Lớp chưa có & ngày bắt đầu/kết thúc không hợp lệ.",
            });
            continue;
          }

          cls = await this.prisma.class.create({
            data: {
              title: classTitle,
              courseId: course.id,
              teacherId: teacher.id,
              managerId: managerId || undefined,
              startDate,
              endDate,
              sessionCount: Number(r.sessionCount) > 0 ? Number(r.sessionCount) : 12,
              status,
            },
          });

          if (shift || dayOfWeek.length > 0) {
            await this.prisma.classSchedule.create({
              data: {
                classId: cls.id,
                dayOfWeek: dayOfWeek.length > 0 ? dayOfWeek : [2, 4],
                shift: shift?.code || undefined,
                startTime: shift?.startTime || undefined,
                endTime: shift?.endTime || undefined,
              },
            });
          }
        }
        classCache.set(classTitle.toLowerCase(), cls);
      }

      if (!studentIdentifier) {
        success++;
        results.push({
          row: rowNum,
          label: classTitle,
          status: "success",
          message: `Lớp "${classTitle}" đã sẵn sàng (không có mã học viên ở dòng này).`,
        });
        continue;
      }

      const lowerStu = studentIdentifier.toLowerCase();
      const student = allStudents.find(
        (s) =>
          (s.username || "").toLowerCase() === lowerStu ||
          (s.email || "").toLowerCase() === lowerStu
      );
      if (!student) {
        error++;
        results.push({
          row: rowNum,
          label: `${classTitle} / ${studentIdentifier}`,
          status: "error",
          message: `Không tìm thấy học viên "${studentIdentifier}" (hoặc không có vai trò STUDENT).`,
        });
        continue;
      }

      const existsEnroll = await this.prisma.enrollment.findUnique({
        where: {
          studentId_classId: { studentId: student.id, classId: cls.id },
        },
      });
      if (existsEnroll) {
        skipped++;
        results.push({
          row: rowNum,
          label: `${classTitle} / ${studentIdentifier}`,
          status: "skipped",
          message: `Học viên "${student.fullName || student.username}" đã có trong lớp "${classTitle}".`,
        });
        continue;
      }

      await this.prisma.enrollment.create({
        data: {
          studentId: student.id,
          classId: cls.id,
          courseId: cls.courseId || undefined,
          status: "active",
        },
      });

      success++;
      results.push({
        row: rowNum,
        label: `${classTitle} / ${studentIdentifier}`,
        status: "success",
        message: `Đã ghi danh "${student.fullName || student.username}" vào lớp "${classTitle}".`,
      });
    }

    return {
      summary: { total: rows.length, success, skipped, error },
      results,
    };
  }

  // ── 4. Import Người dùng (Giảng viên / Học viên / Giáo vụ) ──────────────────
  async importUsers(rows: any[], actorRoles: string[], creatorId?: string) {
    const results: ImportRowResult[] = [];
    let success = 0;
    let skipped = 0;
    let error = 0;

    const isAdmin = actorRoles.includes("ADMIN");
    const isHeadStaff = actorRoles.includes("HEAD_STAFF");
    const seenUsernames = new Set<string>();
    const seenEmails = new Set<string>();

    const allDepts = await this.prisma.department.findMany({
      select: { id: true, code: true },
    });
    const deptMap = new Map(allDepts.map((d) => [d.code.toUpperCase(), d.id]));

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const rowNum = i + 2;
      const username = String(r.username || "").trim();
      const email = String(r.email || "").trim().toLowerCase();
      const fullName = String(r.fullName || "").trim();
      const phoneNumber = String(r.phoneNumber || "").trim() || undefined;
      const role = String(r.role || "STUDENT").trim().toUpperCase();
      const rawPassword = String(r.password || "").trim() || "123456";
      const deptCode = extractCodeOrId(r.departmentCode).toUpperCase();

      if (!username || !email || !fullName) {
        error++;
        results.push({
          row: rowNum,
          label: username || email || `Dòng ${rowNum}`,
          status: "error",
          message: "Thiếu Username, Email hoặc Họ tên.",
        });
        continue;
      }

      if (!EMAIL_RE.test(email)) {
        error++;
        results.push({
          row: rowNum,
          label: username,
          status: "error",
          message: `Email "${email}" không đúng định dạng.`,
        });
        continue;
      }

      if (!VALID_ROLES.has(role)) {
        error++;
        results.push({
          row: rowNum,
          label: username,
          status: "error",
          message: `Vai trò "${role}" không hợp lệ (hỗ trợ: ADMIN, HEAD_STAFF, STAFF, TEACHER, STUDENT).`,
        });
        continue;
      }

      if (!isAdmin && (role === "ADMIN" || role === "HEAD_STAFF")) {
        error++;
        results.push({
          row: rowNum,
          label: username,
          status: "error",
          message: `Không đủ quyền tạo tài khoản vai trò "${role}".`,
        });
        continue;
      }

      if (!isAdmin && !isHeadStaff && role !== "STUDENT") {
        error++;
        results.push({
          row: rowNum,
          label: username,
          status: "error",
          message: `Giáo vụ chỉ được phép import tài khoản vai trò STUDENT.`,
        });
        continue;
      }

      const lowerUser = username.toLowerCase();
      if (seenUsernames.has(lowerUser) || seenEmails.has(email)) {
        error++;
        results.push({
          row: rowNum,
          label: username,
          status: "error",
          message: "Trùng Username hoặc Email ngay trong file Excel.",
        });
        continue;
      }

      const existing = await this.prisma.user.findFirst({
        where: { OR: [{ username }, { email }] },
        select: { id: true, username: true, email: true },
      });
      if (existing) {
        skipped++;
        results.push({
          row: rowNum,
          label: username,
          status: "skipped",
          message: `Tài khoản đã tồn tại (username: ${existing.username}, email: ${existing.email}) — bỏ qua.`,
        });
        seenUsernames.add(lowerUser);
        seenEmails.add(email);
        continue;
      }

      let departmentId: string | undefined;
      if (deptCode) {
        departmentId = deptMap.get(deptCode);
        if (!departmentId) {
          error++;
          results.push({
            row: rowNum,
            label: username,
            status: "error",
            message: `Không tìm thấy mã bộ môn "${deptCode}".`,
          });
          continue;
        }
      }

      try {
        const hashedPassword = await bcrypt.hash(rawPassword, 10);
        await this.prisma.user.create({
          data: {
            username,
            email,
            fullName,
            phoneNumber,
            password: hashedPassword,
            roles: [role],
            status: "active",
            isEmailVerified: true,
            forcePasswordChange: true,
            departmentId,
            creatorId: creatorId || undefined,
          },
        });
        seenUsernames.add(lowerUser);
        seenEmails.add(email);
        success++;
        results.push({
          row: rowNum,
          label: username,
          status: "success",
          message: `Đã tạo tài khoản "${fullName}" (${role}, MK mặc định: ${rawPassword === "123456" ? "123456" : "tùy chỉnh"}, bắt đổi MK lần đầu).`,
        });
      } catch (e: any) {
        error++;
        results.push({
          row: rowNum,
          label: username,
          status: "error",
          message: e?.message || "Lỗi khi tạo tài khoản.",
        });
      }
    }

    return {
      summary: { total: rows.length, success, skipped, error },
      results,
    };
  }

  // ── 5. Import Điểm thi cuối khóa (ExamScore) ────────────────────────────────
  async importExamScores(classId: string, rows: any[]) {
    const cls = await this.prisma.class.findUnique({
      where: { id: classId },
      select: { id: true, title: true },
    });
    if (!cls) {
      throw new NotFoundException("Không tìm thấy lớp học.");
    }

    const enrollments = await this.prisma.enrollment.findMany({
      where: { classId },
      include: {
        student: { select: { id: true, username: true, email: true, fullName: true } },
      },
    });

    const results: ImportRowResult[] = [];
    let success = 0;
    let error = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const rowNum = i + 2;
      const studentIdentifier = extractCodeOrId(r.studentIdentifier);
      const rawScore = String(r.score ?? "").trim().replace(",", ".");
      const score = Number(rawScore);
      const note = String(r.note || "").trim() || undefined;

      if (!studentIdentifier || rawScore === "") {
        error++;
        results.push({
          row: rowNum,
          label: studentIdentifier || `Dòng ${rowNum}`,
          status: "error",
          message: "Thiếu Username/Email học viên hoặc Điểm thi.",
        });
        continue;
      }

      if (!Number.isFinite(score) || score < 0 || score > 10) {
        error++;
        results.push({
          row: rowNum,
          label: studentIdentifier,
          status: "error",
          message: `Điểm thi "${rawScore}" không hợp lệ (phải từ 0 đến 10).`,
        });
        continue;
      }

      const lower = studentIdentifier.toLowerCase();
      const matched = enrollments.find(
        (en) =>
          (en.student?.username || "").toLowerCase() === lower ||
          (en.student?.email || "").toLowerCase() === lower
      );

      if (!matched?.student) {
        error++;
        results.push({
          row: rowNum,
          label: studentIdentifier,
          status: "error",
          message: `Học viên "${studentIdentifier}" không thuộc lớp "${cls.title || classId}".`,
        });
        continue;
      }

      const rounded = Math.round(score * 100) / 100;
      await this.prisma.examScore.upsert({
        where: {
          classId_studentId: { classId, studentId: matched.student.id },
        },
        update: { score: rounded, note },
        create: {
          classId,
          studentId: matched.student.id,
          score: rounded,
          note,
        },
      });
      success++;
      results.push({
        row: rowNum,
        label: studentIdentifier,
        status: "success",
        message: `Đã lưu điểm thi ${rounded} cho "${matched.student.fullName || matched.student.username}".`,
      });
    }

    return {
      summary: { total: rows.length, success, skipped: 0, error },
      results,
    };
  }

  // ── 6. Import Bài học / Lịch giảng dạy (Syllabus) ───────────────────────────
  async importLessons(courseId: string, rows: any[]) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, title: true },
    });
    if (!course) {
      throw new NotFoundException("Không tìm thấy khóa học.");
    }

    const existingLessons = await this.prisma.lesson.findMany({
      where: { courseId },
      select: { id: true, title: true, order: true },
    });
    const existingTitles = new Set(
      existingLessons.map((l) => (l.title || "").trim().toLowerCase())
    );
    let nextOrder = existingLessons.reduce(
      (max, l) => Math.max(max, l.order || 0),
      0
    );

    const results: ImportRowResult[] = [];
    let success = 0;
    let skipped = 0;
    let error = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const rowNum = i + 2;
      const title = String(r.title || "").trim();
      const content = String(r.content || "").trim() || undefined;
      const duration = r.duration !== "" && r.duration !== undefined ? Number(r.duration) : 90;
      const sessionNum =
        r.sessionNumber !== "" && r.sessionNumber !== undefined
          ? Number(r.sessionNumber)
          : undefined;
      const orderNum =
        r.order !== "" && r.order !== undefined ? Number(r.order) : nextOrder + 1;
      const status = mapLessonStatus(r.status);

      if (!title) {
        error++;
        results.push({
          row: rowNum,
          label: `Dòng ${rowNum}`,
          status: "error",
          message: "Thiếu Tiêu đề bài học.",
        });
        continue;
      }

      if (!Number.isFinite(duration) || duration <= 0) {
        error++;
        results.push({
          row: rowNum,
          label: title,
          status: "error",
          message: `Thời lượng "${r.duration}" không hợp lệ (phải > 0 phút).`,
        });
        continue;
      }

      if (existingTitles.has(title.toLowerCase())) {
        skipped++;
        results.push({
          row: rowNum,
          label: title,
          status: "skipped",
          message: `Bài học "${title}" đã tồn tại trong khóa học — bỏ qua.`,
        });
        continue;
      }

      await this.prisma.lesson.create({
        data: {
          courseId,
          title,
          content,
          duration,
          sessionNumber:
            sessionNum && Number.isFinite(sessionNum) && sessionNum > 0
              ? Math.floor(sessionNum)
              : undefined,
          order:
            Number.isFinite(orderNum) && orderNum > 0
              ? Math.floor(orderNum)
              : ++nextOrder,
          status,
        },
      });
      nextOrder = Math.max(nextOrder, Math.floor(orderNum || 0));
      existingTitles.add(title.toLowerCase());
      success++;
      results.push({
        row: rowNum,
        label: title,
        status: "success",
        message: `Đã thêm bài học "${title}" (${duration} phút, trạng thái: ${status}).`,
      });
    }

    if (success > 0) {
      const totalCount = await this.prisma.lesson.count({ where: { courseId } });
      await this.prisma.course.update({
        where: { id: courseId },
        data: { lessonCount: totalCount },
      });
    }

    return {
      summary: { total: rows.length, success, skipped, error },
      results,
    };
  }

  // ── 7a. Import Bộ môn (Departments) ─────────────────────────────────────────
  async importDepartments(rows: any[]) {
    const teachers = await this.prisma.user.findMany({
      where: { roles: { has: "TEACHER" } },
      select: { id: true, username: true, email: true },
    });

    const results: ImportRowResult[] = [];
    let success = 0;
    let error = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const rowNum = i + 2;
      const code = String(r.code || "").trim().toUpperCase();
      const name = String(r.name || "").trim();
      const description = String(r.description || "").trim() || undefined;
      const headIdentifier = extractCodeOrId(r.headIdentifier);

      if (!code || !name) {
        error++;
        results.push({
          row: rowNum,
          label: code || name || `Dòng ${rowNum}`,
          status: "error",
          message: "Thiếu Mã bộ môn hoặc Tên bộ môn.",
        });
        continue;
      }

      let headId: string | undefined;
      if (headIdentifier) {
        const lower = headIdentifier.toLowerCase();
        const head = teachers.find(
          (t) =>
            (t.username || "").toLowerCase() === lower ||
            (t.email || "").toLowerCase() === lower
        );
        if (!head) {
          error++;
          results.push({
            row: rowNum,
            label: code,
            status: "error",
            message: `Không tìm thấy giảng viên trưởng bộ môn "${headIdentifier}".`,
          });
          continue;
        }
        headId = head.id;
      }

      await this.prisma.department.upsert({
        where: { code },
        update: { name, description, ...(headId ? { headId } : {}) },
        create: { code, name, description, headId },
      });
      success++;
      results.push({
        row: rowNum,
        label: code,
        status: "success",
        message: `Đã lưu bộ môn "${name}" (${code}).`,
      });
    }

    return {
      summary: { total: rows.length, success, skipped: 0, error },
      results,
    };
  }

  // ── 7b. Import Danh mục khóa học (Categories) ───────────────────────────────
  async importCategories(rows: any[]) {
    const results: ImportRowResult[] = [];
    let success = 0;
    let error = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const rowNum = i + 2;
      const name = String(r.name || "").trim();
      const description = String(r.description || "").trim() || undefined;

      if (!name) {
        error++;
        results.push({
          row: rowNum,
          label: `Dòng ${rowNum}`,
          status: "error",
          message: "Thiếu Tên danh mục.",
        });
        continue;
      }

      await this.prisma.category.upsert({
        where: { name },
        update: { description },
        create: { name, description },
      });
      success++;
      results.push({
        row: rowNum,
        label: name,
        status: "success",
        message: `Đã lưu danh mục "${name}".`,
      });
    }

    return {
      summary: { total: rows.length, success, skipped: 0, error },
      results,
    };
  }
}
