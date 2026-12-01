export class Sound {
  constructor(settings) {
    this.settings = settings;
    this.context = null;
    this.lastSteer = 0;
  }

  unlock() {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      if (!this.context) {
        this.context = new Context();
        const ctx = this.context;
        this.master = ctx.createGain();
        this.master.gain.value = this.settings.muted ? 0 : this.settings.volume;
        this.master.connect(ctx.destination);
        this.hum = ctx.createOscillator();
        this.hum.type = 'triangle';
        this.hum.frequency.value = 52;
        this.humGain = ctx.createGain();
        this.humGain.gain.value = 0;
        this.hum.connect(this.humGain).connect(this.master);
        this.hum.start();
      }
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    } catch {
      this.disabled = true;
    }
  }

  apply(settings) {
    this.settings = settings;
    if (this.master) {
      this.master.gain.setTargetAtTime(settings.muted ? 0 : settings.volume, this.context.currentTime, 0.025);
    }
  }

  tone(start, end, duration, volume, type = 'sine', delay = 0) {
    const ctx = this.context;
    if (this.disabled || !this.master || this.settings.muted) return;
    const now = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(start, now);
    oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(envelope).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.025);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }

  play(cue) {
    switch (cue) {
      case 'start':
        this.tone(240, 440, 0.19, 0.13, 'triangle');
        this.tone(480, 720, 0.24, 0.15, 'triangle', 0.11);
        break;
      case 'steer': this.tone(215, 75, 0.17, 0.045, 'triangle'); break;
      case 'jump': this.tone(165, 420, 0.22, 0.12, 'triangle'); break;
      case 'land': this.tone(125, 47, 0.18, 0.19); break;
      case 'milestone':
        this.tone(587, 580, 0.23, 0.14);
        this.tone(880, 865, 0.33, 0.12, 'sine', 0.11);
        break;
      case 'crash':
        this.tone(145, 28, 0.37, 0.21, 'sawtooth');
        this.tone(66, 28, 0.45, 0.16);
        break;
      case 'best':
        [392, 494, 587, 784].forEach((note, i) => this.tone(note, note, 0.29, 0.12, 'triangle', 0.22 + i * 0.13));
        break;
    }
  }

  roll(speed, steer, grounded) {
    if (!this.humGain || this.disabled) return;
    const now = this.context.currentTime;
    this.hum.frequency.setTargetAtTime(32 + speed * 1.85, now, 0.09);
    this.humGain.gain.setTargetAtTime(speed ? (grounded ? 0.044 : 0.016) : 0, now, 0.055);
    const direction = Math.abs(steer) > 0.25 ? Math.sign(steer) : 0;
    if (direction && direction !== this.lastSteer) this.play('steer');
    this.lastSteer = direction;
  }
}
