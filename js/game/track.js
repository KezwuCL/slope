import * as THREE from 'three';
import { PHYSICS as P, clamp } from './config.js';
import { Generator } from './generator.js';

const TILE = 4;
const BLOCK_HEIGHT = 2.45;
const LOOK_BEHIND = 25;
const materials = () => ({
  deck: new THREE.MeshStandardMaterial({ color: 0x142337, metalness: 0.42, roughness: 0.38, emissive: 0x0b1725 }),
  green: new THREE.MeshBasicMaterial({ color: 0x49ffb0 }),
  blue: new THREE.MeshBasicMaterial({ color: 0x29a7fb }),
  seam: new THREE.MeshBasicMaterial({ color: 0x254963 }),
  block: new THREE.MeshStandardMaterial({ color: 0x88143f, emissive: 0x9e093c, emissiveIntensity: 0.8, roughness: 0.32 }),
  stripe: new THREE.MeshBasicMaterial({ color: 0xff4990 }),
});

export class Track {
  constructor(scene) {
    this.geometry = new THREE.BoxGeometry(1, 1, 1);
    this.matrix = new THREE.Matrix4();
    this.batches = {};
    for (const [name, material] of Object.entries(materials())) {
      // Fixed-size instance pools reuse both GPU buffers and shared box geometry.
      const mesh = new THREE.InstancedMesh(this.geometry, material, 512);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      this.batches[name] = mesh;
      if (name === 'deck' || name === 'green' || name === 'blue' || name === 'seam') {
        const moving = new THREE.InstancedMesh(this.geometry, material, 48);
        moving.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        moving.frustumCulled = false;
        moving.count = 0;
        scene.add(moving);
        this.batches[name + 'Moving'] = moving;
      }
    }
    this.origin = { s: 0, x: 0 };
  }

  reset(seed, debug) {
    this.generator = new Generator(seed, debug);
    this.segments = [this.generator.previous];
    this.pending = [];
    this.origin.s = 0;
    this.origin.x = 0;
    this.renderKey = NaN;
    this.visible = [];
  }

  populate(s, drawDistance) {
    const horizon = s + drawDistance;
    let changed = false;
    while (this.segments.at(-1).end <= horizon) {
      if (!this.pending.length) this.pending = this.generator.next();
      this.segments.push(this.pending.shift());
      changed = true;
    }
    while (this.segments[0].end < s - LOOK_BEHIND) {
      this.segments.shift();
      changed = true;
    }
    const renderKey = Math.floor(s / TILE) * TILE;
    if (s - this.origin.s >= 512) {
      this.origin.s = s;
      this.origin.x = this.centerAt(s);
      changed = true;
    }
    if (changed || renderKey !== this.renderKey || drawDistance !== this.drawDistance) {
      this.renderKey = renderKey;
      this.drawDistance = drawDistance;
      this.rebuild(renderKey - LOOK_BEHIND, renderKey + drawDistance);
    }
  }

  at(s) {
    for (const piece of this.segments) {
      if (s < piece.end) return piece;
    }
    return this.segments.at(-1);
  }

  centerAt(s, piece = this.at(s)) {
    if (!piece.shift) return piece.center;
    const t = clamp((s - piece.start) / (piece.end - piece.start), 0, 1);
    return piece.center + piece.shift * t * t * (3 - 2 * t);
  }

  headingAt(s, piece = this.at(s)) {
    if (!piece.shift) return 0;
    const length = piece.end - piece.start;
    const t = clamp((s - piece.start) / length, 0, 1);
    return 6 * piece.shift * t * (1 - t) / length;
  }

  deckCenter(piece, s, time) {
    return this.centerAt(s, piece) + piece.amplitude * Math.sin(piece.frequency * time + piece.phase);
  }

  support(piece, s, x, time) {
    const edgeTolerance = P.radius * 0.18;
    if (piece.type === 'gap' || Math.abs(x - this.deckCenter(piece, s, time)) > piece.width / 2 + edgeTolerance) {
      return -Infinity;
    }
    return piece.rise * (s - piece.start) / (piece.end - piece.start);
  }

  hitsBlock(piece, s, x, y) {
    for (const row of piece.rows) {
      const dz = Math.max(0, Math.abs(s - row.s) - row.depth / 2);
      if (dz >= P.radius) continue;
      const localY = y - P.slope * (s - row.s);
      const dy = localY - clamp(localY, 0, BLOCK_HEIGHT);
      for (const block of row.blocks) {
        const dx = Math.max(0, Math.abs(x - piece.center - block) - row.width / 2);
        if (dx * dx + dy * dy + dz * dz <= P.radius ** 2) return true;
      }
    }
    return false;
  }

