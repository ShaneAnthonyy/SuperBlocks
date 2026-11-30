import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { CheckCircle2, RotateCw, Sparkles } from 'lucide-react';
import type { Block, HintSuggestion } from '../../types/game';
import { getShapeById } from '../../engine/shapeLibrary';
import { BLOCK_COLOR_STYLES } from '../../utils/colors';
import { BlockPiece } from '../Block/BlockPiece';

interface BlockTrayProps {
  trayRef: RefObject<HTMLDivElement | null>;
  trayBlocks: readonly Block[];
  selectedBlockId: string | null;
  draggingBlockId: string | null;
  isDraggingFromBoard: boolean;
  activeHint: HintSuggestion | null;
  onBlockPointerDown: (e: ReactPointerEvent<HTMLDivElement>, block: Block) => void;
  onRotateBlock: (blockId: string) => void;
}

export function BlockTray({
  trayRef,
  trayBlocks,
  selectedBlockId,
  draggingBlockId,
  isDraggingFromBoard,
  activeHint,
  onBlockPointerDown,
  onRotateBlock,
}: BlockTrayProps) {
  const hintedBlockId = activeHint?.type === 'place' ? activeHint.blockId : null;

  return (
    <div
      ref={trayRef}
      className={`glass-panel rounded-3xl p-3.5 sm:p-4 transition-all duration-200 ${
        isDraggingFromBoard
          ? '!border-[#8FB4E3] !bg-[#8FB4E3]/20 shadow-[0_0_28px_rgba(143,180,227,0.28)]'
          : ''
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold tracking-wide text-[#EEF1F6]">
            Block Tray
          </h2>
          <span className="glass-subcard rounded-full px-2.5 py-0.5 text-xs font-semibold text-[#8FB4E3]">
            {trayBlocks.length} left
          </span>
        </div>
        {isDraggingFromBoard ? (
          <span className="text-xs font-medium text-[#8FB4E3]">
            Release here to return to tray
          </span>
        ) : (
          <span className="text-xs text-[#8793A8]">
            Drag or tap to place
          </span>
        )}
      </div>

      {trayBlocks.length === 0 ? (
        <div className="glass-subcard flex flex-col items-center justify-center rounded-2xl border-dashed border-[#8FB4E3]/45 py-8 text-center">
          <CheckCircle2 className="mb-2 h-7 w-7 text-[#8FB4E3]" />
          <p className="text-sm font-semibold text-[#EEF1F6]">All blocks placed!</p>
          <p className="mt-0.5 text-xs text-[#8793A8]">
            Check the board or finish adjusting blocks.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
          {trayBlocks.map((block) => {
            const shape = getShapeById(block.shapeId);
            const colorStyle = BLOCK_COLOR_STYLES[block.color];
            const isSelected = block.id === selectedBlockId;
            const isDragging = block.id === draggingBlockId;
            const isHinted = block.id === hintedBlockId;

            return (
              <div
                key={block.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${colorStyle.name} ${shape.name}, rotated ${block.rotation} degrees`}
                onPointerDown={(e) => onBlockPointerDown(e, block)}
                onKeyDown={(e) => {
                  if (e.key === 'r' || e.key === 'R') {
                    e.preventDefault();
                    onRotateBlock(block.id);
                  }
                }}
                className={`group relative flex min-h-[112px] flex-col items-center justify-between rounded-2xl border p-2.5 touch-none select-none cursor-grab active:cursor-grabbing transition-all duration-150 ${
                  isDragging
                    ? 'scale-95 border-[#EEF1F6]/10 bg-[#0C1B33]/40 opacity-35'
                    : isSelected
                      ? 'border-[#8FB4E3]/90 bg-gradient-to-br from-[#8FB4E3]/24 via-[#16294A]/70 to-[#0C1B33]/60 shadow-[0_0_22px_rgba(143,180,227,0.28),inset_0_1px_0_rgba(238,241,246,0.35)] -translate-y-0.5'
                      : isHinted
                        ? 'border-[#EEF1F6]/75 bg-[#8FB4E3]/22 shadow-[0_0_20px_rgba(143,180,227,0.28),inset_0_1px_0_rgba(238,241,246,0.3)]'
                        : 'glass-subcard hover:border-[#8FB4E3]/50 hover:bg-[#16294A]/65'
                }`}
              >
                {/* Top row: shape label + quick rotate trigger */}
                <div className="flex w-full items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#8793A8]">
                    <span className={`h-2 w-2 rounded-full ${colorStyle.badgeBg}`} />
                    <span className="truncate max-w-[78px] text-[#EEF1F6]/85">{shape.name}</span>
                  </span>

                  <button
                    type="button"
                    title="Rotate 90° clockwise"
                    aria-label={`Rotate ${shape.name}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRotateBlock(block.id);
                    }}
                    className={`flex h-6 w-6 items-center justify-center rounded-lg border transition-colors ${
                      isSelected
                        ? 'border-[#8FB4E3]/70 bg-[#8FB4E3] text-[#0C1B33] hover:bg-[#EEF1F6]'
                        : 'border-[#8793A8]/30 bg-[#16294A] text-[#8FB4E3] hover:border-[#8FB4E3] hover:text-[#EEF1F6]'
                    }`}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Centered visual polyomino preview */}
                <div className="my-1.5 flex flex-1 items-center justify-center">
                  <BlockPiece
                    shapeId={block.shapeId}
                    color={block.color}
                    rotation={block.rotation}
                    cellSize={18}
                    gap={2}
                    elevated={isSelected}
                  />
                </div>

                {/* Hint indicator chip */}
                {isHinted && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#8FB4E3] px-2.5 py-0.5 text-[10px] font-bold text-[#0C1B33]">
                    <Sparkles className="h-3 w-3" />
                    Hint Piece
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
