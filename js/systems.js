// ============================================================
// LEGENDA SPACE — COSMIC LEGEND: стан, економіка, сюжет, збереження
// ============================================================
import { PLANETS, GOODS, SELL_MULT, WEAPONS, UPGRADES, MAIN_QUEST, SIDE_QUESTS, KEYS, ENDINGS, EARTH_ID, xpForLevel, RANKS,
         SHIPS, NASA_QUESTS, GALAXIES } from './data.js';

// ---------- Шина подій ----------
export const Bus = {
  map: {},
  on(type, fn) { (this.map[type] ??= []).push(fn); },
  emit(type, data) { (this.map[type] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); },
};

export const SAVE_KEY = 'legenda-save-v2';
let _planetMap = null;   // v28: кеш id → планета (скидається ніколи — PLANETS статичні)

export function planetById(id) {
  // v28: O(1) Map замість .find по 75 планетах — planetById/planetPos
  // викликаються з гарячих per-frame циклів (prompts, атмосфера, маршрути)
  if (!_planetMap) {
    _planetMap = new Map();
    for (const p of PLANETS) _planetMap.set(p.id, p);
  }
  return _planetMap.get(id);
}
export function planetPos(id) {
  const p = planetById(id);
  if (!p) return null;
  return p.pos;
}
export function distBetween(aId, bId) {
  const a = planetPos(aId), b = planetPos(bId);
  if (!a || !b) return 9999;
  const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
export function fuelCost(aId, bId) { return Math.max(8, Math.round(distBetween(aId, bId) / 300)); }

// ---------- Стан гри ----------
function defaultState() {
  return {
    v: 2, ready: false, started: false,
    player: { credits: 850, crystals: 60, xp: 0, level: 1, hp: 100, hpMax: 100 },
    ship: { engine: 0, tank: 0, cargo: 0, hull: 0, shield: 0, hp: 100, fuel: 120, model: 'legend01' },
    fleet: ['legend01'],        // кораблі у власності
    cityQuests: {},             // planetId -> { questKey -> {type, item, need, progress, done, reward} }
    passenger: null,            // активне таксі {name, from, target, reward, xp}
    taxisDone: 0,
    nasa: { idx: 0, progress: 0, done: false },
    inv: { crystal: 4, metal: 2, medkit: 2, fuel: 2, chip: 0, battery: 3 },
    weapons: { owned: ['pistol'], equipped: 'pistol' },
    ammo: { pistol: 12 },
    loc: { mode: 'menu', planet: 'vesper_nova', visited: ['vesper_nova'] },
    warSide: null,            // v21: бік у війні банд Беллума ('A'|'B'|null)
    flags: {},                // одноразові підказки, скани, музеї, послуги
    quests: {
      main: 0, side: {},
      keys: {},              // k1..k6 -> true
      keysFound: [],         // світи, де зібрано ключі II–IV
      ending: null,          // id фіналу
      earthUnlocked: false,
    },
    settings: { vol: 0.7 },
    kills: { total: 0, byPlanet: {} },
    stats: { jumps: 0, mined: 0, trades: 0, landed: 0 },
  };
}

export const G = defaultState();

function mergeDefaults(dst, def) {
  for (const k of Object.keys(def)) {
    if (dst[k] === undefined) dst[k] = def[k];
    else if (dst[k] && typeof dst[k] === 'object' && !Array.isArray(dst[k]) && typeof def[k] === 'object') {
      mergeDefaults(dst[k], def[k]);
    }
  }
  return dst;
}

export function newGame() {
  Object.keys(G).forEach(k => delete G[k]);
  Object.assign(G, defaultState());
  G.ready = true;
  G.started = true;
  save();
  Bus.emit('state-changed');
}

export function hasSave() { return !!localStorage.getItem(SAVE_KEY); }

export function loadGame() {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return false;
  try {
    const s = JSON.parse(raw);
    Object.keys(G).forEach(k => delete G[k]);
    Object.assign(G, defaultState());
    mergeDefaults(s, defaultState());
    Object.keys(s).forEach(k => { if (s[k] !== undefined) G[k] = s[k]; });
    if (!planetById(G.loc.planet)) G.loc.planet = 'vesper_nova';
    G.ready = true;
    G.started = true;
    return true;
  } catch (e) {
    console.error('save parse error', e);
    // v28: побитий сейв раніше мовчки залишав мертву кнопку «ПРОДОВЖИТИ»
    try { Bus.emit('toast', { text: 'ЗАПИС ГРИ ПОШКОДЖЕНО — почніть НОВУ ГРУ або Скинути прогрес у налаштуваннях', cls: 'bad', dur: 6000 }); } catch (_) {}
    return false;
  }
}

let _lastSaveWarn = 0;
// v30 ФІКС «мікрозависань» на мобільних: save() викликається з боїв,
// посадок і торговельних операцій — JSON.stringify всього G + синхронний
// запис у localStorage прямо всередині кадру давали короткі зупинки гри.
// Тепер запис ДЕБАУНСИТЬСЯ: кілька save() за 350 мс зливаються в один,
// сам запис виконується в setTimeout — МІЖ кадрами. Критичні події
// (стиківка/посадка/покупки) нічого не втрачають: затримка 350 мс.
let _saveTimer = null;
export function save() {
  if (!G.ready || _saveTimer) return;
  _saveTimer = setTimeout(() => { _saveTimer = null; saveNow(); }, 350);
}
export function saveNow() {
  if (!G.ready) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(G));
  } catch (e) {
    // v28: QuotaExceededError / приватний режим раніше проковтувались мовчки —
    // гравець губив прогрес без жодного натяку. Раз на 20 с кажемо про проблему.
    const now = Date.now();
    if (now - _lastSaveWarn > 20000) {
      _lastSaveWarn = now;
      try { Bus.emit('toast', { text: 'НЕ ВДАЛОСЯ ЗБЕРЕГТИ ГРУ — сховище браузера переповнене або недоступне', cls: 'bad', dur: 5000 }); } catch (_) {}
    }
  }
}
export function wipeSave() { localStorage.removeItem(SAVE_KEY); }

