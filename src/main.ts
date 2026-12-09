import './style.css';
import { setSound } from './audio';
import { imageToPicture } from './art/import';
import { loadPaintings } from './art/paintings';
import { LevelDef, Mode, Picture, Status } from './engine/game';
import { LEVELS_PER_TOUR, levelPicture, todayKey, tourOf } from './levels';
import { buildLevelAsync, Play } from './play';
import { Board, drawPicture } from './render/board';
import { load, reset, SaveData, Speed, store, TICK_MS } from './save';

const app = document.getElementById('app')!;
let save: SaveData = load();
let board: Board | null = null;
let startToken = {};
setSound(save.settings.sound);

const MODE_INFO: Record<Mode, { name: string; blurb: string; icon: string }> = {
  munch: { name: 'Munch', blurb: 'Send Roadies to chew through the picture, one color at a time.', icon: '🤘' },
  pour: { name: 'Pour', blurb: 'A sand painting over a sieve: set out cups and catch each color as it falls.', icon: '🥤' },
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { cls?: string } = {}, ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  const { cls, ...rest } = props;
  if (cls) e.className = cls;
  Object.assign(e, rest);
  for (const k of kids) e.append(k);
  return e;
}

function screen(...kids: Node[]) {
  startToken = {};
  board?.destroy();
  board = null;
  app.replaceChildren(...kids);
  window.scrollTo(0, 0);
}

function header(title: string, back?: () => void, ...right: Node[]) {
  return el(
    'header',
    { cls: 'bar' },
    back ? el('button', { cls: 'icon', textContent: '←', ariaLabel: 'Back', onclick: back }) : el('span'),
    el('h2', { textContent: title }),
    el('div', { cls: 'bar-right' }, ...right),
  );
}

function previewCanvas(pic: Picture, cls = 'preview') {
  const c = el('canvas', { cls });
  drawPicture(c, pic);
  return c;
}

// ---------------- Home ----------------

function home() {
  const hero = levelPicture(save.unlocked.munch, 'munch');
  const cards = (['munch', 'pour'] as Mode[]).map((m) => {
    const n = save.unlocked[m];
    return el(
      'button',
      { cls: `mode-card ${m}`, onclick: () => start({ kind: 'level', mode: m, n }) },
      el('div', { cls: 'mode-icon', textContent: MODE_INFO[m].icon }),
      el('div', { cls: 'mode-text' }, el('strong', { textContent: MODE_INFO[m].name }), el('span', { textContent: MODE_INFO[m].blurb })),
      el('div', { cls: 'mode-level' }, el('small', { textContent: tourOf(n).label }), el('b', { textContent: `Level ${n}` })),
    );
  });
  const today = todayKey();
  const dailyBtn = (m: Mode) => {
    const done = save.daily[`${m}:${today}`];
    return el('button', { cls: 'chip', textContent: `${done ? '✔ ' : ''}Daily ${MODE_INFO[m].name}`, onclick: () => start({ kind: 'daily', mode: m, key: today }) });
  };
  screen(
    el(
      'main',
      { cls: 'home' },
      el('h1', { cls: 'logo' }, el('span', { textContent: 'Matto' }), el('span', { textContent: 'Painto' })),
      el('p', { cls: 'tag', textContent: 'Pixel rock puzzles · free · no ads, ever' }),
      el('div', { cls: 'hero' }, previewCanvas(hero)),
      ...cards,
      el('div', { cls: 'chips' }, dailyBtn('munch'), dailyBtn('pour')),
      el(
        'div',
        { cls: 'chips' },
        el('button', { cls: 'chip', textContent: '🗺️ Levels', onclick: () => levels('munch') }),
        el('button', { cls: 'chip', textContent: '🖼️ Your image', onclick: importScreen }),
        el('button', { cls: 'chip', textContent: '⚙️ Settings', onclick: settings }),
      ),
      el('button', { cls: 'link', textContent: 'How to play', onclick: howTo }),
    ),
  );
}

