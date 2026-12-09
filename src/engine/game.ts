// Core rules shared by both modes.
//
// Munch: Roadies march in from below and eat their way up. A block is reachable
//        when it is on the bottom row or touches an eaten tunnel that leads there.
// Pour:  the picture is coloured sand in a glass tank with openings in its floor,
//        one opening above each slot. A cup under an opening catches grains of its
//        color as they fall through. Sand slides down and sideways toward the
//        openings, so the painting slowly breaks apart.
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
  outside: Uint8Array; // munch: empty cells connected to the bottom edge
  openings: number[]; // pour: column of the opening above each slot
  lanes: Unit[][];
  slots: (Unit | null)[];
  remaining: number;
  moving: boolean; // pour: sand still settling after the last tick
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
  shifted: { unit: Unit; from: number; to: number }[]; // pour: cups sliding to another opening
  moved: boolean;
}

export type Status = 'playing' | 'won' | 'lost';

/** Openings spread evenly along the tank floor. */
export function layoutOpenings(w: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => Math.min(w - 1, Math.floor(((i + 0.5) * w) / n)));
}

export function newState(def: LevelDef): GameState {
  const { w, h } = def.pic;
  const cells = def.pic.cells.slice();
  const s: GameState = {
    mode: def.mode,
    w,
    h,
    cells,
    outside: new Uint8Array(w * h),
    openings: layoutOpenings(w, def.slots),
    lanes: def.lanes.map((l) => l.map((u) => ({ ...u }))),
    slots: new Array(def.slots).fill(null),
    remaining: 0,
    moving: false,
  };
  for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) s.remaining++;
  if (s.mode === 'munch') {
    for (let x = 0; x < w; x++) floodOutside(s, (h - 1) * w + x);
  } else {
    while (stepSand(s)) {
      /* settle any loose sand before play starts */
    }
    s.moving = false;
  }
  for (const lane of s.lanes) if (lane[0]) lane[0].hidden = false;
  return s;
}

export function cloneState(s: GameState): GameState {
  return {
    ...s,
    cells: s.cells.slice(),
    outside: s.outside.slice(),
    openings: s.openings.slice(),
    lanes: s.lanes.map((l) => l.map((u) => ({ ...u }))),
    slots: s.slots.map((u) => (u ? { ...u } : null)),
  };
}

/** Adds one slot (and, in Pour, one more opening in the tank floor). */
export function addSlot(s: GameState) {
  s.slots.push(null);
  s.openings = layoutOpenings(s.w, s.slots.length);
}

// ---------------- Munch ----------------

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

// ---------------- Pour: falling sand ----------------

/**
 * One step of sand physics. Grains fall straight down, else slide diagonally
 * down; grains on the floor creep toward the nearest opening. Each grain moves
 * at most one cell per step, so the motion shows up as animation.
 */
let movedBuf = new Uint8Array(0);

/** Half-width of each opening: a cup catches grains from 2*MOUTH+1 floor cells. */
export const MOUTH = 1;

export function stepSand(s: GameState): boolean {
  const { w, h, cells, openings } = s;
  if (movedBuf.length < w * h) movedBuf = new Uint8Array(w * h);
  const moved = movedBuf;
  moved.fill(0, 0, w * h);
  let any = false;
  const dir = new Int8Array(w);
  for (let x = 0; x < w; x++) {
    let best = openings[0];
    for (const o of openings) if (Math.abs(o - x) < Math.abs(best - x)) best = o;
    dir[x] = Math.sign(best - x);
  }
  const toward = (x: number) => dir[x];
  const move = (from: number, to: number) => {
    cells[to] = cells[from];
    cells[from] = -1;
    moved[to] = 1;
    any = true;
  };
  for (let y = h - 1; y >= 0; y--) {
    const flip = y % 2 === 1;
    for (let k = 0; k < w; k++) {
      const x = flip ? w - 1 - k : k;
      const i = y * w + x;
      if (cells[i] < 0 || moved[i]) continue;
      if (y === h - 1) {
        const dx = toward(x);
        if (dx !== 0 && cells[i + dx] < 0) move(i, i + dx);
        continue;
      }
      const below = i + w;
      if (cells[below] < 0) {
        move(i, below);
        continue;
      }
      const pref = toward(x) || (flip ? -1 : 1);
      for (const dx of [pref, -pref]) {
        const nx = x + dx;
        if (nx < 0 || nx >= w) continue;
        if (cells[below + dx] < 0 && cells[i + dx] < 0) {
          move(i, below + dx);
          break;
        }
      }
    }
  }
  s.moving = any;
  return any;
}

