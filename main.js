import * as THREE from 'three';

/* =========================================================
   A ROMPER CHANCHITOS  -  juego 3D para móviles (original)
   ========================================================= */

const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- Guardado ---------------- */
const SAVE_KEY = 'chanchitos_save_v1';
const defaultSave = { level: 1, coins: 0, best: 0, muted: false, up: { stamina: 0, regen: 0, power: 0, size: 0, value: 0 } };
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s) return { ...defaultSave, ...s, up: { ...defaultSave.up, ...(s.up || {}) } };
  } catch (e) { /* ignore */ }
  return JSON.parse(JSON.stringify(defaultSave));
}
let S = loadSave();
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }

/* ---------------- Mejoras ---------------- */
const UPG = {
  stamina: { icon: '💪', name: 'Resistencia', desc: 'Más estamina máxima', base: 30, grow: 1.45, max: 20, val: (l) => `${100 + 15 * l}` },
  regen:   { icon: '🔋', name: 'Recuperación', desc: 'La estamina vuelve más rápido', base: 35, grow: 1.45, max: 20, val: (l) => `${(7 + 1.5 * l).toFixed(1)}/s` },
  power:   { icon: '🔨', name: 'Fuerza', desc: 'Cada golpe hace más daño', base: 60, grow: 1.6, max: 12, val: (l) => `${(1 + 0.5 * l).toFixed(1)}` },
  size:    { icon: '⭕', name: 'Martillo grande', desc: 'Golpea un área más amplia', base: 50, grow: 1.5, max: 12, val: (l) => `${(0.85 + 0.08 * l).toFixed(2)}` },
  value:   { icon: '💰', name: 'Monedas+', desc: 'Cada chanchito da más dinero', base: 45, grow: 1.5, max: 20, val: (l) => `+${20 * l}%` },
};
const upCost = (k) => Math.round(UPG[k].base * Math.pow(UPG[k].grow, S.up[k]));
function getStats() {
  const u = S.up;
  return { maxSt: 100 + 15 * u.stamina, regen: 7 + 1.5 * u.regen, power: 1 + 0.5 * u.power, radius: 0.85 + 0.08 * u.size, coinMult: 1 + 0.2 * u.value, cost: 10 };
}
let ST = getStats();

/* ---------------- Niveles ---------------- */
function levelCfg(n) {
  return {
    n,
    bill: Math.round(45 * Math.pow(1.17, n - 1) + n * 15),
    time: Math.min(80, 45 + n * 2),
    maxPigs: Math.min(5 + Math.floor(n / 2), 14),
    valueMult: 1 + 0.08 * (n - 1),
    speedMult: Math.min(1.6, 0.9 + 0.03 * n),
  };
}

/* Tipos de chanchito (todos originales, procedurales) */
const TYPES = [
  { id: 'rosa',     color: 0xf4a3b0, hp: 1, value: 5,   speed: 1.0, scale: 1.0, minLevel: 1,  w: 10 },
  { id: 'celeste',  color: 0x8fd3f4, hp: 2, value: 12,  speed: 1.1, scale: 1.0, minLevel: 2,  w: 6, acc: 'bow' },
  { id: 'verde',    color: 0x9be39b, hp: 2, value: 15,  speed: 1.4, scale: 1.0, minLevel: 3,  w: 6, acc: 'glasses' },
  { id: 'naranja',  color: 0xffa94d, hp: 1, value: 20,  speed: 2.3, scale: 0.7, minLevel: 4,  w: 4 },
  { id: 'violeta',  color: 0xc3a2f0, hp: 3, value: 25,  speed: 1.0, scale: 1.05, minLevel: 5, w: 4, acc: 'tophat' },
  { id: 'fiesta',   color: 0xff8fd0, hp: 2, value: 30,  speed: 1.6, scale: 0.95, minLevel: 6, w: 3, acc: 'party' },
  { id: 'dorado',   color: 0xffd24a, hp: 4, value: 60,  speed: 1.2, scale: 1.0, minLevel: 7,  w: 2, acc: 'crown', metal: true },
  { id: 'gigante',  color: 0xf08080, hp: 8, value: 90,  speed: 0.6, scale: 1.6, minLevel: 9,  w: 2 },
  { id: 'diamante', color: 0x9ff3ff, hp: 5, value: 150, speed: 1.8, scale: 1.0, minLevel: 12, w: 1, acc: 'crown', metal: true },
];
function pickType(n) {
  const el = TYPES.filter((t) => t.minLevel <= n);
  let tot = 0; el.forEach((t) => (tot += t.w));
  let r = Math.random() * tot;
  for (const t of el) { r -= t.w; if (r <= 0) return t; }
  return el[0];
}

