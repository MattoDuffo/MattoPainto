import { sfx } from '../audio';
import { addSlot, cloneState, GameState, LevelDef, newState, Status, status, tap, tick, Unit } from '../engine/game';

export const SYMBOLS = ['●', '▲', '■', '◆', '★', '✚', '♥', '☾', '✖', '♣', '⬟', '☀', '♠', '✿', '☂', '♪'];

interface Particle {
  x0: number;
  y0: number;
  slot: number;
  color: string;
  t0: number;
  dur: number;
  size: number;
}

interface Mover {
  unit: Unit;
  fx: number;
  fy: number;
  t0: number;
}

interface Leaver {
  unit: Unit;
  slot: number;
  x: number;
  y: number;
  t0: number;
}

export interface BoardOptions {
  tickMs: () => number;
  symbols: () => boolean;
  onChange: () => void; // undo/slot counters changed
  onEnd: (st: Status) => void;
}

/** Draws a level on a canvas and runs it: input, ticks and animation. */
export class Board {
  readonly def: LevelDef;
  state: GameState;
  history: GameState[] = [];
  helpersUsed = 0;
  extraSlotUsed = false;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private movers = new Map<number, Mover>();
  private leavers: Leaver[] = [];
  private bump: number[] = [];
  private shake = 0;
  private acc = 0;
  private last = 0;
  private raf = 0;
  private ended = false;
  private endAt = 0;
  private opts: BoardOptions;
  private off = document.createElement('canvas');
  private img: ImageData | null = null;
  private rgb: Uint32Array = new Uint32Array(0);
  private L = { W: 0, H: 0, cell: 0, px: 0, py: 0, slotY: 0, slotSize: 0, laneTop: 0, laneW: 0, unit: 0, pad: 10 };

