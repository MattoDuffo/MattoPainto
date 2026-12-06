// Core rules shared by both modes.
//
// Munch: Roadies march in from below and eat their way up. A block is reachable
//        when it is on the bottom row or touches an eaten tunnel that leads there.
// Pour:  the picture sits under gravity. Only the bottom row is reachable; when a
//        block pours out, its whole column slides down by one.
//
// Units (Roadies in Munch, Cups in Pour) wait in lanes. Tapping a lane sends its
// front unit to a free slot, where it takes one block of its color per tick until
// it is full. You lose when every slot is taken and none of them can take a block.

export type Mode = 'munch' | 'pour';

export interface Unit {
  id: number;
  color: number;
  cap: number;
  left: number;
  hidden: boolean;
}

export interface Picture {
  w: number;
  h: number;
  palette: string[]; // index -> css color
  cells: Int16Array; // palette index, -1 = empty
}

export interface LevelDef {
  mode: Mode;
  pic: Picture;
  lanes: Unit[][]; // index 0 = front of the lane
  slots: number;
  title: string;
  subtitle: string;
}

export interface GameState {
  mode: Mode;
  w: number;
  h: number;
  cells: Int16Array;
  outside: Uint8Array; // munch: empty cells connected to the board edge
  colHeight: Int16Array; // pour: filled cells per column
  lanes: Unit[][];
  slots: (Unit | null)[];
  remaining: number;
}

export interface TakeEvent {
  x: number;
  y: number;
  color: number;
  slot: number;
}

export interface TickResult {
  taken: TakeEvent[];
  finished: { unit: Unit; slot: number }[];
}

export type Status = 'playing' | 'won' | 'lost';

export function newState(def: LevelDef): GameState {
  const { w, h } = def.pic;
  const cells = def.pic.cells.slice();
  const s: GameState = {
    mode: def.mode,
    w,
    h,
    cells,
    outside: new Uint8Array(w * h),
    colHeight: new Int16Array(w),
    lanes: def.lanes.map((l) => l.map((u) => ({ ...u }))),
    slots: new Array(def.slots).fill(null),
    remaining: 0,
  };
  for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) s.remaining++;
  if (s.mode === 'munch') {
    for (let x = 0; x < w; x++) floodOutside(s, (h - 1) * w + x);
  } else {
    // Pour pictures are packed to the bottom of each column.
    for (let x = 0; x < w; x++) {
      const col: number[] = [];
      for (let y = 0; y < h; y++) if (cells[y * w + x] >= 0) col.push(cells[y * w + x]);
      for (let y = 0; y < h; y++) {
        const k = y - (h - col.length);
        cells[y * w + x] = k >= 0 ? col[k] : -1;
      }
      s.colHeight[x] = col.length;
    }
  }
  for (const lane of s.lanes) if (lane[0]) lane[0].hidden = false;
  return s;
}

export function cloneState(s: GameState): GameState {
  return {
    ...s,
    cells: s.cells.slice(),
    outside: s.outside.slice(),
    colHeight: s.colHeight.slice(),
    lanes: s.lanes.map((l) => l.map((u) => ({ ...u }))),
    slots: s.slots.map((u) => (u ? { ...u } : null)),
  };
}

function floodOutside(s: GameState, start: number) {
  if (s.cells[start] >= 0 || s.outside[start]) return;
  const { w, h } = s;
  const stack = [start];
  s.outside[start] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i - x) / w;
    const n = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const j of n) {
      if (j >= 0 && s.cells[j] < 0 && !s.outside[j]) {
        s.outside[j] = 1;
        stack.push(j);
      }
    }
  }
}

function munchReachable(s: GameState, i: number): boolean {
  const { w, h } = s;
  const x = i % w;
  const y = (i - x) / w;
  if (y === h - 1) return true;
  return !!((x > 0 && s.outside[i - 1]) || (x < w - 1 && s.outside[i + 1]) || (y > 0 && s.outside[i - w]) || s.outside[i + w]);
}