function howTo() {
  screen(
    header('How to play', home),
    el(
      'main',
      { cls: 'page prose' },
      el('h3', { textContent: '🤘 Munch' }),
      el('p', { textContent: 'Roadies wait in lanes at the bottom. Tap a lane to send its front Roadie to a free slot. It eats blocks of its own color, starting from the bottom of the picture and tunnelling upward, until its number reaches zero. Then it leaves and frees the slot.' }),
      el('h3', { textContent: '🥤 Pour' }),
      el('p', { textContent: 'The painting is colored sand in a glass tank whose floor is a sieve. Tap a lane to put its front cup under the tank. Any sand of that color touching the floor falls through into the cup, and the sand above slides down to fill the gaps. A full cup flies away.' }),
      el('h3', { textContent: 'Watch your slots' }),
      el('p', { textContent: "If every slot is taken and none of them can reach its color, you're stuck. Look at which colors are reachable before you tap. Every picture is 128×128. Higher levels have more colors, spread over more separate layers, so the same color comes back again and again. They also have fewer slots, and some units are hidden as \"?\" until they reach the front of their lane." }),
      el('h3', { textContent: 'Helpers' }),
      el('p', { textContent: 'Undo and +1 Slot are always free. Using them costs a star on that level, nothing more.' }),
    ),
  );
}

// ---------------- Levels ----------------

function levels(mode: Mode) {
  const top = save.unlocked[mode];
  const tours = tourOf(top).index + 2;
  const list = el('main', { cls: 'page' });
  const tabs = el(
    'div',
    { cls: 'tabs' },
    ...(['munch', 'pour'] as Mode[]).map((m) => el('button', { cls: m === mode ? 'on' : '', textContent: `${MODE_INFO[m].icon} ${MODE_INFO[m].name}`, onclick: () => levels(m) })),
  );
  list.append(tabs);
  for (let t = 0; t < tours; t++) {
    const first = t * LEVELS_PER_TOUR + 1;
    const grid = el('div', { cls: 'grid' });
    for (let n = first; n < first + LEVELS_PER_TOUR; n++) {
      const locked = n > top;
      const stars = save.stars[mode][n] ?? 0;
      const kind = n % 10 === 0 ? ' boss' : '';
      grid.append(
        el(
          'button',
          { cls: `lvl${locked ? ' locked' : ''}${n === top ? ' current' : ''}${kind}`, disabled: locked, onclick: () => start({ kind: 'level', mode, n }) },
          el('span', { textContent: String(n) }),
          el('small', { textContent: locked ? '🔒' : '★'.repeat(stars) + '☆'.repeat(3 - stars) }),
        ),
      );
    }
    list.append(el('h3', { textContent: tourOf(first).label }), grid);
  }
  screen(header('Levels', home), list);
  list.querySelector('.current')?.scrollIntoView({ block: 'center' });
}

// ---------------- Game ----------------

function start(p: Play) {
  screen(el('main', { cls: 'loading' }, el('div', { cls: 'spinner' }), el('p', { textContent: 'Tuning up…' }), el('button', { cls: 'link', textContent: 'Back', onclick: home })));
  const token = (startToken = {});
  void buildLevelAsync(p).then((def) => {
    if (token !== startToken) return; // the player left before it was ready
    play(p, def);
    // Build the next level while this one is played.
    if (p.kind === 'level') void buildLevelAsync({ ...p, n: p.n + 1 });
  });
}
function play(p: Play, def: LevelDef) {
  const undoBtn = el('button', { cls: 'pill', textContent: '↶ Undo' });
  const slotBtn = el('button', { cls: 'pill', textContent: '+1 Slot' });
  const canvas = el('canvas', { cls: 'board' });
  const wrap = el('div', { cls: 'board-wrap' }, canvas);
  const sub = el('small', { textContent: def.subtitle });
  const bar = header(def.title, home, undoBtn, slotBtn);
  bar.querySelector('h2')!.append(sub);
  screen(el('div', { cls: `game ${def.mode}` }, bar, wrap));

  const refresh = () => {
    undoBtn.disabled = !board || board.undoLeft === 0;
    slotBtn.disabled = !board || board.extraSlotUsed;
  };
  board = new Board(canvas, def, {
    tickMs: () => TICK_MS[save.settings.speed],
    symbols: () => save.settings.symbols,
    onChange: refresh,
    onEnd: (st) => finish(p, def, st, wrap),
  });
  undoBtn.onclick = () => board?.undo();
  slotBtn.onclick = () => board?.addSlot();
  refresh();
}

