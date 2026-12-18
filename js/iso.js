// ============================================================
// LEGENDA SPACE — ІЗОМЕТРИЧНІ ЗЕМЛІ (COSMIC LEGEND)
// Процедурні поселення з реальних спрайтових сетів (Kenney CC0,
// репозиторій legend): житлові квартали, шахти, храми, станції.
// Кожна планета тінтує спрайти у свій колір і вибирає сети за
// типом світу. Каміння — спрайтове (mtn_rock), не полігональне.
// ============================================================
import { PLANETS, GOODS, WEAPONS, SIDE_QUESTS } from './data.js';
import { G, Bus, planetById, addInv, addXp, useMedkit, invCount, checkKillQuests,
         interactMain, chiefDialog, sideDialog, suitMax, save } from './systems.js';
import { prompt, toast, TouchState, panelOpen, dialogOpen, openPanel } from './ui.js';
import { BLD_POOLS, PROPS } from './iso-assets.js';
import { buildHeroFrames, buildNpcFrames } from './legend-hero.js';

const TW = 64, TH = 32;
const SPR = 1.5;               // масштаб спрайтів (тайл 64px, сет Kenney — 32px)

// ---------- чоловічок «Легенда з Київа» (кадри малюються один раз) ----------
let HERO_FR = null, NPC_FR = null;
function heroFrames() { if (!HERO_FR) HERO_FR = buildHeroFrames(); return HERO_FR; }
function npcFrames() { if (!NPC_FR) NPC_FR = buildNpcFrames(); return NPC_FR; }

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
const TINTED = {};              // key `${seed}:${name}` -> canvas
let loadStarted = false;

