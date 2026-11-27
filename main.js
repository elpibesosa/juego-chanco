import * as THREE from 'three';

/* =========================================================
   A ROMPER CHANCHITOS  -  juego 3D para móviles (original)
   v3: Maestría (árbol de habilidades), martillos con skins y
       sonidos únicos, y eventos dinámicos de ida y vuelta
   ========================================================= */

const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dateStr = (d = new Date()) => d.toLocaleDateString('en-CA');

/* ---------------- Guardado ---------------- */
const SAVE_KEY = 'chanchitos_save_v1';
const defaultSave = {
  level: 1, coins: 0, best: 0, muted: false,
  up: { stamina: 0, regen: 0, power: 0, size: 0, value: 0, crit: 0, shock: 0, comboKeep: 0 },
  hammers: ['basico'], hammer: 'basico',
  spentCoins: 0,
  stars: {},
  stats: { broken: 0, earned: 0, wins: 0, bosses: 0, maxCombo: 0, hits: 0, golds: 0 },
  daily: null, claimedAch: {}, lastLogin: '', streak: 0,
};
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s) {
      return {
        ...defaultSave, ...s,
        up: { ...defaultSave.up, ...(s.up || {}) },
        stats: { ...defaultSave.stats, ...(s.stats || {}) },
        hammers: Array.isArray(s.hammers) && s.hammers.length ? s.hammers : ['basico'],
        stars: s.stars || {}, claimedAch: s.claimedAch || {},
      };
    }
  } catch (e) { /* ignore */ }
  return JSON.parse(JSON.stringify(defaultSave));
}
let S = loadSave();
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }

/* ---------------- Maestría: Mejoras y Martillos ---------------- */
const UPG = {
  power:     { icon: '🔨', name: 'Fuerza Bruta', desc: 'Cada golpe hace más daño', base: 45, grow: 1.55, max: 12, val: (l) => `${(1 + 0.5 * l).toFixed(1)}` },
  stamina:   { icon: '💪', name: 'Resistencia', desc: 'Aumenta la estamina máxima', base: 30, grow: 1.45, max: 20, val: (l) => `${100 + 15 * l}` },
  regen:     { icon: '🔋', name: 'Aliento Rápido', desc: 'La estamina vuelve más rápido', base: 35, grow: 1.45, max: 20, val: (l) => `${(7 + 1.5 * l).toFixed(1)}/s` },
  size:      { icon: '⭕', name: 'Onda Expansiva', desc: 'Golpea un área más amplia', base: 50, grow: 1.5, max: 12, val: (l) => `${(0.85 + 0.08 * l).toFixed(2)}m` },
  value:     { icon: '💰', name: 'Imán de Monedas', desc: 'Cada chanchito da más dinero', base: 45, grow: 1.5, max: 20, val: (l) => `+${20 * l}%` },
  crit:      { icon: '💥', name: 'Golpe Crítico', desc: 'Probabilidad de daño x2 y monedas extra', base: 90, grow: 1.65, max: 8, val: (l) => `${5 * l}%` },
  shock:     { icon: '🌊', name: 'Réplica Sísmica', desc: 'Aturde y empuja chanchitos fuera del área', base: 110, grow: 1.7, max: 6, val: (l) => `${15 * l}%` },
  comboKeep: { icon: '🔥', name: 'Frenesí de Combo', desc: 'El combo dura más y multiplica más rápido', base: 80, grow: 1.6, max: 8, val: (l) => `${(2 + 0.35 * l).toFixed(1)}s` },
};
const upCost = (k) => Math.round(UPG[k].base * Math.pow(UPG[k].grow, S.up[k] || 0));

const HAMMERS = {
  basico: {
    icon: '🔨', name: 'Martillo Clásico', cost: 0,
    desc: 'Acero templado y mango de roble. Sonido seco tradicional.',
    bonus: {},
  },
  juguete: {
    icon: '🎈', name: 'Martillo Chillón', cost: 350,
    desc: 'Fuelle azul y mango violeta. ¡Chilla al golpear, lanza chanchitos por el aire y saca +15% monedas extra!',
    bonus: { coin: 0.15, bounce: true },
  },
  mazo: {
    icon: '🪓', name: 'Mazo de Obra', cost: 750,
    desc: 'Cabeza ancha con refuerzos de hierro. Golpe grave y +0.16m de área.',
    bonus: { radius: 0.16 },
  },
  hielo: {
    icon: '❄️', name: 'Martillo Criogénico', cost: 1300,
    desc: 'Cristal glaciar. Gasta 2 menos de estamina y congela chanchitos cercanos.',
    bonus: { cost: -2, freeze: true },
  },
  dorado: {
    icon: '👑', name: 'Lingote Real', cost: 2100,
    desc: 'Oro macizo con rubíes. Suena como campana y otorga +45% de dinero.',
    bonus: { coin: 0.45 },
  },
  rayo: {
    icon: '⚡', name: 'Maza del Trueno', cost: 3200,
    desc: 'Núcleo arcano flotante. +1.2 fuerza, +0.12m área y descarga rayos en cadena.',
    bonus: { power: 1.2, radius: 0.12, chain: true },
  },
};

/* Árbol de Maestría: nodos y conexiones (estilo Skill Tree) */
const TREE_UP = [
  { id: 'power',     x: 390, y: 270, root: true },
  { id: 'stamina',   x: 240, y: 210, req: 'power' },
  { id: 'value',     x: 540, y: 210, req: 'power' },
  { id: 'regen',     x: 130, y: 310, req: 'stamina' },
  { id: 'size',      x: 250, y: 380, req: 'power' },
  { id: 'comboKeep', x: 530, y: 380, req: 'power' },
  { id: 'crit',      x: 650, y: 310, req: 'value', keystone: true },
  { id: 'shock',     x: 390, y: 445, req: 'size', keystone: true },
];

const TREE_HAM = [
  { id: 'basico',  x: 390, y: 120, root: true },
  { id: 'juguete', x: 230, y: 240, req: 'basico', keystone: true },
  { id: 'mazo',    x: 550, y: 240, req: 'basico' },
  { id: 'hielo',   x: 190, y: 400, req: 'juguete', keystone: true },
  { id: 'dorado',  x: 390, y: 340, req: 'mazo' },
  { id: 'rayo',    x: 590, y: 410, req: 'dorado', keystone: true },
];

function getStats() {
  const u = S.up, h = HAMMERS[S.hammer] || HAMMERS.basico, b = h.bonus;
  return {
    maxSt: 100 + 15 * (u.stamina || 0),
    regen: 7 + 1.5 * (u.regen || 0),
    power: 1 + 0.5 * (u.power || 0) + (b.power || 0),
    radius: 0.85 + 0.08 * (u.size || 0) + (b.radius || 0),
    coinMult: 1 + 0.2 * (u.value || 0) + (b.coin || 0),
    cost: Math.max(3, 10 + (b.cost || 0)),
    critChance: 0.05 * (u.crit || 0),
    shockChance: 0.15 * (u.shock || 0),
    comboDur: 2 + 0.35 * (u.comboKeep || 0),
    comboStep: 0.05 + 0.015 * (u.comboKeep || 0),
    hammerId: S.hammer,
    bonus: b,
  };
}
let ST = getStats();

/* ---------------- Escenarios y jefes ---------------- */
const STAGES = [
  { name: 'Oficina', tex: 'wood', bg: 0x120c08, floor: 0x1a110b, hemi: 0xffe8cc },
  { name: 'Cocina', tex: 'tile', bg: 0x0e1520, floor: 0x1b2633, hemi: 0xe6f2ff },
  { name: 'Taller', tex: 'concrete', bg: 0x111111, floor: 0x1d1d1f, hemi: 0xfff0d0 },
  { name: 'Casino', tex: 'felt', bg: 0x1a0510, floor: 0x2a0a1a, hemi: 0xffd9e6 },
];
const stageIndex = (n) => Math.floor((n - 1) / 10) % STAGES.length;

const BOSSES = [
  { id: 'rey', name: 'Cerdo Rey', color: 0xffc83d, metal: true, acc: 'crown', scale: 2.6 },
  { id: 'chef', name: 'Chef Panceta', color: 0xffd1dc, acc: 'chef', scale: 2.5 },
  { id: 'banquero', name: 'Banquero Tragamonedas', color: 0x5fbf7a, acc: 'monocle', scale: 2.5 },
  { id: 'mecha', name: 'Mecha-Chancho', color: 0x9aa3ad, metal: true, acc: 'antenna', scale: 2.7 },
];

function levelCfg(n) {
  const c = {
    n,
    bill: Math.round(70 * Math.pow(1.2, n - 1) + n * 30),
    time: Math.min(90, 55 + n * 2),
    maxPigs: Math.min(4 + Math.floor(n / 2), 14),
    spawnInt: 1.0,
    valueMult: 1 + 0.08 * (n - 1),
    speedMult: Math.min(1.6, 0.9 + 0.03 * n),
    isBoss: n % 5 === 0,
  };
  if (c.isBoss) {
    c.time = 75; c.maxPigs = 3; c.bill = 0;
    c.boss = BOSSES[(n / 5 - 1) % BOSSES.length];
    c.bossHp = Math.round(20 + n * 4);
  }
  return c;
}

/* Tipos de chanchito (todos originales, procedurales) */
const TYPES = [
  { id: 'rosa',     color: 0xf4a3b0, hp: 1, value: 4,  speed: 1.0, scale: 1.0,  minLevel: 1,  w: 10 },
  { id: 'celeste',  color: 0x8fd3f4, hp: 2, value: 12,  speed: 1.1, scale: 1.0,  minLevel: 2,  w: 6, acc: 'bow' },
  { id: 'energia',  color: 0xfff176, hp: 1, value: 10,  speed: 1.2, scale: 0.9,  minLevel: 3,  w: 1.6, acc: 'halo', special: 'energy' },
  { id: 'verde',    color: 0x9be39b, hp: 2, value: 15,  speed: 1.4, scale: 1.0,  minLevel: 3,  w: 6, acc: 'glasses' },
  { id: 'naranja',  color: 0xffa94d, hp: 1, value: 20,  speed: 2.3, scale: 0.7,  minLevel: 4,  w: 4 },
  { id: 'violeta',  color: 0xc3a2f0, hp: 3, value: 25,  speed: 1.0, scale: 1.05, minLevel: 5,  w: 4, acc: 'tophat' },
  { id: 'fiesta',   color: 0xff8fd0, hp: 2, value: 30,  speed: 1.6, scale: 0.95, minLevel: 6,  w: 3, acc: 'party' },
  { id: 'dorado',   color: 0xffd24a, hp: 4, value: 60,  speed: 1.2, scale: 1.0,  minLevel: 7,  w: 2, acc: 'crown', metal: true },
  { id: 'bomba',    color: 0x3a3a3a, hp: 1, value: 35,  speed: 1.3, scale: 1.0,  minLevel: 8,  w: 2, acc: 'fuse', special: 'bomb' },
  { id: 'gigante',  color: 0xf08080, hp: 8, value: 90,  speed: 0.6, scale: 1.6,  minLevel: 9,  w: 2 },
  { id: 'diamante', color: 0x9ff3ff, hp: 5, value: 150, speed: 1.8, scale: 1.0,  minLevel: 12, w: 1, acc: 'crown', metal: true },
];
function pickType(n) {
  const el = TYPES.filter((t) => t.minLevel <= n);
  let tot = 0; el.forEach((t) => (tot += t.w));
  let r = Math.random() * tot;
  for (const t of el) { r -= t.w; if (r <= 0) return t; }
  return el[0];
}
const isGold = (t) => t.id === 'dorado' || t.id === 'diamante';

/* ---------------- Misiones y logros ---------------- */
const MISSIONS = [
  { id: 'break', metric: 'broken', text: (n) => `Rompé ${n} chanchitos`, tiers: [[15, 40], [30, 80], [60, 140]] },
  { id: 'earn', metric: 'earned', text: (n) => `Juntá $${n} en total`, tiers: [[200, 40], [600, 90], [1500, 170]] },
  { id: 'combo', metric: 'maxCombo', max: true, text: (n) => `Lográ un combo de x${n}`, tiers: [[3, 40], [5, 80], [7, 140]] },
  { id: 'wins', metric: 'wins', text: (n) => `Ganá ${n} nivel${n > 1 ? 'es' : ''}`, tiers: [[1, 40], [3, 90], [5, 150]] },
  { id: 'hits', metric: 'hits', text: (n) => `Dá ${n} martillazos`, tiers: [[30, 30], [60, 60], [120, 110]] },
  { id: 'golds', metric: 'golds', text: (n) => `Rompé ${n} chanchito${n > 1 ? 's' : ''} dorado${n > 1 ? 's' : ''} o de diamante`, tiers: [[1, 50], [3, 100], [5, 170]], minBest: 6 },
  { id: 'boss', metric: 'bosses', text: (n) => `Derrotá ${n} jefe${n > 1 ? 's' : ''}`, tiers: [[1, 120], [1, 160], [2, 260]], minBest: 4 },
];
const ACH = [];
[[ 'broken', 'Rompé', 'chanchitos', [50, 250, 1000, 5000], [60, 200, 600, 2000]],
 [ 'earned', 'Juntá', 'de dinero', [1000, 10000, 100000], [100, 500, 3000]],
 [ 'wins', 'Ganá', 'niveles', [5, 20, 50], [80, 250, 700]],
 [ 'bosses', 'Derrotá', 'jefes', [1, 5, 15], [150, 500, 1500]],
 [ 'maxCombo', 'Combo de', '', [6, 10], [150, 400]],
 [ 'golds', 'Rompé', 'dorados o de diamante', [10, 50], [200, 800]],
 [ 'best', 'Llegá al nivel', '', [10, 20, 30], [200, 600, 1500]],
].forEach(([key, a, b, targets, rewards]) => {
  targets.forEach((t, i) => ACH.push({ id: key + t, key, target: t, reward: rewards[i], text: `${a} ${t} ${b}`.trim() }));
});
const statVal = (key) => (key === 'best' ? S.best : S.stats[key] | 0);

function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function ensureDaily() {
  const today = dateStr();
  if (S.daily && S.daily.date === today) return;
  let seed = hashStr(today);
  const pool = MISSIONS.filter((m) => !m.minBest || S.best >= m.minBest);
  const list = [];
  const tier = clamp(Math.floor(S.best / 10), 0, 2);
  while (list.length < 3 && pool.length) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const m = pool.splice(seed % pool.length, 1)[0];
    const [target, reward] = m.tiers[tier];
    list.push({ id: m.id, target, reward, prog: 0, claimed: false });
  }
  S.daily = { date: today, list };
  save();
}
function track(metric, amount = 1, isMax = false) {
  ensureDaily();
  if (isMax) S.stats[metric] = Math.max(S.stats[metric] | 0, amount);
  else S.stats[metric] = (S.stats[metric] | 0) + amount;
  for (const d of S.daily.list) {
    const m = MISSIONS.find((x) => x.id === d.id);
    if (m.metric !== metric || d.claimed) continue;
    const before = d.prog;
    d.prog = isMax ? Math.max(d.prog, amount) : d.prog + amount;
    if (before < d.target && d.prog >= d.target) toast('📜 ¡Misión completada! Reclamala en Misiones', 2500);
  }
}
function claimables() {
  ensureDaily();
  let n = 0;
  S.daily.list.forEach((d) => { if (!d.claimed && d.prog >= d.target) n++; });
  ACH.forEach((a) => { if (!S.claimedAch[a.id] && statVal(a.key) >= a.target) n++; });
  return n;
}

/* ---------------- Audio (sintetizado + sonidos únicos por martillo) ---------------- */
let actx = null;
function audio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { actx = new AC(); startMusic(); }
  }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}

/* ---------------- Música tranquila (original, sintetizada) ---------------- */
const music = { gain: null, timer: null, next: 0, step: 0, boss: false };
const CHORDS_CALM = [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]];
const CHORDS_BOSS = [[220.0, 261.63, 329.63], [174.61, 207.65, 261.63], [196.0, 233.08, 293.66], [164.81, 196.0, 246.94]];
const ARP = [0, 1, 2, 1, 2, 1, 0, 1];
function mNote(freq, t, dur, type, vol) {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.06, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(music.gain);
  o.start(t); o.stop(t + dur + 0.05);
}
function musicTick() {
  if (!actx || S.muted || actx.state !== 'running') return;
  const stepDur = music.boss ? 0.26 : 0.4;
  if (music.next < actx.currentTime) music.next = actx.currentTime + 0.05;
  while (music.next < actx.currentTime + 0.5) {
    const chords = music.boss ? CHORDS_BOSS : CHORDS_CALM;
    const ch = chords[Math.floor(music.step / 8) % 4];
    const i = music.step % 8, t = music.next;
    if (i === 0) {
      ch.forEach((f) => mNote(f, t, stepDur * 8.5, 'sine', 0.05));
      mNote(ch[0] / 2, t, stepDur * 4, 'sine', 0.09);
    }
    if (i === 4) mNote(ch[0] / 2, t, stepDur * 3, 'sine', 0.06);
    mNote(ch[ARP[i]] * 2, t, stepDur * 1.6, 'triangle', music.boss ? 0.05 : 0.04);
    if (i === 6 && !music.boss) mNote(ch[2] * 4, t, stepDur * 2, 'sine', 0.022);
    music.step++; music.next += stepDur;
  }
}
function startMusic() {
  if (!actx || music.timer) return;
  music.gain = actx.createGain();
  music.gain.gain.value = S.muted ? 0 : 0.7;
  music.gain.connect(actx.destination);
  music.timer = setInterval(musicTick, 120);
}
function setMusicMuted(m) { if (music.gain) music.gain.gain.value = m ? 0 : 0.7; }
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

/* Sonidos específicos por martillo (swing + impacto) */
const HAMMER_SFX = {
  basico: {
    swing: () => noise(0.12, 0.12, 1500),
    impact: (hit) => {
      if (hit) { tone(150, 0.14, 'square', 0.2, -85); noise(0.08, 0.24, 350); }
      else tone(95, 0.12, 'sine', 0.24, -40);
    },
  },
  juguete: {
    swing: () => tone(520, 0.11, 'sine', 0.12, 380),
    impact: (hit) => {
      // Chirrido clásico de martillo de juguete ("squeak-squeak!")
      tone(980, 0.11, 'sine', 0.26, 620);
      tone(1320, 0.13, 'triangle', 0.22, -450, 0.09);
      if (hit) tone(1680, 0.09, 'sine', 0.16, 300, 0.18);
    },
  },
  mazo: {
    swing: () => { noise(0.16, 0.16, 700); tone(120, 0.14, 'sine', 0.12, -50); },
    impact: (hit) => {
      tone(72, 0.24, 'triangle', 0.34, -38);
      noise(0.14, 0.32, 220);
      if (hit) tone(190, 0.1, 'square', 0.15, -90);
    },
  },
  hielo: {
    swing: () => tone(1400, 0.12, 'sine', 0.09, 600),
    impact: (hit) => {
      tone(2200, 0.14, 'sine', 0.18, -700);
      tone(3100, 0.11, 'triangle', 0.14, -900, 0.03);
      noise(0.12, hit ? 0.28 : 0.16, 3200);
    },
  },
  dorado: {
    swing: () => tone(880, 0.1, 'triangle', 0.1, 220),
    impact: (hit) => {
      tone(1046, 0.22, 'sine', 0.22, 0);
      tone(1568, 0.28, 'triangle', 0.18, 0, 0.04);
      if (hit) tone(2093, 0.25, 'sine', 0.15, 0, 0.09);
    },
  },
  rayo: {
    swing: () => { tone(300, 0.12, 'sawtooth', 0.12, 900); noise(0.1, 0.14, 2400); },
    impact: (hit) => {
      noise(0.22, 0.36, 1800);
      tone(110, 0.25, 'sawtooth', 0.26, -70);
      if (hit) tone(760, 0.16, 'square', 0.18, -420, 0.03);
    },
  },
};

const sfx = {
  swing: () => (HAMMER_SFX[S.hammer] || HAMMER_SFX.basico).swing(),
  impact: (hit) => (HAMMER_SFX[S.hammer] || HAMMER_SFX.basico).impact(hit),
  break: () => { noise(0.28, 0.4, 1200); tone(900, 0.12, 'triangle', 0.15, -400); },
  coin: () => { tone(1200, 0.08, 'square', 0.08); tone(1800, 0.12, 'square', 0.08, 0, 0.07); },
  tired: () => tone(110, 0.2, 'sawtooth', 0.15, -30),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.2, 0, i * 0.12)),
  lose: () => [400, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.15, 0, i * 0.15)),
  paid: () => { tone(660, 0.12, 'square', 0.15); tone(990, 0.25, 'square', 0.15, 0, 0.1); },
  scream: () => { tone(220, 0.6, 'sawtooth', 0.28, -150); noise(0.5, 0.25, 200); },
  boom: () => { noise(0.45, 0.5, 120); tone(70, 0.4, 'sine', 0.35, -30); },
  power: () => [600, 800, 1000, 1300].forEach((f, i) => tone(f, 0.1, 'triangle', 0.15, 0, i * 0.05)),
  event: () => [440, 554, 659, 880].forEach((f, i) => tone(f, 0.11, 'triangle', 0.14, 0, i * 0.06)),
};
const vibrate = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } };

/* ---------------- Escena ---------------- */
const canvas = $('#c');
const DPR = window.devicePixelRatio || 1;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: DPR < 2, powerPreference: 'high-performance' });
let pixelCap = Math.min(DPR, 1.5);
renderer.setPixelRatio(pixelCap);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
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

