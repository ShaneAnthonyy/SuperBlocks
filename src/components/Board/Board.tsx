import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import type {
  Block,
  BlockColor,
  GridCell,
  GridCoordinate,
  HintSuggestion,
} from '../../types/game';
import { coordKey } from '../../engine/gameLogic';
import { BLOCK_COLOR_STYLES } from '../../utils/colors';

export interface GhostPreview {
  color: BlockColor;
  cells: GridCoordinate[];
  invalidCells: GridCoordinate[];
  valid: boolean;
}

interface BoardProps {
  boardRef: RefObject<HTMLDivElement | null>;
  gridCells: GridCell[][];
  blocks: readonly Block[];
  colorsUsed: readonly BlockColor[];
  selectedBlockId: string | null;
  draggingBlockId: string | null;
  lastPlacedBlockId: string | null;
  ghostPreview: GhostPreview | null;
  activeHint: HintSuggestion | null;
  isCompleted: boolean;
  onCellHover: (coord: GridCoordinate | null) => void;
  onEmptyCellClick: (coord: GridCoordinate) => void;
  onPlacedBlockPointerDown: (
    e: ReactPointerEvent<HTMLDivElement>,
    blockId: string,
    cell: GridCoordinate
  ) => void;
  onPlacedBlockContextMenu: (blockId: string) => void;
}

