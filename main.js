import * as THREE from 'three';

/* =========================================================
   A ROMPER CHANCHITOS  -  juego 3D para móviles (original)
   v4: maestría visual, economía de estamina equilibrada, colección y escenarios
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
  up: { stamina: 0, regen: 0, power: 0, size: 0, value: 0 },
  hammers: ['basico'], hammer: 'basico', pigDex: ['rosa'],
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
        pigDex: Array.isArray(s.pigDex) ? s.pigDex : ['rosa'],
        stars: s.stars || {}, claimedAch: s.claimedAch || {},
      };
    }
  } catch (e) { /* ignore */ }
  return JSON.parse(JSON.stringify(defaultSave));
}
let S = loadSave();
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }

/* ---------------- Mejoras y martillos ---------------- */
const UPG = {
  stamina: { icon: '💪', name: 'Resistencia', desc: 'Aumenta la estamina máxima en 10 puntos', base: 500, grow: 1.85, max: 20, val: (l) => `${100 + 10 * l}` },
  regen:   { icon: '🔋', name: 'Recuperación', desc: 'Recupera estamina más rápido con el tiempo', base: 700, grow: 1.9, max: 12, val: (l) => `${(1.6 + 0.3 * l).toFixed(1)}/s` },
  power:   { icon: '🔨', name: 'Fuerza', desc: 'Cada golpe hace más daño', base: 60, grow: 1.6, max: 12, val: (l) => `${(1 + 0.5 * l).toFixed(1)}` },
  size:    { icon: '⭕', name: 'Martillo grande', desc: 'Golpea un área más amplia', base: 50, grow: 1.5, max: 12, val: (l) => `${(0.85 + 0.08 * l).toFixed(2)}` },
  value:   { icon: '💰', name: 'Monedas+', desc: 'Cada chanchito da más dinero', base: 45, grow: 1.5, max: 20, val: (l) => `+${20 * l}%` },
};
const upCost = (k) => Math.round(UPG[k].base * Math.pow(UPG[k].grow, S.up[k]));

const HAMMERS = {
  basico: { name: 'Martillo clásico', cost: 0, desc: 'El de siempre', wood: 0xc98a3d, head: 0x6b6f77, shine: 0xd8dbe0, bonus: {} },
  mazo:   { name: 'Mazo de carpintero', cost: 400, desc: '+0.12 de área de golpe', wood: 0x8a5a2b, head: 0x9b6a3a, shine: 0xc99a62, bonus: { radius: 0.12 }, hs: [1.3, 0.7, 0.62] },
  hielo:  { name: 'Martillo de hielo', cost: 900, desc: 'Cada golpe gasta 2 de estamina menos', wood: 0x9fd8ff, head: 0x6fc3ff, shine: 0xffffff, bonus: { cost: -2 }, glow: 0x113355 },
  dorado: { name: 'Martillo dorado', cost: 1600, desc: '+40% de dinero', wood: 0xffe08a, head: 0xffc12e, shine: 0xfff3c4, bonus: { coin: 0.4 }, glow: 0x442a00 },
  rayo:   { name: 'Maza del trueno', cost: 3000, desc: '+1 de fuerza y +0.1 de área', wood: 0x4b3a7a, head: 0x7a4bff, shine: 0xe0d0ff, bonus: { power: 1, radius: 0.1 }, hs: [1.2, 0.65, 0.6], glow: 0x2a1566 },

  cobre: { name: 'Martillo de cobre', cost: 5200, desc: '+0.25 de área', wood: 0x9b5a35, head: 0xb87333, shine: 0xffd0a0, bonus: { radius: 0.25 } },
  magma: { name: 'Martillo magma', cost: 6800, desc: '+1.5 de fuerza', wood: 0x6b2118, head: 0xf04a20, shine: 0xffc04a, bonus: { power: 1.5 }, glow: 0x661400 },
  esmeralda: { name: 'Martillo esmeralda', cost: 8500, desc: '+30% de monedas', wood: 0x176b4b, head: 0x22c982, shine: 0xb5ffe0, bonus: { coin: 0.3 }, glow: 0x06452b },
  lunar: { name: 'Martillo lunar', cost: 10500, desc: 'Menor gasto de estamina', wood: 0x343b72, head: 0xb8c7ff, shine: 0xffffff, bonus: { cost: -1 }, glow: 0x20285c },
  cristal: { name: 'Martillo de cristal', cost: 12800, desc: '+2 de fuerza', wood: 0x6c9da8, head: 0x8ff3ff, shine: 0xffffff, bonus: { power: 2 }, glow: 0x164d66 },
  sombra: { name: 'Martillo sombrío', cost: 15500, desc: '+0.2 de área y +20% monedas', wood: 0x292638, head: 0x51436d, shine: 0xc7a9ff, bonus: { radius: 0.2, coin: 0.2 }, glow: 0x211039 },
  solar: { name: 'Martillo solar', cost: 18500, desc: '+50% de monedas', wood: 0xd68c24, head: 0xffdc42, shine: 0xffffff, bonus: { coin: 0.5 }, glow: 0x6b3b00 },
  neon: { name: 'Martillo neón', cost: 22000, desc: '+2.5 de fuerza', wood: 0x193c4a, head: 0x19e6d2, shine: 0xd2ffff, bonus: { power: 2.5 }, glow: 0x075b68 },
  galaxia: { name: 'Martillo galaxia', cost: 27000, desc: '+0.3 de área y +35% monedas', wood: 0x39205f, head: 0x9a5cff, shine: 0xffd8ff, bonus: { radius: 0.3, coin: 0.35 }, glow: 0x28104b },
  legendario: { name: 'Martillo legendario', cost: 33000, desc: '+3 de fuerza y +50% monedas', wood: 0x6e3416, head: 0xffb52e, shine: 0xffffff, bonus: { power: 3, coin: 0.5 }, glow: 0x6a3100 },
};
function getStats() {
  const u = S.up, b = HAMMERS[S.hammer].bonus;
  return {
    maxSt: 100 + 10 * u.stamina,
    regen: 2.2 + 0.35 * u.regen,
    power: 1 + 0.5 * u.power + (b.power || 0),
    radius: 0.85 + 0.08 * u.size + (b.radius || 0),
    coinMult: 1 + 0.2 * u.value + (b.coin || 0),
    cost: Math.max(5, 5 + (b.cost || 0)),
  };
}
let ST = getStats();