const hemi = new THREE.HemisphereLight(0xffe8cc, 0x221108, 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
sun.position.set(-5, 12, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 40;
scene.add(sun);

/* Texturas de mesa por escenario */
function mkTex(draw) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const TEX_MAKERS = {
  wood: () => mkTex((x) => {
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
  }),
  tile: () => mkTex((x) => {
    const s = 64;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#e9f1f7' : '#a9c9e0'; x.fillRect(i * s, j * s, s, s); }
    x.strokeStyle = '#7e98ad'; x.lineWidth = 3;
    for (let i = 0; i <= 8; i++) {
      x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 512); x.stroke();
      x.beginPath(); x.moveTo(0, i * s); x.lineTo(512, i * s); x.stroke();
    }
  }),
  concrete: () => mkTex((x) => {
    x.fillStyle = '#6d6f73'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3000; i++) {
      const g = 90 + Math.random() * 60 | 0;
      x.fillStyle = `rgba(${g},${g},${g + 4},.35)`;
      x.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512);
    x.beginPath(); x.moveTo(256, 0); x.lineTo(256, 512); x.stroke();
  }),
  felt: () => mkTex((x) => {
    x.fillStyle = '#0f6b3a'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,${60 + Math.random() * 60 | 0},30,.25)`; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
    x.strokeStyle = 'rgba(255,215,90,.55)'; x.lineWidth = 4;
    x.beginPath(); x.arc(256, 256, 180, 0, Math.PI * 2); x.stroke();
    x.strokeRect(20, 20, 472, 472);
  }),
};
const texCache = {};
const getTex = (k) => texCache[k] || (texCache[k] = TEX_MAKERS[k]());

const table = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.6, 15.4), new THREE.MeshStandardMaterial({ map: getTex('wood'), roughness: 0.8 }));
table.position.y = -0.3; table.receiveShadow = true; scene.add(table);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x1a110b }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true; scene.add(floor);

/* Utilidades de mallas */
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
  yellow: new THREE.MeshStandardMaterial({ color: 0xffe14d, roughness: 0.5, emissive: 0x554400 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.3, metalness: 0.8 }),
};
function mesh(geo, mat, sx, sy, sz, x, y, z, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = cast;
  return m;
}
const stdMat = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

/* Accesorios de escenario (props) */
const propGroups = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); scene.add(g); return g; });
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
  m.position.set(x, 0.02, z); m.rotation.y = rot; m.receiveShadow = true; m.castShadow = true; propGroups[0].add(m);
}
// Oficina
addPaper(-3.95, 5.4, 0.4, 'FACTURA');
addPaper(-3.9, -4.8, -0.3, 'LUZ');
addPaper(3.95, 2.6, 0.15, 'AGUA');
{
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.55, 20), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 }));
  cup.position.y = 0.28; cup.castShadow = true; g.add(cup);
  const cof = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshStandardMaterial({ color: 0x2b1608 }));
  cof.rotation.x = -Math.PI / 2; cof.position.y = 0.55; g.add(cof);
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }));
  h.position.set(0.45, 0.3, 0); g.add(h);
  g.position.set(3.9, 0, -5.9); propGroups[0].add(g);
}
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
  g.position.set(3.9, 0, 5.9); g.rotation.y = -0.2; propGroups[0].add(g);
}
// Cocina
{
  const g = propGroups[1];
  g.add(mesh(GEO.cyl, stdMat(0x9aa0a8, 0.3, 0.7), 0.5, 0.55, 0.5, 3.95, 0.28, -5.7));
  g.add(mesh(GEO.box, stdMat(0x2a2a2a), 0.55, 0.08, 0.1, 4.55, 0.4, -5.7));
  g.add(mesh(GEO.box, stdMat(0xd9a867, 0.8), 1.5, 0.1, 2.1, -3.95, 0.05, 4.9));
  [[-3.8, 3.5], [-4.2, 3.2], [3.9, 4.6]].forEach(([x, z]) => g.add(mesh(GEO.sphere, stdMat(0xe53935, 0.4), 0.24, 0.22, 0.24, x, 0.22, z)));
  g.add(mesh(GEO.cyl, stdMat(0xfff3d0, 0.5), 0.45, 0.05, 0.45, 3.9, 0.03, 3));
}
// Taller
{
  const g = propGroups[2];
  [[3.95, -5.5], [-4.0, 5.5], [-4.1, -4.9]].forEach(([x, z]) => {
    g.add(mesh(GEO.cyl, stdMat(0xc0392b, 0.5, 0.3), 0.45, 1.0, 0.45, x, 0.5, z));
    g.add(mesh(GEO.cyl, stdMat(0x222222, 0.5), 0.47, 0.08, 0.47, x, 0.6, z, false));
  });
  g.add(mesh(GEO.box, stdMat(0xf08a00, 0.5), 1.3, 0.55, 0.8, 3.9, 0.28, 5.7));
  g.add(mesh(GEO.box, stdMat(0x333333, 0.5), 0.5, 0.05, 0.12, 3.9, 0.58, 5.7, false));
}
// Casino
{
  const g = propGroups[3];
  const stack = (x, z, color, n) => { for (let i = 0; i < n; i++) g.add(mesh(GEO.cyl, stdMat(color, 0.4), 0.38, 0.09, 0.38, x, 0.05 + i * 0.1, z)); };
  stack(3.95, -5.6, 0xd32f2f, 6); stack(3.2, -6.2, 0x1976d2, 4); stack(-4.0, 5.6, 0x212121, 7); stack(-3.3, 6.2, 0xd32f2f, 3);
  g.add(mesh(GEO.box, stdMat(0xffffff, 0.3), 0.5, 0.5, 0.5, -4.0, 0.25, -5.2));
  g.add(mesh(GEO.box, stdMat(0xffffff, 0.3), 0.5, 0.5, 0.5, 3.9, 0.25, 4.8)).rotation.y = 0.6;
}
let curStage = -1;
function applyStage(n) {
  const i = stageIndex(n);
  if (i === curStage) return;
  curStage = i;
  const st = STAGES[i];
  table.material.map = getTex(st.tex); table.material.needsUpdate = true;
  scene.background.set(st.bg); floor.material.color.set(st.floor); hemi.color.set(st.hemi);
  propGroups.forEach((g, k) => { g.visible = k === i; });
}

/* ---------------- Chanchitos 3D ---------------- */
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

  const addTopHat = () => {
    group.add(mesh(GEO.cyl, MAT.black, 0.22, 0.32, 0.22, 0, 1.17, 0.02));
    group.add(mesh(GEO.cyl, MAT.black, 0.34, 0.04, 0.34, 0, 1.0, 0.02));
    group.add(mesh(GEO.cyl, MAT.red, 0.225, 0.07, 0.225, 0, 1.06, 0.02, false));
  };
  switch (t.acc) {
    case 'bow': {
      const mt = new THREE.MeshStandardMaterial({ color: 0xff3d7f, roughness: 0.5 });
      const a = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, -0.12, 1.0, 0.22); a.rotation.z = Math.PI / 2; group.add(a);
      const b = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, 0.12, 1.0, 0.22); b.rotation.z = -Math.PI / 2; group.add(b);
      group.add(mesh(GEO.sphere, mt, 0.07, 0.07, 0.07, 0, 1.0, 0.22));
      break;
    }
    case 'glasses': {
      for (const sx of [-1, 1]) group.add(mesh(GEO.torus, MAT.black, 0.1, 0.1, 0.1, sx * 0.2, 0.78, 0.6, false));
      const br = mesh(GEO.cyl, MAT.black, 0.012, 0.12, 0.012, 0, 0.78, 0.6, false); br.rotation.z = Math.PI / 2; group.add(br);
      break;
    }
    case 'tophat': addTopHat(); break;
    case 'monocle': {
      addTopHat();
      group.add(mesh(GEO.torus, MAT.gold, 0.13, 0.13, 0.13, 0.2, 0.78, 0.62, false));
      const ch = mesh(GEO.cyl, MAT.gold, 0.012, 0.3, 0.012, 0.32, 0.6, 0.6, false); ch.rotation.z = 0.2; group.add(ch);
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
    case 'chef': {
      group.add(mesh(GEO.cyl, MAT.white, 0.26, 0.22, 0.26, 0, 1.08, 0.02));
      [[0, 0], [0.16, 0.08], [-0.16, 0.08], [0.08, -0.14], [-0.08, -0.14]].forEach(([x, z]) => group.add(mesh(GEO.sphere, MAT.white, 0.16, 0.16, 0.16, x, 1.3, z + 0.02)));
      break;
    }
    case 'antenna': {
      group.add(mesh(GEO.cyl, MAT.steel, 0.02, 0.4, 0.02, 0, 1.2, 0));
      group.add(mesh(GEO.sphere, MAT.red, 0.07, 0.07, 0.07, 0, 1.42, 0));
      group.add(mesh(GEO.box, MAT.steel, 0.12, 0.12, 0.3, -0.5, 0.6, 0.05));
      group.add(mesh(GEO.box, MAT.steel, 0.12, 0.12, 0.3, 0.5, 0.6, 0.05));
      break;
    }
    case 'fuse': {
      group.add(mesh(GEO.cyl, MAT.black, 0.025, 0.25, 0.025, 0, 1.12, 0));
      group.add(mesh(GEO.sphere, MAT.yellow, 0.06, 0.06, 0.06, 0, 1.27, 0));
      group.add(mesh(GEO.box, MAT.red, 0.3, 0.07, 0.3, 0, 0.78, 0.0, false));
      break;
    }
    case 'halo': {
      const h = mesh(GEO.torus, MAT.yellow, 0.3, 0.3, 0.3, 0, 1.3, 0, false); h.rotation.x = Math.PI / 2; group.add(h);
      break;
    }
    default: break;
  }
  return { group, mats };
}

/* ---------------- Estado del juego y eventos dinámicos ---------------- */
const BX = 3.4, BZ = 5.5;
const pigs = [];
const fxs = [];
let state = 'menu';
let paused = false;
let L = levelCfg(S.level);
L.timeLeft = L.time; L.earned = 0; L.paid = false;
let stamina = ST.maxSt;
let time = 0, spawnT = 0, shake = 0, combo = 0, comboT = 0;
let menuLevel = S.level;
let shopTab = 'up';
let selectedNode = null;
let missTab = 'daily';
let prevPanel = 'menu';

/* Eventos dinámicos de "ida y vuelta" en cada nivel */
const LEVEL_EVENTS = [
  { id: 'goldRush', label: '✨ ¡FIEBRE DORADA! Chanchitos valiosos', cls: 'gold', dur: 7 },
  { id: 'stampede', label: '💨 ¡ESTAMPIDA! Chanchitos acelerados', cls: 'rush', dur: 7 },
  { id: 'hyperStam', label: '⚡ ¡HORA FELIZ! Estamina al máximo', cls: 'hyper', dur: 6.5 },
  { id: 'taxCollector', label: '🎩 ¡COBRADOR VIP! Rompelo por bono x3', cls: 'gold', dur: 8 },
];
let activeEvent = null;
let nextEventT = 11;

function setEventBanner(ev) {
  const el = $('#eventBanner');
  if (!ev) {
    el.className = '';
    el.textContent = '';
    return;
  }
  el.textContent = ev.label;
  el.className = `show ${ev.cls}`;
}

function triggerDynamicEvent() {
  if (state !== 'play' || L.isBoss) return;
  const ev = LEVEL_EVENTS[Math.floor(Math.random() * LEVEL_EVENTS.length)];
  activeEvent = { ...ev, left: ev.dur };
  setEventBanner(activeEvent);
  sfx.event();

  if (ev.id === 'goldRush') {
    const goldType = TYPES.find((t) => t.id === 'dorado') || TYPES[0];
    for (let i = 0; i < 3; i++) spawnPig(false, goldType);
  } else if (ev.id === 'stampede') {
    for (let i = 0; i < 4; i++) spawnPig(false, TYPES.find((t) => t.id === 'naranja') || TYPES[0]);
  } else if (ev.id === 'hyperStam') {
    stamina = ST.maxSt;
  } else if (ev.id === 'taxCollector') {
    const vip = spawnPig(false, {
      id: 'vip', color: 0xffd24a, hp: 5, value: Math.round(35 + L.n * 12),
      speed: 1.75, scale: 1.35, minLevel: 1, w: 0, acc: 'tophat', metal: true, special: 'vip',
    });
    popText(vip.pos, '🎩 ¡VIP!');
  }
}

function spawnPig(initial = false, typeOverride = null, at = null) {
  const t = typeOverride || pickType(L.n);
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
    isBoss: false, phase: 0, screamT: 7,
    frozenT: 0,
  };
  if (at) p.pos.set(clamp(at.x, -BX, BX), 4, clamp(at.z, -BZ, BZ));
  else p.pos.set(rand(-BX + 0.5, BX - 0.5), initial ? 0 : 5, rand(-BZ + 0.5, BZ - 0.5));
  group.rotation.y = p.angle;
  scene.add(group);
  pigs.push(p);
  return p;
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
function spawnBoss() {
  const b = L.boss;
  const p = spawnPig(false, { id: b.id, color: b.color, metal: b.metal, acc: b.acc, hp: L.bossHp, value: 100, speed: 0.8, scale: b.scale, minLevel: 1, w: 0 }, new THREE.Vector3(0, 0, 0));
  p.isBoss = true; p.name = b.name; p.screamT = 8;
  p.pos.set(0, 6, -1);
  return p;
}
function spawnMinions(from, k = 3) {
  for (let i = 0; i < k; i++) {
    if (pigs.length >= 12) break;
    const a = rand(0, Math.PI * 2);
    spawnPig(false, TYPES[0], new THREE.Vector3(from.pos.x + Math.cos(a) * 1.8, 0, from.pos.z + Math.sin(a) * 1.8));
  }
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
function spawnShards(p, n = 12) {
  const mat = new THREE.MeshStandardMaterial({ color: p.t.color, roughness: 0.5, metalness: p.t.metal ? 0.6 : 0 });
  const parts = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(shardGeo, mat);
    const s = rand(0.6, 1.5) * p.sc;
    m.scale.set(s, s, s);
    m.position.copy(p.pos); m.position.y += 0.5 * p.sc;
    scene.add(m);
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
function spawnCoins(pos, n) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(coinGeo, MAT.gold);
    m.position.copy(pos); m.position.y += 0.6; scene.add(m);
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
function spawnRing(x, z, r, color = 0xffe9b0) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.04, z); scene.add(m);
  let a = 0;
  fxs.push({
    update(dt) { a += dt; const k = a / 0.4; m.scale.setScalar(1 + k * r * 2.2); m.material.opacity = 0.8 * (1 - k); return k < 1; },
    dispose() { scene.remove(m); m.geometry.dispose(); m.material.dispose(); },
  });
}
function spawnBolt(from, to) {
  const pts = [new THREE.Vector3(from.x, 0.7, from.z), new THREE.Vector3((from.x + to.x) / 2 + rand(-0.4, 0.4), 1.3, (from.z + to.z) / 2 + rand(-0.4, 0.4)), new THREE.Vector3(to.x, 0.7, to.z)];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: 0xb794f4, transparent: true, opacity: 1 });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  let age = 0;
  fxs.push({
    update(dt) { age += dt; mat.opacity = 1 - age / 0.25; return age < 0.25; },
    dispose() { scene.remove(line); geo.dispose(); mat.dispose(); },
  });
}

/* ---------------- Modelos 3D detallados por martillo ---------------- */
function hammerModel() {
  const g = new THREE.Group();
  const mats = [];
  const reg = (m) => { mats.push(m); return m; };

  switch (S.hammer) {
    case 'juguete': {
      // Martillo de juguete de la imagen: mango violeta esculpido, cuello amarillo acanalado y fuelles azules corrugados
      const purple = reg(new THREE.MeshStandardMaterial({ color: 0x7b64d8, roughness: 0.38 }));
      const yellow = reg(new THREE.MeshStandardMaterial({ color: 0xffdf1a, roughness: 0.3 }));
      const blue = reg(new THREE.MeshStandardMaterial({ color: 0x1b9ce5, roughness: 0.32 }));
      const lightBlue = reg(new THREE.MeshStandardMaterial({ color: 0x56bcf5, roughness: 0.35 }));

      // Pomo inferior y mango violeta ergonómico
      g.add(mesh(GEO.sphere, purple, 0.16, 0.15, 0.16, 0, 2.75, 0));
      g.add(mesh(GEO.cyl, purple, 0.12, 1.5, 0.11, 0, 1.95, 0));
      g.add(mesh(GEO.sphere, purple, 0.15, 0.22, 0.13, 0, 1.32, 0));
      // Cuello amarillo con nervaduras
      g.add(mesh(GEO.box, yellow, 0.28, 0.42, 0.22, 0, 0.98, 0));
      for (const rx of [-0.08, 0, 0.08]) {
        g.add(mesh(GEO.box, purple, 0.025, 0.3, 0.24, rx, 0.98, 0, false));
      }
      // Tambor central amarillo + cúpula superior
      const drum = mesh(GEO.cyl, yellow, 0.34, 0.56, 0.34, 0, 0.42, 0);
      drum.rotation.z = Math.PI / 2;
      g.add(drum);
      g.add(mesh(GEO.sphere, yellow, 0.2, 0.18, 0.2, 0, 0.74, 0));

      // Fuelles azules corrugados a ambos lados
      for (const side of [-1, 1]) {
        const collar = mesh(GEO.cyl, lightBlue, 0.39, 0.07, 0.39, side * 0.31, 0.42, 0);
        collar.rotation.z = Math.PI / 2;
        g.add(collar);
        for (let r = 0; r < 5; r++) {
          const rad = 0.37 - r * 0.014;
          const ring = mesh(GEO.cyl, r % 2 === 0 ? blue : lightBlue, rad, 0.085, rad, side * (0.38 + r * 0.085), 0.42, 0);
          ring.rotation.z = Math.PI / 2;
          g.add(ring);
        }
      }
      break;
    }

    case 'mazo': {
      // Mazo de carpintero / obra con refuerzos metálicos
      const wood = reg(new THREE.MeshStandardMaterial({ color: 0x7a4922, roughness: 0.75 }));
      const headWood = reg(new THREE.MeshStandardMaterial({ color: 0xa66b38, roughness: 0.65 }));
      const iron = reg(new THREE.MeshStandardMaterial({ color: 0x454a52, roughness: 0.4, metalness: 0.75 }));
      g.add(mesh(GEO.cyl, wood, 0.09, 2.7, 0.09, 0, 1.65, 0));
      g.add(mesh(GEO.box, headWood, 1.35, 0.68, 0.62, 0, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.14, 0.72, 0.66, 0.62, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.14, 0.72, 0.66, -0.62, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.24, 0.72, 0.66, 0, 0.36, 0, false));
      break;
    }

    case 'hielo': {
      // Martillo criogénico con cristales y púas de hielo
      const shaft = reg(new THREE.MeshStandardMaterial({ color: 0x4b779e, roughness: 0.35, metalness: 0.5 }));
      const ice = reg(new THREE.MeshStandardMaterial({ color: 0x7be0ff, roughness: 0.18, metalness: 0.2, emissive: 0x104060 }));
      const frost = reg(new THREE.MeshStandardMaterial({ color: 0xe8fbff, roughness: 0.2, emissive: 0x225577 }));
      g.add(mesh(GEO.cyl, shaft, 0.075, 2.6, 0.075, 0, 1.6, 0));
      g.add(mesh(GEO.box, ice, 1.05, 0.56, 0.54, 0, 0.32, 0));
      for (const sx of [-1, 1]) {
        const spike = mesh(GEO.cone, frost, 0.26, 0.34, 0.26, sx * 0.66, 0.32, 0);
        spike.rotation.z = -sx * Math.PI / 2;
        g.add(spike);
      }
      g.add(mesh(GEO.cone, frost, 0.14, 0.28, 0.14, 0, 0.72, 0));
      break;
    }

    case 'dorado': {
      // Lingote Real dorado con corona y rubíes incrustados
      const gold = reg(new THREE.MeshStandardMaterial({ color: 0xffc82e, roughness: 0.22, metalness: 0.85, emissive: 0x3b2400 }));
      const velvet = reg(new THREE.MeshStandardMaterial({ color: 0x9b1b30, roughness: 0.5 }));
      const ruby = reg(new THREE.MeshStandardMaterial({ color: 0xff2a55, roughness: 0.15, emissive: 0x550011 }));
      g.add(mesh(GEO.cyl, velvet, 0.085, 2.6, 0.085, 0, 1.6, 0));
      g.add(mesh(GEO.sphere, gold, 0.14, 0.14, 0.14, 0, 2.88, 0));
      const head = mesh(GEO.cyl, gold, 0.34, 1.15, 0.34, 0, 0.35, 0);
      head.rotation.z = Math.PI / 2;
      g.add(head);
      for (const sx of [-0.58, 0.58]) {
        const cap = mesh(GEO.cyl, gold, 0.38, 0.1, 0.38, sx, 0.35, 0);
        cap.rotation.z = Math.PI / 2;
        g.add(cap);
      }
      g.add(mesh(GEO.sphere, ruby, 0.11, 0.11, 0.11, 0, 0.35, 0.34, false));
      g.add(mesh(GEO.sphere, ruby, 0.11, 0.11, 0.11, 0, 0.35, -0.34, false));
      break;
    }

    case 'rayo': {
      // Maza del Trueno con núcleo energético y anillos orbitales
      const darkMetal = reg(new THREE.MeshStandardMaterial({ color: 0x2c2447, roughness: 0.3, metalness: 0.8 }));
      const arcane = reg(new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.2, emissive: 0x3b178a }));
      const spark = reg(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, emissive: 0x0ea5e9 }));
      g.add(mesh(GEO.cyl, darkMetal, 0.08, 2.7, 0.08, 0, 1.65, 0));
      g.add(mesh(GEO.box, darkMetal, 1.15, 0.62, 0.58, 0, 0.34, 0));
      g.add(mesh(GEO.sphere, arcane, 0.34, 0.34, 0.34, 0, 0.34, 0));
      const ring1 = mesh(GEO.torus, spark, 0.44, 0.44, 0.44, 0, 0.34, 0, false);
      ring1.rotation.y = Math.PI / 2;
      g.add(ring1);
      break;
    }

    default: {
      // Martillo clásico
      const wood = reg(new THREE.MeshStandardMaterial({ color: 0xc98a3d, roughness: 0.7 }));
      const steel = reg(new THREE.MeshStandardMaterial({ color: 0x6b6f77, roughness: 0.35, metalness: 0.6 }));
      const light = reg(new THREE.MeshStandardMaterial({ color: 0xd8dbe0, roughness: 0.3, metalness: 0.6 }));
      g.add(mesh(GEO.cyl, wood, 0.08, 2.6, 0.08, 0, 1.6, 0));
      g.add(mesh(GEO.box, steel, 1.0, 0.55, 0.5, 0, 0.295, 0));
      g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, 0.5, 0.295, 0, false));
      g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, -0.5, 0.295, 0, false));
      break;
    }
  }
  return { g, mats };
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
    dispose() { scene.remove(g); mats.forEach((m) => m.dispose()); },
  });
}

const _v = new THREE.Vector3();
function damagePig(p, dmg, from, isCrit = false) {
  p.hp -= dmg; p.hitT = 1; p.squash = p.isBoss ? 0.3 : 1;
  _v.set(p.pos.x - from.x, 0, p.pos.z - from.z);
  if (_v.lengthSq() < 0.001) _v.set(rand(-1, 1), 0, rand(-1, 1));
  _v.normalize();

  // Efectos especiales por martillo
  if (ST.bonus.bounce && !p.isBoss) {
    p.air = true;
    p.vy = rand(6.5, 9.5);
    if (Math.random() < 0.35) {
      const tip = Math.max(1, Math.round(2 * L.valueMult));
      L.earned += tip;
      track('earned', tip);
      popText(p.pos, `🎈 +$${tip}`);
    }
  }
  if (ST.bonus.freeze) {
    p.frozenT = 2.2;
  }

  if (p.hp <= 0.0001) {
    breakPig(p, isCrit);
  } else {
    p.kb.copy(_v).multiplyScalar(p.isBoss ? 1.5 : 5);
    if (isCrit) popText(p.pos, '💥 ¡CRÍTICO!');
  }
}

function doHit(pt) {
  let hits = 0;
  const hitList = [];
  const isCrit = Math.random() < ST.critChance;
  const dmg = ST.power * (isCrit ? 2 : 1);

  for (const p of pigs.slice()) {
    if (p.pos.y > 1.2 && !p.isBoss) continue;
    const d = Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z);
    if (d <= ST.radius + 0.6 * p.sc * 0.6) {
      hits++;
      hitList.push(p);
      damagePig(p, dmg, pt, isCrit);
    }
  }

  const ringColor = S.hammer === 'juguete' ? 0x38bdf8
    : S.hammer === 'hielo' ? 0xa5f3fc
    : S.hammer === 'rayo' ? 0xc084fc
    : S.hammer === 'dorado' ? 0xffd24a
    : 0xffe9b0;
  spawnRing(pt.x, pt.z, ST.radius, ringColor);

  // Habilidad de cadena del Martillo del Trueno
  if (hits > 0 && ST.bonus.chain) {
    const others = pigs.filter((p) => !hitList.includes(p));
    if (others.length) {
      const extra = others[Math.floor(Math.random() * others.length)];
      spawnBolt(pt, extra.pos);
      damagePig(extra, ST.power * 0.75, pt, false);
    }
  }

  // Nodo Keystone: Réplica Sísmica
  if (hits > 0 && Math.random() < ST.shockChance) {
    spawnRing(pt.x, pt.z, ST.radius * 2.1, 0xff922b);
    for (const o of pigs) {
      if (!hitList.includes(o)) {
        const d = Math.hypot(o.pos.x - pt.x, o.pos.z - pt.z);
        if (d < ST.radius * 2.5) {
          _v.set(o.pos.x - pt.x, 0, o.pos.z - pt.z).normalize();
          o.kb.copy(_v).multiplyScalar(o.isBoss ? 1 : 6);
        }
      }
    }
  }

  sfx.impact(hits > 0);
  if (hits) { shake = Math.max(shake, isCrit ? 0.28 : 0.18); vibrate(18); }
  else { shake = Math.max(shake, 0.06); }
}

function breakPig(p, isCrit = false) {
  combo += 1; comboT = ST.comboDur;
  track('maxCombo', combo, true);
  const comboMult = 1 + Math.min(combo - 1, 6) * ST.comboStep;
  const vipMult = p.t.special === 'vip' ? 2.5 : 1;
  const critMult = isCrit ? 1.5 : 1;
  const earn = Math.max(1, Math.round(p.t.value * L.valueMult * ST.coinMult * comboMult * vipMult * critMult));
  L.earned += earn;
  track('broken', 1); track('earned', earn);
  if (isGold(p.t) || p.isBoss || p.t.special === 'vip') track('golds', 1);
  popText(p.pos, (isCrit ? '💥 ' : '+$') + (isCrit ? `$${earn}` : earn));
  const pos = p.pos.clone();
  spawnShards(p, p.isBoss ? 30 : 12);
  spawnCoins(p.pos, p.isBoss ? 16 : Math.min(7, 2 + Math.floor(p.t.value / 20)));
  sfx.break(); setTimeout(sfx.coin, 120);
  shake = Math.max(shake, p.isBoss ? 0.8 : 0.35); vibrate(p.isBoss ? 120 : 35);
  removePig(p);

  if (p.t.special === 'energy') {
    stamina = Math.min(ST.maxSt, stamina + 45); sfx.power();
    popText(pos, '⚡ ENERGÍA'); spawnRing(pos.x, pos.z, 2, 0x7bff9a);
  }
  if (p.t.special === 'bomb') {
    sfx.boom(); spawnRing(pos.x, pos.z, 3, 0xff6a3d); shake = Math.max(shake, 0.6);
    for (const o of pigs.slice()) {
      if (Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z) < 2.6) damagePig(o, o.isBoss ? 4 : 2, pos);
    }
  }
  if (p.isBoss) { bossDown(); return; }
  if (!L.isBoss && !L.paid && L.earned >= L.bill && state === 'play') {
    L.paid = true; state = 'ending'; sfx.paid();
    const st = $('#paidStamp'); st.classList.remove('show'); void st.offsetWidth; st.classList.add('show');
    setTimeout(() => endLevel(true), 1500);
  }
}
function bossDown() {
  state = 'ending';
  for (const o of pigs.slice()) { spawnShards(o, 8); removePig(o); }
  toast('👑 ¡Jefe derrotado!', 1400);
  setTimeout(() => endLevel(true), 1300);
}
function bossScream(p) {
  stamina = Math.max(0, stamina - 15);
  spawnRing(p.pos.x, p.pos.z, 4, 0xff3b3b);
  shake = Math.max(shake, 0.5); sfx.scream(); vibrate(60);
  toast(`¡${p.name} ruge! -15 de estamina`, 1300);
}

/* ---------------- Interfaz de Maestría (Skill Tree) ---------------- */
let toastTimer = null;
function toast(msg, ms = 2000) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
const PANELS = ['menu', 'shop', 'result', 'pause', 'missions'];
function showPanel(id) {
  PANELS.forEach((p) => $('#' + p).classList.toggle('hidden', p !== id));
  $('#hud').classList.toggle('hidden', !(state === 'play'));
}
function totalStars() { return Object.values(S.stars).reduce((a, b) => a + b, 0); }
function refreshMenu() {
  menuLevel = clamp(menuLevel, 1, S.level);
  const cfg = levelCfg(menuLevel);
  $('#menuInfo').textContent = `💰 ${S.coins}  ·  ⭐ ${totalStars()}`;
  $('#lvLabel').textContent = `Nivel ${menuLevel}`;
  $('#lvSub').textContent = cfg.isBoss ? `👑 Jefe: ${cfg.boss.name}` : `Escenario: ${STAGES[stageIndex(menuLevel)].name}`;
  $('#btnPlay').textContent = `Jugar nivel ${menuLevel}`;
  $('#btnMute').textContent = S.muted ? '🔇 Sonido: no' : '🔊 Sonido: sí';
  const c = claimables();
  $('#btnMissions').textContent = c ? `📜 Misiones y logros  🔴 ${c}` : '📜 Misiones y logros';
  applyStage(menuLevel);
}

function isNodeUnlocked(node, list) {
  if (node.root) return true;
  if (shopTab === 'up') return (S.up[node.req] || 0) > 0;
  return S.hammers.includes(node.req);
}

function renderMasteryTree() {
  $('#shopCoins').textContent = '$' + S.coins;
  $('#tabUp').classList.toggle('on', shopTab === 'up');
  $('#tabHam').classList.toggle('on', shopTab === 'ham');

  const list = shopTab === 'up' ? TREE_UP : TREE_HAM;
  const svg = $('#treeLines');
  const box = $('#treeNodes');
  svg.innerHTML = '';
  box.innerHTML = '';

  const map = {};
  list.forEach((n) => { map[n.id] = n; });

  // Dibujar líneas conectando nodos
  list.forEach((n) => {
    if (!n.req || !map[n.req]) return;
    const parent = map[n.req];
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', parent.x);
    line.setAttribute('y1', parent.y);
    line.setAttribute('x2', n.x);
    line.setAttribute('y2', n.y);
    const active = shopTab === 'up' ? (S.up[parent.id] || 0) > 0 : S.hammers.includes(parent.id);
    line.setAttribute('class', active ? 'tree-line active' : 'tree-line');
    svg.appendChild(line);
  });

  // Dibujar nodos
  list.forEach((n) => {
    const unlocked = isNodeUnlocked(n, list);
    const btn = document.createElement('button');
    let cls = 'tnode';
    if (n.keystone) cls += ' keystone';
    if (!unlocked) cls += ' locked';

    let icon = '🔨';
    let badge = '';
    if (shopTab === 'up') {
      const u = UPG[n.id];
      const lv = S.up[n.id] || 0;
      icon = u.icon;
      badge = `${lv}/${u.max}`;
      if (lv > 0) cls += ' owned';
      else if (unlocked) cls += ' avail';
    } else {
      const h = HAMMERS[n.id];
      const owned = S.hammers.includes(n.id);
      const eq = S.hammer === n.id;
      icon = h.icon;
      badge = eq ? 'ON' : owned ? '✔' : `$${h.cost}`;
      if (eq) cls += ' equipped';
      else if (owned) cls += ' owned';
      else if (unlocked) cls += ' avail';
    }

    if (selectedNode && selectedNode.tab === shopTab && selectedNode.id === n.id) cls += ' selected';
    btn.className = cls;
    btn.style.left = n.x + 'px';
    btn.style.top = n.y + 'px';
    btn.innerHTML = `<div class="tn-inner"><span class="tn-ic">${icon}</span><span class="tn-lv">${badge}</span></div>`;
    btn.onclick = () => {
      selectedNode = { tab: shopTab, id: n.id, unlocked };
      renderMasteryTree();
      renderNodeInspector();
    };
    box.appendChild(btn);
  });

  renderNodeInspector();
}

function renderNodeInspector() {
  const insp = $('#nodeInspector');
  if (!selectedNode || selectedNode.tab !== shopTab) {
    insp.classList.add('hidden');
    return;
  }
  insp.classList.remove('hidden');
  const { id, unlocked } = selectedNode;
  const actBtn = $('#niAction');

  if (shopTab === 'up') {
    const u = UPG[id];
    const lv = S.up[id] || 0;
    const maxed = lv >= u.max;
    const cost = upCost(id);
    $('#niIcon').textContent = u.icon;
    $('#niTitle').textContent = `${u.name} (Nv. ${lv}/${u.max})`;
    $('#niSub').textContent = u.desc;
    $('#niStat').textContent = maxed ? `Actual: ${u.val(lv)} (MÁX)` : `${u.val(lv)} → ${u.val(lv + 1)}`;

    if (!unlocked) {
      actBtn.textContent = '🔒 Bloqueado';
      actBtn.disabled = true;
    } else if (maxed) {
      actBtn.textContent = 'Completado';
      actBtn.disabled = true;
    } else {
      actBtn.textContent = `Mejorar · $${cost}`;
      actBtn.disabled = S.coins < cost;
    }
    actBtn.onclick = () => {
      if (!unlocked || maxed || S.coins < cost) return;
      S.coins -= cost;
      S.spentCoins = (S.spentCoins || 0) + cost;
      S.up[id] = lv + 1;
      ST = getStats();
      save();
      sfx.coin();
      renderMasteryTree();
    };
  } else {
    const h = HAMMERS[id];
    const owned = S.hammers.includes(id);
    const eq = S.hammer === id;
    $('#niIcon').textContent = h.icon;
    $('#niTitle').textContent = h.name;
    $('#niSub').textContent = h.desc;
    $('#niStat').textContent = eq ? 'Equipado actualmente' : owned ? 'Desbloqueado' : `Costo: $${h.cost}`;

    if (!unlocked && !owned) {
      actBtn.textContent = '🔒 Bloqueado';
      actBtn.disabled = true;
    } else if (eq) {
      actBtn.textContent = 'Equipado';
      actBtn.disabled = true;
    } else if (owned) {
      actBtn.textContent = 'Equipar';
      actBtn.disabled = false;
    } else {
      actBtn.textContent = `Forjar · $${h.cost}`;
      actBtn.disabled = S.coins < h.cost;
    }
    actBtn.onclick = () => {
      if (!owned) {
        if (!unlocked || S.coins < h.cost) return;
        S.coins -= h.cost;
        S.spentCoins = (S.spentCoins || 0) + h.cost;
        S.hammers.push(id);
      }
      S.hammer = id;
      ST = getStats();
      save();
      audio();
      sfx.impact(true); // Muestra el sonido único del martillo al equiparlo
      renderMasteryTree();
    };
  }
}

function resetMasteryTree() {
  let refund = 0;
  for (const k of Object.keys(UPG)) {
    const lv = S.up[k] || 0;
    for (let i = 0; i < lv; i++) refund += Math.round(UPG[k].base * Math.pow(UPG[k].grow, i));
    S.up[k] = 0;
  }
  for (const id of S.hammers) {
    if (id !== 'basico' && HAMMERS[id]) refund += HAMMERS[id].cost;
  }
  S.hammers = ['basico'];
  S.hammer = 'basico';
  S.spentCoins = 0;
  if (refund <= 0) {
    toast('No hay puntos invertidos para reiniciar', 1800);
    return;
  }
  S.coins += refund;
  ST = getStats();
  save();
  sfx.coin();
  toast(`♻️ Maestría reiniciada: +$${refund} devueltos`, 2500);
  renderMasteryTree();
}

function renderMissions() {
  ensureDaily();
  $('#tabDaily').classList.toggle('on', missTab === 'daily');
  $('#tabAch').classList.toggle('on', missTab === 'ach');
  const list = $('#missList'); list.innerHTML = '';
  if (missTab === 'daily') {
    $('#streakInfo').textContent = `🔥 Racha de ingreso: ${S.streak} día${S.streak === 1 ? '' : 's'} · Nuevas misiones cada día`;
    S.daily.list.forEach((d) => {
      const m = MISSIONS.find((x) => x.id === d.id);
      const done = d.prog >= d.target;
      list.appendChild(makeRow('📜', m.text(d.target), `${Math.min(d.prog, d.target)}/${d.target} · 💰 ${d.reward}`, d.prog / d.target,
        d.claimed ? '✔' : 'Reclamar', d.claimed || !done, () => { d.claimed = true; S.coins += d.reward; save(); sfx.coin(); renderMissions(); }));
    });
  } else {
    $('#streakInfo').textContent = 'Logros permanentes';
    ACH.forEach((a) => {
      const v = statVal(a.key), done = v >= a.target, cl = !!S.claimedAch[a.id];
      list.appendChild(makeRow('🏆', a.text, `${Math.min(v, a.target)}/${a.target} · 💰 ${a.reward}`, v / a.target,
        cl ? '✔' : 'Reclamar', cl || !done, () => { S.claimedAch[a.id] = true; S.coins += a.reward; save(); sfx.coin(); renderMissions(); }));
    });
  }
}

function makeRow(icon, title, sub, pct, btnText, btnDisabled, onClick) {
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = `<div class="ic">${icon}</div><div class="info"><div class="nm"></div>${pct !== null ? '<div class="bar"><i></i></div>' : ''}<div class="vl"></div></div>`;
  row.querySelector('.nm').textContent = title;
  row.querySelector('.vl').textContent = sub;
  if (pct !== null) row.querySelector('.bar i').style.width = Math.min(100, pct * 100) + '%';
  const b = document.createElement('button'); b.className = 'buy'; b.textContent = btnText; b.disabled = btnDisabled; b.onclick = onClick;
  row.appendChild(b);
  return row;
}

let hudCache = {};
const domCache = {};
const dom = (id) => domCache[id] || (domCache[id] = document.getElementById(id));
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; dom(id).textContent = v; } }
function setStyle(id, prop, v) { const k = id + prop; if (hudCache[k] !== v) { hudCache[k] = v; dom(id).style[prop] = v; } }
function updateHud() {
  const tl = Math.ceil(L.timeLeft);
  setTxt('hTime', `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`);
  dom('hTime').classList.toggle('low', L.timeLeft <= 10 && state === 'play');
  setTxt('hLevel', (L.isBoss ? '👑 ' : '') + 'Nivel ' + L.n);
  setTxt('hCoins', '💰 ' + S.coins);
  const fill = dom('billFill');
  if (L.isBoss) {
    const b = pigs.find((p) => p.isBoss);
    const frac = b ? clamp(b.hp / b.maxHp, 0, 1) : 0;
    setStyle('billFill', 'width', Math.round(frac * 100) + '%'); fill.classList.add('boss'); fill.classList.remove('done');
    setTxt('billTxt', `${L.boss.name}  ${Math.ceil(frac * 100)}%`);
  } else {
    fill.classList.remove('boss');
    setTxt('billTxt', `Cuenta $${L.earned} / $${L.bill}`);
    setStyle('billFill', 'width', Math.round(Math.min(100, (L.earned / L.bill) * 100)) + '%'); fill.classList.toggle('done', L.paid);
  }
  const sfr = stamina / ST.maxSt;
  setStyle('stamFill', 'width', Math.round(sfr * 100) + '%');
  setStyle('stamFill', 'background', sfr > 0.5 ? '' : sfr > 0.25 ? 'linear-gradient(#ffe066,#e0a800)' : 'linear-gradient(#ff8080,#d12f2f)');
  setTxt('stamTxt', `Estamina ${Math.floor(stamina)}/${ST.maxSt}`);
  setTxt('combo', combo >= 2 ? `COMBO x${combo}` : '');
}

/* ---------------- Flujo de niveles ---------------- */
function startLevel(n) {
  clearAll();
  L = levelCfg(n); L.timeLeft = L.time; L.earned = 0; L.paid = false;
  ST = getStats(); stamina = ST.maxSt; combo = 0; comboT = 0; spawnT = 0; paused = false;
  activeEvent = null; nextEventT = rand(9, 13); setEventBanner(null);
  state = 'play'; hudCache = {};
  music.boss = L.isBoss;
  applyStage(n);
  $('#paidStamp').classList.remove('show');
  for (let i = 0; i < Math.min(3, L.maxPigs); i++) spawnPig(true);
  showPanel(null);
  if (L.isBoss) { spawnBoss(); toast(`👑 ¡Jefe: ${L.boss.name}!`, 2600); }
  else if (n === 1) toast('¡Tocá la pantalla para golpear a los chanchitos!', 3500);
  else if (n > 1 && stageIndex(n) !== stageIndex(n - 1)) toast(`Nuevo escenario: ${STAGES[stageIndex(n)].name}`, 2600);
}
function endLevel(bossWin = false) {
  state = 'result';
  activeEvent = null; setEventBanner(null);
  const win = L.isBoss ? bossWin : (bossWin || L.earned >= L.bill);
  let reward, stars = 0;
  if (win) {
    if (L.isBoss) {
      const r = L.timeLeft / L.time;
      stars = r >= 0.5 ? 3 : r >= 0.25 ? 2 : 1;
      reward = Math.round(150 + L.n * 25 + stars * 30);
    } else {
      const r = L.timeLeft / L.time;
      stars = r >= 0.45 ? 3 : r >= 0.2 ? 2 : 1;
      reward = Math.round(25 + L.n * 10 + L.timeLeft * 1.5 + stars * 10);
    }
    S.level = Math.max(S.level, L.n + 1); S.best = Math.max(S.best, L.n);
    S.stars[L.n] = Math.max(S.stars[L.n] | 0, stars);
    track('wins', 1); if (L.isBoss) track('bosses', 1);
    sfx.win();
  } else {
    reward = Math.round(L.earned * 0.4); sfx.lose();
  }
  S.coins += reward; save();
  let extra = '';
  if (win && stageIndex(L.n + 1) !== stageIndex(L.n)) extra = `\nNuevo escenario: ${STAGES[stageIndex(L.n + 1)].name}`;
  $('#resTitle').textContent = win ? (L.isBoss ? '¡Jefe derrotado!' : '¡Cuenta pagada!') : (L.isBoss ? 'El jefe ganó...' : 'No alcanzó...');
  $('#resStars').textContent = win ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '😿';
  $('#resText').textContent = (L.isBoss ? (win ? `Lo derrotaste con ${Math.ceil(L.timeLeft)} s de sobra.` : 'Se acabó el tiempo.') : (win ? `Pagaste la cuenta de $${L.bill} con ${Math.ceil(L.timeLeft)} s de sobra.` : `Juntaste $${L.earned} de $${L.bill}.`)) + extra;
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
  const isHyper = activeEvent && activeEvent.id === 'hyperStam';
  const cost = isHyper ? 0 : ST.cost;
  if (stamina < cost) {
    sfx.tired();
    const s = $('.stam'); s.classList.remove('tired'); void s.offsetWidth; s.classList.add('tired');
    return;
  }
  stamina -= cost;
  track('hits', 1);
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(plane, hitPt)) return;
  hitPt.x = clamp(hitPt.x, -4.3, 4.3); hitPt.z = clamp(hitPt.z, -7, 7);
  swingHammer(hitPt.clone());
}, { passive: false });

function goMenu() { state = 'menu'; paused = false; music.boss = false; activeEvent = null; setEventBanner(null); menuLevel = S.level; clearAll(); L = levelCfg(menuLevel); L.timeLeft = L.time; L.earned = 0; L.paid = false; refreshMenu(); showPanel('menu'); }
$('#btnPlay').onclick = () => { audio(); startLevel(menuLevel); };
$('#lvPrev').onclick = () => { menuLevel = Math.max(1, menuLevel - 1); refreshMenu(); };
$('#lvNext').onclick = () => { menuLevel = Math.min(S.level, menuLevel + 1); refreshMenu(); };
$('#btnShop').onclick = () => { prevPanel = 'menu'; selectedNode = { tab: shopTab, id: shopTab === 'up' ? 'power' : 'basico', unlocked: true }; renderMasteryTree(); showPanel('shop'); };
$('#btnResShop').onclick = () => { prevPanel = 'result'; selectedNode = { tab: shopTab, id: shopTab === 'up' ? 'power' : 'basico', unlocked: true }; renderMasteryTree(); showPanel('shop'); };
$('#btnShopBack').onclick = () => { if (prevPanel === 'result') showPanel('result'); else { refreshMenu(); showPanel('menu'); } };
$('#btnMasteryPlay').onclick = () => { audio(); startLevel(prevPanel === 'result' ? Math.min(L.n + 1, S.level) : menuLevel); };
$('#btnResetTree').onclick = () => resetMasteryTree();
$('#tabUp').onclick = () => { shopTab = 'up'; selectedNode = { tab: 'up', id: 'power', unlocked: true }; renderMasteryTree(); };
$('#tabHam').onclick = () => { shopTab = 'ham'; selectedNode = { tab: 'ham', id: 'basico', unlocked: true }; renderMasteryTree(); };
$('#niClose').onclick = () => { selectedNode = null; $('#nodeInspector').classList.add('hidden'); renderMasteryTree(); };
$('#btnMissions').onclick = () => { renderMissions(); showPanel('missions'); };
$('#btnMissBack').onclick = () => { refreshMenu(); showPanel('menu'); };
$('#tabDaily').onclick = () => { missTab = 'daily'; renderMissions(); };
$('#tabAch').onclick = () => { missTab = 'ach'; renderMissions(); };
$('#btnNext').onclick = () => startLevel(Math.min(L.n + 1, S.level));
$('#btnRetry').onclick = () => startLevel(L.n);
$('#btnResMenu').onclick = () => goMenu();
$('#btnMute').onclick = () => { audio(); S.muted = !S.muted; setMusicMuted(S.muted); save(); refreshMenu(); };
$('#btnPause').onclick = () => { if (state === 'play') { paused = true; $('#pause').classList.remove('hidden'); } };
$('#btnResume').onclick = () => { paused = false; $('#pause').classList.add('hidden'); };
$('#btnQuit').onclick = () => goMenu();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state === 'play' && !paused) { paused = true; $('#pause').classList.remove('hidden'); }
    if (actx && actx.state === 'running') actx.suspend();
  } else if (actx && actx.state === 'suspended') actx.resume();
});

/* ---------------- Bucle principal ---------------- */
function updatePigs(dt) {
  const isStampede = activeEvent && activeEvent.id === 'stampede';
  for (const p of pigs) {
    if (p.frozenT > 0) p.frozenT = Math.max(0, p.frozenT - dt);

    if (p.air) {
      p.vy -= 30 * dt; p.pos.y += p.vy * dt;
      if (p.pos.y <= 0) {
        p.pos.y = 0;
        if (p.vy < -4) { p.vy = -p.vy * 0.3; p.squash = 0.6; } else { p.vy = 0; p.air = false; }
      }
    }
    if (p.isBoss && state === 'play' && !p.air && p.frozenT <= 0) {
      p.screamT -= dt;
      if (p.screamT <= 0) { p.screamT = 9; bossScream(p); }
      const frac = p.hp / p.maxHp;
      const ph = frac < 0.25 ? 3 : frac < 0.5 ? 2 : frac < 0.75 ? 1 : 0;
      if (ph > p.phase) { p.phase = ph; spawnMinions(p, 3); toast(`¡${p.name} llama refuerzos!`, 1400); }
    }
    let moving = false;
    if (p.frozenT <= 0) {
      if (p.wait > 0) p.wait -= dt;
      else {
        const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.2) { p.wait = p.isBoss ? rand(0.1, 0.6) : rand(0.3, 1.4); p.target.set(rand(-BX, BX), 0, rand(-BZ, BZ)); }
        else {
          const rushMult = isStampede && !p.isBoss ? 1.55 : 1;
          const sp = 1.1 * p.t.speed * L.speedMult * rushMult * (1 + p.phase * 0.25);
          p.pos.x += (dx / d) * sp * dt; p.pos.z += (dz / d) * sp * dt;
          const want = Math.atan2(dx, dz);
          let da = want - p.angle; da = Math.atan2(Math.sin(da), Math.cos(da));
          p.angle += da * Math.min(1, dt * 8);
          moving = true;
        }
      }
    }
    if (p.kb.lengthSq() > 0.01) { p.pos.x += p.kb.x * dt; p.pos.z += p.kb.z * dt; p.kb.multiplyScalar(Math.max(0, 1 - dt * 6)); }
    p.pos.x = clamp(p.pos.x, -BX, BX); p.pos.z = clamp(p.pos.z, -BZ, BZ);
    p.ph += dt * 9 * p.t.speed;
    const hop = moving && !p.air ? Math.abs(Math.sin(p.ph)) * 0.1 * p.sc : 0;
    if (!p.air) p.pos.y = hop;
    p.group.rotation.y = p.angle;
    p.squash = Math.max(0, p.squash - dt * 4);
    p.group.scale.set(p.sc * (1 + p.squash * 0.25), p.sc * (1 - p.squash * 0.35), p.sc * (1 + p.squash * 0.25));
    p.hitT = Math.max(0, p.hitT - dt * 5);

    if (p.frozenT > 0) {
      for (const m of p.mats) m.emissive.setRGB(0.15, 0.45, 0.75);
    } else {
      const fl = p.hitT * 0.8 + (p.isBoss && p.phase >= 2 ? 0.12 + Math.sin(time * 8) * 0.08 : 0);
      for (const m of p.mats) m.emissive.setRGB(fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl);
    }
  }
  for (let i = 0; i < pigs.length; i++) for (let j = i + 1; j < pigs.length; j++) {
    const a = pigs[i], b = pigs[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz), min = (a.sc + b.sc) * 0.55;
    if (d > 0.001 && d < min) {
      const push = (min - d) * 0.5;
      const wa = a.isBoss ? 0.15 : 1, wb = b.isBoss ? 0.15 : 1;
      a.pos.x -= (dx / d) * push * wa; a.pos.z -= (dz / d) * push * wa;
      b.pos.x += (dx / d) * push * wb; b.pos.z += (dz / d) * push * wb;
    }
  }
}
function update(dt) {
  time += dt;
  if (!paused) {
    if (state === 'play') {
      L.timeLeft -= dt;
      const regenMult = activeEvent && activeEvent.id === 'hyperStam' ? 3 : 1;
      stamina = Math.min(ST.maxSt, stamina + ST.regen * regenMult * dt);
      if (combo > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }

      // Ciclo de eventos dinámicos durante la partida
      if (activeEvent) {
        activeEvent.left -= dt;
        if (activeEvent.left <= 0) {
          activeEvent = null;
          setEventBanner(null);
          nextEventT = rand(11, 16);
        }
      } else if (!L.isBoss && L.timeLeft > 8) {
        nextEventT -= dt;
        if (nextEventT <= 0) triggerDynamicEvent();
      }

      if (L.timeLeft <= 0) { L.timeLeft = 0; endLevel(false); }
    }
    if (state === 'play' || state === 'menu') {
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = L.isBoss ? 2.5 : (activeEvent && activeEvent.id === 'stampede' ? 0.55 : L.spawnInt);
        const normal = pigs.filter((p) => !p.isBoss).length;
        if (normal < L.maxPigs) spawnPig(false);
      }
    }
    updatePigs(dt);
    for (let i = fxs.length - 1; i >= 0; i--) {
      if (!fxs[i].update(dt)) { if (fxs[i].dispose) fxs[i].dispose(); fxs.splice(i, 1); }
    }
  }
  shake = Math.max(0, shake - dt * 1.2);
  camera.position.set(camBase.x + rand(-1, 1) * shake, camBase.y + rand(-1, 1) * shake * 0.6, camBase.z + rand(-1, 1) * shake);
  camera.lookAt(0, 0, 0.3);
  if (state === 'play' || state === 'ending') updateHud();
}
let last = performance.now();
let fpsAcc = 0, fpsFrames = 0, quality = 2;
function adaptQuality(dt) {
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc < 2) return;
  const fps = fpsFrames / fpsAcc;
  fpsAcc = 0; fpsFrames = 0;
  if (fps < 42 && quality > 0 && !paused) {
    quality--;
    if (quality === 1) { pixelCap = 1; renderer.setPixelRatio(1); renderer.setSize(window.innerWidth, window.innerHeight, false); }
    else { renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  }
}
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  adaptQuality(dt);
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

/* ---------------- Inicio ---------------- */
function dailyLogin() {
  const today = dateStr();
  if (S.lastLogin === today) return;
  const yest = dateStr(new Date(Date.now() - 864e5));
  S.streak = S.lastLogin === yest ? S.streak + 1 : 1;
  S.lastLogin = today;
  const bonus = 20 * Math.min(S.streak, 7);
  S.coins += bonus; save();
  setTimeout(() => toast(`🎁 Bonus diario (día ${S.streak}): +💰 ${bonus}`, 3200), 600);
}
resize();
ensureDaily();
dailyLogin();
refreshMenu();
showPanel('menu');
for (let i = 0; i < 5; i++) spawnPig(true);
requestAnimationFrame(loop);import * as THREE from 'three';

/* =========================================================
   A ROMPER CHANCHITOS  -  juego 3D para móviles (original)
   v3: Maestría (árbol de habilidades), martillos con skins y
       sonidos únicos, y eventos dinámicos de ida y vuelta
   ========================================================= */

const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dateStr = (d = new Date()) => d.toLocaleDateString('en-CA');

/* ---------------- Guardado ---------------- */
const SAVE_KEY = 'chanchitos_save_v1';
const defaultSave = {
  level: 1, coins: 0, best: 0, muted: false,
  up: { stamina: 0, regen: 0, power: 0, size: 0, value: 0, crit: 0, shock: 0, comboKeep: 0 },
  hammers: ['basico'], hammer: 'basico',
  spentCoins: 0,
  stars: {},
  stats: { broken: 0, earned: 0, wins: 0, bosses: 0, maxCombo: 0, hits: 0, golds: 0 },
  daily: null, claimedAch: {}, lastLogin: '', streak: 0,
};
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s) {
      return {
        ...defaultSave, ...s,
        up: { ...defaultSave.up, ...(s.up || {}) },
        stats: { ...defaultSave.stats, ...(s.stats || {}) },
        hammers: Array.isArray(s.hammers) && s.hammers.length ? s.hammers : ['basico'],
        stars: s.stars || {}, claimedAch: s.claimedAch || {},
      };
    }
  } catch (e) { /* ignore */ }
  return JSON.parse(JSON.stringify(defaultSave));
}
let S = loadSave();
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }

/* ---------------- Maestría: Mejoras y Martillos ---------------- */
const UPG = {
  power:     { icon: '🔨', name: 'Fuerza Bruta', desc: 'Cada golpe hace más daño', base: 45, grow: 1.55, max: 12, val: (l) => `${(1 + 0.5 * l).toFixed(1)}` },
  stamina:   { icon: '💪', name: 'Resistencia', desc: 'Aumenta la estamina máxima', base: 30, grow: 1.45, max: 20, val: (l) => `${100 + 15 * l}` },
  regen:     { icon: '🔋', name: 'Aliento Rápido', desc: 'La estamina vuelve más rápido', base: 35, grow: 1.45, max: 20, val: (l) => `${(7 + 1.5 * l).toFixed(1)}/s` },
  size:      { icon: '⭕', name: 'Onda Expansiva', desc: 'Golpea un área más amplia', base: 50, grow: 1.5, max: 12, val: (l) => `${(0.85 + 0.08 * l).toFixed(2)}m` },
  value:     { icon: '💰', name: 'Imán de Monedas', desc: 'Cada chanchito da más dinero', base: 45, grow: 1.5, max: 20, val: (l) => `+${20 * l}%` },
  crit:      { icon: '💥', name: 'Golpe Crítico', desc: 'Probabilidad de daño x2 y monedas extra', base: 90, grow: 1.65, max: 8, val: (l) => `${5 * l}%` },
  shock:     { icon: '🌊', name: 'Réplica Sísmica', desc: 'Aturde y empuja chanchitos fuera del área', base: 110, grow: 1.7, max: 6, val: (l) => `${15 * l}%` },
  comboKeep: { icon: '🔥', name: 'Frenesí de Combo', desc: 'El combo dura más y multiplica más rápido', base: 80, grow: 1.6, max: 8, val: (l) => `${(2 + 0.35 * l).toFixed(1)}s` },
};
const upCost = (k) => Math.round(UPG[k].base * Math.pow(UPG[k].grow, S.up[k] || 0));

const HAMMERS = {
  basico: {
    icon: '🔨', name: 'Martillo Clásico', cost: 0,
    desc: 'Acero templado y mango de roble. Sonido seco tradicional.',
    bonus: {},
  },
  juguete: {
    icon: '🎈', name: 'Martillo Chillón', cost: 350,
    desc: 'Fuelle azul y mango violeta. ¡Chilla al golpear, lanza chanchitos por el aire y saca +15% monedas extra!',
    bonus: { coin: 0.15, bounce: true },
  },
  mazo: {
    icon: '🪓', name: 'Mazo de Obra', cost: 750,
    desc: 'Cabeza ancha con refuerzos de hierro. Golpe grave y +0.16m de área.',
    bonus: { radius: 0.16 },
  },
  hielo: {
    icon: '❄️', name: 'Martillo Criogénico', cost: 1300,
    desc: 'Cristal glaciar. Gasta 2 menos de estamina y congela chanchitos cercanos.',
    bonus: { cost: -2, freeze: true },
  },
  dorado: {
    icon: '👑', name: 'Lingote Real', cost: 2100,
    desc: 'Oro macizo con rubíes. Suena como campana y otorga +45% de dinero.',
    bonus: { coin: 0.45 },
  },
  rayo: {
    icon: '⚡', name: 'Maza del Trueno', cost: 3200,
    desc: 'Núcleo arcano flotante. +1.2 fuerza, +0.12m área y descarga rayos en cadena.',
    bonus: { power: 1.2, radius: 0.12, chain: true },
  },
};

/* Árbol de Maestría: nodos y conexiones (estilo Skill Tree) */
const TREE_UP = [
  { id: 'power',     x: 390, y: 270, root: true },
  { id: 'stamina',   x: 240, y: 210, req: 'power' },
  { id: 'value',     x: 540, y: 210, req: 'power' },
  { id: 'regen',     x: 130, y: 310, req: 'stamina' },
  { id: 'size',      x: 250, y: 380, req: 'power' },
  { id: 'comboKeep', x: 530, y: 380, req: 'power' },
  { id: 'crit',      x: 650, y: 310, req: 'value', keystone: true },
  { id: 'shock',     x: 390, y: 445, req: 'size', keystone: true },
];

const TREE_HAM = [
  { id: 'basico',  x: 390, y: 120, root: true },
  { id: 'juguete', x: 230, y: 240, req: 'basico', keystone: true },
  { id: 'mazo',    x: 550, y: 240, req: 'basico' },
  { id: 'hielo',   x: 190, y: 400, req: 'juguete', keystone: true },
  { id: 'dorado',  x: 390, y: 340, req: 'mazo' },
  { id: 'rayo',    x: 590, y: 410, req: 'dorado', keystone: true },
];

function getStats() {
  const u = S.up, h = HAMMERS[S.hammer] || HAMMERS.basico, b = h.bonus;
  return {
    maxSt: 100 + 15 * (u.stamina || 0),
    regen: 7 + 1.5 * (u.regen || 0),
    power: 1 + 0.5 * (u.power || 0) + (b.power || 0),
    radius: 0.85 + 0.08 * (u.size || 0) + (b.radius || 0),
    coinMult: 1 + 0.2 * (u.value || 0) + (b.coin || 0),
    cost: Math.max(3, 10 + (b.cost || 0)),
    critChance: 0.05 * (u.crit || 0),
    shockChance: 0.15 * (u.shock || 0),
    comboDur: 2 + 0.35 * (u.comboKeep || 0),
    comboStep: 0.05 + 0.015 * (u.comboKeep || 0),
    hammerId: S.hammer,
    bonus: b,
  };
}
let ST = getStats();

/* ---------------- Escenarios y jefes ---------------- */
const STAGES = [
  { name: 'Oficina', tex: 'wood', bg: 0x120c08, floor: 0x1a110b, hemi: 0xffe8cc },
  { name: 'Cocina', tex: 'tile', bg: 0x0e1520, floor: 0x1b2633, hemi: 0xe6f2ff },
  { name: 'Taller', tex: 'concrete', bg: 0x111111, floor: 0x1d1d1f, hemi: 0xfff0d0 },
  { name: 'Casino', tex: 'felt', bg: 0x1a0510, floor: 0x2a0a1a, hemi: 0xffd9e6 },
];
const stageIndex = (n) => Math.floor((n - 1) / 10) % STAGES.length;

const BOSSES = [
  { id: 'rey', name: 'Cerdo Rey', color: 0xffc83d, metal: true, acc: 'crown', scale: 2.6 },
  { id: 'chef', name: 'Chef Panceta', color: 0xffd1dc, acc: 'chef', scale: 2.5 },
  { id: 'banquero', name: 'Banquero Tragamonedas', color: 0x5fbf7a, acc: 'monocle', scale: 2.5 },
  { id: 'mecha', name: 'Mecha-Chancho', color: 0x9aa3ad, metal: true, acc: 'antenna', scale: 2.7 },
];

function levelCfg(n) {
  const c = {
    n,
    bill: Math.round(70 * Math.pow(1.2, n - 1) + n * 30),
    time: Math.min(90, 55 + n * 2),
    maxPigs: Math.min(4 + Math.floor(n / 2), 14),
    spawnInt: 1.0,
    valueMult: 1 + 0.08 * (n - 1),
    speedMult: Math.min(1.6, 0.9 + 0.03 * n),
    isBoss: n % 5 === 0,
  };
  if (c.isBoss) {
    c.time = 75; c.maxPigs = 3; c.bill = 0;
    c.boss = BOSSES[(n / 5 - 1) % BOSSES.length];
    c.bossHp = Math.round(20 + n * 4);
  }
  return c;
}

/* Tipos de chanchito (todos originales, procedurales) */
const TYPES = [
  { id: 'rosa',     color: 0xf4a3b0, hp: 1, value: 4,  speed: 1.0, scale: 1.0,  minLevel: 1,  w: 10 },
  { id: 'celeste',  color: 0x8fd3f4, hp: 2, value: 12,  speed: 1.1, scale: 1.0,  minLevel: 2,  w: 6, acc: 'bow' },
  { id: 'energia',  color: 0xfff176, hp: 1, value: 10,  speed: 1.2, scale: 0.9,  minLevel: 3,  w: 1.6, acc: 'halo', special: 'energy' },
  { id: 'verde',    color: 0x9be39b, hp: 2, value: 15,  speed: 1.4, scale: 1.0,  minLevel: 3,  w: 6, acc: 'glasses' },
  { id: 'naranja',  color: 0xffa94d, hp: 1, value: 20,  speed: 2.3, scale: 0.7,  minLevel: 4,  w: 4 },
  { id: 'violeta',  color: 0xc3a2f0, hp: 3, value: 25,  speed: 1.0, scale: 1.05, minLevel: 5,  w: 4, acc: 'tophat' },
  { id: 'fiesta',   color: 0xff8fd0, hp: 2, value: 30,  speed: 1.6, scale: 0.95, minLevel: 6,  w: 3, acc: 'party' },
  { id: 'dorado',   color: 0xffd24a, hp: 4, value: 60,  speed: 1.2, scale: 1.0,  minLevel: 7,  w: 2, acc: 'crown', metal: true },
  { id: 'bomba',    color: 0x3a3a3a, hp: 1, value: 35,  speed: 1.3, scale: 1.0,  minLevel: 8,  w: 2, acc: 'fuse', special: 'bomb' },
  { id: 'gigante',  color: 0xf08080, hp: 8, value: 90,  speed: 0.6, scale: 1.6,  minLevel: 9,  w: 2 },
  { id: 'diamante', color: 0x9ff3ff, hp: 5, value: 150, speed: 1.8, scale: 1.0,  minLevel: 12, w: 1, acc: 'crown', metal: true },
];
function pickType(n) {
  const el = TYPES.filter((t) => t.minLevel <= n);
  let tot = 0; el.forEach((t) => (tot += t.w));
  let r = Math.random() * tot;
  for (const t of el) { r -= t.w; if (r <= 0) return t; }
  return el[0];
}
const isGold = (t) => t.id === 'dorado' || t.id === 'diamante';

/* ---------------- Misiones y logros ---------------- */
const MISSIONS = [
  { id: 'break', metric: 'broken', text: (n) => `Rompé ${n} chanchitos`, tiers: [[15, 40], [30, 80], [60, 140]] },
  { id: 'earn', metric: 'earned', text: (n) => `Juntá $${n} en total`, tiers: [[200, 40], [600, 90], [1500, 170]] },
  { id: 'combo', metric: 'maxCombo', max: true, text: (n) => `Lográ un combo de x${n}`, tiers: [[3, 40], [5, 80], [7, 140]] },
  { id: 'wins', metric: 'wins', text: (n) => `Ganá ${n} nivel${n > 1 ? 'es' : ''}`, tiers: [[1, 40], [3, 90], [5, 150]] },
  { id: 'hits', metric: 'hits', text: (n) => `Dá ${n} martillazos`, tiers: [[30, 30], [60, 60], [120, 110]] },
  { id: 'golds', metric: 'golds', text: (n) => `Rompé ${n} chanchito${n > 1 ? 's' : ''} dorado${n > 1 ? 's' : ''} o de diamante`, tiers: [[1, 50], [3, 100], [5, 170]], minBest: 6 },
  { id: 'boss', metric: 'bosses', text: (n) => `Derrotá ${n} jefe${n > 1 ? 's' : ''}`, tiers: [[1, 120], [1, 160], [2, 260]], minBest: 4 },
];
const ACH = [];
[[ 'broken', 'Rompé', 'chanchitos', [50, 250, 1000, 5000], [60, 200, 600, 2000]],
 [ 'earned', 'Juntá', 'de dinero', [1000, 10000, 100000], [100, 500, 3000]],
 [ 'wins', 'Ganá', 'niveles', [5, 20, 50], [80, 250, 700]],
 [ 'bosses', 'Derrotá', 'jefes', [1, 5, 15], [150, 500, 1500]],
 [ 'maxCombo', 'Combo de', '', [6, 10], [150, 400]],
 [ 'golds', 'Rompé', 'dorados o de diamante', [10, 50], [200, 800]],
 [ 'best', 'Llegá al nivel', '', [10, 20, 30], [200, 600, 1500]],
].forEach(([key, a, b, targets, rewards]) => {
  targets.forEach((t, i) => ACH.push({ id: key + t, key, target: t, reward: rewards[i], text: `${a} ${t} ${b}`.trim() }));
});
const statVal = (key) => (key === 'best' ? S.best : S.stats[key] | 0);

function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function ensureDaily() {
  const today = dateStr();
  if (S.daily && S.daily.date === today) return;
  let seed = hashStr(today);
  const pool = MISSIONS.filter((m) => !m.minBest || S.best >= m.minBest);
  const list = [];
  const tier = clamp(Math.floor(S.best / 10), 0, 2);
  while (list.length < 3 && pool.length) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const m = pool.splice(seed % pool.length, 1)[0];
    const [target, reward] = m.tiers[tier];
    list.push({ id: m.id, target, reward, prog: 0, claimed: false });
  }
  S.daily = { date: today, list };
  save();
}
function track(metric, amount = 1, isMax = false) {
  ensureDaily();
  if (isMax) S.stats[metric] = Math.max(S.stats[metric] | 0, amount);
  else S.stats[metric] = (S.stats[metric] | 0) + amount;
  for (const d of S.daily.list) {
    const m = MISSIONS.find((x) => x.id === d.id);
    if (m.metric !== metric || d.claimed) continue;
    const before = d.prog;
    d.prog = isMax ? Math.max(d.prog, amount) : d.prog + amount;
    if (before < d.target && d.prog >= d.target) toast('📜 ¡Misión completada! Reclamala en Misiones', 2500);
  }
}
function claimables() {
  ensureDaily();
  let n = 0;
  S.daily.list.forEach((d) => { if (!d.claimed && d.prog >= d.target) n++; });
  ACH.forEach((a) => { if (!S.claimedAch[a.id] && statVal(a.key) >= a.target) n++; });
  return n;
}

/* ---------------- Audio (sintetizado + sonidos únicos por martillo) ---------------- */
let actx = null;
function audio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { actx = new AC(); startMusic(); }
  }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}

/* ---------------- Música tranquila (original, sintetizada) ---------------- */
const music = { gain: null, timer: null, next: 0, step: 0, boss: false };
const CHORDS_CALM = [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]];
const CHORDS_BOSS = [[220.0, 261.63, 329.63], [174.61, 207.65, 261.63], [196.0, 233.08, 293.66], [164.81, 196.0, 246.94]];
const ARP = [0, 1, 2, 1, 2, 1, 0, 1];
function mNote(freq, t, dur, type, vol) {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.06, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(music.gain);
  o.start(t); o.stop(t + dur + 0.05);
}
function musicTick() {
  if (!actx || S.muted || actx.state !== 'running') return;
  const stepDur = music.boss ? 0.26 : 0.4;
  if (music.next < actx.currentTime) music.next = actx.currentTime + 0.05;
  while (music.next < actx.currentTime + 0.5) {
    const chords = music.boss ? CHORDS_BOSS : CHORDS_CALM;
    const ch = chords[Math.floor(music.step / 8) % 4];
    const i = music.step % 8, t = music.next;
    if (i === 0) {
      ch.forEach((f) => mNote(f, t, stepDur * 8.5, 'sine', 0.05));
      mNote(ch[0] / 2, t, stepDur * 4, 'sine', 0.09);
    }
    if (i === 4) mNote(ch[0] / 2, t, stepDur * 3, 'sine', 0.06);
    mNote(ch[ARP[i]] * 2, t, stepDur * 1.6, 'triangle', music.boss ? 0.05 : 0.04);
    if (i === 6 && !music.boss) mNote(ch[2] * 4, t, stepDur * 2, 'sine', 0.022);
    music.step++; music.next += stepDur;
  }
}
function startMusic() {
  if (!actx || music.timer) return;
  music.gain = actx.createGain();
  music.gain.gain.value = S.muted ? 0 : 0.7;
  music.gain.connect(actx.destination);
  music.timer = setInterval(musicTick, 120);
}
function setMusicMuted(m) { if (music.gain) music.gain.gain.value = m ? 0 : 0.7; }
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

/* Sonidos específicos por martillo (swing + impacto) */
const HAMMER_SFX = {
  basico: {
    swing: () => noise(0.12, 0.12, 1500),
    impact: (hit) => {
      if (hit) { tone(150, 0.14, 'square', 0.2, -85); noise(0.08, 0.24, 350); }
      else tone(95, 0.12, 'sine', 0.24, -40);
    },
  },
  juguete: {
    swing: () => tone(520, 0.11, 'sine', 0.12, 380),
    impact: (hit) => {
      // Chirrido clásico de martillo de juguete ("squeak-squeak!")
      tone(980, 0.11, 'sine', 0.26, 620);
      tone(1320, 0.13, 'triangle', 0.22, -450, 0.09);
      if (hit) tone(1680, 0.09, 'sine', 0.16, 300, 0.18);
    },
  },
  mazo: {
    swing: () => { noise(0.16, 0.16, 700); tone(120, 0.14, 'sine', 0.12, -50); },
    impact: (hit) => {
      tone(72, 0.24, 'triangle', 0.34, -38);
      noise(0.14, 0.32, 220);
      if (hit) tone(190, 0.1, 'square', 0.15, -90);
    },
  },
  hielo: {
    swing: () => tone(1400, 0.12, 'sine', 0.09, 600),
    impact: (hit) => {
      tone(2200, 0.14, 'sine', 0.18, -700);
      tone(3100, 0.11, 'triangle', 0.14, -900, 0.03);
      noise(0.12, hit ? 0.28 : 0.16, 3200);
    },
  },
  dorado: {
    swing: () => tone(880, 0.1, 'triangle', 0.1, 220),
    impact: (hit) => {
      tone(1046, 0.22, 'sine', 0.22, 0);
      tone(1568, 0.28, 'triangle', 0.18, 0, 0.04);
      if (hit) tone(2093, 0.25, 'sine', 0.15, 0, 0.09);
    },
  },
  rayo: {
    swing: () => { tone(300, 0.12, 'sawtooth', 0.12, 900); noise(0.1, 0.14, 2400); },
    impact: (hit) => {
      noise(0.22, 0.36, 1800);
      tone(110, 0.25, 'sawtooth', 0.26, -70);
      if (hit) tone(760, 0.16, 'square', 0.18, -420, 0.03);
    },
  },
};

const sfx = {
  swing: () => (HAMMER_SFX[S.hammer] || HAMMER_SFX.basico).swing(),
  impact: (hit) => (HAMMER_SFX[S.hammer] || HAMMER_SFX.basico).impact(hit),
  break: () => { noise(0.28, 0.4, 1200); tone(900, 0.12, 'triangle', 0.15, -400); },
  coin: () => { tone(1200, 0.08, 'square', 0.08); tone(1800, 0.12, 'square', 0.08, 0, 0.07); },
  tired: () => tone(110, 0.2, 'sawtooth', 0.15, -30),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.2, 0, i * 0.12)),
  lose: () => [400, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.15, 0, i * 0.15)),
  paid: () => { tone(660, 0.12, 'square', 0.15); tone(990, 0.25, 'square', 0.15, 0, 0.1); },
  scream: () => { tone(220, 0.6, 'sawtooth', 0.28, -150); noise(0.5, 0.25, 200); },
  boom: () => { noise(0.45, 0.5, 120); tone(70, 0.4, 'sine', 0.35, -30); },
  power: () => [600, 800, 1000, 1300].forEach((f, i) => tone(f, 0.1, 'triangle', 0.15, 0, i * 0.05)),
  event: () => [440, 554, 659, 880].forEach((f, i) => tone(f, 0.11, 'triangle', 0.14, 0, i * 0.06)),
};
const vibrate = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } };

/* ---------------- Escena ---------------- */
const canvas = $('#c');
const DPR = window.devicePixelRatio || 1;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: DPR < 2, powerPreference: 'high-performance' });
let pixelCap = Math.min(DPR, 1.5);
renderer.setPixelRatio(pixelCap);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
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

const hemi = new THREE.HemisphereLight(0xffe8cc, 0x221108, 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
sun.position.set(-5, 12, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 40;
scene.add(sun);

/* Texturas de mesa por escenario */
function mkTex(draw) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const TEX_MAKERS = {
  wood: () => mkTex((x) => {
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
  }),
  tile: () => mkTex((x) => {
    const s = 64;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#e9f1f7' : '#a9c9e0'; x.fillRect(i * s, j * s, s, s); }
    x.strokeStyle = '#7e98ad'; x.lineWidth = 3;
    for (let i = 0; i <= 8; i++) {
      x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 512); x.stroke();
      x.beginPath(); x.moveTo(0, i * s); x.lineTo(512, i * s); x.stroke();
    }
  }),
  concrete: () => mkTex((x) => {
    x.fillStyle = '#6d6f73'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3000; i++) {
      const g = 90 + Math.random() * 60 | 0;
      x.fillStyle = `rgba(${g},${g},${g + 4},.35)`;
      x.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512);
    x.beginPath(); x.moveTo(256, 0); x.lineTo(256, 512); x.stroke();
  }),
  felt: () => mkTex((x) => {
    x.fillStyle = '#0f6b3a'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,${60 + Math.random() * 60 | 0},30,.25)`; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
    x.strokeStyle = 'rgba(255,215,90,.55)'; x.lineWidth = 4;
    x.beginPath(); x.arc(256, 256, 180, 0, Math.PI * 2); x.stroke();
    x.strokeRect(20, 20, 472, 472);
  }),
};
const texCache = {};
const getTex = (k) => texCache[k] || (texCache[k] = TEX_MAKERS[k]());

