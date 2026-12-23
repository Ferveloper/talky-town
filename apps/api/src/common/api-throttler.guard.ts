import { Injectable } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import { fail } from "./api-error";

/** Throttled requests use the existing error envelope; Retry-After is set by the base guard. */
@Injectable()
export class ApiThrottlerGuard extends ThrottlerGuard {
  protected override throwThrottlingException(): Promise<void> {
    return fail(429, "RATE_LIMITED");
  }
}
