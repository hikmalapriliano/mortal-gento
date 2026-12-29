// High-detail glTF 2.0 (.glb) generator for Kaizan vs Shura 3D (Realistic Edition)
// Embeds real procedural PBR PNG textures (albedo, normal, metallic-roughness) + UVs + sculpted anatomy + 13 animations!
// Run: node scripts/generate-glb.mjs

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve('assets/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Deterministic Noise for Realistic PBR Textures ----------
function hash2(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function smoothNoise(x, y, period = 64) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % period) + period) % period;
  const y0 = ((yi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0), b = hash2(x1, y0);
  const c = hash2(x0, y1), d = hash2(x1, y1);
  return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
}
function fbm(x, y, period = 16, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += smoothNoise(x * freq, y * freq, period * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

// ---------- Minimal Pure-Node PNG Encoder (RGBA 8-bit) ----------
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
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tBuf, data])), 0);
  return Buffer.concat([len, tBuf, data, crc]);
}
function encodePng(w, h, rgba) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    const rowOff = y * (1 + w * 4);
    raw[rowOff] = 0; // filter None
    rgba.copy(raw, rowOff + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function makeTextureSet(size, fn) {
  const albedo = Buffer.alloc(size * size * 4);
  const mr = Buffer.alloc(size * size * 4); // G = roughness, B = metallic
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const res = fn(u, v, x, y, size);
      const o = (y * size + x) * 4;
      albedo[o] = clamp(Math.round(res.r), 0, 255);
      albedo[o + 1] = clamp(Math.round(res.g), 0, 255);
      albedo[o + 2] = clamp(Math.round(res.b), 0, 255);
      albedo[o + 3] = 255;
      mr[o] = 255;
      mr[o + 1] = clamp(Math.round(res.rough * 255), 0, 255);
      mr[o + 2] = clamp(Math.round(res.metal * 255), 0, 255);
      mr[o + 3] = 255;
      height[y * size + x] = res.h;
    }
  }
  // Convert height field -> tangent-space normal map
  const normal = Buffer.alloc(size * size * 4);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size, xp = (x + 1) % size;
      const ym = (y - 1 + size) % size, yp = (y + 1) % size;
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
      const l = Math.hypot(-dx, -dy, 1) || 1;
      const o = (y * size + x) * 4;
      normal[o] = clamp(Math.round(((-dx / l) * 0.5 + 0.5) * 255), 0, 255);
      normal[o + 1] = clamp(Math.round(((-dy / l) * 0.5 + 0.5) * 255), 0, 255);
      normal[o + 2] = clamp(Math.round(((1 / l) * 0.5 + 0.5) * 255), 0, 255);
      normal[o + 3] = 255;
    }
  }
  return {
    albedoPng: encodePng(size, size, albedo),
    normalPng: encodePng(size, size, normal),
    mrPng: encodePng(size, size, mr),
  };
}

// ---------- Procedural Realistic PBR Texture Generators ----------
function genHammeredMetal(baseHex, metalness = 0.82, baseRough = 0.36) {
  const n = parseInt(baseHex.replace('#', ''), 16);
  const br = (n >> 16) & 255, bg = (n >> 8) & 255, bb = n & 255;
  return makeTextureSet(128, (u, v) => {
    const pits = fbm(u * 14, v * 14, 14, 4);
    const grain = fbm(u * 40, v * 12, 16, 3);
    const scratch = Math.abs(fbm(u * 32, v * 4, 16, 2) - 0.5) < 0.03 ? 0.16 : 0;
    const edge = (Math.sin(u * Math.PI * 4) * Math.sin(v * Math.PI * 4)) * 0.04;
    const shade = 0.72 + pits * 0.42 + grain * 0.12 + scratch;
    return {
      r: br * shade, g: bg * shade, b: bb * shade,
      rough: clamp(baseRough + (1 - pits) * 0.28 - scratch * 0.5, 0.14, 0.78),
      metal: clamp(metalness - (1 - pits) * 0.18, 0.3, 0.96),
      h: pits * 0.7 + grain * 0.25 + edge + scratch,
    };
  });
}

function genQuiltedCloth(baseHex, quilted = false) {
  const n = parseInt(baseHex.replace('#', ''), 16);
  const br = (n >> 16) & 255, bg = (n >> 8) & 255, bb = n & 255;
  return makeTextureSet(128, (u, v) => {
    const weave = (Math.sin(u * Math.PI * 64) * Math.sin(v * Math.PI * 64)) * 0.08;
    const dirt = fbm(u * 8, v * 8, 8, 4);
    let quilt = 0;
    if (quilted) {
      const q1 = Math.abs(((u + v) * 8) % 1 - 0.5);
      const q2 = Math.abs(((u - v + 4) * 8) % 1 - 0.5);
      const seam = Math.min(q1, q2);
      quilt = seam < 0.06 ? -0.35 : Math.sqrt(clamp(seam * 2, 0, 1)) * 0.35;
    }
    const wet = fbm(u * 6 + 3, v * 6 + 2, 6, 3);
    const shade = 0.76 + dirt * 0.34 + quilt * 0.38 + weave * 0.35;
    return {
      r: br * shade, g: bg * shade, b: bb * shade,
      rough: clamp(0.68 - wet * 0.32 + (quilt < 0 ? 0.15 : 0), 0.28, 0.92),
      metal: 0.05,
      h: 0.5 + quilt + weave + dirt * 0.18,
    };
  });
}

function genSkinTexture(baseHex, withScar = false) {
  const n = parseInt(baseHex.replace('#', ''), 16);
  const br = (n >> 16) & 255, bg = (n >> 8) & 255, bb = n & 255;
  return makeTextureSet(128, (u, v) => {
    const pore = fbm(u * 28, v * 28, 28, 3);
    const tone = fbm(u * 6, v * 6, 6, 3);
    const rainSheen = fbm(u * 10, v * 24, 10, 3);
    let r = br * (0.86 + tone * 0.24 + pore * 0.06);
    let g = bg * (0.84 + tone * 0.24 + pore * 0.06);
    let b = bb * (0.82 + tone * 0.22 + pore * 0.05);
    let h = pore * 0.16 + tone * 0.1;
    if (withScar && Math.abs((u - 0.56) + (v - 0.52) * 0.6) < 0.015 && v > 0.42 && v < 0.62) {
      r *= 0.85; g *= 0.58; b *= 0.54;
      h -= 0.18;
    }
    return {
      r, g, b,
      rough: clamp(0.46 - rainSheen * 0.22, 0.20, 0.62), // rain-glistening skin!
      metal: 0.03,
      h,
    };
  });
}

function genWetCobblestone() {
  return makeTextureSet(256, (u, v) => {
    const cols = 4, rows = 4;
    const row = Math.floor(v * rows);
    const shift = (row % 2) * 0.5;
    const gx = ((u * cols + shift) % 1);
    const gy = ((v * rows) % 1);
    const edgeX = Math.min(gx, 1 - gx);
    const edgeY = Math.min(gy, 1 - gy);
    const mortar = Math.min(edgeX, edgeY);
    const inGap = mortar < 0.055;
    const rock = fbm(u * 16, v * 16, 16, 4);
    const detail = fbm(u * 48, v * 48, 48, 3);
    const tileSeed = hash2(Math.floor(u * cols + shift) % cols, row);
    const puddle = fbm(u * 4 + 1.3, v * 4 + 2.1, 4, 3);
    const isWet = puddle > 0.46;
    if (inGap) {
      return { r: 16, g: 20, b: 27, rough: 0.15, metal: 0.12, h: 0.08 };
    }
    const bevel = clamp((mortar - 0.055) / 0.08, 0, 1);
    const base = (36 + tileSeed * 24) * (0.75 + rock * 0.45 + detail * 0.18);
    return {
      r: base * 0.88,
      g: base * 0.98,
      b: base * 1.15,
      rough: isWet ? clamp(0.08 + detail * 0.12, 0.06, 0.24) : clamp(0.26 + detail * 0.24, 0.20, 0.55),
      metal: isWet ? 0.22 : 0.1,
      h: 0.25 + bevel * 0.55 + rock * 0.22 + detail * 0.08,
    };
  });
}

function genMossyTempleStone() {
  return makeTextureSet(256, (u, v) => {
    const rows = 6, cols = 3;
    const row = Math.floor(v * rows);
    const shift = (row % 2) * 0.5;
    const gx = (u * cols + shift) % 1;
    const gy = (v * rows) % 1;
    const mortar = Math.min(Math.min(gx, 1 - gx), Math.min(gy, 1 - gy));
    const n1 = fbm(u * 12, v * 12, 12, 4);
    const n2 = fbm(u * 36, v * 36, 36, 3);
    const mossN = fbm(u * 5 + 2, v * 5 + 4, 5, 3);
    const moss = clamp((mossN - 0.58) * 3.5, 0, 1);
    const blockTone = 0.78 + hash2(Math.floor(u * cols + shift) % cols, row) * 0.34;
    if (mortar < 0.04) {
      return { r: 22, g: 25, b: 28, rough: 0.9, metal: 0.02, h: 0.1 };
    }
    const s = (66 + n1 * 38 + n2 * 16) * blockTone;
    const r = s * (1 - moss) + 34 * moss;
    const g = s * 0.97 * (1 - moss) + 58 * moss;
    const b = s * 0.92 * (1 - moss) + 30 * moss;
    return {
      r, g, b,
      rough: clamp(0.76 - n1 * 0.22 + moss * 0.18, 0.45, 0.95),
      metal: 0.04,
      h: 0.32 + clamp((mortar - 0.04) * 8, 0, 1) * 0.42 + n1 * 0.24 + n2 * 0.1,
    };
  });
}

