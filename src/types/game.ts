export type BlockColor = 'blue' | 'red' | 'yellow' | 'green';

export type Rotation = 0 | 90 | 180 | 270;

export type DifficultyTier =
  | 'Beginner'
  | 'Easy'
  | 'Easy - Medium'
  | 'Medium'
  | 'Medium - Hard'
  | 'Hard';

export interface GridCoordinate {
  row: number;
  col: number;
}

export interface GridCell {
  row: number;
  col: number;
  isTarget: boolean;
  occupiedByBlockId: string | null;
}

export interface BlockShape {
  id: string;
  name: string;
  /** Normalized relative cell coordinates (min row = 0, min col = 0) at 0° rotation */
  cells: GridCoordinate[];
  /** Complexity tier used for difficulty progression (1 = simple, 2 = intermediate, 3 = complex) */
  tier: 1 | 2 | 3;
  /** Distinct rotational states count (1, 2, or 4) */
  uniqueRotations: 1 | 2 | 4;
}

export interface Block {
  id: string;
  shapeId: string;
  color: BlockColor;
  rotation: Rotation;
  /** Top-left anchor position on the 8x8 grid when placed; null when in the tray */
  placedPosition: GridCoordinate | null;
}

export interface SolutionPlacement {
  blockId: string;
  shapeId: string;
  color: BlockColor;
  rotation: Rotation;
  position: GridCoordinate;
}

export interface LevelConfig {
  levelNumber: number;
  colorCount: 1 | 2 | 3 | 4;
  difficulty: DifficultyTier;
  minBlocks: number;
  maxBlocks: number;
  minTargetCells: number;
  maxTargetCells: number;
  allowedTiers: Array<1 | 2 | 3>;
  /** 0..1 weight toward picking higher-tier / asymmetric / similar shapes */
  complexityWeight: number;
  /** Minimum shared-edge preference when growing the target cluster */
  compactnessWeight: number;
}

export interface Puzzle {
  id: string;
  levelNumber: number;
  seed: number;
  fingerprint: string;
  gridSize: number;
  colorsUsed: BlockColor[];
  /** Target cells as sorted GridCoordinate array */
  targetCells: GridCoordinate[];
  /** Initial blocks (randomized tray order & initial rotation, placedPosition = null) */
  initialBlocks: Block[];
  /** Guaranteed valid solution generated via solution-first placement */
  solution: SolutionPlacement[];
}

export interface MoveRecord {
  blockId: string;
  previousPosition: GridCoordinate | null;
  previousRotation: Rotation;
  nextPosition: GridCoordinate | null;
  nextRotation: Rotation;
}

export interface HintSuggestion {
  type: 'place' | 'dead_end';
  blockId?: string;
  rotation?: Rotation;
  position?: GridCoordinate;
  cells?: GridCoordinate[];
  conflictingBlockIds?: string[];
  message: string;
}

export interface GameState {
  puzzle: Puzzle;
  blocks: Block[];
  selectedBlockId: string | null;
  moveHistory: MoveRecord[];
  activeHint: HintSuggestion | null;
  elapsedSeconds: number;
  movesCount: number;
  hintsUsed: number;
  isCompleted: boolean;
  lastPlacedBlockId: string | null;
}

export interface LevelStats {
  levelNumber: number;
  completed: boolean;
  attempts: number;
  completions: number;
  bestTimeSeconds: number | null;
  lastPlayedAt: string | null;
}

export interface PlayerProgress {
  highestUnlockedLevel: number;
  highestCompletedLevel: number;
  totalCompletedLevels: number;
  totalAttempts: number;
  soundEnabled: boolean;
  levelStats: Record<number, LevelStats>;
}

export type AppScreen = 'home' | 'levels' | 'game';
