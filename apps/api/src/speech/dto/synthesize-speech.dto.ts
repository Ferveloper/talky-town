import { ApiProperty } from "@nestjs/swagger";
import { IsIn } from "class-validator";
import { serverSpeechProviders, type ServerSpeechProvider } from "@talkytown/shared";

export class SynthesizeSpeechDto {
  @ApiProperty({ enum: serverSpeechProviders })
  @IsIn(serverSpeechProviders)
  provider!: ServerSpeechProvider;
}