function genPagodaRoofTiles() {
  return makeTextureSet(128, (u, v) => {
    const rib = Math.sin(u * Math.PI * 24) * 0.5 + 0.5;
    const course = (v * 10) % 1;
    const overlap = course < 0.12 ? 0.25 : 0.75 + course * 0.25;
    const wear = fbm(u * 10, v * 10, 10, 3);
    const base = (36 + rib * 28) * overlap * (0.82 + wear * 0.35);
    return {
      r: base * 0.82, g: base * 0.95, b: base * 1.12,
      rough: clamp(0.24 + (1 - rib) * 0.26, 0.16, 0.58), // rain-slick ceramic tiles
      metal: 0.18,
      h: rib * 0.65 + (course < 0.12 ? 0.05 : 0.3),
    };
  });
}

// ---------- Math helpers ----------
function quatFromEulerXYZ(rx, ry, rz) {
  const cx = Math.cos(rx * 0.5), sx = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5), sy = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5), sz = Math.sin(rz * 0.5);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}
function norm3(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}
function hexToRgba(hex, a = 1) {
  const n = parseInt(hex.replace('#', ''), 16);
  const lin = (c) => Math.pow(c / 255, 2.2);
  return [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255), a];
}
function hexToEmissive(hex, intensity = 1) {
  const [r, g, b] = hexToRgba(hex);
  return [Math.min(1, r * intensity), Math.min(1, g * intensity), Math.min(1, b * intensity)];
}

// ---------- UV-Aware Geometry Builder ----------
class GeoBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.idx = [];
  }

  addTransformed(src, { t = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], uvScale = [1, 1] } = {}) {
    const base = this.pos.length / 3;
    const [cx, sx] = [Math.cos(r[0]), Math.sin(r[0])];
    const [cy, sy] = [Math.cos(r[1]), Math.sin(r[1])];
    const [cz, sz] = [Math.cos(r[2]), Math.sin(r[2])];
    const rot = (x, y, z) => {
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
      const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
      return [x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2];
    };
    for (let i = 0; i < src.pos.length; i += 3) {
      const [rx, ry, rz] = rot(src.pos[i] * s[0], src.pos[i + 1] * s[1], src.pos[i + 2] * s[2]);
      this.pos.push(rx + t[0], ry + t[1], rz + t[2]);
      const [nx, ny, nz] = rot(src.nor[i] / (s[0] || 1), src.nor[i + 1] / (s[1] || 1), src.nor[i + 2] / (s[2] || 1));
      this.nor.push(...norm3(nx, ny, nz));
    }
    for (let i = 0; i < src.uv.length; i += 2) {
      this.uv.push(src.uv[i] * uvScale[0], src.uv[i + 1] * uvScale[1]);
    }
    for (let i = 0; i < src.idx.length; i++) this.idx.push(src.idx[i] + base);
    return this;
  }

  box(w, h, d, xf) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const g = new GeoBuilder();
    const faces = [
      [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd], [1, 0, 0], d, h],
      [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd], [-1, 0, 0], d, h],
      [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd], [0, 1, 0], w, d],
      [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd], [0, -1, 0], w, d],
      [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd], [0, 0, 1], w, h],
      [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd], [0, 0, -1], w, h],
    ];
    for (const [a, b, c, dd, n, uw, vh] of faces) {
      const i0 = g.pos.length / 3;
      g.pos.push(...a, ...b, ...c, ...dd);
      g.nor.push(...n, ...n, ...n, ...n);
      g.uv.push(0, 0, uw, 0, uw, vh, 0, vh);
      g.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
    return this.addTransformed(g, xf);
  }

  taperBox(wBot, wTop, h, dBot, dTop, xf) {
    const g = new GeoBuilder();
    const wb = wBot / 2, wt = wTop / 2, hh = h / 2, db = dBot / 2, dt = dTop / 2;
    const v = [
      [-wb, -hh, db], [wb, -hh, db], [wb, -hh, -db], [-wb, -hh, -db],
      [-wt, hh, dt], [wt, hh, dt], [wt, hh, -dt], [-wt, hh, -dt],
    ];
    const quads = [
      [0, 1, 5, 4, wBot, h], [1, 2, 6, 5, dBot, h], [2, 3, 7, 6, wBot, h],
      [3, 0, 4, 7, dBot, h], [4, 5, 6, 7, wTop, dTop], [3, 2, 1, 0, wBot, dBot],
    ];
    for (const [a, b, c, d, uw, vh] of quads) {
      const p0 = v[a], p1 = v[b], p2 = v[c], p3 = v[d];
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
      const n = norm3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const i0 = g.pos.length / 3;
      g.pos.push(...p0, ...p1, ...p2, ...p3);
      g.nor.push(...n, ...n, ...n, ...n);
      g.uv.push(0, 0, uw, 0, uw, vh, 0, vh);
      g.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
    return this.addTransformed(g, xf);
  }

  sphere(rx, ry, rz, segW = 16, segH = 12, xf) {
    const g = new GeoBuilder();
    for (let y = 0; y <= segH; y++) {
      const v = y / segH;
      const phi = v * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let x = 0; x <= segW; x++) {
        const u = x / segW;
        const theta = u * Math.PI * 2;
        const nx = Math.cos(theta) * sp, ny = cp, nz = Math.sin(theta) * sp;
        g.pos.push(nx * rx, ny * ry, nz * rz);
        g.nor.push(...norm3(nx / rx, ny / ry, nz / rz));
        g.uv.push(u, v);
      }
    }
    const st = segW + 1;
    for (let y = 0; y < segH; y++) {
      for (let x = 0; x < segW; x++) {
        const a = y * st + x, b = a + st;
        g.idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    return this.addTransformed(g, xf);
  }

  cylinder(rTop, rBot, h, seg = 16, xf, { sx = 1, sz = 1, open = false } = {}) {
    const g = new GeoBuilder();
    const hh = h / 2, slope = (rBot - rTop) / h;
    for (let y = 0; y <= 1; y++) {
      const r = y === 0 ? rBot : rTop, py = y === 0 ? -hh : hh;
      for (let i = 0; i <= seg; i++) {
        const u = i / seg, a = u * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        g.pos.push(ca * r * sx, py, sa * r * sz);
        g.nor.push(...norm3(ca / sx, slope, sa / sz));
        g.uv.push(u * 2, y * h * 2);
      }
    }
    const st = seg + 1;
    for (let i = 0; i < seg; i++) g.idx.push(i, i + st, i + 1, i + 1, i + st, i + st + 1);
    if (!open) {
      if (rTop > 1e-4) {
        const c = g.pos.length / 3;
        g.pos.push(0, hh, 0); g.nor.push(0, 1, 0); g.uv.push(0.5, 0.5);
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2;
          g.pos.push(Math.cos(a) * rTop * sx, hh, Math.sin(a) * rTop * sz);
          g.nor.push(0, 1, 0);
          g.uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
        }
        for (let i = 0; i < seg; i++) g.idx.push(c, c + 1 + i + 1, c + 1 + i);
      }
      if (rBot > 1e-4) {
        const c = g.pos.length / 3;
        g.pos.push(0, -hh, 0); g.nor.push(0, -1, 0); g.uv.push(0.5, 0.5);
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2;
          g.pos.push(Math.cos(a) * rBot * sx, -hh, Math.sin(a) * rBot * sz);
          g.nor.push(0, -1, 0);
          g.uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
        }
        for (let i = 0; i < seg; i++) g.idx.push(c, c + 1 + i, c + 1 + i + 1);
      }
    }
    return this.addTransformed(g, xf);
  }

  lathe(profile, seg = 18, xf, { sx = 1, sz = 1 } = {}) {
    const g = new GeoBuilder();
    const n = profile.length;
    for (let j = 0; j < n; j++) {
      const [r, y] = profile[j];
      const prev = profile[Math.max(0, j - 1)];
      const next = profile[Math.min(n - 1, j + 1)];
      const dr = next[0] - prev[0], dy = next[1] - prev[1];
      for (let i = 0; i <= seg; i++) {
        const u = i / seg, a = u * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        g.pos.push(ca * r * sx, y, sa * r * sz);
        g.nor.push(...norm3(ca * dy / sx, -dr, sa * dy / sz));
        g.uv.push(u * 2, j / Math.max(1, n - 1));
      }
    }
    const st = seg + 1;
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * st + i, b = a + st;
        g.idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    return this.addTransformed(g, xf);
  }
}

