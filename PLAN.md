# MattoPainto: Plan

A free browser game with no ads where you clear and pour pixel-art pictures. It has two modes. The mechanics come from the "pixel-art color sort" genre (games like *Food Hunt: Pixel Puzzle*). The name, art, characters, levels and look are all our own.

---

## 1. Ground rules

| Topic | Decision |
|---|---|
| Relation to existing games | **Same genre and similar rules, but an original game.** We won't copy another game's name, characters (no ants), art, sounds, level layouts or UI. |
| Band logos | **We won't ship real band logos.** They are trademarks and copyrighted art, and putting them in a public game could get it taken down. What we do instead (see §5): **original rock and music art**, plus an **"Import your own image"** feature. On your own device you can turn any picture into a level, including a logo you own or a photo. |
| Money | 100% free. No ads, no in-app purchases, no accounts, no tracking. |
| Platform | Mobile-first web app (PWA). Installable on a phone home screen, works offline, and also works on desktop. |

---

## 2. Mode A: "Munch" (pick in the right order)

**How it plays** (our version of the genre):
1. A pixel-art picture sits at the top. Each pixel is a colored block.
2. At the bottom is a **queue of "Roadies"**: little characters, one color each, each with a number such as `12` that says how many blocks they can eat.
3. Tap a Roadie and it marches up and eats **reachable** blocks of its color. A block is reachable if it is exposed from the bottom or edge, so eating opens up the blocks behind it.
4. If a Roadie can't fill its count right now, it waits in one of a few **holding slots** (5 at the start).
5. A waiting Roadie automatically goes back to eating when its color becomes reachable again.
6. **Win:** the picture is fully eaten (a "reveal" shows the finished art). **Lose:** all holding slots are full and nobody can move.
7. Helpers you earn by playing, never sold: *Undo*, *+1 slot*, *Shuffle queue*.

**Rules for difficulty:** number of colors, picture size, queue length visible (2–4 Roadies shown), number of holding slots, plus late-game twists:
- *Hidden Roadies* (color shown as "?" until they reach the front)
- *Locked blocks* (need 2 bites)
- *Chained Roadies* (two must go together)

## 3. Mode B: "Pour" (cups under the painting)

This is the second game you described. I couldn't identify it from the search; the closest similar games I found are *Color Flow: Path Puzzle*, *Cup Quest* and *FillCups*. If you know its name, tell me. Either way, we build our own version from your description:

1. The pixel painting sits at the top, under "gravity".
2. At the bottom is a **row of cup slots** (4–6). Below that is a **supply of cups** (colored, each with a capacity, for example 8, 16 or 24).
3. Drag or tap a cup into a slot. Pixels of **that color** in the painting's exposed bottom layer **loosen and slide down** in a little stream into the cup.
4. As pixels leave, the pixels above **fall and settle**, like sand. That exposes new colors.
5. A full cup gets a lid and flies away, which frees the slot.
6. **Lose:** every slot holds a cup whose color has no reachable pixels and the supply can't help. **Win:** the painting is empty and a reveal plays.
7. Twists for later levels: *mixed cups* (2 colors), *stone pixels* that only break when the pixels next to them are cleared, *conveyor supply* (cups arrive over time), and *tiny slots* (only 3).

The pixel "sliding into the cups" animation is the main thing this mode needs to feel good: particle streams plus a falling-sand simulation on the grid.

---

## 4. Huge number of stages + rising difficulty

We get effectively unlimited stages from **hand-made art × procedural difficulty**:

- **Art library:** about 150 original pixel-art pictures at launch, grouped into themed "Tours" (see §5). Each is stored as a small palette and pixel grid (JSON or PNG).
- **Level generator:** given (picture, level number, seed) it computes the
  - picture scale (16×16 → 64×64),
  - color count (merging or splitting palette colors: 3 → 12),
  - Roadie or cup sizes and order, slot count, and which twists are on.
- **Solvability check:** every generated level runs through a fast solver/simulator. It is kept only if it can be won, and the solver's search effort is used to grade difficulty. That gives a smooth curve with a "breather" level every 5 and a "boss" level every 10.
- **Structure:** Tour 1–N with 50 levels each, then an **Endless** mode (seeded, infinite) and a **Daily Puzzle** (same seed for everyone that day).
- Each mode has its own level track. Progress, stars and best times are saved locally on the device (localStorage).

## 5. Art direction ("cooler images")

The theme is a **rock / music / street-art** style that is ours, not copied from real bands:
- Tours: *Garage* (guitars, amps, cassettes), *Metal* (skulls, flames, lightning), *Punk* (safety pins, spray cans), *Synthwave* (palm sunsets, retro cars), *Hip-Hop* (boomboxes, sneakers), *Festival* (stages, crowds) and *Fake Bands*: original made-up band logos and album covers.
- **Image Import:** upload any image. The app crops it, shrinks it to a pixel grid, reduces it to N colors and builds a level for both modes. It stays only on your device, with nothing uploaded.
- Art is drawn as indexed-palette sprites, so one image can look different at each difficulty.

