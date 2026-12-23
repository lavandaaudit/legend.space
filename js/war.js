// ============================================================
// LEGENDA SPACE — ГАЛАКТИКА ВІЙНИ (bellum) · v26
// Місто РОЗРІЗАНЕ ФРОНТОМ НАВПІЛ: легіон тримає західну половину
// мапи, пірати — східну (50×50, «розсели їх на 2 частини карти»).
// По всьому фронту: ракети, що падають з неба, бомбардувальники,
// штурмовики, камікадзе-дрони, вогонь ПВО. Гравець обирає бік у
// діалозі командира (chiefDialog → 'join-war') і ПРОБИВАЄТЬСЯ
// крізь обстріл до командного пункту ворога (квест sq_front).
// Реюзає: iso.gangs (бійці → drawGang), iso.tracers,
// iso.blocked (перешкоди), killEnemy → warDeath (нагороди).
// ============================================================
import { G, addXp, questProgress } from './systems.js';
import { toast } from './ui.js';
import { WAR_TEAMS } from './data.js';

const WAR_SIZE = 50;          // бійців у кожній банді (50×50)
const AGGRO = 16;             // дальність вибору цілі
const SHOOT_R = 6.5;          // дальність вогню
const HIT_CHANCE = 0.62;      // шанс влучання зі стрільби
const MAX_ON_PLAYER = 4;      // максимум ворогів одночасно таргетять гравця
const RESPAWN_MIN = 7;        // респавн бійця: 7-15с
const RESPAWN_RND = 8;
const MAX_CRATERS = 64;

// v26 — авіація і ракети
const ROCKET_DMG = 26;        // пряме поранення ракетою
const BOMB_DMG = 22;          // бомба бомбардувальника
const DRONE_DMG = 20;         // камікадзе-дрон
const MAX_WDRONES = 5;        // камікадзе-дрони одночасно
const MAX_PLANES = 3;         // літаки/бомбардувальники одночасно
const MAX_AATR = 22;          // трасери ПВО