// ---------- glTF 2.0 Binary Writer with Embedded PNG Textures ----------
class GlbDocument {
  constructor() {
    this.materials = [];
    this.textures = [];
    this.images = [];
    this.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
    this.meshes = [];
    this.nodes = [];
    this.animations = [];
    this.accessors = [];
    this.bufferViews = [];
    this.chunks = [];
    this.byteLen = 0;
  }

  _appendRaw(buf, target) {
    const pad = (4 - (this.byteLen % 4)) % 4;
    if (pad) {
      this.chunks.push(Buffer.alloc(pad));
      this.byteLen += pad;
    }
    const viewIndex = this.bufferViews.length;
    const view = { buffer: 0, byteOffset: this.byteLen, byteLength: buf.length };
    if (target) view.target = target;
    this.bufferViews.push(view);
    this.chunks.push(buf);
    this.byteLen += buf.length;
    return viewIndex;
  }

  _addPngTexture(pngBuf) {
    const bv = this._appendRaw(pngBuf);
    const imgIdx = this.images.length;
    this.images.push({ bufferView: bv, mimeType: 'image/png' });
    const texIdx = this.textures.length;
    this.textures.push({ sampler: 0, source: imgIdx });
    return texIdx;
  }

  addPbrMaterial({ name, color = '#ffffff', metallic = 0.05, roughness = 0.65, texSet = null, emissive = null, doubleSided = false, opacity = 1 }) {
    const pbr = {
      baseColorFactor: texSet ? [1, 1, 1, opacity] : hexToRgba(color, opacity),
      metallicFactor: texSet ? 1.0 : metallic,
      roughnessFactor: texSet ? 1.0 : roughness,
    };
    const mat = { name, pbrMetallicRoughness: pbr, doubleSided };
    if (opacity < 1) mat.alphaMode = 'BLEND';
    if (texSet) {
      pbr.baseColorTexture = { index: this._addPngTexture(texSet.albedoPng) };
      pbr.metallicRoughnessTexture = { index: this._addPngTexture(texSet.mrPng) };
      mat.normalTexture = { index: this._addPngTexture(texSet.normalPng), scale: 1.0 };
    }
    if (emissive) mat.emissiveFactor = emissive;
    this.materials.push(mat);
    return this.materials.length - 1;
  }

  _addAccessor(typedArray, type, componentType, target, withBounds = false) {
    const buf = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const bufferView = this._appendRaw(buf, target);
    const elems = type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : type === 'VEC3' ? 3 : 4;
    const count = typedArray.length / elems;
    const acc = { bufferView, componentType, count, type };
    if (withBounds) {
      const min = Array(elems).fill(Infinity), max = Array(elems).fill(-Infinity);
      for (let i = 0; i < typedArray.length; i += elems) {
        for (let k = 0; k < elems; k++) {
          const v = typedArray[i + k];
          if (v < min[k]) min[k] = v;
          if (v > max[k]) max[k] = v;
        }
      }
      acc.min = min; acc.max = max;
    }
    this.accessors.push(acc);
    return this.accessors.length - 1;
  }

  addMesh(name, primitives) {
    const gltfPrims = [];
    for (const { geo, material } of primitives) {
      if (!geo.pos.length) continue;
      const posArr = new Float32Array(geo.pos);
      const norArr = new Float32Array(geo.nor);
      const uvArr = new Float32Array(geo.uv);
      const use32 = posArr.length / 3 > 65535;
      const idxArr = use32 ? new Uint32Array(geo.idx) : new Uint16Array(geo.idx);
      gltfPrims.push({
        attributes: {
          POSITION: this._addAccessor(posArr, 'VEC3', 5126, 34962, true),
          NORMAL: this._addAccessor(norArr, 'VEC3', 5126, 34962, false),
          TEXCOORD_0: this._addAccessor(uvArr, 'VEC2', 5126, 34962, false),
        },
        indices: this._addAccessor(idxArr, 'SCALAR', use32 ? 5125 : 5123, 34963, false),
        material,
      });
    }
    this.meshes.push({ name, primitives: gltfPrims });
    return this.meshes.length - 1;
  }

  addNode({ name, mesh, translation, rotation, scale, children }) {
    const n = { name };
    if (mesh !== undefined) n.mesh = mesh;
    if (translation) n.translation = translation;
    if (rotation) n.rotation = rotation;
    if (scale) n.scale = scale;
    if (children && children.length) n.children = children;
    this.nodes.push(n);
    return this.nodes.length - 1;
  }

  addAnimation(name, tracks) {
    const samplers = [], channels = [];
    for (const tr of tracks) {
      const timeAcc = this._addAccessor(new Float32Array(tr.times), 'SCALAR', 5126, undefined, true);
      const flat = [];
      for (const v of tr.values) flat.push(...v);
      const valAcc = this._addAccessor(new Float32Array(flat), tr.path === 'rotation' ? 'VEC4' : 'VEC3', 5126, undefined, false);
      const sIdx = samplers.length;
      samplers.push({ input: timeAcc, interpolation: 'LINEAR', output: valAcc });
      channels.push({ sampler: sIdx, target: { node: tr.node, path: tr.path } });
    }
    this.animations.push({ name, channels, samplers });
  }

  toGlbBuffer(rootNodes) {
    const binPad = (4 - (this.byteLen % 4)) % 4;
    if (binPad) { this.chunks.push(Buffer.alloc(binPad)); this.byteLen += binPad; }
    const binBuf = Buffer.concat(this.chunks);
    const jsonObj = {
      asset: { version: '2.0', generator: 'kaizan-vs-shura-realistic-glb' },
      scene: 0,
      scenes: [{ name: 'Scene', nodes: rootNodes }],
      nodes: this.nodes,
      meshes: this.meshes,
      materials: this.materials,
      accessors: this.accessors,
      bufferViews: this.bufferViews,
      buffers: [{ byteLength: binBuf.length }],
    };
    if (this.images.length) {
      jsonObj.samplers = this.samplers;
      jsonObj.images = this.images;
      jsonObj.textures = this.textures;
    }
    if (this.animations.length) jsonObj.animations = this.animations;

    let jsonBuf = Buffer.from(JSON.stringify(jsonObj), 'utf8');
    const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
    if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

    const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(totalLen, 8);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
    const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length, 0); bh.writeUInt32LE(0x004e4942, 4);
    return Buffer.concat([header, jh, jsonBuf, bh, binBuf]);
  }
}

