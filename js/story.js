// ============================================================
// LEGEND.SPACE — v29 «СЕРЦЕ КОСМОСУ»: сюжетний рушій.
// Розгалужені діалоги (голоси галактик), загадники, архівні
// термінали з головоломками, інформатори + детективні справи,
// сюжетні ланцюги з вибором, події прибуття.
// Нічого не міняє у збереженні: усі стани — у G.flags.
// ============================================================
import { G, Bus, save, gain, addXp, addInv, invCount, removeInv, planetById } from './systems.js';
import { showDialog, toast } from './ui.js';
import { GOODS } from './data.js';
import { RIDDLES, VOICES, CHAINS, CASES, EVENTS,
         TERMINAL_REWARDS, TERMINAL_FINAL,
         RIDDLER_NAMES, INFORMANT_NAMES, CODER_NAMES, INFORMANT_IDLE } from './storydata.js';

// ---------------- детерміновані генератори ----------------
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------- прапорці (все у G.flags — сейв сумісний) ----------------
function F(k) { return G.flags ? G.flags[k] : undefined; }
function setF(k, v) { if (!G.flags) G.flags = {}; G.flags[k] = v; save(); }

// ---------------- типи сюжетних NPC ----------------
export const STORY_NPC_KINDS = ['riddler', 'coder', 'informant', 'lore', 'chain', 'detective'];
export const STORY_PROMPTS = {
  riddler: (n) => `ЗАГАДКА · ${n.name}`,
  coder: () => 'АРХІВНИЙ ТЕРМІНАЛ · ГОЛОВОЛОМКА',
  informant: () => 'РОЗПИТАТИ ІНФОРМАТОРА',
  lore: (n) => `Говорити · ${n.name}`,
  chain: (n) => `ІСТОРІЯ · ${n.name}`,
  detective: (n) => `ДЕТЕКТИВ · ${n.name}`,
};
// label: string — сталі підпис, null — використати n.name
export const STORY_LABELS = {
  riddler: 'ЗАГАДНИК', coder: 'АРХІВНИЙ КОДЕР', informant: 'ІНФОРМАТОР',
  lore: null, chain: null, detective: null,
};
export const STORY_MARKS = { riddler: '?', coder: '?', informant: '?', detective: '!', lore: '…', chain: '!' };

// ---------------- останній співрозмовник (для «спробувати ще») ----------------
let _ctx = null;   // { world, npc }

// ============================================================
// СПАВН СЮЖЕТНИХ NPC У МІСТІ (викликається з iso.js — ПІСЛЯ
// розмітки solid, щоб блоковані тайли вже були відомі)
// ============================================================
// пошук вільної точки спіраллю: не в будівлі, не в горі/воді,
// ≥2.4 від центру взаємодії будь-якої будівлі (інакше при однаковій
// дистанції E відкривав будівлю замість NPC), ≥1.4 від інших NPC
function findFreeSpot(world, x0, y0, taken = []) {
  const xi = Math.round(x0), yi = Math.round(y0);
  for (let rr = 0; rr <= 12; rr++) {
    for (let dx = -rr; dx <= rr; dx++) for (let dy = -rr; dy <= rr; dy++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
      const x = xi + dx, y = yi + dy;
      if (x < 4 || y < 4 || x > 215 || y > 215) continue;
      const fx = x + 0.5, fy = y + 0.5;
      try { if (world.blocked(fx, fy)) continue; } catch (e) { /* до першої розмітки — пропускаємо перевірку */ }
      const tt = world.tileAt ? world.tileAt(x, y) : 0;
      if (tt === 1 || tt === 2) continue;
      let ok = true;
      for (const b of world.buildings) {
        if (Math.hypot(fx - b.x - 0.5, fy - b.y - 0.5) < 2.4) { ok = false; break; }
      }
      if (!ok) continue;
      for (const s of taken) { if (Math.hypot(fx - s.x, fy - s.y) < 2.6) { ok = false; break; } }
      if (!ok) continue;
      for (const n of world.npcs) {
        if (Math.hypot(fx - n.x, fy - n.y) < 1.4) { ok = false; break; }
      }
      if (ok) return { x: fx, y: fy };
    }
  }
  return { x: x0, y: y0 };
}

export function spawnStoryNpcs(world, p, rnd, anchors) {
  if (!p || p.hidden) return;
  const { px, py, plazaC } = anchors;
  const rng = mulberry(hashStr(p.id) ^ 0x5709);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const taken = [];
  const push = (kind, name, x0, y0, extra) => {
    const s = findFreeSpot(world, x0, y0, taken);
    taken.push(s);
    world.npcs.push(Object.assign({ kind, name, x: s.x, y: s.y, color: '#ffd76e' }, extra || {}));
  };
  // 1) Загадник — у кожному світі
  push('riddler', pick(RIDDLER_NAMES), px - 6.5, py + 4.5, {});
  // 2) Архівний кодер — у кожному світі
  push('coder', pick(CODER_NAMES), px + 6.5, py + 3.5, {});
  // 3) Інформатор — у кожному світі (улики детективних справ)
  push('informant', pick(INFORMANT_NAMES), plazaC ? plazaC.x + 3.5 : px + 8.5, plazaC ? plazaC.y - 3.5 : py - 6.5, {});
  // 4) Голос галактики — на призначеній планеті
  const voice = VOICES[p.galaxy];
  if (voice && voice.planet === p.id) {
    push('lore', voice.npc.name, plazaC ? plazaC.x - 4.5 : px - 8.5, plazaC ? plazaC.y + 3.5 : py - 6.5, {});
  }
  // 5) Квестодавець сюжетного ланцюга
  const chain = CHAINS.find(c => c.planet === p.id);
  if (chain) {
    push('chain', chain.giver.name, plazaC ? plazaC.x + 4.5 : px + 8.5, plazaC ? plazaC.y + 3 : py + 5.5, { chainId: chain.id });
  }
  // 6) Детектив — на старті справи
  const caseDef = CASES.find(c => c.planet === p.id);
  if (caseDef) {
    push('detective', caseDef.detective.name, plazaC ? plazaC.x - 3.5 : px - 9, plazaC ? plazaC.y - 4.5 : py + 6.5, { caseId: caseDef.id });
  }
}

