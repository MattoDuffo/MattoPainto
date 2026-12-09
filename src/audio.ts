// Tiny synth sounds made in code, so there are no audio files to load.
let ctx: AudioContext | null = null;
let enabled = true;
let lastBlip = 0;

export function setSound(on: boolean) {
  enabled = on;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.05, when = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur);
}

export const sfx = {
  blip(color: number) {
    const now = performance.now();
    if (now - lastBlip < 45) return;
    lastBlip = now;
    tone(330 + (color % 8) * 55, 0.05, 'triangle', 0.035);
  },
  send() {
    tone(220, 0.08, 'square', 0.04);
    tone(330, 0.08, 'square', 0.03, 0.05);
  },
  full() {
    tone(523, 0.09, 'square', 0.04);
    tone(784, 0.12, 'square', 0.04, 0.07);
  },
  nope() {
    tone(110, 0.15, 'sawtooth', 0.04);
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'square', 0.05, i * 0.11));
  },
  lose() {
    [300, 240, 180].forEach((f, i) => tone(f, 0.2, 'sawtooth', 0.04, i * 0.14));
  },
};