// ---------- High-Detail Sculpted Realistic Fighter GLB Builder ----------
function buildFighterGlb(isShura) {
  const doc = new GlbDocument();

  const skinTex = genSkinTexture(isShura ? '#ba8660' : '#b27550', !isShura);
  const clothTex = genQuiltedCloth(isShura ? '#1b2d44' : '#262328', isShura);
  const cloth2Tex = genQuiltedCloth(isShura ? '#23466e' : '#1e1c21', isShura);
  const accentTex = genQuiltedCloth(isShura ? '#19202b' : '#8e1d22', false);
  const armorTex = genHammeredMetal(isShura ? '#2c4866' : '#4a4549', 0.85, 0.30);
  const trimTex = genHammeredMetal(isShura ? '#5c738f' : '#9c7842', 0.90, 0.24);
  const bootTex = genHammeredMetal('#221f22', 0.35, 0.42);

  const M = {
    skin:   doc.addPbrMaterial({ name: 'WetSkin', texSet: skinTex }),
    cloth:  doc.addPbrMaterial({ name: 'PrimaryCloth', texSet: clothTex, doubleSided: true }),
    cloth2: doc.addPbrMaterial({ name: 'SecondaryCloth', texSet: cloth2Tex, doubleSided: true }),
    accent: doc.addPbrMaterial({ name: 'SashCloth', texSet: accentTex, doubleSided: true }),
    armor:  doc.addPbrMaterial({ name: 'HammeredArmor', texSet: armorTex }),
    trim:   doc.addPbrMaterial({ name: 'MetalTrim', texSet: trimTex }),
    boot:   doc.addPbrMaterial({ name: 'WetLeatherBoot', texSet: bootTex }),
    hair:   doc.addPbrMaterial({ name: 'WetHair', color: '#111014', metallic: 0.16, roughness: 0.32 }),
    eye:    isShura
      ? doc.addPbrMaterial({ name: 'StormEye', color: '#a8e6ff', metallic: 0, roughness: 0.1, emissive: hexToEmissive('#58ccff', 1.0) })
      : doc.addPbrMaterial({ name: 'FierceEye', color: '#241812', metallic: 0.1, roughness: 0.15 }),
  };

  const makePart = (name, builders) => {
    const prims = [];
    for (const [mat, fn] of builders) {
      const g = new GeoBuilder();
      fn(g);
      if (g.pos.length) prims.push({ geo: g, material: mat });
    }
    return doc.addMesh(name, prims);
  };

  // --- Sculpted Hips, Layered Obi Sash, Tassets & Tattered Cloth ---
  const hipsMesh = makePart('Hips', [
    [M.cloth2, (g) => {
      g.sphere(0.185, 0.13, 0.14, 16, 12);
    }],
    [M.accent, (g) => {
      // Multi-band wrapped waist sash
      g.cylinder(0.198, 0.205, 0.055, 18, { t: [0, 0.075, 0] }, { sx: 1.03, sz: 0.80 });
      g.cylinder(0.205, 0.198, 0.055, 18, { t: [0, 0.028, 0] }, { sx: 1.04, sz: 0.81 });
      if (!isShura) {
        // Kaizan crimson tattered front & rear loincloth + side knot
        g.taperBox(0.14, 0.11, 0.40, 0.018, 0.018, { t: [0, -0.18, 0.138], r: [0.06, 0, 0] });
        g.taperBox(0.08, 0.04, 0.14, 0.016, 0.016, { t: [-0.04, -0.39, 0.15], r: [0.08, 0, 0.1] });
        g.taperBox(0.08, 0.03, 0.16, 0.016, 0.016, { t: [0.045, -0.40, 0.15], r: [0.08, 0, -0.1] });
        g.taperBox(0.16, 0.12, 0.36, 0.018, 0.018, { t: [0, -0.16, -0.135], r: [-0.06, 0, 0] });
      }
    }],
    [M.cloth2, (g) => {
      if (isShura) {
        // Shura's sharp pointed quilted blue ninja tabard front & back + side skirts
        g.taperBox(0.16, 0.18, 0.36, 0.022, 0.022, { t: [0, -0.17, 0.144], r: [0.05, 0, 0] });
        g.taperBox(0.015, 0.16, 0.16, 0.018, 0.022, { t: [0, -0.42, 0.156], r: [0.05, 0, 0] }); // pointed diamond tip
        g.taperBox(0.16, 0.19, 0.44, 0.022, 0.022, { t: [0, -0.20, -0.138], r: [-0.05, 0, 0] });
        for (const s of [-1, 1]) {
          g.taperBox(0.20, 0.13, 0.28, 0.022, 0.022, { t: [s * 0.19, -0.11, 0], r: [0, Math.PI / 2, -s * 0.24] });
        }
      }
    }],
    [M.armor, (g) => {
      if (!isShura) {
        // Kaizan layered iron hip lamellar tassets (3 tiered plates front + sides)
        for (let k = 0; k < 3; k++) {
          g.taperBox(0.11 - k * 0.01, 0.12 - k * 0.01, 0.075, 0.022, 0.022, { t: [0, -0.05 - k * 0.072, 0.158 + k * 0.005], r: [0.1, 0, 0] });
        }
        for (const s of [-1, 1]) {
          g.taperBox(0.18, 0.14, 0.12, 0.024, 0.024, { t: [s * 0.19, -0.06, 0.01], r: [0, Math.PI / 2, -s * 0.22] });
          g.taperBox(0.19, 0.15, 0.12, 0.024, 0.024, { t: [s * 0.21, -0.16, 0.01], r: [0, Math.PI / 2, -s * 0.26] });
        }
      }
    }],
    [M.trim, (g) => {
      // Sculpted bronze/steel medallion belt buckle
      g.cylinder(0.048, 0.052, 0.026, 16, { t: [0, 0.052, 0.168], r: [Math.PI / 2, 0, 0] });
      g.sphere(0.026, 0.026, 0.018, 10, 8, { t: [0, 0.052, 0.178] });
    }],
  ]);

  // --- Sculpted Athletic Torso + Pectorals + Lamellar Pauldrons / Quilted Ninja Vest ---
  const torsoMesh = makePart('Torso', [
    [M.cloth, (g) => {
      g.lathe([
        [0.162, 0.0],
        [0.174, 0.09],
        [0.205, 0.20],
        [0.242, 0.34],
        [0.252, 0.42],
        [0.215, 0.49],
        [0.115, 0.53],
      ], 20, { t: [0, 0, 0] }, { sx: 1.06, sz: 0.72 });
      // Sculpted pectoral volume
      for (const s of [-1, 1]) {
        g.sphere(0.115, 0.088, 0.075, 12, 10, { t: [s * 0.095, 0.36, 0.115] });
      }
      // Sculpted upper back/traps
      g.sphere(0.19, 0.11, 0.095, 14, 10, { t: [0, 0.38, -0.095] });
    }],
    [M.cloth2, (g) => {
      if (isShura) {
        // Shura quilted blue V-vest + crisp raised lapel piping + shoulder wing guards
        for (const s of [-1, 1]) {
          g.taperBox(0.145, 0.205, 0.45, 0.036, 0.036, { t: [s * 0.092, 0.26, 0.128], r: [0.05, 0, -s * 0.15] });
          g.taperBox(0.14, 0.19, 0.065, 0.23, 0.20, { t: [s * 0.25, 0.45, 0], r: [0, 0, -s * 0.34] });
        }
        g.taperBox(0.28, 0.35, 0.45, 0.036, 0.036, { t: [0, 0.26, -0.128], r: [-0.05, 0, 0] });
      }
    }],
    [M.skin, (g) => {
      if (!isShura) {
        // Kaizan open V-chest & sculpted muscular neck + trapezius
        g.sphere(0.086, 0.12, 0.075, 12, 10, { t: [0, 0.39, 0.125] });
        g.cylinder(0.072, 0.088, 0.14, 14, { t: [0, 0.53, 0.01] });
        g.sphere(0.13, 0.065, 0.09, 12, 8, { t: [0, 0.49, -0.01] });
      }
    }],
    [M.hair, (g) => {
      if (isShura) {
        // Shura dark inner balaclava neck wrap
        g.cylinder(0.078, 0.092, 0.15, 14, { t: [0, 0.53, 0] });
      } else {
        // Kaizan leather cross-harness + belt straps
        g.box(0.054, 0.47, 0.024, { t: [0.01, 0.26, 0.174], r: [0.06, 0, 0.54] });
        g.box(0.054, 0.47, 0.024, { t: [-0.01, 0.26, 0.174], r: [0.06, 0, -0.54] });
      }
    }],
    [M.armor, (g) => {
      if (!isShura) {
        // Kaizan 3-tier hammered iron shoulder pauldrons
        for (const s of [-1, 1]) {
          g.taperBox(0.16, 0.14, 0.042, 0.23, 0.19, { t: [s * 0.25, 0.465, 0], r: [0, 0, -s * 0.30] });
          g.taperBox(0.16, 0.14, 0.040, 0.22, 0.18, { t: [s * 0.285, 0.415, 0], r: [0, 0, -s * 0.52] });
          g.taperBox(0.14, 0.12, 0.036, 0.19, 0.16, { t: [s * 0.31, 0.365, 0], r: [0, 0, -s * 0.72] });
        }
      }
    }],
    [M.trim, (g) => {
      if (!isShura) {
        // Bronze rivets on pauldrons & chest harness buckle
        g.box(0.062, 0.062, 0.028, { t: [0, 0.28, 0.182] });
        for (const s of [-1, 1]) {
          for (const z of [-0.06, 0, 0.06]) {
            g.sphere(0.011, 0.011, 0.011, 6, 4, { t: [s * 0.27, 0.475, z] });
          }
        }
      }
    }],
  ]);

  // --- Sculpted Realistic Head ---
  const headMesh = makePart('Head', [
    [isShura ? M.hair : M.skin, (g) => {
      // Sculpted cranium, cheekbones, jaw & chin
      g.sphere(0.106, 0.128, 0.118, 18, 14, { t: [0, 0.115, 0.005] });
      g.taperBox(0.095, 0.148, 0.095, 0.115, 0.138, { t: [0, 0.042, 0.028] });
      if (!isShura) {
        g.sphere(0.042, 0.036, 0.042, 10, 8, { t: [0, 0.012, 0.088] }); // strong chin
        g.sphere(0.036, 0.028, 0.036, 10, 8, { t: [-0.065, 0.075, 0.082] }); // cheekbone L
        g.sphere(0.036, 0.028, 0.036, 10, 8, { t: [0.065, 0.075, 0.082] });  // cheekbone R
        g.taperBox(0.028, 0.016, 0.048, 0.034, 0.022, { t: [0, 0.098, 0.116], r: [0.18, 0, 0] }); // sculpted nose
        g.box(0.128, 0.022, 0.036, { t: [0, 0.136, 0.104] }); // brow ridge
        // Ears
        g.sphere(0.018, 0.034, 0.024, 8, 6, { t: [-0.106, 0.102, 0.005] });
        g.sphere(0.018, 0.034, 0.024, 8, 6, { t: [0.106, 0.102, 0.005] });
      }
    }],
    [M.skin, (g) => {
      if (isShura) {
        // Exposed fierce eye slit on Shura
        g.box(0.132, 0.044, 0.052, { t: [0, 0.118, 0.094] });
        g.box(0.124, 0.018, 0.034, { t: [0, 0.138, 0.106] }); // brow
      }
    }],
    [M.cloth2, (g) => {
      if (isShura) {
        // Sculpted ninja hood dome + contoured half-face mask
        g.sphere(0.114, 0.122, 0.124, 18, 14, { t: [0, 0.125, -0.002] });
        g.taperBox(0.118, 0.158, 0.098, 0.118, 0.126, { t: [0, 0.052, 0.058], r: [0.06, 0, 0] });
        g.cylinder(0.116, 0.116, 0.052, 18, { t: [0, 0.162, 0.006] }, { sx: 1.0, sz: 1.08 });
      }
    }],
    [M.hair, (g) => {
      if (!isShura) {
        // Kaizan slicked-back hair waves + fuller samurai topknot bun
        g.sphere(0.114, 0.105, 0.124, 16, 12, { t: [0, 0.158, -0.014] });
        g.sphere(0.056, 0.058, 0.056, 14, 10, { t: [0, 0.258, -0.062] });
        g.box(0.044, 0.012, 0.016, { t: [-0.036, 0.138, 0.115], r: [0, 0, -0.18] });
        g.box(0.044, 0.012, 0.016, { t: [0.036, 0.138, 0.115], r: [0, 0, 0.18] });
      } else {
        g.box(0.042, 0.011, 0.016, { t: [-0.035, 0.136, 0.116], r: [0, 0, -0.18] });
        g.box(0.042, 0.011, 0.016, { t: [0.035, 0.136, 0.116], r: [0, 0, 0.18] });
      }
    }],
    [M.accent, (g) => {
      if (!isShura) {
        // Crimson tie around topknot + curved trailing twin ribbons
        g.cylinder(0.042, 0.046, 0.028, 14, { t: [0, 0.232, -0.054] });
        g.taperBox(0.024, 0.034, 0.16, 0.008, 0.008, { t: [-0.024, 0.17, -0.13], r: [0.75, -0.16, 0.12] });
        g.taperBox(0.016, 0.024, 0.16, 0.008, 0.008, { t: [-0.046, 0.08, -0.23], r: [1.05, -0.22, 0.16] });
        g.taperBox(0.020, 0.030, 0.14, 0.008, 0.008, { t: [0.024, 0.19, -0.13], r: [0.85, 0.18, -0.10] });
        g.taperBox(0.014, 0.020, 0.14, 0.008, 0.008, { t: [0.042, 0.12, -0.23], r: [1.15, 0.22, -0.14] });
      }
    }],
    [M.eye, (g) => {
      g.box(0.028, 0.012, 0.016, { t: [-0.035, 0.119, 0.115] });
      g.box(0.028, 0.012, 0.016, { t: [0.035, 0.119, 0.115] });
    }],
  ]);

  // --- Sculpted Muscular Upper Arm (Deltoid + Bicep + Tricep + Arm Strap) ---
  const upperArmMesh = makePart('UpperArm', [
    [M.skin, (g) => {
      g.sphere(0.094, 0.094, 0.092, 16, 12); // sculpted deltoid cap
      g.lathe([
        [0.058, -0.27],
        [0.068, -0.20],
        [0.078, -0.12], // bicep peak
        [0.076, -0.04],
        [0.065, 0.02],
      ], 16, {}, { sx: 0.96, sz: 1.08 });
      g.sphere(0.058, 0.058, 0.058, 12, 10, { t: [0, -0.275, 0] }); // elbow
    }],
    [M.boot, (g) => {
      g.cylinder(0.077, 0.074, 0.034, 16, { t: [0, -0.11, 0] });
    }],
  ]);

  // --- Sculpted Forearm + Studded Gauntlet Bracer + Fighting Fist ---
  const forearmMesh = makePart('Forearm', [
    [M.skin, (g) => {
      g.cylinder(0.058, 0.048, 0.09, 14, { t: [0, -0.04, 0] });
    }],
    [M.armor, (g) => {
      g.lathe([
        [0.052, -0.22],
        [0.058, -0.16],
        [0.066, -0.08],
        [0.062, -0.03],
      ], 16);
      g.box(0.078, 0.038, 0.078, { t: [0, -0.258, 0.01] }); // knuckle plate
    }],
    [M.trim, (g) => {
      // Metal rivets / spikes along gauntlet
      for (const y of [-0.07, -0.12, -0.17]) {
        g.sphere(0.012, 0.012, 0.020, 8, 6, { t: [0, y, -0.066] });
        g.sphere(0.010, 0.010, 0.016, 8, 6, { t: [0.052, y, -0.035] });
      }
    }],
    [M.boot, (g) => {
      // Sculpted fingerless leather glove + curled fingers + thumb
      g.box(0.078, 0.075, 0.082, { t: [0, -0.275, 0.01] });
      g.sphere(0.042, 0.035, 0.046, 10, 8, { t: [0, -0.305, 0.025] }); // curled fingers
      g.sphere(0.024, 0.024, 0.032, 8, 6, { t: [0.044, -0.275, 0.042] }); // thumb
    }],
  ]);

  // --- Sculpted Thigh + Knee Guard ---
  const thighMesh = makePart('Thigh', [
    [M.cloth2, (g) => {
      g.lathe([
        [0.082, -0.39],
        [0.092, -0.29],
        [0.112, -0.14], // powerful quadricep sweep
        [0.108, -0.02],
        [0.085, 0.04],
      ], 16, {}, { sx: 1.0, sz: 1.08 });
      g.sphere(0.084, 0.084, 0.084, 12, 10, { t: [0, -0.395, 0] });
    }],
    [M.armor, (g) => {
      g.sphere(0.072, 0.078, 0.048, 14, 10, { t: [0, -0.39, 0.072] });
    }],
    [M.trim, (g) => {
      g.cylinder(0.068, 0.068, 0.014, 14, { t: [0, -0.39, 0.088], r: [Math.PI / 2, 0, 0] });
    }],
  ]);

  // --- Sculpted Shin + Plated Greave + Combat Boot ---
  const shinMesh = makePart('Shin', [
    [M.cloth2, (g) => {
      g.lathe([
        [0.056, -0.35],
        [0.068, -0.24],
        [0.082, -0.12], // muscular calf
        [0.076, -0.02],
      ], 16);
    }],
    [M.accent, (g) => {
      g.cylinder(0.084, 0.080, 0.058, 16, { t: [0, -0.055, 0] });
    }],
    [M.armor, (g) => {
      g.taperBox(0.074, 0.102, 0.26, 0.044, 0.048, { t: [0, -0.19, 0.058] });
    }],
    [M.trim, (g) => {
      g.box(0.092, 0.020, 0.016, { t: [0, -0.12, 0.082] });
      g.box(0.084, 0.020, 0.016, { t: [0, -0.25, 0.080] });
    }],
    [M.boot, (g) => {
      g.box(0.106, 0.096, 0.225, { t: [0, -0.395, 0.046] });
      g.box(0.114, 0.030, 0.248, { t: [0, -0.430, 0.052] });
    }],
  ]);

  // --- Articulated Node Tree ---
  const nHead = doc.addNode({ name: 'head', mesh: headMesh, translation: [0, 0.56, 0] });
  const nForeL = doc.addNode({ name: 'forearmL', mesh: forearmMesh, translation: [0, -0.28, 0] });
  const nForeR = doc.addNode({ name: 'forearmR', mesh: forearmMesh, translation: [0, -0.28, 0] });
  const nArmL = doc.addNode({ name: 'armL', mesh: upperArmMesh, translation: [0.275, 0.42, 0], children: [nForeL] });
  const nArmR = doc.addNode({ name: 'armR', mesh: upperArmMesh, translation: [-0.275, 0.42, 0], children: [nForeR] });
  const nTorso = doc.addNode({ name: 'torso', mesh: torsoMesh, translation: [0, 0.08, 0], children: [nHead, nArmL, nArmR] });

  const nShinL = doc.addNode({ name: 'shinL', mesh: shinMesh, translation: [0, -0.40, 0] });
  const nShinR = doc.addNode({ name: 'shinR', mesh: shinMesh, translation: [0, -0.40, 0] });
  const nLegL = doc.addNode({ name: 'legL', mesh: thighMesh, translation: [0.125, -0.04, 0], children: [nShinL] });
  const nLegR = doc.addNode({ name: 'legR', mesh: thighMesh, translation: [-0.125, -0.04, 0], children: [nShinR] });

  const nHips = doc.addNode({ name: 'hips', mesh: hipsMesh, translation: [0, 0.88, 0], children: [nTorso, nLegL, nLegR] });
  const nRoot = doc.addNode({ name: 'root', children: [nHips] });

  const N = {
    hips: nHips, torso: nTorso, head: nHead,
    armL: nArmL, forearmL: nForeL, armR: nArmR, forearmR: nForeR,
    legL: nLegL, shinL: nShinL, legR: nLegR, shinR: nShinR,
  };

  const addClip = (name, keyframes) => {
    const times = keyframes.map((k) => k.t);
    const tracks = [{ node: N.hips, path: 'translation', times, values: keyframes.map((k) => k.hipsPos || [0, 0.88, 0]) }];
    for (const part of Object.keys(N)) {
      tracks.push({
        node: N[part],
        path: 'rotation',
        times,
        values: keyframes.map((k) => {
          const e = k[part] || [0, 0, 0];
          return quatFromEulerXYZ(e[0] * DEG, e[1] * DEG, e[2] * DEG);
        }),
      });
    }
    doc.addAnimation(name, tracks);
  };

  // Authentic wide martial arts fighting stance matching the 2D sprites!
  const stanceA = {
    hipsPos: [0, 0.77, 0],
    hips: [2, -26, 0],
    torso: [12, 20, 0],
    head: [-8, 10, 0],
    armL: [-54, 18, 18], forearmL: [-82, 0, -16],
    armR: [-44, -14, -22], forearmR: [-98, 0, 18],
    legL: [-30, 10, 14], shinL: [42, 0, 0],
    legR: [24, -14, -16], shinR: [36, 0, 0],
  };
  const stanceB = {
    ...stanceA,
    hipsPos: [0, 0.74, 0],
    torso: [15, 20, 0],
    armL: [-58, 18, 20], forearmL: [-86, 0, -16],
    armR: [-48, -14, -24], forearmR: [-102, 0, 18],
    legL: [-36, 10, 15], shinL: [50, 0, 0],
    legR: [28, -14, -17], shinR: [42, 0, 0],
  };

  addClip('idle', [{ t: 0, ...stanceA }, { t: 0.5, ...stanceB }, { t: 1.0, ...stanceA }]);
  addClip('walk', [
    { t: 0.0, ...stanceA, hipsPos: [0, 0.78, 0], hips: [4, -14, 0], torso: [12, 12, 0], legL: [-38, 4, 8], shinL: [42, 0, 0], legR: [26, -4, -8], shinR: [34, 0, 0], armL: [-50, 14, 16], armR: [-54, -14, -18] },
    { t: 0.22, ...stanceA, hipsPos: [0, 0.82, 0], hips: [2, 10, 0], torso: [10, -8, 0], legL: [24, 4, 8], shinL: [34, 0, 0], legR: [-38, -4, -8], shinR: [44, 0, 0], armL: [-58, 14, 18], armR: [-46, -14, -18] },
    { t: 0.44, ...stanceA, hipsPos: [0, 0.78, 0], hips: [4, -14, 0], torso: [12, 12, 0], legL: [-38, 4, 8], shinL: [42, 0, 0], legR: [26, -4, -8], shinR: [34, 0, 0], armL: [-50, 14, 16], armR: [-54, -14, -18] },
  ]);
  addClip('jump', [
    { t: 0.0, hipsPos: [0, 0.84, 0], hips: [10, -16, 0], torso: [14, 10, 0], head: [-8, 6, 0], armL: [-72, 12, 34], forearmL: [-75, 0, -10], armR: [-62, -12, -34], forearmR: [-85, 0, 10], legL: [-70, 8, 10], shinL: [104, 0, 0], legR: [-26, -8, -10], shinR: [74, 0, 0] },
    { t: 0.4, hipsPos: [0, 0.82, 0], hips: [12, -16, 0], torso: [16, 10, 0], head: [-10, 6, 0], armL: [-78, 12, 38], forearmL: [-70, 0, -10], armR: [-68, -12, -38], forearmR: [-80, 0, 10], legL: [-76, 8, 10], shinL: [110, 0, 0], legR: [-30, -8, -10], shinR: [80, 0, 0] },
  ]);
  addClip('crouch', [
    { t: 0.0, hipsPos: [0, 0.54, 0], hips: [14, -22, 0], torso: [22, 16, 0], head: [-18, 8, 0], armL: [-74, 24, 14], forearmL: [-94, 0, -30], armR: [-70, -24, -14], forearmR: [-98, 0, 30], legL: [-74, 12, 14], shinL: [114, 0, 0], legR: [-38, -16, -18], shinR: [100, 0, 0] },
    { t: 0.4, hipsPos: [0, 0.53, 0], hips: [14, -22, 0], torso: [24, 16, 0], head: [-20, 8, 0], armL: [-76, 24, 14], forearmL: [-96, 0, -30], armR: [-72, -24, -14], forearmR: [-100, 0, 30], legL: [-76, 12, 14], shinL: [116, 0, 0], legR: [-40, -16, -18], shinR: [102, 0, 0] },
  ]);
  addClip('block', [
    { t: 0.0, hipsPos: [0, 0.70, -0.06], hips: [-6, -18, 0], torso: [14, 10, 0], head: [-8, 6, 0], armL: [-94, 34, 6], forearmL: [-96, 0, -54], armR: [-90, -32, -6], forearmR: [-100, 0, 50], legL: [-40, 8, 12], shinL: [56, 0, 0], legR: [24, -10, -12], shinR: [46, 0, 0] },
    { t: 0.3, hipsPos: [0, 0.69, -0.08], hips: [-8, -18, 0], torso: [16, 10, 0], head: [-8, 6, 0], armL: [-96, 36, 6], forearmL: [-98, 0, -56], armR: [-92, -34, -6], forearmR: [-102, 0, 52], legL: [-42, 8, 12], shinL: [58, 0, 0], legR: [26, -10, -12], shinR: [48, 0, 0] },
  ]);
  addClip('windp', [
    { t: 0.0, ...stanceA, hipsPos: [0, 0.76, -0.06], hips: [4, -44, 0], torso: [8, -28, 0], head: [-4, 48, 0], armL: [-46, 20, 20], forearmL: [-84, 0, -15], armR: [34, -10, -36], forearmR: [-104, 0, 12] },
    { t: 0.2, ...stanceA, hipsPos: [0, 0.74, -0.08], hips: [6, -50, 0], torso: [10, -32, 0], head: [-4, 54, 0], armL: [-44, 22, 22], forearmL: [-88, 0, -15], armR: [40, -10, -40], forearmR: [-108, 0, 12] },
  ]);
  addClip('punch', [
    { t: 0.0, hipsPos: [0, 0.76, 0.16], hips: [10, 34, 0], torso: [18, 38, 0], head: [-10, -54, 0], armL: [18, 12, 34], forearmL: [-96, 0, -14], armR: [-94, 8, -8], forearmR: [-6, 0, 0], legL: [-36, 6, 10], shinL: [48, 0, 0], legR: [38, -8, -12], shinR: [24, 0, 0] },
    { t: 0.25, hipsPos: [0, 0.76, 0.18], hips: [10, 36, 0], torso: [20, 40, 0], head: [-10, -56, 0], armL: [20, 12, 36], forearmL: [-98, 0, -14], armR: [-96, 8, -8], forearmR: [-4, 0, 0], legL: [-38, 6, 10], shinL: [50, 0, 0], legR: [40, -8, -12], shinR: [22, 0, 0] },
  ]);
  addClip('windk', [
    { t: 0.0, hipsPos: [0, 0.79, -0.04], hips: [-10, -42, 0], torso: [-8, 22, -12], head: [6, 18, 0], armL: [-45, 16, 36], forearmL: [-86, 0, -12], armR: [-36, -12, -32], forearmR: [-90, 0, 12], legL: [-12, 4, 8], shinL: [22, 0, 0], legR: [-94, -16, -22], shinR: [118, 0, 0] },
    { t: 0.22, hipsPos: [0, 0.79, -0.06], hips: [-12, -46, 0], torso: [-10, 24, -14], head: [6, 20, 0], armL: [-48, 16, 38], forearmL: [-88, 0, -12], armR: [-38, -12, -34], forearmR: [-92, 0, 12], legL: [-14, 4, 8], shinL: [24, 0, 0], legR: [-100, -18, -24], shinR: [122, 0, 0] },
  ]);
  addClip('kick', [
    { t: 0.0, hipsPos: [0, 0.81, 0.12], hips: [-16, 54, -14], torso: [-18, -34, -16], head: [14, -20, 8], armL: [-32, 16, 54], forearmL: [-78, 0, 0], armR: [24, -18, -42], forearmR: [-86, 0, 0], legL: [10, 18, 10], shinL: [12, 0, 0], legR: [-108, -10, -14], shinR: [4, 0, 0] },
    { t: 0.28, hipsPos: [0, 0.81, 0.14], hips: [-18, 58, -16], torso: [-20, -36, -18], head: [14, -22, 8], armL: [-34, 16, 56], forearmL: [-76, 0, 0], armR: [26, -18, -44], forearmR: [-84, 0, 0], legL: [12, 18, 10], shinL: [12, 0, 0], legR: [-112, -10, -16], shinR: [2, 0, 0] },
  ]);
  addClip('special', [
    { t: 0.0, hipsPos: [0, 0.70, -0.08], hips: [8, -28, 0], torso: [14, -20, 0], head: [-8, 36, 0], armL: [18, 22, 24], forearmL: [-105, 0, -24], armR: [22, -22, -24], forearmR: [-105, 0, 24], legL: [-38, 10, 14], shinL: [52, 0, 0], legR: [32, -10, -14], shinR: [42, 0, 0] },
    { t: 0.22, hipsPos: [0, 0.72, 0.20], hips: [14, 10, 0], torso: [22, 0, 0], head: [-14, -6, 0], armL: [-92, 14, 6], forearmL: [-10, 0, -10], armR: [-92, -14, -6], forearmR: [-10, 0, 10], legL: [-42, 10, 14], shinL: [56, 0, 0], legR: [38, -10, -14], shinR: [28, 0, 0] },
    { t: 0.55, hipsPos: [0, 0.72, 0.20], hips: [14, 10, 0], torso: [22, 0, 0], head: [-14, -6, 0], armL: [-92, 14, 6], forearmL: [-10, 0, -10], armR: [-92, -14, -6], forearmR: [-10, 0, 10], legL: [-42, 10, 14], shinL: [56, 0, 0], legR: [38, -10, -14], shinR: [28, 0, 0] },
  ]);
  addClip('hit', [
    { t: 0.0, hipsPos: [0, 0.76, -0.14], hips: [-16, -8, 0], torso: [-26, -10, 6], head: [-28, 12, 0], armL: [-34, 14, 58], forearmL: [-48, 0, 0], armR: [-28, -14, -62], forearmR: [-42, 0, 0], legL: [-16, 6, 10], shinL: [28, 0, 0], legR: [22, -6, -12], shinR: [34, 0, 0] },
    { t: 0.25, hipsPos: [0, 0.74, -0.18], hips: [-20, -10, 0], torso: [-30, -12, 8], head: [-32, 14, 0], armL: [-28, 14, 66], forearmL: [-42, 0, 0], armR: [-22, -14, -68], forearmR: [-38, 0, 0], legL: [-18, 6, 12], shinL: [32, 0, 0], legR: [26, -6, -14], shinR: [38, 0, 0] },
  ]);
  addClip('ko', [
    { t: 0.0, hipsPos: [0, 0.72, -0.12], hips: [-34, 0, 0], torso: [-26, 0, 0], head: [-24, 0, 0], armL: [-20, 0, 65], forearmL: [-30, 0, 0], armR: [-20, 0, -65], forearmR: [-30, 0, 0], legL: [10, 6, 10], shinL: [24, 0, 0], legR: [12, -6, -10], shinR: [24, 0, 0] },
    { t: 0.45, hipsPos: [0, 0.16, -0.55], hips: [-86, 0, 0], torso: [-6, 0, 4], head: [10, 14, 0], armL: [18, 0, 74], forearmL: [-18, 0, 0], armR: [10, 0, -68], forearmR: [-22, 0, 0], legL: [-4, 6, 12], shinL: [14, 0, 0], legR: [6, -6, -14], shinR: [22, 0, 0] },
  ]);
  addClip('victory', [
    { t: 0.0, ...stanceA },
    { t: 0.4, hipsPos: [0, 0.84, 0], hips: [0, -10, 0], torso: [-6, 10, 0], head: [-10, 0, 0], armL: [-30, 12, 22], forearmL: [-85, 0, -16], armR: [-152, -10, -24], forearmR: [-24, 0, 0], legL: [-10, 8, 10], shinL: [14, 0, 0], legR: [10, -8, -10], shinR: [14, 0, 0] },
    { t: 1.0, hipsPos: [0, 0.84, 0], hips: [0, -10, 0], torso: [-8, 10, 0], head: [-12, 0, 0], armL: [-30, 12, 22], forearmL: [-85, 0, -16], armR: [-156, -10, -22], forearmR: [-22, 0, 0], legL: [-10, 8, 10], shinL: [14, 0, 0], legR: [10, -8, -10], shinR: [14, 0, 0] },
  ]);

  return doc.toGlbBuffer([nRoot]);
}

