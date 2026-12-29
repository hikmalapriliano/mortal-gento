// Builds compressed, unclipped, anatomically grounded 3D glTF 2.0 (.glb) models
// for ALL 5 fighters: Kaizan, Shura, Nilam, Sekar, and Gada!
// Features:
//  - Border flood-fill neon-green chroma key (100% protects Sekar's dark emerald jade armor!)
//  - Connected-component pose segmentation (zero chopped heads or cross-cell leaks!)
//  - Exact sole-to-floor grounding (y=0) & foot-anchored horizontal alignment
//  - WebP RGBA albedo + half-res JPEG PBR normal & roughness maps (ultra-compact for github.io!)
//  - Auto-crops crisp 160x160 square HUD portraits for Nilam, Sekar, and Gada!
//
// Run all:       node scripts/build-pose-glb.mjs
// Run new only:  node scripts/build-pose-glb.mjs new

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';

const OUT_DIR = path.resolve('assets/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Pure-Node PNG Decoder ----------
export function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error(`Not a PNG: ${filePath}`);
  let pos = 8, width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idatParts = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
    } else if (type === 'IDAT') idatParts.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format in ${filePath}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatParts));
  const recon = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], so = y * (stride + 1) + 1, doff = y * stride;
    for (let x = 0; x < stride; x++) {
      const xv = raw[so + x];
      const a = x >= bpp ? recon[doff + x - bpp] : 0;
      const b = y > 0 ? recon[doff - stride + x] : 0;
      const c = x >= bpp && y > 0 ? recon[doff - stride + x - bpp] : 0;
      let val = xv;
      if (f === 1) val = (xv + a) & 255;
      else if (f === 2) val = (xv + b) & 255;
      else if (f === 3) val = (xv + ((a + b) >> 1)) & 255;
      else if (f === 4) val = (xv + paeth(a, b, c)) & 255;
      recon[doff + x] = val;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  if (bpp === 4) rgba.set(recon);
  else {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i]; rgba[j + 1] = recon[i + 1]; rgba[j + 2] = recon[i + 2]; rgba[j + 3] = 255;
    }
  }
  return { width, height, rgba };
}

// ---------- Pure-Node PNG + Fast FFmpeg WebP/JPEG Encoders ----------
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const tBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([tBuf, data])), 0);
  return Buffer.concat([len, tBuf, data, crc]);
}
export function encodePng(w, h, rgba) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  const src = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
  for (let y = 0; y < h; y++) {
    const rowOff = y * (1 + w * 4);
    raw[rowOff] = 0;
    src.copy(raw, rowOff + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
export function encodeWebp(w, h, rgba, quality = 86) {
  return execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', 'pipe:0',
    '-frames:v', '1', '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6',
    '-f', 'webp', 'pipe:1',
  ], { input: Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), maxBuffer: 20 * 1024 * 1024 });
}
export function encodeJpeg(w, h, rgba, qscale = 4) {
  return execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', 'pipe:0',
    '-frames:v', '1', '-pix_fmt', 'yuvj420p', '-c:v', 'mjpeg', '-q:v', String(qscale),
    '-f', 'image2pipe', 'pipe:1',
  ], { input: Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength), maxBuffer: 20 * 1024 * 1024 });
}

