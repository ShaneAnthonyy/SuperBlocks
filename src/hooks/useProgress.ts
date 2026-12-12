import { useCallback, useEffect, useState } from 'react';
import type { LevelStats, PlayerProgress } from '../types/game';
import { TOTAL_LEVELS } from '../engine/levels';
import {
  clearProgress,
  loadProgress,
  PROGRESS_STORAGE_KEY,
  saveProgress,
} from '../utils/storage';

export function useProgress() {
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Keep unlocked levels & stats synced across multiple open tabs
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === PROGRESS_STORAGE_KEY) {
        setProgress(loadProgress());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const recordAttempt = useCallback((levelNumber: number) => {
    setProgress((prev) => {
      const existing: LevelStats = prev.levelStats[levelNumber] ?? {
        levelNumber,
        completed: false,
        attempts: 0,
        completions: 0,
        bestTimeSeconds: null,
        bestStars: 0,
        lastPlayedAt: null,
      };
      return {
        ...prev,
        totalAttempts: prev.totalAttempts + 1,
        levelStats: {
          ...prev.levelStats,
          [levelNumber]: {
            ...existing,
            attempts: existing.attempts + 1,
            lastPlayedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  const recordCompletion = useCallback(
    (levelNumber: number, elapsedSeconds: number, stars: 1 | 2 | 3 = 1) => {
      setProgress((prev) => {
        const existing: LevelStats = prev.levelStats[levelNumber] ?? {
          levelNumber,
          completed: false,
          attempts: 1,
          completions: 0,
          bestTimeSeconds: null,
          bestStars: 0,
          lastPlayedAt: null,
        };

        const safeTime = Math.max(1, Math.floor(elapsedSeconds));
        const bestTimeSeconds =
          existing.bestTimeSeconds === null
            ? safeTime
            : Math.min(existing.bestTimeSeconds, safeTime);
        const bestStars = Math.max(existing.bestStars, stars) as 0 | 1 | 2 | 3;

        const nextStats: Record<number, LevelStats> = {
          ...prev.levelStats,
          [levelNumber]: {
            ...existing,
            completed: true,
            completions: existing.completions + 1,
            bestTimeSeconds,
            bestStars,
            lastPlayedAt: new Date().toISOString(),
          },
        };

        const totalCompletedLevels = Object.values(nextStats).filter((s) => s.completed).length;
        const highestCompletedLevel = Math.max(prev.highestCompletedLevel, levelNumber);
        const highestUnlockedLevel = Math.min(
          TOTAL_LEVELS,
          Math.max(prev.highestUnlockedLevel, levelNumber + 1)
        );

        return {
          ...prev,
          highestUnlockedLevel,
          highestCompletedLevel,
          totalCompletedLevels,
          levelStats: nextStats,
        };
      });
    },
    []
  );

  const toggleSound = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      soundEnabled: !prev.soundEnabled,
    }));
  }, []);

  const toggleMusic = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      musicEnabled: !prev.musicEnabled,
    }));
  }, []);

  const resetAllProgress = useCallback(() => {
    setProgress(clearProgress());
  }, []);

  const isLevelUnlocked = useCallback(
    (levelNumber: number) => levelNumber <= progress.highestUnlockedLevel,
    [progress.highestUnlockedLevel]
  );

  return {
    progress,
    recordAttempt,
    recordCompletion,
    toggleSound,
    toggleMusic,
    resetAllProgress,
    isLevelUnlocked,
  };
}
