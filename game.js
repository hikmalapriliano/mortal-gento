import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ===== Constants & Scale Mapping =====
const W = 1600;
const SCALE = 1 / 145;
const toWorldX = (x) => (x - W / 2) * SCALE;
const toWorldY = (y) => y * SCALE;
const rnd = (a, b) => a + Math.random() * (b - a);

// ===== 4-Tier Difficulty Presets =====
const DIFFICULTIES = {
  easy: {
    label: 'MUDAH',
    desc: 'AI santai, jarang menangkis dan jarang mengeluarkan jurus. Cocok untuk latihan combo.',
    thinkMin: 26, thinkMax: 46, blockRate: 0.18, atkRate: 0.34,
    specialRate: 0.16, skyRate: 0.12, comboRate: 0.15, antiAir: 0.10, dmgMult: 0.80,
  },
  normal: {
    label: 'NORMAL',
    desc: 'AI seimbang. Shura memakai Tombak Petir dan sesekali Sambaran Langit.',
    thinkMin: 14, thinkMax: 28, blockRate: 0.44, atkRate: 0.54,
    specialRate: 0.34, skyRate: 0.35, comboRate: 0.42, antiAir: 0.30, dmgMult: 1.00,
  },
  hard: {
    label: 'SULIT',
    desc: 'AI agresif dengan tangkisan cepat, combo berantai, dan jebakan Sambaran Langit.',
    thinkMin: 8, thinkMax: 17, blockRate: 0.66, atkRate: 0.72,
    specialRate: 0.52, skyRate: 0.48, comboRate: 0.68, antiAir: 0.58, dmgMult: 1.06,
  },
  master: {
    label: 'MASTER',
    desc: 'Refleks kilat, anti-udara, punish presisi, dan tekanan petir tanpa henti.',
    thinkMin: 5, thinkMax: 11, blockRate: 0.82, atkRate: 0.86,
    specialRate: 0.68, skyRate: 0.55, comboRate: 0.85, antiAir: 0.80, dmgMult: 1.15,
  },
};
let difficultyKey = localStorage.getItem('kvs_diff');
if (!DIFFICULTIES[difficultyKey]) difficultyKey = 'normal';

// ===== DOM refs =====
const canvas = document.getElementById('stage');
const overlay = document.getElementById('overlay');
const loadStatus = document.getElementById('load-status');
const loadFill = document.getElementById('load-fill');
const loadError = document.getElementById('load-error');
const hpEl = [document.getElementById('hp-p1'), document.getElementById('hp-p2')];
const hpTrailEl = [document.getElementById('hp-trail-p1'), document.getElementById('hp-trail-p2')];
const hpNumEl = [document.getElementById('hp-num-p1'), document.getElementById('hp-num-p2')];
const portEl = [document.getElementById('port-p1'), document.getElementById('port-p2')];
const winsEl = [
  [...document.querySelectorAll('#wins-p1 .round-pip')],
  [...document.querySelectorAll('#wins-p2 .round-pip')],
];
const meterEl = [
  [...document.querySelectorAll('#meter-p1 .meter-seg > span')],
  [...document.querySelectorAll('#meter-p2 .meter-seg > span')],
];
const meterBoxEl = [document.getElementById('meter-box-p1'), document.getElementById('meter-box-p2')];
const meterHintEl = [document.getElementById('meter-hint-p1'), document.getElementById('meter-hint-p2')];
const clockEl = document.getElementById('clock');
const hudSubEl = document.getElementById('hud-sub');
const announceEl = document.getElementById('announce');
const calloutEl = [document.getElementById('callout-p1'), document.getElementById('callout-p2')];
const flashEl = document.getElementById('flash');
const camBtn = document.getElementById('cam-btn');
const sndBtn = document.getElementById('snd');
const backMenuBtn = document.getElementById('back-menu');
const comboBtn = document.getElementById('combo-btn');
const comboDrawer = document.getElementById('combo-drawer');
const comboCloseBtn = document.getElementById('combo-close');
const howEl = document.getElementById('how');
const helpBtn = document.getElementById('help');
const diffLabelEl = document.getElementById('diff-label');
const diffDescEl = document.getElementById('diff-desc');
const diffBtns = [...document.querySelectorAll('.diff-btn')];

// ===== WebGL Optimized Three.js Renderer, Post-Processing & Scene =====
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false, // EffectComposer manages final pass; saves fillrate on integrated GPUs
  powerPreference: 'high-performance',
  stencil: false,
});
const pixelRatio = Math.min(window.devicePixelRatio, 1.5);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060b14);
scene.fog = new THREE.FogExp2(0x09111f, 0.015);

const camera = new THREE.PerspectiveCamera(39, window.innerWidth / window.innerHeight, 0.1, 80);
camera.position.set(0, 1.52, 6.2);
const camPos = camera.position.clone();
const camTarget = new THREE.Vector3(0, 1.38, -0.5);
// Pre-allocated scratch vectors -> zero per-frame GC allocation!
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _tmpColor = new THREE.Color();

// Post-processing: crisp UnrealBloom tuned for fireballs, lightning, embers & impact rings
const composer = new EffectComposer(renderer);
composer.setPixelRatio(pixelRatio);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
  0.36, // strength
  0.50, // radius
  0.78  // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ===== Custom Rainy-Temple IBL Environment Map =====
function buildTempleEnvironment() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0.0, '#101d34');
  sky.addColorStop(0.32, '#1d3354');
  sky.addColorStop(0.50, '#111926');
  sky.addColorStop(0.68, '#1a120d');
  sky.addColorStop(1.0, '#07090f');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 256, 128);
  const moon = ctx.createRadialGradient(135, 26, 2, 135, 26, 38);
  moon.addColorStop(0, 'rgba(220,240,255,1)');
  moon.addColorStop(0.35, 'rgba(130,175,230,0.5)');
  moon.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = moon; ctx.fillRect(90, 0, 90, 68);
  for (const fx of [48, 128, 188, 222]) {
    const fg = ctx.createRadialGradient(fx, 70, 2, fx, 70, 28);
    fg.addColorStop(0, 'rgba(255,190,95,0.95)');
    fg.addColorStop(0.4, 'rgba(255,110,30,0.45)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg; ctx.fillRect(fx - 30, 40, 60, 60);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromEquirectangular(tex).texture;
  tex.dispose(); pmrem.dispose();
  return envTex;
}
scene.environment = buildTempleEnvironment();
scene.environmentIntensity = 1.2;

// ===== Real-Time Wet Courtyard Floor Reflector (WebGL-optimized 512x256 soft puddle mirror) =====
const wetReflector = new Reflector(new THREE.PlaneGeometry(24, 14), {
  clipBias: 0.003,
  textureWidth: 512,
  textureHeight: 256,
  color: 0x62738c,
});
wetReflector.rotation.x = -Math.PI / 2;
wetReflector.position.set(0, -0.008, -1.5);
scene.add(wetReflector);

// ===== Dramatic Cinema Lighting (tight 1024x1024 shadow frustum for sharp shadows + fast GPU) =====
scene.add(new THREE.HemisphereLight(0x6c94cc, 0x26180f, 0.72));

const moonLight = new THREE.DirectionalLight(0x9ac6ff, 1.75);
moonLight.position.set(-4.0, 11.5, 6.0);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
moonLight.shadow.camera.left = -6.8;
moonLight.shadow.camera.right = 6.8;
moonLight.shadow.camera.top = 5.5;
moonLight.shadow.camera.bottom = -2.5;
moonLight.shadow.camera.near = 2;
moonLight.shadow.camera.far = 24;
moonLight.shadow.bias = -0.0005;
scene.add(moonLight);

const warmKey = new THREE.DirectionalLight(0xffb878, 1.12);
warmKey.position.set(2.5, 3.8, 7.5);
scene.add(warmKey);

const coolFill = new THREE.DirectionalLight(0x8ec0ff, 0.72);
coolFill.position.set(-4.5, 3.2, 6.5);
scene.add(coolFill);

const thunderLight = new THREE.DirectionalLight(0xd2e8ff, 0);
thunderLight.position.set(5, 14, 1);
scene.add(thunderLight);

const backRim = new THREE.DirectionalLight(0x78b0ff, 1.2);
backRim.position.set(0.5, 4.8, -8.5);
scene.add(backRim);

// Soft glow texture helper
function makeGlowTexture(inner = '#ffffff', mid = 'rgba(255,255,255,0.45)') {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner); g.addColorStop(0.35, mid); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const glowTex = makeGlowTexture();
const mistTex = makeGlowTexture('rgba(165,195,225,0.20)', 'rgba(130,160,195,0.07)');

// ===== Procedural GLSL Fire Shader (Braziers & Kaizan's Inferno Pillar!) =====
const fireUniforms = { uTime: { value: 0 }, uOpacity: { value: 1.0 } };
const fireMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: fireUniforms,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform float uTime; uniform float uOpacity; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){
      vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
    }
    float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<3;i++){ v+=a*noise(p); p*=2.1; a*=0.5; } return v; }
    void main(){
      vec2 uv = vUv; float cx = (uv.x - 0.5) * 2.0;
      float n = fbm(vec2(uv.x * 3.8, uv.y * 3.2 - uTime * 3.8));
      float sway = (n - 0.5) * 0.5 * uv.y;
      float width = mix(0.82, 0.06, pow(uv.y, 0.85));
      float shape = 1.0 - smoothstep(width * 0.35, width, abs(cx + sway));
      float vert = smoothstep(0.0, 0.16, uv.y) * (1.0 - smoothstep(0.32, 0.98, uv.y + (n - 0.5) * 0.42));
      float alpha = clamp(shape * vert * (0.75 + n * 0.7), 0.0, 1.0) * uOpacity;
      vec3 col = mix(vec3(1.15, 0.24, 0.02), vec3(1.35, 0.72, 0.15), clamp(alpha * 1.15, 0.0, 1.0));
      col = mix(col, vec3(1.6, 1.4, 0.95), smoothstep(0.55, 0.92, alpha * (1.0 - uv.y * 0.6)));
      gl_FragColor = vec4(col * alpha, alpha);
    }
  `,
});

// 4 exact painted temple braziers (computed from arena.glb 3D surface) + inner arch glow light
const BRAZIERS = [
  [-6.13, 0.95, -2.37, 0.85, true],  // Left pavilion brazier
  [-0.18, 1.06, -4.37, 0.72, true],  // Center parapet brazier
  [3.87, 2.01, -3.16, 0.44, true],   // Right gate left torch
  [6.59, 2.14, -2.32, 0.46, true],   // Right gate right torch
  [6.23, 1.57, -3.55, 0.50, false],  // Inner archway warm light only (no floating cone)
];
const brazierLights = [];
const firePlaneGeo = new THREE.PlaneGeometry(0.68, 0.96);
for (const [bx, by, bz, scale, withFlame] of BRAZIERS) {
  const pt = new THREE.PointLight(0xff7d24, 5.6 * scale, 11.5, 1.6);
  pt.position.set(bx, by + 0.35, bz + 0.35);
  scene.add(pt);
  brazierLights.push({ light: pt, base: 5.6 * scale, phase: bx * 1.7 + bz });
  if (withFlame) {
    for (let k = 0; k < 2; k++) {
      const m = new THREE.Mesh(firePlaneGeo, fireMat);
      m.position.set(bx, by + 0.28 * scale, bz + 0.06);
      m.scale.setScalar(scale);
      m.rotation.y = (k * Math.PI) / 2;
      scene.add(m);
    }
  }
}

// ===== Drifting Mist & Raindrop Puddle Ripples =====
const mistSprites = [];
for (let i = 0; i < 10; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0.38, depthWrite: false }));
  const bx = rnd(-8.5, 8.5);
  sp.position.set(bx, rnd(0.42, 1.05), rnd(-4.2, -2.2));
  sp.scale.set(rnd(3.8, 6.0), rnd(1.3, 2.0), 1);
  scene.add(sp);
  mistSprites.push({ sp, bx, speed: rnd(0.14, 0.32), phase: rnd(0, 6.28) });
}

const rippleGeo = new THREE.RingGeometry(0.04, 0.068, 16);
const ripples = [];
for (let i = 0; i < 18; i++) {
  const m = new THREE.Mesh(rippleGeo, new THREE.MeshBasicMaterial({
    color: 0xaad0ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
  }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(rnd(-7.0, 7.0), 0.014, rnd(-2.8, 2.2));
  scene.add(m);
  ripples.push({ mesh: m, t: rnd(0, 1) });
}

// ===== GPU-Animated Tapered 3D Slanted Night Rain (Soft gradient tips, zero wire harshness!) =====
const RAIN_COUNT = 680;
const rSeed = new Float32Array(RAIN_COUNT * 2 * 3);
const rInfo = new Float32Array(RAIN_COUNT * 2 * 2); // speed, isTip (0=tail, 1=head)
for (let i = 0; i < RAIN_COUNT; i++) {
  const x = rnd(-11, 11), y = rnd(0, 10.5), z = rnd(-6.5, 5.2), sp = rnd(13.0, 19.0);
  const o3 = i * 6, o2 = i * 4;
  rSeed[o3] = x; rSeed[o3 + 1] = y; rSeed[o3 + 2] = z;
  rSeed[o3 + 3] = x; rSeed[o3 + 4] = y; rSeed[o3 + 5] = z;
  rInfo[o2] = sp; rInfo[o2 + 1] = 0;
  rInfo[o2 + 2] = sp; rInfo[o2 + 3] = 1;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rSeed, 3));
rainGeo.setAttribute('aInfo', new THREE.BufferAttribute(rInfo, 2));
const rainUniforms = { uTime: { value: 0 }, uThunder: { value: 0 } };
scene.add(new THREE.LineSegments(rainGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: rainUniforms,
  vertexShader: `
    attribute vec2 aInfo;
    uniform float uTime;
    varying float vTip;
    void main() {
      vTip = aInfo.y;
      float y = mod(position.y - uTime * aInfo.x, 10.8);
      float x = mod(position.x - uTime * aInfo.x * 0.17 + 11.0, 22.0) - 11.0;
      vec3 p = vec3(x - aInfo.y * 0.10, y - aInfo.y * 0.56, position.z);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uThunder;
    varying float vTip;
    void main() {
      float alpha = mix(0.02, 0.28 + uThunder * 0.28, vTip * vTip);
      vec3 col = mix(vec3(0.55, 0.72, 0.94), vec3(0.92, 0.96, 1.0), uThunder * 0.65);
      gl_FragColor = vec4(col, alpha);
    }
  `,
})));

// ===== Upgraded GPU Vertex-Shader Particle System (Vivid Swirling Embers, Hot Sparks & Splashes) =====
const MAX_PARTICLES = 2400;
const pStart = new Float32Array(MAX_PARTICLES * 3);
const pVel = new Float32Array(MAX_PARTICLES * 3);
const pCol = new Float32Array(MAX_PARTICLES * 3);
const pMeta = new Float32Array(MAX_PARTICLES * 4); // spawnTime, life, size, grav
for (let i = 0; i < MAX_PARTICLES; i++) pMeta[i * 4] = -999;
let pCursor = 0, pDirty = false;

const pGeo = new THREE.BufferGeometry();
const aStart = new THREE.BufferAttribute(pStart, 3);
const aVel = new THREE.BufferAttribute(pVel, 3);
const aCol = new THREE.BufferAttribute(pCol, 3);
const aMeta = new THREE.BufferAttribute(pMeta, 4);
aStart.setUsage(THREE.DynamicDrawUsage);
aVel.setUsage(THREE.DynamicDrawUsage);
aCol.setUsage(THREE.DynamicDrawUsage);
aMeta.setUsage(THREE.DynamicDrawUsage);
pGeo.setAttribute('position', aStart);
pGeo.setAttribute('aVel', aVel);
pGeo.setAttribute('aCol', aCol);
pGeo.setAttribute('aMeta', aMeta);

const particleUniforms = { uTime: { value: 0 }, uScale: { value: 390 * pixelRatio } };
const gpuParticles = new THREE.Points(pGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: particleUniforms,
  vertexShader: `
    attribute vec3 aVel;
    attribute vec3 aCol;
    attribute vec4 aMeta;
    uniform float uTime;
    uniform float uScale;
    varying vec3 vCol;
    varying float vAlpha;
    void main() {
      float age = uTime - aMeta.x;
      float life = aMeta.y;
      if (age < 0.0 || age > life) {
        vAlpha = 0.0;
        gl_PointSize = 0.0;
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
      }
      float k = age / life;
      // Floating embers (grav < 0) weave organically in the night breeze!
      float sway = aMeta.w < 0.0 ? sin(uTime * 3.1 + aMeta.x * 23.0 + position.x * 4.0) * 0.34 * age : 0.0;
      vec3 p = position + aVel * age + vec3(sway, -2.1 * aMeta.w * age * age, sway * 0.4);
      p.y = max(0.02, p.y);
      float fadeIn = smoothstep(0.0, 0.08, k);
      vAlpha = fadeIn * (1.0 - k) * (1.0 - k * 0.25);
      vCol = aCol;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = clamp(aMeta.z * (0.45 + vAlpha * 0.65) * (uScale / max(1.0, -mv.z)), 1.5, 48.0);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: `
    varying vec3 vCol;
    varying float vAlpha;
    void main() {
      if (vAlpha <= 0.01) discard;
      float d = length(gl_PointCoord - 0.5) * 2.0;
      if (d > 1.0) discard;
      float halo = pow(1.0 - d, 1.85);
      float hotCore = smoothstep(0.52, 1.0, 1.0 - d);
      vec3 col = mix(vCol, vec3(1.55, 1.48, 1.35), hotCore * 0.72);
      gl_FragColor = vec4(col * vAlpha * halo * 1.4, 1.0);
    }
  `,
}));
gpuParticles.frustumCulled = false;
scene.add(gpuParticles);

