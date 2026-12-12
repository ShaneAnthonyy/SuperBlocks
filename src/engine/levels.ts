import type { BlockColor, DifficultyTier, LevelConfig } from '../types/game';

export const TOTAL_LEVELS = 40;
export const GRID_SIZE = 8;

export const ALL_COLORS: readonly BlockColor[] = ['blue', 'red', 'yellow', 'green'] as const;

export const COLOR_BANDS = [
  {
    id: 'band-1',
    range: [1, 10] as const,
    colorCount: 1 as const,
    label: '1 Color',
    difficulty: 'Beginner',
    description: 'Single-color spatial puzzles focused on core polyomino packing.',
  },
  {
    id: 'band-2',
    range: [11, 20] as const,
    colorCount: 2 as const,
    label: '2 Colors · Color-Lock',
    difficulty: 'Easy – Medium',
    description: 'Introduces Color-Lock LED nodes requiring matching-color blocks.',
  },
  {
    id: 'band-3',
    range: [21, 30] as const,
    colorCount: 3 as const,
    label: '3 Colors · Color-Lock',
    difficulty: 'Medium – Hard',
    description: 'Three-color deduction with pentominoes and multi-node Color-Lock LEDs.',
  },
  {
    id: 'band-4',
    range: [31, 40] as const,
    colorCount: 4 as const,
    label: '4 Colors · Master Lock',
    difficulty: 'Hard',
    description: 'Full four-color mastery with dense silhouettes and layered Color-Lock constraints.',
  },
] as const;

export function getRequiredColorCount(levelNumber: number): 1 | 2 | 3 | 4 {
  if (levelNumber <= 10) return 1;
  if (levelNumber <= 20) return 2;
  if (levelNumber <= 30) return 3;
  return 4;
}

export function getDifficultyTier(levelNumber: number): DifficultyTier {
  if (levelNumber <= 10) return 'Beginner';
  if (levelNumber <= 15) return 'Easy';
  if (levelNumber <= 20) return 'Easy - Medium';
  if (levelNumber <= 25) return 'Medium';
  if (levelNumber <= 30) return 'Medium - Hard';
  return 'Hard';
}

function buildLevelConfig(levelNumber: number): LevelConfig {
  const colorCount = getRequiredColorCount(levelNumber);
  const difficulty = getDifficultyTier(levelNumber);

  if (levelNumber <= 5) {
    const isVeryEarly = levelNumber <= 2;
    return {
      levelNumber,
      colorCount,
      difficulty,
      minBlocks: isVeryEarly ? 2 : 3,
      maxBlocks: 3,
      minTargetCells: isVeryEarly ? 5 : 8,
      maxTargetCells: isVeryEarly ? 10 : 12,
      minColorLocks: 0,
      maxColorLocks: 0,
      allowedTiers: levelNumber <= 3 ? [1] : [1, 2],
      complexityWeight: 0.1 + (levelNumber - 1) * 0.05,
      compactnessWeight: 0.35,
    };
  }

  if (levelNumber <= 10) {
    return {
      levelNumber,
      colorCount,
      difficulty,
      minBlocks: levelNumber <= 7 ? 3 : 4,
      maxBlocks: 4,
      minTargetCells: 11,
      maxTargetCells: 16,
      minColorLocks: 0,
      maxColorLocks: 0,
      allowedTiers: [1, 2],
      complexityWeight: 0.35 + (levelNumber - 6) * 0.06,
      compactnessWeight: 0.5,
    };
  }

  if (levelNumber <= 15) {
    return {
      levelNumber,
      colorCount,
      difficulty,
      minBlocks: 4,
      maxBlocks: levelNumber <= 12 ? 4 : 5,
      minTargetCells: 14,
      maxTargetCells: 19,
      minColorLocks: 1,
      maxColorLocks: 2,
      allowedTiers: [1, 2],
      complexityWeight: 0.5 + (levelNumber - 11) * 0.05,
      compactnessWeight: 0.6,
    };
  }

  if (levelNumber <= 20) {
    return {
      levelNumber,
      colorCount,
      difficulty,
      minBlocks: 5,
      maxBlocks: levelNumber <= 18 ? 5 : 6,
      minTargetCells: 18,
      maxTargetCells: 24,
      minColorLocks: 2,
      maxColorLocks: 3,
      allowedTiers: [1, 2, 3],
      complexityWeight: 0.62 + (levelNumber - 16) * 0.04,
      compactnessWeight: 0.72,
    };
  }

  if (levelNumber <= 25) {
    return {
      levelNumber,
      colorCount,
      difficulty,
      minBlocks: 5,
      maxBlocks: 6,
      minTargetCells: 20,
      maxTargetCells: 26,
      minColorLocks: 2,
      maxColorLocks: 4,
      allowedTiers: [2, 3],
      complexityWeight: 0.72 + (levelNumber - 21) * 0.03,
      compactnessWeight: 0.8,
    };
  }

  if (levelNumber <= 30) {
    return {
      levelNumber,
      colorCount,
      difficulty,
      minBlocks: 6,
      maxBlocks: levelNumber <= 27 ? 6 : 7,
      minTargetCells: 24,
      maxTargetCells: 30,
      minColorLocks: 3,
      maxColorLocks: 5,
      allowedTiers: [2, 3],
      complexityWeight: 0.82 + (levelNumber - 26) * 0.025,
      compactnessWeight: 0.86,
    };
  }

  if (levelNumber <= 35) {
    return {
      levelNumber,
      colorCount,
      difficulty,
      minBlocks: 6,
      maxBlocks: 7,
      minTargetCells: 25,
      maxTargetCells: 32,
      minColorLocks: 4,
      maxColorLocks: 6,
      allowedTiers: [2, 3],
      complexityWeight: 0.88 + (levelNumber - 31) * 0.02,
      compactnessWeight: 0.92,
    };
  }

  return {
    levelNumber,
    colorCount,
    difficulty,
    minBlocks: 7,
    maxBlocks: levelNumber <= 37 ? 7 : 8,
    minTargetCells: 29,
    maxTargetCells: 37,
    minColorLocks: 5,
    maxColorLocks: 7,
    allowedTiers: [2, 3],
    complexityWeight: 0.95 + (levelNumber - 36) * 0.01,
    compactnessWeight: 0.97,
  };
}

export const LEVELS: readonly LevelConfig[] = Array.from({ length: TOTAL_LEVELS }, (_, idx) =>
  buildLevelConfig(idx + 1)
);

export function getLevelConfig(levelNumber: number): LevelConfig {
  const clamped = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(levelNumber)));
  return LEVELS[clamped - 1];
}
