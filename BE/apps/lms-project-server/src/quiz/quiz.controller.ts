import * as common from "@nestjs/common";
import * as swagger from "@nestjs/swagger";
import { QuizService } from "./quiz.service";
import { Quiz } from "@prisma/client";
import { DefaultAuthGuard } from "../auth/defaultAuth.guard";

@swagger.ApiTags("quizzes")
@common.Controller("quizzes")
@common.UseGuards(DefaultAuthGuard)
export class QuizController {
    constructor(protected readonly service: QuizService) { }

    private ensureTeacherOrAdmin(req: any) {
        const roles: string[] = req.user?.roles || [];
        if (!roles.some((r) => ["ADMIN", "HEAD_STAFF", "TEACHER"].includes(r))) {
            throw new common.ForbiddenException("Chỉ Admin, Giáo vụ trưởng hoặc Giảng viên mới có quyền quản lý bài quiz");
        }
    }

    @common.Post()
    async create(@common.Req() req: any, @common.Body() data: any): Promise<Quiz> {
        this.ensureTeacherOrAdmin(req);
        // Basic implementation - ideally use DTOs
        // Removing 'id' and 'createdAt/updatedAt' if frontend sends them by mistake
        const { id, createdAt, updatedAt, ...rest } = data;
        return this.service.create({
            data: rest,
        });
    }

    @common.Get()
    async findMany(@common.Query() query: any): Promise<Quiz[]> {
        return this.service.findMany({
            where: query
        });
    }

    @common.Get("/:id")
    async findOne(@common.Param("id") id: string): Promise<Quiz | null> {
        return this.service.findOne({
            where: { id },
        });
    }

    @common.Patch("/:id")
    async update(
        @common.Req() req: any,
        @common.Param("id") id: string,
        @common.Body() data: any
    ): Promise<Quiz> {
        this.ensureTeacherOrAdmin(req);
        const { id: _id, ...rest } = data;
        return this.service.update({
            where: { id },
            data: rest,
        });
    }

    @common.Delete("/:id")
    async delete(@common.Req() req: any, @common.Param("id") id: string): Promise<Quiz> {
        this.ensureTeacherOrAdmin(req);
        return this.service.delete({
            where: { id },
        });
    }
}