let simTimeSec = 0;
function spawnParticleRaw(x, y, z, vx, vy, vz, r, g, b, life, size, grav) {
  const idx = pCursor;
  pCursor = (pCursor + 1) % MAX_PARTICLES;
  const i3 = idx * 3, i4 = idx * 4;
  pStart[i3] = x; pStart[i3 + 1] = y; pStart[i3 + 2] = z;
  pVel[i3] = vx; pVel[i3 + 1] = vy; pVel[i3 + 2] = vz;
  pCol[i3] = r; pCol[i3 + 1] = g; pCol[i3 + 2] = b;
  pMeta[i4] = simTimeSec; pMeta[i4 + 1] = life; pMeta[i4 + 2] = size; pMeta[i4 + 3] = grav;
  pDirty = true;
}

function spawnEmber3D(x, y, z, scale = 1) {
  const hot = Math.random();
  spawnParticleRaw(
    x + rnd(-0.24, 0.24) * scale,
    y + rnd(0.05, 0.35) * scale,
    z + rnd(-0.18, 0.18) * scale,
    rnd(-0.35, 0.35),
    rnd(0.95, 2.25),
    rnd(-0.22, 0.35),
    1.55,
    0.45 + hot * 0.65,
    0.08 + hot * 0.18,
    rnd(1.1, 2.4),
    rnd(0.18, 0.38) * scale,
    -0.12 // gentle buoyant upward lift + breeze sway
  );
}

function spawnBurst3D(x, y, z, hex, count, speed, gravScale = 1, size = 0.30, lifeMin = 0.28, lifeMax = 0.72) {
  _tmpColor.set(hex);
  const cr = _tmpColor.r * 1.5, cg = _tmpColor.g * 1.5, cb = _tmpColor.b * 1.5;
  for (let i = 0; i < count; i++) {
    const th = rnd(0, Math.PI * 2), ph = rnd(-0.55, 1.15), sp = rnd(0.28, 1.0) * speed;
    spawnParticleRaw(
      x + rnd(-0.08, 0.08), y + rnd(-0.08, 0.08), z + rnd(-0.08, 0.08),
      Math.cos(th) * Math.cos(ph) * sp,
      Math.sin(ph) * sp + 0.9 * Math.max(0, gravScale),
      Math.sin(th) * Math.cos(ph) * sp,
      cr, cg, cb,
      rnd(lifeMin, lifeMax),
      size * rnd(0.75, 1.4),
      gravScale
    );
  }
}

function flushParticles() {
  if (!pDirty) return;
  aStart.needsUpdate = true;
  aVel.needsUpdate = true;
  aCol.needsUpdate = true;
  aMeta.needsUpdate = true;
  pDirty = false;
}

// ===== Pre-Allocated Interactive 3D Combat VFX =====
// 1) Impact Shockwave Rings (dual pool for clashes & heavy hits)
const shockRings = [0, 1].map(() => {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.34, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffa040, side: THREE.DoubleSide, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  scene.add(m);
  return { mesh: m, t: 0, maxScale: 6.2 };
});
let shockCursor = 0;
function triggerShockwave(x, y, z, color, maxScale = 6.0) {
  const s = shockRings[shockCursor];
  shockCursor = (shockCursor + 1) % shockRings.length;
  s.mesh.position.set(x, y, z);
  s.mesh.material.color.set(color);
  s.mesh.scale.setScalar(0.4);
  s.maxScale = maxScale;
  s.t = 1.0;
}

// 2) 3D Melee Elemental Slash Arcs (Punch & Kick energy ribbons!)
const slashArcs = [0, 1].map(() => {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.92, 20, 1, -0.95, 1.9),
    new THREE.MeshBasicMaterial({
      color: 0xff7a22, side: THREE.DoubleSide, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  scene.add(m);
  return { mesh: m, t: 0, spin: 0 };
});
function triggerSlashArc(isP1, x, y, face, isKick) {
  const s = slashArcs[isP1 ? 0 : 1];
  s.mesh.position.set(x + face * (isKick ? 0.58 : 0.48), y + (isKick ? 1.28 : 1.18), 0.16);
  s.mesh.material.color.set(isP1 ? (isKick ? 0xff9b38 : 0xff6820) : (isKick ? 0x8be4ff : 0x3eb8ff));
  s.mesh.scale.set(face * (isKick ? 1.15 : 0.85), isKick ? 1.15 : 0.78, 1);
  s.mesh.rotation.set(0, 0, isKick ? 0.55 * face : -0.2 * face);
  s.spin = (isKick ? -4.5 : 3.2) * face;
  s.t = 1.0;
}

// 3) 3D Guard Shield Flash (pops when blocking attacks or projectiles!)
const guardShield = new THREE.Mesh(
  new THREE.RingGeometry(0.32, 0.62, 6), // hexagonal martial energy barrier!
  new THREE.MeshBasicMaterial({
    color: 0x9ce2ff, side: THREE.DoubleSide, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  })
);
scene.add(guardShield);
let guardT = 0;
function triggerGuardShield(x, y, face) {
  guardShield.position.set(x + face * 0.42, y + 1.15, 0.18);
  guardShield.rotation.y = face > 0 ? 0.35 : -0.35;
  guardShield.scale.setScalar(0.8);
  guardT = 1.0;
}

// 4) Dynamic Jagged 3D Lightning Bolt Generator (for Shura's Sambaran Langit & Badai Biru!)
const BOLT_SEGS = 14;
function createLightningBoltMesh(color = 0x8ce4ff) {
  const arr = new Float32Array(BOLT_SEGS * 2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
    color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  }));
  line.frustumCulled = false;
  scene.add(line);
  return { line, arr, geo, t: 0 };
}
const skyBolts = [createLightningBoltMesh(0xdaf6ff), createLightningBoltMesh(0x4ebeff), createLightningBoltMesh(0x88e0ff)];
function fireLightningBolt(boltObj, x0, y0, z0, x1, y1, z1, jitter = 0.38) {
  let px = x0, py = y0, pz = z0;
  for (let i = 0; i < BOLT_SEGS; i++) {
    const k = (i + 1) / BOLT_SEGS;
    const isEnd = i === BOLT_SEGS - 1;
    const nx = x0 + (x1 - x0) * k + (isEnd ? 0 : rnd(-jitter, jitter));
    const ny = y0 + (y1 - y0) * k;
    const nz = z0 + (z1 - z0) * k + (isEnd ? 0 : rnd(-jitter * 0.6, jitter * 0.6));
    const o = i * 6;
    boltObj.arr[o] = px; boltObj.arr[o + 1] = py; boltObj.arr[o + 2] = pz;
    boltObj.arr[o + 3] = nx; boltObj.arr[o + 4] = ny; boltObj.arr[o + 5] = nz;
    px = nx; py = ny; pz = nz;
  }
  boltObj.geo.attributes.position.needsUpdate = true;
  boltObj.t = 1.0;
}