/* ---------------- Escenarios y jefes ---------------- */
const STAGES = [
  { name: 'Oficina', tex: 'wood', bg: 0x120c08, floor: 0x1a110b, hemi: 0xffe8cc },
  { name: 'Cocina', tex: 'tile', bg: 0x0e1520, floor: 0x1b2633, hemi: 0xe6f2ff },
  { name: 'Taller', tex: 'concrete', bg: 0x111111, floor: 0x1d1d1f, hemi: 0xfff0d0 },
  { name: 'Casino', tex: 'felt', bg: 0x1a0510, floor: 0x2a0a1a, hemi: 0xffd9e6 },
  { name: 'Playa', tex: 'wood', bg: 0x75c9e8, floor: 0xd8bd82, hemi: 0xfff2c2 },
  { name: 'Espacio', tex: 'concrete', bg: 0x090d2b, floor: 0x25264d, hemi: 0xc8d7ff },
  { name: 'Bosque', tex: 'wood', bg: 0x163b27, floor: 0x285338, hemi: 0xd4ffd8 },
  { name: 'Volcán', tex: 'concrete', bg: 0x32130e, floor: 0x542018, hemi: 0xffb28a },
  { name: 'Reino Helado', tex: 'tile', bg: 0x9bc9e8, floor: 0x668eaf, hemi: 0xffffff },
  { name: 'Ciudad Neón', tex: 'felt', bg: 0x160d35, floor: 0x292044, hemi: 0xe6c8ff },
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
  { id: 'rosa', name: 'Clásico Rosa', color: 0xf4a3b0, hp: 1, value: 4,  speed: 1.0, scale: 1.0,  minLevel: 1,  w: 10 },
  { id: 'celeste', name: 'Celestito', color: 0x8fd3f4, hp: 2, value: 12,  speed: 1.1, scale: 1.0,  minLevel: 2,  w: 6, acc: 'bow' },
  { id: 'energia', name: 'Energético', color: 0xfff176, hp: 1, value: 10,  speed: 1.2, scale: 0.9,  minLevel: 3,  w: 1.6, acc: 'halo', special: 'energy' },
  { id: 'verde', name: 'Verdecito', color: 0x9be39b, hp: 2, value: 15,  speed: 1.4, scale: 1.0,  minLevel: 3,  w: 6, acc: 'glasses' },
  { id: 'naranja', name: 'Naranjita', color: 0xffa94d, hp: 1, value: 20,  speed: 2.3, scale: 0.7,  minLevel: 4,  w: 4 },
  { id: 'violeta', name: 'Violeta', color: 0xc3a2f0, hp: 3, value: 25,  speed: 1.0, scale: 1.05, minLevel: 5,  w: 4, acc: 'tophat' },
  { id: 'fiesta', name: 'Fiestero', color: 0xff8fd0, hp: 2, value: 30,  speed: 1.6, scale: 0.95, minLevel: 6,  w: 3, acc: 'party' },
  { id: 'dorado', name: 'Dorado', color: 0xffd24a, hp: 4, value: 60,  speed: 1.2, scale: 1.0,  minLevel: 7,  w: 2, acc: 'crown', metal: true },
  { id: 'bomba', name: 'Explosivo', color: 0x3a3a3a, hp: 1, value: 35,  speed: 1.3, scale: 1.0,  minLevel: 8,  w: 2, acc: 'fuse', special: 'bomb' },
  { id: 'gigante', name: 'Gigante', color: 0xf08080, hp: 8, value: 90,  speed: 0.6, scale: 1.6,  minLevel: 9,  w: 2 },
  { id: 'diamante', name: 'Diamante', color: 0x9ff3ff, hp: 5, value: 150, speed: 1.8, scale: 1.0,  minLevel: 12, w: 1, acc: 'crown', metal: true },,
  { id: 'pig_12', name: 'Pirata', color: 0x75452a, hp: 3, value: 80, speed: 0.85, scale: 0.88, minLevel: 13, w: 7, acc: 'tophat' },
  { id: 'pig_13', name: 'Astronauta', color: 0xadb8c8, hp: 4, value: 85, speed: 0.97, scale: 0.96, minLevel: 14, w: 6, acc: 'antenna' },
  { id: 'pig_14', name: 'Vampiro', color: 0x59345f, hp: 5, value: 90, speed: 1.09, scale: 1.04, minLevel: 15, w: 5, acc: 'tophat' },
  { id: 'pig_15', name: 'Ninja', color: 0x252525, hp: 1, value: 95, speed: 1.21, scale: 1.12, minLevel: 16, w: 4, acc: 'glasses' },
  { id: 'pig_16', name: 'Vaquero', color: 0x9a6334, hp: 2, value: 100, speed: 1.33, scale: 0.88, minLevel: 17, w: 3, acc: 'tophat' },
  { id: 'pig_17', name: 'Médico', color: 0xf2f2f2, hp: 3, value: 105, speed: 1.45, scale: 0.96, minLevel: 18, w: 2, acc: 'chef' },
  { id: 'pig_18', name: 'Bombero', color: 0xd94335, hp: 4, value: 110, speed: 0.85, scale: 1.04, minLevel: 19, w: 7, acc: 'antenna' },
  { id: 'pig_19', name: 'Policía', color: 0x253d70, hp: 5, value: 115, speed: 0.97, scale: 1.12, minLevel: 20, w: 6, acc: 'glasses' },
  { id: 'pig_20', name: 'Mago', color: 0x6537a5, hp: 1, value: 120, speed: 1.09, scale: 0.88, minLevel: 21, w: 5, acc: 'party' },
  { id: 'pig_21', name: 'Robot', color: 0x8b9ba8, hp: 2, value: 125, speed: 1.21, scale: 0.96, minLevel: 22, w: 4, acc: 'antenna' },
  { id: 'pig_22', name: 'Fantasma', color: 0xd8e4ee, hp: 3, value: 130, speed: 1.33, scale: 1.04, minLevel: 23, w: 3, acc: 'halo' },
  { id: 'pig_23', name: 'Dragón', color: 0x3e9b56, hp: 4, value: 135, speed: 1.45, scale: 1.12, minLevel: 24, w: 2, acc: 'crown' },
  { id: 'pig_24', name: 'Rey Helado', color: 0x76d9f2, hp: 5, value: 140, speed: 0.85, scale: 0.88, minLevel: 25, w: 7, acc: 'crown' },
  { id: 'pig_25', name: 'Momia', color: 0xc9b98b, hp: 1, value: 145, speed: 0.97, scale: 0.96, minLevel: 26, w: 6, acc: 'tophat' },
  { id: 'pig_26', name: 'Alien', color: 0x7dce67, hp: 2, value: 150, speed: 1.09, scale: 1.04, minLevel: 27, w: 5, acc: 'antenna' },
  { id: 'pig_27', name: 'Samurái', color: 0xb83a35, hp: 3, value: 155, speed: 1.21, scale: 1.12, minLevel: 28, w: 4, acc: 'tophat' },
  { id: 'pig_28', name: 'Científico', color: 0x65c5c2, hp: 4, value: 160, speed: 1.33, scale: 0.88, minLevel: 29, w: 3, acc: 'glasses' },
  { id: 'pig_29', name: 'Deportivo', color: 0x2f9cdd, hp: 5, value: 165, speed: 1.45, scale: 0.96, minLevel: 30, w: 2, acc: 'bow' },
  { id: 'pig_30', name: 'Rockero', color: 0x333333, hp: 1, value: 170, speed: 0.85, scale: 1.04, minLevel: 31, w: 7, acc: 'glasses' },
  { id: 'pig_31', name: 'Chef Real', color: 0xffd6dd, hp: 2, value: 175, speed: 0.97, scale: 1.12, minLevel: 32, w: 6, acc: 'chef' },
  { id: 'pig_32', name: 'Arcoíris', color: 0xe879c5, hp: 3, value: 180, speed: 1.09, scale: 0.88, minLevel: 33, w: 5, acc: 'halo' },
  { id: 'pig_33', name: 'Tóxico', color: 0x79b52c, hp: 4, value: 185, speed: 1.21, scale: 0.96, minLevel: 34, w: 4, acc: 'antenna' },
  { id: 'pig_34', name: 'Cibernético', color: 0x4a6e9c, hp: 5, value: 190, speed: 1.33, scale: 1.04, minLevel: 35, w: 3, acc: 'antenna' },
  { id: 'pig_35', name: 'Dulce', color: 0xf4a6c8, hp: 1, value: 195, speed: 1.45, scale: 1.12, minLevel: 36, w: 2, acc: 'party' },
  { id: 'pig_36', name: 'Trueno', color: 0xe6d64a, hp: 2, value: 200, speed: 0.85, scale: 0.88, minLevel: 37, w: 7, acc: 'halo' },
  { id: 'pig_37', name: 'Marino', color: 0x276caa, hp: 3, value: 205, speed: 0.97, scale: 0.96, minLevel: 38, w: 6, acc: 'crown' },
  { id: 'pig_38', name: 'Selvático', color: 0x367a3c, hp: 4, value: 210, speed: 1.09, scale: 1.04, minLevel: 39, w: 5, acc: 'tophat' },
  { id: 'pig_39', name: 'Faraón', color: 0xd7ad42, hp: 5, value: 215, speed: 1.21, scale: 1.12, minLevel: 40, w: 4, acc: 'crown' },
  { id: 'pig_40', name: 'Demonio', color: 0x9c3030, hp: 1, value: 220, speed: 1.33, scale: 0.88, minLevel: 41, w: 3, acc: 'tophat' },
  { id: 'pig_41', name: 'Ángel', color: 0xf1e9d9, hp: 2, value: 225, speed: 1.45, scale: 0.96, minLevel: 42, w: 2, acc: 'halo' },
  { id: 'pig_42', name: 'Mecánico', color: 0x777777, hp: 3, value: 230, speed: 0.85, scale: 1.04, minLevel: 43, w: 7, acc: 'glasses' },
  { id: 'pig_43', name: 'Bailarín', color: 0xc04caa, hp: 4, value: 235, speed: 0.97, scale: 1.12, minLevel: 44, w: 6, acc: 'party' },
  { id: 'pig_44', name: 'Hacker', color: 0x27c47b, hp: 5, value: 240, speed: 1.09, scale: 0.88, minLevel: 45, w: 5, acc: 'glasses' },
  { id: 'pig_45', name: 'Pintor', color: 0xe58d42, hp: 1, value: 245, speed: 1.21, scale: 0.96, minLevel: 46, w: 4, acc: 'tophat' },
  { id: 'pig_46', name: 'Astral', color: 0x5553a6, hp: 2, value: 250, speed: 1.33, scale: 1.04, minLevel: 47, w: 3, acc: 'halo' },
  { id: 'pig_47', name: 'Gólem', color: 0x777b82, hp: 3, value: 255, speed: 1.45, scale: 1.12, minLevel: 48, w: 2, acc: 'antenna' },
  { id: 'pig_48', name: 'Rubí', color: 0xb51e48, hp: 4, value: 260, speed: 0.85, scale: 0.88, minLevel: 49, w: 7, acc: 'crown' },
  { id: 'pig_49', name: 'Zafiro', color: 0x2872c9, hp: 5, value: 265, speed: 0.97, scale: 0.96, minLevel: 50, w: 6, acc: 'crown' },
  { id: 'pig_50', name: 'Esmeralda', color: 0x26965a, hp: 1, value: 270, speed: 1.09, scale: 1.04, minLevel: 51, w: 5, acc: 'crown' },
  { id: 'pig_51', name: 'Amatista', color: 0x8750b9, hp: 2, value: 275, speed: 1.21, scale: 1.12, minLevel: 52, w: 4, acc: 'crown' },
  { id: 'pig_52', name: 'Dorado Real', color: 0xd6a72c, hp: 3, value: 280, speed: 1.33, scale: 0.88, minLevel: 53, w: 3, acc: 'crown' },
  { id: 'pig_53', name: 'Lava', color: 0xe14b22, hp: 4, value: 285, speed: 1.45, scale: 0.96, minLevel: 54, w: 2, acc: 'fuse' },
  { id: 'pig_54', name: 'Glaciar', color: 0x9beaff, hp: 5, value: 290, speed: 0.85, scale: 1.04, minLevel: 55, w: 7, acc: 'halo' },
  { id: 'pig_55', name: 'Nebulosa', color: 0x6746a8, hp: 1, value: 295, speed: 0.97, scale: 1.12, minLevel: 56, w: 6, acc: 'halo' },
  { id: 'pig_56', name: 'Campeón', color: 0xd0a23a, hp: 2, value: 300, speed: 1.09, scale: 0.88, minLevel: 57, w: 5, acc: 'tophat' },
  { id: 'pig_57', name: 'Rey Galáctico', color: 0x5547b8, hp: 3, value: 305, speed: 1.21, scale: 0.96, minLevel: 58, w: 4, acc: 'crown' },
  { id: 'pig_58', name: 'Mítico', color: 0xf5f5f5, hp: 4, value: 310, speed: 1.33, scale: 1.04, minLevel: 59, w: 3, acc: 'party' },
  { id: 'pig_59', name: 'Supremo', color: 0xff5a7a, hp: 5, value: 315, speed: 1.45, scale: 1.12, minLevel: 60, w: 2, acc: 'crown' },
  { id: 'pig_60', name: 'Chancho 404', color: 0x343a40, hp: 1, value: 320, speed: 0.85, scale: 0.88, minLevel: 61, w: 7, acc: 'antenna' }
];
function pickType(n) {
  const el = TYPES.filter((t) => t.minLevel <= n);
  let tot = 0; el.forEach((t) => (tot += t.w));
  let r = Math.random() * tot;
  for (const t of el) { r -= t.w; if (r <= 0) return t; }
  return el[0];
}
const isGold = (t) => t.id === 'dorado' || t.id === 'diamante';
function unlockPigDex(level = S.best) {
  let changed = false;
  TYPES.forEach((t) => { if (t.minLevel <= level && !S.pigDex.includes(t.id)) { S.pigDex.push(t.id); changed = true; } });
  if (changed) save();
}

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

