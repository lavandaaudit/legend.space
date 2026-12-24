// ============================================================
// LEGENDA SPACE — інтерфейс: HUD, панелі, меню, діалоги, тости
// Мапа дев'яти галактик · Кодекс сюжету · Зоряні Ключі
// ============================================================
import { PLANETS, GOODS, WEAPONS, UPGRADES, MAIN_QUEST, SIDE_QUESTS, GALAXIES, KEYS, ENDINGS, FACTIONS, EARTH_ID, TIPS, xpForLevel,
         SHIPS, NASA_QUESTS, ASTEROID_BELTS, SPACE_ZONES } from './data.js';
import { G, Bus, planetById, distBetween, fuelCost, planetPos, priceBuy, priceSell, tradeBuy, tradeSell,
         buyWeapon, equipWeapon, refillAmmo, useMedkit, upgradeShip, repairShip, refuelFromInventory,
         shipFuelMax, shipHullMax, suitMax, cargoMax, cargoUsed, invCount, rankFor, xpNext,
         mainStage, keysCount, keysScanCount, sideState, hasSave, wipeSave, newGame, loadGame,
         buyShip, selectShip, sellShip, shipById, ownedShips, cityQuestsOf, passengerActive, saveSummary } from './systems.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const IS_TOUCH = matchMedia('(pointer: coarse)').matches;

// Колбеки призначає main.js
export const UI = {
  cb: {
    newGame: () => {}, continueGame: () => {}, travel: () => {}, emergencyJump: () => {},
    resume: () => {}, land: () => {}, exitSurface: () => {},
  },
  audio: null,
  currentTab: 'map',
  mapGalaxy: 'vesper',
  mapMode: 'gal',     // v14: gal — сектор поточної галактики, uni — весь всесвіт
};

// ---------------- Завантаження ----------------
let tipTimer = null;
export function showLoading() {
  $('loading').classList.remove('hidden');
  const tip = TIPS[Math.floor(Math.random() * TIPS.length)];
  $('load-tip').textContent = tip;
}
export function setLoading(p, status) {
  $('load-fill').style.width = Math.round(p * 100) + '%';
  $('load-pct').textContent = Math.round(p * 100) + '%';
  if (status) $('load-status').textContent = status;
}
export function hideLoading() {
  $('loading').classList.add('hidden');
  if (tipTimer) clearInterval(tipTimer);
}

// ---------------- Меню ----------------
// v14: панель інфи під кнопками — запис рейнджера, всесвіт, керування,
// порада. Дрібний шрифт, сітка 2 колонки (на телефоні — 1).
function menuInfoHtml() {
  const sum = saveSummary();
  const tip = TIPS[Math.floor(Math.random() * TIPS.length)];
  const rec = sum
    ? `<em>Рівень ${sum.level} · ${rankFor()}</em><br/>` +
      `монети ${sum.credits} · кристали ${sum.crystals} · ключі ${sum.keys}/${KEYS.length}<br/>` +
      `світів ${sum.visited}/${PLANETS.length - 1} · стрибків ${sum.jumps} · видобуто ${sum.mined} кристалів<br/>` +
      `Остання точка: <em>${esc(sum.planet)}${sum.galaxy ? ' · ' + esc(sum.galaxy) : ''}</em>`
    : 'Запису ще нема — натисніть «НОВА ГРА». LEGEND-01 стоїть на Новій Прайм і чекає пілота.';
  return `
    <div class="mi-cell"><b>ЗАПИС РЕЙНДЖЕРА</b>${rec}</div>
    <div class="mi-cell"><b>ВСЕСВІТ ЛЕГЕНДИ · 2479</b>
      13 галактик · 74 світи · 7 Зоряних Ключів<br/>
      Сюжет «Загублена Земля» · 3 фінали<br/>
      Станції · торгівля · шип'ярд · пірати · шторми · війна банд<br/>
      Музика: LAVANDA SPACE MUSIC (кнопка «АЛЬБОМ»)</div>
    <div class="mi-cell mi-wide"><b>КЕРУВАННЯ · КОМП'ЮТЕР</b>
      W — тяга · S — гальмо · МИШКА — курс · SHIFT — форсаж · ПРОБІЛ — вогонь · E — дія · R — автопілот · V — кабіна/зовні · M — мапа · I — інвентар · Q — завдання · T — торгівля · U — корабель · Y — шип'ярд · K — кодекс · ESC — меню</div>
    <div class="mi-cell mi-wide"><b>КЕРУВАННЯ · ТЕЛЕФОН</b>
      Джойстик зліва — курс · ТЯГА — рух · ВОГОНЬ — бій · ДІЯ — посадка/видобуток/розмова · АВТОПІЛОТ — мандри під музику · ПАНЕЛЬ — мапа і розділи · вся інфа — у фреймі зверху зліва</div>
    <div class="mi-cell mi-wide"><b>ПОРАДА ПІЛОТА</b>${esc(tip)}</div>`;
}

export function showMenu(paused = false) {
  $('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');
  $('panel').classList.add('hidden');
  $('dialog').classList.add('hidden');
  hidePlanetInfo();   // v17: досьє планети не висить над меню
  $('touch-ui').classList.add('hidden');
  $('btn-resume').classList.toggle('hidden', !paused);
  $('btn-continue').disabled = !hasSave();
  const mi = $('menu-info');
  if (mi) mi.innerHTML = menuInfoHtml();
  $('menu-foot').textContent = hasSave()
    ? 'ЗНАЙДЕНО ЗАПИС РЕЙНДЖЕРА — ПРОДОВЖИТИ [C]'
    : `${GALAXIES.length} ГАЛАКТИК · ${PLANETS.length - 1} СВІТІВ · ${KEYS.length} ЗОРЯНИХ КЛЮЧІВ · ЗАГУБЛЕНА ЗЕМЛЯ`;
}
export function hideMenu() { $('menu').classList.add('hidden'); }

// ---------------- Модалки ----------------
export function showModal(title, html) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = html;
  $('modal').classList.remove('hidden');
}
export function hideModal() { $('modal').classList.add('hidden'); }

export function showSettings() {
  const vol = G.settings.vol ?? 0.7;
  showModal('НАЛАШТУВАННЯ', `
    <h3>МУЗИКА (єдиний звук LEGEND.SPACE)</h3>
    <div class="vol-row">
      <span>Гучність</span>
      <input type="range" id="set-vol" min="0" max="100" value="${Math.round(vol * 100)}" />
      <b id="set-vol-val">${Math.round(vol * 100)}%</b>
    </div>
    <h3>КЕРУВАННЯ</h3>
    <p>Дивіться розділ «ДОВІДКА». Мишка веде курс корабля — як рух голови у всесвіті SPACE-STUDIES.</p>
    <h3>СКИНУТИ ПРОГРЕС</h3>
    <button class="btn btn-danger" id="set-wipe">ВИДАЛИТИ ЗАПИС ГРИ</button>
  `);
  $('set-vol').addEventListener('input', (e) => {
    const v = e.target.value / 100;
    G.settings.vol = v;
    $('set-vol-val').textContent = e.target.value + '%';
    if (UI.audio) UI.audio.setMusicVolume(v);
  });
  $('set-wipe').addEventListener('click', () => {
    wipeSave();
    $('btn-continue').disabled = true;
    hideModal();
  });
}

export function showHelp() {
  showModal('ДОВІДКА · КЕРУВАННЯ', `
    <h3>КОСМОС (комп'ютер)</h3>
    <table>
      <tr><td>МИШКА</td><td>курс корабля (рух голови)</td></tr>
      <tr><td>W / S</td><td>тяга вперед / гальмо</td></tr>
      <tr><td>SHIFT</td><td>форсаж (витрачає паливо)</td></tr>
      <tr><td>E</td><td>дія: видобуток астероїдів, посадка на планету</td></tr>
      <tr><td>M / T / I / Q / U / P / K</td><td>мапа / торгівля / інвентар / завдання / корабель / профіль / кодекс</td></tr>
      <tr><td>ESC</td><td>меню</td></tr>
    </table>
    <h3>КОСМОС (телефон)</h3>
    <p>Джойстик зліва веде курс, кнопка ТЯГА — рух, ФОРСАЖ — прискорення, ДІЯ — посадка/видобуток.</p>
    <h3>ЗЕМЛІ (ізометрія)</h3>
    <table>
      <tr><td>WASD / стрілки</td><td>рух</td></tr>
      <tr><td>ПРОБІЛ / F</td><td>вогонь у зброю</td></tr>
      <tr><td>E</td><td>дія: розмова, термінал, маяк/врата, зліт</td></tr>
      <tr><td>X</td><td>медпакет</td></tr>
      <tr><td>ESC</td><td>закрити панель</td></tr>
    </table>
    <h3>СЮЖЕТ</h3>
    <p>Тринадцять галактик, 74 світи, сім Зоряних Ключів і загублена Земля.
       Поселення на планетах — процедурні: теранські квартали, шахти, храми,
       крижані станції, піратські гнізда. Торгуйте, виконуйте завдання, збирайте ключі.</p>
    <h3>МІСТА</h3>
    <p>Міста великі й різні: дороги з авто, натовп, шип'ярд (купівля кораблів націй), крамниця запчастин, турелі оборони, пасажири-таксі, агентка НАСА. Говоріть з усима — у кожного своя історія і мініквест.</p>
    <h3>КОСМОС</h3>
    <p>Політ повільний і кінематографічний. Автопілот триває довго — вмикайте музику. На маршруті бувають піратські засідки, астероїдні потоки, кислотні шторми і чорні діри. Орбітальні станції: стикування [E] — торгівля, заправка, ремонт, шип'ярд. ПРОБІЛ/F у космосі — вогонь по піратах.</p>
    <h3>МУЗИКА</h3>
    <p>У грі є тільки музика — альбом LAVANDA SPACE MUSIC з YouTube. Кнопка АЛЬБОМ знизу праворуч вмикає/вимикає відтворення. Звукових ефектів у LEGEND.SPACE немає.</p>
  `);
}

// ---------------- Тости ----------------
// Максимум 2 одночасно і коротко: екран не «заповнений підказками»
export function toast(text, ms = 2600, cls = '') {
  const box = document.createElement('div');
  box.className = 'toast ' + cls;
  box.textContent = text;
  const host = $('toasts');
  while (host.children.length >= 2) host.firstChild.remove();
  host.appendChild(box);
  requestAnimationFrame(() => box.classList.add('show'));
  setTimeout(() => { box.classList.remove('show'); setTimeout(() => box.remove(), 350); }, ms);
}

// ---------------- HUD ----------------
export function hudUpdate() {
  const inSpace = G.loc.mode === 'space';
  const onSurface = G.loc.mode === 'surface';
  const p = planetById(G.loc.planet);
  const gal = p && p.galaxy ? GALAXIES.find(g => g.id === p.galaxy) : null;
  $('hud-loc').textContent = inSpace
    ? `КОСМОС · ${gal ? gal.name + ' · ' : ''}${p ? p.name : 'ВСЕСВІТ'}`
    : onSurface ? `${gal ? gal.name + ' · ' : ''}${p ? p.name : ''} · ${p ? p.station : ''}` : 'ВСЕСВІТ ЛЕГЕНДИ';
  $('bar-hull').style.width = Math.max(0, (G.ship.hp / shipHullMax()) * 100) + '%';
  $('bar-fuel').style.width = Math.max(0, (G.ship.fuel / shipFuelMax()) * 100) + '%';
  $('bar-suit-label').textContent = onSurface ? 'КОСТЮМ' : 'ЩИТ';
  const hpFill = $('bar-hp');
  hpFill.style.width = Math.max(0, (G.player.hp / G.player.hpMax) * 100) + '%';
  hpFill.classList.toggle('low', G.player.hp < G.player.hpMax * 0.3);
  $('hud-coins').textContent = Math.floor(G.player.credits);
  $('hud-crystals').textContent = Math.floor(G.player.crystals);
  const pas = passengerActive();
  $('hud-mode').textContent = (inSpace ? `МАНДРІВНИК · КОСМОС · КЛЮЧІ ${keysCount()}/${KEYS.length}` : onSurface ? 'МАНДРІВНИК · ПОВЕРХНЯ' : 'ЛЕГЕНДА')
    + (pas ? ` · ТАКСІ: ${pas.name} → ${planetById(pas.target)?.name ?? '???'}` : '');
  const keysHint = $('hud-keys');
  if (keysHint) keysHint.textContent = inSpace
    ? 'W — тяга · МИШКА — курс · SHIFT — форсаж · E — дія · R — автопілот (вибір планети) · P — телефон · M — мапа · ESC — меню'
    : 'WASD — рух · ПРОБІЛ — вогонь · G — меч · E — дія · L — ліхтарик · P — телефон · M — мапа · ESC — меню';

  const st = mainStage();
  const q = $('hud-quest');
  if (st && st.id !== 'm8' && G.loc.mode !== 'menu') {
    q.classList.remove('hidden');
    const extra = st.id === 'm2' ? ` — ${keysScanCount()}/${st.need}` : '';
    // v19: ПІДКАЗКА ДЕ ЦІЛЬ — планета/галактика прямо в чипі завдання
    let targetInfo = '';
    const tps = st.target ? [st.target]
      : st.id === 'm2' ? ['celestia_elysium', 'obscura_vanta', 'celestia_seraph'].filter(pl => !G.quests.keysFound.includes(pl))
      : [];
    if (tps.length) {
      const parts = tps.map(tp => {
        const pl = planetById(tp);
        const g2 = pl && pl.galaxy ? GALAXIES.find(g2 => g2.id === pl.galaxy) : null;
        return pl ? `${pl.name} (${g2 ? g2.name : '?'})${pl.beacon ? ' · ' + pl.beacon : ''}` : '';
      }).filter(Boolean);
      if (parts.length) targetInfo = `<div class="q-target">ЦІЛЬ: ${esc(parts.join(' · '))}</div>`;
    }
    q.innerHTML = `<div class="qtitle">${esc(st.chapter)} · ${esc(st.title)}${extra}</div>${esc(st.verb)}${targetInfo}`;
  } else q.classList.add('hidden');
}