// v14: короткий зліз збереження ДЛЯ ВІДОБРАЖЕННЯ (меню) — читає запис,
// нічого не міняє в грі. Повертає null, якщо запису нема або він битий.
export function saveSummary() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    const p = planetById(s?.loc?.planet);
    return {
      level: s?.player?.level || 1,
      credits: Math.floor(s?.player?.credits || 0),
      crystals: Math.floor(s?.player?.crystals || 0),
      visited: (s?.loc?.visited || []).length,
      jumps: s?.stats?.jumps || 0,
      mined: s?.stats?.mined || 0,
      keys: KEYS.filter(k => s?.quests?.keys?.[k.id]).length,
      planet: p ? p.name : '—',
      galaxy: p?.galaxy ? (GALAXIES.find(g => g.id === p.galaxy)?.name || '') : '',
      mode: s?.loc?.mode || 'space',
    };
  } catch (e) { return null; }
}

// ---------- Рівні / звання ----------
export function xpNext() { return xpForLevel(G.player.level); }
export function rankFor() { return RANKS[Math.min(G.player.level - 1, RANKS.length - 1)]; }
export function addXp(n) {
  G.player.xp += n;
  let up = false;
  while (G.player.xp >= xpNext()) {
    G.player.xp -= xpNext();
    G.player.level++;
    G.player.hpMax += 8;
    G.player.hp = G.player.hpMax;
    up = true;
  }
  if (up) Bus.emit('toast', { text: `НОВЕ ЗВАННЯ: ${rankFor()} · рівень ${G.player.level}`, cls: 'good' });
  Bus.emit('state-changed');
}

// ---------- Інвентар / вантаж ----------
export function cargoMax() {
  const meta = SHIPS.find(s => s.id === (G.ship.model || 'legend01'));
  return 50 + G.ship.cargo * 30 + (meta ? meta.cargo : 0);
}
export function cargoUsed() {
  let n = 0;
  for (const id of Object.keys(GOODS)) n += (G.inv[id] || 0);
  return n;
}
export function invCount(id) { return G.inv[id] || 0; }
export function addInv(id, n) {
  if (n <= 0) return 0;
  const free = Math.max(0, cargoMax() - cargoUsed());
  const add = Math.min(n, free);
  if (add > 0) G.inv[id] = invCount(id) + add;
  if (add < n) Bus.emit('toast', { text: 'ТРЮМ ПОВНИЙ — частину довелося лишити', cls: 'warn' });
  Bus.emit('state-changed');
  return add;
}
export function removeInv(id, n) {
  const have = invCount(id);
  const take = Math.min(have, n);
  if (take > 0) { G.inv[id] = have - take; Bus.emit('state-changed'); }
  return take;
}

// ---------- Гроші ----------
export function pay({ coins = 0, crystals = 0 }) {
  if (G.player.credits < coins || G.player.crystals < crystals) return false;
  G.player.credits -= coins; G.player.crystals -= crystals;
  Bus.emit('state-changed');
  return true;
}
export function gain({ coins = 0, crystals = 0 }) {
  G.player.credits += coins; G.player.crystals += crystals;
  Bus.emit('state-changed');
}

// ---------- Ціни ----------
export function priceBuy(planetId, goodId) {
  const p = planetById(planetId);
  if (!p) return GOODS[goodId].base;
  return Math.round(GOODS[goodId].base * (p.mult[goodId] ?? 1));
}
export function priceSell(planetId, goodId) {
  return Math.max(5, Math.round(priceBuy(planetId, goodId) * SELL_MULT));
}

// ---------- Торгівля ----------
export function tradeBuy(goodId, qty) {
  const price = priceBuy(G.loc.planet, goodId);
  const cost = price * qty;
  const free = cargoMax() - cargoUsed();
  const canQty = Math.min(qty, free, Math.floor(G.player.credits / price));
  if (canQty <= 0) {
    Bus.emit('toast', { text: free <= 0 ? 'ТРЮМ ПОВНИЙ' : 'НЕДОСТАТНЬО МОНЕТ', cls: 'warn' });
    return 0;
  }
  const paid = price * canQty;
  G.player.credits -= paid;
  G.inv[goodId] = invCount(goodId) + canQty;
  G.stats.trades += canQty;
  Bus.emit('toast', { text: `КУПЛЕНО: ${GOODS[goodId].name} ×${canQty} — ${paid} монет`, cls: '' });
  Bus.emit('state-changed');
  save();
  return canQty;
}
export function tradeSell(goodId, qty) {
  const have = invCount(goodId);
  const n = Math.min(have, qty);
  if (n <= 0) return 0;
  const price = priceSell(G.loc.planet, goodId);
  const got = price * n;
  G.inv[goodId] = have - n;
  G.player.credits += got;
  G.stats.trades += n;
  Bus.emit('toast', { text: `ПРОДАНО: ${GOODS[goodId].name} ×${n} — +${got} монет`, cls: 'good' });
  Bus.emit('state-changed');
  save();
  return n;
}

// ---------- Зброя ----------
export function buyWeapon(id) {
  const w = WEAPONS[id];
  if (!w || G.weapons.owned.includes(id)) return false;
  if (!pay({ coins: w.price })) { Bus.emit('toast', { text: 'НЕДОСТАТНЬО МОНЕТ', cls: 'warn' }); return false; }
  G.weapons.owned.push(id);
  G.ammo[id] = w.ammoMax;
  Bus.emit('toast', { text: `КУПЛЕНО ЗБРОЮ: ${w.name}`, cls: 'good' });
  Bus.emit('state-changed'); save();
  return true;
}
export function equipWeapon(id) {
  if (!G.weapons.owned.includes(id)) return;
  G.weapons.equipped = id;
  Bus.emit('state-changed'); save();
}
export function refillAmmo() {
  if (invCount('battery') <= 0) { Bus.emit('toast', { text: 'Немає енергобатарей — купіть у торгівлі', cls: 'warn' }); return; }
  removeInv('battery', 1);
  for (const id of G.weapons.owned) G.ammo[id] = WEAPONS[id].ammoMax;
  Bus.emit('toast', { text: 'ЗБРОЮ ПЕРЕЗАРЯДЖЕНО (1 батарея)', cls: 'good' });
  Bus.emit('state-changed'); save();
}
export function useMedkit() {
  if (invCount('medkit') <= 0) { Bus.emit('toast', { text: 'Немає медпакетів', cls: 'warn' }); return; }
  if (G.player.hp >= G.player.hpMax) { Bus.emit('toast', { text: 'Костюм у повному порядку', cls: '' }); return; }
  removeInv('medkit', 1);
  G.player.hp = Math.min(G.player.hpMax, G.player.hp + 45);
  Bus.emit('toast', { text: 'МЕДПАКЕТ ЗАСТОСОВАНО +45', cls: 'good' });
  Bus.emit('state-changed');
}

