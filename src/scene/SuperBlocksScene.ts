import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import gsap from 'gsap';
import type {
  Block,
  BlockColor,
  CameraViewMode,
  GridCoordinate,
  HintSuggestion,
  PlacementFeedbackEvent,
  Puzzle,
  Rotation,
} from '../types/game';
import { getAbsoluteCells, validatePlacement } from '../engine/gameLogic';
import { getRotatedShapeCells, getShapeDimensions } from '../engine/shapeLibrary';
import {
  BLOCK_COLORS_3D,
  BLOCK_REST_Y,
  CELL_STEP,
  createGhostMesh,
  createHardwareConsole,
  createPolyominoMesh,
  gridToWorld,
  SOCKET_SURFACE_Y,
  type GhostVisual,
  type HardwareConsoleVisual,
  type PolyominoVisual,
} from './blockGeometry';
import { ParticleSystem } from './ParticleSystem';
import { UnderwaterEnvironment } from './UnderwaterEnvironment';

export interface SceneCallbacks {
  onCellHover: (coord: GridCoordinate | null) => void;
  onEmptyCellClick: (coord: GridCoordinate) => void;
  onTrayBlockTap: (blockId: string) => void;
  onPlacedBlockTap: (blockId: string) => void;
  onPlacedBlockRightClick: (blockId: string) => void;
  onShowcaseInteract?: (color: BlockColor) => void;
  onBoardDragEnd: (
    blockId: string,
    source: 'tray' | 'board',
    anchor: GridCoordinate | null,
    overBoard: boolean
  ) => void;
  onBoardDragStateChange: (draggingBlockId: string | null, source: 'tray' | 'board' | null) => void;
}

export interface SceneSyncPayload {
  puzzle: Puzzle;
  blocks: readonly Block[];
  selectedBlockId: string | null;
  activeHint: HintSuggestion | null;
  isCompleted: boolean;
  lastEvent: PlacementFeedbackEvent | null;
  flowStreak: number;
  showcaseMode: boolean;
  cameraView: CameraViewMode;
}

interface RippleWave {
  originX: number;
  originZ: number;
  color: THREE.Color;
  elapsed: number;
  speed: number;
  maxRadius: number;
  strength: number;
}

interface Active3DDrag {
  blockId: string;
  shapeId: string;
  color: BlockColor;
  rotation: Rotation;
  source: 'tray' | 'board';
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  hasMoved: boolean;
  grabOffsetCell: GridCoordinate;
  mesh: PolyominoVisual | null;
  lastWorldPos: THREE.Vector3;
  smoothVelX: number;
  smoothVelZ: number;
  currentAnchor: GridCoordinate | null;
  overBoard: boolean;
}

const BOARD_RAY_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -SOCKET_SURFACE_Y);
const DRAG_RAY_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.55);

export class SuperBlocksScene {
  private readonly container: HTMLElement;
  private readonly callbacks: SceneCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly envTexture: THREE.Texture;
  private readonly consoleVisual: HardwareConsoleVisual;
  private readonly consoleRig = new THREE.Group();
  private readonly blocksGroup = new THREE.Group();
  private readonly showcaseGroup = new THREE.Group();
  private readonly underwater: UnderwaterEnvironment;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly causticFillLight: THREE.SpotLight;
  private readonly particles: ParticleSystem;
  private readonly raycaster = new THREE.Raycaster();
  private readonly resizeObserver: ResizeObserver;

  private placedVisuals = new Map<string, { visual: PolyominoVisual; key: string }>();
  private showcaseVisuals: Array<{
    id: string;
    color: BlockColor;
    visual: PolyominoVisual;
    basePos: THREE.Vector3;
    centerOffset: THREE.Vector3;
    phase: number;
    hoverEnergy: number;
    slamOffset: { y: number };
    isSlamming: boolean;
  }> = [];
  private ghostVisual: GhostVisual | null = null;
  private ghostKey = '';

  private latestPayload: SceneSyncPayload | null = null;
  private lastProcessedSeq = -1;
  private lastPuzzleId = '';
  private currentCameraView: CameraViewMode = 'isometric';
  private isShowcaseMode = true;
  private winOrbitActive = false;

  private activeDrag: Active3DDrag | null = null;
  private lastHoverCoord: GridCoordinate | null = null;
  private hoveredPlacedBlockId: string | null = null;
  private pointerNdc = new THREE.Vector2();
  private cursorBoardPos = new THREE.Vector3(99, 0, 99);
  private cursorOnBoard = false;
  private hoverSparkleCooldown = 0;
  private parallaxTarget = new THREE.Vector2(0, 0);
  private parallaxCurrent = new THREE.Vector2(0, 0);
  private boardTilt = {
    rotX: 0,
    rotY: 0,
    rotZ: 0,
  };

  // Camera rig targets driven smoothly by GSAP
  private camRig = {
    x: 0,
    y: 11.8,
    z: 9.2,
    lookX: 0,
    lookY: -0.35,
    lookZ: 0.4,
    orbitAngle: 0,
    impulse: 0,
  };

  // Console impact recoil state driven by GSAP
  private consoleRecoil = {
    x: 0,
    y: 0,
    rotX: 0,
    rotZ: 0,
  };

  private activeWaves: RippleWave[] = [];
  private auroraSweepTime = -1;
  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;
  private reducedMotion = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    // 1. WebGL Renderer with filmic tone mapping
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 2. Deep Underwater Midnight Ink Atmosphere (#082E43) + Top-Right Sunlit God Rays
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x052131);
    this.scene.fog = new THREE.Fog(0x062537, 32, 74);

    // Procedural Studio Environment Map calibrated so Midnight Ink anodized aluminum stays crisp & reflective
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.48;
    roomEnv.dispose();
    pmrem.dispose();

