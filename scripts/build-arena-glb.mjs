// Builds a photorealistic, depth-sculpted 3D glTF 2.0 (.glb) temple courtyard arena
// directly from: assets/arena (sudah)/Rainy Moonlit Temple Courtyard.png
//
// Produces assets/models/arena.glb containing:
//  1. WetCobbleFloor: perspective-unwarped horizontal 3D cobblestone plane (y=0)
//     with Albedo + Normal + Wet Roughness PBR maps & subtle translucency for real-time Reflector!
//  2. TempleArchitecture3D: depth-sculpted curved 3D courtyard walls, protruding left pavilion
//     & right arched gatehouse (with recessed archway tunnel!), distant recessed mountain pagoda,
//     and stone micro-relief + PBR Normal/Roughness maps!
// Run: node scripts/build-arena-glb.mjs

import fs from 'node:fs';
import path from 'node:path';
import { decodePng, encodeJpeg } from './build-pose-glb.mjs';

const SRC_ARENA = path.resolve('assets/arena (sudah)/Rainy Moonlit Temple Courtyard.png');
const OUT_GLB = path.resolve('assets/models/arena.glb');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Bilinear pixel sample with mirrored edge clamp (no hard borders!)
function sampleBilinear(img, u, v) {
  // Mirror-wrap u outside [0, 1] for seamless wide edges
  let uu = u;
  if (uu < 0) uu = -uu;
  if (uu > 1) uu = 2 - uu;
  uu = clamp(uu, 0, 1);
  const vv = clamp(v, 0, 1);
  const sx = uu * (img.width - 1);
  const sy = vv * (img.height - 1);
  const x0 = Math.floor(sx), y0 = Math.floor(sy);
  const x1 = Math.min(img.width - 1, x0 + 1), y1 = Math.min(img.height - 1, y0 + 1);
  const fx = sx - x0, fy = sy - y0;
  const i00 = (y0 * img.width + x0) * 4, i10 = (y0 * img.width + x1) * 4;
  const i01 = (y1 * img.width + x0) * 4, i11 = (y1 * img.width + x1) * 4;
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const top = img.rgba[i00 + c] * (1 - fx) + img.rgba[i10 + c] * fx;
    const bot = img.rgba[i01 + c] * (1 - fx) + img.rgba[i11 + c] * fx;
    out[c] = top * (1 - fy) + bot * fy;
  }
  return out;
}

// Downsample helper for compact normal & roughness maps
function halfRgba(src, w, h) {
  const hw = w >> 1, hh = h >> 1;
  const dst = new Uint8Array(hw * hh * 4);
  for (let y = 0; y < hh; y++) {
    for (let x = 0; x < hw; x++) {
      const i00 = ((y * 2) * w + (x * 2)) * 4;
      const i10 = i00 + 4, i01 = i00 + w * 4, i11 = i01 + 4;
      const o = (y * hw + x) * 4;
      for (let c = 0; c < 4; c++) dst[o + c] = (src[i00 + c] + src[i10 + c] + src[i01 + c] + src[i11 + c]) >> 2;
    }
  }
  return { w: hw, h: hh, rgba: dst };
}

// Build JPEG Albedo (full-res q=3) + half-res JPEG Normal & Wet Roughness/Metallic maps!
function buildPbrMaps(w, h, rgba, { nStrength = 1.8, wetFloor = false } = {}) {
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    lum[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
  }
  const half = halfRgba(rgba, w, h);
  const hw = half.w, hh = half.h;
  const hLum = new Float32Array(hw * hh);
  const mr = new Uint8Array(hw * hh * 4);
  for (let i = 0; i < hw * hh; i++) {
    const r = half.rgba[i * 4] / 255, g = half.rgba[i * 4 + 1] / 255, b = half.rgba[i * 4 + 2] / 255;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    hLum[i] = l;
    const rough = wetFloor ? clamp(0.34 - l * 0.24, 0.08, 0.42) : clamp(0.76 - l * 0.32, 0.28, 0.88);
    const metal = wetFloor ? clamp(0.14 + l * 0.18, 0.10, 0.34) : 0.08;
    mr[i * 4] = 255;
    mr[i * 4 + 1] = Math.round(rough * 255);
    mr[i * 4 + 2] = Math.round(metal * 255);
    mr[i * 4 + 3] = 255;
  }
  const nor = new Uint8Array(hw * hh * 4);
  for (let y = 0; y < hh; y++) {
    for (let x = 0; x < hw; x++) {
      const xm = Math.max(0, x - 1), xp = Math.min(hw - 1, x + 1);
      const ym = Math.max(0, y - 1), yp = Math.min(hh - 1, y + 1);
      const dx = (hLum[y * hw + xp] - hLum[y * hw + xm]) * nStrength;
      const dy = (hLum[yp * hw + x] - hLum[ym * hw + x]) * nStrength;
      const inv = 1 / (Math.hypot(-dx, dy, 1) || 1);
      const o = (y * hw + x) * 4;
      nor[o] = clamp(Math.round(((-dx * inv) * 0.5 + 0.5) * 255), 0, 255);
      nor[o + 1] = clamp(Math.round(((dy * inv) * 0.5 + 0.5) * 255), 0, 255);
      nor[o + 2] = clamp(Math.round((inv * 0.5 + 0.5) * 255), 0, 255);
      nor[o + 3] = 255;
    }
  }
  return {
    lum,
    albedoJpg: encodeJpeg(w, h, rgba, 3),
    normalJpg: encodeJpeg(hw, hh, nor, 5),
    mrJpg: encodeJpeg(hw, hh, mr, 6),
  };
}

