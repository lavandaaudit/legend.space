// ============================================================
// LEGENDA SPACE — ІЗОМЕТРИЧНІ ЗЕМЛІ
// Процедурні поверхні дев'яти світів: колонії, маяки, торгові
// термінали, ресурсні вузли, піратські дрони. Canvas 2D.
// ============================================================
import { PLANETS, GOODS, WEAPONS } from './data.js';
import { G, Bus, planetById, addInv, addXp, useMedkit, invCount, checkKillQuests,
         interactMain, chiefDialog, sideDialog, suitMax, save } from './systems.js';
import { prompt, toast, TouchState, panelOpen, dialogOpen, openPanel } from './ui.js';

const TW = 64, TH = 32;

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
    this.buildings = [];
    this.npcs = [];
    this.tiles = null;
    this.shade = null;
    this.t = 0;
    this.keys = {};
    this.fireCd = 0;
    this.hurtCd = 0;
    this.respawnMsgCd = 0;
    window.addEventListener('keydown', (e) => { this.keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
  }

  // ---------------- генерація мапи ----------------
  enter(planetId) {
    const p = planetById(planetId);
    if (!p) return;
    this.planet = p;
    const rnd = mulberry(hashStr(planetId) ^ 0x9e3779b9);

    // типи: 0 — ґрунт, 1 — блок (скеля/пропасть), 2 — небезпека, 3 — ґрунт (вузол)
    const tiles = new Uint8Array(MAP * MAP);
    const variant = new Uint8Array(MAP * MAP);
    for (let i = 0; i < MAP * MAP; i++) variant[i] = Math.floor(rnd() * 3);

    // базовий рельєф: плями блоків
    const blobCount = p.biome.hazard === 'void' ? 16 : 26;
    for (let b = 0; b < blobCount; b++) {
      const bx = 3 + Math.floor(rnd() * (MAP - 6));
      const by = 3 + Math.floor(rnd() * (MAP - 6));
      const br = 1.6 + rnd() * 3.4;
      for (let x = 0; x < MAP; x++) for (let y = 0; y < MAP; y++) {
        const d = Math.hypot(x - bx, y - by);
        if (d < br) tiles[y * MAP + x] = 1;
      }
    }

    // небезпечні ділянки (лава/вода/крига)
    if (p.biome.hazard && p.biome.hazard !== 'void') {
      const hb = 7 + Math.floor(rnd() * 5);
      for (let b = 0; b < hb; b++) {
        const bx = 4 + Math.floor(rnd() * (MAP - 8));
        const by = 4 + Math.floor(rnd() * (MAP - 8));
        const br = 2 + rnd() * 3.6;
        for (let x = 0; x < MAP; x++) for (let y = 0; y < MAP; y++) {
          const d = Math.hypot(x - bx, y - by);
          if (d < br && tiles[y * MAP + x] !== 1) tiles[y * MAP + x] = 2;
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
    clearArea(cx - 4, cy - 3, 2);
    this.npcs.push({ kind: 'chief', name: p.chief, x: cx - 4, y: cy - 3, color: '#ffcf6e' });

    // квест-пост
    if (p.quest) {
      clearArea(cx + 2, cy + 4, 2);
      this.npcs.push({ kind: 'quest', name: this.questGiverName(p), x: cx + 2, y: cy + 4, color: '#c99aff' });
    }

    // маяк / сигнальний пост / штаб-об'єкт
    const beaconDist = 8 + Math.floor(rnd() * 5);
    const ba = rnd() * Math.PI * 2;
    const bx = Math.round(cx + Math.cos(ba) * beaconDist);
    const by = Math.round(cy + Math.sin(ba) * beaconDist);
    clearArea(bx, by, 2);
    const beaconKind = planetId === 'earth' ? 'beacon' : (p.beacon ? 'beacon' : 'beacon');
    this.buildings.push({ kind: beaconKind, x: bx, y: by, label: p.beacon || 'ШТАБ-ТЕРМІНАЛ' });

    // ресурсні вузли
    for (let n = 0; n < 26; n++) {
      const x = 2 + Math.floor(rnd() * (MAP - 4));
      const y = 2 + Math.floor(rnd() * (MAP - 4));
      if (tiles[y * MAP + x] !== 0) continue;
      const good = rnd() < 0.6 ? 'crystal' : 'metal';
      this.nodes.push({ x: x + 0.5, y: y + 0.5, good, amount: 3 + Math.floor(rnd() * 4) });
    }

    // вороги (піратські дрони) — сила за небезпекою планети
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

    // гравець біля космодрому
    this.player.x = cx + 1.6;
    this.player.y = cy + 1.8;
    this.player.hp = Math.min(this.player.hp || G.player.hp, G.player.hp);
    G.player.hpMax = suitMax();
    G.player.hp = Math.min(G.player.hp, G.player.hpMax);
    this.active = true;
    this.t = 0;

    // підказка щодо напряму до цілей
    toast(`${p.name} · ${p.station} — знайдіть космодром і станцію`, 3600);
    save();
  }

  questGiverName(p) {
    const names = {
      sq_mercury: 'Торгівець Гасс', sq_moon: 'Інженер Юн', sq_mars: 'Президент Тара',
      sq_venus: 'Наглядач Ксел', sq_saturn: 'Літург Овен', sq_uranus: 'Купець Вітер',
    };
    return names[p.quest] || 'Квест-пост';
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

    // --- рух гравця ---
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
      }
      // вогонь
      this.fireCd -= dt;
      if ((this.keys['Space'] || this.keys['KeyF'] || TouchState.fire) && this.fireCd <= 0) this.tryFire();
      // медпакет
      if (this.keys['KeyX']) { this.keys['KeyX'] = false; useMedkit(); }
      if (TouchState.interact) { TouchState.interact = false; this.tryInteract(); }
      // небезпека під ногами
      this.hurtCd -= dt;
      const tile = this.tileAt(this.player.x, this.player.y);
      if (tile === 2 && this.hurtCd <= 0 && p.biome.hazard && p.biome.hazard !== 'void') {
        this.hurtCd = 0.5;
        G.player.hp -= 4;
        this.player.flash = 0.25;
        if (G.player.hp <= 0) this.playerDown();
      }
    }

    // --- дрони ---
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.atkCd -= dt;
      e.flash = Math.max(0, e.flash - dt);
      const pd = Math.hypot(this.player.x - e.x, this.player.y - e.y);
      if (!frozen && pd < e.aggro) {
        // погоня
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
        // патрулювання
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
    // найближчий дрон у радіусі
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

    ctx.fillStyle = b.hazard === 'void' ? '#060912' : '#04070f';
    ctx.fillRect(0, 0, W, H);

    // видима зона (приблизно)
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
    for (const n of this.npcs) objs.push({ z: n.x + n.y, kind: 'n', o: n });
    for (const nd of this.nodes) if (nd.amount > 0) objs.push({ z: nd.x + nd.y, kind: 'nd', o: nd });
    for (const e of this.enemies) if (!e.dead) objs.push({ z: e.x + e.y, kind: 'e', o: e });
    objs.push({ z: this.player.x + this.player.y, kind: 'p', o: this.player });
    objs.sort((a, c) => a.z - c.z);
    for (const it of objs) {
      if (it.kind === 'b') this.drawBuilding(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'n') this.drawNpc(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'nd') this.drawNode(ctx, it.o, ox, oy, scale);
      else if (it.kind === 'e') this.drawEnemy(ctx, it.o, ox, oy, scale);
      else this.drawPlayer(ctx, it.o, ox, oy, scale);
    }

    // ранення гравця — червоний спалах
    if (this.player.flash > 0) {
      ctx.fillStyle = `rgba(255,60,40,${this.player.flash * 0.9})`;
      ctx.fillRect(0, 0, W, H);
    }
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
      // блок: скеля або пропасть
      if (b.hazard === 'void') {
        ctx.fillStyle = '#0a1226';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + tw / 2, sy + th / 2);
        ctx.lineTo(sx, sy + th);
        ctx.lineTo(sx - tw / 2, sy + th / 2);
        ctx.closePath();
        ctx.fill();
        return;
      }
      // скеля-куб
      const h = 14 + sh * 12;
      ctx.fillStyle = b.rock;
      ctx.beginPath();
      ctx.moveTo(sx, sy + th / 2 - h);
      ctx.lineTo(sx + tw / 2, sy + th - h);
      ctx.lineTo(sx + tw / 2, sy + th);
      ctx.lineTo(sx, sy + th / 2 + th / 2);
      ctx.lineTo(sx - tw / 2, sy + th);
      ctx.lineTo(sx - tw / 2, sy + th - h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.moveTo(sx, sy + th / 2 - h);
      ctx.lineTo(sx + tw / 2, sy + th - h);
      ctx.lineTo(sx, sy + th - h + th / 2);
      ctx.lineTo(sx - tw / 2, sy + th - h);
      ctx.closePath();
      ctx.fill();
      return;
    }

    // ґрунт / небезпека
    let color = t === 2 ? b.hazard : (sh < 0.5 ? b.groundA : b.groundB);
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
    if (t !== 2 && sh > 0.86) {
      ctx.fillStyle = b.decor;
      ctx.fillRect(sx - 2 * scale, sy + th * 0.42, 4 * scale, 4 * scale);
    }
  }

  drawBuilding(ctx, bd, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(bd.x, bd.y, ox, oy, scale);
    const tw = TW * scale, th = TH * scale;
    const isPad = bd.kind === 'pad';
    const Hh = isPad ? 4 : bd.kind === 'terminal' ? 30 : bd.kind === 'beacon' ? 26 : 22;
    const col = isPad ? '#1f4f6e' : bd.kind === 'terminal' ? '#1e6e5e' : '#4a3f6e';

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

    // корпус (ізокуб)
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(sx, sy + th / 2 - Hh);
    ctx.lineTo(sx + tw / 2, sy + th - Hh);
    ctx.lineTo(sx + tw / 2, sy + th);
    ctx.lineTo(sx, sy + th / 2 + th / 2);
    ctx.lineTo(sx - tw / 2, sy + th);
    ctx.lineTo(sx - tw / 2, sy + th - Hh);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(sx, sy + th / 2 - Hh);
    ctx.lineTo(sx + tw / 2, sy + th - Hh);
    ctx.lineTo(sx, sy + th - Hh + th / 2);
    ctx.lineTo(sx - tw / 2, sy + th - Hh);
    ctx.closePath();
    ctx.fill();
    // дах
    ctx.fillStyle = 'rgba(63,214,238,0.85)';
    ctx.beginPath();
    ctx.moveTo(sx, sy + th / 2 - Hh - 8 * scale);
    ctx.lineTo(sx + tw / 2, sy + th - Hh);
    ctx.lineTo(sx, sy + th / 2 - Hh + 8 * scale);
    ctx.lineTo(sx - tw / 2, sy + th - Hh);
    ctx.closePath();
    ctx.fill();
    if (bd.kind === 'beacon') {
      // промінь маяка
      ctx.strokeStyle = `rgba(255,207,110,${0.4 + Math.sin(this.t * 3) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy - Hh);
      ctx.lineTo(sx, sy - Hh - 46 * scale);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(216,230,247,0.9)';
    ctx.font = `600 ${10 * scale}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(bd.label, sx, sy - Hh - 14 * scale);
  }

  drawNpc(ctx, n, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(n.x, n.y, ox, oy, scale);
    this.drawHumanoid(ctx, sx, sy, n.color, scale, Math.sin(this.t * 2 + n.x) * 1.4, n.name);
  }

  drawPlayer(ctx, pl, ox, oy, scale) {
    const { sx, sy } = this.tileScreen(pl.x, pl.y, ox, oy, scale);
    this.drawHumanoid(ctx, sx, sy, '#5fe6ff', scale, Math.sin(this.t * 9) * 1.8, null, true);
  }

  drawHumanoid(ctx, sx, sy, color, scale, bob, name, isPlayer = false) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 6 * scale, 9 * scale, 4.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    const h = 20 * scale;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(sx - 5 * scale, sy - h + bob, 10 * scale, h - 8 * scale, 3 * scale);
    ctx.fill();
    ctx.fillStyle = '#f2e7d5';
    ctx.beginPath();
    ctx.arc(sx, sy - h - 3 * scale + bob, 4.6 * scale, 0, Math.PI * 2);
    ctx.fill();
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(63,214,238,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 6 * scale, 12 * scale, 6 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (name) {
      ctx.fillStyle = 'rgba(216,230,247,0.85)';
      ctx.font = `600 ${10 * scale}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(name, sx, sy - h - 10 * scale + bob);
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
    ctx.arc(sx, cy, 9 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath();
    ctx.arc(sx, cy, 3.2 * scale, 0, Math.PI * 2);
    ctx.fill();
    // HP-індикатор
    const w = 22 * scale;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(sx - w / 2, cy - 15 * scale, w, 3 * scale);
    ctx.fillStyle = '#ff5a4e';
    ctx.fillRect(sx - w / 2, cy - 15 * scale, w * (e.hp / e.hpMax), 3 * scale);
  }
}