// ---------- Корабель ----------
export function shipFuelMax() {
  const meta = SHIPS.find(s => s.id === (G.ship.model || 'legend01'));
  return 120 + G.ship.tank * 40 + (meta ? meta.fuel : 0);
}
export function shipHullMax() {
  const meta = SHIPS.find(s => s.id === (G.ship.model || 'legend01'));
  return 100 + G.ship.hull * 40 + (meta ? meta.hull : 0);
}
export function suitMax() {
  // v28: раніше ignore і бонус рівнів (addXp дає +8 hpMax/рівень), і щит
  // корабля з SHIPS («ЗЕНІТ-ПРАЙМ» обіцяв +25, «ТИРАН» +30 — не працювало).
  // Зараз: база + бонус рівнів + апгрейди щита + статичний щит корабля.
  const meta = SHIPS.find(s => s.id === (G.ship.model || 'legend01'));
  return 100 + (G.player.level - 1) * 8 + G.ship.shield * 15 + (meta ? (meta.shield || 0) : 0);
}
export function shipEngineBonus() {
  const meta = SHIPS.find(s => s.id === (G.ship.model || 'legend01'));
  return meta ? meta.engine : 0;
}

export function upgradeShip(key) {
  const u = UPGRADES[key];
  const lvl = G.ship[key];
  if (!u || lvl >= 5) return;
  const cost = u.costs[lvl];
  if (!pay({ crystals: cost })) { Bus.emit('toast', { text: `ПОТРІБНО ${cost} КРИСТАЛІВ`, cls: 'warn' }); return; }
  G.ship[key] = lvl + 1;
  if (key === 'tank') G.ship.fuel = shipFuelMax();
  if (key === 'hull') G.ship.hp = shipHullMax();
  if (key === 'shield') G.player.hpMax = suitMax();
  Bus.emit('toast', { text: `АПГРЕЙД: ${u.name} — рівень ${G.ship[key]}/5 (${cost} кристалів)`, cls: 'good' });
  addXp(30);
  Bus.emit('state-changed'); save();
}
export function repairShip() {
  const max = shipHullMax();
  const missing = max - G.ship.hp;
  if (missing <= 0) { Bus.emit('toast', { text: 'Корпус у цілості', cls: '' }); return; }
  const cost = Math.ceil(missing * 3);
  if (!pay({ coins: cost })) { Bus.emit('toast', { text: `РЕМОНТ КОШТУЄ ${cost} МОНЕТ`, cls: 'warn' }); return; }
  G.ship.hp = max;
  Bus.emit('toast', { text: `КОРПУС ВІДРЕМОНТОВАНО — ${cost} монет`, cls: 'good' });
  Bus.emit('state-changed'); save();
}
export function refuelFromInventory() {
  const blocks = invCount('fuel');
  const missing = shipFuelMax() - G.ship.fuel;
  if (missing <= 0) { Bus.emit('toast', { text: 'Бак повний', cls: '' }); return; }
  if (blocks <= 0) { Bus.emit('toast', { text: 'Немає паливних блоків — купіть у торгівлі', cls: 'warn' }); return; }
  const use = Math.min(blocks, Math.ceil(missing / 40));
  removeInv('fuel', use);
  G.ship.fuel = Math.min(shipFuelMax(), G.ship.fuel + use * 40);
  Bus.emit('toast', { text: `ЗАПРАВКА: +${use * 40} палива`, cls: 'good' });
  Bus.emit('state-changed'); save();
}

// ---------- Побічні квести ----------
export function sideState(id) { return G.quests.side[id] || null; }
export function activateSide(id) {
  if (G.quests.side[id]) return false;
  G.quests.side[id] = { state: 'active', progress: 0 };
  const q = SIDE_QUESTS.find(x => x.id === id);
  Bus.emit('toast', { text: `НОВЕ ЗАВДАННЯ: ${q ? q.title : id}`, cls: 'good' });
  Bus.emit('state-changed'); save();
  return true;
}
export function questProgress(questId, n = 1) {
  const st = G.quests.side[questId];
  if (!st || st.state !== 'active') return false;
  st.progress = Math.min(st.progress + n, (SIDE_QUESTS.find(q => q.id === questId) || {}).need || 99);
  Bus.emit('state-changed'); save();
  return true;
}