---

## 6. Tech

- **Stack:** TypeScript + Vite, HTML5 Canvas 2D for the board (fast, crisp pixels), plain DOM/CSS for menus. No backend.
- **Core modules**
  - `engine/grid.ts`: pixel grid and reachability rules
  - `engine/munch.ts`, `engine/pour.ts`: rules for each mode (pure and testable)
  - `engine/sand.ts`: falling-sand settle step for Pour
  - `gen/generator.ts`, `gen/solver.ts`: level generation, validation and grading
  - `art/`: palette sprite library, `art/import.ts` (image → level via color quantization)
  - `render/`: canvas renderer, particles, reveal animation
  - `ui/`: menus, level map, settings (speed slider, sound, colorblind patterns)
  - `save/`: local progress
- **Accessibility:** colorblind mode (a symbol on each color), adjustable animation speed (players of the genre commonly complain that it's too slow), and works one-handed.
- **Hosting:** GitHub Pages from this repo, deployed automatically on push. It's a PWA, so it works offline.
- **Tests:** Vitest on engine, solver and generator (every generated level must be solvable). A Playwright smoke test plays one level of each mode.

## 7. Milestones

1. **Skeleton:** Vite + TS project, canvas board, a hand-made test picture, Pages deploy.
2. **Munch mode playable:** rules, Roadie queue, slots, win/lose, undo.
3. **Pour mode playable:** cup slots, supply, falling sand, stream animation.
4. **Generator + solver:** procedural levels, difficulty grading, 2 Tours of art.
5. **Content and polish:** the full art library (~150), the reveal, sound/haptics, helpers, Endless + Daily.
6. **Image Import + PWA:** offline install, settings, accessibility.
7. **Playtest pass:** tune the difficulty curve and fix balance.

## 8. Decisions (answered)

1. Name: **MattoPainto**.
2. Reference for Pour: "Sand Drop – Color sort puzzle"-style games. Pour follows the description: cups under the painting, pixels slide down into them.
3. Art: rock/music Tours.
4. Image Import: in the first version.

## 9. Status (v0.1)

Built: milestones 1–4 and 6, plus part of 5.
- Both modes are playable, with Undo and +1 Slot.
- Endless levels across 6 themed tours plus Encore tours, with breather and boss levels.
- A solver checks every level can be won. Daily puzzles, Image Import, settings (speed, sound, colorblind symbols), offline PWA, GitHub Pages workflow.

Changes from the plan:
- Art is 22 subjects drawn as shapes (`src/art/subjects.ts`) at the full 128×128, with lit/shaded tones, outlines and drop shadows, plus procedural backgrounds, palette shuffles and made-up band logos, instead of 150 separate images. The palette is planned per level's color budget (background, subject and outline colors) rather than merged afterwards, so the subject never melts into the background.
- Pictures separate look from play: `Picture.tones` holds a display color per block (moved with the sand in Pour), while `cells` holds the playable color. Shading, gradients and drop shadows only change tones, so a 4-color level still shows 30+ tones. Playable colors run 5 → 16 (+1 every 4 levels). Drawn art plans about two thirds of them as shapes and `refineColors` splits shades within a shape into the rest, never across shapes; tones stay close to their own color (tested); themes have 5 background colors and 2 accents to support that.
- Two levels in three use one of 41 public-domain paintings (`src/art/paintings.png`, a grayscale atlas of palette indices with palettes in `paintings-list.ts`, built by `scripts/build-paintings.py`; loaded at start-up, with drawn art as the fallback). They are cut to the level's playable colors by k-means, with each block's real color as its tone; they cycle in a shuffled order, so none repeats until all have been seen.
- Absorbing is deliberately slow: a unit takes about cap/150 blocks per tick (`TICKS_PER_UNIT`), so a big cup fills over a few seconds.
- Munch eats upward from the bottom edge, not from every edge. Every edge was much too easy in testing.

**Pour reworked to match the reference game** (*Sand Drop! – Color Sort Puzzle*):
- The painting is falling sand in a tank, with an opening above each cup slot. Openings are 3 cells wide.
- Grains fall, slide diagonally, and creep along the floor toward the nearest opening.
- A waiting cup moves to a free opening that shows its color.
- The solver's "already seen" check includes the board shape, because tap order changes how the sand settles.

**128×128 for all levels:**
- Picture size is fixed. Difficulty comes from how many colors there are, how many separate layers they come back in (up to 20), the scrambled order, slots and hidden units.
- Units take `cap/30` blocks per tick.
- Munch uses a priority queue per color. Pour's sand only updates grains next to an emptied cell.
- Pour's floor is now a sieve. Cups take in the order they were sent out, so a plan that keeps several cups going at once replays exactly.
- Levels build in a Web Worker, and the next level is pre-built during play.

Still to do: more sprites; the extra twists (locked blocks, chained Roadies, mixed cups, conveyor supply); haptics; a playtest pass on the difficulty curve.
