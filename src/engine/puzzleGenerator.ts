import type {
  Block,
  BlockColor,
  BlockShape,
  ColorLockNode,
  GridCoordinate,
  LevelConfig,
  Puzzle,
  Rotation,
  SolutionPlacement,
} from '../types/game';
import { ALL_COLORS, getLevelConfig, GRID_SIZE } from './levels';
import { computePuzzleFingerprint, coordKey, getAbsoluteCells } from './gameLogic';
import { validatePuzzle } from './puzzleValidator';
import { createRng, createSeed, type SeededRng } from './random';
import {
  ALL_ROTATIONS,
  getShapeById,
  getUniqueRotationsForShape,
  SHAPE_LIBRARY,
  SIMILAR_SHAPE_PAIRS,
} from './shapeLibrary';

export interface GeneratePuzzleOptions {
  seed?: number;
  excludeFingerprints?: ReadonlySet<string>;
  maxAttempts?: number;
}

interface PlacedClusterItem {
  shape: BlockShape;
  rotation: Rotation;
  position: GridCoordinate;
  cells: GridCoordinate[];
}

function selectShapesForLevel(config: LevelConfig, rng: SeededRng): BlockShape[] {
  const numBlocks = Math.max(
    config.colorCount,
    rng.nextInt(config.minBlocks, config.maxBlocks)
  );

  const allowedSet = new Set(config.allowedTiers);
  const pool = SHAPE_LIBRARY.filter((s) => allowedSet.has(s.tier));

  const chosen: BlockShape[] = [];

  if (config.levelNumber >= 11 && numBlocks >= 4 && rng.next() < config.complexityWeight * 0.75) {
    const validPairs = SIMILAR_SHAPE_PAIRS.filter(([a, b]) => {
      const sa = getShapeById(a);
      const sb = getShapeById(b);
      return allowedSet.has(sa.tier) && allowedSet.has(sb.tier);
    });
    if (validPairs.length > 0) {
      const [idA, idB] = rng.pick(validPairs);
      chosen.push(getShapeById(idA), getShapeById(idB));
    }
  }

  const shapeCounts = new Map<string, number>();
  for (const s of chosen) {
    shapeCounts.set(s.id, (shapeCounts.get(s.id) ?? 0) + 1);
  }

  while (chosen.length < numBlocks) {
    const weights = pool.map((shape) => {
      const existingCount = shapeCounts.get(shape.id) ?? 0;

      if (shape.id === 'mono' && (existingCount >= 1 || config.levelNumber > 10)) {
        return 0.01;
      }
      if (existingCount >= 2) {
        return 0.05;
      }

      const tierScore =
        shape.tier === 3
          ? 0.4 + config.complexityWeight * 2.4
          : shape.tier === 2
            ? 0.9 + config.complexityWeight * 1.1
            : Math.max(0.2, 1.8 - config.complexityWeight * 1.4);

      const rotBonus = shape.uniqueRotations === 4 ? 1 + config.complexityWeight * 0.6 : 1;
      const diversityPenalty = existingCount === 0 ? 1.4 : 0.45;
      return tierScore * rotBonus * diversityPenalty;
    });

    const picked = rng.pickWeighted(pool, weights);
    chosen.push(picked);
    shapeCounts.set(picked.id, (shapeCounts.get(picked.id) ?? 0) + 1);
  }

  const sortedBySizeAsc = [...pool].sort((a, b) => a.cells.length - b.cells.length);
  const sortedBySizeDesc = [...sortedBySizeAsc].reverse();

  let totalCells = chosen.reduce((sum, s) => sum + s.cells.length, 0);
  let guard = 0;

  while (totalCells < config.minTargetCells && guard++ < 15) {
    let smallestIdx = 0;
    for (let i = 1; i < chosen.length; i++) {
      if (chosen[i].cells.length < chosen[smallestIdx].cells.length) {
        smallestIdx = i;
      }
    }
    const largerCandidates = sortedBySizeDesc.filter(
      (s) => s.cells.length > chosen[smallestIdx].cells.length
    );
    if (largerCandidates.length === 0) break;
    const replacement = rng.pick(largerCandidates.slice(0, Math.min(5, largerCandidates.length)));
    totalCells += replacement.cells.length - chosen[smallestIdx].cells.length;
    chosen[smallestIdx] = replacement;
  }

  while (totalCells > config.maxTargetCells && guard++ < 30) {
    let largestIdx = 0;
    for (let i = 1; i < chosen.length; i++) {
      if (chosen[i].cells.length > chosen[largestIdx].cells.length) {
        largestIdx = i;
      }
    }
    const smallerCandidates = sortedBySizeAsc.filter(
      (s) =>
        s.cells.length < chosen[largestIdx].cells.length &&
        (s.id !== 'mono' || config.levelNumber <= 10)
    );
    if (smallerCandidates.length === 0) break;
    const replacement = rng.pick(smallerCandidates.slice(0, Math.min(5, smallerCandidates.length)));
    totalCells += replacement.cells.length - chosen[largestIdx].cells.length;
    chosen[largestIdx] = replacement;
  }

  return chosen;
}