// ============================================================
// ДИСПЕТЧЕР РОЗМОВИ (викликається з iso.js tryInteract)
// ============================================================
export function storyTalk(world, n) {
  const p = world.planet;
  _ctx = { world, npc: n };
  switch (n.kind) {
    case 'riddler': riddlerDialog(world, n); break;
    case 'coder': coderDialog(world, n); break;
    case 'informant': informantDialog(world, n); break;
    case 'lore': voiceDialog(world, n); break;
    case 'chain': chainDialog(world, n); break;
    case 'detective': detectiveDialog(world, n); break;
  }
}

// ---------------- роздати контекст для «спробувати ще» ----------------
function talkAgain(kind) {
  if (_ctx && _ctx.world && _ctx.npc && _ctx.npc.kind === kind) return _ctx;
  const w = window.__isoWorld;
  if (!w || !w.planet) return null;
  const npc = (w.npcs || []).find(x => x.kind === kind);
  return npc ? { world: w, npc } : null;
}

// ============================================================
// 1) ЗАГАДНИК — серії з 3 загадок на світ
// ============================================================
function riddlerDialog(world, n) {
  const p = world.planet;
  const row = F('rid_' + p.id) || 0;
  if (row >= RIDDLES_PER_WORLD) {
    showDialog({ title: n.name, text: '«Усі три загадки цього світу розгадано. Печать мудрості — твоя. У кожному іншому світі сидить мій брат або сестра — і там свої загадки.»', actions: [{ label: 'Прощавай', act: 'close' }] });
    return;
  }
  const rng = mulberry(hashStr(p.id + 'rid' + row));
  const r = RIDDLES[Math.floor(rng() * RIDDLES.length)];
  const order = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  showDialog({
    title: `${n.name} · загадка ${row + 1} з ${RIDDLES_PER_WORLD}`,
    text: `«${r.q}»`,
    actions: order.map(oi => ({ label: r.opts[oi], act: 'st-riddle', data: { pid: p.id, ok: oi === r.ok, row, fail: r.fail } })),
  });
}
const RIDDLES_PER_WORLD = 3;

// ============================================================
// 2) АРХІВНИЙ ТЕРМІНАЛ — 3 рівні головоломок на світ
// ============================================================
const SYMS = ['★', '▲', '●', '■', '≈', '✦'];
const SYM_NAMES = ['ЗІРКА', 'ТРИКУТНИК', 'КОЛО', 'КВАДРАТ', 'ХВИЛЯ', 'КРИШТАЛЬ'];

function makeTerminalPuzzle(pid, slot) {
  const rng = mulberry(hashStr(pid + 'pz' + slot) ^ 0xC0DE);
  if (slot === 0) {
    // lights: з нульової панелі робимо 5 різних кліків → гарантовано розв'язно
    const cells = new Array(9).fill(false);
    const picks = [];
    while (picks.length < 5) {
      const i = Math.floor(rng() * 9);
      if (!picks.includes(i)) picks.push(i);
    }
    for (const i of picks) toggleLights(cells, i);
    return { type: 'lights', title: 'Мережа вогнів', intro: 'Захист архіву — панель 3×3. Клік по вогню перемикає його і чотирьох сусідів. ЗАВДАННЯ: погасити всі вогні.', cells };
  }
  if (slot === 1) {
    const d1 = 1 + Math.floor(rng() * 9);
    const d2 = Math.floor(rng() * 10);
    const d3 = Math.floor(rng() * 10);
    const d4 = Math.floor(rng() * 10);
    const sum = d1 + d2 + d3 + d4;
    const parity = d4 % 2 === 0 ? 'парна' : 'непарна';
    return {
      type: 'code', title: 'Код-замок архіву',
      intro: `Чотири цифри. Підказки на корпусі терміналу:\n— перша цифра: ${d1}\n— сума всіх чотирьох цифр: ${sum}\n— остання цифра: ${parity}\n\nЛогіка відкриє замок швидше за перебір.`,
      solution: `${d1}${d2}${d3}${d4}`,
    };
  }
  // slot 2 — послідовність із 5 з 6 символів
  const idx = [0, 1, 2, 3, 4, 5];
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  const chosen = idx.slice(0, 5);
  const names = chosen.map(i => SYM_NAMES[i]).join(' → ');
  return {
    type: 'seq', title: 'Послідовність знаків',
    intro: `Захист приймає знаки в правильному порядку.\nПорядок записано в архіві: ${names}.`,
    symbols: SYMS.slice(), order: chosen,
  };
}

function toggleLights(cells, i) {
  const r = Math.floor(i / 3), c = i % 3;
  const flip = (rr, cc) => { if (rr >= 0 && rr < 3 && cc >= 0 && cc < 3) cells[rr * 3 + cc] = !cells[rr * 3 + cc]; };
  flip(r, c); flip(r - 1, c); flip(r + 1, c); flip(r, c - 1); flip(r, c + 1);
}

function coderDialog(world, n) {
  const p = world.planet;
  const cnt = F('hack_' + p.id) || 0;
  if (cnt >= 3) {
    showDialog({ title: n.name, text: '«Архів цього міста розблоковано повністю. Дані викурені, нагороду видано. У сусідніх світах — свої термінали і свої замки.»', actions: [{ label: 'Гаразд', act: 'close' }] });
    return;
  }
  const names = ['МЕРЕЖУ ВОГНІВ', 'КОД-ЗАМОК', 'ПОСЛІДОВНІСТЬ ЗНАКІВ'];
  showDialog({
    title: n.name,
    text: `Архівний термінал цього світу тримає давня система захисту.\n\nРівень ${cnt + 1} з 3: розблокувати ${names[cnt]}.\nНагорода зростає з кожним рівнем, а повне розблокування дає бонус.`,
    actions: [
      { label: `Спробувати рівень ${cnt + 1}`, act: 'st-puzzle', data: { kind: 'terminal', pid: p.id, slot: cnt } },
      { label: 'Пізніше', act: 'close' },
    ],
  });
}