export function Board({
  boardRef,
  gridCells,
  blocks,
  colorsUsed,
  selectedBlockId,
  draggingBlockId,
  lastPlacedBlockId,
  ghostPreview,
  activeHint,
  isCompleted,
  onCellHover,
  onEmptyCellClick,
  onPlacedBlockPointerDown,
  onPlacedBlockContextMenu,
}: BoardProps) {
  const blockMap = new Map(blocks.map((b) => [b.id, b]));

  const ghostCellSet = new Set<string>();
  const invalidGhostSet = new Set<string>();
  if (ghostPreview) {
    for (const c of ghostPreview.cells) {
      ghostCellSet.add(coordKey(c.row, c.col));
    }
    for (const c of ghostPreview.invalidCells) {
      invalidGhostSet.add(coordKey(c.row, c.col));
    }
  }

  const hintCellSet = new Set<string>();
  if (activeHint?.type === 'place' && activeHint.cells) {
    for (const c of activeHint.cells) {
      hintCellSet.add(coordKey(c.row, c.col));
    }
  }

  const conflictBlockSet = new Set<string>(activeHint?.conflictingBlockIds ?? []);

  return (
    <div
      className={`glass-frame relative mx-auto w-full max-w-[440px] overflow-hidden rounded-[30px] p-3.5 sm:p-4 transition-shadow duration-300 ${
        isCompleted ? 'animate-win-glow !border-[#8FB4E3]/80' : ''
      }`}
    >
      {/* Subtle diagonal glass sheen reflection */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-16 h-48 w-72 -rotate-12 rounded-full bg-gradient-to-br from-[#EEF1F6]/16 via-[#8FB4E3]/8 to-transparent blur-xl"
      />

      {/* Console Top Bezel Indicator Strip */}
      <div className="relative mb-2.5 flex items-center justify-between px-1.5">
        <div className="flex items-center gap-1.5">
          <span
            className={`h-2 w-2 rounded-full ${
              isCompleted
                ? 'bg-[#EEF1F6] shadow-[0_0_10px_rgba(238,241,246,1)]'
                : 'bg-[#8FB4E3] shadow-[0_0_8px_rgba(143,180,227,0.9)]'
            }`}
          />
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#EEF1F6]/80">
            {isCompleted ? 'Pattern Complete!' : '8×8 LED Matrix'}
          </span>
        </div>
        <div className="flex items-center gap-1.5" aria-label="Active level colors">
          {colorsUsed.map((color) => {
            const cStyle = BLOCK_COLOR_STYLES[color];
            return (
              <span
                key={color}
                title={cStyle.name}
                className={`h-2.5 w-2.5 rounded-full ${cStyle.badgeBg} ring-2 ring-[#EEF1F6]/30 shadow-sm`}
              />
            );
          })}
        </div>
      </div>

      {/* Interactive 8x8 Matrix inside Smoked Glass Well */}
      <div
        ref={boardRef}
        onPointerLeave={() => onCellHover(null)}
        className="relative grid aspect-square w-full grid-cols-8 gap-1 sm:gap-1.5 rounded-2xl border border-[#EEF1F6]/15 bg-[#0C1B33]/72 p-1.5 sm:p-2 shadow-[inset_0_4px_18px_rgba(4,10,22,0.75)] select-none"
        role="grid"
        aria-label="8 by 8 puzzle board"
      >
        {gridCells.map((row, rowIdx) =>
          row.map((cell, colIdx) => {
            const key = coordKey(rowIdx, colIdx);
            const occupiedId =
              cell.occupiedByBlockId && cell.occupiedByBlockId !== draggingBlockId
                ? cell.occupiedByBlockId
                : null;
            const placedBlock = occupiedId ? blockMap.get(occupiedId) : undefined;
            const isSelected = placedBlock !== undefined && placedBlock.id === selectedBlockId;
            const isFreshlyPlaced =
              placedBlock !== undefined && placedBlock.id === lastPlacedBlockId;
            const isConflict = placedBlock !== undefined && conflictBlockSet.has(placedBlock.id);

            const isGhost = ghostCellSet.has(key);
            const isInvalidGhost = invalidGhostSet.has(key);
            const isHintCell = hintCellSet.has(key) && !placedBlock;

            // Detect adjacent cells of the SAME block for cohesive polyomino corner rounding
            const sameTop =
              placedBlock !== undefined &&
              rowIdx > 0 &&
              gridCells[rowIdx - 1][colIdx].occupiedByBlockId === placedBlock.id &&
              placedBlock.id !== draggingBlockId;
            const sameBottom =
              placedBlock !== undefined &&
              rowIdx < gridCells.length - 1 &&
              gridCells[rowIdx + 1][colIdx].occupiedByBlockId === placedBlock.id &&
              placedBlock.id !== draggingBlockId;
            const sameLeft =
              placedBlock !== undefined &&
              colIdx > 0 &&
              gridCells[rowIdx][colIdx - 1].occupiedByBlockId === placedBlock.id &&
              placedBlock.id !== draggingBlockId;
            const sameRight =
              placedBlock !== undefined &&
              colIdx < row.length - 1 &&
              gridCells[rowIdx][colIdx + 1].occupiedByBlockId === placedBlock.id &&
              placedBlock.id !== draggingBlockId;

            const blockStyle = placedBlock ? BLOCK_COLOR_STYLES[placedBlock.color] : null;
            const ghostStyle = ghostPreview ? BLOCK_COLOR_STYLES[ghostPreview.color] : null;

            return (
              <div
                key={key}
                role="gridcell"
                aria-label={`Row ${rowIdx + 1} Column ${colIdx + 1}${
                  placedBlock
                    ? `, occupied by ${BLOCK_COLOR_STYLES[placedBlock.color].name} block`
                    : cell.isTarget
                      ? ', empty target cell'
                      : ', inactive cell'
                }`}
                onPointerEnter={() => onCellHover({ row: rowIdx, col: colIdx })}
                onClick={() => {
                  if (!placedBlock) {
                    onEmptyCellClick({ row: rowIdx, col: colIdx });
                  }
                }}
                onPointerDown={(e) => {
                  if (placedBlock) {
                    onPlacedBlockPointerDown(e, placedBlock.id, { row: rowIdx, col: colIdx });
                  }
                }}
                onContextMenu={(e) => {
                  if (placedBlock) {
                    e.preventDefault();
                    onPlacedBlockContextMenu(placedBlock.id);
                  }
                }}
                className={`relative flex items-center justify-center rounded-lg transition-colors duration-150 ${
                  placedBlock
                    ? 'cursor-grab active:cursor-grabbing touch-none'
                    : cell.isTarget
                      ? 'cursor-pointer border border-[#8FB4E3]/65 bg-[#16294A] shadow-[inset_0_0_12px_rgba(143,180,227,0.28)] hover:border-[#EEF1F6]/80 hover:bg-[#1E355E]'
                      : 'border border-[#16294A]/85 bg-[#0F203C]'
                }`}
              >
                {/* Unlit hardware pinhole on inactive cells */}
                {!cell.isTarget && !placedBlock && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#8793A8]/25" />
                )}

                {/* Glowing Ice-White / Ice-Blue LED indicator on unfilled target cells */}
                {cell.isTarget && !placedBlock && !isGhost && !isHintCell && (
                  <span className="h-2 w-2 rounded-full bg-[#EEF1F6] shadow-[0_0_10px_rgba(143,180,227,0.95)]" />
                )}

                {/* Placed Block Tile */}
                {placedBlock && blockStyle && (
                  <div
                    className={`absolute inset-0 flex items-center justify-center border-2 ${blockStyle.cellBg} ${blockStyle.cellHighlight} ${blockStyle.cellBorder} ${
                      isFreshlyPlaced ? 'animate-block-pop' : ''
                    } ${
                      isSelected
                        ? 'z-10 ring-2 ring-[#EEF1F6] ring-offset-1 ring-offset-[#0C1B33]'
                        : ''
                    } ${
                      isConflict
                        ? 'z-10 animate-pulse ring-2 ring-rose-400 ring-offset-1 ring-offset-[#0C1B33]'
                        : ''
                    }`}
                    style={{
                      borderTopLeftRadius: !sameTop && !sameLeft ? 8 : 3,
                      borderTopRightRadius: !sameTop && !sameRight ? 8 : 3,
                      borderBottomLeftRadius: !sameBottom && !sameLeft ? 8 : 3,
                      borderBottomRightRadius: !sameBottom && !sameRight ? 8 : 3,
                    }}
                  >
                    <span className={`h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full ${blockStyle.innerDot}`} />
                  </div>
                )}

                {/* Hint Target Cell Highlight */}
                {isHintCell && (
                  <div className="pointer-events-none absolute inset-0.5 z-10 flex items-center justify-center rounded-md border-2 border-dashed border-[#EEF1F6] bg-[#8FB4E3]/40 animate-hint-pulse">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#EEF1F6] shadow-[0_0_10px_rgba(238,241,246,1)]" />
                  </div>
                )}

                {/* Real-Time Placement Ghost Preview */}
                {isGhost && ghostStyle && (
                  <div
                    className={`pointer-events-none absolute inset-0 z-20 rounded-lg border-2 transition-all duration-75 ${
                      ghostPreview?.valid
                        ? `${ghostStyle.ghostBg} ${ghostStyle.ghostBorder} shadow-[inset_0_0_10px_rgba(238,241,246,0.25)]`
                        : isInvalidGhost
                          ? 'border-rose-400 bg-rose-500/45'
                          : 'border-rose-400/65 bg-rose-500/25'
                    }`}
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