const ORTHO_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function countSharedEdges(
  candidateCells: readonly GridCoordinate[],
  occupied: ReadonlySet<string>
): number {
  let edges = 0;
  for (const c of candidateCells) {
    for (const [dr, dc] of ORTHO_DIRS) {
      if (occupied.has(coordKey(c.row + dr, c.col + dc))) {
        edges++;
      }
    }
  }
  return edges;
}

function countEnclosedEmptySingles(
  occupied: ReadonlySet<string>,
  candidateCells: readonly GridCoordinate[]
): number {
  const combined = new Set(occupied);
  for (const c of candidateCells) {
    combined.add(coordKey(c.row, c.col));
  }

  const checked = new Set<string>();
  let holes = 0;

  for (const c of candidateCells) {
    for (const [dr, dc] of ORTHO_DIRS) {
      const nr = c.row + dr;
      const nc = c.col + dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      const nKey = coordKey(nr, nc);
      if (combined.has(nKey) || checked.has(nKey)) continue;
      checked.add(nKey);

      let surrounded = 0;
      for (const [dr2, dc2] of ORTHO_DIRS) {
        const rr = nr + dr2;
        const cc = nc + dc2;
        if (
          rr < 0 ||
          rr >= GRID_SIZE ||
          cc < 0 ||
          cc >= GRID_SIZE ||
          combined.has(coordKey(rr, cc))
        ) {
          surrounded++;
        }
      }
      if (surrounded === 4) {
        holes++;
      }
    }
  }
  return holes;
}

