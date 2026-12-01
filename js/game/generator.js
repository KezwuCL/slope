import { PHYSICS, speedAt } from './config.js';

export const WIDTH = 10.8;
export const RECOVERY = 54;
const LANES = [-3.2, 0, 3.2];
const CLEARANCE = 0.28;

export function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let bits = Math.imul(seed ^ seed >>> 15, seed | 1);
    bits ^= bits + Math.imul(bits ^ bits >>> 7, bits | 61);
    return ((bits ^ bits >>> 14) >>> 0) / 4294967296;
  };
}

function flightTime(ramp, p) {
  const speed = speedAt(ramp.end, p);
  const launch = speed * ramp.rise / (ramp.end - ramp.start);
  return (launch + Math.sqrt(launch ** 2 + 2 * p.gravity * ramp.rise)) / p.gravity;
}

function jumpDistance(ramp, p = PHYSICS) {
  const time = flightTime(ramp, p);
  return (speedAt(ramp.end, p) + p.forwardAcceleration * time / 2) * time;
}

export function gapLimit(ramp, p = PHYSICS) {
  return 0.75 * speedAt(ramp.end, p) * flightTime(ramp, p);
}

// A conservative rest-to-rest manoeuvre at minimum sensitivity, including input damping.
function reachable(time, p) {
  const speed = p.lateralSpeed * 0.34;
  const acceleration = (p.steeringAcceleration * p.minSensitivity - p.damping * speed) * 0.95;
  const half = Math.max(0, time) / 2;
  const ramp = Math.min(half, speed / acceleration);
  return 2 * (acceleration * ramp ** 2 / 2 + speed * (half - ramp));
}

export function validateTrack(segments, p = PHYSICS, previousRow) {
  const failures = [];
  let recovery = Infinity;
  for (let i = 0; i < segments.length; i++) {
    const piece = segments[i];
    const previous = segments[i - 1];
    const length = piece.end - piece.start;
    const speed = speedAt(piece.end, p);
    if (length <= 0 || (previous && piece.start !== previous.end)) failures.push('Discontinuous track');

    // A ballistic jump must reach the landing deck with reserve for integration and lip clearance.
    if (piece.type === 'gap' &&
        (previous?.type !== 'ramp' || length > gapLimit(previous, p) + 1e-6 || length <= 2 * p.radius)) {
      failures.push('Gap exceeds safe jump distance');
    }

    for (const row of piece.rows) {
      // The designated lane must have sphere clearance from the edges and every block.
      const clearance = p.radius + CLEARANCE;
      if (!LANES.includes(row.free) || Math.abs(row.free) + clearance > piece.width / 2 ||
          row.blocks.some(x => Math.abs(row.free - x) < row.width / 2 + clearance)) {
        failures.push('Obstacle row has no clear lane');
      }
      // Measure steering time between the inflated collision boxes at forecast speed.
      if (previousRow) {
        const travel = row.s - previousRow.s - (row.depth + previousRow.depth) / 2 - 2 * p.radius;
        if (Math.abs(row.free - previousRow.free) > reachable(travel / speed, p)) {
          failures.push('Obstacle lanes are too far apart');
        }
      }
      previousRow = row;
    }

    // Cubic bends start and end parallel to the fall line. Bound heading and peak curvature.
    if (piece.type === 'curve') {
      const shift = Math.abs(piece.shift);
      if (1.5 * shift * speed / length > p.lateralSpeed * 0.65 + 1e-6 ||
          6 * shift * speed ** 2 / length ** 2 > p.steeringAcceleration * p.minSensitivity * 0.65 + 1e-6) {
        failures.push('Curve exceeds steering capacity');
      }
    }

    // The incoming centre lane overlaps the deck at every arrival phase. Both edge tracking
    // and a last-second correction from the incoming lane fit within the approach window.
    if (piece.type === 'moving') {
      const window = (previous?.type === 'straight' ? previous.end - previous.start : 0) / speed;
      if (piece.amplitude + p.radius + CLEARANCE > piece.width / 2 ||
          piece.amplitude > reachable(window, p) ||
          piece.amplitude * piece.frequency > p.lateralSpeed * 0.55 ||
          piece.amplitude * piece.frequency ** 2 > p.steeringAcceleration * p.minSensitivity * 0.55) {
        failures.push('Moving platform misses the incoming lane');
      }
    }

    // Require a full recovery straight between hard hazards, including after landings.
    if (['ramp', 'gap', 'obstacles', 'moving', 'narrow', 'curve'].includes(piece.type)) {
      if (!(piece.type === 'gap' && previous?.type === 'ramp') && recovery + 1e-6 < RECOVERY) {
        failures.push('Hazards need a recovery straight');
      }
      recovery = piece.type === 'gap' && previous?.type === 'ramp'
        ? -Math.max(0, jumpDistance(previous, p) - length) : 0;
    } else if (piece.type === 'straight') {
      recovery += length;
    }
  }
  return failures;
}

