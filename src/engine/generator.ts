import { frontierColors, LevelDef, Mode, newState, Picture, rateFor, runToStable, slotFor, stepSand, tick, Unit } from './game';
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
  // Pour plans keep several cups going at once, like a real player, and replay
  // exactly because cups take in the order they were sent out.
  const seq = mode === 'pour' ? peelTogether(pic, diff, rng) : peel(pic, mode, diff, rng);

  // Each check replays the whole level at the cups' slow pour rate, so Pour
  // gets one scramble, checked without backtracking: a scramble that needs a
  // lot of searching to win is too fiddly anyway.
  let swaps = mode === 'pour' ? Math.min(diff.swaps, seq.length) : diff.swaps;
  // A Pour level with very many cups is hard enough as planned.
  const tries = mode === 'pour' ? (seq.length > 150 ? 0 : 1) : 5;
  for (let attempt = 0; attempt < tries; attempt++) {
    const order = scramble(seq, swaps, diff.window, rng);
    const def = makeDef(pic, mode, order, diff, rng, title, subtitle);
    if (solve(def, mode === 'pour' ? seq.length + 2 : 1200).solved) return def;
    swaps = Math.floor(swaps / 3);
  }
  // The unscrambled peel order is always winnable. Hidden "?" units only hide
  // information, so they stay.
  return makeDef(pic, mode, seq, diff, rng, title, subtitle);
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
    const rate = rateFor(cap);
    const cup: Unit = { id: 0, color, cap, left: cap, rate, hidden: false };
    s.slots[slot] = cup;
    let n = 0;
    for (;;) {
      const r = tick(s);
      n += r.taken.length;
      if (r.finished.length || (r.taken.length === 0 && !r.moved)) break;
    }
    const at = s.slots.indexOf(cup);
    if (at >= 0) s.slots[at] = null;
    const prev = units[units.length - 1];
    if (mode === 'munch' && prev && prev.color === color && prevSlot === slot && prev.cap + n <= diff.capMax) {
      prev.cap += n;
      prev.left = prev.cap;
    } else if (n > 0) {
      units.push({ id: id++, color, cap: n, left: n, rate, hidden: false });
    }
    if (n > 0) prevSlot = slot;
  }
  return units;
}

/**
 * Pour: a greedy player who keeps every opening busy. A cup goes under a free
 * opening that shows a color; cups that stall wait. When nothing can move and
 * no free opening shows a color, the stalled cup that has taken the least is
 * sized down to what it holds, which frees its opening.
 */
export function peelTogether(pic: Picture, diff: Difficulty, rng: Rng): Unit[] {
  const s = newState({ mode: 'pour', pic, lanes: [], slots: diff.slots, title: '', subtitle: '' });
  const units: Unit[] = [];
  let id = 1;
  for (let guard = 0; guard < 20000; guard++) {
    runToStable(s);
    if (s.remaining === 0) break;
    const seen = s.slots.includes(null) ? frontierColors(s) : new Map<number, number>();
    // Colors already being caught don't need another cup yet.
    for (const u of s.slots) if (u) seen.delete(u.color);
    if (seen.size) {
      const total = [...seen.values()].reduce((a, b) => a + b, 0);
      let r = rng() * total;
      let color = [...seen.keys()][0];
      for (const [c, n] of seen) {
        r -= n;
        if (r <= 0) {
          color = c;
          break;
        }
      }
      const cap = niceCap(randInt(rng, diff.capMin, diff.capMax));
      const u: Unit = { id: id++, color, cap, left: cap, rate: rateFor(cap), hidden: false };
      s.slots[slotFor(s, color)] = u;
      units.push(u);
      continue;
    }
    // Everyone is stuck: size down the stalled cup that has taken the least.
    let best = -1;
    s.slots.forEach((u, j) => {
      if (u && (best < 0 || u.cap - u.left < s.slots[best]!.cap - s.slots[best]!.left)) best = j;
    });
    if (best < 0) break;
    const u = s.slots[best]!;
    u.cap -= u.left;
    u.left = 0;
    s.slots[best] = null;
  }
  // Cups still out when the picture runs empty hold only what they caught.
  for (const u of s.slots) if (u) u.cap -= u.left;
  return units.filter((u) => u.cap > 0).map((u) => ({ ...u, left: u.cap }));
}

function niceCap(n: number): number {
  if (n <= 10) return n;
  if (n <= 100) return Math.round(n / 5) * 5;
  return Math.round(n / 10) * 10;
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

export function makeDef(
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
