// ============================================================
// LEGENDA SPACE — ІЗОМЕТРИЧНІ ЗЕМЛІ v2 (COSMIC LEGEND)
// Великі міста ×10: дорожня сітка, авто, натовп, райони,
// шип'ярди й крамниці запчастин, турелі (Quaternius Turret
// Pack), пасажири-таксі, мініквести, агентка НАСА.
// Спрайти будівель — Kenney CC0; NPC — Quaternius CC0.
// Кожне місто своє: 4 архітектури планування + біом планети.
// ============================================================
import { PLANETS, GOODS, WEAPONS, SIDE_QUESTS, CITIZEN_NAMES, CITIZEN_ROLES, SMALL_TALK,
         PASSENGER_WANTS, TURRET_SPRITES, NATION_TINT } from './data.js';
import { G, Bus, planetById, addInv, addXp, useMedkit, invCount, checkKillQuests,
         interactMain, chiefDialog, sideDialog, suitMax, save,
         cityQuestsOf, ensureCityQuest, acceptCityQuest, completeCityQuest,
         acceptPassenger, passengerActive, nasaDialog, questProgress } from './systems.js';
import { prompt, toast, TouchState, panelOpen, dialogOpen, openPanel } from './ui.js';
import { BLD_POOLS, PROPS } from './iso-assets.js';
import { buildHeroFrames, buildNpcFrames } from './legend-hero.js';
import { preloadNpcSprites, tintedNpcFrame, Q_CHARS } from './iso-npcs.js';
import { CityAtmos, CITY_WEATHERS } from './city-atmos.js';
import { shipGLTF } from './shipfiles.js';
import { INSTITUTIONS, pickInstitutions, buildInteriorRoom, instAction, ROOM_W, ROOM_H } from './interiors.js';

const TW = 64, TH = 32;
const SPR = 1.5;               // базовий масштаб спрайтів (тайл 64px, сет Kenney — 32px)
const MAP = 220;               // МІСТО ×2: 150 → 220 тайлів — територія міста вдвічі більша
const BAKE = 0.45;             // масштаб запікання землі (≈24 Мпс — безпечно для телефонів)

// масштаб будівель v3 — великі, але з повітрям (спрайти ×1.4-1.8)
const CAT_SCALE = {
  residential: 1.52, downtown: 1.78, industrial: 1.62, market: 1.66,
  civic: 1.84, oldtown: 1.58, farm: 1.42,
};
// футпринти будівель у тайлах [w,h] — щоб не стояли «будинки на будинках»
const CAT_FOOT = {
  residential: [2, 2], downtown: [2, 2], industrial: [2, 3],
  market: [2, 2], civic: [2, 2], oldtown: [2, 2], farm: [1, 2],
};
// категорії з одним тайлом (дрібні крамнички/дачі)
const CAT_SMALL = ['dacha1', 'dacha2', 'dacha3', 'cottage2_b', 'attic', 'shop1', 'shop2', 'garage'];
const LAMP_PROPS = ['lamp', 'lamp_b', 'light_d', 'park_lamp'];
// спрайт-корпус інституції (з сетів Kenney)
const INST_SPRITE = {
  tavern: 'shop1', clinic: 'clinic', workshop: 'garage', navschool: 'admin3',
  cityhall: 'admin4', depot: 'busdepot_b', museum: 'hist2', hotel: 'moderna', nasaoffice: 'admin3',
};

// райони міста → категории будівель
const DISTRICT_POOLS = {
  residential: ['khrus', 'panel9', 'panel14', 'panel15', 'khrus3', 'left_panel', 'solom_stal', 'dacha1', 'dacha2', 'dacha3', 'cottage2_b', 'attic'],
  downtown: ['tower16', 'obol_tower', 'glass', 'moderna', 'admin4', 'admin3', 'office_c', 'kpi_block', 'buscenter'],
  industrial: ['factory', 'factory2', 'garage', 'warehouse_b', 'ind_hangar', 'hangar', 'depo_m', 'busdepot_b', 'tec_hall'],
  market: ['shop1', 'shop2', 'market', 'mall', 'rinok', 'magazin', 'gum_b'],
  civic: ['admin3', 'admin4', 'school', 'clinic', 'gym', 'kdg', 'hist4', 'holos_tower'],
  oldtown: ['hist2', 'hist3', 'hist2b', 'old_manor', 'khres_grand', 'podil_merch', 'pech_villa', 'stalin', 'villa_r'],
  farm: ['dacha1', 'dacha2', 'dacha3', 'cottage2_b', 'attic', 'pech_villa', 'villa_r'],
};
const CAR_COLORS = ['#e8e8f0', '#7ce0ff', '#ffc27c', '#d8453c', '#8ef2a8', '#c99aff', '#f2d24e', '#5e88c8'];

let HERO_FR = null;
function heroFrames() { if (!HERO_FR) HERO_FR = buildHeroFrames(); return HERO_FR; }

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function lighten(hex, k = 0.55) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k + 255 * (1 - k));
  const g = Math.round(((n >> 8) & 255) * k + 255 * (1 - k));
  const b = Math.round((n & 255) * k + 255 * (1 - k));
  return `rgb(${r},${g},${b})`;
}

// ---------- спрайтовий кеш (глобальний між посадками) ----------
const IMG = {};                 // name -> Image
const TINTED = {};              // `${seed}:${name}` -> canvas

function loadImageIn(name, dir) {
  const key = dir + ':' + name;
  if (IMG[key] !== undefined) return IMG[key];
  const im = new Image();
  IMG[key] = im;
  im.onload = () => { IMG[key] = im; };
  im.onerror = () => { IMG[key] = null; };
  im.src = './assets/' + dir + '/' + name + '.png';
  return im;
}
function loadImage(name) { return loadImageIn(name, 'iso'); }
function loadTurretSprite(name) { return loadImageIn('sprite_' + name, 'models/turrets'); }

function ensureAssets(planet) {
  const need = ['mtn_rock', 'mtn_rock2', 'mtn_rock3'];
  for (const cat of planet.set) {
    const n = BLD_POOLS[cat] || 0;
    for (let i = 0; i < n; i++) need.push('bld_' + cat + '_' + i);
  }
  for (const p of planet.props) if (PROPS.includes(p)) need.push(p);
  for (const name of need) loadImage(name);
  for (const t of TURRET_SPRITES) loadTurretSprite(t);
}
function tinted(name, planet) {
  const im = loadImage(name);
  if (!im || !im.width) return null;
  const key = planet.seed + ':' + name;
  if (TINTED[key] !== undefined) return TINTED[key];
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  const tint = lighten(planet.tint, 0.62);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = tint;
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'source-over';
  TINTED[key] = c;
  return c;
}
function turretSprite(name, planet) {
  const im = loadTurretSprite(name);
  if (!im || !im.width) return null;
  const key = 'tw:' + planet.seed + ':' + name;
  if (TINTED[key] !== undefined) return TINTED[key];
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = lighten(planet.tint, 0.8);
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(im, 0, 0);
  TINTED[key] = c;
  return c;
}