const table = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.6, 15.4), new THREE.MeshStandardMaterial({ map: getTex('wood'), roughness: 0.8 }));
table.position.y = -0.3; table.receiveShadow = true; scene.add(table);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x1a110b }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true; scene.add(floor);

/* Utilidades de mallas */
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
  yellow: new THREE.MeshStandardMaterial({ color: 0xffe14d, roughness: 0.5, emissive: 0x554400 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.3, metalness: 0.8 }),
};
function mesh(geo, mat, sx, sy, sz, x, y, z, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = cast;
  return m;
}
const stdMat = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

/* Accesorios de escenario (props) */
const propGroups = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); scene.add(g); return g; });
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
  m.position.set(x, 0.02, z); m.rotation.y = rot; m.receiveShadow = true; m.castShadow = true; propGroups[0].add(m);
}
// Oficina
addPaper(-3.95, 5.4, 0.4, 'FACTURA');
addPaper(-3.9, -4.8, -0.3, 'LUZ');
addPaper(3.95, 2.6, 0.15, 'AGUA');
{
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.55, 20), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 }));
  cup.position.y = 0.28; cup.castShadow = true; g.add(cup);
  const cof = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshStandardMaterial({ color: 0x2b1608 }));
  cof.rotation.x = -Math.PI / 2; cof.position.y = 0.55; g.add(cof);
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }));
  h.position.set(0.45, 0.3, 0); g.add(h);
  g.position.set(3.9, 0, -5.9); propGroups[0].add(g);
}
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
  g.position.set(3.9, 0, 5.9); g.rotation.y = -0.2; propGroups[0].add(g);
}
// Cocina
{
  const g = propGroups[1];
  g.add(mesh(GEO.cyl, stdMat(0x9aa0a8, 0.3, 0.7), 0.5, 0.55, 0.5, 3.95, 0.28, -5.7));
  g.add(mesh(GEO.box, stdMat(0x2a2a2a), 0.55, 0.08, 0.1, 4.55, 0.4, -5.7));
  g.add(mesh(GEO.box, stdMat(0xd9a867, 0.8), 1.5, 0.1, 2.1, -3.95, 0.05, 4.9));
  [[-3.8, 3.5], [-4.2, 3.2], [3.9, 4.6]].forEach(([x, z]) => g.add(mesh(GEO.sphere, stdMat(0xe53935, 0.4), 0.24, 0.22, 0.24, x, 0.22, z)));
  g.add(mesh(GEO.cyl, stdMat(0xfff3d0, 0.5), 0.45, 0.05, 0.45, 3.9, 0.03, 3));
}
// Taller
{
  const g = propGroups[2];
  [[3.95, -5.5], [-4.0, 5.5], [-4.1, -4.9]].forEach(([x, z]) => {
    g.add(mesh(GEO.cyl, stdMat(0xc0392b, 0.5, 0.3), 0.45, 1.0, 0.45, x, 0.5, z));
    g.add(mesh(GEO.cyl, stdMat(0x222222, 0.5), 0.47, 0.08, 0.47, x, 0.6, z, false));
  });
  g.add(mesh(GEO.box, stdMat(0xf08a00, 0.5), 1.3, 0.55, 0.8, 3.9, 0.28, 5.7));
  g.add(mesh(GEO.box, stdMat(0x333333, 0.5), 0.5, 0.05, 0.12, 3.9, 0.58, 5.7, false));
}
// Casino
{
  const g = propGroups[3];
  const stack = (x, z, color, n) => { for (let i = 0; i < n; i++) g.add(mesh(GEO.cyl, stdMat(color, 0.4), 0.38, 0.09, 0.38, x, 0.05 + i * 0.1, z)); };
  stack(3.95, -5.6, 0xd32f2f, 6); stack(3.2, -6.2, 0x1976d2, 4); stack(-4.0, 5.6, 0x212121, 7); stack(-3.3, 6.2, 0xd32f2f, 3);
  g.add(mesh(GEO.box, stdMat(0xffffff, 0.3), 0.5, 0.5, 0.5, -4.0, 0.25, -5.2));
  g.add(mesh(GEO.box, stdMat(0xffffff, 0.3), 0.5, 0.5, 0.5, 3.9, 0.25, 4.8)).rotation.y = 0.6;
}
let curStage = -1;
function applyStage(n) {
  const i = stageIndex(n);
  if (i === curStage) return;
  curStage = i;
  const st = STAGES[i];
  table.material.map = getTex(st.tex); table.material.needsUpdate = true;
  scene.background.set(st.bg); floor.material.color.set(st.floor); hemi.color.set(st.hemi);
  propGroups.forEach((g, k) => { g.visible = k === i; });
}

/* ---------------- Chanchitos 3D ---------------- */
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

  const addTopHat = () => {
    group.add(mesh(GEO.cyl, MAT.black, 0.22, 0.32, 0.22, 0, 1.17, 0.02));
    group.add(mesh(GEO.cyl, MAT.black, 0.34, 0.04, 0.34, 0, 1.0, 0.02));
    group.add(mesh(GEO.cyl, MAT.red, 0.225, 0.07, 0.225, 0, 1.06, 0.02, false));
  };
  switch (t.acc) {
    case 'bow': {
      const mt = new THREE.MeshStandardMaterial({ color: 0xff3d7f, roughness: 0.5 });
      const a = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, -0.12, 1.0, 0.22); a.rotation.z = Math.PI / 2; group.add(a);
      const b = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, 0.12, 1.0, 0.22); b.rotation.z = -Math.PI / 2; group.add(b);
      group.add(mesh(GEO.sphere, mt, 0.07, 0.07, 0.07, 0, 1.0, 0.22));
      break;
    }
    case 'glasses': {
      for (const sx of [-1, 1]) group.add(mesh(GEO.torus, MAT.black, 0.1, 0.1, 0.1, sx * 0.2, 0.78, 0.6, false));
      const br = mesh(GEO.cyl, MAT.black, 0.012, 0.12, 0.012, 0, 0.78, 0.6, false); br.rotation.z = Math.PI / 2; group.add(br);
      break;
    }
    case 'tophat': addTopHat(); break;
    case 'monocle': {
      addTopHat();
      group.add(mesh(GEO.torus, MAT.gold, 0.13, 0.13, 0.13, 0.2, 0.78, 0.62, false));
      const ch = mesh(GEO.cyl, MAT.gold, 0.012, 0.3, 0.012, 0.32, 0.6, 0.6, false); ch.rotation.z = 0.2; group.add(ch);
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
    case 'chef': {
      group.add(mesh(GEO.cyl, MAT.white, 0.26, 0.22, 0.26, 0, 1.08, 0.02));
      [[0, 0], [0.16, 0.08], [-0.16, 0.08], [0.08, -0.14], [-0.08, -0.14]].forEach(([x, z]) => group.add(mesh(GEO.sphere, MAT.white, 0.16, 0.16, 0.16, x, 1.3, z + 0.02)));
      break;
    }
    case 'antenna': {
      group.add(mesh(GEO.cyl, MAT.steel, 0.02, 0.4, 0.02, 0, 1.2, 0));
      group.add(mesh(GEO.sphere, MAT.red, 0.07, 0.07, 0.07, 0, 1.42, 0));
      group.add(mesh(GEO.box, MAT.steel, 0.12, 0.12, 0.3, -0.5, 0.6, 0.05));
      group.add(mesh(GEO.box, MAT.steel, 0.12, 0.12, 0.3, 0.5, 0.6, 0.05));
      break;
    }
    case 'fuse': {
      group.add(mesh(GEO.cyl, MAT.black, 0.025, 0.25, 0.025, 0, 1.12, 0));
      group.add(mesh(GEO.sphere, MAT.yellow, 0.06, 0.06, 0.06, 0, 1.27, 0));
      group.add(mesh(GEO.box, MAT.red, 0.3, 0.07, 0.3, 0, 0.78, 0.0, false));
      break;
    }
    case 'halo': {
      const h = mesh(GEO.torus, MAT.yellow, 0.3, 0.3, 0.3, 0, 1.3, 0, false); h.rotation.x = Math.PI / 2; group.add(h);
      break;
    }
    default: break;
  }
  return { group, mats };
}

/* ---------------- Estado del juego y eventos dinámicos ---------------- */
const BX = 3.4, BZ = 5.5;
const pigs = [];
const fxs = [];
let state = 'menu';
let paused = false;
let L = levelCfg(S.level);
L.timeLeft = L.time; L.earned = 0; L.paid = false;
let stamina = ST.maxSt;
let time = 0, spawnT = 0, shake = 0, combo = 0, comboT = 0;
let menuLevel = S.level;
let shopTab = 'up';
let selectedNode = null;
let missTab = 'daily';
let prevPanel = 'menu';

/* Eventos dinámicos de "ida y vuelta" en cada nivel */
const LEVEL_EVENTS = [
  { id: 'goldRush', label: '✨ ¡FIEBRE DORADA! Chanchitos valiosos', cls: 'gold', dur: 7 },
  { id: 'stampede', label: '💨 ¡ESTAMPIDA! Chanchitos acelerados', cls: 'rush', dur: 7 },
  { id: 'hyperStam', label: '⚡ ¡HORA FELIZ! Estamina al máximo', cls: 'hyper', dur: 6.5 },
  { id: 'taxCollector', label: '🎩 ¡COBRADOR VIP! Rompelo por bono x3', cls: 'gold', dur: 8 },
];
let activeEvent = null;
let nextEventT = 11;

function setEventBanner(ev) {
  const el = $('#eventBanner');
  if (!ev) {
    el.className = '';
    el.textContent = '';
    return;
  }
  el.textContent = ev.label;
  el.className = `show ${ev.cls}`;
}

function triggerDynamicEvent() {
  if (state !== 'play' || L.isBoss) return;
  const ev = LEVEL_EVENTS[Math.floor(Math.random() * LEVEL_EVENTS.length)];
  activeEvent = { ...ev, left: ev.dur };
  setEventBanner(activeEvent);
  sfx.event();

  if (ev.id === 'goldRush') {
    const goldType = TYPES.find((t) => t.id === 'dorado') || TYPES[0];
    for (let i = 0; i < 3; i++) spawnPig(false, goldType);
  } else if (ev.id === 'stampede') {
    for (let i = 0; i < 4; i++) spawnPig(false, TYPES.find((t) => t.id === 'naranja') || TYPES[0]);
  } else if (ev.id === 'hyperStam') {
    stamina = ST.maxSt;
  } else if (ev.id === 'taxCollector') {
    const vip = spawnPig(false, {
      id: 'vip', color: 0xffd24a, hp: 5, value: Math.round(35 + L.n * 12),
      speed: 1.75, scale: 1.35, minLevel: 1, w: 0, acc: 'tophat', metal: true, special: 'vip',
    });
    popText(vip.pos, '🎩 ¡VIP!');
  }
}

function spawnPig(initial = false, typeOverride = null, at = null) {
  const t = typeOverride || pickType(L.n);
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
    isBoss: false, phase: 0, screamT: 7,
    frozenT: 0,
  };
  if (at) p.pos.set(clamp(at.x, -BX, BX), 4, clamp(at.z, -BZ, BZ));
  else p.pos.set(rand(-BX + 0.5, BX - 0.5), initial ? 0 : 5, rand(-BZ + 0.5, BZ - 0.5));
  group.rotation.y = p.angle;
  scene.add(group);
  pigs.push(p);
  return p;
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
function spawnBoss() {
  const b = L.boss;
  const p = spawnPig(false, { id: b.id, color: b.color, metal: b.metal, acc: b.acc, hp: L.bossHp, value: 100, speed: 0.8, scale: b.scale, minLevel: 1, w: 0 }, new THREE.Vector3(0, 0, 0));
  p.isBoss = true; p.name = b.name; p.screamT = 8;
  p.pos.set(0, 6, -1);
  return p;
}
function spawnMinions(from, k = 3) {
  for (let i = 0; i < k; i++) {
    if (pigs.length >= 12) break;
    const a = rand(0, Math.PI * 2);
    spawnPig(false, TYPES[0], new THREE.Vector3(from.pos.x + Math.cos(a) * 1.8, 0, from.pos.z + Math.sin(a) * 1.8));
  }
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
function spawnShards(p, n = 12) {
  const mat = new THREE.MeshStandardMaterial({ color: p.t.color, roughness: 0.5, metalness: p.t.metal ? 0.6 : 0 });
  const parts = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(shardGeo, mat);
    const s = rand(0.6, 1.5) * p.sc;
    m.scale.set(s, s, s);
    m.position.copy(p.pos); m.position.y += 0.5 * p.sc;
    scene.add(m);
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
function spawnCoins(pos, n) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(coinGeo, MAT.gold);
    m.position.copy(pos); m.position.y += 0.6; scene.add(m);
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
function spawnRing(x, z, r, color = 0xffe9b0) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.04, z); scene.add(m);
  let a = 0;
  fxs.push({
    update(dt) { a += dt; const k = a / 0.4; m.scale.setScalar(1 + k * r * 2.2); m.material.opacity = 0.8 * (1 - k); return k < 1; },
    dispose() { scene.remove(m); m.geometry.dispose(); m.material.dispose(); },
  });
}
function spawnBolt(from, to) {
  const pts = [new THREE.Vector3(from.x, 0.7, from.z), new THREE.Vector3((from.x + to.x) / 2 + rand(-0.4, 0.4), 1.3, (from.z + to.z) / 2 + rand(-0.4, 0.4)), new THREE.Vector3(to.x, 0.7, to.z)];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: 0xb794f4, transparent: true, opacity: 1 });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  let age = 0;
  fxs.push({
    update(dt) { age += dt; mat.opacity = 1 - age / 0.25; return age < 0.25; },
    dispose() { scene.remove(line); geo.dispose(); mat.dispose(); },
  });
}