function terminalWin(pid, slot) {
  const rw = TERMINAL_REWARDS[Math.min(slot, TERMINAL_REWARDS.length - 1)];
  gain({ coins: rw.coins, crystals: rw.crystals });
  addXp(rw.xp);
  const cnt = slot + 1;
  setF('hack_' + pid, cnt);
  let extra = '';
  if (cnt >= 3) {
    gain({ coins: TERMINAL_FINAL.coins, crystals: TERMINAL_FINAL.crystals });
    addXp(TERMINAL_FINAL.xp);
    extra = `\n\nАРХІВ ВІДКРИТО ПОВНІСТЮ — бонус: +${TERMINAL_FINAL.coins} монет, +${TERMINAL_FINAL.crystals} кристалів, +${TERMINAL_FINAL.xp} досвіду.`;
    toast('АРХІВ СВІТУ РОЗБЛОКОВАНО · усі 3 рівні', 4600, 'good');
  }
  showDialog({
    title: 'Архівний термінал',
    text: `Доступ отримано: +${rw.coins} монет, +${rw.crystals} кристалів, +${rw.xp} досвіду.${extra}\n\nТермінал: «Дані цього міста тепер твої. Кожен світ тримає свій замок — і жоден не схожий на інший.»`,
    actions: [{ label: 'Гаразд', act: 'close' }],
  });
}

// ============================================================
// 3) ІНФОРМАТОР — улики детективних справ / сплетні
// ============================================================
function clueCount(c) {
  let n = 0;
  for (let i = 0; i < c.steps.length; i++) if (F('cscl_' + c.id + '_' + i)) n++;
  return n;
}

function informantDialog(world, n) {
  const p = world.planet;
  // активна справа з кроком на цій планеті?
  for (const c of CASES) {
    const st = F('cs_' + c.id);
    if (st === undefined || st === 'done') continue;
    const num = Number(st);
    if (num >= c.steps.length) continue;
    const step = c.steps[num];
    if (step.planet !== p.id) continue;
    if (step.kind === 'puzzle') {
      showDialog({
        title: `${n.name} · інформатор`,
        text: step.npcLine + (step.puzzle && step.puzzle.intro ? '\n\n' + step.puzzle.intro : ''),
        actions: [
          { label: 'Запустити шифр', act: 'st-puzzle', data: { kind: 'case', cid: c.id } },
          { label: 'Пізніше', act: 'close' },
        ],
      });
    } else {
      showDialog({
        title: `${n.name} · інформатор`,
        text: step.npcLine,
        actions: [
          { label: 'Записати улику в досьє', act: 'st-case-clue', data: { cid: c.id } },
          { label: 'Пізніше', act: 'close' },
        ],
      });
    }
    return;
  }
  // справа готова до доповіді?
  const ready = CASES.find(c => { const st = F('cs_' + c.id); return st !== undefined && st !== 'done' && Number(st) >= c.steps.length; });
  if (ready) {
    showDialog({
      title: `${n.name} · інформатор`,
      text: `«Ти зібрав усе досьє. ${ready.detective.name} на ${planetById(ready.planet)?.name || ready.planet} чекає доповіді — назви підозрюваного в обличчя.»`,
      actions: [{ label: 'Зрозумів', act: 'close' }],
    });
    return;
  }
  // сплетні
  let hint = '';
  const pending = CASES.filter(c => F('cs_' + c.id) === undefined);
  if (pending.length && Math.random() < 0.75) {
    const c = pending[Math.floor(Math.random() * pending.length)];
    hint = `\n\nІ про серйозне: ${c.detective.name} на ${planetById(c.planet)?.name || c.planet} шукає помічника. Справа називається «${c.title}». Улики — в розмовах і замках. Я лише вухо, ти — рука.`;
  }
  showDialog({
    title: `${n.name} · інформатор`,
    text: INFORMANT_IDLE[Math.floor(Math.random() * INFORMANT_IDLE.length)] + hint,
    actions: [{ label: 'Дякую', act: 'close' }],
  });
}

function caseClueGain(c, num) {
  const step = c.steps[num];
  setF('cscl_' + c.id + '_' + num, 1);
  setF('cs_' + c.id, num + 1);
  const clues = clueCount(c);
  toast(`УЛИКА ЗАПИСАНА В ДОСЬЄ (${clues}/${c.steps.length})`, 3600, 'good');
  if (clues >= c.steps.length) toast('УСІ УЛИКИ ЗІБРАНО — доповідь детективу', 4200, 'good');
  showDialog({
    title: 'ДОСЬЄ · ' + c.title,
    text: (step.clue || 'Улику записано.') + `\n\nУлик зібрано: ${clues}/${c.steps.length}.`,
    actions: [{ label: 'До досьє (Q)', act: 'close' }],
  });
}

// ============================================================
// 4) ДЕТЕКТИВ — видача справи, статус, обвинувачення
// ============================================================
function detectiveDialog(world, n) {
  const c = CASES.find(x => x.id === n.caseId);
  if (!c) return;
  const st = F('cs_' + c.id);
  if (st === undefined) {
    showDialog({
      title: c.detective.name,
      text: c.intro,
      actions: [
        { label: 'Взяти справу', act: 'st-case-accept', data: { cid: c.id } },
        { label: 'Я подумаю', act: 'close' },
      ],
    });
    return;
  }
  if (st === 'done') {
    showDialog({ title: c.detective.name, text: '«Справу закрито, досьє підшито в панелі ЗАВДАННЯ [Q]. Якщо колись у цьому секторі знову пахне брехнею — я знаю, кому платити за нюх.»', actions: [{ label: 'Дякую', act: 'close' }] });
    return;
  }
  const num = Number(st);
  if (num >= c.steps.length) {
    const acc = c.accuse;
    showDialog({
      title: c.detective.name + ' · ОБВИНУВАЧЕННЯ',
      text: acc.text,
      actions: acc.suspects.map((s, i) => ({ label: s, act: 'st-accuse', data: { cid: c.id, idx: i } })),
    });
    return;
  }
  const step = c.steps[num];
  showDialog({
    title: c.detective.name,
    text: `«${c.title}» у роботі: улик зібрано ${clueCount(c)}/${c.steps.length}.\n\nНаступна точка — ${planetById(step.planet)?.name || step.planet}. ${step.kind === 'puzzle' ? 'Там треба відкрити шифр — інформатор передасть замок.' : 'Шукай інформатора: той, хто шепоче, знає.'}`,
    actions: [{ label: 'Продовжити пошук', act: 'close' }],
  });
}

