// ============================================================
// LEGEND.SPACE — головний модуль: заставка, запуск, режими, цикл
// ============================================================
import { G, Bus, save, loadGame, newGame, hasSave, planetById, gain, pay, invCount,
         activateSide, tryCompleteSide, mainStage, suitMax, chooseEnding,
         acceptCityQuest, completeCityQuest, acceptPassenger,
         nasaAccept, nasaComplete, onLanded, shipFuelMax, shipHullMax,
         sideDialog, joinWarSide, leaveWarSide, mathAnswer, completeMemoryQuest, collectMemory } from './systems.js';
import { UI, initUI, showLoading, setLoading, hideLoading, showMenu, hideMenu,
         toast, hudUpdate, hudSpeed, openPanel, closePanel, panelOpen, dialogOpen,
         closeDialog, showDialog, hideModal, touchMode, IS_TOUCH, openApPicker,
         showPlanetInfo, hidePlanetInfo, planetInfoOpen } from './ui.js';
import { SpaceWorld } from './space.js';
import { IsoWorld } from './iso.js';
import { PLANETS, SIDE_QUESTS } from './data.js';
import { AudioManager } from './audio.js';
import { MAIN_QUEST } from './data.js';
import { instAction } from './interiors.js';
// v29 СЮЖЕТ «СЕРЦЕ КОСМОСУ»: розгалужені діалоги, головоломки, детективи, події
import { storyAction } from './story.js';

// ---------------- WebGL ----------------
function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

if (!webglAvailable()) {
  document.getElementById('loading').innerHTML =
    '<div class="load-brand">LEGEND<span class="load-accent">.SPACE</span></div>' +
    '<div class="load-status">WEBGL НЕДОСТУПНИЙ — ГРА ПОТРЕБУЄ СУЧАСНИЙ БРАУЗЕР</div>';
  throw new Error('WebGL unavailable');
}

// ---------------- об'єкти гри ----------------
const audio = new AudioManager();
UI.audio = audio;

const space = new SpaceWorld();
const iso = new IsoWorld();
window.__space = space;          // доступ для тестів/налагодження
window.__isoWorld = iso;
window.__bus = Bus;              // тести: штучна посадка/події
window.__planets = PLANETS;

const $ = (id) => document.getElementById(id);

let paused = false;
let elapsed = 0;

// ---------------- СТАРТОВА ЗАСТАВКА (IBONARIUM GAMEWORKS) ----------------
// Логотип студії + назва гри LEGEND.SPACE. Світ будується ПАРалельно
// (за заставкою вже крутиться живий космос), перший клік/клавіша
// відкриває меню. Якщо світ ще не готовий — показуємо екран завантаження.
let splashDone = false;
let bootDone = false;

function finishSplashToMenu() {
  hideLoading();
  showMenu(false);
}

function dismissSplash() {
  if (splashDone) return;
  splashDone = true;
  const sp = $('splash');
  if (!sp) { if (bootDone) finishSplashToMenu(); return; }
  sp.classList.add('splash-out');
  setTimeout(() => {
    sp.classList.add('hidden');
    if (!bootDone) { showLoading(); return; }   // світ ще збираємо
    // v17: якщо гравець уже стартував гру — не піднімаємо меню поверх;
    // тільки прибираємо екрани. Меню — лише якщо гра ще не починалась.
    hideLoading();
    if (G.loc.mode === 'menu') showMenu(false);
  }, 520);
}

function initSplash() {
  const sp = $('splash');
  if (!sp) return;
  sp.addEventListener('click', dismissSplash);
  window.addEventListener('keydown', dismissSplash);
  const btn = document.getElementById('splash-start');
  if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); dismissSplash(); });
}

// ---------------- клас режиму поверхні (захист рамки кабіни) ----------------
// v16: body.mode-surface — головний вимикач фрейма кабіни. У режимі
// Землі рамка НІКОЛИ не показується (перевіряється у Cockpit.setVisible)
function setModeSurfaceClass(on) {
  document.body.classList.toggle('mode-surface', !!on);
}

// ---------------- діалогові дії ----------------
Bus.on('dialog', (d) => showDialog(d));

