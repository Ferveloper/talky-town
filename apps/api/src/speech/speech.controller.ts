import { Body, Controller, Get, Param, Post, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiProduces, ApiTags } from "@nestjs/swagger";
import type { AdultIdentity } from "@talkytown/shared";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { SynthesizeSpeechDto } from "./dto/synthesize-speech.dto";
import { SpeechService } from "./speech.service";

type BinaryResponse = {
  status(code: number): BinaryResponse;
  set(headers: Record<string, string>): BinaryResponse;
  send(body: Buffer): void;
};

@ApiTags("speech")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class SpeechController {
  constructor(private readonly speech: SpeechService) {}

  @Get("speech/providers") providers() {
    return this.speech.providers();
  }

  @Post("conversations/sessions/:id/turns/:turnId/speech")
  @ApiProduces("audio/wav", "audio/mpeg")
  @ApiOkResponse({ description: "Synthesized audio for one stored avatar turn; never stored." })
  async speak(
    @CurrentUser() user: AdultIdentity,
    @Param("id") id: string,
    @Param("turnId") turnId: string,
    @Body() input: SynthesizeSpeechDto,
    @Res() response: BinaryResponse,
  ) {
    const audio = await this.speech.speakTurn(user.id, id, turnId, input.provider);
    response
      .status(200)
      .set({
        "Content-Type": audio.mediaType,
        "Content-Length": String(audio.data.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .send(audio.data);
  }
}