let _lastSpeed = -1;
export function hudSpeed(v) {
  // v28: текст швидкості оновлюється з кожним кадром — DOM-запис лишаємо
  // тільки коли значення реально змінилося
  const s = Math.round(v);
  if (s === _lastSpeed) return;
  _lastSpeed = s;
  $('hud-speed').textContent = 'ШВИДКІСТЬ ' + String(s).padStart(3, '0');
}

let _lastPrompt = null;
export function prompt(text) {
  // v28 ПЕРФОРМАНС: prompt() викликався ЩОКАДРУ з новим рядком (автопілот,
  // посадка, місто) → парсинг innerHTML 60-120 разів/с. Тепер пишемо в DOM
  // лише коли текст реально змінився; prompt(null) не кліпає клас щокадру.
  const el = $('hud-prompt');
  if (!text) {
    if (_lastPrompt !== null) { _lastPrompt = null; el.classList.add('hidden'); }
    return;
  }
  if (_lastPrompt === text) return;
  _lastPrompt = text;
  el.classList.remove('hidden');
  el.innerHTML = text;
}

// ---------------- v17: КОМП — досьє планети ----------------
// Клік/тап по планеті в космосі відкриває компактне вікно: назва,
// короткий опис, відстань і службова інфа. Хрестик / тап по порожнечі /
// ESC — закривають.
const TYPE_LABELS = {
  terran: 'ТЕРРАНСЬКИЙ СВІТ', desert: 'ПУСТЕЛЬНИЙ СВІТ', ocean: 'ОКЕАНІЧНИЙ СВІТ',
  jungle: 'СВІТ ДЖУНГЛІВ', ice: 'КРИЖАНИЙ СВІТ', volcanic: 'ВУЛКАНІЧНИЙ СВІТ',
  toxic: 'ТОКСИЧНИЙ СВІТ', gas: 'ГАЗОВИЙ ГІГАНТ', rocky: 'СКЕЛИСТИЙ СВІТ',
  crystal: 'КРИСТАЛІЧНИЙ СВІТ', ancient: 'ДАВНІ РУЇНИ', artificial: 'ШТУЧНИЙ СВІТ',
  anomaly: 'АНОМАЛІЯ', trade: 'ТОРГОВИЙ ВУЗОЛ', military: 'ВІЙСЬКОВА БАЗА',
  // v28: біоми розширення v21 не мали підписів — досьє планети писало
  // «СВІТ ЛЕГЕНДИ» для Верховини/Хатини (Карпатія) і Прайма/Матриці (Логіка)
  alpine: 'АЛЬПІЙСЬКИЙ СВІТ', algorithm: 'СВІТ АЛГОРИТМІВ',
};

export function planetInfoOpen() {
  const el = $('planet-info');
  return !!el && !el.classList.contains('hidden');
}

export function hidePlanetInfo() {
  const el = $('planet-info');
  if (el) el.classList.add('hidden');
}

export function showPlanetInfo(data) {
  const p = planetById(data && data.id);
  if (!p) return;
  const gal = GALAXIES.find(g => g.id === p.galaxy);
  const tLabel = TYPE_LABELS[p.type] || 'СВІТ ЛЕГЕНДИ';
  const visited = Array.isArray(G.loc.visited) && G.loc.visited.includes(p.id);
  let desc = p.desc || '';
  if (p.hidden && !G.quests.earthUnlocked) {
    desc = 'Сигнал заглох — координати приховані. Завершіть шлях Зоряних Ключів, щоб розбудити цей світ.';
  }
  $('pi-name').textContent = p.name;
  $('pi-tag').textContent = p.id === EARTH_ID ? '' : (p.main ? 'ГОЛОВНИЙ СВІТ' : '');
  $('pi-sub').textContent = `${gal ? gal.name.toUpperCase() : 'ЗА ГАЛАКТИЧНИМ КОРДОНОМ'} · ${tLabel}`;
  $('pi-desc').textContent = desc;
  const dist = data.dist != null ? Math.max(0, Math.round(data.dist)) : null;
  const rows = [];
  if (dist != null) rows.push(`<b>ВІДСТАНЬ</b> ~${dist}`);
  if (dist != null && p.id !== G.loc.planet) rows.push(`<b>СТРИБОК</b> ~${fuelCost(G.loc.planet, p.id)} палива`);
  if (p.station) rows.push(`<b>СТАНЦІЯ</b> ${esc(p.station)}`);
  if (p.chief) rows.push(`<b>КЕРІВНИК</b> ${esc(p.chief)}`);
  if (p.beacon) rows.push(`<b>МАЯК</b> ${esc(p.beacon)}`);
  if (visited) rows.push('<b>СТАТУС</b> ви тут уже були');
  $('pi-meta').innerHTML = rows.join('<br/>');
  $('planet-info').classList.remove('hidden');
}

// ---------------- Панелі ----------------
export function openPanel(tab) {
  UI.currentTab = tab || UI.currentTab;
  // мапа завжди відкривається на ПОТОЧНІЙ галактиці («де я?»)
  const cur = planetById(G.loc.planet);
  if (cur && cur.galaxy) UI.mapGalaxy = cur.galaxy;
  $('panel').classList.remove('hidden');
  document.querySelectorAll('.ptab').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.currentTab));
  renderPanel();
}
export function closePanel() { $('panel').classList.add('hidden'); }
export function panelOpen() { return !$('panel').classList.contains('hidden'); }
export function dialogOpen() { return !$('dialog').classList.contains('hidden'); }

function renderPanel() {
  const body = $('panel-body');
  const tab = UI.currentTab;
  if (tab === 'map') body.innerHTML = tplMap();
  else if (tab === 'trade') body.innerHTML = tplTrade();
  else if (tab === 'arsenal') body.innerHTML = tplArsenal();
  else if (tab === 'inv') body.innerHTML = tplInv();
  else if (tab === 'quests') body.innerHTML = tplQuests();
  else if (tab === 'ship') body.innerHTML = tplShip();
  else if (tab === 'ships') body.innerHTML = tplShips();
  else if (tab === 'profile') body.innerHTML = tplProfile();
  else if (tab === 'codex') body.innerHTML = tplCodex();
  else if (tab === 'phone') body.innerHTML = tplPhone();
  bindPanel(body);
  if (tab === 'map' && $('map-chart')) drawMapChart($('map-chart'));
}

// ---------- ВІЗУАЛЬНА КАРТА: всесвіт / сектор / місто ----------
// Відповідає на питання «ДЕ Я?» — режим ВСЕСВІТ показує усі 9 галактик
// з позначками й розміщенням планет; режим СЕКТОР — планети поточної
// галактики з міткою LEGEND-01; на поверхні — план міста з вулицями,
// будівлями, інституціями і точкою рейнджера.
function drawMapChart(cv) {
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const iw = window.__isoWorld;
  if (G.loc.mode === 'surface' && iw && iw.tiles) drawCityChart(ctx, W, H, iw);
  else if (UI.mapMode === 'uni') drawUniverseChart(ctx, W, H);
  else drawSpaceChart(ctx, W, H);
}

