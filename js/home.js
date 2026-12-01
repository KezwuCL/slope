// Home page: show the player's best run if there is one.
import { getBest } from './storage.js';

const best = getBest();
const wrap = document.getElementById('home-best');
const out = document.getElementById('home-best-score');
if (wrap && out && best > 0) {
  out.textContent = `${best.toLocaleString()} m`;
  wrap.hidden = false;
}
