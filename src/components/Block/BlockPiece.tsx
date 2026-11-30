import type { BlockColor, Rotation } from '../../types/game';
import { getRotatedShapeCells, getShapeDimensions } from '../../engine/shapeLibrary';
import { BLOCK_COLOR_STYLES } from '../../utils/colors';

interface BlockPieceProps {
  shapeId: string;
  color: BlockColor;
  rotation: Rotation;
  cellSize?: number;
  gap?: number;
  className?: string;
  elevated?: boolean;
}

export function BlockPiece({
  shapeId,
  color,
  rotation,
  cellSize = 22,
  gap = 3,
  className = '',
  elevated = false,
}: BlockPieceProps) {
  const cells = getRotatedShapeCells(shapeId, rotation);
  const { rows, cols } = getShapeDimensions(cells);
  const style = BLOCK_COLOR_STYLES[color];

  const occupiedSet = new Set(cells.map((c) => `${c.row},${c.col}`));
  const totalWidth = cols * cellSize + Math.max(0, cols - 1) * gap;
  const totalHeight = rows * cellSize + Math.max(0, rows - 1) * gap;

  return (
    <div
      className={`relative select-none ${className}`}
      style={{ width: totalWidth, height: totalHeight }}
      aria-hidden="true"
    >
      {cells.map((cell) => {
        const hasTop = occupiedSet.has(`${cell.row - 1},${cell.col}`);
        const hasBottom = occupiedSet.has(`${cell.row + 1},${cell.col}`);
        const hasLeft = occupiedSet.has(`${cell.row},${cell.col - 1}`);
        const hasRight = occupiedSet.has(`${cell.row},${cell.col + 1}`);

        const top = cell.row * (cellSize + gap);
        const left = cell.col * (cellSize + gap);
        const radius = Math.max(4, Math.round(cellSize * 0.22));

        return (
          <div
            key={`${cell.row}-${cell.col}`}
            className={`absolute flex items-center justify-center border-2 ${style.cellBg} ${style.cellHighlight} ${style.cellBorder} ${
              elevated ? style.glowShadow : 'shadow-sm'
            }`}
            style={{
              top,
              left,
              width: cellSize,
              height: cellSize,
              borderTopLeftRadius: !hasTop && !hasLeft ? radius : 3,
              borderTopRightRadius: !hasTop && !hasRight ? radius : 3,
              borderBottomLeftRadius: !hasBottom && !hasLeft ? radius : 3,
              borderBottomRightRadius: !hasBottom && !hasRight ? radius : 3,
            }}
          >
            <span
              className={`rounded-full ${style.innerDot}`}
              style={{
                width: Math.max(5, Math.round(cellSize * 0.34)),
                height: Math.max(5, Math.round(cellSize * 0.34)),
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
