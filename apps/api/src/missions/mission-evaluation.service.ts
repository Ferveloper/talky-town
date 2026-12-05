import { Injectable } from "@nestjs/common";
import {
  findMissionDefinition,
  missionProgressSteps,
  objectiveIndex,
  withAvatar,
  type MissionCode,
  type MissionDefinition,
  type MissionObjective,
} from "@talkytown/shared";
import type { ConversationRequest } from "@talkytown/ai-core";
import { fail } from "../common/api-error";
import { missionRules, type MissionPredicate } from "./mission-rules";
export const missionCompletedPrompt = "Great work! You completed the mission.";
type MissionProviderContext = Required<
  Pick<ConversationRequest, "missionObjective" | "missionPrompt" | "missionContext">
>;
@Injectable()
export class MissionEvaluationService {
  /**
   * Provider context for one turn. `reaction` appears only when the server's own
   * evaluation advanced progress in this turn; providers never decide progress.
   */
  context(
    code: string,
    currentProgress: number,
    projectedProgress: number,
    avatarName: string,
  ): MissionProviderContext {
    const definition = this.definition(code);
    const advanced = this.step(projectedProgress) > this.step(currentProgress);
    return {
      missionObjective: this.prompt(code, currentProgress, avatarName),
      missionPrompt: this.prompt(code, projectedProgress, avatarName),
      missionContext: {
        code: definition.code,
        scenario: withAvatar(definition.scenario, avatarName),
        ...(advanced
          ? {
              reaction: withAvatar(
                (definition.reactions as readonly string[])[objectiveIndex(currentProgress)]!,
                avatarName,
              ),
            }
          : {}),
      },
    };
  }
  opening(code: string, avatarName: string): string {
    return withAvatar(this.definition(code).opening, avatarName);
  }
  prompt(code: string, progress: number, avatarName = ""): string {
    const definition = this.definition(code);
    const index = this.step(progress);
    const objective = (definition.objectives as readonly MissionObjective[])[index];
    return objective ? withAvatar(objective.avatarPrompt, avatarName) : missionCompletedPrompt;
  }
  evaluate(code: string, progress: number, message: string, acceptedHistory: string[]) {
    const predicates = this.rule(this.definition(code).code);
    const index = this.step(progress);
    const predicate = (predicates as readonly MissionPredicate[])[index];
    const advances = Boolean(predicate?.(message, acceptedHistory));
    return {
      progress: advances ? missionProgressSteps[index + 1]! : progress,
      completed: advances && index === 2,
    };
  }
  private definition(code: string): MissionDefinition {
    const definition = findMissionDefinition(code);
    if (!definition) fail(422, "MISSION_ENGINE_UNAVAILABLE");
    return definition;
  }
  private rule(code: MissionCode) {
    const rule = missionRules[code];
    if (!rule) fail(422, "MISSION_ENGINE_UNAVAILABLE");
    return rule;
  }
  private step(progress: number): 0 | 1 | 2 | 3 {
    const index = missionProgressSteps.indexOf(progress as 0 | 33 | 67 | 100);
    if (index < 0) fail(422, "MISSION_PROGRESS_INVALID");
    return index as 0 | 1 | 2 | 3;
  }
}
