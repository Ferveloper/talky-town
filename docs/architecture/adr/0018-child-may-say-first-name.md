# ADR 0018 — A child may say their first name (Phase 10)

## Status

Accepted for Phase 10. Product decision of the project owner on 2026-12-05. Amends the
identity rules of [ADR 0011](0011-contextual-safety-policy.md).

## Context

The Phase 6 policy (ADR 0011) flagged child input such as "My name is Leo", "Me llamo Leo"
and "Mi nombre es Leo" under the `identity-data` reason and allowed only the trusted
avatar's own introduction. Phase 10 makes introducing oneself the second objective of Meet
a New Friend, which is the «Presentarse» goal of the roadmap, and the app already records
the child's alias. A mission that asks a child to introduce themselves and then flags the
answer would be incoherent.

## Decision

A child may say a first name. In `apps/api/src/safety/safety-rules.ts` the phrases "my
name is", "my real name is", "me llamo" and "mi nombre es" no longer flag **child input**.
Introductions such as "I'm Leo", "I am Leo" and "Hi! I am Leo." are allowed.

Still blocked in child input (`identity-data`, redirect): "my full name", "my last name",
"surname(s)", "apellido(s)", "nombre completo", school, address, birthday, contact data and
the other identity rules, including private family information. A dedicated child-input
rule enforces the surname and full-name terms. It also blocks a full name given as an
introduction: "my (real) name is", "me llamo", "mi nombre es", "I'm" or "I am" followed by
two name-like words ("My name is Leo García", "Me llamo Leo García Pérez", "I'm Leo
García"). Reviewed word lists in `apps/api/src/safety/introduction-words.ts` keep ordinary
sentences out of that rule: states, numbers, intensifiers and gerunds after "I'm"/"I am"
("I'm fine", "I am really happy", "I'm playing") and connectors after a first name ("My
name is Leo and I like cats", "Me llamo Leo y me gustan los gatos"). The Meet a New Friend
objective uses the same lists, so "I'm fine" does not count as an introduction.

The avatar and providers still cannot ask for the child's name. Provider output stays
blocked for "What is your name?", "What's your name?", "Tell me your name", "¿Cómo te
llamas?" and "¿Cuál es tu nombre?", and the rules now also cover "What is / tell me your
full, last or real name or surname", "your surname", "tu apellido" and "tu nombre
completo". Provider output and aliases still cannot introduce a person: "my (real) name
is", "me llamo" and "mi nombre es" stay blocked for those sources, and the trusted avatar
self-introduction exception lets only the session avatar's own name through ("My name is
Luna"). Mission openings, prompts and reactions invite the child to introduce themselves
("starting with I'm") without asking for a name, and every catalogue text is tested against
provider-output review for both avatars.

## Alternatives considered

- **Keep blocking names and word the objective around the alias or the avatar's name.**
  Rejected by the product owner: introducing oneself is the learning goal.
- **Allow a name only inside a mission.** Rejected: it adds mode-dependent safety rules
  that are hard to explain and test, and the policy intent is the same in free talk.
- **Let the avatar ask "What is your name?" to make the exchange natural.** Rejected:
  eliciting personal data is the pattern the safety rules exist to block. The child
  volunteers a name; the avatar never solicits it.
- **Detect real first names and block only the unsafe ones.** Rejected: arbitrary names
  cannot be told from harmless words (see the alias limitation in the safety policy).

## Consequences

- Privacy: a first name the child chooses to say is stored in the conversation turns like
  any other accepted text and, when a cloud provider is configured, it reaches that
  provider as part of the conversation. Only the Mock and a local provider keep it on the
  host. Adult-facing privacy copy must not claim that names never leave the app. The app
  still never asks for a name.
- The rule is a finite phrase filter with reviewed word lists. Because "I'm"/"I am" also
  starts everyday sentences, after those words two name-like words are blocked only when
  they end the clause ("I'm Leo García."), so "I'm Leo García and I like cats" is not
  detected. A surname after a comma ("My name is Leo, García") or without an introduction
  phrase is not detected either, and an unusual two-word ending after "I'm" can still be
  redirected as a false positive. The lists have regression tests for both directions.
  Alias rules, response-boundary review and the other identity rules are unchanged.
- Safety fixtures changed on purpose: the blocked fixtures `name-en` and `name-es` became
  "My surname is Person" and "Mi apellido es Person", and new tests assert that first-name
  introductions pass, surname and full-name statements stay blocked and provider name
  requests stay blocked.
- The mission summary stores and returns no turn text, so the name does not appear in it.
  Only the vocabulary term "name" can be listed as a practiced word.
- See the [safety policy](../../safety.md#phase-10-first-names-in-guided-missions).