function finish(p: Play, def: LevelDef, st: Status, wrap: HTMLElement) {
  const b = board!;
  const overlay = el('div', { cls: 'overlay' });
  const close = () => overlay.remove();
  if (st === 'won') {
    const stars = 3 - Math.min(2, b.helpersUsed);
    if (p.kind === 'level') {
      save.stars[p.mode][p.n] = Math.max(stars, save.stars[p.mode][p.n] ?? 0);
      save.unlocked[p.mode] = Math.max(save.unlocked[p.mode], p.n + 1);
    }
    if (p.kind === 'daily') save.daily[`${p.mode}:${p.key}`] = true;
    store(save);
    const reveal = el('canvas', { cls: 'reveal' });
    const next =
      p.kind === 'level'
        ? el('button', { cls: 'big', textContent: `Next: Level ${p.n + 1} →`, onclick: () => start({ ...p, n: p.n + 1 }) })
        : el('button', { cls: 'big', textContent: p.kind === 'custom' ? 'Play again' : 'Home', onclick: () => (p.kind === 'custom' ? start(p) : home()) });
    overlay.append(
      el(
        'div',
        { cls: 'card' },
        el('h2', { textContent: ['Encore!', 'Rock on!', 'Nailed it!', 'Sold out!'][Math.floor(Math.random() * 4)] }),
        reveal,
        el('div', { cls: 'stars', textContent: '★'.repeat(stars) + '☆'.repeat(3 - stars) }),
        el('p', { cls: 'muted', textContent: def.title }),
        next,
        el('button', { cls: 'link', textContent: 'Menu', onclick: home }),
      ),
    );
    const t0 = performance.now();
    const anim = (now: number) => {
      const t = Math.min(1, (now - t0) / 900);
      drawPicture(reveal, def.pic, t);
      if (t < 1 && reveal.isConnected) requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  } else {
    overlay.append(
      el(
        'div',
        { cls: 'card' },
        el('h2', { textContent: 'Stuck!' }),
        el('p', { cls: 'muted', textContent: 'Every slot is full and nobody can reach their color.' }),
        el('button', { cls: 'big', textContent: '↶ Undo last move', disabled: b.undoLeft === 0, onclick: () => (close(), b.undo()) }),
        el('button', { cls: 'big alt', textContent: '+1 Slot', disabled: b.extraSlotUsed, onclick: () => (close(), b.addSlot()) }),
        el('button', { cls: 'big alt', textContent: '⟲ Restart', onclick: () => play(p, def) }),
        el('button', { cls: 'link', textContent: 'Menu', onclick: home }),
      ),
    );
  }
  wrap.append(overlay);
}

// ---------------- Import ----------------

function importScreen() {
  let pic: Picture | null = null;
  let file: File | null = null;
  const prev = el('canvas', { cls: 'preview big' });
  const info = el('p', { cls: 'muted', textContent: 'Pick a picture from your device. It never leaves your phone or computer.' });
  const size = select([32, 64, 96, 128], 128, (n) => `${n}×${n}`);
  const colors = select([3, 4, 5, 6, 7, 8, 10, 12], 6, (n) => `${n} colors`);
  const diff = select([3, 20, 50, 100, 180], 20, (n) => ({ 3: 'Chill', 20: 'Normal', 50: 'Tricky', 100: 'Hard', 180: 'Brutal' })[n]!);
  const playBtns = (['munch', 'pour'] as Mode[]).map((m) =>
    el('button', {
      cls: 'big',
      textContent: `Play ${MODE_INFO[m].icon} ${MODE_INFO[m].name}`,
      disabled: true,
      onclick: () => pic && start({ kind: 'custom', mode: m, pic, level: +diff.value, name: (file?.name ?? 'Image').replace(/\.[^.]+$/, '') }),
    }),
  );
  const rebuild = async () => {
    if (!file) return;
    const n = +size.value;
    try {
      pic = await imageToPicture(file, n, n, +colors.value);
      drawPicture(prev, pic);
      info.textContent = `${n}×${n} pixels, ${pic.palette.length} colors.`;
      playBtns.forEach((b) => (b.disabled = false));
    } catch {
      info.textContent = "Couldn't read that image. Try a PNG or JPG.";
    }
  };
  const input = el('input', { type: 'file', accept: 'image/*', cls: 'file' });
  input.onchange = () => {
    file = input.files?.[0] ?? null;
    void rebuild();
  };
  size.onchange = colors.onchange = () => void rebuild();
  screen(
    header('Your image', home),
    el(
      'main',
      { cls: 'page center' },
      el('label', { cls: 'big file-label' }, '📁 Choose image', input),
      prev,
      info,
      el('div', { cls: 'row' }, size, colors, diff),
      ...playBtns,
      el('p', { cls: 'muted small', textContent: 'Tip: logos and simple, bold images make the best puzzles. Only use images you have the right to use.' }),
    ),
  );
}

function select<T extends number>(values: T[], def: T, label: (v: T) => string) {
  const s = el('select');
  for (const v of values) s.append(el('option', { value: String(v), textContent: label(v), selected: v === def }));
  return s;
}

// ---------------- Settings ----------------

function settings() {
  const speeds: Speed[] = ['slow', 'normal', 'fast', 'turbo'];
  const seg = el(
    'div',
    { cls: 'tabs' },
    ...speeds.map((s) =>
      el('button', {
        cls: save.settings.speed === s ? 'on' : '',
        textContent: s[0].toUpperCase() + s.slice(1),
        onclick: () => {
          save.settings.speed = s;
          store(save);
          settings();
        },
      }),
    ),
  );
  const toggle = (label: string, key: 'sound' | 'symbols') =>
    el(
      'label',
      { cls: 'toggle' },
      el('span', { textContent: label }),
      el('input', {
        type: 'checkbox',
        checked: save.settings[key],
        onchange: (e: Event) => {
          save.settings[key] = (e.target as HTMLInputElement).checked;
          setSound(save.settings.sound);
          store(save);
        },
      }),
    );
  screen(
    header('Settings', home),
    el(
      'main',
      { cls: 'page' },
      el('h3', { textContent: 'Speed' }),
      seg,
      el('h3', { textContent: 'Options' }),
      toggle('Sound', 'sound'),
      toggle('Color symbols (colorblind help)', 'symbols'),
      el('h3', { textContent: 'Progress' }),
      el('p', { cls: 'muted', textContent: `Munch: level ${save.unlocked.munch} · Pour: level ${save.unlocked.pour}. Saved on this device only.` }),
      el('button', {
        cls: 'big alt',
        textContent: 'Reset progress',
        onclick: () => {
          if (confirm('Erase all progress on this device?')) {
            save = reset();
            settings();
          }
        },
      }),
      el('p', { cls: 'muted small', textContent: 'MattoPainto is free. No ads, no purchases, no accounts, no tracking. Paintings are public-domain works by the old masters (images via Wikimedia Commons); all other art is original.' }),
    ),
  );
}

// ---------------- Boot ----------------

// The menus show level pictures, so wait for the paintings (they come from the
// cache after the first visit).
void loadPaintings().then(home);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
