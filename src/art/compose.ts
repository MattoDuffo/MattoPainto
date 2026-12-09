import { Picture } from '../engine/game';
import { pick, randInt, Rng, shuffle } from '../engine/rng';
import { Subject, subjectByName } from './subjects';

export interface Theme {
  name: string;
  bg: string[]; // background colors, most used first
  acc: string[]; // extra background accents for the most colorful levels
  o: string;
  fg: string[]; // a, b, c, d
  sprites: string[];
  backgrounds: Bg[];
}

type Bg = 'bands' | 'rays' | 'sunset' | 'checker' | 'rings' | 'split' | 'stars';

export const THEMES: Theme[] = [
  {
    name: 'Garage',
    bg: ['#2b1d14', '#5a3820', '#8a5a2b', '#6e2f1f', '#3d4a3a'],
    acc: ['#2f6f9f', '#d9d4c0'],
    o: '#120c08',
    fg: ['#e8b04a', '#c0392b', '#f5e6c8', '#3fa34d'],
    sprites: ['Guitar', 'Amp', 'Cassette', 'Pick', 'Microphone', 'Vinyl', 'Stage', 'Band'],
    backgrounds: ['bands', 'checker', 'rings', 'split'],
  },
  {
    name: 'Metal',
    bg: ['#0d0d10', '#2a2a33', '#4a0d14', '#1f2b3a', '#5c5c66'],
    acc: ['#7a1fa2', '#3c8dbc'],
    o: '#000000',
    fg: ['#cfd3da', '#b00020', '#ff6a00', '#ffd400'],
    sprites: ['Skull', 'Lightning', 'Flames', 'Crown', 'Guitar', 'Eye', 'Band'],
    backgrounds: ['rays', 'bands', 'split', 'stars'],
  },
  {
    name: 'Punk',
    bg: ['#ff2d95', '#141414', '#00d9e8', '#7b2cbf', '#2b2bff'],
    acc: ['#ff0033', '#8d99ae'],
    o: '#0a0a0a',
    fg: ['#fff200', '#ffffff', '#39ff14', '#ff6a00'],
    sprites: ['Spray Can', 'Heart', 'Skull', 'Rock Star', 'Lightning', 'Pick', 'Band'],
    backgrounds: ['checker', 'split', 'rays', 'bands'],
  },
  {
    name: 'Synthwave',
    bg: ['#1a0b3d', '#45127a', '#ff3c8e', '#0f3d7a', '#ff8a3d'],
    acc: ['#3cff9e', '#ffffff'],
    o: '#0b0420',
    fg: ['#ffd319', '#ff2975', '#00f0ff', '#8c1eff'],
    sprites: ['Palm Sunset', 'Vinyl', 'Headphones', 'Robot', 'Rock Star', 'Cassette', 'Band'],
    backgrounds: ['sunset', 'sunset', 'stars', 'rings'],
  },
  {
    name: 'Hip-Hop',
    bg: ['#ffc400', '#1b1b1b', '#ff6b00', '#5b2a86', '#8d6e63'],
    acc: ['#ff4fa3', '#9ad0ff'],
    o: '#111111',
    fg: ['#00b4ff', '#e10600', '#ffffff', '#00c853'],
    sprites: ['Boombox', 'Crown', 'Microphone', 'Headphones', 'Spray Can', 'Vinyl', 'Band'],
    backgrounds: ['bands', 'checker', 'rays', 'split'],
  },
  {
    name: 'Festival',
    bg: ['#14213d', '#2a9d8f', '#e9c46a', '#8338ec', '#ff006e'],
    acc: ['#3a86ff', '#ffafcc'],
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

/**
 * Draws an original picture of size w×h in the given theme.
 *
 * Every pixel gets two colors: a base color, which is what it plays as, and a
 * tone, which is what you see. Shading, gradients and dithering only change
 * the tone, so the picture can be richly detailed while the puzzle keeps to
 * the level's color budget.
 */
export function composeArt(theme: Theme, w: number, h: number, rng: Rng, layers = 4, only?: string, colors = 9): Art {
  const fg = shuffle(rng, theme.fg.slice());
  const bgCols = shuffle(rng, theme.bg.slice(0, 3)).concat(theme.bg.slice(3));
  const acc = shuffle(rng, theme.acc.slice());
  // Plan the playable palette to fit the budget instead of merging colors
  // afterwards, which would melt the subject into the background.
  const nb = colors <= 4 ? 1 : colors <= 6 ? 2 : colors <= 8 ? 3 : colors <= 10 ? 4 : 5; // background
  const nf = Math.max(1, Math.min(4, colors - nb - 1)); // subject colors besides the outline
  const na = Math.max(0, Math.min(acc.length, colors - nb - nf - 1)); // background accents
  const roles: Record<string, string> = { o: theme.o, a: fg[0], b: fg[1], c: fg[2], d: fg[3] };
  // Roles the budget can't afford share a color already in use, but keep
  // their own tone so the detail still shows.
  const shift: Record<string, number> = {};
  const fallback: Record<string, string> = { b: 'o', c: nf >= 2 ? 'b' : 'a', d: nf >= 3 ? 'c' : nf >= 2 ? 'b' : 'a' };
  ['b', 'c', 'd'].slice(nf - 1).forEach((k, i) => {
    roles[k] = roles[fallback[k]];
    shift[k] = fallback[k] === 'o' ? 0.3 : [0.3, -0.3, 0.18][i];
  });
  // From 8 layers on, the subject's own colors also turn up in the background,
  // so the same color sits in several separate places.
  const extra = Math.max(0, Math.min(nf, Math.floor((layers - 6) / 2)));
  const lp = [...bgCols.slice(0, nb), ...acc.slice(0, na), ...fg.slice(0, extra), ...(layers >= 14 ? [theme.o] : [])];
  const out: Rgb = new Array(w * h).fill(bgCols[0]);
  const sh: Rgb = new Array(w * h).fill(bgCols[0]);
  const subject = subjectByName(only ?? pick(rng, theme.sprites));
  const bg: Bg = subject.name === 'Palm Sunset' ? 'sunset' : subject.name === 'Stage' ? pick(rng, ['rays', 'stars'] as Bg[]) : pick(rng, theme.backgrounds);
  drawBackground(out, sh, w, h, bg, lp, layers, roles, rng);
  const params = subject.setup?.(rng) ?? {};
  drawSubject(out, sh, w, h, subject, params, roles, shift);
  return { pic: toPicture(out, w, h, sh), name: subject.title?.(params) ?? subject.name };
}

/** Lighter (amt > 0) or darker (amt < 0) version of a hex color, as hex. */
function tone(hex: string, amt: number): string {
  if (amt === 0) return hex;
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  return '#' + [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map((c) => c.toString(16).padStart(2, '0')).join('');
}

// 4×4 ordered dither, so gradients come out as crisp pixel-art steps.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/** A gradient tone: g runs 0 (lit) to 1 (shaded), snapped to `steps` dithered levels. */
function shade(hex: string, g: number, x: number, y: number, strength = 0.2, steps = 4): string {
  const v = Math.max(0, Math.min(1, g)) * (steps - 1);
  const lo = Math.floor(v);
  const lvl = Math.min(steps - 1, lo + (v - lo > BAYER[(y & 3) * 4 + (x & 3)] ? 1 : 0));
  return tone(hex, strength / 2 - (strength * lvl) / (steps - 1));
}

function roleTone(role: string, roles: Record<string, string>, shift: Record<string, number>): string {
  const base = tone(roles[role[0]], shift[role[0]] ?? 0);
  const mod = role.slice(1);
  if (mod === '+') return tone(base, roles.o === roles[role[0]] && !shift[role[0]] ? 0.2 : 0.26);
  if (mod === '-') return tone(base, -0.3);
  return base;
}

/**
 * Draws a subject at full resolution. Ordinary subjects sit centred at 88% of
 * the frame with an outline and a drop shadow; scenes fill the frame. Light
 * comes from the top left.
 */
function drawSubject(out: Rgb, sh: Rgb, w: number, h: number, subject: Subject, params: Record<string, unknown>, roles: Record<string, string>, shift: Record<string, number>) {
  const box = subject.scene ? Math.max(w, h) : Math.min(w, h) * 0.88;
  const ox = (w - box) / 2;
  const oy = (h - box) / 2;
  const role: (string | null)[] = new Array(w * h).fill(null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      role[y * w + x] = subject.draw(((x + 0.5 - ox) / box) * 100, ((y + 0.5 - oy) / box) * 100, params);
    }
  }
  if (!subject.scene) {
    const t = Math.max(1, Math.round(w / 64));
    const shadow = Math.max(2, Math.round(w / 40));
    const has = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && role[y * w + x] !== null;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (has(x, y)) continue;
        const i = y * w + x;
        let edge = false;
        for (let dy = -t; dy <= t && !edge; dy++) for (let dx = -t; dx <= t && !edge; dx++) edge = has(x + dx, y + dy);
        if (edge) out[i] = sh[i] = roles.o;
        // The drop shadow darkens whatever is behind it; it plays as that color.
        else if (has(x - shadow, y - shadow)) sh[i] = tone(sh[i], -0.5);
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = role[i];
      if (!r) continue;
      out[i] = roles[r[0]];
      // A soft top-to-bottom falloff on top of the drawn lighting.
      const v = ((y + 0.5 - oy) / box) * 100;
      sh[i] = r[0] === 'o' && !shift.o ? roleTone(r, roles, shift) : shade(roleTone(r, roles, shift), v / 100, x, y, 0.1, 3);
    }
  }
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
function drawBackground(out: Rgb, sh: Rgb, w: number, h: number, kind: Bg, lp: string[], layers: number, roles: Record<string, string>, rng: Rng) {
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
      let g = y / h; // where this pixel sits in its band: 0 lit .. 1 shaded
      switch (kind) {
        case 'bands': {
          const yy = y + Math.sin((x / w) * Math.PI * 2 * waves + phase) * amp;
          c = cols[Math.max(0, Math.min(L - 1, Math.floor((yy / h) * L)))];
          g = ((yy / h) * L) % 1;
          break;
        }
        case 'rays': {
          const a = Math.atan2(y - cy, x - cx);
          const f = ((a + Math.PI) / (2 * Math.PI)) * L * 2;
          c = cols[Math.floor(f) % (L * 2)];
          g = 0.6 * (f % 1) + 0.6 * (Math.hypot(x - cx, y - cy) / maxR) - 0.1;
          break;
        }
        case 'checker': {
          const n = Math.max(2, Math.ceil(L / 2) + 1);
          const sx = Math.floor((x / w) * n);
          const sy = Math.floor((y / h) * n);
          c = cols[(sx + sy * 3) % cols.length];
          g = ((((x / w) * n) % 1) + (((y / h) * n) % 1)) / 2;
          break;
        }
        case 'rings': {
          const d = Math.hypot(x - cx, y - cy);
          c = cols[Math.min(cols.length - 1, Math.floor((d / maxR) * L))];
          g = 1 - (((d / maxR) * L) % 1);
          break;
        }
        case 'split': {
          const t = (x + y) / (w + h - 2);
          const yy = t + Math.sin(t * Math.PI * 2 * waves + phase) * 0.03;
          c = cols[Math.max(0, Math.min(L - 1, Math.floor(yy * L)))];
          g = (yy * L) % 1;
          break;
        }
        case 'stars': {
          const n = Math.max(2, Math.ceil(L / 2));
          c = cols[Math.min(n - 1, Math.floor((y / h) * n))];
          g = ((y / h) * n) % 1;
          break;
        }
        case 'sunset': {
          const horizon = Math.floor(h * 0.62);
          if (y < horizon) {
            const n = Math.max(3, Math.ceil(L / 2));
            c = cols[Math.min(n - 1, Math.floor((y / horizon) * n))];
            g = 1 - (((y / horizon) * n) % 1);
            const r = w * 0.3;
            const d = Math.hypot(x - cx, y - horizon);
            const stripe = Math.max(2, Math.round(h / 40));
            if (d < r && !(y > horizon - r * 0.6 && Math.floor((horizon - y) / stripe) % 3 === 0)) {
              c = y < horizon - r * 0.5 ? roles.a : roles.b;
              g = (y - (horizon - r)) / r;
            }
          } else {
            const gy = y - horizon;
            const step = Math.max(3, Math.round(h / 30));
            const line = gy % step < Math.max(1, step / 3) || Math.abs(((x - cx) * step) / (gy + step)) % (step + 1) < 1.2;
            c = line ? roles.d : roles.o;
            g = line ? 1 - gy / (h - horizon) : 0.5;
          }
          break;
        }
      }
      out[y * w + x] = c;
      sh[y * w + x] = c === roles.o && kind !== 'sunset' ? c : shade(c, g, x, y);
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
        if (X >= 0 && Y >= 0 && X < w && Y < h) {
          out[Y * w + X] = roles.c;
          sh[Y * w + X] = tone(roles.c, dx || dy ? -0.15 : 0.35);
        }
      }
    }
  }
}