function loadImage(name) {
  if (IMG[name] !== undefined) return IMG[name];
  const im = new Image();
  IMG[name] = im;
  im.onload = () => { IMG[name] = im; };
  im.onerror = () => { IMG[name] = null; };
  im.src = './assets/iso/' + name + '.png';
  return im;
}
function ensureAssets(planet) {
  const need = ['mtn_rock', 'mtn_rock2', 'mtn_rock3'];
  for (const cat of planet.set) {
    const n = BLD_POOLS[cat] || 0;
    for (let i = 0; i < n; i++) need.push('bld_' + cat + '_' + i);
  }
  for (const p of planet.props) if (PROPS.includes(p)) need.push(p);
  for (const name of need) loadImage(name);
}
function tinted(name, planet) {
  const im = IMG[name];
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

const MAP = 46;

export class IsoWorld {
  constructor() {
    this.canvas = document.getElementById('iso-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.planet = null;
    this.active = false;
    this.player = { x: 24, y: 25, cd: 0, flash: 0 };
    this.enemies = [];
    this.nodes = [];
    this.buildings = [];     // спец-об'єкти: pad/terminal/beacon
    this.houses = [];        // {name,x,y,w,h} спрайтові будівлі
    this.rocks = [];         // {name,x,y,s}
    this.decor = [];         // {name,x,y,s}
    this.npcs = [];
    this.tiles = null;
    this.shade = null;
    this.t = 0;
    this.keys = {};
    this.fireCd = 0;
    this.hurtCd = 0;
    this.heroDir = 'F';      // напрямок героя: F/B/R/L (як у legend)
    this.walkPhase = 0;      // фаза ходьби 0..3
    window.addEventListener('keydown', (e) => { this.keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
  }

  // ---------------- генерація поселення ----------------
  enter(planetId) {
    const p = planetById(planetId);
    if (!p) return;
    this.planet = p;
    ensureAssets(p);
    const rnd = mulberry(hashStr(planetId) ^ 0x5bd1e995);

    const tiles = new Uint8Array(MAP * MAP);
    const variant = new Uint8Array(MAP * MAP);
    for (let i = 0; i < MAP * MAP; i++) variant[i] = Math.floor(rnd() * 3);

    // базовий рельєф: плями блоків (гори)
    const blobCount = p.biome.hazard === 'void' ? 16 : 26;
    for (let b = 0; b < blobCount; b++) {
      const bx = 3 + Math.floor(rnd() * (MAP - 6));
      const by = 3 + Math.floor(rnd() * (MAP - 6));
      const br = 1.6 + rnd() * 3.4;
      for (let x = 0; x < MAP; x++) for (let y = 0; y < MAP; y++) {
        if (Math.hypot(x - bx, y - by) < br) tiles[y * MAP + x] = 1;
      }
    }
    // небезпечні ділянки (лава/вода/крига/спори)
    if (p.biome.hazard && p.biome.hazard !== 'void') {
      const hb = 7 + Math.floor(rnd() * 5);
      for (let b = 0; b < hb; b++) {
        const bx = 4 + Math.floor(rnd() * (MAP - 8));
        const by = 4 + Math.floor(rnd() * (MAP - 8));
        const br = 2 + rnd() * 3.6;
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
    this.shade = new Float32Array(MAP * MAP);
    for (let i = 0; i < MAP * MAP; i++) this.shade[i] = rnd();

    const cx = 23, cy = 23;
    const clearArea = (x0, y0, r) => {
      for (let x = x0 - r; x <= x0 + r; x++) for (let y = y0 - r; y <= y0 + r; y++) {
        if (x < 1 || y < 1 || x >= MAP - 1 || y >= MAP - 1) continue;
        if (Math.hypot(x - x0, y - y0) <= r) tiles[y * MAP + x] = 0;
      }
    };

    this.buildings = [];
    this.houses = [];
    this.rocks = [];
    this.decor = [];
    this.npcs = [];
    this.nodes = [];
    this.enemies = [];

    // космодром (зліт)
    clearArea(cx, cy, 3);
    this.buildings.push({ kind: 'pad', x: cx, y: cy, label: 'КОСМОДРОМ' });

    // торговий термінал
    clearArea(cx + 4, cy - 3, 2);
    this.buildings.push({ kind: 'terminal', x: cx + 4, y: cy - 3, label: 'ТОРГОВИЙ ТЕРМІНАЛ' });

    // начальник станції
    this.npcs.push({ kind: 'chief', name: p.chief, x: cx - 4, y: cy - 3, color: '#ffcf6e' });

    // квест-пост
    if (p.quest) {
      this.npcs.push({ kind: 'quest', name: this.questGiverName(p), x: cx + 2, y: cy + 4, color: '#c99aff' });
    }

    // маяк / врата / штаб-об'єкт
    const beaconDist = 8 + Math.floor(rnd() * 5);
    const ba = rnd() * Math.PI * 2;
    const bx = Math.round(cx + Math.cos(ba) * beaconDist);
    const by = Math.round(cy + Math.sin(ba) * beaconDist);
    clearArea(bx, by, 2);
    this.buildings.push({ kind: 'beacon', x: bx, y: by, label: p.beacon || 'ШТАБ-ТЕРМІНАЛ' });

    // ---- СПРАЙТОВІ БУДІВЛІ: сети за типом планети ----
    const used = new Set();
    const placeHouse = (cat, x, y) => {
      const key = x + ':' + y;
      if (used.has(key)) return false;
      if (tiles[y * MAP + x] !== 0) return false;
      if (Math.hypot(x - cx, y - cy) < 4.5) return false;
      used.add(key);
      const n = BLD_POOLS[cat] || 1;
      const v = Math.floor(rnd() * n);
      this.houses.push({ name: 'bld_' + cat + '_' + v, x, y });
      return true;
    };
    const CATS = p.set.filter(c => BLD_POOLS[c]);
    // кільцеве планування: житлові ближче, індустріал далі
    const ringR = [4.5, 6, 7.5, 9, 10.5];
    const perRing = [6, 7, 8, 7, 6];
    for (let ri = 0; ri < ringR.length; ri++) {
      const cnt = perRing[ri];
      const a0 = rnd() * Math.PI * 2;
      for (let k = 0; k < cnt; k++) {
        const a = a0 + (k / cnt) * Math.PI * 2 + rnd() * 0.5;
        const x = Math.round(cx + Math.cos(a) * ringR[ri] * (1 + rnd() * 0.35));
        const y = Math.round(cy + Math.sin(a) * ringR[ri] * (0.85 + rnd() * 0.3));
        if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) continue;
        const cat = CATS[Math.floor(rnd() * CATS.length)] || CATS[0];
        if (cat) { clearArea(x, y, 1); placeHouse(cat, x, y); }
      }
    }

    // ---- ПРОПСИ: каміння на горах, дерева/декор на ґрунті ----
    for (let x = 2; x < MAP - 2; x++) for (let y = 2; y < MAP - 2; y++) {
      const t = tiles[y * MAP + x];
      const sh = this.shade[y * MAP + x];
      if (t === 1 && rnd() < 0.4) {
        const rn = ['mtn_rock', 'mtn_rock2', 'mtn_rock3'][Math.floor(rnd() * 3)];
        this.rocks.push({ name: rn, x: x + 0.5, y: y + 0.5, s: 0.8 + rnd() * 0.7 });
      } else if (t === 0 && rnd() < 0.085 && sh > 0.3) {
        const nm = p.props[Math.floor(rnd() * p.props.length)];
        if (nm && PROPS.includes(nm)) this.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s: 0.8 + rnd() * 0.5 });
      }
    }
    // ящики біля будівель (індустріальний колорит)
    const crates = ['crate', 'crate2', 'crate3'].filter(c => PROPS.includes(c));
    for (const h of this.houses) {
      if (crates.length && rnd() < 0.4) {
        this.decor.push({ name: crates[Math.floor(rnd() * crates.length)], x: h.x + 0.9, y: h.y + 0.6, s: 0.7 });
      }
    }

    // ресурсні вузли
    for (let n = 0; n < 26; n++) {
      const x = 2 + Math.floor(rnd() * (MAP - 4));
      const y = 2 + Math.floor(rnd() * (MAP - 4));
      if (tiles[y * MAP + x] !== 0) continue;
      const good = rnd() < 0.6 ? 'crystal' : 'metal';
      this.nodes.push({ x: x + 0.5, y: y + 0.5, good, amount: 3 + Math.floor(rnd() * 4) });
    }

    // вороги (піратські дрони)
    const eCount = p.danger * 2;
    for (let e = 0; e < eCount; e++) {
      let x = 0, y = 0, ok = false;
      for (let tr = 0; tr < 40 && !ok; tr++) {
        x = 3 + Math.floor(rnd() * (MAP - 6));
        y = 3 + Math.floor(rnd() * (MAP - 6));
        if (tiles[y * MAP + x] === 0 && Math.hypot(x - cx, y - cy) > 7) ok = true;
      }
      if (!ok) continue;
      this.enemies.push({
        x: x + 0.5, y: y + 0.5,
        hp: 30 + p.danger * 20, hpMax: 30 + p.danger * 20,
        dmg: 6 + p.danger * 3,
        speed: 1.5 + p.danger * 0.16,
        aggro: 5.5 + p.danger * 0.4,
        atkCd: 0, wanderT: rnd() * 3, dir: { x: 0, y: 0 },
        homeX: x + 0.5, homeY: y + 0.5, bob: rnd() * 6,
        flash: 0, dead: false,
      });
    }

    this.player.x = cx + 1.6;
    this.player.y = cy + 1.8;
    this.player.hp = Math.min(this.player.hp || G.player.hp, G.player.hp);
    G.player.hpMax = suitMax();
    G.player.hp = Math.min(G.player.hp, G.player.hpMax);
    this.active = true;
    this.t = 0;

    toast(`${p.name} · ${p.station} — знайдіть космодром і станцію`, 3600);
    save();
  }

  questGiverName(p) {
    const q = SIDE_QUESTS.find(x => x.id === p.quest);
    return q ? q.giver : 'Квест-пост';
  }

  exit() { this.active = false; }

  tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP || y >= MAP) return 1;
    return this.tiles[Math.floor(y) * MAP + Math.floor(x)];
  }
  blocked(x, y) { return this.tileAt(x, y) === 1; }

  // ---------------- оновлення ----------------
  update(dt) {
    if (!this.active) return;
    this.t += dt;
    const p = this.planet;
    const frozen = panelOpen() || dialogOpen();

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
        // напрямок і фаза ходьби героя легенди
        this.walkPhase += dt * 9;
        const vert = dx + dy, horiz = dx - dy;
        this.heroDir = Math.abs(vert) >= Math.abs(horiz) ? (vert > 0 ? 'F' : 'B') : (horiz > 0 ? 'R' : 'L');
      } else if (this.walkPhase % 1 !== 0) {
        this.walkPhase = 0;   // стоїть — перша фаза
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
        if (!this.blocked(nx, e.y) && Math.hypot(nx - e.homeX, ny - e.homeY) < 6) e.x = nx;
        if (!this.blocked(e.x, ny) && Math.hypot(e.x - e.homeX, ny - e.homeY) < 6) e.y = ny;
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

  killEnemy(e) {
    e.dead = true;
    const p = this.planet;
    const coins = 15 + Math.floor(Math.random() * 25) + p.danger * 8;
    G.player.credits += coins;
    G.kills.total++;
    G.kills.byPlanet[p.id] = (G.kills.byPlanet[p.id] || 0) + 1;
    checkKillQuests(p.id);
    addXp(10 + p.danger * 6);
    const roll = Math.random();
    if (roll < 0.35) addInv('crystal', 1 + Math.floor(Math.random() * 2));
    else if (roll < 0.55) addInv('battery', 1);
    else if (roll < 0.65) addInv('medkit', 1);
    toast(`ДРОН ЗНИЩЕНО — +${coins} монет`, 2200, 'good');
    save();
  }

  // ---------------- взаємодія ----------------
  nearestInteract() {
    const px = this.player.x, py = this.player.y;
    const cand = [];
    for (const b of this.buildings) {
      cand.push({ type: 'building', obj: b, d: Math.hypot(px - b.x - 0.5, py - b.y - 0.5) });
    }
    for (const n of this.npcs) {
      cand.push({ type: 'npc', obj: n, d: Math.hypot(px - n.x, py - n.y) });
    }
    for (const nd of this.nodes) {
      if (nd.amount > 0) cand.push({ type: 'node', obj: nd, d: Math.hypot(px - nd.x, py - nd.y) });
    }
    cand.sort((a, b) => a.d - b.d);
    return cand[0] && cand[0].d < 1.7 ? cand[0] : null;
  }

  updatePrompt() {
    if (panelOpen() || dialogOpen()) { prompt(null); return; }
    const near = this.nearestInteract();
    if (!near) { prompt(null); return; }
    const p = this.planet;
    if (near.type === 'building') {
      const b = near.obj;
      if (b.kind === 'pad') prompt(`<span class="pk">E</span> ЗЛІТ — ПОВЕРНУТИСЬ У КОСМОС`);
      else if (b.kind === 'terminal') prompt(`<span class="pk">E</span> ТОРГОВИЙ ТЕРМІНАЛ`);
      else if (b.kind === 'beacon') prompt(`<span class="pk">E</span> ${p.beacon || 'ШТАБ-ТЕРМІНАЛ'} · СКАНУВАННЯ`);
    } else if (near.type === 'npc') {
      const n = near.obj;
      prompt(`<span class="pk">E</span> ${n.kind === 'chief' ? 'Доповісти' : 'Говорити'} · ${n.name}`);
    } else if (near.type === 'node') {
      const g = GOODS[near.obj.good];
      prompt(`<span class="pk">E</span> ЗІБРАТИ · ${g.name} (${near.obj.amount})`);
    }
  }

  tryInteract() {
    const near = this.nearestInteract();
    if (!near) return;
    const p = this.planet;
    if (near.type === 'building') {
      const b = near.obj;
      if (b.kind === 'pad') {
        Bus.emit('dialog', {
          title: 'Космодром',
          text: 'Готові до зльоту? LEGEND-01 на стартовій площині.',
          actions: [{ label: 'Злетіти', act: 'exit-surface' }, { label: 'Залишитись', act: 'close' }],
        });
      } else if (b.kind === 'terminal') {
        openPanel('trade');
      } else if (b.kind === 'beacon') {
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

  // ---------------- рендер ----------------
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
    const b = this.planet.biome;
    const scale = 1.4;
    const camX = (this.player.x - this.player.y) * (TW / 2) * scale;
    const camY = (this.player.x + this.player.y) * (TH / 2) * scale;
    const ox = W / 2 - camX;
    const oy = H / 2 - camY - 40 * scale;

    // небо/фон — кольоровий градієнт планети
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#04070f');
    sky.addColorStop(0.55, '#060b18');
    sky.addColorStop(1, b.hazard === 'void' ? '#0a1226' : '#0a1220');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // атмосферне сяйво кольору планети
    const glow = ctx.createRadialGradient(W / 2, H * 0.28, 0, W / 2, H * 0.28, W * 0.6);
    glow.addColorStop(0, this.hexA(this.planet.tint, 0.10));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const vpX = (this.player.x + this.player.y) / 2;
    const R = 26;

    // земля
    for (let x = 0; x < MAP; x++) {
      for (let y = 0; y < MAP; y++) {
        const md = Math.abs((x + y) / 2 - vpX) + Math.abs((x - y) / 2) * 0.6;
        if (md > R) continue;
        this.drawTile(ctx, x, y, ox, oy, scale);
      }
    }

    // об'єкти — за порядком глибини
    const objs = [];
    for (const bd of this.buildings) objs.push({ z: bd.x + bd.y, kind: 'b', o: bd });
    for (const h of this.houses) objs.push({ z: h.x + h.y, kind: 'h', o: h });
    for (const r of this.rocks) objs.push({ z: r.x + r.y, kind: 'r', o: r });
    for (const d of this.decor) objs.push({ z: d.x + d.y, kind: 'd', o: d });
    for (const n of this.npcs) objs.push({ z: n.x + n.y, kind: 'n', o: n });
    for (const nd of this.nodes) if (nd.amount > 0) objs.push({ z: nd.x + nd.y, kind: 'nd', o: nd });
    for (const e of this.enemies) if (!e.dead) objs.push({ z: e.x + e.y, kind: 'e', o: e });
    objs.push({ z: this.player.x + this.player.y, kind: 'p', o: this.player });
    objs.sort((a, c) => a.z - c.z);
    for (const it of objs) {
      if (it.kind === 'b') this.drawBuilding(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'h') this.drawHouse(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'r') this.drawProp(ctx, it.o, ox, oy, scale, 1.15);
      else if (it.kind === 'd') this.drawProp(ctx, it.o, ox, oy, scale, 1);
      else if (it.kind === 'n') this.drawNpc(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'nd') this.drawNode(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'e') this.drawEnemy(ctx, it.o, ox, oy, scale);
      else this.drawPlayer(ctx, it.o, ox, oy, scale);
    }

    if (this.player.flash > 0) {
      ctx.fillStyle = `rgba(255,60,40,${this.player.flash * 0.9})`;
      ctx.fillRect(0, 0, W, H);
    }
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
      // гора/блок: м'яке плато з градієнтом (без грубих кубів)
      const h = 16 + sh * 14;
      const top = b.rock;
      // лівий схил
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
      // правий схил
      ctx.fillStyle = this.hexA(top, 0.7);
      ctx.beginPath();
      ctx.moveTo(sx, sy + th / 2 - h);
      ctx.lineTo(sx + tw / 2, sy + th - h);
      ctx.lineTo(sx + tw / 2, sy + th);
      ctx.lineTo(sx, sy + th / 2 + th / 2);
      ctx.closePath();
      ctx.fill();
      // верхівка
      ctx.fillStyle = lighten(top, 0.72);
      ctx.beginPath();
      ctx.moveTo(sx, sy + th / 2 - h - th / 2 + th / 2);
      ctx.ellipse(sx, sy + th / 2 - h, tw / 2, th / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // ґрунт / небезпека — 3 відтінки замість шахівниці
    let color;
    if (t === 2) color = b.hazard;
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
    if (t !== 2 && sh > 0.9) {
      ctx.fillStyle = b.decor;
      ctx.fillRect(sx - 2 * scale, sy + th * 0.42, 4 * scale, 4 * scale);
    }
  }

  // спрайтова будівля (сет legend/Kenney)
  drawHouse(ctx, h, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(h.x, h.y, ox, oy, scale);
    const spr = tinted(h.name, this.planet);
    if (!spr) return;
    const w = spr.width * SPR * scale;
    const hh = spr.height * SPR * scale;
    // тінь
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

  drawBuilding(ctx, bd, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(bd.x, bd.y, ox, oy, scale);
    const tw = TW * scale, th = TH * scale;
    const isPad = bd.kind === 'pad';

    if (isPad) {
      ctx.save();
      ctx.translate(sx, sy + th / 2);
      ctx.fillStyle = '#14243e';
      ctx.beginPath();
      ctx.ellipse(0, 0, tw * 0.8, th * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(63,214,238,${0.5 + Math.sin(this.t * 2.2) * 0.3})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, tw * 0.6, th * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(124,224,255,0.85)';
      ctx.font = `700 ${13 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('H', 0, 6 * scale);
      ctx.restore();
      return;
    }

    if (bd.kind === 'terminal') {
      // торговий термінал: стела з голографом
      const Hh = 34 * scale;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + th / 2, tw * 0.3, th * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e4e5e';
      ctx.beginPath();
      ctx.roundRect(sx - 7 * scale, sy - Hh, 14 * scale, Hh + th * 0.4, 3 * scale);
      ctx.fill();
      const pulse = 0.6 + Math.sin(this.t * 3) * 0.3;
      ctx.fillStyle = `rgba(63,214,238,${pulse})`;
      ctx.beginPath();
      ctx.roundRect(sx - 4.5 * scale, sy - Hh + 4 * scale, 9 * scale, 12 * scale, 2 * scale);
      ctx.fill();
      ctx.fillStyle = 'rgba(216,230,247,0.9)';
      ctx.font = `600 ${10 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(bd.label, sx, sy - Hh - 10 * scale);
      return;
    }

    // маяк/врата: золоте кільце з променем
    const R = 20 * scale;
    const gold = this.planet.beacon ? '#ffd76e' : '#ffd76e';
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
    // промінь у небо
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
    ctx.fillStyle = 'rgba(216,230,247,0.9)';
    ctx.font = `600 ${10 * scale}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(bd.label, sx, sy - 104 * scale);
  }

  drawNpc(ctx, n, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(n.x, n.y, ox, oy, scale);
    const FR = npcFrames();
    // роль → палітра legend: вартовий (chief), медик (quest), торговка
    const role = n.kind === 'chief' ? 'guard' : n.kind === 'quest' ? 'medic' : 'trader';
    const frames = FR[role] || FR.trader;
    const ph = Math.floor(this.t * 2 + n.x) % 2;
    this.drawLegendHuman(ctx, sx, sy, frames, 'F', ph, scale, n.name, false);
  }

  drawPlayer(ctx, pl, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(pl.x, pl.y, ox, oy, scale);
    const FR = heroFrames();
    // під час пострілу — поза з зброєю (як у legend), інакше ходьба/стоп
    const firing = this.fireCd > 0.32;
    const idx = firing ? 5 : (Math.floor(this.walkPhase) % 4);
    this.drawLegendHuman(ctx, sx, sy, FR, this.heroDir, idx, scale, null, true);
  }

  /* Чоловічок «Легенда з Київа»: 16-бітовий герой legend (оливкова куртка,
     джинси, рюкзак). Спрайт 64x64, тіло ~30px, ноги на y=58. */
  drawLegendHuman(ctx, sx, sy, frames, dir, ph, scale, name, isPlayer = false) {
    const arr = Array.isArray(frames) ? frames : (frames[dir] || frames.F);
    const c = arr[Math.max(0, Math.min(arr.length - 1, ph))];
    const D = TW * scale * (64 / 30);   // тіло ≈ ширині тайла, як у legend
    // тінь під ногами
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 3 * scale, TW * scale * 0.2, TH * scale * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.imageSmoothingEnabled = false;   // чисті пікселі 16-бітового героя
    ctx.drawImage(c, sx - D / 2, sy - (58 / 64) * D, D, D);
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(63,214,238,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 3 * scale, TW * scale * 0.3, TH * scale * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (name) {
      ctx.fillStyle = 'rgba(216,230,247,0.85)';
      ctx.font = `600 ${10 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(name, sx, sy - (58 / 64) * D - 8 * scale);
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
    // корпус дрона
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
