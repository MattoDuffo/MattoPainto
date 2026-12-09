// Builds levels off the main thread so the screen never freezes.
import { LevelDef } from './engine/game';
import { makeCustom, makeDaily, makeLevel } from './levels';
import type { Play } from './play';
import { loadPaintings } from './art/paintings';

self.onmessage = async (e: MessageEvent<{ id: number; play: Play }>) => {
  await loadPaintings();
  const { id, play } = e.data;
  let def: LevelDef;
  if (play.kind === 'level') def = makeLevel(play.n, play.mode);
  else if (play.kind === 'daily') def = makeDaily(play.mode, play.key);
  else def = makeCustom(play.pic, play.mode, play.level, play.name);
  (self as unknown as Worker).postMessage({ id, def });
};
