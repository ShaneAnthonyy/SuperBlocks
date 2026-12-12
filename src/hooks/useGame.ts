import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameState, GridCoordinate, Rotation, SavedGameSession } from '../types/game';
import {
  computeMasteryStars,
  createInitialGameState,
  getFilledTargetCount,
  getGridCells,
  getSatisfiedColorLockCount,
  placeBlockOnBoard,
  removeBlockToTray,
  resetCurrentPuzzle,
  rotateBlockInState,
  undoLastMove,
} from '../engine/gameLogic';
import { generatePuzzleForLevel } from '../engine/puzzleGenerator';
import { generateSmartHint } from '../engine/puzzleValidator';
import { hydrateGameStateFromSession, toSavedGameSession } from '../utils/storage';
import { soundFx } from '../utils/sound';

// Persists across component remounts within a browser session so replaying
// a level after navigating away still avoids duplicate puzzle configurations.
const SESSION_FINGERPRINTS = new Set<string>();

export interface UseGameOptions {
  levelNumber: number;
  soundEnabled: boolean;
  /** True only while the puzzle screen is actively being played (pauses timer & auto-save on Home/Levels). */
  isActive?: boolean;
  onAttemptStart?: (levelNumber: number) => void;
  onLevelComplete?: (levelNumber: number, elapsedSeconds: number, stars: 1 | 2 | 3) => void;
  onSessionSave?: (session: SavedGameSession) => void;
  onSessionClear?: (levelNumber: number) => void;
}