  constructor(canvas: HTMLCanvasElement, def: LevelDef, opts: BoardOptions) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.def = def;
    this.opts = opts;
    this.state = newState(def, true);
    canvas.addEventListener('pointerdown', this.onPointer);
    window.addEventListener('resize', this.resize);
    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this.onPointer);
    window.removeEventListener('resize', this.resize);
  }

  get undoLeft() {
    return this.history.length;
  }

  undo() {
    const prev = this.history.pop();
    if (!prev) return;
    this.state = prev;
    this.helpersUsed++;
    this.particles = [];
    this.movers.clear();
    this.leavers = [];
    this.ended = false;
    this.endAt = 0;
    this.opts.onChange();
  }

  addSlot() {
    if (this.extraSlotUsed) return;
    this.extraSlotUsed = true;
    this.helpersUsed++;
    addSlot(this.state);
    for (const h of this.history) addSlot(h);
    this.ended = false;
    this.endAt = 0;
    this.resize();
    this.opts.onChange();
  }

  /** Writes the current cells into a w×h image, one pixel per block. */
  private paintPicture() {
    const { w, h, palette } = this.def.pic;
    if (!this.img) {
      this.off.width = w;
      this.off.height = h;
      this.img = new ImageData(w, h);
      this.rgb = new Uint32Array(palette.length);
      palette.forEach((col, i) => {
        const n = parseInt(col.slice(1), 16);
        // ImageData is RGBA in memory; on little-endian that is 0xAABBGGRR.
        this.rgb[i] = (0xff << 24) | ((n & 255) << 16) | (n & 0xff00) | ((n >> 16) & 255);
      });
    }
    const px = new Uint32Array(this.img.data.buffer);
    const { cells, tones } = this.state;
    const abgr = (n: number) => (0xff << 24) | ((n & 255) << 16) | (n & 0xff00) | ((n >> 16) & 255);
    if (tones) for (let i = 0; i < cells.length; i++) px[i] = cells[i] >= 0 ? (tones[i] >= 0 ? abgr(tones[i]) : this.rgb[cells[i]]) : 0;
    else for (let i = 0; i < cells.length; i++) px[i] = cells[i] >= 0 ? this.rgb[cells[i]] : 0;
    this.off.getContext('2d')!.putImageData(this.img, 0, 0);
  }

  private resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const W = this.canvas.clientWidth;
    const H = this.canvas.clientHeight;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { w, h } = this.def.pic;
    const pad = 10;
    const picH = H * 0.52;
    // Fractional cell size: a 128×128 picture fills the space at any screen size.
    const cell = Math.min((W - pad * 2) / w, picH / h);
    const px = Math.round((W - cell * w) / 2);
    const py = pad + Math.round((picH - cell * h) / 2);
    const nSlots = this.state.slots.length;
    const slotSize = Math.min(62, ((W - pad * 2) / nSlots) * 0.82, H * 0.1);
    const slotY = pad + picH + 16 + slotSize / 2;
    const laneTop = slotY + slotSize / 2 + 18;
    const nLanes = Math.max(1, this.state.lanes.length);
    const laneW = (W - pad * 2) / nLanes;
    const unit = Math.min(laneW * 0.72, 58, (H - laneTop - pad) / 3.3);
    this.L = { W, H, cell, px, py, slotY, slotSize, laneTop, laneW, unit, pad };
  };

  private slotX(i: number) {
    const n = this.state.slots.length;
    const { W, pad } = this.L;
    return pad + ((W - pad * 2) / n) * (i + 0.5);
  }

  private laneX(i: number) {
    return this.L.pad + this.L.laneW * (i + 0.5);
  }

  private laneY(depth: number) {
    return this.L.laneTop + this.L.unit * 0.55 + depth * this.L.unit * 0.92;
  }

  private onPointer = (e: PointerEvent) => {
    if (this.ended) return;
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (y < this.L.laneTop - 10) return;
    const lane = Math.floor((x - this.L.pad) / this.L.laneW);
    if (lane < 0 || lane >= this.state.lanes.length) return;
    const front = this.state.lanes[lane][0];
    if (!front) return;
    const snapshot = cloneState(this.state);
    if (!tap(this.state, lane)) {
      this.shake = performance.now();
      sfx.nope();
      return;
    }
    this.history.push(snapshot);
    if (this.history.length > 30) this.history.shift();
    this.movers.set(front.id, { unit: front, fx: this.laneX(lane), fy: this.laneY(0), t0: performance.now() });
    this.bump[this.state.slots.indexOf(front)] = 0;
    sfx.send();
    this.opts.onChange();
  };

  private frame = (now: number) => {
    const dt = Math.min(100, now - this.last);
    this.last = now;
    this.acc += dt;
    const ms = this.opts.tickMs();
    let steps = 0;
    while (this.acc >= ms && steps < 8) {
      this.acc -= ms;
      steps++;
      this.step(now);
    }
    if (steps === 8) this.acc = 0;
    this.draw(now);
    if (!this.ended) {
      const st = status(this.state);
      if (st !== 'playing') {
        if (!this.endAt) this.endAt = now + (st === 'won' ? 700 : 900);
        if (now >= this.endAt && this.particles.length === 0) {
          this.ended = true;
          st === 'won' ? sfx.win() : sfx.lose();
          this.opts.onEnd(st);
        }
      } else this.endAt = 0;
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private step(now: number) {
    const { cell, px, py } = this.L;
    const r = tick(this.state);
    // Units take many blocks per tick on big pictures: show a few as flying bits.
    const perSlot = new Map<number, number>();
    for (const t of r.taken) {
      const n = perSlot.get(t.slot) ?? 0;
      perSlot.set(t.slot, n + 1);
      this.bump[t.slot] = now;
      if (n >= 3 || this.particles.length > 1500) continue;
      this.particles.push({
        x0: px + (t.x + 0.5) * cell,
        y0: py + (t.y + 0.5) * cell,
        slot: t.slot,
        color: t.tone >= 0 ? '#' + t.tone.toString(16).padStart(6, '0') : this.def.pic.palette[t.color],
        t0: now,
        // Blocks drift to their unit slowly so each one feels like it counts.
        dur: this.def.mode === 'pour' ? 1900 : 1600,
        size: Math.max(4, cell * 2.5),
      });
    }
    if (r.taken.length) sfx.blip(r.taken[0].color);
    for (const f of r.finished) {
      // Leave once the last flying blocks have landed.
      const land = this.def.mode === 'pour' ? 1900 : 1600;
      this.leavers.push({ unit: f.unit, slot: f.slot, x: this.slotX(f.slot), y: this.L.slotY, t0: now + land });
      setTimeout(() => sfx.full(), land);
    }
  }

  // ---------- drawing ----------

  private draw(now: number) {
    const c = this.ctx;
    const { W, H, cell, px, py, slotY, slotSize } = this.L;
    const { w, h } = this.def.pic;
    const s = this.state;
    c.clearRect(0, 0, W, H);

    // Picture panel.
    // A mid-tone panel so both very dark and very light pixels stand out.
    c.fillStyle = '#3a3150';
    roundRect(c, px - 6, py - 6, cell * w + 12, cell * h + 12, 10);
    c.fill();
    c.fillStyle = '#2a2339';
    c.fillRect(px, py, cell * w, cell * h);
    this.paintPicture();
    c.imageSmoothingEnabled = false;
    c.drawImage(this.off, px, py, cell * w, cell * h);
    if (this.opts.symbols() && cell >= 14) {
      for (let i = 0; i < s.cells.length; i++) {
        const v = s.cells[i];
        if (v >= 0) this.symbol(px + ((i % w) + 0.5) * cell, py + (Math.floor(i / w) + 0.5) * cell, v, cell * 0.6);
      }
    }

    // Pour: glass tank whose floor is a sieve.
    if (s.mode === 'pour') {
      const floorY = py + cell * h + 3;
      c.fillStyle = '#8a80a6';
      for (let x = px - 6; x < px + cell * w + 6; x += 6) c.fillRect(x, floorY, 4, 3);
      c.strokeStyle = 'rgba(200,220,255,0.35)';
      c.lineWidth = 2;
      c.strokeRect(px - 6, py - 6, cell * w + 12, cell * h + 12);
    }

    // Slots.
    const shakeX = now - this.shake < 250 ? Math.sin((now - this.shake) / 18) * 5 : 0;
    for (let i = 0; i < s.slots.length; i++) {
      const x = this.slotX(i) + shakeX;
      c.strokeStyle = 'rgba(255,255,255,0.22)';
      c.setLineDash([5, 4]);
      c.lineWidth = 2;
      roundRect(c, x - slotSize / 2, slotY - slotSize / 2, slotSize, slotSize, 12);
      c.stroke();
      c.setLineDash([]);
    }
    for (let i = 0; i < s.slots.length; i++) {
      const u = s.slots[i];
      if (!u) continue;
      let x = this.slotX(i) + shakeX;
      let y = slotY;
      const m = this.movers.get(u.id);
      if (m) {
        const t = Math.min(1, (now - m.t0) / 220);
        const e = 1 - (1 - t) * (1 - t);
        x = m.fx + (x - m.fx) * e;
        y = m.fy + (y - m.fy) * e - Math.sin(t * Math.PI) * 30;
        if (t >= 1) this.movers.delete(u.id);
      }
      const b = this.bump[i] ? Math.max(0, 1 - (now - this.bump[i]) / 120) : 0;
      this.unit(x, y, slotSize * 0.92 * (1 + b * 0.08), u, true, now);
    }

    // Lanes.
    s.lanes.forEach((lane, li) => {
      for (let d = Math.min(3, lane.length - 1); d >= 0; d--) {
        const u = lane[d];
        const sz = this.L.unit * (d === 0 ? 1 : 0.86);
        c.globalAlpha = d === 0 ? 1 : 0.75 - d * 0.12;
        this.unit(this.laneX(li), this.laneY(d), sz, u, false, now);
        c.globalAlpha = 1;
      }
      if (lane.length > 4) {
        c.fillStyle = 'rgba(255,255,255,0.5)';
        c.font = `600 ${Math.round(this.L.unit * 0.24)}px system-ui, sans-serif`;
        c.textAlign = 'center';
        c.fillText(`+${lane.length - 4}`, this.laneX(li), this.laneY(3.7));
      }
    });

    // Units leaving after they are full.
    this.leavers = this.leavers.filter((l) => {
      // A new unit took the slot: make room right away.
      if (now < l.t0 && s.slots[l.slot]) l.t0 = now;
      const t = (now - l.t0) / 420;
      if (t < 0) {
        this.unit(l.x, l.y, slotSize * 0.92, l.unit, true, now);
        return true;
      }
      if (t >= 1) return false;
      c.globalAlpha = 1 - t;
      this.unit(l.x, l.y - t * 60, slotSize * 0.92 * (1 + t * 0.2), l.unit, true, now);
      c.globalAlpha = 1;
      return true;
    });

    // Flying pixels.
    this.particles = this.particles.filter((p) => {
      const t = (now - p.t0) / p.dur;
      if (t >= 1) return false;
      const x1 = this.slotX(p.slot);
      const y1 = slotY;
      const cx = this.def.mode === 'pour' ? p.x0 : (p.x0 + x1) / 2;
      const cy = this.def.mode === 'pour' ? y1 - slotSize : Math.min(p.y0, y1) - 30;
      const e = this.def.mode === 'pour' ? t * t : t;
      const x = (1 - e) * (1 - e) * p.x0 + 2 * (1 - e) * e * cx + e * e * x1;
      const y = (1 - e) * (1 - e) * p.y0 + 2 * (1 - e) * e * cy + e * e * y1;
      const sz = p.size * (1 - t * 0.6);
      c.fillStyle = p.color;
      c.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      return true;
    });
  }

  private symbol(x: number, y: number, color: number, size: number) {
    const c = this.ctx;
    c.font = `${Math.round(size)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 2;
    c.strokeStyle = 'rgba(0,0,0,0.7)';
    c.strokeText(SYMBOLS[color % SYMBOLS.length], x, y);
    c.fillStyle = '#fff';
    c.fillText(SYMBOLS[color % SYMBOLS.length], x, y);
  }

  private unit(x: number, y: number, size: number, u: Unit, active: boolean, now: number) {
    const color = u.hidden ? '#5b5866' : this.def.pic.palette[u.color];
    const label = u.hidden ? '?' : active ? (u.left > 0 ? String(u.left) : '✓') : String(u.cap);
    if (this.def.mode === 'munch') this.roadie(x, y, size, color, label, active, now, u);
    else this.cup(x, y, size, color, label, u);
    if (!u.hidden && this.opts.symbols()) this.symbol(x + size * 0.34, y - size * 0.34, u.color, size * 0.26);
  }

  private roadie(x: number, y: number, size: number, color: string, label: string, active: boolean, now: number, u: Unit) {
    const c = this.ctx;
    const r = size * 0.4;
    const hop = active && u.left > 0 ? Math.abs(Math.sin(now / 140 + u.id)) * size * 0.04 : 0;
    const by = y - hop;
    // Feet.
    c.fillStyle = shade(color, -0.45);
    c.beginPath();
    c.ellipse(x - r * 0.45, by + r * 0.92, r * 0.32, r * 0.18, 0, 0, Math.PI * 2);
    c.ellipse(x + r * 0.45, by + r * 0.92, r * 0.32, r * 0.18, 0, 0, Math.PI * 2);
    c.fill();
    // Body.
    c.fillStyle = color;
    c.strokeStyle = shade(color, -0.55);
    c.lineWidth = Math.max(1.5, size * 0.04);
    c.beginPath();
    c.arc(x, by, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(x, by, r + c.lineWidth, 0, Math.PI * 2);
    c.stroke();
    // Spiky hair: they're rockers.
    c.fillStyle = shade(color, -0.35);
    c.beginPath();
    for (let k = -2; k <= 2; k++) {
      const a = -Math.PI / 2 + k * 0.38;
      c.moveTo(x + Math.cos(a - 0.17) * r * 0.92, by + Math.sin(a - 0.17) * r * 0.92);
      c.lineTo(x + Math.cos(a) * r * 1.32, by + Math.sin(a) * r * 1.32);
      c.lineTo(x + Math.cos(a + 0.17) * r * 0.92, by + Math.sin(a + 0.17) * r * 0.92);
    }
    c.fill();
    // Eyes looking up at the picture.
    for (const sx of [-1, 1]) {
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(x + sx * r * 0.36, by - r * 0.22, r * 0.24, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(x + sx * r * 0.36, by - r * 0.3, r * 0.11, 0, Math.PI * 2);
      c.fill();
    }
    this.label(x, by + r * 0.34, label, size);
  }

  private cup(x: number, y: number, size: number, color: string, label: string, u: Unit) {
    const c = this.ctx;
    const top = size * 0.82;
    const bot = size * 0.56;
    const hh = size * 0.78;
    const y0 = y - hh / 2;
    const y1 = y + hh / 2;
    const path = () => {
      c.beginPath();
      c.moveTo(x - top / 2, y0);
      c.lineTo(x + top / 2, y0);
      c.lineTo(x + bot / 2, y1);
      c.lineTo(x - bot / 2, y1);
      c.closePath();
    };
    // Glass.
    path();
    c.fillStyle = 'rgba(255,255,255,0.10)';
    c.fill();
    // Contents: an empty cup in the lane shows its color as a band.
    const fill = u.hidden ? 0.35 : Math.max(0.18, (u.cap - u.left) / u.cap);
    c.save();
    path();
    c.clip();
    c.fillStyle = color;
    c.fillRect(x - top, y1 - hh * fill, top * 2, hh * fill);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.fillRect(x - top, y1 - hh * fill, top * 2, Math.max(1, size * 0.04));
    c.restore();
    path();
    c.strokeStyle = u.hidden ? '#8a8796' : color;
    c.lineWidth = Math.max(2, size * 0.06);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 1;
    c.stroke();
    this.label(x, y + hh * 0.12, label, size);
  }

  private label(x: number, y: number, text: string, size: number) {
    const c = this.ctx;
    c.font = `800 ${Math.round(size * 0.3)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = Math.max(2, size * 0.07);
    c.strokeStyle = 'rgba(0,0,0,0.75)';
    c.strokeText(text, x, y);
    c.fillStyle = '#fff';
    c.fillText(text, x, y);
  }
}

export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

/** Draws a whole picture into a canvas (menus, previews and the win reveal). */
export function drawPicture(canvas: HTMLCanvasElement, pic: { w: number; h: number; palette: string[]; cells: Int16Array; tones?: Int32Array }, progress = 1) {
  const { w, h } = pic;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const shown = Math.ceil(h * progress);
  const rgb = pic.palette.map((c) => parseInt(c.slice(1), 16));
  for (let y = h - shown; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = pic.cells[y * w + x];
      if (v < 0) continue;
      const o = (y * w + x) * 4;
      const t = pic.tones ? pic.tones[y * w + x] : -1;
      const c = t >= 0 ? t : rgb[v];
      img.data[o] = c >> 16;
      img.data[o + 1] = (c >> 8) & 255;
      img.data[o + 2] = c & 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}