function buildConnectedSolutionCluster(
  shapes: readonly BlockShape[],
  config: LevelConfig,
  rng: SeededRng
): PlacedClusterItem[] | null {
  const orderedShapes = [...shapes].sort((a, b) => {
    if (b.cells.length !== a.cells.length) return b.cells.length - a.cells.length;
    return rng.next() - 0.5;
  });

  const placed: PlacedClusterItem[] = [];
  const occupied = new Set<string>();

  let minR = GRID_SIZE;
  let maxR = -1;
  let minC = GRID_SIZE;
  let maxC = -1;

  const firstShape = orderedShapes[0];
  const firstRot = rng.pick(getUniqueRotationsForShape(firstShape.id));
  const firstRel = getAbsoluteCells(firstShape.id, firstRot, { row: 0, col: 0 });
  const firstHeight = Math.max(...firstRel.map((c) => c.row)) + 1;
  const firstWidth = Math.max(...firstRel.map((c) => c.col)) + 1;

  const startRow = Math.max(
    0,
    Math.min(GRID_SIZE - firstHeight, Math.floor((GRID_SIZE - firstHeight) / 2) + rng.nextInt(-1, 1))
  );
  const startCol = Math.max(
    0,
    Math.min(GRID_SIZE - firstWidth, Math.floor((GRID_SIZE - firstWidth) / 2) + rng.nextInt(-1, 1))
  );
  const firstCells = getAbsoluteCells(firstShape.id, firstRot, { row: startRow, col: startCol });

  placed.push({
    shape: firstShape,
    rotation: firstRot,
    position: { row: startRow, col: startCol },
    cells: firstCells,
  });
  for (const c of firstCells) {
    occupied.add(coordKey(c.row, c.col));
    if (c.row < minR) minR = c.row;
    if (c.row > maxR) maxR = c.row;
    if (c.col < minC) minC = c.col;
    if (c.col > maxC) maxC = c.col;
  }

  const hasRemainingMono = (fromIdx: number) =>
    orderedShapes.slice(fromIdx + 1).some((s) => s.id === 'mono');

  for (let i = 1; i < orderedShapes.length; i++) {
    const shape = orderedShapes[i];
    const uniqueRots = getUniqueRotationsForShape(shape.id);

    interface Candidate {
      rotation: Rotation;
      row: number;
      col: number;
      cells: GridCoordinate[];
      score: number;
    }

    const candidates: Candidate[] = [];

    for (const rotation of uniqueRots) {
      const relCells = getAbsoluteCells(shape.id, rotation, { row: 0, col: 0 });
      const height = Math.max(...relCells.map((c) => c.row)) + 1;
      const width = Math.max(...relCells.map((c) => c.col)) + 1;

      const rowFrom = Math.max(0, minR - height);
      const rowTo = Math.min(GRID_SIZE - height, maxR + 1);
      const colFrom = Math.max(0, minC - width);
      const colTo = Math.min(GRID_SIZE - width, maxC + 1);

      for (let row = rowFrom; row <= rowTo; row++) {
        for (let col = colFrom; col <= colTo; col++) {
          let overlaps = false;
          const absCells: GridCoordinate[] = [];
          for (const rc of relCells) {
            const ar = row + rc.row;
            const ac = col + rc.col;
            if (occupied.has(coordKey(ar, ac))) {
              overlaps = true;
              break;
            }
            absCells.push({ row: ar, col: ac });
          }
          if (overlaps) continue;

          const sharedEdges = countSharedEdges(absCells, occupied);
          if (sharedEdges === 0) continue;

          let nextMinR = minR;
          let nextMaxR = maxR;
          let nextMinC = minC;
          let nextMaxC = maxC;
          for (const c of absCells) {
            if (c.row < nextMinR) nextMinR = c.row;
            if (c.row > nextMaxR) nextMaxR = c.row;
            if (c.col < nextMinC) nextMinC = c.col;
            if (c.col > nextMaxC) nextMaxC = c.col;
          }

          const currentArea = (maxR - minR + 1) * (maxC - minC + 1);
          const nextArea = (nextMaxR - nextMinR + 1) * (nextMaxC - nextMinC + 1);
          const areaGrowth = nextArea - currentArea;
          const holes = hasRemainingMono(i) ? 0 : countEnclosedEmptySingles(occupied, absCells);

          const score =
            sharedEdges * (1.5 + config.compactnessWeight * 3.0) -
            areaGrowth * (0.15 + config.compactnessWeight * 0.45) -
            holes * 5.0 +
            rng.next() * 2.2;

          candidates.push({ rotation, row, col, cells: absCells, score });
        }
      }
    }

    if (candidates.length === 0) {
      return null;
    }

    candidates.sort((a, b) => b.score - a.score);
    const topK = Math.min(candidates.length, config.compactnessWeight > 0.75 ? 5 : 8);
    const picked = candidates[rng.nextInt(0, topK - 1)];

    placed.push({
      shape,
      rotation: picked.rotation,
      position: { row: picked.row, col: picked.col },
      cells: picked.cells,
    });

    for (const c of picked.cells) {
      occupied.add(coordKey(c.row, c.col));
      if (c.row < minR) minR = c.row;
      if (c.row > maxR) maxR = c.row;
      if (c.col < minC) minC = c.col;
      if (c.col > maxC) maxC = c.col;
    }
  }

  const shiftR = rng.nextInt(-minR, GRID_SIZE - 1 - maxR);
  const shiftC = rng.nextInt(-minC, GRID_SIZE - 1 - maxC);

  return placed.map((item) => ({
    ...item,
    position: {
      row: item.position.row + shiftR,
      col: item.position.col + shiftC,
    },
    cells: item.cells.map((c) => ({
      row: c.row + shiftR,
      col: c.col + shiftC,
    })),
  }));
}

