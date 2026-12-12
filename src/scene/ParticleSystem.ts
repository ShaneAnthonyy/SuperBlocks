import * as THREE from 'three';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
  color: THREE.Color;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
}

const MAX_PARTICLES = 200;

/**
 * Single-draw-call GPU InstancedMesh prism burst + expanding 3D LED shockwave rings.
 * Keeps spectacular placement effects locked at 60fps on desktop and mobile.
 */
export class ParticleSystem {
  public readonly group = new THREE.Group();

  private readonly instanced: THREE.InstancedMesh;
  private readonly geometry: THREE.OctahedronGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly particles: Particle[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly ringGeo: THREE.TorusGeometry;
  private readonly rings: ShockwaveRing[] = [];
  private cursor = 0;

  constructor() {
    this.geometry = new THREE.OctahedronGeometry(0.085, 0);
    // toneMapped: false lets bright prism sparks catch the selective UnrealBloomPass
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });

    this.instanced = new THREE.InstancedMesh(this.geometry, this.material, MAX_PARTICLES);
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanced.frustumCulled = false;

    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        baseScale: 1,
        color: white.clone(),
      });
      this.instanced.setMatrixAt(i, zeroMatrix);
      this.instanced.setColorAt(i, white);
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }

    this.ringGeo = new THREE.TorusGeometry(0.45, 0.045, 10, 32);
    this.ringGeo.rotateX(Math.PI / 2);

    this.group.add(this.instanced);
  }

  private spawnOne(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    scale: number,
    maxLife: number
  ) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;

    p.active = true;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    p.rotVel.set(
      (Math.random() - 0.5) * 11,
      (Math.random() - 0.5) * 11,
      (Math.random() - 0.5) * 11
    );
    p.life = 0;
    p.maxLife = maxLife;
    p.baseScale = scale;
    // Boost color luminance slightly above 1.0 so particles catch bloom cleanly
    p.color.setHex(colorHex).multiplyScalar(1.45);
  }

  /** Delicate rising micro-prism motes when cursor excites a floating 3D showcase block */
  public emitHoverSparkle(x: number, y: number, z: number, colorHex: number) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.25 + Math.random() * 0.55;
    this.spawnOne(
      x + (Math.random() - 0.5) * 1.4,
      y + (Math.random() - 0.5) * 0.25,
      z + (Math.random() - 0.5) * 1.4,
      Math.cos(angle) * speed,
      1.6 + Math.random() * 1.4,
      Math.sin(angle) * speed,
      colorHex,
      0.42 + Math.random() * 0.35,
      0.55 + Math.random() * 0.35
    );
  }

  /** Burst of luminous prism sparks radiating from newly placed block cells */
  public emitPlacementBurst(
    worldCells: readonly { x: number; z: number }[],
    colorHex: number,
    sparkHex: number,
    flowStreak = 1
  ) {
    if (worldCells.length === 0) return;

    let avgX = 0;
    let avgZ = 0;
    for (const c of worldCells) {
      avgX += c.x;
      avgZ += c.z;
    }
    avgX /= worldCells.length;
    avgZ /= worldCells.length;

    const perCell = Math.min(10, 5 + Math.floor(flowStreak * 0.8));

    for (const c of worldCells) {
      for (let i = 0; i < perCell; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.6 + Math.random() * (2.6 + flowStreak * 0.25);
        const vy = 2.4 + Math.random() * 3.2;
        const useSpark = i % 2 === 0;

        this.spawnOne(
          c.x + (Math.random() - 0.5) * 0.65,
          0.18 + Math.random() * 0.16,
          c.z + (Math.random() - 0.5) * 0.65,
          Math.cos(angle) * speed,
          vy,
          Math.sin(angle) * speed,
          useSpark ? sparkHex : colorHex,
          0.75 + Math.random() * 0.75,
          0.45 + Math.random() * 0.35
        );
      }
    }

    // Subtle magnetic shockwave ring expanding from block centroid
    this.spawnShockwaveRing(avgX, 0.09, avgZ, sparkHex, 2.2 + Math.min(1.6, flowStreak * 0.25), 0.42);
  }

  /** Extra crystalline nova + expanding halo when matching a Color-Lock LED Node */
  public emitColorLockNova(x: number, z: number, colorHex: number, sparkHex: number) {
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const speed = 1.4 + Math.random() * 2.2;
      this.spawnOne(
        x,
        0.22,
        z,
        Math.cos(angle) * speed,
        3.8 + Math.random() * 2.6,
        Math.sin(angle) * speed,
        i % 3 === 0 ? 0xeef1f6 : sparkHex,
        1.0 + Math.random() * 0.6,
        0.6 + Math.random() * 0.3
      );
    }
    this.spawnShockwaveRing(x, 0.11, z, colorHex, 3.6, 0.55);
  }

  /** Celebratory fountain across the completed 8x8 console */
  public emitWinCelebration(colorsHex: readonly number[]) {
    const palette = colorsHex.length > 0 ? colorsHex : [0x8fb4e3, 0xeef1f6];
    for (let i = 0; i < 64; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 3.6;
      const speed = 1.2 + Math.random() * 3.2;
      const col = palette[i % palette.length];
      this.spawnOne(
        Math.cos(angle) * radius,
        0.45,
        Math.sin(angle) * radius,
        Math.cos(angle) * speed,
        4.2 + Math.random() * 4.5,
        Math.sin(angle) * speed,
        col,
        0.9 + Math.random() * 0.8,
        0.85 + Math.random() * 0.55
      );
    }
    this.spawnShockwaveRing(0, 0.12, 0, 0x8fb4e3, 9.5, 0.85);
  }

  private spawnShockwaveRing(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    maxScale: number,
    duration: number
  ) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(1.5),
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(0.35, 1, 0.35);
    this.group.add(mesh);

    this.rings.push({
      mesh,
      material: mat,
      age: 0,
      duration,
      maxScale,
    });
  }

  public update(dt: number) {
    const safeDt = Math.min(dt, 0.05);
    let anyParticleChanged = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      anyParticleChanged = true;
      p.life += safeDt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      // Crisp physics: gentle upward burst + gravity + air drag
      p.vel.y -= 9.8 * safeDt;
      p.vel.multiplyScalar(1 - safeDt * 1.4);
      p.pos.addScaledVector(p.vel, safeDt);
      if (p.pos.y < 0.06) {
        p.pos.y = 0.06;
        p.vel.y *= -0.35;
      }

      p.rot.x += p.rotVel.x * safeDt;
      p.rot.y += p.rotVel.y * safeDt;
      p.rot.z += p.rotVel.z * safeDt;

      const t = p.life / p.maxLife;
      const scale = p.baseScale * (1 - t * t);

      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.setScalar(Math.max(0.001, scale));
      this.dummy.updateMatrix();

      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.instanced.setColorAt(i, p.color);
    }

    if (anyParticleChanged) {
      this.instanced.instanceMatrix.needsUpdate = true;
      if (this.instanced.instanceColor) {
        this.instanced.instanceColor.needsUpdate = true;
      }
    }

    // Update expanding 3D LED shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += safeDt;
      if (r.age >= r.duration) {
        this.group.remove(r.mesh);
        r.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const progress = r.age / r.duration;
      const eased = 1 - Math.pow(1 - progress, 3);
      const s = 0.35 + eased * (r.maxScale - 0.35);
      r.mesh.scale.set(s, 1, s);
      r.material.opacity = (1 - progress) * 0.85;
    }
  }

  public dispose() {
    for (const r of this.rings) {
      this.group.remove(r.mesh);
      r.material.dispose();
    }
    this.rings.length = 0;
    this.geometry.dispose();
    this.material.dispose();
    this.ringGeo.dispose();
  }
}
