import type {
  Block,
  BlockColor,
  CameraViewMode,
  GameState,
  GridCoordinate,
  LevelStats,
  MoveRecord,
  PlayerProgress,
  Rotation,
  SavedGameSession,
  SavedSessionsStore,
} from '../types/game';
import { TOTAL_LEVELS } from '../engine/levels';
import { checkWinCondition, cloneBlocks, getFilledTargetCount } from '../engine/gameLogic';
import { validatePuzzle } from '../engine/puzzleValidator';
import { SHAPE_LIBRARY } from '../engine/shapeLibrary';

export const PROGRESS_STORAGE_KEY = 'super_blocks_progress_v1';
export const SESSIONS_STORAGE_KEY = 'super_blocks_sessions_v1';
const MAX_PERSISTED_MOVES = 40;

const VALID_COLORS = new Set<BlockColor>(['blue', 'red', 'yellow', 'green']);
const VALID_ROTATIONS = new Set<Rotation>([0, 90, 180, 270]);
const VALID_SHAPE_IDS = new Set<string>(SHAPE_LIBRARY.map((s) => s.id));

export function createDefaultProgress(): PlayerProgress {
  return {
    highestUnlockedLevel: 1,
    highestCompletedLevel: 0,
    totalCompletedLevels: 0,
    totalAttempts: 0,
    soundEnabled: true,
    musicEnabled: true,
    levelStats: {},
  };
}

export function createDefaultSessionsStore(): SavedSessionsStore {
  return {
    lastCampaignLevel: null,
    levels: {},
    practice: null,
    cameraView: 'isometric',
  };
}

export function loadProgress(): PlayerProgress {
  if (typeof window === 'undefined') {
    return createDefaultProgress();
  }
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return createDefaultProgress();

    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const levelStats: Record<number, LevelStats> = {};

    if (parsed.levelStats && typeof parsed.levelStats === 'object') {
      for (const [key, stat] of Object.entries(parsed.levelStats)) {
        const lvl = Number(key);
        if (!Number.isInteger(lvl) || lvl < 1 || lvl > TOTAL_LEVELS || !stat) continue;
        const rawStars = Number(stat.bestStars);
        const bestStars: 0 | 1 | 2 | 3 =
          rawStars === 3 ? 3 : rawStars === 2 ? 2 : rawStars === 1 ? 1 : stat.completed ? 1 : 0;

        levelStats[lvl] = {
          levelNumber: lvl,
          completed: Boolean(stat.completed),
          attempts: Math.max(0, Number(stat.attempts) || 0),
          completions: Math.max(0, Number(stat.completions) || 0),
          bestTimeSeconds:
            typeof stat.bestTimeSeconds === 'number' && Number.isFinite(stat.bestTimeSeconds)
              ? Math.max(0, Math.floor(stat.bestTimeSeconds))
              : null,
          bestStars,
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
      Math.min(
        TOTAL_LEVELS,
        Math.max(Number(parsed.highestCompletedLevel) || 0, highestCompletedFromStats)
      )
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
      musicEnabled: parsed.musicEnabled !== false,
      levelStats,
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota or private-browsing storage errors gracefully
  }
}

export function clearProgress(): PlayerProgress {
  const fresh = createDefaultProgress();
  saveProgress(fresh);
  return fresh;
}

function isValidCoord(value: unknown): value is GridCoordinate {
  if (!value || typeof value !== 'object') return false;
  const c = value as Record<string, unknown>;
  return Number.isInteger(c.row) && Number.isInteger(c.col);
}

function sanitizeBlock(raw: unknown): Block | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.id !== 'string' || !b.id) return null;
  if (typeof b.shapeId !== 'string' || !VALID_SHAPE_IDS.has(b.shapeId)) return null;
  if (!VALID_COLORS.has(b.color as BlockColor)) return null;
  if (!VALID_ROTATIONS.has(b.rotation as Rotation)) return null;

  const placedPosition =
    b.placedPosition === null || b.placedPosition === undefined
      ? null
      : isValidCoord(b.placedPosition)
        ? { row: b.placedPosition.row, col: b.placedPosition.col }
        : undefined;
  if (placedPosition === undefined) return null;

  return {
    id: b.id,
    shapeId: b.shapeId,
    color: b.color as BlockColor,
    rotation: b.rotation as Rotation,
    placedPosition,
  };
}

