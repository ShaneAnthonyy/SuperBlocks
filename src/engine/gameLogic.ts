import type {
  Block,
  GameState,
  GridCell,
  GridCoordinate,
  MoveRecord,
  Puzzle,
  Rotation,
} from '../types/game';
import { GRID_SIZE } from './levels';
import { getRotatedShapeCells, rotateDirectionClockwise } from './shapeLibrary';

export function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function getAbsoluteCells(
  shapeId: string,
  rotation: Rotation,
  position: GridCoordinate
): GridCoordinate[] {
  return getRotatedShapeCells(shapeId, rotation).map((cell) => ({
    row: position.row + cell.row,
    col: position.col + cell.col,
  }));
}

export function getTargetCellSet(puzzle: Puzzle): Set<string> {
  const set = new Set<string>();
  for (const cell of puzzle.targetCells) {
    set.add(coordKey(cell.row, cell.col));
  }
  return set;
}

export function getOccupiedCellMap(
  blocks: readonly Block[],
  excludeBlockId?: string
): Map<string, string> {
  const map = new Map<string, string>();
  for (const block of blocks) {
    if (!block.placedPosition || block.id === excludeBlockId) continue;
    const cells = getAbsoluteCells(block.shapeId, block.rotation, block.placedPosition);
    for (const cell of cells) {
      map.set(coordKey(cell.row, cell.col), block.id);
    }
  }
  return map;
}

export interface PlacementValidationResult {
  valid: boolean;
  reason?: 'out_of_bounds' | 'outside_target' | 'overlap';
  cells: GridCoordinate[];
  invalidCells: GridCoordinate[];
}

export function validatePlacement(
  puzzle: Puzzle,
  blocks: readonly Block[],
  blockId: string,
  position: GridCoordinate,
  rotationOverride?: Rotation
): PlacementValidationResult {
  const block = blocks.find((b) => b.id === blockId);
  if (!block) {
    return { valid: false, reason: 'out_of_bounds', cells: [], invalidCells: [] };
  }

  const rotation = rotationOverride ?? block.rotation;
  const cells = getAbsoluteCells(block.shapeId, rotation, position);
  const targetSet = getTargetCellSet(puzzle);
  const occupiedMap = getOccupiedCellMap(blocks, blockId);

  const invalidCells: GridCoordinate[] = [];
  let reason: PlacementValidationResult['reason'];

  for (const cell of cells) {
    const outOfBounds =
      cell.row < 0 ||
      cell.row >= puzzle.gridSize ||
      cell.col < 0 ||
      cell.col >= puzzle.gridSize;
    if (outOfBounds) {
      invalidCells.push(cell);
      reason ??= 'out_of_bounds';
      continue;
    }

    const key = coordKey(cell.row, cell.col);
    if (!targetSet.has(key)) {
      invalidCells.push(cell);
      reason ??= 'outside_target';
      continue;
    }

    if (occupiedMap.has(key)) {
      invalidCells.push(cell);
      reason ??= 'overlap';
    }
  }

  return {
    valid: invalidCells.length === 0,
    reason,
    cells,
    invalidCells,
  };
}

export function getGridCells(puzzle: Puzzle, blocks: readonly Block[]): GridCell[][] {
  const targetSet = getTargetCellSet(puzzle);
  const occupiedMap = getOccupiedCellMap(blocks);
  const size = puzzle.gridSize || GRID_SIZE;

  const grid: GridCell[][] = [];
  for (let row = 0; row < size; row++) {
    const rowCells: GridCell[] = [];
    for (let col = 0; col < size; col++) {
      const key = coordKey(row, col);
      rowCells.push({
        row,
        col,
        isTarget: targetSet.has(key),
        occupiedByBlockId: occupiedMap.get(key) ?? null,
      });
    }
    grid.push(rowCells);
  }
  return grid;
}

export function getFilledTargetCount(puzzle: Puzzle, blocks: readonly Block[]): number {
  const targetSet = getTargetCellSet(puzzle);
  const filled = new Set<string>();
  for (const block of blocks) {
    if (!block.placedPosition) continue;
    for (const cell of getAbsoluteCells(block.shapeId, block.rotation, block.placedPosition)) {
      const key = coordKey(cell.row, cell.col);
      if (targetSet.has(key)) {
        filled.add(key);
      }
    }
  }
  return filled.size;
}

