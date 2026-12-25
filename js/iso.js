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
         acceptPassenger, passengerActive, nasaDialog, nasaProgress, questProgress, mainStage } from './systems.js';
import { prompt, toast, TouchState, panelOpen, dialogOpen, openPanel, IS_TOUCH } from './ui.js';
import { BLD_POOLS, PROPS } from './iso-assets.js';
import { neoSheetsFor, NEO_PURPOSE, NEO_COUNT, NEO_QUEST_NAMES, NEO_LANDMARKS } from './iso-neo.js';
import { buildHeroFrames, buildNpcFrames } from './legend-hero.js';
import { preloadNpcSprites, tintedNpcFrame, npcFramesFor, Q_CHARS, probeNpcFrames } from './iso-npcs.js';
import { carSprite, pickCarModel, probeCarSprites } from './iso-cars.js';
import { CityAtmos, CITY_WEATHERS } from './city-atmos.js';
import { shipGLTF, probeShipSprite } from './shipfiles.js';
import { INSTITUTIONS, pickInstitutions, buildInteriorRoom, instAction, ROOM_W, ROOM_H } from './interiors.js';
import { snapInto, closeSnap, mkCanvas, imgReady, sourceHealth } from './sprite-safe.js';
import { probeCloudSprites } from './iso-clouds.js';
import { spawnWarCity, updateWar, drawWarGround, drawWarAir, warDeath } from './war.js';
// v29 СЮЖЕТ «СЕРЦЕ КОСМОСУ»: загадники, архівні термінали, інформатори,
// голоси галактик, сюжетні ланцюги й детективні справи (js/story.js)
import { spawnStoryNpcs, storyTalk, STORY_NPC_KINDS, STORY_PROMPTS, STORY_LABELS, STORY_MARKS } from './story.js';