/* ---------------- Audio (sintetizado) ---------------- */
let actx = null;
function audio() {
  if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, type = 'sine', vol = 0.2, slide = 0, delay = 0) {
  if (S.muted) return;
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise(dur, vol = 0.3, hp = 800, delay = 0) {
  if (S.muted) return;
  const a = audio(); if (!a) return;
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime + delay;
  const src = a.createBufferSource(); src.buffer = noiseBuf;
  const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(a.destination); src.start(t); src.stop(t + dur + 0.02);
}
const sfx = {
  swing: () => noise(0.12, 0.12, 1500),
  hit: () => { tone(140, 0.15, 'square', 0.22, -80); noise(0.08, 0.25, 300); },
  thud: () => tone(90, 0.12, 'sine', 0.25, -40),
  break: () => { noise(0.28, 0.4, 1200); tone(900, 0.12, 'triangle', 0.15, -400); },
  coin: () => { tone(1200, 0.08, 'square', 0.08); tone(1800, 0.12, 'square', 0.08, 0, 0.07); },
  tired: () => tone(110, 0.2, 'sawtooth', 0.15, -30),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.2, 0, i * 0.12)),
  lose: () => [400, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.15, 0, i * 0.15)),
  paid: () => { tone(660, 0.12, 'square', 0.15); tone(990, 0.25, 'square', 0.15, 0, 0.1); },
};
const vibrate = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } };

/* ---------------- Escena ---------------- */
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x120c08);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
const camBase = new THREE.Vector3();
const hudWorld = new THREE.Vector3();
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const f = Math.max(1, 0.64 / camera.aspect);
  camBase.set(0, 15 * f, 7.5 * f);
  camera.position.copy(camBase);
  camera.lookAt(0, 0, 0.3);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const v = new THREE.Vector3(0.55, 0.9, 0.5).unproject(camera);
  const dir = v.sub(camera.position).normalize();
  hudWorld.copy(camera.position).addScaledVector(dir, 8);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

scene.add(new THREE.HemisphereLight(0xffe8cc, 0x221108, 0.75));
const sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
sun.position.set(-5, 12, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 40;
scene.add(sun);

/* Mesa de madera */
function woodTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#5a3a22'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    const y = Math.random() * 512;
    x.strokeStyle = `rgba(${20 + Math.random() * 40 | 0},${10 + Math.random() * 20 | 0},5,${0.12 + Math.random() * 0.2})`;
    x.lineWidth = 1 + Math.random() * 3;
    x.beginPath(); x.moveTo(0, y);
    for (let px = 0; px <= 512; px += 64) x.lineTo(px, y + Math.sin(px * 0.02 + i) * 4);
    x.stroke();
  }
  for (let i = 1; i < 4; i++) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(i * 128 - 1, 0, 3, 512); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const table = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.6, 15.4), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.8 }));
table.position.y = -0.3; table.receiveShadow = true; scene.add(table);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x1a110b }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true; scene.add(floor);

function paperTexture(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 340;
  const x = c.getContext('2d');
  x.fillStyle = '#f1ead8'; x.fillRect(0, 0, 256, 340);
  x.fillStyle = '#c0392b'; x.font = 'bold 30px sans-serif'; x.fillText(text, 20, 50);
  x.fillStyle = '#8a8574';
  for (let i = 0; i < 12; i++) x.fillRect(20, 80 + i * 20, 90 + Math.random() * 130, 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function addPaper(x, z, rot, text) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 2), new THREE.MeshStandardMaterial({ map: paperTexture(text), roughness: 0.9 }));
  m.position.set(x, 0.02, z); m.rotation.y = rot; m.receiveShadow = true; m.castShadow = true; scene.add(m);
}
addPaper(-3.95, 5.4, 0.4, 'FACTURA');
addPaper(-3.9, -4.8, -0.3, 'LUZ');
addPaper(3.95, 2.6, 0.15, 'AGUA');
// taza
{
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.55, 20), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 }));
  cup.position.y = 0.28; cup.castShadow = true; g.add(cup);
  const cof = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshStandardMaterial({ color: 0x2b1608 }));
  cof.rotation.x = -Math.PI / 2; cof.position.y = 0.55; g.add(cof);
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }));
  h.position.set(0.45, 0.3, 0); g.add(h);
  g.position.set(3.9, 0, -5.9); scene.add(g);
}
// calculadora
{
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 1.8), new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5 }));
  b.position.y = 0.1; b.castShadow = true; g.add(b);
  const sc = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 0.4), new THREE.MeshStandardMaterial({ color: 0x9ad5a0 }));
  sc.position.set(0, 0.21, -0.6); g.add(sc);
  const bm = new THREE.MeshStandardMaterial({ color: 0xcfd3d8 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.22), bm);
    k.position.set(-0.35 + i * 0.35, 0.22, -0.15 + j * 0.3); g.add(k);
  }
  g.position.set(3.9, 0, 5.9); g.rotation.y = -0.2; scene.add(g);
}

