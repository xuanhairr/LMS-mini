import { Module } from '@nestjs/common';
import { NotificationSchedulerService } from './notification.scheduler';
import { EmailModule } from '../email/email.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [EmailModule, PrismaModule],
  providers: [NotificationSchedulerService],
})
export class SchedulerModule {}