// 4b) Dramatic Forked 3D Atmospheric Sky Thunderstorm (Trunk + 3 Jagged Branches + Sky Glow Sprite!)
const STORM_MAX_SEGS = 46;
const stormBoltArr = new Float32Array(STORM_MAX_SEGS * 2 * 3);
const stormBoltGeo = new THREE.BufferGeometry();
stormBoltGeo.setAttribute('position', new THREE.BufferAttribute(stormBoltArr, 3));
const stormBoltMat = new THREE.LineBasicMaterial({
  color: 0xb8e6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
});
const stormBoltLine = new THREE.LineSegments(stormBoltGeo, stormBoltMat);
stormBoltLine.frustumCulled = false;
scene.add(stormBoltLine);

// Thick blazing core ribbon along the main storm lightning trunk (avoids thin 1px WebGL line limit!)
const TRUNK_STEPS = 18;
const stormRibbonPos = new Float32Array((TRUNK_STEPS + 1) * 2 * 3);
const stormRibbonIdx = [];
for (let i = 0; i < TRUNK_STEPS; i++) {
  const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
  stormRibbonIdx.push(a, c, b, b, c, d);
}
const stormRibbonGeo = new THREE.BufferGeometry();
stormRibbonGeo.setAttribute('position', new THREE.BufferAttribute(stormRibbonPos, 3));
stormRibbonGeo.setIndex(stormRibbonIdx);
const stormRibbonMat = new THREE.MeshBasicMaterial({
  color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const stormRibbon = new THREE.Mesh(stormRibbonGeo, stormRibbonMat);
stormRibbon.frustumCulled = false;
scene.add(stormRibbon);

const stormGlow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTex, color: 0x8cc8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
}));
stormGlow.scale.set(7.5, 5.2, 1);
scene.add(stormGlow);

let stormLife = 0;
let stormRestrike = 0;
function triggerStormThunder(xOverride = null) {
  const sx = xOverride !== null ? xOverride : rnd(-4.2, 4.2);
  const sz = -4.22;
  let seg = 0;
  const pushSeg = (x0, y0, z0, x1, y1, z1) => {
    if (seg >= STORM_MAX_SEGS) return;
    const o = seg * 6;
    stormBoltArr[o] = x0; stormBoltArr[o + 1] = y0; stormBoltArr[o + 2] = z0;
    stormBoltArr[o + 3] = x1; stormBoltArr[o + 4] = y1; stormBoltArr[o + 5] = z1;
    seg++;
  };
  // Main sky-to-temple trunk (thick tapering glowing ribbon + branch lines!)
  let cx = sx, cy = 6.25, cz = sz;
  const setRibbonRow = (row, x, y, z, halfW) => {
    const o = row * 6;
    stormRibbonPos[o] = x - halfW; stormRibbonPos[o + 1] = y; stormRibbonPos[o + 2] = z;
    stormRibbonPos[o + 3] = x + halfW; stormRibbonPos[o + 4] = y; stormRibbonPos[o + 5] = z;
  };
  setRibbonRow(0, cx, cy, cz, 0.085);
  const branchPoints = [];
  for (let i = 0; i < TRUNK_STEPS; i++) {
    const nx = cx + rnd(-0.42, 0.42);
    const ny = cy - rnd(0.18, 0.27);
    const nz = cz + rnd(-0.06, 0.06);
    pushSeg(cx, cy, cz, nx, ny, nz);
    const halfW = 0.085 * (1 - (i + 1) / (TRUNK_STEPS + 2));
    setRibbonRow(i + 1, nx, ny, nz, halfW);
    if (i === 4 || i === 8 || i === 12) branchPoints.push([nx, ny, nz, i === 8 ? 1 : -1]);
    cx = nx; cy = ny; cz = nz;
  }
  stormRibbonGeo.attributes.position.needsUpdate = true;
  // 3 forked sub-branches radiating off the main lightning bolt!
  for (const [bx0, by0, bz0, side] of branchPoints) {
    let bx = bx0, by = by0, bz = bz0;
    const len = 6 + ((Math.random() * 3) | 0);
    for (let k = 0; k < len; k++) {
      const nx = bx + side * rnd(0.15, 0.38) + rnd(-0.1, 0.1);
      const ny = by - rnd(0.16, 0.28);
      const nz = bz + rnd(-0.05, 0.05);
      pushSeg(bx, by, bz, nx, ny, nz);
      bx = nx; by = ny; bz = nz;
    }
  }
  stormBoltGeo.setDrawRange(0, seg * 2);
  stormBoltGeo.attributes.position.needsUpdate = true;
  stormGlow.position.set(sx, 4.9, sz + 0.25);
  stormLife = 0.65;
  stormRestrike = 0.36;
  thunderFlash = 1.0;
  sfx('thunder');
  spawnBurst3D(cx, Math.max(1.8, cy), sz + 0.3, '#bce8ff', 22, 3.6, 0.2, 0.36, 0.18, 0.45);
}