// v28: прогрес лінії НАСА. Раніше iso.js/space-extras.js викликали
// questProgress('nq3', ...) — а стан НАСА живе в G.nasa, тому G.quests.side['nq3']
// НІКОЛИ не існував і весь прогрес (сканування Врат, знищення дронів) губився:
// лінія НАСА була тупиковою після nq1, нагороди 900+1600 монет недосяжні.
export function nasaProgress(n = 1) {
  if (G.nasa.done) return false;
  const q = nasaQuest();
  if (!q || q.kind === 'deliver') return false;   // deliver-квести рахує nasaComplete через інвентар
  if (G.nasa.progress >= q.need) return false;
  G.nasa.progress = Math.min(G.nasa.progress + n, q.need);
  if (G.nasa.progress >= q.need) {
    Bus.emit('toast', { text: `НАСА: «${q.title}» — дані зібрано, здайте звіт агентці`, cls: 'good', dur: 4200 });
  }
  Bus.emit('state-changed'); save();
  return true;
}
export function tryCompleteSide(id) {
  const q = SIDE_QUESTS.find(x => x.id === id);
  const st = G.quests.side[id];
  if (!q || !st || st.state !== 'active') return null;
  if (q.kind === 'deliver') {
    if (invCount(q.item) < q.need) {
      return { ok: false, msg: `Потрібно ${q.need} × ${GOODS[q.item].name} — у вас ${invCount(q.item)}.` };
    }
    removeInv(q.item, q.need);
  } else if (q.kind === 'kill') {
    if (st.progress < q.need) return { ok: false, msg: `Знищено дронів: ${st.progress}/${q.need}.` };
  } else if (q.kind === 'breakthrough') {   // v26: прорив фронту Беллума
    if (st.progress < q.need) return { ok: false, msg: `${q.progLabel || 'Проривів'}: ${st.progress}/${q.need}.` };
  }
  st.state = 'done';
  gain(q.reward);
  addXp(60);
  Bus.emit('toast', { text: `ЗАВДАННЯ ВИКОНАНО: ${q.title} — +${q.reward.coins} монет, +${q.reward.crystals} кристалів`, cls: 'good' });
  Bus.emit('state-changed'); save();
  return { ok: true, msg: 'Винагороду отримано.' };
}
export function checkKillQuests(planetId) {
  for (const q of SIDE_QUESTS) {
    const st = G.quests.side[q.id];
    if (q.kind === 'kill' && q.planet === planetId && st && st.state === 'active') {
      questProgress(q.id, 1);
    }
  }
}

// ---------- Головна сюжетна лінія ----------
export function mainStage() { return MAIN_QUEST[Math.min(G.quests.main, MAIN_QUEST.length - 1)]; }
export function keysCount() { return KEYS.filter(k => G.quests.keys[k.id]).length; }
export function keysScanCount() { return G.quests.keysFound.length; }
export function keyById(id) { return KEYS.find(k => k.id === id); }

function grantKey(keyId, planetId) {
  const key = keyById(keyId);
  if (!G.quests.keys[keyId]) {
    G.quests.keys[keyId] = true;
    Bus.emit('toast', { text: `ОТРИМАНО АРТЕФАКТ: ${key ? key.name : keyId} (${keysCount()}/${KEYS.length})`, cls: 'good', dur: 5200 });
  }
  if (planetId && !G.quests.keysFound.includes(planetId)) G.quests.keysFound.push(planetId);
  addXp(150);
  save(); Bus.emit('state-changed');
}

function unlockEarth() {
  if (G.quests.earthUnlocked) return;
  G.quests.earthUnlocked = true;
  Bus.emit('toast', { text: 'ВІДКРИТО ПРИХОВАНЕ ПРИЗНАЧЕННЯ: ЗЕМЛЯ — шукайте на мапі нижче Ядра', cls: 'good', dur: 6000 });
  save(); Bus.emit('state-changed');
}

// ============================================================
// ФЛОТ: купівля/вибір кораблів у шип'ярдах міст і станцій
// ============================================================
export function shipById(id) { return SHIPS.find(s => s.id === id); }
export function ownedShips() { return (G.fleet || []).map(shipById).filter(Boolean); }

export function buyShip(id) {
  const meta = shipById(id);
  if (!meta) return { ok: false, msg: 'Немає такого корабля.' };
  if ((G.fleet || []).includes(id)) return { ok: false, msg: 'Цей корабель уже у вашому ангарі.' };
  if (G.player.credits < meta.price) return { ok: false, msg: `Потрібно ${meta.price} монет — у вас ${Math.floor(G.player.credits)}.` };
  G.player.credits -= meta.price;
  G.fleet.push(id);
  Bus.emit('toast', { text: `КУПЛЕНО: ${meta.name} (${meta.nation})`, cls: 'good' });
  addXp(50);
  Bus.emit('ship-changed');
  Bus.emit('state-changed'); save();
  return { ok: true, msg: `${meta.name} в ангарі. Виберіть його для польоту.` };
}

export function selectShip(id) {
  if (!(G.fleet || []).includes(id)) return;
  G.ship.model = id;
  G.ship.hp = Math.min(Math.max(G.ship.hp, 40), shipHullMax());
  G.ship.fuel = Math.min(Math.max(G.ship.fuel, 40), shipFuelMax());
  Bus.emit('toast', { text: `ОБРАНО: ${shipById(id).name}`, cls: '' });
  Bus.emit('ship-changed');
  Bus.emit('state-changed'); save();
}

export function sellShip(id) {
  if (id === 'legend01') return { ok: false, msg: 'LEGEND-01 не продається — це частина Легенди.' };
  if (G.fleet.length <= 1) return { ok: false, msg: 'Це ваш останній корабель.' };
  if (G.ship.model === id) {
    return { ok: false, msg: 'Спершу виберіть інший корабель — цим ви летите.' };
  }
  const meta = shipById(id);
  const price = Math.round(meta.price * 0.55);
  G.fleet = G.fleet.filter(x => x !== id);
  G.player.credits += price;
  Bus.emit('toast', { text: `ПРОДАНО: ${meta.name} — +${price} монет`, cls: 'good' });
  Bus.emit('state-changed'); save();
  return { ok: true, msg: `Продано за ${price} монет.` };
}

// ============================================================
// МІСЬКІ МІНІКВЕСТИ (від мешканців) — типи: deliver / kill / visit
// ============================================================
export function cityQuestsOf(planetId) { return G.cityQuests[planetId] || {}; }

export function ensureCityQuest(planetId, key, def) {
  if (!G.cityQuests[planetId]) G.cityQuests[planetId] = {};
  if (!G.cityQuests[planetId][key]) G.cityQuests[planetId][key] = { ...def, progress: 0, state: 'offer' };
  return G.cityQuests[planetId][key];
}

