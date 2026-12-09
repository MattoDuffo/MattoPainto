// Core rules shared by both modes.
//
// Munch: Roadies march in from below and eat their way up. A block is reachable
//        when it is on the bottom row or touches an eaten tunnel that leads there.
// Pour:  the picture is coloured sand in a glass tank whose floor is a sieve.
//        Cups wait under the floor; grains of a cup's color on the floor fall
//        through into it, and the sand above slides down to fill the gaps, so the
//        painting slowly breaks apart one layer at a time.
//
// Units (Roadies in Munch, Cups in Pour) wait in lanes. Tapping a lane sends its
// front unit to a free slot, where it takes up to `rate` blocks of its color per
// tick until it is full. You lose when every slot is taken and none of them can
// take a block.
//
// Pictures are large (128×128), so both modes avoid scanning the whole board:
// Munch keeps a priority queue of reachable blocks per color, and the sand only
// updates grains next to a cell that has just emptied.

export type Mode = 'munch' | 'pour';

export interface Unit {
  id: number;
  color: number;
  cap: number;
  left: number;
  rate: number; // blocks taken per tick
  hidden: boolean;
}

export interface Picture {
  w: number;
  h: number;
  palette: string[]; // index -> css color
  cells: Int16Array; // palette index, -1 = empty
  // Optional display color per cell (0xRRGGBB). A block plays as its palette
  // color but is drawn in its own tone, so the art can be shaded and detailed
  // while only a few colors matter for the puzzle.
  tones?: Int32Array;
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
  tones: Int32Array | null; // display tones, moved with the sand (only for drawing)
  lanes: Unit[][];
  slots: (Unit | null)[];
  remaining: number;
  moving: boolean; // pour: sand still settling after the last tick
  // Munch
  outside: Uint8Array; // empty cells connected to the bottom edge
  inFront: Uint8Array; // block has been added to its color's queue
  heaps: number[][]; // per color: reachable blocks, best first
  key: Int32Array; // shared, read-only: queue order of each cell
  // Pour
  cand: number[]; // pour: grains that may move in the next sand step
}

export interface TakeEvent {
  x: number;
  y: number;
  color: number;
  tone: number; // display color (0xRRGGBB), or -1 for the palette color
  slot: number;
}

export interface TickResult {
  taken: TakeEvent[];
  finished: { unit: Unit; slot: number }[];
  moved: boolean;
}

export type Status = 'playing' | 'won' | 'lost';

/**
 * Ticks a full unit takes to fill, whatever its size: 150 ticks is about six
 * seconds at normal speed, slow enough that each unit feels like it matters.
 */
export const TICKS_PER_UNIT = 150;
export const rateFor = (cap: number) => Math.max(1, Math.ceil(cap / TICKS_PER_UNIT));

/** Sand steps per game tick in Pour. */
const SAND_STEPS = 3;

const keyCache = new Map<string, Int32Array>();
function munchKeys(w: number, h: number): Int32Array {
  const id = `${w}x${h}`;
  let k = keyCache.get(id);
  if (!k) {
    // Lowest row first, then nearest the middle.
    k = new Int32Array(w * h);
    const cx = (w - 1) / 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) k[y * w + x] = (h - 1 - y) * (w * 2 + 2) + Math.round(Math.abs(x - cx) * 2);
    keyCache.set(id, k);
  }
  return k;
}

