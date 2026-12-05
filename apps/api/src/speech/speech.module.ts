import { Module } from "@nestjs/common";
import { ConversationsModule } from "../conversations/conversations.module";
import { SafetyModule } from "../safety/safety.module";
import { SpeechClient } from "./speech-client.service";
import { SpeechController } from "./speech.controller";
import { SpeechService } from "./speech.service";

@Module({
  imports: [ConversationsModule, SafetyModule],
  controllers: [SpeechController],
  providers: [SpeechService, SpeechClient],
})
export class SpeechModule {}
