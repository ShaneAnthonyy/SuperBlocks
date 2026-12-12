import { describe, expect, it } from 'vitest';
import {
  ALL_ROTATIONS,
  cellsSignature,
  getRotatedShapeCells,
  rotateCellsClockwise,
  SHAPE_LIBRARY,
} from '../shapeLibrary';
import { getLevelConfig, getRequiredColorCount, TOTAL_LEVELS } from '../levels';
import { generatePuzzleForLevel } from '../puzzleGenerator';
import {
  generateSmartHint,
  isConnectedCells,
  solveRemainingPuzzle,
  validatePuzzle,
} from '../puzzleValidator';
import {
  checkWinCondition,
  createInitialGameState,
  placeBlockOnBoard,
  removeBlockToTray,
  resetCurrentPuzzle,
  rotateBlockInState,
  undoLastMove,
  validatePlacement,
} from '../gameLogic';

describe('shapeLibrary', () => {
  it('provides at least 16 distinct, connected, normalized polyomino shapes', () => {
    expect(SHAPE_LIBRARY.length).toBeGreaterThanOrEqual(16);

    const seenCanonicalSignatures = new Set<string>();
    for (const shape of SHAPE_LIBRARY) {
      expect(shape.cells.length).toBeGreaterThanOrEqual(1);
      expect(isConnectedCells(shape.cells)).toBe(true);

      const minRow = Math.min(...shape.cells.map((c) => c.row));
      const minCol = Math.min(...shape.cells.map((c) => c.col));
      expect(minRow).toBe(0);
      expect(minCol).toBe(0);

      // Verify no two shapes in the library are 90° rotational equivalents
      const rotationSigs = ALL_ROTATIONS.map((rot) =>
        cellsSignature(rotateCellsClockwise(shape.cells, rot))
      );
      const canonical = [...rotationSigs].sort()[0];
      expect(seenCanonicalSignatures.has(canonical)).toBe(false);
      seenCanonicalSignatures.add(canonical);
    }
  });

  it('rotates shapes 90° clockwise accurately and returns to original after 360°', () => {
    const l0 = getRotatedShapeCells('tet_l', 0);
    const l90 = getRotatedShapeCells('tet_l', 90);
    const l180 = getRotatedShapeCells('tet_l', 180);
    const l270 = getRotatedShapeCells('tet_l', 270);

    expect(l0).toEqual([
      { row: 0, col: 0 },
      { row: 1, col: 0 },
      { row: 2, col: 0 },
      { row: 2, col: 1 },
    ]);
    expect(l90).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 0 },
    ]);
    expect(l180).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 1, col: 1 },
      { row: 2, col: 1 },
    ]);
    expect(l270).toEqual([
      { row: 0, col: 2 },
      { row: 1, col: 0 },
      { row: 1, col: 1 },
      { row: 1, col: 2 },
    ]);

    for (const shape of SHAPE_LIBRARY) {
      const fullTurn = rotateCellsClockwise(rotateCellsClockwise(shape.cells, 270), 90);
      expect(fullTurn).toEqual(shape.cells);
    }
  });
});

