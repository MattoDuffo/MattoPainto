import { describe, expect, it } from 'vitest';
import { newState, runToStable, status, tap, tick } from '../src/engine/game';
import { solve } from '../src/engine/solver';
import { levelPicture, makeDaily, makeLevel, paintingFor } from '../src/levels';
import { colorDist } from '../src/art/compose';

const LEVELS = [1, 3, 10, 25, 50, 80, 137, 333];

describe.each(['munch', 'pour'] as const)('%s levels', (mode) => {
  it.each(LEVELS)('level %i is 128×128, consistent and winnable', (n) => {
    const def = makeLevel(n, mode);
    expect([def.pic.w, def.pic.h]).toEqual([128, 128]);
    const cells = [...def.pic.cells].filter((c) => c >= 0);
    // Units must hold exactly the blocks of each color.
    const need = new Map<number, number>();
    for (const c of cells) need.set(c, (need.get(c) ?? 0) + 1);
    const have = new Map<number, number>();
    for (const u of def.lanes.flat()) have.set(u.color, (have.get(u.color) ?? 0) + u.cap);
    expect(have).toEqual(need);
    expect(solve(def, 6000).solved).toBe(true);
  });

  it('same level number gives the same level', () => {
    const a = makeLevel(42, mode);
    const b = makeLevel(42, mode);
    expect(a.title).toBe(b.title);
    expect(a.lanes.flat().map((u) => u.cap)).toEqual(b.lanes.flat().map((u) => u.cap));
  });

  it('daily level builds', () => {
    expect(makeDaily(mode, '2026-12-06').lanes.length).toBeGreaterThan(0);
  });
});

describe('paintings', () => {
  it('two levels in three are paintings, and they come round without repeats', () => {
    const seen = new Set<string>();
    for (let n = 1; n <= 60; n++) {
      const p = paintingFor(n, 'munch');
      expect(p === null).toBe(n % 3 === 0);
      if (p) {
        expect(seen.has(p.slug)).toBe(false);
        seen.add(p.slug);
      }
    }
    expect(seen.size).toBe(40);
  });

  it('a painting level keeps the painting look in its tones', () => {
    const def = makeLevel(1, 'pour');
    expect(def.title).toContain(paintingFor(1, 'pour')!.title);
    expect(def.pic.palette.length).toBeLessThanOrEqual(5);
    expect(new Set(def.pic.tones).size).toBeGreaterThan(40);
  });
});

describe('display tones', () => {
  it.each([1, 3, 20, 45, 120])('every block on level %i looks closest to its own cup color', (n) => {
    for (const mode of ['munch', 'pour'] as const) {
      const pic = levelPicture(n, mode);
      const seen = new Set<number>();
      for (let i = 0; i < pic.cells.length; i++) {
        const c = pic.cells[i];
        const key = pic.tones![i] * 64 + c;
        if (c < 0 || seen.has(key)) continue;
        seen.add(key);
        const t = '#' + pic.tones![i].toString(16).padStart(6, '0');
        const own = colorDist(t, pic.palette[c]);
        pic.palette.forEach((p, j) => {
          if (j !== c) expect(own).toBeLessThan(colorDist(t, p));
        });
      }
    }
  });

  it('pictures are shaded with many more tones than playable colors', () => {
    const def = makeLevel(20, 'munch');
    expect(def.pic.tones?.length).toBe(def.pic.cells.length);
    expect(new Set(def.pic.tones).size).toBeGreaterThan(def.pic.palette.length * 3);
  });

  it('tones travel with the sand in Pour', () => {
    const def = makeLevel(5, 'pour');
    const s = newState(def, true);
    const pairs = (st: typeof s) => {
      const m = new Map<string, number>();
      for (let i = 0; i < st.cells.length; i++) if (st.cells[i] >= 0) {
        const k = `${st.cells[i]}:${st.tones![i]}`;
        m.set(k, (m.get(k) ?? 0) + 1);
      }
      return m;
    };
    const start = pairs(s);
    // Take some sand, let the rest slide, and check no grain changed its look.
    tap(s, 0);
    let taken = 0;
    for (let i = 0; i < 40; i++) taken += tick(s).taken.length;
    expect(taken).toBeGreaterThan(0);
    const after = pairs(s);
    let lost = 0;
    for (const [k, n] of start) {
      expect(after.get(k) ?? 0).toBeLessThanOrEqual(n);
      lost += n - (after.get(k) ?? 0);
    }
    expect(lost).toBe(taken);
    for (const k of after.keys()) expect(start.has(k)).toBe(true);
  });
});

describe('rules', () => {
  it('losing when all slots are stuck', () => {
    const def = makeLevel(1, 'munch');
    const s = newState(def);
    // Playing the lanes greedily in order eventually ends, won or lost, never hangs.
    let guard = 0;
    while (status(s) === 'playing' && guard++ < 500) {
      const lane = s.lanes.findIndex((l) => l.length > 0);
      if (lane < 0 || !tap(s, lane)) break;
      runToStable(s);
    }
    expect(['won', 'lost']).toContain(status(s));
  });
});