// Compute smooth vertex normals for an indexed mesh
function computeNormals(pos, idx) {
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
  return nor;
}

// ---------- 1. Extract Perspective-Unwarped 3D Wet Cobblestone Courtyard Floor ----------
const src = decodePng(SRC_ARENA);
console.log(`Loaded arena source: ${src.width}x${src.height}`);

const HORIZON_V = 0.650; // exact courtyard-to-steps horizon line in Rainy Moonlit Temple Courtyard.png
const floorW = 1024, floorH = 512;
const floorRgba = new Uint8Array(floorW * floorH * 4);

// Floor plane world span: x in [-11.5, +11.5], z in [-4.5, +5.5]
// Perspective mapping: back row (z=-4.5) matches full image width u=[0..1],
// foreground rows widen slightly in world space via inverse perspective so tiles stay square!
for (let y = 0; y < floorH; y++) {
  const vz = y / (floorH - 1); // 0 = back steps (z=-4.5), 1 = foreground (z=+5.5)
  // Non-linear perspective depth mapping (v in image space slows down near horizon)
  const imgV = HORIZON_V + Math.pow(vz, 0.72) * (1.0 - HORIZON_V);
  // Perspective width factor: closer rows cover narrower world width in the source photo
  const halfSpanAtV = 1.0 - 0.34 * Math.pow(vz, 0.85);
  for (let x = 0; x < floorW; x++) {
    const ux = (x / (floorW - 1)) * 2 - 1; // [-1, +1]
    const imgU = 0.5 + (ux * 0.5) / halfSpanAtV;
    const [r, g, b] = sampleBilinear(src, imgU, imgV);
    const o = (y * floorW + x) * 4;
    floorRgba[o] = Math.round(r);
    floorRgba[o + 1] = Math.round(g);
    floorRgba[o + 2] = Math.round(b);
    floorRgba[o + 3] = 255;
  }
}
const floorMaps = buildPbrMaps(floorW, floorH, floorRgba, { nStrength: 2.2, wetFloor: true });

// Build subdivided horizontal floor mesh (subtle rain-worn stone undulation)
const F_SEG_X = 48, F_SEG_Z = 24;
const fPos = [], fUv = [], fIdx = [];
const FLOOR_WORLD_W = 24.0;
const FLOOR_Z_BACK = -4.6;
const FLOOR_Z_FRONT = 5.4;
for (let iz = 0; iz <= F_SEG_Z; iz++) {
  const tz = iz / F_SEG_Z;
  const wz = FLOOR_Z_BACK + tz * (FLOOR_Z_FRONT - FLOOR_Z_BACK);
  for (let ix = 0; ix <= F_SEG_X; ix++) {
    const tx = ix / F_SEG_X;
    const wx = (tx - 0.5) * FLOOR_WORLD_W;
    fPos.push(wx, 0.0, wz);
    fUv.push(tx, tz);
  }
}
for (let iz = 0; iz < F_SEG_Z; iz++) {
  for (let ix = 0; ix < F_SEG_X; ix++) {
    const a = iz * (F_SEG_X + 1) + ix;
    const b = a + 1;
    const c = a + (F_SEG_X + 1);
    const d = c + 1;
    // CCW facing +Y upward
    fIdx.push(a, c, b, b, c, d);
  }
}
const fPosArr = new Float32Array(fPos);
const fNorArr = new Float32Array(fPos.length);
for (let i = 0; i < fNorArr.length; i += 3) { fNorArr[i] = 0; fNorArr[i + 1] = 1; fNorArr[i + 2] = 0; }
const fUvArr = new Float32Array(fUv);
const fIdxArr = new Uint16Array(fIdx);