// ------------------------------------------------------------
// СПАВН ВІЙНИ під час генерації міста (викликається з iso.js)
// env: { rnd, tiles, solid, MAP, cx, cy, districtAnchor }
// ------------------------------------------------------------
export function spawnWarCity(iso, p, env) {
  const { rnd, tiles, solid, MAP, cx, cy } = env;
  const FX = Math.round(MAP / 2);            // лінія фронту — рівно посередині мапи
  const freeTile = (x, y) => {
    if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return false;
    const t = tiles[y * MAP + x];
    return (t === 0 || t === 3 || t === 4) && !solid[y * MAP + x];
  };
  const war = {
    active: true,
    frontline: FX,
    score: { A: 0, B: 0 },   // рахунок убитих (у пользу супротивника)
    queue: [],               // респавн {fighter, at}
    fx: [],                  // вибухи {x, y, age, life, big}
    smoke: [],               // разові дими {x, y, age, life, seed}
    craters: [],             // воронки {x, y, r}
    fires: [],               // постійні пожежі {x, y, seed}
    rockets: [],             // ракети {x0,y0,tx,ty,t,dur,side}
    planes: [],              // авіація {kind:'bomber'|'jet', x,y,z,dir,speed,...}
    bombs: [],               // скинуті бомби {x,y,z,t,dur}
    wdrones: [],             // камікадзе-дрони {x,y,z,vx,vy,state,...}
    aatr: [],                // трасери ПВО {x,y,tx,ty,tz,t}
    spawnA: [], spawnB: [],
    hqA: null, hqB: null,    // командні пункти половин
    breakCd: 4,              // кулдаун прориву
    nextRocket: 1.6 + rnd() * 1.6,
    nextPlane: 4 + rnd() * 5,
    nextJet: 7 + rnd() * 6,
    nextAA: 0.6,
    _env: { rnd, tiles, solid, MAP },
  };

  // ---------- ПОЛОВИНИ МАПИ: A — захід від фронту, B — схід ----------
  const gatherSpawns = (team) => {
    // v26 fix: СВОЯ ТОЧКА КОЖНОМУ бійцю (спроб знайти вільний тайл — 90),
    // інакше натовп спавниться купою на 2-3 тайлах
    const pts = [];
    for (let i = 0; i < WAR_SIZE; i++) {
      let found = null;
      for (let tr = 0; tr < 90 && !found; tr++) {
        const deep = rnd();
        const x = team === 'A'
          ? Math.round(8 + rnd() * Math.max(4, FX - 12 - 8))
          : Math.round(FX + 9 + rnd() * Math.max(4, MAP - 9 - (FX + 9)));
        const yy = deep < 0.6 ? cy + (rnd() - 0.5) * 96 : 12 + rnd() * (MAP - 24);
        if (freeTile(x, yy) && Math.hypot(x - cx, yy - cy) > 10) found = [x + 0.5, yy + 0.5];
      }
      pts.push(found || [team === 'A' ? FX - 14 : FX + 14, cy + (rnd() - 0.5) * 40]);
    }
    return pts;
  };
  war.spawnA = gatherSpawns('A');
  war.spawnB = gatherSpawns('B');

  // ---------- КОМАНДНІ ПУНКТИ (квест «Прорив фронту») ----------
  const findHQ = (tx, team) => {
    for (let tr = 0; tr < 220; tr++) {
      const a = rnd() * Math.PI * 2;
      const rr = tr < 60 ? rnd() * 10 : 4 + rnd() * 22;
      const x = Math.round(tx + Math.cos(a) * rr);
      const y = Math.round(cy + Math.sin(a) * 26);
      if (freeTile(x, y) && Math.abs(x - FX) > 10) return { x: x + 0.5, y: y + 0.5, team };
    }
    return { x: team === 'A' ? 10.5 : (MAP - 10.5), y: cy + 0.5, team };
  };
  war.hqA = findHQ(Math.round(MAP * 0.16), 'A');
  war.hqB = findHQ(Math.round(MAP * 0.84), 'B');

  // ---------- ФОРТИФІКАЦІЯ ФРОНТУ: мішки, їжаки, блокпости ----------
  // смуга вздовж лінії фронту — обидві сторони окопались
  const frontUsed = new Set();
  const placeFrontProp = (x, y, nm) => {
    if (x < 3 || y < 3 || x >= MAP - 3 || y >= MAP - 3) return;
    if (frontUsed.has(x + ':' + y) || !freeTile(x, y)) return;
    frontUsed.add(x + ':' + y);
    iso.decor.push({ name: nm, x: x + 0.5, y: y + 0.5, s: 0.9 + rnd() * 0.35, treeTarget: null });
  };
  const FRONT_PROPS = ['war_sandbag', 'war_sandbag', 'war_hedgehog', 'war_block', 'war_rubble', 'war_tank_wreck', 'war_car_wreck'];
  for (let y = 6; y < MAP - 6; y++) {
    for (const side of [-1, 1]) {
      if (rnd() < 0.42) {
        const nm = FRONT_PROPS[Math.floor(rnd() * FRONT_PROPS.length)];
        placeFrontProp(FX + side * (1 + Math.floor(rnd() * 3)), y + (rnd() < 0.5 ? 1 : 0), nm);
      }
    }
    // блокпост-контрольні точки рідше
    if (rnd() < 0.02) placeFrontProp(FX + (rnd() < 0.5 ? -3 : 3), y, 'war_check');
    if (rnd() < 0.018) placeFrontProp(FX + (rnd() < 0.5 ? -2 : 2), y, 'war_tower');
    if (rnd() < 0.012) placeFrontProp(FX + (rnd() < 0.5 ? -4 : 4), y, 'war_stop');
  }
  // глибинні пропси половин: техніка і руїни техніки по своїх боках
  const BACK_PROPS = ['war_tank', 'war_apc', 'war_truck', 'war_ammo', 'war_bus_wreck', 'war_pole', 'war_board', 'war_deadtree', 'barr_s', 'war_sandbag'];
  for (let i = 0; i < 52; i++) {
    const team = rnd() < 0.5 ? 'A' : 'B';
    const x = team === 'A'
      ? Math.round(6 + rnd() * Math.max(4, FX - 10 - 6))
      : Math.round(FX + 11 + rnd() * Math.max(4, MAP - 11 - (FX + 10)));
    const y = Math.round(8 + rnd() * (MAP - 16));
    placeFrontProp(x, y, BACK_PROPS[Math.floor(rnd() * BACK_PROPS.length)]);
  }
  // штаби: щогла, танк, мішки, ящики
  const buildHQ = (hq) => {
    const hx = Math.floor(hq.x), hy = Math.floor(hq.y);
    placeFrontProp(hx, hy, 'war_flagpole');
    placeFrontProp(hx - 1, hy, 'war_sandbag');
    placeFrontProp(hx + 1, hy, 'war_sandbag');
    placeFrontProp(hx, hy - 1, 'war_ammo');
    placeFrontProp(hx - 1, hy - 1, 'war_tank');
    placeFrontProp(hx + 1, hy + 1, 'war_tank_wreck');
  };
  buildHQ(war.hqA);
  buildHQ(war.hqB);

  // ---------- ПОЖЕЖІ І ВОРОНКИ: фронт горить обабіч ----------
  for (let i = 0; i < 14; i++) {
    for (let tr = 0; tr < 30; tr++) {
      const x = Math.round(FX + (rnd() - 0.5) * 44);
      const y = Math.round(cy + (rnd() - 0.5) * 80);
      if (freeTile(x, y)) { war.fires.push({ x: x + 0.5, y: y + 0.5, seed: rnd() * 10 }); break; }
    }
  }
  for (let i = 0; i < 6; i++) {
    for (let tr = 0; tr < 20; tr++) {
      const x = Math.round(6 + rnd() * (MAP - 12)), y = Math.round(6 + rnd() * (MAP - 12));
      if (freeTile(x, y)) { war.fires.push({ x: x + 0.5, y: y + 0.5, seed: rnd() * 10 }); break; }
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = FX + (rnd() - 0.5) * 52, y = cy + (rnd() - 0.5) * 88;
    war.craters.push({ x, y, r: 0.8 + rnd() * 0.7 });
  }

  // бійці 50×50 — у iso.gangs: рендер і вогонь гравця спільні
  const mkFighter = (team, i) => {
    const pts = team === 'A' ? war.spawnA : war.spawnB;
    const pt = pts[i % Math.max(1, pts.length)] || [cx, cy];
    const T = WAR_TEAMS[team];
    return {
      kind: 'gang', war: true, team,
      x: pt[0] + (rnd() - 0.5) * 4, y: pt[1] + (rnd() - 0.5) * 4,
      hp: 55 + p.danger * 12, hpMax: 55 + p.danger * 12,
      dmg: 6 + p.danger * 2, speed: 2.1 + rnd() * 0.7,
      aggro: AGGRO, shootRange: SHOOT_R, atkCd: rnd() * 1.5,
      retargetT: rnd() * 0.5, tgt: null,
      wanderT: 0, vx: 0, vy: 0, walkT: rnd() * 4, dir: team === 'A' ? 'R' : 'L',
      homeX: pt[0], homeY: pt[1],
      color: T.color, gangName: T.name, warName: T.name,
      aggroed: false, flash: 0, dead: false,
    };
  };
  for (let i = 0; i < WAR_SIZE; i++) iso.gangs.push(mkFighter('A', i));
  for (let i = 0; i < WAR_SIZE; i++) iso.gangs.push(mkFighter('B', i));
  toast(`ФРОНТ РОЗРІЗАВ МІСТО НАВПІЛ: ${WAR_TEAMS.A.name} (захід) × ${WAR_TEAMS.B.name} (схід) — ОБЕРИ БІК У КОМАНДИРА [E]`, 5600, 'bad');
  return war;
}

// ------------------------------------------------------------
// ВНУТРІШНІ ЕФЕКТИ ВІЙНИ
// ------------------------------------------------------------
function boom(iso, war, x, y, big) {
  war.fx.push({ x, y, age: 0, life: big ? 1.0 : 0.75, big: !!big });
  if (war.smoke.length < 30) war.smoke.push({ x, y, age: 0, life: 2.6, seed: Math.random() * 7 });
  if (war.craters.length < MAX_CRATERS && Math.random() < (big ? 0.9 : 0.45)) {
    war.craters.push({ x, y, r: big ? 1.0 + Math.random() * 0.7 : 0.7 + Math.random() * 0.6 });
  }
  if (Math.random() < (big ? 0.7 : 0.4) && war.fires.length < 40) {
    war.fires.push({ x, y, seed: Math.random() * 10 });
  }
}

// шквал по землі: бійці в радіусі гинуть, гравець — поранений
function blastDamage(iso, war, x, y, r, dmg) {
  for (const f of iso.gangs) {
    if (f.war && !f.dead && Math.hypot(f.x - x, f.y - y) < r) {
      f.hp -= dmg;
      f.flash = 0.2;
      if (f.hp <= 0) warDeath(iso, f, false);
    }
  }
  const dp = Math.hypot(iso.player.x - x, iso.player.y - y);
  if (dp < r + 0.8) {
    const k = 1 - Math.max(0, dp - 1) / r;
    G.player.hp -= Math.max(6, dmg * k);
    iso.player.flash = 0.3;
    if (G.player.hp <= 0) iso.playerDown();
  }
}

function spawnRocket(war, MAP, target) {
  // ракета летить з неба протилежного боку фронту
  const side = target.x < war.frontline ? 'B' : 'A';   // стріляють звідти, де цілі нема
  const x0 = side === 'A' ? target.x - (10 + Math.random() * 8) : target.x + (10 + Math.random() * 8);
  const y0 = target.y - (6 + Math.random() * 10);
  war.rockets.push({
    x0, y0, tx: target.x, ty: target.y, side,
    t: 0, dur: 1.5 + Math.random() * 0.9,
  });
}

function spawnPlane(war, MAP, cy, kind) {
  const dir = Math.random() < 0.5 ? 1 : -1;
  war.planes.push({
    kind,
    dir,
    x: dir > 0 ? -4 : MAP + 4,
    y: 12 + Math.random() * (MAP - 24),
    z: kind === 'bomber' ? 13 + Math.random() * 3 : 15 + Math.random() * 4,
    speed: kind === 'bomber' ? 6.5 + Math.random() * 2 : 13 + Math.random() * 5,
    sway: Math.random() * 9,
    dropGap: 0,          // лічильник відстані для скидання бомб
  });
  if (kind === 'bomber') toast('БОМБАРДУВАЛЬНИК ІДЕ НА КВАРТАЛ — ВІДХОДЬ ЗІ СМУГИ', 3000, 'bad');
}

function spawnWarDrone(war, MAP, cy) {
  const dir = Math.random() < 0.5 ? 1 : -1;
  war.wdrones.push({
    x: dir > 0 ? -2 : MAP + 2,
    y: 10 + Math.random() * (MAP - 20),
    z: 7.5 + Math.random() * 2.5,
    vx: dir * (4 + Math.random() * 2.4),
    vy: (Math.random() - 0.5) * 1.4,
    state: 'patrol', tgt: null, ttl: 16 + Math.random() * 10,
    bob: Math.random() * 7,
  });
}

// ------------------------------------------------------------
// ОНОВЛЕННЯ ВІЙНИ (викликається з iso.update щокадр)
// ------------------------------------------------------------
export function updateWar(iso, dt, frozen) {
  const war = iso.war;
  if (!war) return;
  const MAP = war._env.MAP, cy = MAP / 2;
  const side = G.warSide || null;
  const alive = { A: [], B: [] };
  let onPlayer = 0;   // скільки бійців зараз цілить у гравця
  for (const f of iso.gangs) {
    if (!f.war || f.dead) continue;
    alive[f.team].push(f);
    if (f.tgt === iso.player) onPlayer++;
    f.atkCd -= dt;
    f.retargetT -= dt;
    f.flash = Math.max(0, f.flash - dt);
  }
  const pickTarget = (f) => {
    let best = null, bd = Infinity;
    const foe = alive[f.team === 'A' ? 'B' : 'A'];
    for (const e of foe) {
      const d = Math.hypot(e.x - f.x, e.y - f.y);
      if (d < bd) { bd = d; best = e; }
    }
    // ворожий до гравця бік: рейнджер у фокусі, але тиснути на нього
    // одночасно мають максимум MAX_ON_PLAYER бійців — інші воюють із солдатами
    if (side && side !== f.team && onPlayer < MAX_ON_PLAYER) {
      const dp = Math.hypot(iso.player.x - f.x, iso.player.y - f.y);
      if (dp <= AGGRO && dp < bd * 1.15) { bd = dp; best = iso.player; }
    }
    return best && bd <= AGGRO ? best : null;
  };
  const fight = (f) => {
    if (f.retargetT <= 0 || (f.tgt && f.tgt.dead)) {
      f.retargetT = 0.35 + Math.random() * 0.3;
      f.tgt = pickTarget(f);
    }
    const tgt = f.tgt && !f.tgt.dead ? f.tgt : null;
    if (tgt) {
      const dx = tgt.x - f.x, dy = tgt.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d, uy = dy / d;
      const vert = ux + uy, horiz = ux - uy;
      f.dir = Math.abs(vert) >= Math.abs(horiz) ? (vert > 0 ? 'F' : 'B') : (horiz > 0 ? 'R' : 'L');
      if (d > f.shootRange * 0.8) {
        const sp = f.speed * dt;
        const nx = f.x + ux * sp, ny = f.y + uy * sp;
        if (!iso.blocked(nx, f.y)) f.x = nx;
        if (!iso.blocked(f.x, ny)) f.y = ny;
        f.walkT += dt * 7;
      } else {
        f.walkT += dt * 1.6;
        if (f.atkCd <= 0) {
          f.atkCd = 0.85 + Math.random() * 0.9;
          warShoot(iso, f, tgt, d);
        }
      }
    } else {
      // без цілі — наступ УГЛИБ ВОРОЖОЇ ПОЛОВИНИ (фронт рухається обабіч)
      const adv = f.team === 'A' ? 1 : -1;
      const sp = f.speed * 0.5 * dt;
      const nx = f.x + adv * sp, ny = f.y + (Math.random() - 0.5) * sp;
      if (!iso.blocked(nx, f.y)) f.x = nx;
      if (!iso.blocked(f.x, ny)) f.y = ny;
      f.walkT += dt * 3;
      f.dir = adv > 0 ? 'R' : 'L';
    }
  };
  if (!frozen) {
    for (const f of alive.A) fight(f);
    for (const f of alive.B) fight(f);
    // v26: розштовх — скупчені бійці розходяться (фронт виглядає строєм,
    // а не грудкою): відштовхування від сусідів того самого загону
    const all = alive.A.concat(alive.B);
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1.44 || d2 < 1e-4) continue;   // ближче за 1.2 тайла
        const d = Math.sqrt(d2);
        const push = (1.2 - d) * 0.5;
        const ux = dx / d, uy = dy / d;
        if (!iso.blocked(a.x - ux * push, a.y - uy * push)) { a.x -= ux * push; a.y -= uy * push; }
        if (!iso.blocked(b.x + ux * push, b.y + uy * push)) { b.x += ux * push; b.y += uy * push; }
      }
    }
  }
  // респавн полеглих — тиск 50×50 не слабне
  for (let i = war.queue.length - 1; i >= 0; i--) {
    const q = war.queue[i];
    if (iso.t < q.at) continue;
    war.queue.splice(i, 1);
    respawnFighter(war, q.fighter);
  }

  // ================= v26: РАКЕТИ =================
  war.nextRocket -= dt;
  if (war.nextRocket <= 0 && !frozen) {
    war.nextRocket = 1.1 + Math.random() * 1.7;
    let tgt;
    if (Math.random() < 0.38) {
      // прицільний обстріл — поряд із гравцем (пробиратись небезпечно!)
      tgt = { x: iso.player.x + (Math.random() - 0.5) * 9, y: iso.player.y + (Math.random() - 0.5) * 9 };
    } else {
      tgt = {
        x: war.frontline + (Math.random() - 0.5) * 62,
        y: 10 + Math.random() * (MAP - 20),
      };
    }
    tgt.x = Math.max(3, Math.min(MAP - 3, tgt.x));
    tgt.y = Math.max(3, Math.min(MAP - 3, tgt.y));
    spawnRocket(war, MAP, tgt);
  }
  for (let i = war.rockets.length - 1; i >= 0; i--) {
    const r = war.rockets[i];
    r.t += dt;
    if (r.t >= r.dur) {
      war.rockets.splice(i, 1);
      boom(iso, war, r.tx, r.ty, true);
      blastDamage(iso, war, r.tx, r.ty, 2.7, 30 + Math.random() * 18);
      continue;
    }
    // димний слід
    if (Math.random() < dt * 22 && war.smoke.length < 34) {
      const k = r.t / r.dur;
      const cx2 = r.x0 + (r.tx - r.x0) * k, cy2 = r.y0 + (r.ty - r.y0) * k;
      war.smoke.push({ x: cx2, y: cy2, age: 0, life: 1.2, seed: Math.random() * 7, hi: (1 - k) * 15 });
    }
  }

  // ================= v26: АВІАЦІЯ =================
  war.nextPlane -= dt;
  if (war.nextPlane <= 0 && !frozen && war.planes.filter(pl => pl.kind === 'bomber').length < 2) {
    war.nextPlane = 11 + Math.random() * 8;
    spawnPlane(war, MAP, cy, 'bomber');
  }
  war.nextJet -= dt;
  if (war.nextJet <= 0 && !frozen && war.planes.length < MAX_PLANES) {
    war.nextJet = 8 + Math.random() * 7;
    spawnPlane(war, MAP, cy, 'jet');
  }
  for (let i = war.planes.length - 1; i >= 0; i--) {
    const pl = war.planes[i];
    pl.x += pl.dir * pl.speed * dt;
    pl.y += Math.sin(pl.x * 0.09 + pl.sway) * dt * 2.2;
    // бомбардувальник скидає серію вздовж курса
    if (pl.kind === 'bomber' && !frozen) {
      pl.dropGap += pl.speed * dt;
      if (pl.dropGap > 3.4 && pl.x > 6 && pl.x < MAP - 6) {
        pl.dropGap = 0;
        war.bombs.push({ x: pl.x, y: pl.y, z: pl.z, t: 0, dur: 0.75 });
      }
    }
    if (pl.x < -8 || pl.x > MAP + 8) war.planes.splice(i, 1);
  }
  // бомби падають
  for (let i = war.bombs.length - 1; i >= 0; i--) {
    const b = war.bombs[i];
    b.t += dt;
    if (b.t >= b.dur) {
      war.bombs.splice(i, 1);
      boom(iso, war, b.x, b.y, false);
      blastDamage(iso, war, b.x, b.y, 2.2, 24 + Math.random() * 14);
    }
  }

  // ================= v26: КАМІКАДЗЕ-ДРОНИ =================
  const liveDrones = war.wdrones.length;
  if (liveDrones < MAX_WDRONES && Math.random() < dt * 0.5 && !frozen) {
    spawnWarDrone(war, MAP, cy);
  }
  for (let i = war.wdrones.length - 1; i >= 0; i--) {
    const dr = war.wdrones[i];
    dr.ttl -= dt;
    dr.bob += dt * 6;
    if (dr.state === 'patrol') {
      dr.x += dr.vx * dt;
      dr.y += dr.vy * dt + Math.sin(dr.bob) * dt * 0.6;
      // вибір цілі: бійці біля курсу або гравець
      let tgt = null, bd = 7;
      for (const f of iso.gangs) {
        if (!f.war || f.dead) continue;
        const d = Math.hypot(f.x - dr.x, f.y - dr.y);
        if (d < bd) { bd = d; tgt = f; }
      }
      const dpl = Math.hypot(iso.player.x - dr.x, iso.player.y - dr.y);
      if (dpl < 6.5 && Math.random() < 0.02) { tgt = iso.player; bd = dpl; }
      if (tgt || dr.ttl <= 0) {
        if (!tgt) { war.wdrones.splice(i, 1); continue; }
        dr.state = 'dive';
        dr.tx = tgt.x; dr.ty = tgt.y;
      }
    } else if (dr.state === 'dive') {
      const dx = dr.tx - dr.x, dy = dr.ty - dr.y;
      const d = Math.hypot(dx, dy) || 1;
      dr.x += (dx / d) * 9 * dt;
      dr.y += (dy / d) * 9 * dt;
      dr.z -= 4.6 * dt;
      if (dr.z <= 0.35 || d < 0.5) {
        war.wdrones.splice(i, 1);
        boom(iso, war, dr.x, dr.y, false);
        blastDamage(iso, war, dr.x, dr.y, 1.9, DRONE_DMG + Math.random() * 10);
        continue;
      }
    }
    if (dr.x < -4 || dr.x > MAP + 4) war.wdrones.splice(i, 1);
  }

  // ================= v26: ПВО — трасери в небо =================
  war.nextAA -= dt;
  if (war.nextAA <= 0 && !frozen) {
    war.nextAA = 0.4 + Math.random() * 0.8;
    const sky = war.planes.length ? war.planes[Math.floor(Math.random() * war.planes.length)] : null;
    if (sky && war.aatr.length < MAX_AATR) {
      war.aatr.push({
        x: sky.x + (Math.random() - 0.5) * 26, y: sky.y + (Math.random() - 0.5) * 18,
        tx: sky.x, ty: sky.y, tz: sky.z - 0.6,
        t: 0, dur: 0.55,
      });
    }
  }
  for (let i = war.aatr.length - 1; i >= 0; i--) {
    war.aatr[i].t += dt;
    if (war.aatr[i].t >= war.aatr[i].dur) war.aatr.splice(i, 1);
  }

  // ================= v26: КВЕСТ «ПРОРИВ ФРОНТУ» =================
  war.breakCd -= dt;
  if (war.breakCd <= 0) {
    const enemy = side === 'A' ? 'B' : 'A';    // без вибору боку — штаб Піратів
    const hq = enemy === 'A' ? war.hqA : war.hqB;
    if (hq && Math.hypot(iso.player.x - hq.x, iso.player.y - hq.y) < 4.4) {
      war.breakCd = 14;
      if (questProgress('sq_front', 1)) {
        toast(`ПРОРИВ! Командний пункт ${WAR_TEAMS[enemy].name} досягнуто крізь обстріл`, 3600, 'good');
        addXp(30);
      } else {
        toast(`КОМАНДНИЙ ПУНКТ ${WAR_TEAMS[enemy].name} — візьми завдання «Прорив фронту» у сержанта Гріма [E]`, 4200, 'warn');
      }
    }
  }

  // життєвий цикл ефектів
  for (let i = war.fx.length - 1; i >= 0; i--) {
    war.fx[i].age += dt;
    if (war.fx[i].age > war.fx[i].life) war.fx.splice(i, 1);
  }
  for (let i = war.smoke.length - 1; i >= 0; i--) {
    war.smoke[i].age += dt;
    if (war.smoke[i].age > war.smoke[i].life) war.smoke.splice(i, 1);
  }
}