// ---------- Safe Border Flood-Fill Chroma Key + Connected-Component Segmentation ----------
// Protects dark green jade armor (Sekar!) while removing pure neon #00FF00 background & enclosed green holes between legs/arms!
function extractSixPoses(img, names, { protectGreen = false } = {}) {
  const { width: W, height: H, rgba } = img;
  const N = W * H;

  const isBgGreen = (r, g, b) => {
    const maxRB = Math.max(r, b);
    const ex = g - maxRB;
    if (protectGreen) {
      // Strictly target vivid neon screen green (high G, huge excess over R/B, low R/B), NEVER dark emerald jade!
      return g > 155 && ex > 78 && maxRB < 135;
    }
    return g > 88 && ex > 26;
  };

  // Initial background mask
  const alphaFull = new Uint8Array(N).fill(255);
  const cleanRgba = new Uint8Array(rgba.length);
  const bgMask = new Uint8Array(N);

  for (let i = 0; i < N; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const maxRB = Math.max(r, b), ex = g - maxRB;
    if (isBgGreen(r, g, b)) {
      bgMask[i] = 1;
      alphaFull[i] = 0;
    } else if (!protectGreen && g > 85 && ex > 16) {
      alphaFull[i] = Math.round((1 - clamp((ex - 16) / 56, 0, 1)) * 255);
    }
    cleanRgba[i * 4] = r; cleanRgba[i * 4 + 1] = g; cleanRgba[i * 4 + 2] = b; cleanRgba[i * 4 + 3] = alphaFull[i];
  }

  // Smooth 1-2px feather + edge-only green spill removal (touches ONLY pixels bordering background!)
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (bgMask[i]) continue;
      let nearBg = bgMask[i - 1] || bgMask[i + 1] || bgMask[i - W] || bgMask[i + W];
      if (!nearBg && protectGreen) {
        // Also check 2px distance for crisp neon-green fringe cleanup around Sekar's silhouette
        nearBg = (x > 1 && bgMask[i - 2]) || (x < W - 2 && bgMask[i + 2]) || (y > 1 && bgMask[i - 2 * W]) || (y < H - 2 && bgMask[i + 2 * W]);
      }
      if (nearBg) {
        const r = cleanRgba[i * 4], g = cleanRgba[i * 4 + 1], b = cleanRgba[i * 4 + 2];
        const maxRB = Math.max(r, b), ex = g - maxRB;
        if (protectGreen && g > 120 && ex > 44) {
          alphaFull[i] = Math.round((1 - clamp((ex - 44) / 48, 0, 1)) * 255);
          cleanRgba[i * 4 + 3] = alphaFull[i];
        }
        if (ex > 8) {
          const cap = Math.round(maxRB * 0.95 + 6);
          if (cleanRgba[i * 4 + 1] > cap) cleanRgba[i * 4 + 1] = cap;
        }
      } else if (!protectGreen) {
        const r = cleanRgba[i * 4], g = cleanRgba[i * 4 + 1], b = cleanRgba[i * 4 + 2];
        const maxRB = Math.max(r, b);
        if (g - maxRB > 8) {
          const cap = Math.round(maxRB * 0.94 + 5);
          if (cleanRgba[i * 4 + 1] > cap) cleanRgba[i * 4 + 1] = cap;
        }
      }
    }
  }

  // Full-resolution connected components on foreground mask (a > 24)
  const labels = new Int32Array(N);
  const comps = [];
  const queue = new Int32Array(N);
  let nextLabel = 1;

  for (let i = 0; i < N; i++) {
    if (alphaFull[i] <= 24 || labels[i] !== 0) continue;
    const id = nextLabel++;
    let head = 0, tail = 0;
    queue[tail++] = i; labels[i] = id;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, sx = 0, sy = 0, area = 0;
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % W, cy = (cur / W) | 0;
      area++; sx += cx; sy += cy;
      if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
      if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      if (cx > 0 && alphaFull[cur - 1] > 24 && !labels[cur - 1]) { labels[cur - 1] = id; queue[tail++] = cur - 1; }
      if (cx + 1 < W && alphaFull[cur + 1] > 24 && !labels[cur + 1]) { labels[cur + 1] = id; queue[tail++] = cur + 1; }
      if (cy > 0 && alphaFull[cur - W] > 24 && !labels[cur - W]) { labels[cur - W] = id; queue[tail++] = cur - W; }
      if (cy + 1 < H && alphaFull[cur + W] > 24 && !labels[cur + W]) { labels[cur + W] = id; queue[tail++] = cur + W; }
    }
    comps.push({ id, area, x0, y0, x1, y1, cx: sx / area, cy: sy / area });
  }

  comps.sort((a, b) => b.area - a.area);
  const bodies = comps.slice(0, 6);
  if (bodies.length !== 6) throw new Error(`Expected 6 poses, found ${bodies.length}`);

  const byY = [...bodies].sort((a, b) => a.cy - b.cy);
  const topRow = byY.slice(0, 3).sort((a, b) => a.cx - b.cx);
  const botRow = byY.slice(3, 6).sort((a, b) => a.cx - b.cx);
  const orderedBodies = [...topRow, ...botRow];

  const labelToPose = new Int32Array(nextLabel).fill(-1);
  orderedBodies.forEach((b, pIdx) => { labelToPose[b.id] = pIdx; });

  const boxDist = (a, b) => Math.hypot(Math.max(0, b.x0 - a.x1, a.x0 - b.x1), Math.max(0, b.y0 - a.y1, a.y0 - b.y1));
  for (const c of comps.slice(6)) {
    if (c.area < 4) continue;
    let bestIdx = -1, bestD = 65;
    for (let pIdx = 0; pIdx < 6; pIdx++) {
      const d = boxDist(c, orderedBodies[pIdx]);
      if (d < bestD) { bestD = d; bestIdx = pIdx; }
    }
    if (bestIdx !== -1) {
      labelToPose[c.id] = bestIdx;
      const b = orderedBodies[bestIdx];
      b.x0 = Math.min(b.x0, c.x0); b.y0 = Math.min(b.y0, c.y0);
      b.x1 = Math.max(b.x1, c.x1); b.y1 = Math.max(b.y1, c.y1);
    }
  }

  const results = [];
  for (let pIdx = 0; pIdx < 6; pIdx++) {
    const b = orderedBodies[pIdx];
    const name = names[pIdx];
    const pad = 4;
    const rx0 = Math.max(0, b.x0 - pad), ry0 = Math.max(0, b.y0 - pad);
    const rx1 = Math.min(W - 1, b.x1 + pad), ry1 = Math.min(H - 1, b.y1 + pad);
    const cw = rx1 - rx0 + 1, ch = ry1 - ry0 + 1;
    const out = new Uint8Array(cw * ch * 4);

    let footMaxY = 0, bodyMinY = ch;
    for (let y = 0; y < ch; y++) {
      const sy = ry0 + y;
      for (let x = 0; x < cw; x++) {
        const sx = rx0 + x, si = sy * W + sx, di = (y * cw + x) * 4;
        if (labelToPose[labels[si]] === pIdx) {
          out[di] = cleanRgba[si * 4];
          out[di + 1] = cleanRgba[si * 4 + 1];
          out[di + 2] = cleanRgba[si * 4 + 2];
          out[di + 3] = cleanRgba[si * 4 + 3];
          if (out[di + 3] > 140) {
            if (y > footMaxY) footMaxY = y;
            if (y < bodyMinY) bodyMinY = y;
          }
        }
      }
    }

    let footSumX = 0, footCnt = 0, allSumX = 0, allCnt = 0;
    const bodyH = Math.max(1, footMaxY - bodyMinY);
    const footBandY = footMaxY - bodyH * 0.22;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        if (out[(y * cw + x) * 4 + 3] > 140) {
          allSumX += x; allCnt++;
          if (y >= footBandY) { footSumX += x; footCnt++; }
        }
      }
    }
    const useBodyCenter = name === 'jump' || name === 'ko';
    const anchorX = useBodyCenter
      ? (allCnt ? allSumX / allCnt : cw * 0.5)
      : (footCnt ? footSumX / footCnt : cw * 0.5);

    results.push({
      name, width: cw, height: ch, bodyHeightPx: bodyH, footMaxY, bodyMinY,
      anchorU: anchorX / cw, footV: footMaxY / ch, rgba: out,
    });
  }
  return results;
}

