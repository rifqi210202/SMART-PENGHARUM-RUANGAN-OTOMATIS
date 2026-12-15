import * as THREE from 'three';
import { createMistPuffTexture } from './textures';

interface MistParticle {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  baseSize: number;
  growRate: number;
  swirlPhase: number;
}

const MAX_PARTICLES = 140;
const _worldPos = new THREE.Vector3();
const _worldDir = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();
const _tintColor = new THREE.Color();

export class MistVaporSystem {
  public readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly texture: THREE.CanvasTexture;
  private readonly particles: MistParticle[] = [];
  private readonly positions: Float32Array;
  private readonly sizes: Float32Array;
  private readonly alphas: Float32Array;
  private readonly colors: Float32Array;
  private cursor = 0;
  private activeCount = 0;

  constructor() {
    this.texture = createMistPuffTexture();
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.sizes = new Float32Array(MAX_PARTICLES);
    this.alphas = new Float32Array(MAX_PARTICLES);
    this.colors = new Float32Array(MAX_PARTICLES * 3);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        age: 0,
        life: 1,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        baseSize: 0.15,
        growRate: 0.8,
        swirlPhase: 0,
      });
      this.positions[i * 3 + 1] = -10;
      this.alphas[i] = 0;
      this.sizes[i] = 0;
      this.colors[i * 3] = 0.96;
      this.colors[i * 3 + 1] = 0.99;
      this.colors[i * 3 + 2] = 1.0;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.texture },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        varying float vAlpha;
        varying vec3 vColor;
        uniform float uPixelRatio;

        void main() {
          vAlpha = aAlpha;
          vColor = aColor;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = aSize * uPixelRatio * (320.0 / max(0.35, -mvPosition.z));
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying float vAlpha;
        varying vec3 vColor;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float alpha = tex.a * vAlpha;
          if (alpha <= 0.004) discard;
          gl_FragColor = vec4(vColor * tex.rgb, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'Volumetric_Mist_Plume';
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }

  public setPixelRatio(pr: number): void {
    this.material.uniforms.uPixelRatio.value = pr;
  }

  public hasActiveParticles(): boolean {
    return this.activeCount > 0;
  }

  /**
   * Emits a pressurized fine aerosol vapor puff from the given anchor object.
   */
  public emitBurst(
    originAnchor: THREE.Object3D,
    count: number,
    tintHex: string,
    intensityScale = 1,
  ): void {
    originAnchor.updateWorldMatrix(true, false);
    originAnchor.getWorldPosition(_worldPos);
    originAnchor.getWorldQuaternion(_worldQuat);

    // Spray jets forward (+Z) and slightly upward (+Y ~18 deg) in anchor space
    _worldDir.set(0, 0.34, 0.94).applyQuaternion(_worldQuat).normalize();
    _tintColor.set(tintHex);

    for (let k = 0; k < count; k++) {
      const idx = this.cursor;
      const p = this.particles[idx];
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;

      if (!p.active) {
        this.activeCount++;
      }

      const spreadCone = (0.16 + Math.random() * 0.28) * intensityScale;
      const speed = (1.35 + Math.random() * 1.65) * intensityScale;
      const rx = (Math.random() - 0.5) * spreadCone;
      const ry = (Math.random() - 0.28) * spreadCone;
      const rz = (Math.random() - 0.5) * spreadCone * 0.55;

      p.active = true;
      p.age = 0;
      p.life = 1.55 + Math.random() * 1.55;
      p.x = _worldPos.x + (Math.random() - 0.5) * 0.022;
      p.y = _worldPos.y + (Math.random() - 0.5) * 0.022;
      p.z = _worldPos.z + 0.02 + Math.random() * 0.04;

      p.vx = (_worldDir.x + rx) * speed;
      p.vy = (_worldDir.y + ry) * speed;
      p.vz = (_worldDir.z + rz) * speed;

      p.baseSize = 0.22 + Math.random() * 0.18;
      p.growRate = 1.15 + Math.random() * 0.85;
      p.swirlPhase = Math.random() * Math.PI * 2;

      const idx3 = idx * 3;
      this.positions[idx3] = p.x;
      this.positions[idx3 + 1] = p.y;
      this.positions[idx3 + 2] = p.z;
      this.sizes[idx] = p.baseSize;
      this.alphas[idx] = 0.55;

      const shade = 0.96 + Math.random() * 0.04;
      this.colors[idx3] = Math.min(1, _tintColor.r * shade);
      this.colors[idx3 + 1] = Math.min(1, _tintColor.g * shade);
      this.colors[idx3 + 2] = Math.min(1, _tintColor.b * shade);
    }
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.08);
    let alive = 0;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.age += safeDt;
      if (p.age >= p.life) {
        p.active = false;
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }

      alive++;
      const t = p.age / p.life;

      // Rapid aerodynamic drag decelerates the jet into floating soft mist
      const drag = Math.exp(-2.45 * safeDt);
      p.vx *= drag;
      p.vy *= drag;
      p.vz *= drag;

      // Gentle upward buoyancy + turbulent curl drift
      const curl = Math.sin(p.age * 3.2 + p.swirlPhase) * 0.16;
      p.vx += curl * safeDt;
      p.vy += (0.28 - t * 0.08) * safeDt;
      p.vz += Math.cos(p.age * 2.7 + p.swirlPhase) * 0.09 * safeDt;

      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;

      const i3 = i * 3;
      this.positions[i3] = p.x;
      this.positions[i3 + 1] = p.y;
      this.positions[i3 + 2] = p.z;

      // Cloud expands continuously as it diffuses into room air
      this.sizes[i] = p.baseSize + Math.pow(t, 0.68) * p.growRate;

      // Fast jet fade-in, silky long dissipation fade-out
      const fadeIn = Math.min(1, t / 0.06);
      const fadeOut = Math.pow(1 - t, 1.45);
      this.alphas[i] = fadeIn * fadeOut * 0.78;
    }

    this.activeCount = alive;
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