// ---------- High-Detail Rain-Soaked Ancient Temple Courtyard GLB ----------
function buildArenaGlb() {
  const doc = new GlbDocument();

  const cobbleTex = genWetCobblestone();
  const stoneTex = genMossyTempleStone();
  const roofTex = genPagodaRoofTiles();
  const ironTex = genHammeredMetal('#252227', 0.85, 0.36);

  const M = {
    // Translucent wet flagstone deck lets the real-time Reflector mirror show through cleanly!
    wetDeck:   doc.addPbrMaterial({ name: 'WetCobbleFloor', texSet: cobbleTex, opacity: 0.78 }),
    flagstone: doc.addPbrMaterial({ name: 'SolidCobble', texSet: cobbleTex }),
    stoneWall: doc.addPbrMaterial({ name: 'MossyTempleStone', texSet: stoneTex }),
    roofTile:  doc.addPbrMaterial({ name: 'RainRoofTiles', texSet: roofTex }),
    wood:      doc.addPbrMaterial({ name: 'DarkTimber', color: '#2b1e16', metallic: 0.05, roughness: 0.65 }),
    moss:      doc.addPbrMaterial({ name: 'TempleMoss', color: '#253c24', metallic: 0.02, roughness: 0.88 }),
    iron:      doc.addPbrMaterial({ name: 'WroughtIron', texSet: ironTex }),
    ember:     doc.addPbrMaterial({ name: 'EmberBed', color: '#ff8a28', metallic: 0, roughness: 0.4, emissive: hexToEmissive('#ff6212', 1.0) }),
    mountain:  doc.addPbrMaterial({ name: 'DistantSilhouette', color: '#111826', metallic: 0.04, roughness: 0.94 }),
  };

  const buckets = new Map();
  const getGeo = (mat) => {
    if (!buckets.has(mat)) buckets.set(mat, new GeoBuilder());
    return buckets.get(mat);
  };

  // 1. Wet Reflective Courtyard Cobblestone Floor (thin slab above real-time Reflector)
  getGeo(M.wetDeck).box(28, 0.004, 18, { t: [0, -0.002, -2], uvScale: [0.35, 0.35] });

  // Outer perimeter solid cobblestone border & scattered raised weathered curb stones
  for (let col = -9; col <= 9; col++) {
    getGeo(M.flagstone).box(1.1, 0.08, 0.55, { t: [col * 1.12, 0.02, -3.55], uvScale: [0.5, 0.5] });
  }

  // Helper: Ribbed Curved Pagoda Roof with upturned horn ornaments
  function addPagodaRoof(cx, cy, cz, w, d) {
    const r = getGeo(M.roofTile);
    const wd = getGeo(M.wood);
    wd.box(w * 0.92, 0.30, d * 0.92, { t: [cx, cy, cz] });
    // Timber rafters beneath eaves
    for (let i = -4; i <= 4; i++) {
      wd.box(0.14, 0.16, d * 1.06, { t: [cx + (i / 4) * w * 0.44, cy + 0.04, cz] });
    }
    r.taperBox(w * 1.22, w * 0.92, 0.40, d * 1.22, d * 0.90, { t: [cx, cy + 0.34, cz], uvScale: [0.6, 0.6] });
    r.taperBox(w * 0.94, w * 0.54, 0.56, d * 0.92, d * 0.52, { t: [cx, cy + 0.80, cz], uvScale: [0.6, 0.6] });
    r.taperBox(w * 0.56, w * 0.14, 0.50, d * 0.54, d * 0.14, { t: [cx, cy + 1.32, cz], uvScale: [0.6, 0.6] });
    getGeo(M.stoneWall).box(w * 0.64, 0.22, 0.26, { t: [cx, cy + 1.60, cz], uvScale: [0.5, 0.5] });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        r.taperBox(0.24, 0.08, 0.36, 0.24, 0.08, {
          t: [cx + sx * w * 0.58, cy + 0.36, cz + sz * d * 0.58],
          r: [sz * 0.38, 0, -sx * 0.38],
        });
      }
    }
  }

  // Helper: Carved Meditating Temple Guardian Statue
  function addStatue(x, y, z) {
    const s = getGeo(M.stoneWall);
    s.box(0.92, 0.24, 0.92, { t: [x, y + 0.12, z], uvScale: [0.5, 0.5] });
    s.box(0.76, 0.28, 0.76, { t: [x, y + 0.38, z], uvScale: [0.5, 0.5] });
    s.lathe([
      [0.36, 0.0], [0.32, 0.40], [0.28, 1.0], [0.35, 1.42], [0.24, 1.64], [0.14, 1.72],
    ], 16, { t: [x, y + 0.52, z] }, { sx: 1.0, sz: 0.82 });
    s.sphere(0.16, 0.21, 0.17, 14, 10, { t: [x, y + 2.34, z] });
    s.sphere(0.08, 0.08, 0.08, 10, 8, { t: [x, y + 2.55, z] });
    s.box(0.26, 0.24, 0.22, { t: [x, y + 1.72, z + 0.24], uvScale: [0.4, 0.4] });
  }

  // Helper: Ornate Wrought-Iron Tripod Fire Brazier
  function addBrazier(x, y, z, tall = false) {
    const ir = getGeo(M.iron);
    const em = getGeo(M.ember);
    const bowlY = tall ? y + 1.35 : y + 0.82;
    const legH = tall ? 1.25 : 0.72;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      ir.cylinder(0.042, 0.058, legH, 10, {
        t: [x + Math.cos(a) * 0.35, y + legH * 0.5, z + Math.sin(a) * 0.35],
        r: [Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14],
      });
    }
    ir.lathe([
      [0.14, 0.0], [0.46, 0.12], [0.58, 0.38], [0.52, 0.38], [0.40, 0.16], [0.12, 0.06],
    ], 16, { t: [x, bowlY - 0.18, z] });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ir.box(0.032, 0.30, 0.032, { t: [x + Math.cos(a) * 0.52, bowlY + 0.22, z + Math.sin(a) * 0.52] });
    }
    em.sphere(0.44, 0.19, 0.44, 14, 10, { t: [x, bowlY + 0.15, z] });
  }

  // Helper: Gnarled Dead Temple Tree Silhouette (like bg.webp upper right!)
  function addDeadTree(x, y, z) {
    const wd = getGeo(M.wood);
    wd.cylinder(0.14, 0.24, 3.8, 10, { t: [x, y + 1.9, z], r: [0.06, 0, -0.14] });
    wd.cylinder(0.06, 0.14, 2.2, 8, { t: [x - 0.6, y + 4.1, z], r: [0.1, 0, 0.52] });
    wd.cylinder(0.05, 0.12, 2.0, 8, { t: [x + 0.65, y + 4.3, z], r: [-0.08, 0, -0.48] });
    wd.cylinder(0.03, 0.07, 1.4, 6, { t: [x - 1.3, y + 5.0, z + 0.2], r: [0.15, 0, 0.72] });
    wd.cylinder(0.03, 0.06, 1.3, 6, { t: [x + 1.2, y + 5.2, z - 0.2], r: [-0.1, 0, -0.68] });
  }

  const st = getGeo(M.stoneWall);

  // 2. Left Temple Pavilion
  st.box(6.4, 0.68, 4.6, { t: [-6.6, 0.34, -5.8], uvScale: [0.45, 0.45] });
  for (let i = 0; i < 4; i++) {
    st.box(4.8, 0.17, 0.44, { t: [-6.3, 0.085 + i * 0.17, -3.5 + (3 - i) * 0.36], uvScale: [0.5, 0.5] });
  }
  for (const [px, pz] of [[-8.9, -4.1], [-4.3, -4.1], [-8.9, -7.4], [-4.3, -7.4]]) {
    st.box(0.68, 0.38, 0.68, { t: [px, 0.85, pz], uvScale: [0.5, 0.5] });
    st.box(0.48, 3.6, 0.48, { t: [px, 2.75, pz], uvScale: [0.45, 0.45] });
    st.box(0.66, 0.24, 0.66, { t: [px, 4.48, pz], uvScale: [0.5, 0.5] });
  }
  addPagodaRoof(-6.6, 4.58, -5.75, 6.8, 4.9);
  addStatue(-9.1, 0.68, -3.7);
  addStatue(-4.0, 0.68, -3.7);

  // 3. Center Parapet Wall & Pillars
  st.box(7.4, 1.18, 0.76, { t: [0, 0.59, -5.3], uvScale: [0.4, 0.4] });
  st.box(7.6, 0.18, 0.90, { t: [0, 1.24, -5.3], uvScale: [0.4, 0.4] });
  for (const px of [-2.0, 2.0]) {
    st.box(0.68, 2.0, 0.82, { t: [px, 1.0, -5.3], uvScale: [0.45, 0.45] });
    st.box(0.80, 0.18, 0.92, { t: [px, 2.06, -5.3], uvScale: [0.45, 0.45] });
  }
  st.box(26, 4.4, 0.95, { t: [0, 2.2, -9.8], uvScale: [0.35, 0.35] });

  // 4. Right Temple Gatehouse with Arched Stone Doorway
  st.box(7.0, 0.68, 4.8, { t: [6.8, 0.34, -5.8], uvScale: [0.45, 0.45] });
  for (let i = 0; i < 4; i++) {
    st.box(5.0, 0.17, 0.44, { t: [6.8, 0.085 + i * 0.17, -3.5 + (3 - i) * 0.36], uvScale: [0.5, 0.5] });
  }
  st.box(2.1, 3.9, 3.9, { t: [4.55, 2.6, -5.8], uvScale: [0.42, 0.42] });
  st.box(2.1, 3.9, 3.9, { t: [9.05, 2.6, -5.8], uvScale: [0.42, 0.42] });
  st.box(2.6, 1.12, 3.9, { t: [6.8, 4.02, -5.8], uvScale: [0.42, 0.42] });
  // Carved keystone voussoirs forming the stone arch
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    st.box(0.42, 0.36, 0.58, {
      t: [6.8 + Math.cos(a) * 1.18, 2.66 + Math.sin(a) * 1.08, -3.92],
      r: [0, 0, a - Math.PI / 2],
      uvScale: [0.5, 0.5],
    });
  }
  getGeo(M.mountain).box(2.6, 3.5, 0.4, { t: [6.8, 2.4, -7.8] });
  addPagodaRoof(6.8, 4.58, -5.8, 7.4, 5.1);
  addStatue(4.0, 0.68, -3.7);
  addStatue(9.4, 0.68, -3.7);

  // 5. Five Courtyard Fire Braziers
  addBrazier(-5.6, 0, -2.9, false);
  addBrazier(0.0, 0, -3.9, false);
  addBrazier(4.7, 0.68, -3.3, true);
  addBrazier(8.5, 0.68, -3.3, true);
  addBrazier(6.8, 0.68, -6.5, false);

  // 6. Distant Mountain Ridge, 3-Tier Pagoda Silhouette & Stormy Dead Trees
  const mt = getGeo(M.mountain);
  mt.taperBox(20, 8, 7.5, 6, 3, { t: [-8.5, 3.4, -16] });
  mt.taperBox(18, 6, 8.5, 6, 3, { t: [8.5, 3.8, -17] });
  mt.taperBox(13, 7, 5.8, 5, 3, { t: [0, 2.9, -14.5] });
  mt.box(5.2, 2.5, 4.0, { t: [0, 6.4, -14.2] });
  mt.taperBox(6.8, 4.0, 1.05, 5.4, 3.4, { t: [0, 7.9, -14.2] });
  mt.box(3.5, 1.9, 2.8, { t: [0, 9.1, -14.2] });
  mt.taperBox(5.0, 2.4, 0.95, 4.2, 2.2, { t: [0, 10.3, -14.2] });
  mt.taperBox(2.8, 0.25, 1.15, 2.4, 0.25, { t: [0, 11.2, -14.2] });
  addDeadTree(2.8, 2.8, -8.8);
  addDeadTree(-3.4, 2.5, -9.2);

  // 7. Foreground Weathered Boulders, Water Urn & Hanging Moss/Vines
  st.sphere(0.68, 0.45, 0.56, 10, 8, { t: [-8.4, 0.24, -2.4] });
  st.sphere(0.46, 0.32, 0.42, 10, 8, { t: [-7.6, 0.16, -2.1] });
  st.lathe([
    [0.28, 0.0], [0.47, 0.28], [0.50, 0.56], [0.35, 0.78], [0.42, 0.88],
  ], 16, { t: [8.8, 0, -2.1] });

  const ms = getGeo(M.moss);
  for (const [mx, my, mz, sx, sy, sz] of [
    [-6.2, 4.82, -3.5, 0.9, 0.24, 0.45],
    [-4.6, 4.25, -3.5, 0.22, 0.95, 0.20], // hanging vine left pavilion
    [5.8, 4.82, -3.4, 1.0, 0.24, 0.45],
    [4.4, 4.15, -3.5, 0.22, 1.05, 0.20],  // hanging vine right gatehouse
    [-1.4, 1.32, -5.0, 0.8, 0.18, 0.38],
    [1.6, 1.32, -5.0, 0.7, 0.18, 0.38],
    [-8.2, 0.44, -2.3, 0.45, 0.16, 0.36],
  ]) {
    ms.sphere(sx, sy, sz, 10, 8, { t: [mx, my, mz] });
  }

  const primitives = [];
  for (const [mat, geo] of buckets.entries()) primitives.push({ geo, material: mat });
  const arenaMesh = doc.addMesh('TempleCourtyard', primitives);
  const root = doc.addNode({ name: 'ArenaRoot', mesh: arenaMesh });
  return doc.toGlbBuffer([root]);
}

// ---------- Build & Verify ----------
const files = [
  ['kaizan.glb', buildFighterGlb(false)],
  ['shura.glb', buildFighterGlb(true)],
  ['arena.glb', buildArenaGlb()],
];
for (const [name, buf] of files) {
  const out = path.join(OUT_DIR, name);
  fs.writeFileSync(out, buf);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  console.log(
    `Built ${name}: ${(buf.length / 1024).toFixed(1)} KB | meshes=${json.meshes.length} materials=${json.materials.length} textures=${json.textures?.length || 0} animations=${json.animations?.length || 0}`
  );
}