/* ---------------- Modelos 3D detallados por martillo ---------------- */
function hammerModel() {
  const g = new THREE.Group();
  const mats = [];
  const reg = (m) => { mats.push(m); return m; };

  switch (S.hammer) {
    case 'juguete': {
      // Martillo de juguete de la imagen: mango violeta esculpido, cuello amarillo acanalado y fuelles azules corrugados
      const purple = reg(new THREE.MeshStandardMaterial({ color: 0x7b64d8, roughness: 0.38 }));
      const yellow = reg(new THREE.MeshStandardMaterial({ color: 0xffdf1a, roughness: 0.3 }));
      const blue = reg(new THREE.MeshStandardMaterial({ color: 0x1b9ce5, roughness: 0.32 }));
      const lightBlue = reg(new THREE.MeshStandardMaterial({ color: 0x56bcf5, roughness: 0.35 }));

      // Pomo inferior y mango violeta ergonómico
      g.add(mesh(GEO.sphere, purple, 0.16, 0.15, 0.16, 0, 2.75, 0));
      g.add(mesh(GEO.cyl, purple, 0.12, 1.5, 0.11, 0, 1.95, 0));
      g.add(mesh(GEO.sphere, purple, 0.15, 0.22, 0.13, 0, 1.32, 0));
      // Cuello amarillo con nervaduras
      g.add(mesh(GEO.box, yellow, 0.28, 0.42, 0.22, 0, 0.98, 0));
      for (const rx of [-0.08, 0, 0.08]) {
        g.add(mesh(GEO.box, purple, 0.025, 0.3, 0.24, rx, 0.98, 0, false));
      }
      // Tambor central amarillo + cúpula superior
      const drum = mesh(GEO.cyl, yellow, 0.34, 0.56, 0.34, 0, 0.42, 0);
      drum.rotation.z = Math.PI / 2;
      g.add(drum);
      g.add(mesh(GEO.sphere, yellow, 0.2, 0.18, 0.2, 0, 0.74, 0));

      // Fuelles azules corrugados a ambos lados
      for (const side of [-1, 1]) {
        const collar = mesh(GEO.cyl, lightBlue, 0.39, 0.07, 0.39, side * 0.31, 0.42, 0);
        collar.rotation.z = Math.PI / 2;
        g.add(collar);
        for (let r = 0; r < 5; r++) {
          const rad = 0.37 - r * 0.014;
          const ring = mesh(GEO.cyl, r % 2 === 0 ? blue : lightBlue, rad, 0.085, rad, side * (0.38 + r * 0.085), 0.42, 0);
          ring.rotation.z = Math.PI / 2;
          g.add(ring);
        }
      }
      break;
    }

    case 'mazo': {
      // Mazo de carpintero / obra con refuerzos metálicos
      const wood = reg(new THREE.MeshStandardMaterial({ color: 0x7a4922, roughness: 0.75 }));
      const headWood = reg(new THREE.MeshStandardMaterial({ color: 0xa66b38, roughness: 0.65 }));
      const iron = reg(new THREE.MeshStandardMaterial({ color: 0x454a52, roughness: 0.4, metalness: 0.75 }));
      g.add(mesh(GEO.cyl, wood, 0.09, 2.7, 0.09, 0, 1.65, 0));
      g.add(mesh(GEO.box, headWood, 1.35, 0.68, 0.62, 0, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.14, 0.72, 0.66, 0.62, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.14, 0.72, 0.66, -0.62, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.24, 0.72, 0.66, 0, 0.36, 0, false));
      break;
    }

    case 'hielo': {
      // Martillo criogénico con cristales y púas de hielo
      const shaft = reg(new THREE.MeshStandardMaterial({ color: 0x4b779e, roughness: 0.35, metalness: 0.5 }));
      const ice = reg(new THREE.MeshStandardMaterial({ color: 0x7be0ff, roughness: 0.18, metalness: 0.2, emissive: 0x104060 }));
      const frost = reg(new THREE.MeshStandardMaterial({ color: 0xe8fbff, roughness: 0.2, emissive: 0x225577 }));
      g.add(mesh(GEO.cyl, shaft, 0.075, 2.6, 0.075, 0, 1.6, 0));
      g.add(mesh(GEO.box, ice, 1.05, 0.56, 0.54, 0, 0.32, 0));
      for (const sx of [-1, 1]) {
        const spike = mesh(GEO.cone, frost, 0.26, 0.34, 0.26, sx * 0.66, 0.32, 0);
        spike.rotation.z = -sx * Math.PI / 2;
        g.add(spike);
      }
      g.add(mesh(GEO.cone, frost, 0.14, 0.28, 0.14, 0, 0.72, 0));
      break;
    }

    case 'dorado': {
      // Lingote Real dorado con corona y rubíes incrustados
      const gold = reg(new THREE.MeshStandardMaterial({ color: 0xffc82e, roughness: 0.22, metalness: 0.85, emissive: 0x3b2400 }));
      const velvet = reg(new THREE.MeshStandardMaterial({ color: 0x9b1b30, roughness: 0.5 }));
      const ruby = reg(new THREE.MeshStandardMaterial({ color: 0xff2a55, roughness: 0.15, emissive: 0x550011 }));
      g.add(mesh(GEO.cyl, velvet, 0.085, 2.6, 0.085, 0, 1.6, 0));
      g.add(mesh(GEO.sphere, gold, 0.14, 0.14, 0.14, 0, 2.88, 0));
      const head = mesh(GEO.cyl, gold, 0.34, 1.15, 0.34, 0, 0.35, 0);
      head.rotation.z = Math.PI / 2;
      g.add(head);
      for (const sx of [-0.58, 0.58]) {
        const cap = mesh(GEO.cyl, gold, 0.38, 0.1, 0.38, sx, 0.35, 0);
        cap.rotation.z = Math.PI / 2;
        g.add(cap);
      }
      g.add(mesh(GEO.sphere, ruby, 0.11, 0.11, 0.11, 0, 0.35, 0.34, false));
      g.add(mesh(GEO.sphere, ruby, 0.11, 0.11, 0.11, 0, 0.35, -0.34, false));
      break;
    }

    case 'rayo': {
      // Maza del Trueno con núcleo energético y anillos orbitales
      const darkMetal = reg(new THREE.MeshStandardMaterial({ color: 0x2c2447, roughness: 0.3, metalness: 0.8 }));
      const arcane = reg(new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.2, emissive: 0x3b178a }));
      const spark = reg(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, emissive: 0x0ea5e9 }));
      g.add(mesh(GEO.cyl, darkMetal, 0.08, 2.7, 0.08, 0, 1.65, 0));
      g.add(mesh(GEO.box, darkMetal, 1.15, 0.62, 0.58, 0, 0.34, 0));
      g.add(mesh(GEO.sphere, arcane, 0.34, 0.34, 0.34, 0, 0.34, 0));
      const ring1 = mesh(GEO.torus, spark, 0.44, 0.44, 0.44, 0, 0.34, 0, false);
      ring1.rotation.y = Math.PI / 2;
      g.add(ring1);
      break;
    }

    default: {
      // Martillo clásico
      const wood = reg(new THREE.MeshStandardMaterial({ color: 0xc98a3d, roughness: 0.7 }));
      const steel = reg(new THREE.MeshStandardMaterial({ color: 0x6b6f77, roughness: 0.35, metalness: 0.6 }));
      const light = reg(new THREE.MeshStandardMaterial({ color: 0xd8dbe0, roughness: 0.3, metalness: 0.6 }));
      g.add(mesh(GEO.cyl, wood, 0.08, 2.6, 0.08, 0, 1.6, 0));
      g.add(mesh(GEO.box, steel, 1.0, 0.55, 0.5, 0, 0.295, 0));
      g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, 0.5, 0.295, 0, false));
      g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, -0.5, 0.295, 0, false));
      break;
    }
  }
  return { g, mats };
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
    dispose() { scene.remove(g); mats.forEach((m) => m.dispose()); },
  });
}

const _v = new THREE.Vector3();
function damagePig(p, dmg, from, isCrit = false) {
  p.hp -= dmg; p.hitT = 1; p.squash = p.isBoss ? 0.3 : 1;
  _v.set(p.pos.x - from.x, 0, p.pos.z - from.z);
  if (_v.lengthSq() < 0.001) _v.set(rand(-1, 1), 0, rand(-1, 1));
  _v.normalize();

  // Efectos especiales por martillo
  if (ST.bonus.bounce && !p.isBoss) {
    p.air = true;
    p.vy = rand(6.5, 9.5);
    if (Math.random() < 0.35) {
      const tip = Math.max(1, Math.round(2 * L.valueMult));
      L.earned += tip;
      track('earned', tip);
      popText(p.pos, `🎈 +$${tip}`);
    }
  }
  if (ST.bonus.freeze) {
    p.frozenT = 2.2;
  }

  if (p.hp <= 0.0001) {
    breakPig(p, isCrit);
  } else {
    p.kb.copy(_v).multiplyScalar(p.isBoss ? 1.5 : 5);
    if (isCrit) popText(p.pos, '💥 ¡CRÍTICO!');
  }
}

function doHit(pt) {
  let hits = 0;
  const hitList = [];
  const isCrit = Math.random() < ST.critChance;
  const dmg = ST.power * (isCrit ? 2 : 1);

  for (const p of pigs.slice()) {
    if (p.pos.y > 1.2 && !p.isBoss) continue;
    const d = Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z);
    if (d <= ST.radius + 0.6 * p.sc * 0.6) {
      hits++;
      hitList.push(p);
      damagePig(p, dmg, pt, isCrit);
    }
  }

  const ringColor = S.hammer === 'juguete' ? 0x38bdf8
    : S.hammer === 'hielo' ? 0xa5f3fc
    : S.hammer === 'rayo' ? 0xc084fc
    : S.hammer === 'dorado' ? 0xffd24a
    : 0xffe9b0;
  spawnRing(pt.x, pt.z, ST.radius, ringColor);

  // Habilidad de cadena del Martillo del Trueno
  if (hits > 0 && ST.bonus.chain) {
    const others = pigs.filter((p) => !hitList.includes(p));
    if (others.length) {
      const extra = others[Math.floor(Math.random() * others.length)];
      spawnBolt(pt, extra.pos);
      damagePig(extra, ST.power * 0.75, pt, false);
    }
  }

  // Nodo Keystone: Réplica Sísmica
  if (hits > 0 && Math.random() < ST.shockChance) {
    spawnRing(pt.x, pt.z, ST.radius * 2.1, 0xff922b);
    for (const o of pigs) {
      if (!hitList.includes(o)) {
        const d = Math.hypot(o.pos.x - pt.x, o.pos.z - pt.z);
        if (d < ST.radius * 2.5) {
          _v.set(o.pos.x - pt.x, 0, o.pos.z - pt.z).normalize();
          o.kb.copy(_v).multiplyScalar(o.isBoss ? 1 : 6);
        }
      }
    }
  }

  sfx.impact(hits > 0);
  if (hits) { shake = Math.max(shake, isCrit ? 0.28 : 0.18); vibrate(18); }
  else { shake = Math.max(shake, 0.06); }
}

function breakPig(p, isCrit = false) {
  combo += 1; comboT = ST.comboDur;
  track('maxCombo', combo, true);
  const comboMult = 1 + Math.min(combo - 1, 6) * ST.comboStep;
  const vipMult = p.t.special === 'vip' ? 2.5 : 1;
  const critMult = isCrit ? 1.5 : 1;
  const earn = Math.max(1, Math.round(p.t.value * L.valueMult * ST.coinMult * comboMult * vipMult * critMult));
  L.earned += earn;
  track('broken', 1); track('earned', earn);
  if (isGold(p.t) || p.isBoss || p.t.special === 'vip') track('golds', 1);
  popText(p.pos, (isCrit ? '💥 ' : '+$') + (isCrit ? `$${earn}` : earn));
  const pos = p.pos.clone();
  spawnShards(p, p.isBoss ? 30 : 12);
  spawnCoins(p.pos, p.isBoss ? 16 : Math.min(7, 2 + Math.floor(p.t.value / 20)));
  sfx.break(); setTimeout(sfx.coin, 120);
  shake = Math.max(shake, p.isBoss ? 0.8 : 0.35); vibrate(p.isBoss ? 120 : 35);
  removePig(p);

  if (p.t.special === 'energy') {
    stamina = Math.min(ST.maxSt, stamina + 45); sfx.power();
    popText(pos, '⚡ ENERGÍA'); spawnRing(pos.x, pos.z, 2, 0x7bff9a);
  }
  if (p.t.special === 'bomb') {
    sfx.boom(); spawnRing(pos.x, pos.z, 3, 0xff6a3d); shake = Math.max(shake, 0.6);
    for (const o of pigs.slice()) {
      if (Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z) < 2.6) damagePig(o, o.isBoss ? 4 : 2, pos);
    }
  }
  if (p.isBoss) { bossDown(); return; }
  if (!L.isBoss && !L.paid && L.earned >= L.bill && state === 'play') {
    L.paid = true; state = 'ending'; sfx.paid();
    const st = $('#paidStamp'); st.classList.remove('show'); void st.offsetWidth; st.classList.add('show');
    setTimeout(() => endLevel(true), 1500);
  }
}
function bossDown() {
  state = 'ending';
  for (const o of pigs.slice()) { spawnShards(o, 8); removePig(o); }
  toast('👑 ¡Jefe derrotado!', 1400);
  setTimeout(() => endLevel(true), 1300);
}
function bossScream(p) {
  stamina = Math.max(0, stamina - 15);
  spawnRing(p.pos.x, p.pos.z, 4, 0xff3b3b);
  shake = Math.max(shake, 0.5); sfx.scream(); vibrate(60);
  toast(`¡${p.name} ruge! -15 de estamina`, 1300);
}

/* ---------------- Interfaz de Maestría (Skill Tree) ---------------- */
let toastTimer = null;
function toast(msg, ms = 2000) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
const PANELS = ['menu', 'shop', 'result', 'pause', 'missions'];
function showPanel(id) {
  PANELS.forEach((p) => $('#' + p).classList.toggle('hidden', p !== id));
  $('#hud').classList.toggle('hidden', !(state === 'play'));
}
function totalStars() { return Object.values(S.stars).reduce((a, b) => a + b, 0); }
function refreshMenu() {
  menuLevel = clamp(menuLevel, 1, S.level);
  const cfg = levelCfg(menuLevel);
  $('#menuInfo').textContent = `💰 ${S.coins}  ·  ⭐ ${totalStars()}`;
  $('#lvLabel').textContent = `Nivel ${menuLevel}`;
  $('#lvSub').textContent = cfg.isBoss ? `👑 Jefe: ${cfg.boss.name}` : `Escenario: ${STAGES[stageIndex(menuLevel)].name}`;
  $('#btnPlay').textContent = `Jugar nivel ${menuLevel}`;
  $('#btnMute').textContent = S.muted ? '🔇 Sonido: no' : '🔊 Sonido: sí';
  const c = claimables();
  $('#btnMissions').textContent = c ? `📜 Misiones y logros  🔴 ${c}` : '📜 Misiones y logros';
  applyStage(menuLevel);
}

function isNodeUnlocked(node, list) {
  if (node.root) return true;
  if (shopTab === 'up') return (S.up[node.req] || 0) > 0;
  return S.hammers.includes(node.req);
}

function renderMasteryTree() {
  $('#shopCoins').textContent = '$' + S.coins;
  $('#tabUp').classList.toggle('on', shopTab === 'up');
  $('#tabHam').classList.toggle('on', shopTab === 'ham');

  const list = shopTab === 'up' ? TREE_UP : TREE_HAM;
  const svg = $('#treeLines');
  const box = $('#treeNodes');
  svg.innerHTML = '';
  box.innerHTML = '';

  const map = {};
  list.forEach((n) => { map[n.id] = n; });

  // Dibujar líneas conectando nodos
  list.forEach((n) => {
    if (!n.req || !map[n.req]) return;
    const parent = map[n.req];
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', parent.x);
    line.setAttribute('y1', parent.y);
    line.setAttribute('x2', n.x);
    line.setAttribute('y2', n.y);
    const active = shopTab === 'up' ? (S.up[parent.id] || 0) > 0 : S.hammers.includes(parent.id);
    line.setAttribute('class', active ? 'tree-line active' : 'tree-line');
    svg.appendChild(line);
  });

  // Dibujar nodos
  list.forEach((n) => {
    const unlocked = isNodeUnlocked(n, list);
    const btn = document.createElement('button');
    let cls = 'tnode';
    if (n.keystone) cls += ' keystone';
    if (!unlocked) cls += ' locked';

    let icon = '🔨';
    let badge = '';
    if (shopTab === 'up') {
      const u = UPG[n.id];
      const lv = S.up[n.id] || 0;
      icon = u.icon;
      badge = `${lv}/${u.max}`;
      if (lv > 0) cls += ' owned';
      else if (unlocked) cls += ' avail';
    } else {
      const h = HAMMERS[n.id];
      const owned = S.hammers.includes(n.id);
      const eq = S.hammer === n.id;
      icon = h.icon;
      badge = eq ? 'ON' : owned ? '✔' : `$${h.cost}`;
      if (eq) cls += ' equipped';
      else if (owned) cls += ' owned';
      else if (unlocked) cls += ' avail';
    }

    if (selectedNode && selectedNode.tab === shopTab && selectedNode.id === n.id) cls += ' selected';
    btn.className = cls;
    btn.style.left = n.x + 'px';
    btn.style.top = n.y + 'px';
    btn.innerHTML = `<div class="tn-inner"><span class="tn-ic">${icon}</span><span class="tn-lv">${badge}</span></div>`;
    btn.onclick = () => {
      selectedNode = { tab: shopTab, id: n.id, unlocked };
      renderMasteryTree();
      renderNodeInspector();
    };
    box.appendChild(btn);
  });

  renderNodeInspector();
}

function renderNodeInspector() {
  const insp = $('#nodeInspector');
  if (!selectedNode || selectedNode.tab !== shopTab) {
    insp.classList.add('hidden');
    return;
  }
  insp.classList.remove('hidden');
  const { id, unlocked } = selectedNode;
  const actBtn = $('#niAction');

  if (shopTab === 'up') {
    const u = UPG[id];
    const lv = S.up[id] || 0;
    const maxed = lv >= u.max;
    const cost = upCost(id);
    $('#niIcon').textContent = u.icon;
    $('#niTitle').textContent = `${u.name} (Nv. ${lv}/${u.max})`;
    $('#niSub').textContent = u.desc;
    $('#niStat').textContent = maxed ? `Actual: ${u.val(lv)} (MÁX)` : `${u.val(lv)} → ${u.val(lv + 1)}`;

    if (!unlocked) {
      actBtn.textContent = '🔒 Bloqueado';
      actBtn.disabled = true;
    } else if (maxed) {
      actBtn.textContent = 'Completado';
      actBtn.disabled = true;
    } else {
      actBtn.textContent = `Mejorar · $${cost}`;
      actBtn.disabled = S.coins < cost;
    }
    actBtn.onclick = () => {
      if (!unlocked || maxed || S.coins < cost) return;
      S.coins -= cost;
      S.spentCoins = (S.spentCoins || 0) + cost;
      S.up[id] = lv + 1;
      ST = getStats();
      save();
      sfx.coin();
      renderMasteryTree();
    };
  } else {
    const h = HAMMERS[id];
    const owned = S.hammers.includes(id);
    const eq = S.hammer === id;
    $('#niIcon').textContent = h.icon;
    $('#niTitle').textContent = h.name;
    $('#niSub').textContent = h.desc;
    $('#niStat').textContent = eq ? 'Equipado actualmente' : owned ? 'Desbloqueado' : `Costo: $${h.cost}`;

    if (!unlocked && !owned) {
      actBtn.textContent = '🔒 Bloqueado';
      actBtn.disabled = true;
    } else if (eq) {
      actBtn.textContent = 'Equipado';
      actBtn.disabled = true;
    } else if (owned) {
      actBtn.textContent = 'Equipar';
      actBtn.disabled = false;
    } else {
      actBtn.textContent = `Forjar · $${h.cost}`;
      actBtn.disabled = S.coins < h.cost;
    }
    actBtn.onclick = () => {
      if (!owned) {
        if (!unlocked || S.coins < h.cost) return;
        S.coins -= h.cost;
        S.spentCoins = (S.spentCoins || 0) + h.cost;
        S.hammers.push(id);
      }
      S.hammer = id;
      ST = getStats();
      save();
      audio();
      sfx.impact(true); // Muestra el sonido único del martillo al equiparlo
      renderMasteryTree();
    };
  }
}

function resetMasteryTree() {
  let refund = 0;
  for (const k of Object.keys(UPG)) {
    const lv = S.up[k] || 0;
    for (let i = 0; i < lv; i++) refund += Math.round(UPG[k].base * Math.pow(UPG[k].grow, i));
    S.up[k] = 0;
  }
  for (const id of S.hammers) {
    if (id !== 'basico' && HAMMERS[id]) refund += HAMMERS[id].cost;
  }
  S.hammers = ['basico'];
  S.hammer = 'basico';
  S.spentCoins = 0;
  if (refund <= 0) {
    toast('No hay puntos invertidos para reiniciar', 1800);
    return;
  }
  S.coins += refund;
  ST = getStats();
  save();
  sfx.coin();
  toast(`♻️ Maestría reiniciada: +$${refund} devueltos`, 2500);
  renderMasteryTree();
}

function renderMissions() {
  ensureDaily();
  $('#tabDaily').classList.toggle('on', missTab === 'daily');
  $('#tabAch').classList.toggle('on', missTab === 'ach');
  const list = $('#missList'); list.innerHTML = '';
  if (missTab === 'daily') {
    $('#streakInfo').textContent = `🔥 Racha de ingreso: ${S.streak} día${S.streak === 1 ? '' : 's'} · Nuevas misiones cada día`;
    S.daily.list.forEach((d) => {
      const m = MISSIONS.find((x) => x.id === d.id);
      const done = d.prog >= d.target;
      list.appendChild(makeRow('📜', m.text(d.target), `${Math.min(d.prog, d.target)}/${d.target} · 💰 ${d.reward}`, d.prog / d.target,
        d.claimed ? '✔' : 'Reclamar', d.claimed || !done, () => { d.claimed = true; S.coins += d.reward; save(); sfx.coin(); renderMissions(); }));
    });
  } else {
    $('#streakInfo').textContent = 'Logros permanentes';
    ACH.forEach((a) => {
      const v = statVal(a.key), done = v >= a.target, cl = !!S.claimedAch[a.id];
      list.appendChild(makeRow('🏆', a.text, `${Math.min(v, a.target)}/${a.target} · 💰 ${a.reward}`, v / a.target,
        cl ? '✔' : 'Reclamar', cl || !done, () => { S.claimedAch[a.id] = true; S.coins += a.reward; save(); sfx.coin(); renderMissions(); }));
    });
  }
}

function makeRow(icon, title, sub, pct, btnText, btnDisabled, onClick) {
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = `<div class="ic">${icon}</div><div class="info"><div class="nm"></div>${pct !== null ? '<div class="bar"><i></i></div>' : ''}<div class="vl"></div></div>`;
  row.querySelector('.nm').textContent = title;
  row.querySelector('.vl').textContent = sub;
  if (pct !== null) row.querySelector('.bar i').style.width = Math.min(100, pct * 100) + '%';
  const b = document.createElement('button'); b.className = 'buy'; b.textContent = btnText; b.disabled = btnDisabled; b.onclick = onClick;
  row.appendChild(b);
  return row;
}

let hudCache = {};
const domCache = {};
const dom = (id) => domCache[id] || (domCache[id] = document.getElementById(id));
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; dom(id).textContent = v; } }
function setStyle(id, prop, v) { const k = id + prop; if (hudCache[k] !== v) { hudCache[k] = v; dom(id).style[prop] = v; } }
function updateHud() {
  const tl = Math.ceil(L.timeLeft);
  setTxt('hTime', `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`);
  dom('hTime').classList.toggle('low', L.timeLeft <= 10 && state === 'play');
  setTxt('hLevel', (L.isBoss ? '👑 ' : '') + 'Nivel ' + L.n);
  setTxt('hCoins', '💰 ' + S.coins);
  const fill = dom('billFill');
  if (L.isBoss) {
    const b = pigs.find((p) => p.isBoss);
    const frac = b ? clamp(b.hp / b.maxHp, 0, 1) : 0;
    setStyle('billFill', 'width', Math.round(frac * 100) + '%'); fill.classList.add('boss'); fill.classList.remove('done');
    setTxt('billTxt', `${L.boss.name}  ${Math.ceil(frac * 100)}%`);
  } else {
    fill.classList.remove('boss');
    setTxt('billTxt', `Cuenta $${L.earned} / $${L.bill}`);
    setStyle('billFill', 'width', Math.round(Math.min(100, (L.earned / L.bill) * 100)) + '%'); fill.classList.toggle('done', L.paid);
  }
  const sfr = stamina / ST.maxSt;
  setStyle('stamFill', 'width', Math.round(sfr * 100) + '%');
  setStyle('stamFill', 'background', sfr > 0.5 ? '' : sfr > 0.25 ? 'linear-gradient(#ffe066,#e0a800)' : 'linear-gradient(#ff8080,#d12f2f)');
  setTxt('stamTxt', `Estamina ${Math.floor(stamina)}/${ST.maxSt}`);
  setTxt('combo', combo >= 2 ? `COMBO x${combo}` : '');
}

/* ---------------- Flujo de niveles ---------------- */
function startLevel(n) {
  clearAll();
  L = levelCfg(n); L.timeLeft = L.time; L.earned = 0; L.paid = false;
  ST = getStats(); stamina = ST.maxSt; combo = 0; comboT = 0; spawnT = 0; paused = false;
  activeEvent = null; nextEventT = rand(9, 13); setEventBanner(null);
  state = 'play'; hudCache = {};
  music.boss = L.isBoss;
  applyStage(n);
  $('#paidStamp').classList.remove('show');
  for (let i = 0; i < Math.min(3, L.maxPigs); i++) spawnPig(true);
  showPanel(null);
  if (L.isBoss) { spawnBoss(); toast(`👑 ¡Jefe: ${L.boss.name}!`, 2600); }
  else if (n === 1) toast('¡Tocá la pantalla para golpear a los chanchitos!', 3500);
  else if (n > 1 && stageIndex(n) !== stageIndex(n - 1)) toast(`Nuevo escenario: ${STAGES[stageIndex(n)].name}`, 2600);
}
function endLevel(bossWin = false) {
  state = 'result';
  activeEvent = null; setEventBanner(null);
  const win = L.isBoss ? bossWin : (bossWin || L.earned >= L.bill);
  let reward, stars = 0;
  if (win) {
    if (L.isBoss) {
      const r = L.timeLeft / L.time;
      stars = r >= 0.5 ? 3 : r >= 0.25 ? 2 : 1;
      reward = Math.round(150 + L.n * 25 + stars * 30);
    } else {
      const r = L.timeLeft / L.time;
      stars = r >= 0.45 ? 3 : r >= 0.2 ? 2 : 1;
      reward = Math.round(25 + L.n * 10 + L.timeLeft * 1.5 + stars * 10);
    }
    S.level = Math.max(S.level, L.n + 1); S.best = Math.max(S.best, L.n);
    S.stars[L.n] = Math.max(S.stars[L.n] | 0, stars);
    track('wins', 1); if (L.isBoss) track('bosses', 1);
    sfx.win();
  } else {
    reward = Math.round(L.earned * 0.4); sfx.lose();
  }
  S.coins += reward; save();
  let extra = '';
  if (win && stageIndex(L.n + 1) !== stageIndex(L.n)) extra = `\nNuevo escenario: ${STAGES[stageIndex(L.n + 1)].name}`;
  $('#resTitle').textContent = win ? (L.isBoss ? '¡Jefe derrotado!' : '¡Cuenta pagada!') : (L.isBoss ? 'El jefe ganó...' : 'No alcanzó...');
  $('#resStars').textContent = win ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '😿';
  $('#resText').textContent = (L.isBoss ? (win ? `Lo derrotaste con ${Math.ceil(L.timeLeft)} s de sobra.` : 'Se acabó el tiempo.') : (win ? `Pagaste la cuenta de $${L.bill} con ${Math.ceil(L.timeLeft)} s de sobra.` : `Juntaste $${L.earned} de $${L.bill}.`)) + extra;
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
  const isHyper = activeEvent && activeEvent.id === 'hyperStam';
  const cost = isHyper ? 0 : ST.cost;
  if (stamina < cost) {
    sfx.tired();
    const s = $('.stam'); s.classList.remove('tired'); void s.offsetWidth; s.classList.add('tired');
    return;
  }
  stamina -= cost;
  track('hits', 1);
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(plane, hitPt)) return;
  hitPt.x = clamp(hitPt.x, -4.3, 4.3); hitPt.z = clamp(hitPt.z, -7, 7);
  swingHammer(hitPt.clone());
}, { passive: false });

function goMenu() { state = 'menu'; paused = false; music.boss = false; activeEvent = null; setEventBanner(null); menuLevel = S.level; clearAll(); L = levelCfg(menuLevel); L.timeLeft = L.time; L.earned = 0; L.paid = false; refreshMenu(); showPanel('menu'); }
$('#btnPlay').onclick = () => { audio(); startLevel(menuLevel); };
$('#lvPrev').onclick = () => { menuLevel = Math.max(1, menuLevel - 1); refreshMenu(); };
$('#lvNext').onclick = () => { menuLevel = Math.min(S.level, menuLevel + 1); refreshMenu(); };
$('#btnShop').onclick = () => { prevPanel = 'menu'; selectedNode = { tab: shopTab, id: shopTab === 'up' ? 'power' : 'basico', unlocked: true }; renderMasteryTree(); showPanel('shop'); };
$('#btnResShop').onclick = () => { prevPanel = 'result'; selectedNode = { tab: shopTab, id: shopTab === 'up' ? 'power' : 'basico', unlocked: true }; renderMasteryTree(); showPanel('shop'); };
$('#btnShopBack').onclick = () => { if (prevPanel === 'result') showPanel('result'); else { refreshMenu(); showPanel('menu'); } };
$('#btnMasteryPlay').onclick = () => { audio(); startLevel(prevPanel === 'result' ? Math.min(L.n + 1, S.level) : menuLevel); };
$('#btnResetTree').onclick = () => resetMasteryTree();
$('#tabUp').onclick = () => { shopTab = 'up'; selectedNode = { tab: 'up', id: 'power', unlocked: true }; renderMasteryTree(); };
$('#tabHam').onclick = () => { shopTab = 'ham'; selectedNode = { tab: 'ham', id: 'basico', unlocked: true }; renderMasteryTree(); };
$('#niClose').onclick = () => { selectedNode = null; $('#nodeInspector').classList.add('hidden'); renderMasteryTree(); };
$('#btnMissions').onclick = () => { renderMissions(); showPanel('missions'); };
$('#btnMissBack').onclick = () => { refreshMenu(); showPanel('menu'); };
$('#tabDaily').onclick = () => { missTab = 'daily'; renderMissions(); };
$('#tabAch').onclick = () => { missTab = 'ach'; renderMissions(); };
$('#btnNext').onclick = () => startLevel(Math.min(L.n + 1, S.level));
$('#btnRetry').onclick = () => startLevel(L.n);
$('#btnResMenu').onclick = () => goMenu();
$('#btnMute').onclick = () => { audio(); S.muted = !S.muted; setMusicMuted(S.muted); save(); refreshMenu(); };
$('#btnPause').onclick = () => { if (state === 'play') { paused = true; $('#pause').classList.remove('hidden'); } };
$('#btnResume').onclick = () => { paused = false; $('#pause').classList.add('hidden'); };
$('#btnQuit').onclick = () => goMenu();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state === 'play' && !paused) { paused = true; $('#pause').classList.remove('hidden'); }
    if (actx && actx.state === 'running') actx.suspend();
  } else if (actx && actx.state === 'suspended') actx.resume();
});

/* ---------------- Bucle principal ---------------- */
function updatePigs(dt) {
  const isStampede = activeEvent && activeEvent.id === 'stampede';
  for (const p of pigs) {
    if (p.frozenT > 0) p.frozenT = Math.max(0, p.frozenT - dt);

    if (p.air) {
      p.vy -= 30 * dt; p.pos.y += p.vy * dt;
      if (p.pos.y <= 0) {
        p.pos.y = 0;
        if (p.vy < -4) { p.vy = -p.vy * 0.3; p.squash = 0.6; } else { p.vy = 0; p.air = false; }
      }
    }
    if (p.isBoss && state === 'play' && !p.air && p.frozenT <= 0) {
      p.screamT -= dt;
      if (p.screamT <= 0) { p.screamT = 9; bossScream(p); }
      const frac = p.hp / p.maxHp;
      const ph = frac < 0.25 ? 3 : frac < 0.5 ? 2 : frac < 0.75 ? 1 : 0;
      if (ph > p.phase) { p.phase = ph; spawnMinions(p, 3); toast(`¡${p.name} llama refuerzos!`, 1400); }
    }
    let moving = false;
    if (p.frozenT <= 0) {
      if (p.wait > 0) p.wait -= dt;
      else {
        const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.2) { p.wait = p.isBoss ? rand(0.1, 0.6) : rand(0.3, 1.4); p.target.set(rand(-BX, BX), 0, rand(-BZ, BZ)); }
        else {
          const rushMult = isStampede && !p.isBoss ? 1.55 : 1;
          const sp = 1.1 * p.t.speed * L.speedMult * rushMult * (1 + p.phase * 0.25);
          p.pos.x += (dx / d) * sp * dt; p.pos.z += (dz / d) * sp * dt;
          const want = Math.atan2(dx, dz);
          let da = want - p.angle; da = Math.atan2(Math.sin(da), Math.cos(da));
          p.angle += da * Math.min(1, dt * 8);
          moving = true;
        }
      }
    }
    if (p.kb.lengthSq() > 0.01) { p.pos.x += p.kb.x * dt; p.pos.z += p.kb.z * dt; p.kb.multiplyScalar(Math.max(0, 1 - dt * 6)); }
    p.pos.x = clamp(p.pos.x, -BX, BX); p.pos.z = clamp(p.pos.z, -BZ, BZ);
    p.ph += dt * 9 * p.t.speed;
    const hop = moving && !p.air ? Math.abs(Math.sin(p.ph)) * 0.1 * p.sc : 0;
    if (!p.air) p.pos.y = hop;
    p.group.rotation.y = p.angle;
    p.squash = Math.max(0, p.squash - dt * 4);
    p.group.scale.set(p.sc * (1 + p.squash * 0.25), p.sc * (1 - p.squash * 0.35), p.sc * (1 + p.squash * 0.25));
    p.hitT = Math.max(0, p.hitT - dt * 5);

    if (p.frozenT > 0) {
      for (const m of p.mats) m.emissive.setRGB(0.15, 0.45, 0.75);
    } else {
      const fl = p.hitT * 0.8 + (p.isBoss && p.phase >= 2 ? 0.12 + Math.sin(time * 8) * 0.08 : 0);
      for (const m of p.mats) m.emissive.setRGB(fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl);
    }
  }
  for (let i = 0; i < pigs.length; i++) for (let j = i + 1; j < pigs.length; j++) {
    const a = pigs[i], b = pigs[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz), min = (a.sc + b.sc) * 0.55;
    if (d > 0.001 && d < min) {
      const push = (min - d) * 0.5;
      const wa = a.isBoss ? 0.15 : 1, wb = b.isBoss ? 0.15 : 1;
      a.pos.x -= (dx / d) * push * wa; a.pos.z -= (dz / d) * push * wa;
      b.pos.x += (dx / d) * push * wb; b.pos.z += (dz / d) * push * wb;
    }
  }
}
function update(dt) {
  time += dt;
  if (!paused) {
    if (state === 'play') {
      L.timeLeft -= dt;
      const regenMult = activeEvent && activeEvent.id === 'hyperStam' ? 3 : 1;
      stamina = Math.min(ST.maxSt, stamina + ST.regen * regenMult * dt);
      if (combo > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }

      // Ciclo de eventos dinámicos durante la partida
      if (activeEvent) {
        activeEvent.left -= dt;
        if (activeEvent.left <= 0) {
          activeEvent = null;
          setEventBanner(null);
          nextEventT = rand(11, 16);
        }
      } else if (!L.isBoss && L.timeLeft > 8) {
        nextEventT -= dt;
        if (nextEventT <= 0) triggerDynamicEvent();
      }

      if (L.timeLeft <= 0) { L.timeLeft = 0; endLevel(false); }
    }
    if (state === 'play' || state === 'menu') {
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = L.isBoss ? 2.5 : (activeEvent && activeEvent.id === 'stampede' ? 0.55 : L.spawnInt);
        const normal = pigs.filter((p) => !p.isBoss).length;
        if (normal < L.maxPigs) spawnPig(false);
      }
    }
    updatePigs(dt);
    for (let i = fxs.length - 1; i >= 0; i--) {
      if (!fxs[i].update(dt)) { if (fxs[i].dispose) fxs[i].dispose(); fxs.splice(i, 1); }
    }
  }
  shake = Math.max(0, shake - dt * 1.2);
  camera.position.set(camBase.x + rand(-1, 1) * shake, camBase.y + rand(-1, 1) * shake * 0.6, camBase.z + rand(-1, 1) * shake);
  camera.lookAt(0, 0, 0.3);
  if (state === 'play' || state === 'ending') updateHud();
}
let last = performance.now();
let fpsAcc = 0, fpsFrames = 0, quality = 2;
function adaptQuality(dt) {
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc < 2) return;
  const fps = fpsFrames / fpsAcc;
  fpsAcc = 0; fpsFrames = 0;
  if (fps < 42 && quality > 0 && !paused) {
    quality--;
    if (quality === 1) { pixelCap = 1; renderer.setPixelRatio(1); renderer.setSize(window.innerWidth, window.innerHeight, false); }
    else { renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  }
}
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  adaptQuality(dt);
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

/* ---------------- Inicio ---------------- */
function dailyLogin() {
  const today = dateStr();
  if (S.lastLogin === today) return;
  const yest = dateStr(new Date(Date.now() - 864e5));
  S.streak = S.lastLogin === yest ? S.streak + 1 : 1;
  S.lastLogin = today;
  const bonus = 20 * Math.min(S.streak, 7);
  S.coins += bonus; save();
  setTimeout(() => toast(`🎁 Bonus diario (día ${S.streak}): +💰 ${bonus}`, 3200), 600);
}
resize();
ensureDaily();
dailyLogin();
refreshMenu();
showPanel('menu');
for (let i = 0; i < 5; i++) spawnPig(true);
requestAnimationFrame(loop);import * as THREE from 'three';