Bus.on('dialog-action', (a) => {
  if (a.act === 'close') return;
  if (a.act === 'exit-surface') { leaveSurface(); return; }
  if (a.act === 'accept-side') { activateSide(a.data); return; }
  // ---------- v21: війна Беллума, математика Оракула, спогади Силленціуму ----------
  if (a.act === 'join-war') {
    const name = joinWarSide(a.data);
    showDialog({ title: 'ВИ У БОЮ', text: `Ти в строю ${name}. Ворог падає — вулиці відповідають. Воюй МЕЧЕМ [G] або ВОГНЕМ [Пробіл], тримай фронт.`, actions: [{ label: 'У бій', act: 'close' }] });
    return;
  }
  if (a.act === 'leave-war') { leaveWarSide(); showDialog({ title: 'ДЕЗЕРТИР', text: 'Ти вийшов зі строю. Обидва фронти запам’ятали це мовчки.', actions: [{ label: 'Гаразд', act: 'close' }] }); return; }
  if (a.act === 'math-answer') {
    const res = mathAnswer(a.data.qid, a.data.pick, a.data.ok);
    if (res) showDialog(res);
    return;
  }
  if (a.act === 'retry-math') {
    const q = SIDE_QUESTS.find(x => x.id === a.data);
    const pl = planetById(q ? q.planet : 'logica_oracle');
    const dlg = pl ? sideDialog(pl.id) : null;
    if (dlg) showDialog(dlg);
    return;
  }
  if (a.act === 'complete-memory') {
    const res = completeMemoryQuest();
    if (res) showDialog(res);
    return;
  }
  if (a.act === 'collect-memory') {
    const res = collectMemory(a.data);
    if (res) {
      showDialog({ title: 'СПОГАД ЗБЕРЕЖЕНО', text: res.all
        ? `Архів зібрано повністю (${res.n}/5). Повернись до Архіваріуса Тиші на МОНУМЕНТІ — він віддасть Ключ XIII.`
        : `Монумент віддав спогад (${res.n}/5). Наступний чекає на іншій планеті Силленціуму.`, actions: [{ label: 'Закрити', act: 'close' }] });
    } else {
      toast('Цей монумент уже віддав свій спогад', 2400, 'info');
    }
    return;
  }
  if (a.act === 'accept-cq') { acceptCityQuest(a.data.planetId, a.data.key); return; }
  if (a.act === 'complete-cq') {
    const res = completeCityQuest(a.data.planetId, a.data.key);
    if (res) showDialog({ title: 'Завдання міста', text: res.msg, actions: [{ label: 'Гаразд', act: 'close' }] });
    return;
  }
  if (a.act === 'accept-taxi') {
    const res = acceptPassenger(a.data);
    if (!res.ok) showDialog({ title: 'Таксі', text: res.msg, actions: [{ label: 'Гаразд', act: 'close' }] });
    return;
  }
  if (a.act === 'nasa-accept') { nasaAccept(); return; }
  if (a.act === 'nasa-complete') {
    const res = nasaComplete();
    if (res) showDialog(res);
    return;
  }
  if (a.act === 'open-trade') { openPanel('trade'); return; }
  if (a.act === 'open-ships') { openPanel('ships'); return; }
  if (a.act === 'open-arsenal') { openPanel('arsenal'); return; }
  // ---------- дії інституцій (таверна, клініка, майстерня...) ----------
  if (a.act.startsWith('inst-')) { instAction(a.act, a.data || {}); return; }
  if (a.act === 'station-refuel') {
    const missing = shipFuelMax() - G.ship.fuel;
    if (missing <= 1) { toast('Бак повний', 2000); return; }
    const cost = Math.ceil(missing * 2.2);
    if (!pay({ coins: cost })) { toast(`ЗАПРАВКА КОШТУЄ ${cost} МОНЕТ`, 3000, 'warn'); return; }
    G.ship.fuel = shipFuelMax();
    toast(`ЗАПРАВКА: +${Math.round(missing)} палива — ${cost} монет`, 3200, 'good');
    return;
  }
  if (a.act === 'station-repair') {
    const missing = shipHullMax() - G.ship.hp;
    if (missing <= 1) { toast('Корпус у цілості', 2000); return; }
    const cost = Math.ceil(missing * 2.6);
    if (!pay({ coins: cost })) { toast(`РЕМОНТ КОШТУЄ ${cost} МОНЕТ`, 3000, 'warn'); return; }
    G.ship.hp = shipHullMax();
    toast(`КОРПУС ВІДРЕМОНТОВАНО — ${cost} монет`, 3200, 'good');
    return;
  }
  if (a.act === 'station-undock') { space.extras.undock(); return; }
  if (a.act === 'choose-ending') {
    const e = chooseEnding(a.data);
    showDialog({
      title: 'ФІНАЛ: ' + e.title,
      text: e.desc + '\n\nКоординати Землі відкриті. Шукайте приховане призначення на мапі [M] — під площиною галактик.',
      actions: [{ label: 'Рейс додому', act: 'close' }],
    });
    return;
  }
  if (a.act === 'complete-side') {
    const res = tryCompleteSide(a.data);
    if (res) showDialog({ title: 'Здавання завдання', text: res.msg, actions: [{ label: 'Гаразд', act: 'close' }] });
    return;
  }
  // ---------- v29 СЮЖЕТ: розгалужені діалоги, пазли, детективи, події ----------
  if (a.act && a.act.startsWith('st-')) { storyAction(a); return; }
});