const TW = 64, TH = 32;
const SPR = 1.5;               // базовий масштаб спрайтів (тайл 64px, сет Kenney — 32px)
// v14 МЕГАМІСТО ×2: 220 → 320 тайлів — територія міста знову вдвічі більша
// (≈2.1× площі v13). Запікання землі тримаємо ≈25 Мпс (GR 0.32), щоб
// телефони й headless-рендери не перевищували лімітів відеопам'яті.
const MAP = 320;
const BAKE = 0.32;             // масштаб запікання землі (≈25 Мпс — безпечно для телефонів)
// v29: односотовий кеш запеченої землі останнього міста (ЛЮДЕСКТОП) —
// повторний вхід у те саме місто НЕ перезапікає ~100 МБ пікселів знову.
// Місто детерміноване за seed планети — куски землі ідентичні між входами.
let GROUND_CACHE = null;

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
  // v27: перевірка imgReady — «напівзавантажений» кадр (розміри з метаданих,
  // пікселів ще нема) дав би вічну хибну мету зросту NPC
  if (!imgReady(im)) return undefined;
  const c = mkCanvas(im.width, im.height);
  const x = c.g;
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
// v19: СИНХРОНІЗОВАНО З ПАПКОЮ assets/iso — видалені користувачем ассети
// (dacha2/dacha3/cottage2_b/garage/villa_r…) більше НЕ використовуються.
// Дрібні/вузькі категорії — лише те, що реально лежить в папці.
const CAT_SMALL = ['dacha1', 'attic', 'shop1', 'shop2', 'moderna', 'pech_villa'];
const CAT_SMALL_NARROW = ['dacha1', 'attic', 'shop1', 'shop2', 'pech_villa'];
const CAT_WIDE_DACHA = ['dacha1', 'pech_villa'];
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
// v19: ПУЛИ СИНХРОНІЗОВАНО З ПАПКОЮ assets/iso — жодної категорії, якої
// більше немає на диску (видалені користувачем cottage2_b/dacha2/dacha3/
// factory/garage/hangar/ind_hangar/magazin/hist4/tec_hall/villa_r/
// warehouse_b/depo_m замінені на сусідні існуючі категорії).
const DISTRICT_POOLS = {
  core: ['tower16', 'obol_tower', 'glass', 'moderna', 'admin4', 'admin3', 'kpi_block', 'holos_tower', 'buscenter'],
  residential: ['khrus', 'panel9', 'panel14', 'panel15', 'khrus3', 'left_panel', 'solom_stal', 'dacha1', 'attic', 'moderna'],
  downtown: ['tower16', 'obol_tower', 'glass', 'moderna', 'admin4', 'admin3', 'kpi_block', 'holos_tower'],
  // промзона — об'ємні цегляні/сталеві корпуси + панельні блоки
  industrial: ['solom_stal', 'zhek', 'stalin', 'kpi_block', 'left_panel', 'panel9b'],
  market: ['shop1', 'shop2', 'market', 'mall', 'rinok', 'podil_merch', 'buscenter'],
  civic: ['admin3', 'admin4', 'school', 'clinic', 'gym', 'kdg', 'holos_tower', 'mall', 'buscenter'],
  oldtown: ['hist2', 'hist3', 'hist2b', 'old_manor', 'khres_grand', 'podil_merch', 'pech_villa', 'stalin'],
  suburb: ['dacha1', 'attic', 'pech_villa', 'old_manor', 'stalin', 'solom_stal', 'khrus3', 'moderna'],
  farm: ['dacha1', 'attic', 'pech_villa', 'solom_stal', 'khrus3'],
};
// назви районів українською — для підказок NPC/телефона (де шукати людину)
export const DISTRICT_NAMES = {
  core: 'центрі (ядро-даунтаун)', residential: 'спальному районі',
  downtown: 'даунтауні (вежі)', industrial: 'промзоні', market: 'ринковому кварталі',
  civic: 'громадському кварталі', oldtown: 'старому місті', suburb: 'садовому передмісті', farm: 'околицях-садах',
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
    // v27: міряльний канвас — CPU-заякорений (mkCanvas), і міряємо ЛИШЕ
    // готове джерело: «напівзавантажений» <img> дав би вічну хибну висоту
    // контенту (будинки назавжди мінімального зросту)
    if (!imgReady(spr)) return spr.height;
    const c = mkCanvas(spr.width, spr.height);
    const x = c.g;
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

// v27: ЗДОРОВ'Я КУСКА ЗЕМЛІ (для вотчдога). Земля — суцільно непрозорий канвас,
// тому sourceHealth («opaque») для неї — НОРМА. Здорову землю перевіряємо за
// колірною розмаїтістю: тайли ґрунту/дороги/тротуари/розмітка дають десятки
// квантованих кольорів; деградований кусок (GPU-евікція) — одну бліду плашку.
function groundChunkHealthy(src) {
  try {
    if (!src || !src.width || !src.height) return false;
    const N = 48;
    const c = mkCanvas(N, N);
    c.g.drawImage(src, 0, 0, N, N);
    const d = c.g.getImageData(0, 0, N, N).data;
    const seen = new Set();
    for (let i = 0; i < N * N; i++) {
      const r = d[i * 4] & 0xF0, g2 = d[i * 4 + 1] & 0xF0, b = d[i * 4 + 2] & 0xF0;
      seen.add((r << 8) | (g2 << 4) | b);
      if (seen.size >= 12) return true;   // розмаїтість є — кусок живий
    }
    return false;   // менше 12 кольорів — земля деградувала в суцільну плашку
  } catch (e) { return true; }   // перевірка не вдалась — не вважати деградацією
}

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
const IMG = {};                 // name -> Image (у завантаженні) | CPU-канвас (після)
const TINTED = {};              // `${seed}:${name}` -> canvas

// v27: переносить пікселі готового <img> у CPU-заякорений канвас (mkCanvas).
// Сирі <img> більше НІКОЛИ не малюються напряму: бекінг-стора зображення на
// GPU може бути викинута без відновлення (мобільний Chrome) — drawImage тоді
// малює суцільну бліду плашку замість вмісту («білі прямокутники»). Пікселі
// в системній пам'яті не евіктуються — джерело стає вічним і стабільним.
function anchorToCpu(im) {
  try {
    const c = mkCanvas(im.naturalWidth || im.width, im.naturalHeight || im.height);
    c.g.imageSmoothingEnabled = false;
    c.g.drawImage(im, 0, 0);
    return c;
  } catch (e) { return im; }   // старі браузери — лишається <img> (гарда imgReady далі страхує)
}

function loadImageIn(name, dir) {
  const key = dir + ':' + name;
  if (IMG[key] !== undefined) return IMG[key];
  const im = new Image();
  IMG[key] = im;
  // v27: після завантаження пікселі одразу переносяться в CPU-канвас —
  // далі скрізь малюється тільки стабільне джерело (ніколи не «бліде»)
  im.onload = () => { IMG[key] = anchorToCpu(im); };
  // v21: спрайти сконвертовані у .webp (-80% ваги); фолбек на .png
  im.onerror = () => {
    if (!im.dataset.fb) {
      im.dataset.fb = '1';
      im.src = './assets/' + dir + '/' + name + '.png';
    } else {
      IMG[key] = null;
    }
  };
  im.src = './assets/' + dir + '/' + name + '.webp';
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
  // v27: ГАРДА ГОТОВНОСТІ ПІКСЕЛІВ — тінт будуємо ЛИШЕ з повністю завантаженої
  // картинки (complete && naturalWidth > 0 / CPU-канвас). Стара перевірка
  // (!im.width) пропускала «напівзавантажений» <img> (розміри вже з метаданих,
  // тіла ще нема) → drawImage малював порожньо → multiply заливав ВЕСЬ канвас
  // блідим тінтом планети → destination-in не вирізав альфу → у TINTED
  // НАЗАВЖДИ запікався суцільний «білий прямокутник» розміру будівлі.
  // Поки ассет не готовий — будівля просто ще не намальована (без плашки),
  // і з'являється одразу щойно файл догрузився.
  if (!imgReady(im)) return null;
  // v20e: ключ за КОЛЬОРОМ тінту, а не за seed планети — результат малюється
  // лише з planet.tint, тож планети одного біома честно діляться кешем
  // (піксель-в-піксель той самий результат). Кеш обмежений кількістю
  // біомів замість кількості відвіданих планет — без евікції.
  const key = lighten(planet.tint, 0.62) + ':' + name;
  if (TINTED[key] !== undefined) return TINTED[key];
  // v27: CPU-заякорений тінт (mkCanvas) — не деградує на GPU навіть довгими сесіями
  const c = mkCanvas(im.width, im.height);
  const x = c.g;
  x.drawImage(im, 0, 0);
  const tint = lighten(planet.tint, 0.62);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = tint;
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'source-over';
  TINTED[key] = c;
  snapInto(TINTED, key);   // v20: знімок — будівлі/пропси не деградують у «білі квадрати»
  return c;
}
function neoImage(name) {
  // КІБЕРПАНКОВІ АСЕТИ v7 — БЕЗ тінтування планети: кольори рівно як на превью
  // v26: квест-локації війни (Беллум) — руїни з assets/iso без тінту
  return loadImageIn(name, name.startsWith('bld_') ? 'iso' : 'neo');
}
function turretSprite(name, planet) {
  const im = loadTurretSprite(name);
  if (!imgReady(im)) return null;   // v27: та сама гарда готовності пікселів
  const key = 'tw:' + lighten(planet.tint, 0.8) + ':' + name;
  if (TINTED[key] !== undefined) return TINTED[key];
  const c = mkCanvas(im.width, im.height);   // v27: CPU-заякорений тінт
  const x = c.g;
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = lighten(planet.tint, 0.8);
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(im, 0, 0);
  TINTED[key] = c;
  snapInto(TINTED, key);   // v20: турелі — та сама защита від «білих квадратів»
  return c;
}

// ============================================================
export class IsoWorld {
  constructor() {
    this.canvas = document.getElementById('iso-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.dprK = 2;   // v27: DPR-фактор канваса (уточнюється в resize) — база для масштабу камери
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
    this.gangs = [];             // v19: банди міста (3-4 бійці, нападають)
    this.drones = [];            // v19: амбієнтні цивільні дрони над містом
    this.captain = null;         // v19: капітан, якого шукають у місті
    this.torch = false;          // v19: ліхтарик (вмикається вночі)
    this.swordCd = 0;            // v19: перезарядка удару мечем
    this.swing = 0;              // v19: анімація замаху мечем
    this.taxi = null;            // v19: таксі {st, car, dest, cost}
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
    // v20d: захист від подвійного входу — якщо місто вже активне (наприклад,
    // швидкий повторний land після відновлення сейву), спершу коректно гасимо
    if (this.active) this.exit();
    this.planet = p;
    // v26: чи це місто галактики війни (Беллум) — руїни, фронт, дим
    const isBellum = p.galaxy === 'bellum';
    ensureAssets(p);
    preloadNpcSprites();
    const rnd = mulberry(hashStr(planetId) ^ 0x4E9B2C71);   // v23: нова сіль — ВСІ світи перегенеровано: квартали різних розмірів, парки, гори

    const tiles = new Uint8Array(MAP * MAP);       // 0 ґрунт, 1 гора, 2 hazard, 3 дорога, 4 тротуар
    const roadDir = new Uint8Array(MAP * MAP);     // 1 гориз (W-E), 2 верт (N-S), 3 обидва
    // v28: масив variant заповнювався 102 400 значень і НІКОЛИ не читався —
    // алеrnd() тут споживається детерміновано, тому лишаємо споживання,
    // прибираємо лише 200 КБ алокації на кожну посадку
    for (let i = 0; i < MAP * MAP; i++) rnd();

    const cx = MAP / 2, cy = MAP / 2;
    this.cx = cx; this.cy = cy;

    // ---------- v22: ПРОФІЛЬ МІСТА — кожен світ має ВЛАСНИЙ план ----------
    // 4 архітектури мегаполісів: «квартальна сітка», «радіальний» (щільний
    // центр + широкі проспекти), «двійне місто» (два ядра-даунтауни),
    // «стрічкове» (гігантський бульвар крізь усе місто). Космодром — свій
    // напрямок (8 сторін) і свій радіус у кожному місті. Карпатія та
    // альпійські світи — ГІРСЬКЕ СЕЛО: хати-садиби, гщі смерек, річки й хребти.
    const isVillage = p.galaxy === 'carpatia' || p.type === 'alpine';
    this.cityVillage = isVillage;
    // v24: КАРПАТІЯ/альпійські світи — НЕ місто, а ДИКИЙ СВІТ у стилі
    // legend2_v2 (другої частини): хребти гір, щільні хащі смерек, річки,
    // полонини і МАЛО сіл. Міську сітку (дороги/квартали/вежі) не будуємо
    // взагалі — села стоять у долинах, космодром ґрунтовий на околиці.
    if (isVillage) {
      this.enterVillage(p, rnd, planetId);
      return;
    }
    // v23: 6 АРХІТЕКТУР мегаполісів (+метрополіс і садове місто) —
    // більше варіантів міста: кожен архетип = свій крок сітки, свої радіуси,
    // свій баланс забудови/зелені
    const ARCHS = ['quarters', 'radial', 'twin', 'ribbon', 'metropolis', 'garden'];
    this.archetype = isVillage ? 'village' : ARCHS[hashStr(planetId + '#arch') % ARCHS.length];
    // поворот секторів районів — у кожного міста своя орієнтація кварталів
    this.quadRot = isVillage ? Math.PI / 4 : Math.floor(rnd() * 4) * (Math.PI / 2);
    const STEPSETS = {
      quarters: [[13, 14, 16], [13, 14, 16]],
      radial:   [[10, 11, 12], [17, 19, 21]],
      twin:     [[12, 13], [12, 13]],
      ribbon:   [[15, 17], [12, 13]],
      metropolis: [[9, 10, 11], [9, 10, 11]],
      garden:   [[15, 17, 19], [15, 17, 19]],
      village:  [[10, 11, 12], [10, 11, 12]],
    };
    const stset = STEPSETS[this.archetype] || STEPSETS.quarters;
    this.stepX = stset[0][Math.floor(rnd() * stset[0].length)];
    this.stepY = stset[1][Math.floor(rnd() * stset[1].length)];
    this.step = this.stepX;
    const CORESET = { quarters: [30, 38], radial: [46, 56], twin: [24, 30], ribbon: [26, 34], metropolis: [58, 72], garden: [24, 32], village: [0, 0] };
    const cr = CORESET[this.archetype] || CORESET.quarters;
    this.coreR = cr[0] + rnd() * (cr[1] - cr[0]);
    this.midR = (this.archetype === 'radial' ? 66 : 58) + rnd() * 24;
    this.farmR = 118 + rnd() * 36;
    this.mainW = this.archetype === 'ribbon' ? 6 : this.archetype === 'radial' ? 5 : 4;
    // «двійне місто»: друге ядро зміщене від першого
    if (this.archetype === 'twin') {
      const ta = rnd() * Math.PI * 2;
      this.twinC = { x: cx + Math.cos(ta) * 30, y: cy + Math.sin(ta) * 30 };
    }

    // ---------- v22: гори — кільце по краях + хребти в передгір'ях ----------
    // щільність за біомом: Карпатія/альпійські — гірські краї, пустелі —
    // поодинокі останці, кристали/аномалії — майже плоскі
    // v23: ГОР БІЛЬШЕ — видимі з міста, а не тільки десь на обрії
    const MT_BY_TYPE = { alpine: 2.0, jungle: 1.1, rocky: 1.0, ice: 1.1, volcanic: 0.9, desert: 0.8, military: 0.8, ancient: 0.7, ocean: 0.7, terran: 0.95, algorithm: 0.8 };
    const mtK = isVillage ? 2.0 : (MT_BY_TYPE[p.type] || 0.6);
    const blobCount = 44 + Math.round(34 * mtK);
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
    // v22: гірські хребти в передгір'ях — гребені, що тягнуться через околиці
    // (Карпатія: хащі між хребтами; мегаполіси: околиця упирається в гори)
    if (mtK >= 0.6) {
      const nRidge = isVillage ? 3 + Math.floor(rnd() * 3) : 2 + Math.floor(rnd() * 3);
      for (let rg = 0; rg < nRidge; rg++) {
        const a0 = rnd() * Math.PI * 2;
        const r0 = 118 + rnd() * 104;   // v23: хребти ближче до міста — видно з кварталів
        let bx = cx + Math.cos(a0) * r0, by = cy + Math.sin(a0) * r0;
        const da = a0 + (rnd() < 0.5 ? Math.PI / 2 : -Math.PI / 2) + (rnd() - 0.5) * 0.55;
        const n = 4 + Math.floor(rnd() * 6);
        for (let s = 0; s < n; s++) {
          bx += Math.cos(da) * (9 + rnd() * 7); by += Math.sin(da) * (9 + rnd() * 7);
          if (bx < 24 || by < 24 || bx > MAP - 24 || by > MAP - 24) break;
          const br2 = 3 + rnd() * 5;
          for (let x = Math.max(0, Math.floor(bx - br2)); x <= Math.min(MAP - 1, Math.ceil(bx + br2)); x++) {
            for (let y = Math.max(0, Math.floor(by - br2)); y <= Math.min(MAP - 1, Math.ceil(by + br2)); y++) {
              if (Math.hypot(x - bx, y - by) < br2) tiles[y * MAP + x] = 1;
            }
          }
        }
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

    // ---------- АРХІТЕКТУРА ПЛАНУВАННЯ v22 — профіль обрано вище ----------
    // крок сітки, радіуси й ширина головної алеї — свій для кожного міста.
    // Ширина вулиць залежить від зони: головна алея MAIN_W (4-6 тайлів),
    // бульвари ядра 4, проспекти 3, звичайні вулиці 2 по передмістю.
    this.avEvery = 2 + Math.floor(rnd() * 2);      // кожен 2-й/3-й ряд — проспект
    this.avAxis = rnd() < 0.5 ? 'x' : 'y';        // проспекти тримають одну вісь
    const CORE_R = Math.round(this.coreR);        // радіус ядра-даунтауна (своїй для архетипу)
    const MID_R = Math.round(this.midR);          // радіус кільця класичної сітки
    const MAIN_W = this.mainW;
    const roadTiles = [];
    const layRoad = (x, y) => {
      if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return;
      const i = y * MAP + x;
      if (tiles[i] === 1) tiles[i] = 0;
      tiles[i] = 3;
      roadTiles.push({ x, y });
    };
    // лінії сітки: головна алея завжди проходить крізь центр (cx-1..cx+1)
    // ---------- v23: КВАРТАЛИ РІЗНИХ РОЗМІРІВ ----------
    // Раніше крок сітки був ОДНИМ числом по осі → усі квартали однакові.
    // Тепер кожен проміжок між вулицями тягнеться з набору архетипу:
    // вузькі стрічки 8-10 тайлів, стандартні 12-16 і МАКРО-квартали 20-32
    // (під парк/маєток/завод). Послідовності X і Y НЕЗАЛЕЖНІ → квартали
    // виходять і широкі (горизонтальні), і витягнуті (вертикальні),
    // і жодних однакових квадратів.
    const GAPSETS = {
      quarters:   [9, 11, 13, 14, 16, 18, 21, 26],
      radial:     [9, 10, 11, 13, 15, 17, 20, 25],
      twin:       [8, 10, 12, 13, 15, 18, 22],
      ribbon:     [10, 12, 14, 16, 19, 23, 28],
      metropolis: [8, 9, 10, 11, 12, 14, 17],
      garden:     [11, 13, 15, 17, 20, 25, 31],
      village:    [9, 10, 11, 12, 14, 17],
    };
    const mkLines = (center, axis) => {
      const gaps = GAPSETS[this.archetype] || GAPSETS.quarters;
      const pickGap = () => gaps[Math.floor(rnd() * gaps.length)];
      // кожен 4-й проміжок — МАКРО (великий квартал), кожен 3-й — МІКРО
      // (вузька стрічка): чергування і дає «горизонтальні 2 вертикальні»
      const nextGap = (i) => {
        let g = pickGap();
        const r = rnd();
        if (i % 4 === 2 && r < 0.8) g = Math.round(g * 1.8 + 5);
        else if (i % 3 === 1 && r < 0.5) g = Math.max(8, Math.round(g * 0.62));
        return g;
      };
      const arr = [];
      let idx = 0;
      const pushLine = (g) => {
        if (g < 8 || g > MAP - 10) return false;
        const d = Math.abs(g + 1 - center);       // відстань лінії від центру міста
        const main = d <= 2;
        const av = !main && (idx % this.avEvery === 0) === (this.avAxis === axis);
        let w;
        if (main) w = MAIN_W;
        else if (d < CORE_R) w = 4;
        else if (d < MID_R) w = av ? 3 : 2;
        else w = 2;
        arr.push({ p: g, w });
        idx++;
        return true;
      };
      // головна алея крізь центр (як і було), далі — проміжки змінної ширини
      pushLine(center - 1);
      let up = center - 1 + MAIN_W + nextGap(idx), dn = center - 1 - nextGap(idx + 1);
      let iu = idx + 2, idd = idx + 3, guard = 260;
      while (guard-- > 0) {
        let moved = false;
        if (up <= MAP - 10) { const g = up; up += nextGap(iu); iu++; if (pushLine(g)) moved = true; }
        if (dn >= 8)        { const g = dn; dn -= nextGap(idd); idd++; if (pushLine(g)) moved = true; }
        if (!moved) break;
      }
      arr.sort((a, b) => a.p - b.p);
      return arr;
    };
    const linesX = mkLines(cx, 'x');
    const linesY = mkLines(cy, 'y');
    for (const L of linesX) for (let y = 6; y < MAP - 6; y++) for (let k = 0; k < L.w; k++) layRoad(L.p + k, y);
    for (const L of linesY) for (let x = 6; x < MAP - 6; x++) for (let k = 0; k < L.w; k++) layRoad(x, L.p + k);
    // КВАРТАЛИ — прямокутники між сусідніми лініями вулиць
    // v23: мін 4 тайли — вузькі стрічки теж стають кварталами (зелені),
    // а не пустим ґрунтом між дорогами
    const blocks = [];
    for (let i = 0; i < linesX.length - 1; i++) {
      for (let j = 0; j < linesY.length - 1; j++) {
        const x0 = linesX[i].p + linesX[i].w, x1 = linesX[i + 1].p - 1;
        const y0 = linesY[j].p + linesY[j].w, y1 = linesY[j + 1].p - 1;
        if (x1 - x0 + 1 >= 4 && y1 - y0 + 1 >= 4) blocks.push({ x0, y0, x1, y1 });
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

    // ---------- v22: РІЧКИ — звивисті водні смуги крізь передгір'я ----------
    // Карпатія: 2-3 гірські річки від краю світу до села (Черемош-стиль);
    // водні біоми (океан, вода, льодники) — 1-2 русла. Дороги лишаються
    // (мости), будівлі/NPC/вузли річку оминувают — вони ставляться тільки
    // на ґрунт. Русло = hazard-тайл біома: в альпійському — «гірська річка».
    const waterHaz = { alpine: 3, ocean: 2, terran: 2, ice: 1 };
    const riverN = isVillage ? (2 + (rnd() < 0.55 ? 1 : 0)) : (waterHaz[p.type] || 0);
    this.riverTiles = 0;
    for (let rv = 0; rv < riverN; rv++) {
      const sideEdge = Math.floor(rnd() * 4);
      let rx, ry, ang;
      if (sideEdge === 0) { rx = rnd() * MAP; ry = 6; ang = Math.PI / 2 + (rnd() - 0.5) * 0.7; }
      else if (sideEdge === 1) { rx = MAP - 6; ry = rnd() * MAP; ang = Math.PI + (rnd() - 0.5) * 0.7; }
      else if (sideEdge === 2) { rx = rnd() * MAP; ry = MAP - 6; ang = -Math.PI / 2 + (rnd() - 0.5) * 0.7; }
      else { rx = 6; ry = rnd() * MAP; ang = (rnd() - 0.5) * 0.7; }
      const rw = 1 + Math.round(rnd());               // ширина 1-2 тайли
      for (let s = 0; s < 620; s++) {
        ang += (rnd() - 0.5) * 0.36;
        if (rnd() < 0.05) ang += (rnd() < 0.5 ? 0.5 : -0.5);
        rx += Math.cos(ang); ry += Math.sin(ang);
        if (rx < 3 || ry < 3 || rx >= MAP - 3 || ry >= MAP - 3) break;
        if (Math.hypot(rx - cx, ry - cy) < (isVillage ? 116 : 132)) break;   // не тоне в центрі
        for (let ox2 = 0; ox2 <= rw; ox2++) {
          const wx = Math.round(rx + Math.cos(ang + Math.PI / 2) * ox2);
          const wy = Math.round(ry + Math.sin(ang + Math.PI / 2) * ox2);
          if (wx < 2 || wy < 2 || wx >= MAP - 2 || wy >= MAP - 2) continue;
          const i2 = wy * MAP + wx;
          if (tiles[i2] === 3 || tiles[i2] === 1) continue;   // мости й скелі не підрізаємо
          if (tiles[i2] === 2) continue;
          tiles[i2] = 2; this.riverTiles++;
        }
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
    // v28: раніше gangs/drones/taxi/pad/_cqAnchors скидались тільки в enterVillage().
    // Через це місто-А «протікало» в місто-Б: бійці банд продовжували бігати
    // й агресити біля спавна, привид таксі блокував виклик нового, корабель
    // малювався на космодромі ПОПЕРЕДНЬОГО міста, квест-анкери вели у чужі квартали.
    this.gangs = [];
    this.drones = [];
    this.taxi = null;
    this.pad = null;          // кеш космодрому — обов'язково скинути (малювався зі старого міста)
    this._cqAnchors = null;   // анкери міських квестів
    this._staticDepth = null; // відсортований список статичних об'єктів (v28)
    this._rmCache = null;     // кеш спрайтів дорожньої розмітки (v28)
    this._tileCache = null;   // v29: кеш спрайтів тайлів — tiles/biome інші

    const used = new Set();
    const tileFree = (x, y) => {
      const i = y * MAP + x;
      return tiles[i] !== 1 && tiles[i] !== 3 && tiles[i] !== 2 && !used.has(x + ':' + y);
    };

    // ---------- КОСМОДРОМ — ОКРЕМИЙ РАЙОН МІСТА (v6 → v22) ----------
    // ---------- v22: КОСМОДРОМ — СВІЙ НАПРЯМОК У КОЖНОГО МІСТА ----------
    // 8 сторін (N/NE/E/SE/S/SW/W/NW) за хешем планети + свій радіус:
    // у мегаполісі — біля центру, у карпатському селі — на околиці
    // (ґрунтовий аеродром за останніми хатами). Площа маяка — навпроти.
    const padA = hashStr(planetId + '#pad') % 8 * (Math.PI / 4) + (rnd() - 0.5) * 0.5;
    const padR = isVillage ? 62 + rnd() * 30 : 15 + rnd() * 15;
    const pdx = Math.cos(padA), pdy = Math.sin(padA);
    const minArea = isVillage ? 55 : 88;
    const pickZone = (dxz, dyz, maxR, dist) => {
      let best = null, bd2 = Infinity;
      for (const b of blocks) {
        const bxc = (b.x0 + b.x1) / 2, byc = (b.y0 + b.y1) / 2;
        if (Math.hypot(bxc - cx, byc - cy) > (maxR || 46)) continue;
        const area = (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1);
        if (area < minArea) continue;
        const d = Math.hypot(bxc - (cx + dxz * (dist || 20)), byc - (cy + dyz * (dist || 20)));
        if (d < bd2) { bd2 = d; best = b; }
      }
      return best;
    };
    const padBlock = pickZone(pdx, pdy, isVillage ? 100 : 52, padR)
      || pickZone(pdx * 0.6, pdy * 0.6, 44, 16)
      || blocks[Math.floor(blocks.length / 2)] || null;
    const plazaBlock = pickZone(-pdx, -pdy, isVillage ? 80 : 52, padR)
      || pickZone(-pdx * 0.6, -pdy * 0.6, 44, 16)
      || blocks[0] || null;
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

    // ---------- v22: ЛІС УСЕРЕДИНІ МІСТА — гаї, гщі й смерекові ряди ----------
    // локальна перевірка «чистих зон» (апрон космодрому і площа) — рано,
    // щоб гаї не лізли на бетон
    const inZonesEarly = (x, y) =>
      (padBlock && x >= padBlock.x0 - 1 && x <= padBlock.x1 + 1 && y >= padBlock.y0 - 1 && y <= padBlock.y1 + 1) ||
      (plazaBlock && x >= plazaBlock.x0 - 1 && x <= plazaBlock.x1 + 1 && y >= plazaBlock.y0 - 1 && y <= plazaBlock.y1 + 1);
    // Карпатія: 12-15 гщів смерек КРІЗЬ усе село (між хатами й річками);
    // джунглі — 8-11 гаїв; терранські/океанічні — 5-7 парків; скельні
    // світи — 2-4 ластівкові гаї. Гай займає тайли (used) — забудова,
    // дороги й вузли його оминувают: ліс росте там, де його не зрубали.
    const TREE_VILLAGE = ['pine', 'pine', 'tree_o', 'tree_o2', 'tree_lime', 'bush'];
    const TREE_JUNGLE = ['tree_o', 'tree_lime', 'tree_willow', 'bush'];
    const TREE_CITY = ['tree_o', 'tree_park', 'tree_lime', 'tree_chestnut', 'bush'];
    let treePool = TREE_CITY;
    if (isVillage) treePool = TREE_VILLAGE;
    else if (p.type === 'jungle') treePool = TREE_JUNGLE;
    else {
      // v26: у Беллумі гаї вигоріли — мертві дерева та кущі
      const own = p.galaxy === 'bellum'
        ? ['war_deadtree', 'war_deadtree', 'bush'].filter(nm => PROPS.includes(nm))
        : (p.props || []).filter(nm => PROPS.includes(nm) && (nm.startsWith('tree_') || nm === 'pine'));
      if (own.length >= 2) treePool = own;
    }
    const groveTree = (nm, x, y, tall) => {
      if (!PROPS.includes(nm)) return;
      used.add(x + ':' + y);
      const spr = tinted(nm, p);
      const sprH = spr && spr.height ? spr.height : 64;
      const target = tall ? (5.2 + rnd() * 3.2) : (2.6 + rnd() * 1.6);
      this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s: target * (TH / SPR) / sprH, treeTarget: target });
    };
    const groveCount = isVillage ? 9 + Math.floor(rnd() * 3)
      : p.type === 'jungle' ? 8 + Math.floor(rnd() * 4)
      : (p.type === 'terran' || p.type === 'ocean') ? 5 + Math.floor(rnd() * 3)
      : 2 + Math.floor(rnd() * 3);
    for (let gv = 0; gv < groveCount; gv++) {
      let gx2 = 0, gy2 = 0, gok2 = false;
      for (let tr = 0; tr < 30 && !gok2; tr++) {
        const a2 = rnd() * Math.PI * 2;
        const rr2 = isVillage ? 18 + rnd() * 152 : 44 + rnd() * 152;
        gx2 = Math.round(cx + Math.cos(a2) * rr2); gy2 = Math.round(cy + Math.sin(a2) * rr2);
        if (gx2 < 6 || gy2 < 6 || gx2 >= MAP - 6 || gy2 >= MAP - 6) continue;
        if (inZonesEarly(gx2, gy2)) continue;
        if (tiles[gy2 * MAP + gx2] !== 0 || used.has(gx2 + ':' + gy2)) continue;
        if (!isVillage && Math.hypot(gx2 - px, gy2 - py) < 24) continue;   // не над апроном
        gok2 = true;
      }
      if (!gok2) continue;
      const gr = 3.5 + rnd() * (isVillage ? 5.5 : 4);
      const density = isVillage ? 0.5 : 0.5;
      for (let x = Math.floor(gx2 - gr); x <= Math.ceil(gx2 + gr); x++) {
        for (let y = Math.floor(gy2 - gr); y <= Math.ceil(gy2 + gr); y++) {
          if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) continue;
          if (Math.hypot(x - gx2, y - gy2) > gr) continue;
          if (tiles[y * MAP + x] !== 0 || used.has(x + ':' + y)) continue;
          if (rnd() > density) continue;
          groveTree(treePool[Math.floor(rnd() * treePool.length)], x, y, true);
          // підлісок — кущ під деревом (Карпатія: гущавня між смереками)
          if (isVillage && rnd() < 0.4 && PROPS.includes('bush')) {
            const bx2 = x + (rnd() < 0.5 ? -1 : 1), by2 = y + (rnd() < 0.5 ? -1 : 1);
            if (bx2 >= 2 && by2 >= 2 && bx2 < MAP - 2 && by2 < MAP - 2 &&
                tiles[by2 * MAP + bx2] === 0 && !used.has(bx2 + ':' + by2)) {
              groveTree('bush', bx2, by2, false);
            }
          }
        }
      }
    }

    // ---------- ІНСТИТУЦІЇ (заходимо всередину [E]) ----------
    // v19: «ВСЕ В ЦЕНТРІ» ВИПРАВЛЕНО. На площі лишається максимум 2
    // інституції; решта РОЗКИДАЄТЬСЯ ПО РАЙОНАХ (старе місто, даунтаун,
    // промзона, ринок, передмістя) — у кожного району свій анкор, і місто
    // має сенс обстежувати. Плюс у кожному районі — ВИЗНАЧНЕ МІСЦЯ (POI)
    // з пропсами: ринкова площа, машинний двір, стара площа, парк, сад…
    const instIds = pickInstitutions(p, rnd, hasNasa);
    const instSlots = [];
    if (plazaC) instSlots.push([bx - 5, by - 3], [bx + 4, by - 3]);   // тільки 2 слоти на площі
    const DISTRICT_ANGLES = { oldtown: -2.35, downtown: -0.78, industrial: 0.78, market: 2.35, core: -1.57 };
    const districtAnchor = (district) => {
      const r = district === 'core' ? 16 : 50;
      const a = DISTRICT_ANGLES[district] !== undefined ? DISTRICT_ANGLES[district] : rnd() * Math.PI * 2;
      return { x: Math.round(cx + Math.cos(a) * r), y: Math.round(cy + Math.sin(a) * r) };
    };
    // анкор-план розкидання: інституції отримують РІЗНІ райони
    const instDistricts = ['oldtown', 'market', 'industrial', 'downtown', 'suburb', 'core', 'oldtown', 'market'];
    // POI — визначні місця районів (телефон → МІСЦЯ, таксі, навігація)
    this.pois = [];
    const POI_DEFS = [
      { d: 'market',    name: 'Ринкова площа',    desc: 'Під наметами — кристали з полів, тепличні фрукти й шум аукціонів. Центр торгівлі міста.', props: ['awning_r', 'crate2', 'bench_r', 'park_lamp'] },
      { d: 'industrial',name: 'Машинний двір',    desc: 'Преси, конвеєри й парові труби. Тут лагодять гондоли вантажників і тестують нові сплави.', props: ['fmachine', 'fpipe_h', 'tank', 'crate3'] },
      { d: 'oldtown',   name: 'Стара площа',      desc: 'Колонки перших колоністів і фонтан, що працює від геотермального ядра. Тихо і велично.', props: ['bcolumn', 'fountain', 'bench_r', 'tree_o'] },
      { d: 'downtown',  name: 'Голо-променад',    desc: 'Голографічні вітрини корпорацій і вежі з вічним світлом. Місто показує, чим воно гордиться.', props: ['fscreen', 'bcolumn', 'bench_r'] },
      { d: 'suburb',    name: 'Садовий парк',     desc: 'Гойдалки, фонтанчик і алея під каштанами. Найтихіше місце на планеті після настання ночі.', props: ['playground', 'bench_r', 'flowerbed', 'tree_park', 'park_lamp'] },
      { d: 'farm',      name: 'Фермерський сад',  desc: 'Ряди дерев і кущів — гібриди під місцеве сонце. Дахи дач тут укриті сонячними листами.', props: ['tree_o2', 'bush', 'flowerbed', 'fence_park'] },
    ];
    const placePoiSpot = (ax, ay) => {
      // шукаємо чисту пляму 3×3 (ґрунт, без доріг/гір/зайнятих тайлів)
      for (let rr = 0; rr < 20; rr++) {
        for (let tr = 0; tr < (rr ? 10 : 1); tr++) {
          const a = rnd() * Math.PI * 2;
          const x = Math.round(ax + Math.cos(a) * rr);
          const y = Math.round(ay + Math.sin(a) * rr);
          if (x < 4 || y < 4 || x >= MAP - 4 || y >= MAP - 4) continue;
          if (inZonesEarly(x, y)) continue;
          let free = true;
          for (let ix = -1; ix <= 1 && free; ix++) for (let iy = -1; iy <= 1 && free; iy++) {
            const i2 = (y + iy) * MAP + (x + ix);
            if (tiles[i2] !== 0 || used.has((x + ix) + ':' + (y + iy))) free = false;
          }
          if (!free) continue;
          return { x, y };
        }
      }
      return null;
    };
    for (const def of POI_DEFS) {
      const an = districtAnchor(def.d);
      const spot = placePoiSpot(an.x, an.y);
      if (!spot) continue;
      clearArea(spot.x, spot.y, 1);
      used.add(spot.x + ':' + spot.y);
      this.buildings.push({ kind: 'poi', x: spot.x, y: spot.y, label: def.name.toUpperCase(), poiDesc: def.desc });
      this.pois.push({ x: spot.x + 0.5, y: spot.y + 0.5, name: def.name, desc: def.desc, district: def.d });
      // декор визначного місця: 3-5 пропсів навколо
      // v26: у місті війни «визначні місця» також без зелені
      const propsOk = isBellum
        ? ['war_rubble', 'war_deadtree', 'war_hedgehog', 'war_sandbag', 'war_block'].filter(pr => PROPS.includes(pr))
        : def.props.filter(pr => PROPS.includes(pr));
      const nP = 3 + Math.floor(rnd() * 3);
      for (let i2 = 0; i2 < nP && propsOk.length; i2++) {
        const ox2 = Math.round((rnd() - 0.5) * 4), oy2 = Math.round((rnd() - 0.5) * 4);
        const px2 = spot.x + ox2, py2 = spot.y + oy2;
        if (px2 < 2 || py2 < 2 || px2 >= MAP - 2 || py2 >= MAP - 2) continue;
        if (used.has(px2 + ':' + py2) || tiles[py2 * MAP + px2] !== 0) continue;
        used.add(px2 + ':' + py2);
        const nm = propsOk[Math.floor(rnd() * propsOk.length)];
        this.decor.push({ name: nm, x: px2 + 0.5, y: py2 + 0.5, s: nm.startsWith('tree_') ? 1.15 : 0.8 + rnd() * 0.25, treeTarget: nm.startsWith('tree_') ? 4.8 : null });
      }
    }
    let slotIdx = 0;
    let instIdx = 0;
    for (const iid of instIds) {
      const def = INSTITUTIONS[iid];
      let placed = false;
      // 1) максимум 2 слоти на площі визначних місць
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
        this.institutions.push({ instId: iid, x: sx3, y: sy3, district: 'core' });
        placed = true;
      }
      // 2) решта — БІЛЯ АНКОРІВ РАЙОНІВ (по одному-двох на район):
      // інституції живуть у кварталах, а не юрбляться в центрі
      const targetDistrict = instDistricts[instIdx % instDistricts.length];
      instIdx++;
      const an2 = districtAnchor(targetDistrict);
      for (let tr = 0; tr < 90 && !placed; tr++) {
        const a = rnd() * Math.PI * 2;
        const rr = tr < 45 ? rnd() * 18 : 10 + rnd() * 40;   // спершу біля анкора, потім ширше
        const x = Math.round((tr < 45 ? an2.x : cx) + Math.cos(a) * rr);
        const y = Math.round((tr < 45 ? an2.y : cy) + Math.sin(a) * rr);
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
        this.institutions.push({ instId: iid, x, y, district: targetDistrict });
        placed = true;
      }
    }

    // ---------- ЖИТЛОВІ/ФУНКЦІОНАЛЬНІ КВАРТАЛИ ----------
    // v22: КОНЦЕНТРИЧНІ ЗОНИ зі СВОЇМИ радіусами + ПОВОРОТ секторів
    // (quadRot) — у кожного міста своя орієнтація районів; «двійне місто»
    // має ДВА ядра. Карпатія — село: майдан у центрі, хати навколо.
    const districtAt = (x, y) => {
      const dx = x - cx, dy = y - cy;
      const r = Math.hypot(dx, dy);
      if (isVillage) {
        // карпатське село: майдан → хати старого села/садиби → загороди
        if (r < 24) return 'market';                                    // сільський майдан
        if (r >= this.farmR) return 'farm';                             // загороди
        if (r >= this.midR) return 'suburb';                            // садиби
        const a = Math.atan2(dy, dx) - this.quadRot;
        if (a >= -Math.PI && a < -Math.PI / 2) return 'oldtown';        // старе село
        if (a >= -Math.PI / 2 && a < 0) return 'suburb';                // садиби
        return 'market';                                                // крамниці
      }
      if (r < CORE_R || (this.twinC && Math.hypot(x - this.twinC.x, y - this.twinC.y) < CORE_R * 0.85)) {
        return 'core';                                                  // ядро — вежі
      }
      const a = Math.atan2(dy, dx) - this.quadRot;   // v22: сектори повернуті
      if (r >= this.farmR) return 'farm';                                // околиці — сади
      if (r >= this.midR) return 'suburb';                               // передмістя — дачі й парки
      if (a >= -Math.PI && a < -Math.PI / 2) return 'oldtown';        // NW
      if (a >= -Math.PI / 2 && a < 0) return 'downtown';              // NE
      if (a >= 0 && a < Math.PI / 2) return 'industrial';             // SW
      return 'market';                                                // SE
    };
    // v22: СЕЛЬСЬКІ ПУЛИ (Карпатія) — жодних веж і скла: хати-садиби,
    // гражди, дерев'яна старина (церкви-историчні), крамнички, сараї
    const RURAL_POOLS = {
      core: ['dacha1', 'pech_villa', 'old_manor', 'khres_grand', 'shop1', 'market'],
      residential: ['dacha1', 'attic', 'pech_villa', 'stalin', 'khrus3', 'old_manor'],
      downtown: ['old_manor', 'khres_grand', 'hist2', 'hist2b', 'shop1'],
      industrial: ['solom_stal', 'zhek', 'stalin', 'dacha1'],
      market: ['shop1', 'shop2', 'market', 'rinok', 'podil_merch'],
      civic: ['school', 'clinic', 'kdg', 'admin3', 'gym'],
      oldtown: ['hist2', 'hist3', 'hist2b', 'khres_grand', 'old_manor', 'pech_villa'],
      suburb: ['dacha1', 'attic', 'pech_villa', 'old_manor', 'solom_stal'],
      farm: ['dacha1', 'solom_stal', 'attic', 'zhek'],
    };
    // v26: ПУЛИ МІСТА ВІЙНИ (Беллум) — руїни в КОЖНОМУ районі:
    // зруйновані панельки, цегла, зламані вежі, бункери, заводи-згарища,
    // церква зі зламаним куполом. Місто, яке фронт розірвав навпіл.
    const WAR_POOLS = {
      core: ['ruin1', 'ruin3', 'ruin1', 'ruin2', 'bunker', 'ruin1'],
      residential: ['ruin1', 'ruin1', 'ruin2', 'ruin1', 'bunker'],
      downtown: ['ruin3', 'ruin1', 'ruin3', 'ruin1', 'ruin2'],
      industrial: ['wfac', 'wfac', 'ruin1', 'ruin2', 'bunker'],
      market: ['ruin2', 'ruin1', 'ruin2', 'ruin1', 'bunker'],
      civic: ['church_r', 'ruin1', 'bunker', 'ruin1', 'ruin2'],
      oldtown: ['ruin2', 'church_r', 'ruin2', 'ruin1', 'ruin2'],
      suburb: ['ruin2', 'ruin1', 'ruin2', 'bunker'],
      farm: ['ruin2', 'ruin1', 'bunker'],
    };
    // v24: ПУЛИ МІСТА АЛГОРИТМІВ — графітові вежі з неоновими формулами
    // домінують у КОЖНОМУ районі (стиль Матриці галактики Логіка)
    const ALGO_POOLS = {
      core: ['algo', 'algo', 'glass', 'algo', 'moderna'],
      residential: ['algo', 'algo', 'moderna', 'glass', 'algo'],
      downtown: ['algo', 'algo', 'glass', 'admin4', 'algo'],
      industrial: ['algo', 'algo', 'holos_tower', 'algo', 'moderna'],
      market: ['algo', 'algo', 'moderna', 'algo', 'glass'],
      civic: ['algo', 'algo', 'admin4', 'algo', 'glass'],
      oldtown: ['algo', 'algo', 'moderna', 'algo', 'glass'],
      suburb: ['algo', 'glass', 'algo', 'moderna'],
      farm: ['algo', 'algo', 'glass'],
    };
    // v30: ПУЛИ МІСТА-АРХІВУ (Силентціум) — тринадцята галактика як
    // «МІСТО-МОНУМЕНТ»: старі стеки-архіви (hist*), срібні храми й
    // адмінкорпуси, скло з голографічними вежами; нічого промислового.
    const ARCH_POOLS = {
      core: ['hist3', 'khres_grand', 'admin4', 'holos_tower', 'hist2', 'glass'],
      residential: ['hist2', 'hist2b', 'moderna', 'glass', 'hist3'],
      downtown: ['khres_grand', 'hist3', 'admin4', 'hist2b', 'holos_tower'],
      industrial: ['glass', 'moderna', 'admin4', 'hist2', 'buscenter'],
      market: ['moderna', 'glass', 'hist2', 'buscenter', 'admin4'],
      civic: ['admin4', 'khres_grand', 'glass', 'hist2b', 'moderna'],
      oldtown: ['hist2', 'hist2b', 'hist3', 'old_manor', 'khres_grand'],
      suburb: ['moderna', 'glass', 'hist2', 'old_manor'],
      farm: ['glass', 'moderna', 'hist2'],
    };
    const poolFor = (district) => {
      const base = isVillage ? RURAL_POOLS[district]
        : (p.galaxy === 'bellum' && WAR_POOLS[district]) ? WAR_POOLS[district]
        : (p.galaxy === 'silentium' && ARCH_POOLS[district]) ? ARCH_POOLS[district]
        : (p.type === 'algorithm' && ALGO_POOLS[district]) ? ALGO_POOLS[district]
        : DISTRICT_POOLS[district];
      let pool = base.filter(c => BLD_POOLS[c]);
      if (pool.length === 0) pool = p.set.filter(c => BLD_POOLS[c]);
      // біом планети додає свій акцент (v14: КРІМ садових зон — передмістя
      // лишається дачно-вілловим, варіант 6)
      if (!isVillage && district !== 'suburb' && district !== 'farm' && rnd() < 0.35 && p.set.length) {
        const own = p.set.filter(c => BLD_POOLS[c]);
        if (own.length) pool = pool.concat(own);
      }
      // v22: АРХІТЕКТУРНИЙ ПІДПИС ПЛАНЕТІ — дві категорії з її сети
      // домінують (×3 вага): одне місто панельне, друге — сталеве/цегляне…
      // v26: Беллум — підпис лише з руїн (нетронуті будинки не «виють»)
      if (!isVillage) {
        const own = (isBellum ? ['ruin1', 'ruin2', 'ruin3', 'wfac', 'bunker'] : p.set).filter(c => BLD_POOLS[c]);
        if (own.length) {
          const sigA = own[hashStr(planetId + 'sigA') % own.length];
          const sigB = own[hashStr(planetId + 'sigB') % own.length];
          pool = pool.concat([sigA, sigA, sigB, sigB]);
        }
      }
      // v19: страховий фолбек — тільки категорії, які Є в маніфесті/папці
      return pool.length ? pool : Object.keys(BLD_POOLS);
    };
    const POOLS = {};
    for (const d of Object.keys(DISTRICT_POOLS)) POOLS[d] = poolFor(d);
    // v22: СЕЛО — НИЗЬКІ будівлі (1-2 поверхи, ×спрайт менший) і без нео-веж
    const CAT_SCALE_VILLAGE = {
      core: 1.45, residential: 1.42, downtown: 1.48, industrial: 1.5, market: 1.5,
      civic: 1.55, oldtown: 1.5, suburb: 1.4, farm: 1.34,
    };
    const MAXH = isVillage ? {
      core: 8.5, residential: 7.5, downtown: 8.5, industrial: 8, market: 8.5,
      civic: 9.5, oldtown: 8.5, suburb: 7, farm: 6.5,
    } : HOUSE_MAX_H;

    // ---------- v9: НЕО-СПОРУДИ = ВЕЛИКІ КВЕСТОВІ ЛОКАЦІЇ (≈10% кварталів) ----------
    // Раніше нео-асети забудовували ~60% міста малими 2×2 — герой був
    // більший за «будівлі». Тепер: КВЕСТОВІ ЛОКАЦІЇ — одна ВЕЛИКА нео-споруда
    // (футпринт 4×4 або 5×5, висота до 10.5 тайлів) на ~10% кварталів,
    // розкидані по районах; спрайти без повторів, поки не вичерпається
    // пул біома (3 набори × 12 = 36 унікальних).
    const neoSheets = neoSheetsFor(p.type);
    const questPool = [];
    // v26: Беллум — квест-локації це ВІЙСЬКОВІ ОБ'ЄКТИ (командний бункер,
    // склад боєприпасів, госпіталь…), зібрані з нових асетів-руїн
    if (isBellum) {
      questPool.push('bld_bunker_0', 'bld_bunker_1', 'bld_wfac_0', 'bld_wfac_1',
        'bld_church_r_0', 'bld_ruin3_0', 'bld_ruin3_1', 'bld_ruin1_0',
        'bld_ruin1_1', 'bld_ruin1_2', 'bld_ruin2_0', 'bld_ruin2_1');
    } else for (const s of neoSheets) for (let i = 0; i < NEO_COUNT; i++) questPool.push('neo_' + s + '_' + i);
    for (let i = questPool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [questPool[i], questPool[j]] = [questPool[j], questPool[i]];
    }
    // v26: назви локацій війни для квестових будівель Беллума
    const WAR_QUEST_NAMES = ['Командний Бункер', 'Склад Боєприпасів', 'Госпіталь Червоного Хреста',
      'Вузол Зв’язку', 'База Дронів', 'Ремонтний Цех', 'Штаб Легіону', 'Польовий Госпіталь'];
    const qNames = isBellum ? WAR_QUEST_NAMES : (NEO_QUEST_NAMES[neoSheets[0]] || NEO_QUEST_NAMES.city);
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
        maxH: isVillage ? 8.5 : 13, ax: qx + fw / 2, ay: qy + fh / 2, win: [],
        label: qNames[questPlaced % qNames.length],
      });
      qb.questSpot = true;
      questPlaced++;
    }

    const placeHouse = (cat, x, y, district, foot, _unused, fitK) => {
      // v11: широкі приземкуваті спрайти — тільки футпринт ≥4,
      // інакше підміняємось вузькою дачею (будь-який будинок вищий за героя)
      if (foot[0] < 4 && CAT_WIDE_DACHA.includes(cat) && !CAT_SMALL_NARROW.includes(cat)) cat = 'dacha1';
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
      const s = ((isVillage ? CAT_SCALE_VILLAGE[district] : CAT_SCALE[district]) || 1.6) * (0.96 + rnd() * 0.08);
      // v15: НЕО-КОМБІНУВАННЯ — ~10% ВСІХ будівель міста = кіберпанк-вежі.
      // Той самий футпринт і місце (розклад кварталів не міняється → дороги
      // НЕ заступаються), змінюється лише спрайт на нео; fitK 1.08 — спрайт
      // практично в футпринті. Частка за районами: ядро 16%, середмістя 10.5%,
      // садові зони 5% — в середньому по карті рівно ~10%.
      // v22: Карпатія — БЕЗ кіберпанк-веж (село з хащами).
      // v26: у містах Беллума нео-веж не буде — тільки руїни війни
      const neoShare = (isVillage || isBellum) ? 0 : district === 'core' ? 0.16
        : (district === 'suburb' || district === 'farm') ? 0.05 : 0.105;
      if (neoDecoPool.length && rnd() < neoShare) {
        this.houses.push({
          name: neoDecoPool[neoDecoIdx++ % neoDecoPool.length],
          neo: true, quest: false, fit: true, fitK: 1.08, x, y, s: 1, fw, fh,
          maxH: Math.max((isVillage ? MAXH[district] : HOUSE_MAX_H[district]) || 4.8, 6.5 + rnd() * 4.5),
          ax: x + fw / 2, ay: y + fh / 2, win: [],
        });
        return true;
      }
      this.houses.push({
        name: 'bld_' + cat + '_' + v, x, y, s, fw, fh,
        maxH: (isVillage ? MAXH[district] : HOUSE_MAX_H[district]) || 4.8,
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
    // v22: у карпатському селі нео-орієнтир замінено на стару гражду
    if (plazaC) {
      for (const [lx2, ly2] of [[bx + 4, by + 4], [bx - 6, by - 6], [bx + 4, by - 6]]) {
        const placed = isVillage
          ? placeHouse(RURAL_POOLS.oldtown[Math.floor(rnd() * RURAL_POOLS.oldtown.length)], lx2, ly2, 'oldtown', [2, 2])
          : placeNeoLandmark(lx2, ly2);
        if (placed) break;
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
    // v26: місто війни — у дворах замість зелені: обломки, їжаки, мішки,
    // биті стовпи, мертві дерева. Війна випалила сади Беллума.
    const WAR_YARD_PROPS = ['war_rubble', 'war_rubble', 'war_deadtree', 'war_block', 'war_hedgehog', 'war_sandbag', 'war_pole', 'war_ammo', 'bush'];
    const yardProp = (x, y) => {
      if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return;
      const i = y * MAP + x;
      if (tiles[i] !== 0 || used.has(x + ':' + y)) return;
      const pool = isBellum ? WAR_YARD_PROPS : (rnd() < 0.62 ? YARD_PROPS : p.props);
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
    // v23: посадка зелень НАПРЯМУ (для бетонних парків — без перевірки ґрунту)
    const parkPlant = (x, y, treeBias) => {
      if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return;
      if (used.has(x + ':' + y)) return;
      const pool = isBellum ? WAR_YARD_PROPS : (rnd() < (treeBias || 0.7) ? YARD_PROPS : p.props);
      const nm = pool[Math.floor(rnd() * pool.length)];
      if (!nm || !PROPS.includes(nm)) return;
      used.add(x + ':' + y);
      const tree = nm.startsWith('tree_') || nm === 'pine';
      let s;
      if (tree) {
        const spr = tinted(nm, p);
        const sprH = spr && spr.height ? spr.height : 64;
        s = (4.6 + rnd() * 2.4) * (TH / SPR) / sprH;
      } else s = 0.85 + rnd() * 0.4;
      this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s, treeTarget: tree ? (4.6 + rnd() * 2.4) : null });
    };
    // v14: ваги з трьох обраних варіантів прев’ю:
    //   core     = варіант 2: tower 40 / office 22 / civic 10 / green 16 / shops 8 / perimeter 4
    //   suburb   = варіант 6: dacha 42 / green 20 / rows 12 / perimeter 10 / shops 10 / civic 6
    const kindFor = (district, h) => {
      // v22: село — садиби + зелень + ряди хат; майдан — крамниці й ряди;
      // жодних веж/офісів/промзон у карпатському селі
      if (isVillage) {
        if (district === 'market') return h < 0.42 ? 'shops' : h < 0.70 ? 'perimeter' : h < 0.90 ? 'rows' : 'green';
        if (district === 'oldtown') return h < 0.50 ? 'rows' : h < 0.80 ? 'perimeter' : 'green';
        if (district === 'suburb') return h < 0.50 ? 'dacha' : h < 0.80 ? 'green' : 'rows';
        return h < 0.55 ? 'dacha' : h < 0.90 ? 'green' : 'rows';
      }
      // v23: архетип змінює ваги забудови — «більше варіантів» міста:
      // метрополіс — щільний (вежі/офіси й вузькі стрічки), садове місто —
      // парки, гаї й дачі; промзона в метрополісі — більше корпусів
      if (this.archetype === 'metropolis') {
        if (district === 'core') return h < 0.52 ? 'tower' : h < 0.78 ? 'office' : h < 0.86 ? 'civic' : h < 0.92 ? 'shops' : 'perimeter';
        if (district === 'downtown') return h < 0.62 ? 'tower' : h < 0.88 ? 'office' : h < 0.94 ? 'civic' : 'shops';
        if (district === 'industrial') return h < 0.72 ? 'industrial' : h < 0.88 ? 'rows' : h < 0.94 ? 'shops' : 'grove';
        if (district === 'suburb' || district === 'farm') return h < 0.50 ? 'rows' : h < 0.72 ? 'perimeter' : h < 0.86 ? 'dacha' : 'shops';
      } else if (this.archetype === 'garden') {
        if (district === 'core') return h < 0.30 ? 'tower' : h < 0.48 ? 'office' : h < 0.60 ? 'civic' : h < 0.84 ? 'green' : 'shops';
        if (district === 'downtown') return h < 0.34 ? 'tower' : h < 0.58 ? 'office' : 'green';
        if (district === 'industrial') return h < 0.50 ? 'industrial' : h < 0.72 ? 'rows' : h < 0.86 ? 'grove' : 'shops';
        if (district === 'suburb' || district === 'farm') return h < 0.40 ? 'dacha' : h < 0.76 ? 'green' : h < 0.88 ? 'grove' : 'rows';
        if (district === 'market') return h < 0.42 ? 'shops' : h < 0.78 ? 'perimeter' : h < 0.9 ? 'grove' : 'green';
      }
      if (district === 'core') return h < 0.40 ? 'tower' : h < 0.62 ? 'office' : h < 0.72 ? 'civic' : h < 0.86 ? 'green' : h < 0.94 ? 'shops' : 'perimeter';
      if (district === 'downtown') return h < 0.5 ? 'tower' : h < 0.82 ? 'office' : 'green';
      if (district === 'civic') return h < 0.6 ? 'civic' : h < 0.93 ? 'tower' : 'green';
      if (district === 'industrial') return h < 0.62 ? 'industrial' : h < 0.85 ? 'rows' : h < 0.93 ? 'shops' : 'grove';
      if (district === 'market') return h < 0.5 ? 'shops' : h < 0.85 ? 'perimeter' : h < 0.93 ? 'grove' : 'green';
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
      if (r > CITY_R + 46) {
        // v23: околиці НЕ пустують (причина «багато пустого місця») —
        // кожен далекий квартал стає гаєм/лугом: гущавина дерев і кущів
        for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) {
          if (rnd() < 0.30) yardProp(x, y);
        }
        return;
      }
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
          // v23 ПОВНОЦІННИЙ ПАРК (став парки): ВЕСЬ квартал вимощено бетоном
          // (як площа — парки більше не «бруд з деревцями»), алеї-хрест,
          // фонтан у центрі, гущавина дерев кільцями, квітники, лавки,
          // гойдалки у великому парку
          b.park = true;
          const pcx = Math.round(bxm), pcy = Math.round(bym);
          for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) {
            const i = y * MAP + x;
            if (tiles[i] === 0) tiles[i] = 4;   // бетон парку
          }
          used.add(pcx + ':' + pcy);
          if (PROPS.includes('fountain')) {
            this.decor.push({ name: 'fountain', x: pcx + 0.5, y: pcy + 0.5, s: 1.25 });
          } else parkPlant(pcx, pcy, 0.3);
          // дерева кільцями: щільні до країв, гущі в кутах; квітники/лавки вздовж
          for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) {
            const de = Math.min(x - b.x0, b.x1 - x, y - b.y0, b.y1 - y);
            const r = rnd();
            if (r < (de <= 1 ? 0.46 : de <= 3 ? 0.30 : 0.17)) parkPlant(x, y, 0.78);
            else if (de === 2 && r < 0.62) {
              used.add(x + ':' + y);
              const nm = PROPS.includes('bench_r') && rnd() < 0.45 ? 'bench_r'
                : PROPS.includes('flowerbed') ? 'flowerbed' : 'bush';
              this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s: 0.9 + rnd() * 0.3 });
            }
          }
          if (PROPS.includes('playground') && bw >= 16 && bh >= 16 && rnd() < 0.7) {
            used.add((b.x0 + 2) + ':' + (b.y0 + 2));
            this.decor.push({ name: 'playground', x: b.x0 + 2.5, y: b.y0 + 2.5, s: 1.3 });
          }
          break;
        }
        case 'grove': {
          // v23 ГАЙ: щільна гущавина дерев і кущів з стежкою навпростець —
          // зелений квартал без забудови (варіант парку для промзони/ринку)
          b.park = true;
          const gcx = Math.round(bxm);
          for (let y = b.y0; y <= b.y1; y++) tiles[y * MAP + gcx] = 4;
          for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) {
            if (tiles[y * MAP + x] !== 0) continue;
            if (rnd() < 0.55) yardProp(x, y);
          }
          break;
        }
      }
      void edge;
    };
    // ---------- v23: ГАРАНТОВАНІ ПАРКИ («став парки») ----------
    // 4-7 великих квартали кожного міста — повноцінні парки: обираємо
    // детерміновано з великих кварталів (≥13×13), крім космодрому й квестів
    const parkCands = blocks.filter(bb => !bb.zone && !bb.questSpot &&
      (bb.x1 - bb.x0 + 1) >= 13 && (bb.y1 - bb.y0 + 1) >= 13);
    for (let i = parkCands.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [parkCands[i], parkCands[j]] = [parkCands[j], parkCands[i]];
    }
    const nParks = Math.min(parkCands.length, 4 + Math.floor(rnd() * 4));
    for (let i = 0; i < nParks; i++) parkCands[i].park = true;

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
    // v22: Карпатія — пропуск (село без нео-веж)
    if (!isVillage) {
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
      } else if ((t === 4 || t === 0) && !inZones(x, y) && rnd() < (t === 4 ? 0.035 : 0.02 + (isVillage ? 0.10 : p.type === 'jungle' ? 0.09 : p.type === 'alpine' || p.type === 'terran' ? 0.05 : 0))) {
        // на тротуарах — тільки зелень/лавки (без промислових «карток»)
        // v11: дерева вищі за героя (зріст героя знову ~3.9 TH)
        // v22: околиці села — хщі (карпатський підлісок щільний)
        // v26: вуличне зелення Беллума — обгоріле (мертві дерева, руїни)
        const nm = (isBellum ? WAR_YARD_PROPS : YARD_PROPS)[Math.floor(rnd() * (isBellum ? WAR_YARD_PROPS : YARD_PROPS).length)];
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
      // v22: НЕ ВСІ пасажири на космодромі — третина чекає на площі/POI
      // свого району: треба питати перехожих і дивитись телефон
      let pxx = px + 3 + rnd() * 6, pyy = py + 2 + rnd() * 5;
      if (i >= 3) {
        const po = this.pois.length ? this.pois[i % this.pois.length] : null;
        if (po) { pxx = po.x + (rnd() - 0.5) * 7; pyy = po.y + (rnd() - 0.5) * 7; }
        else if (plazaC) { pxx = plazaC.x - 3 + rnd() * 6; pyy = plazaC.y + 1 + rnd() * 5; }
      }
      this.npcs.push({
        kind: 'passenger', name, char: charForRoles(['casual', 'suit', 'worker'][Math.floor(rnd() * 3)]),
        x: pxx, y: pyy,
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
      // v22: КОЖЕН квестодавець у СВОЄМУ районі (площа, ринок, старе місто,
      // промзона, даунтаун, передмістя) — місто треба ВИВЧАТИ, щоб
      // знайти всіх: сенс обстеження світів повертається
      if (!this._cqAnchors) {
        this._cqAnchors = [];
        if (plazaC) this._cqAnchors.push([plazaC.x - 4, plazaC.y + 2]);
        for (const d of ['market', 'oldtown', 'industrial', 'downtown', 'suburb']) {
          const an = districtAnchor(d);
          this._cqAnchors.push([an.x, an.y]);
        }
      }
      const anq = this._cqAnchors[i % this._cqAnchors.length];
      this.npcs.push({
        kind: 'citizen', name, cqKey: key,
        char: charForRoles(CITIZEN_ROLES[Math.floor(rnd() * CITIZEN_ROLES.length)].id),
        x: (i === 0 && plazaC ? anq[0] + rnd() * 8 : anq[0] + (rnd() - 0.5) * 12),
        y: (i === 0 && plazaC ? anq[1] + rnd() * 6 : anq[1] + (rnd() - 0.5) * 12),
        color: '#9fdcff',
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
      else if (b.kind === 'poi') markSolid(b.x, b.y, 1, 1);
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

    // v29 СЮЖЕТ: сюжетні NPC спавнимо ПІСЛЯ розмітки solid і виштовхування —
    // findFreeSpot у story.js шукає точку подалі від будівель (при однаковій
    // дистанції E раніше відкривав будівлю замість NPC)
    try { spawnStoryNpcs(this, p, rnd, { px, py, plazaC }); } catch (e) { console.warn('story spawn', e); }

    // перехожі (натовп) — місто живе
    // v22: ЩЕ РІВНІШИЙ РОЗПОДІЛ — 10% центр, 8% площа, 82% по кварталах
    // УСІХ районів (з вагою на околиці); у кожного свій «дім» і радіус
    // гуляння 12-40 тайлів — по районах завжди є живі люди
    const nWalkers = 140 + Math.floor(rnd() * 60);
    const walkOk = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      if (xi < 2 || yi < 2 || xi >= MAP - 2 || yi >= MAP - 2) return false;
      const tt = tiles[yi * MAP + xi];
      return (tt === 0 || tt === 4) && !solid[yi * MAP + xi];
    };
    const cityBlocksAll = blocks.filter(b => !b.zone && Math.hypot((b.x0 + b.x1) / 2 - cx, (b.y0 + b.y1) / 2 - cy) <= CITY_R + 60);
    for (let i = 0; i < nWalkers; i++) {
      const role = CITIZEN_ROLES[Math.floor(rnd() * CITIZEN_ROLES.length)];
      let ax2, ay2, spread;
      const roll = rnd();
      if (roll < 0.10) { ax2 = cx; ay2 = cy; spread = 30; }              // центр (менше)
      else if (roll < 0.18 && plazaC) { ax2 = plazaC.x; ay2 = plazaC.y; spread = 16; }  // площа
      else {
        const wb = cityBlocksAll.length ? cityBlocksAll[Math.floor(rnd() * cityBlocksAll.length)] : null;
        ax2 = wb ? (wb.x0 + wb.x1) / 2 : cx;                              // по ВСІХ кварталах
        ay2 = wb ? (wb.y0 + wb.y1) / 2 : cy;
        spread = 16;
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
        homeX: wx, homeY: wy,                        // свій район гуляння
        roamR: 12 + rnd() * 28,                      // радіус 12-40 тайлів від дому
        district: districtAt(wx, wy),
        tint: p.faction === 'Пірати Пустоти' ? '#e8a8a0' : (rnd() < 0.12 ? NATION_TINT[p.faction] || null : null),
      });
    }

    // ---------- АВТО: рухомі + припарковані (нові спрайтові асети legend_3_v1) ----------
    // v14: ×2 місто — рухомих авто ~×2.4, припаркованих ~×1.8:
    // трафік і паркування по всих нових кварталах
    const nCars = 112 + Math.floor(rnd() * 40);
    // v26: у Беллумі рухомий цивільний трафік зупинився — війна
    for (let i = 0; i < (isBellum ? 0 : nCars); i++) {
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
        // v26: у місті війни припарковані авто — переважно спалені
        damaged: isBellum ? rnd() < 0.85 : rnd() < 0.3,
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

    // ---------- v19: БАНДИ В МІСТІ ----------
    // 1-2 банди по 3-4 бійці (виглядають як герой, але в іншому кольорі).
    // Тримаються своїх кварталів (промзона/ринок/старe місто), нападають
    // при наближенні. Відбиватись можна ВОГНЕМ (Пробіл/F) або МЕЧЕМ [G].
    const gangColors = ['#ff5a4e', '#e8744e', '#c94e8a', '#ff9a5a'];
    const gangNames = ['«Ржаві Клешні»', '«Пустотні Брати»', '«Сірий Ринок»', '«Кислотні»'];
    const nGangs = p.galaxy === 'bellum' ? 0 : (1 + (p.danger >= 3 ? 1 : 0) + (rnd() < 0.35 ? 1 : 0));   // v21: у Беллумі — велика війна замість банд
    for (let g = 0; g < nGangs; g++) {
      let gx = 0, gy = 0, gok = false;
      for (let tr = 0; tr < 60 && !gok; tr++) {
        // банди живуть у районах подалі від космодрому
        const dd = ['industrial', 'market', 'oldtown', 'farm'][Math.floor(rnd() * 4)];
        const an = districtAnchor(dd);
        gx = Math.round(an.x + (rnd() - 0.5) * 26);
        gy = Math.round(an.y + (rnd() - 0.5) * 26);
        const t2 = tiles[gy * MAP + gx];
        if ((t2 === 0 || t2 === 4) && !solid[gy * MAP + gx] &&
            Math.hypot(gx - px, gy - py) > 26 && Math.hypot(gx - cx, gy - cy) > 26) gok = true;
      }
      if (!gok) continue;
      const members = 3 + Math.floor(rnd() * 2);   // 3-4 бійці
      for (let m = 0; m < members; m++) {
        let mx2 = gx, my2 = gy, mok = false;
        for (let tr = 0; tr < 12 && !mok; tr++) {
          mx2 = gx + Math.round((rnd() - 0.5) * 8); my2 = gy + Math.round((rnd() - 0.5) * 8);
          if (mx2 < 2 || my2 < 2 || mx2 >= MAP - 2 || my2 >= MAP - 2) continue;
          const t2 = tiles[my2 * MAP + mx2];
          if ((t2 === 0 || t2 === 3 || t2 === 4) && !solid[my2 * MAP + mx2]) mok = true;
        }
        if (!mok) continue;
        this.gangs.push({
          kind: 'gang', x: mx2 + 0.5, y: my2 + 0.5,
          hp: 45 + p.danger * 15, hpMax: 45 + p.danger * 15,
          dmg: 7 + p.danger * 2, speed: 2.5,
          aggro: 7.5, atkCd: 0,
          wanderT: rnd() * 3, vx: 0, vy: 0, walkT: rnd() * 4, dir: 'F',
          homeX: mx2 + 0.5, homeY: my2 + 0.5,
          color: gangColors[(g + m) % gangColors.length],
          gangName: gangNames[g % gangNames.length],
          aggroed: false, flash: 0, dead: false,
        });
      }
    }

    // ---------- v21: ГАЛАКТИКА ВІЙНИ (bellum) — міська війна 50×50 ----------
    // замість звичайних банд — два фронти по 50 бійців, стрільба,
    // вибухи, пожежі й кратери (js/war.js). Гравець обирає бік у chiefDialog.
    this.war = null;
    if (p.galaxy === 'bellum') {
      this.war = spawnWarCity(this, p, { rnd, tiles, solid, MAP, cx, cy, districtAnchor });
    }

    // ---------- v19: КАПІТАН ХОВАЄТЬСЯ В МІСТІ ----------
    // На планетах із Вратами (маяк) живе капітан-розповідач: він НЕ біля
    // космодрому, а гуляє своїм районом. Його треба знайти — розпитувати
    // перехожих [E]. Він розповідає про Врата й позначає маяк у телефоні.
    this.captain = null;
    if (p.beacon) {
      const capNames = ['Капітан Орлик', 'Капітан Вельт', 'Капітан Сойка', 'Капітан Рут', 'Капітан Гайворон'];
      const capName = capNames[Math.floor(rnd() * capNames.length)];
      let cxd = 0, cyd = 0, cok = false;
      for (let tr = 0; tr < 60 && !cok; tr++) {
        const dd = ['oldtown', 'market', 'suburb', 'downtown', 'industrial'][Math.floor(rnd() * 5)];
        const an = districtAnchor(dd);
        cxd = Math.round(an.x + (rnd() - 0.5) * 22);
        cyd = Math.round(an.y + (rnd() - 0.5) * 22);
        const t2 = tiles[cyd * MAP + cxd];
        if ((t2 === 0 || t2 === 4) && !solid[cyd * MAP + cxd] &&
            Math.hypot(cxd - px, cyd - py) > 30) cok = true;
      }
      if (!cok) { cxd = cx + 40; cyd = cy - 40; }
      this.captain = {
        kind: 'captain', name: capName, x: cxd + 0.5, y: cyd + 0.5,
        walkT: rnd() * 4, dir: 'F', wanderT: rnd() * 3, vx: 0, vy: 0,
        homeX: cxd + 0.5, homeY: cyd + 0.5, roamR: 16,
        color: '#ffd76e', district: districtAt(cxd, cyd),
        poiHint: this.pois.length ? this.pois[Math.floor(rnd() * this.pois.length)].name : 'площу з маяком',
      };
      this.npcs.push(this.captain);
    }

    // ---------- v19: АМБІЄНТНІ ДРОНИ МІСТА (цікавість, не вороги) ----------
    // 4-6 цивільних дронів кружляють над кварталами — живий трафік над дахами
    const nDrones = 4 + Math.floor(rnd() * 3);
    for (let d = 0; d < nDrones; d++) {
      const a2 = rnd() * Math.PI * 2;
      const rr2 = 12 + rnd() * 60;
      this.drones.push({
        x: cx + Math.cos(a2) * rr2, y: cy + Math.sin(a2) * rr2,
        ang: rnd() * Math.PI * 2, spin: (rnd() < 0.5 ? 1 : -1) * (0.25 + rnd() * 0.4),
        orbR: 6 + rnd() * 14, bob: rnd() * 6, speed: 0.5 + rnd() * 0.5,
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
    // v29: місто вже активне (active=true вище) — навіть якщо запікання/атмосфера
    // впадуть на слабкому пристрої, місто ЛИШАЄТЬСЯ ЖИВИМ: рендер малює небо й
    // об'єкти, вотчдог догородить землю. Ніякого «вічного чорного екрана».
    try {
      this.atmos = new CityAtmos(p);
      // ---------- ЗАПЕЧЕНЕ ЗЕМЛЯ: весь світ одразу (без відкривання) ----------
      this.bakeGround();
    } catch (e) {
      console.error('[city] атмосфера/запікання — частковий вхід', e);
      this.groundChunks = [];
    }
    // v28: статичний depth-список для render() — сортуємо один раз
    try { this.rebuildStaticDepth(); } catch (e) { this._staticDepth = []; }

    const qN = this.houses.filter(h => h.quest).length;
    const archName = { quarters: 'квартальний мегаполіс', radial: 'радіальний мегаполіс', twin: 'двійне місто (2 ядра)', ribbon: 'стрічкове місто-бульвар', village: 'гірське село: хащі · річки · хребти' }[this.archetype] || this.archetype;
    toast(`${p.name} · ${p.station} — ${archName} · космодром ${['ПнС','Сх','ПдС','Пд','ПдЗ','Зх','ПнЗ','Пн'][Math.round((((hashStr(planetId + '#pad') % 8) * 45 + 22.5) % 360) / 45) % 8]} · POI у кожному районі · квест-локацій: ${qN}`, 4200);
    this.hintOnce('city_v19', 'МІСТО: інституції та визначні місця розкидані по районах — дивись ТЕЛЕФОН [P] → МІСЦЯ (прокладає маршрут стрілкою). Вночі темніє — увімкни ФОНАРИК [L]. У промзоні й на ринках бувають банди — МЕЧ [G] або ВОГОНЬ [Пробіл].');
    save();
  }

  // ============================================================
  // v24: КАРПАТІЯ — ДИКИЙ СВІТ У СТИЛІ LEGEND 2 (legend2_v2 world.js)
  // Хребти гір + щільні хащі смерек + гірські річки + полонини і
  // МАЛО сіл: головне село з майданом, 2 села-супутники і 2-3 хутори,
  // з'єднані ґрунтовими стежками. Космодром — ґрунтовий аеродром на
  // околиці головного села. Жодних веж, проспектів і кіберпанку.
  // ============================================================
  enterVillage(p, rnd, planetId) {
    // v24: у Карпатії ВСІ річки — гірська вода (навіть на світах інших
    // біомів: СМЕРЕКА-«джунглі», ТУМАН-«океан»): синій річковий колір
    if (p.biome && p.biome.hazard) { p.biome.hazard = '#2e6e8e'; p.biome.hazardName = 'гірська річка'; }
    const tiles = new Uint8Array(MAP * MAP);
    const roadDir = new Uint8Array(MAP * MAP);
    this.riverTiles = 0;
    this.buildings = []; this.houses = []; this.rocks = []; this.decor = [];
    this.npcs = []; this.cars = []; this.turrets = []; this.nodes = [];
    this.enemies = []; this.tracers = []; this.institutions = []; this.lamps = [];
    this.gangs = []; this.drones = []; this.taxi = null;
    this.interior = null;
    this.pois = [];
    // v28: село теж споживає rnd() під «variant» без користі — лишаємо детермінізм
    for (let i = 0; i < MAP * MAP; i++) rnd();
    const cx = MAP / 2, cy = MAP / 2;
    this.cx = cx; this.cy = cy;
    this.tiles = tiles; this.roadDir = roadDir;
    this.shade = new Float32Array(MAP * MAP);
    for (let i = 0; i < MAP * MAP; i++) this.shade[i] = rnd();
    this.archetype = 'village';
    this.cityVillage = true;
    this.quadRot = 0;
    this.stepX = 18; this.stepY = 18; this.step = 18; this.avEvery = 3;
    this.blocks = [];
    this.riverTiles = 0;
    this.buildings = []; this.houses = []; this.rocks = []; this.decor = [];
    this.npcs = []; this.cars = []; this.turrets = []; this.nodes = [];
    this.enemies = []; this.tracers = []; this.institutions = []; this.lamps = [];
    this.gangs = []; this.drones = []; this.taxi = null;
    this.interior = null;
    this.pois = [];
    // v29 ФІКС v28-витоку: село виходить з enter() ДО міського блоку
    // скидань — без цього кеші тайлів/розмітки/стат-глибини лишались від
    // ПОПЕРЕДНЬОГО міста: розмітка міста А малювалась у селі Б.
    this._rmCache = null;
    this._tileCache = null;
    this._staticDepth = null;

    const used = new Set();
    const R = (a, b) => a + rnd() * (b - a);
    const RI = (a, b) => Math.floor(R(a, b + 0.999));

    // швидкий цілочисельний хеш + значеневий шум — патчи лісів/лугів
    // (як vnoise у legend2_v2, тільки дешевший: без рядків)
    const ih = (x, y, s) => {
      let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    };
    const vnoise = (x, y, s) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const a = ih(xi, yi, s), b = ih(xi + 1, yi, s), c = ih(xi, yi + 1, s), d = ih(xi + 1, yi + 1, s);
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const ab = a + (b - a) * u, cd = c + (d - c) * u;
      return ab + (cd - ab) * v;
    };
    const fnoise = (x, y, s) =>
      vnoise(x * 0.035, y * 0.035, s) * 0.62 + vnoise(x * 0.09, y * 0.09, s + 7) * 0.26 + vnoise(x * 0.2, y * 0.2, s + 13) * 0.12;

    // ---------- межі світу ----------
    for (let i = 0; i < MAP; i++) {
      for (let k = 0; k < 2; k++) {
        tiles[k * MAP + i] = 1; tiles[(MAP - 1 - k) * MAP + i] = 1;
        tiles[i * MAP + k] = 1; tiles[i * MAP + (MAP - 1 - k)] = 1;
      }
    }

    // ---------- 1. ГІРИ — ХРЕБТИ Й МАСИВИ (багато гір) ----------
    const putBlob = (bx, by, br) => {
      for (let x = Math.max(0, Math.floor(bx - br)); x <= Math.min(MAP - 1, Math.ceil(bx + br)); x++) {
        for (let y = Math.max(0, Math.floor(by - br)); y <= Math.min(MAP - 1, Math.ceil(by + br)); y++) {
          if (Math.hypot(x - bx, y - by) < br) tiles[y * MAP + x] = 1;
        }
      }
    };
    // окремі масиви-вершини у глибині мапи
    const nMass = 9 + RI(0, 4);
    for (let m = 0; m < nMass; m++) putBlob(R(28, MAP - 28), R(28, MAP - 28), R(10, 17));
    // хребти — ланцюги блобів від краю до краю (як Черногора в legend2_v2)
    const nRidges = 11 + RI(0, 4);
    for (let rg = 0; rg < nRidges; rg++) {
      const side = RI(0, 3);
      let bx, by, ang;
      if (side === 0) { bx = R(20, MAP - 20); by = 14; ang = Math.PI / 2 + R(-0.6, 0.6); }
      else if (side === 1) { bx = MAP - 14; by = R(20, MAP - 20); ang = Math.PI + R(-0.6, 0.6); }
      else if (side === 2) { bx = R(20, MAP - 20); by = MAP - 14; ang = -Math.PI / 2 + R(-0.6, 0.6); }
      else { bx = 14; by = R(20, MAP - 20); ang = R(-0.6, 0.6); }
      const n = RI(8, 13);
      for (let s = 0; s < n; s++) {
        putBlob(bx, by, R(5, 9.5));
        ang += R(-0.42, 0.42);
        bx += Math.cos(ang) * R(8, 13); by += Math.sin(ang) * R(8, 13);
        if (bx < 8 || by < 8 || bx > MAP - 8 || by > MAP - 8) break;
      }
    }

    // ---------- 2. РІЧКИ — ГІРСЬКІ, КРІЗЬ УСЬЕ СВІТО ----------
    // русло лишається в долинах (гори не підрізаємо) — як Черемош
    const nRiv = 2 + (rnd() < 0.6 ? 1 : 0);
    for (let rv = 0; rv < nRiv; rv++) {
      const side = RI(0, 3);
      let rx, ry, ang;
      if (side === 0) { rx = R(40, MAP - 40); ry = 6; ang = Math.PI / 2 + R(-0.5, 0.5); }
      else if (side === 1) { rx = MAP - 6; ry = R(40, MAP - 40); ang = Math.PI + R(-0.5, 0.5); }
      else if (side === 2) { rx = R(40, MAP - 40); ry = MAP - 6; ang = -Math.PI / 2 + R(-0.5, 0.5); }
      else { rx = 6; ry = R(40, MAP - 40); ang = R(-0.5, 0.5); }
      const rw = RI(1, 2);
      for (let s = 0; s < 900; s++) {
        ang += (rnd() - 0.5) * 0.3;
        if (rnd() < 0.04) ang += (rnd() < 0.5 ? 0.4 : -0.4);
        rx += Math.cos(ang); ry += Math.sin(ang);
        if (rx < 4 || ry < 4 || rx >= MAP - 4 || ry >= MAP - 4) break;
        for (let ox2 = 0; ox2 <= rw; ox2++) {
          const wx = Math.round(rx + Math.cos(ang + Math.PI / 2) * ox2);
          const wy = Math.round(ry + Math.sin(ang + Math.PI / 2) * ox2);
          if (wx < 2 || wy < 2 || wx >= MAP - 2 || wy >= MAP - 2) continue;
          const i2 = wy * MAP + wx;
          if (tiles[i2] === 1) continue;
          tiles[i2] = 2; this.riverTiles++;
        }
      }
    }

    // ---------- 3. СЕЛА — МАЛО (головне + 2 села + 2-3 хутори) ----------
    const flattenRect = (x0, y0, w, h) => {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) continue;
        tiles[y * MAP + x] = 0;
      }
    };
    const siteScore = (x0, y0, w, h) => {
      let bad = 0;
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        if (x < 3 || y < 3 || x + w >= MAP - 3 || y + h >= MAP - 3) return -1;
        if (tiles[y * MAP + x] !== 0) bad++;
      }
      return 1 - bad / (w * h);
    };
    const findSite = (ax, ay, w, h, spread) => {
      let best = null, bs = -Infinity;
      for (let tr = 0; tr < 90; tr++) {
        const x0 = Math.round(ax + (rnd() - 0.5) * spread - w / 2);
        const y0 = Math.round(ay + (rnd() - 0.5) * spread - h / 2);
        const sc = siteScore(x0, y0, w, h);
        if (sc > bs) { bs = sc; best = { x: x0, y: y0, w, h }; }
        if (bs > 0.94) break;
      }
      return best;
    };
    const VILLAGES = [];
    const main = findSite(cx, cy, 36, 30, 60) || { x: Math.round(cx - 18), y: Math.round(cy - 15), w: 36, h: 30 };
    const sideDefs = [];
    for (let si = 0; si < 2; si++) {
      const a = R(0, Math.PI * 2), d = 96 + R(0, 42);
      sideDefs.push(findSite(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 26, 20, 40)
        || { x: 0, y: 0, w: 26, h: 20 });
    }
    const hamletDefs = [];
    const nHam = 2 + (rnd() < 0.5 ? 1 : 0);
    for (let hi = 0; hi < nHam; hi++) {
      const a = R(0, Math.PI * 2), d = 62 + R(0, 104);
      hamletDefs.push(findSite(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 13, 10, 30)
        || { x: 0, y: 0, w: 13, h: 10 });
    }
    const allVDefs = [main, ...sideDefs, ...hamletDefs];
    for (const v of allVDefs) {
      v.x = Math.max(6, Math.min(MAP - 6 - v.w, Math.round(v.x)));
      v.y = Math.max(6, Math.min(MAP - 6 - v.h, Math.round(v.y)));
      flattenRect(v.x, v.y, v.w, v.h);
      v.cx = v.x + v.w / 2; v.cy = v.y + v.h / 2;
      VILLAGES.push(v);
    }
    const mainV = VILLAGES[0];

    // ---------- 4. ВУЛИЦІ СЕЛ + ҐРУНТОВІ СТЕЖКИ МІЖ НИМИ ----------
    const layPath = (x, y) => {
      if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return;
      const i = y * MAP + x;
      tiles[i] = 3; roadDir[i] = 0;
      used.delete(x + ':' + y);
    };
    // у кожному селі: головна вулиця (ширина 2) + поперечна (1-2)
    for (const v of VILLAGES) {
      const my = v.y + (v.h >> 1), mx = v.x + (v.w >> 1);
      for (let x = v.x; x < v.x + v.w; x++) { layPath(x, my); layPath(x, my + 1); }
      const vw = RI(1, 2);
      for (let y = v.y; y < v.y + v.h; y++) for (let k = 0; k < vw; k++) layPath(mx + k, y);
    }
    // стежки: головне село ↔ села ↔ хутори; звивисті, прорізають перевали,
    // воду оминувають (брід — у крайньому разі)
    const carveTrail = (ax, ay, bx2, by2) => {
      let x = ax, y = ay;
      for (let s = 0; s < 1400; s++) {
        const ang0 = Math.atan2(by2 - y, bx2 - x);
        let ang = ang0 + (rnd() - 0.5) * 0.5;
        const ahead = (px, py) => px < 2 || py < 2 || px >= MAP - 2 || py >= MAP - 2 ? 1 : tiles[py * MAP + px];
        let nx = x + Math.cos(ang) * 2.2, ny = y + Math.sin(ang) * 2.2;
        // вода — спроба обійти збоку (до 6 тайлів), інакше гребля-брід
        if (ahead(Math.round(nx), Math.round(ny)) === 2) {
          let detoured = false;
          for (const off of [0.9, -0.9, 1.6, -1.6, 2.4, -2.4]) {
            const da = ang + off;
            const dx2 = x + Math.cos(da) * 2.2, dy2 = y + Math.sin(da) * 2.2;
            if (ahead(Math.round(dx2), Math.round(dy2)) !== 2) { nx = dx2; ny = dy2; ang = da; detoured = true; break; }
          }
          void detoured;
        }
        x = nx; y = ny;
        const px2 = Math.round(x), py2 = Math.round(y);
        layPath(px2, py2);
        // ширина стежки — інколи сусідній тайл (тропа, не шосе)
        if (ih(px2, py2, 41) < 0.5) layPath(px2 + (ih(px2, py2, 43) < 0.5 ? 1 : 0), py2 + (ih(px2, py2, 44) < 0.5 ? 1 : 0));
        if (Math.hypot(x - bx2, y - by2) < 2.6) break;
      }
    };
    for (let vi = 1; vi < VILLAGES.length; vi++) {
      carveTrail(mainV.cx, mainV.cy, VILLAGES[vi].cx, VILLAGES[vi].cy);
      if (vi > 1 && rnd() < 0.5) carveTrail(VILLAGES[vi - 1].cx, VILLAGES[vi - 1].cy, VILLAGES[vi].cx, VILLAGES[vi].cy);
    }

    // ---------- 5. КОСМОДРОМ — ҐРУНТОВИЙ АЕРОДРОМ НА ОКОЛИЦІ СЕЛА ----------
    const padA = hashStr(planetId + '#pad') % 8 * (Math.PI / 4) + (rnd() - 0.5) * 0.5;
    const padDist = 24 + rnd() * 10;
    let padX = Math.round(mainV.cx + Math.cos(padA) * padDist);
    let padY = Math.round(mainV.cy + Math.sin(padA) * padDist);
    padX = Math.max(14, Math.min(MAP - 14, padX));
    padY = Math.max(14, Math.min(MAP - 14, padY));
    flattenRect(padX - 12, padY - 10, 25, 21);
    for (let y = padY - 8; y <= padY + 8; y++) for (let x = padX - 10; x <= padX + 10; x++) {
      if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) continue;
      tiles[y * MAP + x] = 3; roadDir[y * MAP + x] = 0;
    }
    carveTrail(padX, padY, mainV.cx, mainV.cy);
    const px = padX, py = padY;
    used.add(px + ':' + py);
    this.buildings.push({ kind: 'pad', x: px, y: py, label: 'КОСМОДРОМ' });
    used.add((px + 4) + ':' + (py - 4)); used.add((px + 5) + ':' + (py - 4));
    this.buildings.push({ kind: 'terminal', x: px + 4, y: py - 4, label: 'ТОРГОВИЙ ТЕРМІНАЛ' });
    used.add((px - 6) + ':' + (py - 3)); used.add((px - 5) + ':' + (py - 3));
    this.buildings.push({ kind: 'shipyard', x: px - 6, y: py - 3, label: "ШИП'ЯРД · КОРАБЛІ" });
    used.add((px + 3) + ':' + (py + 5)); used.add((px + 4) + ':' + (py + 5));
    this.buildings.push({ kind: 'parts', x: px + 3, y: py + 5, label: 'КРАМНИЦЯ ЗАПЧАСТИН' });
    this.padPos = { x: px, y: py };

    // ---------- 6. МАЙДАН ГОЛОВНОГО СЕЛА + МОНАСТИР-ОРИЄНТИР ----------
    // маяк/штаб + 2-3 інституції на ґрунтовому майдані села
    const sqW = 11, sqH = 9;
    let sqX = Math.round(mainV.cx - sqW / 2), sqY = Math.round(mainV.cy - sqH / 2 - 2);
    sqX = Math.max(6, Math.min(MAP - 6 - sqW, sqX));
    sqY = Math.max(6, Math.min(MAP - 6 - sqH, sqY));
    for (let y = sqY; y < sqY + sqH; y++) for (let x = sqX; x < sqX + sqW; x++) {
      tiles[y * MAP + x] = 4; roadDir[y * MAP + x] = 0;   // вимощений майдан
    }
    // стежка від майдану до головної вулиці
    for (let y = sqY + sqH; y <= mainV.y + (mainV.h >> 1) + 1; y++) layPath(sqX + (sqW >> 1), y);
    const bx = sqX + (sqW >> 1), by = sqY + (sqH >> 1);
    used.add(bx + ':' + by);
    this.buildings.push({ kind: 'beacon', x: bx, y: by, label: p.beacon || 'ШТАБ-ТЕРМІНАЛ' });
    const plazaC = { x: bx, y: by };
    const hasNasa = rnd() < 0.55;
    // начальник станції, квест-пост і агентка НАСА — біля пада
    this.npcs.push({ kind: 'chief', name: p.chief, x: px - 2.5, y: py + 2.5, color: '#ffcf6e', char: 'Suit_Male', tint: null });
    if (p.quest) {
      this.npcs.push({ kind: 'quest', name: this.questGiverName(p), x: px + 1.5, y: py - 4.5, color: '#c99aff', char: 'Doctor_Female_Young', tint: null });
    }
    if (hasNasa) {
      this.npcs.push({
        kind: 'nasa', name: 'Агентка НАСА «Світло»', x: px - 5.5, y: py - 5.5,
        color: '#fc6d26', char: 'Suit_Female', tint: '#ffb27c',
      });
    }

    // інституції (крамниця, майстерня, світлиця) — на майдані села
    const instIds = pickInstitutions(p, rnd, hasNasa).slice(0, 2);
    const instSpots = [[sqX + 1, sqY + 1], [sqX + sqW - 3, sqY + 1], [sqX + 1, sqY + sqH - 3]];
    for (let ii = 0; ii < instIds.length; ii++) {
      const [sx2, sy2] = instSpots[ii % instSpots.length];
      const def = INSTITUTIONS[instIds[ii]];
      if (!def) continue;
      let free = true;
      for (let ix = 0; ix < 2 && free; ix++) for (let iy = 0; iy < 2 && free; iy++) {
        if (used.has((sx2 + ix) + ':' + (sy2 + iy)) || tiles[(sy2 + iy) * MAP + (sx2 + ix)] !== 4) free = false;
      }
      if (!free) continue;
      for (let ix = 0; ix < 2; ix++) for (let iy = 0; iy < 2; iy++) used.add((sx2 + ix) + ':' + (sy2 + iy));
      this.buildings.push({ kind: 'institution', instId: instIds[ii], x: sx2, y: sy2, label: def.name, accent: def.accent, v: Math.floor(rnd() * 3) });
      this.institutions.push({ instId: instIds[ii], x: sx2, y: sy2, district: 'village' });
    }

    // ---------- 7. ХАТИ СЕЛ — НИЗЬКІ САДИБИ ВДОЛЖ ВУЛИЦЬ ----------
    const RURAL_CATS = ['dacha1', 'old_manor', 'solom_stal', 'pech_villa', 'attic', 'dacha1', 'old_manor', 'hist3'].filter(c => BLD_POOLS[c]);
    const CAT_S = 1.42;
    const placeVHouse = (cat, x, y, fw, fh, maxH, questLabel) => {
      if (x < 2 || y < 2 || x + fw > MAP - 2 || y + fh > MAP - 2) return false;
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) {
        const xx = x + ix, yy = y + iy;
        const tt = tiles[yy * MAP + xx];
        if (tt === 1 || tt === 2 || tt === 3 || used.has(xx + ':' + yy)) return false;
      }
      for (let ix = 0; ix < fw; ix++) for (let iy = 0; iy < fh; iy++) used.add((x + ix) + ':' + (y + iy));
      const n = BLD_POOLS[cat] || 1;
      const vv = Math.floor(rnd() * n);
      if (questLabel) {
        this.houses.push({ name: 'bld_' + cat + '_' + vv, quest: true, x, y, s: 1, fw, fh, maxH, ax: x + fw / 2, ay: y + fh / 2, win: [], label: questLabel });
      } else {
        this.houses.push({
          name: 'bld_' + cat + '_' + vv, x, y, s: CAT_S * (0.94 + rnd() * 0.1), fw, fh, maxH,
          ax: x + fw / 2, ay: y + fh / 2,
          win: [[-0.16 + (rnd() - 0.5) * 0.1, -0.3 - rnd() * 0.12], [0.14 + (rnd() - 0.5) * 0.1, -0.46 - rnd() * 0.14], [-0.02 + (rnd() - 0.5) * 0.14, -0.62 - rnd() * 0.1]],
        });
      }
      return true;
    };
    // хати вздовж головної вулиці кожного села (з обидвох боків) —
    // головне село густіше, села-супутники менші, хутори — 1-2 хати
    for (let vi = 0; vi < VILLAGES.length; vi++) {
      const v = VILLAGES[vi];
      const my = v.y + (v.h >> 1), mx = v.x + (v.w >> 1);
      const density = vi === 0 ? 0.92 : vi <= 2 ? 0.8 : 1;
      const step = vi === 0 ? RI(4, 5) : RI(4, 6);
      for (const side of [-1, 1]) {
        const hy = my + side * 3;
        for (let x = v.x + 1; x < v.x + v.w - 3; x += RI(step, step + 2)) {
          if (rnd() > density) continue;
          const fw = [2, 2, 3, 4][Math.floor(rnd() * 4)];
          const cat = RURAL_CATS[Math.floor(rnd() * RURAL_CATS.length)];
          placeVHouse(cat, x, hy - (side < 0 ? 2 : 0), fw, 2, 4.8 + rnd() * 1.6);
          // садибний сад — паркан/кущ за хатою
          if (rnd() < 0.3) {
            const gy = hy + side * 2;
            if (PROPS.includes('fence') && tiles[gy * MAP + (x + 1)] === 0 && !used.has((x + 1) + ':' + gy)) {
              used.add((x + 1) + ':' + gy);
              this.decor.push({ name: 'fence', x: x + 1.5, y: gy + 0.5, s: 0.9 + rnd() * 0.3 });
            }
          }
        }
      }
      // хати вздовж поперечної вулиці
      for (let y = v.y + 1; y < v.y + v.h - 3; y += RI(4, 6)) {
        if (rnd() > density * 0.7) continue;
        const cat = RURAL_CATS[Math.floor(rnd() * RURAL_CATS.length)];
        placeVHouse(cat, mx + 2, y, 2, 2, 4.8 + rnd() * 1.6);
        if (rnd() < 0.7) {
          const cat2 = RURAL_CATS[Math.floor(rnd() * RURAL_CATS.length)];
          placeVHouse(cat2, mx - 4, y + 1, 2, 2, 4.8 + rnd() * 1.6);
        }
      }
      // гражда-орієнтир у головному селі — стара садиба (низька, широка)
      if (vi === 0) {
        const gcat = BLD_POOLS['old_manor'] ? 'old_manor' : 'pech_villa';
        for (let tr = 0; tr < 20; tr++) {
          const gx = Math.round(mainV.cx + (rnd() - 0.5) * 20);
          const gy = Math.round(mainV.cy + (rnd() - 0.5) * 16);
          if (placeVHouse(gcat, gx, gy, 4, 2, 6.5)) break;
        }
      }
    }
    // сади й городи всередині сіл — зелень між хатами
    const addBushProp = (x, y, forceBush) => {
      if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return;
      if (used.has(x + ':' + y) || tiles[y * MAP + x] !== 0) return;
      const pool = forceBush ? ['bush'] : ['bush', 'tree_o', 'tree_o2', 'pine', 'flowerbed'].filter(nm => PROPS.includes(nm));
      const nm = pool[Math.floor(rnd() * pool.length)];
      if (!nm) return;
      used.add(x + ':' + y);
      const tree = nm.startsWith('tree_') || nm === 'pine';
      if (tree) {
        const spr = tinted(nm, p);
        const sprH = spr && spr.height ? spr.height : 64;
        const target = 4.6 + rnd() * 2.4;
        this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s: target * (TH / SPR) / sprH, treeTarget: target });
      } else {
        this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s: 0.8 + rnd() * 0.4 });
      }
    };
    for (const v of VILLAGES) {
      for (let x = v.x + 1; x < v.x + v.w - 1; x++) for (let y = v.y + 1; y < v.y + v.h - 1; y++) {
        if (rnd() < 0.07) addBushProp(x, y, false);
      }
    }

    // ---------- 8. КВЕСТ-ЛОКАЦІЇ В ХАЩАХ ----------
    const QUEST_SPOTS = [
      { label: 'ХАТА МОЛЬФАРА', cat: 'old_manor', fw: 3, fh: 2 },
      { label: 'РУЇНИ ОБСЕРВАТОРІЇ', cat: 'hist2b', fw: 4, fh: 2 },
      { label: 'КОЛИБА ЛІСНИКА', cat: 'solom_stal', fw: 3, fh: 2 },
      { label: 'СТАРА ГРАЖДА', cat: 'khrus', fw: 3, fh: 2 },
      { label: 'СХОВИЩЕ КОЛОНІСТІВ', cat: 'hist2', fw: 4, fh: 2 },
      { label: 'ПЕЧЕРНИЙ ВХІД', cat: 'attic', fw: 3, fh: 2 },
    ].filter(q => BLD_POOLS[q.cat]);
    let questPlaced = 0;
    for (const q of QUEST_SPOTS) {
      let ok = false;
      for (let tr = 0; tr < 60 && !ok; tr++) {
        const a = R(0, Math.PI * 2), d = 46 + R(0, 110);
        const x = Math.round(mainV.cx + Math.cos(a) * d - q.fw / 2);
        const y = Math.round(mainV.cy + Math.sin(a) * d - q.fh / 2);
        if (x < 4 || y < 4 || x + q.fw >= MAP - 4 || y + q.fh >= MAP - 4) continue;
        // не в селах і не біля пада
        if (allVDefs.some(v => x >= v.x - 3 && x < v.x + v.w + 3 && y >= v.y - 3 && y < v.y + v.h + 3)) continue;
        if (Math.hypot(x + q.fw / 2 - px, y + q.fh / 2 - py) < 24) continue;
        let clear = true;
        for (let ix = -1; ix <= q.fw && clear; ix++) for (let iy = -1; iy <= q.fh && clear; iy++) {
          const xx = x + ix, yy = y + iy;
          if (xx < 2 || yy < 2 || xx >= MAP - 2 || yy >= MAP - 2) { clear = false; continue; }
          const tt = tiles[yy * MAP + xx];
          if (tt === 1 || tt === 2 || tt === 3 || used.has(xx + ':' + yy)) clear = false;
        }
        if (!clear) continue;
        placeVHouse(q.cat, x, y, q.fw, q.fh, 8.5, q.label);
        // стежка до квест-локації — щоб могла бути цілями visit-квестів
        carveTrail(mainV.cx, mainV.cy, x + q.fw / 2, y + q.fh / 2);
        questPlaced++;
        ok = true;
      }
    }

    // ---------- 9. ВИЗНАЧНІ МІСЦЯ (POI) — ПОЛОНИНИ, СКЕЛІ, ПАСІЧКИ ----------
    const WILD_POIS = [
      { name: 'СКЕЛЬНІ ВЕЖІ', desc: 'Камінні піки стирчать із хащ. Тут вітер співає старі пісні, а каміння збирає блискавки.', props: ['mtn_rock', 'mtn_rock2', 'mtn_rock'] },
      { name: 'ПОЛОНИНА ВІТРІВ', desc: 'Галявина високо над селами: трави шумлять морем, вівці дзвіночать дзвониками.', props: ['bench_r', 'bush', 'fence_park'] },
      { name: 'СТАРИЙ МЛИН', desc: 'Вітряк скрипить ще з часів перших колоністів. Борошно тут брали всі села довкола.', props: ['crate', 'fence', 'bench_r'] },
      { name: 'ПАСІЧКА ДІДА ОНУФРІЯ', desc: 'Ульї гудуть серед смерек. Мед міняють на все — навіть на новини з космосу.', props: ['crate2', 'crate3', 'bush'] },
      { name: 'ГІРСЬКЕ ОЗЕРЦО', desc: 'Маленьке дзеркало води серед хащ. Риба клює, але відпочивати тут — головне.', props: ['bench_r', 'bush'] },
    ];
    for (const wp of WILD_POIS) {
      let spot = null;
      for (let tr = 0; tr < 60 && !spot; tr++) {
        const a = R(0, Math.PI * 2), d = 50 + R(0, 110);
        const x = Math.round(mainV.cx + Math.cos(a) * d);
        const y = Math.round(mainV.cy + Math.sin(a) * d);
        if (x < 5 || y < 5 || x >= MAP - 5 || y >= MAP - 5) continue;
        if (allVDefs.some(v => x >= v.x - 3 && x < v.x + v.w + 3 && y >= v.y - 3 && y < v.y + v.h + 3)) continue;
        if (Math.hypot(x - px, y - py) < 28) continue;
        let clear = true;
        for (let ix = -1; ix <= 1 && clear; ix++) for (let iy = -1; iy <= 1 && clear; iy++) {
          const tt = tiles[(y + iy) * MAP + (x + ix)];
          if (tt !== 0 || used.has((x + ix) + ':' + (y + iy))) clear = false;
        }
        if (clear) spot = { x, y };
      }
      if (!spot) continue;
      used.add(spot.x + ':' + spot.y);
      this.buildings.push({ kind: 'poi', x: spot.x, y: spot.y, label: wp.name, poiDesc: wp.desc });
      this.pois.push({ x: spot.x + 0.5, y: spot.y + 0.5, name: wp.name, desc: wp.desc, district: 'wild' });
      // стежка до POI
      carveTrail(mainV.cx, mainV.cy, spot.x, spot.y);
      // антураж навколо
      for (const pn of wp.props) {
        if (!PROPS.includes(pn)) continue;
        const ox = spot.x + RI(-2, 2), oy = spot.y + RI(-2, 2);
        if (ox < 2 || oy < 2 || ox >= MAP - 2 || oy >= MAP - 2) continue;
        if (used.has(ox + ':' + oy) || tiles[oy * MAP + ox] !== 0) continue;
        used.add(ox + ':' + oy);
        this.decor.push({ name: pn, x: ox + 0.5, y: oy + 0.5, s: 0.9 + rnd() * 0.4 });
      }
    }
    // майдан села — теж POI
    this.pois.push({ x: bx + 0.5, y: by + 2.5, name: 'СІЛЬСЬКИЙ МАЙДАН', desc: 'Серце села: крамниці, майстерні й штаб рейнджерів. Тут усі новини — від сіна до зірок.', district: 'village' });

    // ---------- 10. ФОНАРІ ВДОЛЖ ВУЛИЦЬ СІЛ ----------
    const lampProp = LAMP_PROPS.find(lp => PROPS.includes(lp)) || null;
    const lampSpr = lampProp ? tinted(lampProp, p) : null;
    const lampS = lampSpr && lampSpr.height ? (5.2 * (TH / SPR)) / lampSpr.height : 1.15;
    for (const v of VILLAGES) {
      const my = v.y + (v.h >> 1);
      for (let x = v.x + 2; x < v.x + v.w - 2; x += RI(4, 6)) {
        for (const ly of [my - 1, my + 2]) {
          if (ly < 2 || ly >= MAP - 2) continue;
          if (tiles[ly * MAP + x] !== 0 || used.has(x + ':' + ly)) continue;
          used.add(x + ':' + ly);
          if (lampProp) this.decor.push({ name: lampProp, x: x + 0.5, y: ly + 0.5, s: lampS, isLamp: true, lampTarget: 5.2 });
          this.lamps.push({ x: x + 0.5, y: ly + 0.5 });
          break;
        }
      }
    }
    // фонарі по кутах майдану
    for (const [dxl, dyl] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      const lx = bx + dxl, ly = by + dyl;
      if (lx < 2 || ly < 2 || lx >= MAP - 2 || ly >= MAP - 2) continue;
      if (used.has(lx + ':' + ly)) continue;
      used.add(lx + ':' + ly);
      if (lampProp) this.decor.push({ name: lampProp, x: lx + 0.5, y: ly + 0.5, s: lampS, isLamp: true, lampTarget: 5.2 });
      this.lamps.push({ x: lx + 0.5, y: ly + 0.5 });
    }

    // ---------- 11. ХАЩІ — ЩІЛЬНИЙ ЛІС ПО ВСЬОМУ СВІТУ ----------
    // патчами (значеневий шум): хащі 40% + підлісок, рідколісся, полонини.
    // Села тримають чистими (сади всередині — крок 7), стежки — вільні.
    // v26: хащі Беллума вигоріли — мертві дерева замість смерек
    const TREE_POOL = ((p.galaxy === 'bellum')
      ? ['war_deadtree', 'war_deadtree', 'bush']
      : ['pine', 'pine', 'pine', 'tree_o', 'tree_o2', 'tree_lime', 'tree_park']).filter(nm => PROPS.includes(nm));
    const BUSH_OK = PROPS.includes('bush');
    const addTreeProp = (nm, x, y, tall) => {
      if (!PROPS.includes(nm)) return;
      used.add(x + ':' + y);
      const spr = tinted(nm, p);
      const sprH = spr && spr.height ? spr.height : 64;
      const target = tall ? (4.8 + rnd() * 3.8) : (2.6 + rnd() * 1.8);
      this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s: target * (TH / SPR) / sprH, treeTarget: target });
    };
    const inVillageZone = (x, y, m) => allVDefs.some(v => x >= v.x - m && x < v.x + v.w + m && y >= v.y - m && y < v.y + v.h + m);
    const inPadZone = (x, y) => Math.abs(x - px) < 13 && Math.abs(y - py) < 11;
    for (let x = 3; x < MAP - 3; x++) {
      for (let y = 3; y < MAP - 3; y++) {
        const i = y * MAP + x;
        const t = tiles[i];
        if (t === 1) {
          // валуни на горах
          if (rnd() < 0.22) {
            const rn = ['mtn_rock', 'mtn_rock2', 'mtn_rock3'][Math.floor(rnd() * 3)];
            const rspr = tinted(rn, p);
            const rH = rspr && rspr.height ? rspr.height : 40;
            this.rocks.push({ name: rn, x: x + 0.5, y: y + 0.5, s: (2.6 + rnd() * 2.9) * (TH / SPR) / (rH * 1.15), rockTarget: 2.6 + rnd() * 2.9 });
          }
          continue;
        }
        if (t !== 0 || used.has(x + ':' + y)) continue;
        if (inVillageZone(x, y, 1) || inPadZone(x, y)) continue;
        const fn = fnoise(x, y, 91);
        let treeP, bushP;
        if (fn > 0.56) { treeP = 0.42; bushP = 0.30; }       // ХАЩІ
        else if (fn > 0.46) { treeP = 0.18; bushP = 0.11; }  // рідколісся
        else { treeP = 0.05; bushP = 0.055; }                // полонини/луги
        const h2 = ih(x, y, 55);
        if (h2 < treeP) {
          addTreeProp(TREE_POOL[Math.floor(rnd() * TREE_POOL.length)], x, y, rnd() < 0.55);
          // підлісок — кущ поруч із деревом (хащі)
          if (BUSH_OK && rnd() < bushP) {
            const bx3 = x + (rnd() < 0.5 ? -1 : 1), by3 = y + (rnd() < 0.5 ? -1 : 1);
            if (bx3 > 2 && by3 > 2 && bx3 < MAP - 2 && by3 < MAP - 2 &&
                tiles[by3 * MAP + bx3] === 0 && !used.has(bx3 + ':' + by3)) {
              used.add(bx3 + ':' + by3);
              this.decor.push({ name: 'bush', x: bx3 + 0.5, y: by3 + 0.5, s: 0.75 + rnd() * 0.35 });
            }
          }
        } else if (h2 < treeP + bushP && BUSH_OK) {
          used.add(x + ':' + y);
          this.decor.push({ name: 'bush', x: x + 0.5, y: y + 0.5, s: 0.75 + rnd() * 0.35 });
        }
      }
    }

    // ---------- 12. КОЛІЗІЯ + ТУРЕЛІ + ГЕЙМПЛЕЙ ----------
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
      else if (b.kind === 'poi') markSolid(b.x, b.y, 1, 1);
      // космодром прохідний — стартовий майданчик
    }
    this.solid = solid;

    // турелі — по кутах аеродрому + 2 біля майдану (частина пошкоджені)
    const turretSpots = [
      [padX - 9, padY - 7], [padX + 8, padY - 7], [padX - 9, padY + 6], [padX + 8, padY + 6],
      [sqX + 1, sqY + sqH - 2], [sqX + sqW - 2, sqY + sqH - 2],
    ];
    turretSpots.forEach(([tx, ty], idx) => {
      for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) {
        const xx = tx + ix, yy = ty + iy;
        if (xx > 1 && yy > 1 && xx < MAP - 1 && yy < MAP - 1) { used.delete(xx + ':' + yy); tiles[yy * MAP + xx] = 3; roadDir[yy * MAP + xx] = 0; }
      }
      used.add(tx + ':' + ty);
      const broken = idx >= 4 && rnd() < 0.5;
      this.turrets.push({
        x: tx + 0.5, y: ty + 0.5, broken, cd: 0,
        model: TURRET_SPRITES[idx % TURRET_SPRITES.length],
      });
    });

    // NPC не всередині будівель — виштовхуємо на вільний тайл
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

    // v29 СЮЖЕТ: сюжетні NPC у селах — спавн після виштовхування (іні вільні точки)
    try { spawnStoryNpcs(this, p, rnd, { px, py, plazaC }); } catch (e) { console.warn('story spawn v', e); }

    // ---------- 13. ГРОМАДЯНИ-КВЕСТОДАВЦІ — ПО СЕЛАХ ----------
    const charForRoles = (roleId) => {
      const role = CITIZEN_ROLES.find(r => r.id === roleId) || CITIZEN_ROLES[3];
      return role.chars[Math.floor(rnd() * role.chars.length)];
    };
    // пасажири — 2 біля пада, решта в селах
    const nPass = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < nPass; i++) {
      const name = CITIZEN_NAMES[Math.floor(rnd() * CITIZEN_NAMES.length)];
      const targets = PLANETS.filter(pl => !pl.hidden && pl.id !== p.id);
      const target = targets[Math.floor(rnd() * targets.length)];
      const dist = Math.hypot(
        (p.pos?.x ?? 0) - (target.pos?.x ?? 0),
        (p.pos?.y ?? 0) - (target.pos?.y ?? 0));
      const reward = 160 + Math.round(dist * 0.6);
      let pxx = px + 3 + rnd() * 6, pyy = py + 2 + rnd() * 5;
      if (i >= 2) {
        const v2 = VILLAGES[i % VILLAGES.length];
        pxx = v2.cx + (rnd() - 0.5) * 8; pyy = v2.cy + (rnd() - 0.5) * 8;
      }
      this.npcs.push({
        kind: 'passenger', name, char: charForRoles(['casual', 'suit', 'worker'][Math.floor(rnd() * 3)]),
        x: pxx, y: pyy,
        color: '#ffd76e', marker: '!',
        target: target.id, reward, xp: 40,
        want: PASSENGER_WANTS[Math.floor(rnd() * PASSENGER_WANTS.length)].replace('{to}', target.name),
      });
    }
    // містяни з мініквестами — кожен у СВОЄМУ селі/хуторі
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
      const v2 = VILLAGES[(i + 1) % VILLAGES.length];
      this.npcs.push({
        kind: 'citizen', name, cqKey: key,
        char: charForRoles(CITIZEN_ROLES[Math.floor(rnd() * CITIZEN_ROLES.length)].id),
        x: v2.cx + (rnd() - 0.5) * 12,
        y: v2.cy + (rnd() - 0.5) * 10,
        color: '#9fdcff',
      });
    }

    // ---------- 14. ПЕРЕХОЖІ — У СЕЛАХ І НА ПОЛОНИНАХ ----------
    const nWalkers = 64 + Math.floor(rnd() * 26);
    const walkOk = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      if (xi < 2 || yi < 2 || xi >= MAP - 2 || yi >= MAP - 2) return false;
      const tt = tiles[yi * MAP + xi];
      return (tt === 0 || tt === 3 || tt === 4) && !solid[yi * MAP + xi];
    };
    for (let i = 0; i < nWalkers; i++) {
      const role = CITIZEN_ROLES[Math.floor(rnd() * CITIZEN_ROLES.length)];
      let ax2, ay2, spread, roam;
      const roll = rnd();
      if (roll < 0.68) {
        const v2 = VILLAGES[Math.floor(rnd() * Math.min(VILLAGES.length, 3))];
        ax2 = v2.cx; ay2 = v2.cy; spread = v2.w / 2 + 6; roam = 10 + rnd() * 10;
      } else {
        // пасічники/ грибники по стежках і полонинах
        const a2 = rnd() * Math.PI * 2, d2 = 40 + rnd() * 90;
        ax2 = mainV.cx + Math.cos(a2) * d2; ay2 = mainV.cy + Math.sin(a2) * d2;
        spread = 14; roam = 18 + rnd() * 22;
      }
      let wx = ax2 - spread + rnd() * spread * 2, wy = ay2 - spread + rnd() * spread * 2;
      for (let tr = 0; tr < 14 && !walkOk(wx, wy); tr++) {
        wx = ax2 - spread + rnd() * spread * 2; wy = ay2 - spread + rnd() * spread * 2;
      }
      if (!walkOk(wx, wy)) continue;
      this.npcs.push({
        kind: 'walker', name: '', char: charForRoles(role.id),
        x: wx, y: wy,
        walkT: rnd() * 4, dir: 'F', wanderT: rnd() * 3, vx: 0, vy: 0,
        homeX: wx, homeY: wy, roamR: roam,
        district: 'village',
        tint: p.faction === 'Пірати Пустоти' ? '#e8a8a0' : (rnd() < 0.12 ? NATION_TINT[p.faction] || null : null),
      });
    }

    // ---------- 15. АВТО — ТІЛЬКИ ПАРКОВАНІ БІЛЯ ХАТ (село, не місто) ----------
    for (let i = 0; i < 8 + Math.floor(rnd() * 5); i++) {
      const v2 = VILLAGES[Math.floor(rnd() * VILLAGES.length)];
      const my = v2.y + (v2.h >> 1);
      const cxx = v2.x + 2 + Math.floor(rnd() * Math.max(1, v2.w - 4));
      const side = rnd() < 0.5 ? -1 : 1;
      const cyy = my + side * 2;
      if (cxx < 2 || cyy < 2 || cxx >= MAP - 2 || cyy >= MAP - 2) continue;
      if (tiles[cyy * MAP + cxx] !== 0 || used.has(cxx + ':' + cyy)) continue;
      used.add(cxx + ':' + cyy);
      this.cars.push({
        x: cxx + 0.5, y: cyy + 0.5,
        dx: side < 0 ? 1 : -1, dy: 0,
        speed: 0, model: pickCarModel(rnd), variant: Math.floor(rnd() * 4),
        damaged: rnd() < 0.3, waitT: 0, parked: true,
      });
    }

    // ---------- 16. РЕСУРСНІ ВУЗЛИ ПО ДИКІЙ МІСЦЕВОСТІ ----------
    for (let n = 0; n < 110; n++) {
      const x = 6 + Math.floor(rnd() * (MAP - 12));
      const y = 6 + Math.floor(rnd() * (MAP - 12));
      if (tiles[y * MAP + x] !== 0 && tiles[y * MAP + x] !== 3 && tiles[y * MAP + x] !== 4) continue;
      if (solid[y * MAP + x]) continue;
      if (Math.hypot(x - px, y - py) < 6) continue;
      const good = rnd() < 0.6 ? 'crystal' : 'metal';
      this.nodes.push({ x: x + 0.5, y: y + 0.5, good, amount: 3 + Math.floor(rnd() * 4) });
    }

    // ---------- 17. ВОРОГИ (піратські дрони) — У ХАЩАХ ----------
    const eCount = Math.min(34, p.danger * 5 + 4);
    for (let e = 0; e < eCount; e++) {
      let x = 0, y = 0, ok = false;
      for (let tr = 0; tr < 40 && !ok; tr++) {
        x = 10 + Math.floor(rnd() * (MAP - 20));
        y = 10 + Math.floor(rnd() * (MAP - 20));
        const t = tiles[y * MAP + x];
        if ((t === 0 || t === 3 || t === 4) && !solid[y * MAP + x] &&
            Math.hypot(x - px, y - py) > 16 && Math.hypot(x - mainV.cx, y - mainV.cy) > 14) ok = true;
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

    // ---------- 18. БАНДА РЕЙДЕРІВ — ТАБІР У ГОРАХ ----------
    const gangColors = ['#ff5a4e', '#e8744e', '#c94e8a', '#ff9a5a'];
    const gangNames = ['«Ржаві Клешні»', '«Пустотні Брати»', '«Сірий Ринок»', '«Кислотні»'];
    {
      let gx = 0, gy = 0, gok = false;
      for (let tr = 0; tr < 60 && !gok; tr++) {
        const a2 = rnd() * Math.PI * 2, d2 = 50 + rnd() * 80;
        gx = Math.round(mainV.cx + Math.cos(a2) * d2);
        gy = Math.round(mainV.cy + Math.sin(a2) * d2);
        if (gx < 4 || gy < 4 || gx >= MAP - 4 || gy >= MAP - 4) continue;
        const t2 = tiles[gy * MAP + gx];
        if ((t2 === 0 || t2 === 4) && !solid[gy * MAP + gx] &&
            Math.hypot(gx - px, gy - py) > 26) gok = true;
      }
      if (gok) {
        const members = 3 + Math.floor(rnd() * 2);
        for (let m = 0; m < members; m++) {
          let mx2 = gx, my2 = gy, mok = false;
          for (let tr = 0; tr < 12 && !mok; tr++) {
            mx2 = gx + Math.round((rnd() - 0.5) * 8); my2 = gy + Math.round((rnd() - 0.5) * 8);
            if (mx2 < 2 || my2 < 2 || mx2 >= MAP - 2 || my2 >= MAP - 2) continue;
            const t2 = tiles[my2 * MAP + mx2];
            if ((t2 === 0 || t2 === 3 || t2 === 4) && !solid[my2 * MAP + mx2]) mok = true;
          }
          if (!mok) continue;
          this.gangs.push({
            kind: 'gang', x: mx2 + 0.5, y: my2 + 0.5,
            hp: 45 + p.danger * 15, hpMax: 45 + p.danger * 15,
            dmg: 7 + p.danger * 2, speed: 2.5,
            aggro: 7.5, atkCd: 0,
            wanderT: rnd() * 3, vx: 0, vy: 0, walkT: rnd() * 4, dir: 'F',
            homeX: mx2 + 0.5, homeY: my2 + 0.5,
            color: gangColors[m % gangColors.length],
            gangName: gangNames[0],
            aggroed: false, flash: 0, dead: false,
          });
        }
      }
    }

    // ---------- 19. КАПІТАН ХОВАЄТЬСЯ В СЕЛІ ----------
    this.captain = null;
    if (p.beacon) {
      const capNames = ['Капітан Орлик', 'Капітан Вельт', 'Капітан Сойка', 'Капітан Рут', 'Капітан Гайворон'];
      const capName = capNames[Math.floor(rnd() * capNames.length)];
      const cv = VILLAGES[1 + Math.floor(rnd() * Math.max(1, VILLAGES.length - 1))] || mainV;
      this.captain = {
        kind: 'captain', name: capName, x: cv.cx, y: cv.cy,
        walkT: rnd() * 4, dir: 'F', wanderT: rnd() * 3, vx: 0, vy: 0,
        homeX: cv.cx, homeY: cv.cy, roamR: 14,
        color: '#ffd76e', district: 'village',
        poiHint: this.pois.length ? this.pois[Math.floor(rnd() * this.pois.length)].name : 'сільський майдан',
      };
      this.npcs.push(this.captain);
    }

    // ---------- 20. АМБІЄНТНІ ДРОНИ НАД СЕЛАМИ ----------
    for (let d = 0; d < 3 + Math.floor(rnd() * 2); d++) {
      const a2 = rnd() * Math.PI * 2;
      const rr2 = 14 + rnd() * 70;
      this.drones.push({
        x: mainV.cx + Math.cos(a2) * rr2, y: mainV.cy + Math.sin(a2) * rr2,
        ang: rnd() * Math.PI * 2, spin: (rnd() < 0.5 ? 1 : -1) * (0.25 + rnd() * 0.4),
        orbR: 6 + rnd() * 14, bob: rnd() * 6, speed: 0.5 + rnd() * 0.5,
      });
    }

    // ---------- СПАВН РЕЙНДЖЕРА + ЗАПІКАННЯ ----------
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

    // ---------- АТМОСФЕРА + ЗЕМЛЯ ----------
    // v29: місто вже активне — збій запікання не залишає чорний екран назавжди
    try {
      this.atmos = new CityAtmos(p);
      this.bakeGround();
    } catch (e) {
      console.error('[village] атмосфера/запікання — частковий вхід', e);
      this.groundChunks = [];
    }
    // v28: статичний depth-список для render() — сортуємо один раз
    try { this.rebuildStaticDepth(); } catch (e) { this._staticDepth = []; }

    const nMtn = (() => { let c = 0; for (let i = 0; i < MAP * MAP; i++) if (tiles[i] === 1) c++; return c; })();
    const mtnPct = Math.round(100 * nMtn / (MAP * MAP));
    let forestCount = 0;
    for (const d of this.decor) if (d.treeTarget) forestCount++;
    toast(`${p.name} · ${p.station} — Карпати: ${VILLAGES.length} сіл · гір ${mtnPct}% мапи · дерев ${forestCount} · річки ${nRiv} · квест-локацій: ${questPlaced}`, 4200);
    this.hintOnce('carpatia_v24', 'КАРПАТІЯ: дикий світ — хребти гір, хащі смерек, річки й полонини. Села шукайте по ґрунтових стежках: головне село з майданом біля космодрому, решта — по всій долині. ТЕЛЕФОН [P] → МІСЦЯ покаже пасічки й скелі.');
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
    // v29 АДАПТИВНІСТЬ: на телефонах — менше запікання (BAKE 0.24 замість 0.32
    // ≈44 МБ замість ≈100 МБ heap) і куски 1024px замість 2048px. Чіткість
    // доріг/розмітки зблизька не губиться — її малює «чіткий прохід» тайлів.
    const isPhone = IS_TOUCH || 'ontouchstart' in window;
    // v29: на слабких пристроях (≤2 ГБ RAM за Device Memory API) кеш не ведемо —
    // кожна посадка перезапікає землю (тепер дешево: 0.24 + CPU-канваси).
    const weakDev = (navigator.deviceMemory || 8) <= 2;
    // v29 КЕШ: на десктопі повторний вхід у ТОЙ САМИЙ місто — без перезапіку.
    const reuse = !isPhone && !weakDev && GROUND_CACHE && GROUND_CACHE.planetId === this.planet.id &&
                  GROUND_CACHE.chunks && GROUND_CACHE.chunks.length;
    if (reuse) {
      if (this.groundChunks && this.groundChunks !== GROUND_CACHE.chunks) {
        for (const ch of this.groundChunks) closeSnap(ch.c);
      }
      this.groundChunks = GROUND_CACHE.chunks;
      this.groundCanvas = null;
      this.groundW = GROUND_CACHE.w; this.groundH = GROUND_CACHE.h;
      this._bakeGR = GROUND_CACHE.gr;
      return;
    }
    // v20d+v29: куски землі попереднього міста (і старий кеш іншого міста) —
    // ЗАКРИВАЄМО. CPU-канваси не мають нативних бітмапів — closeSnap no-op,
    // але лишається коректним для будь-якого стану.
    if (GROUND_CACHE && GROUND_CACHE.chunks !== this.groundChunks) {
      for (const ch of GROUND_CACHE.chunks) closeSnap(ch.c);
    }
    GROUND_CACHE = null;
    for (const ch of (this.groundChunks || [])) closeSnap(ch.c);
    const GR = isPhone ? 0.24 : BAKE;
    this._bakeGR = GR;
    const GW = Math.ceil(MAP * TW * GR) + 260;
    const GH = Math.ceil(MAP * TH * GR) + 440;
    // v7: канвас землі розбито на КУСКИ. Єдиний канвас 6596×3608
    // перевищує ліміт текстури GPU слабких пристроїв/headless-рендерів —
    // частина растеризації втрачається, крізь «діри» проглядає небо.
    // v29 ФІКС ЧОРНОГО ЕКРАНА: куски тепер mkCanvas — CPU-заякорені
    // (willReadFrequently:true). Раніше звичайний canvas перетворювався
    // snapInto на GPU ImageBitmap (~100 МБ текстур): на телефонах GPU
    // ВИКИДАВ їх під тиском пам'яті → drawImage малював порожнечу →
    // ЧОРНИЙ ЕКРАН, а вотчдог у відповідь запускав перезапікання →
    // періодичні фризи. CPU-якір робить евікіцію неможливою (v21).
    const CHUNK = isPhone ? 1024 : 2048;
    const COLS = Math.max(1, Math.ceil(GW / CHUNK)), ROWS = Math.max(1, Math.ceil(GH / CHUNK));
    const cW = Math.ceil(GW / COLS), cH = Math.ceil(GH / ROWS);
    const chunks = [];
    for (let ci = 0; ci < COLS; ci++) for (let cj = 0; cj < ROWS; cj++) {
      const c = mkCanvas(Math.max(1, Math.min(cW, GW - ci * cW)), Math.max(1, Math.min(cH, GH - cj * cH)));
      const g = c.g;
      g.translate(-ci * cW, -cj * cH);
      const chunk = { c, gx: ci * cW, gy: cj * cH, g, w: c.width, h: c.height };
      snapInto(chunk, 'c');   // v29: CPU-заякорений — ImageBitmap не створюється (no-op)
      chunks.push(chunk);
    }
    const PADX = GW / 2, PADY = 210;
    const b = this.planet.biome;
    // v22: село — ґрунтові дороги (утоптана земля замість асфальту)
    const roadA = this.cityVillage ? '#6e6353' : '#333b47';
    const roadB = this.cityVillage ? '#665c4c' : '#303843';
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
      else if (t === 3) color = ((x + y) & 1) ? roadA : roadB;   // асфальт/ґрунт — два тони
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
    // v29: десктоп кешує останнє запечене місто — швидкий повторний вхід
    if (!isPhone && !weakDev) GROUND_CACHE = { planetId: this.planet.id, chunks, w: GW, h: GH, gr: GR };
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
    return `${this.archetype === 'village' ? 'сільське планування' : this.archetype === 'radial' ? 'радіальне планування' : this.archetype === 'twin' ? 'двійне ядро' : this.archetype === 'ribbon' ? 'стрічковий бульвар' : 'квартальне'} · крок ${this.stepX || 14}/${this.stepY || 14} · проспекти через ${this.avEvery || 3}`;
  }

  questGiverName(p) {
    const q = SIDE_QUESTS.find(x => x.id === p.quest);
    return q ? q.giver : 'Квест-пост';
  }

  exit() {
    this.active = false;
    this.interior = null;
    // v28 ПЕРФОРМАНС/ПАМ'ЯТЬ: раніше все місто лишалося жити у пам'яті
    // під час польоту в космосі — 4-6 тис. будинків, 3-5 тис. пропсів,
    // натовп, авто. На мобільних це давало GC-паузи. Звільняємо все
    // важке; enter() перегенерує місто детерміновано за seed.
    // v29: куски землі ТУТ НЕ ЗАКРИВАЄМО — bakeGround кладе останнє
    // місто в односотовий кеш (десктоп: повторний вхід без перезапіку)
    // або закриває сам при перезапіку (телефон). Закриття тут знищило б
    // кеш і повернуло чорну землю на повторному вході.
    this.groundChunks = null;
    this.houses = [];
    this.rocks = [];
    this.decor = [];
    this.npcs = [];
    this.cars = [];
    this.nodes = [];
    this.enemies = [];
    this.tracers = [];
    this.gangs = [];
    this.drones = [];
    this.lamps = [];
    this._staticDepth = null;
    this._rmCache = null;
    this._tileCache = null;   // v29: тайли іншого міста не можуть рендеритись старими спрайтами
    // tiles/solid (Uint8Array 102 400) лишаємо — вони потрібні системам
    // збереження/телефону і важать лише 200 КБ; buildings лишаємо для UI.
  }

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
    this._lastDt = dt;   // v28: реальний dt для атмосферних частинок (дощ/сніг/пісок)
    if (!this.active) return;
    this.t += dt;
    const p = this.planet;
    const frozen = panelOpen() || dialogOpen();

    // ---------- v27: ВОТЧДОГ СПРАЙТІВ — самозцілення «білих прямокутників» ----------
    // Кожні ~2 с пробує ОДНУ групу живих джерел (по колу). Деградований запис
    // (суцільна непрозора плашка замість спрайта з прозорими полями) тут же
    // перегенеровується — деталь нижче, у spriteWatchdog().
    this._wdT = (this._wdT === undefined ? 2.0 : this._wdT) - dt;
    if (this._wdT <= 0) { this._wdT = 2.0; this.spriteWatchdog(); }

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

    // v19: під час поїздки таксі рух гравця вимкнено — веде таксист
    const riding = !!(this.taxi && this.taxi.st === 'riding');
    if (!frozen && !riding) {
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
      this.swordCd -= dt;   // v30 ФІКС: перезарядка меча ніде не зменшувалась — він бив ОДИН раз на все посещення
      if ((this.keys['Space'] || this.keys['KeyF'] || TouchState.fire) && this.fireCd <= 0) this.tryFire();
      if (this.keys['KeyX']) { this.keys['KeyX'] = false; useMedkit(); }
      // v19: меч [G] — зближений бій проти банд (і дронів); v30: серія ударів (комбо)
      if (this.keys['KeyG'] || TouchState.sword) {
        this.keys['KeyG'] = false; TouchState.sword = false;
        if (this.swordCd <= 0) this.trySword();
      }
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

    // ---------- ПЕРЕХОЖІ / КАПІТАН (v19: ходять своїм районом, не скупчуються) ----------
    // v28: список перехожих будуємо ОДИН РАЗ за кадр (не в середині циклу) —
    // «вікно сусідів» нижче працює за індексами без indexOf у циклі
    const wl = this._walkWin || (this._walkWin = []);
    wl.length = 0;
    for (const o of this.npcs) if (o.kind === 'walker' || o.kind === 'captain') wl.push(o);
    const wn = wl.length;
    let wi = -1;
    for (const n of this.npcs) {
      if (n.kind !== 'walker' && n.kind !== 'captain') continue;
      wi++;   // порядок this.npcs відповідає порядку wl (філтр унікальний за kind)
      const roam = n.kind === 'captain' ? (n.roamR || 16) : (n.roamR || 24);
      n.walkT += dt * (Math.hypot(n.vx, n.vy) > 0.05 ? 4.5 : 1.2);
      n.wanderT -= dt;
      if (n.wanderT <= 0) {
        n.wanderT = 1.6 + Math.random() * 2.8;
        const a = Math.random() * Math.PI * 2;
        // 80% часу гуляють, 20% стоять (балачки/вітрини)
        const go = Math.random() < 0.8;
        const spd = n.kind === 'captain' ? 0.5 : 0.62;
        n.vx = go ? Math.cos(a) * spd : 0;
        n.vy = go ? Math.sin(a) * spd : 0;
        // тягнуться додому, якщо забрели за радіус району
        const dh = Math.hypot(n.x - n.homeX, n.y - n.homeY);
        if (dh > roam && go) {
          n.vx = ((n.homeX - n.x) / dh) * spd;
          n.vy = ((n.homeY - n.y) / dh) * spd;
        }
      }
      if (n.vx || n.vy) {
        const sp = 1.2 * dt;
        let nx = n.x + n.vx * sp, ny = n.y + n.vy * sp;
        // легке розштовхування — перехожі не зливаються в одну точку.
        // v28 ПЕРФОРМАНС: раніше кожен перехожий перевіряв УСІХ npcs
        // (~200×200 = 40 тис. ітерацій щокадру). Тепер — «вікно сусідів»:
        // кожен перевіряє наступні 10 перехожих у списку (по колу): 2 тис.
        // ітерацій; перехожі гуляють групами за індексом спавну, тому
        // сусіди в списку — сусіди і на вулиці.
        if (wn > 1) {
          for (let k = 1; k <= 10; k++) {
            const o = wl[(wi + k) % wn];
            if (o === n) continue;
            const ddx = n.x - o.x, ddy = n.y - o.y;
            const dd2 = ddx * ddx + ddy * ddy;
            if (dd2 > 0.0001 && dd2 < 0.5) { nx += ddx * 0.35 * dt; ny += ddy * 0.35 * dt; }
          }
        }
        const t = this.tileAt(nx, ny);
        const si = Math.floor(ny) * MAP + Math.floor(nx);
        // v8: перехожі НЕ виходять на проїжу частину — тільки ґрунт і тротуар;
        // v19: межа гуляння — свій район (roamR від дому), не 40 тайлів від центру
        if ((t === 0 || t === 4) && !(this.solid && this.solid[si])) {
          n.x = nx; n.y = ny;
        } else { n.wanderT = 0.3 + Math.random() * 0.5; }   // v28: не перевибір напряму щокадру — не «тремтять» біля стін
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

    // ---------- v19: ТАКСІ (виклик телефону → приїзд → посадка [E] → поїздка) ----------
    this.updateTaxi(dt, frozen);

    // ---------- v19: БАНДИ (штурмовики міста) ----------
    for (const gm of this.gangs) {
      if (gm.dead) continue;
      if (gm.war) continue;   // v21: бійці Беллума — їх веде updateWar
      gm.atkCd -= dt;
      gm.flash = Math.max(0, gm.flash - dt);
      const pd = Math.hypot(this.player.x - gm.x, this.player.y - gm.y);
      if (!frozen && !(this.taxi && this.taxi.st === 'riding') && pd < gm.aggro) {
        if (!gm.aggroed) {
          gm.aggroed = true;
          toast(`БАНДА ${gm.gangName} НАПАДАЄ! МЕЧ [G] або ВОГОНЬ [Пробіл]`, 3600, 'bad');
        }
        const ux = (this.player.x - gm.x) / (pd || 1);
        const uy = (this.player.y - gm.y) / (pd || 1);
        const sp = gm.speed * dt;
        const nx = gm.x + ux * sp, ny = gm.y + uy * sp;
        if (!this.blocked(nx, gm.y)) gm.x = nx;
        if (!this.blocked(gm.x, ny)) gm.y = ny;
        gm.walkT += dt * 7;
        const vert = ux + uy, horiz = ux - uy;
        gm.dir = Math.abs(vert) >= Math.abs(horiz) ? (vert > 0 ? 'F' : 'B') : (horiz > 0 ? 'R' : 'L');
        if (pd < 1.05 && gm.atkCd <= 0) {
          gm.atkCd = 0.95;
          G.player.hp -= gm.dmg;
          this.player.flash = 0.3;
          if (G.player.hp <= 0) this.playerDown();
        }
      } else {
        // тримаються своєї зони: гуляють коло «дому» банди
        gm.wanderT -= dt;
        if (gm.wanderT <= 0) {
          gm.wanderT = 2 + Math.random() * 3;
          const a = Math.random() * Math.PI * 2;
          gm.vx = Math.cos(a) * 0.4;
          gm.vy = Math.sin(a) * 0.4;
        }
        if (gm.vx || gm.vy) {
          const sp = gm.speed * 0.45 * dt;
          const nx = gm.x + gm.vx * sp, ny = gm.y + gm.vy * sp;
          if (!this.blocked(nx, gm.y) && Math.hypot(nx - gm.homeX, ny - gm.homeY) < 9) gm.x = nx;
          if (!this.blocked(gm.x, ny) && Math.hypot(gm.x - gm.homeX, ny - gm.homeY) < 9) gm.y = ny;
          gm.walkT += dt * 3;
        }
      }
    }

    // ---------- v21: ВІЙНА БЕЛЛУМА (50×50, вибухи, респавн) ----------
    if (this.war) updateWar(this, dt, frozen);

    // ---------- v19: АМБІЄНТНІ ДРОНИ МІСТА ----------
    // кружляють навколо базової точки над кварталами (живий трафік над дахами)
    for (const d of this.drones) {
      if (d.baseX === undefined) { d.baseX = d.x; d.baseY = d.y; }
      d.ang += d.spin * dt;
      d.x = d.baseX + Math.cos(d.ang) * d.orbR;
      d.y = d.baseY + Math.sin(d.ang) * d.orbR * 0.7;
    }

    // ---------- ТУРЕЛІ: оборона міста (v19: теж б'є бандитів) ----------
    for (const t of this.turrets) {
      if (t.broken) continue;
      t.cd -= dt;
      if (t.cd <= 0) {
        let best = null, bd = Infinity;
        const scan = (list) => {
          for (const e of list) {
            if (e.dead) continue;
            const d = Math.hypot(e.x - t.x, e.y - t.y);
            if (d < 7.5 && d < bd) { bd = d; best = e; }
          }
        };
        scan(this.enemies);
        scan(this.gangs);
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
    // v28 ПЕРФОРМАНС: рендер щокадру, але на ПАУЗІ (меню/ESC — main.js
    // передає dt=0.0001) місто НЕ перерисовується 60 разів/с за непрозорим
    // меню — раніше повний кадр міста малювався просто так.
    // ОПИТУВАННЯ сцени (updatePrompt → nearestInteract: ~350 кандидатів +
    // сортування + запис innerHTML у DOM) троттлиться до ~8 Гц.
    if (dt > 0.001) {
      this.render();
      this._promptT = (this._promptT || 0) + dt;
      if (this._promptT >= 0.125) {
        this._promptT = 0;
        this.updatePrompt();
      }
    }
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
    const aimScan = (list) => {
      for (const e of list) {
        if (e.dead) continue;
        const d = Math.hypot(this.player.x - e.x, this.player.y - e.y);
        if (d < bd) { bd = d; best = e; }
      }
    };
    aimScan(this.enemies);
    aimScan(this.gangs);
    this.fireCd = 0.45;
    if (!best || bd > w.range) {
      G.ammo[G.weapons.equipped]--;
      return;
    }
    G.ammo[G.weapons.equipped]--;
    // видимий трасер влучання (v19: стрільба в місті виглядає як постріл)
    this.tracers.push({ x1: this.player.x, y1: this.player.y, x2: best.x, y2: best.y, t: 0.12 });
    if (Math.random() <= w.acc) {
      best.hp -= Math.round(w.dmg * (0.9 + Math.random() * 0.2));
      best.flash = 0.18;
      if (best.hp <= 0) this.killEnemy(best);
    }
  }

  // v19: МЕЧ — замах у ближньому бою (проти банд і дронів)
  // v30: серія ударів — короткий cd, чергування напрямку замаху,
  // комбо-лічильник (сильніший удар після 2 влучань поспіль)
  trySword() {
    if (this.swordCd > 0 || this.interior) return;
    this.swordCd = 0.42;
    this.swing = 0.22;
    this.swingSide = (this.swingSide || 0) + 1;
    if (performance.now() - (this._lastSwingAt || 0) > 1300) this.comboN = 0;
    this._lastSwingAt = performance.now();
    const reach = 1.9;
    const dmgSword = 26 + (this.comboN >= 2 ? 8 : 0);   // третій удар у серії б'є сильніше
    let hit = 0;
    const swingScan = (list, kind) => {
      for (const e of list) {
        if (e.dead) continue;
        const d = Math.hypot(this.player.x - e.x, this.player.y - e.y);
        if (d > reach) continue;
        e.hp -= Math.round(dmgSword * (0.85 + Math.random() * 0.3));
        e.flash = 0.2;
        hit++;
        if (e.hp <= 0) this.killEnemy(e);
      }
    };
    swingScan(this.gangs);
    swingScan(this.enemies);
    if (hit > 0) {
      this.comboN++;
      toast(this.comboN >= 3 ? `КОМБО МЕЧЕМ ×${this.comboN}` : `УДАР МЕЧЕМ: влучань ${hit}`, 1200, 'good');
    }
  }

  killEnemy(e, byTurret = false) {
    // v21: бійці війни Беллума мають свій шлях смерті (вибух + респавн)
    if (e.war) { warDeath(this, e, !byTurret); return; }
    e.dead = true;
    const p = this.planet;
    // v19: бандит — своя нагорода/дроп/тост
    if (e.kind === 'gang') {
      const coins = 45 + Math.floor(Math.random() * 45) + p.danger * 6;
      G.player.credits += coins;
      G.kills.total++;
      G.kills.byPlanet[p.id] = (G.kills.byPlanet[p.id] || 0) + 1;
      const qs = cityQuestsOf(p.id);
      for (const key of Object.keys(qs)) {
        const st = qs[key];
        if (st.type === 'kill' && st.state === 'active' && st.progress < st.need) st.progress++;
      }
      // v28 ФІКС: sq_mord («Чистка секторів») — квест строго прив'язаний до
      // inferno_mord. Раніше банди ЛЮБОГО світу просували лічильник.
      if (p.id === 'inferno_mord') questProgress('sq_mord', 1);
      // v21: kill-квести інших планет (напр. «Пісня печер» — Карпатія)
      const sq = SIDE_QUESTS.find(q => q.planet === p.id && q.kind === 'kill' && q.id !== 'sq_mord');
      if (sq) questProgress(sq.id, 1);
      if (!byTurret) addXp(18 + p.danger * 5);
      const roll2 = Math.random();
      if (roll2 < 0.4) addInv('metal', 1);
      else if (roll2 < 0.6) addInv('medkit', 1);
      toast(`БАНДИТ ${e.gangName} ЗНЕЗБРОЄНО — +${coins} монет`, 2400, 'good');
      save();
      return;
    }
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
    // v28 ФІКС: раніше тут стояли безумовні questProgress('sq_mord',1) і
    // questProgress('nq3',1). Наслідки: sq_mord рахувався ДВІЧІ на Моррі
    // (checkKillQuests + безумовний виклик) і НА ВСІХ інших світах;
    // nq3 писав у G.quests.side['nq3'], якого ніколи не існувало → лінія
    // НАСА була тупиковою після nq1. Тепер: sq_mord гейтується планетою
    // (checkKillQuests вище), НАСА — через nasaProgress() у G.nasa.
    nasaProgress(1);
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
      // v19: перехожі ТЕЖ розмовляють — ними розпитують про капітана/місто
      if (n.kind === 'walker' || n.kind === 'captain' || n.kind === 'citizen') {
        cand.push({ type: 'npc', obj: n, d: Math.hypot(px - n.x, py - n.y) });
        continue;
      }
      cand.push({ type: 'npc', obj: n, d: Math.hypot(px - n.x, py - n.y) });
    }
    // v19: таксі, що чекає на посадку
    if (this.taxi && this.taxi.st === 'waiting' && this.taxi.car) {
      cand.push({ type: 'taxi', obj: this.taxi, d: Math.hypot(px - this.taxi.car.x, py - this.taxi.car.y) });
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
      else if (b.kind === 'poi') prompt(`<span class="pk">E</span> ОГЛЯНУТИ · ${b.label}`);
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
      else if (n.kind === 'captain') prompt(`<span class="pk">E</span> Капітан ${n.name.replace('Капітан ', '')} · розмова`);
      else if (STORY_PROMPTS[n.kind]) prompt(`<span class="pk">E</span> ${STORY_PROMPTS[n.kind](n)}`);   // v29 СЮЖЕТ
      else if (n.kind === 'citizen') prompt(`<span class="pk">E</span> Говорити · ${n.name}`);
      else if (n.kind === 'walker') prompt(`<span class="pk">E</span> РОЗПИТАТИ перехожого`);
      else prompt(`<span class="pk">E</span> Говорити · ${n.name}`);
    } else if (near.type === 'taxi') {
      prompt(`<span class="pk">E</span> СІСТИ В ТАКСІ → ${near.obj.dest.name.toUpperCase()} (${near.obj.cost} монет)`);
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
        text: (this.cityVillage
          ? 'Стара карпатська споруда в хащах: вікна залякливо блимають, під підлогою шумить вітер, у повітрі — полин і смола. Дані зібрано, координати додано до журналу рейнджера.'
          : 'Велична споруда давніх корпорацій. Консоль дослідження блимає: дані зібрано, координати додано до журналу рейнджера.') +
          (h.scanned ? '\n\nЛокацію вже досліджено — повертайтеся за новими даними пізніше.' : ''),
        actions: [{ label: 'Закрити', act: 'close' }],
      });
      return;
    }
    if (near.type === 'building') {
      const b = near.obj;
      if (b.kind === 'institution') { this.enterInterior(b); return; }
      if (b.kind === 'poi') {
        // визначне місце району — історія міста + разова нагорода
        if (!G.flags) G.flags = {};
        const fk = 'poi_' + this.planet.id + '_' + b.x + '_' + b.y;
        if (!G.flags[fk]) {
          G.flags[fk] = true;
          addXp(15);
          gain({ coins: 60 });
          toast('ВИЗНАЧНЕ МІСЦЯ ОГЛЯНУТО · +15 досвіду · +60 монет', 3000, 'good');
          save();
        }
        Bus.emit('dialog', {
          title: b.label,
          text: (b.poiDesc || 'Одне з визначних місць міста.') + '\n\nТакі місця внесені у ваш телефон (МІСЦЯ) — до них можна викликати таксі.',
          actions: [{ label: 'Красиво', act: 'close' }],
        });
        return;
      }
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
        // v28 ФІКС НАСА: nq2 («Сканування Врат для агентства», kind 'scan')
        // взагалі не мав шляху інкременту — G.nasa.progress ніколи не ріс.
        // Тепер будь-яке сканування маяка зараховується в активну НАСА-лінію.
        nasaProgress(1);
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
      // v29 СЮЖЕТ: загадник/кодер/інформатор/голос/ланцюг/детектив — свій рушій
      if (STORY_NPC_KINDS.includes(n.kind)) { storyTalk(this, n); return; }
      if (n.kind === 'chief') {
        const res = interactMain(p.id, 'chief');
        Bus.emit('dialog', res || chiefDialog(p.id));
      } else if (n.kind === 'captain') {
        this.captainDialog(n);
      } else if (n.kind === 'walker') {
        this.walkerDialog(n);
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
    } else if (near.type === 'taxi') {
      // v19: посадка в таксі — оплата при посадці, далі таксист везе сам
      const tx = near.obj;
      if (G.player.credits < tx.cost) {
        Bus.emit('dialog', {
          title: 'Таксі · оплата',
          text: `Поїздка до «${tx.dest.name}» коштує ${tx.cost} монет, але у вас тільки ${G.player.credits}. Заробіть на торгівлі/квестах — або скасуйте виклик у телефоні.`,
          actions: [{ label: 'Гаразд', act: 'close' }],
        });
        return;
      }
      G.player.credits -= tx.cost;
      // фаза 2: шлях від місця посадки до цілі
      const fromT = this.nearestRoadTile(tx.car.x, tx.car.y, 4) || tx.destT;
      tx.car.path = this.roadPath(fromT.x, fromT.y, tx.destT.x, tx.destT.y) || tx.car.path;
      tx.car.pi = 0;
      tx.st = 'riding';
      tx.paid = true;
      toast(`ТАКСІ: вирушили до «${tx.dest.name}» · −${tx.cost} монет. Можна розглядати місто з вікна`, 4200, 'good');
      Bus.emit('state-changed');
      save();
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

  // ================= v19: КАПІТАН (живе в місті — його треба знайти) =================
  captainDialog(n) {
    const p = this.planet;
    if (!G.flags) G.flags = {};
    const fk = 'cap_' + p.id;
    const first = !G.flags[fk];
    G.flags[fk] = true;
    const gate = p.beacon || 'Штаб-термінал';
    const stage = mainStage();
    const storyText = `Капітан ${n.name.replace('Капітан ', '')} постукує по панелі сканера і всміхається:

«Врата — це двері, які пам'ятають всіх, хто крізь них проходив. ${gate} на цій планеті живий: він гуде під ґрунтом, якщо прикласти долоню. Сканування [E] біля врат зніме відбиток — і Зоряний Ключ ваш.»

«Шукайте ${gate} на плані міста — я позначив його у вашому телефоні. А якщо місто нове для вас — викличте таксі в розділі ТАКСІ, водії тут знають кожен кут.»` +
      (stage && stage.target === p.id ? `\n\nПоточна глава: «${stage.title}» — ${stage.desc}` : '');
    if (first) {
      addXp(30);
      gain({ coins: 120 });
      toast(`КАПІТАНА ЗНАЙДЕНО · маяк ${gate} позначено в телефоні · +30 досвіду · +120 монет`, 5000, 'good');
      this.hintOnce('cap_' + p.id, 'Капітан розповів про Врата. Відкрийте ТЕЛЕФОН [P] → МІСЦЯ і натисніть «МАРШРУТ» біля маяка — стрілка на екрані покаже дорогу.');
      save(); Bus.emit('state-changed');
    }
    Bus.emit('dialog', {
      title: `${n.name} · капітан далекого льоту`,
      text: storyText,
      actions: [{ label: 'Дякую, капітане', act: 'close' }],
    });
  }

  // ================= v19: ПЕРЕХОЖИЙ (підказки, де ховається капітан) =================
  walkerDialog(n) {
    const p = this.planet;
    if (!G.flags) G.flags = {};
    const cap = this.captain;
    // містяни знають район капітана: перша розмова дає район, друга — орієнтир
    const asked = G.flags['capask_' + p.id] || 0;
    const questActive = !!p.beacon && !G.flags['cap_' + p.id];
    let hint = '';
    if (questActive && cap) {
      G.flags['capask_' + p.id] = asked + 1;
      const dn = DISTRICT_NAMES[cap.district] || 'центрі';
      if (asked === 0) {
        hint = `\n\nРозпитати про капітана? О, його тут кожен знає. Капітан ${cap.name.replace('Капітан ', '')} живе в ${dn} — ходить там щодня, то в крамницю, то на прогулянку. Йдіть туди й розпитайте ще когось, якщо не впізнаєте в обличчя.`;
      } else if (asked === 1) {
        hint = `\n\nКапітан? Тільки що бачила його в ${dn}, десь біля ${cap.poiHint}. Зверніть увагу: у нього характерна капітанська форма — не сплутаєте. І бережіть гаманець у тих кварталах, там бувають півпідпільні банди.`;
      } else {
        hint = `\n\nКапітан ${cap.name.replace('Капітан ', '')} гуляє в ${dn}. Орієнтир — ${cap.poiHint}. Дальше самі — я на роботу спізнююсь. (Капітанів позначено у вашому телефоні → МІСТО.)`;
      }
    }
    const line = SMALL_TALK[Math.floor(Math.random() * SMALL_TALK.length)];
    Bus.emit('dialog', {
      title: 'Перехожий · ' + (CITIZEN_ROLES.find(r => r.chars.includes(n.char))?.label || 'мешканець'),
      text: `«${line}»${hint}`,
      actions: [{ label: 'Дякую', act: 'close' }],
    });
  }

  // ================= v19: ТАКСІ =================
  // roadPath — пошук шляху по доріжках (BFS) від тайла до тайла
  roadPath(sx, sy, tx, ty) {
    const MAP2 = MAP;
    const key = (x, y) => y * MAP2 + x;
    if (this.tileAt(sx, sy) !== 3 || this.tileAt(tx, ty) !== 3) return null;
    const prev = new Int32Array(MAP2 * MAP2).fill(-1);
    const q = [key(sx, sy)];
    prev[key(sx, sy)] = key(sx, sy);
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      if (cur === key(tx, ty)) break;
      const cx2 = cur % MAP2, cy2 = (cur / MAP2) | 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx2 + ox, ny = cy2 + oy;
        if (nx < 0 || ny < 0 || nx >= MAP2 || ny >= MAP2) continue;
        const k2 = key(nx, ny);
        if (prev[k2] !== -1) continue;
        if (this.tiles[k2] !== 3) continue;
        prev[k2] = cur;
        q.push(k2);
      }
    }
    if (prev[key(tx, ty)] === -1) return null;
    const path = [];
    let cur = key(tx, ty);
    while (cur !== key(sx, sy)) {
      path.push({ x: (cur % MAP2) + 0.5, y: ((cur / MAP2) | 0) + 0.5 });
      cur = prev[cur];
    }
    path.reverse();
    return path;
  }

  // найближчий дорожній тайл до точки (спіраль до maxR тайлів)
  nearestRoadTile(x, y, maxR = 14) {
    const xi = Math.floor(x), yi = Math.floor(y);
    for (let rr = 0; rr < maxR; rr++) {
      for (let dx = -rr; dx <= rr; dx++) for (let dy = -rr; dy <= rr; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
        const nx = xi + dx, ny = yi + dy;
        if (nx < 1 || ny < 1 || nx >= MAP - 1 || ny >= MAP - 1) continue;
        if (this.tiles[ny * MAP + nx] === 3) return { x: nx, y: ny };
      }
    }
    return null;
  }

  callTaxi(dest) {
    // dest = { x, y, name } — точка призначення (в тайлах)
    if (this.taxi && this.taxi.st !== 'done') { toast('ТАКСІ вже в дорозі — дочекайтеся поїздки', 2600, 'warn'); return false; }
    const dist = Math.hypot(this.player.x - dest.x, this.player.y - dest.y);
    const cost = Math.max(20, Math.round(18 + dist * 1.35));
    if (G.player.credits < cost) {
      toast(`ТАКСІ до «${dest.name}» коштує ${cost} монет — не вистачає. Скасуйте або заробіть більше`, 3600, 'warn');
      return false;
    }
    // Фаза 1: машина їде від спавну до НАЙБЛИЖЧОГО дорожнього тайла
    // біля гравця (пункт посадки). Фаза 2 (після посадки) — до цілі.
    const spawnT = this.nearestRoadTile(this.player.x, this.player.y);
    const pickupT = this.nearestRoadTile(this.player.x, this.player.y, 3) || spawnT;
    const destT = this.nearestRoadTile(dest.x, dest.y);
    if (!spawnT || !destT) { toast('ТАКСІ: сюди не проїдете — немає дороги. Оберіть інше місце', 3200, 'warn'); return false; }
    const path = this.roadPath(spawnT.x, spawnT.y, pickupT.x, pickupT.y) || [{ x: spawnT.x + 0.5, y: spawnT.y + 0.5 }];
    const car = {
      x: spawnT.x + 0.5, y: spawnT.y + 0.5,
      dx: 0, dy: 0, speed: 4.2,
      model: 'taxi', variant: 0, damaged: false, waitT: 0, parked: false,
      path, pi: 0,
    };
    this.taxi = { st: 'arriving', car, dest, destT, cost, paid: false };
    toast(`ТАКСИ ВИКЛИКАНО: «${dest.name}» · ${cost} монет · машина їде до вас`, 3600, 'good');
    return true;
  }

  updateTaxi(dt, frozen) {
    const tx = this.taxi;
    if (!tx || !tx.car) return;
    const car = tx.car;
    if (tx.st === 'arriving' || tx.st === 'riding') {
      // рух по шляху BFS
      if (car.pi < car.path.length) {
        const node = car.path[car.pi];
        const ddx = node.x - car.x, ddy = node.y - car.y;
        const dl = Math.hypot(ddx, ddy);
        const step = car.speed * dt;
        if (dl <= step) {
          car.x = node.x; car.y = node.y;
          car.pi++;
          if (car.pi < car.path.length) {
            const n2 = car.path[car.pi];
            car.dx = Math.sign(n2.x - car.x); car.dy = Math.sign(n2.y - car.y);
          }
        } else {
          car.x += (ddx / dl) * step;
          car.y += (ddy / dl) * step;
          car.dx = Math.sign(ddx) || car.dx; car.dy = Math.sign(ddy) || car.dy;
        }
      }
      if (tx.st === 'riding') {
        // гравець їде разом із машиною — камера слідкує; герой дивиться
        // в бік руху (сидить на даху — drawPlayer піднімає його над кузовом)
        this.player.x = car.x; this.player.y = car.y;
        const vert = car.dx + car.dy, horiz = car.dx - car.dy;
        if (vert || horiz) this.heroDir = Math.abs(vert) >= Math.abs(horiz) ? (vert > 0 ? 'F' : 'B') : (horiz > 0 ? 'R' : 'L');
      }
      if (car.pi >= car.path.length) {
        if (tx.st === 'arriving') {
          tx.st = 'waiting';
          toast('ТАКСІ ПРИБУЛО НА МІСЦЕ — натисніть [E] біля машини', 3200, 'good');
        } else {
          // поїздка завершена — висадка біля цілі
          let ex = tx.dest.x, ey = tx.dest.y;
          for (let rr = 0; rr < 8; rr++) {
            let ok = false;
            for (let dx2 = -rr; dx2 <= rr && !ok; dx2++) for (let dy2 = -rr; dy2 <= rr && !ok; dy2++) {
              const cxx = Math.floor(tx.dest.x) + dx2, cyy = Math.floor(tx.dest.y) + dy2;
              if (cxx < 1 || cyy < 1 || cxx >= MAP - 1 || cyy >= MAP - 1) continue;
              if (!this.blocked(cxx + 0.5, cyy + 0.5) && this.tileAt(cxx + 0.5, cyy + 0.5) !== 2) {
                ex = cxx + 0.5; ey = cyy + 0.5; ok = true;
              }
            }
            if (ok) break;
          }
          this.player.x = ex; this.player.y = ey;
          toast(`ТАКСІ: ви на місці — «${tx.dest.name}». Гарної прогулянки!`, 4000, 'good');
          this.taxi = null;
          Bus.emit('state-changed');
          save();
        }
      }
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

  // ============================================================
  // v27: ВОТЧДОГ СПРАЙТІВ — самозцілення «білих прямокутників».
  // Кожні ~2 с пробує ОДНУ групу живих джерел (по колу):
  //   тінти → картинки → куски землі → хмари → машини → NPC → кадри → корабель.
  // sourceHealth() дешево (24×24 проба) класифікує джерело: справжній спрайт
  // ЗАВЖДИ має прозорі поля (ромб-футпринт, силует будівлі/дерева/машини);
  // деградований (GPU-евікція бекінг-стори, збитий бітмап) малюється суцільною
  // непрозорою плашкою — це і є «білий прямокутник». Пошкоджений запис
  // перегенеровується одразу, у консоль пишеться рядок відновлення.
  // ============================================================
  spriteWatchdog() {
    const groups = this._wdGroups || (this._wdGroups = ['tint', 'imgs', 'ground', 'clouds', 'cars', 'npc', 'frames', 'ship']);
    const g = groups[(this._wdIdx = ((this._wdIdx || 0) + 1) % groups.length)];
    let healed = null;
    // v28 ПЕРФОРМАНС: вотчдог раніше прощупував ЦІЛІ групи за один виклик
    // (TINTED ~100+ і IMG ~250 ключів — кожен sourceHealth = новий канвас +
    // getImageData) → періодичні фризи на 15-40 мс. Тепер бюджет 24 ключі
    // на виклик із round-robin позицією — той самий обхід за ~10 викликів,
    // але без мікрозависань.
    const BUDGET = 24;
    try {
      if (g === 'tint') {
        // тінтовані будівлі/пропси/турелі: запис скидається — перегенерується
        // ліниво з CPU-джерела на першому ж запиті рендера
        const keys = Object.keys(TINTED);
        const pos = this._wdPos && this._wdPos[g] || 0;
        let probed = 0;
        for (let i = 0; i < keys.length && probed < BUDGET; i++) {
          const k = keys[(pos + i) % keys.length];
          const v = TINTED[k];
          if (!v || !v.width || !v.height) continue;
          probed++;
          if (sourceHealth(v) === 'opaque') { delete TINTED[k]; healed = 'тінт ' + k.split(':').pop(); }
        }
        this._wdPos = this._wdPos || {};
        this._wdPos[g] = (pos + probed) % Math.max(1, keys.length);
      } else if (g === 'imgs') {
        // сирі картинки-джерела: перезавантаження — onload перенесе пікселі
        // у свіжий CPU-канвас (anchorToCpu)
        const keys = Object.keys(IMG);
        const pos = this._wdPos && this._wdPos[g] || 0;
        let probed = 0;
        for (let i = 0; i < keys.length && probed < BUDGET; i++) {
          const k = keys[(pos + i) % keys.length];
          const v = IMG[k];
          if (!imgReady(v)) continue;
          probed++;
          if (sourceHealth(v) === 'opaque') {
            const sep = k.indexOf(':');
            const dir = k.slice(0, sep), name = k.slice(sep + 1);
            const im = new Image();
            im.onload = () => { IMG[k] = anchorToCpu(im); };
            im.onerror = () => { IMG[k] = null; };
            im.src = './assets/' + dir + '/' + name + '.webp';
            IMG[k] = im;
            healed = 'картинка ' + name;
          }
        }
        this._wdPos = this._wdPos || {};
        this._wdPos[g] = (pos + probed) % Math.max(1, keys.length);
      } else if (g === 'ground') {
        // куски запеченої землі — непрозорі повністю, тому окремий тест
        // колірної розмаїтості (земля здорової міста має десятки кольорів).
        // v29: куски тепер CPU-заякорені — GPU-евікція неможлива, вотчдог
        // лишився останнім рубежем. ЗАХИСТ ВІД «ШТОРМУ ПЕРЕЗАПІКАНЬ»:
        // не частіше ніж раз на 6 с (раніше повторна «деградація» одразу
        // після перезапіку влаштовувала цикл печемо→чорно→печемо — ті самі
        // «тупить сильно» у місті).
        const badChunks = (this.groundChunks || []).filter(ch => !groundChunkHealthy(ch.c));
        if (badChunks.length >= 2 && !panelOpen() && !dialogOpen()) {
          const now = performance.now();
          if (!this._lastRebake || now - this._lastRebake > 6000) {
            this._lastRebake = now;
            this.bakeGround();
            healed = 'земля';
          }
        }
      } else if (g === 'clouds') {
        if (probeCloudSprites()) healed = 'хмари';
      } else if (g === 'cars') {
        if (probeCarSprites()) healed = 'машини';
      } else if (g === 'npc') {
        if (probeNpcFrames()) healed = 'NPC';
      } else if (g === 'frames') {
        // кадри героя + палітрові NPC: сброс кеша — перезбираються ліниво
        const fr = heroFrames(); let bad = 0;
        for (const d of ['F', 'B', 'R', 'L']) for (const c of (fr[d] || [])) if (c && sourceHealth(c) === 'opaque') bad++;
        if (bad) { HERO_FR = null; healed = 'кадри героя'; }
        const nf = npcFrames(); let nbad = 0;
        for (const role in nf) for (const c of (nf[role] || [])) if (c && sourceHealth(c) === 'opaque') nbad++;
        if (nbad) { NPC_FR = null; healed = 'кадри NPC'; }
      } else if (g === 'ship') {
        if (probeShipSprite()) healed = 'корабель';
      }
    } catch (e) { /* вотчдог ніколи не ламає кадр */ }
    if (healed) console.log('[sprites] watchdog: відновлено ' + healed);
  }

  // v27: аудит спрайтів для тестів (headless/консоль): скільки живих джерел
  // у кожній групі і скільки з них деградували в «білі прямокутники».
  auditSprites() {
    const out = { tint: 0, tintBad: 0, img: 0, imgLoading: 0, imgBad: 0, ground: 0, groundBad: 0 };
    for (const k in TINTED) {
      const v = TINTED[k];
      if (!v || !v.width || !v.height) continue;
      out.tint++;
      if (sourceHealth(v) === 'opaque') out.tintBad++;
    }
    for (const k in IMG) {
      const v = IMG[k];
      if (!v) continue;
      if (!imgReady(v)) { out.imgLoading++; continue; }
      out.img++;
      if (sourceHealth(v) === 'opaque') out.imgBad++;
    }
    for (const ch of (this.groundChunks || [])) {
      out.ground++;
      if (!groundChunkHealthy(ch.c)) out.groundBad++;
    }
    return out;
  }

  // ================= РЕНДЕР =================
  // v28: одноразове сортування статичних об'єктів міста за глибиною (x+y).
  // Викликається наприкінці enter()/enterVillage() і після воєнних додань.
  // Раніше render() щокадру складав і сортував масив із УСІХ об'єктів міста
  // (~4-15 тис. push + sort 60 разів на секунду — одна з головних причин
  // «тормозить в місті»). Тепер тут нічого не алокується й не сортується.
  rebuildStaticDepth() {
    const st = [];
    for (const bd of this.buildings) { bd._dk = 'b'; st.push(bd); }
    for (const h of this.houses) { h._dk = 'h'; st.push(h); }
    for (const r of this.rocks) { r._dk = 'r'; st.push(r); }
    for (const d of this.decor) { d._dk = 'd'; st.push(d); }
    for (const t of this.turrets) { t._dk = 't'; st.push(t); }
    st.sort((a, b) => (a.x + a.y) - (b.x + b.y));
    this._staticDepth = st;
  }

  resize() {
    const c = this.canvas;
    // v21: мобільний DPR-кламп — телефон рендерить у ×1.25 замість ×2
    // (місто важке: 13k drawImage; пікселів на екрані стає у ~2.5 раза менше)
    const k = (IS_TOUCH || 'ontouchstart' in window) ? 1.25 : 2;
    // v27: запам'ятовуємо DPR-фактор — камера компенсує його у render()
    this.dprK = k;
    const kw = Math.round(window.innerWidth * k), kh = Math.round(window.innerHeight * k);
    if (c.width !== kw || c.height !== kh) {
      c.width = kw;
      c.height = kh;
    }
  }

  render() {
    this.resize();
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    // v14: масштаб камери — .override для аерафото-скрінів/тестів (типово 1.4)
    // v27: КАМЕРА ЯК БУЛО — видима область міста знову незалежна від DPR-клампу.
    // DPR-кламп v21 (1.25 замість 2 на телефонах) мимоволі ЗБЛИЖУВАВ камеру
    // у ×1.6: масштаб спрайтів лишався в CANVAS-пікселях, а канвас став
    // меншим → той самий будівельний спрайт займав більше CSS-пікселів екрана
    // (5.4 тайли в ширину замість 8.7, як було до v21). Компенсація: масштаб
    // пропорційний DPR-фактору — у CSS-пікселях знову рівно 0.7 px/світовий
    // px (1.4 при dprK=2), на ПК — без змін, на телефоні — «підняли камеру».
    const scale = (this.camScale || 1.4) * ((this.dprK || 2) / 2);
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
      const k = scale / (this._bakeGR || BAKE);   // v29: адаптивний GR телефону/десктопу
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
    // v20f: відсікання по ВИДИМОМУ ЕКРАНУ — вигляд ідентичний повному
    // перебору мапи (усі видимі тайли чіткі), але без зайвої роботи.
    // Радіус навколо героя (v20d bbox) — ЗАБОРОНЕНО: при вході тайла в
    // радіус він «відкривався» під час ходьби — кордон чіткої зони мітався
    // по екрану, і вулиці ламали вигляд (пріоритетний фікс користувача).
    const kInv = 1 / ((TW / 2) * scale), kInvY = 1 / ((TH / 2) * scale);
    const MG = 8;   // запас на високі гори/бордюри по краях екрана
    let wx0 = Infinity, wx1 = -Infinity, wy0 = Infinity, wy1 = -Infinity;
    for (const [px, py] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      const a = (px - ox) * kInv, b2 = (py - oy) * kInvY;
      const wx = (a + b2) / 2, wy = (b2 - a) / 2;
      if (wx < wx0) wx0 = wx;
      if (wx > wx1) wx1 = wx;
      if (wy < wy0) wy0 = wy;
      if (wy > wy1) wy1 = wy;
    }
    const tx0 = Math.max(0, Math.floor(wx0 - MG)), tx1 = Math.min(MAP - 1, Math.ceil(wx1 + MG));
    const ty0 = Math.max(0, Math.floor(wy0 - MG)), ty1 = Math.min(MAP - 1, Math.ceil(wy1 + MG));
    // дешева перевірка «тайл на екрані» (без alloc tileScreen):
    // sx = ox + (x-y)*(TW/2)*scale, sy = oy + (x+y)*(TH/2)*scale
    const HD = (TW / 2) * scale, VD = (TH / 2) * scale;
    // v28 ПЕРФОРМАНС: у чіткому проході лишаємо тільки тайли, де різкість
    // ДИСНО видна оці — гори (градієнт), hazard (пульс), дороги/тротуари
    // (розмітка й бордюри). Плейн ґрунт (t=0) — суцільні кольорові ромби,
    // які bakeGround малює ідентично: раніше на них ішло ~50-70% усього
    // чіткого проходу (beginPath×4 + fill на тайл, тисячі за кадр на DPR×2).
    const tilesArr = this.tiles;
    // v29 ПОСИЛЕННЯ ЧІТКОГО ПРОХОДУ: дороги/тротуари (t=3/4) малюються
    // чітко ЛИШЕ в радіусі 16 тайлів від рейнджера — далі під ними та сама
    // за кольором запечена земля (м'якша на відстані — виглядає як глибина).
    // Раніше чіткий прохід малював ~650 тайлів/кадр (26% часу кадру) —
    // тепер ~200. Гори (t=1) й hazard (t=2) — по всьому екрану.
    const SHARP_R = 16;
    const pdxx = this.player.x, pdyy = this.player.y;
    for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) {
      const tt = tilesArr[y * MAP + x];
      if (tt === 0) continue;      // плейн ґрунт — покриває запікання
      if ((tt === 3 || tt === 4) && (Math.abs(x - pdxx) > SHARP_R || Math.abs(y - pdyy) > SHARP_R)) continue;
      const sx = ox + (x - y) * HD, sy = oy + (x + y) * VD;
      if (sx < -HD || sx > W + HD || sy > H + VD || sy < -VD - 64 * scale) continue;
      this.drawTile(ctx, x, y, ox, oy, scale);
    }

    // ТІНІ ІЗОХМАР НА ЗЕМЛІ (legend_3_v1) — м'які ромби, ПРИВ'ЯЗАНІ ДО СВІТУ:
    // рухаються разом із землею, а не «летять за гравцем» (v9)
    if (this.atmos) this.atmos.drawGroundShadows(ctx, W, H, camX, camY, (MAP - 1) * TW * scale, (MAP - 1) * TH * scale);

    // v21: війна Беллума — кратери й вогні ПІД об'єктами
    if (this.war) drawWarGround(ctx, this, ox, oy, scale);

    // об'єкти за глибиною (з відсіканням поза екраном)
    // v28 ПЕРФОРМАНС: статика (будівлі/будинки/скелі/декор/турелі ~4-15 тис.
    // об'єктів) сортується ОДИН РАЗ на місто — rebuildStaticDepth(). Раніше
    // щокадру: 12 циклів push нових об'єктів-записів {z,kind,o} (~3 тис.
    // алокацій/кадр → GC-смики) + сортування всього масиву. Тепер у кадрі
    // лише мала динаміка (авто/NPC/банди/дрони/вузли/вороги/гравець ~200-300
    // записів із ПУЛУ, без алокацій), яка зливається зі статикою за z.
    const M = 320;
    const HDp = (TW / 2) * scale, VDp = (TH / 2) * scale;
    const onScr = (x, y) => {
      const sx = ox + (x - y) * HDp;
      const sy = oy + (x + y) * VDp;
      return sx > -M && sx < W + M && sy > -M - 240 && sy < H + M;
    };
    // високі вежі (maxH до 23 TH ≈ 1030px при scale 1.4): база за нижнім
    // краєм екрана, але верх ще видно. Раніше такі вежі «стрибали» на краю.
    const onScrTall = (x, y, extra) => {
      const sx = ox + (x - y) * HDp;
      const sy = oy + (x + y) * VDp;
      return sx > -M && sx < W + M && sy > -M - 240 && sy < H + M + extra;
    };
    const dynArr = this._dynArr || (this._dynArr = []);
    const pool = this._dynPool || (this._dynPool = []);
    dynArr.length = 0;
    let di2 = 0;
    const addDyn = (z, kind, o) => {
      let rec = pool[di2];
      if (!rec) { rec = { z: 0, kind: null, o: null }; pool[di2] = rec; }
      rec.z = z; rec.kind = kind; rec.o = o;
      dynArr.push(rec);
      di2++;
    };
    for (const c of this.cars) if (onScr(c.x, c.y)) addDyn(c.x + c.y, 'c', c);
    for (const n of this.npcs) if (onScr(n.x, n.y)) addDyn(n.x + n.y, 'n', n);
    // v19: банди, амбієнтні дрони і таксі — теж у глибинному сортуванні
    for (const gm of this.gangs) if (!gm.dead && onScr(gm.x, gm.y)) addDyn(gm.x + gm.y, 'g', gm);
    for (const d of this.drones) if (onScr(d.x, d.y)) addDyn(d.x + d.y, 'dr', d);
    if (this.taxi && this.taxi.car && onScr(this.taxi.car.x, this.taxi.car.y)) addDyn(this.taxi.car.x + this.taxi.car.y, 'c', this.taxi.car);
    for (const nd of this.nodes) if (nd.amount > 0 && onScr(nd.x, nd.y)) addDyn(nd.x + nd.y, 'nd', nd);
    for (const e of this.enemies) if (!e.dead && onScr(e.x, e.y)) addDyn(e.x + e.y, 'e', e);
    addDyn(this.player.x + this.player.y, 'p', this.player);
    dynArr.sort((a, c) => a.z - c.z);
    // v13: bbox героя на екрані (стопи = tileScreen гравця). Будівлі з Z більшим
    // за героя малюються ПІСЛЯ нього, тобто ПЕРЕД ним (перекривають): якщо їх
    // спрайт накриває цей bbox — малюємо з HOUSE_FADE, героя видно крізь будівлю
    const hpx = ox + (this.player.x - this.player.y) * (TW / 2) * scale;
    const hpy = oy + (this.player.x + this.player.y) * (TH / 2) * scale;
    // v20b: у поїздці героя в салоні не видно — гаснути за будівлями має
    // САМЕ ТАКСІ (бокс по висоті машини), щоб воно не зникало за кварталами
    const riding = !!(this.taxi && this.taxi.st === 'riding');
    this.heroBox = {
      x0: hpx - TW * scale * 0.35, x1: hpx + TW * scale * 0.35,
      y0: hpy - (riding ? 48 : 72) * scale, y1: hpy + 10 * scale,
    };
    const pz = this.player.x + this.player.y;
    const drawIt = (kind, o, zz) => {
      const inFront = zz > pz;
      if (kind === 'b') this.drawBuilding(ctx, o, ox, oy, scale, inFront);
      else if (kind === 'h') this.drawHouse(ctx, o, ox, oy, scale, inFront);
      else if (kind === 'r') this.drawProp(ctx, o, ox, oy, scale, 1.15);
      else if (kind === 'd') this.drawProp(ctx, o, ox, oy, scale, 1);
      else if (kind === 't') this.drawTurret(ctx, o, ox, oy, scale);
      else if (kind === 'c') this.drawCar(ctx, o, ox, oy, scale);
      else if (kind === 'n') this.drawNpc(ctx, o, ox, oy, scale);
      else if (kind === 'nd') this.drawNode(ctx, o, ox, oy, scale);
      else if (kind === 'e') this.drawEnemy(ctx, o, ox, oy, scale);
      else if (kind === 'g') this.drawGang(ctx, o, ox, oy, scale);
      else if (kind === 'dr') this.drawDroneAmbient(ctx, o, ox, oy, scale);
      else this.drawPlayer(ctx, o, ox, oy, scale);
    };
    // — злиття: статика вже відсортована; динаміка мала й відсортована —
    const st = this._staticDepth || [];
    const stN = st.length;
    let si = 0;
    for (let di = 0; di < dynArr.length; di++) {
      const it = dynArr[di];
      while (si < stN) {
        const so = st[si];
        const sz = so.x + so.y;
        if (sz > it.z) break;
        si++;
        if (so.dead) continue;                          // зруйновані пропси не малюємо
        if (so._dk === 'h') {
          if (so.maxH > 9) { if (!onScrTall(so.x, so.y, so.maxH * TH * scale)) continue; }
          else if (!onScr(so.x, so.y)) continue;
        } else if (!onScr(so.x, so.y)) continue;
        drawIt(so._dk, so, sz);
      }
      drawIt(it.kind, it.o, it.z);
    }
    for (; si < stN; si++) {
      const so = st[si];
      if (so.dead) continue;
      if (so._dk === 'h') {
        if (so.maxH > 9) { if (!onScrTall(so.x, so.y, so.maxH * TH * scale)) continue; }
        else if (!onScr(so.x, so.y)) continue;
      } else if (!onScr(so.x, so.y)) continue;
      drawIt(so._dk, so, so.x + so.y);
    }
    this.heroBox = null;   // поза головним циклом глибини прозорість не застосовується

    // v19: замах мечем — дуга світла перед героєм (v30: чергує напрямок замаху)
    if (this.swing > 0) {
      this.swing = Math.max(0, this.swing - 0.016);
      const a = this.swing / 0.22;
      const { sx, sy } = this.tileScreen(this.player.x, this.player.y, ox, oy, scale);
      const ang = { F: Math.PI * 0.25, B: -Math.PI * 0.75, L: Math.PI * 0.75, R: -Math.PI * 0.25 }[this.heroDir] ?? Math.PI * 0.25;
      const flip = ((this.swingSide || 1) % 2) ? 1 : -1;   // зліва-направо / справа-наліво
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(190,240,255,${0.85 * a})`;
      ctx.lineWidth = 4 * scale;
      ctx.beginPath();
      ctx.arc(sx, sy + TH * 0.25 * scale, 34 * scale, ang - 1.2 * flip - a * 0.9 * flip, ang + 1.2 * flip - a * 0.9 * flip, flip < 0);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * a})`;
      ctx.lineWidth = 1.5 * scale;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(ang - flip * a * 0.9) * 10 * scale, sy + TH * 0.25 * scale + Math.sin(ang - flip * a * 0.9) * 10 * scale);
      ctx.lineTo(sx + Math.cos(ang - flip * a * 0.9) * 40 * scale, sy + TH * 0.25 * scale + Math.sin(ang - flip * a * 0.9) * 40 * scale);
      ctx.stroke();
      ctx.restore();
    }

    // v19: НАВІГАЦІЙНА СТРІЛКА (телефон → МІСЦЯ → МАРШРУТ): стрілка на краю
    // екрана показує напрямок до цілі + відстань у тайлах
    if (G.phoneNav && G.phoneNav.planet === (this.planet && this.planet.id)) {
      const tgt = this.tileScreen(G.phoneNav.x, G.phoneNav.y, ox, oy, scale);
      const pxs = W / 2, pys = H / 2;
      const dx = tgt.sx - pxs, dy = tgt.sy - pys;
      const dist = Math.hypot(this.player.x - G.phoneNav.x, this.player.y - G.phoneNav.y);
      if (dist > 3) {
        const ang = Math.atan2(dy, dx);
        const R = Math.min(W, H) * 0.36;
        const ax = pxs + Math.cos(ang) * R, ay = pys + Math.sin(ang) * R;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#7ce0ff';
        ctx.beginPath();
        ctx.moveTo(16, 0); ctx.lineTo(-8, 9); ctx.lineTo(-3, 0); ctx.lineTo(-8, -9);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.font = `700 ${12 * scale}px "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(8,18,38,0.8)';
        const t3 = `${G.phoneNav.name} · ${Math.round(dist)} т`;
        const tw3 = ctx.measureText(t3).width;
        ctx.fillRect(ax - tw3 / 2 - 6, ay + 16, tw3 + 12, 18);
        ctx.fillStyle = '#9fe8ff';
        ctx.fillText(t3, ax, ay + 30);
      } else {
        // прибули — підсвітити ціль кільцем на землі
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const pulse = 0.5 + Math.sin(this.t * 3) * 0.4;
        ctx.strokeStyle = `rgba(124,224,255,${pulse})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(tgt.sx, tgt.sy + TH * 0.5 * scale, TW * scale * 0.5, TH * scale * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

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

    // v21: війна Беллума — вибухи, дим і спалахи НАД об'єктами
    if (this.war) drawWarAir(ctx, this, ox, oy, scale);

    // ---------- ніч: затемнення → світло → погода ----------
    if (this.atmos) this.atmos.drawNightTint(ctx, W, H);
    this.drawNightLights(ctx, ox, oy, scale);
    if (this.atmos) this.atmos.drawWeatherFX(ctx, W, H, this.t, this._lastDt || 1 / 60);   // v28: реальний dt замість жорсткого 1/60

    if (this.player.flash > 0) {
      ctx.fillStyle = `rgba(255,60,40,${this.player.flash * 0.9})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ================= НІЧНЕ МІСТО: вікна, фонарі, фари =================
  // v20: НІЧ І ЛІХТАРИК — ПОРТ ІЗ ПЕРШОЇ ЧАСТИНИ (legend/js/gfx.js):
  // темрява — це МАСКА (темно-синій шар), з якої destination-out
  // «вирізаються» світлові плями: фонарі, фари авто, розсіяний конус
  // ліхтарика рейнджера. v20c: конус лише ПРИОТКРИВАє темряву (часткові
  // альфи, м'які краї) — промінь підсвічує те, на що свічеш, без
  // засвічування; additive поверх дає тільки теплий відтінок променя.
  drawNightLights(ctx, ox, oy, scale) {
    const k = this.atmos ? this.atmos.nightK : 0;
    if (k < 0.22) return;
    const W = this.canvas.width, H = this.canvas.height;
    const vpX = (this.player.x + this.player.y) / 2;
    const near = (x, y, r) => Math.abs((x + y) / 2 - vpX) + Math.abs((x - y) / 2) * 0.6 < r;

    // ---------- 1. МАСКА ТЕМРЯВИ З ВИРІЗАНИМ СВІТЛІМ ----------
    if (!this._lightC || this._lightC.width !== W || this._lightC.height !== H) {
      this._lightC = document.createElement('canvas');
      this._lightC.width = W; this._lightC.height = H;
      this._lightG = this._lightC.getContext('2d');
    }
    const lg = this._lightG;
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, W, H);
    lg.fillStyle = `rgba(4,7,18,${(0.74 * k).toFixed(3)})`;
    lg.fillRect(0, 0, W, H);
    lg.globalCompositeOperation = 'destination-out';
    // v28 ПЕРФОРМАНС: один закешований радіальний спрайт замість
    // createRadialGradient на КОЖНУ лампочку/машину/вікно щокадру
    // (раніше ~150-250 нових градієнтних об'єктів за кадр уночі → GC).
    const holeSpr = this._holeSprite || (this._holeSprite = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      return c;
    })());
    const hole = (x, y, r, str = 0.9) => {
      if (r <= 0 || x < -r || x > W + r || y < -r || y > H + r) return;
      lg.globalAlpha = str;
      lg.drawImage(holeSpr, x - r, y - r, r * 2, r * 2);
    };
    // фонарі вулиць — великі теплі плями
    for (const l of this.lamps) {
      if (!near(l.x, l.y, 26)) continue;
      const { sx, sy } = this.tileScreen(l.x, l.y, ox, oy, scale);
      hole(sx, sy - 26 * scale, 84 * scale, 0.9);
      hole(sx, sy - 2 * scale, 56 * scale, 0.7);
    }
    // фари авто — пляма попереду машини
    for (const c of this.cars) {
      if (c.parked) continue;
      if (!near(c.x, c.y, 24)) continue;
      const { sx, sy } = this.tileScreen(c.x, c.y, ox, oy, scale);
      const vx = (c.dx - c.dy), vy = (c.dx + c.dy) * 0.5;
      const len = Math.hypot(vx, vy) || 1;
      hole(sx + (vx / len) * 30 * scale, sy + (vy / len) * 24 * scale, 44 * scale, 0.75);
    }
    // вікна будинків — м'які прозорі «проколи», фасади читаються
    for (const h of this.houses) {
      if (!near(h.ax ?? h.x, h.ay ?? h.y, 24)) continue;
      const { sx, sy } = this.tileScreen(h.ax ?? h.x, h.ay ?? h.y, ox, oy, scale);
      for (let i = 0; i < 3; i++) {
        const w = h.win[i];
        if (!w) continue;
        hole(sx + w[0] * TW * scale + 3 * scale, sy + w[1] * TH * scale * 2.6 + 2 * scale, 26 * scale, 0.34);
      }
    }
    // фонарик рейнджера (L): конус із «вирізів» у бік руху + бічні промені
    // v20c: ФОНАРИК — м'який РОЗСІЯНИЙ конус у масці темряви. Світло
    // тільки «приоткриває» темряву (сцена під променем видна, але трохи
    // приглушена), без наскрізних протикань і без білого additive —
    // так промінь ПІДСВІЧУЄ те, на що свічеш, а не ЗАСВІЧУЄ його.
    if (this.torch) {
      lg.globalAlpha = 1;   // v28: hole() лишає globalAlpha — конус малюється з власною альфою
      const dirs = { F: [1, 1], B: [-1, -1], L: [-1, 1], R: [1, -1] };
      const dv = dirs[this.heroDir] || [1, 1];
      const ang = Math.atan2((dv[0] + dv[1]) * 0.5, dv[0] - dv[1]);
      const { sx, sy } = this.tileScreen(this.player.x, this.player.y, ox, oy, scale);
      const py = sy - 20 * scale;
      const L = 200 * scale, HALF = 64 * scale;
      lg.save();
      lg.translate(sx, py);
      lg.rotate(ang);
      // v30: конус БЕЗ засвічених країв — три проходи зі спадаючою шириною
      // (перетин дає плавний профіль убік) + градієнт УДОВЖ осі: світло
      // тане з відстанню, далека границя конуса зникає зовсім
      const passes = [
        { w: 2.0, a: 0.13 },   // широка слабка «спідниця»
        { w: 1.0, a: 0.17 },   // середній
        { w: 0.5, a: 0.21 },   // ядро променя
      ];
      for (const ps of passes) {
        const grad = lg.createLinearGradient(0, 0, L * 0.96, 0);
        grad.addColorStop(0, `rgba(0,0,0,${(ps.a * k).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(0,0,0,${(ps.a * k * 0.7).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lg.fillStyle = grad;
        lg.beginPath();
        lg.moveTo(0, -8 * scale);
        lg.lineTo(L, -HALF * ps.w);
        lg.lineTo(L, HALF * ps.w);
        lg.lineTo(0, 8 * scale);
        lg.closePath();
        lg.fill();
      }
      lg.restore();
      // трохи розсіяного світла просто навколо героя, щоб себе видно
      hole(sx, py, 46 * scale, 0.30);
    }
    // таксі/машини з героєм усередині не потрібні — герой на даху і так видно
    lg.globalAlpha = 1;               // v28: hole() лишає alpha — скинути перед конусом
    lg.globalCompositeOperation = 'source-over';
    ctx.drawImage(this._lightC, 0, 0);

    // ---------- 2. ТЕПЛІ ОРЕОЛИ (кольорове світло) ----------
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // вікна будинків
    for (const h of this.houses) {
      if (!near(h.ax ?? h.x, h.ay ?? h.y, 24)) continue;
      const { sx, sy } = this.tileScreen(h.ax ?? h.x, h.ay ?? h.y, ox, oy, scale);
      for (let i = 0; i < 3; i++) {
        const w = h.win[i];
        if (!w) continue;
        const flick = 0.72 + Math.sin(this.t * 2.2 + h.x * 3.1 + i * 2.3) * 0.28;
        ctx.fillStyle = `rgba(255,198,110,${0.46 * k * flick})`;
        ctx.fillRect(sx + w[0] * TW * scale, sy + w[1] * TH * scale * 2.6, 6.4 * scale, 4.4 * scale);
      }
    }
    // фонарі
    // v28: теплий ореол фонаря — закешований спрайт (замість градієнта на
    // лампочку за кадр); alpha тримаємо глобальною, колір — у спрайті
    const warmSpr = this._warmSprite || (this._warmSprite = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 1, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,214,140,1)');
      gr.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      return c;
    })());
    for (const l of this.lamps) {
      if (!near(l.x, l.y, 26)) continue;
      const { sx, sy } = this.tileScreen(l.x, l.y, ox, oy, scale);
      const R = 48 * scale;
      ctx.globalAlpha = 0.62 * k;
      ctx.drawImage(warmSpr, sx - R, sy - 26 * scale - R, R * 2, R * 2);
      ctx.globalAlpha = 1;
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
    // v20c: ФОНАРИК — поверх маски лише ЛЕДЬ помітний теплий відтінок
    // (колір променя). Основне «освітлення» дає виріз у масці темряви;
    // additive більше не засвічує сцену білим.
    if (this.torch) {
      const dirs = { F: [1, 1], B: [-1, -1], L: [-1, 1], R: [1, -1] };
      const dv = dirs[this.heroDir] || [1, 1];
      const ang = Math.atan2((dv[0] + dv[1]) * 0.5, dv[0] - dv[1]);
      const { sx, sy } = this.tileScreen(this.player.x, this.player.y, ox, oy, scale);
      ctx.save();
      ctx.translate(sx, sy - 20 * scale);
      ctx.rotate(ang);
      const L = 200 * scale;
      // v30: теплий відтінок ще ніжніший — тільки легкий дотик кольору,
      // що тане до кінця променя (без яскравих країв)
      const cone = ctx.createLinearGradient(0, 0, L, 0);
      cone.addColorStop(0, `rgba(255,214,140,${0.07 * k})`);
      cone.addColorStop(0.55, `rgba(255,206,130,${0.045 * k})`);
      cone.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(0, -8 * scale);
      ctx.lineTo(L, -60 * scale);
      ctx.lineTo(L, 60 * scale);
      ctx.lineTo(0, 8 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // м'яке світло навколо гравця (щоб себе видно вночі) — ослаблено й розмито
      const self = ctx.createRadialGradient(sx, sy - 16 * scale, 0, sx, sy - 16 * scale, 40 * scale);
      self.addColorStop(0, `rgba(255,226,170,${0.10 * k})`);
      self.addColorStop(0.55, `rgba(255,222,164,${0.05 * k})`);
      self.addColorStop(1, 'rgba(255,220,160,0)');
      ctx.fillStyle = self;
      ctx.beginPath();
      ctx.arc(sx, sy - 16 * scale, 40 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ================= v19: ЛІХТАРИК + ДАНІ ДЛЯ ТЕЛЕФОНА =================
  toggleTorch() {
    this.torch = !this.torch;
    toast(this.torch ? 'ФОНАРИК УВІМКНЕНО — промінь у бік руху' : 'ФОНАРИК ВИМКНЕНО', 2200);
  }

  // список місць міста для телефона (МІСЦЯ / ТАКСІ / МАРШРУТ)
  cityPlaces() {
    const p = this.planet;
    const px = this.player.x, py = this.player.y;
    const dOf = (x, y) => Math.round(Math.hypot(px - x, py - y));
    const dirOf = (x, y) => {
      const dx = x - px, dy = y - py;
      // ізометричні напрямки → сторони світу для людини (N = x+y менше)
      const a = Math.atan2(dy, dx);
      const deg = ((a * 180 / Math.PI) + 360) % 360;
      const names = ['пд-сх', 'пд', 'пд-зх', 'зх', 'пн-зх', 'пн', 'пн-сх', 'сх'];
      return names[Math.round(deg / 45) % 8];
    };
    const places = [];
    for (const b of this.buildings) {
      if (b.kind === 'pad') places.push({ name: 'КОСМОДРОМ', x: b.x + 0.5, y: b.y + 0.5, kind: 'pad', desc: 'Стартова площина LEGEND-01. [E] — зліт у космос.' });
      else if (b.kind === 'beacon') places.push({ name: p.beacon || 'ШТАБ-ТЕРМІНАЛ', x: b.x + 0.5, y: b.y + 0.5, kind: 'beacon', desc: (p.beacon ? 'Давні Врата — сканування [E] дає Зоряний Ключ.' : 'Штаб-термінал міста. Скануйте [E].') + ' Капітан міста знає більше — знайдіть його.' });
      else if (b.kind === 'institution') places.push({ name: b.label, x: b.x + 1, y: b.y + 1, kind: 'inst', desc: (INSTITUTIONS[b.instId]?.enter || 'Заклад міста — заходьте [E].') });
      else if (b.kind === 'poi') places.push({ name: b.label, x: b.x + 0.5, y: b.y + 0.5, kind: 'poi', desc: b.poiDesc || 'Визначне місце району.' });
      else if (b.kind === 'shipyard') places.push({ name: "ШИП'ЯРД", x: b.x + 1, y: b.y + 0.5, kind: 'inst', desc: 'Магазин кораблів дев’яти націй + НАСА.' });
      else if (b.kind === 'terminal') places.push({ name: 'ТОРГОВИЙ ТЕРМІНАЛ', x: b.x + 1, y: b.y + 0.5, kind: 'inst', desc: 'Купівля/продаж товарів за міськими цінами.' });
      else if (b.kind === 'parts') places.push({ name: 'КРАМНИЦЯ ЗАПЧАСТИН', x: b.x + 1, y: b.y + 0.5, kind: 'inst', desc: 'Паливні блоки, апгрейди, боєзапас.' });
    }
    for (const pl of places) { pl.d = dOf(pl.x, pl.y); pl.dir = dirOf(pl.x, pl.y); }
    places.sort((a, b2) => a.d - b2.d);
    return places;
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
    // v19: ФІКС «ЗАСТРЯВ У ТЕКСТУРАХ» після виходу з будівлі —
    // перевіряємо точку виходу і спіраль шукаємо найближчий вільний тайл
    let ex = rp.x + 0.4, ey = rp.y + 0.4;
    const freeAt = (x, y) => !this.blocked(x, y) && this.tileAt(x, y) !== 2;
    if (!freeAt(ex, ey)) {
      const xi = Math.floor(rp.x), yi = Math.floor(rp.y);
      let found = false;
      for (let rr = 1; rr <= 10 && !found; rr++) {
        for (let dx = -rr; dx <= rr && !found; dx++) for (let dy = -rr; dy <= rr && !found; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
          const cx2 = xi + dx, cy2 = yi + dy;
          if (cx2 < 1 || cy2 < 1 || cx2 >= MAP - 1 || cy2 >= MAP - 1) continue;
          if (freeAt(cx2 + 0.5, cy2 + 0.5)) { ex = cx2 + 0.5; ey = cy2 + 0.5; found = true; }
        }
      }
      if (found) toast('Вийшли на вільний тайл поруч із входом', 2000);
    }
    this.player.x = ex;
    this.player.y = ey;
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
    const tw = TW * scale, th = TH * scale;
    // v29: ПОВНИЙ СПРАЙТ-КЕШ ТАЙЛА (заливка ромба + розмітка + гора + декор).
    // Кожен видимий тайл раніше малювався 4-6 path-заливками щокадру —
    // головна CPU-стаття кадру після запікання. Тепер тайл малюється в
    // маленький канвас ОДИН РАЗ (ключ: масштаб × координати; усі вхідні
    // дані статичні за місто), далі — дешевий drawImage. Кеш скидається
    // при вході в місто (tiles/biome інші) і при зміні масштабу.
    const sKey = Math.round(scale * 100);
    let bucket = this._tileCache && this._tileCache.get(sKey);
    if (!bucket) {
      if (!this._tileCache) this._tileCache = new Map();
      bucket = new Map();
      this._tileCache.set(sKey, bucket);
    }
    const key = x * 1000 + y;
    let spr = bucket.get(key);
    if (!spr) {
      const padT = Math.ceil(30 * scale) + 2;   // гора піднімається до 30*scale над вершиною
      spr = mkCanvas(Math.ceil(tw) + 4, Math.ceil(th) + padT + 6);
      this.paintTile(spr.g, x, y, tw / 2 + 2, padT, tw, th, scale);
      if (bucket.size > 1600) bucket.clear();   // ліміт пам'яті
      bucket.set(key, spr);
    }
    if (t === 2) ctx.globalAlpha = 0.75 + Math.sin(this.t * 2.4 + sh * 7) * 0.25;   // пульс hazard
    ctx.drawImage(spr, sx - tw / 2 - 2, sy - Math.ceil(30 * scale) - 2);
    ctx.globalAlpha = 1;
  }

  // v29: вміст тайла в локальних координатах (верхня вершина ромба = lx, ly).
  // Ідентично старому drawTile: колір за типом тайла, гора (3 фігури),
  // дорожня розмітка (roadMarkings), декоративна крапка на ґрунті.
  paintTile(g, x, y, lx, ly, tw, th, scale) {
    const t = this.tiles[y * MAP + x];
    const sh = this.shade[y * MAP + x];
    const b = this.planet.biome;

    if (t === 1) {
      const hh = 16 + sh * 14;                      // висота гори у «тайлових» px
      const top = b.rock;
      let gg = g.createLinearGradient(lx, ly, lx, ly + th / 2 + hh * scale);
      gg.addColorStop(0, this.hexA(top, 1));
      gg.addColorStop(1, this.hexA(top, 0.45));
      g.fillStyle = gg;
      g.beginPath();
      g.moveTo(lx, ly + th / 2 - hh * scale);
      g.lineTo(lx - tw / 2, ly + th - hh * scale);
      g.lineTo(lx - tw / 2, ly + th);
      g.lineTo(lx, ly + th / 2 + th / 2);
      g.closePath();
      g.fill();
      g.fillStyle = this.hexA(top, 0.7);
      g.beginPath();
      g.moveTo(lx, ly + th / 2 - hh * scale);
      g.lineTo(lx + tw / 2, ly + th - hh * scale);
      g.lineTo(lx + tw / 2, ly + th);
      g.lineTo(lx, ly + th / 2 + th / 2);
      g.closePath();
      g.fill();
      g.fillStyle = lighten(top, 0.72);
      g.beginPath();
      g.ellipse(lx, ly + th / 2 - hh * scale, tw / 2, th / 2, 0, 0, Math.PI * 2);
      g.fill();
      return;
    }

    let color;
    if (t === 2) color = b.hazard;
    else if (t === 3) color = ((x + y) & 1) ? (this.cityVillage ? '#6e6353' : '#333b47') : (this.cityVillage ? '#665c4c' : '#303843');    // асфальт / ґрунт села
    else if (t === 4) color = ((x + y) & 1) ? '#9aa2ac' : '#959da7';    // тротуар — бетон
    else color = sh < 0.4 ? b.groundA : sh < 0.78 ? lighten(b.groundA, 0.82) : b.groundB;

    g.fillStyle = color;
    g.beginPath();
    g.moveTo(lx, ly);
    g.lineTo(lx + tw / 2, ly + th / 2);
    g.lineTo(lx, ly + th);
    g.lineTo(lx - tw / 2, ly + th / 2);
    g.closePath();
    g.fill();

    // чітка розмітка/бордюри — у тому ж спрайті (один раз за місто)
    if (t === 3 || t === 4) this.roadMarkings(g, x, y, lx, ly, tw, th, scale);
    if (t === 0 && sh > 0.9) {
      g.fillStyle = b.decor;
      g.fillRect(lx - 2 * scale, ly + th * 0.42, 4 * scale, 4 * scale);
    }
  }

  // v28: спрайт-кеш дорожньої розмітки (бордюри + осьова + зебри)
  blitRoadMarkings(ctx, x, y, sx, sy, tw, th, scale) {
    const sKey = Math.round(scale * 100);
    let m = this._rmCache;
    if (!m) { m = this._rmCache = new Map(); }
    let bucket = m.get(sKey);
    if (!bucket) { bucket = new Map(); m.set(sKey, bucket); }
    const key = x * 1000 + y;
    let c = bucket.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = Math.ceil(tw) + 16;
      c.height = Math.ceil(th) + 16;
      const g = c.getContext('2d');
      // top-вершина ромба всередині канваса: (tw/2+8, 8)
      this.roadMarkings(g, x, y, tw / 2 + 8, 8, tw, th, scale);
      if (bucket.size > 1400) bucket.clear();   // простий ліміт пам'яті
      bucket.set(key, c);
    }
    ctx.drawImage(c, sx - tw / 2 - 8, sy - 8);
  }

  drawHouse(ctx, h, ox, oy, scale, inFront = false) {
    const fw = h.fw || 1, fh = h.fh || 1;
    // v8: якір — ЦЕНТР ФУТПРИНТУ, низ спрайта на ПІВДЕННОМУ куті ромба
    // (раніше якір був на першому тайлі — саме тому будинки «літали в повітрі»)
    const { sx, sy } = this.tileScreen(h.x + fw / 2, h.y + fh / 2, ox, oy, scale);
    // нео-асети (v7) — БЕЗ тінтування: кольори рівно як на превью користувача
    const spr = h.neo ? neoImage(h.name) : tinted(h.name, this.planet);
    if (!imgReady(spr)) return;   // v27: не готово — пропускаємо кадр (без «білої плашки» і без хибної мети висоти)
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
    // v21: точне відсікання — будинок повністю поза екраном не малюємо взагалі
    // (M-поле 320px пропускало сотні будинків за межами видимої зони)
    const CW = ctx.canvas.width, CH = ctx.canvas.height;
    const sink0 = TH * scale * 0.12;
    if (sx + w / 2 < -24 || sx - w / 2 > CW + 24 || southY + sink0 < -24 || southY - hh + sink0 > CH + 24) return;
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
    if (!imgReady(spr)) return;   // v27: не готово — не малюємо (без прямокутника)
    // v11: цільова висота пропса у TH (дерева 4.6-7, фонарі 5.2, валуни
    // 2.6-5.5) — нормування за ФАКТИЧНОЮ висотою спрайта в момент рендеру,
    // тому гонка завантаження на етапі генерації не занижує дерева
    let s = pr.s;
    if (pr.treeTarget) s = pr.treeTarget * (TH / SPR) / spr.height;
    else if (pr.lampTarget) s = pr.lampTarget * (TH / SPR) / spr.height;
    else if (pr.rockTarget) s = pr.rockTarget * (TH / SPR) / (spr.height * k);
    const w = spr.width * SPR * scale * s * k;
    const hh = spr.height * SPR * scale * s * k;
    // v21: точне відсікання пропсів поза екраном (дерева/скелі/декор — головні
    // споживачі drawImage у кварталах поза зоною фокуса)
    const CW = ctx.canvas.width, CH = ctx.canvas.height;
    if (sx + w / 2 < -8 || sx - w / 2 > CW + 8 || sy + TH * scale * 0.5 < -8 || sy - hh + TH * scale * 0.5 > CH + 8) return;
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
    if (imgReady(spr)) {   // v27: готове джерело — малюємо; інакше поки стоїть темний постамент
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
      if (imgReady(spr)) {   // v27: не готово — будівля появиться щойно догрузиться (без плашки)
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
      // v19: видалені користувачем ассети ind_hangar/hangar замінені на
// об'ємний сталевий корпус із папки iso (solom_stal)
      const spr = tinted('bld_solom_stal_0', this.planet) || tinted('bld_buscenter_0', this.planet);
      if (imgReady(spr)) {   // v27: та сама гарда готовності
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

    // v19: ВИЗНАЧНЕ МІСЦЯ (POI) — табличка-вказівник з назвою і м'яким світлом
    if (bd.kind === 'poi') {
      const gy = sy + TH * 0.5 * scale;
      this.footShadow(ctx, bd.x, bd.y, 1, 1, ox, oy, scale, 0.22);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulseP = 0.4 + Math.sin(this.t * 2 + bd.x) * 0.25;
      const gl = ctx.createRadialGradient(sx, gy - 10 * scale, 0, sx, gy - 10 * scale, 34 * scale);
      gl.addColorStop(0, `rgba(124,224,255,${0.24 * pulseP})`);
      gl.addColorStop(1, 'rgba(124,224,255,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(sx, gy - 10 * scale, 34 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // стовпчик з табличкою
      ctx.fillStyle = '#2a3a52';
      ctx.fillRect(sx - 1.6 * scale, gy - 30 * scale, 3.2 * scale, 30 * scale);
      ctx.fillStyle = 'rgba(8,18,38,0.86)';
      ctx.beginPath();
      ctx.roundRect(sx - 42 * scale, gy - 48 * scale, 84 * scale, 20 * scale, 4 * scale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(124,224,255,0.8)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#9fe8ff';
      ctx.font = `700 ${9.5 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(bd.label || 'МІСЦЕ', sx, gy - 34 * scale);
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
      if (n.kind === 'captain') {
        // v19: капітан — легендарний чоловічок у золотистих тонах + стрічка
        this.drawLegendHuman(ctx, sx, sy, frames, n.dir || 'F', ph, scale, null, false);
        const gy = sy + TH * 0.5 * scale;
        ctx.fillStyle = 'rgba(255,215,110,0.85)';
        ctx.fillRect(sx - 7 * scale, gy - 44 * scale, 14 * scale, 3 * scale);
      } else {
        this.drawLegendHuman(ctx, sx, sy, frames, 'F', ph, scale, null, false);
      }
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
    // v29 СЮЖЕТ: маркери сюжетних NPC над головою
    if (STORY_MARKS[n.kind]) {
      ctx.fillStyle = (n.kind === 'detective' || n.kind === 'chain') ? '#ffd76e' : '#8ef2a8';
      ctx.font = `700 ${13 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(STORY_MARKS[n.kind], sx, sy - HEAD - 17 * scale);
    }
    if (n.kind === 'captain') {
      // капітан — жовта табличка (він і є шукана людина)
      ctx.font = `700 ${11 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      const nm = n.name;
      const twC = ctx.measureText(nm).width;
      ctx.fillStyle = 'rgba(40,30,8,0.82)';
      ctx.beginPath();
      ctx.roundRect(sx - twC / 2 - 6 * scale, sy - HEAD - 12 * scale, twC + 12 * scale, 17 * scale, 4 * scale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,215,110,0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#ffd76e';
      ctx.fillText(nm, sx, sy - HEAD);
    } else if (n.name && (n.kind === 'chief' || n.kind === 'quest' || n.kind === 'citizen' || STORY_LABELS[n.kind] !== undefined)) {
      this.label(ctx, STORY_LABELS[n.kind] || n.name, sx, sy - HEAD, scale);
    }
  }

  // v19: бандит — чоловічок legend у кольорі банди (типу герой, але інший колір)
  drawGang(ctx, gm, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(gm.x, gm.y, ox, oy, scale);
    const FR = npcFrames();
    const frames = FR.guard || FR.trader;
    const ph = Math.floor(gm.walkT) % 2;
    this.drawLegendHuman(ctx, sx, sy, frames, gm.dir || 'F', ph, scale, null, false);
    // кольорова стрічка банди на грудях + підсвітка при влучанні
    const gy = sy + TH * 0.5 * scale;
    ctx.fillStyle = gm.flash > 0 ? '#ffffff' : gm.color;
    ctx.fillRect(sx - 7 * scale, gy - 44 * scale, 14 * scale, 4 * scale);
    // смуга здоров'я над головою — видно тільки коли поранений
    if (gm.hp < gm.hpMax) {
      const w = 24 * scale;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(sx - w / 2, sy - 80 * scale, w, 3.4 * scale);
      ctx.fillStyle = gm.color;
      ctx.fillRect(sx - w / 2, sy - 80 * scale, w * Math.max(0, gm.hp / gm.hpMax), 3.4 * scale);
    }
  }

  // v19: цивільний дрон міста (не ворог — просто живий трафік над дахами)
  drawDroneAmbient(ctx, d, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(d.x, d.y, ox, oy, scale);
    const bob = Math.sin(this.t * 3.4 + d.bob) * 4 * scale;
    const cy = sy - 34 * scale + bob;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + TH * 0.3 * scale, 7 * scale, 3.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e4457';
    ctx.beginPath();
    ctx.roundRect(sx - 7 * scale, cy - 3.4 * scale, 14 * scale, 7 * scale, 3 * scale);
    ctx.fill();
    ctx.fillStyle = '#7ce0ff';
    ctx.beginPath();
    ctx.arc(sx - 4.6 * scale, cy - 0.2 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.arc(sx + 4.6 * scale, cy - 0.2 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
    const r1 = 5.5 * scale;
    ctx.strokeStyle = 'rgba(180,220,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(sx - 7 * scale, cy - 5 * scale, r1, r1 * 0.28, 0, 0, Math.PI * 2);
    ctx.ellipse(sx + 7 * scale, cy - 5 * scale, r1, r1 * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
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
    // v19: ФІКС «NPC ПЛАВАЮТЬ НАД ЗЕМЛЕЮ» — стопи на РІВНІ ЗЕМЛІ ТАЙЛА
    // (центр ромба: sy + TH/2·scale), як у пропсів/авто, а не на верхній
    // вершині ромба з відступом 2px, через який NPC висіли в повітрі
    const gy = sy + TH * 0.5 * scale;
    ctx.fillStyle = `rgba(0,0,0,${shadowA})`;
    ctx.beginPath();
    ctx.ellipse(sx, gy - 1.5 * scale, TW * scale * 0.2, TH * scale * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(frame, sx - D / 2, gy - feetK * D, D, D);
  }

  drawPlayer(ctx, pl, ox, oy, scale) {
    // v20b: У ПОЇЗДЦІ ГЕРОЯ НЕ ВИДНО — він у салоні таксі. Позиція гравця
    // їде разом із машиною (камера слідкує за таксі), і коли таксі приїде —
    // герой з'являється біля місця призначення
    if (this.taxi && this.taxi.st === 'riding') return;
    const { sx, sy } = this.tileScreen(pl.x, pl.y, ox, oy, scale);
    const FR = heroFrames();
    const firing = this.fireCd > 0.32;
    // v20: кадр ЗАМАХУ МЕЧЕМ (з першої частини LEGEND) — видима зброя в руці
    const idx = firing ? 5 : (this.swing > 0 ? 4 : (Math.floor(this.walkPhase) % 4));
    this.drawLegendHuman(ctx, sx, sy, FR, this.heroDir, idx, scale, null, true);
  }

  /* Чоловічок «Легенда з Київа»: 16-бітовий герой legend
     v11: РОЗМІР ПОВЕРНЕНО «ЯК БУЛО» — видима висота 58/30 × TW ≈ 3.9 TH
     (v10 помилково зменшив героя замість того, щоб збільшити будівлі;
     тепер будівлі/дерева вищі за героя, а зріст героя оригінальний). */
  drawLegendHuman(ctx, sx, sy, frames, dir, ph, scale, name, isPlayer = false, dyOff = 0) {
    const arr = Array.isArray(frames) ? frames : (frames[dir] || frames.F);
    const c = arr[Math.max(0, Math.min(arr.length - 1, ph))];
    const D = TW * scale * (64 / 30);
    // v19: стопи на рівні землі тайла (центр ромба), як у всіх інших об'єктів
    // v20: dyOff — підйом героя (дах таксі в поїздці)
    const gy = sy + TH * 0.5 * scale + dyOff;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, gy - 2 * scale, TW * scale * 0.2, TH * scale * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, sx - D / 2, gy - (58 / 64) * D, D, D);
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(63,214,238,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(sx, gy - 2 * scale, TW * scale * 0.3, TH * scale * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (name) {
      this.label(ctx, name, sx, gy - (58 / 64) * D - 8 * scale, scale);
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