/* =========================================================
   A ROMPER CHANCHITOS  -  juego 3D para móviles (original)
   v3: Maestría (árbol de habilidades), martillos con skins y
       sonidos únicos, y eventos dinámicos de ida y vuelta
   ========================================================= */

const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dateStr = (d = new Date()) => d.toLocaleDateString('en-CA');

/* ---------------- Guardado ---------------- */
const SAVE_KEY = 'chanchitos_save_v1';
const defaultSave = {
  level: 1, coins: 0, best: 0, muted: false,
  up: { stamina: 0, regen: 0, power: 0, size: 0, value: 0, crit: 0, shock: 0, comboKeep: 0 },
  hammers: ['basico'], hammer: 'basico',
  spentCoins: 0,
  stars: {},
  stats: { broken: 0, earned: 0, wins: 0, bosses: 0, maxCombo: 0, hits: 0, golds: 0 },
  daily: null, claimedAch: {}, lastLogin: '', streak: 0,
};
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s) {
      return {
        ...defaultSave, ...s,
        up: { ...defaultSave.up, ...(s.up || {}) },
        stats: { ...defaultSave.stats, ...(s.stats || {}) },
        hammers: Array.isArray(s.hammers) && s.hammers.length ? s.hammers : ['basico'],
        stars: s.stars || {}, claimedAch: s.claimedAch || {},
      };
    }
  } catch (e) { /* ignore */ }
  return JSON.parse(JSON.stringify(defaultSave));
}
let S = loadSave();
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }

/* ---------------- Maestría: Mejoras y Martillos ---------------- */
const UPG = {
  power:     { icon: '🔨', name: 'Fuerza Bruta', desc: 'Cada golpe hace más daño', base: 45, grow: 1.55, max: 12, val: (l) => `${(1 + 0.5 * l).toFixed(1)}` },
  stamina:   { icon: '💪', name: 'Resistencia', desc: 'Aumenta la estamina máxima', base: 30, grow: 1.45, max: 20, val: (l) => `${100 + 15 * l}` },
  regen:     { icon: '🔋', name: 'Aliento Rápido', desc: 'La estamina vuelve más rápido', base: 35, grow: 1.45, max: 20, val: (l) => `${(7 + 1.5 * l).toFixed(1)}/s` },
  size:      { icon: '⭕', name: 'Onda Expansiva', desc: 'Golpea un área más amplia', base: 50, grow: 1.5, max: 12, val: (l) => `${(0.85 + 0.08 * l).toFixed(2)}m` },
  value:     { icon: '💰', name: 'Imán de Monedas', desc: 'Cada chanchito da más dinero', base: 45, grow: 1.5, max: 20, val: (l) => `+${20 * l}%` },
  crit:      { icon: '💥', name: 'Golpe Crítico', desc: 'Probabilidad de daño x2 y monedas extra', base: 90, grow: 1.65, max: 8, val: (l) => `${5 * l}%` },
  shock:     { icon: '🌊', name: 'Réplica Sísmica', desc: 'Aturde y empuja chanchitos fuera del área', base: 110, grow: 1.7, max: 6, val: (l) => `${15 * l}%` },
  comboKeep: { icon: '🔥', name: 'Frenesí de Combo', desc: 'El combo dura más y multiplica más rápido', base: 80, grow: 1.6, max: 8, val: (l) => `${(2 + 0.35 * l).toFixed(1)}s` },
};
const upCost = (k) => Math.round(UPG[k].base * Math.pow(UPG[k].grow, S.up[k] || 0));

const HAMMERS = {
  basico: {
    icon: '🔨', name: 'Martillo Clásico', cost: 0,
    desc: 'Acero templado y mango de roble. Sonido seco tradicional.',
    bonus: {},
  },
  juguete: {
    icon: '🎈', name: 'Martillo Chillón', cost: 350,
    desc: 'Fuelle azul y mango violeta. ¡Chilla al golpear, lanza chanchitos por el aire y saca +15% monedas extra!',
    bonus: { coin: 0.15, bounce: true },
  },
  mazo: {
    icon: '🪓', name: 'Mazo de Obra', cost: 750,
    desc: 'Cabeza ancha con refuerzos de hierro. Golpe grave y +0.16m de área.',
    bonus: { radius: 0.16 },
  },
  hielo: {
    icon: '❄️', name: 'Martillo Criogénico', cost: 1300,
    desc: 'Cristal glaciar. Gasta 2 menos de estamina y congela chanchitos cercanos.',
    bonus: { cost: -2, freeze: true },
  },
  dorado: {
    icon: '👑', name: 'Lingote Real', cost: 2100,
    desc: 'Oro macizo con rubíes. Suena como campana y otorga +45% de dinero.',
    bonus: { coin: 0.45 },
  },
  rayo: {
    icon: '⚡', name: 'Maza del Trueno', cost: 3200,
    desc: 'Núcleo arcano flotante. +1.2 fuerza, +0.12m área y descarga rayos en cadena.',
    bonus: { power: 1.2, radius: 0.12, chain: true },
  },
};

/* Árbol de Maestría: nodos y conexiones (estilo Skill Tree) */
const TREE_UP = [
  { id: 'power',     x: 390, y: 270, root: true },
  { id: 'stamina',   x: 240, y: 210, req: 'power' },
  { id: 'value',     x: 540, y: 210, req: 'power' },
  { id: 'regen',     x: 130, y: 310, req: 'stamina' },
  { id: 'size',      x: 250, y: 380, req: 'power' },
  { id: 'comboKeep', x: 530, y: 380, req: 'power' },
  { id: 'crit',      x: 650, y: 310, req: 'value', keystone: true },
  { id: 'shock',     x: 390, y: 445, req: 'size', keystone: true },
];

const TREE_HAM = [
  { id: 'basico',  x: 390, y: 120, root: true },
  { id: 'juguete', x: 230, y: 240, req: 'basico', keystone: true },
  { id: 'mazo',    x: 550, y: 240, req: 'basico' },
  { id: 'hielo',   x: 190, y: 400, req: 'juguete', keystone: true },
  { id: 'dorado',  x: 390, y: 340, req: 'mazo' },
  { id: 'rayo',    x: 590, y: 410, req: 'dorado', keystone: true },
];

function getStats() {
  const u = S.up, h = HAMMERS[S.hammer] || HAMMERS.basico, b = h.bonus;
  return {
    maxSt: 100 + 15 * (u.stamina || 0),
    regen: 7 + 1.5 * (u.regen || 0),
    power: 1 + 0.5 * (u.power || 0) + (b.power || 0),
    radius: 0.85 + 0.08 * (u.size || 0) + (b.radius || 0),
    coinMult: 1 + 0.2 * (u.value || 0) + (b.coin || 0),
    cost: Math.max(3, 10 + (b.cost || 0)),
    critChance: 0.05 * (u.crit || 0),
    shockChance: 0.15 * (u.shock || 0),
    comboDur: 2 + 0.35 * (u.comboKeep || 0),
    comboStep: 0.05 + 0.015 * (u.comboKeep || 0),
    hammerId: S.hammer,
    bonus: b,
  };
}
let ST = getStats();

/* ---------------- Escenarios y jefes ---------------- */
const STAGES = [
  { name: 'Oficina', tex: 'wood', bg: 0x120c08, floor: 0x1a110b, hemi: 0xffe8cc },
  { name: 'Cocina', tex: 'tile', bg: 0x0e1520, floor: 0x1b2633, hemi: 0xe6f2ff },
  { name: 'Taller', tex: 'concrete', bg: 0x111111, floor: 0x1d1d1f, hemi: 0xfff0d0 },
  { name: 'Casino', tex: 'felt', bg: 0x1a0510, floor: 0x2a0a1a, hemi: 0xffd9e6 },
];
const stageIndex = (n) => Math.floor((n - 1) / 10) % STAGES.length;

const BOSSES = [
  { id: 'rey', name: 'Cerdo Rey', color: 0xffc83d, metal: true, acc: 'crown', scale: 2.6 },
  { id: 'chef', name: 'Chef Panceta', color: 0xffd1dc, acc: 'chef', scale: 2.5 },
  { id: 'banquero', name: 'Banquero Tragamonedas', color: 0x5fbf7a, acc: 'monocle', scale: 2.5 },
  { id: 'mecha', name: 'Mecha-Chancho', color: 0x9aa3ad, metal: true, acc: 'antenna', scale: 2.7 },
];

function levelCfg(n) {
  const c = {
    n,
    bill: Math.round(70 * Math.pow(1.2, n - 1) + n * 30),
    time: Math.min(90, 55 + n * 2),
    maxPigs: Math.min(4 + Math.floor(n / 2), 14),
    spawnInt: 1.0,
    valueMult: 1 + 0.08 * (n - 1),
    speedMult: Math.min(1.6, 0.9 + 0.03 * n),
    isBoss: n % 5 === 0,
  };
  if (c.isBoss) {
    c.time = 75; c.maxPigs = 3; c.bill = 0;
    c.boss = BOSSES[(n / 5 - 1) % BOSSES.length];
    c.bossHp = Math.round(20 + n * 4);
  }
  return c;
}

/* Tipos de chanchito (todos originales, procedurales) */
const TYPES = [
  { id: 'rosa',     color: 0xf4a3b0, hp: 1, value: 4,  speed: 1.0, scale: 1.0,  minLevel: 1,  w: 10 },
  { id: 'celeste',  color: 0x8fd3f4, hp: 2, value: 12,  speed: 1.1, scale: 1.0,  minLevel: 2,  w: 6, acc: 'bow' },
  { id: 'energia',  color: 0xfff176, hp: 1, value: 10,  speed: 1.2, scale: 0.9,  minLevel: 3,  w: 1.6, acc: 'halo', special: 'energy' },
  { id: 'verde',    color: 0x9be39b, hp: 2, value: 15,  speed: 1.4, scale: 1.0,  minLevel: 3,  w: 6, acc: 'glasses' },
  { id: 'naranja',  color: 0xffa94d, hp: 1, value: 20,  speed: 2.3, scale: 0.7,  minLevel: 4,  w: 4 },
  { id: 'violeta',  color: 0xc3a2f0, hp: 3, value: 25,  speed: 1.0, scale: 1.05, minLevel: 5,  w: 4, acc: 'tophat' },
  { id: 'fiesta',   color: 0xff8fd0, hp: 2, value: 30,  speed: 1.6, scale: 0.95, minLevel: 6,  w: 3, acc: 'party' },
  { id: 'dorado',   color: 0xffd24a, hp: 4, value: 60,  speed: 1.2, scale: 1.0,  minLevel: 7,  w: 2, acc: 'crown', metal: true },
  { id: 'bomba',    color: 0x3a3a3a, hp: 1, value: 35,  speed: 1.3, scale: 1.0,  minLevel: 8,  w: 2, acc: 'fuse', special: 'bomb' },
  { id: 'gigante',  color: 0xf08080, hp: 8, value: 90,  speed: 0.6, scale: 1.6,  minLevel: 9,  w: 2 },
  { id: 'diamante', color: 0x9ff3ff, hp: 5, value: 150, speed: 1.8, scale: 1.0,  minLevel: 12, w: 1, acc: 'crown', metal: true },
];
function pickType(n) {
  const el = TYPES.filter((t) => t.minLevel <= n);
  let tot = 0; el.forEach((t) => (tot += t.w));
  let r = Math.random() * tot;
  for (const t of el) { r -= t.w; if (r <= 0) return t; }
  return el[0];
}
const isGold = (t) => t.id === 'dorado' || t.id === 'diamante';

/* ---------------- Misiones y logros ---------------- */
const MISSIONS = [
  { id: 'break', metric: 'broken', text: (n) => `Rompé ${n} chanchitos`, tiers: [[15, 40], [30, 80], [60, 140]] },
  { id: 'earn', metric: 'earned', text: (n) => `Juntá $${n} en total`, tiers: [[200, 40], [600, 90], [1500, 170]] },
  { id: 'combo', metric: 'maxCombo', max: true, text: (n) => `Lográ un combo de x${n}`, tiers: [[3, 40], [5, 80], [7, 140]] },
  { id: 'wins', metric: 'wins', text: (n) => `Ganá ${n} nivel${n > 1 ? 'es' : ''}`, tiers: [[1, 40], [3, 90], [5, 150]] },
  { id: 'hits', metric: 'hits', text: (n) => `Dá ${n} martillazos`, tiers: [[30, 30], [60, 60], [120, 110]] },
  { id: 'golds', metric: 'golds', text: (n) => `Rompé ${n} chanchito${n > 1 ? 's' : ''} dorado${n > 1 ? 's' : ''} o de diamante`, tiers: [[1, 50], [3, 100], [5, 170]], minBest: 6 },
  { id: 'boss', metric: 'bosses', text: (n) => `Derrotá ${n} jefe${n > 1 ? 's' : ''}`, tiers: [[1, 120], [1, 160], [2, 260]], minBest: 4 },
];
const ACH = [];
[[ 'broken', 'Rompé', 'chanchitos', [50, 250, 1000, 5000], [60, 200, 600, 2000]],
 [ 'earned', 'Juntá', 'de dinero', [1000, 10000, 100000], [100, 500, 3000]],
 [ 'wins', 'Ganá', 'niveles', [5, 20, 50], [80, 250, 700]],
 [ 'bosses', 'Derrotá', 'jefes', [1, 5, 15], [150, 500, 1500]],
 [ 'maxCombo', 'Combo de', '', [6, 10], [150, 400]],
 [ 'golds', 'Rompé', 'dorados o de diamante', [10, 50], [200, 800]],
 [ 'best', 'Llegá al nivel', '', [10, 20, 30], [200, 600, 1500]],
].forEach(([key, a, b, targets, rewards]) => {
  targets.forEach((t, i) => ACH.push({ id: key + t, key, target: t, reward: rewards[i], text: `${a} ${t} ${b}`.trim() }));
});
const statVal = (key) => (key === 'best' ? S.best : S.stats[key] | 0);

function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function ensureDaily() {
  const today = dateStr();
  if (S.daily && S.daily.date === today) return;
  let seed = hashStr(today);
  const pool = MISSIONS.filter((m) => !m.minBest || S.best >= m.minBest);
  const list = [];
  const tier = clamp(Math.floor(S.best / 10), 0, 2);
  while (list.length < 3 && pool.length) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const m = pool.splice(seed % pool.length, 1)[0];
    const [target, reward] = m.tiers[tier];
    list.push({ id: m.id, target, reward, prog: 0, claimed: false });
  }
  S.daily = { date: today, list };
  save();
}
function track(metric, amount = 1, isMax = false) {
  ensureDaily();
  if (isMax) S.stats[metric] = Math.max(S.stats[metric] | 0, amount);
  else S.stats[metric] = (S.stats[metric] | 0) + amount;
  for (const d of S.daily.list) {
    const m = MISSIONS.find((x) => x.id === d.id);
    if (m.metric !== metric || d.claimed) continue;
    const before = d.prog;
    d.prog = isMax ? Math.max(d.prog, amount) : d.prog + amount;
    if (before < d.target && d.prog >= d.target) toast('📜 ¡Misión completada! Reclamala en Misiones', 2500);
  }
}
function claimables() {
  ensureDaily();
  let n = 0;
  S.daily.list.forEach((d) => { if (!d.claimed && d.prog >= d.target) n++; });
  ACH.forEach((a) => { if (!S.claimedAch[a.id] && statVal(a.key) >= a.target) n++; });
  return n;
}

/* ---------------- Audio (sintetizado + sonidos únicos por martillo) ---------------- */
let actx = null;
function audio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { actx = new AC(); startMusic(); }
  }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}

/* ---------------- Música tranquila (original, sintetizada) ---------------- */
const music = { gain: null, timer: null, next: 0, step: 0, boss: false };
const CHORDS_CALM = [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]];
const CHORDS_BOSS = [[220.0, 261.63, 329.63], [174.61, 207.65, 261.63], [196.0, 233.08, 293.66], [164.81, 196.0, 246.94]];
const ARP = [0, 1, 2, 1, 2, 1, 0, 1];
function mNote(freq, t, dur, type, vol) {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.06, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(music.gain);
  o.start(t); o.stop(t + dur + 0.05);
}
function musicTick() {
  if (!actx || S.muted || actx.state !== 'running') return;
  const stepDur = music.boss ? 0.26 : 0.4;
  if (music.next < actx.currentTime) music.next = actx.currentTime + 0.05;
  while (music.next < actx.currentTime + 0.5) {
    const chords = music.boss ? CHORDS_BOSS : CHORDS_CALM;
    const ch = chords[Math.floor(music.step / 8) % 4];
    const i = music.step % 8, t = music.next;
    if (i === 0) {
      ch.forEach((f) => mNote(f, t, stepDur * 8.5, 'sine', 0.05));
      mNote(ch[0] / 2, t, stepDur * 4, 'sine', 0.09);
    }
    if (i === 4) mNote(ch[0] / 2, t, stepDur * 3, 'sine', 0.06);
    mNote(ch[ARP[i]] * 2, t, stepDur * 1.6, 'triangle', music.boss ? 0.05 : 0.04);
    if (i === 6 && !music.boss) mNote(ch[2] * 4, t, stepDur * 2, 'sine', 0.022);
    music.step++; music.next += stepDur;
  }
}
function startMusic() {
  if (!actx || music.timer) return;
  music.gain = actx.createGain();
  music.gain.gain.value = S.muted ? 0 : 0.7;
  music.gain.connect(actx.destination);
  music.timer = setInterval(musicTick, 120);
}
function setMusicMuted(m) { if (music.gain) music.gain.gain.value = m ? 0 : 0.7; }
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

/* Sonidos específicos por martillo (swing + impacto) */
const HAMMER_SFX = {
  basico: {
    swing: () => noise(0.12, 0.12, 1500),
    impact: (hit) => {
      if (hit) { tone(150, 0.14, 'square', 0.2, -85); noise(0.08, 0.24, 350); }
      else tone(95, 0.12, 'sine', 0.24, -40);
    },
  },
  juguete: {
    swing: () => tone(520, 0.11, 'sine', 0.12, 380),
    impact: (hit) => {
      // Chirrido clásico de martillo de juguete ("squeak-squeak!")
      tone(980, 0.11, 'sine', 0.26, 620);
      tone(1320, 0.13, 'triangle', 0.22, -450, 0.09);
      if (hit) tone(1680, 0.09, 'sine', 0.16, 300, 0.18);
    },
  },
  mazo: {
    swing: () => { noise(0.16, 0.16, 700); tone(120, 0.14, 'sine', 0.12, -50); },
    impact: (hit) => {
      tone(72, 0.24, 'triangle', 0.34, -38);
      noise(0.14, 0.32, 220);
      if (hit) tone(190, 0.1, 'square', 0.15, -90);
    },
  },
  hielo: {
    swing: () => tone(1400, 0.12, 'sine', 0.09, 600),
    impact: (hit) => {
      tone(2200, 0.14, 'sine', 0.18, -700);
      tone(3100, 0.11, 'triangle', 0.14, -900, 0.03);
      noise(0.12, hit ? 0.28 : 0.16, 3200);
    },
  },
  dorado: {
    swing: () => tone(880, 0.1, 'triangle', 0.1, 220),
    impact: (hit) => {
      tone(1046, 0.22, 'sine', 0.22, 0);
      tone(1568, 0.28, 'triangle', 0.18, 0, 0.04);
      if (hit) tone(2093, 0.25, 'sine', 0.15, 0, 0.09);
    },
  },
  rayo: {
    swing: () => { tone(300, 0.12, 'sawtooth', 0.12, 900); noise(0.1, 0.14, 2400); },
    impact: (hit) => {
      noise(0.22, 0.36, 1800);
      tone(110, 0.25, 'sawtooth', 0.26, -70);
      if (hit) tone(760, 0.16, 'square', 0.18, -420, 0.03);
    },
  },
};

const sfx = {
  swing: () => (HAMMER_SFX[S.hammer] || HAMMER_SFX.basico).swing(),
  impact: (hit) => (HAMMER_SFX[S.hammer] || HAMMER_SFX.basico).impact(hit),
  break: () => { noise(0.28, 0.4, 1200); tone(900, 0.12, 'triangle', 0.15, -400); },
  coin: () => { tone(1200, 0.08, 'square', 0.08); tone(1800, 0.12, 'square', 0.08, 0, 0.07); },
  tired: () => tone(110, 0.2, 'sawtooth', 0.15, -30),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.2, 0, i * 0.12)),
  lose: () => [400, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.15, 0, i * 0.15)),
  paid: () => { tone(660, 0.12, 'square', 0.15); tone(990, 0.25, 'square', 0.15, 0, 0.1); },
  scream: () => { tone(220, 0.6, 'sawtooth', 0.28, -150); noise(0.5, 0.25, 200); },
  boom: () => { noise(0.45, 0.5, 120); tone(70, 0.4, 'sine', 0.35, -30); },
  power: () => [600, 800, 1000, 1300].forEach((f, i) => tone(f, 0.1, 'triangle', 0.15, 0, i * 0.05)),
  event: () => [440, 554, 659, 880].forEach((f, i) => tone(f, 0.11, 'triangle', 0.14, 0, i * 0.06)),
};
const vibrate = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } };

/* ---------------- Escena ---------------- */
const canvas = $('#c');
const DPR = window.devicePixelRatio || 1;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: DPR < 2, powerPreference: 'high-performance' });
let pixelCap = Math.min(DPR, 1.5);
renderer.setPixelRatio(pixelCap);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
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