/* ---------------- Chanchitos 3D ---------------- */
const GEO = {
  sphere: new THREE.SphereGeometry(1, 24, 18),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 18),
  cone: new THREE.ConeGeometry(1, 1, 16),
  torus: new THREE.TorusGeometry(1, 0.2, 8, 20),
  box: new THREE.BoxGeometry(1, 1, 1),
};
const MAT = {
  black: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }),
  white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
  red: new THREE.MeshStandardMaterial({ color: 0xe8334f, roughness: 0.5 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xffd24a, roughness: 0.3, metalness: 0.7 }),
  party: new THREE.MeshStandardMaterial({ color: 0xb04bff, roughness: 0.5 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xffe14d, roughness: 0.5 }),
};
function mesh(geo, mat, sx, sy, sz, x, y, z, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = cast;
  return m;
}
function makePig(t) {
  const group = new THREE.Group();
  const base = new THREE.Color(t.color);
  const bodyMat = new THREE.MeshStandardMaterial({ color: base, roughness: t.metal ? 0.25 : 0.45, metalness: t.metal ? 0.7 : 0.05 });
  const snoutMat = new THREE.MeshStandardMaterial({ color: base.clone().lerp(new THREE.Color(0xd04a62), 0.45), roughness: 0.5 });
  const earMat = new THREE.MeshStandardMaterial({ color: base.clone().multiplyScalar(0.88), roughness: 0.5 });
  const mats = [bodyMat, snoutMat, earMat];

  group.add(mesh(GEO.sphere, bodyMat, 0.5, 0.45, 0.6, 0, 0.55, 0));
  const snout = mesh(GEO.cyl, snoutMat, 0.2, 0.16, 0.2, 0, 0.5, 0.62); snout.rotation.x = Math.PI / 2; group.add(snout);
  group.add(mesh(GEO.sphere, MAT.black, 0.035, 0.035, 0.035, -0.07, 0.5, 0.71, false));
  group.add(mesh(GEO.sphere, MAT.black, 0.035, 0.035, 0.035, 0.07, 0.5, 0.71, false));
  for (const sx of [-1, 1]) {
    group.add(mesh(GEO.sphere, MAT.white, 0.12, 0.12, 0.12, sx * 0.2, 0.78, 0.46, false));
    group.add(mesh(GEO.sphere, MAT.black, 0.065, 0.065, 0.065, sx * 0.2, 0.78, 0.56, false));
    const ear = mesh(GEO.cone, earMat, 0.13, 0.26, 0.13, sx * 0.28, 0.93, 0.2);
    ear.rotation.z = -sx * 0.5; ear.rotation.x = 0.25; group.add(ear);
    for (const sz of [-1, 1]) group.add(mesh(GEO.cyl, snoutMat, 0.1, 0.25, 0.1, sx * 0.25, 0.12, sz * 0.28));
  }
  const tail = mesh(GEO.torus, snoutMat, 0.09, 0.09, 0.09, 0, 0.65, -0.6); tail.rotation.y = Math.PI / 2; group.add(tail);
  if (!t.acc || t.acc === 'bow' || t.acc === 'glasses') group.add(mesh(GEO.box, MAT.black, 0.34, 0.04, 0.07, 0, 0.995, -0.1, false));

  switch (t.acc) {
    case 'bow': {
      const mt = new THREE.MeshStandardMaterial({ color: 0xff3d7f, roughness: 0.5 });
      const a = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, -0.12, 1.0, 0.22); a.rotation.z = Math.PI / 2; group.add(a);
      const b = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, 0.12, 1.0, 0.22); b.rotation.z = -Math.PI / 2; group.add(b);
      group.add(mesh(GEO.sphere, mt, 0.07, 0.07, 0.07, 0, 1.0, 0.22));
      break;
    }
    case 'glasses': {
      for (const sx of [-1, 1]) { const r = mesh(GEO.torus, MAT.black, 0.1, 0.1, 0.1, sx * 0.2, 0.78, 0.6, false); group.add(r); }
      group.add(mesh(GEO.cyl, MAT.black, 0.012, 0.12, 0.012, 0, 0.78, 0.6, false)).rotation.z = Math.PI / 2;
      break;
    }
    case 'tophat': {
      group.add(mesh(GEO.cyl, MAT.black, 0.22, 0.32, 0.22, 0, 1.17, 0.02));
      group.add(mesh(GEO.cyl, MAT.black, 0.34, 0.04, 0.34, 0, 1.0, 0.02));
      group.add(mesh(GEO.cyl, MAT.red, 0.225, 0.07, 0.225, 0, 1.06, 0.02, false));
      break;
    }
    case 'crown': {
      group.add(mesh(GEO.cyl, MAT.gold, 0.24, 0.14, 0.24, 0, 1.05, 0.02));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        group.add(mesh(GEO.cone, MAT.gold, 0.06, 0.16, 0.06, Math.cos(a) * 0.22, 1.2, 0.02 + Math.sin(a) * 0.22));
      }
      break;
    }
    case 'party': {
      group.add(mesh(GEO.cone, MAT.party, 0.2, 0.5, 0.2, 0, 1.22, 0.02));
      group.add(mesh(GEO.sphere, MAT.yellow, 0.06, 0.06, 0.06, 0, 1.5, 0.02));
      break;
    }
    default: break;
  }
  group.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  return { group, mats };
}