// ================= РЕЖИМ «ВСЕСВІТ» (v14) =================
// Дев'ять галактик одразу: кольорові хмари-зони, позначки галактик
// (назва · глава · скільки світів відвідано), точки всіх планет,
// поточна позиція LEGEND-01 і приховане призначення.
function drawUniverseChart(ctx, W, H) {
  ctx.fillStyle = 'rgba(4,10,24,0.9)';
  ctx.fillRect(0, 0, W, H);
  // далекі зорі
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 130; i++) ctx.fillRect(Math.random() * W, Math.random() * H, 1.3, 1.3);

  // проєкція світу (x,z) → полотно: межі за центрами зон ± їх радіуси
  // v21: ось Y додано у проєкцію (×0.6) — галактики «вгору/вниз» видно на мапі
  let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (const z of SPACE_ZONES) {
    const pz = z.center[2] - z.center[1] * 0.6;
    minx = Math.min(minx, z.center[0] - z.radius); maxx = Math.max(maxx, z.center[0] + z.radius);
    minz = Math.min(minz, pz - z.radius); maxz = Math.max(maxz, pz + z.radius);
  }
  const pad = 34;
  const sc = Math.min((W - pad * 2) / (maxx - minx), (H - pad * 2) / (maxz - minz));
  const mx = (x) => W / 2 + (x - (minx + maxx) / 2) * sc;
  const mz = (z, y) => H / 2 + ((z - (y || 0) * 0.6) - (minz + maxz) / 2) * sc;

  // тонкі сполучні лінії між сусідніми галактиками (каркас Нексуса)
  ctx.strokeStyle = 'rgba(124,224,255,0.10)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  for (let i = 0; i < SPACE_ZONES.length - 1; i++) {
    const a = SPACE_ZONES[i].center, b = SPACE_ZONES[i + 1].center;
    ctx.beginPath(); ctx.moveTo(mx(a[0]), mz(a[2], a[1])); ctx.lineTo(mx(b[0]), mz(b[2], b[1])); ctx.stroke();
  }
  ctx.setLineDash([]);

  // галактики: кольорова хмара + точка кожної планети + підпис
  for (const gal of GALAXIES) {
    const z = SPACE_ZONES[gal.zone];
    const gx = mx(z.center[0]), gy = mz(z.center[2], z.center[1]);
    const gr = Math.max(26, z.radius * sc * 0.62);
    const pal = gal.palette;
    const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    g.addColorStop(0, pal.nebA + '66');
    g.addColorStop(0.55, pal.nebB + '2e');
    g.addColorStop(1, 'rgba(4,10,24,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill();

    // точка кожної планети галактики (розміщення реальних позицій)
    const worlds = PLANETS.filter(p => p.galaxy === gal.id && p.pos);
    for (const p of worlds) {
      const px = mx(p.pos.x), py = mz(p.pos.z, p.pos.y);
      const vis = G.loc.visited.includes(p.id);
      const cur = G.loc.planet === p.id;
      const pr = p.main ? 3.6 : 2.2;
      ctx.beginPath();
      if (vis || cur) {
        ctx.fillStyle = cur ? '#7ce0ff' : pal.light;
        ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = vis ? pal.light : 'rgba(150,170,200,0.8)';
        ctx.lineWidth = 1.1;
        ctx.arc(px, py, pr * 0.9, 0, Math.PI * 2); ctx.stroke();
      }
      // v19: врата — золотий ромб і на карті всесвіту (сюжет видний одразу)
      if (p.beacon) {
        ctx.save();
        ctx.translate(px + pr + 4, py - pr - 2);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#ffd76e';
        ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
        ctx.restore();
      }
      if (questTargetIds().includes(p.id)) {
        ctx.strokeStyle = 'rgba(255,215,110,0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(px, py, pr + 6, 0, Math.PI * 2); ctx.stroke();
      }
      if (cur) {
        ctx.strokeStyle = 'rgba(124,224,255,0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(px, py, pr + 4 + Math.sin(performance.now() / 380) * 1.4, 0, Math.PI * 2); ctx.stroke();
      }
    }
    const visN = worlds.filter(p => G.loc.visited.includes(p.id)).length;
    const isCurGal = PLANETS.find(p => p.id === G.loc.planet)?.galaxy === gal.id;
    // підпис галактики — парні над хмарою, непарні під нею, щоб сусідні
    // галактики не перекривали підписи один одного
    const above = gal.zone % 2 === 0;
    const ly0 = above ? gy - gr - 13 : gy + gr + 12;
    const ly1 = above ? gy - gr - 2 : gy + gr + 23;
    ctx.textAlign = 'center';
    ctx.fillStyle = isCurGal ? '#9fe8ff' : 'rgba(214,230,247,0.82)';
    ctx.font = `${isCurGal ? '800' : '600'} 11px "Segoe UI", sans-serif`;
    ctx.fillText(gal.name, gx, ly0);
    ctx.fillStyle = isCurGal ? 'rgba(124,224,255,0.85)' : 'rgba(150,170,200,0.7)';
    ctx.font = '9px "Segoe UI", sans-serif';
    ctx.fillText(`ГЛАВА ${gal.chapter} · ${visN}/${worlds.length} СВІТІВ${isCurGal ? ' · ВИ ТУТ' : ''}`, gx, ly1);
    if (isCurGal) {
      ctx.strokeStyle = 'rgba(124,224,255,0.55)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // приховане призначення — під площиною галактик
  if (G.quests.earthUnlocked) {
    const ey = H - 18;
    ctx.strokeStyle = 'rgba(124,224,255,0.8)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.arc(W / 2, ey, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#bfefff';
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ЗЕМЛЯ · ПРИХОВАНИЙ ШЛЯХ ВІДКРИТО', W / 2 + 8, ey + 3);
  } else {
    ctx.fillStyle = 'rgba(150,170,200,0.55)';
    ctx.font = '9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ПРИХОВАНЕ ПРИЗНАЧЕННЯ — КООРДИНАТИ ШИФРУЮТЬСЯ', W / 2, H - 8);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(214,230,247,0.6)';
  ctx.font = '10px "Segoe UI", sans-serif';
  ctx.fillText(`ВСЕСВІТ ЛЕГЕНДИ · ${GALAXIES.length} ГАЛАКТИК · ПРОЄКЦІЯ ПЛОЩИНИ X–Z`, 12, 18);
}

// v19: сюжєтні цілі поточної глави (врата, які треба сканувати)
function questTargetIds() {
  const st = mainStage();
  if (!st) return [];
  if (st.target) return [st.target];
  if (st.id === 'm2') return ['celestia_elysium', 'obscura_vanta', 'celestia_seraph'].filter(pl => !G.quests.keysFound.includes(pl));
  return [];
}

function drawSpaceChart(ctx, W, H) {
  const gal = GALAXIES.find(g => g.id === UI.mapGalaxy) || GALAXIES[0];
  const pts = PLANETS.filter(p => p.galaxy === gal.id && p.pos && !p.hidden);
  // v19: список сюжетних цілей (поточна глава: врата, що лишилися)
  UI._questTargets = questTargetIds();
  ctx.fillStyle = 'rgba(4,10,24,0.9)';
  ctx.fillRect(0, 0, W, H);
  // далекі зорі
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i < 90; i++) ctx.fillRect(Math.random() * W, Math.random() * H, 1.4, 1.4);
  if (!pts.length) {
    ctx.fillStyle = 'rgba(214,230,247,0.55)';
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ЦЯ ГАЛАКТИКА ЩЕ НЕ СКАНОВАНА — ДОЛЕТЬТЕ Й ПОВЕРНІТЬСЯ', W / 2, H / 2);
    return;
  }
  // межі охоплюють і планети, і кристалічні поля галактики
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  const zc = SPACE_ZONES[gal.zone].center;
  for (const p of pts) {
    minx = Math.min(minx, p.pos.x); maxx = Math.max(maxx, p.pos.x);
    miny = Math.min(miny, p.pos.z); maxy = Math.max(maxy, p.pos.z);
  }
  for (const belt of ASTEROID_BELTS.filter(b => b.galaxy === gal.id)) {
    minx = Math.min(minx, zc[0] - belt.orbit - 170); maxx = Math.max(maxx, zc[0] + belt.orbit + 170);
    miny = Math.min(miny, zc[2] - belt.orbit - 170); maxy = Math.max(maxy, zc[2] + belt.orbit + 170);
  }
  const pad = 52;
  const sc = Math.min((W - pad * 2) / Math.max(1, maxx - minx), (H - pad * 2) / Math.max(1, maxy - miny));
  const mx = (x) => W / 2 + (x - (minx + maxx) / 2) * sc;
  const my = (z) => H / 2 + (z - (miny + maxy) / 2) * sc;
  // туманна підкладка галактики
  const g = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, Math.min(W, H) * 0.52);
  g.addColorStop(0, gal.palette.nebA + '55');
  g.addColorStop(1, 'rgba(4,10,24,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // кристалічні поля (астероїдні пояси) — пунктирні дуги з підписом
  for (const belt of ASTEROID_BELTS.filter(b => b.galaxy === gal.id)) {
    const cx0 = mx(zc[0]), cy0 = my(zc[2]);
    const r0 = Math.max(8, belt.orbit * sc);
    ctx.strokeStyle = gal.palette.nebB + '88';
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 10;
    ctx.globalAlpha = 0.30;
    ctx.beginPath();
    ctx.arc(cx0, cy0, r0, belt.angleA, belt.angleB);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    const midA = (belt.angleA + belt.angleB) / 2;
    const lx = cx0 + Math.cos(midA) * r0, ly = cy0 + Math.sin(midA) * r0;
    ctx.fillStyle = 'rgba(214,230,247,0.62)';
    ctx.font = '9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✦ ' + (belt.label || 'КРИСТАЛИ'), lx, ly + 3);
  }
  const sp = window.LEGENDA && window.LEGENDA.space;
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  // планети — з позначками й підписами (v14: назви у всіх світів)
  for (const p of pts) {
    const x = mx(p.pos.x), y = my(p.pos.z);
    const pr = Math.max(4, Math.min(14, (p.r || 20) * 0.16));
    const vis = G.loc.visited.includes(p.id);
    const here = G.loc.planet === p.id;
    const col = here ? '#7ce0ff' : vis ? gal.palette.light : 'rgba(150,170,200,0.75)';
    // небезпека (4-5) — пунктирне червоне кільце
    if ((p.danger || 0) >= 4 && !here) {
      ctx.strokeStyle = 'rgba(255,110,90,0.75)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, y, pr + 7, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.arc(x, y, pr, 0, Math.PI * 2);
    if (vis || here) { ctx.fillStyle = col; ctx.fill(); }
    else { ctx.fillStyle = 'rgba(10,18,34,0.85)'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.stroke(); }
    if (here) {
      ctx.strokeStyle = 'rgba(124,224,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, pr + 5 + Math.sin(performance.now() / 400) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // маяк — ромбик (v19: врата/маяки видно ЗАВЖДИ, не тільки після візиту)
    if (p.beacon) {
      ctx.save();
      ctx.translate(x + pr + 7, y - pr - 2);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffd76e';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,215,110,0.85)';
      ctx.font = '8.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('ВРАТА', x + pr + 13, y - pr + 1);
    }
    // v19: СЮЖЕТНА ЦІЛЬ — пульсуюче золоте кільце (де шукати врата)
    const isQuestTarget = questTargetIds().includes(p.id);
    if (isQuestTarget) {
      const pulse = 0.5 + Math.sin(performance.now() / 320) * 0.4;
      ctx.strokeStyle = `rgba(255,215,110,${0.5 + pulse * 0.45})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(x, y, pr + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(255,215,110,${0.85 + pulse * 0.15})`;
      ctx.font = '700 9.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('СЮЖЕТНА ЦІЛЬ — ВРАТА', x, y - pr - 20);
    }
    // підпис: назва + станція
    ctx.textAlign = 'center';
    ctx.fillStyle = here ? '#9fe8ff' : vis ? 'rgba(230,240,255,0.9)' : 'rgba(150,170,200,0.72)';
    ctx.font = `${p.main || here ? '700' : '500'} 10px "Segoe UI", sans-serif`;
    ctx.fillText(p.name.toUpperCase(), x, y - pr - 8);
    if (vis) {
      ctx.fillStyle = 'rgba(150,170,200,0.62)';
      ctx.font = '8.5px "Segoe UI", sans-serif';
      ctx.fillText(`${p.station} · ${'●'.repeat(p.danger)}${'○'.repeat(5 - p.danger)}`, x, y + pr + 12);
    }
  }
  // корабель LEGEND-01
  if (sp && sp.shipPos && G.loc.mode === 'space') {
    const x = clampN(mx(sp.shipPos.x), 14, W - 14);
    const y = clampN(my(sp.shipPos.z), 14, H - 14);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-(sp.yaw || 0));
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LEGEND-01', x, y + 20);
  }
  const visCount = pts.filter(p => G.loc.visited.includes(p.id)).length;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(214,230,247,0.6)';
  ctx.font = '10px "Segoe UI", sans-serif';
  ctx.fillText(gal.name.toUpperCase() + ' · ГЛАВА ' + gal.chapter + ' · СВІТІВ ' + pts.length + ' · ВІДВІДАНО ' + visCount, 14, 20);
}

function drawCityChart(ctx, W, H, iw) {
  const tiles = iw.tiles;
  const M = Math.sqrt(tiles.length);
  ctx.fillStyle = 'rgba(4,10,24,0.9)';
  ctx.fillRect(0, 0, W, H);
  const s = Math.min(W / M, H / M);
  const ox = (W - M * s) / 2, oy = (H - M * s) / 2;
  // тайли: вулиці / тротуари / ґрунт / гори
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const t = tiles[y * M + x];
    let c = null;
    if (t === 1) c = '#0d1526';
    else if (t === 3) c = '#46566b';
    else if (t === 4) c = '#2e4058';
    else if (t === 2) c = '#57233a';
    else c = (x + y) % 2 ? '#17233c' : '#182540';
    ctx.fillStyle = c;
    ctx.fillRect(ox + x * s, oy + y * s, s + 0.4, s + 0.4);
  }
  // будівлі кварталів
  for (const h of iw.houses || []) {
    ctx.fillStyle = 'rgba(200,216,236,0.82)';
    ctx.fillRect(ox + h.x * s, oy + h.y * s, (h.fw || 1) * s, (h.fh || 1) * s);
  }
  // спецбудівлі й інституції — кольором
  for (const b of iw.buildings || []) {
    const fw = b.kind === 'institution' ? 2 : 1;
    ctx.fillStyle = b.kind === 'pad' ? '#3fd6ee' : b.kind === 'beacon' ? '#ffd76e'
      : b.kind === 'institution' ? (b.accent || '#c99aff') : b.kind === 'poi' ? '#7ce0ff' : '#8ef2a8';
    ctx.fillRect(ox + b.x * s - 1, oy + b.y * s - 1, fw * s + 2, fw * s + 2);
  }
  // v19: позначки визначних місць (POI) — кружечки
  for (const poi of iw.pois || []) {
    ctx.strokeStyle = 'rgba(124,224,255,0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(ox + poi.x * s, oy + poi.y * s, 3.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  // рейнджер
  const px = ox + iw.player.x * s, py = oy + iw.player.y * s;
  ctx.strokeStyle = 'rgba(124,224,255,0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px, py, 5 + Math.sin(performance.now() / 350) * 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px, py, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // v19: маршрут з телефона — пунктирна лінія від рейнджера до цілі
  if (G.phoneNav && G.phoneNav.planet === G.loc.planet) {
    const nx = ox + G.phoneNav.x * s, ny = oy + G.phoneNav.y * s;
    ctx.strokeStyle = 'rgba(124,224,255,0.9)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#7ce0ff';
    ctx.beginPath();
    ctx.arc(nx, ny, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(G.phoneNav.name, nx + 7, ny + 3);
  }
  ctx.fillStyle = 'rgba(214,230,247,0.75)';
  ctx.font = '10px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ПЛАН МІСТА · ВИ — БІЛИЙ МАРКЕР · КОЛО — ВИЗНАЧНІ МІСЦЯ', 14, 20);
}

// ---------- МАПА (галактики чіпами) ----------
function tplMap() {
  const curGal = UI.mapGalaxy;
  const gal = GALAXIES.find(g => g.id === curGal);
  const chips = GALAXIES.map(g => {
    const visitedN = PLANETS.filter(p => p.galaxy === g.id && G.loc.visited.includes(p.id)).length;
    const totalN = PLANETS.filter(p => p.galaxy === g.id).length;
    return `<button class="gal-chip ${g.id === curGal ? 'on' : ''}" data-gal="${g.id}"
      style="--gc:${g.palette.nebA}">${esc(g.name)}<span class="gal-chip-n">${visitedN}/${totalN}</span></button>`;
  }).join('');

  const worlds = PLANETS.filter(p => p.galaxy === curGal && !p.hidden);
  let cards = `<div class="map-gal-head" style="--gc:${gal.palette.nebA}">
    <div class="mgh-name">${esc(gal.name)}</div>
    <div class="mgh-tag">ГЛАВА ${esc(gal.chapter)} · ${esc(gal.tag)}</div>
  </div>`;
  for (const p of worlds) {
    const dist = G.loc.planet !== p.id ? distBetween(G.loc.planet, p.id) : 0;
    const cost = fuelCost(G.loc.planet, p.id);
    const noFuel = G.ship.fuel < cost;
    const here = G.loc.planet === p.id;
    const visited = G.loc.visited.includes(p.id);
    const dangerDots = '●'.repeat(p.danger) + '○'.repeat(5 - p.danger);
    const mainTag = p.main ? '<span class="mc-main">СТОЛИЦЯ</span>' : '';
    cards += `<div class="map-card ${here ? 'here' : ''}">
      ${here ? '<span class="mc-here-tag">ВИ ТУТ</span>' : ''}
      <div class="mc-name">${esc(p.name)} ${mainTag}</div>
      <div class="mc-faction" style="color:${factionColor(p.faction)}">${esc(p.faction)}</div>
      <div class="mc-info">
        ${p.station} · небезпека ${dangerDots}<br/>
        ${visited ? 'відвідано' : 'невідомий сектор'} · ${Math.round(dist)} а.о.<br/>
        ${visited ? esc(p.desc) : '<i>дані поверхні шифруються до сканування</i>'}
      </div>
      ${p.beacon ? `<div class="mc-beacon">◱ ${esc(p.beacon)}${visited ? '' : ' · координати відомі з сюжету'}</div>` : ''}
      ${here
        ? `<button class="btn mc-travel" disabled>ВИ ПРИСТИКУВАНІ</button>`
        : noFuel
          ? `<div class="travel-locked">ПОТРІБНО ПАЛИВА: ${cost} (у баку ${Math.floor(G.ship.fuel)})</div>`
          : `<button class="btn mc-travel" data-travel="${p.id}">АВТОПІЛОТ · ${cost} ПАЛИВА</button>`}
    </div>`;
  }

  // прихована Земля
  if (G.quests.earthUnlocked) {
    const ep = planetById(EARTH_ID);
    const cost = fuelCost(G.loc.planet, EARTH_ID);
    const here = G.loc.planet === EARTH_ID;
    cards += `<div class="map-card map-earth ${here ? 'here' : ''}">
      <span class="mc-here-tag earth-tag">${here ? 'ВИ ТУТ' : 'ПРИХОВАНЕ ПРИЗНАЧЕННЯ ВІДКРИТО'}</span>
      <div class="mc-name">ЗЕМЛЯ</div>
      <div class="mc-info">${esc(ep.desc)}</div>
      ${here ? `<button class="btn mc-travel" disabled>ВИ ПРИСТИКУВАНІ</button>`
        : G.ship.fuel < cost
          ? `<div class="travel-locked">ПОТРІБНО ПАЛИВА: ${cost}</div>`
          : `<button class="btn mc-travel" data-travel="${EARTH_ID}">РЕЙС ДОДОМУ · ${cost} ПАЛИВА</button>`}
    </div>`;
  } else if (G.quests.main >= 5) {
    cards += `<div class="map-card map-earth locked">
      <div class="mc-name">ПРИХОВАНЕ ПРИЗНАЧЕННЯ</div>
      <div class="mc-info">Координати шифруються. Ядро Нексуса на Оріджині Прайм тримає останній шлях.</div>
    </div>`;
  }

  const emergency = G.ship.fuel <= 0
    ? `<div class="emergency-row"><span>ПАЛИВО ВИЧЕРПАНО. Аварійний стрибок до найближчої станції — 250 монет.</span>
        <button class="btn" id="emergency-jump" ${G.player.credits < 250 ? 'disabled' : ''}>СТРИБОК · 250</button></div>`
    : '';
  // v14: перемикач режиму карти + легенда позначок
  const uni = UI.mapMode === 'uni';
  const modeRow = G.loc.mode !== 'surface'
    ? `<div class="map-mode-row">
        <button class="sbtn ${!uni ? 'on' : ''}" data-mapmode="gal">СЕКТОР · ${esc(gal.name)}</button>
        <button class="sbtn ${uni ? 'on' : ''}" data-mapmode="uni">ВСЕСВІТ · ${GALAXIES.length} ГАЛАКТИК</button>
      </div>` : '';
  const legend = G.loc.mode === 'surface'
    ? `<div class="map-legend">
        <span class="lg"><i class="sw" style="background:#3fd6ee"></i>космодром</span>
        <span class="lg"><i class="sw" style="background:#ffd76e"></i>маяк</span>
        <span class="lg"><i class="sw" style="background:#c99aff"></i>інституції</span>
        <span class="lg"><i class="sw" style="background:#8ef2a8"></i>спецбудівлі</span>
        <span class="lg"><i class="sw" style="background:#c8d8ec"></i>будинки</span>
        <span class="lg"><i class="sw ring" style="border-color:#7ce0ff"></i>ви — білий маркер у синім кільці</span>
      </div>`
    : uni
      ? `<div class="map-legend">
          <span class="lg"><i class="sw" style="background:#ff8b03"></i>хмара — галактика (колір зони)</span>
          <span class="lg"><i class="sw" style="background:#7ce0ff"></i>зафарбована точка — світ відвідано</span>
          <span class="lg"><i class="sw ring"></i>контурна точка — ще не відвідано</span>
          <span class="lg"><i class="sw ring" style="border-color:#7ce0ff"></i>подвійне кільце — ви тут</span>
          <span class="lg"><i class="sw" style="background:rgba(124,224,255,0.4)"></i>пунктир — шляхи Нексуса</span>
          <span class="lg"><i class="sw" style="background:#ffd76e"></i>велика точка — столиця глави</span>
        </div>`
      : `<div class="map-legend">
          <span class="lg"><i class="sw" style="background:${gal.palette.light}"></i>зафарбована — відвідано</span>
          <span class="lg"><i class="sw ring"></i>контурна — невідомий сектор</span>
          <span class="lg"><i class="sw ring" style="border-color:#7ce0ff"></i>подвійне кільце — ви пристикувані</span>
          <span class="lg"><i class="sw ring" style="border-color:#ff6e5a"></i>пунктир — небезпечний світ (4–5)</span>
          <span class="lg"><i class="sw" style="background:#ffd76e"></i>ромб — маяк</span>
          <span class="lg"><i class="sw" style="background:${gal.palette.nebB}"></i>пунктирна дуга — кристалічне поле</span>
          <span class="lg"><i class="sw" style="background:#fff"></i>стрілка — LEGEND-01</span>
        </div>`;
  return `${modeRow}<canvas id="map-chart" width="720" height="${uni ? 480 : 420}"></canvas>
    ${legend}
    <div class="map-hint">${G.loc.mode === 'surface'
      ? 'ПЛАН МІСТА: сірі смуги — вулиці, світлі квадрати — будинки, кольорові — космодром, інституції, маяк, визначні місця; стрілка — ваш маршрут з телефона'
      : uni
        ? 'КАРТА ВСЕСВІТУ: дев\'ять галактик дев\'яти глав — натисніть СЕКТОР, щоб побачити планети галактики крупно. Золоті ромби — ВРАТА (сюжет)'
        : 'КАРТА СЕКТОРА: назви всіх світів галактики, станції відвіданих, небезпека і кристалічні поля. Золотий ромб — Врата/маяк; пульсуюче кільце — СЮЖЕТНА ЦІЛЬ'}</div>
    <div class="gal-chips">${chips}</div>${questBanner()}${cards}${emergency}`;
}

// v19: СЮЖЕТНИЙ БАНЕР НА КАРТІ — «де ті ворота?» тепер видно одразу
function questBanner() {
  const st = mainStage();
  if (!st || st.id === 'm8') return '';
  const rows = [];
  if (st.id === 'm1') {
    const pl = planetById(st.target);
    if (pl) rows.push(`<b>${esc(st.verb)}</b>: летіть до галактики <b>ВЕСПЕР</b> → планета <b>${esc(pl.name)}</b> (${esc(pl.beacon || 'маяк')}).
      Як дістатись: відкрийте цю карту → знайдіть ${esc(pl.name)} → кнопка «АВТОПІЛОТ». Або клавіша R у космосі → виберіть планету зі списку.
      На поверхні відкрийте ТЕЛЕФОН → МІСЦЯ → «МАРШРУТ» біля маяка — стрілка покаже дорогу. У місті живе капітан — розпитайте перехожих, він розповість про Врата.`);
  } else if (st.id === 'm2') {
    for (const pid of ['celestia_elysium', 'obscura_vanta', 'celestia_seraph']) {
      const pl = planetById(pid);
      if (!pl) continue;
      const gal = GALAXIES.find(g => g.id === pl.galaxy);
      const done = G.quests.keysFound.includes(pid);
      const cost = fuelCost(G.loc.planet, pid);
      rows.push(`<div class="qb-row ${done ? 'done' : ''}">
        <b>${done ? '✔' : '◇'} ${esc(pl.beacon || 'Врата')}</b> — планета <b>${esc(pl.name)}</b>, галактика <b>${esc(gal?.name || '?')}</b> · ${Math.round(distBetween(G.loc.planet, pid))} а.о. · політ ≈ ${cost} палива
        <br/><i>Приземліться → ТЕЛЕФОН [P] → МІСЦЯ → МАРШРУТ до врат → скануйте [E]. У місті гуляє капітан — він підкаже деталі.</i>
      </div>`);
    }
  } else if (st.target) {
    const pl = planetById(st.target);
    if (pl) rows.push(`<b>${esc(st.verb)}</b>: галактика <b>${esc(GALAXIES.find(g => g.id === pl.galaxy)?.name || '?')}</b> → планета <b>${esc(pl.name)}</b>${pl.beacon ? ` (${esc(pl.beacon)})` : ''}. Мапа → АВТОПІЛОТ.`);
  }
  if (!rows.length) return '';
  return `<div class="map-quest-banner"><div class="mqb-title">СЮЖЕТ · ${esc(st.chapter)} · ${esc(st.title)}</div>${rows.join('')}</div>`;
}

// ================= v19: ТЕЛЕФОН (МІСТО · МІСЦЯ · ТАКСІ · СЮЖЕТ) =================
// Один дзвенець інформації про поточне місто: все в одному місці,
// з навігацією стрілкою і таксі за монети.
function tplPhone() {
  const iw = window.__isoWorld;
  const p = planetById(G.loc.planet);
  const gal = p && p.galaxy ? GALAXIES.find(g => g.id === p.galaxy) : null;
  const st = mainStage();
  let html = `<div class="phone-head">ТЕЛЕФОН · ${esc(p ? p.name : '?')}${gal ? ` · ${esc(gal.name)}` : ''}</div>`;

  // ---------- МІСТО ----------
  if (G.loc.mode === 'surface' && iw && iw.tiles) {
    const atmos = iw.atmos;
    const info = atmos ? atmos.hudInfo() : null;
    const capKnown = G.flags && G.flags['cap_' + G.loc.planet];
    const capHint = (G.flags && G.flags['capask_' + G.loc.planet]) || 0;
    const districts = ['core', 'downtown', 'oldtown', 'market', 'industrial', 'suburb', 'farm'];
    const dn = { core: 'Ядро-даунтаун — вежі, бульвари, штаб-термінал', downtown: 'Даунтаун — вежі й голографічні вітрини', oldtown: 'Старе місто — історичні квартали, первые колонії', market: 'Ринковий квартал — крамниці, базари, біржа', industrial: 'Промзона — сталеві корпуси, заводи; тут бувають банди', suburb: 'Садове передмістя — дачі, вілли, парки', farm: 'Околиці-сади — ферми й теплиці' };
    html += `<div class="section-title">МІСТО · ${esc(p ? p.station : '')}</div>
      <div class="phone-city-card">
        ${info ? `<div class="pc-line">ГОДИННИК: <b>${esc(info.clock)}</b> · ПОГОДА: <b>${esc(info.name)}</b>${info.night ? ' · 🌙 НІЧ (увімкніть ліхтарик [L])' : ''}</div>` : ''}
        <div class="pc-line">НАСЕЛЕННЯ: ~${iw.npcs.filter(n => n.kind === 'walker').length} перехожих на вулицях · банд: ${iw.gangs.filter(g => !g.dead).length ? iw.gangs.filter(g => !g.dead).length : 'нема в полі зору'}</div>
        <div class="pc-line">КАПІТАН: ${capKnown ? iw.captain ? iw.captain.name : 'знайдений' : capHint ? 'шукайте — перехожі підказують район' : 'живе в місті — розпитайте перехожих [E]'}</div>
        <div class="pc-districts">${districts.map(d => `<div class="pc-dist"><b>${d === 'core' ? 'ЦЕНТР' : d.toUpperCase()}</b> — ${dn[d]}</div>`).join('')}</div>
        <div class="pc-tip">Підказка: будинки з підсвіченими дверима відчиняються [E]. Вночі темніє — ліхтарик [L]. Втомилися йти — ТАКСІ нижче.</div>
      </div>`;
  }

  // ---------- МІСЦЯ (навігація) ----------
  if (G.loc.mode === 'surface' && iw && iw.tiles) {
    const places = iw.cityPlaces();
    const nav = G.phoneNav;
    html += `<div class="section-title">МІСЦЯ · НАВІГАЦІЯ ${nav ? `→ ${esc(nav.name)}` : '(оберіть напрямок)'}</div><div class="phone-places">`;
    for (const pl of places) {
      const isNav = nav && nav.name === pl.name;
      html += `<div class="phone-place ${pl.kind === 'beacon' ? 'pl-beacon' : ''} ${isNav ? 'pl-nav' : ''}">
        <div class="pp-name">${esc(pl.name)} <span class="pp-meta">${pl.d} тайлів · ${esc(pl.dir)}</span></div>
        <div class="pp-desc">${esc(pl.desc)}</div>
        <button class="sbtn ${isNav ? 'gold' : ''}" data-nav="${pl.x}|${pl.y}|${esc(pl.name)}">${isNav ? 'СКИНУТИ МАРШРУТ' : 'МАРШРУТ →'}</button>
      </div>`;
    }
    html += `</div>`;
  } else {
    html += `<div class="inv-empty">Ви в космосі. МІСЦЯ і ТАКСІ доступні на поверхні планет.</div>`;
  }

  // ---------- ТАКСІ ----------
  if (G.loc.mode === 'surface' && iw && iw.tiles) {
    const tx = iw.taxi;
    const status = tx ? (tx.st === 'arriving' ? 'машина їде до вас…' : tx.st === 'waiting' ? 'чекає поруч — натисніть [E] біля машини' : 'у поїздці…') : '';
    const places = iw.cityPlaces();
    html += `<div class="section-title">ТАКСІ · МІСЬКЕ ДЕПО ${status ? `· ${esc(status)}` : ''}</div>`;
    if (tx) {
      html += `<div class="inv-empty">Одна поїздка за раз: дочекайтеся, поки машина прибуде і завершить маршрут.</div>`;
    } else {
      html += `<div class="phone-places">`;
      for (const pl of places.slice(0, 10)) {
        const cost = Math.max(20, Math.round(18 + pl.d * 1.35));
        html += `<div class="phone-place">
          <div class="pp-name">${esc(pl.name)} <span class="pp-meta">${pl.d} тайлів · ${cost} монет</span></div>
          <button class="sbtn" data-taxi="${pl.x}|${pl.y}|${esc(pl.name)}" ${G.player.credits < cost ? 'disabled' : ''}>ВИКЛИКАТИ · ${cost}</button>
        </div>`;
      }
      html += `</div><div class="pc-tip">Таксі під'їде найближчою дорогою. Оплата — при посадці [E]. У поїздці можна розглядати місто.</div>`;
    }
  }

  // ---------- СЮЖЕТ ----------
  const gates = st.id === 'm2' ? ['celestia_elysium', 'obscura_vanta', 'celestia_seraph'] : (st.target ? [st.target] : []);
  html += `<div class="section-title">СЮЖЕТ · ${esc(st.chapter)} · ${esc(st.title)}</div>
    <div class="quest-card"><div class="q-desc">${esc(st.desc)}</div>
    <div class="q-progress">${esc(st.verb)}${st.id === 'm2' ? ` · ${keysScanCount()}/${st.need}` : ''}</div>
    ${gates.length ? `<div class="phone-gates">${gates.map(pid => {
      const pl = planetById(pid);
      if (!pl) return '';
      const gal2 = GALAXIES.find(g => g.id === pl.galaxy);
      const done = st.id === 'm2' ? G.quests.keysFound.includes(pid) : false;
      return `<div class="pg-row ${done ? 'done' : ''}">
        <b>${done ? '✔' : '◇'} ${esc(pl.beacon || 'Врата')}</b> · ${esc(pl.name)} · ${esc(gal2?.name || '?')} галактика
        <br/><i>Мапа [M] → АВТОПІЛОТ до планети → у місті ТЕЛЕФОН → МІСЦЯ → МАРШРУТ до врат → скан [E]. Капітан у місті розповість історію.</i>
      </div>`;
    }).join('')}</div>` : ''}</div>
    <div class="pc-tip">Всі врата: Херон (Веспер) · Елізіум і Сераф (Целестія) · Ванта (Обскура) · Арк і Терра Нова (Оріджин). Після шести ключів відкриється шлях до Землі.</div>`;
  return html;
}

// ================= v19: ВИБІР ЦІЛІ АВТОПІЛОТА (список всіх планет) =================
// Відкривається за R / кнопкою АВТОПІЛОТ: всі світи, відсортовані за
// відстанню; вибір — корабель повільно летить до планети, камера вільна.
export function openApPicker(cb) {
  const old = document.getElementById('ap-picker');
  if (old) old.remove();
  const wrap = document.createElement('div');
  wrap.id = 'ap-picker';
  const list = PLANETS.filter(p => !p.hidden && p.pos)
    .map(p => ({ p, d: Math.hypot((window.__space?.shipPos?.x ?? 0) - p.pos.x, (window.__space?.shipPos?.y ?? 0) - p.pos.y, (window.__space?.shipPos?.z ?? 0) - p.pos.z) - p.r }))
    .sort((a, b) => a.d - b.d);
  const rows = list.map(({ p, d }) => {
    const gal = GALAXIES.find(g => g.id === p.galaxy);
    const vis = G.loc.visited.includes(p.id);
    const cost = fuelCost(G.loc.planet, p.id);
    return `<button class="ap-item ${p.main ? 'ap-main' : ''}" data-ap="${p.id}">
      <span class="ap-name">${vis ? '' : '<i class="ap-dot"></i>'}${esc(p.name)}${p.beacon ? ' ◱' : ''}</span>
      <span class="ap-meta">${esc(gal?.name || '')} · ${Math.max(0, Math.round(d))} а.о.${p.beacon ? ' · ' + esc(p.beacon) : ''}${vis ? '' : ' · невідомий'}</span>
      <span class="ap-cost">${cost} палива${(p.danger || 0) >= 4 ? ' · ⚠' : ''}</span>
    </button>`;
  }).join('');
  wrap.innerHTML = `<div class="ap-box">
    <div class="ap-title">АВТОПІЛОТ · ВИБЕРІТЬ ПЛАНЕТУ <span class="ap-sub">корабель летитиме повільно — камера лишиться вільною</span></div>
    <div class="ap-list">${rows}</div>
    <button class="btn ap-cancel" id="ap-cancel">СКАСУВАТИ</button>
  </div>`;
  document.body.appendChild(wrap);
  wrap.querySelectorAll('[data-ap]').forEach(b => b.addEventListener('click', () => {
    wrap.remove();
    cb(b.dataset.ap);
  }));
  wrap.querySelector('#ap-cancel').addEventListener('click', () => wrap.remove());
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
}

function factionColor(f) {
  return FACTIONS[f] ? FACTIONS[f].color : 'var(--text-dim)';
}

// ---------- ТОРГІВЛЯ ----------
function tplTrade() {
  const p = planetById(G.loc.planet);
  if (!p) return '<div class="inv-empty">Спершу пристикуйтесь до планети.</div>';
  let buy = '', sell = '';
  for (const id of Object.keys(GOODS)) {
    const g = GOODS[id];
    const price = priceBuy(p.id, id);
    const refPrice = GOODS[id].base;
    const cls = price > refPrice * 1.1 ? 'price-up' : price < refPrice * 0.9 ? 'price-down' : '';
    buy += `<div class="trade-row">
      <div><div class="tr-name">${g.name}</div><div class="tr-sub">${g.desc}</div></div>
      <div class="tr-price ${cls}">${price}</div>
      <div class="tr-buy">
        <button class="qty-btn" data-buy="${id}" data-n="1">+1</button>
        <button class="qty-btn" data-buy="${id}" data-n="5">+5</button>
        <button class="qty-btn" data-buy="${id}" data-n="10">+10</button>
      </div>
    </div>`;
    const sPrice = priceSell(p.id, id);
    const have = invCount(id);
    sell += `<div class="trade-row">
      <div><div class="tr-name">${g.name} <span style="color:var(--text-dim)">×${have}</span></div></div>
      <div class="tr-price">${sPrice}</div>
      <div class="tr-buy">
        <button class="qty-btn" data-sell="${id}" data-n="1" ${have < 1 ? 'disabled' : ''}>-1</button>
        <button class="qty-btn" data-sell="${id}" data-n="5" ${have < 1 ? 'disabled' : ''}>-5</button>
        <button class="qty-btn" data-sell="${id}" data-n="999" ${have < 1 ? 'disabled' : ''}>ВСЕ</button>
      </div>
    </div>`;
  }
  return `
    <div class="trade-head">
      <div><div class="th-planet">${p.station} · ${p.name}</div>
      <div style="font-size:11px;color:var(--text-dim);margin-top:3px">${p.faction} · ціни станції (${Math.round(priceSell(p.id, 'crystal') / GOODS.crystal.base * 100)}% від базових при продажі)</div></div>
      <div class="hud-wallet">
        <span class="coin-badge"><i class="icon-coin"></i><b>${Math.floor(G.player.credits)}</b></span>
        <span class="crystal-badge"><i class="icon-crystal"></i><b>${Math.floor(G.player.crystals)}</b></span>
      </div>
    </div>
    <div class="trade-cols">
      <div><div class="trade-col-title">КУПІВЛЯ (трюм ${cargoUsed()}/${cargoMax()})</div>${buy}</div>
      <div><div class="trade-col-title">ПРОДАЖ</div>${sell}</div>
    </div>`;
}

// ---------- АРСЕНАЛ ----------
function tplArsenal() {
  let owned = '';
  for (const id of G.weapons.owned) {
    const w = WEAPONS[id];
    const eq = G.weapons.equipped === id;
    owned += `<div class="weapon-card ${eq ? 'equipped' : ''}">
      <div><div class="w-name">${w.name}<span class="w-tier">${w.tier}</span></div>
        <div class="w-stats">шкода ${w.dmg} · точність ${Math.round(w.acc * 100)}% · магазин ${w.ammoMax} · дистанція ${w.range}</div></div>
      <div class="w-actions">
        <span style="font-size:12px;color:var(--text-dim)">заряди: <b id="ammo-${id}">${G.ammo[id] ?? 0}/${w.ammoMax}</b></span>
        <button class="sbtn" data-equip="${id}" ${eq ? 'disabled' : ''}>${eq ? 'ЕКІПОВАНО' : 'ЕКІПУВАТИ'}</button>
      </div>
    </div>`;
  }
  let shop = '';
  for (const id of Object.keys(WEAPONS)) {
    if (G.weapons.owned.includes(id)) continue;
    const w = WEAPONS[id];
    shop += `<div class="weapon-card">
      <div><div class="w-name">${w.name}<span class="w-tier">${w.tier}</span></div>
        <div class="w-stats">${w.desc}</div>
        <div class="w-stats">шкода ${w.dmg} · точність ${Math.round(w.acc * 100)}% · магазин ${w.ammoMax} · дистанція ${w.range}</div></div>
      <div class="w-actions"><button class="sbtn gold" data-weapon="${id}">КУПИТИ · ${w.price}</button></div>
    </div>`;
  }
  return `
    <div class="section-title">ЗБРОЯ РЕЙНДЖЕРА</div>${owned || '<div class="inv-empty">Арсенал порожній.</div>'}
    <div class="ship-actions"><button class="sbtn" data-act="refill">ПЕРЕЗАРЯДИТИ ВСЕ · 1 БАТАРЕЯ (${invCount('battery')})</button></div>
    <div class="section-title">ТОРГОВЛЯ ЗБРОЄЮ</div>${shop || '<div class="inv-empty">Уся зброя вже ваша.</div>'}`;
}

// ---------- ІНВЕНТАР ----------
function tplInv() {
  let cells = '';
  for (const id of Object.keys(GOODS)) {
    const g = GOODS[id];
    const n = invCount(id);
    const icon = id === 'crystal' ? 'i-crystal' : id === 'fuel' ? 'i-box' : id === 'battery' ? 'i-box' : id === 'metal' ? 'i-box' : 'i-coin';
    cells += `<div class="inv-cell">
      <div class="ic-icon ${icon}"></div>
      <div class="ic-count">${n}</div>
      <div class="ic-name">${g.name}</div>
      ${id === 'medkit' && n > 0 ? `<button class="sbtn" data-act="medkit" style="margin-top:8px">ВИКОРИСТАТИ</button>` : ''}
    </div>`;
  }
  cells += `<div class="inv-cell"><div class="ic-icon i-coin"></div>
      <div class="ic-count">${Math.floor(G.player.credits)}</div><div class="ic-name">Монети</div></div>
    <div class="inv-cell"><div class="ic-icon i-crystal"></div>
      <div class="ic-count">${Math.floor(G.player.crystals)}</div><div class="ic-name">Кристали</div></div>`;
  // Зоряні Ключі
  let keyCards = '';
  for (const k of KEYS) {
    const got = !!G.quests.keys[k.id];
    keyCards += `<div class="key-card ${got ? 'got' : ''}" style="--kc:${k.color}">
      <div class="kc-icon"></div>
      <div><div class="art-name" style="font-size:12px">${esc(k.name)}</div>
      <div class="art-desc">${got ? esc(k.desc) : 'Ще не знайдено — шукайте за сюжетом.'}</div></div>
    </div>`;
  }
  const ending = G.quests.ending ? ENDINGS.find(e => e.id === G.quests.ending) : null;
  const endCard = ending ? `<div class="artifact-card"><div class="art-name">ВИБРАНИЙ ФІНАЛ: ${esc(ending.title)}</div>
    <div class="art-desc">${esc(ending.desc)}</div></div>` : '';
  return `<div class="trade-head">
      <div class="th-planet">ТРЮМ ${cargoUsed()}/${cargoMax()}</div>
      <div class="hud-wallet">
        <span class="coin-badge"><i class="icon-coin"></i><b>${Math.floor(G.player.credits)}</b></span>
        <span class="crystal-badge"><i class="icon-crystal"></i><b>${Math.floor(G.player.crystals)}</b></span>
      </div>
    </div>
    <div class="inv-grid">${cells}</div>
    <div class="section-title">ЗОРЯНІ КЛЮЧІ · ${keysCount()}/${KEYS.length}</div>
    <div class="key-list">${keyCards}</div>${endCard}`;
}

// ---------- ЗАВДАННЯ ----------
function tplQuests() {
  const st = mainStage();
  const pas = passengerActive();
  let html = `<div class="section-title">ГОЛОВНА ЛІНІЯ · «ЗАГУБЛЕНА ЗЕМЛЯ»</div>
    <div class="quest-card">
      <div class="q-chapter">${esc(st.chapter)}</div>
      <div class="q-name">${esc(st.title)}</div>
      <div class="q-desc">${esc(st.desc)}</div>
      ${st.id === 'm2' ? `<div class="q-progress">Ключі II–IV: ${keysScanCount()}/${st.need}</div>
      <div class="phone-gates">${['celestia_elysium', 'obscura_vanta', 'celestia_seraph'].map(pl => {
        const done = G.quests.keysFound.includes(pl);
        const wp = planetById(pl);
        const gal2 = GALAXIES.find(g => g.id === wp.galaxy);
        return `<div class="pg-row ${done ? 'done' : ''}"><b>${done ? '✔' : '◇'} ${esc(wp.beacon || 'Врата')}</b> · ${esc(wp.name)} · ${esc(gal2?.name || '')} галактика</div>`;
      }).join('')}</div>
      <div class="q-desc" style="margin-top:6px">Як виконати: Мапа [M] → знайдіть планету → «АВТОПІЛОТ» (або R у космосі → список планет). Приземліться, відкрийте ТЕЛЕФОН [P] → МІСЦЯ → «МАРШРУТ» до врат — стрілка покаже дорогу. Скануйте врата [E]. У кожному такому місті гуляє капітан — перехожі підкажуть, де він.</div>` : ''}
      <div class="q-progress">Зібрано ключів: ${keysCount()}/${KEYS.length}</div>
    </div>`;
  if (pas) {
    html += `<div class="quest-card side">
      <div class="q-name">ТАКСІ · ${esc(pas.name)} → ${esc(planetById(pas.target)?.name || '???')}</div>
      <div class="q-desc">Доставте пасажира на призначену планету: приземліться там. Оплата ${pas.reward} монет.</div>
    </div>`;
  }
  html += `<div class="section-title">ЛІНІЯ НАСА · «ЗА ЗЕМЛЮ — АЛЕ СОБІ НА РУКУ»</div>`;
  if (G.nasa.done) {
    html += `<div class="quest-card side done"><div class="q-name">НАСА · лінія завершена</div><div class="q-desc">Агентство у вашому боргу. Координати Землі надійно сховані від Імперії.</div></div>`;
  } else {
    const nq = NASA_QUESTS[G.nasa.idx];
    if (nq) {
      const prog = nq.kind === 'deliver' ? `у трюмі: ${invCount(nq.item)}/${nq.need}` : `прогрес: ${G.nasa.progress}/${nq.need}`;
      html += `<div class="quest-card side"><div class="q-name">${esc(nq.title)} · ${nq.kind === 'deliver' ? 'принести' : nq.kind === 'scan' ? 'сканувати Врата' : 'знищити кур\'єрів'}</div>
        <div class="q-desc">${esc(nq.desc)}</div><div class="q-progress">${prog} · агентка «Світло» (шукайте в містах)</div></div>`;
    }
  }
  // міські мініквести поточного світу
  const curPlanet = G.loc.planet;
  const cqs = Object.entries(cityQuestsOf(curPlanet));
  if (cqs.length) {
    html += `<div class="section-title">ЗАВДАННЯ МІСТА · ${esc(planetById(curPlanet)?.name || '')}</div>`;
    for (const [key, stq] of cqs) {
      const prog = stq.type === 'deliver' ? `у трюмі: ${invCount(stq.item)}/${stq.need}`
        : stq.type === 'kill' ? `дронів: ${stq.progress}/${stq.need}`
        : (stq.progress >= 1 ? 'маяк проскановано' : 'знайдіть маяк міста');
      html += `<div class="quest-card side ${stq.state === 'done' ? 'done' : ''}">
        <div class="q-name">${stq.type === 'deliver' ? 'Принести ' + GOODS[stq.item]?.name : stq.type === 'kill' ? 'Знищити дронів' : 'Сканувати маяк'} <span style="font-size:10px;color:var(--text-dim)">${stq.state === 'offer' ? '· пропозиція в місті' : stq.state === 'active' ? '· в роботі' : '· виконано'}</span></div>
        <div class="q-progress">${prog} · нагорода ${stq.reward.coins} монет</div>
      </div>`;
    }
  }
  html += `<div class="section-title">ЗАВДАННЯ СТАНЦІЙ</div>`;
  let any = false;
  for (const q of SIDE_QUESTS) {
    const s = sideState(q.id);
    if (!s) continue;
    any = true;
    const p = planetById(q.planet);
    const prog = s.state === 'done' ? 'ВИКОНАНО'
      : q.kind === 'kill' ? `прогрес: ${s.progress}/${q.need}` : `у трюмі: ${invCount(q.item)}/${q.need}`;
    html += `<div class="quest-card side ${s.state === 'done' ? 'done' : ''}">
      <div class="q-name">${esc(q.title)} <span style="font-size:10px;color:var(--text-dim)">· ${p ? p.name : ''}</span></div>
      <div class="q-desc">${esc(q.desc)}</div>
      <div class="q-progress">${prog} · ${q.giver}</div>
    </div>`;
  }
  if (!any) html += `<div class="inv-empty">Станції ще не давали завдань. Поговоріть із квест-постами на поверхнях планет.</div>`;
  // v29 СЮЖЕТ: детективні справи, історії галактик, тайни світу (без циклічного імпорту — через хук story.js)
  if (window.__story && window.__story.questHtml) {
    try { html += window.__story.questHtml(); } catch (e) { console.warn('story panel', e); }
  }
  return html;
}

// ---------- КОРАБЕЛЬ ----------
function tplShip() {
  const fuel = Math.floor(G.ship.fuel), fuelMax = shipFuelMax();
  const hp = Math.floor(G.ship.hp), hpMax = shipHullMax();
  let stats = `
    <div class="ship-stat"><div class="ss-val">${fuel}/${fuelMax}</div><div class="ss-label">ПАЛИВО</div></div>
    <div class="ship-stat"><div class="ss-val">${hp}/${hpMax}</div><div class="ss-label">КОРПУС</div></div>
    <div class="ship-stat"><div class="ss-val">${cargoUsed()}/${cargoMax()}</div><div class="ss-label">ТРЮМ</div></div>
    <div class="ship-stat"><div class="ss-val">LEGEND-01</div><div class="ss-label">КОРАБЕЛЬ</div></div>`;
  let rows = '';
  for (const key of Object.keys(UPGRADES)) {
    const u = UPGRADES[key];
    const lvl = G.ship[key];
    const pips = Array.from({ length: 5 }, (_, i) => `<span class="pip ${i < lvl ? 'on' : ''}"></span>`).join('');
    const next = lvl < 5 ? `<button class="sbtn crystal" data-upg="${key}">АПГРЕЙД · ${u.costs[lvl]} КРИСТ.</button>`
      : `<span style="font-size:11px;color:var(--cyan-soft);letter-spacing:0.1em">МАКСИМУМ</span>`;
    rows += `<div class="upg-row">
      <div><div class="w-name">${u.name}</div><div class="w-stats">${u.desc} · зараз: ${u.effect(lvl)}</div>
        <div class="upg-pips">${pips}</div></div>
      <div>${next}</div>
    </div>`;
  }
  return `<div class="ship-status">${stats}</div>
    <div class="ship-actions">
      <button class="sbtn gold" data-act="repair">РЕМОНТ КОРПУСУ</button>
      <button class="sbtn gold" data-act="refuel">ЗАПРАВИТИ З ТРЮМА (${invCount('fuel')} блоків)</button>
    </div>
    <div class="section-title">МОДЕРНІЗАЦІЯ LEGEND-01 (кристали)</div>${rows}`;
}

// ---------- ШИП'ЯРД: флот і каталог кораблів націй ----------
function tplShips() {
  const current = shipById(G.ship.model || 'legend01');
  const fleet = ownedShips();
  const statLine = (m) => `корпус +${m.hull} · паливо +${m.fuel} · трюм +${m.cargo} · двигун +${m.engine} · щит +${m.shield}`;
  let mine = '';
  for (const m of fleet) {
    const eq = m.id === (G.ship.model || 'legend01');
    mine += `<div class="ship-card ${eq ? 'equipped' : ''}">
      <div class="sc-preview">${m.model ? `<img src="assets/models/ships/preview/${m.model}.png" alt="${m.name}"/>` : '<div class="sc-legacy">LEGEND-01</div>'}</div>
      <div class="sc-body">
        <div class="w-name">${esc(m.name)}<span class="w-tier" style="color:${FACTIONS[m.nation]?.color || 'var(--text-dim)'}">${esc(m.nation)}</span></div>
        <div class="w-stats">${esc(m.role)} · ${statLine(m)}</div>
        <div class="w-stats" style="color:var(--text-dim)">${esc(m.desc)}</div>
        <div class="w-actions">
          ${eq ? '<span style="font-size:11px;color:var(--cyan-soft)">ВИ ЛЕТИТЕ НИМ</span>'
            : `<button class="sbtn" data-selectship="${m.id}">ВИБРАТИ</button>`}
          ${m.id !== 'legend01' && !eq ? `<button class="sbtn" data-sellship="${m.id}">ПРОДАТИ · ${Math.round(m.price * 0.55)}</button>` : ''}
        </div>
      </div>
    </div>`;
  }
  // каталог по націях
  let catalog = '';
  const nations = [...new Set(SHIPS.map(s => s.nation))];
  for (const nat of nations) {
    const fc = FACTIONS[nat]?.color || 'var(--text-dim)';
    const list = SHIPS.filter(s => s.nation === nat && !ownedShips().some(o => o.id === s.id));
    if (!list.length) continue;
    catalog += `<div class="section-title" style="color:${fc}">${esc(nat.toUpperCase())}</div>`;
    for (const m of list) {
      const afford = G.player.credits >= m.price;
      catalog += `<div class="ship-card">
        <div class="sc-preview">${m.model ? `<img src="assets/models/ships/preview/${m.model}.png" alt="${m.name}" loading="lazy"/>` : ''}</div>
        <div class="sc-body">
          <div class="w-name">${esc(m.name)}<span class="w-tier">${esc(m.role)}</span></div>
          <div class="w-stats">${statLine(m)}</div>
          <div class="w-stats" style="color:var(--text-dim)">${esc(m.desc)}</div>
          <div class="w-actions">
            <button class="sbtn gold" data-buyship="${m.id}" ${afford ? '' : 'disabled'}>КУПИТИ · ${m.price} МОНЕТ</button>
          </div>
        </div>
      </div>`;
    }
  }
  return `<div class="trade-head">
      <div><div class="th-planet">ШИП'ЯРД · ${current.name}</div>
      <div style="font-size:11px;color:var(--text-dim);margin-top:3px">${esc(current.nation)} · кораблі різних націй всесвіту LEGEND.SPACE</div></div>
      <div class="hud-wallet">
        <span class="coin-badge"><i class="icon-coin"></i><b>${Math.floor(G.player.credits)}</b></span>
      </div>
    </div>
    <div class="section-title">ВАШ АНГАР · ${fleet.length}</div>${mine}
    <div class="section-title">КАТАЛОГ ФЛОТУ ДЕВ'ЯТИ НАЦІЙ + НАСА</div>${catalog || '<div class="inv-empty">Увесь доступний флот уже у вашому ангарі.</div>'}`;
}

// ---------- ПРОФІЛЬ ----------
function tplProfile() {
  const need = xpNext();
  const pct = Math.min(100, (G.player.xp / need) * 100);
  const p = planetById(G.loc.planet);
  const gal = p && p.galaxy ? GALAXIES.find(g => g.id === p.galaxy) : null;
  const galsVisited = new Set(PLANETS.filter(pl => G.loc.visited.includes(pl.id) && pl.galaxy).map(pl => pl.galaxy)).size;
  const ending = G.quests.ending ? ENDINGS.find(e => e.id === G.quests.ending) : null;
  return `<div class="profile-top">
      <div class="rank-badge">${G.player.level}</div>
      <div style="flex:1;min-width:220px">
        <div class="rank-name">${rankFor()}</div>
        <div style="font-size:12px;color:var(--text-dim);margin-top:4px">Досвід: ${Math.floor(G.player.xp)} / ${need} до ${G.player.level + 1} рівня</div>
        <div class="xp-bar"><div class="xp-fill" style="width:${pct}%"></div></div>
      </div>
    </div>
    <div class="profile-stats">
      <div class="ship-stat"><div class="ss-val">${Math.floor(G.player.hp)}/${G.player.hpMax}</div><div class="ss-label">КОСТЮМ</div></div>
      <div class="ship-stat"><div class="ss-val">${G.stats.jumps}</div><div class="ss-label">СТРибків</div></div>
      <div class="ship-stat"><div class="ss-val">${G.kills.total}</div><div class="ss-label">ДРОНІВ ЗНИЩЕНО</div></div>
      <div class="ship-stat"><div class="ss-val">${G.stats.mined}</div><div class="ss-label">КРИСТАЛІВ ВИДОБУТО</div></div>
      <div class="ship-stat"><div class="ss-val">${G.loc.visited.length}/${PLANETS.length}</div><div class="ss-label">СВІТІВ ВІДВІДАНО</div></div>
      <div class="ship-stat"><div class="ss-val">${galsVisited}/${GALAXIES.length}</div><div class="ss-label">ГАЛАКТИК</div></div>
      <div class="ship-stat"><div class="ss-val">${gal ? gal.name : '—'}</div><div class="ss-label">СЕКТОР</div></div>
      <div class="ship-stat"><div class="ss-val">${keysCount()}/${KEYS.length}</div><div class="ss-label">КЛЮЧІ</div></div>
    </div>
    ${ending ? `<div class="artifact-card"><div class="art-name">ФІНАЛ: ${esc(ending.title)}</div>
      <div class="art-desc">${esc(ending.desc)}</div></div>` : ''}`;
}

// ---------- КОДЕКС ----------
// ---------- ЛЕГЕНДИ СЮЖЕТУ: відкриваються з прогресом мандрів ----------
const LEGENDS = [
  { need: 0, t: 'I · МОВЧАННЯ ЗЕМЛІ', d: '2479 рік. Земля мовчить уже триста років. Колонії вижили поодинці й виросли у дев\'ять галактик із власними характерами: у когось — торгівля й храми, у когось — піратські причали та смагляні ринки. Ніхто вже не пам\'ятає, де саме кружляє блакитна колиска людства.' },
  // v28: рання глава II відкривалась одразу (стартовий visited=1) — спойлер
  { need: 2, t: 'II · РУЇНИ ХЕРОНА', d: 'У руїнах Херона рейнджер LEGEND-01 уперше почув передачу, що повторювалася тисячу років: «ЗЕМЛЯ ІСНУЄ. НЕКСУС ПОЛАМАНО. ШІСТЬ КЛЮЧІВ. ДЕВ\'ЯТЬ ГАЛАКТИК. ЗНАЙДІТЬ ОРІДЖИН». Голос був жіночий. І він знав ваше ім\'я.' },
  { need: 3, t: 'III · СМЕРТЬ НЕКСУСУ', d: 'Мережа Нексус колись з\'єднувала дев\'ять галактик — стрибки тривали годину, ринки жили одним днем. Потім почалася війна за вплив на вузли. Нексус розвалився за один рік. Кожна галактика закрилася у своєму секторі й вигадала собі окрему історію.' },
  { need: 5, t: 'IV · КОМАНДИР РОУЕН', d: 'Роуен колись вів конвої крізь Нексус до самої Землі. Тепер він сидить у штабі Веспера і чекає, хто першим збере всі Шість. «Корабель ти вже знайшов, рейнджере. Тепер знайди причину».' },
  { need: 7, t: 'V · ШІСТЬ ЗОРЯНИХ КЛЮЧІВ', d: 'Шість Ключів — це не метал, це коди доступу до ядра Нексусу. Їх розсипалося галактиками після війни: один у музеї, один у піратського барона, один його взагалі вважають легендою. Кожен Ключ відмикає не двері — відмикає правду.' },
  { need: 10, t: 'VI · ПІРАТИ ПУСТОТИ', d: 'Пірати кажуть, що Земля — це їхня колиска теж. Що вони мають таке ж право на дім, як ті, хто ховається за мапами. У цьому є щось чесне. І саме тому їх важко ненавидіти — і легко боятися.' },
  { need: 15, t: 'VII · ПОВЕРНЕННЯ ДОДОМУ', d: 'Координати Землі сховані в ядрі Оріджина Прайм. Що буде, коли Нексус запуститься знову — невідомо нікому. Але кожен рейнджер, що збирав Ключі, знав головне: дім варто довгої дороги. LEGEND-01 уже вибрала курс.' },
];

function tplCodex() {
  let gals = '';
  for (const g of GALAXIES) {
    const worlds = PLANETS.filter(p => p.galaxy === g.id);
    gals += `<div class="codex-gal" style="--gc:${g.palette.nebA}">
      <div class="cg-head">
        <span class="cg-swatch"></span>
        <b>${esc(g.name)}</b><span class="cg-chapter">ГЛАВА ${esc(g.chapter)} · ${esc(g.tag)}</span>
      </div>
      <div class="cg-worlds">${worlds.map(w => {
        const vis = G.loc.visited.includes(w.id);
        return `<span class="cg-w ${vis ? 'vis' : ''}">${vis ? esc(w.name) : '???'}${w.main ? ' ★' : ''}</span>`;
      }).join('')}</div>
    </div>`;
  }
  let keys = '';
  for (const k of KEYS) {
    const got = !!G.quests.keys[k.id];
    keys += `<div class="key-card ${got ? 'got' : ''}" style="--kc:${k.color}">
      <div class="kc-icon"></div>
      <div><div class="art-name" style="font-size:12px">${esc(k.name)}</div>
      <div class="art-desc">${esc(k.desc)}</div></div>
    </div>`;
  }
  let facs = '';
  for (const [name, f] of Object.entries(FACTIONS)) {
    facs += `<div class="codex-fac" style="--fc:${f.color}"><b style="color:${f.color}">${esc(name)}</b><span>${esc(f.desc)}</span></div>`;
  }
  let ends = '';
  for (const e of ENDINGS) {
    const chosen = G.quests.ending === e.id;
    ends += `<div class="codex-end ${chosen ? 'chosen' : ''}">
      <b>${chosen ? '✔ ' : ''}${esc(e.title)}</b><span>${esc(e.desc)}</span>
    </div>`;
  }
  let legends = '';
  for (const L of LEGENDS) {
    const open = G.loc.visited.length >= L.need;
    legends += `<div class="legend-card ${open ? 'open' : 'locked'}">
      <b>${esc(L.t)}</b>
      ${open ? `<p>${esc(L.d)}</p>` : `<p class="legend-locked">Відкриється, коли ви відвідаєте ${L.need} ${L.need === 1 ? 'світ' : L.need < 5 ? 'світи' : 'світів'} (зараз ${G.loc.visited.length}).</p>`}
    </div>`;
  }
  return `
    <div class="section-title">ЛЕГЕНДИ СЮЖЕТУ · ${LEGENDS.filter(l => G.loc.visited.length >= l.need).length}/${LEGENDS.length}</div>
    <div class="legend-list">${legends}</div>
    <div class="section-title">ГАЛАКТИКИ ВСЕСВІТУ · ${GALAXIES.length}</div>${gals}
    <div class="section-title">ЗОРЯНІ КЛЮЧІ · ${keysCount()}/${KEYS.length}</div><div class="key-list">${keys}</div>
    <div class="section-title">ФРАКЦІЇ ВСЕСВІТУ</div>${facs}
    <div class="section-title">ФІНАЛИ</div>${ends}
    <div class="section-title">ЛЕГЕНДА ВСЕСВІТУ</div>
    <div class="codex-lore">2479 рік. Земля мовчить. Колонії вижили поодинці й виросли у дев'ять галактик
    із власними характерами. Десь у руїнах Херона рейнджер LEGEND-01 уперше почув передачу:
    «ЗЕМЛЯ ІСНУЄ. НЕКСУС ПОЛАМАНО. ШІСТЬ КЛЮЧІВ. ДЕВ'ЯТЬ ГАЛАКТИК. ЗНАЙДІТЬ ОРІДЖИН».
    Мережа Нексус колись з'єднувала ці світи — її зруйнувала війна за вплив,
    шість старих Зоряних Ключів розсипалися галактиками, а Землю сховано від усіх мап.
    Відтоді всесвіт виріс: нагорі спалахують БЕЛЛУМ і ЛОГІКА, унизу дихають КАРПАТІЯ
    й СИЛЕНЦІУМ — тринадцятий шлях, якого не було в старій передачі.
    Легенд відкриє шлях. Те, яким він буде — вирішує рейнджер.</div>`;
}

// --- обробники панелей ---
function bindPanel(body) {
  body.querySelectorAll('[data-gal]').forEach(b => b.addEventListener('click', () => {
    UI.mapGalaxy = b.dataset.gal;
    UI.mapMode = 'gal';       // вибір галактики повертає в режим СЕКТОР
    renderPanel();
  }));
  // v14: перемикач СЕКТОР / ВСЕСВІТ
  body.querySelectorAll('[data-mapmode]').forEach(b => b.addEventListener('click', () => {
    UI.mapMode = b.dataset.mapmode;
    renderPanel();
  }));
  body.querySelectorAll('[data-travel]').forEach(b => b.addEventListener('click', () => {
    closePanel();
    UI.cb.travel(b.dataset.travel);
  }));
  // v19: телефон — прокласти маршрут до місця (стрілка на екрані)
  body.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => {
    const [x, y, name] = b.dataset.nav.split('|');
    const iw = window.__isoWorld;
    if (G.phoneNav && G.phoneNav.name === name) {
      G.phoneNav = null;
      toast('Маршрут знято', 1800);
    } else {
      G.phoneNav = { x: parseFloat(x), y: parseFloat(y), name, planet: G.loc.planet };
      toast(`МАРШРУТ: ${name} — стрілка на екрані покаже дорогу`, 3000, 'good');
    }
    renderPanel();
  }));
  // v19: телефон — виклик таксі
  body.querySelectorAll('[data-taxi]').forEach(b => b.addEventListener('click', () => {
    const iw = window.__isoWorld;
    if (!iw || !iw.callTaxi) return;
    const [x, y, name] = b.dataset.taxi.split('|');
    const ok = iw.callTaxi({ x: parseFloat(x), y: parseFloat(y), name });
    if (ok) closePanel();
    else renderPanel();
  }));
  const em = body.querySelector('#emergency-jump');
  if (em) em.addEventListener('click', () => { closePanel(); UI.cb.emergencyJump(); });
  body.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => {
    tradeBuy(b.dataset.buy, parseInt(b.dataset.n, 10) || 1);
    renderPanel();
  }));
  body.querySelectorAll('[data-sell]').forEach(b => b.addEventListener('click', () => {
    tradeSell(b.dataset.sell, parseInt(b.dataset.n, 10) || 1);
    renderPanel();
  }));
  body.querySelectorAll('[data-equip]').forEach(b => b.addEventListener('click', () => {
    equipWeapon(b.dataset.equip); renderPanel();
  }));
  body.querySelectorAll('[data-weapon]').forEach(b => b.addEventListener('click', () => {
    buyWeapon(b.dataset.weapon); renderPanel();
  }));
  body.querySelectorAll('[data-upg]').forEach(b => b.addEventListener('click', () => {
    upgradeShip(b.dataset.upg); renderPanel();
  }));
  body.querySelectorAll('[data-buyship]').forEach(b => b.addEventListener('click', () => {
    const res = buyShip(b.dataset.buyship);
    if (!res.ok) toast(res.msg, 3000, 'warn');
    renderPanel();
  }));
  body.querySelectorAll('[data-selectship]').forEach(b => b.addEventListener('click', () => {
    selectShip(b.dataset.selectship); renderPanel();
  }));
  body.querySelectorAll('[data-sellship]').forEach(b => b.addEventListener('click', () => {
    const res = sellShip(b.dataset.sellship);
    if (!res.ok) toast(res.msg, 3000, 'warn');
    renderPanel();
  }));
  const rf = body.querySelector('[data-act="refill"]');
  if (rf) rf.addEventListener('click', () => { refillAmmo(); renderPanel(); });
  const mk = body.querySelector('[data-act="medkit"]');
  if (mk) mk.addEventListener('click', () => { useMedkit(); renderPanel(); });
  const rp = body.querySelector('[data-act="repair"]');
  if (rp) rp.addEventListener('click', () => { repairShip(); renderPanel(); });
  const fu = body.querySelector('[data-act="refuel"]');
  if (fu) fu.addEventListener('click', () => { refuelFromInventory(); renderPanel(); });
}

