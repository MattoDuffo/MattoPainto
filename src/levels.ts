import { composeArt, reduceColors, THEMES } from './art/compose';
import { LevelDef, Mode, Picture } from './engine/game';
import { buildLevel, Difficulty } from './engine/generator';
import { hashString, mulberry32 } from './engine/rng';

export const LEVELS_PER_TOUR = 50;

export function tourOf(level: number) {
  const t = Math.floor((level - 1) / LEVELS_PER_TOUR);
  const theme = THEMES[t % THEMES.length];
  const encore = Math.floor(t / THEMES.length);
  return { index: t, theme, label: encore ? `${theme.name} Encore ${encore}` : `${theme.name} Tour` };
}

export type LevelKind = 'normal' | 'breather' | 'boss';

export function kindOf(level: number): LevelKind {
  if (level % 10 === 0) return 'boss';
  if (level % 5 === 0) return 'breather';
  return 'normal';
}

/** Difficulty rises smoothly with the level number, with no upper end. */
export function difficultyFor(level: number, mode: Mode): { diff: Difficulty; size: number; colors: number } {
  const n = level;
  const kind = kindOf(n);
  const size = Math.min(mode === 'munch' ? 36 : 32, 15 + Math.floor(n / 4));
  const colors = Math.min(10, 3 + Math.floor(n / 6));
  const lanes = n < 4 ? 2 : n < 15 ? 3 : n < 60 ? 4 : 5;
  const slots = n < 50 ? 5 : 4;
  const cells = size * size;
  const targetUnits = Math.min(60, 8 + Math.floor(n / 2));
  const capMid = Math.max(4, Math.round(cells / targetUnits));
  let swaps = Math.min(400, Math.floor(n * 1.4));
  if (kind === 'breather') swaps = Math.floor(swaps * 0.35);
  if (kind === 'boss') swaps = Math.floor(swaps * 1.6) + 6;
  const diff: Difficulty = {
    lanes,
    slots,
    capMin: Math.max(3, Math.round(capMid * 0.6)),
    capMax: Math.max(5, Math.round(capMid * 1.4)),
    swaps,
    window: 1 + Math.min(8, Math.floor(n / 12)),
    hiddenFrac: n < 25 ? 0 : Math.min(0.45, (n - 25) / 160),
  };
  return { diff, size, colors };
}

export function makeLevel(level: number, mode: Mode): LevelDef {
  const rng = mulberry32(hashString(`${mode}:${level}`));
  const { theme } = tourOf(level);
  const { diff, size, colors } = difficultyFor(level, mode);
  const art = composeArt(theme, size, size, rng);
  const pic = reduceColors(art.pic, colors);
  const kind = kindOf(level);
  const sub = kind === 'boss' ? 'Boss level' : kind === 'breather' ? 'Breather' : theme.name;
  return buildLevel(pic, mode, diff, rng, `Level ${level} · ${art.name}`, sub);
}

/** Just the picture for a level (no solving), for menus. Same art as makeLevel. */
export function levelPicture(level: number, mode: Mode): Picture {
  const rng = mulberry32(hashString(`${mode}:${level}`));
  const { size, colors } = difficultyFor(level, mode);
  return reduceColors(composeArt(tourOf(level).theme, size, size, rng).pic, colors);
}

export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function makeDaily(mode: Mode, key = todayKey()): LevelDef {
  const rng = mulberry32(hashString(`daily:${mode}:${key}`));
  const theme = THEMES[hashString(key) % THEMES.length];
  const { diff, size, colors } = difficultyFor(70, mode);
  const art = composeArt(theme, size, size, rng);
  const pic = reduceColors(art.pic, colors);
  return buildLevel(pic, mode, diff, rng, `Daily · ${art.name}`, key);
}

export function makeCustom(pic: Picture, mode: Mode, level: number, name: string): LevelDef {
  const rng = mulberry32(hashString(`custom:${name}:${level}`));
  const { diff } = difficultyFor(level, mode);
  return buildLevel(pic, mode, diff, rng, name, 'Your image');
}