export function useGame({
  levelNumber,
  soundEnabled,
  isActive = true,
  onAttemptStart,
  onLevelComplete,
  onSessionSave,
  onSessionClear,
}: UseGameOptions) {
  const completedNotifiedRef = useRef<string | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const showStatus = useCallback((msg: string, durationMs = 2400) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      statusTimerRef.current = null;
    }, durationMs);
  }, []);

  const createFreshGame = useCallback((lvl: number): GameState => {
    const puzzle = generatePuzzleForLevel(lvl, {
      excludeFingerprints: SESSION_FINGERPRINTS,
    });
    SESSION_FINGERPRINTS.add(puzzle.fingerprint);
    completedNotifiedRef.current = null;
    return createInitialGameState(puzzle);
  }, []);

  const [gameState, setGameState] = useState<GameState>(() => createFreshGame(levelNumber));
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const onAttemptStartRef = useRef(onAttemptStart);
  onAttemptStartRef.current = onAttemptStart;
  const onLevelCompleteRef = useRef(onLevelComplete);
  onLevelCompleteRef.current = onLevelComplete;
  const onSessionSaveRef = useRef(onSessionSave);
  onSessionSaveRef.current = onSessionSave;
  const onSessionClearRef = useRef(onSessionClear);
  onSessionClearRef.current = onSessionClear;

  const prevLevelRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isActive) return;
    if (prevLevelRef.current === null) {
      prevLevelRef.current = levelNumber;
      onAttemptStartRef.current?.(levelNumber);
      return;
    }
    if (prevLevelRef.current !== levelNumber) {
      prevLevelRef.current = levelNumber;
      setGameState(createFreshGame(levelNumber));
      setStatusMessage(null);
      onAttemptStartRef.current?.(levelNumber);
    }
  }, [isActive, levelNumber, createFreshGame]);

  // Live timer (ticks only while puzzle screen is active and unfinished)
  useEffect(() => {
    if (!isActive || gameState.isCompleted) return;
    const id = window.setInterval(() => {
      setGameState((prev) =>
        prev.isCompleted ? prev : { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 }
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [isActive, gameState.isCompleted, gameState.puzzle.id]);

  // Auto-save structural board/puzzle changes immediately while actively playing
  useEffect(() => {
    if (!isActive) return;
    if (gameState.isCompleted) {
      onSessionClearRef.current?.(gameState.puzzle.levelNumber);
      return;
    }
    onSessionSaveRef.current?.(toSavedGameSession(gameStateRef.current));
  }, [
    isActive,
    gameState.isCompleted,
    gameState.puzzle,
    gameState.blocks,
    gameState.selectedBlockId,
    gameState.moveHistory,
    gameState.movesCount,
    gameState.hintsUsed,
    gameState.flowStreak,
    gameState.maxFlowStreak,
    gameState.mistakesCount,
  ]);

  // Periodic timer checkpoint every 5 seconds while active
  useEffect(() => {
    if (!isActive || gameState.isCompleted) return;
    if (gameState.elapsedSeconds > 0 && gameState.elapsedSeconds % 5 === 0) {
      onSessionSaveRef.current?.(toSavedGameSession(gameStateRef.current));
    }
  }, [isActive, gameState.isCompleted, gameState.elapsedSeconds]);

  // Flush exact timer & board state when leaving the game screen, hiding tab, or closing browser
  const wasActiveRef = useRef(isActive);
  useEffect(() => {
    if (wasActiveRef.current && !isActive && !gameStateRef.current.isCompleted) {
      onSessionSaveRef.current?.(toSavedGameSession(gameStateRef.current));
    }
    wasActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    if (!isActive || typeof window === 'undefined') return;
    const flushSession = () => {
      if (!gameStateRef.current.isCompleted) {
        onSessionSaveRef.current?.(toSavedGameSession(gameStateRef.current));
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushSession();
      }
    };
    window.addEventListener('pagehide', flushSession);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushSession);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isActive]);

  // Trigger completion callback & stars once per puzzle instance
  useEffect(() => {
    if (!isActive) return;
    if (gameState.isCompleted && completedNotifiedRef.current !== gameState.puzzle.id) {
      completedNotifiedRef.current = gameState.puzzle.id;
      const stars = computeMasteryStars(
        gameState.hintsUsed,
        gameState.mistakesCount,
        gameState.movesCount,
        gameState.blocks.length
      );
      soundFx.win(soundEnabledRef.current);
      onSessionClearRef.current?.(gameState.puzzle.levelNumber);
      onLevelCompleteRef.current?.(gameState.puzzle.levelNumber, gameState.elapsedSeconds, stars);
    }
  }, [
    isActive,
    gameState.blocks.length,
    gameState.elapsedSeconds,
    gameState.hintsUsed,
    gameState.isCompleted,
    gameState.mistakesCount,
    gameState.movesCount,
    gameState.puzzle.id,
    gameState.puzzle.levelNumber,
  ]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const selectBlock = useCallback((blockId: string | null) => {
    setGameState((prev) => {
      if (prev.selectedBlockId === blockId) return prev;
      if (blockId !== null) {
        soundFx.select(soundEnabledRef.current);
      }
      return { ...prev, selectedBlockId: blockId };
    });
  }, []);

  const placeBlock = useCallback(
    (blockId: string, position: GridCoordinate, rotationOverride?: Rotation): boolean => {
      let didPlace = false;
      let failReason: string | undefined;
      let nextStreak = 1;
      let lockedCount = 0;

      setGameState((prev) => {
        if (prev.isCompleted) return prev;
        const result = placeBlockOnBoard(prev, blockId, position, rotationOverride);
        didPlace = result.placed;
        failReason = result.reason;
        nextStreak = result.state.flowStreak;
        lockedCount = result.lockedMatches.length;
        return result.state;
      });

      if (didPlace) {
        soundFx.place(soundEnabledRef.current, nextStreak, lockedCount);
        if (lockedCount > 0) {
          showStatus(
            lockedCount > 1
              ? `Color-Lock Sync ×${lockedCount}!`
              : 'Color-Lock LED Synchronized!',
            1800
          );
        } else {
          setStatusMessage(null);
        }
      } else {
        soundFx.invalid(soundEnabledRef.current, failReason === 'color_mismatch');
        if (failReason === 'color_mismatch') {
          showStatus('Color-Lock mismatch — match the glowing colored LED.');
        } else if (failReason === 'overlap') {
          showStatus('Cannot overlap another block.');
        } else if (failReason === 'outside_target' || failReason === 'out_of_bounds') {
          showStatus('Block must fit inside the illuminated target area.');
        }
      }
      return didPlace;
    },
    [showStatus]
  );

  const removeBlock = useCallback((blockId: string) => {
    setGameState((prev) => {
      if (prev.isCompleted) return prev;
      const target = prev.blocks.find((b) => b.id === blockId);
      if (!target || !target.placedPosition) return prev;
      soundFx.remove(soundEnabledRef.current);
      return removeBlockToTray(prev, blockId);
    });
  }, []);

  const rotateSelectedOrBlock = useCallback((blockId?: string) => {
    setGameState((prev) => {
      if (prev.isCompleted) return prev;
      const targetId = blockId ?? prev.selectedBlockId;
      if (!targetId) return prev;
      soundFx.rotate(soundEnabledRef.current);
      return rotateBlockInState(prev, targetId);
    });
  }, []);

  const undo = useCallback(() => {
    setGameState((prev) => {
      if (prev.moveHistory.length === 0 || prev.isCompleted) return prev;
      soundFx.remove(soundEnabledRef.current);
      return undoLastMove(prev);
    });
  }, []);

  const resetPuzzle = useCallback(() => {
    soundFx.remove(soundEnabledRef.current);
    completedNotifiedRef.current = null;
    setStatusMessage(null);
    setGameState((prev) => resetCurrentPuzzle(prev));
  }, []);

  const startNewGame = useCallback(
    (targetLevel?: number) => {
      const lvl = targetLevel ?? levelNumber;
      prevLevelRef.current = lvl;
      soundFx.select(soundEnabledRef.current);
      setStatusMessage(null);
      const fresh = createFreshGame(lvl);
      gameStateRef.current = fresh;
      setGameState(fresh);
      onAttemptStartRef.current?.(lvl);
    },
    [createFreshGame, levelNumber]
  );

  const openLevel = useCallback(
    (targetLevel: number, savedSession?: SavedGameSession | null) => {
      prevLevelRef.current = targetLevel;
      setStatusMessage(null);
      if (savedSession && savedSession.levelNumber === targetLevel) {
        SESSION_FINGERPRINTS.add(savedSession.puzzle.fingerprint);
        completedNotifiedRef.current = null;
        const hydrated = hydrateGameStateFromSession(savedSession);
        gameStateRef.current = hydrated;
        setGameState(hydrated);
        return;
      }
      const fresh = createFreshGame(targetLevel);
      gameStateRef.current = fresh;
      setGameState(fresh);
      onAttemptStartRef.current?.(targetLevel);
    },
    [createFreshGame]
  );

  const requestHint = useCallback(() => {
    setGameState((prev) => {
      if (prev.isCompleted) return prev;
      const hint = generateSmartHint(prev.puzzle, prev.blocks, prev.selectedBlockId);
      if (!hint) return prev;

      soundFx.hint(soundEnabledRef.current);
      showStatus(hint.message, 3800);

      return {
        ...prev,
        activeHint: hint,
        selectedBlockId: hint.type === 'place' && hint.blockId ? hint.blockId : prev.selectedBlockId,
        hintsUsed: prev.hintsUsed + 1,
      };
    });
  }, [showStatus]);

  const gridCells = useMemo(
    () => getGridCells(gameState.puzzle, gameState.blocks),
    [gameState.puzzle, gameState.blocks]
  );

  const filledTargetCount = useMemo(
    () => getFilledTargetCount(gameState.puzzle, gameState.blocks),
    [gameState.puzzle, gameState.blocks]
  );

  const satisfiedColorLocks = useMemo(
    () => getSatisfiedColorLockCount(gameState.puzzle, gameState.blocks),
    [gameState.puzzle, gameState.blocks]
  );

  const totalTargetCount = gameState.puzzle.targetCells.length;
  const totalColorLocks = gameState.puzzle.colorLocks.length;
  const progressPercent =
    totalTargetCount > 0 ? Math.round((filledTargetCount / totalTargetCount) * 100) : 0;

  const earnedStars: 1 | 2 | 3 = useMemo(
    () =>
      computeMasteryStars(
        gameState.hintsUsed,
        gameState.mistakesCount,
        gameState.movesCount,
        gameState.blocks.length
      ),
    [gameState.blocks.length, gameState.hintsUsed, gameState.mistakesCount, gameState.movesCount]
  );

  const selectedBlock = useMemo(
    () => gameState.blocks.find((b) => b.id === gameState.selectedBlockId) ?? null,
    [gameState.blocks, gameState.selectedBlockId]
  );

  const trayBlocks = useMemo(
    () => gameState.blocks.filter((b) => b.placedPosition === null),
    [gameState.blocks]
  );

  const placedBlocks = useMemo(
    () => gameState.blocks.filter((b) => b.placedPosition !== null),
    [gameState.blocks]
  );

  return {
    gameState,
    gridCells,
    selectedBlock,
    trayBlocks,
    placedBlocks,
    filledTargetCount,
    totalTargetCount,
    satisfiedColorLocks,
    totalColorLocks,
    progressPercent,
    earnedStars,
    statusMessage,
    selectBlock,
    placeBlock,
    removeBlock,
    rotateSelectedOrBlock,
    undo,
    resetPuzzle,
    startNewGame,
    openLevel,
    requestHint,
  };
}