export function acceptCityQuest(planetId, key) {
  const st = (G.cityQuests[planetId] || {})[key];
  if (!st || st.state === 'active' || st.state === 'done') return false;
  st.state = 'active';
  Bus.emit('toast', { text: 'НОВЕ ЗАВДАННЯ ВІД МЕШКАНЦЯ', cls: 'good' });
  Bus.emit('state-changed'); save();
  return true;
}

export function completeCityQuest(planetId, key) {
  const st = (G.cityQuests[planetId] || {})[key];
  if (!st || st.state !== 'active') return { ok: false, msg: 'Завдання ще не взяте.' };
  if (st.type === 'deliver' && invCount(st.item) < st.need) {
    return { ok: false, msg: `Потрібно ${st.need} × ${GOODS[st.item].name} — у вас ${invCount(st.item)}.` };
  }
  if (st.type === 'kill' && st.progress < st.need) {
    return { ok: false, msg: `Знищено дронів: ${st.progress}/${st.need}.` };
  }
  if (st.type === 'visit' && st.progress < 1) {
    return { ok: false, msg: 'Спершу відвідайте маяк міста.' };
  }
  if (st.type === 'deliver') removeInv(st.item, st.need);
  st.state = 'done';
  gain(st.reward);
  addXp(45);
  Bus.emit('toast', { text: `МІНІКВЕСТ ВИКОНАНО — +${st.reward.coins} монет, +${st.reward.crystals} кристалів`, cls: 'good' });
  Bus.emit('state-changed'); save();
  return { ok: true, msg: 'Мешканець вдячний. Місто запам’ятає це.' };
}

// ============================================================
// ТАКСИ-ПАСАЖИРИ: людина в місті хоче на іншу планету
// ============================================================
export function passengerActive() { return G.passenger || null; }

export function acceptPassenger(p) {
  if (G.passenger) return { ok: false, msg: 'У вас уже пасажир на борту.' };
  G.passenger = p;
  Bus.emit('toast', { text: `ПАСАЖИР НА БОРТУ: ${p.name} → ${planetById(p.target)?.name || '???'}`, cls: 'good', dur: 5000 });
  Bus.emit('state-changed'); save();
  return { ok: true, msg: 'Місце в кабіні звільнено для пасажира.' };
}

// прибуття на планету — перевіряємо пасажира і visit-квести
export function onLanded(planetId) {
  if (G.passenger && G.passenger.target === planetId) {
    const p = G.passenger;
    G.passenger = null;
    G.taxisDone = (G.taxisDone || 0) + 1;
    gain({ coins: p.reward, crystals: 0 });
    addXp(p.xp);
    Bus.emit('toast', { text: `ПАСАЖИРА ДОСТАВЛЕНО: ${p.name} — +${p.reward} монет`, cls: 'good', dur: 5200 });
  }
  // visit-квести всіх міст: прапорець скану маяка поточного міста
  const qs = G.cityQuests[planetId];
  if (qs) {
    for (const key of Object.keys(qs)) {
      const st = qs[key];
      if (st.type === 'visit' && st.state === 'active' && st.progress < 1) {
        st.progress = 1;
        Bus.emit('toast', { text: 'МЕШКАНЕЦЬ БУВ ТУТ — поверніться за нагородою', cls: '' });
      }
    }
  }
  Bus.emit('state-changed'); save();
}

// ============================================================
// ЛІНІЯ НАСА — «за Землю, але зі своєю грою»
// ============================================================
export function nasaQuest() { return NASA_QUESTS[G.nasa.idx] || null; }

export function nasaDialog() {
  const q = nasaQuest();
  if (!q) return null;
  if (G.nasa.done) {
    return { title: 'Агентка НАСА · Вероніка «Світло»', text: 'Канал витоку закрито, координати під нашим захистом. Якщо знайдеш ще фрагменти мапи Землі — ми платимо краще за всіх.', actions: [{ label: 'Закрити', act: 'close' }] };
  }
  const st = G.nasa;
  const ready = q.kind === 'deliver' ? invCount(q.item) >= q.need : st.progress >= q.need;
  if (ready) {
    return {
      title: `Агентка НАСА · здати «${q.title}»`,
      text: q.outro,
      actions: [{ label: 'Здати звіт', act: 'nasa-complete' }, { label: 'Пізніше', act: 'close' }],
    };
  }
  if (st.progress > 0 || (q.kind === 'deliver' && invCount(q.item) > 0)) {
    const prog = q.kind === 'deliver' ? `у трюмі: ${invCount(q.item)}/${q.need}` : `прогрес: ${st.progress}/${q.need}`;
    return { title: 'Агентка НАСА', text: `«${q.title}» у роботі. ${prog}`, actions: [{ label: 'Закрити', act: 'close' }] };
  }
  return {
    title: 'Агентка НАСА · Вероніка «Світло»',
    text: q.intro + '\n\n' + q.desc,
    actions: [{ label: 'Співпрацювати з НАСА', act: 'nasa-accept' }, { label: 'Пізніше', act: 'close' }],
  };
}

export function nasaAccept() {
  const q = nasaQuest();
  if (!q || G.nasa.done) return;
  G.nasa.progress = 0;
  Bus.emit('toast', { text: `НОВА ЛІНІЯ: НАСА · «${q.title}»`, cls: 'good' });
  Bus.emit('state-changed'); save();
}

export function nasaComplete() {
  const q = nasaQuest();
  if (!q || G.nasa.done) return null;
  if (q.kind === 'deliver') {
    if (invCount(q.item) < q.need) return null;
    removeInv(q.item, q.need);
  } else if (G.nasa.progress < q.need) return null;
  gain(q.reward);
  addXp(120);
  G.nasa.idx++;
  G.nasa.progress = 0;
  if (G.nasa.idx >= NASA_QUESTS.length) G.nasa.done = true;
  Bus.emit('toast', { text: `НАСА: «${q.title}» — +${q.reward.coins} монет`, cls: 'good', dur: 5000 });
  Bus.emit('state-changed'); save();
  return {
    title: 'НАСА · звіт прийнято',
    text: q.outro,
    actions: [{ label: 'Закрити', act: 'close' }],
  };
}

