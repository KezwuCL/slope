import * as THREE from 'three';
import { seededRandom } from './generator.js';

const MAX_STARS = 260;
const TRAIL = 15;
const BURST = 44;

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.24, '#ffffff90');
  gradient.addColorStop(0.58, '#ffffff22');
  gradient.addColorStop(1, '#ffffff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function points(count, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)
    .setUsage(THREE.DynamicDrawUsage));
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  return object;
}

export class Effects {
  constructor(scene) {
    const texture = glowTexture();
    const sprite = (color, opacity) => new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture, color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    this.horizon = sprite(0x227cd9, 0.49);
    this.horizon.scale.set(170, 42, 1);
    this.core = sprite(0x66ffcb, 0.62);
    this.core.scale.setScalar(4);
    this.trail = Array.from({ length: TRAIL }, (_, i) => {
      const light = sprite(i < 5 ? 0x54ffb6 : 0x29a7ff, 0.3 * (1 - i / TRAIL));
      light.scale.setScalar(1.65 * (1 - i / (TRAIL + 4)));
      scene.add(light);
      return light;
    });
    this.samples = new Float64Array(TRAIL * 3);
    this.stars = points(MAX_STARS, new THREE.PointsMaterial({
      color: 0x81bcff, map: texture, size: 0.47, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8,
    }));
    this.burst = points(BURST, new THREE.PointsMaterial({
      color: 0xff608d, map: texture, size: 0.7, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.starSeeds = new Float32Array(MAX_STARS * 3);
    this.velocities = new Float32Array(BURST * 3);
    const random = seededRandom(890073);
    for (let i = 0; i < this.starSeeds.length; i++) this.starSeeds[i] = random();
    const lines = new THREE.BufferGeometry();
    lines.setAttribute('position', new THREE.BufferAttribute(new Float32Array(22 * 6), 3)
      .setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({
      color: 0x70c8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.lines.frustumCulled = false;
    scene.add(this.horizon, this.core, this.stars, this.burst, this.lines);
    this.reset();
  }

  reset() {
    this.sample = 0;
    this.sampleCount = 0;
    this.lastSample = -Infinity;
    this.burstTime = 3;
  }

  quality(quality) {
    this.glow = quality.glow;
    this.particles = quality.particles;
    this.stars.geometry.setDrawRange(0, this.particles);
  }

  crash(player) {
    this.burstTime = 0;
    this.crashX = player.mesh.position.x;
    this.crashY = player.mesh.position.y;
    this.crashZ = player.mesh.position.z;
    for (let i = 0; i < this.velocities.length; i += 3) {
      this.velocities[i] = (Math.random() - 0.5) * 14;
      this.velocities[i + 1] = Math.random() * 8;
      this.velocities[i + 2] = (Math.random() - 0.5) * 14;
    }
  }

  update(dt, player, track, running, reduced) {
    const position = player.mesh.position;
    const origin = track.origin;
    const cameraDistance = Math.min(128, track.drawDistance * 0.84);
    this.horizon.position.set(track.centerAt(player.s + cameraDistance) - origin.x,
      position.y - cameraDistance * 0.11 + 5, position.z - cameraDistance);
    this.core.visible = this.glow && player.mesh.visible;
    this.core.position.copy(position);
    if (running && this.glow && player.s - this.lastSample >= 0.82) {
      this.sample = (this.sample + TRAIL - 1) % TRAIL;
      this.samples[this.sample * 3] = player.x;
      this.samples[this.sample * 3 + 1] = player.y;
      this.samples[this.sample * 3 + 2] = player.s;
      this.sampleCount = Math.min(TRAIL, this.sampleCount + 1);
      this.lastSample = player.s;
    }
    for (let i = 0; i < TRAIL; i++) {
      const light = this.trail[i];
      const n = 3 * ((this.sample + i) % TRAIL);
      light.visible = this.glow && player.mesh.visible && i < this.sampleCount;
      if (light.visible) light.position.set(this.samples[n] - origin.x,
        this.samples[n + 1] - 0.095 * (this.samples[n + 2] - origin.s), origin.s - this.samples[n + 2]);
    }
    const stars = this.stars.geometry.attributes.position;
    const frame = this.starSeeds;
    const span = track.drawDistance * 0.9;
    for (let i = 0; i < this.particles; i++) {
      const n = i * 3;
      const depth = ((frame[n + 2] * span - player.s) % span + span) % span;
      stars.setXYZ(i, position.x + (frame[n] - 0.5) * 125, position.y + frame[n + 1] * 39 - 12, position.z + 8 - depth);
    }
    if (this.particles) stars.needsUpdate = true;

    this.lines.visible = running && !reduced && player.speed > 30;
    if (this.lines.visible) {
      const lines = this.lines.geometry.attributes.position;
      this.lines.material.opacity = (player.speed - 30) * 0.035;
      for (let i = 0; i < 22; i++) {
        const side = i % 2 ? 1 : -1;
        const z = position.z + 7 - ((frame[i * 3 + 2] * 48 - player.s) % 48 + 48) % 48;
        const x = position.x + side * (6.5 + frame[i * 3] * 14);
        const y = position.y + frame[i * 3 + 1] * 8 - 2;
        lines.setXYZ(i * 2, x, y, z);
        lines.setXYZ(i * 2 + 1, x, y, z - 2.4);
      }
      lines.needsUpdate = true;
    }

    this.burstTime += dt;
    const t = this.burstTime;
    const count = Math.min(BURST, this.particles);
    this.burst.visible = t < 0.74 && count > 0;
    this.burst.geometry.setDrawRange(0, count);
    if (this.burst.visible) {
      this.burst.material.opacity = 1 - t / 0.74;
      const shards = this.burst.geometry.attributes.position;
      for (let i = 0; i < count; i++) {
        const n = i * 3;
        shards.setXYZ(i, this.crashX + this.velocities[n] * t,
          this.crashY + this.velocities[n + 1] * t - 6 * t * t, this.crashZ + this.velocities[n + 2] * t);
      }
      shards.needsUpdate = true;
    }
  }
}
