import { clamp } from './config.js';

const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];

export class Input {
  constructor(zones, onAction, unlock) {
    this.keys = new Set();
    this.pointers = new Map();
    this.zones = [...zones.children];
    window.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const { code } = event;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
        if (!(code === 'Space' && event.target.closest?.('button, a'))) event.preventDefault();
      }
      if (LEFT.includes(code) || RIGHT.includes(code)) this.keys.add(code);
      if (!event.repeat) {
        if (code === 'Escape' || code === 'KeyP') onAction('pause');
        if ((code === 'Space' || code === 'Enter') &&
            (!event.target.closest?.('button, a') || event.target.matches('#btn-start, #btn-again'))) {
          event.preventDefault();
          onAction('start');
        }
      }
    });
    window.addEventListener('keyup', event => this.keys.delete(event.code));
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    zones.addEventListener('pointerdown', event => {
      const zone = event.target.closest('[data-dir]');
      if (!zone) return;
      const direction = Number(zone.dataset.dir);
      this.pointers.set(event.pointerId, { direction, value: direction, start: event.clientX });
      zone.setPointerCapture(event.pointerId);
      this.highlight();
    });
    zones.addEventListener('pointermove', event => {
      const pointer = this.pointers.get(event.pointerId);
      if (!pointer) return;
      const delta = event.clientX - pointer.start;
      pointer.value = Math.abs(delta) < 12 ? pointer.direction : clamp(delta / 45, -1, 1);
      this.highlight();
    });
    const release = event => {
      this.pointers.delete(event.pointerId);
      this.highlight();
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      zones.addEventListener(type, release);
    }
  }

  highlight() {
    let left = false;
    let right = false;
    for (const { value } of this.pointers.values()) {
      left ||= value < 0;
      right ||= value > 0;
    }
    this.zones[0].classList.toggle('is-pressed', left);
    this.zones[1].classList.toggle('is-pressed', right);
  }

  clear() {
    this.keys.clear();
    this.pointers.clear();
    this.highlight();
  }

  value() {
    let value = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    for (const pointer of this.pointers.values()) value += pointer.value;
    return clamp(value, -1, 1);
  }
}