export function toPicture(out: Rgb, w: number, h: number, sh?: Rgb): Picture {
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
  const tones = sh ? Int32Array.from(sh, (c) => parseInt(c.slice(1), 16)) : undefined;
  return { w, h, palette, cells, tones };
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
/** `shiftTones`: merged blocks' tones move with their color (drawn art) or stay as they are (paintings, photos). */
export function reduceColors(pic: Picture, k: number, minDist = 45, shiftTones = true, groups?: number[]): Picture {
  const palette = pic.palette.slice();
  const cells = pic.cells.slice();
  const before = pic.cells;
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
        if (!alive[j] || (groups && groups[i] !== groups[j])) continue;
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
  // A merged block keeps its shading, moved over to its new color.
  let tones: Int32Array | undefined;
  if (pic.tones) {
    tones = pic.tones.slice();
    const rgb = palette.map((c) => parseInt(c.slice(1), 16));
    for (let i = 0; shiftTones && i < cells.length; i++) {
      if (cells[i] < 0 || cells[i] === before[i] || tones[i] < 0) continue;
      const from = rgb[before[i]];
      const to = rgb[cells[i]];
      const t = tones[i];
      const ch = (s: number) => Math.max(0, Math.min(255, ((t >> s) & 255) + ((to >> s) & 255) - ((from >> s) & 255))) << s;
      tones[i] = ch(16) | ch(8) | ch(0);
    }
  }
  for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) cells[i] = remap.get(cells[i])!;
  return fitTones({ w: pic.w, h: pic.h, palette: outPal, cells, tones });
}

