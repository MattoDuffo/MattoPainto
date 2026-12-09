// Original detailed subjects drawn for 128×128 pictures.
//
// Each subject is a function of a point (u, v) in a 100×100 design square that
// returns a color role, or null for "background shows through". Roles are the
// theme colors: o (outline/dark), a (main), b (second), c (light), d (accent),
// with "+" for a lit tone and "-" for a shaded tone. Light comes from the top
// left. Drawing per point keeps curves smooth at any resolution.

import { pick, Rng } from '../engine/rng';
import { BAND_A, BAND_B, FONT } from './sprites';

export type Role = string | null;

export interface Subject {
  name: string;
  scene?: boolean; // fills the whole frame: no outline or drop shadow
  setup?: (rng: Rng) => Record<string, unknown>;
  draw: (u: number, v: number, p: Record<string, unknown>) => Role;
  title?: (p: Record<string, unknown>) => string;
}

// ---------- shape tests ----------

const sq = (x: number) => x * x;
const circ = (u: number, v: number, cx: number, cy: number, r: number) => sq(u - cx) + sq(v - cy) <= r * r;
const ell = (u: number, v: number, cx: number, cy: number, rx: number, ry: number) => sq((u - cx) / rx) + sq((v - cy) / ry) <= 1;
const rect = (u: number, v: number, x0: number, y0: number, x1: number, y1: number) => u >= x0 && u <= x1 && v >= y0 && v <= y1;
function rrect(u: number, v: number, x0: number, y0: number, x1: number, y1: number, r: number) {
  if (!rect(u, v, x0, y0, x1, y1)) return false;
  const cx = Math.max(x0 + r, Math.min(x1 - r, u));
  const cy = Math.max(y0 + r, Math.min(y1 - r, v));
  return sq(u - cx) + sq(v - cy) <= r * r;
}
function seg(u: number, v: number, ax: number, ay: number, bx: number, by: number, t: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const k = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
  return sq(u - ax - k * dx) + sq(v - ay - k * dy) <= t * t;
}
function poly(u: number, v: number, pts: number[]) {
  let inside = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i];
    const yi = pts[i + 1];
    const xj = pts[j];
    const yj = pts[j + 1];
    if (yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Point rotated by `deg` around (cx, cy), to draw tilted things upright. */
function rot(u: number, v: number, cx: number, cy: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [cx + (u - cx) * c - (v - cy) * s, cy + (u - cx) * s + (v - cy) * c];
}
/** Round-object shading: lit top-left, shaded bottom-right. */
function lit(u: number, v: number, cx: number, cy: number, r: number, base: string) {
  const d = ((u - cx) * -0.6 + (v - cy) * -0.8) / r;
  return d > 0.5 ? base + '+' : d < -0.4 ? base + '-' : base;
}
/** Cylinder shading across x. */
function cyl(u: number, x0: number, x1: number, base: string) {
  const t = (u - x0) / (x1 - x0);
  return t < 0.18 ? base + '-' : t < 0.38 ? base + '+' : t > 0.8 ? base + '-' : base;
}
function star(u: number, v: number, cx: number, cy: number, r: number, inner = 0.45, spin = -90) {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = ((spin + i * 36) * Math.PI) / 180;
    const rr = i % 2 ? r * inner : r;
    pts.push(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  return poly(u, v, pts);
}
/** 3×5 pixel-font text: is (u, v) on a letter? */
function text(u: number, v: number, s: string, x0: number, y0: number, cell: number) {
  if (v < y0 || u < x0) return false;
  const col = Math.floor((u - x0) / cell);
  const row = Math.floor((v - y0) / cell);
  if (row > 4) return false;
  const ch = s[Math.floor(col / 4)];
  if (!ch || col % 4 === 3) return false;
  return FONT[ch]?.[row][col % 4] === '#';
}
const textW = (s: string, cell: number) => (s.length * 4 - 1) * cell;

// ---------- subjects ----------

export const SUBJECTS: Subject[] = [
  {
    name: 'Guitar',
    draw(U, V) {
      const [u, v] = rot(50 + (U - 50) * 0.86, 50 + (V - 50) * 0.86, 50, 50, 40);
      // Strings over neck and body.
      for (const sy of [47.6, 49.2, 50.8, 52.4]) if (Math.abs(v - sy) < 0.35 && u > 22 && u < 92) return 'c+';
      // Headstock and tuning pegs.
      if (poly(u, v, [88, 45, 99, 42, 99, 58, 88, 55])) {
        for (const px of [91, 95]) for (const py of [44.5, 55.5]) if (circ(u, v, px, py, 1.4)) return 'c';
        return lit(u, v, 93, 50, 8, 'a');
      }
      // Neck with frets and dot inlays.
      if (rect(u, v, 54, 46.5, 88, 53.5)) {
        if ((u - 54) % 4.2 < 0.6) return 'c';
        if (circ(u, v, 64.5, 50, 0.9) || circ(u, v, 73, 50, 0.9)) return 'c+';
        return v < 48 ? 'b+' : 'b';
      }
      // Body: two bouts and a waist.
      const body = ell(u, v, 28, 50, 22, 21) || ell(u, v, 46, 50, 13, 15) || rect(u, v, 30, 38, 46, 62);
      if (!body) return null;
      if (rect(u, v, 22, 44, 26, 56)) return 'o'; // bridge
      for (const px of [34, 44]) if (rrect(u, v, px, 42, px + 4, 58, 1)) return circ(u, v, px + 2, Math.round(v / 3) * 3, 0.8) ? 'd' : 'o';
      if (circ(u, v, 30, 66, 2.2) || circ(u, v, 37, 67, 2.2)) return 'c'; // knobs
      if (ell(u, v, 36, 57, 13, 8)) return 'c-'; // pickguard
      return lit(u, v, 30, 50, 22, 'a');
    },
  },
  {
    name: 'Skull',
    draw(u, v) {
      const head = ell(u, v, 50, 40, 33, 31) || rrect(u, v, 30, 52, 70, 84, 7);
      if (!head) return null;
      if (seg(u, v, 62, 12, 57, 22, 0.8) || seg(u, v, 57, 22, 63, 30, 0.8)) return 'o'; // crack
      for (const ex of [36, 64]) {
        if (ell(u, v, ex, 47, 10, 11)) return circ(u, v, ex - 2, 44, 2.2) ? 'd' : 'o';
      }
      if (poly(u, v, [50, 56, 44, 67, 56, 67])) return 'o';
      if (rect(u, v, 33, 71, 67, 82)) {
        if (Math.abs(v - 76.5) < 0.8) return 'o';
        if ((u - 33) % 5.7 < 1) return 'o';
        return v < 76 ? 'c+' : 'c';
      }
      if (ell(u, v, 26, 60, 5, 7) || ell(u, v, 74, 60, 5, 7)) return 'a-'; // cheek hollows
      return lit(u, v, 50, 45, 34, 'a');
    },
  },
  {
    name: 'Vinyl',
    draw(u, v) {
      const r = Math.hypot(u - 50, v - 50);
      if (r > 47) return null;
      if (r < 2.2) return null;
      if (r < 6) return 'o';
      if (r < 17) {
        if (star(u, v, 50, 50, 9, 0.45)) return 'd';
        return r > 15.5 ? 'b-' : 'b';
      }
      const a = (Math.atan2(v - 50, u - 50) * 180) / Math.PI;
      const shine = (a > -150 && a < -120) || (a > 30 && a < 60);
      const groove = Math.floor(r * 1.1) % 3 === 0;
      if (r > 45.5) return 'o';
      return shine ? (groove ? 'o+' : 'c-') : groove ? 'o+' : 'o';
    },
  },
  {
    name: 'Cassette',
    draw(u, v) {
      if (!rrect(u, v, 5, 20, 95, 80, 4)) return null;
      for (const [sx, sy] of [[9, 24], [91, 24], [9, 76], [91, 76], [50, 24]]) if (circ(u, v, sx, sy, 1.3)) return 'o';
      if (poly(u, v, [22, 80, 78, 80, 74, 68, 26, 68])) {
        for (const hx of [34, 66]) if (circ(u, v, hx, 74, 2.2)) return 'o';
        return 'a-';
      }
      if (rrect(u, v, 13, 27, 87, 64, 2)) {
        if (rrect(u, v, 29, 41, 71, 58, 3)) {
          for (const rx of [39, 61]) {
            const d = Math.hypot(u - rx, v - 49.5);
            if (d < 7) {
              if (d < 2.6) return 'o';
              const ang = Math.atan2(v - 49.5, u - rx);
              return Math.floor((ang / Math.PI) * 3 + 6) % 2 ? 'c' : 'c-';
            }
          }
          if (rect(u, v, 46, 46, 54, 53)) return 'b-'; // tape
          return 'o';
        }
        if (rect(u, v, 13, 30, 87, 33)) return 'b';
        if (rect(u, v, 13, 35, 87, 37)) return 'd';
        return 'c+';
      }
      return lit(u, v, 50, 50, 50, 'a');
    },
  },
  {
    name: 'Amp',
    draw(u, v) {
      if (!rrect(u, v, 8, 6, 92, 94, 4)) return null;
      if (rect(u, v, 13, 11, 87, 30)) {
        if (rrect(u, v, 40, 13, 60, 19, 1.5)) return 'd';
        for (let k = 0; k < 6; k++) {
          const kx = 20 + k * 12;
          if (circ(u, v, kx, 24.5, 3.6)) return seg(u, v, kx, 24.5, kx - 1.6, 21.6, 0.7) ? 'o' : lit(u, v, kx, 24.5, 3.6, 'c');
        }
        return v < 13 ? 'a+' : 'a';
      }
      if (rect(u, v, 13, 34, 87, 89)) {
        for (const sx of [32, 68]) {
          const d = Math.hypot(u - sx, v - 61.5);
          if (d < 17) {
            if (d < 4) return lit(u, v, sx, 61.5, 4, 'c');
            if (d > 15.5) return 'o';
            return Math.floor(d) % 3 === 0 ? 'b-' : 'b';
          }
        }
        return (Math.floor(u / 1.6) + Math.floor(v / 1.6)) % 2 ? 'b-' : 'o';
      }
      return 'o+';
    },
  },
  {
    name: 'Microphone',
    draw(u, v) {
      if (ell(u, v, 50, 30, 21, 25)) {
        const mesh = (u + 100) % 4.5 < 1 || (v + 100) % 4.5 < 1;
        const s = lit(u, v, 50, 30, 22, 'c');
        return mesh ? s.replace('c', 'o') : s;
      }
      if (rect(u, v, 31, 50, 69, 57)) return v < 52 ? 'd+' : 'd';
      if (poly(u, v, [33, 57, 67, 57, 59, 88, 41, 88])) {
        if (rrect(u, v, 47, 64, 53, 74, 1)) return 'd';
        return cyl(u, 33, 67, 'a');
      }
      if (rect(u, v, 47, 88, 53, 92)) return 'o';
      if (ell(u, v, 50, 94, 18, 4)) return 'o+';
      return null;
    },
  },
  {
    name: 'Lightning',
    draw(u, v) {
      const outer = [58, 2, 22, 54, 46, 54, 34, 98, 80, 40, 54, 40, 70, 2];
      const inner = [57, 8, 30, 50, 51, 50, 42, 84, 72, 44, 48, 44, 63, 8];
      if (poly(u, v, inner)) return u + v < 80 ? 'd+' : 'd';
      if (poly(u, v, outer)) return 'a';
      for (const [x, y, r] of [[18, 22, 3], [84, 70, 2.5], [86, 18, 2], [16, 82, 2]]) {
        if (seg(u, v, x - r * 2, y, x + r * 2, y, 0.8) || seg(u, v, x, y - r * 2, x, y + r * 2, 0.8)) return 'c';
      }
      return null;
    },
  },
  {
    name: 'Flames',
    setup: (rng) => ({ seed: rng() * 100 }),
    draw(u, v, p) {
      const seed = p.seed as number;
      // Height of the fire at this column: a few wavy tongues.
      const tongue = (x: number, scale: number) =>
        scale * (60 + 18 * Math.sin(x * 0.19 + seed) + 12 * Math.sin(x * 0.41 + seed * 2) + 8 * Math.sin(x * 0.83 + seed * 3)) * (1 - sq((x - 50) / 54));
      const base = 96;
      const h = (k: number) => base - tongue(u, k);
      if (v > base || u < 2 || u > 98) return null;
      if (v > h(0.42)) return 'c+';
      if (v > h(0.62)) return 'd';
      if (v > h(0.82)) return 'a';
      if (v > h(1)) return 'b';
      return null;
    },
  },
  {
    name: 'Headphones',
    draw(u, v) {
      const r = Math.hypot(u - 50, v - 52);
      if (v < 54 && r > 36 && r < 43) return r < 38 ? 'a+' : 'a';
      if (v < 54 && r >= 43 && r < 45) return 'o';
      for (const [x0, x1] of [[8, 28], [72, 92]]) {
        if (rrect(u, v, x0, 46, x1, 86, 6)) {
          const inner = x0 < 50 ? rrect(u, v, x1 - 7, 50, x1, 82, 3) : rrect(u, v, x0, 50, x0 + 7, 82, 3);
          if (inner) return 'b';
          if (rrect(u, v, x0 + 4, 58, x1 - 4, 74, 2)) return 'd';
          return cyl(u, x0, x1, 'a');
        }
        if (rect(u, v, (x0 + x1) / 2 - 2, 38, (x0 + x1) / 2 + 2, 46)) return 'c';
      }
      return null;
    },
  },
  {
    name: 'Boombox',
    draw(u, v) {
      const hr = Math.hypot(u - 50, v - 30);
      if (v < 26 && hr > 20 && hr < 25 && u > 28 && u < 72) return 'o';
      if (seg(u, v, 82, 24, 96, 2, 0.9)) return 'c';
      if (!rrect(u, v, 3, 24, 97, 88, 5)) return null;
      for (const sx of [24, 76]) {
        const d = Math.hypot(u - sx, v - 61);
        if (d < 18) {
          if (d > 16.5) return 'o';
          if (d < 4) return lit(u, v, sx, 61, 4, 'c');
          if (d < 6) return 'o';
          return Math.floor(d / 2) % 2 ? 'b' : 'b-';
        }
      }
      if (rrect(u, v, 41, 52, 59, 78, 2)) return rect(u, v, 45, 58, 55, 66) ? 'c-' : 'o';
      if (rect(u, v, 38, 40, 62, 47)) return (u * 2) % 5 < 1 ? 'd' : 'd+';
      if (rect(u, v, 38, 30, 62, 36)) return Math.floor((u - 38) / 4) % 2 ? 'c' : 'd';
      return v < 30 ? 'a+' : v > 84 ? 'a-' : 'a';
    },
  },
  {
    name: 'Drum Kit',
    draw(u, v) {
      // Cymbals on stands.
      for (const [cx, cy] of [[16, 20], [84, 16]]) {
        if (ell(u, v, cx, cy, 15, 3.2)) return v < cy ? 'd+' : 'd';
        if (seg(u, v, cx, cy, cx, 95, 0.8)) return 'o+';
      }
      // Toms.
      for (const tx of [32, 68]) {
        if (ell(u, v, tx, 31, 11, 4)) return 'c';
        if (rect(u, v, tx - 11, 31, tx + 11, 43) || ell(u, v, tx, 43, 11, 4)) return cyl(u, tx - 11, tx + 11, 'b');
      }
      // Bass drum.
      const d = Math.hypot(u - 50, v - 68);
      if (d < 28) {
        if (d > 26) return 'o';
        if (d > 23.5) return 'b';
        if (star(u, v, 50, 68, 12, 0.42)) return 'd';
        if (d < 15 && d > 13.5) return 'b';
        return lit(u, v, 50, 68, 26, 'c');
      }
      return null;
    },
  },
  {
    name: 'Robot',
    draw(u, v) {
      if (seg(u, v, 50, 4, 50, 16, 1)) return 'o';
      if (circ(u, v, 50, 4, 3.5)) return 'd';
      if (rrect(u, v, 6, 38, 16, 62, 3) || rrect(u, v, 84, 38, 94, 62, 3)) return 'b';
      if (!rrect(u, v, 14, 16, 86, 84, 10)) return null;
      for (const ex of [34, 66]) {
        const d = Math.hypot(u - ex, v - 42);
        if (d < 11) return d < 4 ? 'c+' : d < 8 ? 'd' : 'o';
      }
      if (rrect(u, v, 28, 60, 72, 74, 3)) return (u - 28) % 6 < 1.2 || Math.abs(v - 67) < 0.7 ? 'o' : 'c';
      for (const [bx, by] of [[22, 22], [78, 22], [22, 78], [78, 78]]) if (circ(u, v, bx, by, 2)) return 'o';
      return lit(u, v, 50, 50, 40, 'a');
    },
  },
  {
    name: 'Crown',
    draw(u, v) {
      if (rect(u, v, 12, 64, 88, 84)) {
        for (const [gx, col] of [[25, 'b'], [50, 'd'], [75, 'b']] as const) if (ell(u, v, gx, 74, 5, 6)) return lit(u, v, gx, 74, 5, col);
        return v < 68 ? 'a+' : v > 80 ? 'a-' : 'a';
      }
      for (const [tx, ty] of [[12, 22], [31, 34], [50, 14], [69, 34], [88, 22]]) if (circ(u, v, tx, ty, 4.2)) return lit(u, v, tx, ty, 4, 'c');
      if (poly(u, v, [12, 64, 12, 24, 31, 46, 50, 16, 69, 46, 88, 24, 88, 64])) return u < 50 ? 'a+' : 'a';
      return null;
    },
  },
  {
    name: 'Heart',
    setup: (rng) => ({ word: pick(rng, ['ROCK', 'LOUD', 'LIVE', 'ENCORE', 'RIOT', 'AMPED']) }),
    title: (p) => `${(p.word as string)[0]}${(p.word as string).slice(1).toLowerCase()} Heart`,
    draw(u, v, p) {
      const word = p.word as string;
      // Banner across the heart.
      if (rect(u, v, 6, 46, 94, 62)) {
        const cell = Math.min(2.6, 78 / (word.length * 4 - 1));
        if (text(u, v, word, 50 - textW(word, cell) / 2, 54 - cell * 2.5, cell)) return 'o';
        return v < 49 ? 'c+' : 'c';
      }
      if (poly(u, v, [6, 46, 0, 50, 6, 54]) || poly(u, v, [94, 46, 100, 58, 94, 62])) return 'c-';
      const heart = circ(u, v, 30, 32, 22) || circ(u, v, 70, 32, 22) || poly(u, v, [9, 40, 91, 40, 50, 94]);
      if (!heart) return null;
      if (ell(u, v, 26, 24, 7, 4)) return 'a+';
      return lit(u, v, 50, 45, 42, 'a');
    },
  },
  {
    name: 'Eye',
    draw(u, v) {
      const almond = circ(u, v, 50, 96, 66) && circ(u, v, 50, 4, 66);
      for (let k = -3; k <= 3; k++) {
        const ax = 50 + k * 11;
        if (seg(u, v, ax, 28 + Math.abs(k) * 2.5, ax + k * 3, 14 + Math.abs(k) * 4, 1.2)) return 'o';
      }
      if (!almond) return null;
      const d = Math.hypot(u - 50, v - 50);
      if (d < 20) {
        if (circ(u, v, 44, 43, 4)) return 'c+';
        if (d < 8) return 'o';
        const ang = Math.atan2(v - 50, u - 50);
        return Math.floor(ang * 5) % 2 ? 'b' : 'b-';
      }
      return Math.abs(v - 50) > 15 ? 'c-' : 'c';
    },
  },
  {
    name: 'Spray Can',
    draw(u, v) {
      for (const [dx, dy, r] of [[78, 14, 4], [86, 22, 3], [90, 10, 2.5], [72, 6, 2], [94, 30, 1.6]]) if (circ(u, v, dx, dy, r)) return 'd';
      if (rect(u, v, 46, 4, 54, 10)) return 'o';
      if (poly(u, v, [36, 22, 64, 22, 58, 10, 42, 10])) return 'c';
      if (rrect(u, v, 30, 22, 70, 94, 5)) {
        if (rect(u, v, 30, 40, 70, 76)) {
          if (star(u, v, 50, 58, 12, 0.45)) return 'd';
          return cyl(u, 30, 70, 'b');
        }
        return cyl(u, 30, 70, 'a');
      }
      for (const [x, len] of [[36, 4], [52, 6], [63, 3]]) if (rect(u, v, x, 94, x + 2.4, 94 + len) || circ(u, v, x + 1.2, 94 + len, 1.6)) return 'b';
      return null;
    },
  },
  {
    name: 'Ghost',
    draw(u, v) {
      const wave = 84 + Math.sin(u * 0.42) * 5;
      const body = (circ(u, v, 50, 40, 32) || rect(u, v, 18, 40, 82, wave)) && u >= 18 && u <= 82;
      if (!body) return null;
      for (const ex of [38, 62]) if (ell(u, v, ex, 42, 6, 8)) return circ(u, v, ex - 2, 39, 2) ? 'c+' : 'o';
      if (ell(u, v, 50, 62, 7, 5)) return 'o';
      if (ell(u, v, 30, 56, 5, 3) || ell(u, v, 70, 56, 5, 3)) return 'd';
      return lit(u, v, 50, 45, 36, 'a');
    },
  },
  {
    name: 'Rock Star',
    draw(u, v) {
      if (!star(u, v, 50, 54, 47, 0.45)) return null;
      // Bevel: each point has a lit and a shaded half.
      const ang = (Math.atan2(v - 54, u - 50) * 180) / Math.PI + 90;
      const k = Math.floor((((ang % 360) + 360) % 360) / 36);
      if (circ(u, v, 50, 54, 10)) return 'd';
      return k % 2 ? 'a-' : k < 5 ? 'a+' : 'a';
    },
  },
  {
    name: 'Pick',
    draw(u, v) {
      // Rounded triangle: wide top, soft point at the bottom.
      const shape =
        (circ(u, v, 50, 30, 26) && v < 40) ||
        circ(u, v, 26, 34, 18) ||
        circ(u, v, 74, 34, 18) ||
        poly(u, v, [9, 38, 91, 38, 56, 92, 44, 92]) ||
        circ(u, v, 50, 88, 7);
      if (!shape || v < 10) return null;
      if (seg(u, v, 50, 30, 50, 62, 1) || seg(u, v, 34, 46, 66, 46, 1)) return 'c';
      if (Math.hypot(u - 50, v - 46) < 20 && Math.hypot(u - 50, v - 46) > 18) return 'c';
      return lit(u, v, 50, 42, 40, 'a');
    },
  },
  {
    name: 'Palm Sunset',
    scene: true,
    draw(u, v) {
      // Two ranges of mountains and a palm, over the sunset background.
      const m1 = 62 - 14 * Math.abs(Math.sin(u * 0.07 + 0.5)) - 6 * Math.abs(Math.sin(u * 0.19));
      const m2 = 66 - 8 * Math.abs(Math.sin(u * 0.11 + 2));
      if (v < 70) {
        if (seg(u, v, 80, 70, 74, 30, 1.6)) return 'o';
        for (const a of [-160, -125, -60, -20, -95]) {
          const r = (a * Math.PI) / 180;
          for (let t = 0; t < 1; t += 0.25) {
            const x = 74 + Math.cos(r) * 18 * t;
            const y = 30 + Math.sin(r) * 10 * t + sq(t) * 9;
            if (circ(u, v, x, y, 2.6 - t * 1.8)) return 'o';
          }
        }
        if (v > m2) return 'o';
        if (v > m1) return 'b-';
      }
      return null;
    },
  },
  {
    name: 'Stage',
    scene: true,
    draw(u, v) {
      // Light beams from the rig, a player, amps and the crowd.
      if (v < 6) return 'o';
      for (const lx of [20, 50, 80]) if (circ(u, v, lx, 7, 3)) return 'c+';
      if (v > 72) {
        // Crowd: heads and raised hands.
        for (let k = 0; k < 9; k++) {
          const hx = 4 + k * 11.5 + (k % 2) * 3;
          if (circ(u, v, hx, 84 + (k % 3), 4.5) || rect(u, v, hx - 6, 88 + (k % 3), hx + 6, 100)) return 'o';
          if (k % 3 === 1 && seg(u, v, hx + 3, 84, hx + 7, 72, 1.3)) return 'o';
        }
        return v < 76 ? 'a' : 'a-';
      }
      if (rect(u, v, 0, 66, 100, 72)) return 'a';
      for (const ax of [4, 80]) if (rect(u, v, ax, 40, ax + 16, 66)) return (Math.floor(u / 2) + Math.floor(v / 2)) % 2 ? 'o' : 'o+';
      // Performer silhouette with guitar.
      if (circ(u, v, 50, 32, 4.5) || poly(u, v, [44, 38, 56, 38, 58, 54, 42, 54]) || poly(u, v, [43, 54, 49, 54, 46, 66, 40, 66]) || poly(u, v, [51, 54, 57, 54, 60, 66, 54, 66])) return 'o';
      if (seg(u, v, 38, 52, 64, 40, 1.5) || ell(u, v, 42, 50, 6, 4)) return 'o';
      for (const [lx, dir] of [[20, 1], [50, 0], [80, -1]] as const) {
        const spread = (v - 7) * 0.32;
        const cx = lx + dir * (v - 7) * 0.25;
        if (Math.abs(u - cx) < spread) return 'c';
      }
      return null;
    },
  },
  {
    name: 'Band',
    setup: (rng) => ({ a: pick(rng, BAND_A), b: pick(rng, BAND_B), emblem: Math.floor(rng() * 3) }),
    title: (p) => [p.a, p.b].map((s) => (s as string)[0] + (s as string).slice(1).toLowerCase()).join(' '),
    draw(u, v, p) {
      const words = [p.a as string, p.b as string];
      const cell = Math.min(3.2, 92 / (Math.max(...words.map((w) => w.length)) * 4 - 1));
      const lineH = cell * 7;
      const top = 50 - (lineH * 2 - cell * 2) / 2;
      for (let i = 0; i < 2; i++) {
        const x0 = 50 - textW(words[i], cell) / 2;
        const y0 = top + i * lineH;
        if (text(u, v, words[i], x0, y0, cell)) {
          const row = (v - y0) / cell;
          return row < 1.5 ? 'a+' : row > 3.5 ? 'a-' : 'a';
        }
        // Thick outline and drop shadow around the letters.
        // Thin outline plus a drop shadow, small enough to keep letter holes open.
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [1.8, 1.8]]) {
          if (text(u - dx * cell * 0.3, v - dy * cell * 0.3, words[i], x0, y0, cell)) return 'o';
        }
      }
      const e = p.emblem as number;
      const d = Math.hypot(u - 50, v - 50);
      if (e === 0 && d < 46) return d > 43 ? 'd' : Math.floor((Math.atan2(v - 50, u - 50) + Math.PI) * 4) % 2 ? 'b' : 'b-';
      if (e === 1 && star(u, v, 50, 52, 48, 0.5)) return star(u, v, 50, 52, 42, 0.5) ? 'b' : 'd';
      if (e === 2 && (poly(u, v, [50, 20, 0, 38, 14, 50, 0, 62, 50, 80, 100, 62, 86, 50, 100, 38]))) return Math.floor(Math.abs(u - 50) / 6) % 2 ? 'b' : 'b-';
      return null;
    },
  },
];

export const subjectByName = (name: string) => SUBJECTS.find((s) => s.name === name)!;