function sanitizeMoveHistory(raw: unknown, validBlockIds: Set<string>): MoveRecord[] {
  if (!Array.isArray(raw)) return [];
  const result: MoveRecord[] = [];
  for (const item of raw.slice(-MAX_PERSISTED_MOVES)) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    if (typeof m.blockId !== 'string' || !validBlockIds.has(m.blockId)) continue;
    if (!VALID_ROTATIONS.has(m.previousRotation as Rotation)) continue;
    if (!VALID_ROTATIONS.has(m.nextRotation as Rotation)) continue;
    const prevPos =
      m.previousPosition === null
        ? null
        : isValidCoord(m.previousPosition)
          ? { row: m.previousPosition.row, col: m.previousPosition.col }
          : undefined;
    const nextPos =
      m.nextPosition === null
        ? null
        : isValidCoord(m.nextPosition)
          ? { row: m.nextPosition.row, col: m.nextPosition.col }
          : undefined;
    if (prevPos === undefined || nextPos === undefined) continue;

    result.push({
      blockId: m.blockId,
      previousPosition: prevPos,
      previousRotation: m.previousRotation as Rotation,
      nextPosition: nextPos,
      nextRotation: m.nextRotation as Rotation,
    });
  }
  return result;
}

function sanitizeSavedSession(raw: unknown): SavedGameSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const levelNumber = Number(s.levelNumber);
  if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > TOTAL_LEVELS) {
    return null;
  }

  const puzzle = s.puzzle as SavedGameSession['puzzle'] | undefined;
  if (
    !puzzle ||
    typeof puzzle !== 'object' ||
    typeof puzzle.id !== 'string' ||
    !Array.isArray(puzzle.targetCells) ||
    !Array.isArray(puzzle.initialBlocks) ||
    !Array.isArray(puzzle.solution) ||
    !Array.isArray(puzzle.colorLocks) ||
    puzzle.levelNumber !== levelNumber
  ) {
    return null;
  }

  if (!validatePuzzle(puzzle).valid) {
    return null;
  }

  if (!Array.isArray(s.blocks) || s.blocks.length !== puzzle.initialBlocks.length) {
    return null;
  }

  const blocks: Block[] = [];
  const expectedIds = new Set(puzzle.initialBlocks.map((b) => b.id));
  const seenIds = new Set<string>();
  for (const item of s.blocks) {
    const clean = sanitizeBlock(item);
    if (!clean || !expectedIds.has(clean.id) || seenIds.has(clean.id)) {
      return null;
    }
    seenIds.add(clean.id);
    blocks.push(clean);
  }

  // Never restore an already-completed board as an active session
  if (checkWinCondition(puzzle, blocks)) {
    return null;
  }

  const selectedBlockId =
    typeof s.selectedBlockId === 'string' && seenIds.has(s.selectedBlockId)
      ? s.selectedBlockId
      : (blocks.find((b) => b.placedPosition === null)?.id ?? null);

  return {
    levelNumber,
    puzzle,
    blocks,
    selectedBlockId,
    moveHistory: sanitizeMoveHistory(s.moveHistory, seenIds),
    elapsedSeconds: Math.max(0, Math.floor(Number(s.elapsedSeconds) || 0)),
    movesCount: Math.max(0, Math.floor(Number(s.movesCount) || 0)),
    hintsUsed: Math.max(0, Math.floor(Number(s.hintsUsed) || 0)),
    flowStreak: Math.max(0, Math.floor(Number(s.flowStreak) || 0)),
    maxFlowStreak: Math.max(0, Math.floor(Number(s.maxFlowStreak) || 0)),
    mistakesCount: Math.max(0, Math.floor(Number(s.mistakesCount) || 0)),
    updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : new Date().toISOString(),
  };
}

export function loadSavedSessions(): SavedSessionsStore {
  if (typeof window === 'undefined') {
    return createDefaultSessionsStore();
  }
  try {
    const raw = window.localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return createDefaultSessionsStore();

    const parsed = JSON.parse(raw) as Partial<SavedSessionsStore>;
    const levels: Record<number, SavedGameSession> = {};

    if (parsed.levels && typeof parsed.levels === 'object') {
      for (const [key, value] of Object.entries(parsed.levels)) {
        const lvl = Number(key);
        const clean = sanitizeSavedSession(value);
        if (clean && clean.levelNumber === lvl) {
          levels[lvl] = clean;
        }
      }
    }

    const practice = sanitizeSavedSession(parsed.practice);
    const rawLast = Number(parsed.lastCampaignLevel);
    const lastCampaignLevel =
      Number.isInteger(rawLast) && rawLast >= 1 && rawLast <= TOTAL_LEVELS && levels[rawLast]
        ? rawLast
        : null;
    const cameraView: CameraViewMode = parsed.cameraView === 'top' ? 'top' : 'isometric';

    return {
      lastCampaignLevel,
      levels,
      practice,
      cameraView,
    };
  } catch {
    return createDefaultSessionsStore();
  }
}