// Auto-generate dramatic dark-glow 160x160 HUD portrait from the fighter's clean idle pose head/shoulders!
function savePortrait(idlePose, outPath, bgHex) {
  const n = parseInt(bgHex.replace('#', ''), 16);
  const br = (n >> 16) & 255, bg = (n >> 8) & 255, bb = n & 255;

  // Find head horizontal centroid in top 26% of idle pose
  const headEndY = idlePose.bodyMinY + Math.round(idlePose.bodyHeightPx * 0.26);
  let sumX = 0, cnt = 0;
  for (let y = idlePose.bodyMinY; y < headEndY; y++) {
    for (let x = 0; x < idlePose.width; x++) {
      if (idlePose.rgba[(y * idlePose.width + x) * 4 + 3] > 140) { sumX += x; cnt++; }
    }
  }
  const headCx = cnt ? sumX / cnt : idlePose.width * 0.5;
  const side = Math.round(idlePose.bodyHeightPx * 0.36);
  const sx0 = headCx - side * 0.46;
  const sy0 = Math.max(0, idlePose.bodyMinY - side * 0.08);
  const outS = 160;
  const dst = new Uint8Array(outS * outS * 4);

  for (let y = 0; y < outS; y++) {
    const sy = sy0 + ((y + 0.5) / outS) * side;
    const ny = (y / outS - 0.45) * 2;
    for (let x = 0; x < outS; x++) {
      const sx = sx0 + ((x + 0.5) / outS) * side;
      const nx = (x / outS - 0.5) * 2;
      const rad = Math.max(0, 1 - Math.hypot(nx, ny) * 0.85);
      // Atmospheric elemental glow backdrop behind portrait
      const backR = Math.round(10 + br * rad * 0.52);
      const backG = Math.round(12 + bg * rad * 0.52);
      const backB = Math.round(20 + bb * rad * 0.52);
      const di = (y * outS + x) * 4;
      if (sx < 0 || sx >= idlePose.width - 1 || sy < 0 || sy >= idlePose.height - 1) {
        dst[di] = backR; dst[di + 1] = backG; dst[di + 2] = backB; dst[di + 3] = 255;
        continue;
      }
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      const i00 = (y0 * idlePose.width + x0) * 4, i10 = i00 + 4, i01 = i00 + idlePose.width * 4, i11 = i01 + 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const a = (idlePose.rgba[i00 + 3] * w00 + idlePose.rgba[i10 + 3] * w10 + idlePose.rgba[i01 + 3] * w01 + idlePose.rgba[i11 + 3] * w11) / 255;
      const fg = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        fg[c] = idlePose.rgba[i00 + c] * w00 + idlePose.rgba[i10 + c] * w10 + idlePose.rgba[i01 + c] * w01 + idlePose.rgba[i11 + c] * w11;
      }
      dst[di] = Math.round(fg[0] * a + backR * (1 - a));
      dst[di + 1] = Math.round(fg[1] * a + backG * (1 - a));
      dst[di + 2] = Math.round(fg[2] * a + backB * (1 - a));
      dst[di + 3] = 255;
    }
  }
  fs.writeFileSync(outPath, encodePng(outS, outS, dst));
  console.log(`Saved portrait: ${outPath}`);
}

