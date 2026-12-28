import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BatchAttendanceDto } from './dto/attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  async getAttendanceByClass(classId: string) {
    return this.prisma.attendance.findMany({
      where: { classId },
      include: {
        student: {
          select: { id: true, fullName: true, username: true }
        }
      },
      orderBy: { sessionNumber: 'asc' }
    });
  }

  async getAttendanceBySession(classId: string, sessionNumber: number) {
    return this.prisma.attendance.findMany({
      where: { classId, sessionNumber },
      include: {
        student: {
          select: { id: true, fullName: true, username: true }
        }
      }
    });
  }

  async getAttendanceByStudent(where: any) {
    return this.prisma.attendance.findMany({
      where,
      include: {
        class: {
          select: { id: true, title: true, course: { select: { title: true, category: true } } }
        }
      },
      orderBy: { date: 'desc' }
    });
  }

  async getAttendanceSummary(classWhere?: any) {
    const records = await this.prisma.attendance.findMany({
      where: classWhere ? { class: classWhere } : undefined,
      select: { status: true },
    });

    const counts: Record<string, number> = {
      present: 0,
      late: 0,
      excused: 0,
      absent: 0,
    };

    for (const r of records) {
      if (r.status in counts) {
        counts[r.status]++;
      }
    }

    const total = records.length;
    const toPct = (n: number) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);

    return {
      total,
      counts,
      percentages: {
        present: toPct(counts.present),
        late: toPct(counts.late),
        excused: toPct(counts.excused),
        absent: toPct(counts.absent),
      },
    };
  }

  async upsertBatchAttendance(dto: BatchAttendanceDto) {
    const { classId, sessionNumber, date, records } = dto;
    const cls = await this.prisma.class.findUnique({
      where: { id: classId },
      select: { id: true, status: true, title: true },
    });
    if (!cls) {
      throw new NotFoundException('Không tìm thấy lớp học.');
    }
    if (cls.status === 'finished' || cls.status === 'cancelled') {
      const label = cls.status === 'finished' ? 'đã kết thúc' : 'đã bị hủy';
      throw new BadRequestException(
        `Không thể điểm danh vì lớp học "${cls.title || cls.id}" ${label}.`
      );
    }

    const sessionDate = new Date(date);

    // Xử lý từng record để upsert
    const results = await Promise.all(
      records.map(record => 
        this.prisma.attendance.upsert({
          where: {
            classId_studentId_sessionNumber: {
              classId,
              studentId: record.studentId,
              sessionNumber,
            }
          },
          update: {
            status: record.status,
            note: record.note,
            date: sessionDate,
          },
          create: {
            classId,
            studentId: record.studentId,
            sessionNumber,
            date: sessionDate,
            status: record.status,
            note: record.note,
          }
        })
      )
    );

    return results;
  }
}
