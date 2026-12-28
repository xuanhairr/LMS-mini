import { Injectable, BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { PrismaService } from "../prisma/prisma.service";

const CLASS_STATUS_LABELS = [
  "Đang tuyển sinh",
  "Đang diễn ra",
  "Đã kết thúc",
  "Đã hủy",
];

const SHIFT_STATUS_LABELS = ["Đang hoạt động", "Ngừng hoạt động"];

const LESSON_STATUS_LABELS = ["Đã xuất bản", "Bản nháp", "Lưu trữ"];

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF1B5FA7" },
};

const LABEL_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFE8F1FA" },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  bold: true,
  color: { argb: "FFFFFFFF" },
  size: 11,
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFD1D5DB" } },
  left: { style: "thin", color: { argb: "FFD1D5DB" } },
  bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
  right: { style: "thin", color: { argb: "FFD1D5DB" } },
};

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = THIN_BORDER;
  });
}

function addLookupList(
  lookupSheet: ExcelJS.Worksheet,
  colIndex: number,
  values: string[]
): string | null {
  if (!values.length) return null;
  const colLetter = lookupSheet.getColumn(colIndex).letter;
  values.forEach((v, i) => {
    lookupSheet.getCell(i + 1, colIndex).value = v;
  });
  return `'_DanhMuc'!$${colLetter}$1:$${colLetter}$${values.length}`;
}

function applyDropdown(
  sheet: ExcelJS.Worksheet,
  cellOrRange: string,
  formula: string | null,
  fromRow?: number,
  toRow?: number,
  colIndex?: number
) {
  if (!formula) return;
  const validation: ExcelJS.DataValidation = {
    type: "list",
    allowBlank: true,
    showErrorMessage: false,
    formulae: [formula],
  };
  if (fromRow && toRow && colIndex) {
    for (let r = fromRow; r <= toRow; r++) {
      sheet.getCell(r, colIndex).dataValidation = validation;
    }
  } else {
    sheet.getCell(cellOrRange).dataValidation = validation;
  }
}

@Injectable()
export class ExcelTemplateService {
  constructor(private readonly prisma: PrismaService) {}