// ---------------- ДІАЛОГИ ----------------
export function showDialog(d) {
  $('dialog-name').textContent = d.title || '';
  $('dialog-text').textContent = d.text || '';
  const box = $('dialog-actions');
  box.innerHTML = '';
  for (const a of (d.actions || [{ label: 'Закрити', act: 'close' }])) {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = a.label;
    b.addEventListener('click', () => { closeDialog(); Bus.emit('dialog-action', a); });
    box.appendChild(b);
  }
  $('dialog').classList.remove('hidden');
}
export function closeDialog() { $('dialog').classList.add('hidden'); }

// ---------------- Мобільне керування ----------------
export const TouchState = { move: { x: 0, y: 0 }, thrust: false, boost: false, fire: false, interact: false, ap: false, sword: false };

export function setupTouch(onPanel) {
  document.body.classList.add(IS_TOUCH ? 'is-touch' : 'is-desktop');
  if (!IS_TOUCH) return;
  const joy = $('joystick'), knob = $('joy-knob');
  let joyId = null;
  const setKnob = (dx, dy, R) => {
    const len = Math.hypot(dx, dy);
    const k = len > R ? R / len : 1;
    knob.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
  };
  const joyMove = (e) => {
    for (const t of e.touches) {
      if (t.identifier !== joyId) continue;
      const rect = joy.getBoundingClientRect();
      const R = rect.width * 0.5 - 8;
      const dx = t.clientX - (rect.left + rect.width / 2);
      const dy = t.clientY - (rect.top + rect.height / 2);
      const len = Math.hypot(dx, dy);
      setKnob(dx, dy, R);
      // мертва зона в центрі + плавний набір відхилення (максимум 1) —
      // джойстик не «смикане» курс при легкому дотику
      const dead = rect.width * 0.09;
      const gain = len <= dead ? 0 : Math.min(1, (len - dead) / (R - dead));
      const ang = len > 0.001 ? Math.atan2(dy, dx) : 0;
      TouchState.move.x = Math.cos(ang) * gain;
      TouchState.move.y = Math.sin(ang) * gain;
    }
  };
  joy.addEventListener('touchstart', (e) => {
    // перехоплення у будь-який момент: новий палець одразу керує
    joyId = e.changedTouches[0].identifier;
    joyMove(e);
    e.preventDefault();
  }, { passive: false });
  joy.addEventListener('touchmove', joyMove, { passive: false });
  const joyEnd = (e) => {
    // гасимо рух ТІЛЬКИ якщо відпустили саме палець джойстика
    if (e.changedTouches.length && joyId !== null &&
        ![...e.changedTouches].some(t => t.identifier === joyId)) return;
    joyId = null; TouchState.move.x = 0; TouchState.move.y = 0; setKnob(0, 0);
  };
  joy.addEventListener('touchend', joyEnd);
  joy.addEventListener('touchcancel', joyEnd);

  document.querySelectorAll('.tbtn[data-act]').forEach(b => {
    const act = b.dataset.act;
    const on = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (act === 'thrust') TouchState.thrust = true;
      if (act === 'fire') TouchState.fire = true;
      if (act === 'interact') TouchState.interact = true;
      // v19: МЕЧ — одноразовий замах на натискання
      if (act === 'sword') TouchState.sword = true;
    };
    const off = (e) => {
      if (e.cancelable) e.preventDefault();
      if (act === 'thrust') TouchState.thrust = false;
      if (act === 'fire') TouchState.fire = false;
      if (act === 'interact') TouchState.interact = false;
    };
    b.addEventListener('touchstart', on, { passive: false });
    b.addEventListener('touchend', off);
    b.addEventListener('touchcancel', off);
    // АВТОПІЛОТ — перемикач: тільки touchstart (синтетичний click після
    // дотику інакше перемкнув би двічі)
    if (act === 'ap') {
      b.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        TouchState.ap = !TouchState.ap;
        b.classList.toggle('on', TouchState.ap);
      }, { passive: false });
    }
    // v19: ФОНАРИК — перемикач ліхтарика (тільки поверхня)
    if (act === 'torch') {
      b.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const iw = window.__isoWorld;
        if (iw && iw.toggleTorch) iw.toggleTorch();
        b.classList.toggle('on', !!(iw && iw.torch));
      }, { passive: false });
    }
    // v19: ТЕЛЕФОН — відкрити панель телефона (місто/місця/таксі/сюжет)
    if (act === 'phone') {
      b.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onPanel('phone');
      }, { passive: false });
    }
  });
  document.querySelectorAll('.tbtn-sm[data-panel]').forEach(b => {
    b.addEventListener('click', () => onPanel(b.dataset.panel));
  });
}

