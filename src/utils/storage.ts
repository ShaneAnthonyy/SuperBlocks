import type { LevelStats, PlayerProgress } from '../types/game';
import { TOTAL_LEVELS } from '../engine/levels';

const STORAGE_KEY = 'super_blocks_progress_v1';

export function createDefaultProgress(): PlayerProgress {
  return {
    highestUnlockedLevel: 1,
    highestCompletedLevel: 0,
    totalCompletedLevels: 0,
    totalAttempts: 0,
    soundEnabled: true,
    levelStats: {},
  };
}

export function loadProgress(): PlayerProgress {
  if (typeof window === 'undefined') {
    return createDefaultProgress();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgress();

    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const levelStats: Record<number, LevelStats> = {};

    if (parsed.levelStats && typeof parsed.levelStats === 'object') {
      for (const [key, stat] of Object.entries(parsed.levelStats)) {
        const lvl = Number(key);
        if (!Number.isInteger(lvl) || lvl < 1 || lvl > TOTAL_LEVELS || !stat) continue;
        levelStats[lvl] = {
          levelNumber: lvl,
          completed: Boolean(stat.completed),
          attempts: Math.max(0, Number(stat.attempts) || 0),
          completions: Math.max(0, Number(stat.completions) || 0),
          bestTimeSeconds:
            typeof stat.bestTimeSeconds === 'number' && Number.isFinite(stat.bestTimeSeconds)
              ? Math.max(0, Math.floor(stat.bestTimeSeconds))
              : null,
          lastPlayedAt: typeof stat.lastPlayedAt === 'string' ? stat.lastPlayedAt : null,
        };
      }
    }

    const completedLevels = Object.values(levelStats).filter((s) => s.completed);
    const highestCompletedFromStats = completedLevels.reduce(
      (max, s) => Math.max(max, s.levelNumber),
      0
    );

    const highestCompletedLevel = Math.max(
      0,
      Math.min(TOTAL_LEVELS, Number(parsed.highestCompletedLevel) || highestCompletedFromStats)
    );
    const highestUnlockedLevel = Math.max(
      1,
      Math.min(
        TOTAL_LEVELS,
        Math.max(Number(parsed.highestUnlockedLevel) || 1, highestCompletedLevel + 1)
      )
    );

    return {
      highestUnlockedLevel,
      highestCompletedLevel,
      totalCompletedLevels: completedLevels.length,
      totalAttempts: Math.max(0, Number(parsed.totalAttempts) || 0),
      soundEnabled: parsed.soundEnabled !== false,
      levelStats,
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota or private-browsing storage errors gracefully
  }
}

export function clearProgress(): PlayerProgress {
  const fresh = createDefaultProgress();
  saveProgress(fresh);
  return fresh;
}
