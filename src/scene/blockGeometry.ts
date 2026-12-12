import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { BlockColor, GridCoordinate, Rotation } from '../types/game';
import { getRotatedShapeCells } from '../engine/shapeLibrary';

export const CELL_SIZE = 1.0;
export const CELL_GAP = 0.08;
export const CELL_STEP = CELL_SIZE + CELL_GAP;
export const BOARD_SPAN = CELL_STEP * 8 - CELL_GAP; // 8.56
export const SOCKET_SURFACE_Y = 0.04;
export const BLOCK_HEIGHT = 0.44;
export const BLOCK_REST_Y = SOCKET_SURFACE_Y + BLOCK_HEIGHT * 0.5;

export interface BlockColor3D {
  base: number;
  emissive: number;
  spark: number;
  hex: string;
}

export const BLOCK_COLORS_3D: Record<BlockColor, BlockColor3D> = {
  blue: {
    base: 0x1d6cf5,
    emissive: 0x38bdf8,
    spark: 0x93c5fd,
    hex: '#1D6CF5',
  },
  red: {
    base: 0xe11d48,
    emissive: 0xfb7185,
    spark: 0xfda4af,
    hex: '#E11D48',
  },
  yellow: {
    base: 0xea8c00,
    emissive: 0xfacc15,
    spark: 0xfef08a,
    hex: '#EA8C00',
  },
  green: {
    base: 0x059669,
    emissive: 0x34d399,
    spark: 0x6ee7b7,
    hex: '#059669',
  },
};

export function gridToWorld(row: number, col: number): { x: number; z: number } {
  return {
    x: (col - 3.5) * CELL_STEP,
    z: (row - 3.5) * CELL_STEP,
  };
}

export function worldToGrid(x: number, z: number): GridCoordinate {
  return {
    row: Math.round(z / CELL_STEP + 3.5),
    col: Math.round(x / CELL_STEP + 3.5),
  };
}

// Shared reusable geometries (created once, reused across all blocks for minimal GPU overhead)
let sharedCellGeo: RoundedBoxGeometry | null = null;
let sharedBridgeXGeo: RoundedBoxGeometry | null = null;
let sharedBridgeZGeo: RoundedBoxGeometry | null = null;
let sharedPipRingGeo: THREE.TorusGeometry | null = null;
let sharedPipCoreGeo: THREE.CylinderGeometry | null = null;
let sharedGhostCellGeo: RoundedBoxGeometry | null = null;

function ensureSharedGeometries() {
  if (!sharedCellGeo) {
    sharedCellGeo = new RoundedBoxGeometry(0.95, BLOCK_HEIGHT, 0.95, 4, 0.11);
    sharedBridgeXGeo = new RoundedBoxGeometry(0.28, BLOCK_HEIGHT * 0.86, 0.72, 2, 0.06);
    sharedBridgeZGeo = new RoundedBoxGeometry(0.72, BLOCK_HEIGHT * 0.86, 0.28, 2, 0.06);
    sharedPipRingGeo = new THREE.TorusGeometry(0.18, 0.028, 10, 24);
    sharedPipRingGeo.rotateX(Math.PI / 2);
    sharedPipCoreGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.035, 20);
    sharedGhostCellGeo = new RoundedBoxGeometry(0.94, 0.32, 0.94, 2, 0.08);
  }
  return {
    cellGeo: sharedCellGeo,
    bridgeXGeo: sharedBridgeXGeo!,
    bridgeZGeo: sharedBridgeZGeo!,
    pipRingGeo: sharedPipRingGeo!,
    pipCoreGeo: sharedPipCoreGeo!,
    ghostCellGeo: sharedGhostCellGeo!,
  };
}

export interface PolyominoVisual {
  group: THREE.Group;
  material: THREE.MeshPhysicalMaterial;
  pipMaterial: THREE.MeshStandardMaterial;
  baseEmissiveIntensity: number;
  dispose: () => void;
}

/**
 * Builds a unified, chamfered frosted-acrylic 3D polyomino block whose local origin
 * sits at cell (0,0) of its rotated bounding box, with seamless bridges between
 * adjacent cells and tactile LED pips on top.
 */
