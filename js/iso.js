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
         interactMain, chiefDialog, sideDialog, suitMax, save, gain,
         cityQuestsOf, ensureCityQuest, acceptCityQuest, completeCityQuest,
         acceptPassenger, passengerActive, nasaDialog, questProgress } from './systems.js';
import { prompt, toast, TouchState, panelOpen, dialogOpen, openPanel } from './ui.js';
import { BLD_POOLS, PROPS } from './iso-assets.js';
import { neoSheetsFor, NEO_PURPOSE, NEO_COUNT, NEO_QUEST_NAMES, NEO_LANDMARKS } from './iso-neo.js';
import { buildHeroFrames, buildNpcFrames } from './legend-hero.js';
import { preloadNpcSprites, tintedNpcFrame, npcFramesFor, Q_CHARS } from './iso-npcs.js';
import { carSprite, pickCarModel } from './iso-cars.js';
import { CityAtmos, CITY_WEATHERS } from './city-atmos.js';
import { shipGLTF } from './shipfiles.js';
import { INSTITUTIONS, pickInstitutions, buildInteriorRoom, instAction, ROOM_W, ROOM_H } from './interiors.js';

const TW = 64, TH = 32;
const SPR = 1.5;               // базовий масштаб спрайтів (тайл 64px, сет Kenney — 32px)
// v14 МЕГАМІСТО ×2: 220 → 320 тайлів — територія міста знову вдвічі більша
// (≈2.1× площі v13). Запікання землі тримаємо ≈25 Мпс (GR 0.32), щоб
// телефони й headless-рендери не перевищували лімітів відеопам'яті.
const MAP = 320;
const BAKE = 0.32;             // масштаб запікання землі (≈25 Мпс — безпечно для телефонів)

// ---------- мета спрайтів Quaternius (для ЗРОСТУ 1:1 з героєм) ----------
// v12: СПРАВЖНІЙ 1:1. Видима висота героя (тіло в спрайті 64×64):
// волосся y=29 … черевики y=58 = 30px тіла + 1px контур = 31px;
// герой малюється в коробці D = TW*scale*(64/30), тож його ВИДИМА висота
// = 31/64 × D = TW*scale*(31/30) ≈ 66px @scale1 (2.07 TH).
// Тепер NPC тягнеться саме до цієї видимої висоти (до v12 NPC мав
// TW*(58/30) ≈ 124px — у ~1.9 раза ВИЩИЙ за героя, зауваження гравця).
// Кадри NPC 96×96 з паддінгом — міряємо альфа-контент кадру (мету)
// і тягнемо кадр так, щоб видима висота дорівнювала зросту героя.
const QMETA = {};
function quatMetaFor(char) {
  if (QMETA[char] !== undefined) return QMETA[char];
  const fr = npcFramesFor(char);
  const im = fr && fr.F && fr.F[0];
  // v12: поки спрайт не завантажено — НЕ кешуємо (раніше null кешувався
  // назавжди, і NPC назавжди малювались у паддінг-фолбеку ×1.5 = гіганти)
  if (!im || !im.width) return undefined;
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let y0 = c.height, y1 = -1;
  for (let yy = 0; yy < c.height && y1 < 0; yy++) {
    for (let xx = 0; xx < c.width; xx++) {
      if (d[(yy * c.width + xx) * 4 + 3] > 24) { y0 = yy; y1 = c.height; break; }
    }
  }
  for (let yy = c.height - 1; yy > y0 && y1 < 0; yy--) {
    for (let xx = 0; xx < c.width; xx++) {
      if (d[(yy * c.width + xx) * 4 + 3] > 24) { y1 = yy; break; }
    }
  }
  if (y1 <= y0) return (QMETA[char] = null);
  return (QMETA[char] = { w: c.width, top: y0, feet: y1 + 1, h: y1 - y0 + 1 });
}

// масштаб будівель v3 — великі, але з повітрям (спрайти ×1.4-1.8)
const CAT_SCALE = {
  core: 1.85, residential: 1.52, downtown: 1.78, industrial: 1.62, market: 1.66,
  civic: 1.84, oldtown: 1.58, suburb: 1.42, farm: 1.4,
};
// ВИСОТНИЙ КАП спрайтів (у висотах тайла TH): v11 — ВСІ БУДІВЛІ БІЛЬШІ
// (герой повернений до оригінальних ~3.9 TH, тому місто над ним:
// панельки 8-11 TH, вежі центру до 20 TH, цивік до 18 TH)
const HOUSE_MAX_H = {
  core: 23,        // v14 ЦЕНТР = варіант 2: вежі 14-23 TH над широкими бульварами
  residential: 11, downtown: 15, industrial: 13, market: 11.5,
  civic: 18, oldtown: 12.5, suburb: 8, farm: 7,
};
// v11: ПІДЛОГА ВИСОТИ — кожна споруда ВИЩА за героя (3.9 TH): мінімум 4.2 TH
// за фактичним контентом спрайта. Широкі приземкуваті спрайти дозволяється
// розливати в ширину не більше ніж ×1.22 футпринту (не наїжджати на дороги),
// тому CAT_WIDE_DACHA ставляться тільки на футпринт ≥4 тайлів
const HOUSE_FLOOR_TH = 4.2;
const HOUSE_SPILL = 1.22;
// v13: ПРОЗОРІСТЬ БУДІВЕЛЬ, ЗА ЯКИМИ ХОВАЄТЬСЯ ГЕРОЙ. Будівля, що перекриває
// героя на екрані (малюється ПІСЛЯ нього по глибині Z), малюється напівпрозорою
// — героя видно крізь неї. Тінь під будівлею лишається непрозорою (вона на землі).
const HOUSE_FADE = 0.55;
// футпринти будівель у тайлах [w,h] — щоб не стояли «будинки на будинках»
const CAT_FOOT = {
  core: [3, 3], residential: [2, 2], downtown: [2, 2], industrial: [2, 3],
  market: [2, 2], civic: [2, 2], oldtown: [2, 2], suburb: [2, 2], farm: [1, 2],
};
// категорії з одним тайлом (дрібні крамнички/дачі)
// v10: dacha2/dacha3 — ШИРОКІ спрайти (122px контенту) — у футпринті 1×1
// «здавлюються» нижче зросту героя, тому тримаються лише футпринтами ≥2
const CAT_SMALL = ['dacha1', 'dacha2', 'dacha3', 'cottage2_b', 'attic', 'shop1', 'shop2'];
const CAT_SMALL_NARROW = ['dacha1', 'cottage2_b', 'attic', 'shop1', 'shop2'];
const CAT_WIDE_DACHA = ['dacha2', 'dacha3'];
const LAMP_PROPS = ['lamp', 'lamp_b', 'light_d', 'park_lamp'];
// дворові/паркові пропси (є в усіх світах): дерева, кущі, лавки — щоб
// зелені двори не лишалися порожніми на планетах без рослинності
const YARD_PROPS = ['tree_o', 'tree_o2', 'tree_park', 'tree_lime', 'tree_chestnut', 'tree_willow', 'bush', 'flowerbed', 'bench_r', 'park_lamp'];
// спрайт-корпус інституції (з сетів Kenney)
const INST_SPRITE = {
  // v9: замість плоских гаража/депо — об'ємні споруди
  // v10: майстерня — об'ємний сталевий корпус (factory/factory2 вилучені —
  // плоскі фабрики зі скрінів користувача більше не використовуються)
  tavern: 'shop1', clinic: 'clinic', workshop: 'solom_stal', navschool: 'admin3',
  cityhall: 'admin4', depot: 'rinok', museum: 'hist2', hotel: 'moderna', nasaoffice: 'admin3',
};

// райони міста → категории будівель
// v14: КОНЦЕНТРИЧНЕ МІСТО з трьох обраних варіантів прев’ю:
//   ЦЕНТР (r<26)  = варіант 2 «Даунтаун» — вежі, широкі бульвари, пласи;
//   СЕРЕДИНА      = варіант 1 «Класична сітка» — панельні квартали 8-12 TH;
//   ОКОЛИЦІ       = варіант 6 «Садове передмістя» — дачі, вілли, парки.
const DISTRICT_POOLS = {
  core: ['tower16', 'obol_tower', 'glass', 'moderna', 'admin4', 'admin3', 'office_c', 'kpi_block', 'holos_tower'],
  residential: ['khrus', 'panel9', 'panel14', 'panel15', 'khrus3', 'left_panel', 'solom_stal', 'dacha1', 'dacha2', 'dacha3', 'cottage2_b', 'attic'],
  downtown: ['tower16', 'obol_tower', 'glass', 'moderna', 'admin4', 'admin3', 'office_c', 'kpi_block'],
  // v9: плоскі споруди (гаражі-плити, ангари, депо, склади, бетонні зали)
  // з пулів ВИЛУЧЕНІ — місто тільки з об\'ємних кенні-будівель
  // v10: промзона — об'ємні цегляні/сталеві корпуси (плоскі фабрики
  // factory/factory2 зі скрінів «CMOC» ВИЛУЧЕНІ з усіх світів)
  industrial: ['solom_stal', 'zhek', 'stalin', 'kpi_block'],
  // v10: gum_b (будівля з куполом зі скріна) вилучена з ринкового району
  market: ['shop1', 'shop2', 'market', 'mall', 'rinok', 'magazin'],
  civic: ['admin3', 'admin4', 'school', 'clinic', 'gym', 'kdg', 'hist4', 'holos_tower'],
  oldtown: ['hist2', 'hist3', 'hist2b', 'old_manor', 'khres_grand', 'podil_merch', 'pech_villa', 'stalin', 'villa_r'],
  suburb: ['dacha1', 'dacha2', 'dacha3', 'cottage2_b', 'attic', 'pech_villa', 'villa_r', 'old_manor', 'stalin', 'solom_stal'],
  farm: ['dacha1', 'dacha2', 'dacha3', 'cottage2_b', 'attic', 'pech_villa', 'villa_r'],
};
// правосторонній рух: зміщення від центру тайла до правого краю смуги
const laneOffset = (dx, dy) => [
  dx === 0 ? (dy > 0 ? 0.24 : -0.24) : 0,
  dy === 0 ? (dx > 0 ? 0.24 : -0.24) : 0,
];