/* ---------------- Estado del juego ---------------- */
const BX = 3.4, BZ = 5.5;
const pigs = [];
const fxs = [];
let state = 'menu';
let paused = false;
let L = levelCfg(S.level);
L.timeLeft = L.time; L.earned = 0; L.paid = false;
let stamina = ST.maxSt;
let time = 0, spawnT = 0, shake = 0, combo = 0, comboT = 0, staminaFlash = 0;
let lastResult = null;

function spawnPig(initial = false) {
  const t = pickType(L.n);
  const { group, mats } = makePig(t);
  const sc = t.scale;
  group.scale.setScalar(sc);
  const p = {
    t, group, mats, sc,
    hp: t.hp, maxHp: t.hp,
    pos: group.position,
    kb: new THREE.Vector3(),
    target: new THREE.Vector3(rand(-BX, BX), 0, rand(-BZ, BZ)),
    wait: rand(0, 1), hitT: 0, squash: 0,
    vy: 0, air: !initial, ph: rand(0, 10),
    angle: rand(0, Math.PI * 2),
  };
  p.pos.set(rand(-BX + 0.5, BX - 0.5), initial ? 0 : 5, rand(-BZ + 0.5, BZ - 0.5));
  group.rotation.y = p.angle;
  scene.add(group);
  pigs.push(p);
}
function removePig(p) {
  scene.remove(p.group);
  p.mats.forEach((m) => m.dispose());
  const i = pigs.indexOf(p); if (i >= 0) pigs.splice(i, 1);
}
function clearAll() {
  while (pigs.length) removePig(pigs[0]);
  while (fxs.length) { const f = fxs.pop(); if (f.dispose) f.dispose(); }
}