export function createPolyominoMesh(
  shapeId: string,
  color: BlockColor,
  rotation: Rotation,
  blockId?: string
): PolyominoVisual {
  const { cellGeo, bridgeXGeo, bridgeZGeo, pipRingGeo, pipCoreGeo } = ensureSharedGeometries();
  const palette = BLOCK_COLORS_3D[color];
  const cells = getRotatedShapeCells(shapeId, rotation);
  const cellSet = new Set(cells.map((c) => `${c.row},${c.col}`));

  const group = new THREE.Group();
  if (blockId) {
    group.userData.blockId = blockId;
  }

  // Deep jewel-like frosted acrylic physical material — rich saturation + crisp clearcoat bevels
  const material = new THREE.MeshPhysicalMaterial({
    color: palette.base,
    emissive: palette.emissive,
    emissiveIntensity: 0.08,
    roughness: 0.18,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    reflectivity: 0.95,
  });

  const pipMaterial = new THREE.MeshStandardMaterial({
    color: palette.spark,
    emissive: palette.emissive,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.2,
  });

  const ringMaterial = new THREE.MeshStandardMaterial({
    color: 0xeef1f6,
    roughness: 0.35,
    metalness: 0.55,
    transparent: true,
    opacity: 0.35,
  });

  for (const c of cells) {
    const cx = c.col * CELL_STEP;
    const cz = c.row * CELL_STEP;

    const tile = new THREE.Mesh(cellGeo, material);
    tile.position.set(cx, 0, cz);
    tile.castShadow = true;
    tile.receiveShadow = true;
    if (blockId) {
      tile.userData.blockId = blockId;
      tile.userData.relRow = c.row;
      tile.userData.relCol = c.col;
    }
    group.add(tile);

    // Tactile top LED dimple + metallic micro-ring (Teenage Engineering / GiiKER Pro motif)
    const ring = new THREE.Mesh(pipRingGeo, ringMaterial);
    ring.position.set(cx, BLOCK_HEIGHT * 0.5 + 0.004, cz);
    if (blockId) {
      ring.userData.blockId = blockId;
      ring.userData.relRow = c.row;
      ring.userData.relCol = c.col;
    }
    group.add(ring);

    const pip = new THREE.Mesh(pipCoreGeo, pipMaterial);
    pip.position.set(cx, BLOCK_HEIGHT * 0.5 + 0.008, cz);
    if (blockId) {
      pip.userData.blockId = blockId;
      pip.userData.relRow = c.row;
      pip.userData.relCol = c.col;
    }
    group.add(pip);

    // Seamless internal bridge to right neighbor
    if (cellSet.has(`${c.row},${c.col + 1}`)) {
      const bridge = new THREE.Mesh(bridgeXGeo, material);
      bridge.position.set(cx + CELL_STEP * 0.5, -0.015, cz);
      bridge.castShadow = true;
      bridge.receiveShadow = true;
      if (blockId) {
        bridge.userData.blockId = blockId;
        bridge.userData.relRow = c.row;
        bridge.userData.relCol = c.col;
      }
      group.add(bridge);
    }

    // Seamless internal bridge to bottom neighbor
    if (cellSet.has(`${c.row + 1},${c.col}`)) {
      const bridge = new THREE.Mesh(bridgeZGeo, material);
      bridge.position.set(cx, -0.015, cz + CELL_STEP * 0.5);
      bridge.castShadow = true;
      bridge.receiveShadow = true;
      if (blockId) {
        bridge.userData.blockId = blockId;
        bridge.userData.relRow = c.row;
        bridge.userData.relCol = c.col;
      }
      group.add(bridge);
    }
  }

  return {
    group,
    material,
    pipMaterial,
    baseEmissiveIntensity: 0.08,
    dispose: () => {
      material.dispose();
      pipMaterial.dispose();
      ringMaterial.dispose();
    },
  };
}

