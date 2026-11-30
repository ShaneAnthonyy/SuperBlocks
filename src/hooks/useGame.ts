import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameState, GridCoordinate, Rotation } from '../types/game';
import {
  createInitialGameState,
  getFilledTargetCount,
  getGridCells,
  placeBlockOnBoard,
  removeBlockToTray,
  resetCurrentPuzzle,
  rotateBlockInState,
  undoLastMove,
} from '../engine/gameLogic';
import { generatePuzzleForLevel } from '../engine/puzzleGenerator';
import { generateSmartHint } from '../engine/puzzleValidator';
import { soundFx } from '../utils/sound';

// Persists across component remounts within a browser session so replaying
// a level after navigating away still avoids duplicate puzzle configurations.
const SESSION_FINGERPRINTS = new Set<string>();

export interface UseGameOptions {
  levelNumber: number;
  soundEnabled: boolean;
  onAttemptStart?: (levelNumber: number) => void;
  onLevelComplete?: (levelNumber: number, elapsedSeconds: number) => void;
}

export function useGame({
  levelNumber,
  soundEnabled,
  onAttemptStart,
  onLevelComplete,
}: UseGameOptions) {
  const completedNotifiedRef = useRef<string | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const showStatus = useCallback((msg: string, durationMs = 2200) => {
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

  // Keep refs to callbacks to avoid unintended puzzle resets when parent re-renders
  const onAttemptStartRef = useRef(onAttemptStart);
  onAttemptStartRef.current = onAttemptStart;
  const onLevelCompleteRef = useRef(onLevelComplete);
  onLevelCompleteRef.current = onLevelComplete;

  // Record initial attempt on mount and regenerate whenever levelNumber changes
  const prevLevelRef = useRef<number | null>(null);
  useEffect(() => {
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
  }, [levelNumber, createFreshGame]);

  // Live timer (ticks while puzzle is not yet completed)
  useEffect(() => {
    if (gameState.isCompleted) return;
    const id = window.setInterval(() => {
      setGameState((prev) =>
        prev.isCompleted ? prev : { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 }
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [gameState.isCompleted, gameState.puzzle.id]);

  // Trigger completion callback once per puzzle instance
  useEffect(() => {
    if (gameState.isCompleted && completedNotifiedRef.current !== gameState.puzzle.id) {
      completedNotifiedRef.current = gameState.puzzle.id;
      soundFx.win(soundEnabledRef.current);
      onLevelCompleteRef.current?.(gameState.puzzle.levelNumber, gameState.elapsedSeconds);
    }
  }, [gameState.isCompleted, gameState.puzzle.id, gameState.puzzle.levelNumber, gameState.elapsedSeconds]);

  // Clear status timeout on unmount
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

      setGameState((prev) => {
        if (prev.isCompleted) return prev;
        const result = placeBlockOnBoard(prev, blockId, position, rotationOverride);
        didPlace = result.placed;
        failReason = result.reason;
        return result.state;
      });

      if (didPlace) {
        soundFx.place(soundEnabledRef.current);
        setStatusMessage(null);
      } else {
        soundFx.invalid(soundEnabledRef.current);
        if (failReason === 'overlap') {
          showStatus('Cannot overlap another block.');
        } else if (failReason === 'outside_target' || failReason === 'out_of_bounds') {
          showStatus('Block must fit inside the glowing target area.');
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
      soundFx.select(soundEnabledRef.current);
      setStatusMessage(null);
      setGameState(createFreshGame(lvl));
      onAttemptStartRef.current?.(lvl);
    },
    [createFreshGame, levelNumber]
  );

  const requestHint = useCallback(() => {
    setGameState((prev) => {
      if (prev.isCompleted) return prev;
      const hint = generateSmartHint(prev.puzzle, prev.blocks, prev.selectedBlockId);
      if (!hint) return prev;

      soundFx.hint(soundEnabledRef.current);
      showStatus(hint.message, 4000);

      // If hint targets an unplaced block, auto-select it and orient it cleanly?
      // Better: auto-select the hinted block so the player immediately knows which piece it is!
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

  const totalTargetCount = gameState.puzzle.targetCells.length;
  const progressPercent =
    totalTargetCount > 0 ? Math.round((filledTargetCount / totalTargetCount) * 100) : 0;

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
    progressPercent,
    statusMessage,
    selectBlock,
    placeBlock,
    removeBlock,
    rotateSelectedOrBlock,
    undo,
    resetPuzzle,
    startNewGame,
    requestHint,
  };
}