// ============================================================
// 5) ГОЛОС ГАЛАКТИКИ — розгалужений діалог
// ============================================================
function voiceDialog(world, n) {
  const p = world.planet;
  const v = VOICES[p.galaxy];
  if (!v) return;
  openVoiceNode(v, 'start', p);
}
function openVoiceNode(v, nodeId, p) {
  const node = v.nodes[nodeId];
  if (!node) return;
  const opts = (node.opts || []).filter(o => (!o.ifFlag || F(o.ifFlag)) && (!o.ifNotFlag || !F(o.ifNotFlag)));
  showDialog({
    title: v.npc.name,
    text: node.text,
    actions: opts.map(o => {
      if (o.end) return { label: o.label, act: 'close' };
      if (o.act) return { label: o.label, act: o.act, data: Object.assign({}, o.data || {}, { pid: p.id }) };
      return { label: o.label, act: 'st-tree', data: { gal: p.galaxy, node: o.next, pid: p.id } };
    }),
  });
}

// ============================================================
// 6) СЮЖЕТНИЙ ЛАНЦЮГ — принести → головоломка → вибір
// ============================================================
function chainDialog(world, n) {
  const c = CHAINS.find(x => x.id === n.chainId);
  if (!c) return;
  const st = F('ch_' + c.id);
  if (st === undefined) {
    showDialog({
      title: c.giver.name,
      text: c.intro,
      actions: [
        { label: 'Взятися за справу', act: 'st-chain-accept', data: { cid: c.id } },
        { label: 'Пізніше', act: 'close' },
      ],
    });
    return;
  }
  if (st === 'done') {
    const opt = c.steps[2].opts[Number(F('chc_' + c.id) || 0)];
    showDialog({
      title: c.giver.name,
      text: `«${c.title}» — завершено. Твій вибір запам’ятали: ${opt ? opt.label.replace(/\s*\(\+.*\)/, '') : ''}.\n\nІсторії не мають перезапусків — але у восьми інших галактиках свої історії ждуть свого рейнджера.`,
      actions: [{ label: 'Дякую', act: 'close' }],
    });
    return;
  }
  if (st === '0') {
    const s = c.steps[0];
    const have = invCount(s.item);
    showDialog({
      title: c.giver.name,
      text: `${s.text}\n\nУ трюмі: ${have}/${s.need} × ${GOODS[s.item].name}.`,
      actions: [
        { label: `Передати ${s.need} × ${GOODS[s.item].name}`, act: 'st-chain-bring', data: { cid: c.id } },
        { label: 'Ще не маю', act: 'close' },
      ],
    });
    return;
  }
  if (st === '1') {
    const s = c.steps[1];
    showDialog({
      title: c.giver.name,
      text: s.text,
      actions: [
        { label: 'Спробувати', act: 'st-puzzle', data: { kind: 'chain', cid: c.id } },
        { label: 'Пізніше', act: 'close' },
      ],
    });
    return;
  }
  // st === '2' — фінальний вибір
  const s = c.steps[2];
  showDialog({
    title: c.giver.name + ' · ВИБІР',
    text: s.text,
    actions: s.opts.map((o, i) => ({ label: o.label, act: 'st-chain-choice', data: { cid: c.id, opt: i } })),
  });
}

// ============================================================
// ГОЛОВОЛОМКИ — DOM-оверлей (власні стилі, тач-сумісно)
// ============================================================
let _pz = null;   // { spec, onWin }

function injectStoryCss() {
  if (document.getElementById('st-puzzle-css')) return;
  const st = document.createElement('style');
  st.id = 'st-puzzle-css';
  st.textContent = `
#st-puzzle { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center;
  background: rgba(3,8,14,0.78); backdrop-filter: blur(3px); }
#st-puzzle.hidden { display: none; }
.stp-box { width: min(560px, 94vw); max-height: 88vh; overflow: auto;
  background: linear-gradient(160deg, #0a141e 0%, #0d1a26 100%);
  border: 1px solid rgba(124,224,255,0.35); border-radius: 14px; padding: 18px 20px 16px;
  box-shadow: 0 18px 60px rgba(0,0,0,0.6); color: #d8e8f4;
  font-family: "Segoe UI", system-ui, sans-serif; }
.stp-title { font-size: 16px; font-weight: 700; letter-spacing: 0.09em; color: #7ce0ff;
  text-transform: uppercase; margin-bottom: 8px; }
.stp-intro { font-size: 13px; line-height: 1.55; color: #a8c0d4; margin-bottom: 14px; white-space: pre-line; }
.stp-stage { margin-bottom: 10px; }
.stp-msg { min-height: 20px; font-size: 12.5px; color: #ffd76e; margin: 8px 0 10px; text-align: center; }
.stp-actions { display: flex; gap: 10px; justify-content: flex-end; }
.stp-try-row { text-align: center; margin-top: 12px; }
/* ---- lights ---- */
.stp-grid3 { display: grid; grid-template-columns: repeat(3, 66px); gap: 8px; justify-content: center; }
.stp-cell { width: 66px; height: 66px; border-radius: 10px; cursor: pointer;
  border: 1px solid rgba(124,224,255,0.3); background: #101c28; transition: background .15s; }
.stp-cell.on { background: radial-gradient(circle at 35% 30%, #b8f4ff, #2ea6c8);
  box-shadow: 0 0 16px rgba(124,224,255,0.55); }
/* ---- code ---- */
.stp-code-row { display: flex; justify-content: center; margin-bottom: 12px; }
.stp-code-input { width: 170px; height: 46px; text-align: center; font-size: 24px; letter-spacing: .3em;
  background: #0c1622; color: #7ce0ff; border: 1px solid rgba(124,224,255,0.4); border-radius: 8px; outline: none; }
.stp-pad { display: grid; grid-template-columns: repeat(5, 60px); gap: 7px; justify-content: center; }
.stp-key { height: 44px; font-size: 18px; min-width: 0; padding: 0; }
/* ---- seq ---- */
.stp-seq-view { text-align: center; font-size: 26px; letter-spacing: .25em; min-height: 38px; color: #7ce0ff; margin-bottom: 10px; }
.stp-sym-row { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.stp-sym { width: 58px; height: 58px; font-size: 24px; padding: 0; min-width: 0; }
/* ---- pairs ---- */
.stp-pairs { display: grid; grid-template-columns: repeat(4, 66px); gap: 8px; justify-content: center; }
.stp-card { width: 66px; height: 66px; border-radius: 10px; cursor: pointer; font-size: 26px;
  border: 1px solid rgba(124,224,255,0.3); background: #14202e; color: transparent; transition: transform .12s; }
.stp-card.open { background: #0f2c3a; color: #7ce0ff; }
.stp-card.done { background: rgba(142,242,168,0.16); color: #8ef2a8; border-color: rgba(142,242,168,0.5); }
/* ---- switch ---- */
.stp-sw-wrap { max-width: 330px; margin: 0 auto; display: flex; flex-direction: column; gap: 9px; }
.stp-sw { display: flex; align-items: center; justify-content: space-between; font-size: 13.5px;
  background: #101c28; border: 1px solid rgba(124,224,255,0.22); border-radius: 9px; padding: 9px 12px; }
.stp-swbtn { min-width: 92px; padding: 7px 10px; font-size: 12px; }
.stp-swbtn.on { background: rgba(142,242,168,0.22); border-color: rgba(142,242,168,0.6); color: #c8f4d8; }
.stp-code-input.shake { animation: stpShake 0.32s ease; }
@keyframes stpShake { 20% { transform: translateX(-5px); } 50% { transform: translateX(5px); } 80% { transform: translateX(-3px); } }
`;
  document.head.appendChild(st);
}