export interface GhostVisual {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds a translucent holographic magnetic preview mesh for real-time placement feedback.
 */
export function createGhostMesh(
  cells: readonly GridCoordinate[],
  invalidCells: readonly GridCoordinate[],
  color: BlockColor,
  valid: boolean
): GhostVisual {
  const { ghostCellGeo } = ensureSharedGeometries();
  const group = new THREE.Group();
  const palette = BLOCK_COLORS_3D[color];
  const invalidSet = new Set(invalidCells.map((c) => `${c.row},${c.col}`));

  const validMat = new THREE.MeshBasicMaterial({
    color: palette.emissive,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const validEdgeMat = new THREE.LineBasicMaterial({
    color: palette.spark,
    transparent: true,
    opacity: 0.9,
  });

  const invalidMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const invalidEdgeMat = new THREE.LineBasicMaterial({
    color: 0xfda4af,
    transparent: true,
    opacity: 0.95,
  });

  const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.95, 0.32, 0.95));

  for (const c of cells) {
    if (c.row < -2 || c.row > 9 || c.col < -2 || c.col > 9) continue;
    const { x, z } = gridToWorld(c.row, c.col);
    const isInvalidCell = !valid || invalidSet.has(`${c.row},${c.col}`);

    const mesh = new THREE.Mesh(ghostCellGeo, isInvalidCell ? invalidMat : validMat);
    mesh.position.set(x, SOCKET_SURFACE_Y + 0.18, z);
    group.add(mesh);

    const wire = new THREE.LineSegments(edgesGeo, isInvalidCell ? invalidEdgeMat : validEdgeMat);
    wire.position.set(x, SOCKET_SURFACE_Y + 0.18, z);
    group.add(wire);
  }

  return {
    group,
    dispose: () => {
      validMat.dispose();
      validEdgeMat.dispose();
      invalidMat.dispose();
      invalidEdgeMat.dispose();
      edgesGeo.dispose();
    },
  };
}

export interface SocketCellVisual {
  row: number;
  col: number;
  worldX: number;
  worldZ: number;
  padMesh: THREE.Mesh;
  padMaterial: THREE.MeshStandardMaterial;
  pipMesh: THREE.Mesh;
  pipMaterial: THREE.MeshStandardMaterial;
  lockRingMesh: THREE.Mesh;
  lockRingMaterial: THREE.MeshStandardMaterial;
  hintFrameMesh: THREE.Mesh;
  hintFrameMaterial: THREE.MeshBasicMaterial;
  isTarget: boolean;
  requiredColor: BlockColor | null;
  rippleEnergy: number;
  rippleColor: THREE.Color;
  invalidFlash: number;
  liftOffset: number;
}

export interface HardwareConsoleVisual {
  root: THREE.Group;
  sockets: SocketCellVisual[];
  statusLeds: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

/**
 * Builds the Midnight Industrial Hardware 8x8 console:
 * anodized navy/graphite body, beveled rim, machined hex corner screws,
 * 4 top hardware status LEDs, and 64 recessed LED sockets with Color-Lock rings.
 */
export function createHardwareConsole(): HardwareConsoleVisual {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Main Anodized Matte Midnight Ink (#082E43) Chassis
  const chassisGeo = new RoundedBoxGeometry(10.35, 0.82, 10.95, 5, 0.28);
  const chassisMat = new THREE.MeshPhysicalMaterial({
    color: 0x082e43,
    roughness: 0.38,
    metalness: 0.48,
    clearcoat: 0.34,
    clearcoatRoughness: 0.28,
  });
  const chassis = new THREE.Mesh(chassisGeo, chassisMat);
  chassis.position.set(0, -0.43, -0.18);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);
  disposables.push(chassisGeo, chassisMat);

  // 2. Subtle Brushed Petrol-Ice Chamfer Frame Trim
  const trimGeo = new RoundedBoxGeometry(9.28, 0.14, 9.28, 4, 0.16);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x164c69,
    roughness: 0.28,
    metalness: 0.72,
  });
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.position.set(0, -0.05, 0);
  trim.receiveShadow = true;
  root.add(trim);
  disposables.push(trimGeo, trimMat);

  // 3. Recessed Deep-Abyssal Midnight Ink Matrix Well Plate
  const wellGeo = new RoundedBoxGeometry(8.98, 0.08, 8.98, 2, 0.1);
  const wellMat = new THREE.MeshStandardMaterial({
    color: 0x041a27,
    roughness: 0.76,
    metalness: 0.2,
  });
  const well = new THREE.Mesh(wellGeo, wellMat);
  well.position.set(0, -0.01, 0);
  well.receiveShadow = true;
  root.add(well);
  disposables.push(wellGeo, wellMat);