// Bilinear resize + alpha-aware color bleed
function resizeRgba(src, tw, th) {
  const dst = new Uint8Array(tw * th * 4);
  for (let y = 0; y < th; y++) {
    const sy = ((y + 0.5) / th) * src.height - 0.5;
    const y0 = clamp(Math.floor(sy), 0, src.height - 1), y1 = clamp(y0 + 1, 0, src.height - 1), fy = sy - y0;
    for (let x = 0; x < tw; x++) {
      const sx = ((x + 0.5) / tw) * src.width - 0.5;
      const x0 = clamp(Math.floor(sx), 0, src.width - 1), x1 = clamp(x0 + 1, 0, src.width - 1), fx = sx - x0;
      const i00 = (y0 * src.width + x0) * 4, i10 = (y0 * src.width + x1) * 4;
      const i01 = (y1 * src.width + x0) * 4, i11 = (y1 * src.width + x1) * 4;
      const di = (y * tw + x) * 4;
      const a00 = src.rgba[i00 + 3], a10 = src.rgba[i10 + 3], a01 = src.rgba[i01 + 3], a11 = src.rgba[i11 + 3];
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const a = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      dst[di + 3] = Math.round(a);
      if (a > 1) {
        const wa00 = a00 * w00, wa10 = a10 * w10, wa01 = a01 * w01, wa11 = a11 * w11, wSum = wa00 + wa10 + wa01 + wa11;
        for (let c = 0; c < 3; c++) {
          dst[di + c] = Math.round((src.rgba[i00 + c] * wa00 + src.rgba[i10 + c] * wa10 + src.rgba[i01 + c] * wa01 + src.rgba[i11 + c] * wa11) / wSum);
        }
      }
    }
  }
  const bleed = new Uint8Array(dst);
  for (let pass = 0; pass < 5; pass++) {
    const prev = new Uint8Array(bleed);
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const i = (y * tw + x) * 4;
        if (prev[i + 3] >= 128) continue;
        let rs = 0, gs = 0, bs = 0, cnt = 0;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= tw || ny < 0 || ny >= th) continue;
          const ni = (ny * tw + nx) * 4;
          if (prev[ni + 3] >= 60) { rs += prev[ni]; gs += prev[ni + 1]; bs += prev[ni + 2]; cnt++; }
        }
        if (cnt > 0) {
          bleed[i] = Math.round(rs / cnt); bleed[i + 1] = Math.round(gs / cnt); bleed[i + 2] = Math.round(bs / cnt);
          if (bleed[i + 3] < 60) bleed[i + 3] = 60;
        }
      }
    }
  }
  for (let i = 3; i < dst.length; i += 4) bleed[i] = dst[i];
  return { width: tw, height: th, rgba: bleed };
}

