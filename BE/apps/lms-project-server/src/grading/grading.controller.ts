import { Controller, Get, Post, Put, Body, Param, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { GradingService } from './grading.service';
import { DefaultAuthGuard } from '../auth/defaultAuth.guard';
import { PrismaService } from '../prisma/prisma.service';

@Controller('grading')
@UseGuards(DefaultAuthGuard)
export class GradingController {
    constructor(
        private readonly gradingService: GradingService,
        private readonly prisma: PrismaService
    ) {}

    // ── GradeConfig ────────────────────────────────────────────────

    @Get('config/course/:courseId')
    async getConfig(@Param('courseId') courseId: string) {
        return this.gradingService.getGradeConfig(courseId);
    }

    @Put('config/course/:courseId')
    async upsertConfig(@Req() req: any, @Param('courseId') courseId: string, @Body() body: {
        attendanceWeight: number;
        homeworkWeight: number;
        quizWeight: number;
        examWeight: number;
        passingScore: number;
    }) {
        const roles = req.user.roles as string[];
        let isAllowed = roles.includes('ADMIN') || roles.includes('HEAD_STAFF');
        
        if (!isAllowed && roles.includes('TEACHER')) {
            const course = await this.prisma.course.findUnique({ where: { id: courseId } });
            if (course && course.teacherId === req.user.id) {
                isAllowed = true;
            }
        }
        
        if (!isAllowed) {
            throw new ForbiddenException('Chỉ Admin, Trưởng ban giáo vụ hoặc Giảng viên phụ trách mới có quyền cấu hình điểm');
        }
        return this.gradingService.upsertGradeConfig(courseId, body);
    }

    // ── ExamScore ──────────────────────────────────────────────────

    private ensureStaffOrTeacher(req: any) {
        const roles: string[] = req.user?.roles || [];
        if (!roles.some((r) => ['ADMIN', 'HEAD_STAFF', 'STAFF', 'TEACHER'].includes(r))) {
            throw new ForbiddenException('Bạn không có quyền truy cập bảng điểm lớp học');
        }
    }

    private ensureGrader(req: any) {
        const roles: string[] = req.user?.roles || [];
        if (!roles.some((r) => ['ADMIN', 'HEAD_STAFF', 'TEACHER'].includes(r))) {
            throw new ForbiddenException('Chỉ Admin, Giáo vụ trưởng hoặc Giảng viên mới có quyền chấm và công bố điểm');
        }
    }

    @Get('exam-scores/class/:classId')
    async getExamScores(@Req() req: any, @Param('classId') classId: string) {
        this.ensureStaffOrTeacher(req);
        return this.gradingService.getExamScores(classId);
    }

    @Put('exam-scores/class/:classId/student/:studentId')
    async upsertExamScore(
        @Req() req: any,
        @Param('classId') classId: string,
        @Param('studentId') studentId: string,
        @Body() body: { score: number; note?: string },
    ) {
        this.ensureGrader(req);
        return this.gradingService.upsertExamScore(classId, studentId, body.score, body.note);
    }

    @Post('exam-scores/class/:classId/bulk')
    async bulkUpsertExamScores(
        @Req() req: any,
        @Param('classId') classId: string,
        @Body() body: { scores: { studentId: string; score: number; note?: string }[] },
    ) {
        this.ensureGrader(req);
        return this.gradingService.bulkUpsertExamScores(classId, body.scores);
    }

    // ── ClassResult ─────────────────────────────────────────────────

    @Get('results/class/:classId')
    async getResults(@Req() req: any, @Param('classId') classId: string) {
        this.ensureStaffOrTeacher(req);
        return this.gradingService.getClassResults(classId);
    }

    @Post('results/class/:classId/calculate')
    async calculate(@Req() req: any, @Param('classId') classId: string) {
        this.ensureGrader(req);
        return this.gradingService.calculateClassResults(classId);
    }

    @Post('results/class/:classId/publish')
    async publish(@Req() req: any, @Param('classId') classId: string) {
        this.ensureGrader(req);
        return this.gradingService.publishClassResults(classId);
    }

    // Học viên tự xem điểm
    @Get('results/my')
    async myResults(@Req() req: any) {
        return this.gradingService.getStudentResults(req.user.id);
    }

    @Get('results/my/class/:classId')
    async myResultByClass(@Req() req: any, @Param('classId') classId: string) {
        return this.gradingService.getStudentResults(req.user.id, classId);
    }
}
