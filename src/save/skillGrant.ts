import { award } from "@andornaut/game-kit/runtime/achievements";

import type { AchievementId, SkillId } from "../data/types/index.ts";
import { earnedAt, type Progress } from "../progress/index.ts";
// The progress owning skill. A grant never selects its skill and keeps the current selection.
export function withGrantedSkill(progress: Progress, skill: SkillId): Progress {
  const skills = award([skill], progress.skills);
  const journeyGiftSkills = award([skill], progress.journeyGiftSkills);
  return skills === progress.skills && journeyGiftSkills === progress.journeyGiftSkills
    ? progress
    : { ...progress, journeyGiftSkills, skills };
}
export function skillGrantEffects(
  earned: readonly AchievementId[],
  skillUsed: boolean,
  progress: Progress,
): {
  readonly awarded: readonly AchievementId[];
  readonly skillUsed: boolean;
} {
  const used = skillUsed || progress.activeSkill === "speedy";
  return {
    awarded: earnedAt(earned, "skill", { skillUsed: used, skills: progress.journeyGiftSkills }),
    skillUsed: used,
  };
}
