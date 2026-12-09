import { LevelDef, Mode, Picture } from './engine/game';

export type Play =
  | { kind: 'level'; mode: Mode; n: number }
  | { kind: 'daily'; mode: Mode; key: string }
  | { kind: 'custom'; mode: Mode; pic: Picture; level: number; name: string };

const keyOf = (p: Play) =>
  p.kind === 'level' ? `L:${p.mode}:${p.n}` : p.kind === 'daily' ? `D:${p.mode}:${p.key}` : `C:${p.mode}:${p.name}:${p.level}:${p.pic.w}`;

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, (d: LevelDef) => void>();
const cache = new Map<string, Promise<LevelDef>>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; def: LevelDef }>) => {
      waiting.get(e.data.id)?.(e.data.def);
      waiting.delete(e.data.id);
    };
  }
  return worker;
}

/** Builds a level in the background. Repeat requests share one build. */
export function buildLevelAsync(p: Play): Promise<LevelDef> {
  const k = keyOf(p);
  let pr = cache.get(k);
  if (!pr) {
    pr = new Promise<LevelDef>((resolve) => {
      const id = nextId++;
      waiting.set(id, resolve);
      getWorker().postMessage({ id, play: p });
    });
    cache.set(k, pr);
    // Keep only a few finished levels around.
    if (cache.size > 6) cache.delete(cache.keys().next().value!);
  }
  return pr;
}
