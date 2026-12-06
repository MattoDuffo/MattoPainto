import { Mode } from './engine/game';

export type Speed = 'slow' | 'normal' | 'fast' | 'turbo';

export interface SaveData {
  unlocked: Record<Mode, number>; // highest level you can play
  stars: Record<Mode, Record<number, number>>;
  daily: Record<string, boolean>; // "pour:2026-12-06" -> done
  settings: { speed: Speed; sound: boolean; symbols: boolean };
}

const KEY = 'mattopainto.v1';

function fresh(): SaveData {
  return {
    unlocked: { munch: 1, pour: 1 },
    stars: { munch: {}, pour: {} },
    daily: {},
    settings: { speed: 'normal', sound: true, symbols: false },
  };
}

export function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw);
    const f = fresh();
    return {
      unlocked: { ...f.unlocked, ...d.unlocked },
      stars: { munch: { ...d.stars?.munch }, pour: { ...d.stars?.pour } },
      daily: { ...d.daily },
      settings: { ...f.settings, ...d.settings },
    };
  } catch {
    return fresh();
  }
}

export function store(d: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* storage full or blocked: progress just isn't kept */
  }
}

export function reset(): SaveData {
  const d = fresh();
  store(d);
  return d;
}

export const TICK_MS: Record<Speed, number> = { slow: 75, normal: 42, fast: 22, turbo: 9 };
