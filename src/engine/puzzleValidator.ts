import type {
  Block,
  BlockColor,
  HintSuggestion,
  LevelConfig,
  Puzzle,
  Rotation,
  SolutionPlacement,
} from '../types/game';
import { ALL_COLORS, getRequiredColorCount, GRID_SIZE } from './levels';
import { coordKey, getAbsoluteCells, getColorLockMap, getTargetCellSet } from './gameLogic';
import { getShapeById, getUniqueRotationsForShape } from './shapeLibrary';

export interface PuzzleValidationResult {
  valid: boolean;
  errors: string[];
}

export function isConnectedCells(cells: readonly { row: number; col: number }[]): boolean {
  if (cells.length <= 1) return true;
  const cellSet = new Set(cells.map((c) => coordKey(c.row, c.col)));
  const visited = new Set<string>();
  const queue = [cells[0]];
  visited.add(coordKey(cells[0].row, cells[0].col));

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const [dr, dc] of dirs) {
      const nr = curr.row + dr;
      const nc = curr.col + dc;
      const key = coordKey(nr, nc);
      if (cellSet.has(key) && !visited.has(key)) {
        visited.add(key);
        queue.push({ row: nr, col: nc });
      }
    }
  }

  return visited.size === cellSet.size;
}

/**
 * Verifies every structural, color-progression, Color-Lock LED, and solvability invariant
 * of a generated puzzle before it is shown to the player.
 */