  // 4. Four Machined Hex Corner Screws (Brushed Ice-Silver)
  const screwGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.05, 6);
  const screwMat = new THREE.MeshStandardMaterial({
    color: 0x9cbfd1,
    roughness: 0.24,
    metalness: 0.88,
  });
  disposables.push(screwGeo, screwMat);

  const screwOffsets: readonly [number, number][] = [
    [-4.72, -5.18],
    [4.72, -5.18],
    [-4.72, 4.82],
    [4.72, 4.82],
  ];
  for (const [sx, sz] of screwOffsets) {
    const screw = new THREE.Mesh(screwGeo, screwMat);
    screw.position.set(sx, -0.01, sz);
    root.add(screw);
  }

  // 5. Top Bezel Hardware Status LED Bar (Vermillion #FF4F31 signal LED + 4 mode LEDs)
  const powerLedGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.04, 16);
  const powerLedMat = new THREE.MeshStandardMaterial({
    color: 0xff8068,
    emissive: 0xff4f31,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const powerLed = new THREE.Mesh(powerLedGeo, powerLedMat);
  powerLed.position.set(-4.1, 0.0, -5.06);
  root.add(powerLed);
  disposables.push(powerLedGeo, powerLedMat);

  const statusLedGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.04, 18);
  disposables.push(statusLedGeo);
  const statusLeds: THREE.MeshStandardMaterial[] = [];

  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0f3b52,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.22,
      metalness: 0.2,
    });
    const led = new THREE.Mesh(statusLedGeo, mat);
    led.position.set(2.9 + i * 0.42, 0.0, -5.06);
    root.add(led);
    statusLeds.push(mat);
    disposables.push(mat);
  }

  // 6. 64 Recessed Matrix Sockets + Center LED Pips + Color-Lock Rings + Vermillion Hint Frames
  const padGeo = new RoundedBoxGeometry(0.94, 0.06, 0.94, 2, 0.09);
  const pipGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.045, 20);
  const lockRingGeo = new THREE.TorusGeometry(0.32, 0.052, 12, 28);
  lockRingGeo.rotateX(Math.PI / 2);
  const hintFrameGeo = new THREE.RingGeometry(0.33, 0.46, 4);
  hintFrameGeo.rotateX(-Math.PI / 2);
  hintFrameGeo.rotateY(Math.PI / 4);
  disposables.push(padGeo, pipGeo, lockRingGeo, hintFrameGeo);

  const sockets: SocketCellVisual[] = [];

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const { x, z } = gridToWorld(row, col);

      const padMaterial = new THREE.MeshStandardMaterial({
        color: 0x072638,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.52,
        metalness: 0.26,
      });
      const padMesh = new THREE.Mesh(padGeo, padMaterial);
      padMesh.position.set(x, 0.015, z);
      padMesh.receiveShadow = true;
      padMesh.userData.gridRow = row;
      padMesh.userData.gridCol = col;
      root.add(padMesh);
      disposables.push(padMaterial);

      const pipMaterial = new THREE.MeshStandardMaterial({
        color: 0x0e3b53,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.2,
      });
      const pipMesh = new THREE.Mesh(pipGeo, pipMaterial);
      pipMesh.position.set(x, 0.048, z);
      root.add(pipMesh);
      disposables.push(pipMaterial);

      // Color-Lock LED Node Beacon Ring (visible only on color-locked sockets!)
      const lockRingMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 2.1,
        roughness: 0.15,
        metalness: 0.1,
      });
      const lockRingMesh = new THREE.Mesh(lockRingGeo, lockRingMaterial);
      lockRingMesh.position.set(x, 0.068, z);
      lockRingMesh.visible = false;
      root.add(lockRingMesh);
      disposables.push(lockRingMaterial);

      // Smart Hint Outline Overlay in luminous Vermillion (#FF4F31)
      const hintFrameMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xff4f31).multiplyScalar(1.55),
        transparent: true,
        opacity: 0.95,
        toneMapped: false,
      });
      const hintFrameMesh = new THREE.Mesh(hintFrameGeo, hintFrameMaterial);
      hintFrameMesh.position.set(x, 0.078, z);
      hintFrameMesh.visible = false;
      root.add(hintFrameMesh);
      disposables.push(hintFrameMaterial);

      sockets.push({
        row,
        col,
        worldX: x,
        worldZ: z,
        padMesh,
        padMaterial,
        pipMesh,
        pipMaterial,
        lockRingMesh,
        lockRingMaterial,
        hintFrameMesh,
        hintFrameMaterial,
        isTarget: false,
        requiredColor: null,
        rippleEnergy: 0,
        rippleColor: new THREE.Color(0xc9dfea),
        invalidFlash: 0,
        liftOffset: 0,
      });
    }
  }

  return {
    root,
    sockets,
    statusLeds,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