/* ---------------- Efectos ---------------- */
function popText(wpos, text) {
  const v = wpos.clone(); v.y += 1.2; v.project(camera);
  const el = document.createElement('div');
  el.className = 'pop'; el.textContent = text;
  el.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth) + 'px';
  el.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight) + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
}
const coinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14);
const shardGeo = new THREE.BoxGeometry(0.2, 0.1, 0.2);
function spawnShards(p) {
  const mat = new THREE.MeshStandardMaterial({ color: p.t.color, roughness: 0.5, metalness: p.t.metal ? 0.6 : 0 });
  const parts = [];
  const n = 12;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(shardGeo, mat);
    const s = rand(0.6, 1.5) * p.sc;
    m.scale.set(s, s, s);
    m.position.copy(p.pos); m.position.y += 0.5;
    m.castShadow = true; scene.add(m);
    const a = rand(0, Math.PI * 2), sp = rand(2, 5);
    parts.push({ m, v: new THREE.Vector3(Math.cos(a) * sp, rand(3, 7), Math.sin(a) * sp), r: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), s });
  }
  let age = 0;
  fxs.push({
    update(dt) {
      age += dt;
      for (const q of parts) {
        q.v.y -= 22 * dt;
        q.m.position.addScaledVector(q.v, dt);
        if (q.m.position.y < 0.06) { q.m.position.y = 0.06; q.v.y *= -0.35; q.v.x *= 0.6; q.v.z *= 0.6; }
        q.m.rotation.x += q.r.x * dt; q.m.rotation.y += q.r.y * dt;
        if (age > 1.3) q.m.scale.setScalar(Math.max(0.001, q.s * (1 - (age - 1.3) / 0.5)));
      }
      return age < 1.8;
    },
    dispose() { parts.forEach((q) => scene.remove(q.m)); mat.dispose(); },
  });
}
const coinMat = MAT.gold;
function spawnCoins(pos, n) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(coinGeo, coinMat);
    m.position.copy(pos); m.position.y += 0.6; m.castShadow = true; scene.add(m);
    const a = rand(0, Math.PI * 2), sp = rand(1, 3);
    list.push({ m, v: new THREE.Vector3(Math.cos(a) * sp, rand(5, 8), Math.sin(a) * sp), delay: rand(0.35, 0.6), t: 0 });
  }
  fxs.push({
    update(dt) {
      let alive = 0;
      for (const c of list) {
        if (!c.m.visible) continue;
        c.t += dt;
        if (c.t < c.delay) {
          c.v.y -= 22 * dt; c.m.position.addScaledVector(c.v, dt);
          if (c.m.position.y < 0.1) { c.m.position.y = 0.1; c.v.y *= -0.3; c.v.x *= 0.5; c.v.z *= 0.5; }
          c.m.rotation.x += 8 * dt;
        } else {
          const k = Math.min(1, (c.t - c.delay) / 0.45);
          c.m.position.lerp(hudWorld, k * k * 0.35 + 0.03);
          c.m.rotation.x += 12 * dt;
          if (k >= 1) { c.m.visible = false; scene.remove(c.m); continue; }
        }
        alive++;
      }
      return alive > 0;
    },
    dispose() { list.forEach((c) => scene.remove(c.m)); },
  });
}
function spawnRing(x, z, r) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 28), new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.04, z); scene.add(m);
  let a = 0;
  fxs.push({
    update(dt) { a += dt; const k = a / 0.35; m.scale.setScalar(1 + k * r * 2.2); m.material.opacity = 0.8 * (1 - k); return k < 1; },
    dispose() { scene.remove(m); m.geometry.dispose(); m.material.dispose(); },
  });
}

