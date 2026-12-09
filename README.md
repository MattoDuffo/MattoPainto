# MattoPainto

A free pixel-art puzzle game for the browser, with rock-and-roll art. No ads, no purchases, no accounts.

## Two modes

- **🤘 Munch:** Roadies wait in lanes. Tap a lane to send its front Roadie to a slot. It eats blocks of its color from the bottom of the picture upward until its number hits zero. If every slot is full and nobody can reach their color, you're stuck.
- **🥤 Pour:** the painting is colored sand in a glass tank whose floor is a sieve. Send out cups, and sand of a cup's color touching the floor falls through into it while the rest slides down and caves in. Inspired by sand-tank games like *Sand Drop!*, with our own art and rules.

## Levels

- Levels never run out. Each level number always builds the same level, so level 137 is the same for everyone.
- Every 50 levels is a themed tour: Garage, Metal, Punk, Synthwave, Hip-Hop, Festival. After that come Encore tours.
- **Every picture is 128×128.** Difficulty never comes from size. It comes from the colors: more of them, spread over more separate layers so the same color keeps coming back, plus a more scrambled order, fewer slots and hidden `?` units. Roadies and cups take a few blocks per tick, so you can watch each one eat or fill over a few seconds.
- Every 5th level is a breather and every 10th is a boss.
- A built-in solver checks that every generated level can be won. Levels are built on a background thread, and the next level is built while you play.
- **Daily** puzzles for each mode, the same for everyone that day.
- **Your image:** turn any picture on your device into a level for either mode. It is processed locally and never uploaded.

All art is original: 22 subjects (guitars, skulls, amps, boomboxes, robots, a stage with a crowd, made-up band logos and more) drawn as shapes at full 128×128, with shading and an outline. Every block has a playable color plus its own display shade, so pictures show dozens of tones (highlights, shadows, dithered gradients) while the puzzle only uses a few colors: 3 on level 1, rising to 12. A cup or Roadie takes every shade of its color. Imported images keep their real shading the same way. The band names are randomly made up.

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # rules, generator and solver tests
npm run build   # static site in dist/
```

## Deploy

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`. To turn it on once: **Settings → Pages → Source: GitHub Actions**.

See [PLAN.md](PLAN.md) for the design.
