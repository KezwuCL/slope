// Settings page: bind the form to js/storage.js. Every change is saved immediately.
import { loadSettings, saveSettings, resetSettings, sanitizeName } from './storage.js';
import { showToast } from './toast.js';

const form = document.getElementById('settings-form');
const volume = document.getElementById('volume');
const volumeOut = document.getElementById('volume-out');
const muted = document.getElementById('muted');
const sensitivity = document.getElementById('sensitivity');
const sensitivityOut = document.getElementById('sensitivity-out');
const nameInput = document.getElementById('player-name');
const showFps = document.getElementById('show-fps');
const resetBtn = document.getElementById('settings-reset');
const testBtn = document.getElementById('sound-test');

function setFill(range) {
  const min = Number(range.min);
  const max = Number(range.max);
  const pct = ((Number(range.value) - min) / (max - min)) * 100;
  range.style.setProperty('--fill', `${pct}%`);
}

function fill(s) {
  const radio = form.querySelector(`input[name="quality"][value="${s.quality}"]`);
  if (radio) radio.checked = true;
  volume.value = String(Math.round(s.volume * 100));
  volumeOut.textContent = `${volume.value}%`;
  muted.checked = s.muted;
  volume.disabled = s.muted;
  sensitivity.value = String(s.sensitivity);
  sensitivityOut.textContent = `${s.sensitivity.toFixed(1)}x`;
  nameInput.value = s.playerName;
  showFps.checked = s.showFps;
  setFill(volume);
  setFill(sensitivity);
}

let savedToastTimer = 0;
function saved() {
  clearTimeout(savedToastTimer);
  savedToastTimer = setTimeout(() => showToast('Settings saved'), 350);
}

form.addEventListener('change', (e) => {
  const t = e.target;
  if (t.name === 'quality') saveSettings({ quality: t.value });
  else if (t === muted) saveSettings({ muted: muted.checked });
  else if (t === showFps) saveSettings({ showFps: showFps.checked });
  else if (t === nameInput) {
    const s = saveSettings({ playerName: sanitizeName(nameInput.value) });
    nameInput.value = s.playerName;
  } else if (t === volume || t === sensitivity) {
    // values already saved on input; fall through to the toast
  } else return;
  fill(loadSettings());
  saved();
});

volume.addEventListener('input', () => {
  volumeOut.textContent = `${volume.value}%`;
  setFill(volume);
  saveSettings({ volume: Number(volume.value) / 100 });
});

sensitivity.addEventListener('input', () => {
  sensitivityOut.textContent = `${Number(sensitivity.value).toFixed(1)}x`;
  setFill(sensitivity);
  saveSettings({ sensitivity: Number(sensitivity.value) });
});

form.addEventListener('submit', (e) => e.preventDefault());

resetBtn.addEventListener('click', () => {
  fill(resetSettings());
  showToast('Settings reset to defaults');
});

// A short two-note chime at the chosen volume, synthesised on the spot.
let ctx = null;
testBtn.addEventListener('click', async () => {
  const s = loadSettings();
  if (s.muted || s.volume === 0) {
    showToast('Sound is muted');
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) {
    showToast('Web Audio is not supported here');
    return;
  }
  ctx ??= new AC();
  if (ctx.state === 'suspended') await ctx.resume();
  const now = ctx.currentTime;
  [523.25, 783.99].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const t0 = now + i * 0.12;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.35 * s.volume, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.4);
  });
});

window.addEventListener('storage', (e) => {
  if (!e.key || e.key.startsWith('neonroll.settings')) fill(loadSettings());
});

fill(loadSettings());