// ============================================================
export class IsoWorld {
  constructor() {
    this.canvas = document.getElementById('iso-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.planet = null;
    this.active = false;
    this.player = { x: 24, y: 25, cd: 0, flash: 0 };
    this.enemies = [];
    this.nodes = [];
    this.buildings = [];
    this.houses = [];
    this.rocks = [];
    this.decor = [];
    this.npcs = [];
    this.cars = [];
    this.turrets = [];
    this.tracers = [];
    this.tiles = null;
    this.roadDir = null;         // біти напряму дороги для розмітки
    this.shade = null;
    this.t = 0;
    this.keys = {};
    this.fireCd = 0;
    this.hurtCd = 0;
    this.heroDir = 'F';
    this.walkPhase = 0;
    this.archetype = 'grid';
    this.atmos = null;           // час доби + погода (CityAtmos)
    this.groundCanvas = null;    // запечена земля — весь світ одразу (без «відкривання»)
    this.interior = null;        // активний інтер'єр інституції
    this.lamps = [];             // фонарі (для нічного світла)
    window.__isoWorld = this;
    window.addEventListener('keydown', (e) => { this.keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
  }

  // ================= ГЕНЕРАЦІЯ МІСТА =================
  enter(planetId) {
    const p = planetById(planetId);
    if (!p) return;
    this.planet = p;
    ensureAssets(p);
    preloadNpcSprites();
    const rnd = mulberry(hashStr(planetId) ^ 0x5bd1e995);

    const tiles = new Uint8Array(MAP * MAP);       // 0 ґрунт, 1 гора, 2 hazard, 3 дорога, 4 тротуар
    const roadDir = new Uint8Array(MAP * MAP);     // 1 гориз (W-E), 2 верт (N-S), 3 обидва
    const variant = new Uint8Array(MAP * MAP);
    for (let i = 0; i < MAP * MAP; i++) variant[i] = Math.floor(rnd() * 3);

    const cx = MAP / 2, cy = MAP / 2;
    this.cx = cx; this.cy = cy;

    // гори — лише по краях великого світу
    const blobCount = 34;
    for (let b = 0; b < blobCount; b++) {
      const edge = Math.floor(rnd() * 4);
      let bx, by;
      if (edge === 0) { bx = rnd() * MAP; by = rnd() * 20; }
      else if (edge === 1) { bx = MAP - rnd() * 20; by = rnd() * MAP; }
      else if (edge === 2) { bx = rnd() * MAP; by = MAP - rnd() * 20; }
      else { bx = rnd() * 20; by = rnd() * MAP; }
      const br = 4 + rnd() * 7;
      for (let x = 0; x < MAP; x++) for (let y = 0; y < MAP; y++) {
        if (Math.hypot(x - bx, y - by) < br) tiles[y * MAP + x] = 1;
      }
    }
    // небезпечні ділянки — подалі від центру
    if (p.biome.hazard && p.biome.hazard !== 'void') {
      const hb = 8 + Math.floor(rnd() * 5);
      for (let b = 0; b < hb; b++) {
        const a = rnd() * Math.PI * 2;
        const rr = 100 + rnd() * 50;
        const bx = cx + Math.cos(a) * rr;
        const by = cy + Math.sin(a) * rr;
        const br = 3 + rnd() * 6;
        for (let x = 0; x < MAP; x++) for (let y = 0; y < MAP; y++) {
          if (Math.hypot(x - bx, y - by) < br && tiles[y * MAP + x] !== 1) tiles[y * MAP + x] = 2;
        }
      }
    }
    // межі мапи
    for (let i = 0; i < MAP; i++) {
      for (let k = 0; k < 2; k++) {
        tiles[k * MAP + i] = 1; tiles[(MAP - 1 - k) * MAP + i] = 1;
        tiles[i * MAP + k] = 1; tiles[i * MAP + (MAP - 1 - k)] = 1;
      }
    }

    this.tiles = tiles;
    this.roadDir = roadDir;
    this.shade = new Float32Array(MAP * MAP);
    for (let i = 0; i < MAP * MAP; i++) this.shade[i] = rnd();

    const clearArea = (x0, y0, r) => {
      for (let x = x0 - r; x <= x0 + r; x++) for (let y = y0 - r; y <= y0 + r; y++) {
        if (x < 1 || y < 1 || x >= MAP - 1 || y >= MAP - 1) continue;
        if (Math.hypot(x - x0, y - y0) <= r) {
          const i = y * MAP + x;
          if (tiles[i] === 3 || tiles[i] === 4) continue;   // вулиці не стираємо!
          tiles[i] = 0;
        }
      }
    };

    // ---------- АРХІТЕКТУРА ПЛАНУВАННЯ ----------
    const archs = ['grid', 'radial', 'twin', 'delta'];
    this.archetype = archs[Math.floor(rnd() * archs.length)];
    const roadTiles = [];
    const layRoad = (x, y) => {
      if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return;
      const i = y * MAP + x;
      if (tiles[i] === 1) tiles[i] = 0;
      tiles[i] = 3;
      roadTiles.push({ x, y });
    };
    if (this.archetype === 'grid') {
      // вулиці v4 — регулярна сітка (2 тайли) на ВСЮ мапу: місто у 2 рази
      // більше; бульвари (5 тайлів) обходять центральну площу з космодромом
      for (let g = 8; g <= MAP - 8; g += 12) {
        for (let k = 6; k < MAP - 6; k++) { layRoad(g, k); layRoad(g + 1, k); layRoad(k, g); layRoad(k, g + 1); }
      }
      for (const off of [-12, 12]) {
        for (let k = -2; k <= 2; k++) {
          for (let k2 = 6; k2 < MAP - 6; k2++) { layRoad(cx + off + k, k2); layRoad(k2, cy + off + k); }
        }
      }
    } else if (this.archetype === 'radial') {
      for (let ring of [22, 48, 74]) {
        for (let a = 0; a < 360; a += 1.6) {
          layRoad(Math.round(cx + Math.cos(a * Math.PI / 180) * ring), Math.round(cy + Math.sin(a * Math.PI / 180) * ring));
        }
      }
      for (let b = 0; b < 10; b++) {
        const a = (b / 10) * Math.PI * 2 + 0.2;
        for (let r = 6; r < 96; r += 1) {
          layRoad(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r));
          layRoad(Math.round(cx + Math.cos(a) * r) + 1, Math.round(cy + Math.sin(a) * r));
        }
      }
    } else if (this.archetype === 'twin') {
      const centers = [[cx - 36, cy - 28], [cx + 34, cy + 30]];
      for (const [ox, oy] of centers) {
        for (let g = -32; g <= 32; g += 10) {
          for (let k = -34; k <= 34; k++) { layRoad(ox + g, oy + k); layRoad(ox + g + 1, oy + k); layRoad(ox + k, oy + g); layRoad(ox + k, oy + g + 1); }
        }
      }
      for (let k = -56; k <= 56; k++) { layRoad(cx + Math.round(k * 0.8), cy + Math.round(k * 0.6)); layRoad(cx + Math.round(k * 0.8) + 1, cy + Math.round(k * 0.6)); } // магістраль між центрами
    } else {
      // delta: діагональний магістральний стовбур + гілки
      for (let k = -88; k <= 88; k++) {
        layRoad(cx + k, cy + Math.round(k * 0.36));
        layRoad(cx + k, cy + Math.round(k * 0.36) + 1);
      }
      for (let b = 0; b < 9; b++) {
        const bx = 16 + Math.floor(rnd() * (MAP - 32));
        const base = cy + Math.round((bx - cx) * 0.36);
        for (let r = 0; r < 56 + rnd() * 30; r++) {
          layRoad(bx, base + Math.round(r * (rnd() < 0.5 ? 1 : 0.8)) * (b % 2 ? 1 : -1));
          if (rnd() < 0.5) layRoad(bx + 1, base + r * (b % 2 ? 1 : -1));
        }
      }
    }
    // розмітка доріг: напрямок = довший прогін асфальту (працює і для
    // широких бульварів; на рівних перехрестях — обидва напрями)
    const isRoad = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP && tiles[y * MAP + x] === 3;
    const runLen = (x, y, dx, dy) => {
      let n = 1;
      for (let s = 1; s < 40; s++) { if (!isRoad(x + dx * s, y + dy * s)) break; n++; }
      for (let s = 1; s < 40; s++) { if (!isRoad(x - dx * s, y - dy * s)) break; n++; }
      return n;
    };
    for (const rt of roadTiles) {
      const i = rt.y * MAP + rt.x;
      const h = runLen(rt.x, rt.y, 1, 0);
      const v = runLen(rt.x, rt.y, 0, 1);
      roadDir[i] = (v > h ? 2 : 0) | (h > v ? 1 : 0) | (h === v ? 3 : 0);
    }
    // тротуари навколо доріг
    for (const rt of roadTiles) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = rt.x + dx, y = rt.y + dy;
        if (x < 1 || y < 1 || x >= MAP - 1 || y >= MAP - 1) continue;
        const i = y * MAP + x;
        if (tiles[i] === 0) tiles[i] = 4;
      }
    }

    this.buildings = [];
    this.houses = [];
    this.rocks = [];
    this.decor = [];
    this.npcs = [];
    this.cars = [];
    this.turrets = [];
    this.nodes = [];
    this.enemies = [];
    this.tracers = [];
    this.institutions = [];
    this.lamps = [];
    this.interior = null;

    const used = new Set();
    const tileFree = (x, y) => {
      const i = y * MAP + x;
      return tiles[i] !== 1 && tiles[i] !== 3 && tiles[i] !== 2 && !used.has(x + ':' + y);
    };

    // ---------- СПЕЦБУДІВЛІ (космодром, термінали, ШИП'ЯРД, ЗАПЧАСТИНИ, кафе, маяк) ----------
    clearArea(cx, cy, 4);
    used.add(cx + ':' + cy);
    this.buildings.push({ kind: 'pad', x: cx, y: cy, label: 'КОСМОДРОМ' });

    this.buildings.push({ kind: 'terminal', x: cx + 3, y: cy - 3, label: 'ТОРГОВИЙ ТЕРМІНАЛ' });
    used.add((cx + 3) + ':' + (cy - 3));
    this.buildings.push({ kind: 'shipyard', x: cx - 4, y: cy - 2, label: "ШИП'ЯРД · КОРАБЛІ" });
    used.add((cx - 4) + ':' + (cy - 2));
    this.buildings.push({ kind: 'parts', x: cx + 2, y: cy + 4, label: 'КРАМНИЦЯ ЗАПЧАСТИН' });
    used.add((cx + 2) + ':' + (cy + 4));

    const beaconDist = 30 + Math.floor(rnd() * 20);
    const ba = rnd() * Math.PI * 2;
    const bx = Math.round(cx + Math.cos(ba) * beaconDist);
    const by = Math.round(cy + Math.sin(ba) * beaconDist);
    clearArea(bx, by, 3);
    this.buildings.push({ kind: 'beacon', x: bx, y: by, label: p.beacon || 'ШТАБ-ТЕРМІНАЛ' });

    // начальник станції
    this.npcs.push({ kind: 'chief', name: p.chief, x: cx - 2.5, y: cy + 2.5, color: '#ffcf6e', char: 'Suit_Male', tint: null });
    // квест-пост
    if (p.quest) {
      this.npcs.push({ kind: 'quest', name: this.questGiverName(p), x: cx + 1.5, y: cy - 4.5, color: '#c99aff', char: 'Doctor_Female_Young', tint: null });
    }
    // агентка НАСА — не всюди, але на половині планет (плащ у кольорах агентства)
    const hasNasa = rnd() < 0.55;
    if (hasNasa) {
      this.npcs.push({
        kind: 'nasa', name: 'Агентка НАСА «Світло»', x: cx - 5.5, y: cy - 5.5,
        color: '#fc6d26', char: 'Suit_Female', tint: '#ffb27c',
      });
    }

    // ---------- ІНСТИТУЦІЇ (заходимо всередину [E]) ----------
    const instIds = pickInstitutions(p, rnd, hasNasa);
    for (const iid of instIds) {
      const def = INSTITUTIONS[iid];
      let placed = false;
      for (let tr = 0; tr < 80 && !placed; tr++) {
        const a = rnd() * Math.PI * 2;
        const rr = 8 + rnd() * 16;
        const x = Math.round(cx + Math.cos(a) * rr);
        const y = Math.round(cy + Math.sin(a) * rr);
        if (x < 4 || y < 4 || x + 1 >= MAP - 4 || y + 1 >= MAP - 4) continue;
        let free = true;
        for (let ix = 0; ix < 2 && free; ix++) for (let iy = 0; iy < 2 && free; iy++) {
          if (!tileFree(x + ix, y + iy)) free = false;
        }
        if (!free) continue;
        for (let ix = 0; ix < 2; ix++) for (let iy = 0; iy < 2; iy++) used.add((x + ix) + ':' + (y + iy));
        this.buildings.push({ kind: 'institution', instId: iid, x, y, label: def.name, accent: def.accent, v: Math.floor(rnd() * 3) });
        this.institutions.push({ instId: iid, x, y });
        placed = true;
      }
    }

    // ---------- ЖИТЛОВІ/ФУНКЦІОНАЛЬНІ КВАРТАЛИ ----------
    const districtAt = (x, y) => {
      const dx = x - cx, dy = y - cy;
      const r = Math.hypot(dx, dy);
      if (r < 16) return 'civic';
      const a = Math.atan2(dy, dx);
      if (r > 88) return 'farm';
      if (a >= -Math.PI && a < -Math.PI / 2) return 'residential';   // NW
      if (a >= -Math.PI / 2 && a < 0) return 'downtown';              // NE
      if (a >= 0 && a < Math.PI / 2) return 'industrial';             // SW
      return 'market';                                                // SE
    };
    const poolFor = (district) => {
      let pool = DISTRICT_POOLS[district].filter(c => BLD_POOLS[c]);
      if (pool.length === 0) pool = p.set.filter(c => BLD_POOLS[c]);
      // біом планети додає свій акцент
      if (rnd() < 0.35 && p.set.length) {
        const own = p.set.filter(c => BLD_POOLS[c]);
        if (own.length) pool = pool.concat(own);
      }
      return pool.length ? pool : ['garage'];
    };
    const POOLS = {};
    for (const d of Object.keys(DISTRICT_POOLS)) POOLS[d] = poolFor(d);

    const placeHouse = (cat, x, y, district, foot) => {
      // v4: футпринт задається планом кварталу, спрайт центрується по
      // футпринту й тягнеться по його ширині — будинки рівні, в один
      // калібр, дороги завжди лишаються видимими
      const fw = foot[0], fh = foot[1];
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) {
        if (!tileFree(x + ix, y + iy)) return false;
      }
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) {
        used.add((x + ix) + ':' + (y + iy));
      }
      const n = BLD_POOLS[cat] || 1;
      const v = Math.floor(rnd() * n);
      const s = (CAT_SCALE[district] || 1.6) * (0.96 + rnd() * 0.08);
      this.houses.push({
        name: 'bld_' + cat + '_' + v, x, y, s, fw, fh,
        ax: x + fw / 2 - 0.5, ay: y + fh / 2 - 0.5,
        win: [[-0.16 + (rnd() - 0.5) * 0.1, -0.3 - rnd() * 0.12], [0.14 + (rnd() - 0.5) * 0.1, -0.46 - rnd() * 0.14], [-0.02 + (rnd() - 0.5) * 0.14, -0.62 - rnd() * 0.1]],
      });
      return true;
    };

    const areaFree = (x, y, fw, fh, m) => {
      for (let ix = x - m; ix < x + fw + m; ix++) for (let iy = y - m; iy < y + fh + m; iy++) {
        if (ix < 2 || iy < 2 || ix >= MAP - 2 || iy >= MAP - 2) return false;
        const tt = tiles[iy * MAP + ix];
        const inside = ix >= x && ix < x + fw && iy >= y && iy < y + fh;
        if (inside ? (tt !== 0 || used.has(ix + ':' + iy)) : tt === 1) return false;
      }
      return true;
    };

    const CITY_R = 92;
    if (this.archetype === 'grid') {
      // ЗАПОВНЕННЯ КВАРТАЛІВ (сітка): у кожному кварталі 8×8 між вулицями —
      // рівні ряди однакових будівель. Вулиці завжди видно, будинки не
      // налазять один на одного, розміри в кварталі однакові.
      const PATT = {
        downtown: [[2, 2, 4, 4]],                       // один висотний будинок у кварталі
        industrial: [[1, 2, 5, 4]],                     // довгий цех/склад
        default: [[1, 1, 2, 2], [5, 1, 2, 2], [1, 5, 2, 2], [5, 5, 2, 2]],
      };
      for (let gx = 8; gx <= MAP - 8; gx += 12) {
        for (let gy = 8; gy <= MAP - 8; gy += 12) {
          const bx = gx + 3, by = gy + 3;
          if (bx + 8 >= MAP || by + 8 >= MAP) continue;
          const ccx = bx + 3.5, ccy = by + 3.5;
          const r = Math.hypot(ccx - cx, ccy - cy);
          if (r > CITY_R + 26) continue;                // за містом — пустка
          const district = districtAt(ccx, ccy);
          const pool = POOLS[district];
          const pat = PATT[district] || PATT.default;
          const edge = r > CITY_R;
          for (const [ox, oy, fw, fh] of pat) {
            if (edge && rnd() < 0.45) continue;         // окраїни — рідше
            const cat = pool[Math.floor(rnd() * pool.length)];
            placeHouse(cat, bx + ox, by + oy, district, [fw, fh]);
          }
        }
      }
    } else {
      // променеве/подвійне/дельта — вільне розміщення, але з запасом
      // 1 тайл навколо футпринта: будівлі не зливаються
      const tryCount = 1500 + Math.floor(rnd() * 200);
      for (let i = 0; i < tryCount; i++) {
        const a = rnd() * Math.PI * 2;
        const rr = Math.sqrt(rnd()) * CITY_R;
        const x = Math.round(cx + Math.cos(a) * rr);
        const y = Math.round(cy + Math.sin(a) * rr);
        if (x < 4 || y < 4 || x >= MAP - 4 || y >= MAP - 4) continue;
        const t = tiles[y * MAP + x];
        if (t !== 0) continue;                                // тільки ґрунт: тротуари лишаються вільними — видно вулиці
        if (Math.hypot(x - bx, y - by) < 5) continue;         // свято навколо маяка
        const district = districtAt(x, y);
        const pool = POOLS[district];
        const cat = pool[Math.floor(rnd() * pool.length)];
        const small = CAT_SMALL.includes(cat);
        const foot = small ? [1, 1] : (CAT_FOOT[district] || CAT_FOOT.residential);
        if (!areaFree(x, y, foot[0], foot[1], 1)) continue;
        placeHouse(cat, x, y, district, foot);
      }
    }

    // ---------- ФОНАРІ вздовж вулиць (нічне освітлення) ----------
    const lampProp = LAMP_PROPS.find(lp => PROPS.includes(lp)) || null;
    for (let i = 0; i < roadTiles.length; i += 6) {
      const rt = roadTiles[i];
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const lx = rt.x + dx, ly = rt.y + dy;
        if (lx < 2 || ly < 2 || lx >= MAP - 2 || ly >= MAP - 2) continue;
        const t = tiles[ly * MAP + lx];
        if (t !== 4 && t !== 0) continue;
        if (used.has(lx + ':' + ly)) continue;
        used.add(lx + ':' + ly);
        if (lampProp) this.decor.push({ name: lampProp, x: lx + 0.5, y: ly + 0.5, s: 1.15, isLamp: true });
        this.lamps.push({ x: lx + 0.5, y: ly + 0.5 });
        break;
      }
    }

    // ---------- ПРОПСИ: дерева вздовж тротуарів, каміння на горах ----------
    for (let x = 3; x < MAP - 3; x++) for (let y = 3; y < MAP - 3; y++) {
      const t = tiles[y * MAP + x];
      const sh = this.shade[y * MAP + x];
      if (t === 1 && rnd() < 0.4) {
        const rn = ['mtn_rock', 'mtn_rock2', 'mtn_rock3'][Math.floor(rnd() * 3)];
        this.rocks.push({ name: rn, x: x + 0.5, y: y + 0.5, s: 0.8 + rnd() * 0.7 });
      } else if ((t === 4 || t === 0) && rnd() < (t === 4 ? 0.10 : 0.05)) {
        const nm = p.props[Math.floor(rnd() * p.props.length)];
        if (nm && PROPS.includes(nm)) this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s: 0.8 + rnd() * 0.5 });
      }
    }
    const crates = ['crate', 'crate2', 'crate3'].filter(c => PROPS.includes(c));
    for (const h of this.houses) {
      if (crates.length && rnd() < 0.22) {
        this.decor.push({ name: crates[Math.floor(rnd() * crates.length)], x: h.x + 0.9, y: h.y + 0.6, s: 0.7 });
      }
    }

    // ---------- ТУРЕЛІ (Quaternius Turret Pack): охорона космодрому й маяка ----------
    const turretSpots = [
      [cx - 4, cy + 4], [cx + 4, cy + 4], [cx - 4, cy - 4], [cx + 5, cy - 5],
      [bx - 3, by + 2], [bx + 3, by - 2],
    ];
    turretSpots.forEach(([tx, ty], idx) => {
      clearArea(tx, ty, 1);
      used.add(tx + ':' + ty);
      const broken = idx >= 4 && rnd() < 0.5;   // біля маяка можуть бути пошкоджені
      this.turrets.push({
        x: tx + 0.5, y: ty + 0.5, broken, cd: 0,
        model: TURRET_SPRITES[idx % TURRET_SPRITES.length],
      });
    });

    // ---------- НАТОВП: пасажири, містяни-квестодавці, перехожі ----------
    const charForRoles = (roleId) => {
      const role = CITIZEN_ROLES.find(r => r.id === roleId) || CITIZEN_ROLES[3];
      return role.chars[Math.floor(rnd() * role.chars.length)];
    };
    // пасажири-таксі (2-4 на місто)
    const nPass = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < nPass; i++) {
      const name = CITIZEN_NAMES[Math.floor(rnd() * CITIZEN_NAMES.length)];
      const targets = PLANETS.filter(pl => !pl.hidden && pl.id !== p.id);
      const target = targets[Math.floor(rnd() * targets.length)];
      const dist = Math.hypot(
        (p.pos?.x ?? 0) - (target.pos?.x ?? 0),
        (p.pos?.y ?? 0) - (target.pos?.y ?? 0));
      const reward = 160 + Math.round(dist * 0.6);
      this.npcs.push({
        kind: 'passenger', name, char: charForRoles(['casual', 'suit', 'worker'][Math.floor(rnd() * 3)]),
        x: cx + 5 + rnd() * 8, y: cy - 6 - rnd() * 6,
        color: '#ffd76e', marker: '!',
        target: target.id, reward, xp: 40,
        want: PASSENGER_WANTS[Math.floor(rnd() * PASSENGER_WANTS.length)].replace('{to}', target.name),
      });
    }
    // містяни з мініквестами (3 на місто)
    for (let i = 0; i < 3; i++) {
      const name = CITIZEN_NAMES[Math.floor(rnd() * CITIZEN_NAMES.length)];
      const kind = ['deliver', 'kill', 'visit'][i];
      const key = 'cq' + i;
      const def = kind === 'deliver'
        ? { type: 'deliver', item: ['metal', 'crystal', 'chip'][Math.floor(rnd() * 3)], need: 2 + Math.floor(rnd() * 3), reward: { coins: 260 + Math.floor(rnd() * 180), crystals: 8 + Math.floor(rnd() * 10) }, desc: '' }
        : kind === 'kill'
          ? { type: 'kill', need: 3 + Math.floor(rnd() * 3), reward: { coins: 340 + Math.floor(rnd() * 200), crystals: 12 + Math.floor(rnd() * 12) }, desc: '' }
          : { type: 'visit', need: 1, reward: { coins: 200 + Math.floor(rnd() * 140), crystals: 8 }, desc: '' };
      ensureCityQuest(p.id, key, def);
      this.npcs.push({
        kind: 'citizen', name, cqKey: key,
        char: charForRoles(CITIZEN_ROLES[Math.floor(rnd() * CITIZEN_ROLES.length)].id),
        x: cx - 8 - rnd() * 10, y: cy + 4 + rnd() * 12, color: '#9fdcff',
      });
    }
    // ---------- КОЛІЗІЯ: будинки непрохідні (v4.6) ----------
    // спрайти великі — без цього рейнджер ходив «крізь стіни»
    const solid = new Uint8Array(MAP * MAP);
    const markSolid = (x, y, fw, fh) => {
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) {
        const xx = x + ix, yy = y + iy;
        if (xx >= 0 && yy >= 0 && xx < MAP && yy < MAP) solid[yy * MAP + xx] = 1;
      }
    };
    for (const h of this.houses) markSolid(h.x, h.y, h.fw || 1, h.fh || 1);
    for (const b of this.buildings) {
      if (b.kind === 'institution') markSolid(b.x, b.y, 2, 2);
      else if (b.kind === 'terminal' || b.kind === 'shipyard' || b.kind === 'parts' || b.kind === 'beacon') markSolid(b.x, b.y, 2, 1);
      // космодром прохідний — стартовий майданчик
    }
    this.solid = solid;

    // NPC (перехожі, квестодавці) не лишаються всередині будівель —
    // виштовхуємо на найближчий вільний тайл
    for (const n of this.npcs) {
      const nxi = Math.floor(n.x), nyi = Math.floor(n.y);
      if (nxi < 0 || nyi < 0 || nxi >= MAP || nyi >= MAP) continue;
      if (!solid[nyi * MAP + nxi]) continue;
      let moved = false;
      for (let rr = 1; rr <= 6 && !moved; rr++) {
        for (let dx = -rr; dx <= rr && !moved; dx++) for (let dy = -rr; dy <= rr && !moved; dy++) {
          const xx = nxi + dx, yy = nyi + dy;
          if (xx < 1 || yy < 1 || xx >= MAP - 1 || yy >= MAP - 1) continue;
          if (!solid[yy * MAP + xx] && tiles[yy * MAP + xx] !== 1) { n.x = xx + 0.5; n.y = yy + 0.5; moved = true; }
        }
      }
    }

    // перехожі (натовп) — ще густіше, бо місто живе; не всередині будівель
    const nWalkers = 60 + Math.floor(rnd() * 26);
    for (let i = 0; i < nWalkers; i++) {
      const role = CITIZEN_ROLES[Math.floor(rnd() * CITIZEN_ROLES.length)];
      let wx = cx - 30 + rnd() * 60, wy = cy - 30 + rnd() * 60;
      for (let tr = 0; tr < 10 && solid[Math.floor(wy) * MAP + Math.floor(wx)]; tr++) {
        wx = cx - 30 + rnd() * 60; wy = cy - 30 + rnd() * 60;
      }
      this.npcs.push({
        kind: 'walker', name: '', char: charForRoles(role.id),
        x: wx, y: wy,
        walkT: rnd() * 4, dir: 'F', wanderT: rnd() * 3, vx: 0, vy: 0,
        tint: p.faction === 'Пірати Пустоти' ? '#e8a8a0' : (rnd() < 0.12 ? NATION_TINT[p.faction] || null : null),
      });
    }

    // ---------- АВТО: рухомі + припарковані, більші (v3) ----------
    const nCars = 44 + Math.floor(rnd() * 24);
    for (let i = 0; i < nCars; i++) {
      const rt = roadTiles[Math.floor(rnd() * roadTiles.length)];
      this.cars.push({
        x: rt.x + 0.5, y: rt.y + 0.5, dx: 1, dy: 0,
        speed: 1.6 + rnd() * 1.6,
        color: CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)],
        waitT: 0, parked: false,
      });
    }
    // припарковані авто вздовж країв дороги
    for (let i = 0; i < 24; i++) {
      const rt = roadTiles[Math.floor(rnd() * roadTiles.length)];
      const side = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rnd() * 4)];
      const px = rt.x + side[0], py = rt.y + side[1];
      if (px < 2 || py < 2 || px >= MAP - 2 || py >= MAP - 2) continue;
      if (tiles[py * MAP + px] !== 4) continue;              // край біля тротуару
      this.cars.push({
        x: rt.x + 0.5 + side[0] * 0.22, y: rt.y + 0.5 + side[1] * 0.22,
        dx: side[0], dy: side[1],
        speed: 0, color: CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)],
        waitT: 0, parked: true,
      });
    }

    // ресурсні вузли
    for (let n = 0; n < 70; n++) {
      const x = 6 + Math.floor(rnd() * (MAP - 12));
      const y = 6 + Math.floor(rnd() * (MAP - 12));
      if (tiles[y * MAP + x] !== 0 && tiles[y * MAP + x] !== 4) continue;
      if (solid[y * MAP + x]) continue;                      // не під будинком
      const good = rnd() < 0.6 ? 'crystal' : 'metal';
      this.nodes.push({ x: x + 0.5, y: y + 0.5, good, amount: 3 + Math.floor(rnd() * 4) });
    }

    // вороги (піратські дрони) — більше на великих вулицях + біля зламаних турелей
    const eCount = p.danger * 4 + this.turrets.filter(t => t.broken).length * 2;
    for (let e = 0; e < eCount; e++) {
      let x = 0, y = 0, ok = false;
      for (let tr = 0; tr < 40 && !ok; tr++) {
        x = 10 + Math.floor(rnd() * (MAP - 20));
        y = 10 + Math.floor(rnd() * (MAP - 20));
        const t = tiles[y * MAP + x];
        if ((t === 0 || t === 3 || t === 4) && !solid[y * MAP + x] && Math.hypot(x - cx, y - cy) > 12) ok = true;
      }
      if (!ok) continue;
      this.enemies.push({
        x: x + 0.5, y: y + 0.5,
        hp: 30 + p.danger * 20, hpMax: 30 + p.danger * 20,
        dmg: 6 + p.danger * 3,
        speed: 1.5 + p.danger * 0.16,
        aggro: 6.5 + p.danger * 0.4,
        atkCd: 0, wanderT: rnd() * 3, dir: { x: 0, y: 0 },
        homeX: x + 0.5, homeY: y + 0.5, bob: rnd() * 6,
        flash: 0, dead: false,
      });
    }

    // спавн рейнджера — тільки на вільному тайлі (не в будівлі)
    const spawnSpots = [[1.6, 1.8], [-1.6, 1.8], [1.6, -1.8], [-1.6, -1.8], [2.6, 0.6], [-2.6, 0.6], [0.6, 2.6], [0.6, -2.6]];
    let spawnSet = false;
    for (const [ox2, oy2] of spawnSpots) {
      const tx = Math.floor(cx + ox2), ty = Math.floor(cy + oy2);
      if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP) continue;
      if (!solid[ty * MAP + tx] && tiles[ty * MAP + tx] !== 1) {
        this.player.x = cx + ox2;
        this.player.y = cy + oy2;
        spawnSet = true;
        break;
      }
    }
    if (!spawnSet) { this.player.x = cx + 1.6; this.player.y = cy + 1.8; }
    this.player.hp = Math.min(this.player.hp || G.player.hp, G.player.hp);
    G.player.hpMax = suitMax();
    G.player.hp = Math.min(G.player.hp, G.player.hpMax);
    this.active = true;
    this.t = 0;

    // ---------- АТМОСФЕРА: час доби + погода (10 варіантів) ----------
    this.atmos = new CityAtmos(p);
    // ---------- ЗАПЕЧЕНЕ ЗЕМЛЯ: весь світ одразу (без відкривання) ----------
    this.bakeGround();

    toast(`${p.name} · ${p.station} — місто ${this.archName()} · шип'ярд, крамниця й ${this.institutions.length} інституцій біля центру`, 4200);
    this.hintOnce('city_v3', 'ПІДКАЗКА: будинки з підсвіченими дверима — ІНСТИТУЦІЇ. Заходьте всередину [E]: таверна, клініка, майстерня, ратуша, депо таксі, музей, готель.');
    save();
  }

  // одноразова підказка (зберігається у сейв)
  hintOnce(key, text) {
    if (!G.flags) G.flags = {};
    if (G.flags['hint_' + key]) return;
    G.flags['hint_' + key] = true;
    toast(text, 6800);
    save();
  }

  onWeatherChange(id) {
    const w = CITY_WEATHERS[id];
    if (!w) return;
    toast(`ПОГОДА ЗМІНЮЄТЬСЯ: ${w.name.toUpperCase()}`, 3200);
    this.hintOnce('weather_v3', 'У містах є ЧАС ДОБИ й ПОГОДА (10 варіантів): дощ, гроза, сніг, туман, пісок, сяйво, зоряні дощі. Вночі вмикаються фонарі й вікна. Готель — сон до ранку.');
    this.updateAtmosHud(true);
  }

  updateAtmosHud(force) {
    const el = document.getElementById('hud-atmos');
    if (!el || !this.atmos) return;
    const info = this.atmos.hudInfo();
    const txt = `${info.clock} · ${info.name}`;
    if (force || el.textContent !== txt) el.textContent = txt;
  }

  // ============================================================
  // ЗАПЕЧЕНЕ ЗЕМЛЯ — вся земля міста малюється ОДИН РАЗ:
  // весь світ існує одразу, нічого не «відкривається» під час ходьби
  // ============================================================
  bakeGround() {
    const GR = BAKE;
    const GW = Math.ceil(MAP * TW * GR) + 260;
    const GH = Math.ceil(MAP * TH * GR) + 440;
    const gc = document.createElement('canvas');
    gc.width = GW; gc.height = GH;
    const g = gc.getContext('2d');
    const PADX = GW / 2, PADY = 210;
    const b = this.planet.biome;
    for (let x = 0; x < MAP; x++) for (let y = 0; y < MAP; y++) {
      const sx = PADX + (x - y) * (TW / 2) * GR;
      const sy = PADY + (x + y) * (TH / 2) * GR;
      const t = this.tiles[y * MAP + x];
      const sh = this.shade[y * MAP + x];
      const tw = TW * GR, th = TH * GR;
      if (t === 1) {
        const h = (16 + sh * 14) * GR;
        let gg = g.createLinearGradient(sx, sy, sx, sy + th / 2 + h);
        gg.addColorStop(0, this.hexA(b.rock, 1));
        gg.addColorStop(1, this.hexA(b.rock, 0.45));
        g.fillStyle = gg;
        g.beginPath();
        g.moveTo(sx, sy + th / 2 - h);
        g.lineTo(sx - tw / 2, sy + th - h);
        g.lineTo(sx - tw / 2, sy + th);
        g.lineTo(sx, sy + th / 2 + th / 2);
        g.closePath(); g.fill();
        g.fillStyle = this.hexA(b.rock, 0.7);
        g.beginPath();
        g.moveTo(sx, sy + th / 2 - h);
        g.lineTo(sx + tw / 2, sy + th - h);
        g.lineTo(sx + tw / 2, sy + th);
        g.lineTo(sx, sy + th / 2 + th / 2);
        g.closePath(); g.fill();
        g.fillStyle = lighten(b.rock, 0.72);
        g.beginPath();
        g.ellipse(sx, sy + th / 2 - h, tw / 2, th / 2, 0, 0, Math.PI * 2);
        g.fill();
        continue;
      }
      let color;
      if (t === 2) color = b.hazard;
      else if (t === 3) color = '#2e3644';
      else if (t === 4) color = lighten(b.groundA, 0.55);
      else color = sh < 0.4 ? b.groundA : sh < 0.78 ? lighten(b.groundA, 0.82) : b.groundB;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx + tw / 2, sy + th / 2);
      g.lineTo(sx, sy + th);
      g.lineTo(sx - tw / 2, sy + th / 2);
      g.closePath(); g.fill();
      // розмітку доріг малює тільки чіткий near-рендер (drawTile):
      // у запіканні асфальт чистий, щоб далеко від гравця не було «шуму»
      if (t !== 2 && t !== 3 && sh > 0.9) {
        g.fillStyle = b.decor;
        g.fillRect(sx - 2 * GR, sy + th * 0.42, 4 * GR, 4 * GR);
      }
    }
    this.groundCanvas = gc;
    this.groundW = GW; this.groundH = GH;
  }

  archName() {
    return { grid: 'квадратне', radial: 'променеве', twin: 'подвійне', delta: 'дельта' }[this.archetype] || 'старе';
  }

  questGiverName(p) {
    const q = SIDE_QUESTS.find(x => x.id === p.quest);
    return q ? q.giver : 'Квест-пост';
  }

  exit() { this.active = false; this.interior = null; }

  tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP || y >= MAP) return 1;
    return this.tiles[Math.floor(y) * MAP + Math.floor(x)];
  }
  blocked(x, y) {
    // гори + будинки (v4.6: будинки непрохідні)
    const xx = Math.floor(x), yy = Math.floor(y);
    if (xx < 0 || yy < 0 || xx >= MAP || yy >= MAP) return true;
    return this.tileAt(xx, yy) === 1 || !!(this.solid && this.solid[yy * MAP + xx]);
  }

  // ================= ОНОВЛЕННЯ =================
  update(dt) {
    if (!this.active) return;
    this.t += dt;
    const p = this.planet;
    const frozen = panelOpen() || dialogOpen();

    // ---------- АТМОСФЕРА: час доби + погода ----------
    if (this.atmos) {
      const changed = this.atmos.update(dt);
      if (changed) this.onWeatherChange(changed);
      if (!this._atmosHudT || this.t - this._atmosHudT > 1) {
        this._atmosHudT = this.t;
        this.updateAtmosHud();
      }
    }

    // ---------- ІНТЕР'ЄР ІНСТИТУЦІЇ ----------
    if (this.interior) {
      this.updateInterior(dt, frozen);
      this.render();
      this.updatePrompt();
      return;
    }

    if (!frozen) {
      let dx = 0, dy = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) dy -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) dy += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) dx -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) dx += 1;
      dx += TouchState.move.x;
      dy += TouchState.move.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.15) {
        dx /= Math.max(1, len); dy /= Math.max(1, len);
        const sp = 3.6 * dt;
        const nx = this.player.x + dx * sp;
        const ny = this.player.y + dy * sp;
        if (!this.blocked(nx, this.player.y)) this.player.x = nx;
        if (!this.blocked(this.player.x, ny)) this.player.y = ny;
        this.walkPhase += dt * 9;
        const vert = dx + dy, horiz = dx - dy;
        this.heroDir = Math.abs(vert) >= Math.abs(horiz) ? (vert > 0 ? 'F' : 'B') : (horiz > 0 ? 'R' : 'L');
      } else if (this.walkPhase % 1 !== 0) {
        this.walkPhase = 0;
      }
      this.fireCd -= dt;
      if ((this.keys['Space'] || this.keys['KeyF'] || TouchState.fire) && this.fireCd <= 0) this.tryFire();
      if (this.keys['KeyX']) { this.keys['KeyX'] = false; useMedkit(); }
      if (TouchState.interact) { TouchState.interact = false; this.tryInteract(); }
      this.hurtCd -= dt;
      const tile = this.tileAt(this.player.x, this.player.y);
      if (tile === 2 && this.hurtCd <= 0 && p.biome.hazard && p.biome.hazard !== 'void') {
        this.hurtCd = 0.5;
        G.player.hp -= 4;
        this.player.flash = 0.25;
        if (G.player.hp <= 0) this.playerDown();
      }
    }

    // ---------- ПЕРЕХОЖІ ----------
    for (const n of this.npcs) {
      if (n.kind !== 'walker') continue;
      n.walkT += dt * (Math.hypot(n.vx, n.vy) > 0.05 ? 4.5 : 1.2);
      n.wanderT -= dt;
      if (n.wanderT <= 0) {
        n.wanderT = 1.6 + Math.random() * 2.8;
        const a = Math.random() * Math.PI * 2;
        const go = Math.random() < 0.75;
        n.vx = go ? Math.cos(a) * 0.55 : 0;
        n.vy = go ? Math.sin(a) * 0.55 : 0;
      }
      if (n.vx || n.vy) {
        const sp = 1.15 * dt;
        const nx = n.x + n.vx * sp, ny = n.y + n.vy * sp;
        const t = this.tileAt(nx, ny);
        const si = Math.floor(ny) * MAP + Math.floor(nx);
        if ((t === 0 || t === 3 || t === 4) && !(this.solid && this.solid[si]) && Math.abs(nx - this.cx) < 40 && Math.abs(ny - this.cy) < 40) {
          n.x = nx; n.y = ny;
        } else { n.wanderT = 0; }
        const vert = n.vx + n.vy, horiz = n.vx - n.vy;
        n.dir = Math.abs(vert) >= Math.abs(horiz) ? (vert > 0 ? 'F' : 'B') : (horiz > 0 ? 'R' : 'L');
      }
    }

    // ---------- АВТО ----------
    for (const c of this.cars) {
      if (c.parked) continue;
      if (c.waitT > 0) { c.waitT -= dt; continue; }
      const sp = c.speed * dt;
      const nx = c.x + c.dx * sp, ny = c.y + c.dy * sp;
      const t = this.tileAt(nx, ny);
      if (t === 3) { c.x = nx; c.y = ny; }
      else {
        // розворот на перехресті: вибираємо напрямок серед дорожніх сусідів
        const opts = [];
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (this.tileAt(Math.floor(c.x) + ox, Math.floor(c.y) + oy) === 3) opts.push([ox, oy]);
        }
        if (opts.length) {
          // перевага прямо
          const straight = opts.find(([ox, oy]) => ox === c.dx && oy === c.dy);
          const pick = (straight && Math.random() < 0.7) ? straight : opts[Math.floor(Math.random() * opts.length)];
          c.dx = pick[0]; c.dy = pick[1];
          c.x = Math.floor(c.x) + 0.5 + c.dx * 0.1;
          c.y = Math.floor(c.y) + 0.5 + c.dy * 0.1;
        } else {
          c.dx = -c.dx; c.dy = -c.dy;
          c.waitT = 0.4;
        }
      }
    }

    // ---------- ТУРЕЛІ: оборона міста ----------
    for (const t of this.turrets) {
      if (t.broken) continue;
      t.cd -= dt;
      if (t.cd <= 0) {
        let best = null, bd = Infinity;
        for (const e of this.enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - t.x, e.y - t.y);
          if (d < 7.5 && d < bd) { bd = d; best = e; }
        }
        if (best) {
          t.cd = 1.1;
          best.hp -= 16;
          best.flash = 0.2;
          this.tracers.push({ x1: t.x, y1: t.y, x2: best.x, y2: best.y, t: 0.14 });
          if (best.hp <= 0) this.killEnemy(best, true);
        }
      }
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].t -= dt;
      if (this.tracers[i].t <= 0) this.tracers.splice(i, 1);
    }

    // ---------- ДРОНИ ----------
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.atkCd -= dt;
      e.flash = Math.max(0, e.flash - dt);
      const pd = Math.hypot(this.player.x - e.x, this.player.y - e.y);
      if (!frozen && pd < e.aggro) {
        const ux = (this.player.x - e.x) / (pd || 1);
        const uy = (this.player.y - e.y) / (pd || 1);
        const sp = e.speed * dt;
        const nx = e.x + ux * sp, ny = e.y + uy * sp;
        if (!this.blocked(nx, e.y)) e.x = nx;
        if (!this.blocked(e.x, ny)) e.y = ny;
        if (pd < 1.05 && e.atkCd <= 0) {
          e.atkCd = 1.1;
          G.player.hp -= e.dmg;
          this.player.flash = 0.3;
          if (G.player.hp <= 0) this.playerDown();
        }
      } else {
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = 2 + Math.random() * 3;
          const a = Math.random() * Math.PI * 2;
          e.dir = { x: Math.cos(a) * 0.5, y: Math.sin(a) * 0.5 };
        }
        const sp = e.speed * 0.5 * dt;
        const nx = e.x + e.dir.x * sp, ny = e.y + e.dir.y * sp;
        if (!this.blocked(nx, e.y) && Math.hypot(nx - e.homeX, ny - e.homeY) < 7) e.x = nx;
        if (!this.blocked(e.x, ny) && Math.hypot(e.x - e.homeX, ny - e.homeY) < 7) e.y = ny;
      }
    }

    this.player.flash = Math.max(0, this.player.flash - dt);
    this.render();
    this.updatePrompt();
  }

  playerDown() {
    const lost = Math.floor(G.player.credits * 0.1);
    G.player.credits -= lost;
    G.player.hp = G.player.hpMax;
    const pad = this.buildings.find(b => b.kind === 'pad');
    this.player.x = pad.x + 1.6; this.player.y = pad.y + 1.8;
    toast(`АВАРІЙНА ЕВАКУАЦІЯ НА КОСМОДРОМ — втрачено ${lost} монет`, 4000, 'bad');
    save();
  }

  tryFire() {
    const w = WEAPONS[G.weapons.equipped];
    if (!w) return;
    if ((G.ammo[G.weapons.equipped] ?? 0) <= 0) {
      toast('МАГАЗИН ПОРОЖНІЙ — перезарядіть арсенал [I]', 2200, 'warn');
      this.fireCd = 0.6;
      return;
    }
    let best = null, bd = Infinity;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(this.player.x - e.x, this.player.y - e.y);
      if (d < bd) { bd = d; best = e; }
    }
    this.fireCd = 0.45;
    if (!best || bd > w.range) {
      G.ammo[G.weapons.equipped]--;
      return;
    }
    G.ammo[G.weapons.equipped]--;
    if (Math.random() <= w.acc) {
      best.hp -= Math.round(w.dmg * (0.9 + Math.random() * 0.2));
      best.flash = 0.18;
      if (best.hp <= 0) this.killEnemy(best);
    }
  }

  killEnemy(e, byTurret = false) {
    e.dead = true;
    const p = this.planet;
    const coins = 15 + Math.floor(Math.random() * 25) + p.danger * 8;
    G.player.credits += coins;
    G.kills.total++;
    G.kills.byPlanet[p.id] = (G.kills.byPlanet[p.id] || 0) + 1;
    checkKillQuests(p.id);
    // міські kill-квести
    const qs = cityQuestsOf(p.id);
    for (const key of Object.keys(qs)) {
      const st = qs[key];
      if (st.type === 'kill' && st.state === 'active' && st.progress < st.need) st.progress++;
    }
    questProgress('sq_mord', 1);
    questProgress('nq3', 1);
    if (!byTurret) addXp(10 + p.danger * 6);
    const roll = Math.random();
    if (roll < 0.35) addInv('crystal', 1 + Math.floor(Math.random() * 2));
    else if (roll < 0.55) addInv('battery', 1);
    else if (roll < 0.65) addInv('medkit', 1);
    toast(`ДРОН ЗНИЩЕНО${byTurret ? ' ТУРЕЛЛЮ' : ''} — +${coins} монет`, 2200, 'good');
    save();
  }

  // ================= ВЗАЄМОДІЯ =================
  nearestInteract() {
    const px = this.player.x, py = this.player.y;
    // всередині інституції — свої об'єкти
    if (this.interior) {
      const I = this.interior;
      const cand = [];
      cand.push({ type: 'idoor', obj: { x: I.doorX + 0.5, y: 0.8 }, d: Math.hypot(px - (I.doorX + 0.5), py - 0.8) });
      cand.push({ type: 'ikeeper', obj: I.keeper, d: Math.hypot(px - I.keeper.x, py - I.keeper.y) });
      for (const gst of I.guests) cand.push({ type: 'iguest', obj: gst, d: Math.hypot(px - gst.x, py - gst.y) });
      cand.sort((a, b) => a.d - b.d);
      return cand[0] && cand[0].d < 1.7 ? cand[0] : null;
    }
    const cand = [];
    for (const b of this.buildings) {
      cand.push({ type: 'building', obj: b, d: Math.hypot(px - b.x - 0.5, py - b.y - 0.5) });
    }
    for (const n of this.npcs) {
      if (n.kind === 'walker') continue;
      cand.push({ type: 'npc', obj: n, d: Math.hypot(px - n.x, py - n.y) });
    }
    for (const t of this.turrets) {
      if (t.broken) cand.push({ type: 'turret', obj: t, d: Math.hypot(px - t.x, py - t.y) });
    }
    for (const nd of this.nodes) {
      if (nd.amount > 0) cand.push({ type: 'node', obj: nd, d: Math.hypot(px - nd.x, py - nd.y) });
    }
    cand.sort((a, b) => a.d - b.d);
    return cand[0] && cand[0].d < 1.9 ? cand[0] : null;
  }

  updatePrompt() {
    if (panelOpen() || dialogOpen()) { prompt(null); return; }
    const near = this.nearestInteract();
    if (!near) { prompt(null); return; }
    const p = this.planet;
    if (near.type === 'building') {
      const b = near.obj;
      if (b.kind === 'pad') prompt(`<span class="pk">E</span> ЗЛІТ — ПОВЕРНУТИСЬ У КОСМОС`);
      else if (b.kind === 'institution') prompt(`<span class="pk">E</span> УВІЙТИ · ${b.label.toUpperCase()}`);
      else if (b.kind === 'terminal') prompt(`<span class="pk">E</span> ТОРГОВИЙ ТЕРМІНАЛ`);
      else if (b.kind === 'shipyard') prompt(`<span class="pk">E</span> ШИП'ЯРД — КУПИТИ КОРАБЕЛЬ`);
      else if (b.kind === 'parts') prompt(`<span class="pk">E</span> КРАМНИЦЯ ЗАПЧАСТИН`);
      else if (b.kind === 'beacon') prompt(`<span class="pk">E</span> ${p.beacon || 'ШТАБ-ТЕРМІНАЛ'} · СКАНУВАННЯ`);
    } else if (near.type === 'npc') {
      const n = near.obj;
      if (n.kind === 'chief') prompt(`<span class="pk">E</span> Доповісти · ${n.name}`);
      else if (n.kind === 'passenger') prompt(`<span class="pk">E</span> Пасажир ${n.name} → ${planetById(n.target)?.name || '???'}`);
      else if (n.kind === 'nasa') prompt(`<span class="pk">E</span> Агентка НАСА · розмова`);
      else if (n.kind === 'citizen') prompt(`<span class="pk">E</span> Говорити · ${n.name}`);
      else prompt(`<span class="pk">E</span> Говорити · ${n.name}`);
    } else if (near.type === 'turret') {
      prompt(`<span class="pk">E</span> РЕМОНТ ТУРЕЛІ · 2 метали`);
    } else if (near.type === 'node') {
      const g = GOODS[near.obj.good];
      prompt(`<span class="pk">E</span> ЗІБРАТИ · ${g.name} (${near.obj.amount})`);
    } else if (near.type === 'idoor') {
      prompt(`<span class="pk">E</span> ВИЙТИ НА ВУЛИЦЮ`);
    } else if (near.type === 'ikeeper') {
      prompt(`<span class="pk">E</span> ${this.interior.def.name.toUpperCase()} · ПОСЛУГИ`);
    } else if (near.type === 'iguest') {
      prompt(`<span class="pk">E</span> Говорити · ${near.obj.name}`);
    }
  }

  tryInteract() {
    const near = this.nearestInteract();
    if (!near) return;
    const p = this.planet;
    // ---------- всередині інституції ----------
    if (near.type === 'idoor') { this.exitInterior(); return; }
    if (near.type === 'ikeeper') {
      const I = this.interior;
      const def = I.def;
      const greets = ['«Вітаю в нашому закладі. Чим допомогти?»', '«О, рейнджер! Заходьте, саме вас чекали.»', '«Розглядайте все, але не чіпайте тільки те, що блимає.»'];
      Bus.emit('dialog', {
        title: def.name,
        text: `${def.enter}\n\n${I.keeper.name}: ${greets[Math.floor(Math.random() * greets.length)]}`,
        actions: [...def.actions.map(a => ({ label: a.label, act: a.act, data: { planetId: p.id } })), { label: 'Досить', act: 'close' }],
      });
      return;
    }
    if (near.type === 'iguest') {
      const g = near.obj;
      const lines = [
        '«Погода сьогодні... ну, ви бачили.»',
        '«Кажуть, у шип\'ярді нові кораблі — плавні, округлі. Красуні.»',
        '«Я тут живу все життя. Місто росте, як на дріжджах.»',
        '«Бережіться дрони за містом. А так — все спокійно.»',
        '«Готель у центрі — найкращий сон у секторі.»',
        '«Чутки? Ідіть у таверну, там усе знаходять раніше за радіо.»',
      ];
      Bus.emit('dialog', {
        title: `${g.name} · гість`,
        text: lines[Math.floor(Math.random() * lines.length)],
        actions: [{ label: 'Гаразд', act: 'close' }],
      });
      return;
    }
    if (near.type === 'building') {
      const b = near.obj;
      if (b.kind === 'institution') { this.enterInterior(b); return; }
      if (b.kind === 'pad') {
        Bus.emit('dialog', {
          title: 'Космодром',
          text: 'Готові до зльоту? LEGEND-01 на стартовій площині.',
          actions: [{ label: 'Злетіти', act: 'exit-surface' }, { label: 'Залишитись', act: 'close' }],
        });
      } else if (b.kind === 'terminal') {
        openPanel('trade');
      } else if (b.kind === 'shipyard') {
        openPanel('ships');
      } else if (b.kind === 'parts') {
        openPanel('trade');
      } else if (b.kind === 'beacon') {
        // visit-квести: сканування маяка
        const qs = cityQuestsOf(p.id);
        for (const key of Object.keys(qs)) {
          const st = qs[key];
          if (st.type === 'visit' && st.state === 'active' && st.progress < 1) {
            st.progress = 1;
            toast('МІСЬКИЙ КВЕСТ: маяк проскановано — поверніться до містянина', 3200, 'good');
            save();
          }
        }
        const res = interactMain(p.id, 'beacon');
        if (res) Bus.emit('dialog', res);
        else {
          Bus.emit('dialog', {
            title: p.beacon || 'Штаб-термінал',
            text: 'Термінал мовчить. Лише слабкий кардіорит сектора — далекі світи гудуть у відповідь.',
            actions: [{ label: 'Закрити', act: 'close' }],
          });
        }
      }
    } else if (near.type === 'npc') {
      const n = near.obj;
      if (n.kind === 'chief') {
        const res = interactMain(p.id, 'chief');
        Bus.emit('dialog', res || chiefDialog(p.id));
      } else if (n.kind === 'quest') {
        const res = sideDialog(p.id);
        if (res) Bus.emit('dialog', res);
      } else if (n.kind === 'nasa') {
        const res = nasaDialog();
        if (res) Bus.emit('dialog', res);
      } else if (n.kind === 'passenger') {
        if (passengerActive()) {
          Bus.emit('dialog', {
            title: n.name,
            text: '«У вас уже хтось їде. Загляньте після доставки.»',
            actions: [{ label: 'Закрити', act: 'close' }],
          });
        } else {
          Bus.emit('dialog', {
            title: `${n.name} · пасажир`,
            text: `${n.want}\n\nОплата: ${n.reward} монет на місці.`,
            actions: [
              { label: `Взяти пасажира (+${n.reward})`, act: 'accept-taxi', data: { name: n.name, from: p.id, target: n.target, reward: n.reward, xp: n.xp } },
              { label: 'Відмовити', act: 'close' },
            ],
          });
        }
      } else if (n.kind === 'citizen') {
        this.citizenDialog(p, n);
      }
    } else if (near.type === 'turret') {
      const t = near.obj;
      if (invCount('metal') >= 2) {
        t.broken = false;
        addInv('metal', -2);
        addXp(30);
        toast('ТУРЕЛЮ ВІДРЕМОНТОВАНО — тепер вона береже місто', 3600, 'good');
        save();
      } else {
        Bus.emit('dialog', {
          title: 'Зламана турель',
          text: 'Оборона міста вибула з ладу. Для ремонту потрібно 2 метали — принесіть і турель знову стрілятиме в дронів.',
          actions: [{ label: 'Закрити', act: 'close' }],
        });
      }
    } else if (near.type === 'node') {
      const nd = near.obj;
      const take = Math.min(nd.amount, 2 + Math.floor(Math.random() * 2));
      const got = addInv(nd.good, take);
      nd.amount -= got;
      addXp(3);
      if (got > 0) toast(`ЗІБРАНО: ${GOODS[nd.good].name} +${got}`, 2000, 'good');
    }
  }

  citizenDialog(p, n) {
    const st = cityQuestsOf(p.id)[n.cqKey];
    if (st && st.state === 'offer') {
      const desc = st.type === 'deliver'
        ? `Принесіть ${st.need} × ${GOODS[st.item].name}.`
        : st.type === 'kill'
          ? `Усе біду чинять дрони — знищіть ${st.need} штуки в нашому місті.`
          : `Пройдіть до міського маяка і проскануйте його [E].`;
      Bus.emit('dialog', {
        title: `${n.name} · мешканець`,
        text: `«${desc}»\n\nВинагорода: ${st.reward.coins} монет + ${st.reward.crystals} кристалів.`,
        actions: [
          { label: 'Допомогти', act: 'accept-cq', data: { planetId: p.id, key: n.cqKey } },
          { label: 'Пізніше', act: 'close' },
        ],
      });
      return;
    }
    if (st && st.state === 'active') {
      const prog = st.type === 'deliver'
        ? `у трюмі: ${invCount(st.item)}/${st.need}`
        : st.type === 'kill' ? `дронів знищено: ${st.progress}/${st.need}` : 'маяк: чекаємо сканування';
      Bus.emit('dialog', {
        title: `${n.name} · мешканець`,
        text: `«${st.type === 'visit' ? 'Там маяк — він зберігає все.' : 'Чекаю на тебе.'}» (${prog})`,
        actions: [
          { label: 'Здати завдання', act: 'complete-cq', data: { planetId: p.id, key: n.cqKey } },
          { label: 'Закрити', act: 'close' },
        ],
      });
      return;
    }
    if (st && st.state === 'done') {
      Bus.emit('dialog', {
        title: `${n.name} · мешканець`,
        text: '«Дякую ще раз. Місто тебе запам’ятало.»',
        actions: [{ label: 'Закрити', act: 'close' }],
      });
      return;
    }
    // проста балачка
    const line = SMALL_TALK[Math.floor(Math.random() * SMALL_TALK.length)];
    Bus.emit('dialog', {
      title: `${n.name} · мешканець`,
      text: `«${line}»`,
      actions: [{ label: 'Закрити', act: 'close' }],
    });
  }

  // ================= РЕНДЕР =================
  resize() {
    const c = this.canvas;
    if (c.width !== window.innerWidth * 2 || c.height !== window.innerHeight * 2) {
      c.width = window.innerWidth * 2;
      c.height = window.innerHeight * 2;
    }
  }

  render() {
    this.resize();
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    const scale = 1.4;
    const camX = (this.player.x - this.player.y) * (TW / 2) * scale;
    const camY = (this.player.x + this.player.y) * (TH / 2) * scale;
    const ox = W / 2 - camX;
    const oy = H / 2 - camY - 40 * scale;

    // ---------- всередині інституції — окрема сцена ----------
    if (this.interior) {
      this.renderInterior(ctx, W, H, scale);
      if (this.player.flash > 0) {
        ctx.fillStyle = `rgba(255,60,40,${this.player.flash * 0.9})`;
        ctx.fillRect(0, 0, W, H);
      }
      return;
    }

    // ---------- небо: час доби + погода (сонце/місяць/зорі/хмари/сяйво) ----------
    if (this.atmos) this.atmos.drawSky(ctx, W, H, this.t);

    // ---------- земля: ЗАПЕЧЕНА — весь світ одразу (без відкривання) ----------
    if (this.groundCanvas) {
      const k = scale / BAKE;
      ctx.imageSmoothingEnabled = true;
      // малюємо тільки ВИДИМУ частину канваса землі — на порядок менше
      // растеризації за кадр (помітно на слабких GPU/телефонах)
      const dx0 = ox - (this.groundW / 2) * k;
      const dy0 = oy - 210 * k;
      const sx0 = Math.max(0, Math.floor(-dx0 / k));
      const sy0 = Math.max(0, Math.floor(-dy0 / k));
      const sx1 = Math.min(this.groundW, Math.ceil((W - dx0) / k));
      const sy1 = Math.min(this.groundH, Math.ceil((H - dy0) / k));
      if (sx1 > sx0 && sy1 > sy0) {
        ctx.drawImage(this.groundCanvas, sx0, sy0, sx1 - sx0, sy1 - sy0,
          dx0 + sx0 * k, dy0 + sy0 * k, (sx1 - sx0) * k, (sy1 - sy0) * k);
      }
    }

    // чіткі тайли просто під ногами (резкість дорог/розмітки зблизька).
    // Bounding-box навколо гравця замість повного перебору мапи —
    // на 220×220 це ~2.6 тис. тайлів замість 48 тис. за кадр
    const vpX = (this.player.x + this.player.y) / 2;
    const R = 16;
    const S = this.player.x + this.player.y, Dp = this.player.x - this.player.y;
    const RB = R * 1.5 + 2;
    const tx0 = Math.max(0, Math.floor((S - Dp) / 2 - RB)), tx1 = Math.min(MAP - 1, Math.ceil((S - Dp) / 2 + RB));
    const ty0 = Math.max(0, Math.floor((S + Dp) / 2 - RB)), ty1 = Math.min(MAP - 1, Math.ceil((S + Dp) / 2 + RB));
    for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) {
      const md = Math.abs((x + y) / 2 - vpX) + Math.abs((x - y) / 2) * 0.6;
      if (md > R) continue;
      this.drawTile(ctx, x, y, ox, oy, scale);
    }

    // об'єкти за глибиною (з відсіканням поза екраном)
    const objs = [];
    const M = 320;
    const onScr = (x, y) => {
      const sx = ox + (x - y) * (TW / 2) * scale;
      const sy = oy + (x + y) * (TH / 2) * scale;
      return sx > -M && sx < W + M && sy > -M - 240 && sy < H + M;
    };
    for (const bd of this.buildings) if (onScr(bd.x, bd.y)) objs.push({ z: bd.x + bd.y, kind: 'b', o: bd });
    for (const h of this.houses) if (onScr(h.x, h.y)) objs.push({ z: h.x + h.y, kind: 'h', o: h });
    for (const r of this.rocks) if (onScr(r.x, r.y)) objs.push({ z: r.x + r.y, kind: 'r', o: r });
    for (const d of this.decor) if (onScr(d.x, d.y)) objs.push({ z: d.x + d.y, kind: 'd', o: d });
    for (const t of this.turrets) if (onScr(t.x, t.y)) objs.push({ z: t.x + t.y, kind: 't', o: t });
    for (const c of this.cars) if (onScr(c.x, c.y)) objs.push({ z: c.x + c.y, kind: 'c', o: c });
    for (const n of this.npcs) if (onScr(n.x, n.y)) objs.push({ z: n.x + n.y, kind: 'n', o: n });
    for (const nd of this.nodes) if (nd.amount > 0 && onScr(nd.x, nd.y)) objs.push({ z: nd.x + nd.y, kind: 'nd', o: nd });
    for (const e of this.enemies) if (!e.dead && onScr(e.x, e.y)) objs.push({ z: e.x + e.y, kind: 'e', o: e });
    objs.push({ z: this.player.x + this.player.y, kind: 'p', o: this.player });
    objs.sort((a, c) => a.z - c.z);
    for (const it of objs) {
      if (it.kind === 'b') this.drawBuilding(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'h') this.drawHouse(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'r') this.drawProp(ctx, it.o, ox, oy, scale, 1.15);
      else if (it.kind === 'd') this.drawProp(ctx, it.o, ox, oy, scale, 1);
      else if (it.kind === 't') this.drawTurret(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'c') this.drawCar(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'n') this.drawNpc(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'nd') this.drawNode(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'e') this.drawEnemy(ctx, it.o, ox, oy, scale);
      else this.drawPlayer(ctx, it.o, ox, oy, scale);
    }

    // припаркований корабель гравця — ОКРЕМИМ шаром поверх міста
    // (будівлі, що малюються пізніше за pad, його не перекривають):
    // справжній 3D-рендер GLB-моделі «Second Hand Star Fighter»
    const padB = this.pad || (this.pad = this.buildings.find(b => b.kind === 'pad'));
    const shipSpr = shipGLTF.sprite('hero');
    if (padB && shipSpr) {
      const { sx, sy } = this.tileScreen(padB.x + 0.32, padB.y + 0.34, ox, oy, scale);
      const S = 64 * scale * 1.5;
      ctx.save();
      ctx.translate(sx, sy - 14 * scale);
      ctx.rotate(-0.16);
      // тінь на платформі
      ctx.fillStyle = 'rgba(0,0,0,0.30)';
      ctx.beginPath();
      ctx.ellipse(2 * scale, S * 0.44, S * 0.33, S * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(shipSpr, -S / 2, -S * 0.62, S, S);
      ctx.restore();
    }

    // трасери турелей
    for (const tr of this.tracers) {
      const a = this.tileScreen(tr.x1, tr.y1, ox, oy, scale);
      const b2 = this.tileScreen(tr.x2, tr.y2, ox, oy, scale);
      ctx.strokeStyle = `rgba(124,224,255,${Math.max(0, tr.t / 0.14)})`;
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy - 12 * scale);
      ctx.lineTo(b2.sx, b2.sy - 10 * scale);
      ctx.stroke();
    }

    // ---------- ніч: затемнення → світло → погода ----------
    if (this.atmos) this.atmos.drawNightTint(ctx, W, H);
    this.drawNightLights(ctx, ox, oy, scale);
    if (this.atmos) this.atmos.drawWeatherFX(ctx, W, H, this.t, 1 / 60);

    if (this.player.flash > 0) {
      ctx.fillStyle = `rgba(255,60,40,${this.player.flash * 0.9})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ================= НІЧНЕ МІСТО: вікна, фонарі, фари =================
  drawNightLights(ctx, ox, oy, scale) {
    const k = this.atmos ? this.atmos.nightK : 0;
    if (k < 0.22) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const vpX = (this.player.x + this.player.y) / 2;
    const near = (x, y, r) => Math.abs((x + y) / 2 - vpX) + Math.abs((x - y) / 2) * 0.6 < r;
    // вікна будинків
    for (const h of this.houses) {
      if (!near(h.ax ?? h.x, h.ay ?? h.y, 24)) continue;
      const { sx, sy } = this.tileScreen(h.ax ?? h.x, h.ay ?? h.y, ox, oy, scale);
      for (let i = 0; i < 3; i++) {
        const w = h.win[i];
        if (!w) continue;
        const flick = 0.72 + Math.sin(this.t * 2.2 + h.x * 3.1 + i * 2.3) * 0.28;
        ctx.fillStyle = `rgba(255,198,110,${0.36 * k * flick})`;
        ctx.fillRect(sx + w[0] * TW * scale, sy + w[1] * TH * scale * 2.6, 6.4 * scale, 4.4 * scale);
      }
    }
    // фонарі
    for (const l of this.lamps) {
      if (!near(l.x, l.y, 26)) continue;
      const { sx, sy } = this.tileScreen(l.x, l.y, ox, oy, scale);
      const gl = ctx.createRadialGradient(sx, sy - 26 * scale, 0, sx, sy - 26 * scale, 48 * scale);
      gl.addColorStop(0, `rgba(255,214,140,${0.5 * k})`);
      gl.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(sx, sy - 26 * scale, 48 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,236,180,${0.9 * k})`;
      ctx.beginPath(); ctx.arc(sx, sy - 26 * scale, 3 * scale, 0, Math.PI * 2); ctx.fill();
    }
    // фари авто (конус світла попереду)
    for (const c of this.cars) {
      if (c.parked) continue;
      if (!near(c.x, c.y, 24)) continue;
      const { sx, sy } = this.tileScreen(c.x, c.y, ox, oy, scale);
      const vx = (c.dx - c.dy), vy = (c.dx + c.dy) * 0.5;
      const ang = Math.atan2(vy, vx);
      const L = 34 * scale;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      const cone = ctx.createLinearGradient(L / 2, 0, L / 2 + 72 * scale, 0);
      cone.addColorStop(0, `rgba(255,236,170,${0.4 * k})`);
      cone.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(L / 2, -5 * scale);
      ctx.lineTo(L / 2 + 72 * scale, -14 * scale);
      ctx.lineTo(L / 2 + 72 * scale, 14 * scale);
      ctx.lineTo(L / 2, 5 * scale);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // ================= ІНТЕР'ЄРИ ІНСТИТУЦІЙ =================
  enterInterior(b) {
    const rnd = mulberry(hashStr(this.planet.id + ':' + b.instId));
    this.interior = buildInteriorRoom(this.planet, b.instId, rnd);
    this.interior.returnPos = { x: this.player.x, y: this.player.y };
    this.player.x = this.interior.doorX + 0.5;
    this.player.y = 1.7;
    this.heroDir = 'F';
    toast(this.interior.def.name, 2400);
    this.hintOnce('interior_v3', 'ВСЕРЕДИНІ: підходьте до кепера і натискайте [E] — послуги, чутки, завдання. Двері вгорі — вихід на вулицю.');
  }

  exitInterior() {
    if (!this.interior) return;
    const rp = this.interior.returnPos || { x: this.cx + 2, y: this.cy + 2 };
    this.player.x = rp.x + 0.4;
    this.player.y = rp.y + 0.4;
    this.interior = null;
  }

  interiorBlocked(x, y) {
    const I = this.interior;
    if (!I) return true;
    const xi = Math.floor(x), yi = Math.floor(y);
    if (xi < 0 || yi < 0 || xi >= I.W || yi >= I.H) return true;
    const t = I.tiles[yi * I.W + xi];
    return t === 1 || t === 3;
  }

  updateInterior(dt, frozen) {
    const I = this.interior;
    if (!frozen) {
      let dx = 0, dy = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) dy -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) dy += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) dx -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) dx += 1;
      dx += TouchState.move.x;
      dy += TouchState.move.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.15) {
        dx /= Math.max(1, len); dy /= Math.max(1, len);
        const sp = 3.2 * dt;
        const nx = this.player.x + dx * sp;
        const ny = this.player.y + dy * sp;
        if (!this.interiorBlocked(nx, this.player.y)) this.player.x = nx;
        if (!this.interiorBlocked(this.player.x, ny)) this.player.y = ny;
        this.walkPhase += dt * 9;
        const vert = dx + dy, horiz = dx - dy;
        this.heroDir = Math.abs(vert) >= Math.abs(horiz) ? (vert > 0 ? 'F' : 'B') : (horiz > 0 ? 'R' : 'L');
      } else if (this.walkPhase % 1 !== 0) {
        this.walkPhase = 0;
      }
      if (TouchState.interact) { TouchState.interact = false; this.tryInteract(); }
    }
    // гості ходять кімнатою
    for (const g of I.guests) {
      g.walkT += dt * (Math.hypot(g.vx, g.vy) > 0.05 ? 4.5 : 1.2);
      g.wanderT -= dt;
      if (g.wanderT <= 0) {
        g.wanderT = 1.8 + Math.random() * 2.6;
        const a = Math.random() * Math.PI * 2;
        const go = Math.random() < 0.6;
        g.vx = go ? Math.cos(a) * 0.4 : 0;
        g.vy = go ? Math.sin(a) * 0.4 : 0;
      }
      if (g.vx || g.vy) {
        const sp = 0.9 * dt;
        const nx = g.x + g.vx * sp, ny = g.y + g.vy * sp;
        if (!this.interiorBlocked(nx, g.y) && nx > 1.2 && nx < I.W - 1.2 && ny > 1.2 && ny < I.H - 1.2) {
          g.x = nx; g.y = ny;
        } else { g.wanderT = 0; }
        const vert = g.vx + g.vy, horiz = g.vx - g.vy;
        g.dir = Math.abs(vert) >= Math.abs(horiz) ? (vert > 0 ? 'F' : 'B') : (horiz > 0 ? 'R' : 'L');
      }
    }
  }

  renderInterior(ctx, W, H, scale = 1.4) {
    const I = this.interior;
    // темний фон навколо кімнати + тепле світло
    ctx.fillStyle = '#05080e';
    ctx.fillRect(0, 0, W, H);
    const rg = ctx.createRadialGradient(W / 2, H * 0.44, 0, W / 2, H * 0.44, W * 0.55);
    rg.addColorStop(0, 'rgba(72,58,38,0.85)');
    rg.addColorStop(1, 'rgba(12,14,22,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);

    const camX = (this.player.x - this.player.y) * (TW / 2) * scale;
    const camY = (this.player.x + this.player.y) * (TH / 2) * scale;
    const ox = W / 2 - camX;
    const oy = H / 2 - camY - 26 * scale;
    const TWs = TW * scale, THs = TH * scale;

    const FLOORS = {
      wood: ['#5e4a32', '#6a563a'], tile: ['#3e4a58', '#46525f'],
      metal: ['#3a4350', '#434c5a'], stone: ['#4a4552', '#544f5c'],
      carpet: ['#5e3a4a', '#684454'],
    };
    const cols = FLOORS[I.def.floor] || FLOORS.wood;

    // підлога, стіни, стійка
    for (let x = 0; x < I.W; x++) for (let y = 0; y < I.H; y++) {
      const { sx, sy } = this.tileScreen(x, y, ox, oy, scale);
      const t = I.tiles[y * I.W + x];
      const diamond = (fill) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + TWs / 2, sy + THs / 2);
        ctx.lineTo(sx, sy + THs);
        ctx.lineTo(sx - TWs / 2, sy + THs / 2);
        ctx.closePath(); ctx.fill();
      };
      if (t === 1) {
        // стіна — об'ємний куб
        const hW = 54 * scale;
        ctx.fillStyle = '#20293a';
        ctx.beginPath();
        ctx.moveTo(sx - TWs / 2, sy + THs / 2);
        ctx.lineTo(sx, sy + THs);
        ctx.lineTo(sx, sy + THs - hW);
        ctx.lineTo(sx - TWs / 2, sy + THs / 2 - hW);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#2a3446';
        ctx.beginPath();
        ctx.moveTo(sx + TWs / 2, sy + THs / 2);
        ctx.lineTo(sx, sy + THs);
        ctx.lineTo(sx, sy + THs - hW);
        ctx.lineTo(sx + TWs / 2, sy + THs / 2 - hW);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#38455c';
        ctx.beginPath();
        ctx.moveTo(sx, sy - hW);
        ctx.lineTo(sx + TWs / 2, sy + THs / 2 - hW);
        ctx.lineTo(sx, sy + THs - hW);
        ctx.lineTo(sx - TWs / 2, sy + THs / 2 - hW);
        ctx.closePath(); ctx.fill();
      } else if (t === 3) {
        // стійка/прилавок — низький бокс з акцентом
        const hC = 24 * scale;
        ctx.fillStyle = '#1e2634';
        ctx.beginPath();
        ctx.moveTo(sx - TWs / 2, sy + THs / 2);
        ctx.lineTo(sx, sy + THs);
        ctx.lineTo(sx, sy + THs - hC);
        ctx.lineTo(sx - TWs / 2, sy + THs / 2 - hC);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#263042';
        ctx.beginPath();
        ctx.moveTo(sx + TWs / 2, sy + THs / 2);
        ctx.lineTo(sx, sy + THs);
        ctx.lineTo(sx, sy + THs - hC);
        ctx.lineTo(sx + TWs / 2, sy + THs / 2 - hC);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = this.hexA(I.def.accent, 0.5);
        ctx.beginPath();
        ctx.moveTo(sx, sy - hC);
        ctx.lineTo(sx + TWs / 2, sy + THs / 2 - hC);
        ctx.lineTo(sx, sy + THs - hC);
        ctx.lineTo(sx - TWs / 2, sy + THs / 2 - hC);
        ctx.closePath(); ctx.fill();
      } else {
        diamond((x + y) % 2 === 0 ? cols[0] : cols[1]);
        if (t === 2) {
          // дверний отвір — сяйво виходу
          const pulse = 0.55 + Math.sin(this.t * 2.4) * 0.3;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const dg = ctx.createLinearGradient(sx, sy - 50 * scale, sx, sy + THs);
          dg.addColorStop(0, `rgba(124,224,255,0)`);
          dg.addColorStop(1, `rgba(124,224,255,${0.4 * pulse})`);
          ctx.fillStyle = dg;
          ctx.fillRect(sx - 14 * scale, sy - 50 * scale, 28 * scale, 50 * scale + THs);
          ctx.restore();
        }
      }
    }
    // пропси кімнати (ящики)
    const objs = [];
    for (const pr of I.props) objs.push({ z: pr.x + pr.y, kind: 'prop', o: pr });
    objs.push({ z: I.keeper.x + I.keeper.y, kind: 'keeper', o: I.keeper });
    for (const g of I.guests) objs.push({ z: g.x + g.y, kind: 'guest', o: g });
    objs.push({ z: this.player.x + this.player.y, kind: 'p', o: this.player });
    objs.sort((a, c) => a.z - c.z);
    for (const it of objs) {
      if (it.kind === 'prop') {
        const { sx, sy } = this.tileScreen(it.o.x, it.o.y, ox, oy, scale);
        const spr = tinted('crate', this.planet);
        if (spr) {
          const w = spr.width * SPR * scale, hh = spr.height * SPR * scale;
          ctx.drawImage(spr, sx - w / 2, sy - hh + TH * scale * 0.5, w, hh);
        }
      } else if (it.kind === 'keeper') {
        const { sx, sy } = this.tileScreen(it.o.x, it.o.y, ox, oy, scale);
        const FR = npcFrames();
        const frames = FR[it.o.role] || FR.trader;
        this.drawLegendHuman(ctx, sx, sy, frames, 'F', Math.floor(this.t * 2) % 2, scale, it.o.name, false);
      } else if (it.kind === 'guest') {
        const { sx, sy } = this.tileScreen(it.o.x, it.o.y, ox, oy, scale);
        const ph = Math.floor(it.o.walkT) % 4;
        const frame = tintedNpcFrame(it.o.char, it.o.dir || 'F', ph, null);
        if (frame) {
          const D = 34 * scale;
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.ellipse(sx, sy + 2 * scale, 8 * scale, 4 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(frame, sx - D / 2, sy - D + 6 * scale, D, D);
        }
        this.label(ctx, it.o.name, sx, sy - 40 * scale, scale);
      } else {
        this.drawPlayer(ctx, it.o, ox, oy, scale);
      }
    }
    // напис над дверима
    const doorScr = this.tileScreen(I.doorX + 0.5, 0.5, ox, oy, scale);
    this.label(ctx, 'ВИХІД [E]', doorScr.sx, doorScr.sy - 58 * scale, scale);
    // віньєтка
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  tileScreen(x, y, ox, oy, scale) {
    return {
      sx: ox + (x - y) * (TW / 2) * scale,
      sy: oy + (x + y) * (TH / 2) * scale,
    };
  }

  drawTile(ctx, x, y, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(x, y, ox, oy, scale);
    const t = this.tiles[y * MAP + x];
    const sh = this.shade[y * MAP + x];
    const b = this.planet.biome;
    const tw = TW * scale, th = TH * scale;

    if (t === 1) {
      const h = 16 + sh * 14;
      const top = b.rock;
      let g = ctx.createLinearGradient(sx, sy, sx, sy + th / 2 + h);
      g.addColorStop(0, this.hexA(top, 1));
      g.addColorStop(1, this.hexA(top, 0.45));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx, sy + th / 2 - h);
      ctx.lineTo(sx - tw / 2, sy + th - h);
      ctx.lineTo(sx - tw / 2, sy + th);
      ctx.lineTo(sx, sy + th / 2 + th / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = this.hexA(top, 0.7);
      ctx.beginPath();
      ctx.moveTo(sx, sy + th / 2 - h);
      ctx.lineTo(sx + tw / 2, sy + th - h);
      ctx.lineTo(sx + tw / 2, sy + th);
      ctx.lineTo(sx, sy + th / 2 + th / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = lighten(top, 0.72);
      ctx.beginPath();
      ctx.ellipse(sx, sy + th / 2 - h, tw / 2, th / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    let color;
    if (t === 2) color = b.hazard;
    else if (t === 3) color = '#2e3644';                  // асфальт
    else if (t === 4) color = lighten(b.groundA, 0.55);   // тротуар
    else color = sh < 0.4 ? b.groundA : sh < 0.78 ? lighten(b.groundA, 0.82) : b.groundB;

    if (t === 2) {
      const pulse = 0.75 + Math.sin(this.t * 2.4 + sh * 7) * 0.25;
      ctx.globalAlpha = pulse;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + tw / 2, sy + th / 2);
    ctx.lineTo(sx, sy + th);
    ctx.lineTo(sx - tw / 2, sy + th / 2);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // розмітка дороги
    if (t === 3) {
      const rd = this.roadDir[y * MAP + x];
      ctx.fillStyle = 'rgba(240,225,140,0.55)';
      if (rd & 1) ctx.fillRect(sx - 6 * scale, sy + th / 2 - 0.9 * scale, 12 * scale, 1.8 * scale);
      if (rd & 2) ctx.fillRect(sx - 0.9 * scale, sy + th / 2 - 6 * scale, 1.8 * scale, 12 * scale);
    }
    if (t !== 2 && t !== 3 && sh > 0.9) {
      ctx.fillStyle = b.decor;
      ctx.fillRect(sx - 2 * scale, sy + th * 0.42, 4 * scale, 4 * scale);
    }
  }

  drawHouse(ctx, h, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(h.ax ?? h.x, h.ay ?? h.y, ox, oy, scale);
    const spr = tinted(h.name, this.planet);
    if (!spr) return;
    // ширина спрайта = футпринт (з невеликим повітрям): будинки одного
    // калібру стоять рівно, висота залежить лише від пропорцій спрайта
    const fitW = (h.fw || 2) * TW * scale * 0.92;
    const s = fitW / (spr.width * SPR);
    const w = spr.width * SPR * scale * s;
    const hh = spr.height * SPR * scale * s;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + TH * scale * 0.45, w * 0.36, TH * scale * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(spr, sx - w / 2, sy - hh + TH * scale * 0.55, w, hh);
  }

  drawProp(ctx, pr, ox, oy, scale, k) {
    const { sx, sy } = this.tileScreen(pr.x, pr.y, ox, oy, scale);
    const spr = tinted(pr.name, this.planet);
    if (!spr) return;
    const w = spr.width * SPR * scale * pr.s * k;
    const hh = spr.height * SPR * scale * pr.s * k;
    ctx.drawImage(spr, sx - w / 2, sy - hh + TH * scale * 0.5, w, hh);
  }

  drawTurret(ctx, t, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(t.x, t.y, ox, oy, scale);
    const spr = turretSprite(t.model, this.planet);
    const S = 52 * scale;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 3 * scale, S * 0.3, TH * scale * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!t.broken) {
      // миготливий маркер активної турелі
      const pulse = 0.5 + Math.sin(this.t * 3 + t.x) * 0.3;
      ctx.strokeStyle = `rgba(124,224,255,${pulse * 0.6})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 3 * scale, S * 0.42, TH * scale * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (spr) {
      ctx.drawImage(spr, sx - S / 2, sy - S + 6 * scale, S, S);
    } else {
      ctx.fillStyle = t.broken ? '#666' : '#3a465e';
      ctx.fillRect(sx - 6 * scale, sy - 16 * scale, 12 * scale, 16 * scale);
    }
    if (t.broken) {
      ctx.fillStyle = 'rgba(255,90,78,0.9)';
      ctx.font = `700 ${11 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('ЗАЛАМОВАНА', sx, sy - S - 4 * scale);
    }
  }

  drawCar(ctx, c, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(c.x, c.y, ox, oy, scale);
    // напрямок на екрані: ізо-проєкція вектора (dx,dy)
    const vx = (c.dx - c.dy), vy = (c.dx + c.dy) * 0.5;
    const ang = Math.atan2(vy, vx);
    const L = 34 * scale, Wd = 16 * scale;   // v3: авто більші
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    // тінь
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 2.8 * scale, L * 0.55, Wd * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    // корпус
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.roundRect(-L / 2, -Wd / 2, L, Wd, 4.2 * scale);
    ctx.fill();
    // дах/скло
    ctx.fillStyle = 'rgba(20,30,48,0.85)';
    ctx.beginPath();
    ctx.roundRect(-L * 0.16, -Wd / 2 + 2 * scale, L * 0.44, Wd - 4 * scale, 2.6 * scale);
    ctx.fill();
    // світлова смуга
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(-L / 2 + 3 * scale, -Wd / 2 + 1.4 * scale, L - 6 * scale, 1.6 * scale);
    // фари
    ctx.fillStyle = c.parked ? '#8e8a78' : '#fff2c0';
    ctx.fillRect(L / 2 - 2.2 * scale, -Wd / 2 + 1.6 * scale, 2.2 * scale, 2.4 * scale);
    ctx.fillRect(L / 2 - 2.2 * scale, Wd / 2 - 4 * scale, 2.2 * scale, 2.4 * scale);
    ctx.restore();
  }

  drawBuilding(ctx, bd, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(bd.x, bd.y, ox, oy, scale);
    const tw = TW * scale, th = TH * scale;
    const isPad = bd.kind === 'pad';

    // ---------- ІНСТИТУЦІЯ (заходимо всередину) ----------
    if (bd.kind === 'institution') {
      const cat = INST_SPRITE[bd.instId] || 'shop1';
      const n = BLD_POOLS[cat] || 1;
      const spr = tinted('bld_' + cat + '_' + (bd.v ?? 0) % n, this.planet);
      const { sx: isx, sy: isy } = this.tileScreen(bd.x + 0.5, bd.y + 0.5, ox, oy, scale);
      if (spr) {
        // ширина = 2 тайли футпринта (трохи ширше — орієнтир міста)
        const fitW = 2 * TW * scale * 1.06;
        const s = fitW / (spr.width * SPR);
        const w = spr.width * SPR * scale * s;
        const hh = spr.height * SPR * scale * s;
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(isx, isy + TH * scale * 0.5, w * 0.34, TH * scale * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(spr, isx - w / 2, isy - hh + TH * scale * 0.6, w, hh);
      }
      // двері, що світяться — запрошення зайти
      const pulse = 0.6 + Math.sin(this.t * 2.6 + bd.x) * 0.4;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = this.hexA(bd.accent || '#7ce0ff', 0.55 * pulse);
      ctx.beginPath();
      ctx.ellipse(isx + 6 * scale, isy + 8 * scale, 9 * scale, 12 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // табличка з назвою
      const label = bd.label || 'ІНСТИТУЦІЯ';
      ctx.font = `700 ${10 * scale}px "Segoe UI", sans-serif`;
      const tw2 = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(8,14,26,0.72)';
      ctx.beginPath();
      ctx.roundRect(isx - tw2 / 2 - 7 * scale, isy - 78 * scale, tw2 + 14 * scale, 17 * scale, 4 * scale);
      ctx.fill();
      ctx.strokeStyle = this.hexA(bd.accent || '#7ce0ff', 0.85);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = this.hexA(bd.accent || '#7ce0ff', 0.95);
      ctx.textAlign = 'center';
      ctx.fillText(label, isx, isy - 66 * scale);
      return;
    }

    if (isPad) {
      ctx.save();
      ctx.translate(sx, sy + th / 2);
      ctx.fillStyle = '#14243e';
      ctx.beginPath();
      ctx.ellipse(0, 0, tw * 0.9, th * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(63,214,238,${0.5 + Math.sin(this.t * 2.2) * 0.3})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, tw * 0.65, th * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(124,224,255,0.85)';
      ctx.font = `700 ${14 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('H', 0, 6 * scale);
      ctx.restore();
      this.label(ctx, 'КОСМОДРОМ', sx, sy - 26 * scale, scale);
      return;
    }

    if (bd.kind === 'terminal' || bd.kind === 'parts') {
      const Hh = 34 * scale;
      const accent = bd.kind === 'parts' ? '#ffc27c' : '#3fd6ee';
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + th / 2, tw * 0.3, th * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bd.kind === 'parts' ? '#5e4a2e' : '#1e4e5e';
      ctx.beginPath();
      ctx.roundRect(sx - 8 * scale, sy - Hh, 16 * scale, Hh + th * 0.4, 3 * scale);
      ctx.fill();
      const pulse = 0.6 + Math.sin(this.t * 3) * 0.3;
      ctx.fillStyle = this.hexA(accent, pulse);
      ctx.beginPath();
      ctx.roundRect(sx - 5 * scale, sy - Hh + 4 * scale, 10 * scale, 12 * scale, 2 * scale);
      ctx.fill();
      this.label(ctx, bd.label, sx, sy - Hh - 10 * scale, scale);
      return;
    }

    if (bd.kind === 'shipyard') {
      // ангар шип'ярда: великий, з голографічним кораблем над дахом
      const spr = tinted('bld_ind_hangar_0', this.planet) || tinted('bld_hangar_0', this.planet);
      if (spr) {
        const w = spr.width * SPR * scale * 1.5;
        const hh = spr.height * SPR * scale * 1.5;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + TH * scale * 0.5, w * 0.34, TH * scale * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(spr, sx - w / 2, sy - hh + TH * scale * 0.6, w, hh);
      }
      const pulse = 0.5 + Math.sin(this.t * 2.4) * 0.3;
      ctx.strokeStyle = `rgba(255,215,110,${pulse})`;
      ctx.lineWidth = 2.4 * scale;
      ctx.beginPath();
      ctx.ellipse(sx, sy - 44 * scale, 16 * scale, 7 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      this.label(ctx, bd.label, sx, sy - 62 * scale, scale);
      return;
    }

    // маяк/врата: золоте кільце з променем
    const R = 20 * scale;
    const pulse = 0.55 + Math.sin(this.t * 2.2) * 0.3;
    ctx.save();
    ctx.translate(sx, sy - 14 * scale);
    ctx.strokeStyle = `rgba(255,215,110,${pulse})`;
    ctx.lineWidth = 3.4 * scale;
    ctx.beginPath();
    ctx.ellipse(0, 0, R, R * 1.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,215,110,${pulse * 0.5})`;
    ctx.lineWidth = 1.4 * scale;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 0.62, R * 0.95, 0, 0, Math.PI * 2);
    ctx.stroke();
    const beam = ctx.createLinearGradient(0, -90 * scale, 0, 0);
    beam.addColorStop(0, 'rgba(255,215,110,0)');
    beam.addColorStop(1, `rgba(255,215,110,${0.35 + pulse * 0.25})`);
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-4 * scale, 0);
    ctx.lineTo(4 * scale, 0);
    ctx.lineTo(9 * scale, -90 * scale);
    ctx.lineTo(-9 * scale, -90 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    this.label(ctx, bd.label, sx, sy - 104 * scale, scale);
  }

  label(ctx, text, sx, sy, scale) {
    ctx.fillStyle = 'rgba(216,230,247,0.9)';
    ctx.font = `600 ${10 * scale}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(text, sx, sy);
  }

  drawNpc(ctx, n, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(n.x, n.y, ox, oy, scale);
    if (n.kind === 'walker') {
      // кадри ходьби Quaternius
      const ph = Math.floor(n.walkT) % 4;
      const frame = tintedNpcFrame(n.char, n.dir || 'F', ph, n.tint);
      if (!frame) return;
      const D = 34 * scale;
      ctx.imageSmoothingEnabled = true;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2 * scale, 8 * scale, 4 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(frame, sx - D / 2, sy - D + 6 * scale, D, D);
      return;
    }
    // рольові NPC: чоловічок legend (chief/quest) або Quaternius (nasa/passenger)
    if (n.kind === 'nasa' || n.kind === 'passenger') {
      const ph = Math.floor(this.t * 1.6 + n.x) % 4;
      const frame = tintedNpcFrame(n.char || 'Suit_Male', 'F', ph, n.tint || null);
      if (frame) {
        const D = 38 * scale;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 3 * scale, 9 * scale, 4.4 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(frame, sx - D / 2, sy - D + 7 * scale, D, D);
      }
    } else {
      const FR = npcFrames();
      const role = n.kind === 'chief' ? 'guard' : n.kind === 'quest' ? 'medic' : 'trader';
      const frames = FR[role] || FR.trader;
      const ph = Math.floor(this.t * 2 + n.x) % 2;
      this.drawLegendHuman(ctx, sx, sy, frames, 'F', ph, scale, null, false);
    }
    // ім'я/маркер
    if (n.kind === 'passenger') {
      ctx.fillStyle = '#ffd76e';
      ctx.font = `700 ${13 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('!', sx, sy - 44 * scale);
    }
    if (n.kind === 'nasa') {
      this.label(ctx, 'НАСА', sx, sy - 42 * scale, scale);
    }
    if (n.name && (n.kind === 'chief' || n.kind === 'quest' || n.kind === 'citizen')) {
      this.label(ctx, n.name, sx, sy - 40 * scale, scale);
    }
  }

  drawPlayer(ctx, pl, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(pl.x, pl.y, ox, oy, scale);
    const FR = heroFrames();
    const firing = this.fireCd > 0.32;
    const idx = firing ? 5 : (Math.floor(this.walkPhase) % 4);
    this.drawLegendHuman(ctx, sx, sy, FR, this.heroDir, idx, scale, null, true);
  }

  /* Чоловічок «Легенда з Київа»: 16-бітовий герой legend */
  drawLegendHuman(ctx, sx, sy, frames, dir, ph, scale, name, isPlayer = false) {
    const arr = Array.isArray(frames) ? frames : (frames[dir] || frames.F);
    const c = arr[Math.max(0, Math.min(arr.length - 1, ph))];
    const D = TW * scale * (64 / 30);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 3 * scale, TW * scale * 0.2, TH * scale * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, sx - D / 2, sy - (58 / 64) * D, D, D);
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(63,214,238,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 3 * scale, TW * scale * 0.3, TH * scale * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (name) {
      this.label(ctx, name, sx, sy - (58 / 64) * D - 8 * scale, scale);
    }
  }

  drawNode(ctx, nd, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(nd.x, nd.y, ox, oy, scale);
    const c = nd.good === 'crystal' ? '#6ef2ff' : '#c9b98c';
    const glow = 0.6 + Math.sin(this.t * 3 + nd.x * 2) * 0.3;
    for (let i = 0; i < 3; i++) {
      const dx = (i - 1) * 7 * scale;
      const hh = (12 + (i === 1 ? 8 : 0)) * scale;
      ctx.fillStyle = c;
      ctx.globalAlpha = glow;
      ctx.beginPath();
      ctx.moveTo(sx + dx, sy - hh);
      ctx.lineTo(sx + dx + 4.5 * scale, sy);
      ctx.lineTo(sx + dx, sy + 3 * scale);
      ctx.lineTo(sx + dx - 4.5 * scale, sy);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  drawEnemy(ctx, e, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(e.x, e.y, ox, oy, scale);
    const bob = Math.sin(this.t * 4 + e.bob) * 3 * scale;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 5 * scale, 8 * scale, 4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    const cy = sy - 16 * scale + bob;
    ctx.fillStyle = e.flash > 0 ? '#ff8a7a' : '#3a2434';
    ctx.beginPath();
    ctx.moveTo(sx, cy - 9 * scale);
    ctx.lineTo(sx + 8 * scale, cy);
    ctx.lineTo(sx, cy + 9 * scale);
    ctx.lineTo(sx - 8 * scale, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,78,0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(sx, cy, 10 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath();
    ctx.arc(sx, cy, 3.2 * scale, 0, Math.PI * 2);
    ctx.fill();
    const w = 22 * scale;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(sx - w / 2, cy - 15 * scale, w, 3 * scale);
    ctx.fillStyle = '#ff5a4e';
    ctx.fillRect(sx - w / 2, cy - 15 * scale, w * (e.hp / e.hpMax), 3 * scale);
  }
}

// npcFrames (legend-палітри) — лінива ініціалізація
let NPC_FR = null;
function npcFrames() { if (!NPC_FR) NPC_FR = buildNpcFrames(); return NPC_FR; }