function segment(type, start, length, center, extras = {}) {
  return {
    type, start, end: start + length, center, width: WIDTH, shift: 0, rise: 0,
    amplitude: 0, frequency: 0, phase: 0, rows: [], ...extras,
  };
}

export class Generator {
  constructor(seed, debug = false) {
    this.random = seededRandom(seed);
    this.debug = debug;
    this.previous = segment('straight', -16, 96, 0);
  }

  next() {
    const random = this.random;
    const start = this.previous.end;
    const center = this.previous.center;
    const difficulty = Math.min(1, (start - 80) / 1800);
    const pick = Math.floor(random() * 6);
    let pieces;

    if (pick === 0) {
      const ramp = segment('ramp', start, 12, center, { rise: 12 * (6.2 + difficulty * 2.3) / speedAt(start + 12) });
      const gap = Math.min(gapLimit(ramp), 6.8 + difficulty * 12 + random() * 2);
      pieces = [ramp, segment('gap', ramp.end, gap, center)];
    } else if (pick === 1) {
      const count = 1 + Math.floor(random() * (2 + difficulty * 2));
      const spacing = random() < 0.38 ? 52 : 25;
      const rows = [];
      for (let i = 0; i < count; i++) {
        const s = start + 7 + i * spacing;
        const last = rows.at(-1) ?? this.previousRow;
        const depth = 1.5;
        const travel = last ? s - last.s - (depth + last.depth) / 2 - 2 * PHYSICS.radius : 0;
        const allowed = last ? reachable(travel / speedAt(start + 14 + (count - 1) * spacing), PHYSICS) : Infinity;
        const choices = LANES.filter(x => !last || Math.abs(last.free - x) <= allowed);
        const free = choices[Math.floor(random() * choices.length)];
        const blocks = LANES.filter(x => x !== free);
        if (random() > 0.48 + difficulty * 0.5) blocks.splice(Math.floor(random() * 2), 1);
        rows.push({ s, free, blocks, depth, width: 2.7 });
      }
      pieces = [segment('obstacles', start, 14 + (count - 1) * spacing, center, { rows })];
    } else if (pick === 2) {
      const length = 38;
      const speed = speedAt(start + length);
      const limit = Math.min(PHYSICS.lateralSpeed * 0.65 * length / (1.5 * speed),
        PHYSICS.steeringAcceleration * PHYSICS.minSensitivity * 0.65 * length ** 2 / (6 * speed ** 2));
      const shift = Math.min(limit, 2.5 + difficulty * 2 + random() * 0.7) * (random() < 0.5 ? -1 : 1);
      pieces = [segment('curve', start, length, center, { shift })];
    } else if (pick === 3) {
      pieces = [segment('moving', start, 11 + difficulty * 5, center, {
        width: 5.1 - difficulty * 0.5,
        amplitude: 0.7 + difficulty * 0.4,
        frequency: 1.3 + difficulty * 1.4,
        phase: random() * Math.PI * 2,
      })];
    } else if (pick === 4) {
      pieces = [segment('narrow', start, 21 + random() * 9, center, { width: 6.1 - difficulty * 2.4 })];
    } else {
      pieces = [segment('straight', start, 16, center)];
    }

    const last = pieces.at(-1);
    const landing = last.type === 'gap'
      ? Math.ceil(jumpDistance(pieces[0]) - (last.end - last.start)) + 2 : 0;
    let recovery = segment('straight', last.end, RECOVERY + landing, center + last.shift);
    const failures = validateTrack([this.previous, ...pieces, recovery], PHYSICS, this.previousRow);
    if (failures.length) {
      if (this.debug) console.warn('NeonRoll track validation', failures);
      recovery = segment('straight', start, RECOVERY, center);
      pieces = [];
    }
    this.previousRow = last.rows.at(-1) && pieces.length ? last.rows.at(-1) : this.previousRow;
    this.previous = recovery;
    return [...pieces, recovery];
  }
}