export function touchMode(mode) {
  if (!IS_TOUCH) return;
  const ui = $('touch-ui');
  ui.classList.toggle('hidden', mode === 'menu');
  // v16: ТЯГА і АВТОПІЛОТ — тільки в космосі. У режимі Землі (поверхня)
  // вони не мають сенсу — ховаємо, лишаються ВОГОНЬ і ДІЯ
  const onSurface = mode === 'surface';
  const thrust = document.querySelector('.tbtn-thrust');
  const ap = document.querySelector('.tbtn-ap');
  if (thrust) thrust.classList.toggle('hidden', onSurface);
  if (ap) ap.classList.toggle('hidden', onSurface);
  // ВОГОНЬ потрібен і в космосі (лазери), і на поверхні (бій)
  const fire = document.querySelector('.tbtn-fire');
  if (fire) fire.classList.remove('hidden');
  // v19: МЕЧ і ФОНАРИК — тільки на поверхні
  const sword = document.querySelector('.tbtn-sword');
  const torch = document.querySelector('.tbtn-torch');
  if (sword) sword.classList.toggle('hidden', !onSurface);
  if (torch) torch.classList.toggle('hidden', !onSurface);
  // v20: ТЕЛЕФОН — тільки на поверхні міста (у космосі кнопка не потрібна:
  // місто/місця/таксі є лише там). Клавіша P у космосі працює як і була.
  const phone = document.querySelector('.tbtn-phone');
  if (phone) phone.classList.toggle('hidden', !onSurface);
  // v20: висота кластера кнопок → CSS-змінна: альбом і чип погоди
  // стають ПІД кластером праворуч (ніколи не налізають на промпт [E])
  const vis = [...document.querySelectorAll('.tbtn')].filter(b => !b.classList.contains('hidden')).length;
  const rows = Math.max(1, Math.ceil(vis / 2));
  document.documentElement.style.setProperty('--tui-h', (rows * 50 + (rows - 1) * 8) + 'px');
}

