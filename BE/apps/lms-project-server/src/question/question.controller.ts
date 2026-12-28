import * as common from "@nestjs/common";
import * as swagger from "@nestjs/swagger";
import { QuestionService } from "./question.service";
import { Question } from "@prisma/client";
import { DefaultAuthGuard } from "../auth/defaultAuth.guard";

@swagger.ApiTags("questions")
@common.Controller("questions")
@common.UseGuards(DefaultAuthGuard)
export class QuestionController {
    constructor(protected readonly service: QuestionService) { }

    private ensureTeacherOrAdmin(req: any) {
        const roles: string[] = req.user?.roles || [];
        if (!roles.some((r) => ["ADMIN", "HEAD_STAFF", "TEACHER"].includes(r))) {
            throw new common.ForbiddenException("Chỉ Admin, Giáo vụ trưởng hoặc Giảng viên mới có quyền quản lý câu hỏi");
        }
    }

    private isStudentOnly(req: any): boolean {
        const roles: string[] = req.user?.roles || [];
        return roles.includes("STUDENT") && !roles.some((r) => ["ADMIN", "HEAD_STAFF", "STAFF", "TEACHER"].includes(r));
    }

    @common.Post()
    async create(@common.Req() req: any, @common.Body() data: any): Promise<Question> {
        this.ensureTeacherOrAdmin(req);
        const { id, createdAt, updatedAt, ...rest } = data;
        return this.service.create({
            data: rest,
        });
    }

    @common.Get()
    async findMany(@common.Req() req: any, @common.Query() query: any): Promise<any[]> {
        const list = await this.service.findMany({
            where: query
        });
        if (this.isStudentOnly(req)) {
            return list.map(({ correctAnswer, ...rest }) => rest);
        }
        return list;
    }

    @common.Get("/:id")
    async findOne(@common.Req() req: any, @common.Param("id") id: string): Promise<any | null> {
        const item = await this.service.findOne({
            where: { id },
        });
        if (item && this.isStudentOnly(req)) {
            const { correctAnswer, ...rest } = item;
            return rest;
        }
        return item;
    }

    @common.Patch("/:id")
    async update(
        @common.Req() req: any,
        @common.Param("id") id: string,
        @common.Body() data: any
    ): Promise<Question> {
        this.ensureTeacherOrAdmin(req);
        const { id: _id, ...rest } = data;
        return this.service.update({
            where: { id },
            data: rest,
        });
    }

    @common.Delete("/:id")
    async delete(@common.Req() req: any, @common.Param("id") id: string): Promise<Question> {
        this.ensureTeacherOrAdmin(req);
        return this.service.delete({
            where: { id },
        });
    }
}
