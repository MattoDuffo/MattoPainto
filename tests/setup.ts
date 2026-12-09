// Node has no fetch for bundled files, so load the painting pack from disk.
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
import { parsePaintings, setPaintings } from '../src/art/paintings';

setPaintings(parsePaintings(new Uint8Array(gunzipSync(readFileSync(new URL('../src/art/paintings.bin.gz', import.meta.url))))));
