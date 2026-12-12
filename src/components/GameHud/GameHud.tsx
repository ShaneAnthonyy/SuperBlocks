import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowLeft,
  Box,
  CheckCircle2,
  CornerUpLeft,
  Flame,
  Home,
  Lightbulb,
  LockKeyhole,
  Music,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
  Square,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Block, CameraViewMode, GameState } from '../../types/game';
import { TOTAL_LEVELS } from '../../engine/levels';
import { getShapeById } from '../../engine/shapeLibrary';
import { BLOCK_COLOR_STYLES, formatDuration } from '../../utils/colors';
import { BlockPiece } from '../Block/BlockPiece';

interface GameHudProps {
  gameState: GameState;
  isPracticeMode: boolean;
  trayBlocks: readonly Block[];
  selectedBlock: Block | null;
  draggingBlockId: string | null;
  isDraggingFromBoard: boolean;
  filledTargetCount: number;
  totalTargetCount: number;
  satisfiedColorLocks: number;
  totalColorLocks: number;
  progressPercent: number;
  statusMessage: string | null;
  soundEnabled: boolean;
  musicEnabled: boolean;
  cameraView: CameraViewMode;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onToggleCameraView: () => void;
  onBackToLevels: () => void;
  onGoHome: () => void;
  onTrayBlockPointerDown: (e: ReactPointerEvent<HTMLDivElement>, block: Block) => void;
  onRotate: (blockId?: string) => void;
  onRemoveSelected: () => void;
  onUndo: () => void;
  onHint: () => void;
  onReset: () => void;
  onNewGame: () => void;
}