Bus.on('open-menu', () => openMenu(true));
// v28 ПЕРФОРМАНС: 'state-changed' мав ДВА слухачі з hudUpdate() (тут і в
// ui.js initUI) — при неперервних подіях (чорні діри/шторми б'ють щокадру)
// HUD перебудовував innerHTML 120 разів/с. Тепер: один слухач + брудний
// прапорець із флешем 100 мс — око не бачить, DOM живе спокійно.
let _hudDirty = false, _hudFlush = 0;
function hudSchedule() {
  _hudDirty = true;
  if (_hudFlush) return;
  _hudFlush = setTimeout(() => {
    _hudFlush = 0;
    if (_hudDirty) { _hudDirty = false; hudUpdate(); }
  }, 100);
}
Bus.on('state-changed', hudSchedule);
// миттєвий флаш при показі HUD (відкриття меню/панелей — свіжі дані одразу)
Bus.on('hud-show', () => { if (_hudFlush) { clearTimeout(_hudFlush); _hudFlush = 0; } _hudDirty = false; hudUpdate(); });

// v19: АВТОПІЛОТ — вибір цілі зі СПИСКУ ВСІХ ПЛАНЕТ
Bus.on('ap-select', () => {
  openApPicker((id) => space.startAutopilotTo(id));
});

// ---------------- v17: КОМП — досьє планети (клік/тап по планеті) ----------------
Bus.on('planet-info', (d) => showPlanetInfo(d));
Bus.on('planet-info-close', () => hidePlanetInfo());

// ----------------_callbacks UI----------------
UI.cb = {
  newGame: () => { startNewGame(); },
  continueGame: () => { continueGame(); },
  resume: () => { resumeGame(); },
  travel: (id) => { space.startJump(id); },
  emergencyJump: () => { space.emergencyJump(); },
  land: () => {},
};

Bus.on('land', (planetId) => enterSurface(planetId));
Bus.on('ship-changed', () => { try { space.applyShipModel(G.ship.model); } catch (e) {} });
Bus.on('station-menu', (st) => {
  showDialog({
    title: st.name,
    text: 'Маніпулятори станції міцно тримають LEGEND-01. Сервіси стикувального вузла відкриті.',
    actions: [
      { label: 'ТОРГІВЛЯ', act: 'open-trade' },
      { label: 'ЗАПРАВКА (повний бак)', act: 'station-refuel' },
      { label: 'РЕМОНТ (повний корпус)', act: 'station-repair' },
      { label: "ШИП'ЯРД СТАНЦІЇ", act: 'open-ships' },
      { label: 'ВІДСТИКУВАТИСЬ', act: 'station-undock' },
    ],
  });
});