  async buildTemplate(
    type: string,
    opts?: { classId?: string; courseId?: string; demoMode?: boolean }
  ): Promise<{ buffer: Buffer; filename: string }> {
    const wb = new ExcelJS.Workbook();
    wb.creator = "Học viện Katori Edu - LMS";
    const lookup = wb.addWorksheet("_DanhMuc", { state: "veryHidden" });

    let filename = `template_${type}.xlsx`;
    const demo = Boolean(opts?.demoMode);

    if (type === "shifts") {
      filename = "template_import_ca_hoc.xlsx";
      const ws = wb.addWorksheet("CaHoc", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [
        { header: "Mã ca", key: "code", width: 14 },
        { header: "Tên ca", key: "name", width: 26 },
        { header: "Giờ bắt đầu (HH:mm)", key: "startTime", width: 20 },
        { header: "Giờ kết thúc (HH:mm)", key: "endTime", width: 20 },
        { header: "Hoạt động", key: "isActive", width: 20 },
      ];
      styleHeaderRow(ws.getRow(1));
      const statusRef = addLookupList(lookup, 1, SHIFT_STATUS_LABELS);
      applyDropdown(ws, "", statusRef, 2, 200, 5);

      const sampleRows = demo
        ? [
            ["CA8", "Ca 8 (Tối muộn)", "21:00", "22:30", "Đang hoạt động"],
            ["CA9", "Ca 9 (Cuối tuần sáng)", "08:00", "11:00", "Ngừng hoạt động"],
            ["CA_LOI_1", "Ca sai khoảng giờ", "18:00", "16:00", "Đang hoạt động"],
            ["CA_LOI_2", "Ca sai định dạng giờ", "8h30", "10h30", "Đang hoạt động"],
          ]
        : [
            ["CA8", "Ca 8 (Tối muộn)", "21:00", "22:30", "Đang hoạt động"],
            ["CA9", "Ca 9 (Cuối tuần sáng)", "08:00", "11:00", "Ngừng hoạt động"],
          ];
      sampleRows.forEach((r) => ws.addRow(r));
    } else if (type === "classes") {
      filename = "template_import_lop_hoc.xlsx";
      const [courses, teachers, shifts] = await Promise.all([
        this.prisma.course.findMany({ select: { title: true }, orderBy: { title: "asc" } }),
        this.prisma.user.findMany({
          where: { roles: { has: "TEACHER" } },
          select: { username: true, fullName: true },
          orderBy: { username: "asc" },
        }),
        this.prisma.shift.findMany({
          select: { code: true, name: true, startTime: true, endTime: true },
          orderBy: { code: "asc" },
        }),
      ]);

      const ws = wb.addWorksheet("LopHoc", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [
        { header: "Tên lớp", width: 18 },
        { header: "Khóa học", width: 42 },
        { header: "Giảng viên", width: 32 },
        { header: "Ngày bắt đầu", width: 16 },
        { header: "Ngày kết thúc", width: 16 },
        { header: "Ca học", width: 26 },
        { header: "Thứ học (vd: 2,4,6)", width: 20 },
        { header: "Số buổi", width: 12 },
        { header: "Trạng thái", width: 20 },
      ];
      styleHeaderRow(ws.getRow(1));

      const courseList = courses.map((c) => c.title || "").filter(Boolean);
      const teacherList = teachers.map((t) => `${t.username} - ${t.fullName || t.username}`);
      const shiftList = shifts.map((s) => `${s.code} - ${s.name} (${s.startTime}-${s.endTime})`);

      applyDropdown(ws, "", addLookupList(lookup, 1, courseList), 2, 200, 2);
      applyDropdown(ws, "", addLookupList(lookup, 2, teacherList), 2, 200, 3);
      applyDropdown(ws, "", addLookupList(lookup, 3, shiftList), 2, 200, 6);
      applyDropdown(ws, "", addLookupList(lookup, 4, CLASS_STATUS_LABELS), 2, 200, 9);

      const c0 = courseList[0] || "Fullstack ReactJS & NodeJS";
      const c1 = courseList[1] || c0;
      const t0 = teacherList[0] || "gv_tuan - ThS. Trần Minh Tuấn";
      const t1 = teacherList[1] || t0;
      const s0 = shiftList[5] || shiftList[0] || "CA6";
      const s1 = shiftList[6] || shiftList[0] || "CA7";

      const sampleRows = demo
        ? [
            ["REACT26C", c0, t0, "2027-01-15", "2027-03-30", s0, "2,4,6", 16, "Đang tuyển sinh"],
            ["FLUTTER26D", c1, t1, "2027-01-20", "2027-04-10", s1, "3,5", 14, "Đang diễn ra"],
            ["LOI_KHOA_HOC", "Khóa học không tồn tại", t0, "2027-01-15", "2027-03-30", s0, "2,4", 12, "Đang tuyển sinh"],
            ["LOI_NGAY", c0, t0, "2027-05-01", "2027-03-01", s0, "2,4", 12, "Đang tuyển sinh"],
          ]
        : [
            ["LOP_MAU_01", c0, t0, "2027-01-15", "2027-03-30", s0, "2,4,6", 16, "Đang tuyển sinh"],
          ];
      sampleRows.forEach((r) => ws.addRow(r));
    } else if (type === "classes-with-students") {
      filename = "template_import_lop_co_sinh_vien.xlsx";
      const [courses, teachers, shifts, students] = await Promise.all([
        this.prisma.course.findMany({ select: { title: true }, orderBy: { title: "asc" } }),
        this.prisma.user.findMany({
          where: { roles: { has: "TEACHER" } },
          select: { username: true, fullName: true },
          orderBy: { username: "asc" },
        }),
        this.prisma.shift.findMany({
          select: { code: true, name: true, startTime: true, endTime: true },
          orderBy: { code: "asc" },
        }),
        this.prisma.user.findMany({
          where: { roles: { has: "STUDENT" } },
          select: { username: true, fullName: true },
          orderBy: { username: "asc" },
        }),
      ]);

      const courseList = courses.map((c) => c.title || "").filter(Boolean);
      const teacherList = teachers.map((t) => `${t.username} - ${t.fullName || t.username}`);
      const shiftList = shifts.map((s) => `${s.code} - ${s.name} (${s.startTime}-${s.endTime})`);
      const studentList = students.map((st) => `${st.username} - ${st.fullName || st.username}`);

      const courseRef = addLookupList(lookup, 1, courseList);
      const teacherRef = addLookupList(lookup, 2, teacherList);
      const shiftRef = addLookupList(lookup, 3, shiftList);
      const statusRef = addLookupList(lookup, 4, CLASS_STATUS_LABELS);
      const studentRef = addLookupList(lookup, 5, studentList);

      const makeClassSheet = (
        sheetName: string,
        meta: {
          course: string;
          teacher: string;
          startDate: string;
          endDate: string;
          shift: string;
          days: string;
          status: string;
        },
        stuRows: string[]
      ) => {
        const ws = wb.addWorksheet(sheetName);
        ws.columns = [
          { width: 24 },
          { width: 46 },
          { width: 28 },
        ];

        const metaFields: Array<[string, string, string | null]> = [
          ["Khóa học", meta.course, courseRef],
          ["Giảng viên", meta.teacher, teacherRef],
          ["Ngày bắt đầu (YYYY-MM-DD)", meta.startDate, null],
          ["Ngày kết thúc (YYYY-MM-DD)", meta.endDate, null],
          ["Ca học", meta.shift, shiftRef],
          ["Thứ học (vd: 2,4,6)", meta.days, null],
          ["Trạng thái", meta.status, statusRef],
        ];

        metaFields.forEach(([label, val, ref], idx) => {
          const r = ws.getRow(idx + 1);
          r.height = 22;
          const lc = r.getCell(1);
          lc.value = label;
          lc.fill = LABEL_FILL;
          lc.font = { bold: true, color: { argb: "FF1B5FA7" } };
          lc.border = THIN_BORDER;
          const vc = r.getCell(2);
          vc.value = val;
          vc.border = THIN_BORDER;
          if (ref) applyDropdown(ws, `B${idx + 1}`, ref);
        });

        ws.getCell("C1").value = "Lưu ý: Tên sheet chính là TÊN LỚP HỌC";
        ws.getCell("C1").font = { italic: true, color: { argb: "FF6B7280" }, size: 10 };
        ws.getCell("C2").value = "Nhân bản sheet này để thêm lớp mới";
        ws.getCell("C2").font = { italic: true, color: { argb: "FF6B7280" }, size: 10 };

        const headerRow = ws.getRow(9);
        headerRow.getCell(1).value = "STT";
        headerRow.getCell(2).value = "Username / Email học viên";
        headerRow.getCell(3).value = "Ghi chú";
        styleHeaderRow(headerRow);

        applyDropdown(ws, "", studentRef, 10, 200, 2);

        stuRows.forEach((sVal, i) => {
          const rr = ws.getRow(10 + i);
          rr.getCell(1).value = i + 1;
          rr.getCell(1).alignment = { horizontal: "center" };
          rr.getCell(2).value = sVal;
          rr.getCell(1).border = THIN_BORDER;
          rr.getCell(2).border = THIN_BORDER;
          rr.getCell(3).border = THIN_BORDER;
        });
      };

      const findStudent = (uname: string) =>
        studentList.find((x) => x.startsWith(uname + " - ")) || uname;

      if (demo) {
        makeClassSheet(
          "QA26_DEMO",
          {
            course: courseList.find((c) => c.includes("Kiểm thử")) || courseList[0] || "",
            teacher: teacherList.find((t) => t.startsWith("gv_duc")) || teacherList[0] || "",
            startDate: "2027-01-20",
            endDate: "2027-03-20",
            shift: shiftList.find((s) => s.startsWith("CA7")) || shiftList[0] || "",
            days: "3,5",
            status: "Đang diễn ra",
          },
          [
            findStudent("sv_an"),
            findStudent("sv_binh"),
            findStudent("sv_chi"),
            findStudent("sv_an"), // trùng
            "khong_ton_tai_999@lms.vn", // lỗi không tồn tại
          ]
        );
        makeClassSheet(
          "AI26_DEMO",
          {
            course: courseList.find((c) => c.includes("NestJS")) || courseList[0] || "",
            teacher: teacherList.find((t) => t.startsWith("gv_lan")) || teacherList[0] || "",
            startDate: "2027-02-01",
            endDate: "2027-04-15",
            shift: shiftList.find((s) => s.startsWith("CA6")) || shiftList[0] || "",
            days: "2,4,6",
            status: "Đang tuyển sinh",
          },
          [
            findStudent("sv_dung"),
            findStudent("sv_ha"),
            findStudent("sv_huy"),
          ]
        );
      } else {
        makeClassSheet(
          "TEN_LOP_MAU",
          {
            course: courseList[0] || "",
            teacher: teacherList[0] || "",
            startDate: "2027-01-20",
            endDate: "2027-03-20",
            shift: shiftList[0] || "",
            days: "2,4,6",
            status: "Đang tuyển sinh",
          },
          studentList.slice(0, 3)
        );
      }
    } else if (type === "teachers") {
      filename = "template_import_giang_vien.xlsx";
      const depts = await this.prisma.department.findMany({
        select: { code: true, name: true },
        orderBy: { code: "asc" },
      });
      const deptList = depts.map((d) => `${d.code} - ${d.name}`);

      const ws = wb.addWorksheet("GiangVien", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [
        { header: "Username", width: 18 },
        { header: "Email", width: 28 },
        { header: "Họ tên", width: 26 },
        { header: "Số điện thoại", width: 16 },
        { header: "Mật khẩu (trống = 123456)", width: 24 },
        { header: "Bộ môn", width: 34 },
      ];
      styleHeaderRow(ws.getRow(1));
      applyDropdown(ws, "", addLookupList(lookup, 1, deptList), 2, 200, 6);

      const d0 = deptList[0] || "";
      const d1 = deptList[1] || d0;
      const sampleRows = demo
        ? [
            ["gv_hung", "hung.le@katori.edu.vn", "ThS. Lê Quang Hùng", "0911000111", "", d0],
            ["gv_vy", "vy.tran@katori.edu.vn", "KS. Trần Thảo Vy", "0911000112", "", d1],
            ["gv_loi_email", "sai-dinh-dang", "Giảng viên lỗi email", "0911000113", "", d0],
          ]
        : [
            ["gv_mau_01", "gv.mau01@katori.edu.vn", "ThS. Nguyễn Văn A", "0911222333", "", d0],
          ];
      sampleRows.forEach((r) => ws.addRow(r));
    } else if (type === "students") {
      filename = "template_import_hoc_vien.xlsx";
      const ws = wb.addWorksheet("HocVien", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [
        { header: "Username", width: 18 },
        { header: "Email", width: 28 },
        { header: "Họ tên", width: 26 },
        { header: "Số điện thoại", width: 16 },
        { header: "Mật khẩu (trống = 123456)", width: 24 },
      ];
      styleHeaderRow(ws.getRow(1));

      const sampleRows = demo
        ? [
            ["sv_khoa", "khoa.nguyen@katori.edu.vn", "Nguyễn Đăng Khoa", "0988000111", ""],
            ["sv_ngan", "ngan.pham@katori.edu.vn", "Phạm Bảo Ngân", "0988000112", ""],
            ["sv_loi_email", "email-khong-hop-le", "Học viên lỗi email", "0988000113", ""],
            ["sv_khoa", "khoa.dup@katori.edu.vn", "Trùng username trong file", "0988000114", ""],
          ]
        : [
            ["sv_mau_01", "sv.mau01@katori.edu.vn", "Trần Thị B", "0988777666", ""],
          ];
      sampleRows.forEach((r) => ws.addRow(r));
    } else if (type === "enroll-students") {
      filename = "template_import_hoc_vien_vao_lop.xlsx";
      const enrolledIds = opts?.classId
        ? new Set(
            (
              await this.prisma.enrollment.findMany({
                where: { classId: opts.classId },
                select: { studentId: true },
              })
            )
              .map((e) => e.studentId)
              .filter(Boolean)
          )
        : new Set<string>();

      const students = await this.prisma.user.findMany({
        where: { roles: { has: "STUDENT" } },
        select: { id: true, username: true, fullName: true },
        orderBy: { username: "asc" },
      });
      const available = students
        .filter((s) => !enrolledIds.has(s.id))
        .map((s) => `${s.username} - ${s.fullName || s.username}`);

      const ws = wb.addWorksheet("GhiDanh", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [{ header: "Username / Email học viên", width: 38 }];
      styleHeaderRow(ws.getRow(1));
      applyDropdown(ws, "", addLookupList(lookup, 1, available), 2, 200, 1);

      const sampleList = demo
        ? [
            ...available.slice(0, 3),
            available[0] || "sv_ha",
            "khong_ton_tai_999@lms.vn",
          ]
        : available.slice(0, 3);
      sampleList.forEach((s) => ws.addRow([s]));
    } else if (type === "departments") {
      filename = "template_import_bo_mon.xlsx";
      const teachers = await this.prisma.user.findMany({
        where: { roles: { has: "TEACHER" } },
        select: { username: true, fullName: true },
        orderBy: { username: "asc" },
      });
      const teacherList = teachers.map((t) => `${t.username} - ${t.fullName || t.username}`);

      const ws = wb.addWorksheet("BoMon", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [
        { header: "Mã bộ môn", width: 14 },
        { header: "Tên bộ môn", width: 34 },
        { header: "Mô tả", width: 46 },
        { header: "Trưởng bộ môn", width: 34 },
      ];
      styleHeaderRow(ws.getRow(1));
      applyDropdown(ws, "", addLookupList(lookup, 1, teacherList), 2, 200, 4);

      const t0 = teacherList[0] || "";
      const t1 = teacherList[1] || t0;
      const sampleRows = demo
        ? [
            ["SEC", "Bộ môn An toàn Thông tin", "Bảo mật web, mạng, Pentest và DevSecOps.", t0],
            ["CLOUD", "Bộ môn Điện toán Đám mây", "AWS, Docker, Kubernetes và hạ tầng phân tán.", t1],
            ["LOI_TBM", "Bộ môn sai trưởng bộ môn", "Trưởng bộ môn không tồn tại.", "gv_khong_ton_tai"],
          ]
        : [
            ["SEC", "Bộ môn An toàn Thông tin", "Bảo mật web, mạng, Pentest và DevSecOps.", t0],
          ];
      sampleRows.forEach((r) => ws.addRow(r));
    } else if (type === "categories") {
      filename = "template_import_danh_muc.xlsx";
      const ws = wb.addWorksheet("DanhMuc", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [
        { header: "Tên danh mục", width: 30 },
        { header: "Mô tả", width: 52 },
      ];
      styleHeaderRow(ws.getRow(1));

      const sampleRows = demo
        ? [
            ["An toàn Thông tin", "Bảo mật ứng dụng, mạng và điện toán đám mây."],
            ["Data Engineering", "ETL, Data Warehouse, Apache Spark và Big Data."],
            ["", "Dòng lỗi thiếu tên danh mục"],
          ]
        : [["An toàn Thông tin", "Bảo mật ứng dụng, mạng và điện toán đám mây."]];
      sampleRows.forEach((r) => ws.addRow(r));
    } else if (type === "lessons") {
      filename = "template_import_bai_hoc.xlsx";
      const ws = wb.addWorksheet("BaiHoc", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [
        { header: "Tiêu đề bài học", width: 40 },
        { header: "Nội dung", width: 54 },
        { header: "Thời lượng (phút)", width: 18 },
        { header: "Số buổi", width: 12 },
        { header: "Thứ tự", width: 12 },
        { header: "Trạng thái", width: 20 },
      ];
      styleHeaderRow(ws.getRow(1));
      applyDropdown(ws, "", addLookupList(lookup, 1, LESSON_STATUS_LABELS), 2, 200, 6);

      const sampleRows = demo
        ? [
            ["Bài mở rộng 1: Docker & Containerization", "Đóng gói Backend NestJS và Frontend ReactJS bằng Dockerfile.", 90, 3, 3, "Đã xuất bản"],
            ["Bài mở rộng 2: CI/CD với GitHub Actions", "Tự động hóa build, test và deploy lên VPS Ubuntu.", 120, 4, 4, "Bản nháp"],
            ["", "Dòng lỗi thiếu tiêu đề bài học", 60, 5, 5, "Đã xuất bản"],
            ["Bài lỗi thời lượng", "Thời lượng âm không hợp lệ", -10, 6, 6, "Đã xuất bản"],
          ]
        : [
            ["Buổi 1: Giới thiệu tổng quan", "Cài đặt môi trường và kiến trúc dự án.", 90, 1, 1, "Đã xuất bản"],
          ];
      sampleRows.forEach((r) => ws.addRow(r));
    } else if (type === "exam-scores") {
      filename = "template_import_diem_thi.xlsx";
      const enrolledStudents = opts?.classId
        ? (
            await this.prisma.enrollment.findMany({
              where: { classId: opts.classId },
              include: { student: { select: { username: true, fullName: true } } },
            })
          )
            .map((e) => e.student)
            .filter(Boolean)
            .map((s) => `${s!.username} - ${s!.fullName || s!.username}`)
        : (
            await this.prisma.user.findMany({
              where: { roles: { has: "STUDENT" } },
              select: { username: true, fullName: true },
              orderBy: { username: "asc" },
            })
          ).map((s) => `${s.username} - ${s.fullName || s.username}`);

      const ws = wb.addWorksheet("DiemThi", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      ws.columns = [
        { header: "Học viên (Username / Email)", width: 34 },
        { header: "Điểm thi (0-10)", width: 16 },
        { header: "Ghi chú", width: 32 },
      ];
      styleHeaderRow(ws.getRow(1));
      applyDropdown(ws, "", addLookupList(lookup, 1, enrolledStudents), 2, 200, 1);

      if (demo) {
        enrolledStudents.slice(0, 3).forEach((s, idx) => {
          ws.addRow([s, idx === 0 ? 9.5 : idx === 1 ? 8.0 : 7.5, "Điểm demo"]);
        });
        ws.addRow([enrolledStudents[0] || "sv_an", 11.5, "Lỗi: vượt thang điểm 10"]);
        ws.addRow(["khong_co_trong_lop", 8.0, "Lỗi: học viên không thuộc lớp"]);
      } else {
        enrolledStudents.slice(0, 3).forEach((s) => ws.addRow([s, "", ""]));
      }
    } else {
      throw new BadRequestException(`Loại file mẫu "${type}" không được hỗ trợ.`);
    }

    const out = await wb.xlsx.writeBuffer();
    return { buffer: Buffer.from(out as ArrayBuffer), filename };
  }
}
