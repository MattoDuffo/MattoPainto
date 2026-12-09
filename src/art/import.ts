import { Picture } from '../engine/game';
import { mulberry32 } from '../engine/rng';
import { reduceColors } from './compose';

/**
 * Turns an image the player picks into a pixel picture: crop to fill the grid,
 * shrink, then k-means down to `k` colors. Everything happens on this device.
 */
export async function imageToPicture(file: Blob, w: number, h: number, k: number): Promise<Picture> {
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  const scale = Math.max(w / bmp.width, h / bmp.height);
  const dw = bmp.width * scale;
  const dh = bmp.height * scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh);
  const data = ctx.getImageData(0, 0, w, h).data;
  const px: [number, number, number][] = [];
  for (let i = 0; i < w * h; i++) px.push([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);
  return quantize(px, w, h, k);
}

export function quantize(px: [number, number, number][], w: number, h: number, k: number): Picture {
  const rng = mulberry32(12345);
  // k-means++ seeding.
  const centers: [number, number, number][] = [px[Math.floor(rng() * px.length)].slice() as [number, number, number]];
  const d2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  while (centers.length < k) {
    const ds = px.map((p) => Math.min(...centers.map((c) => d2(p, c))));
    const sum = ds.reduce((a, b) => a + b, 0);
    if (sum === 0) break;
    let r = rng() * sum;
    let idx = 0;
    while (r > ds[idx] && idx < ds.length - 1) r -= ds[idx++];
    centers.push(px[idx].slice() as [number, number, number]);
  }
  const assign = new Int16Array(px.length);
  for (let iter = 0; iter < 12; iter++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    px.forEach((p, i) => {
      let best = 0;
      let bd = Infinity;
      centers.forEach((c, j) => {
        const d = d2(p, c);
        if (d < bd) {
          bd = d;
          best = j;
        }
      });
      assign[i] = best;
      const s = sums[best];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    });
    sums.forEach((s, j) => {
      if (s[3]) centers[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
  }
  const hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  // Blocks play as their cluster's color but keep most of their own shade, so
  // the photo still looks like itself.
  const tones = Int32Array.from(px, (p, i) => {
    const c = centers[assign[i]];
    const m = (j: number) => Math.max(0, Math.min(255, Math.round(c[j] + (p[j] - c[j]) * 0.75)));
    return (m(0) << 16) | (m(1) << 8) | m(2);
  });
  const pic: Picture = { w, h, palette: centers.map(hex), cells: assign, tones };
  return reduceColors(pic, k, 40, false);
}