// ---------------- режими ----------------
function startNewGame() {
  newGame();
  G.loc.mode = 'space';
  G.loc.planet = 'vesper_nova';
  G.player.hpMax = suitMax();
  G.player.hp = G.player.hpMax;
  try { audio.startWorld(); } catch (e) { /* музика підхопиться після жесту */ }
  paused = false;
  enterSpaceMode(true);
  hideMenu();
  toast('ЛЕГЕНД-01 · 2479 РІК · ДЕВ’ЯТЬ ГАЛАКТИК ЧЕКАЮТЬ. ВІДКРИЙТЕ МАПУ [M]', 6200);
  setTimeout(() => toast('СЮЖЕТ: «Перший сигнал» — приземліться на Новій Прайм і доповідьте командиру Роуену', 7000, 'good'), 2600);
  setTimeout(() => toast('«ЗЕМЛЯ ІСНУЄ. НЕКСУС ПОЛАМАНО. ШІСТЬ КЛЮЧІВ. ДЕВ’ЯТЬ ГАЛАКТИК. ЗНАЙДІТЬ ОРІДЖИН»', 7000, ''), 9800);
}

function continueGame() {
  if (!loadGame()) return;
  try { audio.startWorld(); } catch (e) { /* музика підхопиться після жесту */ }
  paused = false;
  if (G.loc.mode === 'surface') {
    enterSurfaceModeFromSave();
  } else {
    G.loc.mode = 'space';
    enterSpaceMode(false);
  }
  hideMenu();
}

function enterSpaceMode(fresh) {
  paused = false;
  setModeSurfaceClass(false);   // v16: повернулись у космос — рамку можна
  document.getElementById('iso-canvas').classList.add('hidden');
  document.getElementById('space-canvas').classList.remove('hidden');
  if (fresh) space.spawnDefault();
  else space.placeNearPlanet(G.loc.planet, 2.8);
  document.getElementById('hud').classList.remove('hidden');
  touchMode('space');
  hudUpdate();
}

function enterSurface(planetId) {
  G.loc.mode = 'surface';
  G.loc.planet = planetId;
  hidePlanetInfo();   // v17: досьє не висить над містом
  setModeSurfaceClass(true);   // v16: блокуємо фрейм кабіни на рівні cockpit.js
  document.body.classList.remove('in-cockpit');   // на поверхні кабіни немає
  // v30: оверлей тріщин корпусу — лише для космосу; на поверхні ховаємо
  document.body.classList.remove('hull-glitch');
  const _hov = document.getElementById('hull-dmg');
  if (_hov) _hov.style.opacity = '0';
  if (space.cockpit) space.cockpit.setVisible(false);   // фрейм кабіни не висить над містом
  if (!G.loc.visited.includes(planetId)) G.loc.visited.push(planetId);
  G.stats.landed++;
  onLanded(planetId);   // таксі-пасажири: доставка + visit-квести
  G.player.hpMax = suitMax();
  iso.enter(planetId);
  document.getElementById('space-canvas').classList.add('hidden');
  document.getElementById('iso-canvas').classList.remove('hidden');
  touchMode('surface');
  hudUpdate();
  save();
}

function enterSurfaceModeFromSave() {
  setModeSurfaceClass(true);   // v16: блокуємо фрейм кабіни на рівні cockpit.js
  if (space.cockpit) space.cockpit.setVisible(false);   // фрейм кабіни не висить над містом
  iso.enter(G.loc.planet);
  document.getElementById('space-canvas').classList.add('hidden');
  document.getElementById('iso-canvas').classList.remove('hidden');
  document.getElementById('hud').classList.remove('hidden');
  touchMode('surface');
  hudUpdate();
}

function leaveSurface() {
  iso.exit();
  G.loc.mode = 'space';
  setModeSurfaceClass(false);   // v16: космос — рамка знову доступна
  document.getElementById('iso-canvas').classList.add('hidden');
  document.getElementById('space-canvas').classList.remove('hidden');
  space.placeNearPlanet(G.loc.planet, 3.2);
  space.shipVel.set(0, 6, 0);
  touchMode('space');
  hudUpdate();
  save();
}

function openMenu(fromGame) {
  paused = true;
  showMenu(fromGame);
}

function resumeGame() {
  paused = false;
  hideMenu();
  document.getElementById('hud').classList.remove('hidden');
  touchMode(G.loc.mode === 'surface' ? 'surface' : 'space');
  hudUpdate();
}