const MOUTH_ORDER = [0, ...Array.from({ length: MOUTH }, (_, k) => [-(k + 1), k + 1]).flat()];

// ---------------- Shared ----------------

/** Index of the block the unit in this slot would take next, or -1 if none. */
export function pickCell(s: GameState, color: number, slot: number): number {
  const { w, h, cells } = s;
  if (s.mode === 'pour') {
    const o = s.openings[slot];
    for (const d of MOUTH_ORDER) {
      const x = o + d;
      if (x < 0 || x >= w) continue;
      const i = (h - 1) * w + x;
      if (cells[i] === color) return i;
    }
    return -1;
  }
  // Munch: lowest row first, then the block nearest the middle.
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

export function removeCell(s: GameState, i: number) {
  s.cells[i] = -1;
  if (s.mode === 'munch' && munchReachable(s, i)) floodOutside(s, i);
  s.remaining--;
}

/** Colors that can be taken right now, with how many blocks of each. */
export function frontierColors(s: GameState): Map<number, number> {
  const m = new Map<number, number>();
  const { w, h, cells } = s;
  if (s.mode === 'munch') {
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] >= 0 && munchReachable(s, i)) m.set(cells[i], (m.get(cells[i]) ?? 0) + 1);
    }
  } else {
    const seen = new Set<number>();
    for (const o of s.openings) {
      for (const d of MOUTH_ORDER) {
        const x = o + d;
        if (x < 0 || x >= w || seen.has(x)) continue;
        seen.add(x);
        const c = cells[(h - 1) * w + x];
        if (c >= 0) m.set(c, (m.get(c) ?? 0) + 1);
      }
    }
  }
  return m;
}

/** The slot a unit goes to: in Pour, a free opening showing its color if there is one. */
export function slotFor(s: GameState, color: number): number {
  if (s.mode === 'pour') {
    for (let i = 0; i < s.slots.length; i++) {
      if (!s.slots[i] && pickCell(s, color, i) >= 0) return i;
    }
  }
  return s.slots.indexOf(null);
}

export function tap(s: GameState, lane: number): boolean {
  const l = s.lanes[lane];
  if (!l || l.length === 0) return false;
  const free = slotFor(s, l[0].color);
  if (free < 0) return false;
  const u = l.shift()!;
  u.hidden = false;
  s.slots[free] = u;
  if (l[0]) l[0].hidden = false;
  return true;
}

export function tick(s: GameState): TickResult {
  const res: TickResult = { taken: [], finished: [], shifted: [], moved: false };
  if (s.mode === 'pour') {
    // A waiting cup slides to a free opening where its color is showing.
    for (let i = 0; i < s.slots.length; i++) {
      const u = s.slots[i];
      if (!u || u.left === 0 || pickCell(s, u.color, i) >= 0) continue;
      for (let j = 0; j < s.slots.length; j++) {
        if (s.slots[j] || pickCell(s, u.color, j) < 0) continue;
        s.slots[j] = u;
        s.slots[i] = null;
        res.shifted.push({ unit: u, from: i, to: j });
        break;
      }
    }
  }
  for (let i = 0; i < s.slots.length; i++) {
    const u = s.slots[i];
    if (!u) continue;
    if (u.left > 0) {
      const idx = pickCell(s, u.color, i);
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
  if (s.mode === 'pour') res.moved = stepSand(s);
  return res;
}

export function canAnyTake(s: GameState): boolean {
  for (let i = 0; i < s.slots.length; i++) {
    const u = s.slots[i];
    if (u && u.left > 0 && pickCell(s, u.color, i) >= 0) return true;
  }
  return false;
}

export function status(s: GameState): Status {
  if (s.remaining === 0) return 'won';
  if (s.moving || canAnyTake(s)) return 'playing';
  const hasFree = s.slots.includes(null);
  const hasUnits = s.lanes.some((l) => l.length > 0);
  if (hasFree && hasUnits) return 'playing';
  return 'lost';
}

/** Runs ticks until nothing changes. Used by the solver and the generator. */
export function runToStable(s: GameState) {
  for (;;) {
    const r = tick(s);
    if (r.taken.length === 0 && r.finished.length === 0 && r.shifted.length === 0 && !r.moved) return;
  }
}
