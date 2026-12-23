import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, Length } from "class-validator";
import type { DemoLoginRequest } from "@talkytown/shared";

/** Both fields are only used (and required) when `DEMO_AUTH_MODE=password`. */
export class DemoLoginDto implements DemoLoginRequest {
  @ApiPropertyOptional({ maxLength: 254, description: "Demo adult email (password mode only)." })
  @IsOptional()
  @IsString()
  @Length(1, 254)
  email?: string;

  @ApiPropertyOptional({ maxLength: 256, description: "Demo password (password mode only)." })
  @IsOptional()
  @IsString()
  @Length(1, 256)
  password?: string;
}
