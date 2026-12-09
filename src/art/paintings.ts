// Famous public-domain paintings, shrunk to 128×128 (see scripts/build-paintings.py).
// The atlas paintings.png is grayscale: each pixel holds its palette index.
// They are loaded once at start-up; until then, or if loading fails, levels use
// the drawn art instead.
import { Picture } from '../engine/game';
import { reduceColors } from './compose';
import atlasUrl from './paintings.png?url';
import { ATLAS_COLS, PAINTINGS } from './paintings-list';

export interface Painting {
  slug: string;
  title: string;
  artist: string;
  year: string;
  w: number;
  h: number;
  palette: Uint8Array; // RGB triples
  idx: Uint8Array; // w×h palette indices
}

const SIZE = 128;
let paintings: Painting[] = [];

export const getPaintings = () => paintings;
export const setPaintings = (list: Painting[]) => {
  paintings = list;
};

/**
 * Builds the paintings from the atlas pixels. `rgba` is the decoded atlas
 * (any decoder that gives RGBA); the red channel holds the palette index.
 */
export function paintingsFromAtlas(rgba: Uint8Array | Uint8ClampedArray, width: number): Painting[] {
  return PAINTINGS.map((m, i) => {
    const bin = atob(m.palette);
    const palette = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const idx = new Uint8Array(SIZE * SIZE);
    const ox = (i % ATLAS_COLS) * SIZE;
    const oy = Math.floor(i / ATLAS_COLS) * SIZE;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) idx[y * SIZE + x] = rgba[((oy + y) * width + ox + x) * 4];
    return { slug: m.slug, title: m.title, artist: m.artist, year: m.year, w: SIZE, h: SIZE, palette, idx };
  });
}

let loading: Promise<void> | null = null;

/** Fetches and decodes the paintings once. Never rejects: on failure the game simply has no paintings (drawn art only). */
export function loadPaintings(): Promise<void> {
  if (!loading) {
    loading = (async () => {
      try {
        const res = await fetch(atlasUrl);
        if (!res.ok) return;
        // Exact pixel values: no color management, no alpha games.
        const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const c = new OffscreenCanvas(bmp.width, bmp.height);
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(bmp, 0, 0);
        paintings = paintingsFromAtlas(ctx.getImageData(0, 0, bmp.width, bmp.height).data, bmp.width);
      } catch {
        paintings = [];
      }
    })();
  }
  return loading;
}

/**
 * A painting as a level picture with k playable colors. The colors are picked
 * by k-means over the painting's own palette; every block keeps most of its
 * real color as its display tone, so the painting still looks like itself.
 */
export function paintingPicture(p: Painting, k: number): Picture {
  const n = p.palette.length / 3;
  const pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) pts.push([p.palette[i * 3], p.palette[i * 3 + 1], p.palette[i * 3 + 2]]);
  const weight = new Array(n).fill(0);
  for (const v of p.idx) weight[v]++;
  const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  // Weighted k-means++ (deterministic: always the farthest point, by weight).
  const used = pts.map((_, i) => i).filter((i) => weight[i] > 0);
  let first = used[0];
  for (const i of used) if (weight[i] > weight[first]) first = i;
  const centers: number[][] = [pts[first].slice()];
  while (centers.length < Math.min(k, used.length)) {
    let best = -1;
    let bd = -1;
    for (const i of used) {
      const d = Math.min(...centers.map((c) => d2(pts[i], c))) * Math.sqrt(weight[i]);
      if (d > bd) {
        bd = d;
        best = i;
      }
    }
    if (bd <= 0) break;
    centers.push(pts[best].slice());
  }
  const assign = new Int16Array(n);
  for (let iter = 0; iter < 16; iter++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const i of used) {
      let b = 0;
      let bd = Infinity;
      centers.forEach((c, j) => {
        const d = d2(pts[i], c);
        if (d < bd) {
          bd = d;
          b = j;
        }
      });
      assign[i] = b;
      const s = sums[b];
      s[0] += pts[i][0] * weight[i];
      s[1] += pts[i][1] * weight[i];
      s[2] += pts[i][2] * weight[i];
      s[3] += weight[i];
    }
    sums.forEach((s, j) => {
      if (s[3]) centers[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
  }

  const hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const cells = new Int16Array(p.w * p.h);
  const tones = new Int32Array(p.w * p.h);
  const toneOf = pts.map((pt, i) => {
    const c = centers[assign[i]];
    // Half way to the real color: enough to show the painting, close enough
    // that every block clearly belongs to its cup.
    const m = (j: number) => Math.max(0, Math.min(255, Math.round(c[j] + (pt[j] - c[j]) * 0.5)));
    return (m(0) << 16) | (m(1) << 8) | m(2);
  });
  for (let i = 0; i < cells.length; i++) {
    cells[i] = assign[p.idx[i]];
    tones[i] = toneOf[p.idx[i]];
  }
  return reduceColors({ w: p.w, h: p.h, palette: centers.map(hex), cells, tones }, k, 45, false);
}