// ---------------- клавіатура ----------------
window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();

  // меню
  const menuVisible = !document.getElementById('menu').classList.contains('hidden');
  if (menuVisible) {
    if (code === 'KeyN') startNewGame();
    else if (code === 'KeyC') { if (paused) resumeGame(); else if (hasSave()) continueGame(); }
    else if (code === 'KeyS') showSettings();
    else if (code === 'KeyH') showHelp();
    return;
  }

  if (code === 'Escape') {
    if (planetInfoOpen()) { hidePlanetInfo(); return; }   // v17: спершу ховаємо досьє
    if (dialogOpen()) { closeDialog(); Bus.emit('dialog-action', { act: 'close' }); }
    else if (!$('modal').classList.contains('hidden')) hideModal();
    else if (panelOpen()) closePanel();
    else openMenu(true);
    return;
  }

  if (paused) return;

  // панелі
  if (code === 'KeyM') { UI.currentTab === 'map' && panelOpen() ? closePanel() : openPanel('map'); return; }
  if (code === 'KeyT') { UI.currentTab === 'trade' && panelOpen() ? closePanel() : openPanel('trade'); return; }
  if (code === 'KeyI') { UI.currentTab === 'inv' && panelOpen() ? closePanel() : openPanel('inv'); return; }
  if (code === 'KeyQ') { UI.currentTab === 'quests' && panelOpen() ? closePanel() : openPanel('quests'); return; }
  if (code === 'KeyU') { UI.currentTab === 'ship' && panelOpen() ? closePanel() : openPanel('ship'); return; }
  if (code === 'KeyY') { UI.currentTab === 'ships' && panelOpen() ? closePanel() : openPanel('ships'); return; }
  if (code === 'KeyP') { UI.currentTab === 'phone' && panelOpen() ? closePanel() : openPanel('phone'); return; }   // v19: ТЕЛЕФОН
  if (code === 'KeyO') { UI.currentTab === 'profile' && panelOpen() ? closePanel() : openPanel('profile'); return; }
  if (code === 'KeyK') { UI.currentTab === 'codex' && panelOpen() ? closePanel() : openPanel('codex'); return; }

  // взаємодія
  if (code === 'KeyE') {
    if (G.loc.mode === 'space') space.handleKeyE();
    else if (G.loc.mode === 'surface') iso.tryInteract();
  }
  // v19: ліхтарик на поверхні планет
  if (code === 'KeyL' && G.loc.mode === 'surface') iso.toggleTorch();
  // v19: меч — ближній бій (банди в місті)
  if (code === 'KeyG' && G.loc.mode === 'surface') iso.trySword();
  // автопілот: мандруй і насолоджуйся космосом (R → список планет)
  if (code === 'KeyR' && G.loc.mode === 'space') space.toggleAutopilot();
});

// ---------------- запуск ----------------
async function boot() {
  showLoading();
  setLoading(0.06, 'ПРОБУДЖЕННЯ ВСЕСВІТУ');
  initUI();
  initSplash();   // v16: заставка IBONARIUM GAMEWORKS → LEGEND.SPACE

  setLoading(0.1, 'ЗБИРАЄМО КОРАБЕЛЬ');
  await new Promise(r => setTimeout(r, 60));

  space.init(document.getElementById('space-canvas'), (p, s) => setLoading(p, s));
  setLoading(1, 'ГОТОВО');

  // перший рендер — живий космос уже за заставкою
  space.spawnDefault();

  bootDone = true;
  // v17: якщо гравець уже встиг стартувати гру (СТАРТ → НОВА ГРА до
  // завершення збірки) — не піднімаємо меню поверх гри, лише прибираємо
  // екран завантаження. Меню — тільки коли гра ще й не починалась.
  if (splashDone) {
    hideLoading();
    if (G.loc.mode === 'menu') showMenu(false);
  }
  // інакше: заставка чекає кліку — меню відкриється з dismissSplash()

  // автозбереження
  setInterval(() => { if (G.ready && G.loc.mode !== 'menu') save(); }, 30000);
}

// ---------------- головний цикл ----------------
let last = performance.now();
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;

  const menuVisible = !document.getElementById('menu').classList.contains('hidden');

  if (G.loc.mode === 'surface') {
    iso.update(paused || menuVisible ? 0.0001 : dt);
  } else {
    space.frozen = paused || menuVisible;
    space.update(paused || menuVisible ? dt * 0.25 : dt, elapsed);
  }
}

boot().then(() => {
  loop();
});

// маленький дебаг-хендл (як у SPACE-STUDIES)
window.LEGENDA = { G, space, iso, audio };