// Фінальний вибір на Ядрі Нексуса
export function chooseEnding(id) {
  const e = ENDINGS.find(x => x.id === id) || ENDINGS[0];
  G.quests.ending = e.id;
  G.quests.main = 7;
  gain({ coins: 3000, crystals: 100 });
  addXp(300);
  unlockEarth();
  save(); Bus.emit('state-changed');
  return e;
}

// Виклик beacon/chief на поверхні — рухає сюжет
export function interactMain(targetPlanet, npcKind) {
  const idx = G.quests.main;

  // m0 — доповідь Роуену
  if (idx === 0 && targetPlanet === 'vesper_nova' && npcKind === 'chief') {
    G.quests.main = 1;
    Bus.emit('toast', { text: 'СЮЖЕТ: Перший Зоряний Ключ', cls: 'good' });
    addXp(80); save(); Bus.emit('state-changed');
    return {
      title: 'Командир Роуен',
      text: 'Легенде, наші антени ловлять передачу, що повторює старі слова: «ЗЕМЛЯ ІСНУЄ. НЕКСУС ПОЛАМАНО. ШІСТЬ КЛЮЧІВ. ДЕВ’ЯТЬ ГАЛАКТИК».\n\nСтарі архіви вказують на руїни Херона — там спить Зоряний Ключ I. Вирушай. І візьми гвинтівку у квартирмайстра: руїни охороняють піратські дрони.',
      actions: [{ label: 'Вирушити до Херона', act: 'close' }],
    };
  }

  // m1 — Ключ I на Хероні
  if (idx === 1 && targetPlanet === 'vesper_kharon' && npcKind === 'beacon') {
    grantKey('k1');
    G.quests.main = 2;
    Bus.emit('toast', { text: 'СЮЖЕТ: Ключі II–IV (0/3)', cls: 'good' });
    save(); Bus.emit('state-changed');
    return {
      title: 'Врата Херона · сканування',
      text: 'Ключ входить у камінь, і руїни ожили на мить. Голос у голові: «ЗНАЙДЕШ РЕШТУ — ВІДКРИЄШ ШЛЯХ».\n\nТри координати: Елізіум у Целестії (Зір), Ванта в Обскурі (Гравітація), Сераф у Целестії (Пам’ять).',
      actions: [{ label: 'Прийняти', act: 'close' }],
    };
  }

  // m2 — три сканування
  if (idx === 2 && npcKind === 'beacon' && ['celestia_elysium', 'obscura_vanta', 'celestia_seraph'].includes(targetPlanet)) {
    if (G.quests.keysFound.includes(targetPlanet)) {
      return { title: 'Давні врата', text: 'Ключ звідси вже зібрано.', actions: [{ label: 'Закрити', act: 'close' }] };
    }
    const keyId = { celestia_elysium: 'k2', obscura_vanta: 'k3', celestia_seraph: 'k4' }[targetPlanet];
    grantKey(keyId, targetPlanet);
    const n = keysScanCount();
    if (n >= 3) { G.quests.main = 3; Bus.emit('toast', { text: 'УСІ ТРИ КЛЮЧІ ЗІБРАНО — повертайтесь на Нову Прайм', cls: 'good' }); }
    else Bus.emit('toast', { text: `КЛЮЧІ ЗІБРАНО: ${n}/3`, cls: 'good' });
    save(); Bus.emit('state-changed');
    return {
      title: 'Давні врата',
      text: `Ключ отримано (${n}/3).\n\nУ відлунні скану — шепіт Старійшин: «МЕРЕЖА БУЛА МОСТОМ. НЕ ДОЗВОЛЬТЕ ЗРОБИТИ ЇЇ ЗБРОЄЮ».`,
      actions: [{ label: 'Прибрати', act: 'close' }],
    };
  }

  // m3 — доповідь
  if (idx === 3 && targetPlanet === 'vesper_nova' && npcKind === 'chief') {
    G.quests.main = 4;
    Bus.emit('toast', { text: 'СЮЖЕТ: Ключ Оріджина', cls: 'good' });
    addXp(150); save(); Bus.emit('state-changed');
    return {
      title: 'Командир Роуен',
      text: 'Чотири ключі зчепилися в одну мапу — вона веде до Оріджина, дев’ятої галактики. Там, на Арку — кораблі розміром із планету — тримають п’ятий ключ.\n\nОбережно: Імперія вже знає про тебе. Їхні флоти збираються біля Тітана.',
      actions: [{ label: 'Курс на Оріджин', act: 'close' }],
    };
  }

  // m4 — Ключ V на Арку
  if (idx === 4 && targetPlanet === 'origin_ark' && npcKind === 'beacon') {
    grantKey('k5');
    G.quests.main = 5;
    save(); Bus.emit('state-changed');
    return {
      title: 'Машинне Ядро Арка',
      text: 'Ядро прокидається від ключа, і коридори корабля-планети висвічуються вперше за тисячоліття.\n\nНа внутрішніх екранах — історія Старійшин і остання дорожня мапа: шостий ключ чекає на Вратах Терри, на Тері Новій.',
      actions: [{ label: 'До Врат Терри', act: 'close' }],
    };
  }

  // m5 — Ключ VI на Тері Новій
  if (idx === 5 && targetPlanet === 'origin_terranova' && npcKind === 'beacon') {
    grantKey('k6');
    G.quests.main = 6;
    save(); Bus.emit('state-changed');
    return {
      title: 'Врата Терри',
      text: 'Шостий ключ стає на місце, і врата малюють у просторі блакитну крапку — координати Землі.\n\nЗалишився останній крок: Ядро Нексуса на Оріджині Прайм. Там вирішиться майбутнє дев’яти галактик.',
      actions: [{ label: 'До Ядра Нексуса', act: 'close' }],
    };
  }

  // m6 — фінальний вибір
  if (idx === 6 && targetPlanet === 'origin_prime' && npcKind === 'beacon') {
    return {
      title: 'Ядро Нексуса · ОСТАТНЄ РІШЕННЯ',
      text: 'Шість ключів стають у гнізда, і мережа оживає. Галактики чекають твого слова.\n\nОбери майбутнє — Земля відкриється за будь-якого вибору.',
      actions: ENDINGS.map(e => ({ label: e.title, act: 'choose-ending', data: e.id })),
    };
  }

  // m7 — епілог на Землі
  if (idx === 7 && targetPlanet === EARTH_ID) {
    G.quests.main = 8;
    gain({ coins: 5000, crystals: 150 });
    addXp(400);
    save(); Bus.emit('state-changed');
    const e = ENDINGS.find(x => x.id === G.quests.ending) || ENDINGS[0];
    return {
      title: 'ЗЕМЛЯ · ЕПІЛОГ',
      text: `Океани. Хмаринки над Атлантикою. Мертві міста й живе небо.\n\nТвій фінал: «${e.title}» — ${e.desc}\n\nОригінальне Ядро Нексуса мовчки фіксує: ЛЕГЕНДА ПОВЕРНУЛАСЯ ДОДОМУ. Дякуємо, що грали. Вільний політ, торгівля й полювання на піратів тривають.`,
      actions: [{ label: 'Завершити Легенду', act: 'close' }],
    };
  }

  return null;
}