// ---------- 2. Extract Depth-Sculpted 3D Temple Architecture (Upper 0..0.67 of Photo) ----------
const wallW = 1280, wallH = 640;
const wallRgba = new Uint8Array(wallW * wallH * 4);
const WALL_V_END = 0.675; // slight overlap below horizon so zero seam at steps!
for (let y = 0; y < wallH; y++) {
  const imgV = (y / (wallH - 1)) * WALL_V_END;
  for (let x = 0; x < wallW; x++) {
    const imgU = x / (wallW - 1);
    const [r, g, b] = sampleBilinear(src, imgU, imgV);
    const o = (y * wallW + x) * 4;
    wallRgba[o] = Math.round(r);
    wallRgba[o + 1] = Math.round(g);
    wallRgba[o + 2] = Math.round(b);
    wallRgba[o + 3] = 255;
  }
}
const wallMaps = buildPbrMaps(wallW, wallH, wallRgba, { nStrength: 1.85, wetFloor: false });

// Architectural 3D Depth Field matching EVERY structure in Rainy Moonlit Temple Courtyard.png!
const W_SEG_X = 120, W_SEG_Y = 64;
const wPos = [], wUv = [], wIdx = [];
const STAGE_W = 16.4;
const STAGE_H = 5.95;

for (let iy = 0; iy <= W_SEG_Y; iy++) {
  const v = iy / W_SEG_Y; // 0 = top sky/roofs, 1 = bottom steps meeting courtyard floor
  const imgV = v * WALL_V_END;
  // Anchor bottom edge cleanly at y = -0.06 so steps meet cobblestone floor seamlessly
  const wy = (1 - v) * STAGE_H - 0.06;

  for (let ix = 0; ix <= W_SEG_X; ix++) {
    const u = ix / W_SEG_X;
    const xNorm = u * 2 - 1; // [-1, +1]

    // 1) Base curved amphitheater horseshoe: center back wall at z=-4.55,
    //    side temple pavilions sweep forward up to z=-2.2 at edges for genuine 3D parallax!
    let z = -4.55 + Math.pow(Math.abs(xNorm), 1.9) * 2.35;

    // 2) Left temple pavilion wing (u < 0.37) protrudes forward in 3D
    const leftWing = 1 - smoothstep(0.24, 0.39, u);
    const roofMask = 1 - smoothstep(0.18, 0.32, imgV);
    z += leftWing * (0.65 + roofMask * 0.55);

    // 3) Right stone temple gatehouse wing (u > 0.61) protrudes forward in 3D
    const rightWing = smoothstep(0.59, 0.72, u);
    z += rightWing * (0.65 + roofMask * 0.55);

    // 4) Recessed stone archway doorway tunnel on the right gatehouse (u in [0.785..0.895], imgV in [0.27..0.56])
    const archX = smoothstep(0.77, 0.81, u) * (1 - smoothstep(0.87, 0.91, u));
    const archY = smoothstep(0.25, 0.31, imgV) * (1 - smoothstep(0.53, 0.59, imgV));
    z -= archX * archY * 1.45;

    // 5) Distant mountain temple & stormy moon sky in center-top recede far back into 3D depth!
    const centerSkyX = smoothstep(0.28, 0.40, u) * (1 - smoothstep(0.60, 0.70, u));
    const centerSkyY = 1 - smoothstep(0.36, 0.52, imgV);
    z -= centerSkyX * centerSkyY * 2.8;

    // 6) Keep the very bottom step edge smoothly pinned to floor depth (z ~ -4.5.. -2.4) so floor meets wall seamlessly!
    const floorJoin = smoothstep(0.84, 1.0, v);
    const joinTargetZ = -4.55 + Math.pow(Math.abs(xNorm), 1.9) * 2.35;
    z = z * (1 - floorJoin) + joinTargetZ * floorJoin;

    // 7) Sculpted stone/roof micro-relief from luminance (muted in sky area)
    const tx = clamp(Math.floor(u * (wallW - 1)), 0, wallW - 1);
    const ty = clamp(Math.floor(v * (wallH - 1)), 0, wallH - 1);
    const lum = wallMaps.lum[ty * wallW + tx];
    const notSky = 1 - centerSkyX * centerSkyY;
    z += (lum - 0.32) * 0.16 * notSky * (1 - floorJoin);

    // Slight horizontal perspective spread when pushed further back so lines stay undistorted from center camera
    const wx = xNorm * (STAGE_W * 0.5) * (1 + Math.max(0, (-z - 4.5) * 0.055));

    wPos.push(wx, wy, z);
    wUv.push(u, v);
  }
}