export function GameHud({
  gameState,
  isPracticeMode,
  trayBlocks,
  selectedBlock,
  draggingBlockId,
  isDraggingFromBoard,
  filledTargetCount,
  totalTargetCount,
  satisfiedColorLocks,
  totalColorLocks,
  progressPercent,
  statusMessage,
  soundEnabled,
  musicEnabled,
  cameraView,
  onToggleSound,
  onToggleMusic,
  onToggleCameraView,
  onBackToLevels,
  onGoHome,
  onTrayBlockPointerDown,
  onRotate,
  onRemoveSelected,
  onUndo,
  onHint,
  onReset,
  onNewGame,
}: GameHudProps) {
  const hintedBlockId =
    gameState.activeHint?.type === 'place' ? gameState.activeHint.blockId : null;
  const isHintToast = Boolean(gameState.activeHint && statusMessage);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Hairline LED Progress Bar along Top Viewport Edge */}
      <div className="fixed top-0 left-0 right-0 z-30 h-[3px] bg-[#082E43]/85">
        <div
          className="h-full bg-gradient-to-r from-[#C9DFEA] via-[#EEF7FB] to-[#C9DFEA] shadow-[0_0_12px_rgba(201,223,234,0.95)] transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* TOP FLOATING TELEMETRY BAR */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3.5 sm:px-5 sm:pt-4">
        {/* Left: Navigation + Level Readout + Color-Lock LED Indicator */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onBackToLevels}
            aria-label="Back to Levels"
            className="hw-key inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs font-semibold text-[#EEF7FB]"
          >
            <ArrowLeft className="h-4 w-4 text-[#C9DFEA]" />
            <span className="hidden sm:inline">Levels</span>
          </button>

          <button
            type="button"
            onClick={onGoHome}
            aria-label="Home"
            title="Home"
            className="hw-key inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#C9DFEA] hover:text-[#EEF7FB]"
          >
            <Home className="h-4 w-4" />
          </button>

          <div className="hud-capsule flex h-9 items-center gap-2.5 rounded-xl px-3">
            <span className="font-mono-tech text-xs sm:text-sm font-bold text-[#EEF7FB]">
              {isPracticeMode
                ? 'LAB'
                : `LV.${String(gameState.puzzle.levelNumber).padStart(2, '0')}`}
              {!isPracticeMode && (
                <span className="text-[11px] font-medium text-[#C9DFEA]/60">/{TOTAL_LEVELS}</span>
              )}
            </span>

            <span className="h-3.5 w-px bg-[#C9DFEA]/20" />

            {/* Active Color LED Pips */}
            <div className="flex items-center gap-1" aria-label="Active colors">
              {gameState.puzzle.colorsUsed.map((c) => (
                <span
                  key={c}
                  title={BLOCK_COLOR_STYLES[c].name}
                  className={`h-2.5 w-2.5 rounded-full ${BLOCK_COLOR_STYLES[c].badgeBg} ring-1 ring-[#C9DFEA]/40`}
                />
              ))}
            </div>

            {/* Color-Lock LED Counter */}
            {totalColorLocks > 0 && (
              <>
                <span className="h-3.5 w-px bg-[#C9DFEA]/20" />
                <span
                  title="Color-Lock LEDs: match each glowing colored socket with the same block color"
                  className={`font-mono-tech inline-flex items-center gap-1 text-[11px] font-bold ${
                    satisfiedColorLocks === totalColorLocks
                      ? 'text-emerald-300'
                      : 'text-[#C9DFEA]'
                  }`}
                >
                  <LockKeyhole className="h-3 w-3" />
                  <span>
                    {satisfiedColorLocks}/{totalColorLocks}
                  </span>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right: Flow Streak + Coverage + Timer + Camera View Toggle + BGM + SFX */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          {gameState.flowStreak >= 2 && (
            <div className="hud-capsule inline-flex h-9 items-center gap-1 rounded-xl !border-[#FF4F31]/65 px-2.5 text-xs font-bold text-[#EEF7FB] shadow-[0_0_16px_rgba(255,79,49,0.3)]">
              <Flame className="h-3.5 w-3.5 text-[#FF4F31]" />
              <span className="font-mono-tech">×{gameState.flowStreak}</span>
            </div>
          )}

          <div className="hud-capsule inline-flex h-9 items-center gap-2 rounded-xl px-2.5 sm:px-3">
            <span className="font-mono-tech text-[11px] font-semibold text-[#C9DFEA]/70">
              {filledTargetCount}/{totalTargetCount}
            </span>
            <span className="h-3 w-px bg-[#C9DFEA]/20" />
            <span className="font-mono-tech text-xs font-bold text-[#EEF7FB]">
              {formatDuration(gameState.elapsedSeconds)}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleCameraView}
            title={
              cameraView === 'isometric'
                ? 'Switch to Top-Down View (V)'
                : 'Switch to 3D Isometric View (V)'
            }
            aria-label={cameraView === 'isometric' ? 'Switch to Top-Down View' : 'Switch to 3D View'}
            className="hw-key inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold text-[#EEF7FB]"
          >
            {cameraView === 'isometric' ? (
              <>
                <Box className="h-3.5 w-3.5 text-[#C9DFEA]" />
                <span className="font-mono-tech">3D</span>
              </>
            ) : (
              <>
                <Square className="h-3.5 w-3.5 text-[#C9DFEA]" />
                <span className="font-mono-tech">TOP</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMusic}
            title={musicEnabled ? 'Ambient Backsound: ON' : 'Ambient Backsound: OFF'}
            aria-label={musicEnabled ? 'Mute ambient music' : 'Enable ambient music'}
            className={`hw-key inline-flex h-9 w-9 items-center justify-center rounded-xl transition ${
              musicEnabled ? 'text-[#C9DFEA] hover:text-[#EEF7FB]' : 'text-[#C9DFEA]/40'
            }`}
          >
            <Music className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Sound FX: ON' : 'Sound FX: OFF'}
            aria-label={soundEnabled ? 'Mute audio' : 'Unmute audio'}
            className="hw-key inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#C9DFEA] hover:text-[#EEF7FB]"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#C9DFEA]/40" />
            )}
          </button>
        </div>
      </header>

      {/* BOTTOM FLOATING TACTILE DOCK */}
      <div className="flex flex-col items-center gap-2 px-3 pb-3 sm:px-5 sm:pb-4">
        {/* Micro Status Toast — Vermillion border for active Hints */}
        <div className="flex min-h-[26px] items-center justify-center">
          {statusMessage ? (
            <div
              className={`hud-capsule inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium text-[#EEF7FB] ${
                isHintToast
                  ? '!border-[#FF4F31]/80 shadow-[0_0_20px_rgba(255,79,49,0.3)]'
                  : '!border-[#C9DFEA]/45'
              }`}
            >
              {isHintToast && <Sparkles className="h-3.5 w-3.5 text-[#FF4F31]" />}
              <span>{statusMessage}</span>
            </div>
          ) : isDraggingFromBoard ? (
            <div className="hud-capsule rounded-full !border-[#C9DFEA]/55 px-3.5 py-1 text-xs font-medium text-[#C9DFEA]">
              Release outside the board to return block to tray
            </div>
          ) : selectedBlock?.placedPosition && !gameState.isCompleted ? (
            <button
              type="button"
              onClick={onRemoveSelected}
              className="pointer-events-auto hw-key-hint inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold text-[#EEF7FB]"
            >
              <CornerUpLeft className="h-3.5 w-3.5 text-[#FF4F31]" />
              <span>Lift Selected Block to Tray</span>
            </button>
          ) : null}
        </div>

        {/* Floating Hardware Dock Container */}
        <div className="hud-capsule pointer-events-auto flex w-full max-w-4xl flex-col gap-2.5 rounded-[24px] p-2.5 sm:p-3">
          {/* Row 1: Compact Horizontal Block Tray */}
          {trayBlocks.length === 0 ? (
            <div className="flex h-[74px] items-center justify-center gap-2 rounded-2xl border border-dashed border-[#C9DFEA]/35 bg-[#052131]/55 text-xs font-semibold text-[#C9DFEA]">
              <CheckCircle2 className="h-4 w-4" />
              <span>All blocks placed on matrix</span>
            </div>
          ) : (
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
              {trayBlocks.map((block) => {
                const shape = getShapeById(block.shapeId);
                const colorStyle = BLOCK_COLOR_STYLES[block.color];
                const isSelected = block.id === gameState.selectedBlockId;
                const isDragging = block.id === draggingBlockId;
                const isHinted = block.id === hintedBlockId;

                return (
                  <div
                    key={block.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`${colorStyle.name} ${shape.name}, rotated ${block.rotation} degrees`}
                    onPointerDown={(e) => onTrayBlockPointerDown(e, block)}
                    onKeyDown={(e) => {
                      if (e.key === 'r' || e.key === 'R') {
                        e.preventDefault();
                        onRotate(block.id);
                      }
                    }}
                    className={`relative flex h-[78px] min-w-[88px] shrink-0 flex-col items-center justify-center rounded-2xl border px-3 py-2 touch-none select-none cursor-grab active:cursor-grabbing transition-all duration-150 ${
                      isDragging
                        ? 'scale-90 border-[#C9DFEA]/10 bg-[#052131]/40 opacity-30'
                        : isHinted
                          ? 'border-[#FF4F31] bg-[#FF4F31]/16 shadow-[0_0_20px_rgba(255,79,49,0.38),inset_0_1px_0_rgba(255,180,165,0.35)]'
                          : isSelected
                            ? 'border-[#C9DFEA] bg-[#C9DFEA]/18 shadow-[0_0_18px_rgba(201,223,234,0.28),inset_0_1px_0_rgba(238,247,251,0.32)]'
                            : 'border-[#C9DFEA]/14 bg-[#052131]/65 hover:border-[#C9DFEA]/50 hover:bg-[#082E43]/85'
                    }`}
                  >
                    {/* Vermillion (#FF4F31) Hint Beacon */}
                    {isHinted && (
                      <span
                        title="Hint Piece"
                        className="absolute top-1.5 left-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF4F31] text-[#EEF7FB] shadow-[0_0_8px_rgba(255,79,49,0.9)]"
                      >
                        <Sparkles className="h-2.5 w-2.5" />
                      </span>
                    )}

                    {/* Quick inline rotate trigger on selected piece */}
                    {isSelected && (
                      <button
                        type="button"
                        aria-label={`Rotate ${shape.name}`}
                        title="Rotate 90° (R)"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRotate(block.id);
                        }}
                        className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-md bg-[#C9DFEA] text-[#082E43] hover:bg-[#EEF7FB]"
                      >
                        <RotateCw className="h-3 w-3" />
                      </button>
                    )}

                    <BlockPiece
                      shapeId={block.shapeId}
                      color={block.color}
                      rotation={block.rotation}
                      cellSize={13}
                      gap={2}
                      elevated={isSelected || isHinted}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Row 2: Precision Tactile Hardware Control Deck */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid w-full grid-cols-6 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
              <button
                type="button"
                disabled={!selectedBlock || gameState.isCompleted}
                onClick={() => onRotate()}
                className="hw-key-primary col-span-2 sm:col-span-1 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 sm:px-4 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>Rotate</span>
                <kbd className="font-mono-tech hidden sm:inline rounded bg-[#082E43]/15 px-1 text-[10px]">
                  R
                </kbd>
              </button>

              <button
                type="button"
                disabled={gameState.moveHistory.length === 0 || gameState.isCompleted}
                onClick={onUndo}
                aria-label="Undo"
                className="hw-key inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#EEF7FB] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Undo2 className="h-3.5 w-3.5 text-[#C9DFEA]" />
                <span className="hidden sm:inline">Undo</span>
              </button>

              {/* Signature Vermillion (#FF4F31) Hint Key */}
              <button
                type="button"
                disabled={gameState.isCompleted}
                onClick={onHint}
                aria-label="Hint"
                className="hw-key-hint inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#EEF7FB] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Lightbulb className="h-3.5 w-3.5 text-[#FF4F31]" />
                <span className="hidden sm:inline">Hint</span>
              </button>

              <button
                type="button"
                disabled={
                  gameState.blocks.every((b) => b.placedPosition === null) &&
                  gameState.moveHistory.length === 0
                }
                onClick={onReset}
                aria-label="Reset"
                className="hw-key inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#EEF7FB] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#C9DFEA]" />
                <span className="hidden sm:inline">Reset</span>
              </button>

              <button
                type="button"
                onClick={onNewGame}
                aria-label="New Puzzle"
                className="hw-key inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[#EEF7FB]"
              >
                <Shuffle className="h-3.5 w-3.5 text-[#C9DFEA]" />
                <span className="hidden sm:inline">New</span>
              </button>
            </div>

            {/* Subtle Seed & Controls Hint on Desktop */}
            <div className="hidden md:flex items-center gap-3 text-[11px] text-[#C9DFEA]/65">
              <span>Drag or tap 3D grid · Right-click lifts</span>
              <code className="font-mono-tech rounded-lg bg-[#052131]/85 px-2 py-1 text-[10px] font-semibold text-[#C9DFEA] ring-1 ring-[#C9DFEA]/15">
                #{gameState.puzzle.seed.toString(36).toUpperCase()}
              </code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
