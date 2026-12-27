export const MAX_UC_LEVEL = 67;

export type UcLevelProgress = {
  level: number;
  currentThreshold: number;
  nextThreshold: number | null;
  progress: number;
  hue: number;
};

export function ucThresholdForLevel(level: number): number {
  if (level <= 1) return 0;
  if (level === 2) return 100;
  return 600 + (level - 3) * 1000;
}

export function getUcLevelProgress(totalUc: number): UcLevelProgress {
  const safeTotal = Math.max(0, Math.floor(totalUc));
  let level = 1;

  while (
    level < MAX_UC_LEVEL &&
    safeTotal >= ucThresholdForLevel(level + 1)
  ) {
    level += 1;
  }

  const currentThreshold = ucThresholdForLevel(level);
  const nextThreshold =
    level < MAX_UC_LEVEL ? ucThresholdForLevel(level + 1) : null;
  const progress =
    nextThreshold === null
      ? 1
      : Math.min(
          1,
          Math.max(
            0,
            (safeTotal - currentThreshold) / (nextThreshold - currentThreshold),
          ),
        );

  return {
    level,
    currentThreshold,
    nextThreshold,
    progress,
    hue: Math.round((335 + (level - 1) * 137.508) % 360),
  };
}
