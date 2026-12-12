import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  CornerUpLeft,
  Lightbulb,
  RotateCcw,
  RotateCw,
  Shuffle,
  Undo2,
} from 'lucide-react';
import type { Block, GridCoordinate, LevelStats } from '../types/game';
import { getLevelConfig, GRID_SIZE } from '../engine/levels';
import { validatePlacement } from '../engine/gameLogic';
import { getRotatedShapeCells, getShapeDimensions } from '../engine/shapeLibrary';
import { useGame } from '../hooks/useGame';
import { Board, type GhostPreview } from '../components/Board/Board';
import { BlockPiece } from '../components/Block/BlockPiece';
import { BlockTray } from '../components/BlockTray/BlockTray';
import { GameHeader } from '../components/GameHeader/GameHeader';
import { LevelCompletedModal } from '../components/GameModal/LevelCompletedModal';

interface GamePageProps {
  levelNumber: number;
  soundEnabled: boolean;
  levelStats?: LevelStats;
  onToggleSound: () => void;
  onAttemptStart: (levelNumber: number) => void;
  onLevelComplete: (levelNumber: number, elapsedSeconds: number) => void;
  onSelectLevel: (levelNumber: number) => void;
  onBackToLevels: () => void;
  onGoHome: () => void;
}

interface DragSession {
  blockId: string;
  source: 'tray' | 'board';
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  hasMoved: boolean;
  grabOffsetCell: GridCoordinate;
  cellSize: number;
  gap: number;
}

interface BoardMetrics {
  innerLeft: number;
  innerTop: number;
  innerWidth: number;
  innerHeight: number;
  cellSize: number;
  gap: number;
  step: number;
  rect: DOMRect;
}

function measureBoard(boardEl: HTMLDivElement | null): BoardMetrics | null {
  if (!boardEl) return null;
  const rect = boardEl.getBoundingClientRect();
  const cs = window.getComputedStyle(boardEl);
  const padLeft = parseFloat(cs.paddingLeft) || 0;
  const padTop = parseFloat(cs.paddingTop) || 0;
  const padRight = parseFloat(cs.paddingRight) || 0;
  const padBottom = parseFloat(cs.paddingBottom) || 0;
  const gap = parseFloat(cs.columnGap || cs.gap) || 4;

  const innerWidth = rect.width - padLeft - padRight;
  const innerHeight = rect.height - padTop - padBottom;
  const cellSize = (innerWidth - gap * (GRID_SIZE - 1)) / GRID_SIZE;

  return {
    innerLeft: rect.left + padLeft,
    innerTop: rect.top + padTop,
    innerWidth,
    innerHeight,
    cellSize,
    gap,
    step: cellSize + gap,
    rect,
  };
}