const hexOf = (n: number) => '#' + n.toString(16).padStart(6, '0');

/**
 * Cuts a shaded picture to k playable colors, as finely as the budget allows.
 * First the base colors (subject, background) are kept apart as in
 * reduceColors. If there is budget left, shades of the same base become
 * playable colors of their own (a highlight, a shadow), so each cup only takes
 * a narrow range of tones. Shades never merge across base colors.
 */
export function refineColors(pic: Picture, k: number, minDist = 45): Picture {
  const base = reduceColors(pic, k, minDist);
  if (!base.tones || base.palette.length >= k) return base;
  const index = new Map<number, number>();
  const palette: string[] = [];
  const groups: number[] = [];
  const cells = new Int16Array(base.cells.length);
  for (let i = 0; i < cells.length; i++) {
    const c = base.cells[i];
    if (c < 0) {
      cells[i] = -1;
      continue;
    }
    const key = base.tones[i] * 64 + c;
    let j = index.get(key);
    if (j === undefined) {
      j = palette.length;
      index.set(key, j);
      palette.push(hexOf(base.tones[i]));
      groups.push(c);
    }
    cells[i] = j;
  }
  return reduceColors({ w: pic.w, h: pic.h, palette, cells, tones: base.tones }, k, minDist, false, groups);
}

