import { Picture } from '../engine/game';
import { pick, randInt, Rng, shuffle } from '../engine/rng';
import { Subject, subjectByName } from './subjects';

export interface Theme {
  name: string;
  bg: string[];
  o: string;
  fg: string[]; // a, b, c, d
  sprites: string[];
  backgrounds: Bg[];
}

type Bg = 'bands' | 'rays' | 'sunset' | 'checker' | 'rings' | 'split' | 'stars';

export const THEMES: Theme[] = [
  {
    name: 'Garage',
    bg: ['#2b1d14', '#5a3820', '#8a5a2b'],
    o: '#120c08',
    fg: ['#e8b04a', '#c0392b', '#f5e6c8', '#3fa34d'],
    sprites: ['Guitar', 'Amp', 'Cassette', 'Pick', 'Microphone', 'Vinyl', 'Stage', 'Band'],
    backgrounds: ['bands', 'checker', 'rings', 'split'],
  },
  {
    name: 'Metal',
    bg: ['#0d0d10', '#2a2a33', '#4a0d14'],
    o: '#000000',
    fg: ['#cfd3da', '#b00020', '#ff6a00', '#ffd400'],
    sprites: ['Skull', 'Lightning', 'Flames', 'Crown', 'Guitar', 'Eye', 'Band'],
    backgrounds: ['rays', 'bands', 'split', 'stars'],
  },
  {
    name: 'Punk',
    bg: ['#ff2d95', '#141414', '#00d9e8'],
    o: '#0a0a0a',
    fg: ['#fff200', '#ffffff', '#39ff14', '#ff6a00'],
    sprites: ['Spray Can', 'Heart', 'Skull', 'Rock Star', 'Lightning', 'Pick', 'Band'],
    backgrounds: ['checker', 'split', 'rays', 'bands'],
  },
  {
    name: 'Synthwave',
    bg: ['#1a0b3d', '#45127a', '#ff3c8e'],
    o: '#0b0420',
    fg: ['#ffd319', '#ff2975', '#00f0ff', '#8c1eff'],
    sprites: ['Palm Sunset', 'Vinyl', 'Headphones', 'Robot', 'Rock Star', 'Cassette', 'Band'],
    backgrounds: ['sunset', 'sunset', 'stars', 'rings'],
  },
  {
    name: 'Hip-Hop',
    bg: ['#ffc400', '#1b1b1b', '#ff6b00'],
    o: '#111111',
    fg: ['#00b4ff', '#e10600', '#ffffff', '#00c853'],
    sprites: ['Boombox', 'Crown', 'Microphone', 'Headphones', 'Spray Can', 'Vinyl', 'Band'],
    backgrounds: ['bands', 'checker', 'rays', 'split'],
  },
  {
    name: 'Festival',
    bg: ['#14213d', '#2a9d8f', '#e9c46a'],
    o: '#0a1020',
    fg: ['#f4a261', '#e76f51', '#ffffff', '#8ac926'],
    sprites: ['Drum Kit', 'Rock Star', 'Heart', 'Ghost', 'Stage', 'Flames', 'Band'],
    backgrounds: ['rings', 'stars', 'rays', 'sunset'],
  },
];

export interface Art {
  pic: Picture;
  name: string;
}

type Rgb = string[]; // css hex per cell

/** Draws an original picture of size w×h in the given theme. */
export function composeArt(theme: Theme, w: number, h: number, rng: Rng, layers = 4, only?: string, colors = 9): Art {
  const fg = shuffle(rng, theme.fg.slice());
  const bgCols = shuffle(rng, theme.bg.slice());
  // Plan the palette to fit the level's color budget instead of merging colors
  // afterwards, which would melt the subject into the background.
  const nb = colors <= 4 ? 1 : colors <= 6 ? 2 : 3; // background colors
  const nf = Math.max(1, Math.min(4, colors - nb - 1)); // subject colors besides outline
  const roles: Record<string, string> = { o: theme.o, a: fg[0], b: fg[1], c: fg[2], d: fg[3] };
  // Roles the budget can't afford borrow a color that's already in use.
  const fallback: Record<string, string> = { b: 'o', c: nf >= 2 ? 'b' : 'a', d: nf >= 3 ? 'c' : nf >= 2 ? 'b' : 'a' };
  for (const k of ['b', 'c', 'd'].slice(nf - 1)) roles[k] = roles[fallback[k] === 'o' ? 'o' : fallback[k]];
  const shades = colors >= 8;
  // From 8 layers on, the subject's own colors also turn up in the background,
  // so the same color sits in several separate places.
  const extra = Math.max(0, Math.min(nf, Math.floor((layers - 6) / 2)));
  const lp = [...bgCols.slice(0, nb), ...fg.slice(0, extra), ...(layers >= 14 ? [theme.o] : [])];
  const out: Rgb = new Array(w * h).fill(bgCols[0]);
  const subject = subjectByName(only ?? pick(rng, theme.sprites));
  const bg: Bg = subject.name === 'Palm Sunset' ? 'sunset' : subject.name === 'Stage' ? pick(rng, ['rays', 'stars'] as Bg[]) : pick(rng, theme.backgrounds);
  drawBackground(out, w, h, bg, lp, layers, roles, rng);
  const params = subject.setup?.(rng) ?? {};
  drawSubject(out, w, h, subject, params, roles, shades);
  return { pic: toPicture(out, w, h), name: subject.title?.(params) ?? subject.name };
}