export function validatePuzzle(
  puzzle: Puzzle,
  levelConfig?: LevelConfig
): PuzzleValidationResult {
  const errors: string[] = [];

  if (puzzle.gridSize !== GRID_SIZE) {
    errors.push(`Expected grid size ${GRID_SIZE}, got ${puzzle.gridSize}`);
  }

  if (puzzle.targetCells.length === 0) {
    errors.push('Puzzle has no target cells');
  }

  const targetSet = new Set<string>();
  for (const cell of puzzle.targetCells) {
    if (
      cell.row < 0 ||
      cell.row >= puzzle.gridSize ||
      cell.col < 0 ||
      cell.col >= puzzle.gridSize
    ) {
      errors.push(`Target cell out of bounds: (${cell.row}, ${cell.col})`);
    }
    const key = coordKey(cell.row, cell.col);
    if (targetSet.has(key)) {
      errors.push(`Duplicate target cell: (${cell.row}, ${cell.col})`);
    }
    targetSet.add(key);
  }

  if (!isConnectedCells(puzzle.targetCells)) {
    errors.push('Target area is not orthogonally connected');
  }

  if (puzzle.initialBlocks.length === 0) {
    errors.push('Puzzle has no blocks');
  }

  const requiredColors = levelConfig?.colorCount ?? getRequiredColorCount(puzzle.levelNumber);
  const validColorSet = new Set<string>(ALL_COLORS);
  const blockColorSet = new Set<string>();
  const blockIds = new Set<string>();
  let totalBlockCells = 0;

  for (const block of puzzle.initialBlocks) {
    if (blockIds.has(block.id)) {
      errors.push(`Duplicate block id: ${block.id}`);
    }
    blockIds.add(block.id);

    if (block.placedPosition !== null) {
      errors.push(`Initial block ${block.id} must start unplaced in tray`);
    }

    if (!validColorSet.has(block.color)) {
      errors.push(`Invalid block color: ${block.color}`);
    }
    blockColorSet.add(block.color);

    const shape = getShapeById(block.shapeId);
    totalBlockCells += shape.cells.length;
  }

  if (blockColorSet.size !== requiredColors) {
    errors.push(
      `Level ${puzzle.levelNumber} requires ${requiredColors} distinct color(s), found ${blockColorSet.size}`
    );
  }

  if (puzzle.colorsUsed.length !== requiredColors) {
    errors.push(
      `colorsUsed length (${puzzle.colorsUsed.length}) does not match required color count (${requiredColors})`
    );
  }

  for (const color of puzzle.colorsUsed) {
    if (!blockColorSet.has(color)) {
      errors.push(`Declared color ${color} is not present on any puzzle block`);
    }
  }

  if (totalBlockCells !== targetSet.size) {
    errors.push(
      `Total block cells (${totalBlockCells}) does not equal target area size (${targetSet.size})`
    );
  }

  // Validate Color-Lock LED nodes
  const seenLockCoords = new Set<string>();
  const colorLockMap = new Map<string, BlockColor>();
  for (const lock of puzzle.colorLocks) {
    const key = coordKey(lock.row, lock.col);
    if (!targetSet.has(key)) {
      errors.push(`Color-Lock node (${lock.row}, ${lock.col}) is outside target area`);
    }
    if (seenLockCoords.has(key)) {
      errors.push(`Duplicate Color-Lock node at (${lock.row}, ${lock.col})`);
    }
    if (!blockColorSet.has(lock.color)) {
      errors.push(`Color-Lock color ${lock.color} is not among level's active colors`);
    }
    seenLockCoords.add(key);
    colorLockMap.set(key, lock.color);
  }

  if (levelConfig) {
    if (
      puzzle.colorLocks.length < levelConfig.minColorLocks ||
      puzzle.colorLocks.length > levelConfig.maxColorLocks
    ) {
      errors.push(
        `Level ${puzzle.levelNumber} expected ${levelConfig.minColorLocks}..${levelConfig.maxColorLocks} Color-Lock nodes, got ${puzzle.colorLocks.length}`
      );
    }
  }

  // Verify the internal solution strictly solves the puzzle including all Color-Lock LEDs
  if (puzzle.solution.length !== puzzle.initialBlocks.length) {
    errors.push(
      `Solution count (${puzzle.solution.length}) does not match block count (${puzzle.initialBlocks.length})`
    );
  } else {
    const coveredBySolution = new Set<string>();
    const solutionIds = new Set<string>();
    const blockById = new Map(puzzle.initialBlocks.map((b) => [b.id, b]));

    for (const step of puzzle.solution) {
      if (solutionIds.has(step.blockId)) {
        errors.push(`Duplicate block in solution: ${step.blockId}`);
        continue;
      }
      solutionIds.add(step.blockId);

      const initialBlock = blockById.get(step.blockId);
      if (!initialBlock) {
        errors.push(`Solution references unknown block: ${step.blockId}`);
        continue;
      }
      if (initialBlock.shapeId !== step.shapeId || initialBlock.color !== step.color) {
        errors.push(`Solution metadata mismatch for block: ${step.blockId}`);
      }

      const cells = getAbsoluteCells(step.shapeId, step.rotation, step.position);
      for (const cell of cells) {
        if (
          cell.row < 0 ||
          cell.row >= puzzle.gridSize ||
          cell.col < 0 ||
          cell.col >= puzzle.gridSize
        ) {
          errors.push(`Solution block ${step.blockId} out of bounds`);
          continue;
        }
        const key = coordKey(cell.row, cell.col);
        if (!targetSet.has(key)) {
          errors.push(`Solution block ${step.blockId} falls outside target area`);
        }
        if (coveredBySolution.has(key)) {
          errors.push(`Solution has overlapping blocks at (${cell.row}, ${cell.col})`);
        }
        const requiredColor = colorLockMap.get(key);
        if (requiredColor !== undefined && requiredColor !== step.color) {
          errors.push(
            `Solution block ${step.blockId} (${step.color}) violates Color-Lock (${requiredColor}) at (${cell.row}, ${cell.col})`
          );
        }
        coveredBySolution.add(key);
      }
    }

    if (coveredBySolution.size !== targetSet.size) {
      errors.push(
        `Solution covers ${coveredBySolution.size} cells instead of ${targetSet.size}`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

interface BitPlacement {
  blockIndex: number;
  block: Block;
  rotation: Rotation;
  row: number;
  col: number;
  mask: bigint;
}

function cellBit(row: number, col: number): bigint {
  return 1n << BigInt(row * GRID_SIZE + col);
}

/**
 * Fast exact-cover backtracking solver (64-bit bitmasks + MRV heuristic)
 * enforcing both spatial exact-cover and Color-Lock LED constraints.
 */
export function solveRemainingPuzzle(
  puzzle: Puzzle,
  blocks: readonly Block[],
  maxNodes = 25000
): SolutionPlacement[] | null {
  const targetSet = getTargetCellSet(puzzle);
  const colorLockMap = getColorLockMap(puzzle);

  let targetMask = 0n;
  for (const cell of puzzle.targetCells) {
    targetMask |= cellBit(cell.row, cell.col);
  }

  let occupiedMask = 0n;
  const unplaced: Block[] = [];

  for (const block of blocks) {
    if (!block.placedPosition) {
      unplaced.push(block);
      continue;
    }
    const cells = getAbsoluteCells(block.shapeId, block.rotation, block.placedPosition);
    for (const cell of cells) {
      const key = coordKey(cell.row, cell.col);
      if (!targetSet.has(key)) return null;
      const requiredColor = colorLockMap.get(key);
      if (requiredColor !== undefined && requiredColor !== block.color) {
        return null;
      }
      const bit = cellBit(cell.row, cell.col);
      if ((occupiedMask & bit) !== 0n) return null;
      occupiedMask |= bit;
    }
  }

  const remainingMask = targetMask ^ occupiedMask;
  if (remainingMask === 0n) {
    return unplaced.length === 0 ? [] : null;
  }
  if (unplaced.length === 0) {
    return null;
  }

  // Precompute valid placements for each unplaced block respecting remainingMask AND colorLocks
  const placementsByBlock: BitPlacement[][] = unplaced.map((block, blockIndex) => {
    const validPlacements: BitPlacement[] = [];
    const uniqueRots = getUniqueRotationsForShape(block.shapeId);

    for (const rotation of uniqueRots) {
      const shapeCells = getAbsoluteCells(block.shapeId, rotation, { row: 0, col: 0 });
      let maxR = 0;
      let maxC = 0;
      for (const c of shapeCells) {
        if (c.row > maxR) maxR = c.row;
        if (c.col > maxC) maxC = c.col;
      }

      for (let row = 0; row <= GRID_SIZE - 1 - maxR; row++) {
        for (let col = 0; col <= GRID_SIZE - 1 - maxC; col++) {
          let mask = 0n;
          let colorConflict = false;
          for (const c of shapeCells) {
            const ar = row + c.row;
            const ac = col + c.col;
            const reqColor = colorLockMap.get(coordKey(ar, ac));
            if (reqColor !== undefined && reqColor !== block.color) {
              colorConflict = true;
              break;
            }
            mask |= cellBit(ar, ac);
          }
          if (!colorConflict && (mask & remainingMask) === mask) {
            validPlacements.push({ blockIndex, block, rotation, row, col, mask });
          }
        }
      }
    }

    return validPlacements;
  });

  if (placementsByBlock.some((list) => list.length === 0)) {
    return null;
  }

  const remainingCells: bigint[] = [];
  for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) {
    const bit = 1n << BigInt(i);
    if ((remainingMask & bit) !== 0n) {
      remainingCells.push(bit);
    }
  }

  const usedBlock = new Array<boolean>(unplaced.length).fill(false);
  const chosen: BitPlacement[] = [];
  let visitedNodes = 0;

  function dfs(uncoveredMask: bigint): boolean {
    if (uncoveredMask === 0n) {
      return chosen.length === unplaced.length;
    }
    if (++visitedNodes > maxNodes) {
      return false;
    }

    let bestCellOptions: BitPlacement[] | null = null;
    let bestCount = Infinity;

    for (const bit of remainingCells) {
      if ((uncoveredMask & bit) === 0n) continue;

      const options: BitPlacement[] = [];
      for (let bIdx = 0; bIdx < unplaced.length; bIdx++) {
        if (usedBlock[bIdx]) continue;
        for (const p of placementsByBlock[bIdx]) {
          if ((p.mask & bit) !== 0n && (p.mask & uncoveredMask) === p.mask) {
            options.push(p);
          }
        }
      }

      if (options.length === 0) {
        return false;
      }
      if (options.length < bestCount) {
        bestCount = options.length;
        bestCellOptions = options;
        if (bestCount === 1) break;
      }
    }

    if (!bestCellOptions) return false;

    for (const option of bestCellOptions) {
      usedBlock[option.blockIndex] = true;
      chosen.push(option);
      if (dfs(uncoveredMask ^ option.mask)) {
        return true;
      }
      chosen.pop();
      usedBlock[option.blockIndex] = false;
    }

    return false;
  }

  const solved = dfs(remainingMask);
  if (!solved) return null;

  return chosen.map((p) => ({
    blockId: p.block.id,
    shapeId: p.block.shapeId,
    color: p.block.color,
    rotation: p.rotation,
    position: { row: p.row, col: p.col },
  }));
}

/**
 * Generates a Color-Lock-aware smart hint respecting the player's current placements.
 */
export function generateSmartHint(
  puzzle: Puzzle,
  blocks: readonly Block[],
  selectedBlockId: string | null
): HintSuggestion | null {
  const unplaced = blocks.filter((b) => b.placedPosition === null);
  if (unplaced.length === 0) return null;

  const remainingSolution = solveRemainingPuzzle(puzzle, blocks);
  if (remainingSolution && remainingSolution.length > 0) {
    let picked = remainingSolution.find((s) => s.blockId === selectedBlockId);
    if (!picked) {
      picked = [...remainingSolution].sort(
        (a, b) => getShapeById(b.shapeId).cells.length - getShapeById(a.shapeId).cells.length
      )[0];
    }

    const cells = getAbsoluteCells(picked.shapeId, picked.rotation, picked.position);
    return {
      type: 'place',
      blockId: picked.blockId,
      rotation: picked.rotation,
      position: picked.position,
      cells,
      message: `Snap the ${getShapeById(picked.shapeId).name} block into the illuminated target outline.`,
    };
  }

  const solutionById = new Map(puzzle.solution.map((s) => [s.blockId, s]));
  const conflictingBlockIds: string[] = [];

  for (const block of blocks) {
    if (!block.placedPosition) continue;
    const sol = solutionById.get(block.id);
    if (!sol) {
      conflictingBlockIds.push(block.id);
      continue;
    }
    const currentCells = new Set(
      getAbsoluteCells(block.shapeId, block.rotation, block.placedPosition).map((c) =>
        coordKey(c.row, c.col)
      )
    );
    const solCells = getAbsoluteCells(sol.shapeId, sol.rotation, sol.position);
    const exactMatch =
      currentCells.size === solCells.length &&
      solCells.every((c) => currentCells.has(coordKey(c.row, c.col)));
    if (!exactMatch) {
      conflictingBlockIds.push(block.id);
    }
  }

  return {
    type: 'dead_end',
    conflictingBlockIds,
    message: 'Dead end detected — lift a pulsing block or undo to restore a valid path.',
  };
}