/**
 * Keeps every tone recognisably its own color: a tone that looks closer to
 * another playable color than to its own is pulled back toward its own.
 */
export function fitTones(pic: Picture): Picture {
  if (!pic.tones) return pic;
  const tones = pic.tones.slice();
  const pal = pic.palette;
  const memo = new Map<number, number>();
  for (let i = 0; i < tones.length; i++) {
    const c = pic.cells[i];
    if (c < 0 || tones[i] < 0) continue;
    const key = tones[i] * 64 + c;
    let out = memo.get(key);
    if (out === undefined) {
      out = tones[i];
      const base = parseInt(pal[c].slice(1), 16);
      for (let k = 1; k <= 10; k++) {
        const own = colorDist(hexOf(out), pal[c]);
        let other = Infinity;
        for (let j = 0; j < pal.length; j++) if (j !== c) other = Math.min(other, colorDist(hexOf(out), pal[j]));
        if (own < other * 0.7) break;
        const f = 1 - k / 10;
        const t = tones[i];
        const mix = (s: number) => Math.round(((base >> s) & 255) * (1 - f) + ((t >> s) & 255) * f) << s;
        out = mix(16) | mix(8) | mix(0);
      }
      memo.set(key, out);
    }
    tones[i] = out;
  }
  return { ...pic, tones };
}
