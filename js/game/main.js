import { loadSettings, saveSettings, getQualityPreset, getBest, submitScore } from '../storage.js';
import { Sound } from '../../audio/sfx.js';
import { GameRenderer } from './renderer.js';
import { Player } from './player.js';
import { Track } from './track.js';
import { ChaseCamera } from './camera.js';
import { Effects } from './effects.js';
import { Input } from './input.js';
import { PHYSICS as P } from './config.js';

const $ = id => document.getElementById(id);
const stage = $('game-stage');
const canvas = $('game-canvas');
const hud = $('hud');
const zones = $('touch-zones');
const countdown = $('countdown');
const scoreDisplay = $('hud-score');
const speedDisplay = $('hud-speed');
const fpsDisplay = $('hud-fps');
const mute = $('btn-mute');
const fullscreen = $('btn-fullscreen');
const screens = {
  start: $('screen-start'),
  paused: $('screen-pause'),
  over: $('screen-over'),
  error: $('screen-error'),
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const fixedSeed = debug && params.has('seed') && Number.isFinite(Number(params.get('seed')))
  ? Number(params.get('seed')) >>> 0 : null;

let state = 'start';
let settings = loadSettings();
let quality = getQualityPreset(settings);
let fps = 0;
let score = 0;
let seed = 0;
let game;

function setState(next) {
  state = next;
  stage.dataset.state = next;
  for (const [name, screen] of Object.entries(screens)) screen.hidden = name !== next;
  hud.hidden = next !== 'playing';
  zones.hidden = next !== 'playing';
  countdown.hidden = next !== 'countdown';
  (screens[next]?.querySelector('button, a') ?? canvas).focus({ preventScroll: true });
}

if (debug) {
  Object.defineProperty(window, '__neonroll', {
    value: Object.freeze({
      get state() { return state; },
      get score() { return score; },
      get fps() { return fps; },
      get speed() { return game?.player.speed ?? 0; },
      get x() { return game?.player.x ?? 0; },
      get seed() { return seed; },
      get quality() { return quality.label; },
    }),
  });
}

try {
  game = initialize();
} catch (error) {
  if (debug) console.warn('NeonRoll initialization', error);
  setState('error');
}

function initialize() {
  const sound = new Sound(settings);
  const graphics = new GameRenderer(canvas, stage, quality, () => {
    sound.roll(0, 0, false);
    setState('error');
  });
  const { scene, camera } = graphics;
  const track = new Track(scene);
  const player = new Player(scene);
  const chase = new ChaseCamera(camera);
  const effects = new Effects(scene);
  let lastFrame;
  let accumulator = 0;
  let clock = 0;
  let attract = 0;
  let remaining = 0;
  let shownSpeed = -1;
  let shownCount = 0;
  let nextMilestone = 500;
  let fpsTime = 0;
  let fpsFrames = 0;
  const input = new Input(zones, (action) => {
    if (action === 'pause') togglePause();
    if (action === 'start' && (state === 'start' || state === 'over')) start();
  }, () => sound.unlock());

  function reset() {
    seed = fixedSeed ?? Math.floor(Math.random() * 4294967296);
    track.reset(seed, debug);
    player.reset();
    effects.reset();
    input.clear();
    clock = attract = score = accumulator = 0;
    nextMilestone = 500;
    shownSpeed = -1;
    chase.snap = true;
    chase.shake = 0;
    track.populate(0, quality.drawDistance);
    player.place(track.origin);
    scoreDisplay.textContent = '0';
    $('hud-best').textContent = getBest();
    delete stage.dataset.crash;
  }

  function start() {
    sound.unlock();
    reset();
    lastFrame = undefined;
    if (reduced.matches) {
      setState('playing');
      sound.play('start');
      return;
    }
    remaining = 2.4;
    shownCount = 3;
    countdown.textContent = '3';
    setState('countdown');
  }

  function pause() {
    if (state !== 'playing') return;
    input.clear();
    accumulator = 0;
    sound.roll(0, 0, false);
    setState('paused');
  }

  function togglePause() {
    if (state === 'playing') pause();
    else if (state === 'paused') {
      lastFrame = undefined;
      setState('playing');
    }
  }

  function finish(reason) {
    const result = submitScore(score);
    $('over-score').textContent = score;
    $('over-reason').textContent = reason;
    $('over-badge').hidden = !result.isBest;
    const rank = result.rank ? `Rank #${result.rank} on your board` : 'Not in your top 10 yet';
    $('over-detail').textContent = `Best: ${Math.max(score, result.previousBest)} m · ${rank}`;
    player.place(track.origin);
    effects.crash(player);
    player.mesh.visible = false;
    chase.shake = reduced.matches ? 0 : 0.13;
    if (!reduced.matches) stage.dataset.crash = 'true';
    sound.roll(0, 0, false);
    sound.play('crash');
    if (result.isBest) sound.play('best');
    input.clear();
    setState('over');
  }

  function apply(next) {
    settings = next;
    quality = getQualityPreset(settings);
    graphics.applyQuality(quality);
    effects.quality(quality);
    track.shadows(quality.shadows);
    player.mesh.castShadow = quality.shadows;
    sound.apply(settings);
    $('start-quality').textContent = quality.label;
    fpsDisplay.hidden = !settings.showFps;
    mute.setAttribute('aria-pressed', String(settings.muted));
    mute.setAttribute('aria-label', settings.muted ? 'Unmute sound' : 'Mute sound');
  }

  $('btn-start').onclick = $('btn-again').onclick = $('btn-restart').onclick = start;
  $('btn-pause').onclick = $('btn-resume').onclick = togglePause;
  $('btn-menu').onclick = () => {
    reset();
    setState('start');
  };
  mute.onclick = () => saveSettings({ muted: !settings.muted });
  window.addEventListener('neonroll:settings', event => apply(event.detail ?? loadSettings()));
  window.addEventListener('blur', () => {
    input.clear();
    pause();
  });
  document.addEventListener('visibilitychange', () => {
    lastFrame = undefined;
    input.clear();
    fpsTime = fpsFrames = 0;
    if (document.hidden) pause();
  });

  const requestFullscreen = stage.requestFullscreen ?? stage.webkitRequestFullscreen ?? stage.webkitRequestFullScreen;
  const exitFullscreen = document.exitFullscreen ?? document.webkitExitFullscreen ?? document.webkitCancelFullScreen;
  fullscreen.hidden = !requestFullscreen || !exitFullscreen ||
    !(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const fullscreenElement = () => document.fullscreenElement ?? document.webkitFullscreenElement;
  fullscreen.onclick = async () => {
    try {
      if (fullscreenElement()) await exitFullscreen.call(document);
      else await requestFullscreen.call(stage);
    } catch {
      fullscreen.setAttribute('aria-label', 'Try fullscreen again');
    }
  };
  const fullscreenChanged = () => {
    const active = fullscreenElement() === stage;
    fullscreen.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
    fullscreen.setAttribute('aria-pressed', String(active));
    graphics.resize();
  };
  document.addEventListener('fullscreenchange', fullscreenChanged);
  document.addEventListener('webkitfullscreenchange', fullscreenChanged);
  fullscreenChanged();

  function frame(now) {
    if (state === 'error') return;
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const elapsed = lastFrame === undefined ? 0 : (now - lastFrame) / 1000;
    lastFrame = now;
    const dt = Math.min(elapsed, 1 / 30);
    if (elapsed > 0) {
      fpsFrames++;
      fpsTime += elapsed;
      if (fpsTime >= 0.5) {
        fps = Math.round(fpsFrames / fpsTime);
        if (settings.showFps) fpsDisplay.textContent = `${fps} fps`;
        fpsTime = fpsFrames = 0;
      }
    }

    if (state === 'countdown') {
      remaining -= dt;
      const count = Math.ceil(remaining / 0.8);
      if (count <= 0) {
        setState('playing');
        sound.play('start');
      } else if (count !== shownCount) {
        shownCount = count;
        countdown.textContent = count;
      }
    }
    const steer = state === 'playing' ? input.value() : 0;
    if (state === 'playing') {
      accumulator += dt;
      while (accumulator >= P.step && state === 'playing') {
        accumulator -= P.step;
        clock += P.step;
        const collision = player.step(P.step, steer, settings.sensitivity, clock, track);
        const nextScore = Math.floor(player.s);
        if (nextScore !== score) {
          score = nextScore;
          scoreDisplay.textContent = `${score} m`;
        }
        if (collision) finish(collision);
        else if (player.cue) sound.play(player.cue);
        player.cue = '';
      }
      if (state === 'playing') {
        const speed = Math.round(player.speed * 3.6);
        if (speed !== shownSpeed) {
          shownSpeed = speed;
          speedDisplay.textContent = `${speed} km/h`;
        }
        if (score >= nextMilestone) {
          nextMilestone += 500;
          sound.play('milestone');
        }
        sound.roll(player.speed, steer, player.grounded);
      }
    }
    if (state === 'start' && !reduced.matches) attract += dt;
    const viewS = state === 'start' ? 12 * (1 - Math.cos(attract * 0.29)) : player.s;
    track.populate(viewS, quality.drawDistance);
    track.movePlatforms(state === 'start' ? attract : clock);
    player.place(track.origin);
    const orbit = state === 'start' ? Math.sin(attract * 0.6) * 3.2 : 0;
    chase.update(state === 'paused' ? 0 : dt, track, viewS, player.x, player.y,
      player.speed, steer, reduced.matches, orbit);
    effects.update(state === 'paused' ? 0 : dt, player, track, state === 'playing', reduced.matches);
    graphics.draw(player.mesh.position);
  }

  apply(settings);
  reset();
  setState('start');
  requestAnimationFrame(frame);
  return { player };
}
