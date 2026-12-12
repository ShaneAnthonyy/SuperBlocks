import * as THREE from 'three';

interface BubbleParticle {
  x: number;
  y: number;
  z: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  scale: number;
}

const BUBBLE_COUNT = 40;

/**
 * Minimal, Serene 3D Deep-Underwater Atmosphere:
 * 1) Velvety Midnight Ink (#082E43) depth gradient dome with a soft sunlit Ice-Blue (#C9DFEA) bloom top-right
 * 2) Subtle diagonal sunlit seabed wash + whisper-soft, large-scale underwater light ripples (no busy grid)
 * 3) Three silky volumetric Ice-Blue god-rays slanting gently from top-right
 * 4) Delicate Fresnel glass-rim rising micro-bubbles around the outer water column
 */
export class UnderwaterEnvironment {
  public readonly group = new THREE.Group();

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly causticUniforms: { uTime: { value: number } };
  private readonly rayUniforms: { uTime: { value: number } };
  private readonly backdropUniforms: { uTime: { value: number } };
  private readonly bubblesMesh: THREE.InstancedMesh;
  private readonly bubbles: BubbleParticle[] = [];
  private readonly dummy = new THREE.Object3D();

  constructor() {
    this.causticUniforms = { uTime: { value: 0 } };
    this.rayUniforms = { uTime: { value: 0 } };
    this.backdropUniforms = { uTime: { value: 0 } };

    this.buildDepthBackdrop();
    this.buildCausticsSeabed();
    this.buildTopRightGodRays();
    this.bubblesMesh = this.buildRisingBubbles();
  }

