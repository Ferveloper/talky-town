import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AdultIdentity } from "@talkytown/shared";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ProgressService } from "./progress.service";
import { LearningReportService } from "./learning-report.service";
import { SessionHistoryService } from "./session-history.service";
import { LearningReportQueryDto } from "./dto/learning-report-query.dto";
import { ListSessionsQueryDto } from "./dto/list-sessions-query.dto";
@ApiTags("progress")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("child-profiles")
export class ProgressController {
  constructor(
    private readonly progress: ProgressService,
    private readonly reports: LearningReportService,
    private readonly history: SessionHistoryService,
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
  @Get(":id/sessions")
  sessions(
    @CurrentUser() user: AdultIdentity,
    @Param("id") id: string,
    @Query() query: ListSessionsQueryDto,
  ) {
    return this.history.list(user.id, id, query);
  }
}
