# MattoPainto

A free pixel-art puzzle game for the browser, with rock-and-roll art. No ads, no purchases, no accounts.

## Two modes

- **🤘 Munch:** Roadies wait in lanes. Tap a lane to send its front Roadie to a slot. It eats blocks of its color from the bottom of the picture upward until its number hits zero. If every slot is full and nobody can reach their color, you're stuck.
- **🥤 Pour:** the painting sits under gravity. Put cups in the slots and pixels of the matching color on the bottom row pour into them while the columns above slide down.

## Levels

- Levels never run out. Each level number always builds the same level, so level 137 is the same for everyone.
- Every 50 levels is a themed tour: Garage, Metal, Punk, Synthwave, Hip-Hop, Festival. After that come Encore tours.
- Difficulty rises with the level number: bigger pictures, more colors, more lanes, fewer slots, a more scrambled order, and hidden `?` units.
- Every 5th level is a breather and every 10th is a boss.
- A built-in solver checks that every generated level can be won.
- **Daily** puzzles for each mode, the same for everyone that day.
- **Your image:** turn any picture on your device into a level for either mode. It is processed locally and never uploaded.

All art is original. The band names are randomly made up.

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