export function checkWinCondition(puzzle: Puzzle, blocks: readonly Block[]): boolean {
  if (blocks.length !== puzzle.initialBlocks.length || blocks.length === 0) {
    return false;
  }

  const targetSet = getTargetCellSet(puzzle);
  const covered = new Set<string>();

  for (const block of blocks) {
    if (!block.placedPosition) {
      return false;
    }
    const cells = getAbsoluteCells(block.shapeId, block.rotation, block.placedPosition);
    for (const cell of cells) {
      if (
        cell.row < 0 ||
        cell.row >= puzzle.gridSize ||
        cell.col < 0 ||
        cell.col >= puzzle.gridSize
      ) {
        return false;
      }
      const key = coordKey(cell.row, cell.col);
      if (!targetSet.has(key) || covered.has(key)) {
        return false;
      }
      covered.add(key);
    }
  }

  return covered.size === targetSet.size;
}

export function computePuzzleFingerprint(
  targetCells: readonly GridCoordinate[],
  blocks: readonly Pick<Block, 'shapeId' | 'color'>[]
): string {
  const sortedTargets = [...targetCells]
    .sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col))
    .map((c) => `${c.row},${c.col}`)
    .join(';');

  const sortedPieces = [...blocks]
    .map((b) => `${b.shapeId}:${b.color}`)
    .sort()
    .join('|');

  return `${sortedTargets}#${sortedPieces}`;
}

export function cloneBlocks(blocks: readonly Block[]): Block[] {
  return blocks.map((b) => ({
    ...b,
    placedPosition: b.placedPosition ? { ...b.placedPosition } : null,
  }));
}

export function createInitialGameState(puzzle: Puzzle): GameState {
  const initialBlocks = cloneBlocks(puzzle.initialBlocks);
  return {
    puzzle,
    blocks: initialBlocks,
    selectedBlockId: initialBlocks[0]?.id ?? null,
    moveHistory: [],
    activeHint: null,
    elapsedSeconds: 0,
    movesCount: 0,
    hintsUsed: 0,
    isCompleted: false,
    lastPlacedBlockId: null,
  };
}

export interface PlaceBlockResult {
  state: GameState;
  placed: boolean;
  reason?: PlacementValidationResult['reason'];
}

export function placeBlockOnBoard(
  state: GameState,
  blockId: string,
  position: GridCoordinate,
  rotationOverride?: Rotation
): PlaceBlockResult {
  const targetBlock = state.blocks.find((b) => b.id === blockId);
  if (!targetBlock) {
    return { state, placed: false, reason: 'out_of_bounds' };
  }

  const nextRotation = rotationOverride ?? targetBlock.rotation;
  const check = validatePlacement(state.puzzle, state.blocks, blockId, position, nextRotation);
  if (!check.valid) {
    return { state, placed: false, reason: check.reason };
  }

  // No-op if placed at exact same spot & rotation
  if (
    targetBlock.placedPosition &&
    targetBlock.placedPosition.row === position.row &&
    targetBlock.placedPosition.col === position.col &&
    targetBlock.rotation === nextRotation
  ) {
    return { state, placed: true };
  }

  const move: MoveRecord = {
    blockId,
    previousPosition: targetBlock.placedPosition ? { ...targetBlock.placedPosition } : null,
    previousRotation: targetBlock.rotation,
    nextPosition: { ...position },
    nextRotation,
  };

  const nextBlocks = state.blocks.map((b) =>
    b.id === blockId
      ? { ...b, placedPosition: { ...position }, rotation: nextRotation }
      : b
  );

  const isCompleted = checkWinCondition(state.puzzle, nextBlocks);
  const nextUnplaced = nextBlocks.find((b) => b.placedPosition === null);

  return {
    placed: true,
    state: {
      ...state,
      blocks: nextBlocks,
      selectedBlockId: isCompleted ? null : (nextUnplaced?.id ?? null),
      moveHistory: [...state.moveHistory, move],
      activeHint: null,
      movesCount: state.movesCount + 1,
      isCompleted,
      lastPlacedBlockId: blockId,
    },
  };
}

