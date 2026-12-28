import { Controller, Get, Post, Body, Param, Query, Req, UseGuards, ForbiddenException } from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { BatchAttendanceDto } from './dto/attendance.dto';
import { DefaultAuthGuard } from '../auth/defaultAuth.guard';

@Controller('attendance')
@UseGuards(DefaultAuthGuard)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  private isStaffOrTeacher(roles: string[]): boolean {
    return roles.some((r) => ['ADMIN', 'HEAD_STAFF', 'STAFF', 'TEACHER'].includes(r));
  }

  @Get('summary')
  async getSummary(@Req() req: any) {
    const roles: string[] = req.user?.roles || [];
    if (!this.isStaffOrTeacher(roles)) {
      throw new ForbiddenException('Bạn không có quyền xem thống kê điểm danh');
    }
    const isAdminOrHead = roles.includes('ADMIN') || roles.includes('HEAD_STAFF');
    let classWhere: any = undefined;
    if (!isAdminOrHead && roles.includes('STAFF')) {
      classWhere = { managerId: req.user.id };
    } else if (!isAdminOrHead && roles.includes('TEACHER')) {
      classWhere = { teacherId: req.user.id };
    }
    return this.attendanceService.getAttendanceSummary(classWhere);
  }

  @Get('class/:classId')
  async getByClass(@Req() req: any, @Param('classId') classId: string) {
    if (!this.isStaffOrTeacher(req.user?.roles || [])) {
      throw new ForbiddenException('Bạn không có quyền xem danh sách điểm danh lớp học');
    }
    return this.attendanceService.getAttendanceByClass(classId);
  }

  @Get('class/:classId/session/:sessionNumber')
  async getBySession(
    @Req() req: any,
    @Param('classId') classId: string,
    @Param('sessionNumber') sessionNumber: string,
  ) {
    if (!this.isStaffOrTeacher(req.user?.roles || [])) {
      throw new ForbiddenException('Bạn không có quyền xem điểm danh buổi học');
    }
    return this.attendanceService.getAttendanceBySession(classId, parseInt(sessionNumber, 10));
  }

  @Post('batch')
  async upsertBatch(@Req() req: any, @Body() dto: BatchAttendanceDto) {
    if (!this.isStaffOrTeacher(req.user?.roles || [])) {
      throw new ForbiddenException('Chỉ Admin, Giáo vụ hoặc Giảng viên mới có quyền điểm danh');
    }
    return this.attendanceService.upsertBatchAttendance(dto);
  }

  @Get('my/:studentId')
  async getMyAttendance(
    @Req() req: any,
    @Param('studentId') studentId: string,
    @Query('classId') classId?: string,
  ) {
    const roles: string[] = req.user?.roles || [];
    if (req.user?.id !== studentId && !this.isStaffOrTeacher(roles)) {
      throw new ForbiddenException('Bạn không có quyền xem điểm danh của học viên khác');
    }
    const where: any = { studentId };
    if (classId) where.classId = classId;
    
    return this.attendanceService.getAttendanceByStudent(where);
  }
}