const hemi = new THREE.HemisphereLight(0xffe8cc, 0x221108, 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
sun.position.set(-5, 12, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 40;
scene.add(sun);

/* Texturas de mesa por escenario */
function mkTex(draw) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const TEX_MAKERS = {
  wood: () => mkTex((x) => {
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
  }),
  tile: () => mkTex((x) => {
    const s = 64;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#e9f1f7' : '#a9c9e0'; x.fillRect(i * s, j * s, s, s); }
    x.strokeStyle = '#7e98ad'; x.lineWidth = 3;
    for (let i = 0; i <= 8; i++) {
      x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 512); x.stroke();
      x.beginPath(); x.moveTo(0, i * s); x.lineTo(512, i * s); x.stroke();
    }
  }),
  concrete: () => mkTex((x) => {
    x.fillStyle = '#6d6f73'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3000; i++) {
      const g = 90 + Math.random() * 60 | 0;
      x.fillStyle = `rgba(${g},${g},${g + 4},.35)`;
      x.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512);
    x.beginPath(); x.moveTo(256, 0); x.lineTo(256, 512); x.stroke();
  }),
  felt: () => mkTex((x) => {
    x.fillStyle = '#0f6b3a'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,${60 + Math.random() * 60 | 0},30,.25)`; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
    x.strokeStyle = 'rgba(255,215,90,.55)'; x.lineWidth = 4;
    x.beginPath(); x.arc(256, 256, 180, 0, Math.PI * 2); x.stroke();
    x.strokeRect(20, 20, 472, 472);
  }),
};
const texCache = {};
const getTex = (k) => texCache[k] || (texCache[k] = TEX_MAKERS[k]());

const table = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.6, 15.4), new THREE.MeshStandardMaterial({ map: getTex('wood'), roughness: 0.8 }));
table.position.y = -0.3; table.receiveShadow = true; scene.add(table);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x1a110b }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true; scene.add(floor);

/* Utilidades de mallas */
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
  yellow: new THREE.MeshStandardMaterial({ color: 0xffe14d, roughness: 0.5, emissive: 0x554400 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.3, metalness: 0.8 }),
};
function mesh(geo, mat, sx, sy, sz, x, y, z, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = cast;
  return m;
}
const stdMat = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

/* Accesorios de escenario (props) */
const propGroups = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); scene.add(g); return g; });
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
  m.position.set(x, 0.02, z); m.rotation.y = rot; m.receiveShadow = true; m.castShadow = true; propGroups[0].add(m);
}
// Oficina
addPaper(-3.95, 5.4, 0.4, 'FACTURA');
addPaper(-3.9, -4.8, -0.3, 'LUZ');
addPaper(3.95, 2.6, 0.15, 'AGUA');
{
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.55, 20), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 }));
  cup.position.y = 0.28; cup.castShadow = true; g.add(cup);
  const cof = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshStandardMaterial({ color: 0x2b1608 }));
  cof.rotation.x = -Math.PI / 2; cof.position.y = 0.55; g.add(cof);
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }));
  h.position.set(0.45, 0.3, 0); g.add(h);
  g.position.set(3.9, 0, -5.9); propGroups[0].add(g);
}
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
  g.position.set(3.9, 0, 5.9); g.rotation.y = -0.2; propGroups[0].add(g);
}
// Cocina
{
  const g = propGroups[1];
  g.add(mesh(GEO.cyl, stdMat(0x9aa0a8, 0.3, 0.7), 0.5, 0.55, 0.5, 3.95, 0.28, -5.7));
  g.add(mesh(GEO.box, stdMat(0x2a2a2a), 0.55, 0.08, 0.1, 4.55, 0.4, -5.7));
  g.add(mesh(GEO.box, stdMat(0xd9a867, 0.8), 1.5, 0.1, 2.1, -3.95, 0.05, 4.9));
  [[-3.8, 3.5], [-4.2, 3.2], [3.9, 4.6]].forEach(([x, z]) => g.add(mesh(GEO.sphere, stdMat(0xe53935, 0.4), 0.24, 0.22, 0.24, x, 0.22, z)));
  g.add(mesh(GEO.cyl, stdMat(0xfff3d0, 0.5), 0.45, 0.05, 0.45, 3.9, 0.03, 3));
}
// Taller
{
  const g = propGroups[2];
  [[3.95, -5.5], [-4.0, 5.5], [-4.1, -4.9]].forEach(([x, z]) => {
    g.add(mesh(GEO.cyl, stdMat(0xc0392b, 0.5, 0.3), 0.45, 1.0, 0.45, x, 0.5, z));
    g.add(mesh(GEO.cyl, stdMat(0x222222, 0.5), 0.47, 0.08, 0.47, x, 0.6, z, false));
  });
  g.add(mesh(GEO.box, stdMat(0xf08a00, 0.5), 1.3, 0.55, 0.8, 3.9, 0.28, 5.7));
  g.add(mesh(GEO.box, stdMat(0x333333, 0.5), 0.5, 0.05, 0.12, 3.9, 0.58, 5.7, false));
}
// Casino
{
  const g = propGroups[3];
  const stack = (x, z, color, n) => { for (let i = 0; i < n; i++) g.add(mesh(GEO.cyl, stdMat(color, 0.4), 0.38, 0.09, 0.38, x, 0.05 + i * 0.1, z)); };
  stack(3.95, -5.6, 0xd32f2f, 6); stack(3.2, -6.2, 0x1976d2, 4); stack(-4.0, 5.6, 0x212121, 7); stack(-3.3, 6.2, 0xd32f2f, 3);
  g.add(mesh(GEO.box, stdMat(0xffffff, 0.3), 0.5, 0.5, 0.5, -4.0, 0.25, -5.2));
  g.add(mesh(GEO.box, stdMat(0xffffff, 0.3), 0.5, 0.5, 0.5, 3.9, 0.25, 4.8)).rotation.y = 0.6;
}
let curStage = -1;
function applyStage(n) {
  const i = stageIndex(n);
  if (i === curStage) return;
  curStage = i;
  const st = STAGES[i];
  table.material.map = getTex(st.tex); table.material.needsUpdate = true;
  scene.background.set(st.bg); floor.material.color.set(st.floor); hemi.color.set(st.hemi);
  propGroups.forEach((g, k) => { g.visible = k === i; });
}

/* ---------------- Chanchitos 3D ---------------- */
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

  const addTopHat = () => {
    group.add(mesh(GEO.cyl, MAT.black, 0.22, 0.32, 0.22, 0, 1.17, 0.02));
    group.add(mesh(GEO.cyl, MAT.black, 0.34, 0.04, 0.34, 0, 1.0, 0.02));
    group.add(mesh(GEO.cyl, MAT.red, 0.225, 0.07, 0.225, 0, 1.06, 0.02, false));
  };
  switch (t.acc) {
    case 'bow': {
      const mt = new THREE.MeshStandardMaterial({ color: 0xff3d7f, roughness: 0.5 });
      const a = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, -0.12, 1.0, 0.22); a.rotation.z = Math.PI / 2; group.add(a);
      const b = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, 0.12, 1.0, 0.22); b.rotation.z = -Math.PI / 2; group.add(b);
      group.add(mesh(GEO.sphere, mt, 0.07, 0.07, 0.07, 0, 1.0, 0.22));
      break;
    }
    case 'glasses': {
      for (const sx of [-1, 1]) group.add(mesh(GEO.torus, MAT.black, 0.1, 0.1, 0.1, sx * 0.2, 0.78, 0.6, false));
      const br = mesh(GEO.cyl, MAT.black, 0.012, 0.12, 0.012, 0, 0.78, 0.6, false); br.rotation.z = Math.PI / 2; group.add(br);
      break;
    }
    case 'tophat': addTopHat(); break;
    case 'monocle': {
      addTopHat();
      group.add(mesh(GEO.torus, MAT.gold, 0.13, 0.13, 0.13, 0.2, 0.78, 0.62, false));
      const ch = mesh(GEO.cyl, MAT.gold, 0.012, 0.3, 0.012, 0.32, 0.6, 0.6, false); ch.rotation.z = 0.2; group.add(ch);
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
    case 'chef': {
      group.add(mesh(GEO.cyl, MAT.white, 0.26, 0.22, 0.26, 0, 1.08, 0.02));
      [[0, 0], [0.16, 0.08], [-0.16, 0.08], [0.08, -0.14], [-0.08, -0.14]].forEach(([x, z]) => group.add(mesh(GEO.sphere, MAT.white, 0.16, 0.16, 0.16, x, 1.3, z + 0.02)));
      break;
    }
    case 'antenna': {
      group.add(mesh(GEO.cyl, MAT.steel, 0.02, 0.4, 0.02, 0, 1.2, 0));
      group.add(mesh(GEO.sphere, MAT.red, 0.07, 0.07, 0.07, 0, 1.42, 0));
      group.add(mesh(GEO.box, MAT.steel, 0.12, 0.12, 0.3, -0.5, 0.6, 0.05));
      group.add(mesh(GEO.box, MAT.steel, 0.12, 0.12, 0.3, 0.5, 0.6, 0.05));
      break;
    }
    case 'fuse': {
      group.add(mesh(GEO.cyl, MAT.black, 0.025, 0.25, 0.025, 0, 1.12, 0));
      group.add(mesh(GEO.sphere, MAT.yellow, 0.06, 0.06, 0.06, 0, 1.27, 0));
      group.add(mesh(GEO.box, MAT.red, 0.3, 0.07, 0.3, 0, 0.78, 0.0, false));
      break;
    }
    case 'halo': {
      const h = mesh(GEO.torus, MAT.yellow, 0.3, 0.3, 0.3, 0, 1.3, 0, false); h.rotation.x = Math.PI / 2; group.add(h);
      break;
    }
    default: break;
  }
  return { group, mats };
}

/* ---------------- Estado del juego y eventos dinámicos ---------------- */
const BX = 3.4, BZ = 5.5;
const pigs = [];
const fxs = [];
let state = 'menu';
let paused = false;
let L = levelCfg(S.level);
L.timeLeft = L.time; L.earned = 0; L.paid = false;
let stamina = ST.maxSt;
let time = 0, spawnT = 0, shake = 0, combo = 0, comboT = 0;
let menuLevel = S.level;
let shopTab = 'up';
let selectedNode = null;
let missTab = 'daily';
let prevPanel = 'menu';

/* Eventos dinámicos de "ida y vuelta" en cada nivel */
const LEVEL_EVENTS = [
  { id: 'goldRush', label: '✨ ¡FIEBRE DORADA! Chanchitos valiosos', cls: 'gold', dur: 7 },
  { id: 'stampede', label: '💨 ¡ESTAMPIDA! Chanchitos acelerados', cls: 'rush', dur: 7 },
  { id: 'hyperStam', label: '⚡ ¡HORA FELIZ! Estamina al máximo', cls: 'hyper', dur: 6.5 },
  { id: 'taxCollector', label: '🎩 ¡COBRADOR VIP! Rompelo por bono x3', cls: 'gold', dur: 8 },
];
let activeEvent = null;
let nextEventT = 11;

function setEventBanner(ev) {
  const el = $('#eventBanner');
  if (!ev) {
    el.className = '';
    el.textContent = '';
    return;
  }
  el.textContent = ev.label;
  el.className = `show ${ev.cls}`;
}

function triggerDynamicEvent() {
  if (state !== 'play' || L.isBoss) return;
  const ev = LEVEL_EVENTS[Math.floor(Math.random() * LEVEL_EVENTS.length)];
  activeEvent = { ...ev, left: ev.dur };
  setEventBanner(activeEvent);
  sfx.event();

  if (ev.id === 'goldRush') {
    const goldType = TYPES.find((t) => t.id === 'dorado') || TYPES[0];
    for (let i = 0; i < 3; i++) spawnPig(false, goldType);
  } else if (ev.id === 'stampede') {
    for (let i = 0; i < 4; i++) spawnPig(false, TYPES.find((t) => t.id === 'naranja') || TYPES[0]);
  } else if (ev.id === 'hyperStam') {
    stamina = ST.maxSt;
  } else if (ev.id === 'taxCollector') {
    const vip = spawnPig(false, {
      id: 'vip', color: 0xffd24a, hp: 5, value: Math.round(35 + L.n * 12),
      speed: 1.75, scale: 1.35, minLevel: 1, w: 0, acc: 'tophat', metal: true, special: 'vip',
    });
    popText(vip.pos, '🎩 ¡VIP!');
  }
}

function spawnPig(initial = false, typeOverride = null, at = null) {
  const t = typeOverride || pickType(L.n);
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
    isBoss: false, phase: 0, screamT: 7,
    frozenT: 0,
  };
  if (at) p.pos.set(clamp(at.x, -BX, BX), 4, clamp(at.z, -BZ, BZ));
  else p.pos.set(rand(-BX + 0.5, BX - 0.5), initial ? 0 : 5, rand(-BZ + 0.5, BZ - 0.5));
  group.rotation.y = p.angle;
  scene.add(group);
  pigs.push(p);
  return p;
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
function spawnBoss() {
  const b = L.boss;
  const p = spawnPig(false, { id: b.id, color: b.color, metal: b.metal, acc: b.acc, hp: L.bossHp, value: 100, speed: 0.8, scale: b.scale, minLevel: 1, w: 0 }, new THREE.Vector3(0, 0, 0));
  p.isBoss = true; p.name = b.name; p.screamT = 8;
  p.pos.set(0, 6, -1);
  return p;
}
function spawnMinions(from, k = 3) {
  for (let i = 0; i < k; i++) {
    if (pigs.length >= 12) break;
    const a = rand(0, Math.PI * 2);
    spawnPig(false, TYPES[0], new THREE.Vector3(from.pos.x + Math.cos(a) * 1.8, 0, from.pos.z + Math.sin(a) * 1.8));
  }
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
function spawnShards(p, n = 12) {
  const mat = new THREE.MeshStandardMaterial({ color: p.t.color, roughness: 0.5, metalness: p.t.metal ? 0.6 : 0 });
  const parts = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(shardGeo, mat);
    const s = rand(0.6, 1.5) * p.sc;
    m.scale.set(s, s, s);
    m.position.copy(p.pos); m.position.y += 0.5 * p.sc;
    scene.add(m);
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
function spawnCoins(pos, n) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(coinGeo, MAT.gold);
    m.position.copy(pos); m.position.y += 0.6; scene.add(m);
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
function spawnRing(x, z, r, color = 0xffe9b0) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.04, z); scene.add(m);
  let a = 0;
  fxs.push({
    update(dt) { a += dt; const k = a / 0.4; m.scale.setScalar(1 + k * r * 2.2); m.material.opacity = 0.8 * (1 - k); return k < 1; },
    dispose() { scene.remove(m); m.geometry.dispose(); m.material.dispose(); },
  });
}
function spawnBolt(from, to) {
  const pts = [new THREE.Vector3(from.x, 0.7, from.z), new THREE.Vector3((from.x + to.x) / 2 + rand(-0.4, 0.4), 1.3, (from.z + to.z) / 2 + rand(-0.4, 0.4)), new THREE.Vector3(to.x, 0.7, to.z)];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: 0xb794f4, transparent: true, opacity: 1 });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  let age = 0;
  fxs.push({
    update(dt) { age += dt; mat.opacity = 1 - age / 0.25; return age < 0.25; },
    dispose() { scene.remove(line); geo.dispose(); mat.dispose(); },
  });
}

/* ---------------- Modelos 3D detallados por martillo ---------------- */
function hammerModel() {
  const g = new THREE.Group();
  const mats = [];
  const reg = (m) => { mats.push(m); return m; };

  switch (S.hammer) {
    case 'juguete': {
      // Martillo de juguete de la imagen: mango violeta esculpido, cuello amarillo acanalado y fuelles azules corrugados
      const purple = reg(new THREE.MeshStandardMaterial({ color: 0x7b64d8, roughness: 0.38 }));
      const yellow = reg(new THREE.MeshStandardMaterial({ color: 0xffdf1a, roughness: 0.3 }));
      const blue = reg(new THREE.MeshStandardMaterial({ color: 0x1b9ce5, roughness: 0.32 }));
      const lightBlue = reg(new THREE.MeshStandardMaterial({ color: 0x56bcf5, roughness: 0.35 }));

      // Pomo inferior y mango violeta ergonómico
      g.add(mesh(GEO.sphere, purple, 0.16, 0.15, 0.16, 0, 2.75, 0));
      g.add(mesh(GEO.cyl, purple, 0.12, 1.5, 0.11, 0, 1.95, 0));
      g.add(mesh(GEO.sphere, purple, 0.15, 0.22, 0.13, 0, 1.32, 0));
      // Cuello amarillo con nervaduras
      g.add(mesh(GEO.box, yellow, 0.28, 0.42, 0.22, 0, 0.98, 0));
      for (const rx of [-0.08, 0, 0.08]) {
        g.add(mesh(GEO.box, purple, 0.025, 0.3, 0.24, rx, 0.98, 0, false));
      }
      // Tambor central amarillo + cúpula superior
      const drum = mesh(GEO.cyl, yellow, 0.34, 0.56, 0.34, 0, 0.42, 0);
      drum.rotation.z = Math.PI / 2;
      g.add(drum);
      g.add(mesh(GEO.sphere, yellow, 0.2, 0.18, 0.2, 0, 0.74, 0));

      // Fuelles azules corrugados a ambos lados
      for (const side of [-1, 1]) {
        const collar = mesh(GEO.cyl, lightBlue, 0.39, 0.07, 0.39, side * 0.31, 0.42, 0);
        collar.rotation.z = Math.PI / 2;
        g.add(collar);
        for (let r = 0; r < 5; r++) {
          const rad = 0.37 - r * 0.014;
          const ring = mesh(GEO.cyl, r % 2 === 0 ? blue : lightBlue, rad, 0.085, rad, side * (0.38 + r * 0.085), 0.42, 0);
          ring.rotation.z = Math.PI / 2;
          g.add(ring);
        }
      }
      break;
    }

    case 'mazo': {
      // Mazo de carpintero / obra con refuerzos metálicos
      const wood = reg(new THREE.MeshStandardMaterial({ color: 0x7a4922, roughness: 0.75 }));
      const headWood = reg(new THREE.MeshStandardMaterial({ color: 0xa66b38, roughness: 0.65 }));
      const iron = reg(new THREE.MeshStandardMaterial({ color: 0x454a52, roughness: 0.4, metalness: 0.75 }));
      g.add(mesh(GEO.cyl, wood, 0.09, 2.7, 0.09, 0, 1.65, 0));
      g.add(mesh(GEO.box, headWood, 1.35, 0.68, 0.62, 0, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.14, 0.72, 0.66, 0.62, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.14, 0.72, 0.66, -0.62, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.24, 0.72, 0.66, 0, 0.36, 0, false));
      break;
    }

    case 'hielo': {
      // Martillo criogénico con cristales y púas de hielo
      const shaft = reg(new THREE.MeshStandardMaterial({ color: 0x4b779e, roughness: 0.35, metalness: 0.5 }));
      const ice = reg(new THREE.MeshStandardMaterial({ color: 0x7be0ff, roughness: 0.18, metalness: 0.2, emissive: 0x104060 }));
      const frost = reg(new THREE.MeshStandardMaterial({ color: 0xe8fbff, roughness: 0.2, emissive: 0x225577 }));
      g.add(mesh(GEO.cyl, shaft, 0.075, 2.6, 0.075, 0, 1.6, 0));
      g.add(mesh(GEO.box, ice, 1.05, 0.56, 0.54, 0, 0.32, 0));
      for (const sx of [-1, 1]) {
        const spike = mesh(GEO.cone, frost, 0.26, 0.34, 0.26, sx * 0.66, 0.32, 0);
        spike.rotation.z = -sx * Math.PI / 2;
        g.add(spike);
      }
      g.add(mesh(GEO.cone, frost, 0.14, 0.28, 0.14, 0, 0.72, 0));
      break;
    }

    case 'dorado': {
      // Lingote Real dorado con corona y rubíes incrustados
      const gold = reg(new THREE.MeshStandardMaterial({ color: 0xffc82e, roughness: 0.22, metalness: 0.85, emissive: 0x3b2400 }));
      const velvet = reg(new THREE.MeshStandardMaterial({ color: 0x9b1b30, roughness: 0.5 }));
      const ruby = reg(new THREE.MeshStandardMaterial({ color: 0xff2a55, roughness: 0.15, emissive: 0x550011 }));
      g.add(mesh(GEO.cyl, velvet, 0.085, 2.6, 0.085, 0, 1.6, 0));
      g.add(mesh(GEO.sphere, gold, 0.14, 0.14, 0.14, 0, 2.88, 0));
      const head = mesh(GEO.cyl, gold, 0.34, 1.15, 0.34, 0, 0.35, 0);
      head.rotation.z = Math.PI / 2;
      g.add(head);
      for (const sx of [-0.58, 0.58]) {
        const cap = mesh(GEO.cyl, gold, 0.38, 0.1, 0.38, sx, 0.35, 0);
        cap.rotation.z = Math.PI / 2;
        g.add(cap);
      }
      g.add(mesh(GEO.sphere, ruby, 0.11, 0.11, 0.11, 0, 0.35, 0.34, false));
      g.add(mesh(GEO.sphere, ruby, 0.11, 0.11, 0.11, 0, 0.35, -0.34, false));
      break;
    }

    case 'rayo': {
      // Maza del Trueno con núcleo energético y anillos orbitales
      const darkMetal = reg(new THREE.MeshStandardMaterial({ color: 0x2c2447, roughness: 0.3, metalness: 0.8 }));
      const arcane = reg(new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.2, emissive: 0x3b178a }));
      const spark = reg(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, emissive: 0x0ea5e9 }));
      g.add(mesh(GEO.cyl, darkMetal, 0.08, 2.7, 0.08, 0, 1.65, 0));
      g.add(mesh(GEO.box, darkMetal, 1.15, 0.62, 0.58, 0, 0.34, 0));
      g.add(mesh(GEO.sphere, arcane, 0.34, 0.34, 0.34, 0, 0.34, 0));
      const ring1 = mesh(GEO.torus, spark, 0.44, 0.44, 0.44, 0, 0.34, 0, false);
      ring1.rotation.y = Math.PI / 2;
      g.add(ring1);
      break;
    }

    default: {
      // Martillo clásico
      const wood = reg(new THREE.MeshStandardMaterial({ color: 0xc98a3d, roughness: 0.7 }));
      const steel = reg(new THREE.MeshStandardMaterial({ color: 0x6b6f77, roughness: 0.35, metalness: 0.6 }));
      const light = reg(new THREE.MeshStandardMaterial({ color: 0xd8dbe0, roughness: 0.3, metalness: 0.6 }));
      g.add(mesh(GEO.cyl, wood, 0.08, 2.6, 0.08, 0, 1.6, 0));
      g.add(mesh(GEO.box, steel, 1.0, 0.55, 0.5, 0, 0.295, 0));
      g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, 0.5, 0.295, 0, false));
      g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, -0.5, 0.295, 0, false));
      break;
    }
  }
  return { g, mats };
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
    dispose() { scene.remove(g); mats.forEach((m) => m.dispose()); },
  });
}

const _v = new THREE.Vector3();
function damagePig(p, dmg, from, isCrit = false) {
  p.hp -= dmg; p.hitT = 1; p.squash = p.isBoss ? 0.3 : 1;
  _v.set(p.pos.x - from.x, 0, p.pos.z - from.z);
  if (_v.lengthSq() < 0.001) _v.set(rand(-1, 1), 0, rand(-1, 1));
  _v.normalize();

  // Efectos especiales por martillo
  if (ST.bonus.bounce && !p.isBoss) {
    p.air = true;
    p.vy = rand(6.5, 9.5);
    if (Math.random() < 0.35) {
      const tip = Math.max(1, Math.round(2 * L.valueMult));
      L.earned += tip;
      track('earned', tip);
      popText(p.pos, `🎈 +$${tip}`);
    }
  }
  if (ST.bonus.freeze) {
    p.frozenT = 2.2;
  }

  if (p.hp <= 0.0001) {
    breakPig(p, isCrit);
  } else {
    p.kb.copy(_v).multiplyScalar(p.isBoss ? 1.5 : 5);
    if (isCrit) popText(p.pos, '💥 ¡CRÍTICO!');
  }
}

function doHit(pt) {
  let hits = 0;
  const hitList = [];
  const isCrit = Math.random() < ST.critChance;
  const dmg = ST.power * (isCrit ? 2 : 1);

  for (const p of pigs.slice()) {
    if (p.pos.y > 1.2 && !p.isBoss) continue;
    const d = Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z);
    if (d <= ST.radius + 0.6 * p.sc * 0.6) {
      hits++;
      hitList.push(p);
      damagePig(p, dmg, pt, isCrit);
    }
  }

  const ringColor = S.hammer === 'juguete' ? 0x38bdf8
    : S.hammer === 'hielo' ? 0xa5f3fc
    : S.hammer === 'rayo' ? 0xc084fc
    : S.hammer === 'dorado' ? 0xffd24a
    : 0xffe9b0;
  spawnRing(pt.x, pt.z, ST.radius, ringColor);

  // Habilidad de cadena del Martillo del Trueno
  if (hits > 0 && ST.bonus.chain) {
    const others = pigs.filter((p) => !hitList.includes(p));
    if (others.length) {
      const extra = others[Math.floor(Math.random() * others.length)];
      spawnBolt(pt, extra.pos);
      damagePig(extra, ST.power * 0.75, pt, false);
    }
  }

  // Nodo Keystone: Réplica Sísmica
  if (hits > 0 && Math.random() < ST.shockChance) {
    spawnRing(pt.x, pt.z, ST.radius * 2.1, 0xff922b);
    for (const o of pigs) {
      if (!hitList.includes(o)) {
        const d = Math.hypot(o.pos.x - pt.x, o.pos.z - pt.z);
        if (d < ST.radius * 2.5) {
          _v.set(o.pos.x - pt.x, 0, o.pos.z - pt.z).normalize();
          o.kb.copy(_v).multiplyScalar(o.isBoss ? 1 : 6);
        }
      }
    }
  }

  sfx.impact(hits > 0);
  if (hits) { shake = Math.max(shake, isCrit ? 0.28 : 0.18); vibrate(18); }
  else { shake = Math.max(shake, 0.06); }
}

function breakPig(p, isCrit = false) {
  combo += 1; comboT = ST.comboDur;
  track('maxCombo', combo, true);
  const comboMult = 1 + Math.min(combo - 1, 6) * ST.comboStep;
  const vipMult = p.t.special === 'vip' ? 2.5 : 1;
  const critMult = isCrit ? 1.5 : 1;
  const earn = Math.max(1, Math.round(p.t.value * L.valueMult * ST.coinMult * comboMult * vipMult * critMult));
  L.earned += earn;
  track('broken', 1); track('earned', earn);
  if (isGold(p.t) || p.isBoss || p.t.special === 'vip') track('golds', 1);
  popText(p.pos, (isCrit ? '💥 ' : '+$') + (isCrit ? `$${earn}` : earn));
  const pos = p.pos.clone();
  spawnShards(p, p.isBoss ? 30 : 12);
  spawnCoins(p.pos, p.isBoss ? 16 : Math.min(7, 2 + Math.floor(p.t.value / 20)));
  sfx.break(); setTimeout(sfx.coin, 120);
  shake = Math.max(shake, p.isBoss ? 0.8 : 0.35); vibrate(p.isBoss ? 120 : 35);
  removePig(p);

  if (p.t.special === 'energy') {
    stamina = Math.min(ST.maxSt, stamina + 45); sfx.power();
    popText(pos, '⚡ ENERGÍA'); spawnRing(pos.x, pos.z, 2, 0x7bff9a);
  }
  if (p.t.special === 'bomb') {
    sfx.boom(); spawnRing(pos.x, pos.z, 3, 0xff6a3d); shake = Math.max(shake, 0.6);
    for (const o of pigs.slice()) {
      if (Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z) < 2.6) damagePig(o, o.isBoss ? 4 : 2, pos);
    }
  }
  if (p.isBoss) { bossDown(); return; }
  if (!L.isBoss && !L.paid && L.earned >= L.bill && state === 'play') {
    L.paid = true; state = 'ending'; sfx.paid();
    const st = $('#paidStamp'); st.classList.remove('show'); void st.offsetWidth; st.classList.add('show');
    setTimeout(() => endLevel(true), 1500);
  }
}
function bossDown() {
  state = 'ending';
  for (const o of pigs.slice()) { spawnShards(o, 8); removePig(o); }
  toast('👑 ¡Jefe derrotado!', 1400);
  setTimeout(() => endLevel(true), 1300);
}
function bossScream(p) {
  stamina = Math.max(0, stamina - 15);
  spawnRing(p.pos.x, p.pos.z, 4, 0xff3b3b);
  shake = Math.max(shake, 0.5); sfx.scream(); vibrate(60);
  toast(`¡${p.name} ruge! -15 de estamina`, 1300);
}

/* ---------------- Interfaz de Maestría (Skill Tree) ---------------- */
let toastTimer = null;
function toast(msg, ms = 2000) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
const PANELS = ['menu', 'shop', 'result', 'pause', 'missions'];
function showPanel(id) {
  PANELS.forEach((p) => $('#' + p).classList.toggle('hidden', p !== id));
  $('#hud').classList.toggle('hidden', !(state === 'play'));
}
function totalStars() { return Object.values(S.stars).reduce((a, b) => a + b, 0); }
function refreshMenu() {
  menuLevel = clamp(menuLevel, 1, S.level);
  const cfg = levelCfg(menuLevel);
  $('#menuInfo').textContent = `💰 ${S.coins}  ·  ⭐ ${totalStars()}`;
  $('#lvLabel').textContent = `Nivel ${menuLevel}`;
  $('#lvSub').textContent = cfg.isBoss ? `👑 Jefe: ${cfg.boss.name}` : `Escenario: ${STAGES[stageIndex(menuLevel)].name}`;
  $('#btnPlay').textContent = `Jugar nivel ${menuLevel}`;
  $('#btnMute').textContent = S.muted ? '🔇 Sonido: no' : '🔊 Sonido: sí';
  const c = claimables();
  $('#btnMissions').textContent = c ? `📜 Misiones y logros  🔴 ${c}` : '📜 Misiones y logros';
  applyStage(menuLevel);
}

function isNodeUnlocked(node, list) {
  if (node.root) return true;
  if (shopTab === 'up') return (S.up[node.req] || 0) > 0;
  return S.hammers.includes(node.req);
}

function renderMasteryTree() {
  $('#shopCoins').textContent = '$' + S.coins;
  $('#tabUp').classList.toggle('on', shopTab === 'up');
  $('#tabHam').classList.toggle('on', shopTab === 'ham');

  const list = shopTab === 'up' ? TREE_UP : TREE_HAM;
  const svg = $('#treeLines');
  const box = $('#treeNodes');
  svg.innerHTML = '';
  box.innerHTML = '';

  const map = {};
  list.forEach((n) => { map[n.id] = n; });

  // Dibujar líneas conectando nodos
  list.forEach((n) => {
    if (!n.req || !map[n.req]) return;
    const parent = map[n.req];
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', parent.x);
    line.setAttribute('y1', parent.y);
    line.setAttribute('x2', n.x);
    line.setAttribute('y2', n.y);
    const active = shopTab === 'up' ? (S.up[parent.id] || 0) > 0 : S.hammers.includes(parent.id);
    line.setAttribute('class', active ? 'tree-line active' : 'tree-line');
    svg.appendChild(line);
  });

  // Dibujar nodos
  list.forEach((n) => {
    const unlocked = isNodeUnlocked(n, list);
    const btn = document.createElement('button');
    let cls = 'tnode';
    if (n.keystone) cls += ' keystone';
    if (!unlocked) cls += ' locked';

    let icon = '🔨';
    let badge = '';
    if (shopTab === 'up') {
      const u = UPG[n.id];
      const lv = S.up[n.id] || 0;
      icon = u.icon;
      badge = `${lv}/${u.max}`;
      if (lv > 0) cls += ' owned';
      else if (unlocked) cls += ' avail';
    } else {
      const h = HAMMERS[n.id];
      const owned = S.hammers.includes(n.id);
      const eq = S.hammer === n.id;
      icon = h.icon;
      badge = eq ? 'ON' : owned ? '✔' : `$${h.cost}`;
      if (eq) cls += ' equipped';
      else if (owned) cls += ' owned';
      else if (unlocked) cls += ' avail';
    }

    if (selectedNode && selectedNode.tab === shopTab && selectedNode.id === n.id) cls += ' selected';
    btn.className = cls;
    btn.style.left = n.x + 'px';
    btn.style.top = n.y + 'px';
    btn.innerHTML = `<div class="tn-inner"><span class="tn-ic">${icon}</span><span class="tn-lv">${badge}</span></div>`;
    btn.onclick = () => {
      selectedNode = { tab: shopTab, id: n.id, unlocked };
      renderMasteryTree();
      renderNodeInspector();
    };
    box.appendChild(btn);
  });

  renderNodeInspector();
}

function renderNodeInspector() {
  const insp = $('#nodeInspector');
  if (!selectedNode || selectedNode.tab !== shopTab) {
    insp.classList.add('hidden');
    return;
  }
  insp.classList.remove('hidden');
  const { id, unlocked } = selectedNode;
  const actBtn = $('#niAction');

  if (shopTab === 'up') {
    const u = UPG[id];
    const lv = S.up[id] || 0;
    const maxed = lv >= u.max;
    const cost = upCost(id);
    $('#niIcon').textContent = u.icon;
    $('#niTitle').textContent = `${u.name} (Nv. ${lv}/${u.max})`;
    $('#niSub').textContent = u.desc;
    $('#niStat').textContent = maxed ? `Actual: ${u.val(lv)} (MÁX)` : `${u.val(lv)} → ${u.val(lv + 1)}`;

    if (!unlocked) {
      actBtn.textContent = '🔒 Bloqueado';
      actBtn.disabled = true;
    } else if (maxed) {
      actBtn.textContent = 'Completado';
      actBtn.disabled = true;
    } else {
      actBtn.textContent = `Mejorar · $${cost}`;
      actBtn.disabled = S.coins < cost;
    }
    actBtn.onclick = () => {
      if (!unlocked || maxed || S.coins < cost) return;
      S.coins -= cost;
      S.spentCoins = (S.spentCoins || 0) + cost;
      S.up[id] = lv + 1;
      ST = getStats();
      save();
      sfx.coin();
      renderMasteryTree();
    };
  } else {
    const h = HAMMERS[id];
    const owned = S.hammers.includes(id);
    const eq = S.hammer === id;
    $('#niIcon').textContent = h.icon;
    $('#niTitle').textContent = h.name;
    $('#niSub').textContent = h.desc;
    $('#niStat').textContent = eq ? 'Equipado actualmente' : owned ? 'Desbloqueado' : `Costo: $${h.cost}`;

    if (!unlocked && !owned) {
      actBtn.textContent = '🔒 Bloqueado';
      actBtn.disabled = true;
    } else if (eq) {
      actBtn.textContent = 'Equipado';
      actBtn.disabled = true;
    } else if (owned) {
      actBtn.textContent = 'Equipar';
      actBtn.disabled = false;
    } else {
      actBtn.textContent = `Forjar · $${h.cost}`;
      actBtn.disabled = S.coins < h.cost;
    }
    actBtn.onclick = () => {
      if (!owned) {
        if (!unlocked || S.coins < h.cost) return;
        S.coins -= h.cost;
        S.spentCoins = (S.spentCoins || 0) + h.cost;
        S.hammers.push(id);
      }
      S.hammer = id;
      ST = getStats();
      save();
      audio();
      sfx.impact(true); // Muestra el sonido único del martillo al equiparlo
      renderMasteryTree();
    };
  }
}

function resetMasteryTree() {
  let refund = 0;
  for (const k of Object.keys(UPG)) {
    const lv = S.up[k] || 0;
    for (let i = 0; i < lv; i++) refund += Math.round(UPG[k].base * Math.pow(UPG[k].grow, i));
    S.up[k] = 0;
  }
  for (const id of S.hammers) {
    if (id !== 'basico' && HAMMERS[id]) refund += HAMMERS[id].cost;
  }
  S.hammers = ['basico'];
  S.hammer = 'basico';
  S.spentCoins = 0;
  if (refund <= 0) {
    toast('No hay puntos invertidos para reiniciar', 1800);
    return;
  }
  S.coins += refund;
  ST = getStats();
  save();
  sfx.coin();
  toast(`♻️ Maestría reiniciada: +$${refund} devueltos`, 2500);
  renderMasteryTree();
}

function renderMissions() {
  ensureDaily();
  $('#tabDaily').classList.toggle('on', missTab === 'daily');
  $('#tabAch').classList.toggle('on', missTab === 'ach');
  const list = $('#missList'); list.innerHTML = '';
  if (missTab === 'daily') {
    $('#streakInfo').textContent = `🔥 Racha de ingreso: ${S.streak} día${S.streak === 1 ? '' : 's'} · Nuevas misiones cada día`;
    S.daily.list.forEach((d) => {
      const m = MISSIONS.find((x) => x.id === d.id);
      const done = d.prog >= d.target;
      list.appendChild(makeRow('📜', m.text(d.target), `${Math.min(d.prog, d.target)}/${d.target} · 💰 ${d.reward}`, d.prog / d.target,
        d.claimed ? '✔' : 'Reclamar', d.claimed || !done, () => { d.claimed = true; S.coins += d.reward; save(); sfx.coin(); renderMissions(); }));
    });
  } else {
    $('#streakInfo').textContent = 'Logros permanentes';
    ACH.forEach((a) => {
      const v = statVal(a.key), done = v >= a.target, cl = !!S.claimedAch[a.id];
      list.appendChild(makeRow('🏆', a.text, `${Math.min(v, a.target)}/${a.target} · 💰 ${a.reward}`, v / a.target,
        cl ? '✔' : 'Reclamar', cl || !done, () => { S.claimedAch[a.id] = true; S.coins += a.reward; save(); sfx.coin(); renderMissions(); }));
    });
  }
}

function makeRow(icon, title, sub, pct, btnText, btnDisabled, onClick) {
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = `<div class="ic">${icon}</div><div class="info"><div class="nm"></div>${pct !== null ? '<div class="bar"><i></i></div>' : ''}<div class="vl"></div></div>`;
  row.querySelector('.nm').textContent = title;
  row.querySelector('.vl').textContent = sub;
  if (pct !== null) row.querySelector('.bar i').style.width = Math.min(100, pct * 100) + '%';
  const b = document.createElement('button'); b.className = 'buy'; b.textContent = btnText; b.disabled = btnDisabled; b.onclick = onClick;
  row.appendChild(b);
  return row;
}

let hudCache = {};
const domCache = {};
const dom = (id) => domCache[id] || (domCache[id] = document.getElementById(id));
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; dom(id).textContent = v; } }
function setStyle(id, prop, v) { const k = id + prop; if (hudCache[k] !== v) { hudCache[k] = v; dom(id).style[prop] = v; } }
function updateHud() {
  const tl = Math.ceil(L.timeLeft);
  setTxt('hTime', `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`);
  dom('hTime').classList.toggle('low', L.timeLeft <= 10 && state === 'play');
  setTxt('hLevel', (L.isBoss ? '👑 ' : '') + 'Nivel ' + L.n);
  setTxt('hCoins', '💰 ' + S.coins);
  const fill = dom('billFill');
  if (L.isBoss) {
    const b = pigs.find((p) => p.isBoss);
    const frac = b ? clamp(b.hp / b.maxHp, 0, 1) : 0;
    setStyle('billFill', 'width', Math.round(frac * 100) + '%'); fill.classList.add('boss'); fill.classList.remove('done');
    setTxt('billTxt', `${L.boss.name}  ${Math.ceil(frac * 100)}%`);
  } else {
    fill.classList.remove('boss');
    setTxt('billTxt', `Cuenta $${L.earned} / $${L.bill}`);
    setStyle('billFill', 'width', Math.round(Math.min(100, (L.earned / L.bill) * 100)) + '%'); fill.classList.toggle('done', L.paid);
  }
  const sfr = stamina / ST.maxSt;
  setStyle('stamFill', 'width', Math.round(sfr * 100) + '%');
  setStyle('stamFill', 'background', sfr > 0.5 ? '' : sfr > 0.25 ? 'linear-gradient(#ffe066,#e0a800)' : 'linear-gradient(#ff8080,#d12f2f)');
  setTxt('stamTxt', `Estamina ${Math.floor(stamina)}/${ST.maxSt}`);
  setTxt('combo', combo >= 2 ? `COMBO x${combo}` : '');
}

/* ---------------- Flujo de niveles ---------------- */
function startLevel(n) {
  clearAll();
  L = levelCfg(n); L.timeLeft = L.time; L.earned = 0; L.paid = false;
  ST = getStats(); stamina = ST.maxSt; combo = 0; comboT = 0; spawnT = 0; paused = false;
  activeEvent = null; nextEventT = rand(9, 13); setEventBanner(null);
  state = 'play'; hudCache = {};
  music.boss = L.isBoss;
  applyStage(n);
  $('#paidStamp').classList.remove('show');
  for (let i = 0; i < Math.min(3, L.maxPigs); i++) spawnPig(true);
  showPanel(null);
  if (L.isBoss) { spawnBoss(); toast(`👑 ¡Jefe: ${L.boss.name}!`, 2600); }
  else if (n === 1) toast('¡Tocá la pantalla para golpear a los chanchitos!', 3500);
  else if (n > 1 && stageIndex(n) !== stageIndex(n - 1)) toast(`Nuevo escenario: ${STAGES[stageIndex(n)].name}`, 2600);
}
function endLevel(bossWin = false) {
  state = 'result';
  activeEvent = null; setEventBanner(null);
  const win = L.isBoss ? bossWin : (bossWin || L.earned >= L.bill);
  let reward, stars = 0;
  if (win) {
    if (L.isBoss) {
      const r = L.timeLeft / L.time;
      stars = r >= 0.5 ? 3 : r >= 0.25 ? 2 : 1;
      reward = Math.round(150 + L.n * 25 + stars * 30);
    } else {
      const r = L.timeLeft / L.time;
      stars = r >= 0.45 ? 3 : r >= 0.2 ? 2 : 1;
      reward = Math.round(25 + L.n * 10 + L.timeLeft * 1.5 + stars * 10);
    }
    S.level = Math.max(S.level, L.n + 1); S.best = Math.max(S.best, L.n);
    S.stars[L.n] = Math.max(S.stars[L.n] | 0, stars);
    track('wins', 1); if (L.isBoss) track('bosses', 1);
    sfx.win();
  } else {
    reward = Math.round(L.earned * 0.4); sfx.lose();
  }
  S.coins += reward; save();
  let extra = '';
  if (win && stageIndex(L.n + 1) !== stageIndex(L.n)) extra = `\nNuevo escenario: ${STAGES[stageIndex(L.n + 1)].name}`;
  $('#resTitle').textContent = win ? (L.isBoss ? '¡Jefe derrotado!' : '¡Cuenta pagada!') : (L.isBoss ? 'El jefe ganó...' : 'No alcanzó...');
  $('#resStars').textContent = win ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '😿';
  $('#resText').textContent = (L.isBoss ? (win ? `Lo derrotaste con ${Math.ceil(L.timeLeft)} s de sobra.` : 'Se acabó el tiempo.') : (win ? `Pagaste la cuenta de $${L.bill} con ${Math.ceil(L.timeLeft)} s de sobra.` : `Juntaste $${L.earned} de $${L.bill}.`)) + extra;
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
  const isHyper = activeEvent && activeEvent.id === 'hyperStam';
  const cost = isHyper ? 0 : ST.cost;
  if (stamina < cost) {
    sfx.tired();
    const s = $('.stam'); s.classList.remove('tired'); void s.offsetWidth; s.classList.add('tired');
    return;
  }
  stamina -= cost;
  track('hits', 1);
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(plane, hitPt)) return;
  hitPt.x = clamp(hitPt.x, -4.3, 4.3); hitPt.z = clamp(hitPt.z, -7, 7);
  swingHammer(hitPt.clone());
}, { passive: false });

function goMenu() { state = 'menu'; paused = false; music.boss = false; activeEvent = null; setEventBanner(null); menuLevel = S.level; clearAll(); L = levelCfg(menuLevel); L.timeLeft = L.time; L.earned = 0; L.paid = false; refreshMenu(); showPanel('menu'); }
$('#btnPlay').onclick = () => { audio(); startLevel(menuLevel); };
$('#lvPrev').onclick = () => { menuLevel = Math.max(1, menuLevel - 1); refreshMenu(); };
$('#lvNext').onclick = () => { menuLevel = Math.min(S.level, menuLevel + 1); refreshMenu(); };
$('#btnShop').onclick = () => { prevPanel = 'menu'; selectedNode = { tab: shopTab, id: shopTab === 'up' ? 'power' : 'basico', unlocked: true }; renderMasteryTree(); showPanel('shop'); };
$('#btnResShop').onclick = () => { prevPanel = 'result'; selectedNode = { tab: shopTab, id: shopTab === 'up' ? 'power' : 'basico', unlocked: true }; renderMasteryTree(); showPanel('shop'); };
$('#btnShopBack').onclick = () => { if (prevPanel === 'result') showPanel('result'); else { refreshMenu(); showPanel('menu'); } };
$('#btnMasteryPlay').onclick = () => { audio(); startLevel(prevPanel === 'result' ? Math.min(L.n + 1, S.level) : menuLevel); };
$('#btnResetTree').onclick = () => resetMasteryTree();
$('#tabUp').onclick = () => { shopTab = 'up'; selectedNode = { tab: 'up', id: 'power', unlocked: true }; renderMasteryTree(); };
$('#tabHam').onclick = () => { shopTab = 'ham'; selectedNode = { tab: 'ham', id: 'basico', unlocked: true }; renderMasteryTree(); };
$('#niClose').onclick = () => { selectedNode = null; $('#nodeInspector').classList.add('hidden'); renderMasteryTree(); };
$('#btnMissions').onclick = () => { renderMissions(); showPanel('missions'); };
$('#btnMissBack').onclick = () => { refreshMenu(); showPanel('menu'); };
$('#tabDaily').onclick = () => { missTab = 'daily'; renderMissions(); };
$('#tabAch').onclick = () => { missTab = 'ach'; renderMissions(); };
$('#btnNext').onclick = () => startLevel(Math.min(L.n + 1, S.level));
$('#btnRetry').onclick = () => startLevel(L.n);
$('#btnResMenu').onclick = () => goMenu();
$('#btnMute').onclick = () => { audio(); S.muted = !S.muted; setMusicMuted(S.muted); save(); refreshMenu(); };
$('#btnPause').onclick = () => { if (state === 'play') { paused = true; $('#pause').classList.remove('hidden'); } };
$('#btnResume').onclick = () => { paused = false; $('#pause').classList.add('hidden'); };
$('#btnQuit').onclick = () => goMenu();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state === 'play' && !paused) { paused = true; $('#pause').classList.remove('hidden'); }
    if (actx && actx.state === 'running') actx.suspend();
  } else if (actx && actx.state === 'suspended') actx.resume();
});

/* ---------------- Bucle principal ---------------- */
function updatePigs(dt) {
  const isStampede = activeEvent && activeEvent.id === 'stampede';
  for (const p of pigs) {
    if (p.frozenT > 0) p.frozenT = Math.max(0, p.frozenT - dt);

    if (p.air) {
      p.vy -= 30 * dt; p.pos.y += p.vy * dt;
      if (p.pos.y <= 0) {
        p.pos.y = 0;
        if (p.vy < -4) { p.vy = -p.vy * 0.3; p.squash = 0.6; } else { p.vy = 0; p.air = false; }
      }
    }
    if (p.isBoss && state === 'play' && !p.air && p.frozenT <= 0) {
      p.screamT -= dt;
      if (p.screamT <= 0) { p.screamT = 9; bossScream(p); }
      const frac = p.hp / p.maxHp;
      const ph = frac < 0.25 ? 3 : frac < 0.5 ? 2 : frac < 0.75 ? 1 : 0;
      if (ph > p.phase) { p.phase = ph; spawnMinions(p, 3); toast(`¡${p.name} llama refuerzos!`, 1400); }
    }
    let moving = false;
    if (p.frozenT <= 0) {
      if (p.wait > 0) p.wait -= dt;
      else {
        const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.2) { p.wait = p.isBoss ? rand(0.1, 0.6) : rand(0.3, 1.4); p.target.set(rand(-BX, BX), 0, rand(-BZ, BZ)); }
        else {
          const rushMult = isStampede && !p.isBoss ? 1.55 : 1;
          const sp = 1.1 * p.t.speed * L.speedMult * rushMult * (1 + p.phase * 0.25);
          p.pos.x += (dx / d) * sp * dt; p.pos.z += (dz / d) * sp * dt;
          const want = Math.atan2(dx, dz);
          let da = want - p.angle; da = Math.atan2(Math.sin(da), Math.cos(da));
          p.angle += da * Math.min(1, dt * 8);
          moving = true;
        }
      }
    }
    if (p.kb.lengthSq() > 0.01) { p.pos.x += p.kb.x * dt; p.pos.z += p.kb.z * dt; p.kb.multiplyScalar(Math.max(0, 1 - dt * 6)); }
    p.pos.x = clamp(p.pos.x, -BX, BX); p.pos.z = clamp(p.pos.z, -BZ, BZ);
    p.ph += dt * 9 * p.t.speed;
    const hop = moving && !p.air ? Math.abs(Math.sin(p.ph)) * 0.1 * p.sc : 0;
    if (!p.air) p.pos.y = hop;
    p.group.rotation.y = p.angle;
    p.squash = Math.max(0, p.squash - dt * 4);
    p.group.scale.set(p.sc * (1 + p.squash * 0.25), p.sc * (1 - p.squash * 0.35), p.sc * (1 + p.squash * 0.25));
    p.hitT = Math.max(0, p.hitT - dt * 5);

    if (p.frozenT > 0) {
      for (const m of p.mats) m.emissive.setRGB(0.15, 0.45, 0.75);
    } else {
      const fl = p.hitT * 0.8 + (p.isBoss && p.phase >= 2 ? 0.12 + Math.sin(time * 8) * 0.08 : 0);
      for (const m of p.mats) m.emissive.setRGB(fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl);
    }
  }
  for (let i = 0; i < pigs.length; i++) for (let j = i + 1; j < pigs.length; j++) {
    const a = pigs[i], b = pigs[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz), min = (a.sc + b.sc) * 0.55;
    if (d > 0.001 && d < min) {
      const push = (min - d) * 0.5;
      const wa = a.isBoss ? 0.15 : 1, wb = b.isBoss ? 0.15 : 1;
      a.pos.x -= (dx / d) * push * wa; a.pos.z -= (dz / d) * push * wa;
      b.pos.x += (dx / d) * push * wb; b.pos.z += (dz / d) * push * wb;
    }
  }
}
function update(dt) {
  time += dt;
  if (!paused) {
    if (state === 'play') {
      L.timeLeft -= dt;
      const regenMult = activeEvent && activeEvent.id === 'hyperStam' ? 3 : 1;
      stamina = Math.min(ST.maxSt, stamina + ST.regen * regenMult * dt);
      if (combo > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }

      // Ciclo de eventos dinámicos durante la partida
      if (activeEvent) {
        activeEvent.left -= dt;
        if (activeEvent.left <= 0) {
          activeEvent = null;
          setEventBanner(null);
          nextEventT = rand(11, 16);
        }
      } else if (!L.isBoss && L.timeLeft > 8) {
        nextEventT -= dt;
        if (nextEventT <= 0) triggerDynamicEvent();
      }

      if (L.timeLeft <= 0) { L.timeLeft = 0; endLevel(false); }
    }
    if (state === 'play' || state === 'menu') {
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = L.isBoss ? 2.5 : (activeEvent && activeEvent.id === 'stampede' ? 0.55 : L.spawnInt);
        const normal = pigs.filter((p) => !p.isBoss).length;
        if (normal < L.maxPigs) spawnPig(false);
      }
    }
    updatePigs(dt);
    for (let i = fxs.length - 1; i >= 0; i--) {
      if (!fxs[i].update(dt)) { if (fxs[i].dispose) fxs[i].dispose(); fxs.splice(i, 1); }
    }
  }
  shake = Math.max(0, shake - dt * 1.2);
  camera.position.set(camBase.x + rand(-1, 1) * shake, camBase.y + rand(-1, 1) * shake * 0.6, camBase.z + rand(-1, 1) * shake);
  camera.lookAt(0, 0, 0.3);
  if (state === 'play' || state === 'ending') updateHud();
}
let last = performance.now();
let fpsAcc = 0, fpsFrames = 0, quality = 2;
function adaptQuality(dt) {
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc < 2) return;
  const fps = fpsFrames / fpsAcc;
  fpsAcc = 0; fpsFrames = 0;
  if (fps < 42 && quality > 0 && !paused) {
    quality--;
    if (quality === 1) { pixelCap = 1; renderer.setPixelRatio(1); renderer.setSize(window.innerWidth, window.innerHeight, false); }
    else { renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  }
}
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  adaptQuality(dt);
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

/* ---------------- Inicio ---------------- */
function dailyLogin() {
  const today = dateStr();
  if (S.lastLogin === today) return;
  const yest = dateStr(new Date(Date.now() - 864e5));
  S.streak = S.lastLogin === yest ? S.streak + 1 : 1;
  S.lastLogin = today;
  const bonus = 20 * Math.min(S.streak, 7);
  S.coins += bonus; save();
  setTimeout(() => toast(`🎁 Bonus diario (día ${S.streak}): +💰 ${bonus}`, 3200), 600);
}
resize();
ensureDaily();
dailyLogin();
refreshMenu();
showPanel('menu');
for (let i = 0; i < 5; i++) spawnPig(true);
requestAnimationFrame(loop);import * as THREE from 'three';

/* =========================================================
   A ROMPER CHANCHITOS  -  juego 3D para móviles (original)
   v3: Maestría (árbol de habilidades), martillos con skins y
       sonidos únicos, y eventos dinámicos de ida y vuelta
   ========================================================= */

const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dateStr = (d = new Date()) => d.toLocaleDateString('en-CA');

/* ---------------- Guardado ---------------- */
const SAVE_KEY = 'chanchitos_save_v1';
const defaultSave = {
  level: 1, coins: 0, best: 0, muted: false,
  up: { stamina: 0, regen: 0, power: 0, size: 0, value: 0, crit: 0, shock: 0, comboKeep: 0 },
  hammers: ['basico'], hammer: 'basico',
  spentCoins: 0,
  stars: {},
  stats: { broken: 0, earned: 0, wins: 0, bosses: 0, maxCombo: 0, hits: 0, golds: 0 },
  daily: null, claimedAch: {}, lastLogin: '', streak: 0,
};
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s) {
      return {
        ...defaultSave, ...s,
        up: { ...defaultSave.up, ...(s.up || {}) },
        stats: { ...defaultSave.stats, ...(s.stats || {}) },
        hammers: Array.isArray(s.hammers) && s.hammers.length ? s.hammers : ['basico'],
        stars: s.stars || {}, claimedAch: s.claimedAch || {},
      };
    }
  } catch (e) { /* ignore */ }
  return JSON.parse(JSON.stringify(defaultSave));
}
let S = loadSave();
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }

/* ---------------- Maestría: Mejoras y Martillos ---------------- */
const UPG = {
  power:     { icon: '🔨', name: 'Fuerza Bruta', desc: 'Cada golpe hace más daño', base: 45, grow: 1.55, max: 12, val: (l) => `${(1 + 0.5 * l).toFixed(1)}` },
  stamina:   { icon: '💪', name: 'Resistencia', desc: 'Aumenta la estamina máxima', base: 30, grow: 1.45, max: 20, val: (l) => `${100 + 15 * l}` },
  regen:     { icon: '🔋', name: 'Aliento Rápido', desc: 'La estamina vuelve más rápido', base: 35, grow: 1.45, max: 20, val: (l) => `${(7 + 1.5 * l).toFixed(1)}/s` },
  size:      { icon: '⭕', name: 'Onda Expansiva', desc: 'Golpea un área más amplia', base: 50, grow: 1.5, max: 12, val: (l) => `${(0.85 + 0.08 * l).toFixed(2)}m` },
  value:     { icon: '💰', name: 'Imán de Monedas', desc: 'Cada chanchito da más dinero', base: 45, grow: 1.5, max: 20, val: (l) => `+${20 * l}%` },
  crit:      { icon: '💥', name: 'Golpe Crítico', desc: 'Probabilidad de daño x2 y monedas extra', base: 90, grow: 1.65, max: 8, val: (l) => `${5 * l}%` },
  shock:     { icon: '🌊', name: 'Réplica Sísmica', desc: 'Aturde y empuja chanchitos fuera del área', base: 110, grow: 1.7, max: 6, val: (l) => `${15 * l}%` },
  comboKeep: { icon: '🔥', name: 'Frenesí de Combo', desc: 'El combo dura más y multiplica más rápido', base: 80, grow: 1.6, max: 8, val: (l) => `${(2 + 0.35 * l).toFixed(1)}s` },
};
const upCost = (k) => Math.round(UPG[k].base * Math.pow(UPG[k].grow, S.up[k] || 0));

const HAMMERS = {
  basico: {
    icon: '🔨', name: 'Martillo Clásico', cost: 0,
    desc: 'Acero templado y mango de roble. Sonido seco tradicional.',
    bonus: {},
  },
  juguete: {
    icon: '🎈', name: 'Martillo Chillón', cost: 350,
    desc: 'Fuelle azul y mango violeta. ¡Chilla al golpear, lanza chanchitos por el aire y saca +15% monedas extra!',
    bonus: { coin: 0.15, bounce: true },
  },
  mazo: {
    icon: '🪓', name: 'Mazo de Obra', cost: 750,
    desc: 'Cabeza ancha con refuerzos de hierro. Golpe grave y +0.16m de área.',
    bonus: { radius: 0.16 },
  },
  hielo: {
    icon: '❄️', name: 'Martillo Criogénico', cost: 1300,
    desc: 'Cristal glaciar. Gasta 2 menos de estamina y congela chanchitos cercanos.',
    bonus: { cost: -2, freeze: true },
  },
  dorado: {
    icon: '👑', name: 'Lingote Real', cost: 2100,
    desc: 'Oro macizo con rubíes. Suena como campana y otorga +45% de dinero.',
    bonus: { coin: 0.45 },
  },
  rayo: {
    icon: '⚡', name: 'Maza del Trueno', cost: 3200,
    desc: 'Núcleo arcano flotante. +1.2 fuerza, +0.12m área y descarga rayos en cadena.',
    bonus: { power: 1.2, radius: 0.12, chain: true },
  },
};

/* Árbol de Maestría: nodos y conexiones (estilo Skill Tree) */
const TREE_UP = [
  { id: 'power',     x: 390, y: 270, root: true },
  { id: 'stamina',   x: 240, y: 210, req: 'power' },
  { id: 'value',     x: 540, y: 210, req: 'power' },
  { id: 'regen',     x: 130, y: 310, req: 'stamina' },
  { id: 'size',      x: 250, y: 380, req: 'power' },
  { id: 'comboKeep', x: 530, y: 380, req: 'power' },
  { id: 'crit',      x: 650, y: 310, req: 'value', keystone: true },
  { id: 'shock',     x: 390, y: 445, req: 'size', keystone: true },
];

const TREE_HAM = [
  { id: 'basico',  x: 390, y: 120, root: true },
  { id: 'juguete', x: 230, y: 240, req: 'basico', keystone: true },
  { id: 'mazo',    x: 550, y: 240, req: 'basico' },
  { id: 'hielo',   x: 190, y: 400, req: 'juguete', keystone: true },
  { id: 'dorado',  x: 390, y: 340, req: 'mazo' },
  { id: 'rayo',    x: 590, y: 410, req: 'dorado', keystone: true },
];

function getStats() {
  const u = S.up, h = HAMMERS[S.hammer] || HAMMERS.basico, b = h.bonus;
  return {
    maxSt: 100 + 15 * (u.stamina || 0),
    regen: 7 + 1.5 * (u.regen || 0),
    power: 1 + 0.5 * (u.power || 0) + (b.power || 0),
    radius: 0.85 + 0.08 * (u.size || 0) + (b.radius || 0),
    coinMult: 1 + 0.2 * (u.value || 0) + (b.coin || 0),
    cost: Math.max(3, 10 + (b.cost || 0)),
    critChance: 0.05 * (u.crit || 0),
    shockChance: 0.15 * (u.shock || 0),
    comboDur: 2 + 0.35 * (u.comboKeep || 0),
    comboStep: 0.05 + 0.015 * (u.comboKeep || 0),
    hammerId: S.hammer,
    bonus: b,
  };
}
let ST = getStats();

/* ---------------- Escenarios y jefes ---------------- */
const STAGES = [
  { name: 'Oficina', tex: 'wood', bg: 0x120c08, floor: 0x1a110b, hemi: 0xffe8cc },
  { name: 'Cocina', tex: 'tile', bg: 0x0e1520, floor: 0x1b2633, hemi: 0xe6f2ff },
  { name: 'Taller', tex: 'concrete', bg: 0x111111, floor: 0x1d1d1f, hemi: 0xfff0d0 },
  { name: 'Casino', tex: 'felt', bg: 0x1a0510, floor: 0x2a0a1a, hemi: 0xffd9e6 },
];
const stageIndex = (n) => Math.floor((n - 1) / 10) % STAGES.length;

const BOSSES = [
  { id: 'rey', name: 'Cerdo Rey', color: 0xffc83d, metal: true, acc: 'crown', scale: 2.6 },
  { id: 'chef', name: 'Chef Panceta', color: 0xffd1dc, acc: 'chef', scale: 2.5 },
  { id: 'banquero', name: 'Banquero Tragamonedas', color: 0x5fbf7a, acc: 'monocle', scale: 2.5 },
  { id: 'mecha', name: 'Mecha-Chancho', color: 0x9aa3ad, metal: true, acc: 'antenna', scale: 2.7 },
];

function levelCfg(n) {
  const c = {
    n,
    bill: Math.round(70 * Math.pow(1.2, n - 1) + n * 30),
    time: Math.min(90, 55 + n * 2),
    maxPigs: Math.min(4 + Math.floor(n / 2), 14),
    spawnInt: 1.0,
    valueMult: 1 + 0.08 * (n - 1),
    speedMult: Math.min(1.6, 0.9 + 0.03 * n),
    isBoss: n % 5 === 0,
  };
  if (c.isBoss) {
    c.time = 75; c.maxPigs = 3; c.bill = 0;
    c.boss = BOSSES[(n / 5 - 1) % BOSSES.length];
    c.bossHp = Math.round(20 + n * 4);
  }
  return c;
}

/* Tipos de chanchito (todos originales, procedurales) */
const TYPES = [
  { id: 'rosa',     color: 0xf4a3b0, hp: 1, value: 4,  speed: 1.0, scale: 1.0,  minLevel: 1,  w: 10 },
  { id: 'celeste',  color: 0x8fd3f4, hp: 2, value: 12,  speed: 1.1, scale: 1.0,  minLevel: 2,  w: 6, acc: 'bow' },
  { id: 'energia',  color: 0xfff176, hp: 1, value: 10,  speed: 1.2, scale: 0.9,  minLevel: 3,  w: 1.6, acc: 'halo', special: 'energy' },
  { id: 'verde',    color: 0x9be39b, hp: 2, value: 15,  speed: 1.4, scale: 1.0,  minLevel: 3,  w: 6, acc: 'glasses' },
  { id: 'naranja',  color: 0xffa94d, hp: 1, value: 20,  speed: 2.3, scale: 0.7,  minLevel: 4,  w: 4 },
  { id: 'violeta',  color: 0xc3a2f0, hp: 3, value: 25,  speed: 1.0, scale: 1.05, minLevel: 5,  w: 4, acc: 'tophat' },
  { id: 'fiesta',   color: 0xff8fd0, hp: 2, value: 30,  speed: 1.6, scale: 0.95, minLevel: 6,  w: 3, acc: 'party' },
  { id: 'dorado',   color: 0xffd24a, hp: 4, value: 60,  speed: 1.2, scale: 1.0,  minLevel: 7,  w: 2, acc: 'crown', metal: true },
  { id: 'bomba',    color: 0x3a3a3a, hp: 1, value: 35,  speed: 1.3, scale: 1.0,  minLevel: 8,  w: 2, acc: 'fuse', special: 'bomb' },
  { id: 'gigante',  color: 0xf08080, hp: 8, value: 90,  speed: 0.6, scale: 1.6,  minLevel: 9,  w: 2 },
  { id: 'diamante', color: 0x9ff3ff, hp: 5, value: 150, speed: 1.8, scale: 1.0,  minLevel: 12, w: 1, acc: 'crown', metal: true },
];
function pickType(n) {
  const el = TYPES.filter((t) => t.minLevel <= n);
  let tot = 0; el.forEach((t) => (tot += t.w));
  let r = Math.random() * tot;
  for (const t of el) { r -= t.w; if (r <= 0) return t; }
  return el[0];
}
const isGold = (t) => t.id === 'dorado' || t.id === 'diamante';

/* ---------------- Misiones y logros ---------------- */
const MISSIONS = [
  { id: 'break', metric: 'broken', text: (n) => `Rompé ${n} chanchitos`, tiers: [[15, 40], [30, 80], [60, 140]] },
  { id: 'earn', metric: 'earned', text: (n) => `Juntá $${n} en total`, tiers: [[200, 40], [600, 90], [1500, 170]] },
  { id: 'combo', metric: 'maxCombo', max: true, text: (n) => `Lográ un combo de x${n}`, tiers: [[3, 40], [5, 80], [7, 140]] },
  { id: 'wins', metric: 'wins', text: (n) => `Ganá ${n} nivel${n > 1 ? 'es' : ''}`, tiers: [[1, 40], [3, 90], [5, 150]] },
  { id: 'hits', metric: 'hits', text: (n) => `Dá ${n} martillazos`, tiers: [[30, 30], [60, 60], [120, 110]] },
  { id: 'golds', metric: 'golds', text: (n) => `Rompé ${n} chanchito${n > 1 ? 's' : ''} dorado${n > 1 ? 's' : ''} o de diamante`, tiers: [[1, 50], [3, 100], [5, 170]], minBest: 6 },
  { id: 'boss', metric: 'bosses', text: (n) => `Derrotá ${n} jefe${n > 1 ? 's' : ''}`, tiers: [[1, 120], [1, 160], [2, 260]], minBest: 4 },
];
const ACH = [];
[[ 'broken', 'Rompé', 'chanchitos', [50, 250, 1000, 5000], [60, 200, 600, 2000]],
 [ 'earned', 'Juntá', 'de dinero', [1000, 10000, 100000], [100, 500, 3000]],
 [ 'wins', 'Ganá', 'niveles', [5, 20, 50], [80, 250, 700]],
 [ 'bosses', 'Derrotá', 'jefes', [1, 5, 15], [150, 500, 1500]],
 [ 'maxCombo', 'Combo de', '', [6, 10], [150, 400]],
 [ 'golds', 'Rompé', 'dorados o de diamante', [10, 50], [200, 800]],
 [ 'best', 'Llegá al nivel', '', [10, 20, 30], [200, 600, 1500]],
].forEach(([key, a, b, targets, rewards]) => {
  targets.forEach((t, i) => ACH.push({ id: key + t, key, target: t, reward: rewards[i], text: `${a} ${t} ${b}`.trim() }));
});
const statVal = (key) => (key === 'best' ? S.best : S.stats[key] | 0);

function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function ensureDaily() {
  const today = dateStr();
  if (S.daily && S.daily.date === today) return;
  let seed = hashStr(today);
  const pool = MISSIONS.filter((m) => !m.minBest || S.best >= m.minBest);
  const list = [];
  const tier = clamp(Math.floor(S.best / 10), 0, 2);
  while (list.length < 3 && pool.length) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const m = pool.splice(seed % pool.length, 1)[0];
    const [target, reward] = m.tiers[tier];
    list.push({ id: m.id, target, reward, prog: 0, claimed: false });
  }
  S.daily = { date: today, list };
  save();
}
function track(metric, amount = 1, isMax = false) {
  ensureDaily();
  if (isMax) S.stats[metric] = Math.max(S.stats[metric] | 0, amount);
  else S.stats[metric] = (S.stats[metric] | 0) + amount;
  for (const d of S.daily.list) {
    const m = MISSIONS.find((x) => x.id === d.id);
    if (m.metric !== metric || d.claimed) continue;
    const before = d.prog;
    d.prog = isMax ? Math.max(d.prog, amount) : d.prog + amount;
    if (before < d.target && d.prog >= d.target) toast('📜 ¡Misión completada! Reclamala en Misiones', 2500);
  }
}
function claimables() {
  ensureDaily();
  let n = 0;
  S.daily.list.forEach((d) => { if (!d.claimed && d.prog >= d.target) n++; });
  ACH.forEach((a) => { if (!S.claimedAch[a.id] && statVal(a.key) >= a.target) n++; });
  return n;
}

/* ---------------- Audio (sintetizado + sonidos únicos por martillo) ---------------- */
let actx = null;
function audio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) { actx = new AC(); startMusic(); }
  }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}

/* ---------------- Música tranquila (original, sintetizada) ---------------- */
const music = { gain: null, timer: null, next: 0, step: 0, boss: false };
const CHORDS_CALM = [[261.63, 329.63, 392.0], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [196.0, 246.94, 293.66]];
const CHORDS_BOSS = [[220.0, 261.63, 329.63], [174.61, 207.65, 261.63], [196.0, 233.08, 293.66], [164.81, 196.0, 246.94]];
const ARP = [0, 1, 2, 1, 2, 1, 0, 1];
function mNote(freq, t, dur, type, vol) {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.06, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(music.gain);
  o.start(t); o.stop(t + dur + 0.05);
}
function musicTick() {
  if (!actx || S.muted || actx.state !== 'running') return;
  const stepDur = music.boss ? 0.26 : 0.4;
  if (music.next < actx.currentTime) music.next = actx.currentTime + 0.05;
  while (music.next < actx.currentTime + 0.5) {
    const chords = music.boss ? CHORDS_BOSS : CHORDS_CALM;
    const ch = chords[Math.floor(music.step / 8) % 4];
    const i = music.step % 8, t = music.next;
    if (i === 0) {
      ch.forEach((f) => mNote(f, t, stepDur * 8.5, 'sine', 0.05));
      mNote(ch[0] / 2, t, stepDur * 4, 'sine', 0.09);
    }
    if (i === 4) mNote(ch[0] / 2, t, stepDur * 3, 'sine', 0.06);
    mNote(ch[ARP[i]] * 2, t, stepDur * 1.6, 'triangle', music.boss ? 0.05 : 0.04);
    if (i === 6 && !music.boss) mNote(ch[2] * 4, t, stepDur * 2, 'sine', 0.022);
    music.step++; music.next += stepDur;
  }
}
function startMusic() {
  if (!actx || music.timer) return;
  music.gain = actx.createGain();
  music.gain.gain.value = S.muted ? 0 : 0.7;
  music.gain.connect(actx.destination);
  music.timer = setInterval(musicTick, 120);
}
function setMusicMuted(m) { if (music.gain) music.gain.gain.value = m ? 0 : 0.7; }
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

/* Sonidos específicos por martillo (swing + impacto) */
const HAMMER_SFX = {
  basico: {
    swing: () => noise(0.12, 0.12, 1500),
    impact: (hit) => {
      if (hit) { tone(150, 0.14, 'square', 0.2, -85); noise(0.08, 0.24, 350); }
      else tone(95, 0.12, 'sine', 0.24, -40);
    },
  },
  juguete: {
    swing: () => tone(520, 0.11, 'sine', 0.12, 380),
    impact: (hit) => {
      // Chirrido clásico de martillo de juguete ("squeak-squeak!")
      tone(980, 0.11, 'sine', 0.26, 620);
      tone(1320, 0.13, 'triangle', 0.22, -450, 0.09);
      if (hit) tone(1680, 0.09, 'sine', 0.16, 300, 0.18);
    },
  },
  mazo: {
    swing: () => { noise(0.16, 0.16, 700); tone(120, 0.14, 'sine', 0.12, -50); },
    impact: (hit) => {
      tone(72, 0.24, 'triangle', 0.34, -38);
      noise(0.14, 0.32, 220);
      if (hit) tone(190, 0.1, 'square', 0.15, -90);
    },
  },
  hielo: {
    swing: () => tone(1400, 0.12, 'sine', 0.09, 600),
    impact: (hit) => {
      tone(2200, 0.14, 'sine', 0.18, -700);
      tone(3100, 0.11, 'triangle', 0.14, -900, 0.03);
      noise(0.12, hit ? 0.28 : 0.16, 3200);
    },
  },
  dorado: {
    swing: () => tone(880, 0.1, 'triangle', 0.1, 220),
    impact: (hit) => {
      tone(1046, 0.22, 'sine', 0.22, 0);
      tone(1568, 0.28, 'triangle', 0.18, 0, 0.04);
      if (hit) tone(2093, 0.25, 'sine', 0.15, 0, 0.09);
    },
  },
  rayo: {
    swing: () => { tone(300, 0.12, 'sawtooth', 0.12, 900); noise(0.1, 0.14, 2400); },
    impact: (hit) => {
      noise(0.22, 0.36, 1800);
      tone(110, 0.25, 'sawtooth', 0.26, -70);
      if (hit) tone(760, 0.16, 'square', 0.18, -420, 0.03);
    },
  },
};

const sfx = {
  swing: () => (HAMMER_SFX[S.hammer] || HAMMER_SFX.basico).swing(),
  impact: (hit) => (HAMMER_SFX[S.hammer] || HAMMER_SFX.basico).impact(hit),
  break: () => { noise(0.28, 0.4, 1200); tone(900, 0.12, 'triangle', 0.15, -400); },
  coin: () => { tone(1200, 0.08, 'square', 0.08); tone(1800, 0.12, 'square', 0.08, 0, 0.07); },
  tired: () => tone(110, 0.2, 'sawtooth', 0.15, -30),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.2, 0, i * 0.12)),
  lose: () => [400, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.15, 0, i * 0.15)),
  paid: () => { tone(660, 0.12, 'square', 0.15); tone(990, 0.25, 'square', 0.15, 0, 0.1); },
  scream: () => { tone(220, 0.6, 'sawtooth', 0.28, -150); noise(0.5, 0.25, 200); },
  boom: () => { noise(0.45, 0.5, 120); tone(70, 0.4, 'sine', 0.35, -30); },
  power: () => [600, 800, 1000, 1300].forEach((f, i) => tone(f, 0.1, 'triangle', 0.15, 0, i * 0.05)),
  event: () => [440, 554, 659, 880].forEach((f, i) => tone(f, 0.11, 'triangle', 0.14, 0, i * 0.06)),
};
const vibrate = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } };

/* ---------------- Escena ---------------- */
const canvas = $('#c');
const DPR = window.devicePixelRatio || 1;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: DPR < 2, powerPreference: 'high-performance' });
let pixelCap = Math.min(DPR, 1.5);
renderer.setPixelRatio(pixelCap);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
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

const hemi = new THREE.HemisphereLight(0xffe8cc, 0x221108, 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
sun.position.set(-5, 12, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 40;
scene.add(sun);

/* Texturas de mesa por escenario */
function mkTex(draw) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const TEX_MAKERS = {
  wood: () => mkTex((x) => {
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
  }),
  tile: () => mkTex((x) => {
    const s = 64;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#e9f1f7' : '#a9c9e0'; x.fillRect(i * s, j * s, s, s); }
    x.strokeStyle = '#7e98ad'; x.lineWidth = 3;
    for (let i = 0; i <= 8; i++) {
      x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 512); x.stroke();
      x.beginPath(); x.moveTo(0, i * s); x.lineTo(512, i * s); x.stroke();
    }
  }),
  concrete: () => mkTex((x) => {
    x.fillStyle = '#6d6f73'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3000; i++) {
      const g = 90 + Math.random() * 60 | 0;
      x.fillStyle = `rgba(${g},${g},${g + 4},.35)`;
      x.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512);
    x.beginPath(); x.moveTo(256, 0); x.lineTo(256, 512); x.stroke();
  }),
  felt: () => mkTex((x) => {
    x.fillStyle = '#0f6b3a'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,${60 + Math.random() * 60 | 0},30,.25)`; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
    x.strokeStyle = 'rgba(255,215,90,.55)'; x.lineWidth = 4;
    x.beginPath(); x.arc(256, 256, 180, 0, Math.PI * 2); x.stroke();
    x.strokeRect(20, 20, 472, 472);
  }),
};
const texCache = {};
const getTex = (k) => texCache[k] || (texCache[k] = TEX_MAKERS[k]());

