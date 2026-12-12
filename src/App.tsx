import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type {
  AppScreen,
  Block,
  BlockColor,
  GridCoordinate,
  SavedGameSession,
  SavedSessionsStore,
} from './types/game';
import { TOTAL_LEVELS } from './engine/levels';
import { validatePlacement } from './engine/gameLogic';
import { getRotatedShapeCells, getShapeDimensions } from './engine/shapeLibrary';
import { useProgress } from './hooks/useProgress';
import { useGame } from './hooks/useGame';
import { ambientAudio } from './utils/ambientAudio';
import { soundFx } from './utils/sound';
import {
  clearAllSavedSessions,
  getSessionFilledPercent,
  loadSavedSessions,
  removeLevelSession,
  saveCameraViewPreference,
  SESSIONS_STORAGE_KEY,
  upsertLevelSession,
} from './utils/storage';
import { Stage3D, type Stage3DHandle } from './components/Board3D/Stage3D';
import { GameHud } from './components/GameHud/GameHud';
import { LevelCompletedModal } from './components/GameModal/LevelCompletedModal';
import { Home } from './pages/Home';
import { LevelSelection } from './pages/LevelSelection';

export default function App() {
  const {
    progress,
    recordAttempt,
    recordCompletion,
    toggleSound,
    toggleMusic,
    resetAllProgress,
    isLevelUnlocked,
  } = useProgress();

  const [savedSessions, setSavedSessions] = useState<SavedSessionsStore>(() => loadSavedSessions());
  const savedSessionsRef = useRef(savedSessions);
  savedSessionsRef.current = savedSessions;

  const [screen, setScreen] = useState<AppScreen>('home');
  const [activeLevel, setActiveLevel] = useState<number>(
    () => savedSessions.lastCampaignLevel ?? progress.highestUnlockedLevel
  );
  const [isPracticeMode, setIsPracticeMode] = useState(false);
  const [draggingState, setDraggingState] = useState<{
    blockId: string | null;
    source: 'tray' | 'board' | null;
  }>({ blockId: null, source: null });
  const [showCompleteModal, setShowCompleteModal] = useState(false);

  const stageRef = useRef<Stage3DHandle | null>(null);
  const isPracticeRef = useRef(isPracticeMode);
  isPracticeRef.current = isPracticeMode;

  const cameraView = savedSessions.cameraView;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === SESSIONS_STORAGE_KEY) {
        setSavedSessions(loadSavedSessions());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const handleToggleCameraView = useCallback(() => {
    setSavedSessions((prev) =>
      saveCameraViewPreference(prev, prev.cameraView === 'isometric' ? 'top' : 'isometric')
    );
  }, []);

  const handleAttemptStart = useCallback(
    (lvl: number) => {
      if (!isPracticeRef.current) {
        recordAttempt(lvl);
      }
    },
    [recordAttempt]
  );

  const handleLevelComplete = useCallback(
    (lvl: number, elapsedSeconds: number, stars: 1 | 2 | 3) => {
      if (!isPracticeRef.current) {
        recordCompletion(lvl, elapsedSeconds, stars);
      }
    },
    [recordCompletion]
  );

  const handleSessionSave = useCallback((session: SavedGameSession) => {
    setSavedSessions((prev) => upsertLevelSession(prev, session, isPracticeRef.current));
  }, []);

  const handleSessionClear = useCallback((lvl: number) => {
    setSavedSessions((prev) => removeLevelSession(prev, lvl, isPracticeRef.current));
  }, []);

  const {
    gameState,
    selectedBlock,
    trayBlocks,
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
  } = useGame({
    levelNumber: activeLevel,
    soundEnabled: progress.soundEnabled,
    isActive: screen === 'game',
    onAttemptStart: handleAttemptStart,
    onLevelComplete: handleLevelComplete,
    onSessionSave: handleSessionSave,
    onSessionClear: handleSessionClear,
  });

  // Sync procedural ambient backsound with persisted toggle & gameplay Flow Streak
  useEffect(() => {
    ambientAudio.setEnabled(progress.musicEnabled);
  }, [progress.musicEnabled]);

  useEffect(() => {
    ambientAudio.setMood(screen === 'game' ? 'game' : 'showcase', gameState.flowStreak);
  }, [screen, gameState.flowStreak]);

  // Let the full 3D Wave Cascade + Aurora Sweep + Prism Fireworks play unobstructed before modal opens!
  useEffect(() => {
    if (!gameState.isCompleted || screen !== 'game') {
      setShowCompleteModal(false);
      return;
    }
    const timer = window.setTimeout(() => setShowCompleteModal(true), 1150);
    return () => window.clearTimeout(timer);
  }, [gameState.isCompleted, screen]);

  const openCampaignLevel = useCallback(
    (levelNumber: number, forceFresh = false) => {
      if (!isLevelUnlocked(levelNumber)) return;
      isPracticeRef.current = false;
      setIsPracticeMode(false);
      setShowCompleteModal(false);
      const saved = forceFresh ? null : (savedSessionsRef.current.levels[levelNumber] ?? null);
      openLevel(levelNumber, saved);
      setActiveLevel(levelNumber);
      setScreen('game');
    },
    [isLevelUnlocked, openLevel]
  );

  const startColorLockLab = useCallback(
    (sampleLevel: number, preferResume = false) => {
      isPracticeRef.current = true;
      setIsPracticeMode(true);
      setShowCompleteModal(false);
      const existingPractice = savedSessionsRef.current.practice;
      const shouldResume =
        existingPractice !== null &&
        (preferResume || existingPractice.levelNumber === sampleLevel);
      const targetLevel = shouldResume ? existingPractice.levelNumber : sampleLevel;
      openLevel(targetLevel, shouldResume ? existingPractice : null);
      setActiveLevel(targetLevel);
      setScreen('game');
    },
    [openLevel]
  );

  const handleResetAllProgress = useCallback(() => {
    resetAllProgress();
    setSavedSessions(clearAllSavedSessions());
    setActiveLevel(1);
  }, [resetAllProgress]);

  const resumeCampaignSession = useMemo(() => {
    const last = savedSessions.lastCampaignLevel;
    if (last !== null && isLevelUnlocked(last) && savedSessions.levels[last]) {
      return savedSessions.levels[last];
    }
    const unlockedSaved = savedSessions.levels[progress.highestUnlockedLevel];
    return unlockedSaved ?? null;
  }, [isLevelUnlocked, progress.highestUnlockedLevel, savedSessions]);

  const savedLevelProgress = useMemo(() => {
    const map: Record<number, number> = {};
    for (const [key, session] of Object.entries(savedSessions.levels)) {
      const lvl = Number(key);
      if (!isLevelUnlocked(lvl)) continue;
      const pct = getSessionFilledPercent(session);
      if (pct !== null) {
        map[lvl] = pct;
      }
    }
    return map;
  }, [isLevelUnlocked, savedSessions.levels]);

  const resolveSmartAnchor = useCallback(
    (block: Block, targetCell: GridCoordinate): GridCoordinate => {
      const relCells = getRotatedShapeCells(block.shapeId, block.rotation);
      const { rows, cols } = getShapeDimensions(relCells);

      const centered: GridCoordinate = {
        row: targetCell.row - Math.floor((rows - 1) / 2),
        col: targetCell.col - Math.floor((cols - 1) / 2),
      };

      if (
        validatePlacement(gameState.puzzle, gameState.blocks, block.id, centered, block.rotation)
          .valid
      ) {
        return centered;
      }

      let bestValid: GridCoordinate | null = null;
      let bestDist = Infinity;

      for (const c of relCells) {
        const candidate = { row: targetCell.row - c.row, col: targetCell.col - c.col };
        if (
          validatePlacement(
            gameState.puzzle,
            gameState.blocks,
            block.id,
            candidate,
            block.rotation
          ).valid
        ) {
          const cr = candidate.row + (rows - 1) / 2;
          const cc = candidate.col + (cols - 1) / 2;
          const dist = Math.hypot(cr - targetCell.row, cc - targetCell.col);
          if (dist < bestDist) {
            bestDist = dist;
            bestValid = candidate;
          }
        }
      }

      return bestValid ?? centered;
    },
    [gameState.blocks, gameState.puzzle]
  );

  // Desktop keyboard shortcuts while in Game screen
  useEffect(() => {
    if (screen !== 'game') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        handleToggleCameraView();
        return;
      }

      if (gameState.isCompleted) return;

      if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
        const targetId = draggingState.blockId ?? gameState.selectedBlockId;
        if (targetId) {
          e.preventDefault();
          rotateSelectedOrBlock(targetId);
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        undo();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        requestHint();
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        if (selectedBlock?.placedPosition) {
          e.preventDefault();
          removeBlock(selectedBlock.id);
        }
      } else if (e.key === 'Escape') {
        selectBlock(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    draggingState.blockId,
    gameState.isCompleted,
    gameState.selectedBlockId,
    handleToggleCameraView,
    removeBlock,
    requestHint,
    rotateSelectedOrBlock,
    screen,
    selectBlock,
    selectedBlock,
    undo,
  ]);

  const handleTrayBlockPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, block: Block) => {
      if (gameState.isCompleted || e.button === 2) return;
      e.preventDefault();
      stageRef.current?.startTrayDrag(block, e.pointerId, e.pointerType, e.clientX, e.clientY);
    },
    [gameState.isCompleted]
  );

  const stageCallbacks = useMemo(
    () => ({
      onCellHover: () => {},
      onEmptyCellClick: (coord: GridCoordinate) => {
        if (screen !== 'game' || gameState.isCompleted) return;
        if (!selectedBlock || selectedBlock.placedPosition !== null) return;
        const anchor = resolveSmartAnchor(selectedBlock, coord);
        placeBlock(selectedBlock.id, anchor, selectedBlock.rotation);
      },
      onTrayBlockTap: (blockId: string) => {
        selectBlock(blockId);
      },
      onPlacedBlockTap: (blockId: string) => {
        if (gameState.selectedBlockId === blockId) {
          removeBlock(blockId);
        } else {
          selectBlock(blockId);
        }
      },
      onPlacedBlockRightClick: (blockId: string) => {
        removeBlock(blockId);
      },
      onShowcaseInteract: (color: BlockColor) => {
        const pitchMap: Record<BlockColor, number> = { blue: 1, red: 3, yellow: 5, green: 6 };
        soundFx.place(progress.soundEnabled, pitchMap[color], 1);
      },
      onBoardDragEnd: (
        blockId: string,
        source: 'tray' | 'board',
        anchor: GridCoordinate | null,
        overBoard: boolean
      ) => {
        const block = gameState.blocks.find((b) => b.id === blockId);
        if (!block) return;
        if (overBoard && anchor) {
          placeBlock(blockId, anchor, block.rotation);
        } else if (source === 'board') {
          removeBlock(blockId);
        }
      },
      onBoardDragStateChange: (blockId: string | null, source: 'tray' | 'board' | null) => {
        setDraggingState({ blockId, source });
      },
    }),
    [
      gameState.blocks,
      gameState.isCompleted,
      gameState.selectedBlockId,
      placeBlock,
      progress.soundEnabled,
      removeBlock,
      resolveSmartAnchor,
      screen,
      selectBlock,
      selectedBlock,
    ]
  );

  const stageSyncPayload = useMemo(
    () => ({
      puzzle: gameState.puzzle,
      blocks: gameState.blocks,
      selectedBlockId: gameState.selectedBlockId,
      activeHint: gameState.activeHint,
      isCompleted: gameState.isCompleted,
      lastEvent: gameState.lastEvent,
      flowStreak: gameState.flowStreak,
      showcaseMode: screen !== 'game',
      cameraView,
    }),
    [
      cameraView,
      gameState.activeHint,
      gameState.blocks,
      gameState.flowStreak,
      gameState.isCompleted,
      gameState.lastEvent,
      gameState.puzzle,
      gameState.selectedBlockId,
      screen,
    ]
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#052131]">
      {/* Persistent Full-Viewport 3D Midnight Industrial Hardware Stage */}
      <Stage3D ref={stageRef} syncPayload={stageSyncPayload} callbacks={stageCallbacks} />

      {screen === 'home' && (
        <Home
          progress={progress}
          resumeLevel={resumeCampaignSession?.levelNumber ?? null}
          resumeFilledPercent={getSessionFilledPercent(resumeCampaignSession)}
          hasSavedPractice={Boolean(savedSessions.practice)}
          onPlayNow={() =>
            openCampaignLevel(resumeCampaignSession?.levelNumber ?? progress.highestUnlockedLevel)
          }
          onOpenLevels={() => setScreen('levels')}
          onTryColorLock={() => startColorLockLab(24, true)}
          onToggleMusic={toggleMusic}
          onToggleSound={toggleSound}
        />
      )}

      {screen === 'levels' && (
        <LevelSelection
          progress={progress}
          savedLevelProgress={savedLevelProgress}
          onSelectLevel={(lvl) => openCampaignLevel(lvl)}
          onStartColorLockLab={(lvl) => startColorLockLab(lvl, false)}
          onBackHome={() => setScreen('home')}
          onResetProgress={handleResetAllProgress}
        />
      )}

      {screen === 'game' && (
        <>
          <GameHud
            gameState={gameState}
            isPracticeMode={isPracticeMode}
            trayBlocks={trayBlocks}
            selectedBlock={selectedBlock}
            draggingBlockId={draggingState.blockId}
            isDraggingFromBoard={draggingState.source === 'board'}
            filledTargetCount={filledTargetCount}
            totalTargetCount={totalTargetCount}
            satisfiedColorLocks={satisfiedColorLocks}
            totalColorLocks={totalColorLocks}
            progressPercent={progressPercent}
            statusMessage={statusMessage}
            soundEnabled={progress.soundEnabled}
            musicEnabled={progress.musicEnabled}
            cameraView={cameraView}
            onToggleSound={toggleSound}
            onToggleMusic={toggleMusic}
            onToggleCameraView={handleToggleCameraView}
            onBackToLevels={() => setScreen('levels')}
            onGoHome={() => setScreen('home')}
            onTrayBlockPointerDown={handleTrayBlockPointerDown}
            onRotate={rotateSelectedOrBlock}
            onRemoveSelected={() => {
              if (selectedBlock?.placedPosition) {
                removeBlock(selectedBlock.id);
              }
            }}
            onUndo={undo}
            onHint={requestHint}
            onReset={resetPuzzle}
            onNewGame={() => startNewGame(activeLevel)}
          />

          {showCompleteModal && (
            <LevelCompletedModal
              levelNumber={gameState.puzzle.levelNumber}
              isPracticeMode={isPracticeMode}
              elapsedSeconds={gameState.elapsedSeconds}
              bestTimeSeconds={progress.levelStats[activeLevel]?.bestTimeSeconds ?? null}
              movesCount={gameState.movesCount}
              maxFlowStreak={gameState.maxFlowStreak}
              earnedStars={earnedStars}
              onNextLevel={() => openCampaignLevel(Math.min(TOTAL_LEVELS, activeLevel + 1))}
              onReplay={() => {
                setShowCompleteModal(false);
                startNewGame(activeLevel);
              }}
              onBackToLevels={() => setScreen('levels')}
            />
          )}
        </>
      )}
    </div>
  );
}
