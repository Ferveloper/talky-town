import { Module } from "@nestjs/common";
import { ChildProfilesModule } from "../child-profiles/child-profiles.module";
import { SafetyModule } from "../safety/safety.module";
import { ProgressController } from "./progress.controller";
import { ProgressService } from "./progress.service";
import { LearningReportService } from "./learning-report.service";
@Module({
  imports: [ChildProfilesModule, SafetyModule],
  controllers: [ProgressController],
  providers: [ProgressService, LearningReportService],
})
export class ProgressModule {}