const table = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.6, 15.4), new THREE.MeshStandardMaterial({ map: getTex('wood'), roughness: 0.8 }));
table.position.y = -0.3; table.receiveShadow = true; scene.add(table);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x1a110b }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true; scene.add(floor);

/* Utilidades de mallas */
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
  yellow: new THREE.MeshStandardMaterial({ color: 0xffe14d, roughness: 0.5, emissive: 0x554400 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.3, metalness: 0.8 }),
};
function mesh(geo, mat, sx, sy, sz, x, y, z, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = cast;
  return m;
}
const stdMat = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

/* Accesorios de escenario (props) */
const propGroups = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); scene.add(g); return g; });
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
  m.position.set(x, 0.02, z); m.rotation.y = rot; m.receiveShadow = true; m.castShadow = true; propGroups[0].add(m);
}
// Oficina
addPaper(-3.95, 5.4, 0.4, 'FACTURA');
addPaper(-3.9, -4.8, -0.3, 'LUZ');
addPaper(3.95, 2.6, 0.15, 'AGUA');
{
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.55, 20), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 }));
  cup.position.y = 0.28; cup.castShadow = true; g.add(cup);
  const cof = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshStandardMaterial({ color: 0x2b1608 }));
  cof.rotation.x = -Math.PI / 2; cof.position.y = 0.55; g.add(cof);
  const h = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }));
  h.position.set(0.45, 0.3, 0); g.add(h);
  g.position.set(3.9, 0, -5.9); propGroups[0].add(g);
}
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
  g.position.set(3.9, 0, 5.9); g.rotation.y = -0.2; propGroups[0].add(g);
}
// Cocina
{
  const g = propGroups[1];
  g.add(mesh(GEO.cyl, stdMat(0x9aa0a8, 0.3, 0.7), 0.5, 0.55, 0.5, 3.95, 0.28, -5.7));
  g.add(mesh(GEO.box, stdMat(0x2a2a2a), 0.55, 0.08, 0.1, 4.55, 0.4, -5.7));
  g.add(mesh(GEO.box, stdMat(0xd9a867, 0.8), 1.5, 0.1, 2.1, -3.95, 0.05, 4.9));
  [[-3.8, 3.5], [-4.2, 3.2], [3.9, 4.6]].forEach(([x, z]) => g.add(mesh(GEO.sphere, stdMat(0xe53935, 0.4), 0.24, 0.22, 0.24, x, 0.22, z)));
  g.add(mesh(GEO.cyl, stdMat(0xfff3d0, 0.5), 0.45, 0.05, 0.45, 3.9, 0.03, 3));
}
// Taller
{
  const g = propGroups[2];
  [[3.95, -5.5], [-4.0, 5.5], [-4.1, -4.9]].forEach(([x, z]) => {
    g.add(mesh(GEO.cyl, stdMat(0xc0392b, 0.5, 0.3), 0.45, 1.0, 0.45, x, 0.5, z));
    g.add(mesh(GEO.cyl, stdMat(0x222222, 0.5), 0.47, 0.08, 0.47, x, 0.6, z, false));
  });
  g.add(mesh(GEO.box, stdMat(0xf08a00, 0.5), 1.3, 0.55, 0.8, 3.9, 0.28, 5.7));
  g.add(mesh(GEO.box, stdMat(0x333333, 0.5), 0.5, 0.05, 0.12, 3.9, 0.58, 5.7, false));
}
// Casino
{
  const g = propGroups[3];
  const stack = (x, z, color, n) => { for (let i = 0; i < n; i++) g.add(mesh(GEO.cyl, stdMat(color, 0.4), 0.38, 0.09, 0.38, x, 0.05 + i * 0.1, z)); };
  stack(3.95, -5.6, 0xd32f2f, 6); stack(3.2, -6.2, 0x1976d2, 4); stack(-4.0, 5.6, 0x212121, 7); stack(-3.3, 6.2, 0xd32f2f, 3);
  g.add(mesh(GEO.box, stdMat(0xffffff, 0.3), 0.5, 0.5, 0.5, -4.0, 0.25, -5.2));
  g.add(mesh(GEO.box, stdMat(0xffffff, 0.3), 0.5, 0.5, 0.5, 3.9, 0.25, 4.8)).rotation.y = 0.6;
}
let curStage = -1;
function applyStage(n) {
  const i = stageIndex(n);
  if (i === curStage) return;
  curStage = i;
  const st = STAGES[i];
  table.material.map = getTex(st.tex); table.material.needsUpdate = true;
  scene.background.set(st.bg); floor.material.color.set(st.floor); hemi.color.set(st.hemi);
  propGroups.forEach((g, k) => { g.visible = k === i; });
}

/* ---------------- Chanchitos 3D ---------------- */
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

  const addTopHat = () => {
    group.add(mesh(GEO.cyl, MAT.black, 0.22, 0.32, 0.22, 0, 1.17, 0.02));
    group.add(mesh(GEO.cyl, MAT.black, 0.34, 0.04, 0.34, 0, 1.0, 0.02));
    group.add(mesh(GEO.cyl, MAT.red, 0.225, 0.07, 0.225, 0, 1.06, 0.02, false));
  };
  switch (t.acc) {
    case 'bow': {
      const mt = new THREE.MeshStandardMaterial({ color: 0xff3d7f, roughness: 0.5 });
      const a = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, -0.12, 1.0, 0.22); a.rotation.z = Math.PI / 2; group.add(a);
      const b = mesh(GEO.cone, mt, 0.11, 0.22, 0.11, 0.12, 1.0, 0.22); b.rotation.z = -Math.PI / 2; group.add(b);
      group.add(mesh(GEO.sphere, mt, 0.07, 0.07, 0.07, 0, 1.0, 0.22));
      break;
    }
    case 'glasses': {
      for (const sx of [-1, 1]) group.add(mesh(GEO.torus, MAT.black, 0.1, 0.1, 0.1, sx * 0.2, 0.78, 0.6, false));
      const br = mesh(GEO.cyl, MAT.black, 0.012, 0.12, 0.012, 0, 0.78, 0.6, false); br.rotation.z = Math.PI / 2; group.add(br);
      break;
    }
    case 'tophat': addTopHat(); break;
    case 'monocle': {
      addTopHat();
      group.add(mesh(GEO.torus, MAT.gold, 0.13, 0.13, 0.13, 0.2, 0.78, 0.62, false));
      const ch = mesh(GEO.cyl, MAT.gold, 0.012, 0.3, 0.012, 0.32, 0.6, 0.6, false); ch.rotation.z = 0.2; group.add(ch);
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
    case 'chef': {
      group.add(mesh(GEO.cyl, MAT.white, 0.26, 0.22, 0.26, 0, 1.08, 0.02));
      [[0, 0], [0.16, 0.08], [-0.16, 0.08], [0.08, -0.14], [-0.08, -0.14]].forEach(([x, z]) => group.add(mesh(GEO.sphere, MAT.white, 0.16, 0.16, 0.16, x, 1.3, z + 0.02)));
      break;
    }
    case 'antenna': {
      group.add(mesh(GEO.cyl, MAT.steel, 0.02, 0.4, 0.02, 0, 1.2, 0));
      group.add(mesh(GEO.sphere, MAT.red, 0.07, 0.07, 0.07, 0, 1.42, 0));
      group.add(mesh(GEO.box, MAT.steel, 0.12, 0.12, 0.3, -0.5, 0.6, 0.05));
      group.add(mesh(GEO.box, MAT.steel, 0.12, 0.12, 0.3, 0.5, 0.6, 0.05));
      break;
    }
    case 'fuse': {
      group.add(mesh(GEO.cyl, MAT.black, 0.025, 0.25, 0.025, 0, 1.12, 0));
      group.add(mesh(GEO.sphere, MAT.yellow, 0.06, 0.06, 0.06, 0, 1.27, 0));
      group.add(mesh(GEO.box, MAT.red, 0.3, 0.07, 0.3, 0, 0.78, 0.0, false));
      break;
    }
    case 'halo': {
      const h = mesh(GEO.torus, MAT.yellow, 0.3, 0.3, 0.3, 0, 1.3, 0, false); h.rotation.x = Math.PI / 2; group.add(h);
      break;
    }
    default: break;
  }
  return { group, mats };
}

/* ---------------- Estado del juego y eventos dinámicos ---------------- */
const BX = 3.4, BZ = 5.5;
const pigs = [];
const fxs = [];
let state = 'menu';
let paused = false;
let L = levelCfg(S.level);
L.timeLeft = L.time; L.earned = 0; L.paid = false;
let stamina = ST.maxSt;
let time = 0, spawnT = 0, shake = 0, combo = 0, comboT = 0;
let menuLevel = S.level;
let shopTab = 'up';
let selectedNode = null;
let missTab = 'daily';
let prevPanel = 'menu';

/* Eventos dinámicos de "ida y vuelta" en cada nivel */
const LEVEL_EVENTS = [
  { id: 'goldRush', label: '✨ ¡FIEBRE DORADA! Chanchitos valiosos', cls: 'gold', dur: 7 },
  { id: 'stampede', label: '💨 ¡ESTAMPIDA! Chanchitos acelerados', cls: 'rush', dur: 7 },
  { id: 'hyperStam', label: '⚡ ¡HORA FELIZ! Estamina al máximo', cls: 'hyper', dur: 6.5 },
  { id: 'taxCollector', label: '🎩 ¡COBRADOR VIP! Rompelo por bono x3', cls: 'gold', dur: 8 },
];
let activeEvent = null;
let nextEventT = 11;

function setEventBanner(ev) {
  const el = $('#eventBanner');
  if (!ev) {
    el.className = '';
    el.textContent = '';
    return;
  }
  el.textContent = ev.label;
  el.className = `show ${ev.cls}`;
}

function triggerDynamicEvent() {
  if (state !== 'play' || L.isBoss) return;
  const ev = LEVEL_EVENTS[Math.floor(Math.random() * LEVEL_EVENTS.length)];
  activeEvent = { ...ev, left: ev.dur };
  setEventBanner(activeEvent);
  sfx.event();

  if (ev.id === 'goldRush') {
    const goldType = TYPES.find((t) => t.id === 'dorado') || TYPES[0];
    for (let i = 0; i < 3; i++) spawnPig(false, goldType);
  } else if (ev.id === 'stampede') {
    for (let i = 0; i < 4; i++) spawnPig(false, TYPES.find((t) => t.id === 'naranja') || TYPES[0]);
  } else if (ev.id === 'hyperStam') {
    stamina = ST.maxSt;
  } else if (ev.id === 'taxCollector') {
    const vip = spawnPig(false, {
      id: 'vip', color: 0xffd24a, hp: 5, value: Math.round(35 + L.n * 12),
      speed: 1.75, scale: 1.35, minLevel: 1, w: 0, acc: 'tophat', metal: true, special: 'vip',
    });
    popText(vip.pos, '🎩 ¡VIP!');
  }
}

function spawnPig(initial = false, typeOverride = null, at = null) {
  const t = typeOverride || pickType(L.n);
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
    isBoss: false, phase: 0, screamT: 7,
    frozenT: 0,
  };
  if (at) p.pos.set(clamp(at.x, -BX, BX), 4, clamp(at.z, -BZ, BZ));
  else p.pos.set(rand(-BX + 0.5, BX - 0.5), initial ? 0 : 5, rand(-BZ + 0.5, BZ - 0.5));
  group.rotation.y = p.angle;
  scene.add(group);
  pigs.push(p);
  return p;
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
function spawnBoss() {
  const b = L.boss;
  const p = spawnPig(false, { id: b.id, color: b.color, metal: b.metal, acc: b.acc, hp: L.bossHp, value: 100, speed: 0.8, scale: b.scale, minLevel: 1, w: 0 }, new THREE.Vector3(0, 0, 0));
  p.isBoss = true; p.name = b.name; p.screamT = 8;
  p.pos.set(0, 6, -1);
  return p;
}
function spawnMinions(from, k = 3) {
  for (let i = 0; i < k; i++) {
    if (pigs.length >= 12) break;
    const a = rand(0, Math.PI * 2);
    spawnPig(false, TYPES[0], new THREE.Vector3(from.pos.x + Math.cos(a) * 1.8, 0, from.pos.z + Math.sin(a) * 1.8));
  }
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
function spawnShards(p, n = 12) {
  const mat = new THREE.MeshStandardMaterial({ color: p.t.color, roughness: 0.5, metalness: p.t.metal ? 0.6 : 0 });
  const parts = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(shardGeo, mat);
    const s = rand(0.6, 1.5) * p.sc;
    m.scale.set(s, s, s);
    m.position.copy(p.pos); m.position.y += 0.5 * p.sc;
    scene.add(m);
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
function spawnCoins(pos, n) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(coinGeo, MAT.gold);
    m.position.copy(pos); m.position.y += 0.6; scene.add(m);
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
function spawnRing(x, z, r, color = 0xffe9b0) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.04, z); scene.add(m);
  let a = 0;
  fxs.push({
    update(dt) { a += dt; const k = a / 0.4; m.scale.setScalar(1 + k * r * 2.2); m.material.opacity = 0.8 * (1 - k); return k < 1; },
    dispose() { scene.remove(m); m.geometry.dispose(); m.material.dispose(); },
  });
}
function spawnBolt(from, to) {
  const pts = [new THREE.Vector3(from.x, 0.7, from.z), new THREE.Vector3((from.x + to.x) / 2 + rand(-0.4, 0.4), 1.3, (from.z + to.z) / 2 + rand(-0.4, 0.4)), new THREE.Vector3(to.x, 0.7, to.z)];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: 0xb794f4, transparent: true, opacity: 1 });
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  let age = 0;
  fxs.push({
    update(dt) { age += dt; mat.opacity = 1 - age / 0.25; return age < 0.25; },
    dispose() { scene.remove(line); geo.dispose(); mat.dispose(); },
  });
}

