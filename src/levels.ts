import { composeArt, refineColors, THEMES } from './art/compose';
import { LevelDef, Mode, Picture } from './engine/game';
import { buildLevel, Difficulty } from './engine/generator';
import { hashString, mulberry32, shuffle } from './engine/rng';
import { getPaintings, Painting, paintingPicture } from './art/paintings';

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

/** Every level is a 128×128 picture; size never changes with difficulty. */
export const SIZE = 128;

export interface LevelShape {
  diff: Difficulty;
  colors: number; // how many colors the picture keeps
  layers: number; // how many separate bands those colors are spread over
}

/**
 * Difficulty rises smoothly with the level number, with no upper end. It comes
 * from the colors: how many there are, how many separate layers they come back
 * in, and how scrambled the order of units is. Never from picture size.
 */
export function difficultyFor(level: number, cells = SIZE * SIZE): LevelShape {
  const n = level;
  const kind = kindOf(n);
  // Many narrow colors: 5 at the start, one more every 4 levels, up to 16.
  let colors = Math.min(16, 5 + Math.floor(n / 4));
  let layers = Math.min(20, 3 + Math.floor(n / 4));
  const lanes = n < 4 ? 2 : n < 15 ? 3 : n < 60 ? 4 : 5;
  const slots = n < 50 ? 5 : 4;
  const targetUnits = Math.min(70, 10 + Math.floor(n / 2));
  const capMid = Math.max(4, Math.round(cells / targetUnits));
  let swaps = Math.min(400, Math.floor(n * 1.4));
  if (kind === 'breather') {
    swaps = Math.floor(swaps * 0.35);
    layers = Math.max(3, layers - 4);
  }
  if (kind === 'boss') {
    swaps = Math.floor(swaps * 1.6) + 6;
    layers += 3;
    colors = Math.min(16, colors + 1);
  }
  const diff: Difficulty = {
    lanes,
    slots,
    capMin: Math.max(3, Math.round(capMid * 0.6)),
    capMax: Math.max(5, Math.round(capMid * 1.4)),
    swaps,
    window: 1 + Math.min(8, Math.floor(n / 12)),
    hiddenFrac: n < 25 ? 0 : Math.min(0.45, (n - 25) / 160),
  };
  return { diff, colors, layers };
}

/**
 * Two levels in three are a famous painting; every third level is drawn art
 * from the current tour. Paintings come round in a shuffled order, so all of
 * them are seen before any repeats, and Munch and Pour start at different
 * points in that order.
 */
/**
 * Drawn art plans about two thirds of the colors as separate shapes and
 * leaves the rest to split shades (highlights, shadows) into colors of their own.
 */
const planColors = (colors: number) => Math.max(3, Math.round(colors * 0.65));

export function paintingFor(level: number, mode: Mode): Painting | null {
  const all = getPaintings();
  if (!all.length || level % 3 === 0) return null;
  const k = level - Math.floor(level / 3) - 1 + (mode === 'pour' ? Math.floor(all.length / 2) : 0);
  const cycle = Math.floor(k / all.length);
  const order = shuffle(mulberry32(hashString(`paintings:${cycle}`)), all.map((_, i) => i));
  return all[order[k % all.length]];
}

function levelArt(level: number, mode: Mode) {
  const rng = mulberry32(hashString(`${mode}:${level}`));
  const { theme } = tourOf(level);
  const shape = difficultyFor(level);
  const painting = paintingFor(level, mode);
  if (painting) return { rng, shape, painting, name: painting.title, pic: paintingPicture(painting, shape.colors) };
  const art = composeArt(theme, SIZE, SIZE, rng, shape.layers, undefined, planColors(shape.colors));
  return { rng, shape, painting, name: art.name, pic: refineColors(art.pic, shape.colors) };
}

export function makeLevel(level: number, mode: Mode): LevelDef {
  const { rng, shape, painting, name, pic } = levelArt(level, mode);
  const kind = kindOf(level);
  const label = painting ? `${painting.artist}, ${painting.year}` : tourOf(level).theme.name;
  const sub = kind === 'boss' ? `Boss level · ${label}` : kind === 'breather' ? `Breather · ${label}` : label;
  return buildLevel(pic, mode, shape.diff, rng, `Level ${level} · ${name}`, sub);
}

/** Just the picture for a level (no solving), for menus. Same art as makeLevel. */
export function levelPicture(level: number, mode: Mode): Picture {
  return levelArt(level, mode).pic;
}

export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function makeDaily(mode: Mode, key = todayKey()): LevelDef {
  const rng = mulberry32(hashString(`daily:${mode}:${key}`));
  const shape = difficultyFor(70);
  const all = getPaintings();
  // Every other day the daily puzzle is a painting.
  if (all.length && hashString(`daily-kind:${key}`) % 2 === 0) {
    const p = all[hashString(`daily-painting:${mode}:${key}`) % all.length];
    return buildLevel(paintingPicture(p, shape.colors), mode, shape.diff, rng, `Daily · ${p.title}`, `${key} · ${p.artist}`);
  }
  const theme = THEMES[hashString(key) % THEMES.length];
  const art = composeArt(theme, SIZE, SIZE, rng, shape.layers, undefined, planColors(shape.colors));
  const pic = refineColors(art.pic, shape.colors);
  return buildLevel(pic, mode, shape.diff, rng, `Daily · ${art.name}`, key);
}

export function makeCustom(pic: Picture, mode: Mode, level: number, name: string): LevelDef {
  const rng = mulberry32(hashString(`custom:${name}:${level}`));
  const { diff } = difficultyFor(level, pic.w * pic.h);
  return buildLevel(pic, mode, diff, rng, name, 'Your image');
}
