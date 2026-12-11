import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { describe, expect, it } from "vitest";
import { SetActiveAiProviderDto } from "../src/ai-providers/dto/set-active-ai-provider.dto";
import { UpdateAiProviderConfigDto } from "../src/ai-providers/dto/update-ai-provider-config.dto";
import { CreateChildProfileDto } from "../src/child-profiles/dto/create-child-profile.dto";
import { ListTurnsQueryDto } from "../src/conversations/dto/list-turns-query.dto";
import { SendMessageDto } from "../src/conversations/dto/send-message.dto";
import { StartSessionDto } from "../src/conversations/dto/start-session.dto";
import { LearningReportQueryDto } from "../src/progress/dto/learning-report-query.dto";
import { ListSessionsQueryDto } from "../src/progress/dto/list-sessions-query.dto";
import { SynthesizeSpeechDto } from "../src/speech/dto/synthesize-speech.dto";

type Ctor<T extends object> = new () => T;
// Same options as the global ValidationPipe in configure-app.ts.
async function check<T extends object>(cls: Ctor<T>, plain: unknown) {
  const instance = plainToInstance(cls, plain);
  const errors = await validate(instance as object, {
    whitelist: true,
    forbidNonWhitelisted: true,
    validationError: { target: false, value: false },
  });
  return { instance, fields: errors.map((error) => error.property).sort() };
}

const uuid = "3f2b8c1e-5d4a-4b7e-9a1c-2d3e4f5a6b7c";
const profile = {
  alias: "Star Explorer",
  age: 9,
  nativeLanguage: "es",
  targetLanguage: "en",
  learningLevel: "hero",
  avatarCode: "luna",
};

