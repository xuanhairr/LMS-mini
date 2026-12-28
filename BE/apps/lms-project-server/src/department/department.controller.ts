import { Controller, Get, Post, Body, Param, Patch, Delete, UseGuards, Req, ForbiddenException } from "@nestjs/common";
import { DepartmentService } from "./department.service";
import { DefaultAuthGuard } from "../auth/defaultAuth.guard";

@Controller("departments")
export class DepartmentController {
  constructor(private readonly departmentService: DepartmentService) {}

  private ensureAdminOrHead(req: any) {
    const roles: string[] = req.user?.roles || [];
    if (!roles.includes("ADMIN") && !roles.includes("HEAD_STAFF")) {
      throw new ForbiddenException("Chỉ Admin hoặc Giáo vụ trưởng mới có quyền quản lý khoa/bộ môn");
    }
  }

  @Get()
  @UseGuards(DefaultAuthGuard)
  findAll() {
    return this.departmentService.findAll();
  }

  @Get(":id")
  @UseGuards(DefaultAuthGuard)
  findOne(@Param("id") id: string) {
    return this.departmentService.findOne(id);
  }

  @Post()
  @UseGuards(DefaultAuthGuard)
  create(@Req() req: any, @Body() data: { code: string; name: string; description?: string; headId?: string }) {
    this.ensureAdminOrHead(req);
    return this.departmentService.create(data);
  }

  @Patch(":id")
  @UseGuards(DefaultAuthGuard)
  update(
    @Req() req: any,
    @Param("id") id: string,
    @Body() data: { code?: string; name?: string; description?: string; headId?: string | null }
  ) {
    this.ensureAdminOrHead(req);
    return this.departmentService.update(id, data);
  }

  @Delete(":id")
  @UseGuards(DefaultAuthGuard)
  remove(@Req() req: any, @Param("id") id: string) {
    this.ensureAdminOrHead(req);
    return this.departmentService.remove(id);
  }

  @Post(":id/teachers")
  @UseGuards(DefaultAuthGuard)
  addTeachers(
    @Req() req: any,
    @Param("id") id: string,
    @Body() data: { userIds: string[] }
  ) {
    this.ensureAdminOrHead(req);
    return this.departmentService.addTeachers(id, data.userIds);
  }

  @Delete(":id/teachers/:teacherId")
  @UseGuards(DefaultAuthGuard)
  removeTeacher(
    @Req() req: any,
    @Param("id") id: string,
    @Param("teacherId") teacherId: string
  ) {
    this.ensureAdminOrHead(req);
    return this.departmentService.removeTeacher(id, teacherId);
  }
}
