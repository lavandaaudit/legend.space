// ============================================================
// LEGENDA SPACE — ГАЛАКТИКА ВІЙНИ (bellum) · v21
// Міська війна банд 50×50: два фронти, вогонь трасерами,
// вибухи, дим, постійні пожежі й кратери. Гравець обирає бік
// у діалозі командира (chiefDialog → 'join-war').
// Реюзає: iso.gangs (бійці → drawGang), iso.tracers (лінії вогню),
// iso.blocked (перешкоди), killEnemy → warDeath (нагороди).
// ============================================================
import { G, addXp, questProgress } from './systems.js';
import { toast } from './ui.js';
import { WAR_TEAMS } from './data.js';

const WAR_SIZE = 50;          // бійців у кожній банді (50×50)
const AGGRO = 16;             // дальність вибору цілі
const SHOOT_R = 6.5;          // дальність вогню
const HIT_CHANCE = 0.62;      // шанс влучання зі стрільби
const MAX_ON_PLAYER = 4;      // v21: максимум ворогів одночасно таргетять гравця
const RESPAWN_MIN = 7;        // респавн бійця: 7-15с
const RESPAWN_RND = 8;
const MAX_CRATERS = 42;

// ------------------------------------------------------------
// СПАВН ВІЙНИ під час генерації міста (викликається з iso.js)
// env: { rnd, tiles, solid, MAP, cx, cy, districtAnchor }
// ------------------------------------------------------------
export function spawnWarCity(iso, p, env) {
  const { rnd, tiles, solid, MAP, cx, cy, districtAnchor } = env;
  const freeTile = (x, y) => {
    if (x < 2 || y < 2 || x >= MAP - 2 || y >= MAP - 2) return false;
    const t = tiles[y * MAP + x];
    return (t === 0 || t === 3 || t === 4) && !solid[y * MAP + x];
  };
  const war = {
    active: true,
    score: { A: 0, B: 0 },   // рахунок убитих (у пользу супротивника)
    queue: [],               // респавн {fighter, at}
    fx: [],                  // вибухи {x, y, age, life}
    smoke: [],               // разові дими {x, y, age, life, seed}
    craters: [],             // воронки {x, y, r}
    fires: [],               // постійні пожежі {x, y, seed}
    spawnA: [], spawnB: [],
    _env: { rnd, tiles, solid, MAP },
  };
  // лінії фронту: промзона (захід) проти старого міста (схід)
  const gatherSpawns = (side) => {
    const pts = [];
    const an = districtAnchor(side === 'A' ? 'industrial' : 'oldtown');
    const bx = side === 'A' ? Math.max(8, an.x - 30) : Math.min(MAP - 9, an.x + 30);
    for (let i = 0; i < WAR_SIZE; i++) {
      for (let tr = 0; tr < 24; tr++) {
        const x = Math.round(bx + (rnd() - 0.5) * 14);
        const y = Math.round(an.y + (rnd() - 0.5) * 44);
        if (freeTile(x, y) && Math.hypot(x - cx, y - cy) > 10) { pts.push([x + 0.5, y + 0.5]); break; }
      }
    }
    return pts;
  };
  war.spawnA = gatherSpawns('A');
  war.spawnB = gatherSpawns('B');
  // постійні пожежі вздовж фронту (полум'я + дим кожен кадр)
  const nFires = 6 + Math.floor(rnd() * 4);
  for (let i = 0; i < nFires; i++) {
    for (let tr = 0; tr < 30; tr++) {
      const x = Math.round(cx + (rnd() - 0.5) * 64), y = Math.round(cy + (rnd() - 0.5) * 64);
      if (freeTile(x, y)) { war.fires.push({ x: x + 0.5, y: y + 0.5, seed: rnd() * 10 }); break; }
    }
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
  toast(`МІСТО В ОГНІ: ${WAR_TEAMS.A.name} × ${WAR_TEAMS.B.name} — ОБЕРИ БІК У КОМАНДИРА [E]`, 5200, 'bad');
  return war;
}

// ------------------------------------------------------------
// ОНОВЛЕННЯ ВІЙНИ (викликається з iso.update щокадр)
// ------------------------------------------------------------
export function updateWar(iso, dt, frozen) {
  const war = iso.war;
  if (!war) return;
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
      // без цілі — наступ углиб ворожої половини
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
  }
  // респавн полеглих — тиск 50×50 не слабне
  for (let i = war.queue.length - 1; i >= 0; i--) {
    const q = war.queue[i];
    if (iso.t < q.at) continue;
    war.queue.splice(i, 1);
    respawnFighter(war, q.fighter);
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
  iso.tracers.push({ x1: f.x, y1: f.y, x2: tx, y2: ty, t: 0.13 });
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
  if (war.craters.length < MAX_CRATERS && Math.random() < 0.45) {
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
// drawWarGround — під об'єктами (воронки, вогонь),
// drawWarAir — над об'єктами (вибухи, дим)
// ------------------------------------------------------------
export function drawWarGround(ctx, iso, ox, oy, scale) {
  const war = iso.war;
  if (!war) return;
  const t = iso.t;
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

export function drawWarAir(ctx, iso, ox, oy, scale) {
  const war = iso.war;
  if (!war) return;
  // дими: разові (від вибухів) + слабкі стовпчики над пожежами
  const puff = (x, y, a, r) => {
    ctx.fillStyle = `rgba(70,64,60,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const s of war.smoke) {
    const { sx, sy } = iso.tileScreen(s.x, s.y, ox, oy, scale);
    const k = s.age / s.life;
    puff(sx + Math.sin(s.seed + s.age * 2) * 6 * scale, sy - (10 + k * 34) * scale, (0.4 * (1 - k)).toFixed(3) * 1, (5 + k * 12) * scale);
  }
  for (const fr of war.fires) {
    const { sx, sy } = iso.tileScreen(fr.x, fr.y, ox, oy, scale);
    const k = (iso.t * 0.35 + fr.seed) % 1;
    puff(sx + Math.sin(fr.seed + iso.t) * 5 * scale, sy - (14 + k * 30) * scale, 0.16 * (1 - k), (4 + k * 10) * scale);
  }
  // вибухи: спалах + кільце, що розходиться
  for (const b of war.fx) {
    const { sx, sy } = iso.tileScreen(b.x, b.y, ox, oy, scale);
    const k = b.age / b.life;
    const r = (6 + k * 26) * scale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,${170 - k * 90 | 0},40,${(0.55 * (1 - k)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy - 10 * scale, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255,220,140,${(0.8 * (1 - k)).toFixed(3)})`;
    ctx.lineWidth = 2.4 * scale * (1 - k) + 0.6;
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
