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

**Famous paintings:** two levels in three are a public-domain masterpiece (Van Gogh, Hokusai, Vermeer, Munch, Klimt and more; full list below), shrunk to 128×128. Every block keeps its real color as its display shade, while the puzzle plays with only the level's few colors. Every third level is drawn art from the current tour.

The drawn art is original: 22 subjects (guitars, skulls, amps, boomboxes, robots, a stage with a crowd, made-up band logos and more) drawn as shapes at full 128×128, with shading and an outline. Every block has a playable color plus its own display shade, so pictures show dozens of tones (highlights, shadows, dithered gradients) while each cup or Roadie only takes a narrow band of them: 5 playable colors on level 1, one more every 4 levels, up to 16. Shading counts too: once a level has the colors for it, a highlight or a shadow becomes a color of its own, and every block always looks closest to its own cup's color. Imported images keep their real shading the same way. The band names are randomly made up.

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

## Painting credits

All paintings are in the public domain (their artists died long ago). The images are reproductions from [Wikimedia Commons](https://commons.wikimedia.org/), cropped and shrunk by `scripts/build-paintings.py` (crops in `scripts/paintings.json`).

- *The Starry Night*: Vincent van Gogh, 1889
- *The Great Wave*: Katsushika Hokusai, c. 1831
- *The Scream*: Edvard Munch, 1893
- *Girl with a Pearl Earring*: Johannes Vermeer, c. 1665
- *Mona Lisa*: Leonardo da Vinci, c. 1503
- *Sunflowers*: Vincent van Gogh, 1888
- *Café Terrace at Night*: Vincent van Gogh, 1888
- *Impression, Sunrise*: Claude Monet, 1872
- *The Kiss*: Gustav Klimt, 1908
- *A Sunday on La Grande Jatte*: Georges Seurat, 1884
- *Red Fuji*: Katsushika Hokusai, c. 1831
- *The Fighting Temeraire*: J. M. W. Turner, 1839
- *Wanderer above the Sea of Fog*: Caspar David Friedrich, c. 1818
- *Surprised!*: Henri Rousseau, 1891
- *The Hunters in the Snow*: Pieter Bruegel the Elder, 1565
- *The Night Watch*: Rembrandt, 1642
- *The Milkmaid*: Johannes Vermeer, c. 1658
- *Sudden Shower over Shin-Ōhashi*: Utagawa Hiroshige, 1857
- *Wheatfield with Crows*: Vincent van Gogh, 1890
- *Adele Bloch-Bauer I*: Gustav Klimt, 1907
- *Whistler's Mother*: James McNeill Whistler, 1871
- *Lady with an Ermine*: Leonardo da Vinci, c. 1490
- *The Gleaners*: Jean-François Millet, 1857
- *Dance at Le Moulin de la Galette*: Pierre-Auguste Renoir, 1876
- *The Card Players*: Paul Cézanne, c. 1893
- *Woman with a Parasol*: Claude Monet, 1875
- *Irises*: Vincent van Gogh, 1889
- *Vertumnus*: Giuseppe Arcimboldo, c. 1591
- *The Arnolfini Portrait*: Jan van Eyck, 1434
- *Rain, Steam and Speed*: J. M. W. Turner, 1844
- *The Tree of Life*: Gustav Klimt, c. 1910
- *Self-Portrait*: Vincent van Gogh, 1887
- *Self-Portrait with Bandaged Ear*: Vincent van Gogh, 1889
- *The Dream*: Henri Rousseau, 1910
- *The Blue Rider*: Wassily Kandinsky, 1903
- *Las Meninas*: Diego Velázquez, 1656
- *Almond Blossoms*: Vincent van Gogh, 1890
- *The Red Vineyard*: Vincent van Gogh, 1888
- *The Sleeping Gypsy*: Henri Rousseau, 1897
- *The Swing*: Jean-Honoré Fragonard, c. 1767
- *Paris Street; Rainy Day*: Gustave Caillebotte, 1877