/** `withTones` keeps the display tones; the solver and generator don't need them. */
export function newState(def: LevelDef, withTones = false): GameState {
  const { w, h } = def.pic;
  const cells = def.pic.cells.slice();
  const s: GameState = {
    mode: def.mode,
    w,
    h,
    cells,
    tones: withTones && def.pic.tones ? def.pic.tones.slice() : null,
    lanes: def.lanes.map((l) => l.map((u) => ({ ...u }))),
    slots: new Array(def.slots).fill(null),
    remaining: 0,
    moving: false,
    outside: new Uint8Array(0),
    inFront: new Uint8Array(0),
    heaps: [],
    key: new Int32Array(0),
    cand: [],
  };
  for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) s.remaining++;
  if (s.mode === 'munch') {
    s.outside = new Uint8Array(w * h);
    s.inFront = new Uint8Array(w * h);
    s.heaps = def.pic.palette.map(() => []);
    s.key = munchKeys(w, h);
    for (let x = 0; x < w; x++) {
      const i = (h - 1) * w + x;
      if (cells[i] >= 0) addFront(s, i);
      else floodOutside(s, i);
    }
  } else {
    for (let i = 0; i < cells.length; i++) if (cells[i] >= 0) s.cand.push(i);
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
    tones: s.tones ? s.tones.slice() : null,
    lanes: s.lanes.map((l) => l.map((u) => ({ ...u }))),
    slots: s.slots.map((u) => (u ? { ...u } : null)),
    outside: s.outside.slice(),
    inFront: s.inFront.slice(),
    heaps: s.heaps.map((hp) => hp.slice()),
    cand: s.cand.slice(),
  };
}

export function addSlot(s: GameState) {
  s.slots.push(null);
}

// ---------------- Munch ----------------

function heapPush(hp: number[], key: Int32Array, v: number) {
  hp.push(v);
  let i = hp.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (key[hp[p]] <= key[v]) break;
    hp[i] = hp[p];
    i = p;
  }
  hp[i] = v;
}

function heapPop(hp: number[], key: Int32Array) {
  const last = hp.pop()!;
  if (hp.length === 0) return;
  let i = 0;
  const n = hp.length;
  for (;;) {
    const l = i * 2 + 1;
    if (l >= n) break;
    const r = l + 1;
    const c = r < n && key[hp[r]] < key[hp[l]] ? r : l;
    if (key[hp[c]] >= key[last]) break;
    hp[i] = hp[c];
    i = c;
  }
  hp[i] = last;
}

function addFront(s: GameState, i: number) {
  if (s.inFront[i]) return;
  s.inFront[i] = 1;
  heapPush(s.heaps[s.cells[i]], s.key, i);
}

function floodOutside(s: GameState, start: number) {
  if (s.cells[start] >= 0 || s.outside[start]) return;
  const { w, h, cells } = s;
  const stack = [start];
  s.outside[start] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i - x) / w;
    const n = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const j of n) {
      if (j < 0) continue;
      if (cells[j] >= 0) addFront(s, j);
      else if (!s.outside[j]) {
        s.outside[j] = 1;
        stack.push(j);
      }
    }
  }
}

// ---------------- Pour: falling sand ----------------

let stamp = new Uint32Array(0);
let gen = 0;
function freshStamp(n: number) {
  if (stamp.length < n || gen > 4e9) {
    stamp = new Uint32Array(Math.max(n, stamp.length));
    gen = 0;
  }
  return ++gen;
}

/** Cells that might be able to move into cell e now that it is empty. */
function pushVacated(s: GameState, e: number) {
  const { w, cand } = s;
  const x = e % w;
  if (e >= w) {
    cand.push(e - w);
    if (x > 0) cand.push(e - w - 1);
    if (x < w - 1) cand.push(e - w + 1);
  }
  if (x > 0) cand.push(e - 1);
  if (x < w - 1) cand.push(e + 1);
}

/**
 * One step of sand physics. Grains fall straight down, else slide diagonally
 * down; grains on the floor creep toward the nearest opening. Each grain moves
 * at most one cell per step, so the motion shows up as animation. Only grains
 * next to a cell that emptied are looked at.
 */