function assignBlockColors(
  blockCount: number,
  colorCount: 1 | 2 | 3 | 4,
  rng: SeededRng
): { colorsUsed: BlockColor[]; assignments: BlockColor[] } {
  const colorsUsed = rng.sample(ALL_COLORS, colorCount);

  const assignments: BlockColor[] = [...colorsUsed];
  while (assignments.length < blockCount) {
    assignments.push(rng.pick(colorsUsed));
  }

  return {
    colorsUsed,
    assignments: rng.shuffle(assignments),
  };
}

/**
 * Derives Color-Lock LED nodes directly from the verified solution so every node
 * creates meaningful color-deduction constraints while guaranteeing 100% solvability.
 */
function selectColorLocks(
  cluster: readonly PlacedClusterItem[],
  assignments: readonly BlockColor[],
  colorsUsed: readonly BlockColor[],
  config: LevelConfig,
  rng: SeededRng
): ColorLockNode[] {
  if (config.maxColorLocks <= 0 || config.colorCount <= 1) {
    return [];
  }

  const maxFeasible = Math.min(config.maxColorLocks, cluster.length);
  const minFeasible = Math.min(config.minColorLocks, maxFeasible);
  const targetCount = rng.nextInt(minFeasible, maxFeasible);
  if (targetCount <= 0) return [];

  const locks: ColorLockNode[] = [];
  const usedBlockIndices = new Set<number>();
  const usedKeys = new Set<string>();

  const pickCellFromBlock = (blockIdx: number): GridCoordinate | null => {
    const item = cluster[blockIdx];
    const ownSet = new Set(item.cells.map((c) => coordKey(c.row, c.col)));
    const available = item.cells.filter((c) => !usedKeys.has(coordKey(c.row, c.col)));
    if (available.length === 0) return null;

    // Prefer endpoints/corners of the polyomino (1-2 internal neighbors) for stronger spatial clues
    const scored = available.map((c) => {
      let ownNeighbors = 0;
      for (const [dr, dc] of ORTHO_DIRS) {
        if (ownSet.has(coordKey(c.row + dr, c.col + dc))) ownNeighbors++;
      }
      const weight = ownNeighbors === 1 ? 2.4 : ownNeighbors === 2 ? 1.6 : 1.0;
      return { cell: c, weight };
    });

    return rng.pickWeighted(
      scored.map((s) => s.cell),
      scored.map((s) => s.weight)
    );
  };

  // Pass 1: Cover distinct active colors first so Color-Lock clues feel balanced
  const shuffledColors = rng.shuffle(colorsUsed);
  for (const color of shuffledColors) {
    if (locks.length >= targetCount) break;
    const candidateIndices = cluster
      .map((_, idx) => idx)
      .filter((idx) => assignments[idx] === color && !usedBlockIndices.has(idx));
    if (candidateIndices.length === 0) continue;

    const chosenIdx = rng.pick(candidateIndices);
    const chosenCell = pickCellFromBlock(chosenIdx);
    if (!chosenCell) continue;

    usedBlockIndices.add(chosenIdx);
    usedKeys.add(coordKey(chosenCell.row, chosenCell.col));
    locks.push({ row: chosenCell.row, col: chosenCell.col, color });
  }

  // Pass 2: Fill remaining Color-Lock slots from remaining distinct blocks
  const remainingIndices = rng.shuffle(
    cluster.map((_, idx) => idx).filter((idx) => !usedBlockIndices.has(idx))
  );
  for (const idx of remainingIndices) {
    if (locks.length >= targetCount) break;
    const chosenCell = pickCellFromBlock(idx);
    if (!chosenCell) continue;

    usedBlockIndices.add(idx);
    usedKeys.add(coordKey(chosenCell.row, chosenCell.col));
    locks.push({ row: chosenCell.row, col: chosenCell.col, color: assignments[idx] });
  }

  locks.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
  return locks;
}