/* ---------------- Martillo ---------------- */
function hammerModel() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xc98a3d, roughness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x6b6f77, roughness: 0.35, metalness: 0.6 });
  const light = new THREE.MeshStandardMaterial({ color: 0xd8dbe0, roughness: 0.3, metalness: 0.6 });
  g.add(mesh(GEO.cyl, wood, 0.08, 2.6, 0.08, 0, 1.6, 0));
  g.add(mesh(GEO.box, steel, 1.0, 0.55, 0.5, 0, 0.3, 0));
  g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, 0.5, 0.3, 0, false));
  g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, -0.5, 0.3, 0, false));
  return { g, mats: [wood, steel, light] };
}
function swingHammer(pt) {
  const { g, mats } = hammerModel();
  const s = clamp(ST.radius / 0.9, 1, 2.2);
  g.scale.setScalar(s);
  g.position.set(pt.x, 3 * s, pt.z);
  g.rotation.set(1.0, rand(-0.3, 0.3), 0);
  scene.add(g);
  sfx.swing();
  let t = 0, hit = false;
  fxs.push({
    update(dt) {
      t += dt;
      if (t < 0.14) {
        const k = (t / 0.14) ** 2;
        g.position.y = lerp(3 * s, 0, k); g.rotation.x = lerp(1.0, 0.12, k);
      } else {
        g.position.y = 0; g.rotation.x = 0.12;
        if (!hit) { hit = true; doHit(pt); }
        if (t > 0.3) {
          const k = Math.min(1, (t - 0.3) / 0.15);
          g.position.y = lerp(0, 2.5 * s, k); g.rotation.x = lerp(0.12, 0.9, k);
        }
      }
      return t < 0.45;
    },
    dispose() { scene.remove(g); mats.forEach((m) => m.dispose()); g.traverse((o) => { if (o.isMesh && o.geometry !== GEO.cyl && o.geometry !== GEO.box) o.geometry.dispose(); }); },
  });
}
const _v = new THREE.Vector3();
function doHit(pt) {
  let hits = 0;
  for (const p of pigs.slice()) {
    if (p.pos.y > 1.2) continue;
    const d = Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z);
    if (d <= ST.radius + 0.6 * p.sc * 0.6) {
      hits++;
      p.hp -= ST.power;
      p.hitT = 1; p.squash = 1;
      _v.set(p.pos.x - pt.x, 0, p.pos.z - pt.z);
      if (_v.lengthSq() < 0.001) _v.set(rand(-1, 1), 0, rand(-1, 1));
      _v.normalize();
      if (p.hp <= 0.0001) breakPig(p);
      else { p.kb.copy(_v).multiplyScalar(5); sfx.hit(); }
    }
  }
  spawnRing(pt.x, pt.z, ST.radius);
  if (hits) { shake = Math.max(shake, 0.18); vibrate(18); } else { sfx.thud(); shake = Math.max(shake, 0.06); }
}
function breakPig(p) {
  combo += 1; comboT = 2;
  const comboMult = 1 + Math.min(combo - 1, 5) * 0.1;
  const earn = Math.max(1, Math.round(p.t.value * L.valueMult * ST.coinMult * comboMult));
  L.earned += earn; S.coins += 0; // el dinero se suma a la cuenta; la recompensa va al final
  popText(p.pos, '+$' + earn);
  spawnShards(p);
  spawnCoins(p.pos, Math.min(7, 2 + Math.floor(p.t.value / 20)));
  sfx.break(); setTimeout(sfx.coin, 120);
  shake = Math.max(shake, 0.35); vibrate(35);
  removePig(p);
  if (!L.paid && L.earned >= L.bill && state === 'play') {
    L.paid = true; sfx.paid();
    const st = $('#paidStamp'); st.classList.remove('show'); void st.offsetWidth; st.classList.add('show');
    toast('¡Cuenta pagada! Seguí rompiendo para ganar más', 2200);
  }
}

/* ---------------- Interfaz ---------------- */
let toastTimer = null;
function toast(msg, ms = 2000) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function showPanel(id) {
  ['menu', 'shop', 'result', 'pause'].forEach((p) => $('#' + p).classList.toggle('hidden', p !== id));
  $('#hud').classList.toggle('hidden', !(state === 'play'));
}
function refreshMenu() {
  $('#menuInfo').textContent = `Nivel ${S.level}  ·  💰 ${S.coins}`;
  $('#btnPlay').textContent = `Jugar nivel ${S.level}`;
  $('#btnMute').textContent = S.muted ? '🔇 Sonido: no' : '🔊 Sonido: sí';
}
let prevPanel = 'menu';
function renderShop() {
  $('#shopCoins').textContent = '💰 ' + S.coins;
  const list = $('#shopList'); list.innerHTML = '';
  for (const k of Object.keys(UPG)) {
    const u = UPG[k], lv = S.up[k], maxed = lv >= u.max, cost = upCost(k);
    const row = document.createElement('div'); row.className = 'row';
    row.innerHTML = `<div class="ic">${u.icon}</div><div class="info"><div class="nm">${u.name} <small>(nv ${lv}/${u.max})</small></div><div class="ds">${u.desc}</div><div class="vl">${u.val(lv)}${maxed ? ' · MÁX' : ' → ' + u.val(lv + 1)}</div></div>`;
    const b = document.createElement('button'); b.className = 'buy';
    b.textContent = maxed ? 'MÁX' : '💰 ' + cost; b.disabled = maxed || S.coins < cost;
    b.onclick = () => { if (S.coins >= cost && !maxed) { S.coins -= cost; S.up[k]++; ST = getStats(); save(); sfx.coin(); renderShop(); } };
    row.appendChild(b); list.appendChild(row);
  }
}
let hudCache = {};
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $('#' + id).textContent = v; } }
function updateHud() {
  const tl = Math.ceil(L.timeLeft);
  setTxt('hTime', `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`);
  $('#hTime').classList.toggle('low', L.timeLeft <= 10 && state === 'play');
  setTxt('hLevel', 'Nivel ' + L.n);
  setTxt('hCoins', '💰 ' + S.coins);
  setTxt('billTxt', `Cuenta $${Math.min(L.earned, 999999)} / $${L.bill}`);
  const fill = $('#billFill'); fill.style.width = Math.min(100, (L.earned / L.bill) * 100) + '%'; fill.classList.toggle('done', L.paid);
  const sf = $('#stamFill'); sf.style.width = (stamina / ST.maxSt) * 100 + '%';
  sf.style.background = stamina / ST.maxSt > 0.5 ? '' : stamina / ST.maxSt > 0.25 ? 'linear-gradient(#ffe066,#e0a800)' : 'linear-gradient(#ff8080,#d12f2f)';
  setTxt('stamTxt', `Estamina ${Math.floor(stamina)}/${ST.maxSt}`);
  setTxt('combo', combo >= 2 ? `COMBO x${combo}` : '');
}

