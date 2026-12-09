import { frontierColors, LevelDef, Mode, newState, Picture, slotFor, stepSand, tick, Unit } from './game';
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
  for (let attempt = 0; attempt < 5; attempt++) {
    const order = scramble(seq, swaps, diff.window, rng);
    const def = makeDef(pic, mode, order, diff, rng, title, subtitle);
    if (solve(def, mode === 'pour' ? 700 : 1200).solved) return def;
    swaps = Math.floor(swaps / 2);
  }
  // The unscrambled peel order with plenty of slots is always winnable.
  return makeDef(pic, mode, seq, { ...diff, hiddenFrac: 0 }, rng, title, subtitle);
}

function peel(pic: Picture, mode: Mode, diff: Difficulty, rng: Rng): Unit[] {
  const s = newState({ mode, pic, lanes: [], slots: diff.slots, title: '', subtitle: '' });
  const units: Unit[] = [];
  let id = 1;
  let guard = 0;
  let prevSlot = -1;
  while (s.remaining > 0 && guard++ < 100000) {
    if (mode === 'pour') while (stepSand(s));
    const front = frontierColors(s);
    if (front.size === 0) break;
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
    // Play this one unit alone, the same way the game would.
    const slot = slotFor(s, color);
    const cup: Unit = { id: 0, color, cap, left: cap, hidden: false };
    s.slots[slot] = cup;
    let n = 0;
    for (;;) {
      const r = tick(s);
      n += r.taken.length;
      if (r.finished.length || (r.taken.length === 0 && r.shifted.length === 0 && !r.moved)) break;
    }
    const at = s.slots.indexOf(cup);
    if (at >= 0) s.slots[at] = null;
    const prev = units[units.length - 1];
    if (mode === 'munch' && prev && prev.color === color && prevSlot === slot && prev.cap + n <= diff.capMax) {
      prev.cap += n;
      prev.left = prev.cap;
    } else if (n > 0) {
      units.push({ id: id++, color, cap: n, left: n, hidden: false });
    }
    if (n > 0) prevSlot = slot;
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
