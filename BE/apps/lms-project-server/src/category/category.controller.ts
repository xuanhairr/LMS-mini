import { Controller, Get, Post, Body, Param, Put, Delete, UseGuards, Req, ForbiddenException } from "@nestjs/common";
import { CategoryService } from "./category.service";
import { DefaultAuthGuard } from "../auth/defaultAuth.guard";

@Controller("categories")
@UseGuards(DefaultAuthGuard)
export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  private ensureAdminOrHead(req: any) {
    const roles: string[] = req.user?.roles || [];
    if (!roles.includes("ADMIN") && !roles.includes("HEAD_STAFF")) {
      throw new ForbiddenException("Chỉ Admin hoặc Giáo vụ trưởng mới có quyền quản lý danh mục");
    }
  }

  @Get()
  findAll() {
    return this.categoryService.findAll();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.categoryService.findOne(id);
  }

  @Post()
  create(@Req() req: any, @Body() data: { name: string; description?: string }) {
    this.ensureAdminOrHead(req);
    return this.categoryService.create(data);
  }

  @Put(":id")
  update(
    @Req() req: any,
    @Param("id") id: string,
    @Body() data: { name?: string; description?: string }
  ) {
    this.ensureAdminOrHead(req);
    return this.categoryService.update(id, data);
  }

  @Delete(":id")
  remove(@Req() req: any, @Param("id") id: string) {
    this.ensureAdminOrHead(req);
    return this.categoryService.remove(id);
  }
}
