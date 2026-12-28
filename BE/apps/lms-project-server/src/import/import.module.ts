import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { ImportController } from "./import.controller";
import { ImportService } from "./import.service";
import { ExcelTemplateService } from "./excel-template.service";

@Module({
  imports: [PrismaModule],
  controllers: [ImportController],
  providers: [ImportService, ExcelTemplateService],
})
export class ImportModule {}
