import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (~c) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function insideRoundedRect(x, y, rx, ry, rw, rh, r) {
  const cx = Math.max(rx + r, Math.min(rx + rw - r, x));
  const cy = Math.max(ry + r, Math.min(ry + rh - r, y));
  return Math.hypot(x - cx, y - cy) <= r;
}

function generateIcon(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const s = size / 512;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const nx = x / s;
      const ny = y / s;

      // Base emerald rounded square (full bleed with subtle edge antialias for maskable)
      let r = 5, g = 150, b = 105, a = 255;

      // Subtle light card
      if (insideRoundedRect(nx, ny, 72, 96, 368, 320, 44)) {
        r = Math.round(r * 0.84 + 255 * 0.16);
        g = Math.round(g * 0.84 + 255 * 0.16);
        b = Math.round(b * 0.84 + 255 * 0.16);
      }

      // White clock face
      const cd = Math.hypot(nx - 256, ny - 256);
      if (cd <= 118) {
        r = 255; g = 255; b = 255;
      }

      // Clock hands
      const h1 = distToSegment(nx, ny, 256, 178, 256, 262);
      const h2 = distToSegment(nx, ny, 256, 262, 314, 296);
      if (h1 <= 13 || h2 <= 13 || cd <= 16) {
        r = 5; g = 150; b = 105;
      }

      // Check badge
      if (insideRoundedRect(nx, ny, 330, 330, 110, 84, 22)) {
        r = 6; g = 78; b = 59;
        const c1 = distToSegment(nx, ny, 358, 372, 376, 390);
        const c2 = distToSegment(nx, ny, 376, 390, 412, 354);
        if (c1 <= 7 || c2 <= 7) {
          r = 52; g = 211; b = 153;
        }
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const publicDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(path.join(publicDir, 'icon-192.png'), generateIcon(192));
fs.writeFileSync(path.join(publicDir, 'icon-512.png'), generateIcon(512));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), generateIcon(180));
console.log('Generated PWA PNG icons in public/');