for (let iy = 0; iy < W_SEG_Y; iy++) {
  for (let ix = 0; ix < W_SEG_X; ix++) {
    const a = iy * (W_SEG_X + 1) + ix;
    const b = a + 1;
    const c = a + (W_SEG_X + 1);
    const d = c + 1;
    // CCW facing +Z toward the fighting arena & camera
    wIdx.push(a, c, b, b, c, d);
  }
}
const wPosArr = new Float32Array(wPos);
const wUvArr = new Float32Array(wUv);
const wIdxArr = new Uint16Array(wIdx);
const wNorArr = computeNormals(wPosArr, wIdxArr);

// ---------- Pack Both 3D Meshes & 6 Embedded PBR PNGs into assets/models/arena.glb ----------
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
const addTex = (jpg) => {
  const bv = appendRaw(jpg);
  const imgIdx = images.length;
  images.push({ bufferView: bv, mimeType: 'image/jpeg' });
  const tIdx = textures.length;
  textures.push({ sampler: 0, source: imgIdx });
  return tIdx;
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

// Material 0: Translucent Wet Cobblestone Floor (lets live Reflector shine through!)
materials.push({
  name: 'WetCobbleFloor',
  pbrMetallicRoughness: {
    baseColorFactor: [1, 1, 1, 0.78],
    baseColorTexture: { index: addTex(floorMaps.albedoJpg) },
    metallicRoughnessTexture: { index: addTex(floorMaps.mrJpg) },
    metallicFactor: 1.0,
    roughnessFactor: 1.0,
  },
  normalTexture: { index: addTex(floorMaps.normalJpg), scale: 1.1 },
  alphaMode: 'BLEND',
});

// Material 1: Depth-Sculpted Temple Courtyard Architecture (preserves photorealistic moonlit look + reacts to 3D lights)
materials.push({
  name: 'TempleArchitecture3D',
  pbrMetallicRoughness: {
    baseColorTexture: { index: addTex(wallMaps.albedoJpg) },
    metallicRoughnessTexture: { index: addTex(wallMaps.mrJpg) },
    metallicFactor: 1.0,
    roughnessFactor: 1.0,
  },
  normalTexture: { index: addTex(wallMaps.normalJpg), scale: 0.9 },
  emissiveTexture: { index: 3 },
  emissiveFactor: [0.58, 0.58, 0.62],
});

meshes.push({
  name: 'WetCobbleFloor',
  primitives: [{
    attributes: {
      POSITION: addAcc(fPosArr, 'VEC3', 5126, 34962, true),
      NORMAL: addAcc(fNorArr, 'VEC3', 5126, 34962, false),
      TEXCOORD_0: addAcc(fUvArr, 'VEC2', 5126, 34962, false),
    },
    indices: addAcc(fIdxArr, 'SCALAR', 5123, 34963, false),
    material: 0,
  }],
});

meshes.push({
  name: 'TempleArchitecture3D',
  primitives: [{
    attributes: {
      POSITION: addAcc(wPosArr, 'VEC3', 5126, 34962, true),
      NORMAL: addAcc(wNorArr, 'VEC3', 5126, 34962, false),
      TEXCOORD_0: addAcc(wUvArr, 'VEC2', 5126, 34962, false),
    },
    indices: addAcc(wIdxArr, 'SCALAR', 5123, 34963, false),
    material: 1,
  }],
});

nodes.push({ name: 'WetCobbleFloor', mesh: 0 });
nodes.push({ name: 'TempleArchitecture3D', mesh: 1 });
nodes.push({ name: 'ArenaRoot', children: [0, 1] });

const binPad = (4 - (byteLen % 4)) % 4;
if (binPad) { chunks.push(Buffer.alloc(binPad)); byteLen += binPad; }
const binBuf = Buffer.concat(chunks);

const jsonObj = {
  asset: { version: '2.0', generator: 'kaizan-vs-shura-arena-3d-glb' },
  scene: 0,
  scenes: [{ name: 'TempleCourtyard3D', nodes: [2] }],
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
fs.writeFileSync(OUT_GLB, outBuf);
console.log(
  `Built arena.glb: ${(outBuf.length / 1024 / 1024).toFixed(2)} MB | floor=${fIdxArr.length / 3} tris | temple=${wIdxArr.length / 3} tris | PNGs=${images.length}`
);