function ensurePuzzleOverlay() {
  let ov = document.getElementById('st-puzzle');
  if (ov) return ov;
  injectStoryCss();
  ov = document.createElement('div');
  ov.id = 'st-puzzle';
  ov.className = 'hidden';
  ov.innerHTML = `
    <div class="stp-box">
      <div class="stp-title"></div>
      <div class="stp-intro"></div>
      <div class="stp-stage"></div>
      <div class="stp-msg"></div>
      <div class="stp-actions"><button class="btn stp-close">Вийти</button></div>
    </div>`;
  document.body.appendChild(ov);
  // поки пазл відкритий — клавіатура гри мовчить
  ov.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closePuzzle();
  });
  ov.querySelector('.stp-close').addEventListener('click', () => closePuzzle());
  return ov;
}

function openPuzzle(spec, onWin) {
  _pz = { spec, onWin };
  const ov = ensurePuzzleOverlay();
  ov.querySelector('.stp-title').textContent = spec.title || 'ГОЛОВОЛОМКА';
  ov.querySelector('.stp-intro').textContent = spec.intro || '';
  const stage = ov.querySelector('.stp-stage');
  const msg = ov.querySelector('.stp-msg');
  stage.innerHTML = '';
  msg.textContent = '';
  if (spec.type === 'lights') buildLights(stage, msg, winPuzzle);
  else if (spec.type === 'code') buildCode(stage, msg, winPuzzle);
  else if (spec.type === 'seq') buildSeq(stage, msg, winPuzzle);
  else if (spec.type === 'pairs') buildPairs(stage, msg, winPuzzle);
  else if (spec.type === 'switch') buildSwitch(stage, msg, winPuzzle);
  ov.classList.remove('hidden');
}
function closePuzzle() {
  const ov = document.getElementById('st-puzzle');
  if (ov) ov.classList.add('hidden');
  _pz = null;
}
function winPuzzle() {
  const { onWin } = _pz || {};
  closePuzzle();
  if (onWin) onWin();
}

function buildLights(stage, msg, win) {
  const cells = _pz.spec.cells.slice();
  const grid = document.createElement('div');
  grid.className = 'stp-grid3';
  const els = [];
  for (let i = 0; i < 9; i++) {
    const c = document.createElement('div');
    c.className = 'stp-cell';
    c.addEventListener('click', () => {
      toggleLights(cells, i);
      redraw();
    });
    els.push(c);
    grid.appendChild(c);
  }
  stage.appendChild(grid);
  const redraw = () => {
    els.forEach((el, i) => el.classList.toggle('on', cells[i]));
    if (cells.every(v => !v)) {
      msg.textContent = 'ПАНЕЛЬ ПОГАШЕНА — ЗАХИСТ ЗНЯТО';
      setTimeout(win, 500);
    }
  };
  redraw();
}

function buildCode(stage, msg, win) {
  const sol = String(_pz.spec.solution || '');
  stage.innerHTML = `
    <div class="stp-code-row"><input class="stp-code-input" inputmode="numeric" autocomplete="off" maxlength="${sol.length}"></div>
    <div class="stp-pad">${[1,2,3,4,5,6,7,8,9,0].map(d => `<button class="sbtn stp-key" data-d="${d}">${d}</button>`).join('')}
      <button class="sbtn stp-key" data-d="-">⌫</button></div>
    <div class="stp-try-row"><button class="btn stp-try">ВВЕСТИ</button></div>`;
  const inp = stage.querySelector('input');
  const tryIt = () => {
    if (inp.value === sol) { msg.textContent = 'КОД ПРИЙНЯТО — ЗАМОК ВІДЧИНЕНО'; setTimeout(win, 500); }
    else { msg.textContent = 'ЗАМОК ВІДХИЛЯЄ КОД — спробуй інший'; inp.classList.add('shake'); setTimeout(() => inp.classList.remove('shake'), 400); }
  };
  stage.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => {
    const d = b.dataset.d;
    if (d === '-') inp.value = inp.value.slice(0, -1);
    else if (inp.value.length < sol.length) inp.value += d;
  }));
  stage.querySelector('.stp-try').addEventListener('click', tryIt);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryIt(); });
  inp.focus();
}

function buildSeq(stage, msg, win) {
  const spec = _pz.spec;
  let seq = [];
  stage.innerHTML = `
    <div class="stp-seq-view"></div>
    <div class="stp-sym-row">${spec.symbols.map((s, i) => `<button class="sbtn stp-sym" data-i="${i}">${s}</button>`).join('')}</div>
    <div class="stp-try-row"><button class="btn stp-reset">СКИНУТИ</button></div>`;
  const view = stage.querySelector('.stp-seq-view');
  const redraw = () => { view.textContent = seq.map(i => spec.symbols[i]).join(' '); };
  stage.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.i);
    if (seq.length >= spec.order.length) return;
    seq.push(i);
    redraw();
    if (seq.length === spec.order.length) {
      const ok = seq.every((v, k) => v === spec.order[k]);
      if (ok) { msg.textContent = 'ПОСЛІДОВНІСТЬ ПРИЙНЯТО'; setTimeout(win, 500); }
      else {
        msg.textContent = 'ПОСЛІДОВНІСТЬ ХИБНА — замок скидає ввід';
        setTimeout(() => { seq = []; redraw(); msg.textContent = ''; }, 700);
      }
    }
  }));
  stage.querySelector('.stp-reset').addEventListener('click', () => { seq = []; redraw(); msg.textContent = ''; });
  redraw();
}