// 5) Shura's Interactive Sky Lightning Ground Telegraph Ring ("SAMBARAN LANGIT")
const skySigilGroup = new THREE.Group();
const sigilOuter = new THREE.Mesh(
  new THREE.RingGeometry(0.65, 0.82, 28),
  new THREE.MeshBasicMaterial({ color: 0x4ec8ff, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
);
const sigilInner = new THREE.Mesh(
  new THREE.RingGeometry(0.18, 0.30, 6),
  new THREE.MeshBasicMaterial({ color: 0xc8f4ff, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
);
sigilOuter.rotation.x = sigilInner.rotation.x = -Math.PI / 2;
skySigilGroup.add(sigilOuter, sigilInner);
skySigilGroup.position.y = 0.03;
scene.add(skySigilGroup);

// 6) Kaizan's Ultimate 3D Swirling Inferno Pillar ("NERAKA MERAH")
const pillarUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
const infernoPillar = new THREE.Mesh(
  new THREE.CylinderGeometry(0.95, 1.25, 5.4, 24, 1, true),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: pillarUniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uOpacity; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
      }
      void main(){
        if (uOpacity <= 0.01) discard;
        float swirl = noise(vec2(vUv.x * 8.0 + uTime * 3.5 + vUv.y * 3.0, vUv.y * 5.0 - uTime * 5.5));
        float streak = noise(vec2(vUv.x * 14.0 - uTime * 2.0, vUv.y * 9.0 - uTime * 8.0));
        float fade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
        float a = clamp((swirl * 0.7 + streak * 0.55) * fade * uOpacity * 1.4, 0.0, 1.0);
        vec3 col = mix(vec3(1.2, 0.22, 0.02), vec3(1.5, 0.85, 0.25), streak);
        gl_FragColor = vec4(col * a, a);
      }
    `,
  })
);
infernoPillar.position.y = 2.6;
infernoPillar.visible = false;
scene.add(infernoPillar);

// ===== WebAudio Synthesized SFX & Ambience =====
let AC, out, noiseBuf, muted = false, bolt = 480, thunderFlash = 0;
function audioInit() {
  if (AC) { AC.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  AC = new C();
  const comp = AC.createDynamicsCompressor();
  comp.connect(AC.destination);
  out = AC.createGain();
  out.gain.value = muted ? 0 : 0.8;
  out.connect(comp);
  noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
  const n = noiseBuf.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  const rs = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  rs.buffer = noiseBuf; rs.loop = true;
  f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 0.4; g.gain.value = 0.08;
  rs.connect(f).connect(g).connect(out); rs.start();
}
function env(node, vol, dur, att = 0.005, delay = 0) {
  const g = AC.createGain(), t = AC.currentTime + delay;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node.connect(g).connect(out);
  return t;
}
function noise(type, f0, f1, dur, vol, att, delay) {
  const s = AC.createBufferSource(), f = AC.createBiquadFilter();
  s.buffer = noiseBuf; f.type = type; s.connect(f);
  const t = env(f, vol, dur, att, delay);
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  s.start(t, Math.random()); s.stop(t + dur);
}
function tone(type, f0, f1, dur, vol, att, delay) {
  const o = AC.createOscillator(); o.type = type;
  const t = env(o, vol, dur, att, delay);
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.start(t); o.stop(t + dur);
}
const SFX = {
  whoosh: () => noise('bandpass', 500, 2600, 0.16, 0.35, 0.05),
  punch: () => { noise('lowpass', 3200, 300, 0.14, 0.9); tone('sine', 180, 55, 0.16, 0.8); },
  kick: () => { noise('lowpass', 2200, 150, 0.24, 1); tone('sine', 140, 38, 0.3, 1); noise('highpass', 3000, 2000, 0.05, 0.3); },
  block: () => { tone('square', 950, 700, 0.07, 0.18); tone('triangle', 1500, 1400, 0.14, 0.2); noise('bandpass', 2500, 1800, 0.08, 0.5); },
  charge: () => { tone('sawtooth', 90, 520, 0.28, 0.18, 0.2); noise('bandpass', 400, 3000, 0.28, 0.25, 0.2); },
  skyWarn: () => { tone('sine', 640, 1420, 0.42, 0.22, 0.15); noise('highpass', 3600, 2200, 0.25, 0.22, 0.05); },
  fire: () => { noise('lowpass', 2500, 250, 0.55, 0.8, 0.03); tone('sawtooth', 220, 70, 0.4, 0.15); },
  zap: () => { for (let i = 0; i < 7; i++) noise('highpass', rnd(2000, 6000), 3000, 0.05, 0.5, 0.003, i * 0.035); tone('sawtooth', 1200, 120, 0.3, 0.15); },
  clash: () => { tone('sine', 260, 42, 0.55, 0.95); noise('bandpass', 2800, 400, 0.45, 0.85, 0.02); },
  boom: () => { tone('sine', 110, 24, 1.3, 1); noise('lowpass', 1800, 60, 1.1, 1); },
  jump: () => noise('bandpass', 300, 900, 0.14, 0.25, 0.03),
  splash: () => noise('highpass', 1800, 900, 0.18, 0.3),
  gong: () => [1, 1.51, 2.33, 3.6].forEach((m, i) => tone('sine', 98 * m, 96 * m, 2.2 - i * 0.35, 0.4 / (i + 1))),
  click: () => tone('triangle', 700, 350, 0.09, 0.3),
  thunder: () => { noise('highpass', 2500, 800, 0.18, 0.35); noise('lowpass', 420, 45, 2.8, 0.9, 0.12, 0.08); },
  drum: (v) => { tone('sine', 95, 42, 0.34, v); noise('lowpass', 700, 120, 0.12, v * 0.5); },
};
function sfx(n, a) { if (AC && !muted && AC.state === 'running') SFX[n](a); }
function tone_(t, f) { if (AC && !muted && AC.state === 'running') tone(t, f, f * 0.99, 3.2, 0.09, 1); }

const SVG_SOUND_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4.03v8.05A4.49 4.49 0 0 0 16.5 12zM14 3.23v2.06a6.99 6.99 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"/></svg>';
const SVG_SOUND_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>';
function toggleMute() {
  muted = !muted;
  if (out) out.gain.value = muted ? 0 : 0.8;
  sndBtn.innerHTML = muted ? SVG_SOUND_OFF : SVG_SOUND_ON;
  sndBtn.setAttribute('aria-label', muted ? 'Nyalakan suara' : 'Matikan suara');
}

// ===== GLB Asset Loader & Fighter 3D Rig Controller =====
const loader = new GLTFLoader();
const models = { arena: null, kaizan: null, shura: null };

function setupFighterModel(gltf, accentHex) {
  const root = gltf.scene;
  const poseNodes = {};
  const meshes = [];
  root.traverse((obj) => {
    if (obj.name && obj.name.startsWith('pose_')) {
      const pName = obj.name.slice(5);
      poseNodes[pName] = obj;
      obj.visible = pName === 'idle';
    }
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.material = obj.material.clone();
      obj.material.envMapIntensity = 1.25;
      obj.userData.baseEmissive = obj.material.emissive ? obj.material.emissive.clone() : new THREE.Color(0);
      meshes.push(obj);
    }
  });
  const isPoseRig = Object.keys(poseNodes).length > 0;
  const auraLight = new THREE.PointLight(accentHex, 1.45, 4.4);
  auraLight.position.set(0, 1.35, 0.7);
  root.add(auraLight);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.48, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.012;
  scene.add(shadowDisc);

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of gltf.animations) {
    const act = mixer.clipAction(clip);
    if (['ko', 'victory', 'punch', 'kick', 'special'].includes(clip.name)) {
      act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true;
    }
    actions[clip.name] = act;
  }
  scene.add(root);
  return { root, meshes, mixer, actions, poseNodes, isPoseRig, current: 'idle', auraLight, shadowDisc, hitFlash: 0 };
}

function playAnim(rig, name, fade = 0.09) {
  if (!rig) return;
  if (rig.isPoseRig) {
    const map = { crouch: 'block', walk: 'walk1', victory: 'idle' };
    const target = rig.poseNodes[name] ? name : (map[name] || 'idle');
    if (rig.current === target) return;
    for (const [k, node] of Object.entries(rig.poseNodes)) node.visible = k === target;
    rig.current = target;
    return;
  }
  if (!rig.actions[name] || rig.current === name) return;
  const next = rig.actions[name];
  next.reset();
  if (rig.current && rig.actions[rig.current]) next.crossFadeFrom(rig.actions[rig.current], fade, false);
  next.play();
  rig.current = name;
}

function setHitFlash(rig, amount) {
  if (!rig) return;
  // Uses cached mesh list instead of traverse() -> zero overhead!
  for (let i = 0; i < rig.meshes.length; i++) {
    const m = rig.meshes[i];
    if (m.material.emissive) {
      const b = m.userData.baseEmissive;
      m.material.emissive.setRGB(b.r + amount * 0.9, b.g + amount * 0.72, b.b + amount * 0.55);
    }
  }
}

async function loadAllAssets() {
  if (location.protocol === 'file:') {
    throw new Error('Browser memblokir pemuatan file .glb jika dibuka langsung lewat file://. Jalankan server lokal di folder proyek ini dengan perintah:');
  }
  const files = [
    ['arena', 'assets/models/arena.glb', 'arena candi 3D PBR'],
    ['kaizan', 'assets/models/kaizan.glb', 'model Kaizan 3D PBR'],
    ['shura', 'assets/models/shura.glb', 'model Shura 3D PBR'],
  ];
  let done = 0;
  for (const [key, url, label] of files) {
    loadStatus.textContent = `Memuat ${label} (${url})...`;
    const gltf = await loader.loadAsync(url);
    if (key === 'arena') {
      gltf.scene.traverse((obj) => {
        if (obj.isMesh) {
          const isFloor = obj.material?.name === 'WetCobbleFloor';
          obj.receiveShadow = true;
          obj.castShadow = false;
          if (obj.material) {
            obj.material.envMapIntensity = isFloor ? 1.12 : 0.85;
            if (isFloor && obj.material.normalScale) obj.material.normalScale.set(0.68, 0.68);
          }
        }
      });
      scene.add(gltf.scene);
      models.arena = gltf.scene;
    } else if (key === 'kaizan') {
      models.kaizan = setupFighterModel(gltf, 0xff7028);
    } else {
      models.shura = setupFighterModel(gltf, 0x4ec2ff);
    }
    done++;
    loadFill.style.width = `${Math.round((done / files.length) * 100)}%`;
  }
}

// ===== Upgraded Roaring 3D GLSL Fireballs & Shura Lightning Spear =====
const projGroup = new THREE.Group();
scene.add(projGroup);
const fireOrbGeo = new THREE.SphereGeometry(0.32, 18, 14);
const fireTailGeo = new THREE.ConeGeometry(0.34, 1.55, 14, 1, true);
fireTailGeo.rotateZ(Math.PI / 2); // base at x=0, tip pointing toward -X (trailing behind +X flight!)
fireTailGeo.translate(-0.72, 0, 0);
const fireRingGeo = new THREE.TorusGeometry(0.46, 0.052, 8, 22);
const spearGeo = new THREE.ConeGeometry(0.15, 1.15, 8);
spearGeo.rotateZ(-Math.PI / 2);

// Turbulent boiling GLSL plasma sphere shader for Kaizan's Flying Fireball!
const fireBallShaderMat = new THREE.ShaderMaterial({
  uniforms: { uTime: fireUniforms.uTime },
  vertexShader: `
    varying vec3 vNorm; varying vec2 vUv;
    void main() {
      vNorm = normalize(normalMatrix * normal);
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec3 vNorm; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){
      vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
    }
    void main() {
      float n = noise(vUv * 7.0 + vec2(-uTime * 6.5, uTime * 2.4)) * 0.65
              + noise(vUv * 15.0 + vec2(uTime * 4.0, -uTime * 5.0)) * 0.35;
      float rim = 1.0 - max(0.0, vNorm.z);
      vec3 col = mix(vec3(1.5, 0.45, 0.05), vec3(1.85, 1.55, 0.85), clamp(n * 1.15 - rim * 0.45, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

function createShotMesh(kind, face, mega = false) {
  const g = new THREE.Group();
  if (kind === 'fire') {
    const sc = mega ? 1.55 : 1.05;
    const core = new THREE.Mesh(fireOrbGeo, fireBallShaderMat);
    const tail = new THREE.Mesh(fireTailGeo, fireMat);
    tail.scale.x = face;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: mega ? 0xff4c12 : 0xff781e, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    halo.scale.set(2.2, 2.2, 1);
    const ring1 = new THREE.Mesh(fireRingGeo, new THREE.MeshBasicMaterial({ color: 0xff8c28, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending }));
    const ring2 = new THREE.Mesh(fireRingGeo, new THREE.MeshBasicMaterial({ color: 0xffe07d, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending }));
    ring2.scale.setScalar(0.8);
    const pt = new THREE.PointLight(0xff6818, mega ? 12.0 : 8.5, mega ? 10 : 7.5);
    g.add(core, tail, halo, ring1, ring2, pt);
    g.scale.setScalar(sc);
    g.userData = { kind: 'fire', ring1, ring2, sharedMats: new Set([fireBallShaderMat, fireMat]) };
  } else {
    const spear = new THREE.Mesh(spearGeo, new THREE.MeshBasicMaterial({ color: 0xd8f8ff }));
    spear.scale.x = face;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x3ec0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    halo.scale.set(2.0, 1.05, 1);
    const arcArr = new Float32Array(12 * 3);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcArr, 3));
    const arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: 0x8ee8ff, blending: THREE.AdditiveBlending }));
    const pt = new THREE.PointLight(0x42c2ff, 8.0, 7.5);
    g.add(spear, halo, arc, pt);
    g.userData = { kind: 'lightning', arcArr, arcGeo, face, sharedMats: new Set() };
  }
  projGroup.add(g);
  return g;
}

// ===== Complete Fighting-Game Moveset & Combo Cancel Tables =====
const MOVES_P1 = {
  j:          { name: 'PUKULAN BARA', s: 5, a: 4, r: 10, dmg: 42, hs: 18, bs: 11, reach: 315, into: ['j2', 'k', 'l', 'uppercut', 'slide_kick', 'mega_fire', 'i'], pose: 'punch' },
  j2:         { name: 'SILANG BARA', s: 5, a: 4, r: 12, dmg: 56, hs: 22, bs: 13, reach: 345, into: ['k', 'l', 'uppercut', 'slide_kick', 'mega_fire', 'i'], pose: 'punch', dash: 7 },
  k:          { name: 'TENDANGAN API', s: 10, a: 5, r: 17, dmg: 92, hs: 26, bs: 16, reach: 375, into: ['l', 'mega_fire', 'uppercut', 'i'], pose: 'kick' },
  low_j:      { name: 'PUKULAN BAWAH', s: 4, a: 4, r: 9, dmg: 38, hs: 17, bs: 10, reach: 300, into: ['low_k', 'k', 'uppercut', 'l'], pose: 'punch', low: true },
  low_k:      { name: 'TENDANGAN BAWAH', s: 8, a: 5, r: 14, dmg: 68, hs: 22, bs: 13, reach: 350, into: ['l', 'mega_fire', 'uppercut'], pose: 'kick', low: true },
  uppercut:   { name: 'PUKULAN NAGA NAIK!', s: 6, a: 12, r: 22, dmg: 128, hs: 38, bs: 18, reach: 330, into: ['sky_slam', 'i'], pose: 'punch', uppercut: true, launchVy: 18.5, callout: true },
  slide_kick: { name: 'SAPUAN BARA!', s: 7, a: 14, r: 18, dmg: 105, hs: 34, bs: 15, reach: 340, into: ['uppercut', 'l'], pose: 'kick', slide: true, knockdown: 34, callout: true },
  l:          { name: 'BOLA API!', s: 11, a: 6, r: 20, dmg: 105, hs: 28, bs: 15, reach: 420, cost: 0, cd: 38, into: ['i'], pose: 'special', shot: 'fire', callout: true },
  mega_fire:  { name: 'METEOR API NERAKA!', s: 14, a: 7, r: 24, dmg: 175, hs: 38, bs: 22, reach: 450, cost: 25, into: [], pose: 'special', shot: 'fire', mega: true, callout: true },
  sky_slam:   { name: 'HANTAMAN METEOR!', s: 10, a: 18, r: 18, dmg: 135, hs: 36, bs: 18, reach: 350, into: ['l'], pose: 'punch', airOk: true, dive: true, callout: true },
  fly_kick:   { name: 'TENDANGAN TOPAN!', s: 8, a: 16, r: 18, dmg: 118, hs: 32, bs: 16, reach: 370, into: ['l'], pose: 'kick', airOk: true, flyKick: true, callout: true },
  air_j:      { name: 'PUKULAN UDARA', s: 4, a: 8, r: 10, dmg: 65, hs: 22, bs: 12, reach: 330, into: ['air_k'], pose: 'punch', airOk: true },
  air_k:      { name: 'TENDANGAN UDARA', s: 6, a: 10, r: 12, dmg: 85, hs: 26, bs: 14, reach: 365, into: [], pose: 'kick', airOk: true },
  i:          { name: 'NERAKA MERAH!', s: 16, a: 8, r: 36, dmg: 300, hs: 60, bs: 22, reach: 430, cost: 100, into: [], pose: 'kick', dash: 9 },
};
const MOVES_P2 = {
  j:          { name: 'TEBASAN KILAT', s: 5, a: 4, r: 10, dmg: 40, hs: 18, bs: 11, reach: 310, into: ['k', 'l', 'slide_kick', 'i'], pose: 'punch' },
  k:          { name: 'TENDANGAN BADAI', s: 10, a: 5, r: 18, dmg: 88, hs: 25, bs: 15, reach: 370, into: ['l', 'i'], pose: 'kick' },
  slide_kick: { name: 'LUNCURAN BAYANGAN!', s: 8, a: 13, r: 19, dmg: 96, hs: 30, bs: 15, reach: 340, into: ['l'], pose: 'kick', slide: true, knockdown: 28, callout: true },
  l:          { name: 'TOMBAK PETIR!', s: 12, a: 6, r: 22, dmg: 115, hs: 28, bs: 16, reach: 420, cost: 25, into: [], pose: 'special', shot: 'spear', callout: true },
  sky:        { name: 'SAMBARAN LANGIT!', s: 15, a: 6, r: 28, dmg: 115, hs: 34, bs: 18, reach: 0, cost: 25, into: [], pose: 'special', skyStrike: true, callout: true },
  i:          { name: 'BADAI BIRU!', s: 16, a: 8, r: 36, dmg: 300, hs: 60, bs: 22, reach: 430, cost: 100, into: [], pose: 'kick', dash: 9 },
};

let mode = 'menu';
let dynamicCam = false;
let vsT = 0;
let shots = [];
let skyStrikes = []; // active Shura Sambaran Langit telegraphs!
let P, E;
let keys = {};
let queue = null;
let ai = { t: 55 };
let tick = 0;
let stop = 0;
let over = 0;
let clock = 99 * 60;
let wins = [0, 0];
let shake = 0;
let flash = 0;
let comboCount = 0;
let comboTimer = 0;
let cut = null;
const CUTLEN = 195;
const hpTrail = [1000, 1000];
const calloutTimer = [0, 0];
const hurtTimer = [0, 0];

const fighter = (x, rig, isP1) => ({
  x, y: 0, vy: 0, face: isP1 ? 1 : -1,
  hp: 1000, meter: 0,
  move: null, moveKey: '', f: 0, stun: 0, knockdown: 0, shotCd: 0,
  block: false, crouch: false, hit: false, slashShown: false, shotFired: false, slammed: false,
  walk: 0, moving: -99, win: false,
  rig, isP1, moves: isP1 ? MOVES_P1 : MOVES_P2,
});

// Input history ring buffer for multi-tap combos (S,S,J / S,S,K / S,S,L / W,W,J / W,W,K)
let inputHist = [];
function recordDirTap(k) {
  if (k === 's' || k === 'w' || k === 'a' || k === 'd') {
    inputHist.push({ k, t: tick });
    if (inputHist.length > 16) inputHist.shift();
  }
}
function consumeDoubleTap(key, windowFrames) {
  let count = 0;
  for (let i = inputHist.length - 1; i >= 0; i--) {
    if (tick - inputHist[i].t > windowFrames) break;
    if (inputHist[i].k === key) count++;
  }
  if (count >= 2) {
    inputHist = inputHist.filter((e) => e.k !== key || tick - e.t > windowFrames);
    return true;
  }
  return false;
}

function resolvePlayerMove(rawKey) {
  if (!P) return rawKey;
  if (rawKey === 'j') {
    if (consumeDoubleTap('s', 34) && P.y <= 15) return 'uppercut';
    if (consumeDoubleTap('w', 38)) return 'sky_slam';
    if (P.y > 18) return 'air_j';
    if (keys.s && !P.move) return 'low_j';
    if (P.moveKey === 'j' && P.hit) return 'j2';
    return 'j';
  }
  if (rawKey === 'k') {
    if (consumeDoubleTap('s', 34) && P.y <= 15) return 'slide_kick';
    if (consumeDoubleTap('w', 38)) return 'fly_kick';
    if (P.y > 18) return 'air_k';
    if (keys.s && !P.move) return 'low_k';
    return 'k';
  }
  if (rawKey === 'l') {
    if (consumeDoubleTap('s', 36)) return P.meter >= 25 ? 'mega_fire' : 'l';
    return 'l';
  }
  return rawKey;
}

function showCallout(idx, text, duration = 68) {
  calloutEl[idx].textContent = text;
  calloutEl[idx].classList.add('show');
  calloutTimer[idx] = duration;
}

function disposeShotMesh(g) {
  projGroup.remove(g);
  if (g.userData?.arcGeo) g.userData.arcGeo.dispose();
  const shared = g.userData?.sharedMats;
  g.traverse((o) => {
    if (o.material && (!shared || !shared.has(o.material)) && typeof o.material.dispose === 'function') {
      o.material.dispose();
    }
  });
}

function clearEffects() {
  for (const s of shots) disposeShotMesh(s.mesh);
  shots = [];
  skyStrikes = [];
  sigilOuter.material.opacity = 0;
  sigilInner.material.opacity = 0;
  infernoPillar.visible = false;
  pillarUniforms.uOpacity.value = 0;
}

function reset() {
  clearEffects();
  endCut();
  flash = 0;
  comboCount = 0; comboTimer = 0;
  inputHist = [];
  calloutTimer[0] = calloutTimer[1] = 0;
  calloutEl[0].classList.remove('show');
  calloutEl[1].classList.remove('show');
  if (wins[0] > 1 || wins[1] > 1) wins = [0, 0];
  P = fighter(520, models.kaizan, true);
  E = fighter(1080, models.shura, false);
  hpTrail[0] = hpTrail[1] = 1000;
  stop = 0; over = 0; clock = 99 * 60;
  queue = null;
  const d = DIFFICULTIES[difficultyKey];
  ai = { t: d.thinkMax };
  playAnim(P.rig, 'idle', 0.05);
  playAnim(E.rig, 'idle', 0.05);
}

function setMode(m) {
  mode = m;
  document.body.className = cut ? `${m} cutscene` : m;
  keys = {}; queue = null;
}

function startCut(attacker) {
  const isP2 = attacker === E;
  cut = { i: isP2 ? 1 : 0, t: 0, A: attacker, V: isP2 ? P : E };
  document.body.classList.add('cutscene');
  announce(isP2 ? 'BADAI BIRU' : 'NERAKA MERAH');
  playAnim(cut.A.rig, 'special', 0.05);
  sfx('charge');
}

function endCut() {
  if (!cut) return;
  cut = null;
  document.body.classList.remove('cutscene');
  infernoPillar.visible = false;
  pillarUniforms.uOpacity.value = 0;
  flash = 0.7;
  announce('');
}

function cutStep() {
  const t = ++cut.t;
  const ax = toWorldX(cut.A.x), vx = toWorldX(cut.V.x);
  const col = cut.i ? '#4ec4ff' : '#ff6e24';

  if (t < 65) {
    if (t % 3 === 0) spawnBurst3D(ax, 1.2, 0, col, 14, 3.2, 0.25, 0.26);
    if (cut.i && t % 14 === 0) {
      // Shura's Badai Biru charging lightning arcs around himself!
      fireLightningBolt(skyBolts[0], ax + rnd(-0.8, 0.8), 3.6, 0, ax, 0.9, 0, 0.35);
      sfx('zap');
    }
  } else if (t === 65) {
    sfx('whoosh');
    playAnim(cut.A.rig, 'punch', 0.04);
  } else if (t === 105) {
    sfx('boom'); sfx(cut.i ? 'thunder' : 'fire');
    playAnim(cut.V.rig, 'hit', 0.04);
    cut.V.rig.hitFlash = 1.0;
    shake = 24; flash = 0.85;
    spawnBurst3D(vx, 1.2, 0, col, 130, 6.8, 0.65, 0.30);
    triggerShockwave(vx, 1.2, 0, col, 7.5);
    announce('PAMUNGKAS!');
    if (!cut.i) {
      // KAIZAN: Towering swirling 3D Hellfire Pillar engulfs Shura!
      infernoPillar.position.set(vx, 2.5, 0);
      infernoPillar.visible = true;
      pillarUniforms.uOpacity.value = 1.0;
    } else {
      // SHURA: Triple jagged 3D sky lightning bolts slam down on Kaizan!
      fireLightningBolt(skyBolts[0], vx - 0.5, 6.2, 0, vx, 0.1, 0, 0.45);
      fireLightningBolt(skyBolts[1], vx + 0.5, 6.2, 0.2, vx, 0.1, 0, 0.45);
      fireLightningBolt(skyBolts[2], vx, 6.5, -0.3, vx, 0.1, 0, 0.50);
      thunderFlash = 1.0;
    }
  } else if (t > 105 && t < 165) {
    if (!cut.i && t % 4 === 0) spawnBurst3D(vx, rnd(0.2, 2.6), 0, '#ff9a38', 10, 3.6, -0.4, 0.28);
    if (cut.i && t % 12 === 0) {
      fireLightningBolt(skyBolts[(t / 12 | 0) % 3], vx + rnd(-0.7, 0.7), 6.2, 0, vx, 0.15, 0, 0.45);
      sfx('zap');
    }
  }
  if (t === 145) {
    sfx('kick'); sfx(cut.i ? 'zap' : 'fire');
    playAnim(cut.A.rig, 'kick', 0.04);
    playAnim(cut.V.rig, 'ko', 0.06);
    shake = 18;
    spawnBurst3D(vx, 1.0, 0, '#ffd98a', 95, 5.8, 0.75, 0.28);
    triggerShockwave(vx, 1.05, 0, '#ffd98a', 6.5);
  } else if (t === 165) {
    sfx('gong');
  }
  if (t > 155 && infernoPillar.visible) {
    pillarUniforms.uOpacity.value = Math.max(0, 1 - (t - 155) / 35);
  }
  if (t >= CUTLEN) endCut();
}

function startMove(F, k) {
  const m = F.moves[k];
  if (!m) return false;
  const c = F.move;
  if (F.stun || F.knockdown) return false;
  if (F.y > 10 && !m.airOk) return false;
  if (m.cd && F.shotCd > 0) return false;
  if (c) {
    const canCancel = Array.isArray(c.into) && c.into.includes(k) && F.hit && F.f <= c.s + c.a + 12;
    if (!canCancel) return false;
  }
  if (F.meter < (m.cost || 0)) return false;

  F.meter -= m.cost || 0;
  if (m.cd) F.shotCd = m.cd;
  F.move = m; F.moveKey = k; F.f = 0; F.hit = false; F.slashShown = false; F.shotFired = false; F.slammed = false;
  F.block = F.crouch = false;

  if (m.dive && F.y < 110) {
    F.vy = 19.5;
    sfx('jump');
  } else if (m.flyKick && F.y < 60) {
    F.vy = 11.5;
    sfx('jump');
  }

  if (m.callout) showCallout(F === P ? 0 : 1, m.name, 52);
  sfx(m.shot || m.skyStrike || m.uppercut ? 'charge' : 'whoosh');
  return true;
}

function control(F, dir, up, down) {
  if (F.stun || F.knockdown || F.move) return;
  F.crouch = down && !F.y;
  F.block = !F.y && (F.crouch || dir === -F.face);
  if (up && !F.y) { F.vy = 19; sfx('jump'); }
  if (!F.crouch && dir) {
    F.x += dir * (dir === F.face ? 6 : 4.5);
    F.walk += 0.22;
    F.moving = tick;
  }
}

function land(A, B, m) {
  const dir = Math.sign(B.x - A.x) || A.face;
  const bl = B.block && !B.move && !B.stun && !B.knockdown;
  const hitX = toWorldX(B.x - dir * 50);
  const hitY = toWorldY(B.y) + (m.pose === 'kick' ? 1.38 : 1.18);
  const dmgScale = A === E ? DIFFICULTIES[difficultyKey].dmgMult : 1.0;
  const rawDmg = Math.round(m.dmg * dmgScale);

  sfx(bl ? 'block' : m.cost === 100 ? 'boom' : m.skyStrike ? 'thunder' : m.shot ? (A === P ? 'fire' : 'zap') : m.pose === 'kick' ? 'kick' : 'punch');
  B.stun = bl ? m.bs : m.hs;
  if (!bl) { B.move = null; B.moveKey = ''; }
  const chipDmg = m.mega ? Math.round(rawDmg * 0.20) : m.cost ? Math.round(rawDmg * 0.12) : 0;
  B.hp = Math.max(bl ? 1 : 0, B.hp - (bl ? chipDmg : rawDmg));

  if (bl) {
    triggerGuardShield(toWorldX(B.x), toWorldY(B.y), B.face);
    showCallout(B === P ? 0 : 1, 'TANGKIS!', 42);
  } else {
    hurtTimer[B === P ? 0 : 1] = 14;
    if (A === P) {
      comboCount++; comboTimer = 88;
      if (comboCount >= 2) showCallout(0, `${comboCount} HIT COMBO!`, 80);
    } else {
      comboCount = 0;
      if (m.skyStrike) showCallout(1, 'SAMBARAN LANGIT!', 65);
    }
    if (m.launchVy) {
      B.vy = m.launchVy;
      B.y = Math.max(B.y, 12);
    }
    if (m.knockdown && B.y < 30) {
      B.knockdown = m.knockdown;
    }
  }

  const big = m.dmg >= 90 || m.mega || m.uppercut || m.dive;
  spawnBurst3D(hitX, hitY, 0.18, bl ? '#9fd4ff' : (A === P ? '#ffaa44' : '#58ccff'), bl ? 30 : m.mega ? 95 : big ? 64 : 44, m.mega ? 6.2 : big ? 4.6 : 3.6);
  if (!bl && big) triggerShockwave(hitX, hitY, 0.18, A === P ? '#ff8a2a' : '#58ccff', m.mega ? 6.8 : 4.5);
  if (!bl && B.rig) B.rig.hitFlash = 1.0;

  B.x += dir * (bl ? 20 : m.flyKick ? 62 : m.mega ? 54 : 36);
  A.meter = Math.min(100, A.meter + rawDmg * 0.15);
  B.meter = Math.min(100, B.meter + rawDmg * 0.10);
  stop = m.mega || m.uppercut || m.dive ? 10 : m.dmg > 80 ? 8 : 5;
  shake = m.mega || m.dive ? 19 : m.dmg > 80 ? 14 : 6;
  if (!bl && m.cost === 100) { stop = 4; startCut(A); }
}

function strike(A, B) {
  const m = A.move;
  if (!m || m.shot || m.skyStrike || A.hit) return;
  if (!A.slashShown && A.f === m.s + 1) {
    A.slashShown = true;
    triggerSlashArc(A === P, toWorldX(A.x), toWorldY(A.y), A.face, m.pose === 'kick');
  }
  if (A.f <= m.s || A.f > m.s + m.a) return;
  const maxVertDiff = (m.uppercut || m.airOk) ? 260 : 165;
  if (Math.abs(B.x - A.x) > m.reach || Math.abs(B.y - A.y) > maxVertDiff) return;
  A.hit = true;
  land(A, B, m);
}

// ===== 4-Tier Adaptive AI for Shura (Uses Tombak Petir + Sambaran Langit + Combos!) =====
function think() {
  const cfg = DIFFICULTIES[difficultyKey];
  const d = Math.abs(P.x - E.x);
  const to = Math.sign(P.x - E.x) || -1;

  // Combo follow-up when Shura lands a melee hit!
  if (E.move && E.hit && E.move.into && Math.random() < cfg.comboRate * 0.12) {
    if (E.meter >= 100 && E.move.into.includes('i')) startMove(E, 'i');
    else if (E.meter >= 25 && E.move.into.includes('l') && Math.random() < 0.55) startMove(E, 'l');
    else if (E.move.into.includes('k')) startMove(E, 'k');
  }

  // Anti-air kick reaction on Hard / Master when Kaizan jumps close
  if (!E.move && !E.stun && P.y > 45 && d < 370 && Math.random() < cfg.antiAir * 0.14) {
    startMove(E, 'k');
    return;
  }

  if (--ai.t < 0) {
    ai = {
      t: rnd(cfg.thinkMin, cfg.thinkMax),
      dir: d > 315 ? to : (Math.random() < 0.42 ? -to : 0),
      down: false,
      atk: null,
    };
    // Far / Mid range: choose between Shura's fast Tombak Petir or interactive Sky Strike (Sambaran Langit)!
    if (d > 420 && E.meter >= 25 && Math.random() < cfg.specialRate) {
      ai.atk = (skyStrikes.length === 0 && Math.random() < cfg.skyRate) ? 'sky' : 'l';
    }
    // Close combat range
    if (d < 375 && Math.random() < cfg.atkRate) {
      if (E.meter >= 100 && Math.random() < 0.65) ai.atk = 'i';
      else if (E.meter >= 25 && Math.random() < cfg.specialRate * 0.65) {
        ai.atk = (skyStrikes.length === 0 && Math.random() < cfg.skyRate * 0.7) ? 'sky' : 'l';
      } else if (d > 220 && Math.random() < cfg.comboRate * 0.32) {
        ai.atk = 'slide_kick';
      } else {
        ai.atk = Math.random() < 0.58 ? 'j' : 'k';
      }
    }
    // Defensive guard against incoming strikes or fireballs
    const incomingShot = shots.some((q) => q.o === P && Math.abs(q.x - E.x) < 340);
    if ((P.move && d < 420 || incomingShot) && Math.random() < cfg.blockRate) {
      ai.down = true;
      ai.dir = -to;
      ai.atk = null;
    }
  }
  if (ai.atk && startMove(E, ai.atk)) ai.atk = null;
  control(E, ai.dir || 0, false, ai.down);
}

function moveFighter(F) {
  const m = F.move;
  if (F.shotCd > 0) F.shotCd--;
  if (F.knockdown > 0) F.knockdown--;

  if (m) {
    const wx = toWorldX(F.x), wy = toWorldY(F.y);
    const col = F === P ? '#ff7c24' : '#58d0ff';
    if (m.dash && F.f > m.s - 6 && F.f <= m.s + 2 && !F.hit) F.x += F.face * m.dash;
    if (m.uppercut) {
      if (F.f === m.s) {
        F.vy = 21.5;
        sfx('fire');
        triggerShockwave(wx, 0.25, 0, '#ff8828', 3.4);
      }
      if (F.f >= m.s && F.f <= m.s + m.a) {
        F.x += F.face * 5.8;
        spawnBurst3D(wx + F.face * 0.25, wy + 1.15, 0.1, '#ff9830', 5, 3.0, -0.25, 0.30, 0.2, 0.45);
      }
    } else if (m.slide && F.f >= m.s && F.f <= m.s + m.a) {
      F.x += F.face * 14.5;
      if (F.f % 2 === 0) {
        spawnBurst3D(wx - F.face * 0.3, 0.08, 0.1, col, 4, 2.2, 0.7, 0.24, 0.18, 0.38);
        spawnBurst3D(wx - F.face * 0.2, 0.06, 0.15, '#9fc4ec', 3, 2.0, 0.8, 0.18, 0.16, 0.32);
      }
    } else if (m.dive) {
      if (F.f >= m.s && F.y > 0) {
        F.x += F.face * 13.0;
        F.vy = -17.5;
        spawnBurst3D(wx, wy + 1.0, 0.1, '#ff7e22', 6, 2.6, 0.1, 0.30, 0.18, 0.38);
      }
    } else if (m.flyKick && F.f >= m.s && F.f <= m.s + m.a) {
      F.x += F.face * 15.0;
      F.vy = Math.max(F.vy, 0.2);
      if (F.f % 2 === 0) spawnBurst3D(wx - F.face * 0.4, wy + 1.1, 0.1, '#ff9838', 5, 2.4, 0.1, 0.28, 0.18, 0.38);
    }
    if (++F.f > m.s + m.a + m.r) { F.move = null; F.moveKey = ''; }
  }

  if (F.y || F.vy) {
    F.y += F.vy; F.vy -= 1;
    if (F.y <= 0) {
      F.y = F.vy = 0; sfx('splash');
      const wx = toWorldX(F.x);
      spawnBurst3D(wx, 0.05, 0, '#9fc4ec', 26, 2.4, 0.5, 0.22);
      if (m && m.dive && !F.slammed) {
        F.slammed = true;
        sfx('boom'); shake = 18;
        triggerShockwave(wx, 0.18, 0.1, '#ff8828', 5.8);
        spawnBurst3D(wx, 0.22, 0.1, '#ff942e', 75, 5.6, 0.6, 0.32);
        const opp = F === P ? E : P;
        if (!over && !F.hit && Math.abs(opp.x - F.x) < 340 && opp.y < 140) {
          F.hit = true;
          land(F, opp, m);
        }
      }
    }
  }
  if (F.stun) F.stun--;
  F.x = Math.max(130, Math.min(W - 130, F.x));
}

function ambient() {
  if (--bolt < 0) {
    bolt = rnd(270, 540); // vivid storm thunder every ~4.5 to 9 seconds!
    triggerStormThunder();
  }
  const beat = mode === 'menu' ? 48 : 32;
  const p = tick % (beat * 4);
  if (p % beat === 0) sfx('drum', mode === 'fight' ? 0.22 : 0.42);
  if (p === beat * 3 + beat / 2) sfx('drum', mode === 'fight' ? 0.16 : 0.32);
  if (mode !== 'fight' && p === 0) { tone_('sawtooth', 55); tone_('sine', 82.4); }
}

function step() {
  if (mode === 'vs') {
    if (--vsT <= 0) { reset(); setMode('fight'); }
    return;
  }
  if (mode !== 'fight') return;
  if (cut) { cutStep(); return; }
  if (stop) { stop--; return; }
  if (comboTimer > 0 && --comboTimer === 0) comboCount = 0;

  for (let i = 0; i < 2; i++) {
    if (calloutTimer[i] > 0 && --calloutTimer[i] === 0) calloutEl[i].classList.remove('show');
    if (hurtTimer[i] > 0) hurtTimer[i]--;
  }

  if (!over && clock > 98 * 60) {
    P.face = 1; E.face = -1; clock--;
  } else if (!over) {
    P.face = Math.sign(E.x - P.x) || 1;
    E.face = -P.face;
    if (queue) { if (startMove(P, queue.k) || --queue.t < 0) queue = null; }
    control(P, (keys.d ? 1 : 0) - (keys.a ? 1 : 0), keys.w, keys.s);
    think();
  }

  if (clock === 5938) sfx('gong');
  if (clock === 5910) sfx('drum', 1);

  moveFighter(P); moveFighter(E);

  // Trigger Specials reliably via shotFired flag (never dropped by hitstop!)
  for (const F of [P, E]) {
    if (!F.move || F.shotFired || F.f < F.move.s) continue;
    if (F.move.shot) {
      F.shotFired = true;
      const isFire = F.move.shot === 'fire';
      const mega = Boolean(F.move.mega);
      sfx(isFire ? (mega ? 'boom' : 'fire') : 'zap');
      if (mega) {
        triggerShockwave(toWorldX(F.x + F.face * 120), toWorldY(175), 0.15, '#ff7820', 4.5);
        shake = 10;
      }
      shots.push({
        x: F.x + F.face * 155,
        y: 175,
        v: F.face * (isFire ? (mega ? 18.5 : 17.5) : 22.5),
        o: F,
        m: F.move,
        mega,
        mesh: createShotMesh(isFire ? 'fire' : 'lightning', F.face, mega),
      });
    } else if (F.move.skyStrike) {
      F.shotFired = true;
      sfx('skyWarn');
      skyStrikes.push({ x: P.x, t: 38, maxT: 38, o: F, m: F.move });
    }
  }

  // Update Shura's interactive Sky Lightning telegraphs!
  if (skyStrikes.length > 0) {
    const sk = skyStrikes[0];
    sk.t--;
    const wx = toWorldX(sk.x);
    skySigilGroup.position.x = wx;
    const prog = 1 - sk.t / sk.maxT;
    sigilOuter.material.opacity = 0.45 + prog * 0.55;
    sigilInner.material.opacity = 0.55 + prog * 0.45;
    sigilOuter.scale.setScalar(1.25 - prog * 0.45);
    sigilInner.rotation.z += 0.22;
    if (sk.t % 4 === 0) spawnBurst3D(wx, 0.08, 0, '#62d4ff', 4, 1.8, -0.3, 0.20, 0.2, 0.4);
    if (sk.t <= 0) {
      // STRIKE FROM THE STORM SKY!
      fireLightningBolt(skyBolts[0], wx + rnd(-0.35, 0.35), 6.2, 0, wx, 0.05, 0, 0.42);
      fireLightningBolt(skyBolts[1], wx + rnd(-0.25, 0.25), 6.0, 0.15, wx, 0.05, 0, 0.32);
      triggerShockwave(wx, 0.35, 0, '#62d4ff', 4.6);
      spawnBurst3D(wx, 0.35, 0, '#8ce8ff', 65, 5.2, 0.5, 0.26);
      thunderFlash = 0.7; shake = 14; sfx('thunder'); sfx('zap');
      if (!over && Math.abs(P.x - sk.x) < 125 && P.y < 140) {
        land(sk.o, P, sk.m);
      }
      skyStrikes.shift();
      if (skyStrikes.length === 0) {
        sigilOuter.material.opacity = 0;
        sigilInner.material.opacity = 0;
      }
    }
  }

  // Interactive Mid-Air Projectile Clash (Kaizan Bola Api vs Shura Tombak Petir!)
  if (shots.length >= 2) {
    for (let a = 0; a < shots.length; a++) {
      for (let b = a + 1; b < shots.length; b++) {
        if (shots[a].o !== shots[b].o && Math.abs(shots[a].x - shots[b].x) < 115) {
          const cx = toWorldX((shots[a].x + shots[b].x) * 0.5);
          const cy = toWorldY(175);
          spawnBurst3D(cx, cy, 0.1, '#ff942e', 55, 5.5, 0.3, 0.28);
          spawnBurst3D(cx, cy, 0.1, '#58d0ff', 55, 5.5, 0.3, 0.28);
          triggerShockwave(cx, cy, 0.1, '#ff942e', 5.8);
          triggerShockwave(cx, cy, 0.1, '#58d0ff', 4.2);
          sfx('clash');
          showCallout(0, 'BENTROK!', 52);
          showCallout(1, 'BENTROK!', 52);
          flash = 0.42; shake = 14; stop = 7;
          shots[a].dead = shots[b].dead = true;
        }
      }
    }
  }

  // Update Projectiles (Flying Roaring Fireball / Mega Fire Meteor / Lightning Spear!)
  shots = shots.filter((q) => {
    if (q.dead) { disposeShotMesh(q.mesh); return false; }
    q.x += q.v;
    const wx = toWorldX(q.x), wy = toWorldY(q.y);
    q.mesh.position.set(wx, wy, 0.08);
    if (q.mesh.userData.kind === 'fire') {
      q.mesh.userData.ring1.rotation.x += 0.24;
      q.mesh.userData.ring1.rotation.y += 0.28;
      q.mesh.userData.ring2.rotation.y -= 0.30;
      q.mesh.userData.ring2.rotation.z += 0.20;
      spawnBurst3D(wx - Math.sign(q.v) * 0.28, wy, 0.08, q.mega ? '#ff6414' : '#ff922e', q.mega ? 6 : 4, q.mega ? 2.4 : 1.7, 0.05, q.mega ? 0.34 : 0.26, 0.20, 0.44);
    } else {
      const arr = q.mesh.userData.arcArr, dir = q.mesh.userData.face;
      for (let i = 0; i < 12; i++) {
        const k = i / 11;
        arr[i * 3] = (0.55 - k * 1.45) * dir;
        arr[i * 3 + 1] = rnd(-0.24, 0.24);
        arr[i * 3 + 2] = rnd(-0.18, 0.18);
      }
      q.mesh.userData.arcGeo.attributes.position.needsUpdate = true;
      spawnBurst3D(wx - Math.sign(q.v) * 0.28, wy, 0.08, '#62d4ff', 3, 1.7, 0.05, 0.22, 0.15, 0.32);
    }
    const t = q.o === P ? E : P;
    const hitRange = q.mega ? 125 : 104;
    const hitHeight = q.mega ? 225 : 188;
    if (!over && Math.abs(t.x - q.x) < hitRange && t.y < hitHeight) {
      spawnBurst3D(wx, wy, 0.16, q.o === P ? '#ff7c20' : '#58d0ff', q.mega ? 95 : 55, q.mega ? 6.4 : 4.5, 0.4, q.mega ? 0.36 : 0.28);
      triggerShockwave(wx, wy, 0.16, q.o === P ? '#ff8a2a' : '#58d0ff', q.mega ? 6.5 : 4.4);
      land(q.o, t, q.m);
      disposeShotMesh(q.mesh);
      return false;
    }
    if (q.x < -120 || q.x > W + 120) { disposeShotMesh(q.mesh); return false; }
    return true;
  });

  if (!over) {
    strike(P, E); strike(E, P);
    const gap = E.x - P.x;
    if (Math.abs(gap) < 185 && Math.abs(P.y - E.y) < 190) {
      const push = ((185 - Math.abs(gap)) / 2) * (Math.sign(gap) || 1);
      P.x -= push; E.x += push;
    }
    if (P.hp <= 0 || E.hp <= 0 || --clock <= 0) {
      over = 1; sfx('gong');
      clearEffects();
      triggerStormThunder(toWorldX((P.x + E.x) * 0.5));
      const w = P.hp >= E.hp ? 0 : 1;
      wins[w]++; P.win = w === 0; E.win = w === 1;
    }
  } else if (++over > 230) {
    if (wins[0] > 1 || wins[1] > 1) { setMode('menu'); reset(); }
    else reset();
  }
}

// ===== Sync 3D Fighters, Camera, Environment & Forged HUD =====
function desiredAnim(F) {
  if ((over && F.hp <= 0) || F.knockdown > 0) return 'ko';
  if (over && F.win) return 'victory';
  const m = F.move;
  if (m) {
    const wind = m.pose === 'kick' ? 'windk' : 'windp';
    if (m.shot || m.skyStrike) return F.f > 4 ? 'special' : 'windp';
    if (m.dive) return F.f < m.s ? 'jump' : 'punch';
    if (m.flyKick) return F.f < m.s ? 'jump' : 'kick';
    if (m.uppercut) return F.f < m.s ? 'windp' : 'punch';
    if (m.slide) return F.f < m.s ? 'windk' : 'kick';
    if (F.f <= m.s - 2) return wind;
    if (F.f <= m.s + m.a + 7) return m.pose;
    if (F.f <= m.s + m.a + m.r - 4) return wind;
    return 'idle';
  }
  if (F.stun) return F.block ? 'block' : 'hit';
  if (F.y > 0) return 'jump';
  if (F.crouch || (F.block && F === E && ai.down)) return 'crouch';
  if (F.block) return 'block';
  if (tick - F.moving < 4) {
    return F.rig?.isPoseRig
      ? ['walk1', 'idle', 'walk2', 'idle'][Math.floor(F.walk / 1.6) % 4]
      : 'walk';
  }
  return 'idle';
}

function syncFighter3D(F, dt) {
  const rig = F.rig;
  if (!rig) return;
  const wx = toWorldX(F.x), wy = toWorldY(F.y);
  const anim = desiredAnim(F);
  const m = F.move;
  if (!cut) playAnim(rig, anim, 0.08);

  if (rig.isPoseRig) {
    const breathe = anim === 'idle' ? Math.sin(tick * 0.085 + (F.isP1 ? 0 : 1.7)) * 0.012 : 0;
    const walkHop = (anim === 'walk1' || anim === 'walk2') && !F.y ? Math.abs(Math.sin(F.walk)) * 0.035 : 0;

    let scaleY = (anim === 'crouch' || m?.low) ? 0.88 : 1.0;
    let rotZ = 0;
    let extraYaw = 0;
    if (m?.uppercut && F.f >= m.s) {
      rotZ = 0.24;
      scaleY = 1.06;
      extraYaw = 0.22;
    } else if (m?.slide && F.f >= m.s) {
      scaleY = 0.72;
      rotZ = 0.36;
    } else if (m?.dive && F.f >= m.s) {
      rotZ = -0.52;
    } else if (m?.flyKick && F.f >= m.s) {
      rotZ = -0.24;
    } else if (m && (anim === 'punch' || anim === 'special')) {
      rotZ = -0.06;
    } else if (anim === 'hit') {
      rotZ = 0.08;
    }

    const baseYaw = F.face > 0 ? (0.05 + extraYaw) : (Math.PI - 0.05 - extraYaw);
    rig.root.position.set(wx, wy + walkHop, 0);
    rig.root.rotation.set(0, baseYaw, rotZ);
    rig.root.scale.set(1, scaleY * (1 + breathe), 1);
  } else {
    rig.root.position.set(wx, wy, 0);
    rig.root.rotation.set(0, F.face > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    rig.root.scale.set(1, 1, 1);
    rig.mixer.update(dt);
  }

  rig.shadowDisc.position.set(wx, 0.012, 0);
  rig.shadowDisc.scale.setScalar(Math.max(0.45, 1 - wy * 0.25));

  if (mode === 'fight' && !cut && F.move && F.move.cost && F.f <= F.move.s + F.move.a) {
    spawnBurst3D(wx, wy + 1.15, 0, F === P ? '#ff6a2a' : '#52ccff', 3, 2.0, 0.15, 0.24, 0.2, 0.42);
    rig.auraLight.intensity = 4.4;
  } else {
    rig.auraLight.intensity = 1.45;
  }

  if (rig.hitFlash > 0) {
    rig.hitFlash = Math.max(0, rig.hitFlash - dt * 5.5);
    setHitFlash(rig, rig.hitFlash);
  }
}

function updateCamera(dt) {
  const lerp = 1 - Math.exp(-dt * 7.5);
  if (mode === 'menu') {
    const a = tick * 0.004;
    _targetPos.set(Math.sin(a) * 1.45, 1.55 + Math.sin(a * 0.7) * 0.10, 6.2 + Math.cos(a) * 0.45);
    _targetLook.set(0, 1.42, -0.8);
  } else if (mode === 'vs') {
    const p = 1 - vsT / 150;
    if (p < 0.45) {
      const k = p / 0.45;
      _targetPos.set(toWorldX(P.x) + 0.55 - k * 0.18, 1.46, 2.35);
      _targetLook.set(toWorldX(P.x), 1.38, 0);
      if (Math.random() < 0.45) spawnBurst3D(toWorldX(P.x), 1.3, 0, '#ff7a2a', 2, 1.6, 0.2);
    } else if (p < 0.85) {
      const k = (p - 0.45) / 0.4;
      _targetPos.set(toWorldX(E.x) - 0.55 + k * 0.18, 1.46, 2.35);
      _targetLook.set(toWorldX(E.x), 1.38, 0);
      if (Math.random() < 0.45) spawnBurst3D(toWorldX(E.x), 1.3, 0, '#5ec8ff', 2, 1.6, 0.2);
    } else {
      _targetPos.set(0, 1.52, 6.2);
      _targetLook.set(0, 1.38, -0.5);
    }
  } else if (cut) {
    const ax = toWorldX(cut.A.x), vx = toWorldX(cut.V.x), dir = cut.A.face;
    if (cut.t < 65) {
      const ang = (cut.t / 65) * 0.36 * dir;
      _targetPos.set(ax + Math.sin(ang) * 2.4, 1.45, Math.cos(ang) * 2.5);
      _targetLook.set(ax, 1.24, 0);
    } else if (cut.t < 105) {
      _targetPos.set((ax + vx) * 0.5 - dir * 0.9, 1.42, 3.2);
      _targetLook.set((ax + vx) * 0.5, 1.20, 0);
    } else {
      const k = (cut.t - 105) / 90;
      _targetPos.set(vx + dir * (1.0 + k * 0.8), 1.55 + k * 0.2, 3.3 + k * 1.2);
      _targetLook.set(vx, 0.98, 0);
    }
  } else {
    const midX = toWorldX((P.x + E.x) / 2) * 0.72;
    const span = Math.abs(toWorldX(P.x) - toWorldX(E.x));
    const dist = Math.max(5.1, Math.min(6.7, 3.6 + span * 0.65));
    const angleShift = dynamicCam ? Math.sin(midX * 0.45) * 1.25 : midX * 0.14;
    const height = dynamicCam ? 1.72 : 1.50;
    _targetPos.set(midX + angleShift, height, dist);
    _targetLook.set(midX * 0.85, 1.38, -0.6);
  }

  camPos.lerp(_targetPos, mode === 'vs' ? 0.18 : lerp);
  camTarget.lerp(_targetLook, mode === 'vs' ? 0.22 : lerp);
  const sx = shake > 0.2 ? rnd(-shake, shake) * 0.014 : 0;
  const sy = shake > 0.2 ? rnd(-shake, shake) * 0.014 : 0;
  camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
  camera.lookAt(camTarget);
}

function announce(txt) {
  if (!txt) announceEl.classList.remove('show');
  else { announceEl.textContent = txt; announceEl.classList.add('show'); }
}

function updateHud(dt) {
  if (mode !== 'fight' || !P || !E) return;
  const fighters = [P, E];
  for (let i = 0; i < 2; i++) {
    const F = fighters[i];
    // Smooth delayed crimson damage trail
    if (hpTrail[i] > F.hp) {
      hpTrail[i] = Math.max(F.hp, hpTrail[i] - dt * 260);
    } else {
      hpTrail[i] = F.hp;
    }
    const pct = (F.hp / 1000) * 100;
    hpEl[i].style.width = `${pct}%`;
    hpEl[i].classList.toggle('low', pct <= 25);
    hpTrailEl[i].style.width = `${(hpTrail[i] / 1000) * 100}%`;
    hpNumEl[i].textContent = Math.ceil(F.hp);
    portEl[i].classList.toggle('hurt', hurtTimer[i] > 0);

    winsEl[i].forEach((pip, k) => pip.classList.toggle('won', k < wins[i]));
    meterEl[i].forEach((seg, k) => {
      seg.style.width = `${Math.max(0, Math.min(1, F.meter / 25 - k)) * 100}%`;
    });
    const full = F.meter >= 100;
    meterBoxEl[i].classList.toggle('full', full);
    if (i === 0) {
      meterHintEl[0].textContent = full ? 'I: NERAKA MERAH SIAP!' : F.meter >= 25 ? 'S,S,L: METEOR API SIAP' : 'L: BOLA API | S,S+J/K';
      meterHintEl[0].classList.toggle('meter-ready', F.meter >= 25);
    } else {
      meterHintEl[1].textContent = full ? 'BADAI BIRU SIAP!' : F.meter >= 25 ? 'PETIR SIAP' : 'TOMBAK / SAMBARAN';
      meterHintEl[1].classList.toggle('meter-ready', F.meter >= 25);
    }
  }

  const secs = Math.max(0, Math.ceil(clock / 60));
  clockEl.textContent = secs;
  clockEl.classList.toggle('urgent', secs <= 15);

  if (!cut) {
    if (over) announce(P.win ? 'KAIZAN MENANG' : 'SHURA MENANG');
    else if (clock > 98 * 60) announce(clock > 5910 ? `RONDE ${wins[0] + wins[1] + 1}` : 'BERTARUNG!');
    else announce('');
  }
}

function updateEnvironment(dt) {
  simTimeSec += dt;
  fireUniforms.uTime.value = simTimeSec;
  pillarUniforms.uTime.value = simTimeSec;
  rainUniforms.uTime.value = simTimeSec;
  particleUniforms.uTime.value = simTimeSec;

  // Vivid rising temple embers dancing upward from all 4 active braziers!
  for (let i = 0; i < 4; i++) {
    if (Math.random() < 0.72) {
      const b = BRAZIERS[i];
      spawnEmber3D(b[0], b[1], b[2], b[3]);
    }
  }
  // Raindrop floor splash mist spray on the wet courtyard stones
  if (Math.random() < 0.65) {
    spawnParticleRaw(rnd(-6.5, 6.5), 0.04, rnd(-2.5, 2.2), rnd(-0.4, 0.4), rnd(0.65, 1.35), rnd(-0.4, 0.4), 0.85, 1.05, 1.35, rnd(0.16, 0.30), 0.11, 1.3);
  }
  flushParticles();

  // Raindrop puddle ripples
  for (let i = 0; i < ripples.length; i++) {
    const rp = ripples[i];
    rp.t += dt * 1.45;
    if (rp.t >= 1) {
      rp.t = 0;
      rp.mesh.position.set(rnd(-6.8, 6.8), 0.014, rnd(-2.6, 2.0));
    }
    rp.mesh.scale.setScalar(0.5 + rp.t * 4.0);
    rp.mesh.material.opacity = (1 - rp.t) * 0.34;
  }

  // Drifting mist & flickering brazier firelights
  for (let i = 0; i < mistSprites.length; i++) {
    const m = mistSprites[i];
    m.sp.position.x = m.bx + Math.sin(simTimeSec * m.speed + m.phase) * 1.1;
  }
  for (let i = 0; i < brazierLights.length; i++) {
    const b = brazierLights[i];
    b.light.intensity = b.base + Math.sin(simTimeSec * 13 + b.phase) * 1.1 + (Math.random() - 0.5) * 0.7;
  }

  // Realistic Multi-Pulse 3D Sky Thunderstorm & Forked Lightning!
  if (stormLife > 0) {
    stormLife = Math.max(0, stormLife - dt);
    const k = stormLife / 0.62;
    // Double-pulse realistic lightning flicker (flash -> dip -> bright re-strike -> fade)
    let pulse = k > 0.72 ? 1.0 : k > 0.54 ? 0.25 : k > 0.32 ? 0.92 : (k / 0.32);
    if (stormRestrike > 0 && stormLife < stormRestrike) {
      stormRestrike = 0;
      thunderFlash = Math.max(thunderFlash, 0.88);
    }
    stormBoltMat.opacity = pulse;
    stormRibbonMat.opacity = pulse;
    stormGlow.material.opacity = pulse * 0.9;
  } else {
    stormBoltMat.opacity = 0;
    stormRibbonMat.opacity = 0;
    stormGlow.material.opacity = 0;
  }

  if (thunderFlash > 0) {
    thunderLight.intensity = thunderFlash * 6.8;
    rainUniforms.uThunder.value = thunderFlash;
    thunderFlash = Math.max(0, thunderFlash - dt * 2.6);
  } else {
    thunderLight.intensity = 0;
    rainUniforms.uThunder.value = 0;
  }

  // Update 3D Shockwave Rings
  for (let i = 0; i < shockRings.length; i++) {
    const s = shockRings[i];
    if (s.t > 0) {
      s.t = Math.max(0, s.t - dt * 3.0);
      s.mesh.scale.setScalar(0.5 + (1 - s.t) * s.maxScale);
      s.mesh.lookAt(camera.position);
      s.mesh.material.opacity = s.t * 0.85;
    } else s.mesh.material.opacity = 0;
  }

  // Update 3D Slash Arcs
  for (let i = 0; i < slashArcs.length; i++) {
    const s = slashArcs[i];
    if (s.t > 0) {
      s.t = Math.max(0, s.t - dt * 6.5);
      s.mesh.rotation.z += s.spin * dt;
      s.mesh.material.opacity = s.t * 0.92;
    } else s.mesh.material.opacity = 0;
  }

  // Update 3D Guard Shield Flash
  if (guardT > 0) {
    guardT = Math.max(0, guardT - dt * 5.2);
    guardShield.scale.setScalar(0.8 + (1 - guardT) * 0.55);
    guardShield.material.opacity = guardT * 0.85;
  } else guardShield.material.opacity = 0;

  // Update Jagged 3D Sky Lightning Bolts
  for (let i = 0; i < skyBolts.length; i++) {
    const b = skyBolts[i];
    if (b.t > 0) {
      b.t = Math.max(0, b.t - dt * 4.5);
      b.line.material.opacity = b.t;
    } else b.line.material.opacity = 0;
  }

  // Screen flash (cool storm-blue tint on thunder, warm white on impact!)
  const stormTint = thunderFlash * 0.18;
  if (flash > 0.01) {
    flashEl.style.background = '#fff';
    flashEl.style.opacity = flash.toFixed(2);
    flash = Math.max(0, flash - dt * 2.8);
  } else if (stormTint > 0.01) {
    flashEl.style.background = '#b8daff';
    flashEl.style.opacity = stormTint.toFixed(2);
  } else {
    flashEl.style.opacity = '0';
  }
}

// ===== Difficulty UI Binding =====
function applyDifficulty(key) {
  if (!DIFFICULTIES[key]) return;
  difficultyKey = key;
  localStorage.setItem('kvs_diff', key);
  const cfg = DIFFICULTIES[key];
  diffLabelEl.textContent = cfg.label;
  diffDescEl.textContent = cfg.desc;
  hudSubEl.textContent = cfg.label;
  diffBtns.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.diff === key)));
}
diffBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    audioInit(); sfx('click');
    applyDifficulty(btn.dataset.diff);
  });
});
applyDifficulty(difficultyKey);