type Case = [name: string, plain: unknown, invalid: string[]];
const suites: [string, Ctor<object>, Case[]][] = [
  [
    "SetActiveAiProviderDto",
    SetActiveAiProviderDto,
    [
      ["mock", { providerType: "mock" }, []],
      ["cloud", { providerType: "openai-compatible-cloud" }, []],
      ["unknown type", { providerType: "gpt" }, ["providerType"]],
      ["missing", {}, ["providerType"]],
      ["overposting", { providerType: "mock", apiKey: "x" }, ["apiKey"]],
    ],
  ],
  [
    "UpdateAiProviderConfigDto",
    UpdateAiProviderConfigDto,
    [
      ["valid", { baseUrl: "http://localhost:11434/v1", model: "qwen2.5:3b" }, []],
      ["empty baseUrl", { baseUrl: "", model: "m" }, ["baseUrl"]],
      ["baseUrl too long", { baseUrl: "h".repeat(2049), model: "m" }, ["baseUrl"]],
      ["model with spaces", { baseUrl: "http://x", model: "bad model" }, ["model"]],
      ["model starts with symbol", { baseUrl: "http://x", model: "-m" }, ["model"]],
      ["model too long", { baseUrl: "http://x", model: "m".repeat(201) }, ["model"]],
      ["non-string model", { baseUrl: "http://x", model: 3 }, ["model"]],
      ["overposting", { baseUrl: "http://x", model: "m", apiKey: "secret" }, ["apiKey"]],
    ],
  ],
  [
    "CreateChildProfileDto",
    CreateChildProfileDto,
    [
      ["valid", profile, []],
      ["alias trimmed", { ...profile, alias: "  Sam  " }, []],
      ["age lower bound", { ...profile, age: 5 }, []],
      ["age upper bound", { ...profile, age: 12 }, []],
      ["age too low", { ...profile, age: 4 }, ["age"]],
      ["age too high", { ...profile, age: 13 }, ["age"]],
      ["age not integer", { ...profile, age: 9.5 }, ["age"]],
      ["alias too short", { ...profile, alias: "A" }, ["alias"]],
      ["alias too long", { ...profile, alias: "a".repeat(25) }, ["alias"]],
      ["alias with symbols", { ...profile, alias: "Sam@home" }, ["alias"]],
      ["wrong native language", { ...profile, nativeLanguage: "fr" }, ["nativeLanguage"]],
      ["wrong target language", { ...profile, targetLanguage: "es" }, ["targetLanguage"]],
      ["unknown level", { ...profile, learningLevel: "expert" }, ["learningLevel"]],
      ["empty avatar", { ...profile, avatarCode: "" }, ["avatarCode"]],
      [
        "missing everything",
        {},
        ["age", "alias", "avatarCode", "learningLevel", "nativeLanguage", "targetLanguage"],
      ],
      ["overposting", { ...profile, surname: "Doe", school: "X" }, ["school", "surname"]],
    ],
  ],
  [
    "ListTurnsQueryDto",
    ListTurnsQueryDto,
    [
      ["defaults", {}, []],
      ["numeric string limit", { limit: "100", cursor: "abc" }, []],
      ["limit zero", { limit: "0" }, ["limit"]],
      ["limit over max", { limit: "101" }, ["limit"]],
      ["limit not a number", { limit: "abc" }, ["limit"]],
      ["empty cursor", { cursor: "" }, ["cursor"]],
      ["cursor too long", { cursor: "c".repeat(201) }, ["cursor"]],
      ["overposting", { sort: "desc" }, ["sort"]],
    ],
  ],
  [
    "SendMessageDto",
    SendMessageDto,
    [
      ["valid", { requestId: uuid, message: "I like dogs" }, []],
      ["voice mode", { requestId: uuid, message: "dog", inputMode: "voice" }, []],
      ["500 chars", { requestId: uuid, message: "a".repeat(500) }, []],
      ["501 chars", { requestId: uuid, message: "a".repeat(501) }, ["message"]],
      ["blank after trim", { requestId: uuid, message: "   " }, ["message"]],
      ["bad uuid", { requestId: "nope", message: "dog" }, ["requestId"]],
      ["bad input mode", { requestId: uuid, message: "dog", inputMode: "video" }, ["inputMode"]],
      ["raw audio overposting", { requestId: uuid, message: "dog", audio: "bytes" }, ["audio"]],
      ["missing message", { requestId: uuid }, ["message"]],
    ],
  ],
  [
    "StartSessionDto",
    StartSessionDto,
    [
      ["free talk", { requestId: uuid, childProfileId: "c1", mode: "free-talk" }, []],
      [
        "guided",
        {
          requestId: uuid,
          childProfileId: "c1",
          mode: "guided-mission",
          missionCode: "animal-adventure",
        },
        [],
      ],
      [
        "guided without mission",
        { requestId: uuid, childProfileId: "c1", mode: "guided-mission" },
        ["missionCode"],
      ],
      ["unknown mode", { requestId: uuid, childProfileId: "c1", mode: "quiz" }, ["mode"]],
      ["bad uuid", { requestId: "x", childProfileId: "c1", mode: "free-talk" }, ["requestId"]],
      [
        "empty profile id",
        { requestId: uuid, childProfileId: "", mode: "free-talk" },
        ["childProfileId"],
      ],
      [
        "mission code too long",
        {
          requestId: uuid,
          childProfileId: "c1",
          mode: "guided-mission",
          missionCode: "m".repeat(81),
        },
        ["missionCode"],
      ],
      [
        "overposting",
        { requestId: uuid, childProfileId: "c1", mode: "free-talk", avatarCode: "luna" },
        ["avatarCode"],
      ],
    ],
  ],
  [
    "LearningReportQueryDto",
    LearningReportQueryDto,
    [
      ["empty", {}, []],
      ["week start", { weekStart: "2026-12-07" }, []],
      ["non-string", { weekStart: 20261207 }, ["weekStart"]],
      ["overposting", { childId: "x" }, ["childId"]],
    ],
  ],
  [
    "ListSessionsQueryDto",
    ListSessionsQueryDto,
    [
      ["defaults", {}, []],
      ["valid", { limit: "20", cursor: "s1" }, []],
      ["limit zero", { limit: "0" }, ["limit"]],
      ["limit over max", { limit: "101" }, ["limit"]],
      ["fractional limit", { limit: "1.5" }, ["limit"]],
      ["empty cursor", { cursor: "" }, ["cursor"]],
      ["overposting", { order: "asc" }, ["order"]],
    ],
  ],
  [
    "SynthesizeSpeechDto",
    SynthesizeSpeechDto,
    [
      ["kokoro", { provider: "kokoro" }, []],
      ["pocket", { provider: "pocket" }, []],
      ["edge", { provider: "edge" }, []],
      ["unknown provider", { provider: "azure" }, ["provider"]],
      ["missing", {}, ["provider"]],
      ["overposting", { provider: "edge", text: "free text" }, ["text"]],
    ],
  ],
];

describe.each(suites)("%s", (_name, cls, cases) => {
  it.each(cases)("%s", async (_case, plain, invalid) => {
    expect((await check(cls, plain)).fields).toEqual([...invalid].sort());
  });
});

describe("DTO transformations", () => {
  it("trims the alias and the message before validating", async () => {
    expect(
      (await check(CreateChildProfileDto, { ...profile, alias: "  Sam  " })).instance,
    ).toMatchObject({
      alias: "Sam",
    });
    expect(
      (await check(SendMessageDto, { requestId: uuid, message: "  dog  " })).instance,
    ).toMatchObject({ message: "dog", inputMode: "text" });
  });
  it("applies pagination defaults and numeric coercion", async () => {
    expect((await check(ListTurnsQueryDto, {})).instance).toMatchObject({ limit: 50 });
    expect((await check(ListSessionsQueryDto, { limit: "7" })).instance).toMatchObject({
      limit: 7,
    });
    expect((await check(ListSessionsQueryDto, {})).instance).toMatchObject({ limit: 20 });
  });
});
