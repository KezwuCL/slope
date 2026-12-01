// NeonRoll — shared persistence (settings + local leaderboard).
// Every page and the game import this module, so the storage format lives in one place.

const SETTINGS_KEY = 'neonroll.settings.v1';
const BOARD_KEY = 'neonroll.leaderboard.v1';
const BOARD_SIZE = 10;

/**
 * Graphics presets. The game reads these values directly when it builds the renderer
 * and the track, so changing quality on the Settings page really changes rendering.
 */
export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    label: 'Low',
    maxPixelRatio: 1,
    antialias: false,
    shadows: false,
    drawDistance: 140,   // metres of track kept ahead of the player
    glow: false,         // additive glow halos + trails
    particles: 0,
  }),
  medium: Object.freeze({
    label: 'Medium',
    maxPixelRatio: 1.5,
    antialias: true,
    shadows: false,
    drawDistance: 220,
    glow: true,
    particles: 120,
  }),
  high: Object.freeze({
    label: 'High',
    maxPixelRatio: 2,
    antialias: true,
    shadows: true,
    drawDistance: 320,
    glow: true,
    particles: 260,
  }),
});

export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'medium',     // 'low' | 'medium' | 'high'
  volume: 0.6,           // 0..1 master volume for generated sound effects
  muted: false,
  sensitivity: 1.0,      // 0.5..2 steering multiplier
  playerName: 'Player',  // shown on the local leaderboard
  showFps: false,
});

function safeParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function readKey(key, fallback) {
  try {
    return safeParse(window.localStorage.getItem(key), fallback);
  } catch {
    return fallback; // storage disabled (private mode, file://, etc.)
  }
}

function writeKey(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function sanitizeName(name) {
  const cleaned = String(name ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, 16);
  return cleaned || DEFAULT_SETTINGS.playerName;
}

/** Returns a complete, validated settings object. */
export function loadSettings() {
  const stored = readKey(SETTINGS_KEY, {});
  const s = { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
  if (!Object.hasOwn(QUALITY_PRESETS, s.quality)) s.quality = DEFAULT_SETTINGS.quality;
  s.volume = clamp(Number(s.volume) || 0, 0, 1);
  s.sensitivity = clamp(Number(s.sensitivity) || DEFAULT_SETTINGS.sensitivity, 0.5, 2);
  s.muted = Boolean(s.muted);
  s.showFps = Boolean(s.showFps);
  s.playerName = sanitizeName(s.playerName);
  return s;
}

/** Merges a partial update into stored settings and notifies listeners. */
export function saveSettings(partial) {
  const next = { ...loadSettings(), ...partial };
  writeKey(SETTINGS_KEY, next);
  const validated = loadSettings();
  window.dispatchEvent(new CustomEvent('neonroll:settings', { detail: validated }));
  return validated;
}

export function resetSettings() {
  try { window.localStorage.removeItem(SETTINGS_KEY); } catch { /* ignore */ }
  const s = loadSettings();
  window.dispatchEvent(new CustomEvent('neonroll:settings', { detail: s }));
  return s;
}

export function getQualityPreset(settings = loadSettings()) {
  return QUALITY_PRESETS[settings.quality] ?? QUALITY_PRESETS.medium;
}

/** Top scores, best first. Each entry: { name, score, date (ISO string) }. */
export function getLeaderboard() {
  const list = readKey(BOARD_KEY, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((e) => e && Number.isFinite(e.score) && e.score > 0)
    .map((e) => ({
      name: sanitizeName(e.name),
      score: Math.floor(e.score),
      date: typeof e.date === 'string' ? e.date : new Date(0).toISOString(),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, BOARD_SIZE);
}

export function getBest() {
  const top = getLeaderboard()[0];
  return top ? top.score : 0;
}

/**
 * Records a finished run.
 * @returns {{ rank: number, isBest: boolean, previousBest: number }}
 *   rank is 1-based position on the board, or 0 if it did not make the top 10.
 */
export function submitScore(score, name = loadSettings().playerName) {
  const value = Math.floor(Number(score) || 0);
  const previousBest = getBest();
  if (value <= 0) return { rank: 0, isBest: false, previousBest };
  const entry = { name: sanitizeName(name), score: value, date: new Date().toISOString() };
  const board = [...getLeaderboard(), entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, BOARD_SIZE);
  writeKey(BOARD_KEY, board);
  const rank = board.indexOf(entry) + 1;
  return { rank, isBest: value > previousBest, previousBest };
}

export function clearLeaderboard() {
  try { window.localStorage.removeItem(BOARD_KEY); } catch { /* ignore */ }
}