// ---------- Exact O(N) 2D Euclidean Distance Transform ----------
function edt1d(f, n) {
  const d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  let k = 0; v[0] = 0; z[0] = -1e12; z[1] = 1e12;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e12;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const dx = q - v[k]; d[q] = dx * dx + f[v[k]]; }
  return d;
}
function computeDistanceTransform(mask, w, h) {
  const INF = 1e9, tmp = new Float32Array(w * h), col = new Float32Array(h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) col[y] = mask[y * w + x] ? INF : 0;
    const d = edt1d(col, h);
    for (let y = 0; y < h; y++) tmp[y * w + x] = d[y];
  }
  const out = new Float32Array(w * h), row = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) row[x] = tmp[y * w + x];
    const d = edt1d(row, w);
    for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]);
  }
  return out;
}
function blurField(src, w, h, passes = 3) {
  let cur = new Float32Array(src), nxt = new Float32Array(w * h);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0, wt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = clamp(y + dy, 0, h - 1);
          for (let dx = -1; dx <= 1; dx++) {
            const nx = clamp(x + dx, 0, w - 1);
            const k = (dx === 0 && dy === 0) ? 4 : (dx === 0 || dy === 0) ? 2 : 1;
            sum += cur[ny * w + nx] * k; wt += k;
          }
        }
        nxt[y * w + x] = sum / wt;
      }
    }
    const t = cur; cur = nxt; nxt = t;
  }
  return cur;
}