/* ---------------- Modelos 3D detallados por martillo ---------------- */
function hammerModel() {
  const g = new THREE.Group();
  const mats = [];
  const reg = (m) => { mats.push(m); return m; };

  switch (S.hammer) {
    case 'juguete': {
      // Martillo de juguete de la imagen: mango violeta esculpido, cuello amarillo acanalado y fuelles azules corrugados
      const purple = reg(new THREE.MeshStandardMaterial({ color: 0x7b64d8, roughness: 0.38 }));
      const yellow = reg(new THREE.MeshStandardMaterial({ color: 0xffdf1a, roughness: 0.3 }));
      const blue = reg(new THREE.MeshStandardMaterial({ color: 0x1b9ce5, roughness: 0.32 }));
      const lightBlue = reg(new THREE.MeshStandardMaterial({ color: 0x56bcf5, roughness: 0.35 }));

      // Pomo inferior y mango violeta ergonómico
      g.add(mesh(GEO.sphere, purple, 0.16, 0.15, 0.16, 0, 2.75, 0));
      g.add(mesh(GEO.cyl, purple, 0.12, 1.5, 0.11, 0, 1.95, 0));
      g.add(mesh(GEO.sphere, purple, 0.15, 0.22, 0.13, 0, 1.32, 0));
      // Cuello amarillo con nervaduras
      g.add(mesh(GEO.box, yellow, 0.28, 0.42, 0.22, 0, 0.98, 0));
      for (const rx of [-0.08, 0, 0.08]) {
        g.add(mesh(GEO.box, purple, 0.025, 0.3, 0.24, rx, 0.98, 0, false));
      }
      // Tambor central amarillo + cúpula superior
      const drum = mesh(GEO.cyl, yellow, 0.34, 0.56, 0.34, 0, 0.42, 0);
      drum.rotation.z = Math.PI / 2;
      g.add(drum);
      g.add(mesh(GEO.sphere, yellow, 0.2, 0.18, 0.2, 0, 0.74, 0));

      // Fuelles azules corrugados a ambos lados
      for (const side of [-1, 1]) {
        const collar = mesh(GEO.cyl, lightBlue, 0.39, 0.07, 0.39, side * 0.31, 0.42, 0);
        collar.rotation.z = Math.PI / 2;
        g.add(collar);
        for (let r = 0; r < 5; r++) {
          const rad = 0.37 - r * 0.014;
          const ring = mesh(GEO.cyl, r % 2 === 0 ? blue : lightBlue, rad, 0.085, rad, side * (0.38 + r * 0.085), 0.42, 0);
          ring.rotation.z = Math.PI / 2;
          g.add(ring);
        }
      }
      break;
    }

    case 'mazo': {
      // Mazo de carpintero / obra con refuerzos metálicos
      const wood = reg(new THREE.MeshStandardMaterial({ color: 0x7a4922, roughness: 0.75 }));
      const headWood = reg(new THREE.MeshStandardMaterial({ color: 0xa66b38, roughness: 0.65 }));
      const iron = reg(new THREE.MeshStandardMaterial({ color: 0x454a52, roughness: 0.4, metalness: 0.75 }));
      g.add(mesh(GEO.cyl, wood, 0.09, 2.7, 0.09, 0, 1.65, 0));
      g.add(mesh(GEO.box, headWood, 1.35, 0.68, 0.62, 0, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.14, 0.72, 0.66, 0.62, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.14, 0.72, 0.66, -0.62, 0.36, 0));
      g.add(mesh(GEO.box, iron, 0.24, 0.72, 0.66, 0, 0.36, 0, false));
      break;
    }

    case 'hielo': {
      // Martillo criogénico con cristales y púas de hielo
      const shaft = reg(new THREE.MeshStandardMaterial({ color: 0x4b779e, roughness: 0.35, metalness: 0.5 }));
      const ice = reg(new THREE.MeshStandardMaterial({ color: 0x7be0ff, roughness: 0.18, metalness: 0.2, emissive: 0x104060 }));
      const frost = reg(new THREE.MeshStandardMaterial({ color: 0xe8fbff, roughness: 0.2, emissive: 0x225577 }));
      g.add(mesh(GEO.cyl, shaft, 0.075, 2.6, 0.075, 0, 1.6, 0));
      g.add(mesh(GEO.box, ice, 1.05, 0.56, 0.54, 0, 0.32, 0));
      for (const sx of [-1, 1]) {
        const spike = mesh(GEO.cone, frost, 0.26, 0.34, 0.26, sx * 0.66, 0.32, 0);
        spike.rotation.z = -sx * Math.PI / 2;
        g.add(spike);
      }
      g.add(mesh(GEO.cone, frost, 0.14, 0.28, 0.14, 0, 0.72, 0));
      break;
    }

    case 'dorado': {
      // Lingote Real dorado con corona y rubíes incrustados
      const gold = reg(new THREE.MeshStandardMaterial({ color: 0xffc82e, roughness: 0.22, metalness: 0.85, emissive: 0x3b2400 }));
      const velvet = reg(new THREE.MeshStandardMaterial({ color: 0x9b1b30, roughness: 0.5 }));
      const ruby = reg(new THREE.MeshStandardMaterial({ color: 0xff2a55, roughness: 0.15, emissive: 0x550011 }));
      g.add(mesh(GEO.cyl, velvet, 0.085, 2.6, 0.085, 0, 1.6, 0));
      g.add(mesh(GEO.sphere, gold, 0.14, 0.14, 0.14, 0, 2.88, 0));
      const head = mesh(GEO.cyl, gold, 0.34, 1.15, 0.34, 0, 0.35, 0);
      head.rotation.z = Math.PI / 2;
      g.add(head);
      for (const sx of [-0.58, 0.58]) {
        const cap = mesh(GEO.cyl, gold, 0.38, 0.1, 0.38, sx, 0.35, 0);
        cap.rotation.z = Math.PI / 2;
        g.add(cap);
      }
      g.add(mesh(GEO.sphere, ruby, 0.11, 0.11, 0.11, 0, 0.35, 0.34, false));
      g.add(mesh(GEO.sphere, ruby, 0.11, 0.11, 0.11, 0, 0.35, -0.34, false));
      break;
    }

    case 'rayo': {
      // Maza del Trueno con núcleo energético y anillos orbitales
      const darkMetal = reg(new THREE.MeshStandardMaterial({ color: 0x2c2447, roughness: 0.3, metalness: 0.8 }));
      const arcane = reg(new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.2, emissive: 0x3b178a }));
      const spark = reg(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, emissive: 0x0ea5e9 }));
      g.add(mesh(GEO.cyl, darkMetal, 0.08, 2.7, 0.08, 0, 1.65, 0));
      g.add(mesh(GEO.box, darkMetal, 1.15, 0.62, 0.58, 0, 0.34, 0));
      g.add(mesh(GEO.sphere, arcane, 0.34, 0.34, 0.34, 0, 0.34, 0));
      const ring1 = mesh(GEO.torus, spark, 0.44, 0.44, 0.44, 0, 0.34, 0, false);
      ring1.rotation.y = Math.PI / 2;
      g.add(ring1);
      break;
    }

    default: {
      // Martillo clásico
      const wood = reg(new THREE.MeshStandardMaterial({ color: 0xc98a3d, roughness: 0.7 }));
      const steel = reg(new THREE.MeshStandardMaterial({ color: 0x6b6f77, roughness: 0.35, metalness: 0.6 }));
      const light = reg(new THREE.MeshStandardMaterial({ color: 0xd8dbe0, roughness: 0.3, metalness: 0.6 }));
      g.add(mesh(GEO.cyl, wood, 0.08, 2.6, 0.08, 0, 1.6, 0));
      g.add(mesh(GEO.box, steel, 1.0, 0.55, 0.5, 0, 0.295, 0));
      g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, 0.5, 0.295, 0, false));
      g.add(mesh(GEO.box, light, 0.14, 0.57, 0.52, -0.5, 0.295, 0, false));
      break;
    }
  }
  return { g, mats };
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
    dispose() { scene.remove(g); mats.forEach((m) => m.dispose()); },
  });
}

const _v = new THREE.Vector3();
function damagePig(p, dmg, from, isCrit = false) {
  p.hp -= dmg; p.hitT = 1; p.squash = p.isBoss ? 0.3 : 1;
  _v.set(p.pos.x - from.x, 0, p.pos.z - from.z);
  if (_v.lengthSq() < 0.001) _v.set(rand(-1, 1), 0, rand(-1, 1));
  _v.normalize();

  // Efectos especiales por martillo
  if (ST.bonus.bounce && !p.isBoss) {
    p.air = true;
    p.vy = rand(6.5, 9.5);
    if (Math.random() < 0.35) {
      const tip = Math.max(1, Math.round(2 * L.valueMult));
      L.earned += tip;
      track('earned', tip);
      popText(p.pos, `🎈 +$${tip}`);
    }
  }
  if (ST.bonus.freeze) {
    p.frozenT = 2.2;
  }

  if (p.hp <= 0.0001) {
    breakPig(p, isCrit);
  } else {
    p.kb.copy(_v).multiplyScalar(p.isBoss ? 1.5 : 5);
    if (isCrit) popText(p.pos, '💥 ¡CRÍTICO!');
  }
}

function doHit(pt) {
  let hits = 0;
  const hitList = [];
  const isCrit = Math.random() < ST.critChance;
  const dmg = ST.power * (isCrit ? 2 : 1);

  for (const p of pigs.slice()) {
    if (p.pos.y > 1.2 && !p.isBoss) continue;
    const d = Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z);
    if (d <= ST.radius + 0.6 * p.sc * 0.6) {
      hits++;
      hitList.push(p);
      damagePig(p, dmg, pt, isCrit);
    }
  }

  const ringColor = S.hammer === 'juguete' ? 0x38bdf8
    : S.hammer === 'hielo' ? 0xa5f3fc
    : S.hammer === 'rayo' ? 0xc084fc
    : S.hammer === 'dorado' ? 0xffd24a
    : 0xffe9b0;
  spawnRing(pt.x, pt.z, ST.radius, ringColor);

  // Habilidad de cadena del Martillo del Trueno
  if (hits > 0 && ST.bonus.chain) {
    const others = pigs.filter((p) => !hitList.includes(p));
    if (others.length) {
      const extra = others[Math.floor(Math.random() * others.length)];
      spawnBolt(pt, extra.pos);
      damagePig(extra, ST.power * 0.75, pt, false);
    }
  }

  // Nodo Keystone: Réplica Sísmica
  if (hits > 0 && Math.random() < ST.shockChance) {
    spawnRing(pt.x, pt.z, ST.radius * 2.1, 0xff922b);
    for (const o of pigs) {
      if (!hitList.includes(o)) {
        const d = Math.hypot(o.pos.x - pt.x, o.pos.z - pt.z);
        if (d < ST.radius * 2.5) {
          _v.set(o.pos.x - pt.x, 0, o.pos.z - pt.z).normalize();
          o.kb.copy(_v).multiplyScalar(o.isBoss ? 1 : 6);
        }
      }
    }
  }

  sfx.impact(hits > 0);
  if (hits) { shake = Math.max(shake, isCrit ? 0.28 : 0.18); vibrate(18); }
  else { shake = Math.max(shake, 0.06); }
}

function breakPig(p, isCrit = false) {
  combo += 1; comboT = ST.comboDur;
  track('maxCombo', combo, true);
  const comboMult = 1 + Math.min(combo - 1, 6) * ST.comboStep;
  const vipMult = p.t.special === 'vip' ? 2.5 : 1;
  const critMult = isCrit ? 1.5 : 1;
  const earn = Math.max(1, Math.round(p.t.value * L.valueMult * ST.coinMult * comboMult * vipMult * critMult));
  L.earned += earn;
  track('broken', 1); track('earned', earn);
  if (isGold(p.t) || p.isBoss || p.t.special === 'vip') track('golds', 1);
  popText(p.pos, (isCrit ? '💥 ' : '+$') + (isCrit ? `$${earn}` : earn));
  const pos = p.pos.clone();
  spawnShards(p, p.isBoss ? 30 : 12);
  spawnCoins(p.pos, p.isBoss ? 16 : Math.min(7, 2 + Math.floor(p.t.value / 20)));
  sfx.break(); setTimeout(sfx.coin, 120);
  shake = Math.max(shake, p.isBoss ? 0.8 : 0.35); vibrate(p.isBoss ? 120 : 35);
  removePig(p);

  if (p.t.special === 'energy') {
    stamina = Math.min(ST.maxSt, stamina + 45); sfx.power();
    popText(pos, '⚡ ENERGÍA'); spawnRing(pos.x, pos.z, 2, 0x7bff9a);
  }
  if (p.t.special === 'bomb') {
    sfx.boom(); spawnRing(pos.x, pos.z, 3, 0xff6a3d); shake = Math.max(shake, 0.6);
    for (const o of pigs.slice()) {
      if (Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z) < 2.6) damagePig(o, o.isBoss ? 4 : 2, pos);
    }
  }
  if (p.isBoss) { bossDown(); return; }
  if (!L.isBoss && !L.paid && L.earned >= L.bill && state === 'play') {
    L.paid = true; state = 'ending'; sfx.paid();
    const st = $('#paidStamp'); st.classList.remove('show'); void st.offsetWidth; st.classList.add('show');
    setTimeout(() => endLevel(true), 1500);
  }
}
function bossDown() {
  state = 'ending';
  for (const o of pigs.slice()) { spawnShards(o, 8); removePig(o); }
  toast('👑 ¡Jefe derrotado!', 1400);
  setTimeout(() => endLevel(true), 1300);
}
function bossScream(p) {
  stamina = Math.max(0, stamina - 15);
  spawnRing(p.pos.x, p.pos.z, 4, 0xff3b3b);
  shake = Math.max(shake, 0.5); sfx.scream(); vibrate(60);
  toast(`¡${p.name} ruge! -15 de estamina`, 1300);
}

/* ---------------- Interfaz de Maestría (Skill Tree) ---------------- */
let toastTimer = null;
function toast(msg, ms = 2000) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
const PANELS = ['menu', 'shop', 'result', 'pause', 'missions'];
function showPanel(id) {
  PANELS.forEach((p) => $('#' + p).classList.toggle('hidden', p !== id));
  $('#hud').classList.toggle('hidden', !(state === 'play'));
}
function totalStars() { return Object.values(S.stars).reduce((a, b) => a + b, 0); }
function refreshMenu() {
  menuLevel = clamp(menuLevel, 1, S.level);
  const cfg = levelCfg(menuLevel);
  $('#menuInfo').textContent = `💰 ${S.coins}  ·  ⭐ ${totalStars()}`;
  $('#lvLabel').textContent = `Nivel ${menuLevel}`;
  $('#lvSub').textContent = cfg.isBoss ? `👑 Jefe: ${cfg.boss.name}` : `Escenario: ${STAGES[stageIndex(menuLevel)].name}`;
  $('#btnPlay').textContent = `Jugar nivel ${menuLevel}`;
  $('#btnMute').textContent = S.muted ? '🔇 Sonido: no' : '🔊 Sonido: sí';
  const c = claimables();
  $('#btnMissions').textContent = c ? `📜 Misiones y logros  🔴 ${c}` : '📜 Misiones y logros';
  applyStage(menuLevel);
}

function isNodeUnlocked(node, list) {
  if (node.root) return true;
  if (shopTab === 'up') return (S.up[node.req] || 0) > 0;
  return S.hammers.includes(node.req);
}

function renderMasteryTree() {
  $('#shopCoins').textContent = '$' + S.coins;
  $('#tabUp').classList.toggle('on', shopTab === 'up');
  $('#tabHam').classList.toggle('on', shopTab === 'ham');

  const list = shopTab === 'up' ? TREE_UP : TREE_HAM;
  const svg = $('#treeLines');
  const box = $('#treeNodes');
  svg.innerHTML = '';
  box.innerHTML = '';

  const map = {};
  list.forEach((n) => { map[n.id] = n; });

  // Dibujar líneas conectando nodos
  list.forEach((n) => {
    if (!n.req || !map[n.req]) return;
    const parent = map[n.req];
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', parent.x);
    line.setAttribute('y1', parent.y);
    line.setAttribute('x2', n.x);
    line.setAttribute('y2', n.y);
    const active = shopTab === 'up' ? (S.up[parent.id] || 0) > 0 : S.hammers.includes(parent.id);
    line.setAttribute('class', active ? 'tree-line active' : 'tree-line');
    svg.appendChild(line);
  });

  // Dibujar nodos
  list.forEach((n) => {
    const unlocked = isNodeUnlocked(n, list);
    const btn = document.createElement('button');
    let cls = 'tnode';
    if (n.keystone) cls += ' keystone';
    if (!unlocked) cls += ' locked';

    let icon = '🔨';
    let badge = '';
    if (shopTab === 'up') {
      const u = UPG[n.id];
      const lv = S.up[n.id] || 0;
      icon = u.icon;
      badge = `${lv}/${u.max}`;
      if (lv > 0) cls += ' owned';
      else if (unlocked) cls += ' avail';
    } else {
      const h = HAMMERS[n.id];
      const owned = S.hammers.includes(n.id);
      const eq = S.hammer === n.id;
      icon = h.icon;
      badge = eq ? 'ON' : owned ? '✔' : `$${h.cost}`;
      if (eq) cls += ' equipped';
      else if (owned) cls += ' owned';
      else if (unlocked) cls += ' avail';
    }

    if (selectedNode && selectedNode.tab === shopTab && selectedNode.id === n.id) cls += ' selected';
    btn.className = cls;
    btn.style.left = n.x + 'px';
    btn.style.top = n.y + 'px';
    btn.innerHTML = `<div class="tn-inner"><span class="tn-ic">${icon}</span><span class="tn-lv">${badge}</span></div>`;
    btn.onclick = () => {
      selectedNode = { tab: shopTab, id: n.id, unlocked };
      renderMasteryTree();
      renderNodeInspector();
    };
    box.appendChild(btn);
  });

  renderNodeInspector();
}

function renderNodeInspector() {
  const insp = $('#nodeInspector');
  if (!selectedNode || selectedNode.tab !== shopTab) {
    insp.classList.add('hidden');
    return;
  }
  insp.classList.remove('hidden');
  const { id, unlocked } = selectedNode;
  const actBtn = $('#niAction');

  if (shopTab === 'up') {
    const u = UPG[id];
    const lv = S.up[id] || 0;
    const maxed = lv >= u.max;
    const cost = upCost(id);
    $('#niIcon').textContent = u.icon;
    $('#niTitle').textContent = `${u.name} (Nv. ${lv}/${u.max})`;
    $('#niSub').textContent = u.desc;
    $('#niStat').textContent = maxed ? `Actual: ${u.val(lv)} (MÁX)` : `${u.val(lv)} → ${u.val(lv + 1)}`;

    if (!unlocked) {
      actBtn.textContent = '🔒 Bloqueado';
      actBtn.disabled = true;
    } else if (maxed) {
      actBtn.textContent = 'Completado';
      actBtn.disabled = true;
    } else {
      actBtn.textContent = `Mejorar · $${cost}`;
      actBtn.disabled = S.coins < cost;
    }
    actBtn.onclick = () => {
      if (!unlocked || maxed || S.coins < cost) return;
      S.coins -= cost;
      S.spentCoins = (S.spentCoins || 0) + cost;
      S.up[id] = lv + 1;
      ST = getStats();
      save();
      sfx.coin();
      renderMasteryTree();
    };
  } else {
    const h = HAMMERS[id];
    const owned = S.hammers.includes(id);
    const eq = S.hammer === id;
    $('#niIcon').textContent = h.icon;
    $('#niTitle').textContent = h.name;
    $('#niSub').textContent = h.desc;
    $('#niStat').textContent = eq ? 'Equipado actualmente' : owned ? 'Desbloqueado' : `Costo: $${h.cost}`;

    if (!unlocked && !owned) {
      actBtn.textContent = '🔒 Bloqueado';
      actBtn.disabled = true;
    } else if (eq) {
      actBtn.textContent = 'Equipado';
      actBtn.disabled = true;
    } else if (owned) {
      actBtn.textContent = 'Equipar';
      actBtn.disabled = false;
    } else {
      actBtn.textContent = `Forjar · $${h.cost}`;
      actBtn.disabled = S.coins < h.cost;
    }
    actBtn.onclick = () => {
      if (!owned) {
        if (!unlocked || S.coins < h.cost) return;
        S.coins -= h.cost;
        S.spentCoins = (S.spentCoins || 0) + h.cost;
        S.hammers.push(id);
      }
      S.hammer = id;
      ST = getStats();
      save();
      audio();
      sfx.impact(true); // Muestra el sonido único del martillo al equiparlo
      renderMasteryTree();
    };
  }
}

function resetMasteryTree() {
  let refund = 0;
  for (const k of Object.keys(UPG)) {
    const lv = S.up[k] || 0;
    for (let i = 0; i < lv; i++) refund += Math.round(UPG[k].base * Math.pow(UPG[k].grow, i));
    S.up[k] = 0;
  }
  for (const id of S.hammers) {
    if (id !== 'basico' && HAMMERS[id]) refund += HAMMERS[id].cost;
  }
  S.hammers = ['basico'];
  S.hammer = 'basico';
  S.spentCoins = 0;
  if (refund <= 0) {
    toast('No hay puntos invertidos para reiniciar', 1800);
    return;
  }
  S.coins += refund;
  ST = getStats();
  save();
  sfx.coin();
  toast(`♻️ Maestría reiniciada: +$${refund} devueltos`, 2500);
  renderMasteryTree();
}

function renderMissions() {
  ensureDaily();
  $('#tabDaily').classList.toggle('on', missTab === 'daily');
  $('#tabAch').classList.toggle('on', missTab === 'ach');
  const list = $('#missList'); list.innerHTML = '';
  if (missTab === 'daily') {
    $('#streakInfo').textContent = `🔥 Racha de ingreso: ${S.streak} día${S.streak === 1 ? '' : 's'} · Nuevas misiones cada día`;
    S.daily.list.forEach((d) => {
      const m = MISSIONS.find((x) => x.id === d.id);
      const done = d.prog >= d.target;
      list.appendChild(makeRow('📜', m.text(d.target), `${Math.min(d.prog, d.target)}/${d.target} · 💰 ${d.reward}`, d.prog / d.target,
        d.claimed ? '✔' : 'Reclamar', d.claimed || !done, () => { d.claimed = true; S.coins += d.reward; save(); sfx.coin(); renderMissions(); }));
    });
  } else {
    $('#streakInfo').textContent = 'Logros permanentes';
    ACH.forEach((a) => {
      const v = statVal(a.key), done = v >= a.target, cl = !!S.claimedAch[a.id];
      list.appendChild(makeRow('🏆', a.text, `${Math.min(v, a.target)}/${a.target} · 💰 ${a.reward}`, v / a.target,
        cl ? '✔' : 'Reclamar', cl || !done, () => { S.claimedAch[a.id] = true; S.coins += a.reward; save(); sfx.coin(); renderMissions(); }));
    });
  }
}

function makeRow(icon, title, sub, pct, btnText, btnDisabled, onClick) {
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = `<div class="ic">${icon}</div><div class="info"><div class="nm"></div>${pct !== null ? '<div class="bar"><i></i></div>' : ''}<div class="vl"></div></div>`;
  row.querySelector('.nm').textContent = title;
  row.querySelector('.vl').textContent = sub;
  if (pct !== null) row.querySelector('.bar i').style.width = Math.min(100, pct * 100) + '%';
  const b = document.createElement('button'); b.className = 'buy'; b.textContent = btnText; b.disabled = btnDisabled; b.onclick = onClick;
  row.appendChild(b);
  return row;
}

let hudCache = {};
const domCache = {};
const dom = (id) => domCache[id] || (domCache[id] = document.getElementById(id));
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; dom(id).textContent = v; } }
function setStyle(id, prop, v) { const k = id + prop; if (hudCache[k] !== v) { hudCache[k] = v; dom(id).style[prop] = v; } }
function updateHud() {
  const tl = Math.ceil(L.timeLeft);
  setTxt('hTime', `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`);
  dom('hTime').classList.toggle('low', L.timeLeft <= 10 && state === 'play');
  setTxt('hLevel', (L.isBoss ? '👑 ' : '') + 'Nivel ' + L.n);
  setTxt('hCoins', '💰 ' + S.coins);
  const fill = dom('billFill');
  if (L.isBoss) {
    const b = pigs.find((p) => p.isBoss);
    const frac = b ? clamp(b.hp / b.maxHp, 0, 1) : 0;
    setStyle('billFill', 'width', Math.round(frac * 100) + '%'); fill.classList.add('boss'); fill.classList.remove('done');
    setTxt('billTxt', `${L.boss.name}  ${Math.ceil(frac * 100)}%`);
  } else {
    fill.classList.remove('boss');
    setTxt('billTxt', `Cuenta $${L.earned} / $${L.bill}`);
    setStyle('billFill', 'width', Math.round(Math.min(100, (L.earned / L.bill) * 100)) + '%'); fill.classList.toggle('done', L.paid);
  }
  const sfr = stamina / ST.maxSt;
  setStyle('stamFill', 'width', Math.round(sfr * 100) + '%');
  setStyle('stamFill', 'background', sfr > 0.5 ? '' : sfr > 0.25 ? 'linear-gradient(#ffe066,#e0a800)' : 'linear-gradient(#ff8080,#d12f2f)');
  setTxt('stamTxt', `Estamina ${Math.floor(stamina)}/${ST.maxSt}`);
  setTxt('combo', combo >= 2 ? `COMBO x${combo}` : '');
}

/* ---------------- Flujo de niveles ---------------- */
function startLevel(n) {
  clearAll();
  L = levelCfg(n); L.timeLeft = L.time; L.earned = 0; L.paid = false;
  ST = getStats(); stamina = ST.maxSt; combo = 0; comboT = 0; spawnT = 0; paused = false;
  activeEvent = null; nextEventT = rand(9, 13); setEventBanner(null);
  state = 'play'; hudCache = {};
  music.boss = L.isBoss;
  applyStage(n);
  $('#paidStamp').classList.remove('show');
  for (let i = 0; i < Math.min(3, L.maxPigs); i++) spawnPig(true);
  showPanel(null);
  if (L.isBoss) { spawnBoss(); toast(`👑 ¡Jefe: ${L.boss.name}!`, 2600); }
  else if (n === 1) toast('¡Tocá la pantalla para golpear a los chanchitos!', 3500);
  else if (n > 1 && stageIndex(n) !== stageIndex(n - 1)) toast(`Nuevo escenario: ${STAGES[stageIndex(n)].name}`, 2600);
}
function endLevel(bossWin = false) {
  state = 'result';
  activeEvent = null; setEventBanner(null);
  const win = L.isBoss ? bossWin : (bossWin || L.earned >= L.bill);
  let reward, stars = 0;
  if (win) {
    if (L.isBoss) {
      const r = L.timeLeft / L.time;
      stars = r >= 0.5 ? 3 : r >= 0.25 ? 2 : 1;
      reward = Math.round(150 + L.n * 25 + stars * 30);
    } else {
      const r = L.timeLeft / L.time;
      stars = r >= 0.45 ? 3 : r >= 0.2 ? 2 : 1;
      reward = Math.round(25 + L.n * 10 + L.timeLeft * 1.5 + stars * 10);
    }
    S.level = Math.max(S.level, L.n + 1); S.best = Math.max(S.best, L.n);
    S.stars[L.n] = Math.max(S.stars[L.n] | 0, stars);
    track('wins', 1); if (L.isBoss) track('bosses', 1);
    sfx.win();
  } else {
    reward = Math.round(L.earned * 0.4); sfx.lose();
  }
  S.coins += reward; save();
  let extra = '';
  if (win && stageIndex(L.n + 1) !== stageIndex(L.n)) extra = `\nNuevo escenario: ${STAGES[stageIndex(L.n + 1)].name}`;
  $('#resTitle').textContent = win ? (L.isBoss ? '¡Jefe derrotado!' : '¡Cuenta pagada!') : (L.isBoss ? 'El jefe ganó...' : 'No alcanzó...');
  $('#resStars').textContent = win ? '⭐'.repeat(stars) + '☆'.repeat(3 - stars) : '😿';
  $('#resText').textContent = (L.isBoss ? (win ? `Lo derrotaste con ${Math.ceil(L.timeLeft)} s de sobra.` : 'Se acabó el tiempo.') : (win ? `Pagaste la cuenta de $${L.bill} con ${Math.ceil(L.timeLeft)} s de sobra.` : `Juntaste $${L.earned} de $${L.bill}.`)) + extra;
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
  const isHyper = activeEvent && activeEvent.id === 'hyperStam';
  const cost = isHyper ? 0 : ST.cost;
  if (stamina < cost) {
    sfx.tired();
    const s = $('.stam'); s.classList.remove('tired'); void s.offsetWidth; s.classList.add('tired');
    return;
  }
  stamina -= cost;
  track('hits', 1);
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(plane, hitPt)) return;
  hitPt.x = clamp(hitPt.x, -4.3, 4.3); hitPt.z = clamp(hitPt.z, -7, 7);
  swingHammer(hitPt.clone());
}, { passive: false });

function goMenu() { state = 'menu'; paused = false; music.boss = false; activeEvent = null; setEventBanner(null); menuLevel = S.level; clearAll(); L = levelCfg(menuLevel); L.timeLeft = L.time; L.earned = 0; L.paid = false; refreshMenu(); showPanel('menu'); }
$('#btnPlay').onclick = () => { audio(); startLevel(menuLevel); };
$('#lvPrev').onclick = () => { menuLevel = Math.max(1, menuLevel - 1); refreshMenu(); };
$('#lvNext').onclick = () => { menuLevel = Math.min(S.level, menuLevel + 1); refreshMenu(); };
$('#btnShop').onclick = () => { prevPanel = 'menu'; selectedNode = { tab: shopTab, id: shopTab === 'up' ? 'power' : 'basico', unlocked: true }; renderMasteryTree(); showPanel('shop'); };
$('#btnResShop').onclick = () => { prevPanel = 'result'; selectedNode = { tab: shopTab, id: shopTab === 'up' ? 'power' : 'basico', unlocked: true }; renderMasteryTree(); showPanel('shop'); };
$('#btnShopBack').onclick = () => { if (prevPanel === 'result') showPanel('result'); else { refreshMenu(); showPanel('menu'); } };
$('#btnMasteryPlay').onclick = () => { audio(); startLevel(prevPanel === 'result' ? Math.min(L.n + 1, S.level) : menuLevel); };
$('#btnResetTree').onclick = () => resetMasteryTree();
$('#tabUp').onclick = () => { shopTab = 'up'; selectedNode = { tab: 'up', id: 'power', unlocked: true }; renderMasteryTree(); };
$('#tabHam').onclick = () => { shopTab = 'ham'; selectedNode = { tab: 'ham', id: 'basico', unlocked: true }; renderMasteryTree(); };
$('#niClose').onclick = () => { selectedNode = null; $('#nodeInspector').classList.add('hidden'); renderMasteryTree(); };
$('#btnMissions').onclick = () => { renderMissions(); showPanel('missions'); };
$('#btnMissBack').onclick = () => { refreshMenu(); showPanel('menu'); };
$('#tabDaily').onclick = () => { missTab = 'daily'; renderMissions(); };
$('#tabAch').onclick = () => { missTab = 'ach'; renderMissions(); };
$('#btnNext').onclick = () => startLevel(Math.min(L.n + 1, S.level));
$('#btnRetry').onclick = () => startLevel(L.n);
$('#btnResMenu').onclick = () => goMenu();
$('#btnMute').onclick = () => { audio(); S.muted = !S.muted; setMusicMuted(S.muted); save(); refreshMenu(); };
$('#btnPause').onclick = () => { if (state === 'play') { paused = true; $('#pause').classList.remove('hidden'); } };
$('#btnResume').onclick = () => { paused = false; $('#pause').classList.add('hidden'); };
$('#btnQuit').onclick = () => goMenu();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state === 'play' && !paused) { paused = true; $('#pause').classList.remove('hidden'); }
    if (actx && actx.state === 'running') actx.suspend();
  } else if (actx && actx.state === 'suspended') actx.resume();
});

/* ---------------- Bucle principal ---------------- */
function updatePigs(dt) {
  const isStampede = activeEvent && activeEvent.id === 'stampede';
  for (const p of pigs) {
    if (p.frozenT > 0) p.frozenT = Math.max(0, p.frozenT - dt);

    if (p.air) {
      p.vy -= 30 * dt; p.pos.y += p.vy * dt;
      if (p.pos.y <= 0) {
        p.pos.y = 0;
        if (p.vy < -4) { p.vy = -p.vy * 0.3; p.squash = 0.6; } else { p.vy = 0; p.air = false; }
      }
    }
    if (p.isBoss && state === 'play' && !p.air && p.frozenT <= 0) {
      p.screamT -= dt;
      if (p.screamT <= 0) { p.screamT = 9; bossScream(p); }
      const frac = p.hp / p.maxHp;
      const ph = frac < 0.25 ? 3 : frac < 0.5 ? 2 : frac < 0.75 ? 1 : 0;
      if (ph > p.phase) { p.phase = ph; spawnMinions(p, 3); toast(`¡${p.name} llama refuerzos!`, 1400); }
    }
    let moving = false;
    if (p.frozenT <= 0) {
      if (p.wait > 0) p.wait -= dt;
      else {
        const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.2) { p.wait = p.isBoss ? rand(0.1, 0.6) : rand(0.3, 1.4); p.target.set(rand(-BX, BX), 0, rand(-BZ, BZ)); }
        else {
          const rushMult = isStampede && !p.isBoss ? 1.55 : 1;
          const sp = 1.1 * p.t.speed * L.speedMult * rushMult * (1 + p.phase * 0.25);
          p.pos.x += (dx / d) * sp * dt; p.pos.z += (dz / d) * sp * dt;
          const want = Math.atan2(dx, dz);
          let da = want - p.angle; da = Math.atan2(Math.sin(da), Math.cos(da));
          p.angle += da * Math.min(1, dt * 8);
          moving = true;
        }
      }
    }
    if (p.kb.lengthSq() > 0.01) { p.pos.x += p.kb.x * dt; p.pos.z += p.kb.z * dt; p.kb.multiplyScalar(Math.max(0, 1 - dt * 6)); }
    p.pos.x = clamp(p.pos.x, -BX, BX); p.pos.z = clamp(p.pos.z, -BZ, BZ);
    p.ph += dt * 9 * p.t.speed;
    const hop = moving && !p.air ? Math.abs(Math.sin(p.ph)) * 0.1 * p.sc : 0;
    if (!p.air) p.pos.y = hop;
    p.group.rotation.y = p.angle;
    p.squash = Math.max(0, p.squash - dt * 4);
    p.group.scale.set(p.sc * (1 + p.squash * 0.25), p.sc * (1 - p.squash * 0.35), p.sc * (1 + p.squash * 0.25));
    p.hitT = Math.max(0, p.hitT - dt * 5);

    if (p.frozenT > 0) {
      for (const m of p.mats) m.emissive.setRGB(0.15, 0.45, 0.75);
    } else {
      const fl = p.hitT * 0.8 + (p.isBoss && p.phase >= 2 ? 0.12 + Math.sin(time * 8) * 0.08 : 0);
      for (const m of p.mats) m.emissive.setRGB(fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl);
    }
  }
  for (let i = 0; i < pigs.length; i++) for (let j = i + 1; j < pigs.length; j++) {
    const a = pigs[i], b = pigs[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz), min = (a.sc + b.sc) * 0.55;
    if (d > 0.001 && d < min) {
      const push = (min - d) * 0.5;
      const wa = a.isBoss ? 0.15 : 1, wb = b.isBoss ? 0.15 : 1;
      a.pos.x -= (dx / d) * push * wa; a.pos.z -= (dz / d) * push * wa;
      b.pos.x += (dx / d) * push * wb; b.pos.z += (dz / d) * push * wb;
    }
  }
}
function update(dt) {
  time += dt;
  if (!paused) {
    if (state === 'play') {
      L.timeLeft -= dt;
      const regenMult = activeEvent && activeEvent.id === 'hyperStam' ? 3 : 1;
      stamina = Math.min(ST.maxSt, stamina + ST.regen * regenMult * dt);
      if (combo > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }

      // Ciclo de eventos dinámicos durante la partida
      if (activeEvent) {
        activeEvent.left -= dt;
        if (activeEvent.left <= 0) {
          activeEvent = null;
          setEventBanner(null);
          nextEventT = rand(11, 16);
        }
      } else if (!L.isBoss && L.timeLeft > 8) {
        nextEventT -= dt;
        if (nextEventT <= 0) triggerDynamicEvent();
      }

      if (L.timeLeft <= 0) { L.timeLeft = 0; endLevel(false); }
    }
    if (state === 'play' || state === 'menu') {
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = L.isBoss ? 2.5 : (activeEvent && activeEvent.id === 'stampede' ? 0.55 : L.spawnInt);
        const normal = pigs.filter((p) => !p.isBoss).length;
        if (normal < L.maxPigs) spawnPig(false);
      }
    }
    updatePigs(dt);
    for (let i = fxs.length - 1; i >= 0; i--) {
      if (!fxs[i].update(dt)) { if (fxs[i].dispose) fxs[i].dispose(); fxs.splice(i, 1); }
    }
  }
  shake = Math.max(0, shake - dt * 1.2);
  camera.position.set(camBase.x + rand(-1, 1) * shake, camBase.y + rand(-1, 1) * shake * 0.6, camBase.z + rand(-1, 1) * shake);
  camera.lookAt(0, 0, 0.3);
  if (state === 'play' || state === 'ending') updateHud();
}
let last = performance.now();
let fpsAcc = 0, fpsFrames = 0, quality = 2;
function adaptQuality(dt) {
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc < 2) return;
  const fps = fpsFrames / fpsAcc;
  fpsAcc = 0; fpsFrames = 0;
  if (fps < 42 && quality > 0 && !paused) {
    quality--;
    if (quality === 1) { pixelCap = 1; renderer.setPixelRatio(1); renderer.setSize(window.innerWidth, window.innerHeight, false); }
    else { renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  }
}
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  adaptQuality(dt);
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

/* ---------------- Inicio ---------------- */
function dailyLogin() {
  const today = dateStr();
  if (S.lastLogin === today) return;
  const yest = dateStr(new Date(Date.now() - 864e5));
  S.streak = S.lastLogin === yest ? S.streak + 1 : 1;
  S.lastLogin = today;
  const bonus = 20 * Math.min(S.streak, 7);
  S.coins += bonus; save();
  setTimeout(() => toast(`🎁 Bonus diario (día ${S.streak}): +💰 ${bonus}`, 3200), 600);
}
resize();
ensureDaily();
dailyLogin();
refreshMenu();
showPanel('menu');
for (let i = 0; i < 5; i++) spawnPig(true);
requestAnimationFrame(loop);