/* ---------------- Flujo de niveles ---------------- */
function startLevel(n) {
  clearAll();
  L = levelCfg(n); L.timeLeft = L.time; L.earned = 0; L.paid = false;
  ST = getStats(); stamina = ST.maxSt; combo = 0; comboT = 0; spawnT = 0; paused = false;
  state = 'play'; hudCache = {};
  for (let i = 0; i < Math.min(3, L.maxPigs); i++) spawnPig(true);
  showPanel(null);
  if (n === 1) toast('¡Tocá la pantalla para golpear a los chanchitos!', 3500);
}
function endLevel() {
  state = 'result';
  const win = L.earned >= L.bill;
  let reward, stars = 0;
  if (win) {
    stars = 1 + (L.earned >= L.bill * 1.35 ? 1 : 0) + (L.earned >= L.bill * 1.8 ? 1 : 0);
    reward = Math.round(25 + L.n * 10 + (L.earned - L.bill) * 0.5 + stars * 10);
    S.level = Math.max(S.level, L.n + 1); S.best = Math.max(S.best, L.n);
    sfx.win();
  } else {
    reward = Math.round(L.earned * 0.4); sfx.lose();
  }
  S.coins += reward; save();
  lastResult = { win, n: L.n };
  $('#resTitle').textContent = win ? '¡Cuenta pagada!' : 'No alcanzó...';
  $('#resStars').textContent = win ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '😿';
  $('#resText').textContent = `Juntaste $${L.earned} de $${L.bill}.`;
  $('#resReward').textContent = `Recompensa: +💰 ${reward}`;
  $('#btnNext').classList.toggle('hidden', !win);
  showPanel('result');
}

/* ---------------- Entrada ---------------- */
const raycaster = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const ndc = new THREE.Vector2();
const hitPt = new THREE.Vector3();
canvas.addEventListener('pointerdown', (e) => {
  audio();
  if (state !== 'play' || paused) return;
  e.preventDefault();
  if (stamina < ST.cost) {
    staminaFlash = 0.3; sfx.tired();
    const s = $('.stam'); s.classList.remove('tired'); void s.offsetWidth; s.classList.add('tired');
    return;
  }
  stamina -= ST.cost;
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(plane, hitPt)) return;
  hitPt.x = clamp(hitPt.x, -4.3, 4.3); hitPt.z = clamp(hitPt.z, -7, 7);
  swingHammer(hitPt.clone());
}, { passive: false });

$('#btnPlay').onclick = () => { audio(); startLevel(S.level); };
$('#btnShop').onclick = () => { prevPanel = 'menu'; renderShop(); showPanel('shop'); };
$('#btnResShop').onclick = () => { prevPanel = 'result'; renderShop(); showPanel('shop'); };
$('#btnShopBack').onclick = () => { if (prevPanel === 'result') showPanel('result'); else { refreshMenu(); showPanel('menu'); } };
$('#btnNext').onclick = () => startLevel(Math.min(L.n + 1, S.level));
$('#btnRetry').onclick = () => startLevel(L.n);
$('#btnMute').onclick = () => { S.muted = !S.muted; save(); refreshMenu(); };
$('#btnPause').onclick = () => { if (state === 'play') { paused = true; $('#pause').classList.remove('hidden'); } };
$('#btnResume').onclick = () => { paused = false; $('#pause').classList.add('hidden'); };
$('#btnQuit').onclick = () => { paused = false; state = 'menu'; clearAll(); L = levelCfg(S.level); L.timeLeft = L.time; L.earned = 0; L.paid = false; refreshMenu(); showPanel('menu'); };
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && !paused) { paused = true; $('#pause').classList.remove('hidden'); } });