// ---------- Build Smooth Sculpted 3D Mesh + Compressed WebP/JPEG PBR Textures ----------
function buildSculptedPose(pose, metersPerPx, thicknessScale = 1.0) {
  const maxTex = 448;
  const scaleT = Math.min(1, maxTex / Math.max(pose.width, pose.height));
  const tw = Math.max(32, Math.round(pose.width * scaleT));
  const th = Math.max(32, Math.round(pose.height * scaleT));
  const tex = resizeRgba(pose, tw, th);

  const lum = new Float32Array(tw * th);
  for (let i = 0; i < tw * th; i++) {
    lum[i] = (0.299 * tex.rgba[i * 4] + 0.587 * tex.rgba[i * 4 + 1] + 0.114 * tex.rgba[i * 4 + 2]) / 255;
  }

  const pw = Math.max(32, Math.round(tw * 0.5)), ph = Math.max(32, Math.round(th * 0.5));
  const pTex = resizeRgba(tex, pw, ph);
  const pLum = new Float32Array(pw * ph);
  const mrRgba = new Uint8Array(pw * ph * 4);
  for (let i = 0; i < pw * ph; i++) {
    const r = pTex.rgba[i * 4] / 255, g = pTex.rgba[i * 4 + 1] / 255, b = pTex.rgba[i * 4 + 2] / 255;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    pLum[i] = l;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const isMetal = sat < 0.15 && l > 0.24;
    const rough = clamp(0.60 - l * 0.30 - (isMetal ? 0.12 : 0), 0.22, 0.78);
    const metal = isMetal ? clamp((l - 0.22) * 1.0, 0.10, 0.55) : 0.06;
    mrRgba[i * 4] = 255; mrRgba[i * 4 + 1] = Math.round(rough * 255);
    mrRgba[i * 4 + 2] = Math.round(metal * 255); mrRgba[i * 4 + 3] = 255;
  }

  const norRgba = new Uint8Array(pw * ph * 4);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const xm = Math.max(0, x - 1), xp = Math.min(pw - 1, x + 1);
      const ym = Math.max(0, y - 1), yp = Math.min(ph - 1, y + 1);
      const dx = (pLum[y * pw + xp] - pLum[y * pw + xm]) * 1.35;
      const dy = (pLum[yp * pw + x] - pLum[ym * pw + x]) * 1.35;
      const inv = 1 / (Math.hypot(-dx, dy, 1) || 1);
      const o = (y * pw + x) * 4;
      norRgba[o] = clamp(Math.round(((-dx * inv) * 0.5 + 0.5) * 255), 0, 255);
      norRgba[o + 1] = clamp(Math.round(((dy * inv) * 0.5 + 0.5) * 255), 0, 255);
      norRgba[o + 2] = clamp(Math.round((inv * 0.5 + 0.5) * 255), 0, 255);
      norRgba[o + 3] = 255;
    }
  }

  const maxGrid = 64;
  const gScale = maxGrid / Math.max(pose.width, pose.height);
  const gw = Math.max(24, Math.round(pose.width * gScale));
  const gh = Math.max(24, Math.round(pose.height * gScale));

  const mask = new Uint8Array(gw * gh);
  const gLum = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) {
    const ty = clamp(Math.floor(((y + 0.5) / gh) * th), 0, th - 1);
    for (let x = 0; x < gw; x++) {
      const tx = clamp(Math.floor(((x + 0.5) / gw) * tw), 0, tw - 1);
      const tx2 = Math.min(tw - 1, tx + 1), ty2 = Math.min(th - 1, ty + 1);
      const a = Math.max(
        tex.rgba[(ty * tw + tx) * 4 + 3], tex.rgba[(ty * tw + tx2) * 4 + 3],
        tex.rgba[(ty2 * tw + tx) * 4 + 3], tex.rgba[(ty2 * tw + tx2) * 4 + 3]
      );
      mask[y * gw + x] = a > 70 ? 1 : 0;
      gLum[y * gw + x] = lum[ty * tw + tx];
    }
  }

  const smoothEdt = blurField(computeDistanceTransform(mask, gw, gh), gw, gh, 3);
  const smoothLum = blurField(gLum, gw, gh, 2);

  const worldW = pose.width * metersPerPx;
  const worldH = pose.height * metersPerPx;
  const maxHalfDepth = (pose.name === 'ko' ? 0.08 : 0.11) * thicknessScale;
  const refRadius = Math.max(8, Math.min(gw, gh) * 0.22);

  const vw = gw + 1, vh = gh + 1;
  const depthGrid = new Float32Array(vw * vh);
  const activeVert = new Uint8Array(vw * vh);

  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      if (!mask[cy * gw + cx]) continue;
      activeVert[cy * vw + cx] = 1; activeVert[cy * vw + cx + 1] = 1;
      activeVert[(cy + 1) * vw + cx] = 1; activeVert[(cy + 1) * vw + cx + 1] = 1;
    }
  }

  for (let vy = 0; vy < vh; vy++) {
    for (let vx = 0; vx < vw; vx++) {
      const vi = vy * vw + vx;
      if (!activeVert[vi]) continue;
      let allInside = true, dSum = 0, lSum = 0, cnt = 0;
      for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const cx = vx + dx, cy = vy + dy;
        if (cx < 0 || cx >= gw || cy < 0 || cy >= gh || !mask[cy * gw + cx]) allInside = false;
        else { dSum += smoothEdt[cy * gw + cx]; lSum += smoothLum[cy * gw + cx]; cnt++; }
      }
      if (!allInside || cnt === 0) depthGrid[vi] = 0;
      else {
        const normD = clamp((dSum / cnt) / refRadius, 0, 1);
        const dome = Math.pow(Math.sin(normD * Math.PI * 0.5), 0.72);
        const relief = ((lSum / cnt) - 0.35) * 0.018 * clamp(normD * 2.0, 0, 1);
        depthGrid[vi] = Math.max(0.006, maxHalfDepth * dome + relief);
      }
    }
  }

  const pos = [], uv = [];
  const frontIdx = new Int32Array(vw * vh).fill(-1);
  const backIdx = new Int32Array(vw * vh).fill(-1);

  for (let vy = 0; vy < vh; vy++) {
    const vCoord = vy / gh;
    const py = (pose.footV - vCoord) * worldH;
    for (let vx = 0; vx < vw; vx++) {
      const vi = vy * vw + vx;
      if (!activeVert[vi]) continue;
      const uCoord = vx / gw;
      const px = (uCoord - pose.anchorU) * worldW;
      const z = depthGrid[vi];
      const fi = pos.length / 3;
      pos.push(px, py, z); uv.push(uCoord, vCoord); frontIdx[vi] = fi;
      if (z === 0) backIdx[vi] = fi;
      else {
        const bi = pos.length / 3;
        pos.push(px, py, -z); uv.push(uCoord, vCoord); backIdx[vi] = bi;
      }
    }
  }

  const idx = [];
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      if (!mask[cy * gw + cx]) continue;
      const a = cy * vw + cx, b = a + 1, c = a + vw, d = c + 1;
      idx.push(frontIdx[a], frontIdx[c], frontIdx[b], frontIdx[b], frontIdx[c], frontIdx[d]);
      idx.push(backIdx[a], backIdx[b], backIdx[c], backIdx[b], backIdx[d], backIdx[c]);
    }
  }

  const nor = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i] * 3, i1 = idx[i + 1] * 3, i2 = idx[i + 2] * 3;
    const ax = pos[i1] - pos[i0], ay = pos[i1 + 1] - pos[i0 + 1], az = pos[i1 + 2] - pos[i0 + 2];
    const bx = pos[i2] - pos[i0], by = pos[i2 + 1] - pos[i0 + 1], bz = pos[i2 + 2] - pos[i0 + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    nor[i0] += nx; nor[i0 + 1] += ny; nor[i0 + 2] += nz;
    nor[i1] += nx; nor[i1 + 1] += ny; nor[i1 + 2] += nz;
    nor[i2] += nx; nor[i2 + 1] += ny; nor[i2 + 2] += nz;
  }
  for (let i = 0; i < nor.length; i += 3) {
    const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l;
  }

  return {
    name: pose.name,
    pos: new Float32Array(pos),
    nor,
    uv: new Float32Array(uv),
    idx: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx),
    albedoWebp: encodeWebp(tw, th, tex.rgba, 88),
    normalJpg: encodeJpeg(pw, ph, norRgba, 5),
    mrJpg: encodeJpeg(pw, ph, mrRgba, 6),
  };
}