function buildPairs(stage, msg, win) {
  const spec = _pz.spec;
  const pool = ['◆', '▲', '●', '■', '★', '✦', '≈', '☾'];
  const rng = mulberry(hashStr(spec.title || 'pairs'));
  const n = spec.pairs || 6;
  const deck = [];
  for (let i = 0; i < n; i++) { deck.push(i, i); }
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  let open = [], matched = 0, lock = false;
  stage.innerHTML = `<div class="stp-pairs">${deck.map((v, i) => `<button class="stp-card" data-i="${i}" data-v="${v}">${pool[v]}</button>`).join('')}</div>`;
  const cards = [...stage.querySelectorAll('.stp-card')];
  cards.forEach(c => c.addEventListener('click', () => {
    if (lock || c.classList.contains('open') || c.classList.contains('done')) return;
    c.classList.add('open');
    open.push(c);
    if (open.length === 2) {
      lock = true;
      const [a, b] = open;
      if (a.dataset.v === b.dataset.v) {
        a.classList.add('done'); b.classList.add('done');
        matched++;
        open = []; lock = false;
        if (matched === n) { msg.textContent = 'УСІ ПАРИ ЗНАЙДЕНО'; setTimeout(win, 500); }
      } else {
        setTimeout(() => { a.classList.remove('open'); b.classList.remove('open'); open = []; lock = false; }, 650);
      }
    }
  }));
}

function buildSwitch(stage, msg, win) {
  const spec = _pz.spec;
  const state = new Array(spec.solution.length).fill(0);
  stage.innerHTML = `<div class="stp-sw-wrap">${spec.labels.map((lb, i) =>
    `<div class="stp-sw"><span>${lb}</span><button class="sbtn stp-swbtn" data-i="${i}">ВИМК</button></div>`).join('')}
    <div class="stp-try-row"><button class="btn stp-try">ПУСК</button></div></div>`;
  stage.querySelectorAll('.stp-swbtn').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.i);
    state[i] = state[i] ? 0 : 1;
    b.textContent = state[i] ? 'УВІМК' : 'ВИМК';
    b.classList.toggle('on', !!state[i]);
  }));
  stage.querySelector('.stp-try').addEventListener('click', () => {
    const ok = state.every((v, i) => v === Number(spec.solution[i]));
    if (ok) { msg.textContent = 'СХЕМА ПРАЦЮЄ'; setTimeout(win, 500); }
    else msg.textContent = 'СХЕМА НЕ ПРАЦЮЄ — перечитай правила';
  });
}

// ============================================================
// ПОДІЇ ПРИБУТТЯ — випадкова сцена після посадки
// ============================================================
Bus.on('land', (planetId) => {
  setTimeout(() => maybeEvent(planetId), 1700);
});

function maybeEvent(pid) {
  if (G.loc.mode !== 'surface' || G.loc.planet !== pid) return;
  const p = planetById(pid);
  if (!p || p.hidden) return;
  if ((G.stats && G.stats.landed || 0) < 2) return;   // не лякаємо на першій посадці
  if (Math.random() > 0.5) return;
  const avail = EVENTS.filter(ev => !F('evd_' + pid + '_' + ev.id));
  if (!avail.length) return;
  const ev = avail[Math.floor(Math.random() * avail.length)];
  showDialog({
    title: ev.title,
    text: ev.text,
    actions: ev.opts.map((o, i) => ({ label: o.label, act: 'st-event', data: { pid, eid: ev.id, idx: i } })),
  });
}

function applyReward(r) {
  if (!r) return;
  if (r.coins) {
    if (r.coins > 0) gain({ coins: r.coins });
    else G.player.credits = Math.max(0, G.player.credits + r.coins);
  }
  if (r.crystals) gain({ crystals: r.crystals });
  if (r.xp) addXp(r.xp);
  if (r.flag) setF('evf_' + r.flag, 1);
  const items = { chip: 1, chips: 1, battery: 1, fuel: 1, medkit: 1, metal: 1 };
  for (const k of Object.keys(items)) {
    if (r[k] !== undefined) {
      const kk = k === 'chips' ? 'chip' : k;
      if (r[k] > 0) addInv(kk, r[k]);
      else removeInv(kk, -r[k]);
    }
  }
}

function rewardSummary(r) {
  if (!r) return '';
  const parts = [];
  if (r.coins) parts.push((r.coins > 0 ? '+' : '') + r.coins + ' монет');
  if (r.crystals) parts.push('+' + r.crystals + ' кристалів');
  if (r.xp) parts.push('+' + r.xp + ' досвіду');
  const names = { chip: 'чіп', battery: 'батарея', fuel: 'паливо', medkit: 'медпакет', metal: 'метал' };
  for (const k of Object.keys(names)) {
    if (r[k]) parts.push((r[k] > 0 ? '+' : '') + r[k] + ' ' + names[k] + (Math.abs(r[k]) > 1 ? 'и' : ''));
  }
  if (r.chips) parts.push('+' + r.chips + ' чіпи');
  return parts.join(' · ');
}