// постріл: трасер + шанс влучання + пошкодження
function warShoot(iso, f, tgt, d) {
  const hit = d < 1.2 || Math.random() < HIT_CHANCE;
  const tx = hit ? tgt.x : tgt.x + (Math.random() - 0.5) * 2.4;
  const ty = hit ? tgt.y : tgt.y + (Math.random() - 0.5) * 2.4;
  iso.tracers.push({ x1: f.x, y1: f.y, x2: tx, y2: ty, t: 0.13, war: true });
  if (!hit) return;
  if (tgt === iso.player) {
    G.player.hp -= f.dmg;
    iso.player.flash = 0.25;
    if (G.player.hp <= 0) iso.playerDown();
  } else {
    tgt.hp -= f.dmg;
    tgt.flash = 0.18;
    if (tgt.hp <= 0) warDeath(iso, tgt, false);
  }
}

// смерть бійця: вибух, дим, воронка, респавн, нагороди гравцеві
export function warDeath(iso, f, byPlayer) {
  if (f.dead) return;
  f.dead = true;
  f.tgt = null;
  const war = iso.war;
  if (!war) return;
  const other = f.team === 'A' ? 'B' : 'A';
  war.score[other]++;
  war.fx.push({ x: f.x, y: f.y, age: 0, life: 0.75 });
  if (war.smoke.length < 24) war.smoke.push({ x: f.x, y: f.y, age: 0, life: 2.2, seed: Math.random() * 7 });
  if (war.craters.length < MAX_CRATERS && Math.random() < 0.35) {
    war.craters.push({ x: f.x, y: f.y, r: 0.7 + Math.random() * 0.6 });
  }
  war.queue.push({ fighter: f, at: iso.t + RESPAWN_MIN + Math.random() * RESPAWN_RND });
  if (byPlayer) {
    const p = iso.planet;
    const coins = 35 + Math.floor(Math.random() * 35);
    G.player.credits += coins;
    G.kills.total++;
    G.kills.byPlanet[p.id] = (G.kills.byPlanet[p.id] || 0) + 1;
    addXp(16 + p.danger * 4);
    questProgress('sq_rupture', 1);
    const foeName = WAR_TEAMS[other] ? WAR_TEAMS[other].name : 'ВОРОГ';
    toast(`${foeName}: БІЙЦЯ ЗНЕЗБРОЄНО · +${coins} монет`, 1900, 'good');
  }
}