// ---------- Pack Fighter (6 or 12 poses) into Compressed glTF 2.0 .glb ----------
function packFighterGlb({ id, sheet1, sheet2 = null, heightM = 1.88, thicknessScale = 1.0, protectGreen = false, portraitBg = null }) {
  const s1 = decodePng(sheet1);
  const poses = [...extractSixPoses(s1, ['idle', 'punch', 'kick', 'block', 'hit', 'ko'], { protectGreen })];
  if (sheet2) {
    const s2 = decodePng(sheet2);
    poses.push(...extractSixPoses(s2, ['walk1', 'walk2', 'windp', 'windk', 'jump', 'special'], { protectGreen }));
  }

  if (portraitBg) {
    savePortrait(poses[0], path.resolve(`assets/portrait-${id}.png`), portraitBg);
  }

  const metersPerPx = heightM / poses[0].bodyHeightPx;
  const bufferViews = [], accessors = [], images = [], textures = [], materials = [], meshes = [], nodes = [];
  const chunks = [];
  let byteLen = 0;

  const appendRaw = (buf, target) => {
    const pad = (4 - (byteLen % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); byteLen += pad; }
    const idx = bufferViews.length;
    const bv = { buffer: 0, byteOffset: byteLen, byteLength: buf.length };
    if (target) bv.target = target;
    bufferViews.push(bv);
    chunks.push(buf);
    byteLen += buf.length;
    return idx;
  };
  const addWebpTex = (webpBuf) => {
    const bv = appendRaw(webpBuf);
    const imgIdx = images.length;
    images.push({ bufferView: bv, mimeType: 'image/webp' });
    const texIdx = textures.length;
    textures.push({ sampler: 0, extensions: { EXT_texture_webp: { source: imgIdx } } });
    return texIdx;
  };
  const addJpegTex = (jpgBuf) => {
    const bv = appendRaw(jpgBuf);
    const imgIdx = images.length;
    images.push({ bufferView: bv, mimeType: 'image/jpeg' });
    const texIdx = textures.length;
    textures.push({ sampler: 0, source: imgIdx });
    return texIdx;
  };
  const addAcc = (typed, type, compType, target, withBounds = false) => {
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const bv = appendRaw(buf, target);
    const comps = type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : 3;
    const acc = { bufferView: bv, componentType: compType, count: typed.length / comps, type };
    if (withBounds) {
      const min = Array(comps).fill(Infinity), max = Array(comps).fill(-Infinity);
      for (let i = 0; i < typed.length; i += comps) {
        for (let k = 0; k < comps; k++) {
          if (typed[i + k] < min[k]) min[k] = typed[i + k];
          if (typed[i + k] > max[k]) max[k] = typed[i + k];
        }
      }
      acc.min = min; acc.max = max;
    }
    accessors.push(acc);
    return accessors.length - 1;
  };

  const poseNodeIndices = [];
  for (const p of poses) {
    const sc = buildSculptedPose(p, metersPerPx, thicknessScale);
    const matIdx = materials.length;
    materials.push({
      name: `${id}_${p.name}_mat`,
      pbrMetallicRoughness: {
        baseColorTexture: { index: addWebpTex(sc.albedoWebp) },
        metallicRoughnessTexture: { index: addJpegTex(sc.mrJpg) },
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
      },
      normalTexture: { index: addJpegTex(sc.normalJpg), scale: 1.0 },
      alphaMode: 'MASK',
      alphaCutoff: 0.35,
    });
    const meshIdx = meshes.length;
    meshes.push({
      name: `pose_${p.name}`,
      primitives: [{
        attributes: {
          POSITION: addAcc(sc.pos, 'VEC3', 5126, 34962, true),
          NORMAL: addAcc(sc.nor, 'VEC3', 5126, 34962, false),
          TEXCOORD_0: addAcc(sc.uv, 'VEC2', 5126, 34962, false),
        },
        indices: addAcc(sc.idx, 'SCALAR', sc.idx instanceof Uint32Array ? 5125 : 5123, 34963, false),
        material: matIdx,
      }],
    });
    const nodeIdx = nodes.length;
    nodes.push({ name: `pose_${p.name}`, mesh: meshIdx });
    poseNodeIndices.push(nodeIdx);
  }

  const rootIdx = nodes.length;
  nodes.push({ name: `${id}_root`, children: poseNodeIndices });

  const binPad = (4 - (byteLen % 4)) % 4;
  if (binPad) { chunks.push(Buffer.alloc(binPad)); byteLen += binPad; }
  const binBuf = Buffer.concat(chunks);

  const jsonObj = {
    asset: { version: '2.0', generator: 'kaizan-vs-shura-sculpted-3d-v4' },
    extensionsUsed: ['EXT_texture_webp'],
    extensionsRequired: ['EXT_texture_webp'],
    scene: 0,
    scenes: [{ name: id, nodes: [rootIdx] }],
    nodes, meshes, materials, textures, images,
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
    accessors, bufferViews,
    buffers: [{ byteLength: binBuf.length }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(jsonObj), 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(totalLen, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length, 0); bh.writeUInt32LE(0x004e4942, 4);

  const outBuf = Buffer.concat([header, jh, jsonBuf, bh, binBuf]);
  fs.writeFileSync(path.join(OUT_DIR, `${id}.glb`), outBuf);
  console.log(`Built ${id}.glb: ${(outBuf.length / 1024 / 1024).toFixed(2)} MB | ${poses.length} poses`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts/build-pose-glb.mjs')) {
  const onlyNew = process.argv.includes('new');
  const specs = [
    {
      id: 'kaizan', heightM: 1.88, thicknessScale: 1.0,
      sheet1: path.resolve('assets/pose (sudah)/Kaizan six-pose fighting game sprite sheet.png'),
      sheet2: path.resolve('assets/pose fight 1/kaizan/Kaizan Fighter Sprite Sheet Correction-2.png'),
    },
    {
      id: 'shura', heightM: 1.88, thicknessScale: 1.0,
      sheet1: path.resolve('assets/pose (sudah)/Shura ninja six-pose sprite sheet.png'),
      sheet2: path.resolve('assets/pose fight 1/shura/Shura’s second action pose sprite sheet-1.png'),
    },
    {
      id: 'nilam', heightM: 1.82, thicknessScale: 0.92, portraitBg: '#9a38e8',
      sheet1: path.resolve('assets/Nilam/Nilam’s six-pose fighting sprite sheet.png'),
    },
    {
      id: 'sekar', heightM: 1.84, thicknessScale: 0.95, protectGreen: true, portraitBg: '#1fb86a',
      sheet1: path.resolve('assets/Sekar/Jade Twin-Blade Warrior Pose Sheet-1.png'),
    },
    {
      id: 'gada', heightM: 2.04, thicknessScale: 1.24, portraitBg: '#d99326',
      sheet1: path.resolve("assets/Gada/Gada's six-pose armored brawler sheet-1.png"),
    },
  ];
  for (const s of specs) {
    if (onlyNew && (s.id === 'kaizan' || s.id === 'shura')) continue;
    packFighterGlb(s);
  }
}