describe('level progression & puzzle generator', () => {
  it('strictly enforces the 1-4 color progression across all 40 levels', () => {
    expect(TOTAL_LEVELS).toBe(40);
    for (let level = 1; level <= TOTAL_LEVELS; level++) {
      const expected = level <= 10 ? 1 : level <= 20 ? 2 : level <= 30 ? 3 : 4;
      expect(getRequiredColorCount(level)).toBe(expected);
      expect(getLevelConfig(level).colorCount).toBe(expected);
    }
  });

  it('generates valid, connected, solvable puzzles for every single level (1..40)', () => {
    for (let level = 1; level <= TOTAL_LEVELS; level++) {
      const config = getLevelConfig(level);
      const fingerprints = new Set<string>();

      for (let run = 0; run < 3; run++) {
        const puzzle = generatePuzzleForLevel(level, { excludeFingerprints: fingerprints });
        fingerprints.add(puzzle.fingerprint);

        const validation = validatePuzzle(puzzle, config);
        expect(validation.errors).toEqual([]);
        expect(validation.valid).toBe(true);

        // Verify exact distinct color count
        const distinctBlockColors = new Set(puzzle.initialBlocks.map((b) => b.color));
        expect(distinctBlockColors.size).toBe(config.colorCount);
        expect(puzzle.colorsUsed.length).toBe(config.colorCount);

        // Verify independent solver confirms solvability
        const solved = solveRemainingPuzzle(puzzle, puzzle.initialBlocks);
        expect(solved).not.toBeNull();
        expect(solved?.length).toBe(puzzle.initialBlocks.length);
      }

      // Every run within the session produced a unique configuration
      expect(fingerprints.size).toBe(3);
    }
  });

  it('produces reproducible puzzles for the same seed and distinct puzzles across new games', () => {
    const a = generatePuzzleForLevel(18, { seed: 987654 });
    const b = generatePuzzleForLevel(18, { seed: 987654 });
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(a.targetCells).toEqual(b.targetCells);

    const seen = new Set<string>();
    const targetShapes = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const p = generatePuzzleForLevel(18, { excludeFingerprints: seen });
      seen.add(p.fingerprint);
      targetShapes.add(p.targetCells.map((c) => `${c.row},${c.col}`).join(';'));
    }
    expect(seen.size).toBe(10);
    expect(targetShapes.size).toBeGreaterThanOrEqual(8);
  });

  it('scales difficulty (blocks and target cells) upward across level bands', () => {
    const bandAverages = [
      [1, 10],
      [11, 20],
      [21, 30],
      [31, 40],
    ].map(([start, end]) => {
      let totalBlocks = 0;
      let totalCells = 0;
      const count = end - start + 1;
      for (let lvl = start; lvl <= end; lvl++) {
        const p = generatePuzzleForLevel(lvl, { seed: 1000 + lvl });
        totalBlocks += p.initialBlocks.length;
        totalCells += p.targetCells.length;
      }
      return { avgBlocks: totalBlocks / count, avgCells: totalCells / count };
    });

    for (let i = 1; i < bandAverages.length; i++) {
      expect(bandAverages[i].avgBlocks).toBeGreaterThan(bandAverages[i - 1].avgBlocks);
      expect(bandAverages[i].avgCells).toBeGreaterThan(bandAverages[i - 1].avgCells);
    }
  });
});