/** Lighter (amt > 0) or darker (amt < 0) version of a hex color, as hex. */
function tone(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  return '#' + [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map((c) => c.toString(16).padStart(2, '0')).join('');
}

function roleColor(role: string, roles: Record<string, string>, shades: boolean): string {
  const base = roles[role[0]];
  const mod = role.slice(1);
  if (!shades) return base;
  if (mod === '+') return tone(base, roles.o === base ? 0.22 : 0.32);
  if (mod === '-') return tone(base, -0.38);
  return base;
}

/**
 * Draws a subject at full resolution. Ordinary subjects sit centred at 88% of
 * the frame with a two-pixel outline and a drop shadow; scenes fill the frame.
 */
function drawSubject(out: Rgb, w: number, h: number, subject: Subject, params: Record<string, unknown>, roles: Record<string, string>, shades: boolean) {
  const box = subject.scene ? Math.max(w, h) : Math.min(w, h) * 0.88;
  const ox = (w - box) / 2;
  const oy = (h - box) / 2;
  const layer: (string | null)[] = new Array(w * h).fill(null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const r = subject.draw(((x + 0.5 - ox) / box) * 100, ((y + 0.5 - oy) / box) * 100, params);
      if (r) layer[y * w + x] = roleColor(r, roles, shades);
    }
  }
  if (!subject.scene) {
    const t = Math.max(1, Math.round(w / 64));
    const shadow = Math.max(2, Math.round(w / 40));
    const has = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && layer[y * w + x] !== null;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (has(x, y)) continue;
        let edge = false;
        for (let dy = -t; dy <= t && !edge; dy++) for (let dx = -t; dx <= t && !edge; dx++) edge = has(x + dx, y + dy);
        if (edge || has(x - shadow, y - shadow)) out[y * w + x] = roles.o;
      }
    }
  }
  for (let i = 0; i < layer.length; i++) if (layer[i]) out[i] = layer[i]!;
}

/** A run of n colors from the palette with no two neighbours the same. */
function layerColors(n: number, lp: string[], rng: Rng): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    let c = pick(rng, lp);
    for (let t = 0; t < 8 && lp.length > 1 && c === out[i - 1]; t++) c = pick(rng, lp);
    out.push(c);
  }
  return out;
}

/**
 * Background in `layers` bands. More layers means the same colors come back in
 * more separate places, which is what makes later levels harder.
 */
