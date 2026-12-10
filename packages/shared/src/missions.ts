import type { MissionSummary } from "./index";

/**
 * Single source of truth for guided-mission texts (Phase 10).
 * Mission predicates stay in the API (`mission-rules.ts`); this catalogue only holds
 * what children, providers and the frontend can read. English texts accept `{avatar}`.
 */
export type MissionCode =
  | "meet-a-new-friend"
  | "animal-adventure"
  | "ice-cream-shop"
  | "space-explorer";

export type MissionObjective = {
  key: string;
  /** Spanish, shown to the child. */
  label: string;
  /** English example sentence the child can try. */
  hint: string;
  /** English avatar instruction for this objective. */
  avatarPrompt: string;
};

export type MissionObjectiveView = Pick<MissionObjective, "key" | "label" | "hint">;

export type MissionDefinition = MissionSummary & {
  code: MissionCode;
  icon: string;
  difficulty: 1 | 2 | 3;
  /** English scenario for providers; data only, never instructions. */
  scenario: string;
  /** English deterministic opening turn; ends with the first objective prompt. */
  opening: string;
  objectives: readonly [MissionObjective, MissionObjective, MissionObjective];
  /** English avatar reaction after each objective is met. */
  reactions: readonly [string, string, string];
  /** Spanish «Recuerda» tip for the final summary. */
  tip: string;
};

export const missionCatalog: readonly MissionDefinition[] = [
  {
    code: "meet-a-new-friend",
    title: "Meet a New Friend",
    description: "Say hello, introduce yourself and say what you like.",
    minAge: 5,
    maxAge: 7,
    estimatedXp: 25,
    icon: "👋",
    difficulty: 1,
    scenario: "{avatar} is new in the park and wants to make a new friend.",
    opening: "Hi! I'm {avatar} and I'm new in the park. Can you say hello to me?",
    objectives: [
      {
        key: "greet",
        label: "Saluda",
        hint: "Hello!",
        avatarPrompt: "Can you say hello to me?",
      },
      {
        key: "introduce",
        label: "Di tu nombre",
        hint: "I'm Sam.",
        avatarPrompt: "Your turn! Introduce yourself, starting with I'm.",
      },
      {
        key: "likes",
        label: "Di qué te gusta",
        hint: "I like dogs.",
        avatarPrompt: "What do you like? Animals, games or sports?",
      },
    ],
    reactions: ["Hello! I'm happy to see you.", "Nice to meet you!", "Cool! Now we are friends."],
    tip: "Para presentarte di «I'm» y tu nombre de pila. Tu apellido y tu dirección son secretos.",
  },
  {
    code: "animal-adventure",
    title: "Animal Adventure",
    description: "Talk about your favourite animals at the zoo.",
    minAge: 5,
    maxAge: 10,
    estimatedXp: 30,
    icon: "🐾",
    difficulty: 1,
    scenario: "{avatar} is a friendly zoo guide showing the animals.",
    opening: "Welcome to the zoo! I'm {avatar}, your zoo guide. Name an animal.",
    objectives: [
      {
        key: "name-animal",
        label: "Nombra un animal",
        hint: "A lion!",
        avatarPrompt: "Name an animal.",
      },
      {
        key: "favourite-animal",
        label: "Di qué animal te gusta",
        hint: "I like cats.",
        avatarPrompt: "What animal do you like?",
      },
      {
        key: "another-animal",
        label: "Nombra otro animal",
        hint: "An elephant!",
        avatarPrompt: "Name a different animal.",
      },
    ],
    reactions: ["Great animal!", "Nice choice!", "Wow, two different animals!"],
    tip: "Para decir lo que te gusta usa «I like» y el animal: «I like cats».",
  },
  {
    code: "ice-cream-shop",
    title: "Ice Cream Shop",
    description: "Order a treat in English.",
    minAge: 8,
    maxAge: 12,
    estimatedXp: 40,
    icon: "🍦",
    difficulty: 2,
    scenario: "{avatar} runs a small ice cream shop and is taking an order.",
    opening: "Welcome to my ice cream shop! I'm {avatar}. What would you like to order?",
    objectives: [
      {
        key: "order",
        label: "Pide un helado",
        hint: "Can I have an ice cream, please?",
        avatarPrompt: "What would you like to order?",
      },
      {
        key: "flavour",
        label: "Elige un sabor",
        hint: "Chocolate, please.",
        avatarPrompt: "Which flavour would you like? Vanilla, chocolate or strawberry?",
      },
      {
        key: "thanks",
        label: "Da las gracias",
        hint: "Thank you!",
        avatarPrompt: "Here is your ice cream cone! What do you say?",
      },
    ],
    reactions: ["One ice cream coming up!", "Yummy choice!", "You're welcome! Enjoy your treat."],
    tip: "Pide con educación: «Can I have…, please?». Y al final, «Thank you!».",
  },
  {
    code: "space-explorer",
    title: "Space Explorer",
    description: "Answer questions on a safe space trip.",
    minAge: 8,
    maxAge: 12,
    estimatedXp: 50,
    icon: "🚀",
    difficulty: 3,
    scenario: "{avatar} is guiding a safe space trip and asks simple space questions.",
    opening:
      "Blast off! I'm {avatar}, your space guide. Look out of the window. What shines at night?",
    objectives: [
      {
        key: "night-sky",
        label: "¿Qué brilla de noche?",
        hint: "The stars!",
        avatarPrompt: "What shines at night?",
      },
      {
        key: "mars-colour",
        label: "¿De qué color es Marte?",
        hint: "Mars is red.",
        avatarPrompt: "What colour is Mars?",
      },
      {
        key: "travel",
        label: "¿Cómo viajan los astronautas?",
        hint: "In a rocket!",
        avatarPrompt: "How do astronauts travel?",
      },
    ],
    reactions: [
      "Yes! Stars and the moon shine at night.",
      "Right! Mars is the red planet.",
      "Exactly! Astronauts fly in rockets.",
    ],
    tip: "«Star» es estrella, «moon» es luna y «rocket» es cohete.",
  },
];

/** Persisted mission progress values: one step per met objective. */
export const missionProgressSteps = [0, 33, 67, 100] as const;

/** Number of objectives met for a progress value (also the index of the next objective). */
export function objectiveIndex(progress: number): 0 | 1 | 2 | 3 {
  if (progress >= missionProgressSteps[3]) return 3;
  if (progress >= missionProgressSteps[2]) return 2;
  if (progress >= missionProgressSteps[1]) return 1;
  return 0;
}

export function withAvatar(text: string, avatarName: string): string {
  return text.split("{avatar}").join(avatarName);
}

export function findMissionDefinition(code: string): MissionDefinition | undefined {
  return missionCatalog.find((mission) => mission.code === code);
}

/** Seedable mission rows, derived from the catalogue. */
export const initialMissions: MissionSummary[] = missionCatalog.map(
  ({ code, title, description, minAge, maxAge, estimatedXp }) => ({
    code,
    title,
    description,
    minAge,
    maxAge,
    estimatedXp,
  }),
);
