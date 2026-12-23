import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { createHash, timingSafeEqual } from "node:crypto";
import type {
  AdultIdentity,
  DemoAuthMode,
  DemoAuthModeResponse,
  DemoLoginResponse,
} from "@talkytown/shared";
import { PrismaService } from "../prisma/prisma.service";
import { fail } from "../common/api-error";
import { DemoLoginDto } from "./dto/demo-login.dto";
import { verifyPassword } from "./password-hash";

const DEFAULT_DEMO_EMAIL = "demo@talkytown.local";
// Well-formed hash nobody can match: wrong emails still pay for one verification.
const DECOY_HASH =
  "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";

function digest(value: string) {
  return createHash("sha256").update(value.trim().toLowerCase()).digest();
}
@Injectable()
export class AuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}
  mode(): DemoAuthMode {
    return this.config.get("DEMO_AUTH_MODE") === "password" ? "password" : "open";
  }

  modeResponse(): DemoAuthModeResponse {
    return { mode: this.mode() };
  }

  /** Wrong email, wrong password and missing fields all end in the same generic error. */
  private async checkCredentials(email: string, input: DemoLoginDto) {
    const stored = this.config.get<string>("DEMO_PASSWORD_HASH");
    const emailMatches = timingSafeEqual(digest(input.email ?? ""), digest(email));
    // Always verify, even for a wrong email, so timing does not reveal which part failed.
    const passwordMatches = await verifyPassword(input.password ?? "", stored || DECOY_HASH);
    if (!emailMatches || !passwordMatches || !input.password || !stored)
      fail(401, "INVALID_CREDENTIALS");
  }

  async demo(input: DemoLoginDto = {}): Promise<DemoLoginResponse> {
    if (this.config.get("DEMO_AUTH_ENABLED") === "false") fail(404, "DEMO_AUTH_DISABLED");
    const email = this.config.get<string>("DEMO_USER_EMAIL") ?? DEFAULT_DEMO_EMAIL;
    if (this.mode() === "password") await this.checkCredentials(email, input);
    else if (input.email !== undefined || input.password !== undefined)
      fail(400, "VALIDATION_ERROR");
    const user = await this.db.user.findUnique({ where: { email } });
    if (!user || user.role !== "adult") fail(503, "DEMO_SEED_REQUIRED");
    const identity: AdultIdentity = { id: user.id, displayAlias: user.displayAlias, role: "adult" };
    return {
      accessToken: await this.jwt.signAsync({ sub: user.id, role: "adult" }),
      tokenType: "Bearer",
      expiresIn: 7200,
      user: identity,
    };
  }
  async authenticate(token: string): Promise<AdultIdentity> {
    let subject: string;
    try {
      const claims = await this.jwt.verifyAsync<{ sub: string; role: string }>(token, {
        algorithms: ["HS256"],
        issuer: "talkytown-api",
        audience: "talkytown-demo",
      });
      if (typeof claims.sub !== "string" || claims.role !== "adult") fail(401, "UNAUTHORIZED");
      subject = claims.sub;
    } catch {
      return fail(401, "UNAUTHORIZED");
    }
    const user = await this.db.user.findUnique({ where: { id: subject } });
    if (!user || user.role !== "adult") fail(401, "UNAUTHORIZED");
    return { id: user.id, displayAlias: user.displayAlias, role: "adult" };
  }
}