  /** Oceanic depth sphere: velvety Midnight Ink abyss bottom-left -> serene Ice-Blue surface bloom top-right */
  private buildDepthBackdrop() {
    const geo = new THREE.SphereGeometry(58, 36, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: this.backdropUniforms.uTime,
        uAbyss: { value: new THREE.Color(0x031622) },
        uMidnightInk: { value: new THREE.Color(0x082e43) },
        uOceanMid: { value: new THREE.Color(0x114864) },
        uIceBlue: { value: new THREE.Color(0xc9dfea) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uAbyss;
        uniform vec3 uMidnightInk;
        uniform vec3 uOceanMid;
        uniform vec3 uIceBlue;
        varying vec3 vWorldPos;

        void main() {
          vec3 dir = normalize(vWorldPos);

          float h = clamp(dir.y * 0.62 + 0.36, 0.0, 1.0);
          vec3 col = mix(uAbyss, uMidnightInk, smoothstep(0.0, 0.56, h));
          col = mix(col, uOceanMid, smoothstep(0.46, 0.96, h));

          // Soft sunlit surface glow strictly from Top-Right (+X, +Y, -Z)
          vec3 sunDir = normalize(vec3(0.68, 0.60, -0.42));
          float sunAlign = max(dot(dir, sunDir), 0.0);

          float slowBreathe = 0.94 + 0.06 * sin(uTime * 0.45 + dir.x * 3.0);
          float scatter = pow(sunAlign, 2.6) * 0.46 * slowBreathe;
          float hotspot = pow(sunAlign, 8.5) * 0.48;

          col = mix(col, uIceBlue, clamp(scatter * 0.55 + hotspot * 0.68, 0.0, 0.80));

          // Deep abyssal shadow in the bottom-left for serene underwater depth
          float bottomLeft = smoothstep(0.08, -0.78, dir.x) * smoothstep(0.32, -0.48, dir.y);
          col = mix(col, uAbyss, bottomLeft * 0.70);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const dome = new THREE.Mesh(geo, mat);
    this.group.add(dome);
    this.disposables.push(geo, mat);
  }

  /** Minimalist deep-sea floor with a silky top-right sunlit wash and whisper-soft underwater light drift */
  private buildCausticsSeabed() {
    // 1. Deep velvety Midnight Ink shadow-receiving floor
    const baseGeo = new THREE.CircleGeometry(40, 64);
    baseGeo.rotateX(-Math.PI / 2);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x051f2f,
      roughness: 0.94,
      metalness: 0.08,
    });
    const baseFloor = new THREE.Mesh(baseGeo, baseMat);
    baseFloor.position.y = -0.89;
    baseFloor.receiveShadow = true;
    this.group.add(baseFloor);
    this.disposables.push(baseGeo, baseMat);

    // 2. Serene Top-Right Underwater Light Pool + Whisper-Soft Large-Scale Caustic Glow (zero busy wireframe)
    const causticGeo = new THREE.CircleGeometry(38, 64);
    causticGeo.rotateX(-Math.PI / 2);
    const causticMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.causticUniforms.uTime,
        uIceBlue: { value: new THREE.Color(0xc9dfea) },
        uDeepAqua: { value: new THREE.Color(0x1f6280) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vWorldXZ;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uIceBlue;
        uniform vec3 uDeepAqua;
        varying vec2 vWorldXZ;

        // Smooth, painterly underwater light caustics using gentle overlapping wave interference
        float softWaterLight(vec2 p, float t) {
          vec2 q = p * 0.24;
          float w1 = sin(q.x * 1.45 - q.y * 0.95 + t * 0.36);
          float w2 = sin(q.x * 0.85 + q.y * 1.35 - t * 0.28 + 1.7);
          float w3 = cos((q.x - q.y) * 1.10 + t * 0.22 + sin(q.y * 0.7 - t * 0.19));
          float combined = (w1 + w2 + w3) / 3.0;
          // Soft luminous swells rather than harsh lines
          return smoothstep(-0.15, 0.92, combined);
        }

        void main() {
          // Gentle underwater current drifting diagonally from top-right (+x, -z) to bottom-left (-x, +z)
          vec2 drift = vec2(-uTime * 0.22, uTime * 0.16);
          float swellA = softWaterLight(vWorldXZ + drift, uTime);
          float swellB = softWaterLight(vWorldXZ * 1.32 - drift * 0.55 + vec2(3.4, -2.1), uTime * 0.85);
          float silkCaustic = pow(clamp(swellA * 0.62 + swellB * 0.38, 0.0, 1.0), 1.85);

          // Strong directional mask: sunlit top-right (+x, -z), quiet abyssal bottom-left (-x, +z)
          float topRightGrad = smoothstep(-8.5, 11.5, vWorldXZ.x * 0.78 - vWorldXZ.y * 0.72);
          float radialFade = smoothstep(30.0, 5.5, length(vWorldXZ));

          // Broad, calm sunlit pool falling diagonally from upper-right
          vec2 poolCenter = vec2(7.8, -6.4);
          float sunPool = exp(-pow(length(vWorldXZ - poolCenter), 2.0) / 145.0) * 0.22;

          // Two very wide, feathered diagonal sunbeam washes across the seabed
          float beamAxis = vWorldXZ.x * 0.58 + vWorldXZ.y * 0.81;
          float wideBeams = pow(0.5 + 0.5 * sin(beamAxis * 0.52 - uTime * 0.18), 2.2) * topRightGrad * 0.085;

          // Subtle concentric ambient lift right beneath the floating console
          float consoleHalo = exp(-pow(length(vWorldXZ), 2.0) / 52.0) * 0.055;

          float causticAlpha = silkCaustic * topRightGrad * radialFade * 0.13;
          float totalAlpha = clamp(causticAlpha + (sunPool + wideBeams) * radialFade + consoleHalo, 0.0, 0.28);

          vec3 col = mix(uDeepAqua, uIceBlue, clamp(0.26 + silkCaustic * 0.45 + sunPool * 1.4, 0.0, 0.92));
          gl_FragColor = vec4(col, totalAlpha);
        }
      `,
    });

    const causticFloor = new THREE.Mesh(causticGeo, causticMat);
    causticFloor.position.y = -0.86;
    this.group.add(causticFloor);
    this.disposables.push(causticGeo, causticMat);

    // 3. Minimalist Ice-Blue architectural halo ring around the submerged hardware unit
    const ringGeo = new THREE.RingGeometry(7.36, 7.405, 72);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc9dfea,
      transparent: true,
      opacity: 0.12,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(0, -0.84, -0.15);
    this.group.add(ring);
    this.disposables.push(ringGeo, ringMat);
  }

  /** Three silky, feathered volumetric Ice-Blue sunlit shafts streaming softly from Top-Right */
  private buildTopRightGodRays() {
    const rayGeo = new THREE.PlaneGeometry(1, 1);
    const rayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.rayUniforms.uTime,
        uColor: { value: new THREE.Color(0xc9dfea) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying float vWorldY;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldY = wp.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vWorldY;

        void main() {
          // Pure Gaussian soft beam profile + smooth quad-edge & seabed soft-depth fade (zero intersection seam)
          float edgeX = smoothstep(0.0, 0.36, vUv.x) * smoothstep(1.0, 0.64, vUv.x);
          float beamProfile = exp(-pow((vUv.x - 0.5) * 2.8, 2.0)) * edgeX;
          float gentleSwell = 0.82 + 0.18 * sin(vUv.x * 5.0 + uTime * 0.28 + vUv.y * 0.9);

          // Luminous near the upper-right surface, velvety fade well before touching the seabed (y = -0.89)
          float fadeY = smoothstep(0.0, 0.65, vUv.y) * smoothstep(1.0, 0.76, vUv.y);
          float floorSoftFade = smoothstep(-0.85, 2.2, vWorldY);
          float alpha = beamProfile * fadeY * floorSoftFade * gentleSwell * 0.16;

          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    this.disposables.push(rayGeo, rayMat);

    const beamConfigs: Array<{
      pos: [number, number, number];
      scale: [number, number];
      rotX: number;
      rotY: number;
      rotZ: number;
    }> = [
      // Broad serene primary sunbeam from top-right
      { pos: [7.6, 4.8, -7.2], scale: [6.4, 24], rotX: -0.36, rotY: -0.24, rotZ: 0.58 },
      // Secondary softer shaft higher up-right
      { pos: [11.2, 5.2, -3.6], scale: [5.0, 22], rotX: -0.40, rotY: -0.34, rotZ: 0.64 },
      // Wide atmospheric light veil grazing behind the top-right corner of the console
      { pos: [4.2, 5.4, -10.2], scale: [7.2, 25], rotX: -0.32, rotY: -0.16, rotZ: 0.52 },
    ];

    for (const cfg of beamConfigs) {
      const beam = new THREE.Mesh(rayGeo, rayMat);
      beam.position.set(...cfg.pos);
      beam.scale.set(cfg.scale[0], cfg.scale[1], 1);
      beam.rotation.set(cfg.rotX, cfg.rotY, cfg.rotZ);
      this.group.add(beam);
    }
  }

  /** Delicate Fresnel glass-rim rising micro-bubbles along the outer water column (1 draw call) */
  private buildRisingBubbles(): THREE.InstancedMesh {
    const geo = new THREE.SphereGeometry(0.09, 14, 12);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0xc9dfea) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 2.6);
          vec3 lightDir = normalize(vec3(0.65, 0.72, 0.28));
          float glint = pow(max(dot(normalize(vNormalView), lightDir), 0.0), 16.0);
          float alpha = clamp(rim * 0.46 + glint * 0.65 + 0.03, 0.0, 0.62);
          gl_FragColor = vec4(uColor * (0.92 + glint * 0.45), alpha);
        }
      `,
    });
    this.disposables.push(geo, mat);

    const mesh = new THREE.InstancedMesh(geo, mat, BUBBLE_COUNT);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;

    for (let i = 0; i < BUBBLE_COUNT; i++) {
      // Keep bubbles gracefully around the outer water column so the 8×8 board stays completely crisp
      const angle = Math.random() * Math.PI * 2;
      const radius = 7.4 + Math.random() * 10.5;
      const x = Math.cos(angle) * radius + 1.2;
      const z = Math.sin(angle) * radius - 1.0;

      this.bubbles.push({
        x,
        y: -1.6 + Math.random() * 14.5,
        z,
        speedY: 0.16 + Math.random() * 0.34,
        swayAmp: 0.14 + Math.random() * 0.24,
        swayFreq: 0.42 + Math.random() * 0.62,
        phase: Math.random() * Math.PI * 2,
        scale: 0.26 + Math.random() * 0.68,
      });
    }

    this.group.add(mesh);
    return mesh;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean) {
    const t = reducedMotion ? elapsed * 0.15 : elapsed;
    this.causticUniforms.uTime.value = t;
    this.rayUniforms.uTime.value = t;
    this.backdropUniforms.uTime.value = t;

    const safeDt = Math.min(dt, 0.05) * (reducedMotion ? 0.2 : 1);

    for (let i = 0; i < BUBBLE_COUNT; i++) {
      const b = this.bubbles[i];
      b.y += b.speedY * safeDt;
      if (b.y > 13.5) {
        b.y = -1.6;
      }

      const swayX = Math.sin(t * b.swayFreq + b.phase) * b.swayAmp;
      const swayZ = Math.cos(t * b.swayFreq * 0.8 + b.phase) * b.swayAmp * 0.7;

      const edgeFade =
        Math.min(1, Math.max(0, (b.y + 1.6) / 2.2)) *
        Math.min(1, Math.max(0, (13.5 - b.y) / 2.5));

      this.dummy.position.set(b.x + swayX, b.y, b.z + swayZ);
      this.dummy.scale.setScalar(Math.max(0.001, b.scale * edgeFade));
      this.dummy.updateMatrix();
      this.bubblesMesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.bubblesMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