function drawBackground(out: Rgb, w: number, h: number, kind: Bg, lp: string[], layers: number, roles: Record<string, string>, rng: Rng) {
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const L = Math.max(2, layers);
  const cols = layerColors(L * 2 + 2, lp, rng);
  const waves = 1 + Math.floor(rng() * 3);
  const amp = rng() * (h / L) * 0.6;
  const phase = rng() * Math.PI * 2;
  const maxR = Math.hypot(cx, cy);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c = cols[0];
      switch (kind) {
        case 'bands': {
          const yy = y + Math.sin((x / w) * Math.PI * 2 * waves + phase) * amp;
          c = cols[Math.max(0, Math.min(L - 1, Math.floor((yy / h) * L)))];
          break;
        }
        case 'rays': {
          const a = Math.atan2(y - cy, x - cx);
          c = cols[Math.floor(((a + Math.PI) / (2 * Math.PI)) * L * 2) % (L * 2)];
          break;
        }
        case 'checker': {
          const n = Math.max(2, Math.ceil(L / 2) + 1);
          const sx = Math.floor((x / w) * n);
          const sy = Math.floor((y / h) * n);
          c = cols[(sx + sy * 3) % cols.length];
          break;
        }
        case 'rings': {
          const d = Math.hypot(x - cx, y - cy);
          c = cols[Math.min(cols.length - 1, Math.floor((d / maxR) * L))];
          break;
        }
        case 'split': {
          const t = (x + y) / (w + h - 2);
          const yy = t + Math.sin(t * Math.PI * 2 * waves + phase) * 0.03;
          c = cols[Math.max(0, Math.min(L - 1, Math.floor(yy * L)))];
          break;
        }
        case 'stars': {
          const n = Math.max(2, Math.ceil(L / 2));
          c = cols[Math.min(n - 1, Math.floor((y / h) * n))];
          break;
        }
        case 'sunset': {
          const horizon = Math.floor(h * 0.62);
          if (y < horizon) {
            const n = Math.max(3, Math.ceil(L / 2));
            c = cols[Math.min(n - 1, Math.floor((y / horizon) * n))];
            const r = w * 0.3;
            const d = Math.hypot(x - cx, y - horizon);
            const stripe = Math.max(2, Math.round(h / 40));
            if (d < r && !(y > horizon - r * 0.6 && Math.floor((horizon - y) / stripe) % 3 === 0)) c = y < horizon - r * 0.5 ? roles.a : roles.b;
          } else {
            const gy = y - horizon;
            const step = Math.max(3, Math.round(h / 30));
            const line = gy % step < Math.max(1, step / 3) || Math.abs(((x - cx) * step) / (gy + step)) % (step + 1) < 1.2;
            c = line ? roles.d : roles.o;
          }
          break;
        }
      }
      out[y * w + x] = c;
    }
  }
  if (kind === 'stars') {
    const n = Math.floor((w * h) / 250);
    const r = Math.max(0, Math.round(w / 100));
    for (let i = 0; i < n; i++) {
      const sx = randInt(rng, 0, w - 1);
      const sy = randInt(rng, 0, h - 1);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const X = sx + dx;
        const Y = sy + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h) out[Y * w + X] = roles.c;
      }
    }
  }
}

export function toPicture(out: Rgb, w: number, h: number): Picture {
  const palette: string[] = [];
  const index = new Map<string, number>();
  const cells = new Int16Array(w * h);
  out.forEach((c, i) => {
    let k = index.get(c);
    if (k === undefined) {
      k = palette.length;
      palette.push(c);
      index.set(c, k);
    }
    cells[i] = k;
  });
  return { w, h, palette, cells };
}

function hexToRgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colorDist(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

/**
 * Cuts the picture down to at most k colors by merging the closest pair (the
 * rarer color is folded into the more common one). Colors that are too alike to
 * tell apart in play are merged even under k.
 */
export function reduceColors(pic: Picture, k: number, minDist = 60): Picture {
  const palette = pic.palette.slice();
  const cells = pic.cells.slice();
  const counts = new Array(palette.length).fill(0);
  for (const c of cells) if (c >= 0) counts[c]++;
  const alive = palette.map((_, i) => counts[i] > 0);

  for (;;) {
    const live = alive.reduce((n, a) => n + (a ? 1 : 0), 0);
    let bi = -1;
    let bj = -1;
    let bd = Infinity;
    for (let i = 0; i < palette.length; i++) {
      if (!alive[i]) continue;
      for (let j = i + 1; j < palette.length; j++) {
        if (!alive[j]) continue;
        const d = colorDist(palette[i], palette[j]);
        if (d < bd) {
          bd = d;
          bi = i;
          bj = j;
        }
      }
    }
    if (bi < 0 || (live <= k && bd >= minDist)) break;
    const [keep, drop] = counts[bi] >= counts[bj] ? [bi, bj] : [bj, bi];
    for (let i = 0; i < cells.length; i++) if (cells[i] === drop) cells[i] = keep;
    counts[keep] += counts[drop];
    counts[drop] = 0;
    alive[drop] = false;
  }

  // Re-index so the palette has no gaps.
  const remap = new Map<number, number>();
  const outPal: string[] = [];
  palette.forEach((c, i) => {
    if (alive[i]) {
      remap.set(i, outPal.length);
      outPal.push(c);
    }
  });
  for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) cells[i] = remap.get(cells[i])!;
  return { w: pic.w, h: pic.h, palette: outPal, cells };
}
