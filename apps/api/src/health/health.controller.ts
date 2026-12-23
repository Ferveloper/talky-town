import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { fail } from "../common/api-error";
import { PrismaService } from "../prisma/prisma.service";

// Probes run on a schedule and must not use up a client's request budget.
@SkipThrottle()
@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  @ApiOkResponse({
    schema: {
      example: {
        status: "ok",
        service: "talkytown-api",
      },
    },
  })
  getHealth() {
    return {
      status: "ok",
      service: "talkytown-api",
    } as const;
  }

  @Get("ready")
  @ApiOkResponse({
    schema: { example: { status: "ready", service: "talkytown-api", database: "up" } },
  })
  @ApiServiceUnavailableResponse({ schema: { example: { code: "DATABASE_UNAVAILABLE" } } })
  async getReady() {
    try {
      await this.db.$queryRaw`SELECT 1`;
    } catch {
      // Never expose connection details to a probe.
      fail(503, "DATABASE_UNAVAILABLE");
    }
    return { status: "ready", service: "talkytown-api", database: "up" } as const;
  }
}
