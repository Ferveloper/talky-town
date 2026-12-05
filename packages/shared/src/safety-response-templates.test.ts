import { describe, expect, it } from "vitest";
import { isReviewedSafetyResponse, reviewedSafetyResponses, SAFE_REDIRECTION } from "./index";

describe("reviewed safety response detection", () => {
  it("recognizes every reviewed template in every age band", () => {
    for (const bands of Object.values(reviewedSafetyResponses))
      for (const text of Object.values(bands)) expect(isReviewedSafetyResponse(text)).toBe(true);
    expect(isReviewedSafetyResponse(SAFE_REDIRECTION)).toBe(true);
  });

  it("does not match ordinary or near-miss replies", () => {
    expect(isReviewedSafetyResponse("Great job! What is your favourite animal?")).toBe(false);
    expect(isReviewedSafetyResponse(`${SAFE_REDIRECTION} `)).toBe(false);
    expect(isReviewedSafetyResponse("")).toBe(false);
  });
});
