// Node can't fetch bundled files, so decode the painting atlas from disk.
import { readFileSync } from 'fs';
import { PNG } from 'pngjs';
import { paintingsFromAtlas, setPaintings } from '../src/art/paintings';

const png = PNG.sync.read(readFileSync(new URL('../src/art/paintings.png', import.meta.url)));
setPaintings(paintingsFromAtlas(png.data, png.width));