// Діалог начальника станції
export function chiefDialog(planetId) {
  const p = planetById(planetId);
  const stage = mainStage();
  const mainHint = stage && stage.target === planetId ? `\n\nЗараз у фокусі: «${stage.title}» — ${stage.desc}` : '';
  // v21: Беллум — командир вербує у війну банд 50×50
  if (p.galaxy === 'bellum') {
    const side = G.warSide || null;
    if (side) {
      const name = side === 'A' ? 'ЗАЛІЗНИЙ ЛЕГІОН' : 'ПІРАТИ ПУСТОТИ';
      return {
        title: p.chief,
        text: `Ти в строю ${name}, рейнджер. Вулиці — наші. Ворог падає — фронт тримаємо.${mainHint}`,
        actions: [
          { label: 'Піти зі строю', act: 'leave-war' },
          { label: 'Закрити', act: 'close' },
        ],
      };
    }
    return {
      title: p.chief,
      text: `Місто горить: ЗАЛІЗНИЙ ЛЕГІОН тисне з промзони, ПІРАТИ ПУСТОТИ тримають старе місто. Нам потрібен рейнджер. Обирай бік — або пройди повз (вулиці не пробачать нейтралітету).${mainHint}`,
      actions: [
        { label: 'СТАТИ ДО ЛЕГІОНУ', act: 'join-war', data: 'A' },
        { label: 'СТАТИ ДО ПІРАТІВ', act: 'join-war', data: 'B' },
        { label: 'Залишитись нейтральним', act: 'close' },
      ],
    };
  }
  // v21: Силленціум — Архіваріус збирає «спогади» на Ключ XIII
  if (p.galaxy === 'silentium') {
    const mem = memoryCount();
    const got = !!G.flags['mem_' + p.id];
    const actions = [{ label: 'Закрити', act: 'close' }];
    if (!got) actions.unshift({ label: 'ЗАПИТАТИ АРХІВ [E]', act: 'collect-memory', data: p.id });
    return {
      title: p.chief,
      text: got
        ? `Цей монумент вже віддав свій спогад. Зібрано: ${mem}/5. Архів мовчить — поважно.`
        : `Монумент питає: «Що ти зробив, щоб дожити до цього питання?» — і чекає. Зібрано спогадів: ${mem}/5.${mainHint}`,
      actions,
    };
  }
  return {
    title: p.chief,
    text: `Вітаю в ${p.station}, рейнджер. ${p.faction} контролює цей сектор.${mainHint}`,
    actions: [{ label: 'Закрити', act: 'close' }],
  };
}

export function sideDialog(planetId) {
  const p = planetById(planetId);
  const q = SIDE_QUESTS.find(x => x.id === p.quest);
  if (!q) return null;
  const st = sideState(q.id);
  if (!st) {
    return {
      title: q.giver,
      text: `${q.desc}\n\nВинагорода: ${q.reward.coins} монет + ${q.reward.crystals} кристалів.`,
      actions: [
        { label: 'Прийняти завдання', act: 'accept-side', data: q.id },
        { label: 'Пізніше', act: 'close' },
      ],
    };
  }
  if (st.state === 'active') {
    // v21: прог-лейбл на квест, для математики — задача Оракула
    if (q.kind === 'math') return mathDialog(q);
    if (q.kind === 'memory') {
      const mem = memoryCount();
      const done = mem >= q.need;
      return {
        title: q.giver,
        text: `«${q.title}»: спогадів зібрано ${mem}/${q.need}. Монументи: Монумент, Відлуння, Лаванда, Архів, Тиша — підійди і «запитай» [E].`,
        actions: done ? [
          { label: 'Віддати спогади Архіву', act: 'complete-memory', data: q.id },
          { label: 'Закрити', act: 'close' },
        ] : [{ label: 'Закрити', act: 'close' }],
      };
    }
    const prog = (q.kind === 'kill' || q.kind === 'breakthrough')
      ? `${q.progLabel || (q.kind === 'breakthrough' ? 'Проривів зроблено' : 'Знищено дронів')}: ${st.progress}/${q.need}`
      : `У трюмі: ${invCount(q.item)}/${q.need}`;
    return {
      title: q.giver,
      text: `«${q.title}» ще в роботі. ${prog}`,
      actions: [
        { label: 'Здати завдання', act: 'complete-side', data: q.id },
        { label: 'Закрити', act: 'close' },
      ],
    };
  }
  return { title: q.giver, text: 'Дякую, рейнджер. Сектор тебе запам’ятає.', actions: [{ label: 'Закрити', act: 'close' }] };
}