export function GamePage({
  levelNumber,
  soundEnabled,
  levelStats,
  onToggleSound,
  onAttemptStart,
  onLevelComplete,
  onSelectLevel,
  onBackToLevels,
  onGoHome,
}: GamePageProps) {
  const levelConfig = getLevelConfig(levelNumber);

  const {
    gameState,
    gridCells,
    selectedBlock,
    trayBlocks,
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
  } = useGame({
    levelNumber,
    soundEnabled,
    onAttemptStart,
    onLevelComplete,
  });

  const boardRef = useRef<HTMLDivElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);

  const [hoveredCell, setHoveredCell] = useState<GridCoordinate | null>(null);
  const [drag, setDrag] = useState<DragSession | null>(null);
  const [showCompleteModal, setShowCompleteModal] = useState(false);

  // Brief celebratory pause before presenting the Level Completed modal
  useEffect(() => {
    if (!gameState.isCompleted) {
      setShowCompleteModal(false);
      return;
    }
    const timer = window.setTimeout(() => setShowCompleteModal(true), 420);
    return () => window.clearTimeout(timer);
  }, [gameState.isCompleted]);

  // Clear active drag when puzzle resets or changes
  useEffect(() => {
    setDrag(null);
    setHoveredCell(null);
  }, [gameState.puzzle.id]);

  // Smart click/hover anchor snapping for tray blocks
  const resolveSmartAnchor = useCallback(
    (block: Block, targetCell: GridCoordinate): GridCoordinate => {
      const relCells = getRotatedShapeCells(block.shapeId, block.rotation);
      const { rows, cols } = getShapeDimensions(relCells);

      const centeredAnchor: GridCoordinate = {
        row: targetCell.row - Math.floor((rows - 1) / 2),
        col: targetCell.col - Math.floor((cols - 1) / 2),
      };

      if (
        validatePlacement(gameState.puzzle, gameState.blocks, block.id, centeredAnchor, block.rotation)
          .valid
      ) {
        return centeredAnchor;
      }

      // Check every anchor where one of the block's cells lands directly on targetCell
      let bestValid: GridCoordinate | null = null;
      let bestDist = Infinity;

      for (const cell of relCells) {
        const candidate: GridCoordinate = {
          row: targetCell.row - cell.row,
          col: targetCell.col - cell.col,
        };
        if (
          validatePlacement(gameState.puzzle, gameState.blocks, block.id, candidate, block.rotation)
            .valid
        ) {
          const centerR = candidate.row + (rows - 1) / 2;
          const centerC = candidate.col + (cols - 1) / 2;
          const dist = Math.hypot(centerR - targetCell.row, centerC - targetCell.col);
          if (dist < bestDist) {
            bestDist = dist;
            bestValid = candidate;
          }
        }
      }

      return bestValid ?? centeredAnchor;
    },
    [gameState.blocks, gameState.puzzle]
  );

  // Compute snapped grid anchor for an active drag session
  const computeDragGridAnchor = useCallback(
    (session: DragSession, block?: Block): { anchor: GridCoordinate; overBoard: boolean } => {
      const metrics = measureBoard(boardRef.current);
      if (!metrics) return { anchor: { row: -10, col: -10 }, overBoard: false };

      const touchLiftY = session.pointerType === 'touch' ? 48 : 0;
      const effectiveX = session.currentX;
      const effectiveY = session.currentY - touchLiftY;

      const margin = metrics.cellSize * 0.85;
      const overBoard =
        effectiveX >= metrics.rect.left - margin &&
        effectiveX <= metrics.rect.right + margin &&
        effectiveY >= metrics.rect.top - margin &&
        effectiveY <= metrics.rect.bottom + margin;

      let grabRow = session.grabOffsetCell.row;
      let grabCol = session.grabOffsetCell.col;
      if (block) {
        const dims = getShapeDimensions(getRotatedShapeCells(block.shapeId, block.rotation));
        grabRow = Math.min(grabRow, Math.max(0, dims.rows - 1));
        grabCol = Math.min(grabCol, Math.max(0, dims.cols - 1));
      }

      const overlayLeft = effectiveX - (grabCol + 0.5) * metrics.step + metrics.gap / 2;
      const overlayTop = effectiveY - (grabRow + 0.5) * metrics.step + metrics.gap / 2;

      const anchorCol = Math.round((overlayLeft - metrics.innerLeft) / metrics.step);
      const anchorRow = Math.round((overlayTop - metrics.innerTop) / metrics.step);

      return { anchor: { row: anchorRow, col: anchorCol }, overBoard };
    },
    []
  );

  // Start potential drag from a tray block
  const handleTrayBlockPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, block: Block) => {
      if (gameState.isCompleted || e.button === 2) return;
      e.preventDefault();

      const metrics = measureBoard(boardRef.current);
      const relCells = getRotatedShapeCells(block.shapeId, block.rotation);
      const { rows, cols } = getShapeDimensions(relCells);

      setDrag({
        blockId: block.id,
        source: 'tray',
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        hasMoved: false,
        grabOffsetCell: {
          row: Math.floor((rows - 1) / 2),
          col: Math.floor((cols - 1) / 2),
        },
        cellSize: metrics?.cellSize ?? 44,
        gap: metrics?.gap ?? 6,
      });
    },
    [gameState.isCompleted]
  );

  // Start potential drag from an already-placed board block
  const handlePlacedBlockPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, blockId: string, cell: GridCoordinate) => {
      if (gameState.isCompleted || e.button === 2) return;
      const block = gameState.blocks.find((b) => b.id === blockId);
      if (!block || !block.placedPosition) return;
      e.preventDefault();

      const metrics = measureBoard(boardRef.current);
      setDrag({
        blockId: block.id,
        source: 'board',
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        hasMoved: false,
        grabOffsetCell: {
          row: cell.row - block.placedPosition.row,
          col: cell.col - block.placedPosition.col,
        },
        cellSize: metrics?.cellSize ?? 44,
        gap: metrics?.gap ?? 6,
      });
    },
    [gameState.blocks, gameState.isCompleted]
  );

  // Global window pointermove / pointerup listeners during drag
  useEffect(() => {
    if (!drag) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerId !== drag.pointerId) return;
      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      const moved = drag.hasMoved || dist >= 6;
      setDrag((prev) =>
        prev
          ? {
              ...prev,
              currentX: e.clientX,
              currentY: e.clientY,
              hasMoved: moved,
            }
          : null
      );
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerId !== drag.pointerId) return;

      const finalSession: DragSession = {
        ...drag,
        currentX: e.clientX,
        currentY: e.clientY,
      };
      setDrag(null);

      // Short tap/click rather than drag
      if (!finalSession.hasMoved) {
        if (finalSession.source === 'tray') {
          selectBlock(finalSession.blockId);
        } else {
          // Tap a placed block once to select; tap again while selected to return to tray
          if (gameState.selectedBlockId === finalSession.blockId) {
            removeBlock(finalSession.blockId);
          } else {
            selectBlock(finalSession.blockId);
          }
        }
        return;
      }

      // Drag finished
      const draggedBlock = gameState.blocks.find((b) => b.id === finalSession.blockId);
      if (!draggedBlock) return;
      const { anchor, overBoard } = computeDragGridAnchor(finalSession, draggedBlock);

      if (overBoard) {
        placeBlock(finalSession.blockId, anchor, draggedBlock.rotation);
      } else if (finalSession.source === 'board') {
        // Dragged off the board -> smoothly return to block tray
        removeBlock(finalSession.blockId);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [
    drag,
    computeDragGridAnchor,
    gameState.blocks,
    gameState.selectedBlockId,
    placeBlock,
    removeBlock,
    selectBlock,
  ]);

  // Keyboard shortcuts for desktop comfort
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameState.isCompleted) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
        if (gameState.selectedBlockId || drag?.blockId) {
          e.preventDefault();
          rotateSelectedOrBlock(drag?.blockId ?? gameState.selectedBlockId ?? undefined);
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
    drag?.blockId,
    gameState.isCompleted,
    gameState.selectedBlockId,
    removeBlock,
    requestHint,
    rotateSelectedOrBlock,
    selectBlock,
    selectedBlock,
    undo,
  ]);

  // Empty board cell click -> place currently selected unplaced block
  const handleEmptyCellClick = useCallback(
    (coord: GridCoordinate) => {
      if (gameState.isCompleted || drag?.hasMoved) return;
      if (!selectedBlock || selectedBlock.placedPosition !== null) return;
      const anchor = resolveSmartAnchor(selectedBlock, coord);
      placeBlock(selectedBlock.id, anchor, selectedBlock.rotation);
    },
    [drag?.hasMoved, gameState.isCompleted, placeBlock, resolveSmartAnchor, selectedBlock]
  );

  // Real-time ghost preview (either active drag or desktop hover with selected tray block)
  const ghostPreview: GhostPreview | null = useMemo(() => {
    if (gameState.isCompleted) return null;

    if (drag?.hasMoved) {
      const draggedBlock = gameState.blocks.find((b) => b.id === drag.blockId);
      if (!draggedBlock) return null;
      const { anchor, overBoard } = computeDragGridAnchor(drag, draggedBlock);
      if (!overBoard) return null;
      const check = validatePlacement(
        gameState.puzzle,
        gameState.blocks,
        draggedBlock.id,
        anchor,
        draggedBlock.rotation
      );
      return {
        color: draggedBlock.color,
        cells: check.cells,
        invalidCells: check.invalidCells,
        valid: check.valid,
      };
    }

    if (hoveredCell && selectedBlock && selectedBlock.placedPosition === null) {
      const anchor = resolveSmartAnchor(selectedBlock, hoveredCell);
      const check = validatePlacement(
        gameState.puzzle,
        gameState.blocks,
        selectedBlock.id,
        anchor,
        selectedBlock.rotation
      );
      return {
        color: selectedBlock.color,
        cells: check.cells,
        invalidCells: check.invalidCells,
        valid: check.valid,
      };
    }

    return null;
  }, [
    computeDragGridAnchor,
    drag,
    gameState.blocks,
    gameState.isCompleted,
    gameState.puzzle,
    hoveredCell,
    resolveSmartAnchor,
    selectedBlock,
  ]);

  // Compute live floating overlay coordinates while actively dragging
  const draggedBlockObj = drag?.hasMoved
    ? gameState.blocks.find((b) => b.id === drag.blockId) ?? null
    : null;

  let overlayStyle: { left: number; top: number } | null = null;
  if (drag?.hasMoved && draggedBlockObj) {
    const touchLiftY = drag.pointerType === 'touch' ? 48 : 0;
    const step = drag.cellSize + drag.gap;
    const dims = getShapeDimensions(
      getRotatedShapeCells(draggedBlockObj.shapeId, draggedBlockObj.rotation)
    );
    const grabRow = Math.min(drag.grabOffsetCell.row, Math.max(0, dims.rows - 1));
    const grabCol = Math.min(drag.grabOffsetCell.col, Math.max(0, dims.cols - 1));
    overlayStyle = {
      left: drag.currentX - (grabCol + 0.5) * step + drag.gap / 2,
      top: drag.currentY - touchLiftY - (grabRow + 0.5) * step + drag.gap / 2,
    };
  }

  return (
    <div className="glass-backdrop min-h-screen w-full px-3 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
        <GameHeader
          levelNumber={gameState.puzzle.levelNumber}
          difficulty={levelConfig.difficulty}
          colorsUsed={gameState.puzzle.colorsUsed}
          filledCells={filledTargetCount}
          totalCells={totalTargetCount}
          progressPercent={progressPercent}
          elapsedSeconds={gameState.elapsedSeconds}
          soundEnabled={soundEnabled}
          onToggleSound={onToggleSound}
          onBackToLevels={onBackToLevels}
          onGoHome={onGoHome}
        />

        {/* Main Responsive Workspace: Board on Left/Top, Controls + Tray on Right/Bottom */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-6">
          {/* Left Column: Board + Status Banner + Control Deck */}
          <div className="flex flex-col gap-3.5">
            <Board
              boardRef={boardRef}
              gridCells={gridCells}
              blocks={gameState.blocks}
              colorsUsed={gameState.puzzle.colorsUsed}
              selectedBlockId={gameState.selectedBlockId}
              draggingBlockId={drag?.hasMoved ? drag.blockId : null}
              lastPlacedBlockId={gameState.lastPlacedBlockId}
              ghostPreview={ghostPreview}
              activeHint={gameState.activeHint}
              isCompleted={gameState.isCompleted}
              onCellHover={setHoveredCell}
              onEmptyCellClick={handleEmptyCellClick}
              onPlacedBlockPointerDown={handlePlacedBlockPointerDown}
              onPlacedBlockContextMenu={removeBlock}
            />

            {/* Contextual Feedback Strip */}
            <div className="min-h-[28px] px-1 text-center">
              {statusMessage ? (
                <p className="glass-panel inline-flex items-center rounded-full !border-[#8FB4E3]/45 px-3.5 py-1 text-xs font-medium text-[#EEF1F6]">
                  {statusMessage}
                </p>
              ) : (
                <p className="text-xs text-[#8793A8]">
                  {selectedBlock?.placedPosition
                    ? 'Tap placed block again, right-click, or drag off board to return to tray.'
                    : 'Drag blocks onto glowing LED cells, or select a block and tap the grid. Press R to rotate.'}
                </p>
              )}
            </div>

            {/* Tactile Control Deck */}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              <button
                type="button"
                disabled={!selectedBlock || gameState.isCompleted}
                onClick={() => rotateSelectedOrBlock()}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#EEF1F6]/50 bg-[#8FB4E3] px-3 py-2.5 text-xs sm:text-sm font-bold text-[#0C1B33] shadow-[0_8px_22px_rgba(143,180,227,0.32),inset_0_1px_0_rgba(238,241,246,0.75)] transition hover:bg-[#EEF1F6] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCw className="h-4 w-4" />
                <span>Rotate</span>
              </button>

              <button
                type="button"
                disabled={gameState.moveHistory.length === 0 || gameState.isCompleted}
                onClick={undo}
                className="glass-btn inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-semibold text-[#EEF1F6] transition disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Undo2 className="h-4 w-4 text-[#8FB4E3]" />
                <span>Undo</span>
              </button>

              <button
                type="button"
                disabled={gameState.isCompleted}
                onClick={requestHint}
                className="glass-btn inline-flex items-center justify-center gap-1.5 rounded-2xl !border-[#8FB4E3]/45 !bg-[#8FB4E3]/18 px-3 py-2.5 text-xs sm:text-sm font-semibold text-[#EEF1F6] transition hover:!bg-[#8FB4E3]/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Lightbulb className="h-4 w-4 text-[#8FB4E3]" />
                <span>Hint</span>
              </button>

              <button
                type="button"
                disabled={
                  gameState.blocks.every((b) => b.placedPosition === null) &&
                  gameState.moveHistory.length === 0
                }
                onClick={resetPuzzle}
                className="glass-btn inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-semibold text-[#EEF1F6] transition disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4 text-[#8FB4E3]" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={() => startNewGame(levelNumber)}
                className="glass-btn inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-semibold text-[#EEF1F6] transition"
              >
                <Shuffle className="h-4 w-4 text-[#8FB4E3]" />
                <span>New</span>
              </button>
            </div>

            {/* Extra mobile-friendly Return to Tray button when a placed block is selected */}
            {selectedBlock?.placedPosition && !gameState.isCompleted && (
              <button
                type="button"
                onClick={() => removeBlock(selectedBlock.id)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-200 backdrop-blur-md transition hover:bg-rose-500/25"
              >
                <CornerUpLeft className="h-3.5 w-3.5" />
                <span>Return Selected Block to Tray</span>
              </button>
            )}
          </div>

          {/* Right Column: Block Tray + Seed/Session Meta */}
          <div className="flex flex-col gap-3">
            <BlockTray
              trayRef={trayRef}
              trayBlocks={trayBlocks}
              selectedBlockId={gameState.selectedBlockId}
              draggingBlockId={drag?.hasMoved ? drag.blockId : null}
              isDraggingFromBoard={Boolean(drag?.hasMoved && drag.source === 'board')}
              activeHint={gameState.activeHint}
              onBlockPointerDown={handleTrayBlockPointerDown}
              onRotateBlock={(id) => rotateSelectedOrBlock(id)}
            />

            <div className="glass-panel flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-[11px] text-[#8793A8]">
              <span>
                Puzzle Seed:{' '}
                <code className="glass-subcard rounded px-1.5 py-0.5 font-mono text-[#8FB4E3]">
                  #{gameState.puzzle.seed.toString(36).toUpperCase()}
                </code>
              </span>
              <span>
                Blocks: <strong className="text-[#EEF1F6]">{gameState.blocks.length}</strong> • Moves:{' '}
                <strong className="text-[#EEF1F6]">{gameState.movesCount}</strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Drag Preview Layer */}
      {drag?.hasMoved && draggedBlockObj && overlayStyle && (
        <div
          className="pointer-events-none fixed z-50 drop-shadow-[0_18px_28px_rgba(4,10,22,0.75)]"
          style={{
            left: overlayStyle.left,
            top: overlayStyle.top,
          }}
        >
          <BlockPiece
            shapeId={draggedBlockObj.shapeId}
            color={draggedBlockObj.color}
            rotation={draggedBlockObj.rotation}
            cellSize={drag.cellSize}
            gap={drag.gap}
            elevated
          />
        </div>
      )}

      {/* Level Completed Modal */}
      {showCompleteModal && (
        <LevelCompletedModal
          levelNumber={gameState.puzzle.levelNumber}
          elapsedSeconds={gameState.elapsedSeconds}
          bestTimeSeconds={levelStats?.bestTimeSeconds ?? null}
          movesCount={gameState.movesCount}
          maxFlowStreak={gameState.maxFlowStreak}
          earnedStars={1}
          onNextLevel={() => onSelectLevel(Math.min(40, levelNumber + 1))}
          onReplay={() => startNewGame(levelNumber)}
          onBackToLevels={onBackToLevels}
        />
      )}
    </div>
  );
}