function pickInitialOrientation(
  shapeId: string,
  solutionRotation: Rotation,
  rng: SeededRng
): Rotation {
  const uniqueRots = getUniqueRotationsForShape(shapeId);
  if (uniqueRots.length <= 1) {
    return rng.pick(ALL_ROTATIONS);
  }
  const differentRots = uniqueRots.filter((r) => r !== solutionRotation);
  if (differentRots.length > 0 && rng.next() < 0.78) {
    return rng.pick(differentRots);
  }
  return rng.pick(ALL_ROTATIONS);
}

function buildPuzzleOnce(config: LevelConfig, seed: number): Puzzle | null {
  const rng = createRng(seed);
  const shapes = selectShapesForLevel(config, rng);
  const cluster = buildConnectedSolutionCluster(shapes, config, rng);
  if (!cluster) return null;

  const { colorsUsed, assignments } = assignBlockColors(cluster.length, config.colorCount, rng);
  const colorLocks = selectColorLocks(cluster, assignments, colorsUsed, config, rng);

  const targetCells: GridCoordinate[] = [];
  const solution: SolutionPlacement[] = [];
  const unshuffledBlocks: Block[] = [];

  cluster.forEach((item, index) => {
    const blockId = `b-${config.levelNumber}-${seed.toString(36)}-${index + 1}`;
    const color = assignments[index];

    for (const cell of item.cells) {
      targetCells.push({ row: cell.row, col: cell.col });
    }

    solution.push({
      blockId,
      shapeId: item.shape.id,
      color,
      rotation: item.rotation,
      position: { ...item.position },
    });

    unshuffledBlocks.push({
      id: blockId,
      shapeId: item.shape.id,
      color,
      rotation: pickInitialOrientation(item.shape.id, item.rotation, rng),
      placedPosition: null,
    });
  });

  targetCells.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
  const initialBlocks = rng.shuffle(unshuffledBlocks);
  const fingerprint = computePuzzleFingerprint(targetCells, initialBlocks, colorLocks);

  return {
    id: `pzl-${config.levelNumber}-${seed.toString(36)}`,
    levelNumber: config.levelNumber,
    seed,
    fingerprint,
    gridSize: GRID_SIZE,
    colorsUsed,
    targetCells,
    colorLocks,
    initialBlocks,
    solution,
  };
}

export function generatePuzzleForLevel(
  levelNumber: number,
  options: GeneratePuzzleOptions = {}
): Puzzle {
  const config = getLevelConfig(levelNumber);
  const baseSeed = options.seed !== undefined ? options.seed >>> 0 : createSeed();
  const maxAttempts = options.maxAttempts ?? 80;
  const excludeFingerprints = options.excludeFingerprints;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const attemptSeed =
      attempt === 0 ? baseSeed : ((baseSeed + attempt * 2654435761) >>> 0) || 1;
    const candidate = buildPuzzleOnce(config, attemptSeed);
    if (!candidate) continue;

    if (excludeFingerprints && excludeFingerprints.has(candidate.fingerprint)) {
      continue;
    }

    const validation = validatePuzzle(candidate, config);
    if (validation.valid) {
      return candidate;
    }
  }

  for (let attempt = 0; attempt < 40; attempt++) {
    const fallbackSeed = createSeed();
    const candidate = buildPuzzleOnce(config, fallbackSeed);
    if (!candidate) continue;
    const validation = validatePuzzle(candidate, config);
    if (validation.valid) {
      return candidate;
    }
  }

  throw new Error(`Failed to generate a valid puzzle for level ${levelNumber}`);
}
