"""Packs the public-domain paintings listed in paintings.json into
src/art/paintings.bin.gz, which the game loads at start-up.

Usage: python3 scripts/build-paintings.py <folder of source images>

Each source image is <slug>.img (any format Pillow reads), for example a
Wikimedia Commons thumbnail of the painting. Every painting is cropped to a
square (crop = [centre x, centre y, zoom] as fractions), resized to 128×128
and stored with its own palette of up to 128 colors.

File layout: u32 JSON length, JSON list of {slug, title, artist, year, colors},
then per painting: colors × RGB bytes, then 128×128 palette indices.
"""
import gzip, json, os, struct, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SIZE = 128

def crop(path, c):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    cx, cy, z = c
    s = min(w, h) * z
    x0 = min(max(cx * w - s / 2, 0), w - s)
    y0 = min(max(cy * h - s / 2, 0), h - s)
    return im.resize((SIZE, SIZE), Image.LANCZOS, box=(x0, y0, x0 + s, y0 + s))

def main(src):
    meta = json.load(open(os.path.join(HERE, 'paintings.json'), encoding='utf-8'))
    head, body = [], b''
    for m in meta:
        im = crop(os.path.join(src, m['slug'] + '.img'), m['crop'])
        q = im.quantize(128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        pal = q.getpalette()
        idx = q.tobytes()
        n = max(idx) + 1
        head.append({k: m[k] for k in ('slug', 'title', 'artist', 'year')} | {'colors': n})
        body += bytes(pal[: n * 3]) + idx
    j = json.dumps(head, ensure_ascii=False).encode()
    out = os.path.join(HERE, '..', 'src', 'art', 'paintings.bin.gz')
    with open(out, 'wb') as f:
        f.write(gzip.compress(struct.pack('<I', len(j)) + j + body, 9, mtime=0))
    print(len(meta), 'paintings,', os.path.getsize(out), 'bytes')

if __name__ == '__main__':
    main(sys.argv[1])