// ============================================================
// ДІЇ ДІАЛОГІВ (Bus 'dialog-action', акт 'st-*')
// ============================================================
export function storyAction(a) {
  const d = a.data || {};
  switch (a.act) {
    // ---- голос галактики ----
    case 'st-tree': {
      const v = VOICES[d.gal];
      const p = planetById(d.pid) || planetById(G.loc.planet);
      if (v && p) openVoiceNode(v, d.node, p);
      return;
    }
    case 'st-voice-gift': {
      const fk = 'vg_' + (d.pid || G.loc.planet);
      const v = VOICES[d.gal] || {};
      if (F(fk)) {
        showDialog({ title: v.npc ? v.npc.name : 'Голос галактики', text: '«Ми вже прощались, рейнджере. Наступного разу принеси нових новин.»', actions: [{ label: 'Кивнути', act: 'close' }] });
        return;
      }
      setF(fk, 1);
      gain({ coins: 150, crystals: 1 });
      addXp(40);
      showDialog({
        title: v.npc ? v.npc.name : 'Голос галактики',
        text: '«За розмову по душах тут платять рідко. Тримай — це з міської каси натхнення.»\n\n+150 монет · +1 кристал · +40 досвіду',
        actions: [{ label: 'Подякувати', act: 'close' }],
      });
      return;
    }
    // ---- загадник ----
    case 'st-riddle': {
      if (d.ok) {
        const rewards = [{ coins: 60, xp: 20 }, { coins: 100, xp: 30 }, { coins: 160, xp: 50 }];
        const rw = rewards[Math.min(d.row, 2)];
        gain({ coins: rw.coins, crystals: 0 });
        addXp(rw.xp);
        const now = d.row + 1;
        setF('rid_' + d.pid, now);
        let extra = '';
        if (now >= RIDDLES_PER_WORLD) {
          gain({ coins: 0, crystals: 3 });
          extra = '\n\nСЕРІЯ ПОВНА: печать мудрості світу — +3 кристали.';
          toast('ПЕЧАТЬ МУДРОСТІ · загадки світу розгадані (3/3)', 4600, 'good');
        }
        showDialog({ title: 'Загадник', text: `«Влучно.» Нагорода: +${rw.coins} монет, +${rw.xp} досвіду.${extra}`, actions: [{ label: 'Дякую', act: 'close' }] });
      } else {
        showDialog({
          title: 'Загадник',
          text: (d.fail || '«Ні.»') + '\n\nЗагадка лишається тією ж. Подумай ще — і повернись з відповіддю.',
          actions: [
            { label: 'Спробувати знову', act: 'st-riddle-retry', data: { pid: d.pid } },
            { label: 'Пізніше', act: 'close' },
          ],
        });
      }
      return;
    }
    case 'st-riddle-retry': {
      const ctx = talkAgain('riddler');
      if (ctx) riddlerDialog(ctx.world, ctx.npc);
      return;
    }
    // ---- головоломки ----
    case 'st-puzzle': {
      if (d.kind === 'terminal') {
        openPuzzle(makeTerminalPuzzle(d.pid, d.slot), () => terminalWin(d.pid, d.slot));
      } else if (d.kind === 'chain') {
        const c = CHAINS.find(x => x.id === d.cid);
        if (!c) return;
        openPuzzle(c.steps[1].puzzle, () => {
          setF('ch_' + c.id, '2');
          toast('ЕТАП ПРОЙДЕНО: ' + c.title, 3600, 'good');
          const s = c.steps[2];
          showDialog({
            title: c.giver.name + ' · ВИБІР',
            text: s.text,
            actions: s.opts.map((o, i) => ({ label: o.label, act: 'st-chain-choice', data: { cid: c.id, opt: i } })),
          });
        });
      } else if (d.kind === 'case') {
        const c = CASES.find(x => x.id === d.cid);
        if (!c) return;
        const num = Number(F('cs_' + c.id) || 0);
        openPuzzle(c.steps[num].puzzle, () => caseClueGain(c, num));
      }
      return;
    }
    // ---- ланцюги ----
    case 'st-chain-accept': {
      setF('ch_' + d.cid, '0');
      const c = CHAINS.find(x => x.id === d.cid);
      if (c) {
        toast('НОВА ІСТОРІЯ: ' + c.title, 4200, 'good');
        const ctx = talkAgain('chain');
        if (ctx) chainDialog(ctx.world, ctx.npc);
      }
      return;
    }
    case 'st-chain-bring': {
      const c = CHAINS.find(x => x.id === d.cid);
      if (!c) return;
      const s = c.steps[0];
      if (invCount(s.item) < s.need) {
        showDialog({ title: c.giver.name, text: `«Товарів не вистачає: потрібно ${s.need} × ${GOODS[s.item].name}, у трюмі ${invCount(s.item)}.»`, actions: [{ label: 'Добру', act: 'close' }] });
        return;
      }
      removeInv(s.item, s.need);
      setF('ch_' + c.id, '1');
      addXp(50);
      toast('ТОВАРИ ПЕРЕДАНО · наступний етап: головоломка', 3800, 'good');
      showDialog({
        title: c.giver.name,
        text: `«Прийнято. Тепер головне — ${c.steps[1].puzzle ? c.steps[1].puzzle.title || 'головоломка' : 'головоломка'}. ${c.steps[1].text}`,
        actions: [
          { label: 'Спробувати зараз', act: 'st-puzzle', data: { kind: 'chain', cid: c.id } },
          { label: 'Пізніше', act: 'close' },
        ],
      });
      return;
    }
    case 'st-chain-choice': {
      const c = CHAINS.find(x => x.id === d.cid);
      if (!c) return;
      const opt = c.steps[2].opts[d.opt] || c.steps[2].opts[0];
      applyReward({ coins: opt.reward.coins, crystals: opt.reward.crystals });
      addXp(140);
      setF('chs_' + c.id, String(d.opt));
      setF('chc_' + c.id, String(d.opt));
      setF('ch_' + c.id, 'done');
      toast('ІСТОРІЯ ЗАВЕРШЕНА: ' + c.title, 4600, 'good');
      showDialog({
        title: c.giver.name,
        text: opt.result + `\n\nНагорода: +${opt.reward.coins} монет, +${opt.reward.crystals} кристалів, +140 досвіду. «${c.title}» — завершена. Твій вибір залишився в історії світу.`,
        actions: [{ label: 'Гаразд', act: 'close' }],
      });
      return;
    }
    // ---- детективні справи ----
    case 'st-case-accept': {
      setF('cs_' + d.cid, 0);
      const c = CASES.find(x => x.id === d.cid);
      if (c) {
        toast('СПРАВА ПОЧАТА: ' + c.title, 4400, 'good');
        const step = c.steps[0];
        showDialog({
          title: c.detective.name,
          text: `Досьє відкрите. Перший крок — ${planetById(step.planet)?.name || step.planet}: ${step.kind === 'puzzle' ? 'шифр замка через інформатора' : 'розмова з інформатором'}.\n\nУсі улики видно у панелі ЗАВДАННЯ [Q] → ДЕТЕКТИВНІ СПРАВИ.`,
          actions: [{ label: 'До роботи', act: 'close' }],
        });
      }
      return;
    }
    case 'st-case-clue': {
      const c = CASES.find(x => x.id === d.cid);
      if (!c) return;
      const num = Number(F('cs_' + c.id) || 0);
      caseClueGain(c, num);
      return;
    }
    case 'st-accuse': {
      const c = CASES.find(x => x.id === d.cid);
      if (!c) return;
      if (d.idx === c.accuse.correct) {
        setF('cs_' + c.id, 'done');
        gain(c.reward);
        addXp(260);
        toast(`ДЕТЕКТИВ: «${c.title}» — розкрито`, 4600, 'good');
        showDialog({
          title: 'СПРАВУ ЗАКРИТО',
          text: c.accuse.success + `\n\nНагорода: +${c.reward.coins} монет, +${c.reward.crystals} кристалів, +260 досвіду.`,
          actions: [{ label: 'Гаразд', act: 'close' }],
        });
      } else {
        showDialog({
          title: c.detective.name,
          text: c.accuse.fail,
          actions: c.accuse.suspects.map((s, i) => ({ label: s, act: 'st-accuse', data: { cid: c.id, idx: i } })),
        });
      }
      return;
    }
    // ---- події прибуття ----
    case 'st-event': {
      const ev = EVENTS.find(x => x.id === d.eid);
      if (!ev) return;
      const o = ev.opts[d.idx] || ev.opts[0];
      applyReward(o.reward);
      setF('evd_' + d.pid + '_' + ev.id, 1);
      const sum = rewardSummary(o.reward);
      showDialog({
        title: ev.title,
        text: o.result + (sum ? `\n\n${sum}` : ''),
        actions: [{ label: 'Далі', act: 'close' }],
      });
      return;
    }
  }
}