function respawnFighter(war, f) {
  const pts = f.team === 'A' ? war.spawnA : war.spawnB;
  if (pts.length) {
    const pt = pts[Math.floor(Math.random() * pts.length)];
    f.x = pt[0] + (Math.random() - 0.5) * 4;
    f.y = pt[1] + (Math.random() - 0.5) * 4;
  }
  f.dead = false;
  f.hp = f.hpMax;
  f.aggroed = false;
  f.tgt = null;
  f.flash = 0;
  f.atkCd = 0.5;
  f.retargetT = 0;
}

// ------------------------------------------------------------
// РЕНДЕР ЕФЕКТІВ ВІЙНИ
// drawWarGround — під об'єктами (фронт, воронки, вогонь, штаби),
// drawWarAir — над об'єктами (ракети, авіація, дрони, вибухи, дим)
// ------------------------------------------------------------
export function drawWarGround(ctx, iso, ox, oy, scale) {
  const war = iso.war;
  if (!war) return;
  const t = iso.t;
  const MAP = war._env.MAP;

  // ---------- ФРОНТ: випалена смуга + окопи посередині мапи ----------
  ctx.strokeStyle = 'rgba(16,12,9,0.30)';
  ctx.lineWidth = 10 * scale;
  ctx.beginPath();
  let started = false;
  for (let y = 2; y < MAP - 2; y += 2) {
    const { sx, sy } = iso.tileScreen(war.frontline + 0.5, y + 0.5, ox, oy, scale);
    if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  // зигзаг окопу
  ctx.strokeStyle = 'rgba(30,22,14,0.42)';
  ctx.lineWidth = 2.4 * scale;
  ctx.beginPath();
  started = false;
  for (let y = 2; y < MAP - 2; y += 3) {
    const off = (Math.floor(y / 3) % 2 === 0) ? -0.7 : 0.7;
    const { sx, sy } = iso.tileScreen(war.frontline + 0.5 + off, y + 1.5, ox, oy, scale);
    if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
  }
  ctx.stroke();

  // воронки від вибухів
  for (const c of war.craters) {
    const { sx, sy } = iso.tileScreen(c.x, c.y, ox, oy, scale);
    ctx.fillStyle = 'rgba(10,8,6,0.36)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, c.r * 14 * scale, c.r * 7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,28,18,0.5)';
    ctx.lineWidth = 1.2 * scale;
    ctx.stroke();
  }
  // постійні пожежі: полум'я, що трипає
  for (const fr of war.fires) {
    const { sx, sy } = iso.tileScreen(fr.x, fr.y, ox, oy, scale);
    const fl = Math.sin(t * 13 + fr.seed) * 0.5 + 0.5;
    const fh = (9 + fl * 7) * scale;
    ctx.fillStyle = `rgba(255,${90 + fl * 70 | 0},20,${0.55 + fl * 0.3})`;
    ctx.beginPath();
    ctx.moveTo(sx - 5 * scale, sy);
    ctx.quadraticCurveTo(sx, sy - fh * 1.6, sx + 5 * scale, sy);
    ctx.fill();
    ctx.fillStyle = `rgba(255,220,120,${0.5 + fl * 0.3})`;
    ctx.beginPath();
    ctx.moveTo(sx - 2.4 * scale, sy);
    ctx.quadraticCurveTo(sx, sy - fh, sx + 2.4 * scale, sy);
    ctx.fill();
  }
}
function THiso(iso) { return iso.TH || 28; }

export function drawWarAir(ctx, iso, ox, oy, scale) {
  const war = iso.war;
  if (!war) return;
  const t = iso.t;

  // ---------- v26 ШТАБИ: вимпел команди над будівлями (квест «Прорив») ----------
  const hqDraw = (hq) => {
    if (!hq) return;
    const T = WAR_TEAMS[hq.team];
    const { sx, sy } = iso.tileScreen(hq.x, hq.y, ox, oy, scale);
    const pulse = 0.55 + Math.sin(t * 2.2 + (hq.team === 'A' ? 0 : 2.1)) * 0.25;
    // пунктирне кільце командного пункту
    ctx.strokeStyle = `rgba(${T.color === '#ff5a4e' ? '255,90,78' : '255,200,110'},${(pulse * 0.5).toFixed(3)})`;
    ctx.lineWidth = 2 * scale;
    ctx.setLineDash([7 * scale, 5 * scale]);
    ctx.beginPath();
    ctx.ellipse(sx, sy + 12 * scale, 4.4 * 14 * scale, 4.4 * 7 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // щогла + вимпел кольору команди (висить над руїнами, видно здалеку)
    const fy = sy - 34 * scale;
    ctx.strokeStyle = 'rgba(210,214,218,0.9)';
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(sx, sy + 6 * scale);
    ctx.lineTo(sx, fy);
    ctx.stroke();
    const wav = Math.sin(t * 4 + hq.x) * 3 * scale;
    ctx.fillStyle = T.color;
    ctx.beginPath();
    ctx.moveTo(sx, fy);
    ctx.quadraticCurveTo(sx + 10 * scale, fy + 3 * scale + wav, sx + 19 * scale, fy + 5 * scale);
    ctx.lineTo(sx + 19 * scale, fy + 13 * scale + wav * 0.6);
    ctx.quadraticCurveTo(sx + 9 * scale, fy + 11 * scale, sx, fy + 13 * scale);
    ctx.closePath();
    ctx.fill();
  };
  hqDraw(war.hqA);
  hqDraw(war.hqB);

  // ---------- дими: разові (вибухи) + стовпчики над пожежами ----------
  const puff = (x, y, a, r) => {
    ctx.fillStyle = `rgba(70,64,60,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const s of war.smoke) {
    const { sx, sy } = iso.tileScreen(s.x, s.y, ox, oy, scale);
    const k = s.age / s.life;
    const hi = s.hi ? s.hi * THiso(iso) * scale : 0;   // дим ракетного сліду висить у небі
    puff(sx + Math.sin(s.seed + s.age * 2) * 6 * scale, sy - (10 + k * 34) * scale - hi, (0.4 * (1 - k)).toFixed(3) * 1, (5 + k * 12) * scale);
  }
  for (const fr of war.fires) {
    const { sx, sy } = iso.tileScreen(fr.x, fr.y, ox, oy, scale);
    const k = (t * 0.35 + fr.seed) % 1;
    puff(sx + Math.sin(fr.seed + t) * 5 * scale, sy - (14 + k * 30) * scale, 0.16 * (1 - k), (4 + k * 10) * scale);
  }

  // ---------- v26: ПВО — трасери в небо ----------
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const a of war.aatr) {
    const from = iso.tileScreen(a.x, a.y, ox, oy, scale);
    const to = iso.tileScreen(a.tx, a.ty, ox, oy, scale);
    const k = a.t / a.dur;
    const hx = from.sx + (to.sx - from.sx) * k;
    const hy = from.sy + (to.sy - from.sy) * k - a.tz * THiso(iso) * scale * k;
    ctx.strokeStyle = `rgba(255,${210 - k * 60 | 0},140,${0.85 * (1 - k * 0.4)})`;
    ctx.lineWidth = 1.7 * scale;
    ctx.beginPath();
    ctx.moveTo(from.sx, from.sy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }
  ctx.restore();

  // ---------- v26: АВІАЦІЯ — бомбардувальники й штурмовики ----------
  for (const pl of war.planes) {
    const { sx, sy } = iso.tileScreen(pl.x, pl.y, ox, oy, scale);
    const az = pl.z * THiso(iso) * scale;
    // тінь на землі
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 16 * scale, 7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    const bomber = pl.kind === 'bomber';
    const L = bomber ? 48 : 32, W2 = bomber ? 42 : 34;
    ctx.save();
    ctx.translate(sx, sy - az);
    // корпус і крила — силует
    ctx.fillStyle = bomber ? 'rgba(52,56,62,0.97)' : 'rgba(44,50,58,0.97)';
    ctx.beginPath();
    ctx.ellipse(0, 0, L * scale * 0.5, 6.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // контур — літак читається на сірому небі
    ctx.strokeStyle = bomber ? 'rgba(150,158,168,0.8)' : 'rgba(140,150,160,0.8)';
    ctx.lineWidth = 1.6 * scale;
    ctx.stroke();
    ctx.fillStyle = bomber ? 'rgba(52,56,62,0.95)' : 'rgba(44,50,58,0.95)';
    ctx.beginPath();
    ctx.moveTo(-L * 0.1 * scale, -W2 * 0.5 * scale);
    ctx.lineTo(L * 0.16 * scale, 0);
    ctx.lineTo(-L * 0.1 * scale, W2 * 0.5 * scale);
    ctx.lineTo(-L * 0.26 * scale, W2 * 0.22 * scale);
    ctx.lineTo(-L * 0.26 * scale, -W2 * 0.22 * scale);
    ctx.closePath();
    ctx.fill();
    // хвіст
    ctx.fillStyle = 'rgba(60,64,70,0.95)';
    ctx.fillRect(-L * 0.5 * scale, -3 * scale, L * 0.2 * scale, 6 * scale);
    // навігаційні вогні
    const blink = Math.sin(t * 6 + pl.sway * 3) > 0.2;
    if (blink) {
      ctx.fillStyle = pl.dir > 0 ? 'rgba(90,255,120,0.95)' : 'rgba(255,80,60,0.95)';
      ctx.beginPath();
      ctx.arc(-L * 0.24 * scale, 0, 2.2 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // реактивний слід
    ctx.strokeStyle = bomber ? 'rgba(180,190,200,0.2)' : 'rgba(150,170,190,0.26)';
    ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    ctx.moveTo(sx - pl.dir * L * 0.6 * scale, sy - az);
    ctx.lineTo(sx - pl.dir * (L * 0.6 + 26) * scale, sy - az + 3 * scale);
    ctx.stroke();
  }

  // ---------- v26: БОМБИ, ЩО ПАДАЮТЬ ----------
  for (const b of war.bombs) {
    const { sx, sy } = iso.tileScreen(b.x, b.y, ox, oy, scale);
    const k = b.t / b.dur;
    const az = b.z * (1 - k) * THiso(iso) * scale;
    ctx.fillStyle = 'rgba(20,20,22,0.95)';
    ctx.beginPath();
    ctx.ellipse(sx, sy - az, 2.6 * scale, 4.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // свист-слід
    ctx.strokeStyle = 'rgba(200,204,210,0.28)';
    ctx.lineWidth = 1.4 * scale;
    ctx.beginPath();
    ctx.moveTo(sx, sy - az - 12 * scale);
    ctx.lineTo(sx, sy - az);
    ctx.stroke();
  }

  // ---------- v26: КАМІКАДЗЕ-ДРОНИ ----------
  for (const dr of war.wdrones) {
    const { sx, sy } = iso.tileScreen(dr.x, dr.y, ox, oy, scale);
    const az = dr.z * THiso(iso) * scale;
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 6 * scale, 3 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    const dy = sy - az + Math.sin(dr.bob) * 2.4 * scale;
    // корпус
    ctx.fillStyle = dr.state === 'dive' ? 'rgba(60,44,36,0.96)' : 'rgba(44,46,50,0.96)';
    ctx.beginPath();
    ctx.ellipse(sx, dy, 7 * scale, 3.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // крила
    ctx.fillRect(sx - 9 * scale, dy - 1.2 * scale, 18 * scale, 2.4 * scale);
    // ротори — мутні кола
    ctx.strokeStyle = 'rgba(140,146,152,0.5)';
    ctx.lineWidth = 1.1 * scale;
    ctx.beginPath();
    ctx.ellipse(sx - 7 * scale, dy - 1.6 * scale, 4.4 * scale, 1.8 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(sx + 7 * scale, dy - 1.6 * scale, 4.4 * scale, 1.8 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    // ЧЕРВОНИЙ вогонь + заряд камікадзе
    const led = Math.sin(t * 9 + dr.bob) > 0;
    ctx.fillStyle = led ? 'rgba(255,50,36,0.95)' : 'rgba(120,30,24,0.6)';
    ctx.beginPath();
    ctx.arc(sx, dy - 3.4 * scale, 1.7 * scale, 0, Math.PI * 2);
    ctx.fill();
    if (dr.state === 'dive') {
      ctx.fillStyle = `rgba(255,${130 + Math.sin(t * 22) * 40 | 0},40,0.7)`;
      ctx.beginPath();
      ctx.arc(sx, dy + 3.6 * scale, 2.6 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------- v26: РАКЕТИ, ЩО ПАДАЮТЬ ----------
  for (const r of war.rockets) {
    const k = r.t / r.dur;
    const cx2 = r.x0 + (r.tx - r.x0) * k;
    const cy2 = r.y0 + (r.ty - r.y0) * k;
    const cur = iso.tileScreen(cx2, cy2, ox, oy, scale);
    const drop = (1 - k) * 24 * THiso(iso) * scale;
    const hx = cur.sx, hy = cur.sy - drop;
    // слід
    ctx.strokeStyle = 'rgba(235,238,242,0.5)';
    ctx.lineWidth = 2.4 * scale;
    ctx.beginPath();
    ctx.moveTo(hx - 3 * scale, hy - 26 * scale);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,170,80,0.55)';
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    ctx.moveTo(hx - 2 * scale, hy - 40 * scale);
    ctx.lineTo(hx, hy - 4 * scale);
    ctx.stroke();
    // голова
    ctx.fillStyle = 'rgba(28,28,30,0.95)';
    ctx.beginPath();
    ctx.moveTo(hx - 2.6 * scale, hy);
    ctx.lineTo(hx + 2.6 * scale, hy);
    ctx.lineTo(hx, hy + 7 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(255,${150 + Math.sin(t * 30) * 50 | 0},60,0.9)`;
    ctx.beginPath();
    ctx.arc(hx, hy + 8 * scale, 2.4 * scale, 0, Math.PI * 2);
    ctx.fill();
    // маркер цілі на землі — червона прицільна окружність
    ctx.strokeStyle = `rgba(255,60,40,${0.35 + 0.3 * Math.sin(t * 9)})`;
    ctx.lineWidth = 1.6 * scale;
    ctx.beginPath();
    ctx.ellipse(cur.sx, cur.sy, 3.2 * 14 * scale * (0.6 + k * 0.6), 3.2 * 7 * scale * (0.6 + k * 0.6), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ---------- вибухи: спалах + кільце, що розходиться ----------
  for (const b of war.fx) {
    const { sx, sy } = iso.tileScreen(b.x, b.y, ox, oy, scale);
    const k = b.age / b.life;
    const r = (b.big ? 10 + k * 44 : 6 + k * 26) * scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,${170 - k * 90 | 0},40,${(0.55 * (1 - k)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy - 10 * scale, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255,220,140,${(0.8 * (1 - k)).toFixed(3)})`;
    ctx.lineWidth = (b.big ? 3.2 : 2.4) * scale * (1 - k) + 0.6;
    ctx.beginPath();
    ctx.arc(sx, sy - 10 * scale, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // іскри
    if (k < 0.5) {
      ctx.fillStyle = `rgba(255,240,180,${(0.9 * (1 - k * 2)).toFixed(3)})`;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + b.x;
        const rr = (k * 30 + 4) * scale;
        ctx.fillRect(sx + Math.cos(a) * rr, sy - 10 * scale + Math.sin(a) * rr * 0.6, 2.2 * scale, 2.2 * scale);
      }
    }
  }
}