export function removeBlockToTray(state: GameState, blockId: string): GameState {
  const targetBlock = state.blocks.find((b) => b.id === blockId);
  if (!targetBlock || !targetBlock.placedPosition) {
    return state;
  }

  const move: MoveRecord = {
    blockId,
    previousPosition: { ...targetBlock.placedPosition },
    previousRotation: targetBlock.rotation,
    nextPosition: null,
    nextRotation: targetBlock.rotation,
  };

  const nextBlocks = state.blocks.map((b) =>
    b.id === blockId ? { ...b, placedPosition: null } : b
  );

  return {
    ...state,
    blocks: nextBlocks,
    selectedBlockId: blockId,
    moveHistory: [...state.moveHistory, move],
    activeHint: null,
    isCompleted: false,
    lastPlacedBlockId: null,
  };
}

export function rotateBlockInState(state: GameState, blockId: string): GameState {
  const targetBlock = state.blocks.find((b) => b.id === blockId);
  if (!targetBlock) return state;

  const nextRotation = rotateDirectionClockwise(targetBlock.rotation);

  // Block is in tray: rotate freely without cluttering board placement undo stack
  if (!targetBlock.placedPosition) {
    const nextBlocks = state.blocks.map((b) =>
      b.id === blockId ? { ...b, rotation: nextRotation } : b
    );
    return {
      ...state,
      blocks: nextBlocks,
      selectedBlockId: blockId,
    };
  }

  // Block is placed on board: try rotating in place (or slight neighbor nudge),
  // otherwise lift it back to the tray rotated so the player can immediately place it.
  const basePos = targetBlock.placedPosition;
  const candidateOffsets: readonly GridCoordinate[] = [
    { row: 0, col: 0 },
    { row: 0, col: -1 },
    { row: -1, col: 0 },
    { row: 0, col: 1 },
    { row: 1, col: 0 },
    { row: -1, col: -1 },
  ];

  let fitPos: GridCoordinate | null = null;
  for (const offset of candidateOffsets) {
    const pos = { row: basePos.row + offset.row, col: basePos.col + offset.col };
    if (validatePlacement(state.puzzle, state.blocks, blockId, pos, nextRotation).valid) {
      fitPos = pos;
      break;
    }
  }

  const move: MoveRecord = {
    blockId,
    previousPosition: { ...basePos },
    previousRotation: targetBlock.rotation,
    nextPosition: fitPos,
    nextRotation,
  };

  const nextBlocks = state.blocks.map((b) =>
    b.id === blockId ? { ...b, placedPosition: fitPos, rotation: nextRotation } : b
  );

  const isCompleted = checkWinCondition(state.puzzle, nextBlocks);

  return {
    ...state,
    blocks: nextBlocks,
    selectedBlockId: isCompleted ? null : blockId,
    moveHistory: [...state.moveHistory, move],
    activeHint: null,
    movesCount: state.movesCount + 1,
    isCompleted,
    lastPlacedBlockId: fitPos ? blockId : null,
  };
}

export function undoLastMove(state: GameState): GameState {
  if (state.moveHistory.length === 0) return state;

  const lastMove = state.moveHistory[state.moveHistory.length - 1];
  const nextHistory = state.moveHistory.slice(0, -1);

  const nextBlocks = state.blocks.map((b) =>
    b.id === lastMove.blockId
      ? {
          ...b,
          placedPosition: lastMove.previousPosition ? { ...lastMove.previousPosition } : null,
          rotation: lastMove.previousRotation,
        }
      : b
  );

  return {
    ...state,
    blocks: nextBlocks,
    selectedBlockId: lastMove.blockId,
    moveHistory: nextHistory,
    activeHint: null,
    isCompleted: checkWinCondition(state.puzzle, nextBlocks),
    lastPlacedBlockId: null,
  };
}

export function resetCurrentPuzzle(state: GameState): GameState {
  const freshBlocks = cloneBlocks(state.puzzle.initialBlocks);
  return {
    ...state,
    blocks: freshBlocks,
    selectedBlockId: freshBlocks[0]?.id ?? null,
    moveHistory: [],
    activeHint: null,
    movesCount: 0,
    isCompleted: false,
    lastPlacedBlockId: null,
  };
}
