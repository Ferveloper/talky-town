import { Injectable } from "@nestjs/common";
import type { ServerSpeechProvider } from "@talkytown/shared";
import { isReviewedSafetyResponse, safetyResponseLocale } from "@talkytown/shared";
import { PrismaService } from "../prisma/prisma.service";
import { fail } from "../common/api-error";
import { turnResponse } from "../common/response-mappers";
import { SafetyService } from "../safety/safety.service";
import { ConversationStoreService } from "../conversations/conversation-store.service";
import { SpeechClient } from "./speech-client.service";

@Injectable()
export class SpeechService {
  constructor(
    private readonly db: PrismaService,
    private readonly store: ConversationStoreService,
    private readonly safety: SafetyService,
    private readonly client: SpeechClient,
  ) {}

  providers() {
    return this.client.providers().then((items) => ({ items }));
  }

  /**
   * Speak one stored avatar turn. The browser sends only identifiers: text always comes
   * from PostgreSQL after ownership and response-boundary safety checks, so the sidecar can
   * never be used to voice arbitrary or unscreened content. Nothing is persisted.
   * Reviewed safety responses (distress, self-harm, bullying…) are never sent to a cloud
   * voice: they may reveal a child's disclosure by context. `signal` aborts the sidecar
   * call when the client disconnects.
   */
  async speakTurn(
    userId: string,
    sessionId: string,
    turnId: string,
    provider: ServerSpeechProvider,
    signal?: AbortSignal,
  ) {
    const session = await this.store.read(userId, sessionId);
    const turn = await this.db.conversationTurn.findFirst({ where: { id: turnId, sessionId } });
    if (!turn) fail(404, "TURN_NOT_FOUND");
    if (turn.role !== "avatar") fail(422, "TURN_NOT_SPEAKABLE");
    this.safety.assertReturnedTurnsSafe([turnResponse(turn)], session.avatar?.name);
    if (provider === "edge" && isReviewedSafetyResponse(turn.content))
      fail(422, "SPEECH_CLOUD_NOT_ALLOWED");
    return this.client.synthesize(
      {
        provider,
        // Presentation locale only: the reviewed Spanish safety catalogue, otherwise English.
        locale: safetyResponseLocale(turn.content) ?? "en",
        avatar: session.avatar?.code ?? "luna",
        text: turn.content,
      },
      signal,
    );
  }
}
