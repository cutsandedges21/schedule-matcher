// scripts/generate-icons.mjs
//
// Draws the home-screen icons from the SVGs in public/. Run it after changing
// any of the three drawings:
//
//   npm run icons
//
// The output is committed, so a normal build and deploy never needs this.
// Written against node:zlib rather than an image library on purpose: the
// drawings are a handful of rounded boxes and one line of lettering, which is
// not worth a dependency. It reads the only SVG those files use: <rect> with an
// rx, and <path> with absolute M L H V Q and Z.

import { deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

/** Supersampling factor. Edges are hard-tested per sample, then averaged. */
const SS = 4;

/**
 * Android crops a maskable icon to whatever shape the launcher uses, and only
 * promises the middle 80%. `safe` is how far each drawing shrinks to fit inside
 * that circle. Peek runs off the edges on purpose, so it does not shrink.
 */
const ICONS = [
  { svg: 'icon.svg', prefix: 'icon-', touch: 'apple-touch-icon.png', safe: 0.8 },
  { svg: 'icons/peek.svg', prefix: 'icons/peek-', touch: 'icons/peek-180.png', safe: 1 },
  { svg: 'icons/u-free.svg', prefix: 'icons/u-free-', touch: 'icons/u-free-180.png', safe: 0.88 },
];

// ---- SVG in: every shape becomes a list of closed outlines -----------------

const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function rectOutline(tag) {
  const [x, y, w, h, rx] = ['x', 'y', 'width', 'height', 'rx'].map((name) => Number(attribute(tag, name) ?? 0));
  const r = Math.min(rx, w / 2, h / 2);
  const corners = [
    [x + w - r, y + r, -90],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, 90],
    [x + r, y + r, 180],
  ];
  return corners.flatMap(([cx, cy, from]) =>
    Array.from({ length: 25 }, (_, i) => {
      const angle = ((from + (90 * i) / 24) * Math.PI) / 180;
      return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    }),
  );
}

function pathOutlines(d) {
  const tokens = d.match(/[MLHVQZ]|-?\d*\.?\d+/g);
  const outlines = [];
  let points = [];
  let command = '';
  let [x, y] = [0, 0];
  const next = () => Number(tokens.shift());

  while (tokens.length > 0) {
    if (/[A-Z]/.test(tokens[0])) command = tokens.shift();
    if (command === 'Z') {
      outlines.push(points);
      points = [];
    } else if (command === 'Q') {
      const [cx, cy, ex, ey] = [next(), next(), next(), next()];
      for (let i = 1; i <= 12; i += 1) {
        const t = i / 12;
        points.push([
          (1 - t) ** 2 * x + 2 * (1 - t) * t * cx + t * t * ex,
          (1 - t) ** 2 * y + 2 * (1 - t) * t * cy + t * t * ey,
        ]);
      }
      [x, y] = [ex, ey];
    } else {
      if (command === 'H') x = next();
      else if (command === 'V') y = next();
      else [x, y] = [next(), next()];
      points.push([x, y]);
    }
  }
  return outlines;
}

function readSvg(file) {
  const tags = readFileSync(path.join(PUBLIC, file), 'utf8').match(/<(rect|path)\s[^>]*>/g);
  const [background, ...shapes] = tags.map((tag) => ({
    color: rgb(attribute(tag, 'fill')),
    outlines: tag.startsWith('<rect') ? [rectOutline(tag)] : pathOutlines(attribute(tag, 'd')),
  }));
  return { background: background.color, shapes };
}

// ---- pixels ----------------------------------------------------------------

function renderIcon({ background, shapes }, size, scale) {
  const big = size * SS;
  const samples = new Float32Array(big * big * 3);
  for (let at = 0; at < samples.length; at += 3) samples.set(background, at);

  // Drawing units (0 to 100) to samples, shrunk about the middle.
  const place = (v) => ((v / 100 - 0.5) * scale + 0.5) * big;

  for (const { color, outlines } of shapes) {
    const edges = outlines.flatMap((points) =>
      points.map(([x0, y0], i) => {
        const [x1, y1] = points[(i + 1) % points.length];
        return [place(x0), place(y0), place(x1), place(y1)];
      }),
    );
    for (let row = 0; row < big; row += 1) {
      const y = row + 0.5;
      const crossings = [];
      for (const [x0, y0, x1, y1] of edges) {
        if (y0 <= y === y1 <= y) continue;
        crossings.push([x0 + ((y - y0) / (y1 - y0)) * (x1 - x0), y1 > y0 ? 1 : -1]);
      }
      crossings.sort((a, b) => a[0] - b[0]);
      // Nonzero winding, the SVG default, so overlapping letter parts stay solid.
      let winding = 0;
      crossings.forEach(([x, turn], i) => {
        winding += turn;
        if (winding === 0 || i === crossings.length - 1) return;
        const from = Math.max(0, Math.ceil(x - 0.5));
        const to = Math.min(big, Math.ceil(crossings[i + 1][0] - 0.5));
        for (let column = from; column < to; column += 1) samples.set(color, (row * big + column) * 3);
      });
    }
  }

  // Box-downsample the supersampled buffer: this is what softens the edges.
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const at = ((y * SS + sy) * big + (x * SS + sx)) * 3;
          for (let c = 0; c < 3; c += 1) sum[c] += samples[at + c];
        }
      }
      const out = (y * size + x) * 4;
      for (let c = 0; c < 3; c += 1) rgba[out + c] = Math.round(sum[c] / (SS * SS));
      rgba[out + 3] = 255; // Opaque throughout: iOS composites alpha on black.
    }
  }
  return rgba;
}

// ---- PNG out ---------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // colour type: RGBA
  // bytes 10-12 stay zero: deflate, adaptive filtering, no interlace.

  // One filter byte (0 = none) in front of every scanline.
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, rowStart + 1);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Android draws a notification's small icon from its transparency alone, so this is the drawing cut out in white. */
function renderBadge({ shapes }, size) {
  const white = shapes.map(({ outlines }) => ({ color: [255, 255, 255], outlines }));
  const rgba = renderIcon({ background: [0, 0, 0], shapes: white }, size, 1.2);
  for (let at = 0; at < rgba.length; at += 4) rgba.set([255, 255, 255, rgba[at]], at);
  return rgba;
}

for (const { svg, prefix, touch, safe } of ICONS) {
  const drawing = readSvg(svg);
  const targets = [
    { file: `${prefix}192.png`, size: 192, scale: 1 },
    { file: `${prefix}512.png`, size: 512, scale: 1 },
    { file: `${prefix}maskable-512.png`, size: 512, scale: safe },
    // iPhones round the corners themselves and read this one, not the manifest.
    { file: touch, size: 180, scale: 1 },
  ];
  for (const { file, size, scale } of targets) {
    writeFileSync(path.join(PUBLIC, file), encodePng(size, renderIcon(drawing, size, scale)));
    console.log(`wrote public/${file} (${size}x${size})`);
  }
}

writeFileSync(path.join(PUBLIC, 'badge-96.png'), encodePng(96, renderBadge(readSvg('icon.svg'), 96)));
console.log('wrote public/badge-96.png (96x96)');