// ------------------------------------------------------------
// v21: МАТЕМАТИКА ОРАКУЛА (Логіка) — задача з трьома відповідями.
// Задача генерується детерміновано з seed планети + номера спроби:
// однакова для гравця між входами, відповідь знає лише Оракул.
// ------------------------------------------------------------
function mathTask(seedBase, n) {
  // прості генератори задач зростаючої складності
  let s = seedBase + n * 7919;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s >>> 8) / 16777216; };
  const kind = n % 3;
  let text, ans;
  if (kind === 0) {
    // сума арифметичної прогресії
    const a = 2 + Math.floor(rnd() * 9), d = 1 + Math.floor(rnd() * 6), k = 6 + Math.floor(rnd() * 5);
    const last = a + d * (k - 1);
    ans = k * (a + last) / 2;
    text = `Сума ${k} чисел ряду ${a}, ${a + d}, ${a + 2 * d}, … (кожне наступне +${d})?`;
  } else if (kind === 1) {
    // наступне просте після N
    const n0 = 20 + Math.floor(rnd() * 60);
    let c = n0;
    const isPrime = (x) => { for (let i = 2; i * i <= x; i++) if (x % i === 0) return false; return x > 1; };
    do { c++; } while (!isPrime(c));
    ans = c;
    text = `Назви найменше просте число, більше за ${n0}.`;
  } else {
    // доля: залишок
    const a = 40 + Math.floor(rnd() * 160), b = 3 + Math.floor(rnd() * 12);
    ans = a % b;
    text = `Оракул ділить ${a} кристалів на ${b} скринь порівну. Скільки лишиться поза скринями?`;
  }
  return { text, ans, n };
}

function mathDialog(q) {
  const st = sideState(q.id);
  const attempt = Math.min(st.progress || 0, q.need - 1);
  const op = planetById('logica_oracle');
  const task = mathTask(op ? op.seed : 1001, attempt);
  // три варіанти: правильний + два сусідні
  const opts = new Set([task.ans]);
  while (opts.size < 3) {
    const delta = 1 + Math.floor(Math.random() * Math.max(2, Math.round(task.ans * 0.18)));
    opts.add(task.ans + (Math.random() < 0.5 ? -delta : delta));
  }
  const arr = [...opts].sort(() => Math.random() - 0.5);
  return {
    title: q.giver,
    text: `Задача ${attempt + 1} з ${q.need}: ${task.text}`,
    actions: arr.map(v => ({ label: String(v), act: 'math-answer', data: { qid: q.id, pick: v, ok: v === task.ans } })),
  };
}

// зібрані «спогади» Силленціуму (flags.mem_<planetId>)
export function memoryCount() {
  const ids = ['silentium_monument', 'silentium_echo', 'silentium_lavanda', 'silentium_archive', 'silentium_tisha'];
  return ids.filter(id => G.flags['mem_' + id]).length;
}

export function collectMemory(planetId) {
  const ids = ['silentium_monument', 'silentium_echo', 'silentium_lavanda', 'silentium_archive', 'silentium_tisha'];
  if (!ids.includes(planetId) || G.flags['mem_' + planetId]) return null;
  G.flags['mem_' + planetId] = true;
  const q = SIDE_QUESTS.find(x => x.id === 'sq_monument');
  const st = G.quests.side['sq_monument'];
  if (q && st && st.state === 'active' && st.progress < q.need) st.progress = Math.min(q.need, st.progress + 1);
  const n = memoryCount();
  save();
  return { n, all: n >= 5 };
}

// відповідь на задачу Оракула: правильно → прогрес, всі задачі → нагорода
export function mathAnswer(qid, pick, ok) {
  const q = SIDE_QUESTS.find(x => x.id === qid);
  const st = G.quests.side[qid];
  if (!q || !st || st.state !== 'active') return null;
  if (!ok) {
    return { title: q.giver, text: 'Оракул мовчить довше, ніж зазвичай. «Спробуй ще — числа не минають упертість.»', actions: [{ label: 'Інша задача', act: 'retry-math', data: qid }, { label: 'Закрити', act: 'close' }] };
  }
  st.progress = Math.min(q.need, st.progress + 1);
  if (st.progress >= q.need) {
    st.state = 'done';
    G.player.credits += q.reward.coins;
    G.player.crystals += q.reward.crystals;
    addXp(220);
    save();
    return { title: q.giver, text: `Двері Питань відчиняються. «${q.need} правильних відповідей — мова Нексуса читає тебе без перекладача.» Нагорода: ${q.reward.coins} монет + ${q.reward.crystals} кристалів.`, actions: [{ label: 'Прийняти', act: 'close' }] };
  }
  save();
  return { title: q.giver, text: `«Влучно.» Задач розв’язано: ${st.progress}/${q.need}.`, actions: [{ label: 'Наступна задача', act: 'retry-math', data: qid }, { label: 'Закрити', act: 'close' }] };
}

// здача квесту спогадів → Ключ XIII
export function completeMemoryQuest() {
  const st = G.quests.side['sq_monument'];
  const q = SIDE_QUESTS.find(x => x.id === 'sq_monument');
  if (!st || st.state !== 'active' || !q || memoryCount() < q.need) return null;
  st.state = 'done';
  G.player.credits += q.reward.coins;
  G.player.crystals += q.reward.crystals;
  G.quests.keys['k13'] = true;
  if (!G.quests.keysFound.includes('silentium_monument')) G.quests.keysFound.push('silentium_monument');
  addXp(300);
  save();
  return { title: 'КЛЮЧ XIII · ПЕРШОДЖЕРЕЛО', text: 'Архів Тиші оживає. «Ти запитав правильно, рейнджер. Спогади цілісні. Ось ключ, якого не існувало — тринадцятий. Тепер ти знаєш, де Земля, і чому вона мовчить.»', actions: [{ label: 'Прийняти', act: 'close' }] };
}

// v21: приєднання/вихід зі сторони війни (Беллум)
export function joinWarSide(side) {
  G.warSide = side === 'B' ? 'B' : 'A';
  save();
  return G.warSide === 'A' ? 'ЗАЛІЗНИЙ ЛЕГІОН' : 'ПІРАТИ ПУСТОТИ';
}

export function leaveWarSide() {
  G.warSide = null;
  save();
}