export function stepSand(s: GameState): boolean {
  const { w, h, cells } = s;
  if (s.cand.length === 0) {
    s.moving = false;
    return false;
  }
  // Unique candidates, bottom row first; alternate sweep direction per row.
  // Each entry packs (sort order, cell index) into one number so a plain
  // numeric sort does the work.
  const seenGen = freshStamp(w * h);
  const n = w * h;
  let keys = new Float64Array(s.cand.length);
  let k = 0;
  for (const i of s.cand) {
    if (stamp[i] === seenGen || cells[i] < 0) continue;
    stamp[i] = seenGen;
    const x = i % w;
    const y = (i - x) / w;
    keys[k++] = ((h - 1 - y) * w + (y % 2 ? w - 1 - x : x)) * n + i;
  }
  s.cand = [];
  keys = keys.subarray(0, k).sort();

  const movedGen = freshStamp(w * h);
  let any = false;
  const tones = s.tones;
  const move = (from: number, to: number) => {
    cells[to] = cells[from];
    if (tones) tones[to] = tones[from];
    cells[from] = -1;
    stamp[to] = movedGen;
    s.cand.push(to);
    pushVacated(s, from);
    any = true;
  };
  for (let q = 0; q < k; q++) {
    const i = keys[q] % n;
    if (cells[i] < 0 || stamp[i] === movedGen) continue;
    const x = i % w;
    const y = (i - x) / w;
    if (y === h - 1) continue;
    const below = i + w;
    if (cells[below] < 0) {
      move(i, below);
      continue;
    }
    const pref = y % 2 ? -1 : 1;
    if (x + pref >= 0 && x + pref < w && cells[below + pref] < 0 && cells[i + pref] < 0) move(i, below + pref);
    else if (x - pref >= 0 && x - pref < w && cells[below - pref] < 0 && cells[i - pref] < 0) move(i, below - pref);
  }
  s.moving = any;
  return any;
}

// ---------------- Shared ----------------

/** Index of the block the unit in this slot would take next, or -1 if none. */
export function pickCell(s: GameState, color: number, slot: number): number {
  const { w, h, cells } = s;
  if (s.mode === 'pour') {
    // Anywhere on the floor, middle first. The slot doesn't matter, so where a
    // cup sits never changes how the sand drains.
    const row = (h - 1) * w;
    const c0 = w >> 1;
    for (let d = 0; d <= c0; d++) {
      if (c0 - d >= 0 && cells[row + c0 - d] === color) return row + c0 - d;
      if (d > 0 && c0 + d < w && cells[row + c0 + d] === color) return row + c0 + d;
    }
    return -1;
  }
  const hp = s.heaps[color];
  while (hp.length && cells[hp[0]] !== color) heapPop(hp, s.key);
  return hp.length ? hp[0] : -1;
}

export function removeCell(s: GameState, i: number) {
  s.cells[i] = -1;
  s.remaining--;
  if (s.mode === 'munch') floodOutside(s, i);
  else pushVacated(s, i);
}

/** Colors that can be taken right now, with how many blocks of each. */
export function frontierColors(s: GameState): Map<number, number> {
  const m = new Map<number, number>();
  const { w, h, cells } = s;
  if (s.mode === 'munch') {
    s.heaps.forEach((hp, c) => {
      let n = 0;
      for (const i of hp) if (cells[i] === c) n++;
      if (n) m.set(c, n);
    });
  } else {
    const row = (h - 1) * w;
    for (let x = 0; x < w; x++) {
      const c = cells[row + x];
      if (c >= 0) m.set(c, (m.get(c) ?? 0) + 1);
    }
  }
  return m;
}

/** The slot a unit goes to: in Pour, a free opening showing its color if there is one. */
export function slotFor(s: GameState, _color: number): number {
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
  const res: TickResult = { taken: [], finished: [], moved: false };
  // Units take in the order they were sent out, not by slot position.
  const order = s.slots.map((u, i) => i).filter((i) => s.slots[i]);
  order.sort((a, b) => s.slots[a]!.id - s.slots[b]!.id);
  for (const i of order) {
    const u = s.slots[i]!;
    for (let k = 0; k < u.rate && u.left > 0; k++) {
      const idx = pickCell(s, u.color, i);
      if (idx < 0) break;
      const x = idx % s.w;
      res.taken.push({ x, y: (idx - x) / s.w, color: u.color, tone: s.tones ? s.tones[idx] : -1, slot: i });
      removeCell(s, idx);
      u.left--;
    }
    if (u.left === 0) {
      s.slots[i] = null;
      res.finished.push({ unit: u, slot: i });
    }
  }
  if (s.mode === 'pour') {
    for (let k = 0; k < SAND_STEPS; k++) if (stepSand(s)) res.moved = true;
    s.moving = res.moved || s.cand.length > 0;
  }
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
    if (r.taken.length === 0 && r.finished.length === 0 && !r.moved && s.cand.length === 0) return;
  }
}
