import type { BlockShape, GridCoordinate, Rotation } from '../types/game';

export const ALL_ROTATIONS: readonly Rotation[] = [0, 90, 180, 270] as const;

export function normalizeCells(cells: readonly GridCoordinate[]): GridCoordinate[] {
  if (cells.length === 0) return [];
  let minRow = Infinity;
  let minCol = Infinity;
  for (const c of cells) {
    if (c.row < minRow) minRow = c.row;
    if (c.col < minCol) minCol = c.col;
  }
  return cells
    .map((c) => ({ row: c.row - minRow, col: c.col - minCol }))
    .sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
}

export function cellsSignature(cells: readonly GridCoordinate[]): string {
  return normalizeCells(cells)
    .map((c) => `${c.row},${c.col}`)
    .join(';');
}

export function rotateOnceClockwise(cells: readonly GridCoordinate[]): GridCoordinate[] {
  if (cells.length === 0) return [];
  const normalized = normalizeCells(cells);
  let maxRow = 0;
  for (const c of normalized) {
    if (c.row > maxRow) maxRow = c.row;
  }
  const height = maxRow + 1;
  return normalizeCells(normalized.map((c) => ({ row: c.col, col: height - 1 - c.row })));
}

export function rotateCellsClockwise(
  cells: readonly GridCoordinate[],
  rotation: Rotation
): GridCoordinate[] {
  const steps = ((rotation / 90) % 4 + 4) % 4;
  let current = normalizeCells(cells);
  for (let i = 0; i < steps; i++) {
    current = rotateOnceClockwise(current);
  }
  return current;
}

export function rotateDirectionClockwise(rotation: Rotation): Rotation {
  return (((rotation + 90) % 360) as Rotation);
}

export function getShapeDimensions(cells: readonly GridCoordinate[]): { rows: number; cols: number } {
  if (cells.length === 0) return { rows: 0, cols: 0 };
  let maxRow = 0;
  let maxCol = 0;
  for (const c of cells) {
    if (c.row > maxRow) maxRow = c.row;
    if (c.col > maxCol) maxCol = c.col;
  }
  return { rows: maxRow + 1, cols: maxCol + 1 };
}

function makeShape(
  id: string,
  name: string,
  coords: readonly [number, number][],
  tier: 1 | 2 | 3
): BlockShape {
  const cells = normalizeCells(coords.map(([row, col]) => ({ row, col })));
  const uniqueSigs = new Set<string>();
  for (const rot of ALL_ROTATIONS) {
    uniqueSigs.add(cellsSignature(rotateCellsClockwise(cells, rot)));
  }
  const count = uniqueSigs.size;
  const uniqueRotations: 1 | 2 | 4 = count === 1 ? 1 : count === 2 ? 2 : 4;
  return { id, name, cells, tier, uniqueRotations };
}

/**
 * 20 distinct one-sided polyomino shapes (monomino through pentomino).
 * Every shape is orthogonally connected and unique under 90° rotations.
 */
export const SHAPE_LIBRARY: readonly BlockShape[] = [
  // Tier 1: Simple (1–4 cells, low rotational complexity)
  makeShape('mono', 'Single', [[0, 0]], 1),
  makeShape('domino', 'Domino', [[0, 0], [0, 1]], 1),
  makeShape('tri_line', 'Line 3', [[0, 0], [0, 1], [0, 2]], 1),
  makeShape('tri_corner', 'Mini L', [[0, 0], [1, 0], [1, 1]], 1),
  makeShape('tet_square', 'Square', [[0, 0], [0, 1], [1, 0], [1, 1]], 1),
  makeShape('tet_line', 'Line 4', [[0, 0], [0, 1], [0, 2], [0, 3]], 1),

  // Tier 2: Classic tetrominoes (4 cells, asymmetric & chiral)
  makeShape('tet_l', 'L-Shape', [[0, 0], [1, 0], [2, 0], [2, 1]], 2),
  makeShape('tet_j', 'J-Shape', [[0, 1], [1, 1], [2, 1], [2, 0]], 2),
  makeShape('tet_t', 'T-Shape', [[0, 0], [0, 1], [0, 2], [1, 1]], 2),
  makeShape('tet_s', 'Zigzag S', [[0, 1], [0, 2], [1, 0], [1, 1]], 2),
  makeShape('tet_z', 'Zigzag Z', [[0, 0], [0, 1], [1, 1], [1, 2]], 2),

  // Tier 3: Complex pentominoes (5 cells)
  makeShape('pent_plus', 'Plus', [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], 3),
  makeShape('pent_u', 'Arch U', [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]], 3),
  makeShape('pent_p', 'P-Block', [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]], 3),
  makeShape('pent_v', 'Corner V', [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], 3),
  makeShape('pent_t', 'Tall T', [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]], 3),
  makeShape('pent_w', 'Stairs W', [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]], 3),
  makeShape('pent_long_l', 'Long L', [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]], 3),
  makeShape('pent_f', 'F-Block', [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1]], 3),
  makeShape('pent_y', 'Y-Block', [[0, 1], [1, 0], [1, 1], [2, 1], [3, 1]], 3),
] as const;

/**
 * Pairs of look-alike or mirror-image shapes used to increase spatial challenge
 * at intermediate and hard levels.
 */
export const SIMILAR_SHAPE_PAIRS: readonly (readonly [string, string])[] = [
  ['tet_l', 'tet_j'],
  ['tet_s', 'tet_z'],
  ['tri_corner', 'tet_l'],
  ['tet_l', 'pent_long_l'],
  ['pent_f', 'pent_y'],
  ['pent_u', 'pent_v'],
  ['pent_p', 'tet_square'],
  ['tet_t', 'pent_t'],
] as const;

const SHAPE_MAP = new Map<string, BlockShape>(SHAPE_LIBRARY.map((s) => [s.id, s]));

const ROTATED_CACHE = new Map<string, GridCoordinate[]>();
const UNIQUE_ROTATIONS_CACHE = new Map<string, Rotation[]>();

for (const shape of SHAPE_LIBRARY) {
  const seen = new Set<string>();
  const uniqueRots: Rotation[] = [];
  for (const rot of ALL_ROTATIONS) {
    const rotated = rotateCellsClockwise(shape.cells, rot);
    ROTATED_CACHE.set(`${shape.id}:${rot}`, rotated);
    const sig = cellsSignature(rotated);
    if (!seen.has(sig)) {
      seen.add(sig);
      uniqueRots.push(rot);
    }
  }
  UNIQUE_ROTATIONS_CACHE.set(shape.id, uniqueRots);
}

export function getShapeById(shapeId: string): BlockShape {
  const shape = SHAPE_MAP.get(shapeId);
  if (!shape) {
    throw new Error(`Unknown shape id: ${shapeId}`);
  }
  return shape;
}

export function getRotatedShapeCells(shapeId: string, rotation: Rotation): GridCoordinate[] {
  const cached = ROTATED_CACHE.get(`${shapeId}:${rotation}`);
  if (cached) return cached;
  const shape = getShapeById(shapeId);
  return rotateCellsClockwise(shape.cells, rotation);
}

export function getUniqueRotationsForShape(shapeId: string): Rotation[] {
  const cached = UNIQUE_ROTATIONS_CACHE.get(shapeId);
  if (cached) return cached;
  return [...ALL_ROTATIONS];
}
