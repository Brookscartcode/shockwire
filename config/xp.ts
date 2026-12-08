/** XP, levels and rank names (BUILD_PROMPT 8). */
export const maxLevel = 50;

export const rankNames = [
  { fromLevel: 1, name: "Rookie" },
  { fromLevel: 6, name: "Floor runner" },
  { fromLevel: 15, name: "Tape reader" },
  { fromLevel: 30, name: "Market maker" },
  { fromLevel: 45, name: "Legend" },
] as const;

export const xpAwards = {
  readBriefing: 10,
  vote: 5,
  correctPrediction: 25,
  helpfulFeedbackReceived: 20,
  tradeWithThesis: 15,
  lessonPost: 20,
} as const;

/** XP needed to reach `level` from level 1. Gentle curve: 100 × (level − 1)^1.5. */
export function xpForLevel(level: number): number {
  return Math.round(100 * Math.pow(Math.max(0, level - 1), 1.5));
}

export function levelForXp(xp: number): number {
  let level = 1;
  while (level < maxLevel && xpForLevel(level + 1) <= xp) level++;
  return level;
}

export function rankName(level: number): string {
  let name: string = rankNames[0].name;
  for (const r of rankNames) if (level >= r.fromLevel) name = r.name;
  return name;
}