// ============================================================
// ПАНЕЛЬ ЗАВДАНЬ — нові секції (викликається з ui.js через хук)
// ============================================================
export function questHtml() {
  let html = '';
  // ---- детективні справи ----
  const caseRows = CASES.map(c => {
    const st = F('cs_' + c.id);
    const plName = (id) => (planetById(id) ? planetById(id).name : id);
    if (st === undefined) {
      return `<div class="quest-card side">
        <div class="q-name">Справа: ${c.title}</div>
        <div class="q-desc">Детектив ${c.detective.name} шукає помічника на ${plName(c.planet)}. Улики ховаються у розмовах і замках — шукайте ІНФОРМАТОРІВ у містах.</div>
      </div>`;
    }
    if (st === 'done') {
      return `<div class="quest-card side done"><div class="q-name">${c.title} · РОЗКРИТО</div><div class="q-desc">Усі ${c.steps.length} улик зібрано, підозрюваного названо. Досьє підшито.</div></div>`;
    }
    const num = Number(st);
    const clues = clueCount(c);
    if (num >= c.steps.length) {
      return `<div class="quest-card side"><div class="q-name">${c.title} · ГОТОВО ДО ДОПОВІДІ</div><div class="q-desc">Усі улики зібрано (${clues}/${c.steps.length}). Поверніться до ${c.detective.name} (${plName(c.planet)}) і назвіть підозрюваного.</div></div>`;
    }
    const step = c.steps[num];
    return `<div class="quest-card side"><div class="q-name">${c.title} · крок ${num + 1} з ${c.steps.length}</div>
      <div class="q-desc">Улик: ${clues}/${c.steps.length}. Наступна точка: ${plName(step.planet)} — ${step.kind === 'puzzle' ? 'відкрити шифр через інформатора' : 'розмова з інформатором'}.</div></div>`;
  }).join('');
  html += `<div class="section-title">ДЕТЕКТИВНІ СПРАВИ · УЛИКИ Й ОБВИНУВАЧЕННЯ</div>${caseRows}`;

  // ---- історії галактик (ланцюги) ----
  const chainRows = CHAINS.filter(c => F('ch_' + c.id) !== undefined).map(c => {
    const st = F('ch_' + c.id);
    const pl = planetById(c.planet) ? planetById(c.planet).name : c.planet;
    if (st === 'done') {
      const opt = c.steps[2].opts[Number(F('chc_' + c.id) || 0)];
      return `<div class="quest-card side done"><div class="q-name">${c.title} · ЗАВЕРШЕНО</div><div class="q-desc">Вибір: ${opt ? opt.label.replace(/\s*\(\+.*\)/, '') : '—'} · ${pl}</div></div>`;
    }
    const names = ['етап 1: принести товари', 'етап 2: головоломка', 'етап 3: вибір'];
    return `<div class="quest-card side"><div class="q-name">${c.title} · ${names[Number(st)] || ''}</div><div class="q-desc">${c.giver.name} · ${pl}</div></div>`;
  }).join('');
  if (chainRows) html += `<div class="section-title">ІСТОРІЇ ГАЛАКТИК · ЛАНЦЮГИ ЗАВДАНЬ</div>${chainRows}`;

  // ---- тайни поточного світу ----
  const pid = G.loc.planet;
  const p = planetById(pid);
  if (p && !p.hidden) {
    const rid = F('rid_' + pid) || 0;
    const hack = F('hack_' + pid) || 0;
    const voice = VOICES[p.galaxy];
    const rows = [
      `<div class="pg-row ${rid >= RIDDLES_PER_WORLD ? 'done' : ''}"><b>${rid >= RIDDLES_PER_WORLD ? '✔' : '◇'} Загадник світу</b> · загадок розгадано: ${rid}/${RIDDLES_PER_WORLD}</div>`,
      `<div class="pg-row ${hack >= 3 ? 'done' : ''}"><b>${hack >= 3 ? '✔' : '◇'} Архівний термінал</b> · рівнів розблоковано: ${hack}/3</div>`,
    ];
    if (voice && voice.planet === pid) {
      rows.push(`<div class="pg-row ${F('vg_' + pid) ? 'done' : ''}"><b>${F('vg_' + pid) ? '✔' : '◇'} Голос галактики</b> · ${voice.npc.name}</div>`);
    }
    const chainHere = CHAINS.find(c => c.planet === pid);
    if (chainHere && F('ch_' + chainHere.id) === undefined) {
      rows.push(`<div class="pg-row"><b>◇ Нова історія</b> · ${chainHere.title} — знайдіть ${chainHere.giver.name}</div>`);
    }
    const caseHere = CASES.find(c => c.planet === pid);
    if (caseHere && F('cs_' + caseHere.id) === undefined) {
      rows.push(`<div class="pg-row"><b>◇ Детективна справа</b> · ${caseHere.title} — ${caseHere.detective.name} чекає</div>`);
    }
    html += `<div class="section-title">ТАЙНИ СВІТУ · ${(p.name || '').toUpperCase()}</div>
      <div class="quest-card side"><div class="phone-gates">${rows.join('')}</div></div>`;
  }
  return html;
}

// хук для ui.js (без циклічного імпорту)
if (typeof window !== 'undefined') {
  window.__story = { questHtml, storyTalk, spawnStoryNpcs, storyAction, STORY_NPC_KINDS, STORY_PROMPTS, STORY_LABELS, STORY_MARKS };
}