/** Index of the block a unit of this color takes next, or -1 if none is reachable. */
export function pickCell(s: GameState, color: number): number {
  const { w, h, cells } = s;
  if (s.mode === 'munch') {
    // Lowest row first, then the block nearest the middle.
    const cx = (w - 1) / 2;
    for (let y = h - 1; y >= 0; y--) {
      let best = -1;
      let bestD = Infinity;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (cells[i] !== color || !munchReachable(s, i)) continue;
        const d = Math.abs(x - cx);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  // Pour: bottom row; the tallest column drains first so the picture stays level.
  const row = (h - 1) * w;
  const cx = (w - 1) / 2;
  let best = -1;
  let bestH = -1;
  let bestD = Infinity;
  for (let x = 0; x < w; x++) {
    if (cells[row + x] !== color) continue;
    const ch = s.colHeight[x];
    const d = Math.abs(x - cx);
    if (ch > bestH || (ch === bestH && d < bestD)) {
      best = row + x;
      bestH = ch;
      bestD = d;
    }
  }
  return best;
}

export function removeCell(s: GameState, i: number) {
  const { w } = s;
  if (s.mode === 'munch') {
    s.cells[i] = -1;
    if (munchReachable(s, i)) floodOutside(s, i);
  } else {
    const x = i % w;
    for (let y = s.h - 1; y > 0; y--) s.cells[y * w + x] = s.cells[(y - 1) * w + x];
    s.cells[x] = -1;
    s.colHeight[x]--;
  }
  s.remaining--;
}

/** Colors on the reachable frontier, with how many blocks of each are reachable. */
export function frontierColors(s: GameState): Map<number, number> {
  const m = new Map<number, number>();
  const { w, h, cells } = s;
  if (s.mode === 'munch') {
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] >= 0 && munchReachable(s, i)) m.set(cells[i], (m.get(cells[i]) ?? 0) + 1);
    }
  } else {
    const row = (h - 1) * w;
    for (let x = 0; x < w; x++) {
      const c = cells[row + x];
      if (c >= 0) m.set(c, (m.get(c) ?? 0) + 1);
    }
  }
  return m;
}

export function tap(s: GameState, lane: number): boolean {
  const l = s.lanes[lane];
  if (!l || l.length === 0) return false;
  const free = s.slots.indexOf(null);
  if (free < 0) return false;
  const u = l.shift()!;
  u.hidden = false;
  s.slots[free] = u;
  if (l[0]) l[0].hidden = false;
  return true;
}

export function tick(s: GameState): TickResult {
  const res: TickResult = { taken: [], finished: [] };
  for (let i = 0; i < s.slots.length; i++) {
    const u = s.slots[i];
    if (!u) continue;
    if (u.left > 0) {
      const idx = pickCell(s, u.color);
      if (idx >= 0) {
        const x = idx % s.w;
        res.taken.push({ x, y: (idx - x) / s.w, color: u.color, slot: i });
        removeCell(s, idx);
        u.left--;
      }
    }
    if (u.left === 0) {
      s.slots[i] = null;
      res.finished.push({ unit: u, slot: i });
    }
  }
  return res;
}

export function canAnyTake(s: GameState): boolean {
  for (const u of s.slots) if (u && u.left > 0 && pickCell(s, u.color) >= 0) return true;
  return false;
}

export function status(s: GameState): Status {
  if (s.remaining === 0) return 'won';
  if (canAnyTake(s)) return 'playing';
  const hasFree = s.slots.includes(null);
  const hasUnits = s.lanes.some((l) => l.length > 0);
  if (hasFree && hasUnits) return 'playing';
  return 'lost';
}

/** Runs ticks until nothing changes. Used by the solver and the generator. */
export function runToStable(s: GameState) {
  for (;;) {
    const r = tick(s);
    if (r.taken.length === 0 && r.finished.length === 0) return;
  }
}
