import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitialGameState, placeBlockOnBoard } from '../../engine/gameLogic';
import { generatePuzzleForLevel } from '../../engine/puzzleGenerator';
import {
  clearAllSavedSessions,
  createDefaultProgress,
  getSessionFilledPercent,
  hydrateGameStateFromSession,
  loadProgress,
  loadSavedSessions,
  PROGRESS_STORAGE_KEY,
  removeLevelSession,
  saveCameraViewPreference,
  saveProgress,
  SESSIONS_STORAGE_KEY,
  toSavedGameSession,
  upsertLevelSession,
} from '../storage';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('storage persistence', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const localStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: { localStorage },
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window');
    } else {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    }
  });

  it('persists unlocked levels, stats, stars, and audio preferences across reloads', () => {
    const progress = createDefaultProgress();
    progress.highestCompletedLevel = 5;
    progress.highestUnlockedLevel = 6;
    progress.totalCompletedLevels = 5;
    progress.totalAttempts = 9;
    progress.soundEnabled = false;
    progress.musicEnabled = false;
    progress.levelStats[5] = {
      levelNumber: 5,
      completed: true,
      attempts: 2,
      completions: 1,
      bestTimeSeconds: 42,
      bestStars: 3,
      lastPlayedAt: '2026-12-12T10:00:00.000Z',
    };

    saveProgress(progress);
    const reloaded = loadProgress();

    expect(reloaded.highestUnlockedLevel).toBe(6);
    expect(reloaded.highestCompletedLevel).toBe(5);
    expect(reloaded.soundEnabled).toBe(false);
    expect(reloaded.musicEnabled).toBe(false);
    expect(reloaded.levelStats[5]?.bestStars).toBe(3);
    expect(reloaded.levelStats[5]?.bestTimeSeconds).toBe(42);
  });

  it('saves and restores independent in-progress sessions across multiple unlocked levels', () => {
    const puzzle3 = generatePuzzleForLevel(3, { seed: 303 });
    let state3 = createInitialGameState(puzzle3);
    const firstSol3 = puzzle3.solution[0];
    state3 = placeBlockOnBoard(state3, firstSol3.blockId, firstSol3.position, firstSol3.rotation).state;
    state3 = { ...state3, elapsedSeconds: 37 };

    const puzzle12 = generatePuzzleForLevel(12, { seed: 1212 });
    let state12 = createInitialGameState(puzzle12);
    const firstSol12 = puzzle12.solution[0];
    state12 = placeBlockOnBoard(
      state12,
      firstSol12.blockId,
      firstSol12.position,
      firstSol12.rotation
    ).state;
    state12 = { ...state12, elapsedSeconds: 85 };

    let store = loadSavedSessions();
    store = upsertLevelSession(store, toSavedGameSession(state3), false);
    store = upsertLevelSession(store, toSavedGameSession(state12), false);
    store = saveCameraViewPreference(store, 'top');

    // Simulate closing and reopening the browser
    const reloaded = loadSavedSessions();
    expect(reloaded.lastCampaignLevel).toBe(12);
    expect(reloaded.cameraView).toBe('top');
    expect(Object.keys(reloaded.levels).map(Number).sort((a, b) => a - b)).toEqual([3, 12]);

    const restored3 = hydrateGameStateFromSession(reloaded.levels[3]);
    expect(restored3.puzzle.id).toBe(puzzle3.id);
    expect(restored3.elapsedSeconds).toBe(37);
    expect(restored3.blocks.find((b) => b.id === firstSol3.blockId)?.placedPosition).toEqual(
      firstSol3.position
    );
    expect(getSessionFilledPercent(reloaded.levels[3])).toBeGreaterThan(0);

    const restored12 = hydrateGameStateFromSession(reloaded.levels[12]);
    expect(restored12.puzzle.id).toBe(puzzle12.id);
    expect(restored12.elapsedSeconds).toBe(85);
    expect(restored12.moveHistory.length).toBe(1);
  });

  it('keeps Color-Lock Lab practice session isolated from campaign level of the same number', () => {
    const campaign24 = createInitialGameState(generatePuzzleForLevel(24, { seed: 2401 }));
    const practice24 = createInitialGameState(generatePuzzleForLevel(24, { seed: 2402 }));

    let store = loadSavedSessions();
    store = upsertLevelSession(store, toSavedGameSession(campaign24), false);
    store = upsertLevelSession(store, toSavedGameSession(practice24), true);

    const reloaded = loadSavedSessions();
    expect(reloaded.levels[24]?.puzzle.seed).toBe(2401);
    expect(reloaded.practice?.puzzle.seed).toBe(2402);

    // Clearing practice leaves campaign intact
    store = removeLevelSession(reloaded, 24, true);
    const afterClearPractice = loadSavedSessions();
    expect(afterClearPractice.practice).toBeNull();
    expect(afterClearPractice.levels[24]?.puzzle.seed).toBe(2401);
  });

  it('discards completed boards and corrupted storage entries safely', () => {
    const puzzle1 = generatePuzzleForLevel(1, { seed: 101 });
    let completedState = createInitialGameState(puzzle1);
    for (const sol of puzzle1.solution) {
      completedState = placeBlockOnBoard(
        completedState,
        sol.blockId,
        sol.position,
        sol.rotation
      ).state;
    }
    expect(completedState.isCompleted).toBe(true);

    // Write completed session directly to localStorage — loader must ignore it
    window.localStorage.setItem(
      SESSIONS_STORAGE_KEY,
      JSON.stringify({
        lastCampaignLevel: 1,
        levels: {
          1: toSavedGameSession(completedState),
          99: { levelNumber: 99, broken: true },
        },
        practice: { broken: true },
        cameraView: 'isometric',
      })
    );

    const loaded = loadSavedSessions();
    expect(loaded.levels).toEqual({});
    expect(loaded.lastCampaignLevel).toBeNull();
    expect(loaded.practice).toBeNull();

    // Corrupted JSON falls back cleanly without throwing
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, '{not-valid-json');
    window.localStorage.setItem(SESSIONS_STORAGE_KEY, '{not-valid-json');
    expect(loadProgress().highestUnlockedLevel).toBe(1);
    expect(loadSavedSessions().levels).toEqual({});

    clearAllSavedSessions();
    expect(loadSavedSessions().levels).toEqual({});
  });
});