// ===== Input Handling (with Multi-Tap Combo Buffer & Kombo Drawer!) =====
function press(k, on) {
  keys[k] = on;
  if (on && mode === 'fight') {
    recordDirTap(k);
    if (k === 'j' || k === 'k' || k === 'l' || k === 'i') {
      queue = { k: resolvePlayerMove(k), t: 10 };
    }
  }
}
function setComboDrawer(open) {
  comboDrawer.classList.toggle('open', open);
  comboBtn.setAttribute('aria-expanded', String(open));
}
function toggleCameraMode() {
  dynamicCam = !dynamicCam;
  camBtn.textContent = dynamicCam ? 'Kamera: 3D Dinamis' : 'Kamera: 2.5D';
  sfx('click');
}
function returnToMenu() {
  sfx('click');
  setComboDrawer(false);
  wins = [0, 0];
  setMode('menu');
  reset();
}

addEventListener('pointerdown', audioInit);
addEventListener('keydown', (e) => {
  audioInit();
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleMute(); return; }
  if (k === 'c') { toggleCameraMode(); return; }
  if (k === 'escape') {
    if (comboDrawer.classList.contains('open')) {
      setComboDrawer(false);
    } else if (howEl.classList.contains('open')) {
      howEl.classList.remove('open');
      helpBtn.setAttribute('aria-expanded', 'false');
    } else if (mode === 'fight' || mode === 'vs') {
      returnToMenu();
    }
    return;
  }
  if (!e.repeat) press(k, true);
});
addEventListener('keyup', (e) => press(e.key.toLowerCase(), false));
addEventListener('blur', () => { keys = {}; });

