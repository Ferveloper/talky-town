import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AdultIdentity } from "@talkytown/shared";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ProgressService } from "./progress.service";
import { LearningReportService } from "./learning-report.service";
import { LearningReportQueryDto } from "./dto/learning-report-query.dto";
@ApiTags("progress")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("child-profiles")
export class ProgressController {
  constructor(
    private readonly progress: ProgressService,
    private readonly reports: LearningReportService,
  ) {}
  @Get(":id/progress")
  get(@CurrentUser() user: AdultIdentity, @Param("id") id: string) {
    return this.progress.get(user.id, id);
  }
  @Get(":id/learning-report")
  learningReport(
    @CurrentUser() user: AdultIdentity,
    @Param("id") id: string,
    @Query() query: LearningReportQueryDto,
  ) {
    return this.reports.get(user.id, id, query.weekStart);
  }
}
