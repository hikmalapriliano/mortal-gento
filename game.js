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

// ===== 5-Fighter Roster Definitions (100% Distinct Elemental Kits & VFX!) =====
function buildRosterMoves(cfg) {
  return {
    j:          { name: cfg.jName, s: 5, a: 4, r: 10, dmg: cfg.jDmg, hs: 18, bs: 11, reach: 315, into: ['j2', 'k', 'l', 'uppercut', 'slide_kick', 'ex', 'i'], pose: 'punch' },
    j2:         { name: cfg.j2Name, s: 5, a: 4, r: 12, dmg: cfg.jDmg + 14, hs: 22, bs: 13, reach: 345, into: ['k', 'l', 'uppercut', 'slide_kick', 'ex', 'i'], pose: 'punch', dash: 7 },
    k:          { name: cfg.kName, s: 10, a: 5, r: 17, dmg: cfg.kDmg, hs: 26, bs: 16, reach: 375, into: ['l', 'ex', 'uppercut', 'i'], pose: 'kick' },
    low_j:      { name: 'PUKULAN BAWAH', s: 4, a: 4, r: 9, dmg: 38, hs: 17, bs: 10, reach: 300, into: ['low_k', 'k', 'uppercut', 'l'], pose: 'punch', low: true },
    low_k:      { name: 'TENDANGAN BAWAH', s: 8, a: 5, r: 14, dmg: 68, hs: 22, bs: 13, reach: 350, into: ['l', 'ex', 'uppercut'], pose: 'kick', low: true },
    uppercut:   { name: cfg.upName, s: 6, a: 12, r: 22, dmg: 126, hs: 38, bs: 18, reach: 335, into: ['sky_slam', 'i'], pose: 'punch', uppercut: true, launchVy: 18.5, callout: true },
    slide_kick: { name: cfg.slideName, s: 7, a: 14, r: 18, dmg: 104, hs: 34, bs: 15, reach: 345, into: ['uppercut', 'l'], pose: 'kick', slide: true, knockdown: 34, callout: true },
    l:          { ...cfg.specL, cost: 0, into: ['i'], pose: 'special', callout: true },
    ex:         { ...cfg.specEx, cost: 25, into: [], pose: 'special', callout: true },
    sky_slam:   { name: cfg.diveName, s: 10, a: 18, r: 18, dmg: 135, hs: 36, bs: 18, reach: 355, into: ['l'], pose: 'punch', airOk: true, dive: true, callout: true },
    fly_kick:   { name: cfg.flyName, s: 8, a: 16, r: 18, dmg: 118, hs: 32, bs: 16, reach: 370, into: ['l'], pose: 'kick', airOk: true, flyKick: true, callout: true },
    air_j:      { name: 'SERANGAN UDARA', s: 4, a: 8, r: 10, dmg: 65, hs: 22, bs: 12, reach: 330, into: ['air_k'], pose: 'punch', airOk: true },
    air_k:      { name: 'TENDANGAN UDARA', s: 6, a: 10, r: 12, dmg: 85, hs: 26, bs: 14, reach: 365, into: [], pose: 'kick', airOk: true },
    i:          { name: cfg.ultName, s: 16, a: 8, r: 36, dmg: 300, hs: 60, bs: 22, reach: 430, cost: 100, into: [], pose: 'kick', dash: 9, ultStyle: cfg.ultStyle },
  };
}

const ROSTER_ORDER = ['kaizan', 'shura', 'nilam', 'sekar', 'gada'];
const ROSTER = {
  kaizan: {
    id: 'kaizan', name: 'KAIZAN', element: 'Api Neraka', role: 'Petarung Seimbang',
    color: '#ff6e24', hiColor: '#ffd66b', hex: 0xff6e24,
    portrait: 'assets/portrait-kaizan.png', model: 'assets/models/kaizan.glb',
    maxHp: 1000, speed: 6.0, kitSummary: 'Bola Api | Meteor Api | Neraka Merah',
    lLabel: 'Bola Api', exLabel: 'Meteor Api', ultLabel: 'Neraka Merah',
    moves: buildRosterMoves({
      jName: 'PUKULAN BARA', j2Name: 'SILANG BARA', kName: 'TENDANGAN API', jDmg: 42, kDmg: 92,
      upName: 'PUKULAN NAGA NAIK!', slideName: 'SAPUAN BARA!',
      diveName: 'HANTAMAN METEOR!', flyName: 'TENDANGAN TOPAN!',
      ultName: 'NERAKA MERAH', ultStyle: 'fire_pillar',
      specL:  { name: 'BOLA API!', s: 11, a: 6, r: 20, dmg: 105, hs: 28, bs: 15, reach: 420, cd: 38, shot: 'fire' },
      specEx: { name: 'METEOR API NERAKA!', s: 14, a: 7, r: 24, dmg: 175, hs: 38, bs: 22, reach: 450, shot: 'fire', mega: true },
    }),
  },
  shura: {
    id: 'shura', name: 'SHURA', element: 'Badai Petir', role: 'Pengendali Jarak',
    color: '#3bb8ff', hiColor: '#a6ecff', hex: 0x4ec4ff,
    portrait: 'assets/portrait-shura.png', model: 'assets/models/shura.glb',
    maxHp: 980, speed: 6.3, kitSummary: 'Tombak Petir | Sambaran Langit | Badai Biru',
    lLabel: 'Tombak Petir', exLabel: 'Sambaran Langit', ultLabel: 'Badai Biru',
    moves: buildRosterMoves({
      jName: 'TEBASAN KILAT', j2Name: 'SILANG PETIR', kName: 'TENDANGAN BADAI', jDmg: 40, kDmg: 88,
      upName: 'TUSUKAN PETIR NAIK!', slideName: 'LUNCURAN BAYANGAN!',
      diveName: 'HANTAMAN KILAT!', flyName: 'TENDANGAN BADAI!',
      ultName: 'BADAI BIRU', ultStyle: 'sky_storm',
      specL:  { name: 'TOMBAK PETIR!', s: 11, a: 6, r: 20, dmg: 102, hs: 28, bs: 15, reach: 420, cd: 38, shot: 'spear' },
      specEx: { name: 'SAMBARAN LANGIT!', s: 14, a: 6, r: 26, dmg: 132, hs: 34, bs: 18, reach: 0, skyStrike: true },
    }),
  },
  nilam: {
    id: 'nilam', name: 'NILAM', element: 'Bulan Bayangan', role: 'Pembunuh Kilat',
    color: '#b45cff', hiColor: '#ebd0ff', hex: 0xb45cff,
    portrait: 'assets/portrait-nilam.png', model: 'assets/models/nilam.glb',
    maxHp: 940, speed: 6.8, kitSummary: 'Sabit Bulan | Teleport Bayangan | Gerhana Abadi',
    lLabel: 'Sabit Bulan', exLabel: 'Teleport Bayangan', ultLabel: 'Gerhana Abadi',
    moves: buildRosterMoves({
      jName: 'CAKAR BAYANGAN', j2Name: 'SENGATAN BULAN', kName: 'TENDANGAN SABIT', jDmg: 39, kDmg: 86,
      upName: 'CAKAR GERHANA!', slideName: 'GESERAN BAYANGAN!',
      diveName: 'TERJANGAN BULAN!', flyName: 'TENDANGAN GERHANA!',
      ultName: 'GERHANA ABADI', ultStyle: 'lunar_eclipse',
      specL:  { name: 'SABIT BULAN!', s: 10, a: 6, r: 20, dmg: 96, hs: 26, bs: 14, reach: 420, cd: 42, shot: 'crescent' },
      specEx: { name: 'TELEPORTASI BAYANGAN!', s: 9, a: 10, r: 20, dmg: 148, hs: 36, bs: 18, reach: 340, teleport: true },
    }),
  },
  sekar: {
    id: 'sekar', name: 'SEKAR', element: 'Giok Kembar', role: 'Kombo Cepat',
    color: '#22d478', hiColor: '#a6ffd0', hex: 0x22d478,
    portrait: 'assets/portrait-sekar.png', model: 'assets/models/sekar.glb',
    maxHp: 960, speed: 6.5, kitSummary: 'Belati Kembar | Badai Daun Giok | Seribu Belati',
    lLabel: 'Belati Kembar', exLabel: 'Badai Daun Giok', ultLabel: 'Seribu Belati',
    moves: buildRosterMoves({
      jName: 'TEBASAN GIOK', j2Name: 'SILANG BELATI', kName: 'TENDANGAN ANGIN', jDmg: 41, kDmg: 88,
      upName: 'TEBASAN NAGA GIOK!', slideName: 'SAYATAN RENDAH!',
      diveName: 'HUJAMAN BELATI!', flyName: 'PUTARAN GIOK!',
      ultName: 'SERIBU BELATI', ultStyle: 'jade_blades',
      specL:  { name: 'BELATI KEMBAR!', s: 9, a: 8, r: 20, dmg: 64, hs: 22, bs: 12, reach: 420, cd: 40, shot: 'twin_dagger' },
      specEx: { name: 'BADAI DAUN GIOK!', s: 13, a: 7, r: 24, dmg: 155, hs: 38, bs: 20, reach: 440, shot: 'cyclone', launchVy: 15.5 },
    }),
  },
  gada: {
    id: 'gada', name: 'GADA', element: 'Bumi Singa', role: 'Tank Zirah Titan',
    color: '#e8a832', hiColor: '#ffe38c', hex: 0xe8a832,
    portrait: 'assets/portrait-gada.png', model: 'assets/models/gada.glb',
    maxHp: 1140, speed: 5.2, kitSummary: 'Gelombang Bumi | Auman Singa | Amukan Raja',
    lLabel: 'Gelombang Bumi', exLabel: 'Auman Singa', ultLabel: 'Amukan Raja Singa',
    moves: buildRosterMoves({
      jName: 'TINJU BESI', j2Name: 'HANTAMAN SINGA', kName: 'TENDANGAN BATU', jDmg: 48, kDmg: 102,
      upName: 'HANTAMAN TITAN!', slideName: 'TENDANGAN GEMPA!',
      diveName: 'HEMPASAN GUNUNG!', flyName: 'TERJANGAN SINGA!',
      ultName: 'AMUKAN RAJA SINGA', ultStyle: 'lion_quake',
      specL:  { name: 'GELOMBANG BUMI!', s: 13, a: 6, r: 22, dmg: 115, hs: 32, bs: 16, reach: 420, cd: 44, shot: 'earthwave' },
      specEx: { name: 'AUMAN SINGA EMAS!', s: 11, a: 18, r: 22, dmg: 172, hs: 40, bs: 22, reach: 370, lionCharge: true, knockdown: 36 },
    }),
  },
};

// ===== 4-Tier Difficulty Presets =====
const DIFFICULTIES = {
  easy:   { label: 'MUDAH',  desc: 'AI santai, jarang menangkis & jarang jurus. Cocok latihan combo.', thinkMin: 26, thinkMax: 46, blockRate: 0.18, atkRate: 0.34, specialRate: 0.16, exRate: 0.12, comboRate: 0.15, antiAir: 0.10, dmgMult: 0.80 },
  normal: { label: 'NORMAL', desc: 'AI seimbang, aktif memakai jurus elemen khas tiap karakter.', thinkMin: 14, thinkMax: 28, blockRate: 0.44, atkRate: 0.54, specialRate: 0.34, exRate: 0.35, comboRate: 0.42, antiAir: 0.30, dmgMult: 1.00 },
  hard:   { label: 'SULIT',  desc: 'AI agresif dengan tangkisan cepat, combo berantai, & jurus EX.', thinkMin: 8,  thinkMax: 17, blockRate: 0.66, atkRate: 0.72, specialRate: 0.52, exRate: 0.50, comboRate: 0.68, antiAir: 0.58, dmgMult: 1.06 },
  master: { label: 'MASTER', desc: 'Refleks kilat, anti-udara, punish presisi, dan tekanan nonstop.', thinkMin: 5,  thinkMax: 11, blockRate: 0.82, atkRate: 0.86, specialRate: 0.68, exRate: 0.60, comboRate: 0.85, antiAir: 0.80, dmgMult: 1.15 },
};
let difficultyKey = localStorage.getItem('kvs_diff');
if (!DIFFICULTIES[difficultyKey]) difficultyKey = 'normal';

let selectedIds = ['kaizan', 'shura'];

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
const hudImgEl = [document.getElementById('hud-img-p1'), document.getElementById('hud-img-p2')];
const hudNameEl = [document.getElementById('hud-name-p1'), document.getElementById('hud-name-p2')];
const vsNameEl = [document.getElementById('vs-name-p1'), document.getElementById('vs-name-p2')];
const stHeadEl = [document.getElementById('st-head-p1'), document.getElementById('st-head-p2')];
const meterTitleEl = [document.getElementById('meter-title-p1'), document.getElementById('meter-title-p2')];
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
const pauseBtn = document.getElementById('pause-btn');
const comboBtn = document.getElementById('combo-btn');
const comboDrawer = document.getElementById('combo-drawer');
const comboDrawerTitle = document.getElementById('combo-drawer-title');
const comboMoveList = document.getElementById('combo-move-list');
const comboCloseBtn = document.getElementById('combo-close');
const howEl = document.getElementById('how');
const helpBtn = document.getElementById('help');
const diffPanel = document.getElementById('diff-panel');
const diffLabelEl = document.getElementById('diff-label');
const diffDescEl = document.getElementById('diff-desc');
const diffBtns = [...document.querySelectorAll('.diff-btn')];
const modeBtns = [...document.querySelectorAll('.mode-btn')];
const mpImgEl = [document.getElementById('mp-img-p1'), document.getElementById('mp-img-p2')];
const mpNameEl = [document.getElementById('mp-name-p1'), document.getElementById('mp-name-p2')];
const mpElemEl = [document.getElementById('mp-elem-p1'), document.getElementById('mp-elem-p2')];
const openSelectBtn = document.getElementById('open-select-btn');
const selBackBtn = document.getElementById('sel-back-btn');
const selRandBtn = document.getElementById('sel-rand-btn');
const selFightBtn = document.getElementById('sel-fight-btn');
const selSubEl = document.getElementById('sel-sub');
const selLiveHintEl = document.getElementById('sel-live-hint');
const slotTabs = [document.getElementById('tab-slot-0'), document.getElementById('tab-slot-1')];
const fighterCards = [document.getElementById('card-p1'), document.getElementById('card-p2')];
const fcImgEl = [document.getElementById('fc-img-0'), document.getElementById('fc-img-1')];
const fcSlotEl = [document.getElementById('fc-slot-0'), document.getElementById('fc-slot-1')];
const fcNameEl = [document.getElementById('fc-name-0'), document.getElementById('fc-name-1')];
const fcMetaEl = [document.getElementById('fc-meta-0'), document.getElementById('fc-meta-1')];
const fcStatusEl = [document.getElementById('fc-status-0'), document.getElementById('fc-status-1')];
const stHpBarEl = [document.getElementById('st-hp-bar-0'), document.getElementById('st-hp-bar-1')];
const stHpValEl = [document.getElementById('st-hp-val-0'), document.getElementById('st-hp-val-1')];
const stAtkBarEl = [document.getElementById('st-atk-bar-0'), document.getElementById('st-atk-bar-1')];
const stAtkValEl = [document.getElementById('st-atk-val-0'), document.getElementById('st-atk-val-1')];
const stSpdBarEl = [document.getElementById('st-spd-bar-0'), document.getElementById('st-spd-bar-1')];
const stSpdValEl = [document.getElementById('st-spd-val-0'), document.getElementById('st-spd-val-1')];
const stExBarEl = [document.getElementById('st-ex-bar-0'), document.getElementById('st-ex-bar-1')];
const stExValEl = [document.getElementById('st-ex-val-0'), document.getElementById('st-ex-val-1')];
const fcKitLEl = [document.getElementById('fc-kit-l-0'), document.getElementById('fc-kit-l-1')];
const fcKitExEl = [document.getElementById('fc-kit-ex-0'), document.getElementById('fc-kit-ex-1')];
const fcKitUltEl = [document.getElementById('fc-kit-ult-0'), document.getElementById('fc-kit-ult-1')];
const rosterCardBtns = [...document.querySelectorAll('.roster-card')];
const posePreviewBtns = [...document.querySelectorAll('.pose-btn')];
const p2BadgeEls = [...document.querySelectorAll('[data-p2-badge]')];
const pauseModal = document.getElementById('pause-modal');
const pauseSubEl = document.getElementById('pause-sub');
const resumeBtn = document.getElementById('resume-btn');
const restartBtn = document.getElementById('restart-btn');
const pauseSelectBtn = document.getElementById('pause-select-btn');
const pauseComboBtn = document.getElementById('pause-combo-btn');
const touchToggleBtn = document.getElementById('touch-toggle-btn');
const gfxBtn = document.getElementById('gfx-btn');
const pauseMenuBtn = document.getElementById('pause-menu-btn');
const victoryModal = document.getElementById('victory-modal');
const vicTitleEl = document.getElementById('vic-title');
const vicScoreEl = document.getElementById('vic-score');
const rematchBtn = document.getElementById('rematch-btn');
const vicSelectBtn = document.getElementById('vic-select-btn');
const vicMenuBtn = document.getElementById('vic-menu-btn');
const dpadPad = document.getElementById('dpad-pad');
const tBtnL = document.getElementById('t-btn-l');
const tBtnEx = document.getElementById('t-btn-ex');
const tBtnUlt = document.getElementById('t-btn-ult');
const stComboEl = [document.getElementById('st-combo-p1'), document.getElementById('st-combo-p2')];
const stHitsEl = [document.getElementById('st-hits-p1'), document.getElementById('st-hits-p2')];
const stParryEl = [document.getElementById('st-parry-p1'), document.getElementById('st-parry-p2')];
const stSpecEl = [document.getElementById('st-spec-p1'), document.getElementById('st-spec-p2')];
// Online & WiFi Multiplayer Lobby DOM refs
const lanModal = document.getElementById('lan-modal');
const lanStatusBadge = document.getElementById('lan-status-badge');
const lanStatusText = document.getElementById('lan-status-text');
const lanTabHost = document.getElementById('lan-tab-host');
const lanTabJoin = document.getElementById('lan-tab-join');
const lanPaneHost = document.getElementById('lan-pane-host');
const lanPaneJoin = document.getElementById('lan-pane-join');
const lanHostIdle = document.getElementById('lan-host-idle');
const lanWaitingBox = document.getElementById('lan-waiting-box');
const lanCodeDisplay = document.getElementById('lan-code-display');
const lanUrlText = document.getElementById('lan-url-text');
const lanCopyBtn = document.getElementById('lan-copy-btn');
const lanCopyCodeBtn = document.getElementById('lan-copy-code-btn');
const lanWaitMsg = document.getElementById('lan-wait-msg');
const lanCancelBtn = document.getElementById('lan-cancel-btn');
const lanCreateBtn = document.getElementById('lan-create-btn');
const lanRoomsBox = document.getElementById('lan-rooms-box');
const lanRoomCount = document.getElementById('lan-room-count');
const lanRoomsList = document.getElementById('lan-rooms-list');
const lanJoinForm = document.getElementById('lan-join-form');
const lanCodeInput = document.getElementById('lan-code-input');
const lanJoinBtn = document.getElementById('lan-join-btn');
const lanFeedback = document.getElementById('lan-feedback');
const lanCloseBtn = document.getElementById('lan-close-btn');
const lanPill = document.getElementById('lan-pill');

// ===== Multiplayer State (Zero-Dependency MQTT-over-WSS Relay + Optional Local WiFi WS) =====
// Works 100% through Symmetric NAT / Mobile 4G CGNAT / Firewalls / GitHub Pages with zero .bat!
const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
const net = {
  ws: null,          // local lan-server.mjs WS (optional)
  mqtt: null,        // cloud MQTT-over-WSS client { ws, pubTopic, subTopic, brokerIdx, pub, close }
  transport: null,   // 'mqtt' | 'ws' | null
  available: false,  // true when local lan-server.mjs is running
  connecting: false,
  joinedDone: false,
  sessionId: 0,      // monotonic guard so stale events NEVER interfere with retries!
  myId: 'p_' + Math.random().toString(36).slice(2, 9),
  peerGid: null,     // active guest ID tracked by Host
  pingTimer: null,
  helloTimer: null,
  joinTimeout: null,
  lastPongAt: 0,
  pingMs: 0,
  role: null,        // 'host' (P1) | 'guest' (P2) | null
  roomCode: null,
  lanUrl: '',
  guestReady: false,
  remoteKeys: { a: false, d: false, w: false, s: false },
  remoteGuard: false,
  shotMap: new Map(),
  nextShotId: 1,
  lastInKey: '',
  snapTick: 0,
  interp: null,
  guestSky: null,
};
const isLanHost = () => net.joinedDone && net.role === 'host';
const isLanGuest = () => net.joinedDone && net.role === 'guest';
const isLanActive = () => net.joinedDone && (net.role === 'host' || net.role === 'guest');
const isLocalHostEnv = () => {
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
};
function netSend(obj, droppable = false) {
  if (net.transport === 'mqtt') {
    if (!net.mqtt || !net.mqtt.pubTopic) return false;
    return net.mqtt.pub(net.mqtt.pubTopic, obj, droppable);
  }
  if (net.ws && net.ws.readyState === WebSocket.OPEN) {
    net.ws.send(JSON.stringify(obj));
    return true;
  }
  return false;
}
function netEmitEv(k, args) {
  if (isLanHost() && (mode === 'fight' || mode === 'vs')) {
    netSend({ type: 'ev', k, a: args });
  }
}

// ===== WebGL Optimized Three.js Renderer, Post-Processing & Scene =====
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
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
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _tmpColor = new THREE.Color();