/* ---------------- Bucle principal ---------------- */
function updatePigs(dt) {
  for (const p of pigs) {
    // caída inicial
    if (p.air) {
      p.vy -= 30 * dt; p.pos.y += p.vy * dt;
      if (p.pos.y <= 0) {
        p.pos.y = 0;
        if (p.vy < -4) { p.vy = -p.vy * 0.3; p.squash = 0.6; } else { p.vy = 0; p.air = false; }
      }
    }
    // movimiento
    let moving = false;
    if (p.wait > 0) p.wait -= dt;
    else {
      const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.2) { p.wait = rand(0.3, 1.4); p.target.set(rand(-BX, BX), 0, rand(-BZ, BZ)); }
      else {
        const sp = 1.1 * p.t.speed * L.speedMult;
        p.pos.x += (dx / d) * sp * dt; p.pos.z += (dz / d) * sp * dt;
        const want = Math.atan2(dx, dz);
        let da = want - p.angle; da = Math.atan2(Math.sin(da), Math.cos(da));
        p.angle += da * Math.min(1, dt * 8);
        moving = true;
      }
    }
    // retroceso por golpe
    if (p.kb.lengthSq() > 0.01) { p.pos.x += p.kb.x * dt; p.pos.z += p.kb.z * dt; p.kb.multiplyScalar(Math.max(0, 1 - dt * 6)); }
    p.pos.x = clamp(p.pos.x, -BX, BX); p.pos.z = clamp(p.pos.z, -BZ, BZ);
    p.ph += dt * 9 * p.t.speed;
    const hop = moving && !p.air ? Math.abs(Math.sin(p.ph)) * 0.1 : 0;
    if (!p.air) p.pos.y = hop;
    p.group.rotation.y = p.angle;
    p.squash = Math.max(0, p.squash - dt * 4);
    p.group.scale.set(p.sc * (1 + p.squash * 0.25), p.sc * (1 - p.squash * 0.35), p.sc * (1 + p.squash * 0.25));
    p.hitT = Math.max(0, p.hitT - dt * 5);
    for (const m of p.mats) m.emissive.setRGB(p.hitT * 0.8, p.hitT * 0.8, p.hitT * 0.8);
  }
  // separación
  for (let i = 0; i < pigs.length; i++) for (let j = i + 1; j < pigs.length; j++) {
    const a = pigs[i], b = pigs[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz), min = (a.sc + b.sc) * 0.55;
    if (d > 0.001 && d < min) {
      const push = (min - d) * 0.5;
      a.pos.x -= (dx / d) * push; a.pos.z -= (dz / d) * push;
      b.pos.x += (dx / d) * push; b.pos.z += (dz / d) * push;
    }
  }
}
function update(dt) {
  time += dt;
  if (!paused) {
    if (state === 'play') {
      L.timeLeft -= dt;
      stamina = Math.min(ST.maxSt, stamina + ST.regen * dt);
      if (combo > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
      if (L.timeLeft <= 0) { L.timeLeft = 0; endLevel(); }
    }
    if (state === 'play' || state === 'menu') {
      spawnT -= dt;
      if (spawnT <= 0) { spawnT = 0.45; if (pigs.length < L.maxPigs) spawnPig(false); }
    }
    updatePigs(dt);
    for (let i = fxs.length - 1; i >= 0; i--) {
      if (!fxs[i].update(dt)) { if (fxs[i].dispose) fxs[i].dispose(); fxs.splice(i, 1); }
    }
  }
  shake = Math.max(0, shake - dt * 1.2);
  camera.position.set(camBase.x + rand(-1, 1) * shake, camBase.y + rand(-1, 1) * shake * 0.6, camBase.z + rand(-1, 1) * shake);
  camera.lookAt(0, 0, 0.3);
  if (state === 'play') updateHud();
}
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

/* ---------------- Inicio ---------------- */
resize();
refreshMenu();
showPanel('menu');
for (let i = 0; i < 5; i++) spawnPig(true);
requestAnimationFrame(loop);