document.querySelectorAll('[data-k]').forEach((el) => {
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); audioInit(); press(el.dataset.k, true); });
  const up = () => press(el.dataset.k, false);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointerleave', up);
  el.addEventListener('pointercancel', up);
});

document.getElementById('new').addEventListener('click', (e) => {
  e.currentTarget.blur(); audioInit(); sfx('boom');
  wins = [0, 0]; reset(); vsT = 150; setMode('vs');
});
comboBtn.addEventListener('click', (e) => {
  e.currentTarget.blur(); audioInit(); sfx('click');
  setComboDrawer(!comboDrawer.classList.contains('open'));
});
comboCloseBtn.addEventListener('click', () => { audioInit(); sfx('click'); setComboDrawer(false); });
backMenuBtn.addEventListener('click', (e) => { e.currentTarget.blur(); audioInit(); returnToMenu(); });
camBtn.addEventListener('click', (e) => { e.currentTarget.blur(); audioInit(); toggleCameraMode(); });
sndBtn.addEventListener('click', (e) => { e.currentTarget.blur(); audioInit(); toggleMute(); });
helpBtn.addEventListener('click', () => {
  audioInit(); sfx('click');
  const open = howEl.classList.toggle('open');
  helpBtn.setAttribute('aria-expanded', String(open));
});
document.addEventListener('visibilitychange', () => {
  if (AC) document.hidden ? AC.suspend() : AC.resume();
});
addEventListener('resize', () => {
  const pr = Math.min(window.devicePixelRatio, 1.5);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio(pr);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloomPass.setSize(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5));
  particleUniforms.uScale.value = 390 * pr;
});