const composer = new EffectComposer(renderer);
composer.setPixelRatio(pixelRatio);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
  0.36, 0.50, 0.78
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ===== Custom Rainy-Temple IBL Environment Map =====
function buildTempleEnvironment() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0.0, '#101d34'); sky.addColorStop(0.32, '#1d3354');
  sky.addColorStop(0.50, '#111926'); sky.addColorStop(0.68, '#1a120d'); sky.addColorStop(1.0, '#07090f');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 256, 128);
  const moon = ctx.createRadialGradient(135, 26, 2, 135, 26, 38);
  moon.addColorStop(0, 'rgba(220,240,255,1)'); moon.addColorStop(0.35, 'rgba(130,175,230,0.5)'); moon.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = moon; ctx.fillRect(90, 0, 90, 68);
  for (const fx of [48, 128, 188, 222]) {
    const fg = ctx.createRadialGradient(fx, 70, 2, fx, 70, 28);
    fg.addColorStop(0, 'rgba(255,190,95,0.95)'); fg.addColorStop(0.4, 'rgba(255,110,30,0.45)'); fg.addColorStop(1, 'rgba(0,0,0,0)');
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

// ===== Real-Time Wet Courtyard Floor Reflector =====
const wetReflector = new Reflector(new THREE.PlaneGeometry(24, 14), {
  clipBias: 0.003, textureWidth: 512, textureHeight: 256, color: 0x62738c,
});
wetReflector.rotation.x = -Math.PI / 2;
wetReflector.position.set(0, -0.008, -1.5);
scene.add(wetReflector);

// ===== Dramatic Cinema Lighting =====
scene.add(new THREE.HemisphereLight(0x6c94cc, 0x26180f, 0.72));
const moonLight = new THREE.DirectionalLight(0x9ac6ff, 1.75);
moonLight.position.set(-4.0, 11.5, 6.0);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
moonLight.shadow.camera.left = -6.8; moonLight.shadow.camera.right = 6.8;
moonLight.shadow.camera.top = 5.5; moonLight.shadow.camera.bottom = -2.5;
moonLight.shadow.camera.near = 2; moonLight.shadow.camera.far = 24;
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

// ===== Procedural GLSL Shaders (Temple Fire, Molten Fireball, Jade Cyclone!) =====
const fireUniforms = { uTime: { value: 0 }, uOpacity: { value: 1.0 } };
const fireMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: fireUniforms,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform float uTime; uniform float uOpacity; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){
      vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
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

const BRAZIERS = [
  [-6.13, 0.95, -2.37, 0.85, true],
  [-0.18, 1.06, -4.37, 0.72, true],
  [3.87, 2.01, -3.16, 0.44, true],
  [6.59, 2.14, -2.32, 0.46, true],
  [6.23, 1.57, -3.55, 0.50, false],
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

// ===== GPU-Animated Tapered 3D Slanted Night Rain =====
const RAIN_COUNT = 680;
const rSeed = new Float32Array(RAIN_COUNT * 2 * 3);
const rInfo = new Float32Array(RAIN_COUNT * 2 * 2);
for (let i = 0; i < RAIN_COUNT; i++) {
  const x = rnd(-11, 11), y = rnd(0, 10.5), z = rnd(-6.5, 5.2), sp = rnd(13.0, 19.0);
  const o3 = i * 6, o2 = i * 4;
  rSeed[o3] = x; rSeed[o3 + 1] = y; rSeed[o3 + 2] = z;
  rSeed[o3 + 3] = x; rSeed[o3 + 4] = y; rSeed[o3 + 5] = z;
  rInfo[o2] = sp; rInfo[o2 + 1] = 0; rInfo[o2 + 2] = sp; rInfo[o2 + 3] = 1;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rSeed, 3));
rainGeo.setAttribute('aInfo', new THREE.BufferAttribute(rInfo, 2));
const rainUniforms = { uTime: { value: 0 }, uThunder: { value: 0 } };
scene.add(new THREE.LineSegments(rainGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: rainUniforms,
  vertexShader: `
    attribute vec2 aInfo; uniform float uTime; varying float vTip;
    void main() {
      vTip = aInfo.y;
      float y = mod(position.y - uTime * aInfo.x, 10.8);
      float x = mod(position.x - uTime * aInfo.x * 0.17 + 11.0, 22.0) - 11.0;
      vec3 p = vec3(x - aInfo.y * 0.10, y - aInfo.y * 0.56, position.z);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uThunder; varying float vTip;
    void main() {
      float alpha = mix(0.02, 0.28 + uThunder * 0.28, vTip * vTip);
      vec3 col = mix(vec3(0.55, 0.72, 0.94), vec3(0.92, 0.96, 1.0), uThunder * 0.65);
      gl_FragColor = vec4(col, alpha);
    }
  `,
})));

// ===== GPU Vertex-Shader Particle System =====
const MAX_PARTICLES = 2400;
const pStart = new Float32Array(MAX_PARTICLES * 3);
const pVel = new Float32Array(MAX_PARTICLES * 3);
const pCol = new Float32Array(MAX_PARTICLES * 3);
const pMeta = new Float32Array(MAX_PARTICLES * 4);
for (let i = 0; i < MAX_PARTICLES; i++) pMeta[i * 4] = -999;
let pCursor = 0, pDirty = false;

const pGeo = new THREE.BufferGeometry();
const aStart = new THREE.BufferAttribute(pStart, 3); aStart.setUsage(THREE.DynamicDrawUsage);
const aVel = new THREE.BufferAttribute(pVel, 3); aVel.setUsage(THREE.DynamicDrawUsage);
const aCol = new THREE.BufferAttribute(pCol, 3); aCol.setUsage(THREE.DynamicDrawUsage);
const aMeta = new THREE.BufferAttribute(pMeta, 4); aMeta.setUsage(THREE.DynamicDrawUsage);
pGeo.setAttribute('position', aStart); pGeo.setAttribute('aVel', aVel);
pGeo.setAttribute('aCol', aCol); pGeo.setAttribute('aMeta', aMeta);

const particleUniforms = { uTime: { value: 0 }, uScale: { value: 390 * pixelRatio } };
const gpuParticles = new THREE.Points(pGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: particleUniforms,
  vertexShader: `
    attribute vec3 aVel; attribute vec3 aCol; attribute vec4 aMeta;
    uniform float uTime; uniform float uScale;
    varying vec3 vCol; varying float vAlpha;
    void main() {
      float age = uTime - aMeta.x; float life = aMeta.y;
      if (age < 0.0 || age > life) { vAlpha = 0.0; gl_PointSize = 0.0; gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
      float k = age / life;
      float sway = aMeta.w < 0.0 ? sin(uTime * 3.1 + aMeta.x * 23.0 + position.x * 4.0) * 0.34 * age : 0.0;
      vec3 p = position + aVel * age + vec3(sway, -2.1 * aMeta.w * age * age, sway * 0.4);
      p.y = max(0.02, p.y);
      vAlpha = smoothstep(0.0, 0.08, k) * (1.0 - k) * (1.0 - k * 0.25);
      vCol = aCol;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = clamp(aMeta.z * (0.45 + vAlpha * 0.65) * (uScale / max(1.0, -mv.z)), 1.5, 48.0);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: `
    varying vec3 vCol; varying float vAlpha;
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
  const idx = pCursor; pCursor = (pCursor + 1) % MAX_PARTICLES;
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
    x + rnd(-0.24, 0.24) * scale, y + rnd(0.05, 0.35) * scale, z + rnd(-0.18, 0.18) * scale,
    rnd(-0.35, 0.35), rnd(0.95, 2.25), rnd(-0.22, 0.35),
    1.55, 0.45 + hot * 0.65, 0.08 + hot * 0.18, rnd(1.1, 2.4), rnd(0.18, 0.38) * scale, -0.12
  );
}
function spawnBurst3D(x, y, z, hex, count, speed, gravScale = 1, size = 0.30, lifeMin = 0.28, lifeMax = 0.72) {
  _tmpColor.set(hex);
  const cr = _tmpColor.r * 1.5, cg = _tmpColor.g * 1.5, cb = _tmpColor.b * 1.5;
  for (let i = 0; i < count; i++) {
    const th = rnd(0, Math.PI * 2), ph = rnd(-0.55, 1.15), sp = rnd(0.28, 1.0) * speed;
    spawnParticleRaw(
      x + rnd(-0.08, 0.08), y + rnd(-0.08, 0.08), z + rnd(-0.08, 0.08),
      Math.cos(th) * Math.cos(ph) * sp, Math.sin(ph) * sp + 0.9 * Math.max(0, gravScale), Math.sin(th) * Math.cos(ph) * sp,
      cr, cg, cb, rnd(lifeMin, lifeMax), size * rnd(0.75, 1.4), gravScale
    );
  }
}
function flushParticles() {
  if (!pDirty) return;
  aStart.needsUpdate = aVel.needsUpdate = aCol.needsUpdate = aMeta.needsUpdate = true;
  pDirty = false;
}