  shadows(enabled) {
    this.batches.deck.receiveShadow = enabled;
    this.batches.deckMoving.receiveShadow = enabled;
    this.batches.block.castShadow = enabled;
  }

  box(name, x, height, s, width, depth, length, dx = 0, dy = 0) {
    const mesh = this.batches[name];
    this.matrix.set(
      width, 0, -dx, x - this.origin.x,
      0, depth, -dy, height - P.slope * (s - this.origin.s),
      0, 0, length, this.origin.s - s,
      0, 0, 0, 1,
    );
    mesh.setMatrixAt(mesh.count++, this.matrix);
  }

  tiles(piece, from, to, time, suffix = '') {
    const tileCount = Math.ceil((piece.end - piece.start) / TILE);
    const length = (piece.end - piece.start) / tileCount;
    const first = Math.max(0, Math.floor((from - piece.start) / length));
    for (let i = first; i < tileCount; i++) {
      const start = piece.start + i * length;
      if (start >= to) break;
      const s = start + length / 2;
      const a = this.deckCenter(piece, start, time);
      const b = this.deckCenter(piece, start + length, time);
      const x = (a + b) / 2;
      const dx = b - a;
      const rise = piece.rise / tileCount;
      const height = rise * (i + 0.5);
      const dy = rise - P.slope * length;
      const half = piece.width / 2;
      this.box('deck' + suffix, x, height - 0.32, s, piece.width, 0.64, length, dx, dy);
      this.box('green' + suffix, x - half + 0.055, height + 0.012, s, 0.11, 0.035, length, dx, dy);
      this.box('blue' + suffix, x + half - 0.055, height + 0.012, s, 0.11, 0.035, length, dx, dy);
      if (i > 0) this.box('seam' + suffix, a, height - rise / 2 + 0.012, start, piece.width - 0.27, 0.023, 0.05);
      if (i % 2 === 0) {
        const marker = piece.type === 'ramp' ? 'green' : 'seam';
        this.box(marker + suffix, x, height + 0.025, s, 0.16, 0.025, length * 0.45, dx * 0.45, dy * 0.45);
      }
    }
  }

  rebuild(from, to) {
    const { deck, green, blue, seam, block, stripe } = this.batches;
    deck.count = green.count = blue.count = seam.count = block.count = stripe.count = 0;
    this.visible.length = 0;
    for (const piece of this.segments) {
      if (piece.end < from || piece.start >= to || piece.type === 'gap') continue;
      if (piece.type === 'moving') {
        this.visible.push(piece);
        continue;
      }
      this.tiles(piece, from, to, 0);
      for (const row of piece.rows) {
        if (row.s < from || row.s >= to) continue;
        for (const x of row.blocks) {
          this.box('block', piece.center + x, BLOCK_HEIGHT / 2, row.s, row.width, BLOCK_HEIGHT, row.depth);
          this.box('stripe', piece.center + x, BLOCK_HEIGHT - 0.15, row.s + row.depth / 2 * -1 - 0.012,
            row.width + 0.03, 0.12, 0.045);
          this.box('stripe', piece.center + x - row.width / 2 + 0.11, BLOCK_HEIGHT + 0.025, row.s,
            0.12, 0.055, row.depth);
          this.box('stripe', piece.center + x + row.width / 2 - 0.11, BLOCK_HEIGHT + 0.025, row.s,
            0.12, 0.055, row.depth);
        }
      }
    }
    for (const mesh of [deck, green, blue, seam, block, stripe]) mesh.instanceMatrix.needsUpdate = true;
  }

  movePlatforms(time) {
    const { deckMoving, greenMoving, blueMoving, seamMoving } = this.batches;
    deckMoving.count = greenMoving.count = blueMoving.count = seamMoving.count = 0;
    for (const piece of this.visible) {
      this.tiles(piece, this.renderKey - LOOK_BEHIND, this.renderKey + this.drawDistance, time, 'Moving');
    }
    if (this.visible.length) {
      for (const mesh of [deckMoving, greenMoving, blueMoving, seamMoving]) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const mesh of Object.values(this.batches)) {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.material.dispose();
    }
    this.geometry.dispose();
  }
}