// ===== Main 60 Hz Fixed-Step + Optimized WebGL Render Loop =====
let lastTime = 0, acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const rawDt = Math.min(0.05, lastTime ? (now - lastTime) / 1000 : 1 / 60);
  lastTime = now;

  const timeScale = over > 0 && over < 45 ? 0.35 : 1.0;
  acc += rawDt * 1000 * timeScale;
  while (acc >= 1000 / 60) {
    acc -= 1000 / 60;
    tick++;
    step();
    ambient();
    shake *= 0.85;
  }

  const dt = rawDt * timeScale;
  if (P && E) { syncFighter3D(P, dt); syncFighter3D(E, dt); }
  updateEnvironment(dt);
  updateCamera(rawDt);
  updateHud(rawDt);
  composer.render();
}

// ===== Boot =====
loadAllAssets()
  .then(() => {
    reset();
    bolt = 90; // dramatic opening sky lightning strike ~1.5s after entering!
    overlay.classList.add('hidden');
    requestAnimationFrame(loop);
  })
  .catch((err) => {
    console.error('Gagal memuat aset 3D GLB:', err);
    loadStatus.textContent = 'Gagal memuat model 3D GLB.';
    loadError.style.display = 'block';
    loadError.innerHTML =
      `${err.message || 'Pastikan file .glb tersedia di folder assets/models/.'}` +
      `<code>python -m http.server 8000</code>` +
      `Lalu buka <strong>http://localhost:8000</strong> di browser (atau jalankan <strong>start-local.bat</strong>).`;
  });