// ===== Pre-Allocated Shared & Unique Character 3D VFX =====
// 1) Shockwave rings (pool of 3)
const shockRings = [0, 1, 2].map(() => {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.34, 28),
    new THREE.MeshBasicMaterial({ color: 0xffa040, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  scene.add(m);
  return { mesh: m, t: 0, maxScale: 6.2, flat: false };
});
let shockCursor = 0;
function triggerShockwave(x, y, z, color, maxScale = 6.0, flat = false, fromNet = false) {
  const s = shockRings[shockCursor];
  shockCursor = (shockCursor + 1) % shockRings.length;
  s.mesh.position.set(x, y, z);
  s.mesh.material.color.set(color);
  s.mesh.scale.setScalar(0.4);
  s.maxScale = maxScale;
  s.flat = flat;
  if (flat) s.mesh.rotation.set(-Math.PI / 2, 0, 0);
  s.t = 1.0;
  if (!fromNet) netEmitEv('shock', [Number(x.toFixed(2)), Number(y.toFixed(2)), Number(z.toFixed(2)), color, maxScale, flat ? 1 : 0]);
}

// 2) Elemental Melee Slash Arcs (dynamic color per fighter!)
const slashArcs = [0, 1].map(() => {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.92, 20, 1, -0.95, 1.9),
    new THREE.MeshBasicMaterial({ color: 0xff7a22, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  scene.add(m);
  return { mesh: m, t: 0, spin: 0 };
});
function triggerSlashArc(slotIdx, x, y, face, isKick, colorHex, fromNet = false) {
  const s = slashArcs[slotIdx];
  s.mesh.position.set(x + face * (isKick ? 0.58 : 0.48), y + (isKick ? 1.28 : 1.18), 0.16);
  s.mesh.material.color.set(colorHex);
  s.mesh.scale.set(face * (isKick ? 1.15 : 0.85), isKick ? 1.15 : 0.78, 1);
  s.mesh.rotation.set(0, 0, isKick ? 0.55 * face : -0.2 * face);
  s.spin = (isKick ? -4.5 : 3.2) * face;
  s.t = 1.0;
  if (!fromNet) netEmitEv('slash', [slotIdx, Number(x.toFixed(2)), Number(y.toFixed(2)), face, isKick ? 1 : 0, colorHex]);
}

// 3) Guard & Golden Parry Shield
const guardShield = new THREE.Mesh(
  new THREE.RingGeometry(0.32, 0.62, 6),
  new THREE.MeshBasicMaterial({ color: 0x9ce2ff, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
);
scene.add(guardShield);
let guardT = 0;
function triggerGuardShield(x, y, face, isParry = false, fromNet = false) {
  guardShield.position.set(x + face * 0.42, y + 1.15, 0.18);
  guardShield.rotation.y = face > 0 ? 0.35 : -0.35;
  guardShield.material.color.set(isParry ? 0xffe47a : 0x9ce2ff);
  guardShield.scale.setScalar(isParry ? 1.25 : 0.8);
  guardT = isParry ? 1.35 : 1.0;
  if (!fromNet) netEmitEv('guard', [Number(x.toFixed(2)), Number(y.toFixed(2)), face, isParry ? 1 : 0]);
}

// 4) Jagged 3D Lightning Bolts (Shura's Sambaran Langit & Badai Biru!)
const BOLT_SEGS = 14;
function createLightningBoltMesh(color = 0x8ce4ff) {
  const arr = new Float32Array(BOLT_SEGS * 2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }));
  line.frustumCulled = false;
  scene.add(line);
  return { line, arr, geo, t: 0 };
}
const skyBolts = [createLightningBoltMesh(0xdaf6ff), createLightningBoltMesh(0x4ebeff), createLightningBoltMesh(0x88e0ff)];
function fireLightningBolt(boltObj, x0, y0, z0, x1, y1, z1, jitter = 0.38, fromNet = false) {
  let px = x0, py = y0, pz = z0;
  for (let i = 0; i < BOLT_SEGS; i++) {
    const k = (i + 1) / BOLT_SEGS, isEnd = i === BOLT_SEGS - 1;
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
  if (!fromNet) {
    const bIdx = skyBolts.indexOf(boltObj);
    if (bIdx >= 0) netEmitEv('bolt', [bIdx, Number(x0.toFixed(2)), Number(y0.toFixed(2)), Number(z0.toFixed(2)), Number(x1.toFixed(2)), Number(y1.toFixed(2)), Number(z1.toFixed(2)), jitter]);
  }
}

// 4b) Forked 3D Sky Thunderstorm (ambient weather + KO drama)
const STORM_MAX_SEGS = 46;
const stormBoltArr = new Float32Array(STORM_MAX_SEGS * 2 * 3);
const stormBoltGeo = new THREE.BufferGeometry();
stormBoltGeo.setAttribute('position', new THREE.BufferAttribute(stormBoltArr, 3));
const stormBoltMat = new THREE.LineBasicMaterial({ color: 0xb8e6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending });
const stormBoltLine = new THREE.LineSegments(stormBoltGeo, stormBoltMat);
stormBoltLine.frustumCulled = false;
scene.add(stormBoltLine);

const TRUNK_STEPS = 18;
const stormRibbonPos = new Float32Array((TRUNK_STEPS + 1) * 2 * 3);
const stormRibbonIdx = [];
for (let i = 0; i < TRUNK_STEPS; i++) { const a = i * 2; stormRibbonIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
const stormRibbonGeo = new THREE.BufferGeometry();
stormRibbonGeo.setAttribute('position', new THREE.BufferAttribute(stormRibbonPos, 3));
stormRibbonGeo.setIndex(stormRibbonIdx);
const stormRibbonMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const stormRibbon = new THREE.Mesh(stormRibbonGeo, stormRibbonMat);
stormRibbon.frustumCulled = false;
scene.add(stormRibbon);

const stormGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x8cc8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
stormGlow.scale.set(7.5, 5.2, 1);
scene.add(stormGlow);

let stormLife = 0, stormRestrike = 0;
function triggerStormThunder(xOverride = null) {
  const sx = xOverride !== null ? xOverride : rnd(-4.2, 4.2), sz = -4.22;
  let seg = 0;
  const pushSeg = (x0, y0, z0, x1, y1, z1) => {
    if (seg >= STORM_MAX_SEGS) return;
    const o = seg * 6;
    stormBoltArr[o] = x0; stormBoltArr[o + 1] = y0; stormBoltArr[o + 2] = z0;
    stormBoltArr[o + 3] = x1; stormBoltArr[o + 4] = y1; stormBoltArr[o + 5] = z1;
    seg++;
  };
  const setRow = (row, x, y, z, hw) => {
    const o = row * 6;
    stormRibbonPos[o] = x - hw; stormRibbonPos[o + 1] = y; stormRibbonPos[o + 2] = z;
    stormRibbonPos[o + 3] = x + hw; stormRibbonPos[o + 4] = y; stormRibbonPos[o + 5] = z;
  };
  let cx = sx, cy = 6.25, cz = sz;
  setRow(0, cx, cy, cz, 0.085);
  const branches = [];
  for (let i = 0; i < TRUNK_STEPS; i++) {
    const nx = cx + rnd(-0.42, 0.42), ny = cy - rnd(0.18, 0.27), nz = cz + rnd(-0.06, 0.06);
    pushSeg(cx, cy, cz, nx, ny, nz);
    setRow(i + 1, nx, ny, nz, 0.085 * (1 - (i + 1) / (TRUNK_STEPS + 2)));
    if (i === 4 || i === 8 || i === 12) branches.push([nx, ny, nz, i === 8 ? 1 : -1]);
    cx = nx; cy = ny; cz = nz;
  }
  stormRibbonGeo.attributes.position.needsUpdate = true;
  for (const [bx0, by0, bz0, side] of branches) {
    let bx = bx0, by = by0, bz = bz0;
    const len = 6 + ((Math.random() * 3) | 0);
    for (let k = 0; k < len; k++) {
      const nx = bx + side * rnd(0.15, 0.38) + rnd(-0.1, 0.1), ny = by - rnd(0.16, 0.28), nz = bz + rnd(-0.05, 0.05);
      pushSeg(bx, by, bz, nx, ny, nz);
      bx = nx; by = ny; bz = nz;
    }
  }
  stormBoltGeo.setDrawRange(0, seg * 2);
  stormBoltGeo.attributes.position.needsUpdate = true;
  stormGlow.position.set(sx, 4.9, sz + 0.25);
  stormLife = 0.65; stormRestrike = 0.36; thunderFlash = 1.0;
  sfx('thunder');
  spawnBurst3D(cx, Math.max(1.8, cy), sz + 0.3, '#bce8ff', 22, 3.6, 0.2, 0.36, 0.18, 0.45);
}

// 5) Shura's Ground Sky-Strike Warning Sigil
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

// 6) Elemental 3D Ultimate Pillars / Vortexes (Re-tinted per Ultimate: Kaizan Fire / Sekar Jade Cyclone!)
const pillarUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uColorA: { value: new THREE.Color(0xff3808) }, uColorB: { value: new THREE.Color(0xffd848) } };
const vortexPillar = new THREE.Mesh(
  new THREE.CylinderGeometry(0.95, 1.25, 5.4, 24, 1, true),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: pillarUniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uOpacity; uniform vec3 uColorA; uniform vec3 uColorB; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
      }
      void main(){
        if (uOpacity <= 0.01) discard;
        float swirl = noise(vec2(vUv.x * 8.0 + uTime * 3.8 + vUv.y * 3.0, vUv.y * 5.0 - uTime * 5.5));
        float streak = noise(vec2(vUv.x * 14.0 - uTime * 2.2, vUv.y * 9.0 - uTime * 8.0));
        float fade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
        float a = clamp((swirl * 0.7 + streak * 0.55) * fade * uOpacity * 1.4, 0.0, 1.0);
        vec3 col = mix(uColorA * 1.25, uColorB * 1.5, streak);
        gl_FragColor = vec4(col * a, a);
      }
    `,
  })
);
vortexPillar.position.y = 2.5;
vortexPillar.visible = false;
scene.add(vortexPillar);

// 7) Nilam's 3D Orbiting Lunar Eclipse Rings + Sekar's 6 Orbiting Jade Blades + Gada's 3 Erupting Seismic Rock Pillars!
const ultExtraGroup = new THREE.Group();
scene.add(ultExtraGroup);

const eclipseRings = [0, 1, 2].map((idx) => {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.85 + idx * 0.35, 1.05 + idx * 0.35, 32, 1, 0, Math.PI * 1.4),
    new THREE.MeshBasicMaterial({ color: idx === 1 ? 0xf0d8ff : 0xb45cff, side: THREE.DoubleSide, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  m.visible = false;
  ultExtraGroup.add(m);
  return m;
});

const jadeBladeGeo = new THREE.ConeGeometry(0.11, 0.88, 4);
jadeBladeGeo.rotateZ(-Math.PI / 2);
const orbitingBlades = Array.from({ length: 6 }, () => {
  const m = new THREE.Mesh(jadeBladeGeo, new THREE.MeshBasicMaterial({ color: 0x7effc2, blending: THREE.AdditiveBlending }));
  m.visible = false;
  ultExtraGroup.add(m);
  return m;
});

const rockSpikeGeo = new THREE.ConeGeometry(0.42, 2.3, 6);
const quakePillars = [-1.1, 0, 1.1].map((ox) => {
  const m = new THREE.Mesh(rockSpikeGeo, new THREE.MeshStandardMaterial({ color: 0x3b342b, emissive: 0xd98a18, emissiveIntensity: 0.9, roughness: 0.55, metalness: 0.35 }));
  m.userData.ox = ox;
  m.visible = false;
  ultExtraGroup.add(m);
  return m;
});

function hideUltExtras() {
  vortexPillar.visible = false; pillarUniforms.uOpacity.value = 0;
  eclipseRings.forEach((m) => (m.visible = false));
  orbitingBlades.forEach((m) => (m.visible = false));
  quakePillars.forEach((m) => (m.visible = false));
}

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
  parry: () => { tone('triangle', 1650, 1320, 0.28, 0.42, 0.003); tone('sine', 2480, 1980, 0.32, 0.28, 0.004); noise('highpass', 4200, 2600, 0.09, 0.45); },
  dash: () => noise('bandpass', 750, 2900, 0.14, 0.36, 0.02),
  blink: () => { tone('sine', 920, 210, 0.22, 0.32, 0.01); noise('bandpass', 1800, 500, 0.20, 0.38, 0.02); },
  blade: () => { tone('triangle', 2200, 950, 0.12, 0.32, 0.004); noise('highpass', 3800, 2200, 0.12, 0.36, 0.01); },
  quake: () => { tone('sine', 88, 28, 0.65, 0.95, 0.01); noise('lowpass', 620, 90, 0.55, 0.85, 0.02); },
  roar: () => { tone('sawtooth', 165, 62, 0.48, 0.42, 0.04); noise('lowpass', 950, 180, 0.50, 0.72, 0.04); },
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
function sfx(n, a, fromNet = false) {
  if (AC && !muted && AC.state === 'running' && SFX[n]) SFX[n](a);
  if (!fromNet && n !== 'drum' && n !== 'click') netEmitEv('sfx', [n, a ?? null]);
}
function tone_(t, f) { if (AC && !muted && AC.state === 'running') tone(t, f, f * 0.99, 3.2, 0.09, 1); }

const SVG_SOUND_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4.03v8.05A4.49 4.49 0 0 0 16.5 12zM14 3.23v2.06a6.99 6.99 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"/></svg>';
const SVG_SOUND_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>';
function toggleMute() {
  muted = !muted;
  if (out) out.gain.value = muted ? 0 : 0.8;
  sndBtn.innerHTML = muted ? SVG_SOUND_OFF : SVG_SOUND_ON;
  sndBtn.setAttribute('aria-label', muted ? 'Nyalakan suara' : 'Matikan suara');
}

// ===== Lazy GLB Cache + Mirror-Match Safe Rig Spawner =====
const loader = new GLTFLoader();
const glbCache = new Map();
const activeRigs = [null, null];

async function ensureFighterGlb(charId) {
  if (glbCache.has(charId)) return glbCache.get(charId);
  const spec = ROSTER[charId];
  const gltf = await loader.loadAsync(spec.model);
  glbCache.set(charId, gltf);
  return gltf;
}

function disposeSlotRig(slotIdx) {
  const old = activeRigs[slotIdx];
  if (!old) return;
  scene.remove(old.root);
  scene.remove(old.shadowDisc);
  old.meshes.forEach((m) => m.material && m.material.dispose());
  old.shadowDisc.geometry.dispose();
  old.shadowDisc.material.dispose();
  activeRigs[slotIdx] = null;
}

function spawnFighterRig(slotIdx, charId) {
  disposeSlotRig(slotIdx);
  const gltf = glbCache.get(charId);
  const spec = ROSTER[charId];
  const root = gltf.scene.clone(true);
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
  const auraLight = new THREE.PointLight(spec.hex, 1.5, 4.4);
  auraLight.position.set(0, 1.35, 0.7);
  root.add(auraLight);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(charId === 'gada' ? 0.80 : 0.68, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.48, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.012;
  scene.add(shadowDisc);

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of gltf.animations || []) {
    const act = mixer.clipAction(clip);
    if (['ko', 'victory', 'punch', 'kick', 'special'].includes(clip.name)) {
      act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true;
    }
    actions[clip.name] = act;
  }
  scene.add(root);
  const rig = { root, meshes, mixer, actions, poseNodes, isPoseRig, has12: Boolean(poseNodes.walk1), current: 'idle', auraLight, shadowDisc, hitFlash: 0 };
  activeRigs[slotIdx] = rig;
  return rig;
}

function playAnim(rig, name, fade = 0.09) {
  if (!rig) return;
  if (rig.isPoseRig) {
    // Graceful mapping for both 12-pose (Kaizan, Shura) and 6-pose (Nilam, Sekar, Gada) GLBs!
    const fallbackMap = {
      crouch: 'block',
      walk: rig.poseNodes.walk1 ? 'walk1' : 'idle',
      walk1: 'idle',
      walk2: 'idle',
      windp: 'idle',
      windk: 'block',
      jump: 'kick',
      special: 'punch',
      victory: 'idle',
    };
    const target = rig.poseNodes[name] ? name : (fallbackMap[name] && rig.poseNodes[fallbackMap[name]] ? fallbackMap[name] : 'idle');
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
  for (let i = 0; i < rig.meshes.length; i++) {
    const m = rig.meshes[i];
    if (m.material.emissive) {
      const b = m.userData.baseEmissive;
      m.material.emissive.setRGB(b.r + amount * 0.9, b.g + amount * 0.72, b.b + amount * 0.55);
    }
  }
}

async function loadInitialAssets() {
  if (location.protocol === 'file:') {
    throw new Error('Browser memblokir pemuatan file .glb jika dibuka langsung lewat file://. Jalankan server lokal di folder proyek ini dengan perintah:');
  }
  const steps = [
    ['arena', 'assets/models/arena.glb', 'arena candi 3D PBR'],
    ['kaizan', ROSTER.kaizan.model, 'model Kaizan 3D'],
    ['shura', ROSTER.shura.model, 'model Shura 3D'],
  ];
  let done = 0;
  for (const [key, url, label] of steps) {
    loadStatus.textContent = `Memuat ${label}...`;
    const gltf = await loader.loadAsync(url);
    if (key === 'arena') {
      gltf.scene.traverse((obj) => {
        if (obj.isMesh) {
          const isFloor = obj.material?.name === 'WetCobbleFloor';
          obj.receiveShadow = true; obj.castShadow = false;
          if (obj.material) {
            obj.material.envMapIntensity = isFloor ? 1.12 : 0.85;
            if (isFloor && obj.material.normalScale) obj.material.normalScale.set(0.68, 0.68);
          }
        }
      });
      scene.add(gltf.scene);
    } else {
      glbCache.set(key, gltf);
    }
    done++;
    loadFill.style.width = `${Math.round((done / steps.length) * 100)}%`;
  }
}

// ===== 5 Completely Unique 3D Projectile Visual Factories! =====
const projGroup = new THREE.Group();
scene.add(projGroup);
const fireOrbGeo = new THREE.SphereGeometry(0.32, 18, 14);
const fireTailGeo = new THREE.ConeGeometry(0.34, 1.55, 14, 1, true);
fireTailGeo.rotateZ(Math.PI / 2); fireTailGeo.translate(-0.72, 0, 0);
const fireRingGeo = new THREE.TorusGeometry(0.46, 0.052, 8, 22);
const spearGeo = new THREE.ConeGeometry(0.15, 1.15, 8); spearGeo.rotateZ(-Math.PI / 2);
const crescentGeo = new THREE.RingGeometry(0.24, 0.56, 26, 1, -1.15, 2.3);
const daggerGeo = new THREE.ConeGeometry(0.11, 0.92, 4); daggerGeo.rotateZ(-Math.PI / 2);
const cycloneGeo = new THREE.CylinderGeometry(0.68, 0.24, 2.2, 20, 1, true);
const earthSpikeGeo = new THREE.ConeGeometry(0.26, 1.15, 5);

const fireBallShaderMat = new THREE.ShaderMaterial({
  uniforms: { uTime: fireUniforms.uTime },
  vertexShader: `varying vec3 vNorm; varying vec2 vUv; void main(){ vNorm=normalize(normalMatrix*normal); vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform float uTime; varying vec3 vNorm; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
    void main() {
      float n = noise(vUv * 7.0 + vec2(-uTime * 6.5, uTime * 2.4)) * 0.65 + noise(vUv * 15.0 + vec2(uTime * 4.0, -uTime * 5.0)) * 0.35;
      float rim = 1.0 - max(0.0, vNorm.z);
      gl_FragColor = vec4(mix(vec3(1.5, 0.45, 0.05), vec3(1.85, 1.55, 0.85), clamp(n * 1.15 - rim * 0.45, 0.0, 1.0)), 1.0);
    }
  `,
});

const cycloneShaderMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uTime: fireUniforms.uTime },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform float uTime; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
    void main() {
      float sw = noise(vec2(vUv.x * 9.0 + uTime * 7.0 + vUv.y * 4.0, vUv.y * 6.0 - uTime * 4.0));
      float fade = smoothstep(0.0, 0.15, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
      float a = clamp(sw * fade * 1.35, 0.0, 1.0);
      vec3 col = mix(vec3(0.12, 1.05, 0.55), vec3(0.85, 1.6, 1.15), sw);
      gl_FragColor = vec4(col * a, a);
    }
  `,
});

function createShotMesh(kind, face, mega = false) {
  const g = new THREE.Group();
  const shared = new Set([fireBallShaderMat, fireMat, cycloneShaderMat]);

  if (kind === 'fire') {
    // KAIZAN: Roaring Molten Fireball + Blazing Comet Tail
    const core = new THREE.Mesh(fireOrbGeo, fireBallShaderMat);
    const tail = new THREE.Mesh(fireTailGeo, fireMat); tail.scale.x = face;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: mega ? 0xff4c12 : 0xff781e, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(2.2, 2.2, 1);
    const ring1 = new THREE.Mesh(fireRingGeo, new THREE.MeshBasicMaterial({ color: 0xff8c28, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending }));
    const ring2 = new THREE.Mesh(fireRingGeo, new THREE.MeshBasicMaterial({ color: 0xffe07d, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending }));
    ring2.scale.setScalar(0.8);
    g.add(core, tail, halo, ring1, ring2, new THREE.PointLight(0xff6818, mega ? 12 : 8.5, mega ? 10 : 7.5));
    g.scale.setScalar(mega ? 1.55 : 1.05);
    g.userData = { kind, ring1, ring2, sharedMats: shared };
  } else if (kind === 'spear') {
    // SHURA: Crackling Lightning Spear + Zig-Zag Electric Arcs
    const spear = new THREE.Mesh(spearGeo, new THREE.MeshBasicMaterial({ color: 0xd8f8ff })); spear.scale.x = face;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x3ec0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(2.0, 1.05, 1);
    const arcArr = new Float32Array(12 * 3), arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcArr, 3));
    const arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: 0x8ee8ff, blending: THREE.AdditiveBlending }));
    g.add(spear, halo, arc, new THREE.PointLight(0x42c2ff, 8.0, 7.5));
    g.userData = { kind, arcArr, arcGeo, face, sharedMats: shared };
  } else if (kind === 'crescent') {
    // NILAM: Spinning Violet-Silver Crescent Moon Chakram (Boomerang!)
    const blade = new THREE.Mesh(crescentGeo, new THREE.MeshBasicMaterial({ color: 0xf2dcff, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    const outer = new THREE.Mesh(crescentGeo, new THREE.MeshBasicMaterial({ color: 0xa942ff, side: THREE.DoubleSide, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
    outer.scale.setScalar(1.22);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xb45cff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(1.9, 1.9, 1);
    g.add(blade, outer, halo, new THREE.PointLight(0xb45cff, 8.0, 7.5));
    g.userData = { kind, blade, outer, sharedMats: shared };
  } else if (kind === 'twin_dagger') {
    // SEKAR: Gleaming Emerald-Gold Spinning Jade Dagger
    const blade = new THREE.Mesh(daggerGeo, new THREE.MeshBasicMaterial({ color: 0xe6fff2 })); blade.scale.x = face;
    const aura = new THREE.Mesh(fireRingGeo, new THREE.MeshBasicMaterial({ color: 0x22e080, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending }));
    aura.scale.set(0.65, 0.65, 0.65);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x22d478, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(1.5, 0.9, 1);
    g.add(blade, aura, halo, new THREE.PointLight(0x22d478, 6.5, 6.5));
    g.userData = { kind, aura, sharedMats: shared };
  } else if (kind === 'cyclone') {
    // SEKAR EX: Swirling 3D Emerald Jade Wind Cyclone!
    const cyl = new THREE.Mesh(cycloneGeo, cycloneShaderMat);
    cyl.position.y = 1.05;
    const ring1 = new THREE.Mesh(fireRingGeo, new THREE.MeshBasicMaterial({ color: 0x52ffaa, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }));
    ring1.rotation.x = Math.PI / 2; ring1.position.y = 0.5; ring1.scale.setScalar(1.2);
    const ring2 = ring1.clone(); ring2.position.y = 1.45; ring2.scale.setScalar(1.55);
    g.add(cyl, ring1, ring2, new THREE.PointLight(0x22e080, 9.5, 8.5));
    g.userData = { kind, cyl, ring1, ring2, sharedMats: shared };
  } else if (kind === 'earthwave') {
    // GADA: Rumbling 3D Golden-Basalt Ground Seismic Spike Wave!
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x3b3329, emissive: 0xe89e24, emissiveIntensity: 0.95, roughness: 0.55, metalness: 0.35 });
    const s1 = new THREE.Mesh(earthSpikeGeo, rockMat); s1.position.set(0, 0.52, 0); s1.rotation.z = -0.22 * face;
    const s2 = new THREE.Mesh(earthSpikeGeo, rockMat); s2.position.set(-0.34 * face, 0.36, 0.14); s2.scale.setScalar(0.75); s2.rotation.z = -0.15 * face;
    const s3 = new THREE.Mesh(earthSpikeGeo, rockMat); s3.position.set(-0.34 * face, 0.34, -0.14); s3.scale.setScalar(0.72); s3.rotation.z = -0.15 * face;
    const crack = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.58, 16),
      new THREE.MeshBasicMaterial({ color: 0xffc44d, side: THREE.DoubleSide, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    crack.rotation.x = -Math.PI / 2; crack.position.y = 0.04;
    g.add(s1, s2, s3, crack, new THREE.PointLight(0xe8a832, 8.5, 7.5));
    g.userData = { kind, s1, s2, s3, crack, sharedMats: shared };
  }
  projGroup.add(g);
  return g;
}

// ===== Game State =====
let mode = 'menu';
let is2P = false;
let paused = false;
let highGfx = true;
let dynamicCam = false;
let vsT = 0;
let shots = [];
let skyStrikes = [];
let P, E;
let keys = {};
let ai = { t: 55 };
let tick = 0;
let stop = 0;
let over = 0;
let clock = 99 * 60;
let wins = [0, 0];
let shake = 0;
let flash = 0;
let cut = null;
const CUTLEN = 195;
const hpTrail = [1000, 1000];
const calloutTimer = [0, 0];
const hurtTimer = [0, 0];

let matchStats = [
  { maxCombo: 0, curCombo: 0, comboTimer: 0, hits: 0, parries: 0, specials: 0 },
  { maxCombo: 0, curCombo: 0, comboTimer: 0, hits: 0, parries: 0, specials: 0 },
];
function resetMatchStats() {
  matchStats = [
    { maxCombo: 0, curCombo: 0, comboTimer: 0, hits: 0, parries: 0, specials: 0 },
    { maxCombo: 0, curCombo: 0, comboTimer: 0, hits: 0, parries: 0, specials: 0 },
  ];
}

const createFighterState = (x, rig, charId, isP1) => {
  const spec = ROSTER[charId];
  return {
    x, y: 0, vy: 0, face: isP1 ? 1 : -1,
    hp: spec.maxHp, maxHp: spec.maxHp, speed: spec.speed, meter: 0,
    move: null, moveKey: '', f: 0, stun: 0, knockdown: 0, shotCd: 0, armorHits: 0,
    dashT: 0, dashDir: 0, dashCd: 0, dodgeInvuln: 0,
    block: false, wasBlocking: false, blockStartTick: -999,
    crouch: false, hit: false, slashShown: false, shotFired: false, shotFired2: false, slammed: false, blinked: false,
    walk: 0, moving: -99, win: false,
    inputHist: [], queue: null,
    rig, isP1, charId, spec, moves: spec.moves,
  };
};

// ===== Per-Fighter Multi-Tap Input Buffer & Dash/Dodge =====
function triggerDash(F, dir) {
  if (!F || F.move || F.stun || F.knockdown || F.y > 5 || F.dashCd > 0 || F.dashT) return false;
  F.dashDir = dir; F.dashT = 11; F.dashCd = 22;
  const isBack = dir === -F.face;
  if (isBack) { F.dodgeInvuln = 8; showCallout(F === P ? 0 : 1, 'DODGE!', 34); }
  else showCallout(F === P ? 0 : 1, 'DASH!', 28);
  sfx('dash');
  spawnBurst3D(toWorldX(F.x), 0.9, 0.1, F.spec.color, 18, 2.8, 0.2, 0.24, 0.16, 0.34);
  return true;
}

function recordDirTap(F, dirName) {
  if (!F) return;
  F.inputHist.push({ k: dirName, t: tick });
  if (F.inputHist.length > 16) F.inputHist.shift();
  if ((dirName === 'left' || dirName === 'right') && consumeDoubleTap(F, dirName, 16)) {
    triggerDash(F, dirName === 'right' ? 1 : -1);
  }
}

function consumeDoubleTap(F, dirName, windowFrames) {
  let count = 0;
  for (let i = F.inputHist.length - 1; i >= 0; i--) {
    if (tick - F.inputHist[i].t > windowFrames) break;
    if (F.inputHist[i].k === dirName) count++;
  }
  if (count >= 2) {
    F.inputHist = F.inputHist.filter((e) => e.k !== dirName || tick - e.t > windowFrames);
    return true;
  }
  return false;
}

function resolveFighterMove(F, rawKey, downHeld) {
  if (!F) return rawKey;
  if (rawKey === 'j') {
    if (consumeDoubleTap(F, 'down', 34) && F.y <= 15) return 'uppercut';
    if (consumeDoubleTap(F, 'up', 38)) return 'sky_slam';
    if (F.y > 18) return 'air_j';
    if (downHeld && !F.move) return 'low_j';
    if (F.moveKey === 'j' && F.hit) return 'j2';
    return 'j';
  }
  if (rawKey === 'k') {
    if (consumeDoubleTap(F, 'down', 34) && F.y <= 15) return 'slide_kick';
    if (consumeDoubleTap(F, 'up', 38)) return 'fly_kick';
    if (F.y > 18) return 'air_k';
    if (downHeld && !F.move) return 'low_k';
    return 'k';
  }
  if (rawKey === 'l') {
    if (consumeDoubleTap(F, 'down', 36)) return F.meter >= 25 ? 'ex' : 'l';
    return 'l';
  }
  return rawKey;
}

function showCallout(idx, text, duration = 68, fromNet = false) {
  calloutEl[idx].textContent = text;
  calloutEl[idx].classList.add('show');
  calloutTimer[idx] = duration;
  if (!fromNet) netEmitEv('call', [idx, text, duration]);
}

function disposeShotMesh(g) {
  projGroup.remove(g);
  if (g.userData?.arcGeo) g.userData.arcGeo.dispose();
  const shared = g.userData?.sharedMats;
  g.traverse((o) => {
    if (o.material && (!shared || !shared.has(o.material)) && typeof o.material.dispose === 'function') o.material.dispose();
  });
}

function clearEffects() {
  for (const s of shots) disposeShotMesh(s.mesh);
  shots = []; skyStrikes = [];
  for (const g of net.shotMap.values()) disposeShotMesh(g.mesh);
  net.shotMap.clear();
  net.guestSky = null;
  sigilOuter.material.opacity = 0; sigilInner.material.opacity = 0;
  hideUltExtras();
}

// ===== Character Select State, Touch Controls Mode & Dynamic Stat Cards =====
let activeSelectSlot = 0;
const previewPose = [{ pose: 'idle', timer: 0 }, { pose: 'idle', timer: 0 }];
let touchMode = localStorage.getItem('kvs_touch');
if (!['auto', 'on', 'off'].includes(touchMode)) touchMode = 'auto';
let touchDetected = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
let touchGuardHeld = false;

function shouldShowTouchControls() {
  if (touchMode === 'on') return true;
  if (touchMode === 'off') return false;
  return touchDetected || window.innerWidth <= 900 && window.matchMedia('(hover: none)').matches;
}

function syncBodyClasses() {
  const cls = [mode === 'victory' ? 'fight' : mode];
  if (cut) cls.push('cutscene');
  if (shouldShowTouchControls()) cls.push('touch-on');
  document.body.className = cls.join(' ');
}

function syncTouchToggleLabel() {
  const labels = { auto: 'Kontrol Sentuh: Otomatis', on: 'Kontrol Sentuh: Selalu Nyala', off: 'Kontrol Sentuh: Mati' };
  touchToggleBtn.textContent = labels[touchMode];
}

function setCardStatus(slotIdx, message, isError = false) {
  const el = fcStatusEl[slotIdx];
  if (!message) { el.textContent = ''; el.className = 'fc-status'; return; }
  el.textContent = message;
  el.className = isError ? 'fc-status show err' : 'fc-status show';
}

function setActiveSelectSlot(slotIdx) {
  if (isLanActive()) slotIdx = isLanHost() ? 0 : 1;
  activeSelectSlot = slotIdx === 1 ? 1 : 0;
  fighterCards.forEach((c, idx) => c.classList.toggle('active-slot', idx === activeSelectSlot));
  slotTabs.forEach((t, idx) => t.setAttribute('aria-selected', String(idx === activeSelectSlot)));
  const activeLabel = activeSelectSlot === 0 ? 'Player 1' : (is2P ? 'Player 2' : 'Lawan CPU');
  selLiveHintEl.textContent = isLanActive()
    ? `WiFi Room ${net.roomCode}: pilih petarungmu (${activeLabel}: ${ROSTER[selectedIds[activeSelectSlot]].name})`
    : `Slot aktif: ${activeLabel} (${ROSTER[selectedIds[activeSelectSlot]].name}) - pilih kartu di bawah`;
}

function syncPoseButtons(slotIdx, pose) {
  posePreviewBtns.forEach((btn) => {
    if (Number(btn.dataset.previewSlot) === slotIdx) {
      btn.classList.toggle('active', btn.dataset.pose === pose);
    }
  });
}

function triggerPreviewPose(slotIdx, pose) {
  previewPose[slotIdx] = { pose, timer: pose === 'idle' ? 0 : 62 };
  syncPoseButtons(slotIdx, pose);
  const F = slotIdx === 0 ? P : E;
  if (!F) return;
  const wx = toWorldX(F.x);
  if (pose === 'special') {
    const sfxMap = { kaizan: 'fire', shura: 'zap', nilam: 'blink', sekar: 'blade', gada: 'roar' };
    sfx(sfxMap[F.charId] || 'charge');
    spawnBurst3D(wx, 1.15, 0.15, F.spec.color, 44, 4.2, 0.22, 0.28);
    triggerShockwave(wx, 1.12, 0.15, F.spec.color, 3.8, F.charId === 'gada');
  } else if (pose === 'kick') {
    sfx('whoosh');
    triggerSlashArc(slotIdx, wx, 0, F.face, true, F.spec.color);
    spawnBurst3D(wx + F.face * 0.35, 1.2, 0.15, F.spec.hiColor, 22, 3.2, 0.2, 0.24);
  }
}

function syncFighterStatCard(slotIdx, spec) {
  const card = fighterCards[slotIdx];
  card.style.setProperty('--card-col', spec.color);
  card.style.setProperty('--card-hi', spec.hiColor);
  fcImgEl[slotIdx].src = spec.portrait;
  fcImgEl[slotIdx].alt = spec.name;
  fcSlotEl[slotIdx].textContent = slotIdx === 0 ? 'PLAYER 1' : (is2P ? 'PLAYER 2' : `CPU (${DIFFICULTIES[difficultyKey].label})`);
  fcNameEl[slotIdx].textContent = spec.name;
  fcNameEl[slotIdx].style.color = spec.hiColor;
  fcMetaEl[slotIdx].textContent = `${spec.element} \u00B7 ${spec.role}`;

  // 4 Real Combat Statistics derived directly from ROSTER engine numbers
  const hp = spec.maxHp;
  const atk = spec.moves.j.dmg + spec.moves.k.dmg;
  const spd = spec.speed;
  const exDmg = spec.moves.ex.dmg;

  stHpBarEl[slotIdx].style.width = `${Math.min(100, Math.round((hp / 1140) * 100))}%`;
  stHpValEl[slotIdx].textContent = String(hp);
  stAtkBarEl[slotIdx].style.width = `${Math.min(100, Math.round((atk / 155) * 100))}%`;
  stAtkValEl[slotIdx].textContent = String(atk);
  stSpdBarEl[slotIdx].style.width = `${Math.min(100, Math.round((spd / 7.0) * 100))}%`;
  stSpdValEl[slotIdx].textContent = spd.toFixed(1);
  stExBarEl[slotIdx].style.width = `${Math.min(100, Math.round((exDmg / 180) * 100))}%`;
  stExValEl[slotIdx].textContent = String(exDmg);

  fcKitLEl[slotIdx].textContent = spec.lLabel;
  fcKitExEl[slotIdx].textContent = spec.exLabel;
  fcKitUltEl[slotIdx].textContent = spec.ultLabel;
}

// ===== Dynamic Fighter HUD, Stat Cards & Kombo Drawer Sync =====
function syncRosterVisualUI() {
  const s1 = ROSTER[selectedIds[0]], s2 = ROSTER[selectedIds[1]];
  document.documentElement.style.setProperty('--p1-col', s1.color);
  document.documentElement.style.setProperty('--p1-hi', s1.hiColor);
  document.documentElement.style.setProperty('--p2-col', s2.color);
  document.documentElement.style.setProperty('--p2-hi', s2.hiColor);

  // Main menu matchup strip
  mpImgEl[0].src = s1.portrait; mpImgEl[0].alt = s1.name;
  mpImgEl[1].src = s2.portrait; mpImgEl[1].alt = s2.name;
  mpNameEl[0].textContent = s1.name; mpNameEl[1].textContent = s2.name;
  mpElemEl[0].textContent = s1.element; mpElemEl[1].textContent = s2.element;

  // Battle HUD & VS & Victory headers
  hudImgEl[0].src = s1.portrait; hudImgEl[0].alt = s1.name;
  hudImgEl[1].src = s2.portrait; hudImgEl[1].alt = s2.name;
  hudNameEl[0].textContent = s1.name; hudNameEl[1].textContent = s2.name;
  vsNameEl[0].textContent = s1.name; vsNameEl[1].textContent = s2.name;
  vsNameEl[0].style.color = s1.hiColor; vsNameEl[1].style.color = s2.hiColor;
  stHeadEl[0].textContent = s1.name; stHeadEl[1].textContent = s2.name;
  stHeadEl[0].style.color = s1.hiColor; stHeadEl[1].style.color = s2.hiColor;
  meterTitleEl[0].textContent = s1.element.toUpperCase();
  meterTitleEl[1].textContent = s2.element.toUpperCase();

  // Character Select Game Stat Cards & Arcade Roster Strip
  syncFighterStatCard(0, s1);
  syncFighterStatCard(1, s2);
  slotTabs[0].textContent = `Slot P1: ${s1.name}`;
  slotTabs[1].textContent = `Slot ${is2P ? 'P2' : 'CPU'}: ${s2.name}`;
  p2BadgeEls.forEach((b) => { b.textContent = is2P ? 'P2' : 'CPU'; });
  rosterCardBtns.forEach((btn) => {
    const cid = btn.dataset.char;
    btn.classList.toggle('pick-p1', cid === selectedIds[0]);
    btn.classList.toggle('pick-p2', cid === selectedIds[1]);
    btn.setAttribute('aria-selected', String(cid === selectedIds[activeSelectSlot]));
  });
  setActiveSelectSlot(activeSelectSlot);

  // Mobile touch action button labels (Guest phone controls P2's fighter!)
  const localTouchSpec = isLanGuest() ? s2 : s1;
  tBtnL.innerHTML = `${localTouchSpec.lLabel.split(' ')[0]}<small>L</small>`;
  tBtnEx.innerHTML = `EX<small>1 Bar</small>`;

  // Sync LAN Select Header Pill & Start/Ready CTA
  if (isLanActive()) {
    const pingTxt = net.pingMs > 0 ? ` (${net.pingMs}ms)` : '';
    lanPill.textContent = `Room ${net.roomCode}${pingTxt} | ${isLanHost() ? 'Anda: P1' : 'Anda: P2'}`;
    lanPill.classList.add('show');
    selRandBtn.textContent = 'Acak Karakter';
    if (isLanHost()) {
      selFightBtn.textContent = net.guestReady ? 'MULAI BERTARUNG (P2 SIAP!)' : 'MULAI BERTARUNG';
    } else {
      selFightBtn.textContent = net.guestReady ? 'SIAP! (Menunggu Host...)' : 'SIAP BERTARUNG';
    }
  } else {
    lanPill.classList.remove('show');
    selRandBtn.textContent = 'Acak Lawan';
    selFightBtn.textContent = 'MULAI BERTARUNG';
  }

  // Populate dynamic Kombo Drawer for currently active P1 & P2 fighters
  comboDrawerTitle.textContent = `KOMBO: ${s1.name} vs ${s2.name}`;
  const rows = [
    ['Dash / Dodge Mundur', 'Dodge kebal sesaat dari jurus & petir', 'D,D / A,A', true],
    ['Parry Sempurna', 'Tangkis tepat saat diserang (+Super & stagger)', 'Tangkis Tepat', true],
    [`${s1.name}: ${s1.lLabel}`, 'Jurus khas gratis (cooldown singkat)', 'L', false],
    [`${s1.name}: ${s1.exLabel} (1 Bar)`, 'Jurus EX unik berdaya ledak tinggi', 'S, S, L', true],
    [`${s1.name}: ${s1.moves.uppercut.name.replace('!', '')}`, 'Uppercut melambungkan lawan', 'S, S, J', false],
    [`${s1.name}: ${s1.moves.slide_kick.name.replace('!', '')}`, 'Slide rendah menjatuhkan lawan', 'S, S, K', false],
    [`${s1.name}: ${s1.moves.sky_slam.name.replace('!', '')}`, 'Terjun meteor dari udara + shockwave', 'W, W, J', false],
    [`${s1.name}: ${s1.moves.fly_kick.name.replace('!', '')}`, 'Tendangan terbang horizontal', 'W, W, K', false],
    [`${s1.name}: ${s1.ultLabel} (4 Bar)`, 'Pamungkas Sinematik 3D', 'I', true],
    [`${s2.name} (2P): ${s2.lLabel} / ${s2.exLabel}`, 'Jurus P2: Num3 (/) dan \u2193,\u2193,Num3 | Ult: Num5/Enter', 'Panah + Num', true],
  ];
  comboMoveList.innerHTML = rows.map(([n, d, k, ex]) =>
    `<div class="move-row${ex ? ' ex' : ''}"><div><span class="move-name">${n}</span><span class="move-note">${d}</span></div><span class="move-keys">${k}</span></div>`
  ).join('');
}

async function selectCharacter(slotIdx, charId, fromRemote = false) {
  if (!ROSTER[charId]) return;
  if (isLanActive() && !fromRemote) {
    slotIdx = isLanHost() ? 0 : 1;
    netSend({ type: 'pick', charId });
  }
  selectedIds[slotIdx] = charId;
  syncRosterVisualUI();
  if (!glbCache.has(charId)) {
    setCardStatus(slotIdx, `Memuat model 3D ${ROSTER[charId].name}...`, false);
    try {
      await ensureFighterGlb(charId);
    } catch (err) {
      console.error('Gagal memuat model karakter:', err);
      setCardStatus(slotIdx, `Gagal memuat model ${ROSTER[charId].name}. Klik kartu untuk coba lagi.`, true);
      return;
    }
    if (selectedIds[slotIdx] !== charId) return;
  }
  if (selectedIds[slotIdx] !== charId) return;
  setCardStatus(slotIdx, '');
  const rig = spawnFighterRig(slotIdx, charId);
  const posX = mode === 'select' ? (slotIdx === 0 ? 595 : 1005) : (slotIdx === 0 ? 520 : 1080);
  if (slotIdx === 0 && P) {
    P = createFighterState(posX, rig, charId, true);
    hpTrail[0] = P.maxHp;
  } else if (slotIdx === 1 && E) {
    E = createFighterState(posX, rig, charId, false);
    hpTrail[1] = E.maxHp;
  }
  triggerPreviewPose(slotIdx, 'special');
}

function openCharacterSelect() {
  audioInit(); sfx('click');
  paused = false;
  pauseModal.classList.remove('open');
  victoryModal.classList.remove('open');
  setComboDrawer(false);
  wins = [0, 0];
  resetMatchStats();
  clearEffects();
  endCut();
  setMode('select');
  if (P) { P.x = 595; P.y = 0; P.face = 1; P.hp = P.maxHp; P.move = null; P.stun = 0; P.knockdown = 0; P.win = false; }
  if (E) { E.x = 1005; E.y = 0; E.face = -1; E.hp = E.maxHp; E.move = null; E.stun = 0; E.knockdown = 0; E.win = false; }
  previewPose[0] = { pose: 'idle', timer: 0 };
  previewPose[1] = { pose: 'idle', timer: 0 };
  syncPoseButtons(0, 'idle');
  syncPoseButtons(1, 'idle');
  selSubEl.textContent = isLanActive()
    ? `WiFi LAN Terhubung (Room ${net.roomCode}): Anda bermain sebagai ${isLanHost() ? 'Player 1 (Host)' : 'Player 2 (Guest)'}`
    : is2P
      ? 'Mode 2P Lokal: klik kartu P1 atau P2 untuk memilih karakter masing-masing'
      : `Mode 1P vs CPU (${DIFFICULTIES[difficultyKey].label}): klik kartu untuk ganti slot & lihat preview 3D`;
  if (isLanActive()) activeSelectSlot = isLanHost() ? 0 : 1;
  syncRosterVisualUI();
}

function reset() {
  clearEffects();
  endCut();
  paused = false;
  touchGuardHeld = false;
  pauseModal.classList.remove('open');
  victoryModal.classList.remove('open');
  flash = 0;
  matchStats[0].curCombo = matchStats[1].curCombo = 0;
  matchStats[0].comboTimer = matchStats[1].comboTimer = 0;
  calloutTimer[0] = calloutTimer[1] = 0;
  calloutEl[0].classList.remove('show'); calloutEl[1].classList.remove('show');
  if (wins[0] > 1 || wins[1] > 1) wins = [0, 0];

  const r1 = activeRigs[0] || spawnFighterRig(0, selectedIds[0]);
  const r2 = activeRigs[1] || spawnFighterRig(1, selectedIds[1]);
  P = createFighterState(520, r1, selectedIds[0], true);
  E = createFighterState(1080, r2, selectedIds[1], false);
  hpTrail[0] = P.maxHp; hpTrail[1] = E.maxHp;
  stop = 0; over = 0; clock = 99 * 60;
  ai = { t: DIFFICULTIES[difficultyKey].thinkMax };
  playAnim(P.rig, 'idle', 0.05);
  playAnim(E.rig, 'idle', 0.05);
}

function setMode(m) {
  mode = m;
  syncBodyClasses();
  keys = {};
  touchGuardHeld = false;
  releaseAllTouchControls();
  if (P) P.queue = null;
  if (E) E.queue = null;
}

function openVictoryScreen() {
  mode = 'victory';
  syncBodyClasses();
  const p1Won = wins[0] >= wins[1];
  const winnerSpec = p1Won ? P.spec : E.spec;
  vicTitleEl.textContent = `${winnerSpec.name} JUARA!`;
  vicTitleEl.style.color = winnerSpec.hiColor;
  vicScoreEl.textContent = `Skor Ronde: ${wins[0]} - ${wins[1]} (${is2P ? '2P Lokal' : DIFFICULTIES[difficultyKey].label})`;
  for (let i = 0; i < 2; i++) {
    stComboEl[i].textContent = matchStats[i].maxCombo;
    stHitsEl[i].textContent = matchStats[i].hits;
    stParryEl[i].textContent = matchStats[i].parries;
    stSpecEl[i].textContent = matchStats[i].specials;
  }
  announce('');
  victoryModal.classList.add('open');
  rematchBtn.focus();
}

// ===== 5 Completely Unique 3D Ultimate Cutscenes! =====
function startCut(attacker, fromNet = false) {
  const victim = attacker === P ? E : P;
  cut = { t: 0, A: attacker, V: victim, style: attacker.moves.i.ultStyle, col: attacker.spec.color, hi: attacker.spec.hiColor };
  syncBodyClasses();
  announce(attacker.spec.ultLabel.toUpperCase());
  playAnim(cut.A.rig, 'special', 0.05);
  sfx('charge', null, fromNet);
  if (!fromNet) netEmitEv('cutS', [attacker === P ? 0 : 1]);
}

function endCut(fromNet = false) {
  if (!cut) return;
  cut = null;
  syncBodyClasses();
  hideUltExtras();
  flash = 0.7;
  announce('');
  if (!fromNet) netEmitEv('cutE', []);
}

function cutStep() {
  const t = ++cut.t;
  const ax = toWorldX(cut.A.x), vx = toWorldX(cut.V.x);
  const { style, col, hi } = cut;

  if (t < 65) {
    if (t % 3 === 0) spawnBurst3D(ax, 1.2, 0, col, 14, 3.2, 0.25, 0.26);
    if (style === 'sky_storm' && t % 14 === 0) {
      fireLightningBolt(skyBolts[0], ax + rnd(-0.8, 0.8), 3.6, 0, ax, 0.9, 0, 0.35); sfx('zap');
    } else if (style === 'lion_quake' && t === 25) {
      sfx('roar'); triggerShockwave(ax, 1.1, 0.1, '#ffd666', 4.8);
    } else if (style === 'lunar_eclipse' && t % 12 === 0) {
      triggerShockwave(ax, 1.2, 0.1, '#b45cff', 3.4); sfx('blink');
    }
  } else if (t === 65) {
    sfx('whoosh');
    playAnim(cut.A.rig, 'punch', 0.04);
  } else if (t === 105) {
    sfx('boom');
    playAnim(cut.V.rig, 'hit', 0.04);
    cut.V.rig.hitFlash = 1.0;
    shake = 24; flash = 0.85;
    spawnBurst3D(vx, 1.2, 0, col, 130, 6.8, 0.65, 0.32);
    triggerShockwave(vx, 1.2, 0, col, 7.5);
    announce('PAMUNGKAS!');

    if (style === 'fire_pillar') {
      // KAIZAN: Towering Swirling 3D Hellfire Pillar!
      sfx('fire');
      pillarUniforms.uColorA.value.set(0xff3808);
      pillarUniforms.uColorB.value.set(0xffd848);
      vortexPillar.position.set(vx, 2.5, 0);
      vortexPillar.visible = true; pillarUniforms.uOpacity.value = 1.0;
    } else if (style === 'sky_storm') {
      // SHURA: Triple Jagged Sky Lightning Storm!
      sfx('thunder');
      fireLightningBolt(skyBolts[0], vx - 0.5, 6.2, 0, vx, 0.1, 0, 0.45);
      fireLightningBolt(skyBolts[1], vx + 0.5, 6.2, 0.2, vx, 0.1, 0, 0.45);
      fireLightningBolt(skyBolts[2], vx, 6.5, -0.3, vx, 0.1, 0, 0.50);
      thunderFlash = 1.0;
    } else if (style === 'lunar_eclipse') {
      // NILAM: 3 Giant Orbiting Violet-Silver Crescent Moon Rings!
      sfx('blink');
      eclipseRings.forEach((r, idx) => {
        r.visible = true;
        r.position.set(vx, 1.15, 0.1);
        r.rotation.set(idx * 0.6, idx * 0.9, 0);
        r.scale.setScalar(1.3);
      });
    } else if (style === 'jade_blades') {
      // SEKAR: Swirling Emerald Jade Cyclone + 6 Orbiting Flying Blades!
      sfx('blade');
      pillarUniforms.uColorA.value.set(0x0ea858);
      pillarUniforms.uColorB.value.set(0xb8ffe0);
      vortexPillar.position.set(vx, 2.4, 0);
      vortexPillar.visible = true; pillarUniforms.uOpacity.value = 0.9;
      orbitingBlades.forEach((b) => (b.visible = true));
    } else if (style === 'lion_quake') {
      // GADA: Cataclysmic Golden Earthquake + 3 Erupting Basalt-Gold Pillars!
      sfx('quake'); sfx('roar');
      triggerShockwave(vx, 0.08, 0, '#ffd452', 8.2, true);
      quakePillars.forEach((p) => {
        p.visible = true;
        p.position.set(vx + p.userData.ox, -0.8, rnd(-0.2, 0.2));
      });
    }
  } else if (t > 105 && t < 170) {
    const k = (t - 105) / 65;
    if (style === 'fire_pillar' && t % 4 === 0) {
      spawnBurst3D(vx, rnd(0.2, 2.6), 0, '#ff9a38', 10, 3.6, -0.4, 0.28);
    } else if (style === 'sky_storm' && t % 12 === 0) {
      fireLightningBolt(skyBolts[(t / 12 | 0) % 3], vx + rnd(-0.7, 0.7), 6.2, 0, vx, 0.15, 0, 0.45); sfx('zap');
    } else if (style === 'lunar_eclipse') {
      eclipseRings.forEach((r, idx) => {
        r.rotation.z += 0.22 * (idx % 2 ? -1 : 1);
        r.rotation.y += 0.09;
        r.scale.setScalar(Math.max(0.35, 1.35 - k * 0.9));
      });
      if (t % 5 === 0) spawnBurst3D(vx, 1.15, 0.1, '#d28aff', 8, 3.5, 0.1, 0.26);
    } else if (style === 'jade_blades') {
      const rad = Math.max(0.25, 1.9 - k * 1.6);
      orbitingBlades.forEach((b, idx) => {
        const ang = (idx / 6) * Math.PI * 2 + t * 0.22;
        b.position.set(vx + Math.cos(ang) * rad, 0.65 + (idx % 3) * 0.45, Math.sin(ang) * rad);
        b.lookAt(vx, 1.1, 0);
      });
      if (t % 9 === 0) sfx('blade');
      if (t % 4 === 0) spawnBurst3D(vx, rnd(0.4, 2.2), 0.1, '#4effa8', 9, 3.4, -0.2, 0.25);
    } else if (style === 'lion_quake') {
      quakePillars.forEach((p, idx) => {
        const targetY = idx === 1 ? 1.1 : 0.78;
        p.position.y += (targetY - p.position.y) * 0.22;
      });
      if (t % 12 === 0) { triggerShockwave(vx, 0.08, 0, '#ffcb4d', 6.5, true); shake = 16; sfx('quake'); }
    }
  }
  if (t === 145) {
    sfx('kick');
    playAnim(cut.A.rig, 'kick', 0.04);
    playAnim(cut.V.rig, 'ko', 0.06);
    shake = 20;
    spawnBurst3D(vx, 1.0, 0, hi, 95, 5.8, 0.75, 0.30);
    triggerShockwave(vx, 1.05, 0, hi, 6.5);
  } else if (t === 165) {
    sfx('gong');
  }
  if (t > 155 && vortexPillar.visible) pillarUniforms.uOpacity.value = Math.max(0, 1 - (t - 155) / 35);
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
  F.move = m; F.moveKey = k; F.f = 0; F.hit = false; F.slashShown = false; F.shotFired = false; F.shotFired2 = false; F.slammed = false; F.blinked = false;
  F.block = F.crouch = false;
  F.armorHits = m.lionCharge ? 1 : 0; // Gada's Auman Singa Emas grants 1-hit Super Armor!

  if (m.dive && F.y < 110) { F.vy = 19.5; sfx('jump'); }
  else if (m.flyKick && F.y < 60) { F.vy = 11.5; sfx('jump'); }
  else if (m.lionCharge) {
    sfx('roar');
    triggerShockwave(toWorldX(F.x), 1.15, 0.15, '#ffd452', 4.5);
    spawnBurst3D(toWorldX(F.x), 1.15, 0.15, '#ffbe38', 40, 4.5, 0.3, 0.28);
  }

  if (m.callout) {
    showCallout(F === P ? 0 : 1, m.name, 52);
    matchStats[F === P ? 0 : 1].specials++;
  }
  sfx(m.shot || m.skyStrike || m.uppercut || m.teleport ? 'charge' : 'whoosh');
  return true;
}

function control(F, dir, up, down, forceGuard = false) {
  if (F.stun || F.knockdown || F.move || F.dashT) return;
  F.crouch = down && !F.y;
  F.block = !F.y && (forceGuard || F.crouch || dir === -F.face);
  if (F.block && !F.wasBlocking) F.blockStartTick = tick;
  F.wasBlocking = F.block;
  if (up && !F.y) { F.vy = 19; sfx('jump'); }
  if (!F.crouch && !forceGuard && dir) {
    const fwd = F.speed, back = F.speed * 0.76;
    F.x += dir * (dir === F.face ? fwd : back);
    F.walk += 0.22;
    F.moving = tick;
  }
}

function land(A, B, m) {
  if (B.dodgeInvuln > 0) {
    sfx('whoosh');
    showCallout(B === P ? 0 : 1, 'HINDAR!', 44);
    spawnBurst3D(toWorldX(B.x), toWorldY(B.y) + 1.1, 0.15, '#c8f0ff', 24, 3.2, 0.2, 0.24, 0.16, 0.36);
    return;
  }

  const dir = Math.sign(B.x - A.x) || A.face;
  const bl = B.block && !B.move && !B.stun && !B.knockdown;
  const isParry = bl && (tick - B.blockStartTick <= 10);
  const hitX = toWorldX(B.x - dir * 50);
  const hitY = toWorldY(B.y) + (m.pose === 'kick' ? 1.38 : 1.18);
  const dmgScale = (!is2P && A === E) ? DIFFICULTIES[difficultyKey].dmgMult : 1.0;
  const rawDmg = Math.round(m.dmg * dmgScale);
  const aIdx = A === P ? 0 : 1, bIdx = B === P ? 0 : 1;

  if (isParry) {
    sfx('parry');
    triggerGuardShield(toWorldX(B.x), toWorldY(B.y), B.face, true);
    triggerShockwave(hitX, hitY, 0.2, '#ffe074', 4.8);
    spawnBurst3D(hitX, hitY, 0.2, '#ffe47a', 58, 5.2, 0.3, 0.30);
    showCallout(bIdx, 'PARRY SEMPURNA!', 60);
    matchStats[bIdx].parries++;
    B.meter = Math.min(100, B.meter + 18);
    B.stun = 3;
    if (!m.shot && !m.skyStrike) { A.stun = 24; A.move = null; A.moveKey = ''; }
    stop = 10; shake = 9; flash = 0.22;
    return;
  }

  // Gada's Super Armor absorbs 1 non-ultimate hit during Auman Singa Emas!
  const armored = !bl && B.armorHits > 0 && m.cost !== 100;
  if (armored) {
    B.armorHits--;
    B.hp = Math.max(1, B.hp - Math.round(rawDmg * 0.45));
    sfx('block');
    showCallout(bIdx, 'ZIRAH TITAN!', 42);
    spawnBurst3D(hitX, hitY, 0.2, '#ffd452', 36, 4.0, 0.3, 0.28);
    if (B.rig) B.rig.hitFlash = 0.65;
    stop = 5;
    return;
  }

  const hitSfx = bl ? 'block' : m.cost === 100 ? 'boom' : m.skyStrike ? 'thunder' : m.shot === 'earthwave' ? 'quake' : m.shot === 'twin_dagger' ? 'blade' : m.shot === 'fire' ? 'fire' : m.shot === 'spear' ? 'zap' : m.pose === 'kick' ? 'kick' : 'punch';
  sfx(hitSfx);
  B.stun = bl ? m.bs : m.hs;
  if (!bl) { B.move = null; B.moveKey = ''; }
  const chipDmg = (m.mega || m.lionCharge) ? Math.round(rawDmg * 0.20) : m.cost ? Math.round(rawDmg * 0.12) : 0;
  B.hp = Math.max(bl ? 1 : 0, B.hp - (bl ? chipDmg : rawDmg));

  if (bl) {
    triggerGuardShield(toWorldX(B.x), toWorldY(B.y), B.face, false);
    showCallout(bIdx, 'TANGKIS!', 42);
  } else {
    hurtTimer[bIdx] = 14;
    matchStats[aIdx].hits++;
    matchStats[aIdx].curCombo++;
    matchStats[aIdx].comboTimer = 88;
    if (matchStats[aIdx].curCombo > matchStats[aIdx].maxCombo) matchStats[aIdx].maxCombo = matchStats[aIdx].curCombo;
    matchStats[bIdx].curCombo = 0;
    if (matchStats[aIdx].curCombo >= 2) showCallout(aIdx, `${matchStats[aIdx].curCombo} HIT COMBO!`, 80);
    if (m.launchVy) { B.vy = m.launchVy; B.y = Math.max(B.y, 12); }
    if (m.knockdown && B.y < 30) B.knockdown = m.knockdown;
  }

  const big = m.dmg >= 90 || m.mega || m.uppercut || m.dive || m.lionCharge || m.teleport;
  spawnBurst3D(hitX, hitY, 0.18, bl ? '#9fd4ff' : A.spec.color, bl ? 30 : big ? 68 : 44, big ? 5.2 : 3.6);
  netEmitEv('burst', [Number(hitX.toFixed(2)), Number(hitY.toFixed(2)), 0.18, bl ? '#9fd4ff' : A.spec.color, bl ? 30 : big ? 68 : 44, big ? 5.2 : 3.6]);
  if (!bl && big) triggerShockwave(hitX, hitY, 0.18, A.spec.color, (m.mega || m.lionCharge) ? 6.6 : 4.5);
  if (!bl && B.rig) { B.rig.hitFlash = 1.0; netEmitEv('hf', [bIdx, (m.mega || m.dive || m.lionCharge) ? 19 : m.dmg > 80 ? 14 : 6]); }

  B.x += dir * (bl ? 20 : (m.flyKick || m.lionCharge) ? 72 : m.mega ? 54 : 36);
  A.meter = Math.min(100, A.meter + rawDmg * 0.15);
  B.meter = Math.min(100, B.meter + rawDmg * 0.10);
  stop = (m.mega || m.uppercut || m.dive || m.lionCharge) ? 10 : m.dmg > 80 ? 8 : 5;
  shake = (m.mega || m.dive || m.lionCharge) ? 19 : m.dmg > 80 ? 14 : 6;
  if (!bl && m.cost === 100) { stop = 4; startCut(A); }
}

function strike(A, B) {
  const m = A.move;
  if (!m || m.shot || m.skyStrike || A.hit) return;
  if (!A.slashShown && A.f === m.s + 1) {
    A.slashShown = true;
    triggerSlashArc(A === P ? 0 : 1, toWorldX(A.x), toWorldY(A.y), A.face, m.pose === 'kick', A.spec.color);
  }
  if (A.f <= m.s || A.f > m.s + m.a) return;
  const maxVertDiff = (m.uppercut || m.airOk) ? 260 : 165;
  if (Math.abs(B.x - A.x) > m.reach || Math.abs(B.y - A.y) > maxVertDiff) return;
  A.hit = true;
  land(A, B, m);
}

// ===== 4-Tier Adaptive AI (works dynamically for ALL 5 Fighters!) =====
function think() {
  const cfg = DIFFICULTIES[difficultyKey];
  const d = Math.abs(P.x - E.x), to = Math.sign(P.x - E.x) || -1;

  if (E.move && E.hit && Array.isArray(E.move.into) && Math.random() < cfg.comboRate * 0.12) {
    if (E.meter >= 100 && E.move.into.includes('i')) startMove(E, 'i');
    else if (E.meter >= 25 && E.move.into.includes('ex') && Math.random() < 0.5) startMove(E, 'ex');
    else if (E.move.into.includes('l') && Math.random() < 0.5) startMove(E, 'l');
    else if (E.move.into.includes('k')) startMove(E, 'k');
  }
  if (!E.move && !E.stun && P.y > 45 && d < 370 && Math.random() < cfg.antiAir * 0.14) {
    startMove(E, Math.random() < 0.45 ? 'uppercut' : 'k');
    return;
  }

  if (--ai.t < 0) {
    ai = { t: rnd(cfg.thinkMin, cfg.thinkMax), dir: d > 315 ? to : (Math.random() < 0.42 ? -to : 0), down: false, atk: null };
    if (d > 420 && Math.random() < cfg.specialRate) {
      if (E.meter >= 25 && Math.random() < cfg.exRate) ai.atk = 'ex';
      else if (E.shotCd <= 0 && Math.random() < 0.65) ai.atk = 'l';
    }
    if (d < 375 && Math.random() < cfg.atkRate) {
      if (E.meter >= 100 && Math.random() < 0.65) ai.atk = 'i';
      else if (E.meter >= 25 && Math.random() < cfg.exRate * 0.65) ai.atk = 'ex';
      else if (d > 220 && Math.random() < cfg.comboRate * 0.34) ai.atk = 'slide_kick';
      else ai.atk = Math.random() < 0.58 ? 'j' : 'k';
    }
    const incomingShot = shots.some((q) => q.o === P && Math.abs(q.x - E.x) < 340);
    if ((P.move && d < 420 || incomingShot) && Math.random() < cfg.blockRate) {
      ai.down = true; ai.dir = -to; ai.atk = null;
    }
  }
  if (ai.atk && startMove(E, ai.atk)) ai.atk = null;
  control(E, ai.dir || 0, false, ai.down);
}

function moveFighter(F) {
  const m = F.move;
  if (F.shotCd > 0) F.shotCd--;
  if (F.knockdown > 0) F.knockdown--;
  if (F.dashCd > 0) F.dashCd--;
  if (F.dodgeInvuln > 0) F.dodgeInvuln--;

  if (F.dashT > 0) {
    F.dashT--;
    const isBack = F.dashDir === -F.face;
    F.x += F.dashDir * (isBack ? 16.5 : 15.5);
    if (F.dashT % 3 === 0) {
      spawnBurst3D(toWorldX(F.x), 0.95, 0.08, isBack ? '#b8e8ff' : F.spec.color, 8, 2.2, 0.1, 0.24, 0.15, 0.30);
    }
  }

  if (m) {
    const wx = toWorldX(F.x), wy = toWorldY(F.y), col = F.spec.color;
    const opp = F === P ? E : P;
    if (m.dash && F.f > m.s - 6 && F.f <= m.s + 2 && !F.hit) F.x += F.face * m.dash;

    // NILAM EX: Shadow Teleport Behind Opponent (with safe corner fallback + 4-frame ambush telegraph)!
    if (m.teleport && !F.blinked && F.f === m.s - 3) {
      F.blinked = true;
      sfx('blink');
      spawnBurst3D(wx, 1.1, 0.1, '#b45cff', 48, 4.2, 0.1, 0.30);
      triggerShockwave(wx, 1.1, 0.1, '#b45cff', 3.2);
      const rawBehind = opp.x - opp.face * 185;
      const targetX = (rawBehind < 150 || rawBehind > W - 150) ? (opp.x + opp.face * 195) : rawBehind;
      F.x = Math.max(150, Math.min(W - 150, targetX));
      F.face = Math.sign(opp.x - F.x) || -F.face;
      const nwx = toWorldX(F.x);
      spawnBurst3D(nwx, 1.1, 0.1, '#ebd0ff', 48, 4.2, 0.1, 0.30);
      triggerShockwave(nwx, 1.1, 0.1, '#ebd0ff', 3.6);
    }

    // GADA EX: Armored Golden Lion Titan Bull-Rush!
    if (m.lionCharge && F.f >= m.s && F.f <= m.s + m.a) {
      F.x += F.face * 16.5;
      if (F.f % 2 === 0) {
        spawnBurst3D(wx - F.face * 0.25, 1.0, 0.1, '#ffd452', 7, 3.2, 0.2, 0.32, 0.18, 0.38);
      }
    }

    if (m.uppercut) {
      if (F.f === m.s) { F.vy = 21.5; sfx(F.charId === 'shura' ? 'zap' : 'fire'); triggerShockwave(wx, 0.25, 0, col, 3.4); }
      if (F.f >= m.s && F.f <= m.s + m.a) {
        F.x += F.face * 5.8;
        spawnBurst3D(wx + F.face * 0.25, wy + 1.15, 0.1, col, 5, 3.0, -0.25, 0.30, 0.2, 0.45);
      }
    } else if (m.slide && F.f >= m.s && F.f <= m.s + m.a) {
      F.x += F.face * 14.5;
      if (F.f % 2 === 0) {
        spawnBurst3D(wx - F.face * 0.3, 0.08, 0.1, col, 4, 2.2, 0.7, 0.24, 0.18, 0.38);
        spawnBurst3D(wx - F.face * 0.2, 0.06, 0.15, '#9fc4ec', 3, 2.0, 0.8, 0.18, 0.16, 0.32);
      }
    } else if (m.dive) {
      if (F.f >= m.s && F.y > 0) {
        F.x += F.face * 13.0; F.vy = -17.5;
        spawnBurst3D(wx, wy + 1.0, 0.1, col, 6, 2.6, 0.1, 0.30, 0.18, 0.38);
      }
    } else if (m.flyKick && F.f >= m.s && F.f <= m.s + m.a) {
      F.x += F.face * 15.0; F.vy = Math.max(F.vy, 0.2);
      if (F.f % 2 === 0) spawnBurst3D(wx - F.face * 0.4, wy + 1.1, 0.1, col, 5, 2.4, 0.1, 0.28, 0.18, 0.38);
    }
    if (++F.f > m.s + m.a + m.r) { F.move = null; F.moveKey = ''; F.armorHits = 0; }
  }

  if (F.y || F.vy) {
    F.y += F.vy; F.vy -= 1;
    if (F.y <= 0) {
      F.y = F.vy = 0; sfx('splash');
      const wx = toWorldX(F.x);
      spawnBurst3D(wx, 0.05, 0, '#9fc4ec', 26, 2.4, 0.5, 0.22);
      if (m && m.dive && !F.slammed) {
        F.slammed = true;
        sfx(F.charId === 'gada' ? 'quake' : 'boom'); shake = 18;
        triggerShockwave(wx, 0.18, 0.1, F.spec.color, 5.8, F.charId === 'gada');
        spawnBurst3D(wx, 0.22, 0.1, F.spec.color, 75, 5.6, 0.6, 0.32);
        const opp = F === P ? E : P;
        if (!over && !F.hit && Math.abs(opp.x - F.x) < 340 && opp.y < 140) { F.hit = true; land(F, opp, m); }
      }
    }
  }
  if (F.stun) F.stun--;
  F.x = Math.max(130, Math.min(W - 130, F.x));
}

function ambient() {
  if (--bolt < 0) { bolt = rnd(270, 540); triggerStormThunder(); }
  const beat = mode === 'menu' ? 48 : 32;
  const p = tick % (beat * 4);
  if (p % beat === 0) sfx('drum', mode === 'fight' ? 0.22 : 0.42);
  if (p === beat * 3 + beat / 2) sfx('drum', mode === 'fight' ? 0.16 : 0.32);
  if (mode !== 'fight' && p === 0) { tone_('sawtooth', 55); tone_('sine', 82.4); }
}

function spawnProjectile(F, kind, mega = false, yOff = 175, speedMult = 1.0) {
  const speeds = { fire: mega ? 18.5 : 17.5, spear: 22.8, crescent: 22.0, twin_dagger: 23.5, cyclone: 12.8, earthwave: 15.8 };
  const sfxMap = { fire: mega ? 'boom' : 'fire', spear: 'zap', crescent: 'blink', twin_dagger: 'blade', cyclone: 'whoosh', earthwave: 'quake' };
  sfx(sfxMap[kind] || 'fire');
  if (mega || kind === 'cyclone' || kind === 'earthwave') {
    triggerShockwave(toWorldX(F.x + F.face * 115), kind === 'earthwave' ? 0.1 : toWorldY(yOff), 0.15, F.spec.color, 4.2, kind === 'earthwave');
    shake = 10;
  }
  shots.push({
    id: net.nextShotId++,
    x: F.x + F.face * 145,
    y: kind === 'earthwave' ? 0 : kind === 'cyclone' ? 0 : yOff,
    v: F.face * (speeds[kind] || 17) * speedMult,
    o: F, m: F.move, kind, mega, age: 0,
    mesh: createShotMesh(kind, F.face, mega),
  });
}

function animateShotVisual(q) {
  const wx = toWorldX(q.x), wy = toWorldY(q.y);
  q.mesh.position.set(wx, wy, 0.08);
  const ud = q.mesh.userData;
  if (q.kind === 'fire') {
    ud.ring1.rotation.x += 0.24; ud.ring1.rotation.y += 0.28;
    ud.ring2.rotation.y -= 0.30; ud.ring2.rotation.z += 0.20;
    spawnBurst3D(wx - Math.sign(q.v || 1) * 0.28, wy, 0.08, q.mega ? '#ff6414' : '#ff922e', q.mega ? 6 : 4, q.mega ? 2.4 : 1.7, 0.05, q.mega ? 0.34 : 0.26, 0.20, 0.44);
  } else if (q.kind === 'spear') {
    const arr = ud.arcArr, dir = ud.face;
    for (let i = 0; i < 12; i++) {
      arr[i * 3] = (0.55 - (i / 11) * 1.45) * dir; arr[i * 3 + 1] = rnd(-0.24, 0.24); arr[i * 3 + 2] = rnd(-0.18, 0.18);
    }
    ud.arcGeo.attributes.position.needsUpdate = true;
    spawnBurst3D(wx - Math.sign(q.v || 1) * 0.28, wy, 0.08, '#62d4ff', 3, 1.7, 0.05, 0.22, 0.15, 0.32);
  } else if (q.kind === 'crescent') {
    ud.blade.rotation.z += 0.38; ud.outer.rotation.z -= 0.28;
    spawnBurst3D(wx, wy, 0.08, '#c87aff', 3, 1.8, 0.02, 0.24, 0.18, 0.36);
  } else if (q.kind === 'twin_dagger') {
    ud.aura.rotation.z += 0.35; ud.aura.rotation.x += 0.25;
    spawnBurst3D(wx - Math.sign(q.v || 1) * 0.2, wy, 0.08, '#38f092', 3, 1.5, 0.05, 0.20, 0.15, 0.32);
  } else if (q.kind === 'cyclone') {
    ud.cyl.rotation.y += 0.25; ud.ring1.rotation.z += 0.28; ud.ring2.rotation.z -= 0.24;
    spawnBurst3D(wx + rnd(-0.35, 0.35), rnd(0.2, 2.0), 0.1, '#4effaa', 5, 2.4, -0.3, 0.24, 0.22, 0.48);
  } else if (q.kind === 'earthwave') {
    const pulse = 0.85 + Math.sin(q.age * 0.65) * 0.25;
    ud.s1.scale.y = pulse; ud.crack.rotation.z += 0.18;
    if (q.age % 2 === 0) spawnBurst3D(wx, 0.14, 0.12, '#ffbe38', 5, 2.6, 0.9, 0.24, 0.18, 0.38);
  }
}

function step() {
  if (mode === 'select') {
    for (let i = 0; i < 2; i++) {
      if (previewPose[i].timer > 0 && --previewPose[i].timer === 0) {
        previewPose[i].pose = 'idle';
        syncPoseButtons(i, 'idle');
      }
    }
    return;
  }
  if (isLanGuest()) {
    stepLanGuest();
    return;
  }
  if (mode === 'vs') {
    if (--vsT <= 0) { reset(); setMode('fight'); }
    if (isLanHost() && ++net.snapTick % 2 === 0) netSendSnapshot();
    return;
  }
  if (mode !== 'fight') return;
  if (cut) {
    cutStep();
    if (isLanHost() && ++net.snapTick % 2 === 0) netSendSnapshot();
    return;
  }
  if (stop) { stop--; return; }

  for (let i = 0; i < 2; i++) {
    if (matchStats[i].comboTimer > 0 && --matchStats[i].comboTimer === 0) matchStats[i].curCombo = 0;
    if (calloutTimer[i] > 0 && --calloutTimer[i] === 0) calloutEl[i].classList.remove('show');
    if (hurtTimer[i] > 0) hurtTimer[i]--;
  }

  if (!over && clock > 98 * 60) {
    P.face = 1; E.face = -1; clock--;
  } else if (!over) {
    P.face = Math.sign(E.x - P.x) || 1;
    E.face = -P.face;
    if (P.queue) { if (startMove(P, P.queue.k) || --P.queue.t < 0) P.queue = null; }
    control(P, (keys.d ? 1 : 0) - (keys.a ? 1 : 0), keys.w, keys.s, touchGuardHeld);
    if (isLanHost()) {
      if (E.queue) { if (startMove(E, E.queue.k) || --E.queue.t < 0) E.queue = null; }
      const rk = net.remoteKeys;
      control(E, (rk.d ? 1 : 0) - (rk.a ? 1 : 0), rk.w, rk.s, net.remoteGuard);
    } else if (is2P) {
      if (E.queue) { if (startMove(E, E.queue.k) || --E.queue.t < 0) E.queue = null; }
      control(E, (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0), keys.arrowup, keys.arrowdown);
    } else think();
  }

  if (clock === 5938) sfx('gong');
  if (clock === 5910) sfx('drum', 1);

  moveFighter(P); moveFighter(E);

  // Trigger All 5 Fighters' Unique Projectiles & Sky Strikes!
  for (const F of [P, E]) {
    if (!F.move) continue;
    if (F.move.shot && !F.shotFired && F.f >= F.move.s) {
      F.shotFired = true;
      spawnProjectile(F, F.move.shot, Boolean(F.move.mega), F.move.shot === 'twin_dagger' ? 155 : 175, 1.0);
    }
    // SEKAR: 2nd staggered Twin Jade Dagger 5 frames later!
    if (F.move.shot === 'twin_dagger' && F.shotFired && !F.shotFired2 && F.f >= F.move.s + 5) {
      F.shotFired2 = true;
      spawnProjectile(F, 'twin_dagger', false, 205, 1.08);
    }
    if (F.move.skyStrike && !F.shotFired && F.f >= F.move.s) {
      F.shotFired = true;
      sfx('skyWarn');
      const target = F === P ? E : P;
      skyStrikes.push({ x: target.x, target, t: 38, maxT: 38, o: F, m: F.move });
    }
  }

  // Shura's Sky Lightning Telegraphs
  if (skyStrikes.length > 0) {
    const sk = skyStrikes[0]; sk.t--;
    const wx = toWorldX(sk.x); skySigilGroup.position.x = wx;
    const prog = 1 - sk.t / sk.maxT;
    sigilOuter.material.opacity = 0.45 + prog * 0.55;
    sigilInner.material.opacity = 0.55 + prog * 0.45;
    sigilOuter.scale.setScalar(1.25 - prog * 0.45);
    sigilInner.rotation.z += 0.22;
    if (sk.t % 4 === 0) spawnBurst3D(wx, 0.08, 0, '#62d4ff', 4, 1.8, -0.3, 0.20, 0.2, 0.4);
    if (sk.t <= 0) {
      fireLightningBolt(skyBolts[0], wx + rnd(-0.35, 0.35), 6.2, 0, wx, 0.05, 0, 0.42);
      fireLightningBolt(skyBolts[1], wx + rnd(-0.25, 0.25), 6.0, 0.15, wx, 0.05, 0, 0.32);
      triggerShockwave(wx, 0.35, 0, '#62d4ff', 4.6);
      spawnBurst3D(wx, 0.35, 0, '#8ce8ff', 65, 5.2, 0.5, 0.26);
      thunderFlash = 0.7; shake = 14; sfx('thunder'); sfx('zap');
      const tg = sk.target;
      if (!over && Math.abs(tg.x - sk.x) < 125 && tg.y < 140) land(sk.o, tg, sk.m);
      skyStrikes.shift();
      if (skyStrikes.length === 0) { sigilOuter.material.opacity = 0; sigilInner.material.opacity = 0; }
    }
  }

  // Mid-Air Projectile Clash!
  if (shots.length >= 2) {
    for (let a = 0; a < shots.length; a++) {
      for (let b = a + 1; b < shots.length; b++) {
        const ya = shots[a].kind === 'cyclone' ? 140 : shots[a].y;
        const yb = shots[b].kind === 'cyclone' ? 140 : shots[b].y;
        if (shots[a].o !== shots[b].o && Math.abs(shots[a].x - shots[b].x) < 115 && Math.abs(ya - yb) < 140) {
          const cx = toWorldX((shots[a].x + shots[b].x) * 0.5), cy = Math.max(0.6, toWorldY((ya + yb) * 0.5));
          spawnBurst3D(cx, cy, 0.1, shots[a].o.spec.color, 55, 5.5, 0.3, 0.28);
          spawnBurst3D(cx, cy, 0.1, shots[b].o.spec.color, 55, 5.5, 0.3, 0.28);
          triggerShockwave(cx, cy, 0.1, shots[a].o.spec.color, 5.8);
          triggerShockwave(cx, cy, 0.1, shots[b].o.spec.color, 4.2);
          sfx('clash');
          showCallout(0, 'BENTROK!', 52); showCallout(1, 'BENTROK!', 52);
          flash = 0.42; shake = 14; stop = 7;
          shots[a].dead = shots[b].dead = true;
        }
      }
    }
  }

  // Update All 5 Unique Projectile Behaviors!
  shots = shots.filter((q) => {
    if (q.dead) { disposeShotMesh(q.mesh); return false; }
    q.age++;
    // NILAM'S SABIT BULAN BOOMERANG CURVE: smooth deceleration to apex then sweeping return!
    if (q.kind === 'crescent') {
      q.v = Math.max(-24, Math.min(24, q.v - q.o.face * 0.62));
      if (q.age === 35) {
        sfx('blink');
        spawnBurst3D(toWorldX(q.x), toWorldY(q.y), 0.1, '#ebd0ff', 18, 3.0, 0.05, 0.28, 0.16, 0.36);
      }
    }
    q.x += q.v;
    const wx = toWorldX(q.x), wy = toWorldY(q.y);
    animateShotVisual(q);

    const t = q.o === P ? E : P;
    const hitRange = (q.mega || q.kind === 'cyclone') ? 132 : 104;
    const hitMaxY = q.kind === 'earthwave' ? 92 : q.kind === 'cyclone' ? 280 : (q.mega ? 225 : 195);
    if (!over && Math.abs(t.x - q.x) < hitRange && t.y < hitMaxY) {
      const impY = Math.max(0.35, wy);
      spawnBurst3D(wx, impY, 0.16, q.o.spec.color, (q.mega || q.kind === 'cyclone') ? 90 : 52, 5.2, 0.4, 0.30);
      netEmitEv('burst', [Number(wx.toFixed(2)), Number(impY.toFixed(2)), 0.16, q.o.spec.color, (q.mega || q.kind === 'cyclone') ? 90 : 52, 5.2]);
      triggerShockwave(wx, impY, 0.16, q.o.spec.color, (q.mega || q.kind === 'cyclone') ? 6.5 : 4.4, q.kind === 'earthwave');
      land(q.o, t, q.m);
      disposeShotMesh(q.mesh);
      return false;
    }
    if (q.x < -140 || q.x > W + 140 || q.age > 95) { disposeShotMesh(q.mesh); return false; }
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
      netEmitEv('storm', [Number(toWorldX((P.x + E.x) * 0.5).toFixed(2))]);
      const w = (P.hp / P.maxHp) >= (E.hp / E.maxHp) ? 0 : 1;
      wins[w]++; P.win = w === 0; E.win = w === 1;
    }
  } else if (++over > 155) {
    if (wins[0] > 1 || wins[1] > 1) {
      openVictoryScreen();
      netEmitEv('vic', [wins[0], wins[1]]);
    } else {
      reset();
      netEmitEv('rst', []);
    }
  }
  const snapDiv = net.transport === 'mqtt' ? 3 : 2;
  if (isLanHost() && ++net.snapTick % snapDiv === 0) netSendSnapshot();
}

// ===== WiFi LAN Host Snapshot Broadcast & Guest Sync Playback =====
function packFighter(F) {
  return [
    Math.round(F.x), Math.round(F.y), F.face, Math.round(F.hp), Math.round(F.meter),
    F.moveKey || '', F.f, F.stun, F.knockdown, F.block ? 1 : 0, F.crouch ? 1 : 0,
    F.dashT, F.dashDir, (tick - F.moving < 4) ? 1 : 0, Number(F.walk.toFixed(2)), F.win ? 1 : 0, F.shotCd,
  ];
}

function netSendSnapshot() {
  if (!P || !E) return;
  netSend({
    type: 'st',
    m: mode, vt: vsT, ck: clock, ov: over, w: wins,
    p: packFighter(P),
    e: packFighter(E),
    sh: shots.map((q) => [q.id, Math.round(q.x), Math.round(q.y), Number(q.v.toFixed(1)), q.kind, q.mega ? 1 : 0, q.o === P ? 0 : 1, q.age]),
    sk: skyStrikes.length ? [Math.round(skyStrikes[0].x), skyStrikes[0].t, skyStrikes[0].maxT] : null,
    ms: [
      matchStats[0].maxCombo, matchStats[0].hits, matchStats[0].parries, matchStats[0].specials,
      matchStats[1].maxCombo, matchStats[1].hits, matchStats[1].parries, matchStats[1].specials,
    ],
  }, true);
}

function unpackFighter(F, arr, isP1) {
  if (!F || !arr) return;
  const prevHp = F.hp;
  const [tx, ty, face, hp, meter, moveKey, f, stun, kd, bl, cr, dashT, dashDir, mv, walk, win, shotCd] = arr;
  // Snap on large teleport jumps, smoothly interpolate normal steps
  if (Math.abs(tx - F.x) > 220) F.x = tx;
  if (!net.interp) net.interp = { px: P.x, py: P.y, ex: E.x, ey: E.y };
  if (isP1) { net.interp.px = tx; net.interp.py = ty; }
  else { net.interp.ex = tx; net.interp.ey = ty; }
  F.face = face; F.hp = hp; F.meter = meter;
  F.moveKey = moveKey; F.move = moveKey ? F.moves[moveKey] : null;
  F.f = f; F.stun = stun; F.knockdown = kd;
  F.block = Boolean(bl); F.crouch = Boolean(cr);
  F.dashT = dashT; F.dashDir = dashDir;
  if (mv) F.moving = tick;
  F.walk = walk; F.win = Boolean(win); F.shotCd = shotCd || 0;
  if (hp < prevHp) hurtTimer[isP1 ? 0 : 1] = 12;
}

function applyLanSnapshot(msg) {
  if (!P || !E) return;
  if (msg.m === 'fight' && mode === 'vs') setMode('fight');
  else if (msg.m === 'vs' && mode !== 'vs') setMode('vs');
  vsT = msg.vt; clock = msg.ck; over = msg.ov;
  wins = [msg.w[0], msg.w[1]];
  if (msg.ms) {
    matchStats[0].maxCombo = msg.ms[0]; matchStats[0].hits = msg.ms[1]; matchStats[0].parries = msg.ms[2]; matchStats[0].specials = msg.ms[3];
    matchStats[1].maxCombo = msg.ms[4]; matchStats[1].hits = msg.ms[5]; matchStats[1].parries = msg.ms[6]; matchStats[1].specials = msg.ms[7];
  }
  unpackFighter(P, msg.p, true);
  unpackFighter(E, msg.e, false);

  // Sync 3D Projectiles
  const seen = new Set();
  for (const s of (msg.sh || [])) {
    const [id, x, y, v, kind, mega, oIdx, age] = s;
    seen.add(id);
    let rec = net.shotMap.get(id);
    if (!rec) {
      rec = { id, x, y, v, kind, mega: Boolean(mega), age, mesh: createShotMesh(kind, Math.sign(v) || (oIdx === 0 ? 1 : -1), Boolean(mega)) };
      net.shotMap.set(id, rec);
    } else {
      rec.x = x; rec.y = y; rec.v = v; rec.age = age;
    }
  }
  for (const [id, rec] of net.shotMap) {
    if (!seen.has(id)) { disposeShotMesh(rec.mesh); net.shotMap.delete(id); }
  }
  net.guestSky = msg.sk;
}

function replayLanEvent(msg) {
  const { k, a } = msg;
  if (k === 'sfx') sfx(a[0], a[1] === null ? undefined : a[1], true);
  else if (k === 'shock') triggerShockwave(a[0], a[1], a[2], a[3], a[4], Boolean(a[5]), true);
  else if (k === 'slash') triggerSlashArc(a[0], a[1], a[2], a[3], Boolean(a[4]), a[5], true);
  else if (k === 'guard') triggerGuardShield(a[0], a[1], a[2], Boolean(a[3]), true);
  else if (k === 'bolt' && skyBolts[a[0]]) fireLightningBolt(skyBolts[a[0]], a[1], a[2], a[3], a[4], a[5], a[6], a[7], true);
  else if (k === 'burst') spawnBurst3D(a[0], a[1], a[2], a[3], a[4], a[5]);
  else if (k === 'call') showCallout(a[0], a[1], a[2], true);
  else if (k === 'hf') {
    const rig = a[0] === 0 ? P?.rig : E?.rig;
    if (rig) rig.hitFlash = 1.0;
    shake = Math.max(shake, a[1] || 8);
  } else if (k === 'storm') triggerStormThunder(a[0]);
  else if (k === 'cutS') startCut(a[0] === 0 ? P : E, true);
  else if (k === 'cutE') endCut(true);
  else if (k === 'rst') reset();
  else if (k === 'vic') { wins = [a[0], a[1]]; openVictoryScreen(); }
}

function stepLanGuest() {
  for (let i = 0; i < 2; i++) {
    if (calloutTimer[i] > 0 && --calloutTimer[i] === 0) calloutEl[i].classList.remove('show');
    if (hurtTimer[i] > 0) hurtTimer[i]--;
  }
  if (mode === 'vs') { if (vsT > 0) vsT--; return; }
  if (mode !== 'fight') return;
  if (cut) { cutStep(); return; }
  if (net.interp && P && E) {
    P.x += (net.interp.px - P.x) * 0.45;
    P.y += (net.interp.py - P.y) * 0.45;
    E.x += (net.interp.ex - E.x) * 0.45;
    E.y += (net.interp.ey - E.y) * 0.45;
  }
  for (const rec of net.shotMap.values()) {
    rec.x += rec.v * 0.5;
    rec.age++;
    animateShotVisual(rec);
  }
  if (net.guestSky) {
    const [sx, t, maxT] = net.guestSky;
    const wx = toWorldX(sx);
    skySigilGroup.position.x = wx;
    const prog = 1 - t / Math.max(1, maxT);
    sigilOuter.material.opacity = 0.45 + prog * 0.55;
    sigilInner.material.opacity = 0.55 + prog * 0.45;
    sigilOuter.scale.setScalar(1.25 - prog * 0.45);
    sigilInner.rotation.z += 0.22;
  } else {
    sigilOuter.material.opacity = 0; sigilInner.material.opacity = 0;
  }
}

function sendGuestInputState() {
  if (!isLanGuest() || mode !== 'fight') return;
  const a = Boolean(keys.a || keys.arrowleft);
  const d = Boolean(keys.d || keys.arrowright);
  const w = Boolean(keys.w || keys.arrowup);
  const s = Boolean(keys.s || keys.arrowdown);
  const g = Boolean(touchGuardHeld);
  const sig = `${a?1:0}${d?1:0}${w?1:0}${s?1:0}${g?1:0}`;
  if (sig === net.lastInKey) return;
  net.lastInKey = sig;
  netSend({ type: 'in', a, d, w, s, g });
}

// ===== Sync 3D Fighters, Camera, Environment & Forged HUD =====
function desiredAnim(F) {
  if (mode === 'select') return previewPose[F.isP1 ? 0 : 1].pose || 'idle';
  if ((over && F.hp <= 0) || F.knockdown > 0) return 'ko';
  if (over && F.win) return 'victory';
  const m = F.move;
  if (m) {
    const wind = m.pose === 'kick' ? 'windk' : 'windp';
    if (m.teleport) return F.f < m.s - 3 ? 'windp' : F.f < m.s ? 'block' : 'punch';
    if (m.shot || m.skyStrike) return F.f > 4 ? 'special' : 'windp';
    if (m.lionCharge) return F.f < m.s ? 'block' : 'punch';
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
  if (F.crouch || (F.block && F === E && !is2P && ai.down)) return 'crouch';
  if (F.block) return 'block';
  if (tick - F.moving < 4) {
    return F.rig?.has12 ? ['walk1', 'idle', 'walk2', 'idle'][Math.floor(F.walk / 1.6) % 4] : 'walk';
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
    const isWalking = tick - F.moving < 4 && !m && !F.y;
    const walkHop = isWalking ? Math.abs(Math.sin(F.walk)) * (rig.has12 ? 0.035 : 0.055) : 0;
    const walkLean = (!rig.has12 && isWalking) ? Math.sin(F.walk) * 0.06 : 0;

    let scaleY = (anim === 'crouch' || m?.low) ? 0.88 : 1.0;
    let rotZ = walkLean;
    let extraYaw = 0;
    if (F.dashT > 0) rotZ = F.dashDir === F.face ? -0.18 : 0.16;
    else if (m?.lionCharge && F.f >= m.s) { rotZ = -0.22; scaleY = 1.05; }
    else if (m?.uppercut && F.f >= m.s) { rotZ = 0.24; scaleY = 1.06; extraYaw = 0.22; }
    else if (m?.slide && F.f >= m.s) { scaleY = 0.72; rotZ = 0.36; }
    else if (m?.dive && F.f >= m.s) rotZ = -0.52;
    else if (m?.flyKick && F.f >= m.s) rotZ = -0.24;
    else if (m && (anim === 'punch' || anim === 'special')) rotZ = -0.06;
    else if (anim === 'hit') rotZ = 0.08;

    const baseYaw = mode === 'select'
      ? (F.face > 0 ? 0.22 : (Math.PI - 0.22))
      : (F.face > 0 ? (0.05 + extraYaw) : (Math.PI - 0.05 - extraYaw));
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

  if (mode === 'select') {
    const isSel = (F.isP1 ? 0 : 1) === activeSelectSlot;
    rig.auraLight.intensity = isSel ? 3.2 : 1.5;
    if (isSel && Math.random() < 0.22) spawnBurst3D(wx, 0.35 + Math.random() * 1.1, 0.1, F.spec.color, 1, 1.2, -0.25, 0.22, 0.35, 0.7);
  } else if (mode === 'fight' && !cut && F.move && (F.move.cost || F.move.lionCharge) && F.f <= F.move.s + F.move.a) {
    spawnBurst3D(wx, wy + 1.15, 0, F.spec.color, 3, 2.0, 0.15, 0.24, 0.2, 0.42);
    rig.auraLight.intensity = 4.6;
  } else {
    rig.auraLight.intensity = 1.5;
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
  } else if (mode === 'select') {
    const a = tick * 0.005;
    if (window.innerWidth < 640 && P && E) {
      // Mobile portrait: zoom heroically onto the active selected fighter in the top preview window!
      const focusF = activeSelectSlot === 0 ? P : E;
      const fx = toWorldX(focusF.x);
      _targetPos.set(fx + Math.sin(a) * 0.35, 1.24, 3.65);
      _targetLook.set(fx, 0.96, 0);
    } else {
      // Desktop & tablet: heroic showcase framing both fighters between the two game stat cards!
      _targetPos.set(Math.sin(a) * 0.45, 1.46 + Math.sin(a * 0.8) * 0.06, 5.25);
      _targetLook.set(0, 1.18, -0.2);
    }
  } else if (mode === 'victory') {
    const winner = P.win ? P : E;
    const wx = toWorldX(winner.x), a = tick * 0.006;
    _targetPos.set(wx + Math.sin(a) * 1.15, 1.48, 3.6);
    _targetLook.set(wx, 1.18, 0);
  } else if (mode === 'vs') {
    const p = 1 - vsT / 135;
    if (p < 0.45) {
      const k = p / 0.45;
      _targetPos.set(toWorldX(P.x) + 0.55 - k * 0.18, 1.46, 2.35);
      _targetLook.set(toWorldX(P.x), 1.38, 0);
      if (Math.random() < 0.45) spawnBurst3D(toWorldX(P.x), 1.3, 0, P.spec.color, 2, 1.6, 0.2);
    } else if (p < 0.85) {
      const k = (p - 0.45) / 0.4;
      _targetPos.set(toWorldX(E.x) - 0.55 + k * 0.18, 1.46, 2.35);
      _targetLook.set(toWorldX(E.x), 1.38, 0);
      if (Math.random() < 0.45) spawnBurst3D(toWorldX(E.x), 1.3, 0, E.spec.color, 2, 1.6, 0.2);
    } else {
      _targetPos.set(0, 1.52, 6.2); _targetLook.set(0, 1.38, -0.5);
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
    _targetPos.set(midX + angleShift, dynamicCam ? 1.72 : 1.50, dist);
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
    if (hpTrail[i] > F.hp) hpTrail[i] = Math.max(F.hp, hpTrail[i] - dt * 260);
    else hpTrail[i] = F.hp;
    const pct = (F.hp / F.maxHp) * 100;
    hpEl[i].style.width = `${pct}%`;
    hpEl[i].classList.toggle('low', pct <= 25);
    hpTrailEl[i].style.width = `${(hpTrail[i] / F.maxHp) * 100}%`;
    hpNumEl[i].textContent = Math.ceil(F.hp);
    portEl[i].classList.toggle('hurt', hurtTimer[i] > 0);
    winsEl[i].forEach((pip, k) => pip.classList.toggle('won', k < wins[i]));
    meterEl[i].forEach((seg, k) => { seg.style.width = `${Math.max(0, Math.min(1, F.meter / 25 - k)) * 100}%`; });
    const full = F.meter >= 100;
    meterBoxEl[i].classList.toggle('full', full);
    const keyEx = i === 0 ? 'S,S,L' : (is2P ? '↓,↓,3' : 'EX');
    const keyUlt = i === 0 ? 'I' : (is2P ? 'Num5' : 'ULT');
    meterHintEl[i].textContent = full
      ? `${keyUlt}: ${F.spec.ultLabel.toUpperCase()} SIAP!`
      : F.meter >= 25
        ? `${keyEx}: ${F.spec.exLabel.toUpperCase()} SIAP`
        : `${i === 0 ? 'L' : (is2P ? 'Num3' : 'JURUS')}: ${F.spec.lLabel.toUpperCase()}`;
    meterHintEl[i].classList.toggle('meter-ready', F.meter >= 25);
  }
  // Sync mobile touch special/EX/ULT ready states (Guest phone tracks E!)
  const localF = isLanGuest() ? E : P;
  tBtnEx.classList.toggle('ready', localF.meter >= 25);
  tBtnUlt.classList.toggle('ready', localF.meter >= 100);
  tBtnL.style.opacity = localF.shotCd > 0 ? '0.52' : '1';

  const secs = Math.max(0, Math.ceil(clock / 60));
  clockEl.textContent = secs;
  clockEl.classList.toggle('urgent', secs <= 15);
  if (!cut) {
    if (over) announce(`${P.win ? P.spec.name : E.spec.name} MENANG`);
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

  for (let i = 0; i < 4; i++) {
    if (Math.random() < 0.72) { const b = BRAZIERS[i]; spawnEmber3D(b[0], b[1], b[2], b[3]); }
  }
  if (Math.random() < 0.65) {
    spawnParticleRaw(rnd(-6.5, 6.5), 0.04, rnd(-2.5, 2.2), rnd(-0.4, 0.4), rnd(0.65, 1.35), rnd(-0.4, 0.4), 0.85, 1.05, 1.35, rnd(0.16, 0.30), 0.11, 1.3);
  }
  flushParticles();

  for (let i = 0; i < ripples.length; i++) {
    const rp = ripples[i]; rp.t += dt * 1.45;
    if (rp.t >= 1) { rp.t = 0; rp.mesh.position.set(rnd(-6.8, 6.8), 0.014, rnd(-2.6, 2.0)); }
    rp.mesh.scale.setScalar(0.5 + rp.t * 4.0); rp.mesh.material.opacity = (1 - rp.t) * 0.34;
  }
  for (let i = 0; i < mistSprites.length; i++) {
    const m = mistSprites[i]; m.sp.position.x = m.bx + Math.sin(simTimeSec * m.speed + m.phase) * 1.1;
  }
  for (let i = 0; i < brazierLights.length; i++) {
    const b = brazierLights[i]; b.light.intensity = b.base + Math.sin(simTimeSec * 13 + b.phase) * 1.1 + (Math.random() - 0.5) * 0.7;
  }
  if (stormLife > 0) {
    stormLife = Math.max(0, stormLife - dt);
    const k = stormLife / 0.65;
    const pulse = k > 0.72 ? 1.0 : k > 0.54 ? 0.25 : k > 0.32 ? 0.92 : (k / 0.32);
    if (stormRestrike > 0 && stormLife < stormRestrike) { stormRestrike = 0; thunderFlash = Math.max(thunderFlash, 0.88); }
    stormBoltMat.opacity = pulse; stormRibbonMat.opacity = pulse; stormGlow.material.opacity = pulse * 0.9;
  } else {
    stormBoltMat.opacity = 0; stormRibbonMat.opacity = 0; stormGlow.material.opacity = 0;
  }
  if (thunderFlash > 0) {
    thunderLight.intensity = thunderFlash * 6.8; rainUniforms.uThunder.value = thunderFlash;
    thunderFlash = Math.max(0, thunderFlash - dt * 2.6);
  } else { thunderLight.intensity = 0; rainUniforms.uThunder.value = 0; }

  for (let i = 0; i < shockRings.length; i++) {
    const s = shockRings[i];
    if (s.t > 0) {
      s.t = Math.max(0, s.t - dt * 3.0);
      s.mesh.scale.setScalar(0.5 + (1 - s.t) * s.maxScale);
      if (!s.flat) s.mesh.lookAt(camera.position);
      s.mesh.material.opacity = s.t * 0.85;
    } else s.mesh.material.opacity = 0;
  }
  for (let i = 0; i < slashArcs.length; i++) {
    const s = slashArcs[i];
    if (s.t > 0) { s.t = Math.max(0, s.t - dt * 6.5); s.mesh.rotation.z += s.spin * dt; s.mesh.material.opacity = s.t * 0.92; }
    else s.mesh.material.opacity = 0;
  }
  if (guardT > 0) {
    guardT = Math.max(0, guardT - dt * 5.2);
    guardShield.scale.setScalar(0.8 + (1 - Math.min(1, guardT)) * 0.55);
    guardShield.material.opacity = Math.min(1, guardT) * 0.88;
  } else guardShield.material.opacity = 0;

  for (let i = 0; i < skyBolts.length; i++) {
    const b = skyBolts[i];
    if (b.t > 0) { b.t = Math.max(0, b.t - dt * 4.5); b.line.material.opacity = b.t; }
    else b.line.material.opacity = 0;
  }
  const stormTint = thunderFlash * 0.18;
  if (flash > 0.01) { flashEl.style.background = '#fff'; flashEl.style.opacity = flash.toFixed(2); flash = Math.max(0, flash - dt * 2.8); }
  else if (stormTint > 0.01) { flashEl.style.background = '#b8daff'; flashEl.style.opacity = stormTint.toFixed(2); }
  else flashEl.style.opacity = '0';
}

// ===== UI Controls, WiFi LAN Lobby, Character Select & Input Binding =====
function applyGameMode(twoPlayer, lanMode = false) {
  is2P = Boolean(twoPlayer || lanMode);
  const activeVal = lanMode ? '2' : (is2P ? '1' : '0');
  modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pvp === activeVal)));
  diffPanel.classList.toggle('disabled', is2P);
  hudSubEl.textContent = isLanActive() ? `WIFI ${net.roomCode}` : (is2P ? '2P LOKAL' : DIFFICULTIES[difficultyKey].label);
  syncRosterVisualUI();
}
modeBtns.forEach((btn) => btn.addEventListener('click', () => {
  audioInit(); sfx('click');
  if (btn.dataset.pvp === '2') {
    openLanModal();
  } else {
    if (isLanActive()) disconnectLan(true);
    applyGameMode(btn.dataset.pvp === '1', false);
  }
}));

// ===== Multiplayer Lobby UI Helpers & Zero-Dependency MQTT-over-WSS Engine =====
const _txtEnc = new TextEncoder();
const _txtDec = new TextDecoder();

function mqttEncStr(s) {
  const b = _txtEnc.encode(s);
  const out = new Uint8Array(2 + b.length);
  out[0] = (b.length >> 8) & 255; out[1] = b.length & 255;
  out.set(b, 2);
  return out;
}
function mqttEncRemLen(len) {
  const out = [];
  do { let d = len % 128; len = Math.floor(len / 128); if (len > 0) d |= 128; out.push(d); } while (len > 0);
  return new Uint8Array(out);
}
function mqttConcat(...arrs) {
  let total = 0;
  for (let i = 0; i < arrs.length; i++) total += arrs[i].length;
  const out = new Uint8Array(total);
  let off = 0;
  for (let i = 0; i < arrs.length; i++) { out.set(arrs[i], off); off += arrs[i].length; }
  return out;
}
function mqttBuildConnect(cid) {
  const vh = mqttConcat(mqttEncStr('MQTT'), new Uint8Array([4, 2, 0, 30]));
  const pl = mqttEncStr(cid);
  return mqttConcat(new Uint8Array([0x10]), mqttEncRemLen(vh.length + pl.length), vh, pl);
}
function mqttBuildSub(pktId, topic) {
  const vh = new Uint8Array([(pktId >> 8) & 255, pktId & 255]);
  const pl = mqttConcat(mqttEncStr(topic), new Uint8Array([0]));
  return mqttConcat(new Uint8Array([0x82]), mqttEncRemLen(vh.length + pl.length), vh, pl);
}
function mqttBuildPub(topic, text) {
  const t = mqttEncStr(topic);
  const p = _txtEnc.encode(text);
  return mqttConcat(new Uint8Array([0x30]), mqttEncRemLen(t.length + p.length), t, p);
}
function mqttConsumeFrames(buf, onFrame) {
  let off = 0;
  while (off + 2 <= buf.length) {
    const type = buf[off] >> 4;
    let mul = 1, rem = 0, pos = off + 1, ok = false;
    while (pos < buf.length && pos < off + 5) {
      const b = buf[pos++];
      rem += (b & 127) * mul;
      mul *= 128;
      if ((b & 128) === 0) { ok = true; break; }
    }
    if (!ok || pos + rem > buf.length) break;
    onFrame(type, buf[off], buf.subarray(pos, pos + rem));
    off = pos + rem;
  }
  return buf.subarray(off);
}

function setLanBadge(text, state = 'ok') {
  lanStatusText.textContent = text;
  lanStatusBadge.className = state === 'err' ? 'lan-status-badge err' : state === 'busy' ? 'lan-status-badge busy' : 'lan-status-badge';
}

function showLanFeedback(msg, isErr = false) {
  if (!msg) { lanFeedback.textContent = ''; lanFeedback.className = 'lan-feedback'; return; }
  lanFeedback.textContent = msg;
  lanFeedback.className = isErr ? 'lan-feedback show err' : 'lan-feedback show';
}

function setLanTab(tab) {
  const isHost = tab === 'host';
  lanTabHost.setAttribute('aria-selected', String(isHost));
  lanTabJoin.setAttribute('aria-selected', String(!isHost));
  lanPaneHost.classList.toggle('active', isHost);
  lanPaneJoin.classList.toggle('active', !isHost);
  if (!isHost && !net.connecting) setTimeout(() => lanCodeInput.focus(), 40);
}

function renderLanRooms(rooms) {
  lanRoomCount.textContent = `${rooms.length} Room`;
  if (!rooms.length) {
    lanRoomsBox.style.display = 'none';
    lanRoomsList.innerHTML = '';
    return;
  }
  lanRoomsBox.style.display = 'flex';
  lanRoomsList.innerHTML = rooms.map((r) => {
    const hostName = ROSTER[r.hostChar]?.name || 'KAIZAN';
    return `<div class="lan-room-item"><div><strong>ROOM ${r.code}</strong><span>Host: ${hostName} (WiFi Lokal)</span></div><button class="primary-btn lan-mini-btn" type="button" data-join-code="${r.code}">Gabung</button></div>`;
  }).join('');
  lanRoomsList.querySelectorAll('[data-join-code]').forEach((b) => {
    b.addEventListener('click', () => { audioInit(); sfx('click'); joinLanRoom(b.dataset.joinCode, true); });
  });
}

function ensureLanWs() {
  if (net.ws && (net.ws.readyState === WebSocket.OPEN || net.ws.readyState === WebSocket.CONNECTING)) return;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}/ws`);
  net.ws = ws;
  ws.addEventListener('open', () => { if (net.transport !== 'mqtt') ws.send(JSON.stringify({ type: 'list' })); });
  ws.addEventListener('message', (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    handleLanMessage(msg);
  });
  ws.addEventListener('close', () => {
    const wasWs = net.transport === 'ws' && (isLanActive() || lanWaitingBox.classList.contains('open'));
    net.ws = null;
    if (wasWs) {
      resetLanState();
      showCallout(0, 'KONEKSI WIFI TERPUTUS', 90, true);
      if (mode === 'fight' || mode === 'select' || mode === 'vs') returnToMenu();
    }
  });
}

function makeShareRoomUrl(code, brokerIdx = 0) {
  const base = `${location.origin}${location.pathname}`;
  return brokerIdx > 0 ? `${base}?room=${code}-${brokerIdx}` : `${base}?room=${code}`;
}

function clearNetTimers() {
  if (net.pingTimer) { clearInterval(net.pingTimer); net.pingTimer = null; }
  if (net.helloTimer) { clearInterval(net.helloTimer); net.helloTimer = null; }
  if (net.joinTimeout) { clearTimeout(net.joinTimeout); net.joinTimeout = null; }
}

function destroyMqtt() {
  clearNetTimers();
  net.connecting = false;
  const old = net.mqtt;
  net.mqtt = null;
  if (net.transport === 'mqtt') net.transport = null;
  if (old) {
    try { old.close(); } catch {}
  }
}

function openMqttBroker(brokerIdx, sid, onMessage, onClose) {
  return new Promise((resolve, reject) => {
    const url = MQTT_BROKERS[brokerIdx];
    const ws = new WebSocket(url, 'mqtt');
    ws.binaryType = 'arraybuffer';
    let rx = new Uint8Array(0);
    let connected = false;
    let subAckResolver = null;
    let keepAlive = null;
    let closed = false;

    const cleanClose = () => {
      if (closed) return;
      closed = true;
      if (keepAlive) { clearInterval(keepAlive); keepAlive = null; }
      try { ws.close(); } catch {}
    };

    const connTimer = setTimeout(() => {
      if (!connected) { cleanClose(); reject(new Error('timeout')); }
    }, 4500);

    const client = {
      ws, brokerIdx, pubTopic: '', subTopic: '',
      sub(topic) {
        client.subTopic = topic;
        return new Promise((res) => {
          subAckResolver = res;
          if (ws.readyState === WebSocket.OPEN) ws.send(mqttBuildSub(1, topic));
          setTimeout(() => { if (subAckResolver) { const r = subAckResolver; subAckResolver = null; r(); } }, 500);
        });
      },
      pub(topic, obj, droppable = false) {
        if (ws.readyState !== WebSocket.OPEN) return false;
        if (droppable && ws.bufferedAmount > 32768) return false;
        try { ws.send(mqttBuildPub(topic, JSON.stringify(obj))); return true; } catch { return false; }
      },
      close: cleanClose,
    };

    ws.addEventListener('open', () => {
      if (sid !== net.sessionId) { cleanClose(); return; }
      ws.send(mqttBuildConnect('kvs_' + Math.random().toString(36).slice(2, 11)));
    });
    ws.addEventListener('message', (ev) => {
      if (sid !== net.sessionId) return;
      rx = mqttConcat(rx, new Uint8Array(ev.data));
      rx = mqttConsumeFrames(rx, (type, flags, body) => {
        if (type === 2 && !connected) {
          connected = true;
          clearTimeout(connTimer);
          keepAlive = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              try { ws.send(new Uint8Array([0xC0, 0x00])); } catch {}
            }
          }, 18000);
          resolve(client);
        } else if (type === 9 && subAckResolver) {
          const r = subAckResolver; subAckResolver = null; r();
        } else if (type === 3) {
          const tLen = (body[0] << 8) | body[1];
          const qos = (flags >> 1) & 3;
          const pOff = 2 + tLen + (qos ? 2 : 0);
          try {
            const msg = JSON.parse(_txtDec.decode(body.subarray(pOff)));
            onMessage(msg);
          } catch {}
        }
      });
    });
    ws.addEventListener('error', () => {
      if (!connected) { clearTimeout(connTimer); cleanClose(); reject(new Error('ws_error')); }
    });
    ws.addEventListener('close', () => {
      clearTimeout(connTimer);
      if (keepAlive) { clearInterval(keepAlive); keepAlive = null; }
      if (!connected) { reject(new Error('ws_closed')); return; }
      if (sid === net.sessionId && !closed) onClose();
    });
  });
}

async function connectMqttWithFailover(sid, preferredIdx, onMessage, onClose) {
  const order = preferredIdx > 0 ? [preferredIdx, 0] : [0, 1];
  let lastErr;
  for (const idx of order) {
    if (sid !== net.sessionId) throw new Error('aborted');
    try {
      return await openMqttBroker(idx, sid, onMessage, onClose);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('Gagal terhubung ke server relay online.');
}

function startHeartbeat(sid, asHost) {
  if (net.pingTimer) { clearInterval(net.pingTimer); net.pingTimer = null; }
  net.lastPongAt = Date.now();
  net.pingTimer = setInterval(() => {
    if (sid !== net.sessionId || !net.joinedDone) {
      if (net.pingTimer) { clearInterval(net.pingTimer); net.pingTimer = null; }
      return;
    }
    if (Date.now() - net.lastPongAt > 11000) {
      handleNetDrop(sid, asHost ? 'Koneksi Player 2 terputus (timeout).' : 'Koneksi Host terputus (timeout).');
      return;
    }
    netSend({ type: 'ping', t: Date.now(), gid: net.peerGid || net.myId }, true);
  }, 2800);
}

function handleNetDrop(sid, reason) {
  if (sid !== net.sessionId) return;
  const wasActive = isLanActive() || lanWaitingBox.classList.contains('open') || net.connecting;
  if (!wasActive) return;
  resetLanState();
  applyGameMode(false, false);
  if (mode !== 'menu') returnToMenu();
  openLanModal();
  setLanTab('join');
  setLanBadge('Koneksi Terputus', 'err');
  showLanFeedback(reason, true);
}

function handleMqttIncoming(sid, asHost, msg) {
  if (sid !== net.sessionId || !msg || typeof msg !== 'object') return;
  net.lastPongAt = Date.now();

  if (msg.type === 'ping') {
    netSend({ type: 'pong', t: msg.t, gid: msg.gid }, true);
    return;
  }
  if (msg.type === 'pong') {
    net.pingMs = Math.max(1, Math.min(999, Math.round((Date.now() - (msg.t || Date.now())) / 2)));
    if (isLanActive() && mode === 'select') {
      lanPill.textContent = `Room ${net.roomCode} (${net.pingMs}ms) | ${isLanHost() ? 'Anda: P1' : 'Anda: P2'}`;
    }
    return;
  }

  if (asHost && msg.type === 'hello') {
    const incomingGid = msg.gid || 'guest';
    // Only reject if another guest is actively mid-fight; always allow retry/reconnect in lobby or select!
    const busyInFight = mode === 'fight' && net.joinedDone && net.peerGid && net.peerGid !== incomingGid && (Date.now() - net.lastPongAt < 8000);
    if (busyInFight) {
      netSend({ type: 'err', gid: incomingGid, message: `Room ${net.roomCode} sedang bertanding (2 pemain aktif).` });
      return;
    }
    const isReconnect = net.peerGid !== incomingGid;
    net.peerGid = incomingGid;
    const payload = {
      type: 'joined', code: net.roomCode, gid: incomingGid,
      hostChar: selectedIds[0], guestChar: msg.charId || 'shura',
    };
    netSend({ ...payload, role: 'guest' });
    if (!net.joinedDone || isReconnect) {
      net.joinedDone = false;
      startHeartbeat(sid, true);
      handleLanMessage({ ...payload, role: 'host' });
    }
    return;
  }

  if (!asHost && msg.gid && msg.gid !== net.myId) return; // ignore packets meant for another guest ID
  if (asHost && msg.gid && net.peerGid && msg.gid !== net.peerGid) return;
  handleLanMessage(msg);
}

async function createOnlineRoom() {
  showLanFeedback('');
  net.sessionId++;
  const sid = net.sessionId;
  destroyMqtt();
  net.connecting = true;
  net.joinedDone = false;
  net.peerGid = null;
  setLanTab('host');
  setLanBadge('Membuat Room...', 'busy');
  lanCreateBtn.disabled = true;
  lanCreateBtn.textContent = 'Menghubungkan...';

  try {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    const client = await connectMqttWithFailover(
      sid, 0,
      (msg) => handleMqttIncoming(sid, true, msg),
      () => handleNetDrop(sid, 'Koneksi ke server relay terputus.')
    );
    if (sid !== net.sessionId) { client.close(); return; }
    client.pubTopic = `mortal-gento/v2/${code}/h2c`;
    await client.sub(`mortal-gento/v2/${code}/c2h`);
    if (sid !== net.sessionId) { client.close(); return; }

    net.mqtt = client;
    net.transport = 'mqtt';
    net.roomCode = code;
    net.role = 'host';
    net.connecting = false;
    net.lanUrl = makeShareRoomUrl(code, client.brokerIdx);

    lanCreateBtn.disabled = false;
    lanCreateBtn.textContent = 'Buat Room Baru (Host P1)';
    lanCodeDisplay.textContent = code;
    lanUrlText.textContent = net.lanUrl;
    lanWaitMsg.textContent = 'Menunggu Player 2 membuka link atau memasukkan kode 4 digit...';
    lanHostIdle.style.display = 'none';
    lanWaitingBox.classList.add('open');
    setLanBadge(`Room ${code} Aktif (Menunggu P2)`, 'ok');
  } catch (err) {
    if (sid !== net.sessionId) return;
    resetLanState();
    setLanBadge('Gagal Terhubung', 'err');
    showLanFeedback('Tidak bisa terhubung ke server online. Periksa koneksi internet lalu coba klik Buat Room lagi.', true);
  }
}

async function joinOnlineRoom(code, brokerIdx = 0) {
  showLanFeedback('');
  net.sessionId++;
  const sid = net.sessionId;
  destroyMqtt();
  net.connecting = true;
  net.joinedDone = false;
  net.myId = 'g_' + Math.random().toString(36).slice(2, 9);
  setLanTab('join');
  setLanBadge(`Menghubungkan Room ${code}...`, 'busy');
  lanJoinBtn.textContent = 'Batal';
  lanCreateBtn.disabled = true;
  showLanFeedback('1/2 Menghubungi server relay online...', false);

  try {
    const client = await connectMqttWithFailover(
      sid, brokerIdx,
      (msg) => handleMqttIncoming(sid, false, msg),
      () => handleNetDrop(sid, 'Koneksi ke server relay terputus.')
    );
    if (sid !== net.sessionId) { client.close(); return; }
    client.pubTopic = `mortal-gento/v2/${code}/c2h`;
    await client.sub(`mortal-gento/v2/${code}/h2c`);
    if (sid !== net.sessionId) { client.close(); return; }

    net.mqtt = client;
    net.transport = 'mqtt';
    net.roomCode = code;
    net.role = 'guest';
    showLanFeedback(`2/2 Terhubung! Memanggil Host Room ${code}...`, false);

    const sendHello = () => {
      if (sid !== net.sessionId || net.joinedDone) {
        if (net.helloTimer) { clearInterval(net.helloTimer); net.helloTimer = null; }
        return;
      }
      client.pub(client.pubTopic, { type: 'hello', gid: net.myId, charId: selectedIds[1] });
    };
    sendHello();
    net.helloTimer = setInterval(sendHello, 700);

    net.joinTimeout = setTimeout(() => {
      if (sid !== net.sessionId || net.joinedDone) return;
      resetLanState();
      setLanBadge('Host Tidak Ditemukan', 'err');
      showLanFeedback(`Room ${code} belum merespons. Pastikan Host sudah klik "Buat Room" dan kode 4 digit sesuai.`, true);
    }, 9500);
  } catch {
    if (sid !== net.sessionId) return;
    resetLanState();
    setLanBadge('Gagal Terhubung', 'err');
    showLanFeedback('Gagal menghubungi server online. Periksa koneksi internet lalu klik Gabung lagi.', true);
  }
}

async function probeLanServer() {
  if (net.connecting || lanWaitingBox.classList.contains('open') || isLanActive()) return;
  setLanBadge('Jalur Online Siap', 'ok');
  lanRoomsBox.style.display = 'none';
  if (!isLocalHostEnv()) {
    net.available = false;
    return;
  }
  try {
    const res = await fetch('/api/lan-info', { cache: 'no-store' });
    if (!res.ok) throw new Error('no-lan-api');
    const data = await res.json();
    if (!data.lanServer) throw new Error('not-lan-server');
    net.available = true;
    renderLanRooms(data.rooms || []);
    ensureLanWs();
  } catch {
    net.available = false;
    lanRoomsBox.style.display = 'none';
  }
}

function clearRoomQueryParam() {
  if (new URLSearchParams(location.search).has('room')) {
    try { history.replaceState(null, '', location.pathname); } catch {}
  }
}

function openLanModal(autoJoinParam = '') {
  lanModal.classList.add('open');
  showLanFeedback('');
  if (autoJoinParam) {
    const m = /^(\d{4})(?:-(\d))?$/.exec(autoJoinParam.trim());
    if (m) {
      lanCodeInput.value = m[1];
      setLanTab('join');
      joinOnlineRoom(m[1], Number(m[2] || 0));
      return;
    }
  }
  setLanTab(lanWaitingBox.classList.contains('open') ? 'host' : 'host');
  probeLanServer();
}

function closeLanModal() {
  if (lanWaitingBox.classList.contains('open') || net.connecting) {
    if (net.transport === 'ws') netSend({ type: 'leave' });
    resetLanState();
  }
  clearRoomQueryParam();
  lanModal.classList.remove('open');
  if (!isLanActive()) applyGameMode(is2P, false);
}

function joinLanRoom(code, forceWs = false) {
  if (net.connecting) {
    resetLanState();
    setLanBadge('Jalur Online Siap', 'ok');
    showLanFeedback('');
    return;
  }
  const clean = String(code || '').replace(/\D/g, '').slice(0, 4);
  if (clean.length !== 4) {
    showLanFeedback('Masukkan 4 digit angka kode room yang benar.', true);
    lanCodeInput.focus();
    return;
  }
  showLanFeedback('');
  if (forceWs && net.available) {
    net.sessionId++;
    destroyMqtt();
    net.transport = 'ws';
    ensureLanWs();
    const sendJoin = () => netSend({ type: 'join', code: clean, charId: selectedIds[1] });
    if (net.ws && net.ws.readyState === WebSocket.OPEN) sendJoin();
    else if (net.ws) net.ws.addEventListener('open', sendJoin, { once: true });
    return;
  }
  joinOnlineRoom(clean, 0);
}

function resetLanState() {
  net.sessionId++;
  destroyMqtt();
  net.role = null;
  net.roomCode = null;
  net.peerGid = null;
  net.joinedDone = false;
  net.connecting = false;
  net.guestReady = false;
  net.pingMs = 0;
  net.remoteKeys = { a: false, d: false, w: false, s: false };
  net.remoteGuard = false;
  net.interp = null;
  net.guestSky = null;
  lanCreateBtn.disabled = false;
  lanCreateBtn.textContent = 'Buat Room Baru (Host P1)';
  lanJoinBtn.disabled = false;
  lanJoinBtn.textContent = 'Gabung ke Room';
  lanWaitingBox.classList.remove('open');
  lanHostIdle.style.display = 'flex';
}

function disconnectLan(notify = true) {
  if (notify && isLanActive()) {
    if (net.transport === 'mqtt') netSend({ type: 'peer_left', gid: net.myId, reason: 'Lawan keluar dari arena.' });
    else if (net.ws && net.ws.readyState === WebSocket.OPEN) netSend({ type: 'leave' });
  }
  resetLanState();
  clearRoomQueryParam();
  applyGameMode(false, false);
}

async function handleLanMessage(msg) {
  const t = msg.type;
  if (t === 'rooms') {
    renderLanRooms(msg.rooms || []);
  } else if (t === 'created') {
    net.role = 'host';
    net.roomCode = msg.code;
    lanCodeDisplay.textContent = msg.code;
    lanUrlText.textContent = net.lanUrl || location.origin;
    lanHostIdle.style.display = 'none';
    lanWaitingBox.classList.add('open');
  } else if (t === 'err') {
    resetLanState();
    setLanBadge('Gagal Gabung', 'err');
    showLanFeedback(msg.message || 'Gagal bergabung ke room.', true);
  } else if (t === 'joined') {
    if (net.joinedDone && net.roomCode === msg.code) return;
    clearNetTimers();
    net.connecting = false;
    net.joinedDone = true;
    net.role = msg.role;
    net.roomCode = msg.code;
    net.guestReady = false;
    if (net.transport === 'mqtt') startHeartbeat(net.sessionId, msg.role === 'host');
    lanJoinBtn.textContent = 'Gabung ke Room';
    lanJoinBtn.disabled = false;
    lanCreateBtn.disabled = false;
    lanCreateBtn.textContent = 'Buat Room Baru (Host P1)';
    showLanFeedback('');
    clearRoomQueryParam();
    lanModal.classList.remove('open');
    lanWaitingBox.classList.remove('open');
    applyGameMode(true, true);
    selectedIds = [msg.hostChar || 'kaizan', msg.guestChar || 'shura'];
    try {
      await Promise.all([ensureFighterGlb(selectedIds[0]), ensureFighterGlb(selectedIds[1])]);
    } catch (err) {
      console.error('Gagal memuat model karakter saat gabung:', err);
      selectedIds = ['kaizan', 'shura'];
    }
    spawnFighterRig(0, selectedIds[0]);
    spawnFighterRig(1, selectedIds[1]);
    P = createFighterState(595, activeRigs[0], selectedIds[0], true);
    E = createFighterState(1005, activeRigs[1], selectedIds[1], false);
    openCharacterSelect();
    sfx('gong');
  } else if (t === 'pick') {
    const peerSlot = isLanHost() ? 1 : 0;
    selectCharacter(peerSlot, msg.charId, true);
  } else if (t === 'pose') {
    triggerPreviewPose(isLanHost() ? 1 : 0, msg.pose);
  } else if (t === 'ready') {
    net.guestReady = Boolean(msg.ready);
    sfx('click');
    syncRosterVisualUI();
  } else if (t === 'start') {
    selectedIds = [msg.p1 || selectedIds[0], msg.p2 || selectedIds[1]];
    await startNewMatch(true);
  } else if (t === 'rematch' && isLanHost()) {
    startNewMatch(false);
  } else if (t === 'to_select') {
    openCharacterSelect();
  } else if (t === 'in' && isLanHost()) {
    net.remoteKeys.a = Boolean(msg.a);
    net.remoteKeys.d = Boolean(msg.d);
    net.remoteKeys.w = Boolean(msg.w);
    net.remoteKeys.s = Boolean(msg.s);
    net.remoteGuard = Boolean(msg.g);
  } else if (t === 'dtap' && isLanHost() && mode === 'fight' && E) {
    recordDirTap(E, msg.dir);
  } else if (t === 'act' && isLanHost() && mode === 'fight' && E) {
    const a = msg.a;
    if (a === 'j' || a === 'k' || a === 'l' || a === 'i') {
      E.queue = { k: resolveFighterMove(E, a, net.remoteKeys.s), t: 10 };
    } else if (a === 'ex') {
      E.queue = { k: E.meter >= 25 ? 'ex' : 'l', t: 10 };
    } else if (a === 'upper') {
      E.queue = { k: E.y <= 15 ? 'uppercut' : 'sky_slam', t: 10 };
    } else if (a === 'dash') {
      triggerDash(E, E.face);
    } else if (a === 'dodge') {
      triggerDash(E, -E.face);
    }
  } else if (t === 'st' && isLanGuest()) {
    applyLanSnapshot(msg);
  } else if (t === 'ev' && isLanGuest()) {
    replayLanEvent(msg);
  } else if (t === 'peer_left') {
    const reason = msg.reason || 'Lawan keluar dari room.';
    if (isLanHost() && net.transport === 'mqtt' && net.roomCode) {
      // Keep Host's room code alive so Player 2 can immediately rejoin on Attempt #2!
      net.joinedDone = false;
      net.peerGid = null;
      net.guestReady = false;
      setMode('menu');
      lanModal.classList.add('open');
      setLanTab('host');
      lanHostIdle.style.display = 'none';
      lanWaitingBox.classList.add('open');
      setLanBadge(`Room ${net.roomCode} Aktif (Menunggu P2)`, 'busy');
      showLanFeedback(`${reason} Room ${net.roomCode} masih terbuka, Player 2 bisa langsung masuk lagi.`, false);
      return;
    }
    resetLanState();
    applyGameMode(false, false);
    if (mode !== 'menu') returnToMenu();
    openLanModal();
    setLanTab('join');
    setLanBadge('Lawan Keluar', 'err');
    showLanFeedback(reason, true);
  }
}

lanCodeInput.addEventListener('input', () => {
  lanCodeInput.value = lanCodeInput.value.replace(/\D/g, '').slice(0, 4);
});

lanTabHost.addEventListener('click', () => { audioInit(); sfx('click'); showLanFeedback(''); setLanTab('host'); });
lanTabJoin.addEventListener('click', () => { audioInit(); sfx('click'); showLanFeedback(''); setLanTab('join'); });
lanCopyBtn.addEventListener('click', async () => {
  audioInit(); sfx('click');
  const txt = net.lanUrl || lanUrlText.textContent;
  try {
    await navigator.clipboard.writeText(txt);
    lanCopyBtn.textContent = 'Link Tersalin!';
    setTimeout(() => { lanCopyBtn.textContent = 'Salin Link Room'; }, 1600);
  } catch {
    lanCopyBtn.textContent = 'Salin manual';
    setTimeout(() => { lanCopyBtn.textContent = 'Salin Link Room'; }, 1600);
  }
});
lanCopyCodeBtn.addEventListener('click', async () => {
  audioInit(); sfx('click');
  try {
    await navigator.clipboard.writeText(net.roomCode || lanCodeDisplay.textContent);
    lanCopyCodeBtn.textContent = 'Kode Tersalin!';
    setTimeout(() => { lanCopyCodeBtn.textContent = 'Salin Kode'; }, 1600);
  } catch {
    lanCopyCodeBtn.textContent = 'Salin manual';
    setTimeout(() => { lanCopyCodeBtn.textContent = 'Salin Kode'; }, 1600);
  }
});
lanCreateBtn.addEventListener('click', () => { audioInit(); sfx('click'); createOnlineRoom(); });
lanCancelBtn.addEventListener('click', () => {
  audioInit(); sfx('click');
  if (net.transport === 'ws') netSend({ type: 'leave' });
  resetLanState();
  setLanBadge('Jalur Online Siap', 'ok');
  showLanFeedback('');
});
lanJoinForm.addEventListener('submit', (e) => {
  e.preventDefault();
  audioInit(); sfx('click');
  joinLanRoom(lanCodeInput.value);
});
lanCloseBtn.addEventListener('click', () => { audioInit(); sfx('click'); closeLanModal(); });

function applyDifficulty(key) {
  if (!DIFFICULTIES[key]) return;
  difficultyKey = key;
  localStorage.setItem('kvs_diff', key);
  const cfg = DIFFICULTIES[key];
  diffLabelEl.textContent = cfg.label; diffDescEl.textContent = cfg.desc;
  if (!is2P) hudSubEl.textContent = cfg.label;
  diffBtns.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.diff === key)));
  syncRosterVisualUI();
}
diffBtns.forEach((btn) => btn.addEventListener('click', () => { audioInit(); sfx('click'); applyDifficulty(btn.dataset.diff); }));

// Character Select interactions: Stat Cards, Mobile Slot Tabs, Pose Previews, Roster Cards & Randomizer
fighterCards.forEach((card, idx) => {
  card.addEventListener('click', (e) => {
    if (e.target.closest('.pose-btn')) return;
    audioInit(); sfx('click'); setActiveSelectSlot(idx);
  });
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); audioInit(); sfx('click'); setActiveSelectSlot(idx); }
  });
});
slotTabs.forEach((tab) => tab.addEventListener('click', () => {
  audioInit(); sfx('click'); setActiveSelectSlot(Number(tab.dataset.slot));
}));
rosterCardBtns.forEach((btn) => btn.addEventListener('click', () => {
  audioInit(); sfx('click'); selectCharacter(activeSelectSlot, btn.dataset.char);
}));
posePreviewBtns.forEach((btn) => btn.addEventListener('click', (e) => {
  e.stopPropagation();
  audioInit();
  const sIdx = Number(btn.dataset.previewSlot);
  if (!isLanActive()) setActiveSelectSlot(sIdx);
  triggerPreviewPose(sIdx, btn.dataset.pose);
  if (isLanActive() && sIdx === (isLanHost() ? 0 : 1)) netSend({ type: 'pose', pose: btn.dataset.pose });
}));
selRandBtn.addEventListener('click', async () => {
  audioInit(); sfx('click');
  const pool = [...ROSTER_ORDER];
  if (isLanActive()) {
    const mySlot = isLanHost() ? 0 : 1;
    const rem = pool.filter((id) => id !== selectedIds[mySlot]);
    await selectCharacter(mySlot, rem[(Math.random() * rem.length) | 0]);
    return;
  }
  const p1Id = pool[(Math.random() * pool.length) | 0];
  const rem = pool.filter((id) => id !== p1Id);
  const p2Id = rem[(Math.random() * rem.length) | 0];
  await Promise.all([selectCharacter(0, p1Id), selectCharacter(1, p2Id)]);
});
openSelectBtn.addEventListener('click', (e) => { e.currentTarget.blur(); openCharacterSelect(); });
selBackBtn.addEventListener('click', (e) => { e.currentTarget.blur(); if (isLanActive()) disconnectLan(true); returnToMenu(); });
selFightBtn.addEventListener('click', (e) => {
  e.currentTarget.blur();
  if (isLanGuest()) {
    audioInit(); sfx('click');
    net.guestReady = !net.guestReady;
    netSend({ type: 'ready', ready: net.guestReady });
    syncRosterVisualUI();
    return;
  }
  startNewMatch(false);
});

applyDifficulty(difficultyKey);
applyGameMode(false);
syncTouchToggleLabel();

function cycleTouchMode() {
  const order = ['auto', 'on', 'off'];
  touchMode = order[(order.indexOf(touchMode) + 1) % order.length];
  localStorage.setItem('kvs_touch', touchMode);
  syncTouchToggleLabel();
  syncBodyClasses();
  sfx('click');
}

function setPaused(on) {
  if (mode !== 'fight') return;
  paused = on;
  const modeTag = isLanActive() ? `WiFi Room ${net.roomCode} - Jeda lokal` : (is2P ? '2P Lokal' : DIFFICULTIES[difficultyKey].label);
  pauseSubEl.textContent = `${ROSTER[selectedIds[0]].name} vs ${ROSTER[selectedIds[1]].name} (${modeTag})`;
  pauseModal.classList.toggle('open', paused);
  if (paused) { keys = {}; touchGuardHeld = false; releaseAllTouchControls(); resumeBtn.focus(); }
}
function toggleGraphics() {
  highGfx = !highGfx;
  wetReflector.visible = highGfx;
  moonLight.castShadow = highGfx;
  gfxBtn.textContent = highGfx ? 'Grafis: Tinggi (Bloom + Refleksi)' : 'Grafis: Ringan (Performa Maksimal)';
  sfx('click');
}
let startingMatch = false;
async function startNewMatch(fromRemote = false) {
  if (startingMatch) return;
  if (isLanGuest() && !fromRemote) {
    netSend({ type: 'rematch' });
    return;
  }
  startingMatch = true;
  audioInit(); sfx('boom', null, true);
  if (isLanHost() && !fromRemote) {
    netSend({ type: 'start', p1: selectedIds[0], p2: selectedIds[1] });
  }
  try {
    await Promise.all([ensureFighterGlb(selectedIds[0]), ensureFighterGlb(selectedIds[1])]);
  } catch (err) {
    console.error('Gagal memuat model karakter:', err);
    startingMatch = false;
    return;
  }
  startingMatch = false;
  net.guestReady = false;
  spawnFighterRig(0, selectedIds[0]);
  spawnFighterRig(1, selectedIds[1]);
  syncRosterVisualUI();
  setPaused(false); setComboDrawer(false); victoryModal.classList.remove('open');
  wins = [0, 0]; resetMatchStats(); reset();
  vsT = 135; setMode('vs');
}

function pressP1(k, on) {
  keys[k] = on;
  if (isLanGuest()) {
    sendGuestInputState();
    if (!on || mode !== 'fight' || paused) return;
    if (k === 'a') netSend({ type: 'dtap', dir: 'left' });
    else if (k === 'd') netSend({ type: 'dtap', dir: 'right' });
    else if (k === 'w') netSend({ type: 'dtap', dir: 'up' });
    else if (k === 's') netSend({ type: 'dtap', dir: 'down' });
    else if (k === 'j' || k === 'k' || k === 'l' || k === 'i') netSend({ type: 'act', a: k });
    return;
  }
  if (!on || mode !== 'fight' || paused) return;
  if (k === 'a') recordDirTap(P, 'left');
  else if (k === 'd') recordDirTap(P, 'right');
  else if (k === 'w') recordDirTap(P, 'up');
  else if (k === 's') recordDirTap(P, 'down');
  else if (k === 'j' || k === 'k' || k === 'l' || k === 'i') {
    P.queue = { k: resolveFighterMove(P, k, keys.s), t: 10 };
  }
}
function pressP2(code, keyLower, on) {
  if (isLanHost()) return false; // Host's P2 is controlled over WiFi by Guest!
  if (keyLower === 'arrowleft' || keyLower === 'arrowright' || keyLower === 'arrowup' || keyLower === 'arrowdown') {
    keys[keyLower] = on;
    if (isLanGuest()) {
      sendGuestInputState();
      if (on && mode === 'fight' && !paused) {
        const m = { arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down' };
        netSend({ type: 'dtap', dir: m[keyLower] });
      }
      return true;
    }
    if (on && mode === 'fight' && is2P && !paused) {
      const m = { arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down' };
      recordDirTap(E, m[keyLower]);
    }
    return true;
  }
  if (!is2P) return false;
  let atk = null;
  if (code === 'Numpad1' || keyLower === ',') atk = 'j';
  else if (code === 'Numpad2' || keyLower === '.') atk = 'k';
  else if (code === 'Numpad3' || keyLower === '/') atk = 'l';
  else if (code === 'Numpad5' || code === 'Numpad0' || code === 'Enter') atk = 'i';
  if (atk) {
    if (isLanGuest()) {
      if (on && mode === 'fight' && !paused) netSend({ type: 'act', a: atk });
      return true;
    }
    if (on && mode === 'fight' && !paused) E.queue = { k: resolveFighterMove(E, atk, keys.arrowdown), t: 10 };
    return true;
  }
  return false;
}

function setComboDrawer(open) { comboDrawer.classList.toggle('open', open); comboBtn.setAttribute('aria-expanded', String(open)); }
function toggleCameraMode() { dynamicCam = !dynamicCam; camBtn.textContent = dynamicCam ? 'Kamera: 3D Dinamis' : 'Kamera: 2.5D'; sfx('click'); }
function returnToMenu() {
  sfx('click'); paused = false;
  pauseModal.classList.remove('open'); victoryModal.classList.remove('open'); setComboDrawer(false);
  wins = [0, 0]; resetMatchStats(); setMode('menu'); reset();
}

addEventListener('touchstart', () => {
  if (!touchDetected) { touchDetected = true; syncBodyClasses(); }
}, { passive: true });
addEventListener('pointerdown', audioInit);
addEventListener('keydown', (e) => {
  audioInit();
  const k = e.key.toLowerCase();
  if (mode === 'fight' && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', '/'].includes(k)) e.preventDefault();
  if (k === 'm') { toggleMute(); return; }
  if (k === 'c' && mode !== 'select') { toggleCameraMode(); return; }
  if (k === 'escape' || (k === 'p' && mode === 'fight')) {
    if (lanModal.classList.contains('open')) { closeLanModal(); return; }
    if (comboDrawer.classList.contains('open')) setComboDrawer(false);
    else if (howEl.classList.contains('open')) { howEl.classList.remove('open'); helpBtn.setAttribute('aria-expanded', 'false'); }
    else if (mode === 'select') { if (isLanActive()) disconnectLan(true); returnToMenu(); }
    else if (mode === 'fight') { sfx('click'); setPaused(!paused); }
    return;
  }
  if (lanModal.classList.contains('open')) return;
  if (mode === 'select' && !e.repeat) {
    if (k === 'arrowleft' || k === 'a' || k === 'arrowright' || k === 'd') {
      e.preventDefault();
      const curIdx = ROSTER_ORDER.indexOf(selectedIds[activeSelectSlot]);
      const delta = (k === 'arrowright' || k === 'd') ? 1 : -1;
      const nextId = ROSTER_ORDER[(curIdx + delta + ROSTER_ORDER.length) % ROSTER_ORDER.length];
      sfx('click'); selectCharacter(activeSelectSlot, nextId);
    } else if (k === '1') { sfx('click'); setActiveSelectSlot(0); }
    else if (k === '2') { sfx('click'); setActiveSelectSlot(1); }
    return;
  }
  if (e.repeat) return;
  if (!pressP2(e.code, k, true)) pressP1(k, true);
});
addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (!pressP2(e.code, k, false)) pressP1(k, false);
});
addEventListener('blur', () => { keys = {}; touchGuardHeld = false; releaseAllTouchControls(); });

// ===== Multi-Touch Responsive Mobile Pad (Thumb-Slide D-Pad + Simultaneous Action Buttons) =====
const dpadPointers = new Map();
const actPointers = new Map();

function syncDpadState() {
  const activeDirs = new Set(dpadPointers.values());
  ['w', 'a', 's', 'd'].forEach((dir) => {
    const held = activeDirs.has(dir);
    keys[dir] = held;
    const btn = dpadPad.querySelector(`[data-dir="${dir}"]`);
    if (btn) btn.classList.toggle('pressed', held);
  });
  sendGuestInputState();
}

function releaseAllTouchControls() {
  dpadPointers.clear();
  syncDpadState();
  for (const { act, el } of actPointers.values()) {
    if (el) el.classList.remove('pressed');
    if (act === 'guard') touchGuardHeld = false;
  }
  actPointers.clear();
  sendGuestInputState();
}

function updateDpadPointer(e, isStart) {
  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-dir]');
  let nextDir = hit ? hit.dataset.dir : null;
  if (!nextDir) {
    const rect = dpadPad.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width * 0.5);
    const dy = e.clientY - (rect.top + rect.height * 0.5);
    if (Math.hypot(dx, dy) > 12) {
      nextDir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'd' : 'a') : (dy > 0 ? 's' : 'w');
    }
  }
  const prevDir = dpadPointers.get(e.pointerId) || null;
  if (nextDir === prevDir && !isStart) return;
  if (nextDir) {
    dpadPointers.set(e.pointerId, nextDir);
    if (mode === 'fight' && !paused && nextDir !== prevDir) {
      const m = { a: 'left', d: 'right', w: 'up', s: 'down' };
      if (isLanGuest()) netSend({ type: 'dtap', dir: m[nextDir] });
      else recordDirTap(P, m[nextDir]);
    }
  } else {
    dpadPointers.delete(e.pointerId);
  }
  syncDpadState();
}

dpadPad.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audioInit();
  if (dpadPad.setPointerCapture) { try { dpadPad.setPointerCapture(e.pointerId); } catch {} }
  updateDpadPointer(e, true);
});
dpadPad.addEventListener('pointermove', (e) => {
  if (!dpadPointers.has(e.pointerId) && e.buttons === 0) return;
  e.preventDefault();
  updateDpadPointer(e, false);
});
const endDpad = (e) => {
  if (!dpadPointers.has(e.pointerId)) return;
  dpadPointers.delete(e.pointerId);
  syncDpadState();
};
dpadPad.addEventListener('pointerup', endDpad);
dpadPad.addEventListener('pointercancel', endDpad);

function triggerTouchAction(act) {
  if (mode !== 'fight' || paused || !P) return;
  if (isLanGuest()) {
    if (act === 'guard') { touchGuardHeld = true; sendGuestInputState(); }
    else netSend({ type: 'act', a: act === 'ult' ? 'i' : act });
    return;
  }
  if (act === 'j' || act === 'k' || act === 'l') {
    P.queue = { k: resolveFighterMove(P, act, keys.s), t: 10 };
  } else if (act === 'ult') {
    P.queue = { k: 'i', t: 10 };
  } else if (act === 'ex') {
    P.queue = { k: P.meter >= 25 ? 'ex' : 'l', t: 10 };
  } else if (act === 'upper') {
    P.queue = { k: P.y <= 15 ? 'uppercut' : 'sky_slam', t: 10 };
  } else if (act === 'dash') {
    triggerDash(P, P.face);
  } else if (act === 'dodge') {
    triggerDash(P, -P.face);
  } else if (act === 'guard') {
    touchGuardHeld = true;
  }
}

const releaseActPointer = (e) => {
  const rec = actPointers.get(e.pointerId);
  if (!rec) return;
  actPointers.delete(e.pointerId);
  rec.el.classList.remove('pressed');
  if (rec.act === 'guard') {
    touchGuardHeld = [...actPointers.values()].some((r) => r.act === 'guard');
    sendGuestInputState();
  }
};
addEventListener('pointerup', releaseActPointer);
addEventListener('pointercancel', releaseActPointer);

document.querySelectorAll('[data-act]').forEach((el) => {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audioInit();
    const act = el.dataset.act;
    actPointers.set(e.pointerId, { act, el });
    el.classList.add('pressed');
    triggerTouchAction(act);
  });
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') releaseActPointer(e); });
});

document.getElementById('new').addEventListener('click', (e) => { e.currentTarget.blur(); startNewMatch(false); });
rematchBtn.addEventListener('click', (e) => { e.currentTarget.blur(); startNewMatch(false); });
vicSelectBtn.addEventListener('click', (e) => { e.currentTarget.blur(); if (isLanActive()) netSend({ type: 'to_select' }); openCharacterSelect(); });
vicMenuBtn.addEventListener('click', (e) => { e.currentTarget.blur(); if (isLanActive()) disconnectLan(true); returnToMenu(); });
pauseBtn.addEventListener('click', (e) => { e.currentTarget.blur(); audioInit(); sfx('click'); setPaused(!paused); });
resumeBtn.addEventListener('click', (e) => { e.currentTarget.blur(); sfx('click'); setPaused(false); });
restartBtn.addEventListener('click', (e) => { e.currentTarget.blur(); startNewMatch(false); });
pauseSelectBtn.addEventListener('click', (e) => { e.currentTarget.blur(); if (isLanActive()) netSend({ type: 'to_select' }); openCharacterSelect(); });
pauseComboBtn.addEventListener('click', (e) => { e.currentTarget.blur(); sfx('click'); setComboDrawer(true); });
touchToggleBtn.addEventListener('click', (e) => { e.currentTarget.blur(); cycleTouchMode(); });
gfxBtn.addEventListener('click', (e) => { e.currentTarget.blur(); toggleGraphics(); });
pauseMenuBtn.addEventListener('click', (e) => { e.currentTarget.blur(); if (isLanActive()) disconnectLan(true); returnToMenu(); });
comboBtn.addEventListener('click', (e) => { e.currentTarget.blur(); audioInit(); sfx('click'); setComboDrawer(!comboDrawer.classList.contains('open')); });
comboCloseBtn.addEventListener('click', () => { audioInit(); sfx('click'); setComboDrawer(false); });
camBtn.addEventListener('click', (e) => { e.currentTarget.blur(); audioInit(); toggleCameraMode(); });
sndBtn.addEventListener('click', (e) => { e.currentTarget.blur(); audioInit(); toggleMute(); });
helpBtn.addEventListener('click', () => { audioInit(); sfx('click'); const open = howEl.classList.toggle('open'); helpBtn.setAttribute('aria-expanded', String(open)); });
document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : AC.resume(); });
addEventListener('pagehide', () => {
  if (net.transport === 'mqtt' && isLanActive()) {
    netSend({ type: 'peer_left', gid: net.myId, reason: 'Lawan menutup atau memuat ulang halaman.' });
  } else if (net.transport === 'ws' && net.ws && net.ws.readyState === WebSocket.OPEN) {
    netSend({ type: 'leave' });
  }
  destroyMqtt();
});
addEventListener('resize', () => {
  const pr = Math.min(window.devicePixelRatio, 1.5);
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr); renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio(pr); composer.setSize(window.innerWidth, window.innerHeight);
  bloomPass.setSize(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5));
  particleUniforms.uScale.value = 390 * pr;
  syncBodyClasses();
});

// ===== Main 60 Hz Fixed-Step + Optimized WebGL Render Loop =====
let lastTime = 0, acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const rawDt = Math.min(0.05, lastTime ? (now - lastTime) / 1000 : 1 / 60);
  lastTime = now;

  if (!paused || isLanActive()) {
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
  }
  if (highGfx) composer.render();
  else renderer.render(scene, camera);
}

// ===== Boot =====
loadInitialAssets()
  .then(() => {
    spawnFighterRig(0, selectedIds[0]);
    spawnFighterRig(1, selectedIds[1]);
    syncBodyClasses();
    syncRosterVisualUI();
    reset();
    bolt = 90;
    overlay.classList.add('hidden');
    requestAnimationFrame(loop);
    // Auto-join directly when opened via ?room=1234 (or ?room=1234-1) share link!
    const roomParam = new URLSearchParams(location.search).get('room');
    if (roomParam && /^\d{4}(?:-\d)?$/.test(roomParam)) {
      openLanModal(roomParam);
    }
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