    // 3. Camera
    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 140);
    this.camera.position.set(0, 14.2, 10.6);
    this.camera.lookAt(0, -0.3, 1.0);

    // 4. Underwater Lighting Rig — Strong Sunlit Shafts Streaming from TOP-RIGHT (+X, +Y)
    const hemiLight = new THREE.HemisphereLight(0xc9dfea, 0x041926, 0.54);
    this.scene.add(hemiLight);

    // Primary Sunlight from Top-Right casting crisp diagonal shadows down-left
    const keyLight = new THREE.DirectionalLight(0xd9eff9, 1.55);
    keyLight.position.set(12.5, 16.5, 4.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    keyLight.shadow.camera.left = -9.5;
    keyLight.shadow.camera.right = 9.5;
    keyLight.shadow.camera.top = 9.5;
    keyLight.shadow.camera.bottom = -9.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 3.2;
    this.scene.add(keyLight);
    this.sunLight = keyLight;

    // Animated caustic sunbeam spotlight from Top-Right grazing across the acrylic bevels
    const causticSpot = new THREE.SpotLight(0xc9dfea, 24, 42, Math.PI / 4, 0.72, 1.35);
    causticSpot.position.set(13.5, 14.0, -4.5);
    causticSpot.target.position.set(0, 0, 0);
    this.scene.add(causticSpot);
    this.scene.add(causticSpot.target);
    this.causticFillLight = causticSpot;

    // Soft abyssal rim light on left back edge to outline the Midnight Ink hardware silhouette
    const rimLight = new THREE.DirectionalLight(0x5292b0, 0.65);
    rimLight.position.set(-10, 6, -7);
    this.scene.add(rimLight);

    // Underwater Environment: Oceanic depth dome + top-right god rays + GLSL seabed caustics + rising bubbles
    this.underwater = new UnderwaterEnvironment();
    this.scene.add(this.underwater.group);

    // 5. Midnight Ink Hardware Console + Placed Blocks + Particles
    this.consoleVisual = createHardwareConsole();
    this.consoleRig.add(this.consoleVisual.root);
    this.consoleRig.add(this.blocksGroup);
    this.consoleRig.add(this.showcaseGroup);
    this.particles = new ParticleSystem();
    this.consoleRig.add(this.particles.group);
    this.scene.add(this.consoleRig);

    this.buildShowcaseBlocks();

    // 6. Selective Bloom Post-Processing (ONLY LEDs, Vermillion Hints, Color-Lock rings, & sparks bloom)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.38,
      0.48,
      1.12
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // 7. Pointer & Resize Listeners
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handleCanvasPointerDown);
    canvas.addEventListener('pointermove', this.handleCanvasPointerMove);
    canvas.addEventListener('pointerleave', this.handleCanvasPointerLeave);
    canvas.addEventListener('contextmenu', this.handleCanvasContextMenu);
    window.addEventListener('pointermove', this.handleWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', this.handleWindowPointerUp);
    window.addEventListener('pointercancel', this.handleWindowPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.applyCameraTarget(true);
    this.clock.start();
    this.animate();
  }

  private buildShowcaseBlocks() {
    const specs: Array<{
      id: string;
      shapeId: string;
      color: BlockColor;
      rotation: Rotation;
      pos: [number, number, number];
      phase: number;
    }> = [
      { id: 'hero-blue', shapeId: 'tet_l', color: 'blue', rotation: 90, pos: [-2.8, 1.15, -2.2], phase: 0 },
      { id: 'hero-red', shapeId: 'tet_t', color: 'red', rotation: 180, pos: [1.1, 1.25, -2.0], phase: 1.4 },
      { id: 'hero-yellow', shapeId: 'tet_s', color: 'yellow', rotation: 0, pos: [-2.6, 1.1, 1.4], phase: 2.7 },
      { id: 'hero-green', shapeId: 'pent_u', color: 'green', rotation: 0, pos: [1.2, 1.2, 1.2], phase: 4.1 },
    ];

    for (const s of specs) {
      const visual = createPolyominoMesh(s.shapeId, s.color, s.rotation, s.id);
      visual.group.position.set(s.pos[0], s.pos[1], s.pos[2]);
      // Rich jewel-like saturation at rest; blooms brightly when cursor lifts it!
      visual.material.emissiveIntensity = 0.12;
      visual.baseEmissiveIntensity = 0.12;
      this.showcaseGroup.add(visual.group);

      const dims = getShapeDimensions(getRotatedShapeCells(s.shapeId, s.rotation));
      const centerOffset = new THREE.Vector3(
        ((dims.cols - 1) * CELL_STEP) / 2,
        0,
        ((dims.rows - 1) * CELL_STEP) / 2
      );

      this.showcaseVisuals.push({
        id: s.id,
        color: s.color,
        visual,
        basePos: new THREE.Vector3(...s.pos),
        centerOffset,
        phase: s.phase,
        hoverEnergy: 0,
        slamOffset: { y: 0 },
        isSlamming: false,
      });
    }
  }

  private triggerShowcaseBlockSlam(item: (typeof this.showcaseVisuals)[number]) {
    if (item.isSlamming) return;
    item.isSlamming = true;
    const pal = BLOCK_COLORS_3D[item.color];
    const cx = item.basePos.x + item.centerOffset.x;
    const cz = item.basePos.z + item.centerOffset.z;
    const dropDelta = BLOCK_REST_Y - item.basePos.y;

    this.callbacks.onShowcaseInteract?.(item.color);

    gsap.killTweensOf(item.slamOffset);
    gsap
      .timeline({
        onComplete: () => {
          item.isSlamming = false;
        },
      })
      .to(item.slamOffset, {
        y: dropDelta,
        duration: 0.14,
        ease: 'power3.in',
      })
      .add(() => {
        if (!this.reducedMotion) {
          gsap.killTweensOf(this.consoleRecoil);
          gsap
            .timeline()
            .to(this.consoleRecoil, {
              y: -0.14,
              rotX: cz * 0.008,
              rotZ: -cx * 0.008,
              duration: 0.075,
              ease: 'power2.out',
            })
            .to(this.consoleRecoil, {
              y: 0,
              rotX: 0,
              rotZ: 0,
              duration: 0.5,
              ease: 'elastic.out(1, 0.42)',
            });
          this.particles.emitPlacementBurst([{ x: cx, z: cz }], pal.base, pal.spark, 2);
        }

        gsap.fromTo(
          item.visual.material,
          { emissiveIntensity: 1.55 },
          { emissiveIntensity: 0.12, duration: 0.55, ease: 'power2.out', overwrite: true }
        );

        this.activeWaves.push({
          originX: cx,
          originZ: cz,
          color: new THREE.Color(pal.emissive),
          elapsed: 0,
          speed: 14,
          maxRadius: 12.5,
          strength: 1.35,
        });
      })
      .to(item.slamOffset, {
        y: 0.35,
        duration: 0.42,
        ease: 'back.out(1.7)',
      })
      .to(item.slamOffset, {
        y: 0,
        duration: 0.35,
        ease: 'power2.inOut',
      });
  }

  /**
   * Computes exact frustum-fitting camera distance so all 8 columns and all 8 rows
   * (plus anodized hardware bezels) sit cleanly between the top HUD and bottom dock
   * across every desktop, tablet, and narrow mobile viewport.
   */
  private applyCameraTarget(immediate = false) {
    const aspect = Math.max(0.42, this.camera.aspect);
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const tanHalfV = Math.tan(vFovRad / 2);
    const tanHalfH = tanHalfV * aspect;

    // Horizontal half-span of the console (5.18 chassis + breathing margin)
    const halfWidthNeeded = 5.75;
    // Vertical distance needed to fit 10.95 board height inside the clear middle ~64% band (between top HUD & bottom dock)
    const halfHeightNeeded = this.isShowcaseMode ? 6.2 : 8.55;

    const distForWidth = halfWidthNeeded / tanHalfH;
    const distForHeight = halfHeightNeeded / tanHalfV;
    const fitDistance = Math.max(distForWidth, distForHeight);

    let targetX = 0;
    let targetY: number;
    let targetZ: number;
    let lookZ: number;

    if (this.isShowcaseMode) {
      // Sculptural low 3/4 product-showcase angle for Home hero
      const elev = THREE.MathUtils.degToRad(39);
      const d = Math.max(15.5, fitDistance * 0.95);
      targetY = Math.sin(elev) * d;
      targetZ = Math.cos(elev) * d;
      lookZ = 0.25;
    } else if (this.currentCameraView === 'top') {
      // Crisp overhead tactical view with board centered neatly above the bottom dock
      const d = Math.max(19.8, fitDistance * 1.04);
      targetY = d;
      targetZ = d * 0.085;
      lookZ = aspect < 0.85 ? 1.55 : 1.15;
    } else {
      // Tactile 3D Isometric view showing full block bevels, thickness, and recessed sockets
      const elev = THREE.MathUtils.degToRad(52);
      const d = Math.max(18.6, fitDistance * 1.02);
      targetY = Math.sin(elev) * d;
      targetZ = Math.cos(elev) * d;
      lookZ = aspect < 0.85 ? 1.65 : 1.35;
    }

    const duration = immediate || this.reducedMotion ? 0 : 0.72;
    gsap.to(this.camRig, {
      x: targetX,
      y: targetY,
      z: targetZ,
      lookX: 0,
      lookY: -0.25,
      lookZ,
      duration,
      ease: 'power3.inOut',
      overwrite: 'auto',
    });
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    this.applyCameraTarget(true);
  }

  /** Synchronizes React game state with the 3D scene and fires placement animations */
  public syncState(payload: SceneSyncPayload) {
    this.latestPayload = payload;

    const showcaseChanged = this.isShowcaseMode !== payload.showcaseMode;
    const viewChanged = this.currentCameraView !== payload.cameraView;
    this.isShowcaseMode = payload.showcaseMode;
    this.currentCameraView = payload.cameraView;
    this.showcaseGroup.visible = payload.showcaseMode;

    if (showcaseChanged || viewChanged) {
      if (!payload.isCompleted) {
        this.winOrbitActive = false;
        gsap.to(this.camRig, { orbitAngle: 0, duration: 0.6, ease: 'power2.out', overwrite: 'auto' });
      }
      this.applyCameraTarget(false);
    }

    // Reset win orbit on new puzzle
    if (payload.puzzle.id !== this.lastPuzzleId) {
      this.lastPuzzleId = payload.puzzle.id;
      this.winOrbitActive = false;
      this.auroraSweepTime = -1;
      gsap.to(this.camRig, { orbitAngle: 0, duration: 0.45, ease: 'power2.out', overwrite: 'auto' });
      this.syncBoardSockets(payload.puzzle, payload.activeHint);
      this.syncStatusLeds(payload.puzzle.colorsUsed);
    } else {
      this.syncHintOverlay(payload.activeHint);
    }

    // Sync placed 3D blocks
    this.syncPlacedBlocks(payload);

    // Update active tray/board drag mesh rotation if player pressed R mid-drag!
    if (this.activeDrag) {
      const liveBlock = payload.blocks.find((b) => b.id === this.activeDrag?.blockId);
      if (liveBlock && liveBlock.rotation !== this.activeDrag.rotation) {
        this.activeDrag.rotation = liveBlock.rotation;
        this.rebuildActiveDragMesh();
        this.updateDragGhost();
      }
    }

    // Trigger juicy 3D animations on fresh events
    if (payload.lastEvent && payload.lastEvent.seq > this.lastProcessedSeq) {
      this.lastProcessedSeq = payload.lastEvent.seq;
      this.handleFeedbackEvent(payload.lastEvent, payload.puzzle);
    }

    // Refresh hover ghost if not dragging
    if (!this.activeDrag) {
      this.refreshHoverGhost();
    }
  }

  private syncStatusLeds(colorsUsed: readonly BlockColor[]) {
    this.consoleVisual.statusLeds.forEach((mat, idx) => {
      const color = colorsUsed[idx];
      if (color) {
        const pal = BLOCK_COLORS_3D[color];
        mat.color.setHex(pal.spark);
        mat.emissive.setHex(pal.emissive);
        mat.emissiveIntensity = 1.9;
      } else {
        mat.color.setHex(0x16294a);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    });
  }

  private syncBoardSockets(puzzle: Puzzle, activeHint: HintSuggestion | null) {
    const targetSet = new Set(puzzle.targetCells.map((c) => `${c.row},${c.col}`));
    const lockMap = new Map(puzzle.colorLocks.map((l) => [`${l.row},${l.col}`, l.color]));

    for (const s of this.consoleVisual.sockets) {
      const key = `${s.row},${s.col}`;
      s.isTarget = targetSet.has(key);
      s.requiredColor = lockMap.get(key) ?? null;
      s.rippleEnergy = 0;
      s.invalidFlash = 0;

      if (s.requiredColor) {
        const pal = BLOCK_COLORS_3D[s.requiredColor];
        s.lockRingMesh.visible = true;
        s.lockRingMaterial.color.setHex(pal.spark);
        s.lockRingMaterial.emissive.setHex(pal.emissive);
        s.lockRingMaterial.emissiveIntensity = 2.0;
      } else {
        s.lockRingMesh.visible = false;
      }
    }

    this.syncHintOverlay(activeHint);
  }

  private syncHintOverlay(activeHint: HintSuggestion | null) {
    const hintSet = new Set<string>();
    if (activeHint?.type === 'place' && activeHint.cells) {
      for (const c of activeHint.cells) {
        hintSet.add(`${c.row},${c.col}`);
      }
    }
    for (const s of this.consoleVisual.sockets) {
      s.hintFrameMesh.visible = hintSet.has(`${s.row},${s.col}`);
    }
  }

  private syncPlacedBlocks(payload: SceneSyncPayload) {
    const nextIds = new Set<string>();
    const draggingId = this.activeDrag?.hasMoved ? this.activeDrag.blockId : null;
    const conflictSet = new Set(payload.activeHint?.conflictingBlockIds ?? []);

    for (const block of payload.blocks) {
      if (!block.placedPosition || block.id === draggingId || payload.showcaseMode) {
        continue;
      }
      nextIds.add(block.id);

      const stateKey = `${block.shapeId}:${block.color}:${block.rotation}:${block.placedPosition.row},${block.placedPosition.col}`;
      const existing = this.placedVisuals.get(block.id);

      if (!existing || existing.key !== stateKey) {
        if (existing) {
          gsap.killTweensOf(existing.visual.group.position);
          gsap.killTweensOf(existing.visual.group.scale);
          gsap.killTweensOf(existing.visual.group.rotation);
          gsap.killTweensOf(existing.visual.material);
          this.blocksGroup.remove(existing.visual.group);
          existing.visual.dispose();
        }

        const visual = createPolyominoMesh(block.shapeId, block.color, block.rotation, block.id);
        const { x, z } = gridToWorld(block.placedPosition.row, block.placedPosition.col);
        visual.group.position.set(x, BLOCK_REST_Y, z);
        this.blocksGroup.add(visual.group);
        this.placedVisuals.set(block.id, { visual, key: stateKey });
      }

      const entry = this.placedVisuals.get(block.id)!;
      const isSelected = block.id === payload.selectedBlockId;
      const isConflict = conflictSet.has(block.id);

      // Subtle hover elevation when a placed block is selected
      if (!payload.isCompleted && !gsap.isTweening(entry.visual.group.position)) {
        entry.visual.group.position.y = isSelected ? BLOCK_REST_Y + 0.14 : BLOCK_REST_Y;
      }
      if (isConflict) {
        entry.visual.material.emissive.setHex(0xf43f5e);
        entry.visual.material.emissiveIntensity = 0.9;
      } else {
        entry.visual.material.emissive.setHex(BLOCK_COLORS_3D[block.color].emissive);
        if (!gsap.isTweening(entry.visual.material)) {
          entry.visual.material.emissiveIntensity = isSelected ? 0.55 : entry.visual.baseEmissiveIntensity;
        }
      }
    }

    // Remove visuals for blocks no longer placed
    for (const [id, entry] of this.placedVisuals.entries()) {
      if (!nextIds.has(id)) {
        gsap.killTweensOf(entry.visual.group.position);
        gsap.killTweensOf(entry.visual.group.scale);
        gsap.killTweensOf(entry.visual.group.rotation);
        gsap.killTweensOf(entry.visual.material);
        this.blocksGroup.remove(entry.visual.group);
        entry.visual.dispose();
        this.placedVisuals.delete(id);
      }
    }
  }

  private handleFeedbackEvent(ev: PlacementFeedbackEvent, puzzle: Puzzle) {
    if (ev.type === 'placed' || ev.type === 'completed') {
      this.triggerPlacementJuice(ev);
      if (ev.type === 'completed') {
        this.triggerWinCelebration(puzzle);
      }
    } else if (ev.type === 'invalid') {
      this.triggerInvalidFeedback(ev);
    }
  }

  /**
   * SPECTACULAR PLACEMENT JUICE:
   * 1) Weighted magnetic spring slam + elastic squash/stretch
   * 2) Hardware console board recoil + directional impact tilt
   * 3) Subtle camera impulse
   * 4) Acrylic core emissive bloom spike
   * 5) Radial Euclidean LED wave ripple across all 64 sockets
   * 6) Instanced 3D prism spark burst + Color-Lock Nova shockwave!
   */
  private triggerPlacementJuice(ev: PlacementFeedbackEvent) {
    const color = ev.color ?? 'blue';
    const pal = BLOCK_COLORS_3D[color];
    const cells = ev.cells ?? [];
    const worldCells = cells.map((c) => gridToWorld(c.row, c.col));

    let avgX = 0;
    let avgZ = 0;
    for (const wc of worldCells) {
      avgX += wc.x;
      avgZ += wc.z;
    }
    if (worldCells.length > 0) {
      avgX /= worldCells.length;
      avgZ /= worldCells.length;
    }

    const entry = ev.blockId ? this.placedVisuals.get(ev.blockId) : undefined;
    const isReduced = this.reducedMotion;

    const onImpact = () => {
      // 1. Hardware console physical recoil + directional tilt toward impact centroid
      if (!isReduced) {
        gsap.killTweensOf(this.consoleRecoil);
        const tl = gsap.timeline();
        tl.to(this.consoleRecoil, {
          y: -0.16,
          rotX: avgZ * 0.0085,
          rotZ: -avgX * 0.0085,
          duration: 0.075,
          ease: 'power2.out',
        }).to(this.consoleRecoil, {
          y: 0,
          rotX: 0,
          rotZ: 0,
          duration: 0.52,
          ease: 'elastic.out(1, 0.42)',
        });

        // Subtle camera impact kick
        gsap.killTweensOf(this.camRig, 'impulse');
        gsap
          .timeline()
          .to(this.camRig, { impulse: -0.14, duration: 0.07, ease: 'power2.out' })
          .to(this.camRig, { impulse: 0, duration: 0.32, ease: 'power3.out' });
      }

      // 2. Acrylic core bloom flash
      if (entry) {
        gsap.fromTo(
          entry.visual.material,
          { emissiveIntensity: 1.65 },
          {
            emissiveIntensity: entry.visual.baseEmissiveIntensity,
            duration: 0.6,
            ease: 'power2.out',
            overwrite: true,
          }
        );
        gsap.fromTo(
          entry.visual.pipMaterial,
          { emissiveIntensity: 2.6 },
          {
            emissiveIntensity: 0.65,
            duration: 0.55,
            ease: 'power2.out',
            overwrite: true,
          }
        );
      }

      // 3. Radial Euclidean LED wave ripple sweeping across all 64 sockets!
      this.activeWaves.push({
        originX: avgX,
        originZ: avgZ,
        color: new THREE.Color(pal.emissive),
        elapsed: 0,
        speed: 14.5,
        maxRadius: 12.5,
        strength: 1.15 + Math.min(1.0, (ev.flowStreak - 1) * 0.22),
      });

      // 4. GPU Instanced 3D Prism Burst!
      if (!isReduced) {
        this.particles.emitPlacementBurst(worldCells, pal.base, pal.spark, ev.flowStreak);

        // 5. Extra Color-Lock Nova & shockwave ring on every matched Color-Lock LED Node!
        if (ev.lockedMatches && ev.lockedMatches.length > 0) {
          for (const lockCell of ev.lockedMatches) {
            const lw = gridToWorld(lockCell.row, lockCell.col);
            this.particles.emitColorLockNova(lw.x, lw.z, pal.emissive, pal.spark);
          }
        }
      }
    };

    if (entry && !isReduced) {
      const g = entry.visual.group;
      gsap.killTweensOf(g.position);
      gsap.killTweensOf(g.scale);
      gsap.killTweensOf(g.rotation);

      // Start elevated with subtle magnetic dive angle -> fast weighted slam -> elastic rebound
      g.position.y = BLOCK_REST_Y + 1.35;
      g.rotation.set(0.11, 0, -0.07);
      g.scale.set(0.95, 1.12, 0.95);

      const slamTl = gsap.timeline();
      slamTl
        .to(g.position, {
          y: BLOCK_REST_Y,
          duration: 0.135,
          ease: 'power3.in',
        })
        .to(
          g.rotation,
          {
            x: 0,
            y: 0,
            z: 0,
            duration: 0.135,
            ease: 'power2.in',
          },
          0
        )
        .add(onImpact)
        .to(g.scale, {
          x: 1.07,
          y: 0.82,
          z: 1.07,
          duration: 0.065,
          ease: 'power2.out',
        })
        .to(g.scale, {
          x: 1,
          y: 1,
          z: 1,
          duration: 0.46,
          ease: 'elastic.out(1.05, 0.4)',
        });
    } else {
      onImpact();
    }
  }

  private triggerInvalidFeedback(ev: PlacementFeedbackEvent) {
    // Pulse crimson on conflicting sockets
    if (ev.cells) {
      const cellSet = new Set(ev.cells.map((c) => `${c.row},${c.col}`));
      for (const s of this.consoleVisual.sockets) {
        if (cellSet.has(`${s.row},${s.col}`)) {
          s.invalidFlash = 1.0;
        }
      }
    }

    if (this.reducedMotion) return;

    // Crisp damped lateral recoil shake
    gsap.killTweensOf(this.consoleRecoil, 'x');
    gsap
      .timeline()
      .to(this.consoleRecoil, { x: -0.15, duration: 0.045, ease: 'power1.out' })
      .to(this.consoleRecoil, { x: 0.14, duration: 0.055, ease: 'power1.inOut' })
      .to(this.consoleRecoil, { x: -0.08, duration: 0.055, ease: 'power1.inOut' })
      .to(this.consoleRecoil, { x: 0, duration: 0.07, ease: 'power2.out' });
  }

  /**
   * SPECTACULAR LEVEL CLEAR FINALE:
   * Choreographed diagonal wave-bounce across all placed 3D blocks + Aurora LED sweep
   * + multi-color prism fountain + graceful showcase orbit!
   */
  private triggerWinCelebration(puzzle: Puzzle) {
    const colorHexes = puzzle.colorsUsed.map((c) => BLOCK_COLORS_3D[c].spark);

    gsap.delayedCall(0.24, () => {
      if (this.disposed) return;

      this.auroraSweepTime = 0;

      if (!this.reducedMotion) {
        this.particles.emitWinCelebration(colorHexes);

        // Sort placed blocks diagonally for a satisfying Domino/Wave cascade jump!
        const ordered = Array.from(this.placedVisuals.values()).sort((a, b) => {
          const da = a.visual.group.position.x + a.visual.group.position.z;
          const db = b.visual.group.position.x + b.visual.group.position.z;
          return da - db;
        });

        ordered.forEach((entry, idx) => {
          const delay = idx * 0.065;
          const g = entry.visual.group;
          gsap
            .timeline({ delay })
            .to(g.position, {
              y: BLOCK_REST_Y + 0.62,
              duration: 0.22,
              ease: 'power2.out',
            })
            .to(
              entry.visual.material,
              {
                emissiveIntensity: 1.55,
                duration: 0.18,
                ease: 'power2.out',
              },
              0
            )
            .to(g.position, {
              y: BLOCK_REST_Y,
              duration: 0.44,
              ease: 'bounce.out',
            })
            .to(
              entry.visual.material,
              {
                emissiveIntensity: 0.32,
                duration: 0.45,
                ease: 'power2.out',
              },
              0.22
            );
        });

        // Graceful showcase camera glide
        this.winOrbitActive = true;
        gsap.to(this.camRig, {
          orbitAngle: 0.42,
          duration: 1.8,
          ease: 'power2.inOut',
          overwrite: 'auto',
        });
      }
    });
  }

  /** Called by the Tray UI when the user begins dragging a piece toward the 3D console */
  public startExternalDrag(
    block: Block,
    pointerId: number,
    pointerType: string,
    clientX: number,
    clientY: number
  ) {
    if (!this.latestPayload || this.latestPayload.isCompleted || this.isShowcaseMode) return;

    const relCells = getRotatedShapeCells(block.shapeId, block.rotation);
    const { rows, cols } = getShapeDimensions(relCells);

    this.clearActiveDragMesh();
    this.activeDrag = {
      blockId: block.id,
      shapeId: block.shapeId,
      color: block.color,
      rotation: block.rotation,
      source: 'tray',
      pointerId,
      pointerType,
      startX: clientX,
      startY: clientY,
      hasMoved: false,
      grabOffsetCell: {
        row: Math.floor((rows - 1) / 2),
        col: Math.floor((cols - 1) / 2),
      },
      mesh: null,
      lastWorldPos: new THREE.Vector3(),
      smoothVelX: 0,
      smoothVelZ: 0,
      currentAnchor: null,
      overBoard: false,
    };
  }

  private rebuildActiveDragMesh() {
    if (!this.activeDrag) return;
    if (this.activeDrag.mesh) {
      this.consoleRig.remove(this.activeDrag.mesh.group);
      this.activeDrag.mesh.dispose();
      this.activeDrag.mesh = null;
    }
    const visual = createPolyominoMesh(
      this.activeDrag.shapeId,
      this.activeDrag.color,
      this.activeDrag.rotation
    );
    visual.material.emissiveIntensity = 0.52;
    visual.group.position.copy(this.activeDrag.lastWorldPos);
    visual.group.position.y = 1.18;
    this.consoleRig.add(visual.group);
    this.activeDrag.mesh = visual;

    // Re-clamp grabOffsetCell after mid-drag rotation
    const dims = getShapeDimensions(
      getRotatedShapeCells(this.activeDrag.shapeId, this.activeDrag.rotation)
    );
    this.activeDrag.grabOffsetCell = {
      row: Math.min(this.activeDrag.grabOffsetCell.row, Math.max(0, dims.rows - 1)),
      col: Math.min(this.activeDrag.grabOffsetCell.col, Math.max(0, dims.cols - 1)),
    };
  }

  private clearActiveDragMesh() {
    if (this.activeDrag?.mesh) {
      this.consoleRig.remove(this.activeDrag.mesh.group);
      this.activeDrag.mesh.dispose();
      this.activeDrag.mesh = null;
    }
  }

  private raycastPlane(clientX: number, clientY: number, plane: THREE.Plane): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, hit) ? hit : null;
  }

  private handleCanvasPointerDown = (e: PointerEvent) => {
    if (e.button === 2) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // Interactive Home Showcase: click any floating 3D hero block or board socket to trigger a live magnetic pulse!
    if (this.isShowcaseMode) {
      const heroHits = this.raycaster.intersectObjects(this.showcaseGroup.children, true);
      if (heroHits.length > 0) {
        const heroId = heroHits[0].object.userData.blockId as string | undefined;
        const heroItem = this.showcaseVisuals.find((v) => v.id === heroId);
        if (heroItem) {
          this.triggerShowcaseBlockSlam(heroItem);
          return;
        }
      }
      const boardHit = this.raycastPlane(e.clientX, e.clientY, BOARD_RAY_PLANE);
      if (boardHit && Math.abs(boardHit.x) <= 4.8 && Math.abs(boardHit.z) <= 4.8) {
        this.activeWaves.push({
          originX: boardHit.x,
          originZ: boardHit.z,
          color: new THREE.Color(0xc9dfea),
          elapsed: 0,
          speed: 14,
          maxRadius: 12,
          strength: 1.25,
        });
        this.callbacks.onShowcaseInteract?.('blue');
      }
      return;
    }

    if (!this.latestPayload || this.latestPayload.isCompleted) return;

    // 1. Check if pointer hit an already-placed 3D block
    const blockHits = this.raycaster.intersectObjects(this.blocksGroup.children, true);
    if (blockHits.length > 0) {
      const hitObj = blockHits[0].object;
      const blockId = hitObj.userData.blockId as string | undefined;
      if (blockId) {
        const block = this.latestPayload.blocks.find((b) => b.id === blockId);
        if (block && block.placedPosition) {
          const relRow = (hitObj.userData.relRow as number) ?? 0;
          const relCol = (hitObj.userData.relCol as number) ?? 0;
          const hitWorld = this.raycastPlane(e.clientX, e.clientY, DRAG_RAY_PLANE) ?? new THREE.Vector3();

          this.clearActiveDragMesh();
          this.activeDrag = {
            blockId: block.id,
            shapeId: block.shapeId,
            color: block.color,
            rotation: block.rotation,
            source: 'board',
            pointerId: e.pointerId,
            pointerType: e.pointerType,
            startX: e.clientX,
            startY: e.clientY,
            hasMoved: false,
            grabOffsetCell: { row: relRow, col: relCol },
            mesh: null,
            lastWorldPos: hitWorld.clone(),
            smoothVelX: 0,
            smoothVelZ: 0,
            currentAnchor: { ...block.placedPosition },
            overBoard: true,
          };
          return;
        }
      }
    }

    // 2. Otherwise check if pointer clicked a grid socket cell -> click/tap-to-place!
    const worldHit = this.raycastPlane(e.clientX, e.clientY, BOARD_RAY_PLANE);
    if (worldHit) {
      const col = Math.round(worldHit.x / CELL_STEP + 3.5);
      const row = Math.round(worldHit.z / CELL_STEP + 3.5);
      if (row >= 0 && row < 8 && col >= 0 && col < 8) {
        this.callbacks.onEmptyCellClick({ row, col });
      }
    }
  };

  private handleCanvasContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    if (this.isShowcaseMode || !this.latestPayload || this.latestPayload.isCompleted) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const blockHits = this.raycaster.intersectObjects(this.blocksGroup.children, true);
    if (blockHits.length > 0) {
      const blockId = blockHits[0].object.userData.blockId as string | undefined;
      if (blockId) {
        this.callbacks.onPlacedBlockRightClick(blockId);
      }
    }
  };

  private updateCursorTracking(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
    this.parallaxTarget.set(
      THREE.MathUtils.clamp(nx, -1, 1),
      THREE.MathUtils.clamp(ny, -1, 1)
    );

    const worldHit = this.raycastPlane(clientX, clientY, BOARD_RAY_PLANE);
    if (worldHit && Math.abs(worldHit.x) <= 5.4 && Math.abs(worldHit.z) <= 5.4) {
      this.cursorBoardPos.copy(worldHit);
      this.cursorOnBoard = true;
    } else {
      this.cursorOnBoard = false;
    }
  }

  private handleCanvasPointerMove = (e: PointerEvent) => {
    this.updateCursorTracking(e.clientX, e.clientY);

    if (this.activeDrag || this.isShowcaseMode || !this.latestPayload) {
      this.hoveredPlacedBlockId = null;
      return;
    }

    // Detect hover over placed 3D blocks for subtle tactile levitation
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const blockHits = this.raycaster.intersectObjects(this.blocksGroup.children, true);
    this.hoveredPlacedBlockId =
      blockHits.length > 0 ? ((blockHits[0].object.userData.blockId as string) ?? null) : null;

    if (this.cursorOnBoard) {
      const col = Math.round(this.cursorBoardPos.x / CELL_STEP + 3.5);
      const row = Math.round(this.cursorBoardPos.z / CELL_STEP + 3.5);
      if (row >= 0 && row < 8 && col >= 0 && col < 8) {
        if (!this.lastHoverCoord || this.lastHoverCoord.row !== row || this.lastHoverCoord.col !== col) {
          this.lastHoverCoord = { row, col };
          this.callbacks.onCellHover({ row, col });
          this.refreshHoverGhost();
        }
        return;
      }
    }

    if (this.lastHoverCoord !== null) {
      this.lastHoverCoord = null;
      this.callbacks.onCellHover(null);
      this.clearGhost();
    }
  };

  private handleCanvasPointerLeave = () => {
    this.parallaxTarget.set(0, 0);
    this.cursorOnBoard = false;
    this.hoveredPlacedBlockId = null;
    if (!this.activeDrag && this.lastHoverCoord !== null) {
      this.lastHoverCoord = null;
      this.callbacks.onCellHover(null);
      this.clearGhost();
    }
  };

  private handleWindowPointerMove = (e: PointerEvent) => {
    // Keep cursor tracking fluid on Home even while hovering over HUD elements
    if (!this.activeDrag) {
      this.updateCursorTracking(e.clientX, e.clientY);
      return;
    }
    if (e.pointerId !== this.activeDrag.pointerId) return;

    const dist = Math.hypot(e.clientX - this.activeDrag.startX, e.clientY - this.activeDrag.startY);
    if (!this.activeDrag.hasMoved && dist >= 7) {
      this.activeDrag.hasMoved = true;
      this.callbacks.onBoardDragStateChange(this.activeDrag.blockId, this.activeDrag.source);
      // Hide placed copy immediately when lifted from board
      if (this.activeDrag.source === 'board') {
        const placed = this.placedVisuals.get(this.activeDrag.blockId);
        if (placed) placed.visual.group.visible = false;
      }
      this.rebuildActiveDragMesh();
    }

    if (!this.activeDrag.hasMoved) return;

    // Touch lift: shift screen raycast slightly upward on touch devices so thumb doesn't block view
    const effectiveY = this.activeDrag.pointerType === 'touch' ? e.clientY - 56 : e.clientY;
    const hit = this.raycastPlane(e.clientX, effectiveY, DRAG_RAY_PLANE);
    if (!hit) return;

    const targetOriginX = THREE.MathUtils.clamp(
      hit.x - this.activeDrag.grabOffsetCell.col * CELL_STEP,
      -12,
      12
    );
    const targetOriginZ = THREE.MathUtils.clamp(
      hit.z - this.activeDrag.grabOffsetCell.row * CELL_STEP,
      -12,
      12
    );

    // Compute smooth velocity for realistic 3D floating tilt!
    const dx = targetOriginX - this.activeDrag.lastWorldPos.x;
    const dz = targetOriginZ - this.activeDrag.lastWorldPos.z;
    this.activeDrag.smoothVelX = THREE.MathUtils.lerp(this.activeDrag.smoothVelX, dx, 0.35);
    this.activeDrag.smoothVelZ = THREE.MathUtils.lerp(this.activeDrag.smoothVelZ, dz, 0.35);
    this.activeDrag.lastWorldPos.set(targetOriginX, 1.18, targetOriginZ);

    if (this.activeDrag.mesh) {
      this.activeDrag.mesh.group.position.set(targetOriginX, 1.18, targetOriginZ);
      this.activeDrag.mesh.group.rotation.z = THREE.MathUtils.clamp(
        -this.activeDrag.smoothVelX * 0.45,
        -0.3,
        0.3
      );
      this.activeDrag.mesh.group.rotation.x = THREE.MathUtils.clamp(
        this.activeDrag.smoothVelZ * 0.45,
        -0.3,
        0.3
      );
    }

    // Check if over board area and snap anchor
    const overBoard = Math.abs(hit.x) <= 5.1 && Math.abs(hit.z) <= 5.1;
    const anchorCol = Math.round(targetOriginX / CELL_STEP + 3.5);
    const anchorRow = Math.round(targetOriginZ / CELL_STEP + 3.5);

    this.activeDrag.overBoard = overBoard;
    this.activeDrag.currentAnchor = overBoard ? { row: anchorRow, col: anchorCol } : null;
    this.updateDragGhost();
  };

  private handleWindowPointerUp = (e: PointerEvent) => {
    if (!this.activeDrag || e.pointerId !== this.activeDrag.pointerId) return;

    const finished = this.activeDrag;
    this.clearActiveDragMesh();
    this.activeDrag = null;
    this.clearGhost();
    this.callbacks.onBoardDragStateChange(null, null);

    // Restore visibility in case placement is rejected
    if (finished.source === 'board') {
      const placed = this.placedVisuals.get(finished.blockId);
      if (placed) placed.visual.group.visible = true;
    }

    if (!finished.hasMoved) {
      if (finished.source === 'board') {
        this.callbacks.onPlacedBlockTap(finished.blockId);
      } else {
        this.callbacks.onTrayBlockTap(finished.blockId);
      }
      return;
    }

    this.callbacks.onBoardDragEnd(
      finished.blockId,
      finished.source,
      finished.currentAnchor,
      finished.overBoard
    );
  };

  private resolveSmartAnchor(block: Block, targetCell: GridCoordinate): GridCoordinate {
    if (!this.latestPayload) return targetCell;
    const relCells = getRotatedShapeCells(block.shapeId, block.rotation);
    const { rows, cols } = getShapeDimensions(relCells);

    const centered: GridCoordinate = {
      row: targetCell.row - Math.floor((rows - 1) / 2),
      col: targetCell.col - Math.floor((cols - 1) / 2),
    };

    if (
      validatePlacement(
        this.latestPayload.puzzle,
        this.latestPayload.blocks,
        block.id,
        centered,
        block.rotation
      ).valid
    ) {
      return centered;
    }

    let bestValid: GridCoordinate | null = null;
    let bestDist = Infinity;
    for (const c of relCells) {
      const candidate = { row: targetCell.row - c.row, col: targetCell.col - c.col };
      if (
        validatePlacement(
          this.latestPayload.puzzle,
          this.latestPayload.blocks,
          block.id,
          candidate,
          block.rotation
        ).valid
      ) {
        const cr = candidate.row + (rows - 1) / 2;
        const cc = candidate.col + (cols - 1) / 2;
        const d = Math.hypot(cr - targetCell.row, cc - targetCell.col);
        if (d < bestDist) {
          bestDist = d;
          bestValid = candidate;
        }
      }
    }
    return bestValid ?? centered;
  }

  private refreshHoverGhost() {
    if (!this.latestPayload || this.latestPayload.isCompleted || this.isShowcaseMode) {
      this.clearGhost();
      return;
    }
    if (!this.lastHoverCoord || !this.latestPayload.selectedBlockId) {
      this.clearGhost();
      return;
    }

    const block = this.latestPayload.blocks.find((b) => b.id === this.latestPayload?.selectedBlockId);
    if (!block || block.placedPosition !== null) {
      this.clearGhost();
      return;
    }

    const anchor = this.resolveSmartAnchor(block, this.lastHoverCoord);
    const check = validatePlacement(
      this.latestPayload.puzzle,
      this.latestPayload.blocks,
      block.id,
      anchor,
      block.rotation
    );
    this.setGhost(check.cells, check.invalidCells, block.color, check.valid);
  }

  private updateDragGhost() {
    if (!this.activeDrag || !this.latestPayload || !this.activeDrag.overBoard || !this.activeDrag.currentAnchor) {
      this.clearGhost();
      return;
    }
    const check = validatePlacement(
      this.latestPayload.puzzle,
      this.latestPayload.blocks,
      this.activeDrag.blockId,
      this.activeDrag.currentAnchor,
      this.activeDrag.rotation
    );
    this.setGhost(check.cells, check.invalidCells, this.activeDrag.color, check.valid);
  }

  private setGhost(
    cells: readonly GridCoordinate[],
    invalidCells: readonly GridCoordinate[],
    color: BlockColor,
    valid: boolean
  ) {
    const nextKey = `${color}:${valid}:${cells.map((c) => `${c.row},${c.col}`).join(';')}:${invalidCells.length}`;
    if (nextKey === this.ghostKey) return;
    this.clearGhost();
    this.ghostKey = nextKey;
    this.ghostVisual = createGhostMesh(cells, invalidCells, color, valid);
    this.consoleRig.add(this.ghostVisual.group);
  }

  private clearGhost() {
    if (this.ghostVisual) {
      this.consoleRig.remove(this.ghostVisual.group);
      this.ghostVisual.dispose();
      this.ghostVisual = null;
    }
    this.ghostKey = '';
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // 1. Update Camera & Cursor-Driven Tactile Board Tilt
    const allowMotion = !this.reducedMotion;
    const isActivelyDragging = Boolean(this.activeDrag?.hasMoved);

    const targetParallaxX = !isActivelyDragging && allowMotion ? this.parallaxTarget.x : 0;
    const targetParallaxY = !isActivelyDragging && allowMotion ? this.parallaxTarget.y : 0;
    this.parallaxCurrent.x = THREE.MathUtils.lerp(this.parallaxCurrent.x, targetParallaxX, dt * 5.0);
    this.parallaxCurrent.y = THREE.MathUtils.lerp(this.parallaxCurrent.y, targetParallaxY, dt * 5.0);

    if (this.isShowcaseMode && allowMotion) {
      // Smooth cursor-guided camera sway blended with calm ambient studio breathing
      const ambientAngle = Math.sin(elapsed * 0.28) * 0.24;
      const cursorAngle = this.parallaxCurrent.x * 0.34;
      const angle = ambientAngle + cursorAngle;
      const radius = Math.hypot(this.camRig.x, this.camRig.z);

      this.camera.position.set(
        Math.sin(angle) * radius,
        this.camRig.y - this.parallaxCurrent.y * 1.15 + Math.sin(elapsed * 0.55) * 0.22,
        Math.cos(angle) * radius
      );
      this.camera.lookAt(
        this.parallaxCurrent.x * 0.45,
        -0.25,
        this.parallaxCurrent.y * 0.35
      );

      // Rich magnetic board tilt following cursor directly on Home showcase!
      const targetTiltX = this.parallaxCurrent.y * 0.14;
      const targetTiltZ = -this.parallaxCurrent.x * 0.15;
      const targetTiltY = this.parallaxCurrent.x * 0.08;
      this.boardTilt.rotX = THREE.MathUtils.lerp(this.boardTilt.rotX, targetTiltX, dt * 5.5);
      this.boardTilt.rotY = THREE.MathUtils.lerp(this.boardTilt.rotY, targetTiltY, dt * 5.5);
      this.boardTilt.rotZ = THREE.MathUtils.lerp(this.boardTilt.rotZ, targetTiltZ, dt * 5.5);

      // Interactive Kinetic Floating Showcase Blocks (lift, tilt, glow & sparkle when cursor nears!)
      this.hoverSparkleCooldown = Math.max(0, this.hoverSparkleCooldown - dt);
      for (const item of this.showcaseVisuals) {
        const cx = item.basePos.x + item.centerOffset.x;
        const cz = item.basePos.z + item.centerOffset.z;
        const dist = this.cursorOnBoard
          ? Math.hypot(this.cursorBoardPos.x - cx, this.cursorBoardPos.z - cz)
          : 99;

        const targetHover = Math.exp(-(dist * dist) / 4.8);
        item.hoverEnergy = THREE.MathUtils.lerp(item.hoverEnergy, targetHover, dt * 8.0);

        const breathY = Math.sin(elapsed * 1.45 + item.phase) * 0.14;
        const liftY = item.hoverEnergy * 0.85;
        item.visual.group.position.y = item.basePos.y + breathY + liftY + item.slamOffset.y;

        // Magnetic tilt reacting to cursor angle around this piece
        const dx = this.cursorOnBoard ? THREE.MathUtils.clamp(this.cursorBoardPos.x - cx, -2.5, 2.5) : 0;
        const dz = this.cursorOnBoard ? THREE.MathUtils.clamp(this.cursorBoardPos.z - cz, -2.5, 2.5) : 0;
        const targetRotX = dz * 0.09 * item.hoverEnergy + Math.sin(elapsed * 0.8 + item.phase) * 0.04;
        const targetRotZ = -dx * 0.09 * item.hoverEnergy + Math.cos(elapsed * 0.7 + item.phase) * 0.04;
        const targetRotY = Math.sin(elapsed * 0.55 + item.phase) * 0.1 + item.hoverEnergy * 0.18;

        item.visual.group.rotation.x = THREE.MathUtils.lerp(item.visual.group.rotation.x, targetRotX, dt * 7);
        item.visual.group.rotation.y = THREE.MathUtils.lerp(item.visual.group.rotation.y, targetRotY, dt * 7);
        item.visual.group.rotation.z = THREE.MathUtils.lerp(item.visual.group.rotation.z, targetRotZ, dt * 7);

        if (!item.isSlamming && !gsap.isTweening(item.visual.material)) {
          item.visual.material.emissiveIntensity = 0.12 + item.hoverEnergy * 0.55;
        }

        // Emit subtle rising prism dust motes when cursor excites a floating block
        if (item.hoverEnergy > 0.58 && this.hoverSparkleCooldown <= 0) {
          this.hoverSparkleCooldown = 0.085;
          this.particles.emitHoverSparkle(
            cx,
            item.visual.group.position.y,
            cz,
            BLOCK_COLORS_3D[item.color].spark
          );
        }
      }
    } else {
      if (this.winOrbitActive && allowMotion) {
        this.camRig.orbitAngle += dt * 0.14;
      }

      const angle = this.camRig.orbitAngle;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const baseX = this.camRig.x * cosA + this.camRig.z * sinA;
      const baseZ = -this.camRig.x * sinA + this.camRig.z * cosA;

      this.camera.position.set(
        baseX + this.parallaxCurrent.x * 0.65,
        this.camRig.y + this.camRig.impulse - this.parallaxCurrent.y * 0.38,
        baseZ + this.camRig.impulse * 0.6
      );
      this.camera.lookAt(this.camRig.lookX, this.camRig.lookY, this.camRig.lookZ);

      // Subtle tactile board tilt in Gameplay (smoothly flattens while dragging for pixel precision!)
      const tiltScale = isActivelyDragging || this.currentCameraView === 'top' ? 0 : 1;
      const targetTiltX = this.parallaxCurrent.y * 0.055 * tiltScale;
      const targetTiltZ = -this.parallaxCurrent.x * 0.058 * tiltScale;
      this.boardTilt.rotX = THREE.MathUtils.lerp(this.boardTilt.rotX, targetTiltX, dt * 6);
      this.boardTilt.rotY = THREE.MathUtils.lerp(this.boardTilt.rotY, 0, dt * 6);
      this.boardTilt.rotZ = THREE.MathUtils.lerp(this.boardTilt.rotZ, targetTiltZ, dt * 6);

      // Tactile hover levitation for already-placed 3D blocks in gameplay
      if (this.latestPayload && !this.latestPayload.isCompleted) {
        for (const [blockId, entry] of this.placedVisuals.entries()) {
          if (gsap.isTweening(entry.visual.group.position)) continue;
          const isSelected = blockId === this.latestPayload.selectedBlockId;
          const isHovered = !isActivelyDragging && blockId === this.hoveredPlacedBlockId;
          const desiredY = isSelected
            ? BLOCK_REST_Y + 0.18
            : isHovered
              ? BLOCK_REST_Y + 0.12
              : BLOCK_REST_Y;
          entry.visual.group.position.y = THREE.MathUtils.lerp(
            entry.visual.group.position.y,
            desiredY,
            dt * 12
          );
          const desiredRotX = isHovered ? 0.035 : 0;
          entry.visual.group.rotation.x = THREE.MathUtils.lerp(
            entry.visual.group.rotation.x,
            desiredRotX,
            dt * 10
          );
        }
      }
    }

    // 2. Apply Combined Hardware Console Recoil + Cursor Magnetic Tilt
    this.consoleRig.position.set(this.consoleRecoil.x, this.consoleRecoil.y, 0);
    this.consoleRig.rotation.set(
      this.consoleRecoil.rotX + this.boardTilt.rotX,
      this.boardTilt.rotY,
      this.consoleRecoil.rotZ + this.boardTilt.rotZ
    );

    // 3. Advance Radial LED Wave Ripples
    for (let i = this.activeWaves.length - 1; i >= 0; i--) {
      const w = this.activeWaves[i];
      w.elapsed += dt;
      if (w.elapsed * w.speed > w.maxRadius + 2.5) {
        this.activeWaves.splice(i, 1);
      }
    }

    // 4. Advance Aurora Sweep during Win Celebration
    if (this.auroraSweepTime >= 0) {
      this.auroraSweepTime += dt;
      if (this.auroraSweepTime > 3.2) {
        this.auroraSweepTime = -1;
      }
    }

    // 5. Update 64 Socket LEDs (Target breathing, Color-Lock pulsing, Wave Ripples, Invalid Flash)
    const targetPulse = 0.85 + Math.sin(elapsed * 2.6) * 0.15;
    const lockPulse = 1.65 + Math.sin(elapsed * 4.2) * 0.55;
    const hintPulse = 0.5 + Math.sin(elapsed * 6.0) * 0.45;
    const tempColor = new THREE.Color();

    // Check which sockets are currently occupied (to dim pip underneath placed acrylic block cleanly)
    const occupiedSet = new Set<string>();
    if (this.latestPayload && !this.isShowcaseMode) {
      for (const b of this.latestPayload.blocks) {
        if (!b.placedPosition) continue;
        if (this.activeDrag?.hasMoved && b.id === this.activeDrag.blockId) continue;
        for (const c of getAbsoluteCells(b.shapeId, b.rotation, b.placedPosition)) {
          occupiedSet.add(`${c.row},${c.col}`);
        }
      }
    }

    for (const s of this.consoleVisual.sockets) {
      let waveIntensity = 0;
      tempColor.setHex(0xc9dfea);

      for (const w of this.activeWaves) {
        const dist = Math.hypot(s.worldX - w.originX, s.worldZ - w.originZ);
        const crestDist = Math.abs(dist - w.elapsed * w.speed);
        const env = Math.exp(-(crestDist * crestDist) / 1.15) * Math.max(0, 1 - w.elapsed / 1.0);
        if (env * w.strength > waveIntensity) {
          waveIntensity = env * w.strength;
          tempColor.copy(w.color);
        }
      }

      // Aurora diagonal sweep on Win Finale
      if (this.auroraSweepTime >= 0) {
        const diag = (s.row + s.col) * 0.65;
        const sweepPos = this.auroraSweepTime * 8.5 - 2;
        const aurora = Math.exp(-Math.pow(diag - sweepPos, 2) / 2.2) * 1.4;
        if (aurora > waveIntensity) {
          waveIntensity = aurora;
          tempColor.setHSL(((s.row + s.col) / 14 + elapsed * 0.35) % 1, 0.8, 0.65);
        }
      }

      if (s.invalidFlash > 0) {
        s.invalidFlash = Math.max(0, s.invalidFlash - dt * 2.4);
      }

      const isOccupied = occupiedSet.has(`${s.row},${s.col}`);

      // Kinetic Magnetic Socket Lift following cursor proximity!
      let targetLift = 0;
      let cursorGlow = 0;
      if (allowMotion) {
        const cursorDist = this.cursorOnBoard
          ? Math.hypot(s.worldX - this.cursorBoardPos.x, s.worldZ - this.cursorBoardPos.z)
          : 99;

        if (this.isShowcaseMode) {
          const magneticField = Math.exp(-(cursorDist * cursorDist) / 3.2);
          const ambientWave =
            Math.sin(elapsed * 1.9 + s.row * 0.55 + s.col * 0.45) * 0.045 + 0.045;
          targetLift = ambientWave + magneticField * 0.36;
          cursorGlow = magneticField;
        } else if (!isOccupied && !isActivelyDragging) {
          const hoverField = Math.exp(-(cursorDist * cursorDist) / 1.45);
          targetLift = hoverField * (s.isTarget ? 0.11 : 0.05);
          cursorGlow = hoverField * 0.45;
        }
      }

      // Add subtle physical lift bump when an LED wave ripple passes through the socket!
      if (allowMotion && waveIntensity > 0.08 && !isOccupied) {
        targetLift += Math.min(0.16, waveIntensity * 0.12);
      }

      s.liftOffset = THREE.MathUtils.lerp(s.liftOffset, targetLift, dt * 11);
      s.padMesh.position.y = 0.015 + s.liftOffset;
      s.pipMesh.position.y = 0.048 + s.liftOffset;
      s.lockRingMesh.position.y = 0.068 + s.liftOffset;
      s.hintFrameMesh.position.y = 0.075 + s.liftOffset;

      if (s.invalidFlash > 0.01) {
        s.padMaterial.color.setHex(0x4c1715);
        s.padMaterial.emissive.setHex(0xff4f31);
        s.padMaterial.emissiveIntensity = s.invalidFlash * 1.65;
      } else if (waveIntensity > 0.04) {
        s.padMaterial.color.setHex(s.isTarget ? 0x104460 : 0x093249);
        s.padMaterial.emissive.copy(tempColor);
        s.padMaterial.emissiveIntensity = waveIntensity * 1.15;
      } else if (this.isShowcaseMode && cursorGlow > 0.05) {
        s.padMaterial.color.setHex(0x134a68);
        s.padMaterial.emissive.setHex(0xc9dfea);
        s.padMaterial.emissiveIntensity = cursorGlow * 0.82;
      } else if (s.isTarget) {
        s.padMaterial.color.setHex(0x0f405a);
        s.padMaterial.emissive.setHex(
          s.requiredColor ? BLOCK_COLORS_3D[s.requiredColor].emissive : 0xc9dfea
        );
        s.padMaterial.emissiveIntensity =
          (s.requiredColor ? 0.28 : 0.16 * targetPulse) + cursorGlow * 0.35;
      } else {
        s.padMaterial.color.setHex(0x062333);
        s.padMaterial.emissive.setHex(0xc9dfea);
        s.padMaterial.emissiveIntensity = cursorGlow * 0.18;
      }

      // Center LED lens pip
      if (s.isTarget && !isOccupied && !this.isShowcaseMode) {
        s.pipMesh.visible = true;
        if (s.requiredColor) {
          const pal = BLOCK_COLORS_3D[s.requiredColor];
          s.pipMaterial.color.setHex(pal.spark);
          s.pipMaterial.emissive.setHex(pal.emissive);
          s.pipMaterial.emissiveIntensity = lockPulse;
        } else {
          s.pipMaterial.color.setHex(0xebf6fb);
          s.pipMaterial.emissive.setHex(0xc9dfea);
          s.pipMaterial.emissiveIntensity = 1.25 * targetPulse + waveIntensity * 0.8 + cursorGlow * 0.5;
        }
      } else if (this.isShowcaseMode) {
        // Kinetic LED pip glow: breathing ocean matrix + Ice-Blue magnetic cursor spotlight!
        const patternGlow = Math.sin(elapsed * 1.6 + s.row * 0.55 + s.col * 0.45) * 0.5 + 0.5;
        s.pipMesh.visible = true;
        s.pipMaterial.color.setHex(cursorGlow > 0.35 ? 0xf2f9fc : 0xc9dfea);
        s.pipMaterial.emissive.setHex(cursorGlow > 0.35 ? 0xf2f9fc : 0xc9dfea);
        s.pipMaterial.emissiveIntensity =
          (patternGlow > 0.65 ? (patternGlow - 0.65) * 2.4 : 0.12) + cursorGlow * 1.85;
      } else {
        s.pipMesh.visible = !isOccupied;
        s.pipMaterial.color.setHex(0x0d384f);
        s.pipMaterial.emissive.setHex(0x000000);
        s.pipMaterial.emissiveIntensity = 0;
      }

      // Color-Lock LED beacon ring
      if (s.requiredColor && !this.isShowcaseMode) {
        s.lockRingMesh.visible = !isOccupied;
        s.lockRingMaterial.emissiveIntensity = lockPulse + (s.invalidFlash > 0 ? 1.5 : 0);
        s.lockRingMesh.scale.setScalar(1 + Math.sin(elapsed * 4.2) * 0.06);
      } else {
        s.lockRingMesh.visible = false;
      }

      // Vermillion (#FF4F31) Smart Hint Reticle pulsing cleanly
      if (s.hintFrameMesh.visible) {
        s.hintFrameMaterial.opacity = 0.62 + hintPulse * 0.38;
        s.hintFrameMesh.scale.setScalar(0.95 + hintPulse * 0.08);
      }
    }

    // 6. Animate Underwater God-Rays, Caustics, Rising Bubbles & Top-Right Sun Shimmer
    this.underwater.update(elapsed, dt, this.reducedMotion);
    if (!this.reducedMotion) {
      this.sunLight.intensity = 1.52 + Math.sin(elapsed * 0.85) * 0.12;
      this.causticFillLight.intensity = 23 + Math.sin(elapsed * 1.3 + 0.7) * 4.5;
    }

    // 7. Update GPU Particles & Shockwave Rings
    this.particles.update(dt);

    // 8. Render via Selective Bloom Composer
    this.composer.render();
  };

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    canvas.removeEventListener('pointermove', this.handleCanvasPointerMove);
    canvas.removeEventListener('pointerleave', this.handleCanvasPointerLeave);
    canvas.removeEventListener('contextmenu', this.handleCanvasContextMenu);
    window.removeEventListener('pointermove', this.handleWindowPointerMove);
    window.removeEventListener('pointerup', this.handleWindowPointerUp);
    window.removeEventListener('pointercancel', this.handleWindowPointerUp);

    gsap.killTweensOf(this.camRig);
    gsap.killTweensOf(this.consoleRecoil);

    this.clearActiveDragMesh();
    this.clearGhost();
    for (const entry of this.placedVisuals.values()) {
      entry.visual.dispose();
    }
    this.placedVisuals.clear();
    for (const item of this.showcaseVisuals) {
      item.visual.dispose();
    }
    this.showcaseVisuals = [];

    this.underwater.dispose();
    this.particles.dispose();
    this.consoleVisual.dispose();
    this.envTexture.dispose();
    this.composer.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
