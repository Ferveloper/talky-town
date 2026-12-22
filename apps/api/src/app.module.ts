import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerModule } from "@nestjs/throttler";

import { HealthModule } from "./health/health.module";
import { PrismaModule } from "./prisma/prisma.module";
import { CommonModule } from "./common/common.module";
import { AuthModule } from "./auth/auth.module";
import { ChildProfilesModule } from "./child-profiles/child-profiles.module";
import { AvatarsModule } from "./avatars/avatars.module";
import { MissionsModule } from "./missions/missions.module";
import { ConversationsModule } from "./conversations/conversations.module";
import { AiProvidersModule } from "./ai-providers/ai-providers.module";
import { ProgressModule } from "./progress/progress.module";
import { SpeechModule } from "./speech/speech.module";
import { validateApiConfig } from "./config/api-config";
import { RATE_LIMIT_WINDOW_MS, rateLimit } from "./config/rate-limits";
import { ApiThrottlerGuard } from "./common/api-throttler.guard";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env.local", ".env", "../../.env", "../../.env.example"],
      validate: validateApiConfig,
    }),
    // Per-client limits (in-memory: a single API instance). Routes override `default` with @Throttle.
    ThrottlerModule.forRoot([
      { name: "default", ttl: RATE_LIMIT_WINDOW_MS, limit: () => rateLimit("global") },
    ]),
    PrismaModule,
    HealthModule,
    CommonModule,
    AuthModule,
    ChildProfilesModule,
    AvatarsModule,
    MissionsModule,
    AiProvidersModule,
    ConversationsModule,
    ProgressModule,
    SpeechModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ApiThrottlerGuard }],
})
export class AppModule {}