describe('gameLogic & smart hint', () => {
  it('validates placements, prevents overlaps/out-of-target, supports undo/reset, and detects win', () => {
    const puzzle = generatePuzzleForLevel(12, { seed: 424242 });
    let state = createInitialGameState(puzzle);

    // Out-of-bounds placement rejected
    const firstSol = puzzle.solution[0];
    const invalidBounds = validatePlacement(
      puzzle,
      state.blocks,
      firstSol.blockId,
      { row: 8, col: 8 },
      firstSol.rotation
    );
    expect(invalidBounds.valid).toBe(false);
    expect(invalidBounds.reason).toBe('out_of_bounds');

    // Place first block correctly
    const place1 = placeBlockOnBoard(state, firstSol.blockId, firstSol.position, firstSol.rotation);
    expect(place1.placed).toBe(true);
    state = place1.state;
    expect(state.isCompleted).toBe(false);

    // Overlapping second block on the exact same anchor rejected (if overlaps)
    const secondSol = puzzle.solution[1];
    const overlapCheck = placeBlockOnBoard(
      state,
      secondSol.blockId,
      firstSol.position,
      secondSol.rotation
    );
    expect(overlapCheck.placed).toBe(false);

    // Rotate in tray works cleanly
    const trayBlock = state.blocks.find((b) => b.placedPosition === null)!;
    const prevRot = trayBlock.rotation;
    state = rotateBlockInState(state, trayBlock.id);
    const afterRot = state.blocks.find((b) => b.id === trayBlock.id)!.rotation;
    expect(afterRot).toBe((prevRot + 90) % 360);

    // Remove back to tray & Undo
    state = removeBlockToTray(state, firstSol.blockId);
    expect(state.blocks.find((b) => b.id === firstSol.blockId)?.placedPosition).toBeNull();
    state = undoLastMove(state);
    expect(state.blocks.find((b) => b.id === firstSol.blockId)?.placedPosition).toEqual(
      firstSol.position
    );

    // Reset returns all blocks to tray
    state = resetCurrentPuzzle(state);
    expect(state.blocks.every((b) => b.placedPosition === null)).toBe(true);

    // Hint suggests a valid placement
    const hint = generateSmartHint(puzzle, state.blocks, state.selectedBlockId);
    expect(hint?.type).toBe('place');
    expect(hint?.blockId).toBeDefined();
    expect(hint?.position).toBeDefined();

    // Place every solution block -> win condition triggers
    for (const step of puzzle.solution) {
      const res = placeBlockOnBoard(state, step.blockId, step.position, step.rotation);
      expect(res.placed).toBe(true);
      state = res.state;
    }
    expect(state.isCompleted).toBe(true);
    expect(checkWinCondition(puzzle, state.blocks)).toBe(true);
  });

  it('randomizes target positions and color subsets across runs within each color band', () => {
    const level1Colors = new Set<string>();
    const level15Pairs = new Set<string>();
    const topLeftPositions = new Set<string>();

    for (let i = 0; i < 20; i++) {
      const p1 = generatePuzzleForLevel(3, { seed: 500 + i * 17 });
      expect(p1.colorsUsed.length).toBe(1);
      level1Colors.add(p1.colorsUsed[0]);

      const minR = Math.min(...p1.targetCells.map((c) => c.row));
      const minC = Math.min(...p1.targetCells.map((c) => c.col));
      topLeftPositions.add(`${minR},${minC}`);

      const p15 = generatePuzzleForLevel(15, { seed: 900 + i * 31 });
      expect(p15.colorsUsed.length).toBe(2);
      level15Pairs.add([...p15.colorsUsed].sort().join('+'));
    }

    // Colors and board anchor positions genuinely vary across new games
    expect(level1Colors.size).toBeGreaterThanOrEqual(3);
    expect(level15Pairs.size).toBeGreaterThanOrEqual(3);
    expect(topLeftPositions.size).toBeGreaterThanOrEqual(6);
  });

  it('detects dead ends in smart hint and restores placed-block rotations via undo', () => {
    // Construct a small deterministic puzzle where a misplaced block creates a dead end
    // Target: 2x3 rectangle (6 cells) with one 1x3 bar and one 3-cell corner? Wait: 3+3=6
    // Place tri_line vertically across the middle column (0,1),(1,1) -> no, let's use a 2x4 = 8 cells
    // Target: 2x4 rectangle filled by two tet_l shapes? Or two tri_line + domino:
    const customPuzzle = {
      id: 'test-deadend',
      levelNumber: 1,
      seed: 1,
      fingerprint: 'test',
      gridSize: 8,
      colorsUsed: ['blue' as const],
      colorLocks: [],
      targetCells: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
        { row: 1, col: 0 },
        { row: 1, col: 1 },
        { row: 1, col: 2 },
      ],
      initialBlocks: [
        { id: 'b1', shapeId: 'tri_line', color: 'blue' as const, rotation: 0 as const, placedPosition: null },
        { id: 'b2', shapeId: 'tri_line', color: 'blue' as const, rotation: 0 as const, placedPosition: null },
      ],
      solution: [
        { blockId: 'b1', shapeId: 'tri_line', color: 'blue' as const, rotation: 0 as const, position: { row: 0, col: 0 } },
        { blockId: 'b2', shapeId: 'tri_line', color: 'blue' as const, rotation: 0 as const, position: { row: 1, col: 0 } },
      ],
    };

    // Note: rotate tri_line placed on board and undo
    let state = createInitialGameState(customPuzzle);
    state = placeBlockOnBoard(state, 'b1', { row: 0, col: 0 }, 0).state;
    const afterRotate = rotateBlockInState(state, 'b1');
    // Rotating 1x3 bar vertically in a 2x3 target cannot fit, so it lifts to tray rotated
    expect(afterRotate.blocks.find((b) => b.id === 'b1')?.placedPosition).toBeNull();
    expect(afterRotate.blocks.find((b) => b.id === 'b1')?.rotation).toBe(90);

    const afterUndo = undoLastMove(afterRotate);
    expect(afterUndo.blocks.find((b) => b.id === 'b1')?.placedPosition).toEqual({ row: 0, col: 0 });
    expect(afterUndo.blocks.find((b) => b.id === 'b1')?.rotation).toBe(0);

    // Dead-end scenario: 3x2 target with domino + tet_square; place domino in middle col (0,1)-(1,1)
    const deadEndPuzzle = {
      id: 'test-deadend-2',
      levelNumber: 1,
      seed: 2,
      fingerprint: 'test-2',
      gridSize: 8,
      colorsUsed: ['red' as const],
      colorLocks: [],
      targetCells: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
        { row: 1, col: 0 },
        { row: 1, col: 1 },
        { row: 1, col: 2 },
      ],
      initialBlocks: [
        { id: 'd1', shapeId: 'domino', color: 'red' as const, rotation: 90 as const, placedPosition: null },
        { id: 'sq1', shapeId: 'tet_square', color: 'red' as const, rotation: 0 as const, placedPosition: null },
      ],
      solution: [
        { blockId: 'd1', shapeId: 'domino', color: 'red' as const, rotation: 90 as const, position: { row: 0, col: 0 } },
        { blockId: 'sq1', shapeId: 'tet_square', color: 'red' as const, rotation: 0 as const, position: { row: 0, col: 1 } },
      ],
    };

    let deadState = createInitialGameState(deadEndPuzzle);
    // Placing vertical domino at col 1 splits the 2x3 rectangle into two 2x1 strips so 2x2 square cannot fit!
    deadState = placeBlockOnBoard(deadState, 'd1', { row: 0, col: 1 }, 90).state;
    const deadHint = generateSmartHint(deadEndPuzzle, deadState.blocks, 'sq1');
    expect(deadHint?.type).toBe('dead_end');
    expect(deadHint?.conflictingBlockIds).toContain('d1');
  });

  it('enforces Color-Lock LED Nodes in placement validation, solver, and multi-color generation', () => {
    // Levels 1-10 have 0 Color-Lock LEDs; Levels 11-40 always include Color-Lock LEDs
    const p5 = generatePuzzleForLevel(5, { seed: 777 });
    expect(p5.colorLocks.length).toBe(0);

    const p25 = generatePuzzleForLevel(25, { seed: 888 });
    expect(p25.colorLocks.length).toBeGreaterThanOrEqual(2);
    expect(validatePuzzle(p25, getLevelConfig(25)).valid).toBe(true);

    // Deterministic Color-Lock rejection test: two dominoes (blue & red) on a 2x2 target
    // Top row has a Blue lock at (0,0), bottom row has a Red lock at (1,0)
    const colorLockPuzzle = {
      id: 'test-color-lock',
      levelNumber: 11,
      seed: 11,
      fingerprint: 'test-lock',
      gridSize: 8,
      colorsUsed: ['blue' as const, 'red' as const],
      colorLocks: [
        { row: 0, col: 0, color: 'blue' as const },
        { row: 1, col: 0, color: 'red' as const },
      ],
      targetCells: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 1, col: 0 },
        { row: 1, col: 1 },
      ],
      initialBlocks: [
        { id: 'blue-d', shapeId: 'domino', color: 'blue' as const, rotation: 0 as const, placedPosition: null },
        { id: 'red-d', shapeId: 'domino', color: 'red' as const, rotation: 0 as const, placedPosition: null },
      ],
      solution: [
        { blockId: 'blue-d', shapeId: 'domino', color: 'blue' as const, rotation: 0 as const, position: { row: 0, col: 0 } },
        { blockId: 'red-d', shapeId: 'domino', color: 'red' as const, rotation: 0 as const, position: { row: 1, col: 0 } },
      ],
    };

    let state = createInitialGameState(colorLockPuzzle);
    // Placing red domino on the blue lock MUST be rejected with reason 'color_mismatch'
    const wrongColor = placeBlockOnBoard(state, 'red-d', { row: 0, col: 0 }, 0);
    expect(wrongColor.placed).toBe(false);
    expect(wrongColor.reason).toBe('color_mismatch');
    expect(wrongColor.state.mistakesCount).toBe(1);
    expect(wrongColor.state.flowStreak).toBe(0);

    // Placing blue domino vertically across (0,0) and (1,0) also violates Red lock at (1,0)
    const verticalConflict = validatePlacement(
      colorLockPuzzle,
      state.blocks,
      'blue-d',
      { row: 0, col: 0 },
      90
    );
    expect(verticalConflict.valid).toBe(false);
    expect(verticalConflict.reason).toBe('color_mismatch');

    // Solver MUST only return the unique color-lock-satisfying arrangement
    const solved = solveRemainingPuzzle(colorLockPuzzle, state.blocks);
    expect(solved).not.toBeNull();
    const blueSol = solved!.find((s) => s.blockId === 'blue-d')!;
    const redSol = solved!.find((s) => s.blockId === 'red-d')!;
    expect(blueSol.position).toEqual({ row: 0, col: 0 });
    expect(redSol.position).toEqual({ row: 1, col: 0 });

    // Placing correctly increments Flow Streak and reports lockedMatches
    const good1 = placeBlockOnBoard(state, 'blue-d', { row: 0, col: 0 }, 0);
    expect(good1.placed).toBe(true);
    expect(good1.lockedMatches).toEqual([{ row: 0, col: 0 }]);
    expect(good1.state.flowStreak).toBe(1);

    const good2 = placeBlockOnBoard(good1.state, 'red-d', { row: 1, col: 0 }, 0);
    expect(good2.placed).toBe(true);
    expect(good2.state.flowStreak).toBe(2);
    expect(good2.state.isCompleted).toBe(true);
  });
});
