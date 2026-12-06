import { frontierColors, LevelDef, Mode, newState, Picture, pickCell, removeCell, Unit } from './game';
import { Rng, randInt } from './rng';
import { solve } from './solver';

export interface Difficulty {
  lanes: number;
  slots: number;
  capMin: number;
  capMax: number;
  swaps: number; // how far the unit order is scrambled from the "easy" order
  window: number; // max distance a unit can be moved by one swap
  hiddenFrac: number; // share of units shown as "?" until they reach the front
}

/**
 * Peels the picture the way a perfect player would and turns that order into
 * units, so the unscrambled order is always winnable. Then it scrambles the
 * order by `swaps` and keeps the most scrambled version the solver can still win.
 */
export function buildLevel(
  pic: Picture,
  mode: Mode,
  diff: Difficulty,
  rng: Rng,
  title: string,
  subtitle: string,
): LevelDef {
  const seq = peel(pic, mode, diff, rng);

  let swaps = diff.swaps;
  for (let attempt = 0; attempt < 6; attempt++) {
    const order = scramble(seq, swaps, diff.window, rng);
    const def = makeDef(pic, mode, order, diff, rng, title, subtitle);
    if (solve(def, 3000).solved) return def;
    swaps = Math.floor(swaps / 2);
  }
  // The unscrambled peel order with plenty of slots is always winnable.
  return makeDef(pic, mode, seq, { ...diff, hiddenFrac: 0, slots: Math.max(diff.slots, 5) }, rng, title, subtitle);
}

function peel(pic: Picture, mode: Mode, diff: Difficulty, rng: Rng): Unit[] {
  const s = newState({ mode, pic, lanes: [], slots: 1, title: '', subtitle: '' });
  const units: Unit[] = [];
  let id = 1;
  while (s.remaining > 0) {
    const front = frontierColors(s);
    const total = [...front.values()].reduce((a, b) => a + b, 0);
    let r = rng() * total;
    let color = -1;
    for (const [c, n] of front) {
      r -= n;
      if (r <= 0) {
        color = c;
        break;
      }
    }
    if (color < 0) color = [...front.keys()][0];
    const cap = niceCap(randInt(rng, diff.capMin, diff.capMax));
    let n = 0;
    while (n < cap) {
      const i = pickCell(s, color);
      if (i < 0) break;
      removeCell(s, i);
      n++;
    }
    const prev = units[units.length - 1];
    if (prev && prev.color === color && prev.cap + n <= diff.capMax) {
      prev.cap += n;
      prev.left = prev.cap;
    } else {
      units.push({ id: id++, color, cap: n, left: n, hidden: false });
    }
  }
  return units;
}

function niceCap(n: number): number {
  if (n <= 10) return n;
  return Math.round(n / 5) * 5;
}

function scramble(seq: Unit[], swaps: number, window: number, rng: Rng): Unit[] {
  const out = seq.map((u) => ({ ...u }));
  for (let k = 0; k < swaps; k++) {
    const i = Math.floor(rng() * out.length);
    const j = Math.min(out.length - 1, i + 1 + Math.floor(rng() * window));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function makeDef(
  pic: Picture,
  mode: Mode,
  order: Unit[],
  diff: Difficulty,
  rng: Rng,
  title: string,
  subtitle: string,
): LevelDef {
  const lanes: Unit[][] = Array.from({ length: diff.lanes }, () => []);
  order.forEach((u, i) => {
    lanes[i % diff.lanes].push({ ...u, left: u.cap, hidden: rng() < diff.hiddenFrac });
  });
  for (const l of lanes) if (l[0]) l[0].hidden = false;
  return { mode, pic, lanes: lanes.filter((l) => l.length > 0), slots: diff.slots, title, subtitle };
}