export function saveSessionsStore(store: SavedSessionsStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota or private-browsing storage errors gracefully
  }
}

export function toSavedGameSession(state: GameState): SavedGameSession {
  return {
    levelNumber: state.puzzle.levelNumber,
    puzzle: state.puzzle,
    blocks: cloneBlocks(state.blocks),
    selectedBlockId: state.selectedBlockId,
    moveHistory: state.moveHistory.slice(-MAX_PERSISTED_MOVES),
    elapsedSeconds: state.elapsedSeconds,
    movesCount: state.movesCount,
    hintsUsed: state.hintsUsed,
    flowStreak: state.flowStreak,
    maxFlowStreak: state.maxFlowStreak,
    mistakesCount: state.mistakesCount,
    updatedAt: new Date().toISOString(),
  };
}

export function hydrateGameStateFromSession(session: SavedGameSession): GameState {
  return {
    puzzle: session.puzzle,
    blocks: cloneBlocks(session.blocks),
    selectedBlockId: session.selectedBlockId,
    moveHistory: session.moveHistory.map((m) => ({
      ...m,
      previousPosition: m.previousPosition ? { ...m.previousPosition } : null,
      nextPosition: m.nextPosition ? { ...m.nextPosition } : null,
    })),
    activeHint: null,
    elapsedSeconds: session.elapsedSeconds,
    movesCount: session.movesCount,
    hintsUsed: session.hintsUsed,
    flowStreak: session.flowStreak,
    maxFlowStreak: session.maxFlowStreak,
    mistakesCount: session.mistakesCount,
    isCompleted: false,
    lastPlacedBlockId: null,
    lastEvent: null,
  };
}

export function upsertLevelSession(
  store: SavedSessionsStore,
  session: SavedGameSession,
  isPractice: boolean
): SavedSessionsStore {
  const next: SavedSessionsStore = isPractice
    ? {
        ...store,
        practice: session,
      }
    : {
        ...store,
        lastCampaignLevel: session.levelNumber,
        levels: {
          ...store.levels,
          [session.levelNumber]: session,
        },
      };
  saveSessionsStore(next);
  return next;
}

export function removeLevelSession(
  store: SavedSessionsStore,
  levelNumber: number,
  isPractice: boolean
): SavedSessionsStore {
  if (isPractice) {
    if (!store.practice) return store;
    const next: SavedSessionsStore = {
      ...store,
      practice: null,
    };
    saveSessionsStore(next);
    return next;
  }

  if (!store.levels[levelNumber]) {
    if (store.lastCampaignLevel === levelNumber) {
      const next: SavedSessionsStore = { ...store, lastCampaignLevel: null };
      saveSessionsStore(next);
      return next;
    }
    return store;
  }

  const nextLevels = { ...store.levels };
  delete nextLevels[levelNumber];

  const remainingLevels = Object.values(nextLevels).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  const nextLast =
    store.lastCampaignLevel === levelNumber
      ? (remainingLevels[0]?.levelNumber ?? null)
      : store.lastCampaignLevel;

  const next: SavedSessionsStore = {
    ...store,
    lastCampaignLevel: nextLast,
    levels: nextLevels,
  };
  saveSessionsStore(next);
  return next;
}

export function saveCameraViewPreference(
  store: SavedSessionsStore,
  cameraView: CameraViewMode
): SavedSessionsStore {
  if (store.cameraView === cameraView) return store;
  const next: SavedSessionsStore = {
    ...store,
    cameraView,
  };
  saveSessionsStore(next);
  return next;
}

export function clearAllSavedSessions(): SavedSessionsStore {
  const fresh = createDefaultSessionsStore();
  saveSessionsStore(fresh);
  return fresh;
}

export function getSessionFilledPercent(
  session: SavedGameSession | null | undefined
): number | null {
  if (!session) return null;
  const total = session.puzzle.targetCells.length;
  if (total <= 0) return null;
  const filled = getFilledTargetCount(session.puzzle, session.blocks);
  return Math.min(99, Math.round((filled / total) * 100));
}
