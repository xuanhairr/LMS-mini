import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Query, Req, ForbiddenException } from '@nestjs/common';
import { ShiftService } from './shift.service';
import { DefaultAuthGuard } from '../auth/defaultAuth.guard';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('shifts')
@Controller('shifts')
@UseGuards(DefaultAuthGuard)
export class ShiftController {
    constructor(private readonly shiftService: ShiftService) {}

    private ensureAdminOrHead(req: any) {
        const roles: string[] = req.user?.roles || [];
        if (!roles.includes('ADMIN') && !roles.includes('HEAD_STAFF')) {
            throw new ForbiddenException('Chỉ Admin hoặc Giáo vụ trưởng mới có quyền quản lý ca học');
        }
    }

    @Post()
    create(@Req() req: any, @Body() data: any) {
        this.ensureAdminOrHead(req);
        return this.shiftService.create(data);
    }

    @Get()
    findAll(@Query() query: any) {
        return this.shiftService.findAll({ orderBy: { startTime: 'asc' } });
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.shiftService.findOne(id);
    }

    @Patch(':id')
    update(@Req() req: any, @Param('id') id: string, @Body() data: any) {
        this.ensureAdminOrHead(req);
        return this.shiftService.update(id, data);
    }

    @Delete(':id')
    remove(@Req() req: any, @Param('id') id: string) {
        this.ensureAdminOrHead(req);
        return this.shiftService.remove(id);
    }
}
