import { Body, Controller, Get, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { AdultIdentity } from "@talkytown/shared";
import { AuthService } from "./auth.service";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { CurrentUser } from "./current-user.decorator";
import { DemoLoginDto } from "./dto/demo-login.dto";
import { RATE_LIMIT_WINDOW_MS, rateLimit } from "../config/rate-limits";
@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Get("demo/mode")
  @ApiOperation({ summary: "How the demo login authenticates: open or password" })
  demoMode() {
    return this.auth.modeResponse();
  }

  @Post("demo")
  @HttpCode(200)
  @Throttle({ default: { limit: () => rateLimit("login"), ttl: RATE_LIMIT_WINDOW_MS } })
  @ApiOperation({
    summary: "Enter the seeded fictional demo account",
    description:
      "Open mode takes no body. Password mode requires the demo email and password and answers 401 INVALID_CREDENTIALS for any mismatch. Limited per client.",
  })
  demo(@Body() body?: DemoLoginDto) {
    return this.auth.demo(body);
  }
  @Get("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  me(@CurrentUser() user: AdultIdentity) {
    return user;
  }
}