// ---------------- Ініціалізація UI ----------------
export function initUI() {
  Bus.on('toast', (t) => toast(t.text, t.dur || 3600, t.cls || ''));
  // v28: 'state-changed' обробляється ОДНИМ слухачем у main.js (троттлінг 100 мс)
  // — раніше тут був другий слухач з hudUpdate(): подвійний перебір HUD щоразу.

  // ---------- стрічка підказок (v3: більше підказок) ----------
  const hintEl = $('hud-hint');
  if (hintEl) {
    let hintIdx = Math.floor(Math.random() * TIPS.length);
    const showHint = () => {
      hintEl.textContent = TIPS[hintIdx % TIPS.length];
      hintIdx++;
      hintEl.classList.remove('show');
      requestAnimationFrame(() => requestAnimationFrame(() => hintEl.classList.add('show')));
    };
    showHint();
    // рідко і ненав'язливо: гра — про споглядання, не про читання
    setInterval(() => {
      if (!$('hud').classList.contains('hidden')) showHint();
    }, 45000);
  }

  $('panel-close').addEventListener('click', closePanel);
  $('modal-close').addEventListener('click', hideModal);
  // v17: хрестик на досьє планети
  const piClose = $('pi-close');
  if (piClose) piClose.addEventListener('click', hidePlanetInfo);
  document.querySelectorAll('.ptab').forEach(b => b.addEventListener('click', () => {
    UI.currentTab = b.dataset.tab;
    openPanel(UI.currentTab);
  }));
  $('hud-menu-btn').addEventListener('click', () => Bus.emit('open-menu'));

  // v8: ПОВНИЙ ЕКРАН — розгорнути/згорнути (мобайл і десктоп)
  const fsBtn = $('hud-fullscreen');
  if (fsBtn) {
    fsBtn.addEventListener('click', () => {
      const d = document.documentElement;
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        const req = d.requestFullscreen || d.webkitRequestFullscreen;
        if (req) { try { req.call(d); } catch (e) { toast('ПОВНИЙ ЕКРАН НЕДОСТУПНИЙ', 1800); } }
      } else {
        const ex = document.exitFullscreen || document.webkitExitFullscreen;
        if (ex) ex.call(document);
      }
    });
    document.addEventListener('fullscreenchange', () => {
      const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
      fsBtn.textContent = on ? 'ЗГОРНУТИ' : 'ЕКРАН';
    });
  }

  const mw = $('music-widget');
  mw.addEventListener('click', () => {
    if (!UI.audio) return;
    const on = UI.audio.toggleMusic();
    mw.classList.toggle('off', !on);
    toast(on ? 'АЛЬБОМ ГРАЄ — LAVANDA SPACE MUSIC' : 'АЛЬБОМ ТИХИЙ', 1600);
  });
  mw.classList.toggle('off', !UI.audio?.musicOn);

  $('btn-new').addEventListener('click', () => UI.cb.newGame());
  $('btn-continue').addEventListener('click', () => UI.cb.continueGame());
  $('btn-resume').addEventListener('click', () => UI.cb.resume());
  $('btn-settings').addEventListener('click', () => showSettings());
  $('btn-help').addEventListener('click', () => showHelp());

  setupTouch((tab) => openPanel(tab));
}
