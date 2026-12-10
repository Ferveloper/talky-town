import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";
export class LearningReportQueryDto {
  /** Calendar checks (real Monday, not a future week) return INVALID_WEEK_START. */
  @ApiPropertyOptional({
    format: "date",
    example: "2026-12-07",
    description: "Monday (YYYY-MM-DD) in Europe/Madrid; defaults to the current week.",
  })
  @IsOptional()
  @IsString()
  weekStart?: string;
}