/* ---------------- Audio (sintetizado) ---------------- */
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
// Progresión menor y más tensa, exclusiva de los combates contra jefes.
const CHORDS_BOSS = [[110.00, 130.81, 164.81], [98.00, 116.54, 146.83], [103.83, 123.47, 155.56], [87.31, 103.83, 130.81]];
const ARP = [0, 1, 2, 1, 2, 1, 0, 1];
const BOSS_MELODY = [440.00, 523.25, 493.88, 392.00, 440.00, 349.23, 392.00, 329.63,
                     440.00, 587.33, 523.25, 392.00, 349.23, 392.00, 329.63, 293.66];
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
  const stepDur = music.boss ? 0.24 : 0.4;
  if (music.next < actx.currentTime) music.next = actx.currentTime + 0.05;
  while (music.next < actx.currentTime + 0.5) {
    const ch = (music.boss ? CHORDS_BOSS : CHORDS_CALM)[Math.floor(music.step / 8) % 4];
    const i = music.step % 8, t = music.next;
    if (music.boss) {
      // Banda sonora de jefe: bajo marcado, acordes oscuros y melodía propia.
      if (i === 0 || i === 4) {
        mNote(ch[0] / 2, t, stepDur * 2.8, 'sawtooth', 0.12);
        mNote(ch[0], t, stepDur * 1.8, 'triangle', 0.045);
      }
      ch.forEach((f) => mNote(f, t, stepDur * 3.6, 'sawtooth', 0.018));
      mNote(BOSS_MELODY[music.step % BOSS_MELODY.length], t, stepDur * 0.82, 'square', 0.035);
      if (i === 2 || i === 6) mNote(ch[1] * 2, t, stepDur * 0.45, 'triangle', 0.035);
    } else {
      if (i === 0) {
        ch.forEach((f) => mNote(f, t, stepDur * 8.5, 'sine', 0.05));
        mNote(ch[0] / 2, t, stepDur * 4, 'sine', 0.09);
      }
      if (i === 4) mNote(ch[0] / 2, t, stepDur * 3, 'sine', 0.06);
      mNote(ch[ARP[i]] * 2, t, stepDur * 1.6, 'triangle', 0.04);
      if (i === 6) mNote(ch[2] * 4, t, stepDur * 2, 'sine', 0.022);
    }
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
  scream: () => { tone(220, 0.6, 'sawtooth', 0.28, -150); noise(0.5, 0.25, 200); },
  boom: () => { noise(0.45, 0.5, 120); tone(70, 0.4, 'sine', 0.35, -30); },
  power: () => [600, 800, 1000, 1300].forEach((f, i) => tone(f, 0.1, 'triangle', 0.15, 0, i * 0.05)),
};
const vibrate = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } };

/* ---------------- Escena ---------------- */
const canvas = $('#c');
const DPR = window.devicePixelRatio || 1;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: DPR < 2, powerPreference: 'high-performance' });
let pixelCap = Math.min(DPR, 1.5);
renderer.setPixelRatio(pixelCap);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.useLegacyLights = false;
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

const hemi = new THREE.HemisphereLight(0xffead4, 0x24160f, 1.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3c2, 2.1);
sun.position.set(-5, 12, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.00018;
sun.shadow.normalBias = 0.025;
sun.shadow.radius = 4;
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

const tableMat = new THREE.MeshStandardMaterial({ map: getTex('wood'), roughness: 0.72, metalness: 0.025 });
const table = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.6, 15.4), tableMat);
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
const propGroups = Array.from({ length: 10 }, () => { const g = new THREE.Group(); scene.add(g); return g; });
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
const stageDecor = [[0x2e9bc4,0xffd166],[0x6c63ff,0x35d7ff],[0x2f7d45,0x8acb58],[0xff542e,0xffb347],[0xb8e9ff,0xffffff],[0xff39c8,0x39e6ff]];
for (let i = 4; i < 10; i++) {
  const g = propGroups[i], [a,b] = stageDecor[i-4];
  for (const [x,z] of [[-4,-5.7],[4,-5.7],[-4,5.7],[4,5.7]]) {
    g.add(mesh(GEO.cyl, stdMat(a,0.45,0.15), 0.32,1.2,0.32,x,0.6,z));
    g.add(mesh(GEO.sphere, stdMat(b,0.3,0.2), 0.2,0.2,0.2,x,1.28,z));
  }
  g.add(mesh(GEO.box, stdMat(b,0.45,0.1),1.4,0.16,0.45,0,0.08,-6.1));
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

/* ---------------- Estado del juego ---------------- */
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
let missTab = 'daily';
let prevPanel = 'menu';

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

/* ---------------- Martillo ---------------- */
function hammerModel() {
  const h = HAMMERS[S.hammer];
  const hs = h.hs || [1.0, 0.55, 0.5];
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: h.wood, roughness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: h.head, roughness: 0.35, metalness: 0.6, emissive: h.glow || 0x000000 });
  const light = new THREE.MeshStandardMaterial({ color: h.shine, roughness: 0.3, metalness: 0.6 });
  g.add(mesh(GEO.cyl, wood, 0.08, 2.6, 0.08, 0, 1.6, 0));
  g.add(mesh(GEO.box, steel, hs[0], hs[1], hs[2], 0, hs[1] / 2 + 0.02, 0));
  g.add(mesh(GEO.box, light, 0.14, hs[1] + 0.02, hs[2] + 0.02, hs[0] / 2, hs[1] / 2 + 0.02, 0, false));
  g.add(mesh(GEO.box, light, 0.14, hs[1] + 0.02, hs[2] + 0.02, -hs[0] / 2, hs[1] / 2 + 0.02, 0, false));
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
    dispose() { scene.remove(g); mats.forEach((m) => m.dispose()); },
  });
}
const _v = new THREE.Vector3();
function damagePig(p, dmg, from) {
  p.hp -= dmg; p.hitT = 1; p.squash = p.isBoss ? 0.3 : 1;
  _v.set(p.pos.x - from.x, 0, p.pos.z - from.z);
  if (_v.lengthSq() < 0.001) _v.set(rand(-1, 1), 0, rand(-1, 1));
  _v.normalize();
  if (p.hp <= 0.0001) breakPig(p);
  else { p.kb.copy(_v).multiplyScalar(p.isBoss ? 1.5 : 5); sfx.hit(); }
}
function doHit(pt) {
  let hits = 0;
  for (const p of pigs.slice()) {
    if (p.pos.y > 1.2 && !p.isBoss) continue;
    const d = Math.hypot(p.pos.x - pt.x, p.pos.z - pt.z);
    if (d <= ST.radius + 0.6 * p.sc * 0.6) { hits++; damagePig(p, ST.power, pt); }
  }
  spawnRing(pt.x, pt.z, ST.radius);
  if (hits) { shake = Math.max(shake, 0.18); vibrate(18); } else { sfx.thud(); shake = Math.max(shake, 0.06); }
}
function breakPig(p) {
  combo += 1; comboT = 2;
  track('maxCombo', combo, true);
  const comboMult = 1 + Math.min(combo - 1, 5) * 0.05;
  const earn = Math.max(1, Math.round(p.t.value * L.valueMult * ST.coinMult * comboMult));
  L.earned += earn;
  track('broken', 1); track('earned', earn);
  if (isGold(p.t) || p.isBoss) track('golds', 1);
  popText(p.pos, '+$' + earn);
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

/* ---------------- Interfaz ---------------- */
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
function renderMasteryTree() {
  const list = $('#shopList');
  if (!list) return;
  list.innerHTML = '';
  if (!S.up) S.up = { ...defaultSave.up };
  for (const key of Object.keys(UPG)) if (!Number.isFinite(S.up[key])) S.up[key] = 0;
  const styleId = 'masteryTreeStyles';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      .mastery-wrap{max-width:900px;margin:0 auto;padding:8px 2px 18px;color:#fff}
      .mastery-root{margin:4px auto 18px;width:min(260px,90%);padding:13px;border:2px solid #f5c451;border-radius:16px;text-align:center;background:linear-gradient(145deg,#3b2c16,#1e2434);font-weight:900;box-shadow:0 0 18px #f5c45135}
      .mastery-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;position:relative}
      .mastery-node{position:relative;min-height:160px;background:linear-gradient(160deg,#35445c,#171d2b);border:1px solid #d0a64e;border-radius:15px;padding:12px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:7px;box-shadow:0 7px 18px #0007,inset 0 1px #ffffff18}
      .mastery-node:before{content:'';position:absolute;top:-19px;left:50%;height:18px;border-left:2px solid #e7b84d;opacity:.8}
      .mastery-icon{font-size:32px;filter:drop-shadow(0 3px 4px #0008)}.mastery-name{font-weight:900;font-size:14px}.mastery-desc{font-size:11px;opacity:.78;min-height:28px}
      .mastery-level{font-size:12px;color:#f6d47b;font-weight:800}.mastery-node .buy{margin-top:auto;width:100%}
      .mastery-note{text-align:center;font-size:12px;opacity:.72;margin:10px 0 16px}
      @media(max-width:420px){.mastery-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.mastery-node{padding:9px;min-height:166px}}
    `;
    document.head.appendChild(style);
  }
  const wrap = document.createElement('div'); wrap.className = 'mastery-wrap';
  const root = document.createElement('div'); root.className = 'mastery-root';
  root.textContent = '🌟 ÁRBOL DE MAESTRÍA · NÚCLEO';
  wrap.appendChild(root);
  const note = document.createElement('div'); note.className = 'mastery-note';
  note.textContent = 'Elegí qué rama mejorar. Cada nivel cuesta más monedas y las mejoras son permanentes.';
  wrap.appendChild(note);
  const grid = document.createElement('div'); grid.className = 'mastery-grid';
  const branches = [
    ['stamina','💪','Resistencia'], ['regen','🔋','Recuperación'],
    ['power','🔨','Fuerza'], ['size','⭕','Área de golpe'], ['value','💰','Monedas extra']
  ];
  for (const [key, icon, title] of branches) {
    const u = UPG[key], lv = S.up[key] || 0, maxed = lv >= u.max, cost = upCost(key);
    const node = document.createElement('article'); node.className = 'mastery-node';
    const ico = document.createElement('div'); ico.className = 'mastery-icon'; ico.textContent = icon;
    const name = document.createElement('div'); name.className = 'mastery-name'; name.textContent = title;
    const desc = document.createElement('div'); desc.className = 'mastery-desc'; desc.textContent = u.desc;
    const level = document.createElement('div'); level.className = 'mastery-level'; level.textContent = `Nivel ${lv}/${u.max} · ${u.val(lv)}`;
    const btn = document.createElement('button'); btn.className = 'buy';
    btn.textContent = maxed ? 'MÁXIMO' : `Mejorar · 💰 ${cost}`;
    btn.disabled = maxed || S.coins < cost;
    btn.addEventListener('click', () => {
      if (maxed || S.coins < cost) return;
      S.coins -= cost; S.up[key] = lv + 1; ST = getStats();
      stamina = Math.min(stamina, ST.maxSt); save(); sfx.coin(); renderShop();
    });
    node.append(ico,name,desc,level,btn); grid.appendChild(node);
  }
  wrap.appendChild(grid); list.appendChild(wrap);
}
function renderShop() {
  $('#shopCoins').textContent = '💰 ' + S.coins;
  $('#tabUp').classList.toggle('on', shopTab === 'up');
  $('#tabHam').classList.toggle('on', shopTab === 'ham');
  const list = $('#shopList'); list.innerHTML = '';
  if (shopTab === 'up') {
    renderMasteryTree();
  } else {
    for (const k of Object.keys(HAMMERS)) {
      const h = HAMMERS[k], owned = S.hammers.includes(k), eq = S.hammer === k;
      const txt = eq ? 'Equipado' : owned ? 'Equipar' : '💰 ' + h.cost;
      list.appendChild(makeRow('🔨', h.name, h.desc, null, txt, eq || (!owned && S.coins < h.cost), () => {
        if (!owned) { if (S.coins < h.cost) return; S.coins -= h.cost; S.hammers.push(k); }
        S.hammer = k; ST = getStats(); save(); sfx.coin(); renderShop();
      }));
    }
  }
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
  state = 'play'; hudCache = {};
  music.boss = L.isBoss;
  music.step = 0; music.next = 0;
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
  music.boss = false; music.step = 0; music.next = 0;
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
    S.level = Math.max(S.level, L.n + 1); S.best = Math.max(S.best, L.n); unlockPigDex(S.best);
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
let lastHitAt = 0;
const HIT_COOLDOWN_MS = 220;
canvas.addEventListener('pointerdown', (e) => {
  audio();
  if (state !== 'play' || paused) return;
  e.preventDefault();
  if (e.timeStamp - lastHitAt < HIT_COOLDOWN_MS) return;
  lastHitAt = e.timeStamp;
  if (stamina < ST.cost) {
    sfx.tired();
    const s = $('.stam'); s.classList.remove('tired'); void s.offsetWidth; s.classList.add('tired');
    return;
  }
  stamina -= ST.cost;
  track('hits', 1);
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectPlane(plane, hitPt)) return;
  hitPt.x = clamp(hitPt.x, -4.3, 4.3); hitPt.z = clamp(hitPt.z, -7, 7);
  swingHammer(hitPt.clone());
}, { passive: false });

function goMenu() { state = 'menu'; paused = false; music.boss = false; menuLevel = S.level; clearAll(); L = levelCfg(menuLevel); L.timeLeft = L.time; L.earned = 0; L.paid = false; refreshMenu(); showPanel('menu'); }

(function setupPigShowcase() {
  const style = document.createElement('style');
  style.textContent = `
    #pigShowcase{position:fixed;inset:0;z-index:10000;background:rgba(8,10,18,.97);color:#fff;display:none;overflow:auto;padding:22px;font-family:inherit}
    #pigShowcase .ps-head{display:flex;align-items:center;justify-content:space-between;gap:12px;max-width:1100px;margin:0 auto 16px}
    #pigShowcase h2{margin:0;font-size:clamp(22px,4vw,34px)}
    #pigShowcase .ps-count{opacity:.8;margin:6px auto 18px;max-width:1100px}
    #pigShowcase .ps-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;max-width:1100px;margin:auto}
    #pigShowcase .ps-card{background:#202638;border:1px solid #3a4560;border-radius:14px;padding:12px;text-align:center;min-height:122px}
    #pigShowcase .ps-card.locked{filter:grayscale(1);opacity:.48}
    #pigShowcase .ps-pig{font-size:38px;display:block;margin-bottom:6px}
    #pigShowcase .ps-name{font-weight:800;font-size:13px}
    #pigShowcase .ps-sub{font-size:11px;opacity:.7;margin-top:4px}
    #pigShowcase button{border:0;border-radius:10px;padding:10px 14px;background:#ffc857;color:#241800;font-weight:800;cursor:pointer}
    #btnPigShowcase{margin:8px 4px}
    @media(max-width:600px){#pigShowcase{padding:14px 10px}#pigShowcase .ps-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}#pigShowcase .ps-card{padding:8px 4px}}
  `;
  document.head.appendChild(style);
  const panel=document.createElement('section'); panel.id='pigShowcase';
  panel.innerHTML='<div class="ps-head"><h2>🐷 Expositor de Chanchitos</h2><button id="psClose">Volver</button></div><div class="ps-count" id="psCount"></div><div class="ps-grid" id="psGrid"></div>';
  document.body.appendChild(panel);
  const b=document.createElement('button'); b.id='btnPigShowcase'; b.textContent='🐷 Expositor de chanchitos'; b.className=$('#btnShop').className;
  $('#btnShop').insertAdjacentElement('afterend',b);
  b.addEventListener('click',()=>{unlockPigDex(S.best);renderPigShowcase();panel.style.display='block';});
  $('#psClose').addEventListener('click',()=>{panel.style.display='none';refreshMenu();showPanel('menu');});
})();
function renderPigShowcase() {
  const grid=$('#psGrid'); grid.innerHTML='';
  const unlocked=new Set(S.pigDex);
  $('#psCount').textContent=`${unlocked.size} / ${TYPES.length} chanchitos descubiertos · Avanzá de nivel para encontrar más`;
  TYPES.forEach((t)=>{
    const open=unlocked.has(t.id), card=document.createElement('div');
    card.className='ps-card'+(open?'':' locked');
    const pig=document.createElement('span'); pig.className='ps-pig'; pig.textContent=open?'🐷':'🔒';
    pig.style.color='#'+t.color.toString(16).padStart(6,'0');
    const name=document.createElement('div'); name.className='ps-name'; name.textContent=open?(t.name||t.id):'???';
    const sub=document.createElement('div'); sub.className='ps-sub'; sub.textContent=open?`Nivel ${t.minLevel} · ${t.hp} vida`:`Se desbloquea en nivel ${t.minLevel}`;
    card.append(pig,name,sub); grid.appendChild(card);
  });
}

unlockPigDex(S.best);
$('#btnPlay').onclick = () => { audio(); startLevel(menuLevel); };
$('#lvPrev').onclick = () => { menuLevel = Math.max(1, menuLevel - 1); refreshMenu(); };
$('#lvNext').onclick = () => { menuLevel = Math.min(S.level, menuLevel + 1); refreshMenu(); };
$('#btnShop').onclick = () => { prevPanel = 'menu'; shopTab = 'up'; renderShop(); showPanel('shop'); };
$('#btnResShop').onclick = () => { prevPanel = 'result'; renderShop(); showPanel('shop'); };
$('#btnShopBack').onclick = () => { if (prevPanel === 'result') showPanel('result'); else { refreshMenu(); showPanel('menu'); } };
$('#tabUp').onclick = () => { shopTab = 'up'; renderShop(); };
// Asegura que el árbol esté construido al abrir la sección, incluso en la primera partida.
function openMastery() { shopTab = 'up'; prevPanel = 'menu'; renderShop(); showPanel('shop'); }
const masteryEntry = document.getElementById('btnMastery') || document.getElementById('btnMaestria');
if (masteryEntry) masteryEntry.addEventListener('click', openMastery);
$('#tabHam').onclick = () => { shopTab = 'ham'; renderShop(); };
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
  for (const p of pigs) {
    if (p.air) {
      p.vy -= 30 * dt; p.pos.y += p.vy * dt;
      if (p.pos.y <= 0) {
        p.pos.y = 0;
        if (p.vy < -4) { p.vy = -p.vy * 0.3; p.squash = 0.6; } else { p.vy = 0; p.air = false; }
      }
    }
    if (p.isBoss && state === 'play' && !p.air) {
      p.screamT -= dt;
      if (p.screamT <= 0) { p.screamT = 9; bossScream(p); }
      const frac = p.hp / p.maxHp;
      const ph = frac < 0.25 ? 3 : frac < 0.5 ? 2 : frac < 0.75 ? 1 : 0;
      if (ph > p.phase) { p.phase = ph; spawnMinions(p, 3); toast(`¡${p.name} llama refuerzos!`, 1400); }
    }
    let moving = false;
    if (p.wait > 0) p.wait -= dt;
    else {
      const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.2) { p.wait = p.isBoss ? rand(0.1, 0.6) : rand(0.3, 1.4); p.target.set(rand(-BX, BX), 0, rand(-BZ, BZ)); }
      else {
        const sp = 1.1 * p.t.speed * L.speedMult * (1 + p.phase * 0.25);
        p.pos.x += (dx / d) * sp * dt; p.pos.z += (dz / d) * sp * dt;
        const want = Math.atan2(dx, dz);
        let da = want - p.angle; da = Math.atan2(Math.sin(da), Math.cos(da));
        p.angle += da * Math.min(1, dt * 8);
        moving = true;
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
    const fl = p.hitT * 0.8 + (p.isBoss && p.phase >= 2 ? 0.12 + Math.sin(time * 8) * 0.08 : 0);
    for (const m of p.mats) m.emissive.setRGB(fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl, p.isBoss && p.phase >= 2 ? fl * 0.4 : fl);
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
      stamina = Math.min(ST.maxSt, stamina + ST.regen * dt);
      if (combo > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
      if (L.timeLeft <= 0) { L.timeLeft = 0; endLevel(false); }
    }
    if (state === 'play' || state === 'menu') {
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = L.isBoss ? 2.5 : L.spawnInt;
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
  // Si el celu va lento, baja la calidad automáticamente para ganar FPS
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

/* ---------------- Marca y pantalla de inicio ---------------- */
function installBranding() {
  const logoUrl = new URL('./logo_chanchitos.png', import.meta.url).href;
  document.title = 'A ROMPER CHANCHITOS';

  // Icono de la pestaña del navegador.
  let favicon = document.querySelector('link[rel~="icon"]');
  if (!favicon) {
    favicon = document.createElement('link');
    favicon.rel = 'icon';
    document.head.appendChild(favicon);
  }
  favicon.type = 'image/png';
  favicon.href = logoUrl;

  // Estilos aislados para no alterar la interfaz ni la jugabilidad.
  if (!document.getElementById('chanchitosBrandStyles')) {
    const style = document.createElement('style');
    style.id = 'chanchitosBrandStyles';
    style.textContent = `
      #chanchitosStartScreen{position:fixed;inset:0;z-index:20000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(14px,3vh,26px);padding:18px 16px calc(22px + env(safe-area-inset-bottom));box-sizing:border-box;background:radial-gradient(ellipse at 50% 38%,rgba(112,48,25,.42),transparent 58%),linear-gradient(160deg,#080a12 0%,#21130e 55%,#08090e 100%);}
      #chanchitosStartScreen .chs-logo{display:block;width:min(92vw,560px);max-height:70vh;object-fit:contain;filter:drop-shadow(0 18px 34px rgba(0,0,0,.6));animation:chsLogoIn .75s cubic-bezier(.2,.8,.2,1) both;}
      #chanchitosStartScreen .chs-start{border:2px solid #ffe08a;border-radius:16px;padding:15px 34px;min-width:min(78vw,300px);background:linear-gradient(180deg,#ffdc65,#f39b22);color:#351707;font:1000 18px/1 system-ui,sans-serif;letter-spacing:1.5px;box-shadow:0 7px 0 #8c4315,0 12px 30px #ff9b2844;cursor:pointer;touch-action:manipulation;}
      #chanchitosStartScreen .chs-start:active{transform:translateY(4px);box-shadow:0 3px 0 #8c4315,0 7px 18px #ff9b2844;}
      #chanchitosStartScreen .chs-hint{color:#f8dcae;font:700 11px system-ui,sans-serif;letter-spacing:2px;text-transform:uppercase;opacity:.78;}
      #menu .chs-menu-logo{display:block;width:min(72%,340px);max-height:190px;object-fit:contain;margin:0 auto 8px;filter:drop-shadow(0 7px 16px rgba(0,0,0,.45));}
      @keyframes chsLogoIn{from{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:translateY(0) scale(1)}}
      @media(orientation:landscape){#chanchitosStartScreen{gap:8px}#chanchitosStartScreen .chs-logo{width:min(55vw,430px);max-height:62vh}#chanchitosStartScreen .chs-start{padding:12px 28px}}
      @media(prefers-reduced-motion:reduce){#chanchitosStartScreen .chs-logo{animation:none}}
    `;
    document.head.appendChild(style);
  }

  // El mismo arte aparece en el menú principal como identidad del juego.
  const menu = document.getElementById('menu');
  if (menu && !menu.querySelector('.chs-menu-logo')) {
    const menuLogo = document.createElement('img');
    menuLogo.className = 'chs-menu-logo';
    menuLogo.src = logoUrl;
    menuLogo.alt = 'A Romper Chanchitos';
    menuLogo.decoding = 'async';
    menu.prepend(menuLogo);
  }

  // Pantalla inicial independiente: al continuar se muestra el menú habitual.
  if (!document.getElementById('chanchitosStartScreen')) {
    const screen = document.createElement('section');
    screen.id = 'chanchitosStartScreen';
    screen.setAttribute('aria-label', 'Pantalla de inicio de A Romper Chanchitos');
    screen.innerHTML = '<img class="chs-logo" alt="A Romper Chanchitos" /><button class="chs-start" type="button">JUGAR</button><div class="chs-hint">Prepará el martillo</div>';
    screen.querySelector('img').src = logoUrl;
    screen.querySelector('button').addEventListener('click', () => {
      audio();
      screen.style.display = 'none';
      state = 'menu';
      refreshMenu();
      showPanel('menu');
    });
    document.body.appendChild(screen);
  }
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
installBranding();
requestAnimationFrame(loop);
