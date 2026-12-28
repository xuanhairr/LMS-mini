import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { Response } from "express";
import { DefaultAuthGuard } from "../auth/defaultAuth.guard";
import { PrismaService } from "../prisma/prisma.service";
import { ImportService } from "./import.service";
import { ExcelTemplateService } from "./excel-template.service";

@Controller("import")
@UseGuards(DefaultAuthGuard)
export class ImportController {
  constructor(
    private readonly importService: ImportService,
    private readonly templateService: ExcelTemplateService,
    private readonly prisma: PrismaService
  ) {}

  @Get("template/:type")
  async downloadTemplate(
    @Param("type") type: string,
    @Query("classId") classId?: string,
    @Query("courseId") courseId?: string,
    @Query("demo") demo?: string,
    @Res() res?: Response
  ) {
    const { buffer, filename } = await this.templateService.buildTemplate(type, {
      classId,
      courseId,
      demoMode: demo === "true" || demo === "1",
    });
    res!.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res!.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res!.send(buffer);
  }

  private ensureRoles(req: any, allowed: string[], msg: string) {
    const roles: string[] = req?.user?.roles || [];
    if (!roles.some((r) => allowed.includes(r))) {
      throw new ForbiddenException(msg);
    }
  }

  private ensureRows(body: any): any[] {
    if (!body?.rows || !Array.isArray(body.rows) || body.rows.length === 0) {
      throw new BadRequestException("Danh sách dữ liệu import trống hoặc không hợp lệ.");
    }
    return body.rows;
  }

  @Post("shifts")
  async importShifts(@Req() req: any, @Body() body: { rows: any[] }) {
    this.ensureRoles(
      req,
      ["ADMIN", "HEAD_STAFF"],
      "Chỉ Admin hoặc Giáo vụ trưởng mới được import ca học."
    );
    return this.importService.importShifts(this.ensureRows(body));
  }

  @Post("classes")
  async importClasses(@Req() req: any, @Body() body: { rows: any[] }) {
    this.ensureRoles(
      req,
      ["ADMIN", "HEAD_STAFF", "STAFF"],
      "Chỉ Admin hoặc Giáo vụ mới được import lớp học."
    );
    return this.importService.importClasses(this.ensureRows(body), req?.user?.id);
  }

  @Post("classes-with-students")
  async importClassesWithStudents(@Req() req: any, @Body() body: { rows: any[] }) {
    this.ensureRoles(
      req,
      ["ADMIN", "HEAD_STAFF", "STAFF"],
      "Chỉ Admin hoặc Giáo vụ mới được import lớp học kèm sinh viên."
    );
    return this.importService.importClassesWithStudents(
      this.ensureRows(body),
      req?.user?.id
    );
  }

  @Post("users")
  async importUsers(@Req() req: any, @Body() body: { rows: any[] }) {
    this.ensureRoles(
      req,
      ["ADMIN", "HEAD_STAFF", "STAFF"],
      "Chỉ Admin hoặc Giáo vụ mới được import người dùng."
    );
    return this.importService.importUsers(
      this.ensureRows(body),
      req?.user?.roles || [],
      req?.user?.id
    );
  }

  @Post("exam-scores/:classId")
  async importExamScores(
    @Req() req: any,
    @Param("classId") classId: string,
    @Body() body: { rows: any[] }
  ) {
    this.ensureRoles(
      req,
      ["ADMIN", "HEAD_STAFF", "TEACHER"],
      "Chỉ Admin, Giáo vụ trưởng hoặc Giảng viên mới được import điểm thi."
    );
    return this.importService.importExamScores(classId, this.ensureRows(body));
  }

  @Post("lessons/:courseId")
  async importLessons(
    @Req() req: any,
    @Param("courseId") courseId: string,
    @Body() body: { rows: any[] }
  ) {
    const roles: string[] = req?.user?.roles || [];
    let allowed = roles.some((r) => ["ADMIN", "HEAD_STAFF"].includes(r));
    if (!allowed && roles.includes("TEACHER")) {
      const course = await this.prisma.course.findUnique({
        where: { id: courseId },
        select: { teacherId: true },
      });
      if (course && course.teacherId === req?.user?.id) {
        allowed = true;
      }
    }
    if (!allowed) {
      throw new ForbiddenException(
        "Chỉ Admin, Giáo vụ trưởng hoặc Giảng viên phụ trách mới được import bài học."
      );
    }
    return this.importService.importLessons(courseId, this.ensureRows(body));
  }

  @Post("departments")
  async importDepartments(@Req() req: any, @Body() body: { rows: any[] }) {
    this.ensureRoles(
      req,
      ["ADMIN", "HEAD_STAFF"],
      "Chỉ Admin hoặc Giáo vụ trưởng mới được import bộ môn."
    );
    return this.importService.importDepartments(this.ensureRows(body));
  }

  @Post("categories")
  async importCategories(@Req() req: any, @Body() body: { rows: any[] }) {
    this.ensureRoles(
      req,
      ["ADMIN", "HEAD_STAFF"],
      "Chỉ Admin hoặc Giáo vụ trưởng mới được import danh mục khóa học."
    );
    return this.importService.importCategories(this.ensureRows(body));
  }
}