// висота альфа-контенту спрайта (px) — кеш на ім'я (v10: для підлоги висоти)
const CONTENT_H = {};
function contentH(spr, name) {
  if (CONTENT_H[name] !== undefined) return CONTENT_H[name];
  try {
    const c = document.createElement('canvas');
    c.width = spr.width; c.height = spr.height;
    const x = c.getContext('2d');
    x.drawImage(spr, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let y0 = c.height, y1 = -1;
    for (let yy = 0; yy < c.height && y1 < 0; yy++) {
      for (let xx = 0; xx < c.width; xx++) if (d[(yy * c.width + xx) * 4 + 3] > 24) { y0 = yy; y1 = c.height; break; }
    }
    for (let yy = c.height - 1; yy > y0 && y1 < 0; yy--) {
      for (let xx = 0; xx < c.width; xx++) if (d[(yy * c.width + xx) * 4 + 3] > 24) { y1 = yy; break; }
    }
    CONTENT_H[name] = y1 > y0 ? (y1 - y0 + 1) : spr.height;
  } catch (e) { CONTENT_H[name] = spr.height; }
  return CONTENT_H[name];
}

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
  const need = ['mtn_rock', 'mtn_rock2', 'mtn_rock3', ...YARD_PROPS];
  for (const cat of planet.set) {
    const n = BLD_POOLS[cat] || 0;
    for (let i = 0; i < n; i++) need.push('bld_' + cat + '_' + i);
  }
  for (const p of planet.props) if (PROPS.includes(p)) need.push(p);
  for (const name of need) loadImage(name);
  // нео-асети: 3 набори за біомом планети × 12 будівель
  for (const s of neoSheetsFor(planet.type)) {
    for (let i = 0; i < NEO_COUNT; i++) loadImageIn('neo_' + s + '_' + i, 'neo');
  }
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
function neoImage(name) {
  // КІБЕРПАНКОВІ АСЕТИ v7 — БЕЗ тінтування планети: кольори рівно як на превью
  return loadImageIn(name, 'neo');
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
    this.groundChunks = null;    // запечена земля кусками ≤2048px (ліміт текстури GPU)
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
    const rnd = mulberry(hashStr(planetId) ^ 0x7C3A9E1D);   // v14: нова сіль — ВСІ світи перегенеровано у нових розмірах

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

    // ---------- АРХІТЕКТУРА ПЛАНУВАННЯ v14 — КЛАСИЧНА СІТКА + ЗОНОВІ БУЛЬВАРИ ----------
    // Комбінація варіантів 1+2+6 з прев’ю: рівна ортогональна сітка вулиць
    // крок 13-16 тайлів = КВАРТАЛ. Ширина вулиці залежить від зони:
    //   центр (варіант 2) — бульвари 4 тайли; середина (варіант 1) —
    //   проспекти 3, вулиці 2; передмістя (варіант 6) — вулиці 2.
    this.archetype = 'quarters';
    this.step = [13, 14, 16][Math.floor(rnd() * 3)];
    this.avEvery = 2 + Math.floor(rnd() * 2);      // кожен 2-й/3-й ряд — проспект
    this.avAxis = rnd() < 0.5 ? 'x' : 'y';        // проспекти тримають одну вісь
    const CORE_R = 34;                            // радіус ядра-даунтауна (варіант 2)
    const MID_R = 70;                             // радіус кільця класичної сітки (варіант 1)
    const roadTiles = [];
    const layRoad = (x, y) => {
      if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return;
      const i = y * MAP + x;
      if (tiles[i] === 1) tiles[i] = 0;
      tiles[i] = 3;
      roadTiles.push({ x, y });
    };
    // лінії сітки: головна алея завжди проходить крізь центр (cx-1..cx+1)
    const lineStart = (c) => {
      let g = c - 1;
      while (g - this.step >= 8) g -= this.step;
      return Math.max(8, g);
    };
    const mkLines = (center, axis) => {
      const g0 = lineStart(center);
      const arr = [];
      for (let g = g0; g <= MAP - 10; g += this.step) {
        const idx = Math.round((g - g0) / this.step);
        const d = Math.abs(g + 1 - center);       // відстань лінії від центру міста
        const main = d <= 2;
        const av = !main && (idx % this.avEvery === 0) === (this.avAxis === axis);
        // v14: ширина за зоною — бульвари 4 у ядрі, проспекти 3 в середині,
        // звичайні вулиці 2 по передмістю
        let w;
        if (main || d < CORE_R) w = 4;
        else if (d < MID_R) w = av ? 3 : 2;
        else w = 2;
        arr.push({ p: g, w });
      }
      return arr;
    };
    const linesX = mkLines(cx, 'x');
    const linesY = mkLines(cy, 'y');
    for (const L of linesX) for (let y = 6; y < MAP - 6; y++) for (let k = 0; k < L.w; k++) layRoad(L.p + k, y);
    for (const L of linesY) for (let x = 6; x < MAP - 6; x++) for (let k = 0; k < L.w; k++) layRoad(x, L.p + k);
    // КВАРТАЛИ — прямокутники між сусідніми лініями вулиць
    const blocks = [];
    for (let i = 0; i < linesX.length - 1; i++) {
      for (let j = 0; j < linesY.length - 1; j++) {
        const x0 = linesX[i].p + linesX[i].w, x1 = linesX[i + 1].p - 1;
        const y0 = linesY[j].p + linesY[j].w, y1 = linesY[j + 1].p - 1;
        if (x1 - x0 + 1 >= 8 && y1 - y0 + 1 >= 8) blocks.push({ x0, y0, x1, y1 });
      }
    }
    this.blocks = blocks;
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

    // ---------- КОСМОДРОМ — ОКРЕМИЙ РАЙОН МІСТА (v6) ----------
    // цілий квартал на південь від центру: бетонний апрон, пад, термінал,
    // шип'ярд і крамниця запчастин. Житлові квартали не приступають.
    const pickZone = (dxz, dyz) => {
      let best = null, bd2 = Infinity;
      for (const b of blocks) {
        const bxc = (b.x0 + b.x1) / 2, byc = (b.y0 + b.y1) / 2;
        if (Math.hypot(bxc - cx, byc - cy) > 46) continue;
        const area = (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1);
        if (area < 88) continue;
        const d = Math.hypot(bxc - (cx + dxz * 20), byc - (cy + dyz * 20));
        if (d < bd2) { bd2 = d; best = b; }
      }
      return best;
    };
    const padBlock = pickZone(0.2, 1) || pickZone(1, 0) || blocks[Math.floor(blocks.length / 2)] || null;
    const plazaBlock = pickZone(-0.2, -1) || pickZone(-1, 0) || blocks[0] || null;
    if (padBlock) padBlock.zone = 'cosmo';
    if (plazaBlock && plazaBlock !== padBlock) plazaBlock.zone = 'plaza';
    const zonePave = (b) => {
      for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) {
        const i = y * MAP + x;
        if (tiles[i] === 3) continue;
        tiles[i] = 4;                       // бетон апрону / площі
      }
    };
    const blockC = (b) => [Math.floor((b.x0 + b.x1) / 2), Math.floor((b.y0 + b.y1) / 2)];
    const clampTo = (b, x, y) => [
      Math.max(b.x0, Math.min(b.x1 - 1, x)),
      Math.max(b.y0, Math.min(b.y1 - 1, y)),
    ];

    let px = cx, py = cy;
    if (padBlock) {
      zonePave(padBlock);
      const [bcx2, bcy2] = blockC(padBlock);
      px = bcx2; py = bcy2;
      used.add(px + ':' + py);
      this.buildings.push({ kind: 'pad', x: px, y: py, label: 'КОСМОДРОМ' });
      const [tx, ty] = clampTo(padBlock, px + 3, py - 3);
      used.add(tx + ':' + ty); used.add((tx + 1) + ':' + ty);
      this.buildings.push({ kind: 'terminal', x: tx, y: ty, label: 'ТОРГОВИЙ ТЕРМІНАЛ' });
      const [sx2, sy2] = clampTo(padBlock, px - 4, py - 2);
      used.add(sx2 + ':' + sy2); used.add((sx2 + 1) + ':' + sy2);
      this.buildings.push({ kind: 'shipyard', x: sx2, y: sy2, label: "ШИП'ЯРД · КОРАБЛІ" });
      const [qx, qy] = clampTo(padBlock, px + 2, py + 4);
      used.add(qx + ':' + qy); used.add((qx + 1) + ':' + qy);
      this.buildings.push({ kind: 'parts', x: qx, y: qy, label: 'КРАМНИЦЯ ЗАПЧАСТИН' });
    } else {
      // запасний план — космодром у центрі, як раніше
      clearArea(cx, cy, 4);
      used.add(cx + ':' + cy);
      this.buildings.push({ kind: 'pad', x: cx, y: cy, label: 'КОСМОДРОМ' });
      this.buildings.push({ kind: 'terminal', x: cx + 3, y: cy - 3, label: 'ТОРГОВИЙ ТЕРМІНАЛ' });
      used.add((cx + 3) + ':' + (cy - 3));
      this.buildings.push({ kind: 'shipyard', x: cx - 4, y: cy - 2, label: "ШИП'ЯРД · КОРАБЛІ" });
      used.add((cx - 4) + ':' + (cy - 2));
      this.buildings.push({ kind: 'parts', x: cx + 2, y: cy + 4, label: 'КРАМНИЦЯ ЗАПЧАСТИН' });
      used.add((cx + 2) + ':' + (cy + 4));
    }
    this.padPos = { x: px, y: py };

    // ---------- ВИЗНАЧНІ МІСЦЯ — ОКРЕМА ПЛОЩА (v6) ----------
    // маяк/штаб + інституції навколо бетонної площі на протилежному
    // від космодрому боці центру — окремий суспільний район
    let plazaC = null;
    let bx = 0, by = 0;
    if (plazaBlock) {
      zonePave(plazaBlock);
      const [bcx2, bcy2] = blockC(plazaBlock);
      bx = bcx2; by = bcy2;
      plazaC = { x: bx, y: by };
      used.add(bx + ':' + by);
      this.buildings.push({ kind: 'beacon', x: bx, y: by, label: p.beacon || 'ШТАБ-ТЕРМІНАЛ' });
      this.plazaPos = { x: bx, y: by };
    } else {
      const beaconDist = 30 + Math.floor(rnd() * 20);
      let beaconOk = false;
      // маяк шукаємо пляму 5×5 БЕЗ доріг і гір — не стоїть на проїжджій частині
      for (let tr = 0; tr < 24 && !beaconOk; tr++) {
        const ba = rnd() * Math.PI * 2;
        bx = Math.round(cx + Math.cos(ba) * beaconDist);
        by = Math.round(cy + Math.sin(ba) * beaconDist);
        let spotOk = true;
        for (let ix = -2; ix <= 2 && spotOk; ix++) for (let iy = -2; iy <= 2 && spotOk; iy++) {
          const xx = bx + ix, yy = by + iy;
          if (xx < 2 || yy < 2 || xx >= MAP - 2 || yy >= MAP - 2) { spotOk = false; continue; }
          const tt = tiles[yy * MAP + xx];
          if (tt === 1 || tt === 3) spotOk = false;
        }
        if (spotOk) beaconOk = true;
      }
      if (!beaconOk) { bx = Math.round(cx + 30); by = Math.round(cy - 30); }
      clearArea(bx, by, 3);
      this.buildings.push({ kind: 'beacon', x: bx, y: by, label: p.beacon || 'ШТАБ-ТЕРМІНАЛ' });
    }

    // начальник станції, квест-пост і агентка НАСА — біля пада космодрому
    this.npcs.push({ kind: 'chief', name: p.chief, x: px - 2.5, y: py + 2.5, color: '#ffcf6e', char: 'Suit_Male', tint: null });
    // квест-пост
    if (p.quest) {
      this.npcs.push({ kind: 'quest', name: this.questGiverName(p), x: px + 1.5, y: py - 4.5, color: '#c99aff', char: 'Doctor_Female_Young', tint: null });
    }
    // агентка НАСА — не всюди, але на половині планет (плащ у кольорах агентства)
    const hasNasa = rnd() < 0.55;
    if (hasNasa) {
      this.npcs.push({
        kind: 'nasa', name: 'Агентка НАСА «Світло»', x: px - 5.5, y: py - 5.5,
        color: '#fc6d26', char: 'Suit_Female', tint: '#ffb27c',
      });
    }

    // ---------- ІНСТИТУЦІЇ (заходимо всередину [E]) ----------
    const instIds = pickInstitutions(p, rnd, hasNasa);
    const instSlots = [];
    if (plazaC) {
      instSlots.push([bx - 5, by - 3], [bx + 4, by - 3], [bx - 5, by + 3], [bx + 4, by + 3], [bx - 1, by - 5], [bx - 1, by + 5]);
    }
    let slotIdx = 0;
    for (const iid of instIds) {
      const def = INSTITUTIONS[iid];
      let placed = false;
      // 1) слоти на площі визначних місць
      while (!placed && slotIdx < instSlots.length) {
        const [sx3, sy3] = instSlots[slotIdx++];
        if (sx3 < 4 || sy3 < 4 || sx3 + 1 >= MAP - 4 || sy3 + 1 >= MAP - 4) continue;
        let free = true;
        for (let ix = 0; ix < 2 && free; ix++) for (let iy = 0; iy < 2 && free; iy++) {
          const tt = tiles[(sy3 + iy) * MAP + (sx3 + ix)];
          if (tt !== 4 || used.has((sx3 + ix) + ':' + (sy3 + iy))) free = false;
        }
        if (!free) continue;
        for (let ix = 0; ix < 2; ix++) for (let iy = 0; iy < 2; iy++) used.add((sx3 + ix) + ':' + (sy3 + iy));
        this.buildings.push({ kind: 'institution', instId: iid, x: sx3, y: sy3, label: def.name, accent: def.accent, v: Math.floor(rnd() * 3) });
        this.institutions.push({ instId: iid, x: sx3, y: sy3 });
        placed = true;
      }
      // 2) решта — у звичайних кварталах на чистому ґрунті
      for (let tr = 0; tr < 120 && !placed; tr++) {
        const a = rnd() * Math.PI * 2;
        const rr = 10 + rnd() * 36;
        const x = Math.round(cx + Math.cos(a) * rr);
        const y = Math.round(cy + Math.sin(a) * rr);
        if (x < 4 || y < 4 || x + 2 >= MAP - 4 || y + 2 >= MAP - 4) continue;
        // тільки чистий ґрунт: інституція не стоїть на тротуарі/дорозі
        let free = true;
        for (let ix = 0; ix < 2 && free; ix++) for (let iy = 0; iy < 2 && free; iy++) {
          const tt = tiles[(y + iy) * MAP + (x + ix)];
          if (tt !== 0 || used.has((x + ix) + ':' + (y + iy))) free = false;
        }
        if (!free) continue;
        for (let ix = 0; ix < 2; ix++) for (let iy = 0; iy < 2; iy++) used.add((x + ix) + ':' + (y + iy));
        this.buildings.push({ kind: 'institution', instId: iid, x, y, label: def.name, accent: def.accent, v: Math.floor(rnd() * 3) });
        this.institutions.push({ instId: iid, x, y });
        placed = true;
      }
    }

    // ---------- ЖИТЛОВІ/ФУНКЦІОНАЛЬНІ КВАРТАЛИ ----------
    // v14: КОНЦЕНТРИЧНІ ЗОНИ (комбінація варіантів 2+1+6):
    //   r < 34        — core      «Даунтаун» (варіант 2): вежі 14-23 TH, бульвари;
    //   34 ≤ r < 70   — кутовий поділ (варіант 1): NW старе місто, NE вежі,
    //                   SW промзона, SE крамниці — панельна сітка 8-12 TH;
    //   70 ≤ r < 130  — suburb    «Садове передмістя» (варіант 6): дачі, вілли,
    //                   парки, багато зелені 4-8 TH;
    //   r ≥ 130       — farm      околиці-сади.
    const districtAt = (x, y) => {
      const dx = x - cx, dy = y - cy;
      const r = Math.hypot(dx, dy);
      if (r < 34) return 'core';                                      // ядро — вежі
      const a = Math.atan2(dy, dx);
      if (r >= 130) return 'farm';                                    // околиці — сади
      if (r >= 70) return 'suburb';                                   // передмістя — дачі й парки
      if (a >= -Math.PI && a < -Math.PI / 2) return 'oldtown';        // NW
      if (a >= -Math.PI / 2 && a < 0) return 'downtown';              // NE
      if (a >= 0 && a < Math.PI / 2) return 'industrial';             // SW
      return 'market';                                                // SE
    };
    const poolFor = (district) => {
      let pool = DISTRICT_POOLS[district].filter(c => BLD_POOLS[c]);
      if (pool.length === 0) pool = p.set.filter(c => BLD_POOLS[c]);
      // біом планети додає свій акцент (v14: КРІМ садових зон — передмістя
      // лишається дачно-вілловим, варіант 6)
      if (district !== 'suburb' && district !== 'farm' && rnd() < 0.35 && p.set.length) {
        const own = p.set.filter(c => BLD_POOLS[c]);
        if (own.length) pool = pool.concat(own);
      }
      return pool.length ? pool : ['garage'];
    };
    const POOLS = {};
    for (const d of Object.keys(DISTRICT_POOLS)) POOLS[d] = poolFor(d);

    // ---------- v9: НЕО-СПОРУДИ = ВЕЛИКІ КВЕСТОВІ ЛОКАЦІЇ (≈10% кварталів) ----------
    // Раніше нео-асети забудовували ~60% міста малими 2×2 — герой був
    // більший за «будівлі». Тепер: КВЕСТОВІ ЛОКАЦІЇ — одна ВЕЛИКА нео-споруда
    // (футпринт 4×4 або 5×5, висота до 10.5 тайлів) на ~10% кварталів,
    // розкидані по районах; спрайти без повторів, поки не вичерпається
    // пул біома (3 набори × 12 = 36 унікальних).
    const neoSheets = neoSheetsFor(p.type);
    const questPool = [];
    for (const s of neoSheets) for (let i = 0; i < NEO_COUNT; i++) questPool.push('neo_' + s + '_' + i);
    for (let i = questPool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [questPool[i], questPool[j]] = [questPool[j], questPool[i]];
    }
    const qNames = NEO_QUEST_NAMES[neoSheets[0]] || NEO_QUEST_NAMES.city;
    const questBlocks = blocks.filter(b => !b.zone);
    for (let i = questBlocks.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [questBlocks[i], questBlocks[j]] = [questBlocks[j], questBlocks[i]];
    }
    const nQuest = Math.min(24, Math.max(8, Math.round(questBlocks.length * 0.05)));   // v14: більше квест-локацій, але з капом
    let questPlaced = 0;
    for (const qb of questBlocks) {
      if (questPlaced >= nQuest) break;
      const bw = qb.x1 - qb.x0 + 1, bh = qb.y1 - qb.y0 + 1;
      let fw = Math.min(5, bw - 2), fh = Math.min(5, bh - 2);
      if (fw < 3 || fh < 3) continue;                        // малий квартал — не для локації
      if (fw > 4 && rnd() < 0.5) fw = 4;                     // габарити різноманітним
      if (fh > 4 && rnd() < 0.5) fh = 4;
      const qx = Math.round((qb.x0 + qb.x1 + 1) / 2 - fw / 2);
      const qy = Math.round((qb.y0 + qb.y1 + 1) / 2 - fh / 2);
      if (qx < qb.x0 || qy < qb.y0 || qx + fw - 1 > qb.x1 || qy + fh - 1 > qb.y1) continue;
      let free = true;
      for (let ix = 0; ix < fw && free; ix++) for (let iy = 0; iy < fh && free; iy++) {
        if (!tileFree(qx + ix, qy + iy)) free = false;
      }
      if (!free) continue;
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) used.add((qx + ix) + ':' + (qy + iy));
      this.houses.push({
        name: questPool[questPlaced % questPool.length],     // БЕЗ повторів, поки пул живий
        neo: true, quest: true, x: qx, y: qy, s: 1, fw, fh,
        maxH: 13, ax: qx + fw / 2, ay: qy + fh / 2, win: [],
        label: qNames[questPlaced % qNames.length],
      });
      qb.questSpot = true;
      questPlaced++;
    }

    const placeHouse = (cat, x, y, district, foot, _unused, fitK) => {
      // v11: широкі приземкуваті спрайти (dacha2/dacha3) — тільки футпринт ≥4,
      // інакше підміняємось вузькою дачею (будь-який будинок вищий за героя)
      if (foot[0] < 4 && (cat === 'dacha2' || cat === 'dacha3')) cat = 'dacha1';
      // v4: футпринт задається планом кварталу, спрайт центрується по
      // футпринту й тягнеться по його ширині — будинки рівні, в один
      // калібр, дороги завжди лишаються видимими
      const fw = foot[0], fh = foot[1];
      // v14: межі світу — футпринт целиком у мапі, ніхто не «виходить» за край
      if (x < 2 || y < 2 || x + fw > MAP - 2 || y + fh > MAP - 2) return false;
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) {
        if (!tileFree(x + ix, y + iy)) return false;
      }
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) {
        used.add((x + ix) + ':' + (y + iy));
      }
      const n = BLD_POOLS[cat] || 1;
      const v = Math.floor(rnd() * n);
      const s = (CAT_SCALE[district] || 1.6) * (0.96 + rnd() * 0.08);
      // v15: НЕО-КОМБІНУВАННЯ — ~10% ВСІХ будівель міста = кіберпанк-вежі.
      // Той самий футпринт і місце (розклад кварталів не міняється → дороги
      // НЕ заступаються), змінюється лише спрайт на нео; fitK 1.08 — спрайт
      // практично в футпринті. Частка за районами: ядро 16%, середмістя 10.5%,
      // садові зони 5% — в середньому по карті рівно ~10%.
      const neoShare = district === 'core' ? 0.16
        : (district === 'suburb' || district === 'farm') ? 0.05 : 0.105;
      if (neoDecoPool.length && rnd() < neoShare) {
        this.houses.push({
          name: neoDecoPool[neoDecoIdx++ % neoDecoPool.length],
          neo: true, quest: false, fit: true, fitK: 1.08, x, y, s: 1, fw, fh,
          maxH: Math.max(HOUSE_MAX_H[district] || 4.8, 6.5 + rnd() * 4.5),
          ax: x + fw / 2, ay: y + fh / 2, win: [],
        });
        return true;
      }
      this.houses.push({
        name: 'bld_' + cat + '_' + v, x, y, s, fw, fh,
        maxH: HOUSE_MAX_H[district] || 4.8,
        fitK: fitK || null,
        ax: x + fw / 2, ay: y + fh / 2,
        win: [[-0.16 + (rnd() - 0.5) * 0.1, -0.3 - rnd() * 0.12], [0.14 + (rnd() - 0.5) * 0.1, -0.46 - rnd() * 0.14], [-0.02 + (rnd() - 0.5) * 0.14, -0.62 - rnd() * 0.1]],
      });
      return true;
    };

    // v14: НЕО-ВЕЖІ (кіберпанк-асети) в ядрі-даунтауні — не квестові,
    // просто висотки нового міста; малюються БЕЗ тінту планети
    const neoDecoPool = [];
    for (const s of neoSheets) for (let i = 0; i < NEO_COUNT; i++) neoDecoPool.push('neo_' + s + '_' + i);
    for (let i = neoDecoPool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [neoDecoPool[i], neoDecoPool[j]] = [neoDecoPool[j], neoDecoPool[i]];
    }
    let neoDecoIdx = 0;
    const placeNeoHouse = (x, y, district, foot, maxH, fitK) => {
      const fw = foot[0], fh = foot[1];
      if (x < 2 || y < 2 || x + fw > MAP - 2 || y + fh > MAP - 2) return false;
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) {
        if (!tileFree(x + ix, y + iy)) return false;
      }
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) {
        used.add((x + ix) + ':' + (y + iy));
      }
      this.houses.push({
        name: neoDecoPool[neoDecoIdx++ % neoDecoPool.length],
        neo: true, quest: false, fit: true, fitK: fitK || 1.10, x, y, s: 1, fw, fh,
        maxH: maxH || 13, ax: x + fw / 2, ay: y + fh / 2, win: [],
      });
      return true;
    };
    // v14: НЕО-ОРІЄНТИРИ (NEO_LANDMARKS) на площі визначних місць —
    // кіберпанк-домінанти біля маяка (спрайти без повторів)
    const placeNeoLandmark = (x, y) => {
      // орієнтир — нео-споруда з набору біома (NEO_LANDMARKS); спрайт бере
      // placeNeoHouse зі спільного пулу без повторів
      return placeNeoHouse(x, y, 'core', [2, 2], 12);
    };
    // НЕО-ОРІЄНТИРИ на площі визначних місць — кіберпанк-домінанти біля
    // маяка (кладуться тільки на вільний бетон площі, до забудови кварталів)
    if (plazaC) {
      for (const [lx2, ly2] of [[bx + 4, by + 4], [bx - 6, by - 6], [bx + 4, by - 6]]) {
        if (placeNeoLandmark(lx2, ly2)) break;
      }
    }

    // v5: буфер навколо будівлі — всередині чистий ґрунт, у кільці НЕ МАЄ
    // бути доріг, гір, небезпеки чи інших будівель: вулиці видно,
    // будинки не стоять на будинках
    const areaFree = (x, y, fw, fh, m) => {
      for (let ix = x - m; ix < x + fw + m; ix++) for (let iy = y - m; iy < y + fh + m; iy++) {
        if (ix < 2 || iy < 2 || ix >= MAP - 2 || iy >= MAP - 2) return false;
        const tt = tiles[iy * MAP + ix];
        const inside = ix >= x && ix < x + fw && iy >= y && iy < y + fh;
        if (inside) {
          if (tt !== 0 || used.has(ix + ':' + iy)) return false;
        } else {
          if (tt === 1 || tt === 2 || tt === 3 || used.has(ix + ':' + iy)) return false;
        }
      }
      return true;
    };

    const CITY_R = 138;   // v14: радіус суцільної забудови (×2 місто: 92 → 138)
    // дворові пропси: дерева/кущі/лавки на вільному тайлі двору —
    // зелень є в КОЖНОМУ світі, навіть на безрослинних планетах
    const yardProp = (x, y) => {
      if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return;
      const i = y * MAP + x;
      if (tiles[i] !== 0 || used.has(x + ':' + y)) return;
      const pool = rnd() < 0.62 ? YARD_PROPS : p.props;
      const nm = pool[Math.floor(rnd() * pool.length)];
      if (!nm || !PROPS.includes(nm)) return;
      used.add(x + ':' + y);
      // v11: ДЕРЕВА ВИЩІ ЗА ГЕРОЯ (3.9 TH) — нормування за висотою спрайта:
      // кожне дерево 4.6-7.0 TH, кущі/квітники — по коліна, як у житті
      const tree = nm.startsWith('tree_') || nm === 'pine';
      let s;
      if (tree) {
        const spr = tinted(nm, p);
        const sprH = spr && spr.height ? spr.height : 64;
        s = (4.6 + rnd() * 2.4) * (TH / SPR) / sprH;
      } else {
        s = 0.85 + rnd() * 0.4;
      }
      this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s, treeTarget: tree ? (4.6 + rnd() * 2.4) : null });
    };
    // тип забудови кварталу за районом і шумом (як blockType у Legend 3):
    // житлові ряди / периметр / вежа / промзона / крамниці / дачі / парк
    // v14: ваги з трьох обраних варіантів прев’ю:
    //   core     = варіант 2: tower 40 / office 22 / civic 10 / green 16 / shops 8 / perimeter 4
    //   suburb   = варіант 6: dacha 42 / green 20 / rows 12 / perimeter 10 / shops 10 / civic 6
    const kindFor = (district, h) => {
      if (district === 'core') return h < 0.40 ? 'tower' : h < 0.62 ? 'office' : h < 0.72 ? 'civic' : h < 0.86 ? 'green' : h < 0.94 ? 'shops' : 'perimeter';
      if (district === 'downtown') return h < 0.5 ? 'tower' : h < 0.82 ? 'office' : 'green';
      if (district === 'civic') return h < 0.6 ? 'civic' : h < 0.93 ? 'tower' : 'green';
      if (district === 'industrial') return h < 0.62 ? 'industrial' : h < 0.85 ? 'rows' : 'shops';
      if (district === 'market') return h < 0.5 ? 'shops' : h < 0.85 ? 'perimeter' : 'green';
      if (district === 'oldtown') return h < 0.62 ? 'perimeter' : h < 0.88 ? 'rows' : 'green';
      if (district === 'suburb') return h < 0.42 ? 'dacha' : h < 0.62 ? 'green' : h < 0.74 ? 'rows' : h < 0.84 ? 'perimeter' : h < 0.94 ? 'shops' : 'civic';
      if (district === 'farm') return h < 0.55 ? 'dacha' : h < 0.85 ? 'rows' : 'green';
      return h < 0.4 ? 'rows' : h < 0.62 ? 'perimeter' : h < 0.78 ? 'dacha' : h < 0.92 ? 'mix' : 'green';
    };
    // v14: для «civic» кварталу завжди беремо суспільний пул (школи/клініки/
    // адмін), навіть у ядрі-даунтауні — центр не лишається без сервісів
    const poolForKind = (district, kind) => (kind === 'civic' && POOLS.civic && POOLS.civic.length) ? POOLS.civic : POOLS[district];
    // ряд будівель уздовж вулиці: довгі корпуси з проміжком у 1 тайл
    // (v9: тільки кенні-спрайти — нео лишились лише квест-локаціями)
    const putRow = (b, pool, district, yy, ox0, ox1) => {
      // v11: корпус у ряді ≥2 тайлів завширшки (1-тайлові здавлювались
      // нижче зросту героя)
      const fw = Math.max(2, Math.min(4, ox1 - ox0 + 1));
      for (let x = ox0; x + fw - 1 <= ox1; x += fw + 1) {
        const cat = pool[Math.floor(rnd() * pool.length)];
        placeHouse(cat, x, yy, district, [fw, 2]);
      }
    };
    const fillBlock = (b) => {
      const bxm = (b.x0 + b.x1) / 2, bym = (b.y0 + b.y1) / 2;
      const bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
      const r = Math.hypot(bxm - cx, bym - cy);
      if (r > CITY_R + 46) return;                    // місто ширше: окраїни теж забудовані
      const district = districtAt(bxm, bym);
      const pool = POOLS[district];
      const h = mulberry(hashStr(this.planet.id + ':' + b.x0 + ':' + b.y0))();
      const kind = kindFor(district, h);
      const poolK = poolForKind(district, kind);      // civic-квартал → суспільний пул
      const edge = r > CITY_R;
      // v14: ВСТУП НА 1 ТАЙЛ від країв кварталу — між будь-яким будинком і
      // проїзною частиною ЗАВЖДИ лишається тротуар/смуга ґрунту: будинки
      // НІКОЛИ не виходять на дорогу (ні футпринтом, ні спрайтом-розливом)
      const bi = { x0: b.x0 + 1, y0: b.y0 + 1, x1: b.x1 - 1, y1: b.y1 - 1 };
      const bwm = bi.x1 - bi.x0 + 1, bhm = bi.y1 - bi.y0 + 1;
      if (bwm < 4 || bhm < 4) {
        // малий квартал — тільки зелень (без забудови біля доріг)
        for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) {
          if (rnd() < 0.3) yardProp(x, y);
        }
        return;
      }
      const bim = (bi.x0 + bi.x1) / 2, bjm = (bi.y0 + bi.y1) / 2;
      switch (kind) {
        case 'rows': {
          // два-три ряди довгих житлових корпусів + зелений двір посередині
          putRow(bi, poolK, district, bi.y0, bi.x0, bi.x1);
          if (bhm >= 12) putRow(bi, poolK, district, Math.round(bjm) - 1, bi.x0 + 1, bi.x1 - 1);
          if (bhm >= 8) putRow(bi, poolK, district, bi.y1 - 1, bi.x0, bi.x1);
          for (let x = bi.x0 + 1; x <= bi.x1 - 1; x++) for (let y = bi.y0 + 3; y <= bi.y1 - 3; y++) {
            if (rnd() < 0.10) yardProp(x, y);
          }
          break;
        }
        case 'perimeter': {
          // щільна забудова по периметру, двір усередині (старе місто / крамниці)
          putRow(bi, poolK, district, bi.y0, bi.x0, bi.x1);
          if (bhm >= 7) putRow(bi, poolK, district, bi.y1 - 1, bi.x0, bi.x1);
          for (let y = bi.y0 + 3; y + 1 <= bi.y1 - 2; y += 3) {
            placeHouse(poolK[Math.floor(rnd() * poolK.length)], bi.x0, y, district, [2, 2]);
            if (bwm >= 8) placeHouse(poolK[Math.floor(rnd() * poolK.length)], bi.x1 - 1, y, district, [2, 2]);
          }
          for (let x = bi.x0 + 3; x <= bi.x1 - 3; x++) for (let y = bi.y0 + 3; y <= bi.y1 - 3; y++) {
            if (rnd() < 0.09) yardProp(x, y);
          }
          break;
        }
        case 'tower': {
          // ОДНА висотна вежа в центрі кварталу.
          // v14: у ядрі (варіант 2) вежі — ДОМІНАНТИ (14-23 TH): 30% кіберпанк
          if (district === 'core') {
            const fw = Math.min(5, bwm - 1), fh = Math.min(5, bhm - 1);
            const txx = Math.round(bim - fw / 2), tyy = Math.round(bjm - fh / 2);
            if (rnd() < 0.3) placeNeoHouse(txx, tyy, district, [fw, fh], 15 + Math.floor(rnd() * 8), 1.12);
            else placeHouse(poolK[Math.floor(rnd() * poolK.length)], txx, tyy, district, [fw, fh], null, 1.28);
          } else {
            const fw = Math.min(4, bwm - 2), fh = Math.min(4, bhm - 2);
            const txx = Math.round(bim - fw / 2), tyy = Math.round(bjm - fh / 2);
            placeHouse(poolK[Math.floor(rnd() * poolK.length)], txx, tyy, district, [fw, fh]);
          }
          // v8: кутові середньоповерхові — вежа не сама в порожньому кварталі
          for (const [kx, ky] of [[bi.x0, bi.y0], [bi.x1 - 1, bi.y0], [bi.x0, bi.y1 - 1], [bi.x1 - 1, bi.y1 - 1]]) {
            if (kx + 1 <= bi.x1 && ky + 1 <= bi.y1 && rnd() < 0.62) {
              placeHouse(poolK[Math.floor(rnd() * poolK.length)], kx, ky, district, [2, 2]);
            }
          }
          for (let x = bi.x0 + 1; x <= bi.x1 - 1; x++) for (let y = bi.y0 + 1; y <= bi.y1 - 1; y++) {
            if (rnd() < 0.08) yardProp(x, y);
          }
          break;
        }
        case 'office': {
          // дві ділові вежі по кутах кварталу (кенні-вежі)
          // v14: у ядрі ділові вежі теж домінанти (варіант 2: office 22%)
          const fw = Math.min(3, bwm - 3), fh = Math.min(3, bhm - 3);
          if (fw >= 2 && fh >= 2) {
            const okF = district === 'core' ? 1.2 : null;
            placeHouse(poolK[Math.floor(rnd() * poolK.length)], bi.x0 + 1, bi.y0 + 1, district, [fw, fh], null, okF);
            placeHouse(poolK[Math.floor(rnd() * poolK.length)], bi.x1 - fw, bi.y1 - fh, district, [fw, fh], null, okF);
          }
          // v8: середній ряд + бічні — діловий квартал без порожнечі
          if (bhm >= 10) putRow(bi, poolK, district, Math.round(bjm) - 1, bi.x0 + 1, bi.x1 - 1);
          if (bwm >= 10) {
            for (let y = bi.y0 + 2; y + 1 <= bi.y1 - 2; y += 3) {
              if (rnd() < 0.6) placeHouse(poolK[Math.floor(rnd() * poolK.length)], bi.x1 - 2, y, district, [2, 2]);
            }
          }
          break;
        }
        case 'industrial': {
          // довгий цех/завод уздовж вулиці (кенні-фабрика) + ряд майстерень нижче
          const fw = Math.min(6, bwm), fh = Math.min(4, bhm - 2);
          placeHouse(poolK[Math.floor(rnd() * poolK.length)], bi.x0, bi.y0, district, [fw, fh]);
          // v11: крамниці 2×2 (не 1×2 — здавлювались нижче героя), крок 3
          for (let x = bi.x0; x + 1 <= bi.x1; x += 3) {
            if (rnd() < 0.7) placeHouse(rnd() < 0.5 ? 'shop2' : 'shop1', x, bi.y1 - 1, district, [2, 2]);
          }
          break;
        }
        case 'shops': {
          putRow(bi, poolK, district, bi.y0, bi.x0, bi.x1);
          if (bhm >= 9) {
            placeHouse(poolK[Math.floor(rnd() * poolK.length)], Math.round(bim) - 1, bi.y1 - 2, district, [3, 2]);
          }
          if (bhm >= 12) putRow(bi, poolK, district, Math.round(bjm) - 1, bi.x0 + 1, bi.x1 - 1);
          break;
        }
        case 'civic': {
          // суспільна будівля з парадним двором (кенні-адмін/школа/клініка)
          const fw = Math.min(3, bwm - 2), fh = Math.min(3, bhm - 2);
          const cxx = Math.round(bim - fw / 2), cyy = Math.round(bjm - fh / 2);
          placeHouse(poolK[Math.floor(rnd() * poolK.length)], cxx, cyy, district, [fw, fh]);
          // v8: флангові ряди вздовж вулиць — центр міста не порожній
          putRow(bi, poolK, district, bi.y0, bi.x0, bi.x1);
          if (bhm >= 8) putRow(bi, poolK, district, bi.y1 - 1, bi.x0, bi.x1);
          if (bwm >= 10) for (let y = bi.y0 + 2; y + 1 <= bi.y1 - 2; y += 3) {
            if (rnd() < 0.55) placeHouse(poolK[Math.floor(rnd() * poolK.length)], bi.x0, y, district, [2, 2]);
          }
          if (rnd() < 0.6) yardProp(bi.x0 + 1, bi.y0 + 1);
          if (rnd() < 0.6) yardProp(bi.x1 - 1, bi.y1 - 1);
          break;
        }
        case 'dacha': {
          // котеджна сітка 2×2 з садом (околиці) — v11: дачі ВИЩІ за героя
          // (1×1 хатки здавлювались до 2 TH — нижче зросту героя);
          // широкі дачі (dacha2/dacha3) — футпринт 4×2, крок 5
          for (let x = bi.x0; x <= bi.x1; x += 5) for (let y = bi.y0; y <= bi.y1; y += 3) {
            if (rnd() < 0.8) {
              const cat = poolK[Math.floor(rnd() * poolK.length)];
              if (CAT_WIDE_DACHA.includes(cat) && x + 3 <= bi.x1 && placeHouse(cat, x, y, district, [4, 2])) {
                if (rnd() < 0.3) yardProp(x + 4, y);
                continue;
              }
              // тісно для 2×2 — зелений двір замість приземкуватої хатки 1×1
              if (!placeHouse(cat, x, y, district, [2, 2])) yardProp(x, y);
            }
            if (rnd() < 0.35) yardProp(x + 2, y + 2);
          }
          break;
        }
        case 'mix': {
          putRow(bi, poolK, district, bi.y0, bi.x0, bi.x1);
          for (let x = bi.x0 + 1; x + 1 <= bi.x1; x += 4) {
            if (rnd() < 0.65) {
              placeHouse(poolK[Math.floor(rnd() * poolK.length)], x, Math.round(bjm) - 1, district, [2, 2]);
            }
          }
          break;
        }
        case 'green': {
          // парк: дерева й лавки + фонтан/скульптура в центрі
          b.park = true;
          yardProp(Math.round(bxm), Math.round(bym));
          for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) {
            if (rnd() < 0.22) yardProp(x, y);
          }
          break;
        }
      }
      void edge;
    };
    for (const b of blocks) {
      if (b.zone) continue;                            // космодром/площа вже відведені
      fillBlock(b);
    }
    // ---------- ДОБУДОВА ПУСТИХ ДВОРІВ (v9: кенні-будівлі у глибині кварталів) ----------
    for (const b of blocks) {
      if (b.zone || b.park || b.questSpot) continue;
      const bxc = (b.x0 + b.x1) / 2, byc = (b.y0 + b.y1) / 2;
      if (Math.hypot(bxc - cx, byc - cy) > CITY_R + 46) continue;
      const district = districtAt(bxc, byc);
      if (district === 'suburb' || district === 'farm') continue;   // v14: садові зони без добудови
      let placed = 0;
      for (let tr = 0; tr < 30 && placed < 4; tr++) {
        const x = b.x0 + 1 + Math.floor(rnd() * Math.max(1, b.x1 - b.x0 - 2));
        const y = b.y0 + 1 + Math.floor(rnd() * Math.max(1, b.y1 - b.y0 - 2));
        if (x + 1 > b.x1 - 1 || y + 1 > b.y1 - 1) continue;
        if (placeHouse(POOLS[district][Math.floor(rnd() * POOLS[district].length)], x, y, district, [2, 2])) placed++;
      }
    }

    // ---------- ТРЕТЯ ХВИЛЯ — ЩІЛЬНА ЗАБУДОВА (v9: кенні-сітка без дір) ----------
    // сітка всередині кожного кварталу: корпуси 2×2, між ними дрібні
    // крамниці/дачі 1×1; ґрунт лишається тільки на проходи і зелені двори.
    // Тільки чистий ґрунт (t===0) — тротуари і бетон площ не забудовуємо.
    for (const b of blocks) {
      if (b.zone || b.park) continue;
      const bxc = (b.x0 + b.x1) / 2, byc = (b.y0 + b.y1) / 2;
      if (Math.hypot(bxc - cx, byc - cy) > CITY_R + 46) continue;
      const district = districtAt(bxc, byc);
      const garden = district === 'suburb' || district === 'farm';   // v14
      const pool3 = POOLS[district];
      const soil = (xx, yy) => xx >= 2 && yy >= 2 && xx < MAP - 2 && yy < MAP - 2 && tiles[yy * MAP + xx] === 0 && !used.has(xx + ':' + yy);
      for (let y = b.y0 + 1; y <= b.y1 - 2; y += 2) {
        for (let x = b.x0 + 1; x <= b.x1 - 2; x += 2) {
          // v14: у садових зонах сітка розріджена (варіант 6 ≈ 40% щільності)
          if (rnd() < (garden ? 0.55 : 0.14)) continue;
          let ok2 = true;
          for (let ix = 0; ix < 2 && ok2; ix++) for (let iy = 0; iy < 2 && ok2; iy++) if (!soil(x + ix, y + iy)) ok2 = false;
          if (ok2 && rnd() < (garden ? 0.45 : 0.8) && placeHouse(pool3[Math.floor(rnd() * pool3.length)], x, y, district, [2, 2])) continue;
          // v11: замість приземкуватої хатки 1×1 (нижче зросту героя) — зелень:
          // дерево 4.6-7 TH заповнює двір і тримає вулиці щільними
          if (rnd() < (garden ? 0.5 : 0.3)) yardProp(x, y);
        }
      }
    }

    // ---------- v15: ГАРАНТОВАНІ 10% НЕО — добудова кіберпанк-веж ----------
    // Якщо зважені частки (core 16% / місто 10.5% / сади 5%) дали менше ніж
    // 10% від усіх будівель — добудовуємо нео-вежі 2×2 у вільних дворах.
    // Відступ 2 тайли від краю кварталу: футпринт + спрайт (fitK 1.08)
    // гарантовано НЕ заступає на дорогу.
    {
      let neoCount = this.houses.reduce((a, h) => a + (h.neo ? 1 : 0), 0);
      const neoTarget = () => Math.round(this.houses.length * 0.10);
      const openBlocks = blocks.filter(bb => !bb.zone && !bb.park && !bb.questSpot);
      for (let i = openBlocks.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [openBlocks[i], openBlocks[j]] = [openBlocks[j], openBlocks[i]];
      }
      let guard = 6000;
      for (const bb of openBlocks) {
        if (neoCount >= neoTarget() || guard <= 0) break;
        for (let tr = 0; tr < 24 && neoCount < neoTarget() && guard-- > 0; tr++) {
          const x = bb.x0 + 2 + Math.floor(rnd() * Math.max(1, bb.x1 - bb.x0 - 4));
          const y = bb.y0 + 2 + Math.floor(rnd() * Math.max(1, bb.y1 - bb.y0 - 4));
          if (x + 2 > bb.x1 - 1 || y + 2 > bb.y1 - 1) break;   // малий квартал
          if (placeNeoHouse(x, y, 'core', [2, 2], 7 + Math.floor(rnd() * 5), 1.08)) neoCount++;
        }
      }
      console.log('[city] neo share:', neoCount, '/', this.houses.length,
        '=', (100 * neoCount / this.houses.length).toFixed(1) + '%');
    }

    // ---------- ФОНАРІ вздовж вулиць (нічне освітлення) ----------
    const lampProp = LAMP_PROPS.find(lp => PROPS.includes(lp)) || null;
    // v11: фонар ВИЩИЙ за героя (~5.2 TH) — нормування за висотою спрайта
    const lampSpr = lampProp ? tinted(lampProp, p) : null;
    const lampS = lampSpr && lampSpr.height ? (5.2 * (TH / SPR)) / lampSpr.height : 1.15;
    for (let i = 0; i < roadTiles.length; i += 6) {
      const rt = roadTiles[i];
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const lx = rt.x + dx, ly = rt.y + dy;
        if (lx < 2 || ly < 2 || lx >= MAP - 2 || ly >= MAP - 2) continue;
        const t = tiles[ly * MAP + lx];
        if (t !== 4 && t !== 0) continue;
        if (used.has(lx + ':' + ly)) continue;
        used.add(lx + ':' + ly);
        if (lampProp) this.decor.push({ name: lampProp, x: lx + 0.5, y: ly + 0.5, s: lampS, isLamp: true, lampTarget: 5.2 });
        this.lamps.push({ x: lx + 0.5, y: ly + 0.5 });
        break;
      }
    }

    // фонарі по кутах площі визначних місць — нічне підсвічування памʼяток
    if (plazaC) {
      for (const [dxl, dyl] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
        const lx = plazaC.x + dxl, ly = plazaC.y + dyl;
        if (lx < 2 || ly < 2 || lx >= MAP - 2 || ly >= MAP - 2) continue;
        if (used.has(lx + ':' + ly)) continue;
        used.add(lx + ':' + ly);
        if (lampProp) this.decor.push({ name: lampProp, x: lx + 0.5, y: ly + 0.5, s: lampS, isLamp: true, lampTarget: 5.2 });
        this.lamps.push({ x: lx + 0.5, y: ly + 0.5 });
      }
    }

    // ---------- ПРОПСИ: дерева вздовж тротуарів, каміння на горах ----------
    // апрон космодрому і площа визначних місць — чистий бетон, без дерев
    const inZones = (x, y) =>
      (padBlock && x >= padBlock.x0 - 1 && x <= padBlock.x1 + 1 && y >= padBlock.y0 - 1 && y <= padBlock.y1 + 1) ||
      (plazaBlock && x >= plazaBlock.x0 - 1 && x <= plazaBlock.x1 + 1 && y >= plazaBlock.y0 - 1 && y <= plazaBlock.y1 + 1);
    for (let x = 3; x < MAP - 3; x++) for (let y = 3; y < MAP - 3; y++) {
      const t = tiles[y * MAP + x];
      const sh = this.shade[y * MAP + x];
      if (t === 1 && rnd() < 0.4) {
        const rn = ['mtn_rock', 'mtn_rock2', 'mtn_rock3'][Math.floor(rnd() * 3)];
        // v11: валуни на горах — нормовані 2.6-5.5 TH (деякі більші за героя)
        const rspr = tinted(rn, p);
        const rH = rspr && rspr.height ? rspr.height : 40;
        this.rocks.push({ name: rn, x: x + 0.5, y: y + 0.5, s: (2.6 + rnd() * 2.9) * (TH / SPR) / (rH * 1.15), rockTarget: 2.6 + rnd() * 2.9 });
      } else if ((t === 4 || t === 0) && !inZones(x, y) && rnd() < (t === 4 ? 0.035 : 0.02)) {
        // на тротуарах — тільки зелень/лавки (без промислових «карток»)
        // v11: дерева вищі за героя (зріст героя знову ~3.9 TH)
        const nm = YARD_PROPS[Math.floor(rnd() * YARD_PROPS.length)];
        if (nm && PROPS.includes(nm)) {
          const tree = nm.startsWith('tree_') || nm === 'pine';
          let s;
          if (tree) {
            const spr = tinted(nm, p);
            const sprH = spr && spr.height ? spr.height : 64;
            s = (4.6 + rnd() * 2.4) * (TH / SPR) / sprH;
          } else {
            s = 0.75 + rnd() * 0.35;
          }
          this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s, treeTarget: tree ? (4.6 + rnd() * 2.4) : null });
        }
      }
    }
    const crates = ['crate', 'crate2', 'crate3'].filter(c => PROPS.includes(c));
    for (const h of this.houses) {
      if (crates.length && rnd() < 0.22) {
        this.decor.push({ name: crates[Math.floor(rnd() * crates.length)], x: h.x + 0.9, y: h.y + 0.6, s: 0.7 });
      }
    }

    // ---------- ТУРЕЛІ (Quaternius Turret Pack): охорона космодрому й площі ----------
    const turretSpots = [];
    if (padBlock) {
      // по кутах апрону космодрому
      turretSpots.push([padBlock.x0 + 1, padBlock.y0 + 1], [padBlock.x1 - 1, padBlock.y0 + 1],
        [padBlock.x0 + 1, padBlock.y1 - 1], [padBlock.x1 - 1, padBlock.y1 - 1]);
    } else {
      turretSpots.push([cx - 4, cy + 4], [cx + 4, cy + 4], [cx - 4, cy - 4], [cx + 5, cy - 5]);
    }
    if (plazaBlock && plazaBlock !== padBlock) {
      turretSpots.push([plazaBlock.x0 + 1, plazaBlock.y1 - 1], [plazaBlock.x1 - 1, plazaBlock.y0 + 1]);
    } else {
      turretSpots.push([bx - 3, by + 2], [bx + 3, by - 2]);
    }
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
    // пасажири-таксі (v14: 4-6 на місто — більше таксистських квестів)
    const nPass = 4 + Math.floor(rnd() * 3);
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
        x: px + 3 + rnd() * 6, y: py + 2 + rnd() * 5,   // чекають на апроні космодрому
        color: '#ffd76e', marker: '!',
        target: target.id, reward, xp: 40,
        want: PASSENGER_WANTS[Math.floor(rnd() * PASSENGER_WANTS.length)].replace('{to}', target.name),
      });
    }
    // містяни з мініквестами (v14: 6 на місто — «буде багато квестів»:
    // дві серії deliver/kill/visit, усі доступні одночасно)
    const CQ_KINDS = ['deliver', 'kill', 'visit', 'deliver', 'kill', 'visit'];
    for (let i = 0; i < CQ_KINDS.length; i++) {
      const name = CITIZEN_NAMES[Math.floor(rnd() * CITIZEN_NAMES.length)];
      const kind = CQ_KINDS[i];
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
        // містяни-квестодавці — на площі визначних місць і біля космодрому
        x: (plazaC ? (i < 3 ? plazaC.x - 4 : plazaC.x + 4) : cx - 10) + rnd() * 8,
        y: (plazaC ? (i < 3 ? plazaC.y + 2 : plazaC.y - 6) : cy + 6) + rnd() * 6, color: '#9fdcff',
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

    // перехожі (натовп) — місто живе: v14 ×2 місто = вдвічі більший натовп;
    // третина біля центру, частина на площі, частина по всих кварталах
    const nWalkers = 140 + Math.floor(rnd() * 60);
    const walkOk = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      if (xi < 2 || yi < 2 || xi >= MAP - 2 || yi >= MAP - 2) return false;
      const tt = tiles[yi * MAP + xi];
      return (tt === 0 || tt === 4) && !solid[yi * MAP + xi];
    };
    const cityBlocks = blocks.filter(b => !b.zone && Math.hypot((b.x0 + b.x1) / 2 - cx, (b.y0 + b.y1) / 2 - cy) <= CITY_R);
    for (let i = 0; i < nWalkers; i++) {
      const role = CITIZEN_ROLES[Math.floor(rnd() * CITIZEN_ROLES.length)];
      let ax2, ay2, spread;
      const roll = rnd();
      if (roll < 0.35) { ax2 = cx; ay2 = cy; spread = 34; }               // центр
      else if (roll < 0.6 && plazaC) { ax2 = plazaC.x; ay2 = plazaC.y; spread = 24; }  // площа
      else {
        const wb = cityBlocks.length ? cityBlocks[Math.floor(rnd() * cityBlocks.length)] : null;
        ax2 = wb ? (wb.x0 + wb.x1) / 2 : cx;                              // по кварталах
        ay2 = wb ? (wb.y0 + wb.y1) / 2 : cy;
        spread = 10;
      }
      let wx = ax2 - spread + rnd() * spread * 2, wy = ay2 - spread + rnd() * spread * 2;
      for (let tr = 0; tr < 14 && !walkOk(wx, wy); tr++) {
        wx = ax2 - spread + rnd() * spread * 2; wy = ay2 - spread + rnd() * spread * 2;
      }
      if (!walkOk(wx, wy)) continue;                 // не спавнимо на дорозі
      this.npcs.push({
        kind: 'walker', name: '', char: charForRoles(role.id),
        x: wx, y: wy,
        walkT: rnd() * 4, dir: 'F', wanderT: rnd() * 3, vx: 0, vy: 0,
        tint: p.faction === 'Пірати Пустоти' ? '#e8a8a0' : (rnd() < 0.12 ? NATION_TINT[p.faction] || null : null),
      });
    }

    // ---------- АВТО: рухомі + припарковані (нові спрайтові асети legend_3_v1) ----------
    // v14: ×2 місто — рухомих авто ~×2.4, припаркованих ~×1.8:
    // трафік і паркування по всих нових кварталах
    const nCars = 112 + Math.floor(rnd() * 40);
    for (let i = 0; i < nCars; i++) {
      const rt = roadTiles[Math.floor(rnd() * roadTiles.length)];
      // напрямок — уздовж осі дороги (з розмітки), права смуга
      const rdi = roadDir[rt.y * MAP + rt.x];
      let dx = 0, dy = 0;
      if ((rdi & 3) === 3) { if (rnd() < 0.5) dx = 1; else dy = 1; if (rnd() < 0.5) { dx = -dx; dy = -dy; } }
      else if (rdi & 1) dx = rnd() < 0.5 ? 1 : -1;
      else if (rdi & 2) dy = rnd() < 0.5 ? 1 : -1;
      else dx = 1;
      const lane = laneOffset(dx, dy);
      this.cars.push({
        x: rt.x + 0.5 + lane[0], y: rt.y + 0.5 + lane[1],
        dx, dy,
        speed: 1.7 + rnd() * 1.7,
        model: pickCarModel(rnd), variant: Math.floor(rnd() * 4),
        damaged: false,
        waitT: 0, parked: false,
      });
    }
    // припарковані авто вздовж бордюрів (паралельно дорозі, частина — биті)
    for (let i = 0; i < 72; i++) {
      const rt = roadTiles[Math.floor(rnd() * roadTiles.length)];
      const rdi = roadDir[rt.y * MAP + rt.x];
      const sides = [];
      if (rdi & 1) sides.push([0, 1], [0, -1]);       // дорога уздовж x — борти по y
      if (rdi & 2) sides.push([1, 0], [-1, 0]);       // дорога уздовж y — борти по x
      if (!sides.length) continue;
      const side = sides[Math.floor(rnd() * sides.length)];
      const px = rt.x + side[0], py = rt.y + side[1];
      if (px < 2 || py < 2 || px >= MAP - 2 || py >= MAP - 2) continue;
      if (tiles[py * MAP + px] !== 4) continue;              // край біля тротуару
      // авто стоїть ПАРАЛЕЛЬНО дорозі (не поперек), біля бордюру
      let dx, dy;
      if (side[0] !== 0) { dx = rnd() < 0.5 ? 1 : -1; dy = 0; } else { dx = 0; dy = rnd() < 0.5 ? 1 : -1; }
      this.cars.push({
        x: rt.x + 0.5 + side[0] * 0.27, y: rt.y + 0.5 + side[1] * 0.27,
        dx, dy,
        speed: 0,
        model: pickCarModel(rnd), variant: Math.floor(rnd() * 4),
        damaged: rnd() < 0.3,
        waitT: 0, parked: true,
      });
    }

    // ресурсні вузли (v14: 110 — великому місту потрібні більше точок збору)
    for (let n = 0; n < 110; n++) {
      const x = 6 + Math.floor(rnd() * (MAP - 12));
      const y = 6 + Math.floor(rnd() * (MAP - 12));
      if (tiles[y * MAP + x] !== 0 && tiles[y * MAP + x] !== 4) continue;
      if (solid[y * MAP + x]) continue;                      // не під будинком
      if (inZones(x, y)) continue;                           // чисті апрон і площа
      const good = rnd() < 0.6 ? 'crystal' : 'metal';
      this.nodes.push({ x: x + 0.5, y: y + 0.5, good, amount: 3 + Math.floor(rnd() * 4) });
    }

    // вороги (піратські дрони) — тримаються подалі від космодрому
    // і площі визначних місць: стартовий район завжди безпечний
    const eCount = Math.min(38, p.danger * 5 + this.turrets.filter(t => t.broken).length * 2);
    for (let e = 0; e < eCount; e++) {
      let x = 0, y = 0, ok = false;
      for (let tr = 0; tr < 40 && !ok; tr++) {
        x = 10 + Math.floor(rnd() * (MAP - 20));
        y = 10 + Math.floor(rnd() * (MAP - 20));
        const t = tiles[y * MAP + x];
        if ((t === 0 || t === 3 || t === 4) && !solid[y * MAP + x] && !inZones(x, y) &&
            Math.hypot(x - px, y - py) > 14 && Math.hypot(x - cx, y - cy) > 12) ok = true;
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

    // спавн рейнджера — на апроні космодрому, на вільному тайлі
    const spawnSpots = [[1.6, 1.8], [-1.6, 1.8], [1.6, -1.8], [-1.6, -1.8], [2.6, 0.6], [-2.6, 0.6], [0.6, 2.6], [0.6, -2.6]];
    let spawnSet = false;
    for (const [ox2, oy2] of spawnSpots) {
      const tx = Math.floor(px + ox2), ty = Math.floor(py + oy2);
      if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP) continue;
      if (!solid[ty * MAP + tx] && tiles[ty * MAP + tx] !== 1) {
        this.player.x = px + ox2;
        this.player.y = py + oy2;
        spawnSet = true;
        break;
      }
    }
    if (!spawnSet) { this.player.x = px + 1.6; this.player.y = py + 1.8; }
    this.player.hp = Math.min(this.player.hp || G.player.hp, G.player.hp);
    G.player.hpMax = suitMax();
    G.player.hp = Math.min(G.player.hp, G.player.hpMax);
    this.active = true;
    this.t = 0;

    // ---------- АТМОСФЕРА: час доби + погода (10 варіантів) ----------
    this.atmos = new CityAtmos(p);
    // ---------- ЗАПЕЧЕНЕ ЗЕМЛЯ: весь світ одразу (без відкривання) ----------
    this.bakeGround();

    const qN = this.houses.filter(h => h.quest).length;
    toast(`${p.name} · ${p.station} — МЕГАМІСТО ×2: ядро-даунтаун, панельні квартали, садове передмістя · нео-локацій квестів: ${qN} · космодром і площа — окремі райони`, 4200);
    this.hintOnce('city_v3', 'ПІДКАЗКА: космодром — окремий бетонний апрон; площа з маяком і інституціями — навпроти. Будинки з підсвіченими дверима відчиняються [E].');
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
    // v7: канвас землі розбито на КУСКИ ≤2048px. Єдиний канвас 6596×3608
    // перевищує ліміт текстури GPU слабких пристроїв/headless-рендерів —
    // частина растеризації втрачається, крізь «діри» проглядає небо
    // (бліді прямокутники над містом). Куски малюють той самий контент.
    const CHUNK = 2048;
    const COLS = Math.max(1, Math.ceil(GW / CHUNK)), ROWS = Math.max(1, Math.ceil(GH / CHUNK));
    const cW = Math.ceil(GW / COLS), cH = Math.ceil(GH / ROWS);
    const chunks = [];
    for (let ci = 0; ci < COLS; ci++) for (let cj = 0; cj < ROWS; cj++) {
      const c = document.createElement('canvas');
      c.width = Math.min(cW, GW - ci * cW);
      c.height = Math.min(cH, GH - cj * cH);
      const g = c.getContext('2d');
      g.translate(-ci * cW, -cj * cH);
      chunks.push({ c, gx: ci * cW, gy: cj * cH, g, w: c.width, h: c.height });
    }
    const PADX = GW / 2, PADY = 210;
    const b = this.planet.biome;
    for (let x = 0; x < MAP; x++) for (let y = 0; y < MAP; y++) {
      const sx = PADX + (x - y) * (TW / 2) * GR;
      const sy = PADY + (x + y) * (TH / 2) * GR;
      const t = this.tiles[y * MAP + x];
      const sh = this.shade[y * MAP + x];
      const tw = TW * GR, th = TH * GR;
      // малюємо тайл лише в кусках, які його містять (швидкий відсік)
      const bx0 = sx - tw, bx1 = sx + tw, by0 = sy - 26, by1 = sy + th + 6;
      for (const ch of chunks) {
        if (bx1 < ch.gx || bx0 > ch.gx + ch.w || by1 < ch.gy || by0 > ch.gy + ch.h) continue;
        const g = ch.g;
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
      else if (t === 3) color = ((x + y) & 1) ? '#333b47' : '#303843';   // асфальт — два тони
      else if (t === 4) color = ((x + y) & 1) ? '#9aa2ac' : '#959da7';   // тротуар — бетон
      else color = sh < 0.4 ? b.groundA : sh < 0.78 ? lighten(b.groundA, 0.82) : b.groundB;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx + tw / 2, sy + th / 2);
      g.lineTo(sx, sy + th);
      g.lineTo(sx - tw / 2, sy + th / 2);
      g.closePath(); g.fill();
      // РОЗМІТКА Й БОРДЮРИ — в усьому світі (запікання): переривчаста
      // осьова, зебри біля перехресть, бордюри вздовж тротуарів
      if (t === 3 || t === 4) this.roadMarkings(g, x, y, sx, sy, tw, th, GR);
      else if (t === 0 && sh > 0.9) {
        g.fillStyle = b.decor;
        g.fillRect(sx - 2 * GR, sy + th * 0.42, 4 * GR, 4 * GR);
      }
      }
    }
    this.groundChunks = chunks;
    this.groundCanvas = null;
    this.groundW = GW; this.groundH = GH;
  }

  // ============================================================
  // РОЗМІТКА ДОРОГ (спільна для запікання і чіткого рендера):
  // переривчаста осьова по центру вулиці, зебри на підходах до
  // перехресть, бордюри по краях — вулиці читаються чітко
  // ============================================================
  roadMarkings(g, x, y, sx, sy, tw, th, k) {
    const isR = (xx, yy) => xx >= 0 && yy >= 0 && xx < MAP && yy < MAP && this.tiles[yy * MAP + xx] === 3;
    const rdAt = (xx, yy) => (xx >= 0 && yy >= 0 && xx < MAP && yy < MAP) ? this.roadDir[yy * MAP + xx] : 0;
    const rd = this.roadDir[y * MAP + x];
    const ux = tw / 2, uy = th / 2;          // екранний вектор осі +x
    const vx = -tw / 2, vy = th / 2;         // екранний вектор осі +y
    const Cx = sx, Cy = sy + th / 2;
    const line = (px, py, dx, dy, wd, col) => {
      g.strokeStyle = col; g.lineWidth = wd; g.lineCap = 'butt';
      g.beginPath(); g.moveTo(px - dx / 2, py - dy / 2); g.lineTo(px + dx / 2, py + dy / 2); g.stroke();
    };
    // ---- бордюри дороги: край, за яким НЕ дорога (світлий біля тротуару) ----
    if (this.tiles[y * MAP + x] === 3) {
      const sides = [
        [x + 1, y, sx + tw * 0.25, sy + th * 0.75, vx, vy],
        [x - 1, y, sx - tw * 0.25, sy + th * 0.25, vx, vy],
        [x, y + 1, sx - tw * 0.25, sy + th * 0.75, ux, uy],
        [x, y - 1, sx + tw * 0.25, sy + th * 0.25, ux, uy],
      ];
      for (const [nx2, ny2, mx2, my2, dx2, dy2] of sides) {
        if (isR(nx2, ny2)) continue;
        const walk = nx2 >= 0 && ny2 >= 0 && nx2 < MAP && ny2 < MAP && this.tiles[ny2 * MAP + nx2] === 4;
        line(mx2, my2, dx2, dy2, (walk ? 2.4 : 1.6) * k, walk ? 'rgba(205,212,222,0.6)' : 'rgba(16,20,26,0.5)');
      }
      // ---- осьова переривчаста ----
      if ((rd & 3) !== 3) {
        const dashCol = 'rgba(238,224,150,0.52)';
        if (rd & 1) {
          // дорога вздовж x: парна ширина — лінія по межі рядів (S-кут верхнього)
          const oddW = isR(x, y - 1) && isR(x, y + 1);
          const topRow = isR(x, y + 1) && !isR(x, y - 1);
          if (oddW || topRow) {
            if ((x % 3) !== 1) line(oddW ? Cx : sx, oddW ? Cy : sy + th, ux * 1.1, uy * 1.1, 2.1 * k, dashCol);
          }
        }
        if (rd & 2) {
          const oddW = isR(x - 1, y) && isR(x + 1, y);
          const leftCol = isR(x + 1, y) && !isR(x - 1, y);
          if (oddW || leftCol) {
            if ((y % 3) !== 1) line(oddW ? Cx : sx + tw / 2, oddW ? Cy : sy + th / 2, vx * 1.1, vy * 1.1, 2.1 * k, dashCol);
          }
        }
      }
      // ---- зебра на підході до перехрестя ----
      const zebraCol = 'rgba(226,232,238,0.42)';
      if (rd & 1) {
        if (isR(x + 1, y) && (rdAt(x + 1, y) & 3) === 3) {
          for (const s of [0.52, 0.68, 0.84]) line(Cx + ux * s, Cy + uy * s, vx * 0.6, vy * 0.6, 2.6 * k, zebraCol);
        }
        if (isR(x - 1, y) && (rdAt(x - 1, y) & 3) === 3) {
          for (const s of [-0.52, -0.68, -0.84]) line(Cx + ux * s, Cy + uy * s, vx * 0.6, vy * 0.6, 2.6 * k, zebraCol);
        }
      }
      if (rd & 2) {
        if (isR(x, y + 1) && (rdAt(x, y + 1) & 3) === 3) {
          for (const s of [0.52, 0.68, 0.84]) line(Cx + vx * s, Cy + vy * s, ux * 0.6, uy * 0.6, 2.6 * k, zebraCol);
        }
        if (isR(x, y - 1) && (rdAt(x, y - 1) & 3) === 3) {
          for (const s of [-0.52, -0.68, -0.84]) line(Cx + vx * s, Cy + vy * s, ux * 0.6, uy * 0.6, 2.6 * k, zebraCol);
        }
      }
    } else if (this.tiles[y * MAP + x] === 4) {
      // ---- тротуар: бордюр із боку дороги ----
      const sides = [
        [x + 1, y, sx + tw * 0.25, sy + th * 0.75, vx, vy],
        [x - 1, y, sx - tw * 0.25, sy + th * 0.25, vx, vy],
        [x, y + 1, sx - tw * 0.25, sy + th * 0.75, ux, uy],
        [x, y - 1, sx + tw * 0.25, sy + th * 0.25, ux, uy],
      ];
      for (const [nx2, ny2, mx2, my2, dx2, dy2] of sides) {
        if (!isR(nx2, ny2)) continue;
        line(mx2, my2, dx2, dy2, 1.7 * k, 'rgba(58,66,78,0.65)');
      }
    }
  }

  archName() {
    return `квартальне · крок ${this.step || 14} · проспекти через ${this.avEvery || 3}`;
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
        // v8: перехожі НЕ виходять на проїжу частину — тільки ґрунт і тротуар
        if ((t === 0 || t === 4) && !(this.solid && this.solid[si]) && Math.abs(nx - this.cx) < 40 && Math.abs(ny - this.cy) < 40) {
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
          // перестроювання у праву смугу після повороту
          const lane = laneOffset(c.dx, c.dy);
          c.x = Math.floor(c.x) + 0.5 + lane[0];
          c.y = Math.floor(c.y) + 0.5 + lane[1];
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
    // v9: нео-локації квестів — великі споруди; дистанція від межі футпринту
    for (const h of this.houses) {
      if (!h.quest) continue;
      const hcx = h.x + (h.fw || 2) / 2, hcy = h.y + (h.fh || 2) / 2;
      cand.push({ type: 'neoquest', obj: h, d: Math.hypot(px - hcx, py - hcy) - (h.fw || 2) / 2 });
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
    } else if (near.type === 'neoquest') {
      prompt(`<span class="pk">E</span> ДОСЛІДИТИ · ${(near.obj.label || 'ЛОКАЦІЯ КВЕСТУ').toUpperCase()}`);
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
    if (near.type === 'neoquest') {
      // v9: нео-локації квестів — сканування завершує візит-квести міста
      const h = near.obj;
      const qs = cityQuestsOf(p.id);
      let doneVisit = false;
      for (const key of Object.keys(qs)) {
        const st = qs[key];
        if (st.type === 'visit' && st.state === 'active' && st.progress < 1) {
          st.progress = 1;
          doneVisit = true;
          toast('МІСЬКИЙ КВЕСТ: локацію досліджено — поверніться до містянина', 3200, 'good');
        }
      }
      if (!h.scanned) {
        h.scanned = true;
        addXp(35);
        gain({ coins: 120 });
        toast('КВЕСТ-ЛОКАЦІЯ: дані зібрано · +35 досвіду · +120 монет', 3000, 'good');
        save();
      } else if (doneVisit) save();
      Bus.emit('dialog', {
        title: h.label || 'ЛОКАЦІЯ КВЕСТУ',
        text: 'Велична споруда давніх корпорацій. Консоль дослідження блимає: дані зібрано, координати додано до журналу рейнджера.' +
          (h.scanned ? '\n\nЛокацію вже досліджено — повертайтеся за новими даними пізніше.' : ''),
        actions: [{ label: 'Закрити', act: 'close' }],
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
    // v14: масштаб камери —.override для аерафото-скрінів/тестів (типово 1.4)
    const scale = this.camScale || 1.4;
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

    // ---------- земля: ЗАПЕЧЕНА кусками — весь світ одразу ----------
    if (this.groundChunks && this.groundChunks.length) {
      const k = scale / BAKE;
      ctx.imageSmoothingEnabled = true;
      // малюємо тільки ВИДИМІ куски канваса землі — на порядок менше
      // растеризації за кадр (помітно на слабких GPU/телефонах)
      const dx0 = ox - (this.groundW / 2) * k;
      const dy0 = oy - 210 * k;
      for (const ch of this.groundChunks) {
        const cx0 = dx0 + ch.gx * k, cy0 = dy0 + ch.gy * k;
        const cw = ch.w * k, chh = ch.h * k;
        const vx0 = Math.max(0, -cx0), vy0 = Math.max(0, -cy0);
        const vx1 = Math.min(cw, W - cx0), vy1 = Math.min(chh, H - cy0);
        if (vx1 <= vx0 || vy1 <= vy0) continue;
        // ЦІЛОЧИСЕЛЬНИЙ source-rect: дробові координати джерела при великому
        // апскейлі (k≈3.1) на слабких растеризаторах (SwiftShader/старі GPU)
        // дають бліді «діри» — округлюємо до пікселів канваса землі
        const sx0 = Math.max(0, Math.floor(vx0 / k)), sy0 = Math.max(0, Math.floor(vy0 / k));
        const sw = Math.min(ch.w - sx0, Math.ceil((vx1 - vx0) / k) + 1);
        const sh2 = Math.min(ch.h - sy0, Math.ceil((vy1 - vy0) / k) + 1);
        if (sw <= 0 || sh2 <= 0) continue;
        ctx.drawImage(ch.c, sx0, sy0, sw, sh2,
          cx0 + sx0 * k, cy0 + sy0 * k, sw * k, sh2 * k);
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

    // ТІНІ ІЗОХМАР НА ЗЕМЛІ (legend_3_v1) — м'які ромби, ПРИВ'ЯЗАНІ ДО СВІТУ:
    // рухаються разом із землею, а не «летять за гравцем» (v9)
    if (this.atmos) this.atmos.drawGroundShadows(ctx, W, H, camX, camY, (MAP - 1) * TW * scale, (MAP - 1) * TH * scale);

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
    // v13: bbox героя на екрані (стопи = tileScreen гравця). Будівлі з Z більшим
    // за героя малюються ПІСЛЯ нього, тобто ПЕРЕД ним (перекривають): якщо їх
    // спрайт накриває цей bbox — малюємо з HOUSE_FADE, героя видно крізь будівлю
    const hpx = ox + (this.player.x - this.player.y) * (TW / 2) * scale;
    const hpy = oy + (this.player.x + this.player.y) * (TH / 2) * scale;
    this.heroBox = {
      x0: hpx - TW * scale * 0.35, x1: hpx + TW * scale * 0.35,
      y0: hpy - 72 * scale, y1: hpy + 10 * scale,
    };
    const pz = this.player.x + this.player.y;
    for (const it of objs) {
      const inFront = it.z > pz;
      if (it.kind === 'b') this.drawBuilding(ctx, it.o, ox, oy, scale, inFront);
      else if (it.kind === 'h') this.drawHouse(ctx, it.o, ox, oy, scale, inFront);
      else if (it.kind === 'r') this.drawProp(ctx, it.o, ox, oy, scale, 1.15);
      else if (it.kind === 'd') this.drawProp(ctx, it.o, ox, oy, scale, 1);
      else if (it.kind === 't') this.drawTurret(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'c') this.drawCar(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'n') this.drawNpc(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'nd') this.drawNode(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'e') this.drawEnemy(ctx, it.o, ox, oy, scale);
      else this.drawPlayer(ctx, it.o, ox, oy, scale);
    }
    this.heroBox = null;   // поза головним циклом глибини прозорість не застосовується

    // ВОКСЕЛЬНІ ІЗОХМАРИ НАД МІСТОМ (legend_3_v1): пливуть поверх кварталів;
    // v9 — ПАРАЛАКС від камери (хмари в «світі», не клеєні до екрана:
    // рухаєшся вниз — хмари лишаються по собі, а не летять слідом)
    if (this.atmos) this.atmos.drawCloudsOver(ctx, W, H, camX, camY);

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
        // v8: гості в інтер'єрах — також зріст 1:1 (v10: маркер над головою)
        this.quatDraw(ctx, sx, sy, it.o.char, frame, scale, 0.28);
        // v12: гості тепер зріст героя (~64px) — маркер трохи вище голови (74)
        this.label(ctx, it.o.name, sx, sy - 74 * scale, scale);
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
    else if (t === 3) color = ((x + y) & 1) ? '#333b47' : '#303843';    // асфальт
    else if (t === 4) color = ((x + y) & 1) ? '#9aa2ac' : '#959da7';    // тротуар — бетон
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

    // чітка розмітка/бордюри просто під ногами
    if (t === 3 || t === 4) this.roadMarkings(ctx, x, y, sx, sy, tw, th, scale);
    if (t === 0 && sh > 0.9) {
      ctx.fillStyle = b.decor;
      ctx.fillRect(sx - 2 * scale, sy + th * 0.42, 4 * scale, 4 * scale);
    }
  }

  drawHouse(ctx, h, ox, oy, scale, inFront = false) {
    const fw = h.fw || 1, fh = h.fh || 1;
    // v8: якір — ЦЕНТР ФУТПРИНТУ, низ спрайта на ПІВДЕННОМУ куті ромба
    // (раніше якір був на першому тайлі — саме тому будинки «літали в повітрі»)
    const { sx, sy } = this.tileScreen(h.x + fw / 2, h.y + fh / 2, ox, oy, scale);
    // нео-асети (v7) — БЕЗ тінтування: кольори рівно як на превью користувача
    const spr = h.neo ? neoImage(h.name) : tinted(h.name, this.planet);
    if (!spr || !spr.width) return;
    // v9: квест-локації — ВЕЛИКІ (спрайт ширше футпринту, висота до 13 тайлів)
    // v11: звичайні будинки ЩЕ ВИЩІ — ширина по футпринту ×1.02, кап 8.5-20 TH
    // v14: h.fit (нео-вежі/орієнтири) і h.fitK (вежі ядра) — домінанти висоти
    const fitW = (h.fw || 2) * TW * scale * (h.quest ? 1.24 : h.fitK ? h.fitK : (h.neo ? 1.04 : 1.02));
    const maxHpx = (h.maxH || 9.0) * TH * scale;
    const s0 = Math.min(fitW / (spr.width * SPR * scale), maxHpx / (spr.height * SPR * scale));
    // v11: ПІДЛОГА ВИСОТИ 4.2 TH за ФАКТИЧНИМ контентом спрайта — жоден
    // будинок не нижчий за героя (3.9 TH). Широкі спрайти обмежені розливом
    // ×1.22 футпринту, тому широкі дачі завжди мають футпринт ≥4 (placeHouse)
    // Квест-локації, нео-вежі і вежі ядра (fitK) не чіпаємо — вони великі за планом
    const isFit = h.quest || h.fit || !!h.fitK;
    const bh = isFit ? spr.height : contentH(spr, h.name);
    const minS = isFit ? 0 : (HOUSE_FLOOR_TH * TH * scale) / (bh * SPR * scale);
    let s = Math.max(s0, minS);
    if (!isFit) s = Math.min(s, s0 * HOUSE_SPILL);
    const w = spr.width * SPR * scale * s;
    const hh = spr.height * SPR * scale * s;
    const southY = sy + ((fw + fh) / 2) * (TH / 2) * scale;   // південний кут футпринту
    // ТІНЬ ПІД БУДИНКОМ — м'який ромб по футпринту (подвійний контур)
    this.footShadow(ctx, h.x, h.y, fw, fh, ox, oy, scale, h.quest ? 0.38 : 0.30);
    ctx.imageSmoothingEnabled = true;
    const sink = TH * scale * 0.12;    // платформа спрайта трохи «утоплена» в ґрунт
    // v13: будівля ПЕРЕД героєм (Z більше) і її спрайт накриває bbox героя →
    // малюємо напівпрозорою (HOUSE_FADE), героя видно крізь будівлю
    const bx = sx - w / 2, by = southY - hh + sink;
    let fade = 1;
    if (inFront && this.heroBox) {
      const hb = this.heroBox;
      if (bx < hb.x1 && bx + w > hb.x0 && by < hb.y1 && by + hh > hb.y0) fade = HOUSE_FADE;
    }
    ctx.globalAlpha = fade;
    ctx.drawImage(spr, bx, by, w, hh);
    ctx.globalAlpha = 1;

    // v9: МАЯК КВЕСТ-ЛОКАЦІЇ — пульсуюче кільце на землі, алмаз-маркер
    // над спорудою і табличка з назвою (локації видно з-поміж кварталів)
    if (h.quest) {
      const pulse = 0.5 + Math.sin(this.t * 2.6 + h.x * 1.7) * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = this.hexA('#7ce0ff', 0.3 + pulse * 0.4);
      ctx.lineWidth = 2.6 * scale;
      ctx.beginPath();
      ctx.ellipse(sx, southY, w * 0.52, w * 0.26, 0, 0, Math.PI * 2);
      ctx.stroke();
      const my2 = southY - hh - 30 * scale + Math.sin(this.t * 2.2 + h.x) * 5 * scale;
      ctx.fillStyle = this.hexA('#7ce0ff', 0.55 + pulse * 0.4);
      ctx.beginPath();
      ctx.moveTo(sx, my2);
      ctx.lineTo(sx + 7 * scale, my2 + 10 * scale);
      ctx.lineTo(sx, my2 + 20 * scale);
      ctx.lineTo(sx - 7 * scale, my2 + 10 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      const lbl = h.label || 'ЛОКАЦІЯ КВЕСТУ';
      ctx.font = `700 ${11 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      const tw3 = ctx.measureText(lbl).width;
      ctx.fillStyle = 'rgba(8,14,26,0.78)';
      ctx.beginPath();
      ctx.roundRect(sx - tw3 / 2 - 6 * scale, my2 - 22 * scale, tw3 + 12 * scale, 17 * scale, 4 * scale);
      ctx.fill();
      ctx.strokeStyle = this.hexA('#7ce0ff', 0.8);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#9fe8ff';
      ctx.fillText(lbl, sx, my2 - 9 * scale);
    }
  }

  // М'яка тінь-ромб під футпринтом об'єкта (будинки, інституції, кіоски)
  footShadow(ctx, x, y, fw, fh, ox, oy, scale, a) {
    const cor = [[x, y], [x + fw, y], [x + fw, y + fh], [x, y + fh]]
      .map(([px, py]) => this.tileScreen(px, py, ox, oy, scale));
    const mx = (cor[0].sx + cor[2].sx) / 2, my = (cor[0].sy + cor[2].sy) / 2;
    for (const [k, al] of [[1.34, a * 0.4], [1.16, a * 0.62], [1.0, a]]) {
      ctx.fillStyle = `rgba(6,10,16,${al})`;
      ctx.beginPath();
      ctx.moveTo(mx + (cor[0].sx - mx) * k, my + (cor[0].sy - my) * k);
      ctx.lineTo(mx + (cor[1].sx - mx) * k, my + (cor[1].sy - my) * k);
      ctx.lineTo(mx + (cor[2].sx - mx) * k, my + (cor[2].sy - my) * k);
      ctx.lineTo(mx + (cor[3].sx - mx) * k, my + (cor[3].sy - my) * k);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawProp(ctx, pr, ox, oy, scale, k) {
    const { sx, sy } = this.tileScreen(pr.x, pr.y, ox, oy, scale);
    const spr = tinted(pr.name, this.planet);
    if (!spr) return;
    // v11: цільова висота пропса у TH (дерева 4.6-7, фонарі 5.2, валуни
    // 2.6-5.5) — нормування за ФАКТИЧНОЮ висотою спрайта в момент рендеру,
    // тому гонка завантаження на етапі генерації не занижує дерева
    let s = pr.s;
    if (pr.treeTarget) s = pr.treeTarget * (TH / SPR) / spr.height;
    else if (pr.lampTarget) s = pr.lampTarget * (TH / SPR) / spr.height;
    else if (pr.rockTarget) s = pr.rockTarget * (TH / SPR) / (spr.height * k);
    const w = spr.width * SPR * scale * s * k;
    const hh = spr.height * SPR * scale * s * k;
    // v8: контактна тінь під пропсом (дерева/лавки/ящики не «висять»)
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + TH * scale * 0.34, w * 0.22, TH * scale * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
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
    // НОВІ АСЕТИ АВТО (legend_3_v1): пласко-векторні ізометричні машини,
    // 4 напрями + биті паркунки. Напрям із вектора руху (dx,dy):
    const dir = c.dx > 0 ? 'se' : c.dx < 0 ? 'nw' : (c.dy > 0 ? 'sw' : 'ne');
    const spr = carSprite(c.model, c.variant || 0, dir, !!c.damaged);
    if (!spr) return;
    const S = 1.3 * scale;      // корпус ≈ 1.3 тайла завдовжки (читабельно на дорозі)
    ctx.imageSmoothingEnabled = true;
    // якір — лінія землі спрайта (y=46) на центрі тайла
    ctx.drawImage(spr, sx - (spr.width / 2) * S, sy - 46 * S, spr.width * S, spr.height * S);
  }

  drawBuilding(ctx, bd, ox, oy, scale, inFront = false) {
    const { sx, sy } = this.tileScreen(bd.x, bd.y, ox, oy, scale);
    const tw = TW * scale, th = TH * scale;
    const isPad = bd.kind === 'pad';

    // ---------- ІНСТИТУЦІЯ (заходимо всередину) ----------
    if (bd.kind === 'institution') {
      const cat = INST_SPRITE[bd.instId] || 'shop1';
      const n = BLD_POOLS[cat] || 1;
      const spr = tinted('bld_' + cat + '_' + (bd.v ?? 0) % n, this.planet);
      // v8: якір = центр футпринту 2×2, низ спрайта на південному куті
      const { sx: isx, sy: isy } = this.tileScreen(bd.x + 1, bd.y + 1, ox, oy, scale);
      if (spr) {
        // v11: інституції ВИЩІ (герой ~3.9 TH): кап 13 TH, підлога 4.2 TH,
        // ширина ×1.14 футпринту з розливом ≤ ×1.18
        const fitW = 2 * TW * scale * 1.14;
        const maxHpx = 13 * TH * scale;
        const wFit = fitW / (spr.width * SPR * scale);
        let s = Math.min(wFit, maxHpx / (spr.height * SPR * scale));
        const bhI = contentH(spr, 'inst_' + cat);
        s = Math.max(s, (HOUSE_FLOOR_TH * TH * scale) / (bhI * SPR * scale));
        s = Math.min(s, wFit * 1.18);
        const w = spr.width * SPR * scale * s;
        const hh = spr.height * SPR * scale * s;
        const southY = isy + TH * scale;      // південний кут 2×2
        this.footShadow(ctx, bd.x, bd.y, 2, 2, ox, oy, scale, 0.32);
        ctx.imageSmoothingEnabled = true;
        // v13: напівпрозорість, якщо інституція перекриває героя
        let fadeI = 1;
        if (inFront && this.heroBox) {
          const hb = this.heroBox, bx0 = isx - w / 2, by0 = southY - hh + TH * scale * 0.12;
          if (bx0 < hb.x1 && bx0 + w > hb.x0 && by0 < hb.y1 && by0 + hh > hb.y0) fadeI = HOUSE_FADE;
        }
        ctx.globalAlpha = fadeI;
        ctx.drawImage(spr, isx - w / 2, southY - hh + TH * scale * 0.12, w, hh);
        ctx.globalAlpha = 1;
      }
      // двері, що світяться — запрошення зайти (біля основи будівлі)
      const pulse = 0.6 + Math.sin(this.t * 2.6 + bd.x) * 0.4;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = this.hexA(bd.accent || '#7ce0ff', 0.55 * pulse);
      ctx.beginPath();
      ctx.ellipse(isx + 6 * scale, isy + TH * scale * 0.52, 9 * scale, 12 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // табличка з назвою
      const label = bd.label || 'ІНСТИТУЦІЯ';
      ctx.font = `700 ${10 * scale}px "Segoe UI", sans-serif`;
      const tw2 = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(8,14,26,0.72)';
      ctx.beginPath();
      ctx.roundRect(isx - tw2 / 2 - 7 * scale, isy - 74 * scale, tw2 + 14 * scale, 17 * scale, 4 * scale);
      ctx.fill();
      ctx.strokeStyle = this.hexA(bd.accent || '#7ce0ff', 0.85);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = this.hexA(bd.accent || '#7ce0ff', 0.95);
      ctx.textAlign = 'center';
      ctx.fillText(label, isx, isy - 62 * scale);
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
      // v8: якір = центр футпринту 2×1, кіоск стоїть на південному куті
      const { sx, sy } = this.tileScreen(bd.x + 1, bd.y + 0.5, ox, oy, scale);
      const gy = sy + 1.5 * (TH / 2) * scale;          // південний кут 2×1
      this.footShadow(ctx, bd.x, bd.y, 2, 1, ox, oy, scale, 0.30);
      // v13: кіоск напівпрозорий, якщо перекриває героя (тінь лишається)
      const kx0 = sx - 8 * scale, ky0 = gy - Hh - TH * scale * 0.4;
      let fadeK = 1;
      if (inFront && this.heroBox) {
        const hb = this.heroBox;
        if (kx0 < hb.x1 && kx0 + 16 * scale > hb.x0 && ky0 < hb.y1 && ky0 + Hh + TH * scale * 0.4 > hb.y0) fadeK = HOUSE_FADE;
      }
      ctx.globalAlpha = fadeK;
      ctx.fillStyle = bd.kind === 'parts' ? '#5e4a2e' : '#1e4e5e';
      ctx.beginPath();
      ctx.roundRect(sx - 8 * scale, gy - Hh - TH * scale * 0.4, 16 * scale, Hh + TH * scale * 0.4, 3 * scale);
      ctx.fill();
      const pulse = 0.6 + Math.sin(this.t * 3) * 0.3;
      ctx.fillStyle = this.hexA(accent, pulse);
      ctx.beginPath();
      ctx.roundRect(sx - 5 * scale, gy - Hh - TH * scale * 0.4 + 4 * scale, 10 * scale, 12 * scale, 2 * scale);
      ctx.fill();
      ctx.globalAlpha = 1;
      this.label(ctx, bd.label, sx, gy - Hh - TH * scale * 0.4 - 10 * scale, scale);
      return;
    }

    if (bd.kind === 'shipyard') {
      // ангар шип'ярда: орієнтир міста, з голографічним кораблем над дахом —
      // v8: якір = центр футпринту 2×1, ангар стоїть на південному куті
      const { sx, sy } = this.tileScreen(bd.x + 1, bd.y + 0.5, ox, oy, scale);
      const gy = sy + 1.5 * (TH / 2) * scale;          // південний кут 2×1
      const spr = tinted('bld_ind_hangar_0', this.planet) || tinted('bld_hangar_0', this.planet);
      if (spr) {
        // v11: ангар шип'ярда — орієнтир: кап 11.5 TH, ширина ×3.0 тайли
        const fitW = 3.0 * TW * scale;
        const maxHpx = 11.5 * TH * scale;
        const wFit = fitW / (spr.width * SPR * scale);
        let s = Math.min(wFit, maxHpx / (spr.height * SPR * scale));
        const bhH = contentH(spr, 'shipyard_hangar');
        s = Math.max(s, (HOUSE_FLOOR_TH * TH * scale) / (bhH * SPR * scale));
        s = Math.min(s, wFit * 1.15);
        const w = spr.width * SPR * scale * s;
        const hh = spr.height * SPR * scale * s;
        this.footShadow(ctx, bd.x, bd.y, 2, 1, ox, oy, scale, 0.30);
        ctx.imageSmoothingEnabled = true;
        // v13: напівпрозорість, якщо ангар шип'ярда перекриває героя
        let fadeS = 1;
        if (inFront && this.heroBox) {
          const hb = this.heroBox, bx0 = sx - w / 2, by0 = gy - hh + TH * scale * 0.12;
          if (bx0 < hb.x1 && bx0 + w > hb.x0 && by0 < hb.y1 && by0 + hh > hb.y0) fadeS = HOUSE_FADE;
        }
        ctx.globalAlpha = fadeS;
        ctx.drawImage(spr, sx - w / 2, gy - hh + TH * scale * 0.12, w, hh);
        ctx.globalAlpha = 1;
      }
      const pulse = 0.5 + Math.sin(this.t * 2.4) * 0.3;
      ctx.strokeStyle = `rgba(255,215,110,${pulse})`;
      ctx.lineWidth = 2.4 * scale;
      ctx.beginPath();
      ctx.ellipse(sx, gy - 44 * scale, 16 * scale, 7 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      this.label(ctx, bd.label, sx, gy - 62 * scale, scale);
      return;
    }

    // маяк/врата: золоте кільце з променем (v8: з тінню на площі)
    this.footShadow(ctx, bd.x, bd.y, 2, 1, ox, oy, scale, 0.26);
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
      // v8: ЗРІСТ 1:1 З ГЕРОЄМ — видима висота кадру = зріст героя (TW*scale),
      // стопи на землі тайла; NPC більше не «менші в 2 рази»
      const ph = Math.floor(n.walkT) % 4;
      const frame = tintedNpcFrame(n.char, n.dir || 'F', ph, n.tint);
      this.quatDraw(ctx, sx, sy, n.char, frame, scale, 0.28);
      return;
    }
    // рольові NPC: чоловічок legend (chief/quest) або Quaternius (nasa/passenger)
    if (n.kind === 'nasa' || n.kind === 'passenger') {
      const ph = Math.floor(this.t * 1.6 + n.x) % 4;
      const frame = tintedNpcFrame(n.char || 'Suit_Male', 'F', ph, n.tint || null);
      this.quatDraw(ctx, sx, sy, n.char || 'Suit_Male', frame, scale, 0.3);
    } else {
      const FR = npcFrames();
      const role = n.kind === 'chief' ? 'guard' : n.kind === 'quest' ? 'medic' : 'trader';
      const frames = FR[role] || FR.trader;
      const ph = Math.floor(this.t * 2 + n.x) % 2;
      this.drawLegendHuman(ctx, sx, sy, frames, 'F', ph, scale, null, false);
    }
    // ім'я/маркер
    // v12: маркер лише трохи вище голови (зріст NPC тепер = зріст героя ≈ 66px @scale1)
    const HEAD = 74 * scale;
    if (n.kind === 'passenger') {
      ctx.fillStyle = '#ffd76e';
      ctx.font = `700 ${13 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('!', sx, sy - HEAD - 6 * scale);
    }
    if (n.kind === 'nasa') {
      this.label(ctx, 'НАСА', sx, sy - HEAD, scale);
    }
    if (n.name && (n.kind === 'chief' || n.kind === 'quest' || n.kind === 'citizen')) {
      this.label(ctx, n.name, sx, sy - HEAD, scale);
    }
  }

  // Рендер кадру Quaternius у ЗРОСТІ ГЕРОЯ (1:1): стопи на землі, контактна тінь
  // v12: NPC НЕ БІЛЬШІ ЗА ГЕРОЯ — видима висота = видима висота героя
  // TW*scale*(31/30) ≈ 66px @scale1 (було TW*(58/30) ≈ 124px = ~1.9×
  // вищий за героя). Поки мета не порахована — фолбек із СЕРЕДНЬОГО
  // співвідношення W/контент = 1.212 по всіх кадрах (вимір на диску):
  // тимчасова похибка висоти ±13% замість ×1.5 гігантів у перші кадри.
  quatDraw(ctx, sx, sy, char, frame, scale, shadowA = 0.28) {
    if (!frame || !frame.width) return;
    const meta = quatMetaFor(char);
    const W = frame.width;
    const H = TW * scale * (31 / 30);            // = ВИДИМА висота героя, px
    const D = H * (meta ? (W / meta.h) : 1.212);
    const feetK = meta ? (meta.feet / W) : 0.95;
    ctx.fillStyle = `rgba(0,0,0,${shadowA})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2 * scale, TW * scale * 0.2, TH * scale * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(frame, sx - D / 2, sy - feetK * D + 2 * scale, D, D);
  }

  drawPlayer(ctx, pl, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(pl.x, pl.y, ox, oy, scale);
    const FR = heroFrames();
    const firing = this.fireCd > 0.32;
    const idx = firing ? 5 : (Math.floor(this.walkPhase) % 4);
    this.drawLegendHuman(ctx, sx, sy, FR, this.heroDir, idx, scale, null, true);
  }

  /* Чоловічок «Легенда з Київа»: 16-бітовий герой legend
     v11: РОЗМІР ПОВЕРНЕНО «ЯК БУЛО» — видима висота 58/30 × TW ≈ 3.9 TH
     (v10 помилково зменшив героя замість того, щоб збільшити будівлі;
     тепер будівлі/дерева вищі за героя, а зріст героя оригінальний). */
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
