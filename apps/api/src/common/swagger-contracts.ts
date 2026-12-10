import type { OpenAPIObject } from "@nestjs/swagger";
import type { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";
const text: SchemaObject = { type: "string" };
const integer: SchemaObject = { type: "integer" };
const nonnegativeInteger: SchemaObject = { type: "integer", minimum: 0 };
const boolean: SchemaObject = { type: "boolean" };
const date: SchemaObject = { type: "string", format: "date-time" };
const ref = (name: string) => ({ $ref: "#/components/schemas/" + name });
const array = (items: SchemaObject | { $ref: string }): SchemaObject => ({ type: "array", items });
const object = (
  properties: NonNullable<SchemaObject["properties"]>,
  required = Object.keys(properties),
): SchemaObject => ({ type: "object", properties, required });
const items = (name: string) => object({ items: array(ref(name)) });
export function attachResponseContracts(document: OpenAPIObject) {
  const sessionProperties: NonNullable<SchemaObject["properties"]> = {
    id: text,
    childProfileId: text,
    avatarCode: { ...text, nullable: true },
    missionCode: { ...text, nullable: true },
    mode: { type: "string", enum: ["free-talk", "guided-mission"] },
    status: { type: "string", enum: ["active", "completed", "abandoned"] },
    missionProgress: { type: "integer", minimum: 0, maximum: 100 },
    xpEarned: nonnegativeInteger,
    aiProviderType: {
      type: "string",
      enum: ["mock", "openai-compatible-cloud", "local-openai-compatible"],
      nullable: true,
    },
    aiModel: { ...text, nullable: true },
    startedAt: date,
    endedAt: { ...date, nullable: true },
  };
  const schemas: Record<string, SchemaObject> = {
    AdultIdentity: object({
      id: text,
      displayAlias: text,
      role: { type: "string", enum: ["adult"] },
    }),
    DemoLoginResponse: object({
      accessToken: text,
      tokenType: { type: "string", enum: ["Bearer"] },
      expiresIn: { type: "integer", example: 7200 },
      user: ref("AdultIdentity"),
    }),
    ApiChildProfile: object({
      id: text,
      alias: text,
      age: integer,
      ageBand: { type: "string", enum: ["5-7", "8-10", "11-12"] },
      nativeLanguage: text,
      targetLanguage: text,
      learningLevel: { type: "string", enum: ["starter", "explorer", "hero"] },
      avatarCode: { ...text, nullable: true },
      xpTotal: nonnegativeInteger,
      gamificationLevel: { type: "integer", minimum: 1 },
      streakDays: nonnegativeInteger,
    }),
    ApiAvatar: object({ code: text, name: text, personality: text }),
    ApiMissionObjective: object({
      key: text,
      label: { ...text, description: "Spanish objective label for the child." },
      hint: { ...text, description: "English example sentence." },
    }),
    ApiMission: object({
      id: text,
      code: text,
      title: text,
      description: text,
      minAge: integer,
      maxAge: integer,
      estimatedXp: integer,
      icon: text,
      difficulty: { type: "integer", enum: [1, 2, 3] },
      objectives: array(ref("ApiMissionObjective")),
    }),
    ApiCorrection: object({ needed: boolean, corrected: text, explanation: text }, ["needed"]),
    ApiTurn: object({
      id: text,
      role: { type: "string", enum: ["child", "avatar", "system"] },
      content: text,
      inputMode: { type: "string", enum: ["text", "voice"] },
      correction: ref("ApiCorrection"),
      xpAwarded: integer,
      createdAt: date,
    }),
    ApiSession: object(sessionProperties),
    ApiEndSession: object({
      ...sessionProperties,
      completionRewardXp: {
        type: "integer",
        minimum: 0,
        description:
          "Total completion reward already recorded for this session, including on replay.",
      },
    }),
    ApiSessionSummary: object({
      session: ref("ApiSession"),
      practiceXp: nonnegativeInteger,
      completionRewardXp: nonnegativeInteger,
      practicedWords: {
        ...array(text),
        description: "Canonical vocabulary from accepted child turns; never free turn text.",
      },
      badgesEarned: array(
        object({ code: text, title: text, description: text, icon: text, awardedAt: date }),
      ),
      mission: {
        ...object({
          code: {
            type: "string",
            enum: ["meet-a-new-friend", "animal-adventure", "ice-cream-shop", "space-explorer"],
          },
          title: text,
          icon: text,
          completed: boolean,
          tip: text,
          objectives: array({
            allOf: [ref("ApiMissionObjective"), object({ met: boolean })],
          }),
        }),
        nullable: true,
        description: "Null for free talk.",
      },
    }),
    ApiSafety: object(
      {
        flagged: boolean,
        reason: {
          ...text,
          description: "Controlled safety code. Blocked operations grant no learning rewards.",
        },
      },
      ["flagged"],
    ),
    ApiMessage: object({
      childTurn: { allOf: [ref("ApiTurn")], nullable: true },
      avatarTurn: ref("ApiTurn"),
      xpAwarded: integer,
      practicedVocabulary: array(text),
      awardedBadges: array(text),
      safety: ref("ApiSafety"),
      session: ref("ApiSession"),
    }),
    ApiVocabulary: object({
      id: text,
      childProfileId: text,
      language: text,
      term: text,
      normalizedTerm: text,
      practiceCount: integer,
      successfulUseCount: integer,
      firstSeenAt: date,
      lastPracticedAt: date,
    }),
    ApiLevelProgress: object({
      xpIntoLevel: { type: "integer", minimum: 0, maximum: 49 },
      xpToNextLevel: { type: "integer", minimum: 1, maximum: 50 },
      xpPerLevel: { type: "integer", enum: [50] },
    }),
    ApiBadgeCatalogItem: object({
      code: text,
      title: text,
      description: text,
      icon: text,
      unlocked: boolean,
      awardedAt: { ...date, nullable: true },
    }),
    ApiProgress: object({
      childProfileId: text,
      learningLevel: { type: "string", enum: ["starter", "explorer", "hero"] },
      streakDays: nonnegativeInteger,
      xpTotal: nonnegativeInteger,
      gamificationLevel: { type: "integer", minimum: 1 },
      levelProgress: ref("ApiLevelProgress"),
      practiceTimezone: { type: "string", enum: ["Europe/Madrid"] },
      badgeCatalog: array(ref("ApiBadgeCatalogItem")),
      completedSessions: integer,
      completedMissionCount: integer,
      completedMissionCodes: array(text),
      badges: array(object({ code: text, title: text, awardedAt: date })),
      vocabulary: array(ref("ApiVocabulary")),
      lastPracticedAt: { ...date, nullable: true },
      recentSessions: array(ref("ApiSession")),
    }),
    ApiProviderConfig: object(
      {
        providerType: text,
        baseUrl: { ...text, nullable: true },
        model: { ...text, nullable: true },
        active: boolean,
        configured: boolean,
        credentialsConfigured: boolean,
        configurationError: text,
      },
      ["providerType", "baseUrl", "model", "active", "configured", "credentialsConfigured"],
    ),
    ApiProviderTest: object({
      providerType: text,
      model: text,
      available: { type: "boolean", enum: [true] },
      latencyMs: integer,
    }),
    ApiProviders: object(
      {
        activeProvider: {
          type: "string",
          enum: ["mock", "openai-compatible-cloud", "local-openai-compatible"],
          nullable: true,
        },
        selectionError: text,
        items: array({
          allOf: [ref("ApiProviderConfig"), object({ executable: boolean, activatable: boolean })],
        }),
      },
      ["activeProvider", "items"],
    ),
    ApiError: object(
      {
        code: text,
        activeSessionCount: integer,
        fields: array(object({ field: text, rules: array(text) })),
      },
      ["code"],
    ),
  };
  document.components ??= {};
  document.components.schemas = { ...document.components.schemas, ...schemas };
  const routes: [string, "get" | "post" | "put", SchemaObject | { $ref: string }, string][] = [
    ["/auth/demo", "post", ref("DemoLoginResponse"), "200"],
    ["/auth/me", "get", ref("AdultIdentity"), "200"],
    ["/child-profiles", "get", items("ApiChildProfile"), "200"],
    ["/child-profiles", "post", ref("ApiChildProfile"), "201"],
    ["/child-profiles/{id}", "get", ref("ApiChildProfile"), "200"],
    ["/child-profiles/{id}/missions", "get", items("ApiMission"), "200"],
    ["/avatars", "get", items("ApiAvatar"), "200"],
    [
      "/conversations/sessions",
      "post",
      object({ session: ref("ApiSession"), openingTurn: ref("ApiTurn") }),
      "201",
    ],
    ["/conversations/sessions/{id}", "get", ref("ApiSession"), "200"],
    [
      "/conversations/sessions/{id}/turns",
      "get",
      object({ items: array(ref("ApiTurn")), nextCursor: { ...text, nullable: true } }),
      "200",
    ],
    ["/conversations/sessions/{id}/messages", "post", ref("ApiMessage"), "200"],
    ["/conversations/sessions/{id}/end", "post", ref("ApiEndSession"), "200"],
    ["/conversations/sessions/{id}/summary", "get", ref("ApiSessionSummary"), "200"],
    ["/child-profiles/{id}/progress", "get", ref("ApiProgress"), "200"],
    ["/ai-providers", "get", ref("ApiProviders"), "200"],
    ["/ai-providers/active", "put", ref("ApiProviders"), "200"],
    ["/ai-providers/{providerType}/config", "put", ref("ApiProviderConfig"), "200"],
    ["/ai-providers/{providerType}/test", "post", ref("ApiProviderTest"), "200"],
  ];
  for (const [path, method, schema, status] of routes) {
    const operation = document.paths[path]?.[method];
    if (!operation) continue;
    operation.responses[status] = {
      description: "Successful operation",
      content: { "application/json": { schema } },
    };
    if (path === "/conversations/sessions" && method === "post")
      operation.responses["200"] = {
        description: "Idempotent session replay",
        content: { "application/json": { schema } },
      };
    for (const code of ["400", "401", "404", "409", "422", "429", "502", "503", "504"])
      operation.responses[code] = {
        description:
          code === "409"
            ? "Controlled conflict; SAFETY_REVIEW_REQUIRED prevents disclosure of detectable unsafe historical turns or aliases. Metadata and session termination remain available."
            : "Controlled error; no raw input",
        content: { "application/json": { schema: ref("ApiError") } },
      };
  }
}
