import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const BUILD_DIR = path.join(ROOT, 'build');
const PUBLIC_DIR = path.join(ROOT, 'public');

// Precision emblem polygons in a 512x512 design space
const EMBLEM_POLYGONS = [
  // Terminal chevron (>)
  [
    [116, 190],
    [139, 167],
    [228, 256],
    [139, 345],
    [116, 322],
    [182, 256],
  ],
  // Top consolidated workspace bar
  [
    [173, 167],
    [396, 167],
    [396, 207],
    [213, 207],
  ],
  // Middle consolidated workspace bar (notched to mirror chevron apex)
  [
    [242, 236],
    [396, 236],
    [396, 276],
    [242, 276],
    [262, 256],
  ],
  // Bottom consolidated workspace bar
  [
    [213, 305],
    [396, 305],
    [396, 345],
    [173, 345],
  ],
];

// Signed distance to rounded box centered at (cx, cy)
function sdRoundedBox(x, y, cx, cy, halfW, halfH, r) {
  const px = Math.abs(x - cx) - (halfW - r);
  const py = Math.abs(y - cy) - (halfH - r);
  const outside = Math.hypot(Math.max(px, 0), Math.max(py, 0));
  const inside = Math.min(Math.max(px, py), 0);
  return outside + inside - r;
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpColor(c1, c2, t) {
  return [
    lerp(c1[0], c2[0], t),
    lerp(c1[1], c2[1], t),
    lerp(c1[2], c2[2], t),
  ];
}

function sampleDesign(x, y) {
  // Smooth continuous squircle/rounded tile spanning [24..488]
  const outerDist = sdRoundedBox(x, y, 256, 256, 232, 232, 108);
  if (outerDist > 0) {
    return [0, 0, 0, 0];
  }

  const ty = Math.max(0, Math.min(1, (y - 24) / 464));

  // Outer machined rim (8px stroke along outer boundary)
  if (outerDist > -8) {
    const rim =
      ty < 0.5
        ? lerpColor([74, 74, 85], [45, 45, 52], ty * 2)
        : lerpColor([45, 45, 52], [31, 31, 37], (ty - 0.5) * 2);
    return [rim[0], rim[1], rim[2], 255];
  }

  // Obsidian-graphite body
  let bg = lerpColor([27, 27, 32], [13, 13, 16], ty);

  // Subtle recessed inner titanium ring
  const innerDist = sdRoundedBox(x, y, 256, 256, 204, 204, 82);
  if (Math.abs(innerDist) <= 1.8) {
    bg = lerpColor([50, 50, 59], [27, 27, 32], ty);
  }

  // Emblem fill check
  for (let i = 0; i < EMBLEM_POLYGONS.length; i++) {
    if (pointInPolygon(x, y, EMBLEM_POLYGONS[i])) {
      const et = Math.max(0, Math.min(1, (y - 167) / 178));
      const fg = lerpColor([244, 244, 247], [215, 215, 222], et);
      return [fg[0], fg[1], fg[2], 255];
    }
  }

  return [bg[0], bg[1], bg[2], 255];
}

function renderRgba(size) {
  const samples = size <= 64 ? 4 : 2;
  const invSamples = 1 / (samples * samples);
  const scale = 512 / size;
  const buf = Buffer.alloc(size * size * 4);

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;

      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const dx = (px + (sx + 0.5) / samples) * scale;
          const dy = (py + (sy + 0.5) / samples) * scale;
          const [r, g, b, a] = sampleDesign(dx, dy);
          const alphaNorm = a / 255;
          // Premultiplied accumulation avoids dark halos on edges
          rAcc += r * alphaNorm;
          gAcc += g * alphaNorm;
          bAcc += b * alphaNorm;
          aAcc += a;
        }
      }

      const avgA = aAcc * invSamples;
      const idx = (py * size + px) * 4;
      if (avgA > 0) {
        const invAlpha = 255 / avgA;
        buf[idx] = Math.round(Math.min(255, rAcc * invSamples * invAlpha));
        buf[idx + 1] = Math.round(Math.min(255, gAcc * invSamples * invAlpha));
        buf[idx + 2] = Math.round(Math.min(255, bAcc * invSamples * invAlpha));
        buf[idx + 3] = Math.round(Math.min(255, avgA));
      } else {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
      }
    }
  }

  return buf;
}

// CRC32 lookup table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(size, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(frames.length, 4);

  const entries = [];
  let offset = 6 + frames.length * 16;

  for (const frame of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = frame.size >= 256 ? 0 : frame.size;
    entry[1] = frame.size >= 256 ? 0 : frame.size;
    entry[2] = 0; // color palette count
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(frame.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += frame.png.length;
  }

  return Buffer.concat([header, ...entries, ...frames.map((f) => f.png)]);
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function main() {
  ensureDir(BUILD_DIR);
  ensureDir(PUBLIC_DIR);

  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const frames = icoSizes.map((size) => ({
    size,
    png: encodePng(size, renderRgba(size)),
  }));

  const icon512 = encodePng(512, renderRgba(512));
  const icon256 = frames.find((f) => f.size === 256).png;
  const iconIco = encodeIco(frames);

  fs.writeFileSync(path.join(BUILD_DIR, 'icon.png'), icon512);
  fs.writeFileSync(path.join(BUILD_DIR, 'icon-256.png'), icon256);
  fs.writeFileSync(path.join(BUILD_DIR, 'icon.ico'), iconIco);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.png'), icon256);

  console.log('Generated brand icons:');
  console.log('  - build/icon.png (512x512)');
  console.log('  - build/icon-256.png (256x256)');
  console.log('  - build/icon.ico (16,24,32,48,64,128,256)');
  console.log('  - public/icon.png (256x256)');
}

main();
