// ============================================================
// LEGENDA SPACE — ІЗОХМАРИ (порт із «МОРЕ ЛЕГЕНДА» legend_3_v1,
// sky.js v20 «ІЗОХМАРИ», CC0 IBONARIUM GAMEWORKS)
// Воксельні ізометричні хмари зі стосів ізо-кубів: 4 архетипи
// (перисті / пухнасті / кумулятивні / штормові вежі) × 3 тони
// (яскраві / сірі / штормові) = 12 спрайтів.
// Погода → хмарність: кількість, тон, швидкість, щільність.
// ВІТЕР: базова швидкість + синус-коливання + ПОРИВИ (gust).
// Блискавки (зигзаг з гілками) + миготіння неба для грози.
// ТІНІ ХМАР НА ЗЕМЛІ — м'які ромби-плями їдуть за хмарами.
// Хмари малюються в окремий шар-канвас: тонування ночі/золотої
// години через source-atop не чіпає світ.
// v20: ХМАРИ ЖИВУТЬ У СВІТОВИХ КООРДИНАТАХ — камера (герой) їх
// НЕ рухає: хмари самі пливуть за вітром і стоять на місці, коли
// герой ходить містом (загортання навколо камери у draw()).
// ============================================================

import { snapInto, closeSnap, mkCanvas, sourceHealth } from './sprite-safe.js';

const mod = (a, b) => ((a % b) + b) % b;

// ---------- 1. ГЕНЕРАЦІЯ СПРАЙТІВ ХМАР (ізо-куби) ----------
const TONES = [
  { top: '#ffffff', lt: '#eef2f6', rt: '#cfd9e4', edge: '#ffffff' },
  { top: '#dfe4ea', lt: '#c2c9d2', rt: '#9aa3af', edge: '#e8edf2' },
  { top: '#8d94a2', lt: '#6e7684', rt: '#4e5562', edge: '#9aa2b0' },
];
function mk(w, h) {
  // v21: спрайти хмар — CPU-заякорені джерела (mkCanvas): пікселі в системній
  // пам'яті, «бліді прямокутники» замість кубів неможливі.
  const c = mkCanvas(w, h);
  c.g.imageSmoothingEnabled = false;
  return c;
}
// v21: ЦІЛЬОВИЙ канвас (шар хмар, перемальовується щокадру) — звичайний
// GPU-канвас, щоб не растеризувати весь екран на CPU.
function mkDest(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  c.g = g;
  return c;
}
function PA(g, pts, c) {
  g.fillStyle = c; g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath(); g.fill();
}
function hsh(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}
function ri(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
function rnd(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

function cube(g, x, y, w, d, h, t) {
  PA(g, [[x, y + d / 2], [x + w / 2, y], [x + w, y + d / 2], [x + w / 2, y + d]], t.top);
  PA(g, [[x, y + d / 2], [x + w / 2, y + d], [x + w / 2, y + d + h], [x, y + d / 2 + h]], t.lt);
  PA(g, [[x + w / 2, y + d], [x + w, y + d / 2], [x + w, y + d / 2 + h], [x + w / 2, y + d + h]], t.rt);
  g.strokeStyle = t.edge; g.globalAlpha = 0.5; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x, y + d / 2); g.lineTo(x + w / 2, y); g.lineTo(x + w, y + d / 2); g.stroke();
  g.globalAlpha = 1;
}
function buildCloud(seed, arch, tone) {
  const t = TONES[tone];
  const rows = arch === 0 ? 2 : (arch === 1 ? 3 : (arch === 2 ? 4 : 5));
  const span = arch === 0 ? 4 : (arch === 1 ? 5 : (arch === 2 ? 7 : 6));
  const cells = [[0, 0, 0.9, 1]];                    // гарантія непорожнечі
  for (let gy = 0; gy < rows; gy++) {
    const wRow = span - Math.abs(gy - (rows - 1) / 2) * 1.6 - (arch === 3 ? gy * 0.4 : 0);
    const n = Math.max(1, Math.round(wRow));
    for (let gx = 0; gx < n; gx++) {
      const h1 = hsh(gx * 3 + 1, gy * 7 + 2, seed * 97);
      if (h1 < (arch === 0 ? 0.42 : 0.14)) continue;
      const lift = arch === 3 ? (gy >= rows - 2 ? hsh(gx, gy, seed + 5) * 2 : hsh(gx, gy, seed + 6) * 1.2)
                              : hsh(gx, gy, seed + 5) * 1.6;
      const sm = 0.72 + hsh(gx, gy, seed + 9) * 0.5;
      cells.push([gx - (n - 1) / 2, gy, lift, sm]);
    }
  }
  const nTop = arch === 0 ? 1 : (arch === 1 ? 2 : (arch === 2 ? 3 : 2));
  for (let k = 0; k < nTop; k++) {
    const hx = (hsh(k, 1, seed + 21) - 0.5) * (arch === 2 ? 4 : 2);
    cells.push([hx, -0.9 - hsh(k, 3, seed + 22) * 0.8, 1.6 + hsh(k, 4, seed + 23) * 1.4, 0.6 + hsh(k, 5, seed + 24) * 0.3]);
  }
  const CW = 13, CD = 6.5, CH = 8;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const c of cells) {
    const px = c[0] * CW, py = c[1] * CD * 0.5 - c[2] * CH;
    minX = Math.min(minX, px - CW); maxX = Math.max(maxX, px + CW * 2);
    minY = Math.min(minY, py - CD); maxY = Math.max(maxY, py + CD + CH * 2);
  }
  const W = Math.ceil(maxX - minX) + 4, H = Math.ceil(maxY - minY) + 6;
  const cnv = mk(W, H), g = cnv.g;
  g.translate(-minX + 2, -minY + 3);
  cells.sort((a, b) => (a[0] + a[1] * 2) - (b[0] + b[1] * 2));
  for (const c of cells) {
    const px = c[0] * CW, py = c[1] * CD * 0.5 - c[2] * CH * 0.9;
    cube(g, px, py, CW * c[2], CD * c[2], (CH * 0.8 * c[2] + CH * 0.2) * (arch === 3 ? 1.15 : 1), t);
  }
  return cnv;
}
const SPR = [];
function rebuild() {
  // v20d: старі бітмапи-спрайти хмар ЗАКРИВАЄМО перед перезбіркою —
  // за будь-якого стану (готовий бітмап / ще створюється). Без close()
  // вони тримають нативну пам'ять до фіналізації GC, і за довгими
  // сесіями з багатьма посадками Skia починає трешити
  for (const s of SPR) closeSnap(s);
  SPR.length = 0;
  for (let tone = 0; tone < 3; tone++) for (let arch = 0; arch < 4; arch++) {
    const spr = buildCloud(3 + tone * 4 + arch, arch, tone);
    snapInto(SPR, SPR.push(spr) - 1);   // v20: знімок у ImageBitmap
  }
}
rebuild();
// ПЕРЕЗБІРКА на кожну посадку: під тривалими сесіями canvas-бекінг-стори
// головного процесу можуть деградувати (спрайт малюється суцільним блідим
// прямокутником заміж стосу ізо-кубів). Свіжі канваси на кожне місто лікують це.
export function rebuildCloudSprites() { rebuild(); }
// v21: ВОТЧДОГ — проба всіх 12 спрайтів хмар; при деградації (суцільна
// непрозора плашка без прозорих полів) — повна перезбірка. Повертає true,
// якщо зцілення відбулося.
export function probeCloudSprites() {
  let bad = 0;
  for (let i = 0; i < SPR.length; i++) {
    if (sourceHealth(SPR[i]) === 'opaque') bad++;
  }
  if (bad > 0) { rebuild(); return true; }
  return false;
}
const IDX = (tone, arch) => tone * 4 + arch;

// ---------- 2. ПОГОДА → КОНФІГ (10 погод LEGENDA SPACE) ----------
// n — цільова кількість хмар; tone: 0 яскраві / 1 сірі / 2 штормові;
// spd — базова швидкість вітру; al — щільність (альфа); shadow — тінь на землі;
// gust — поривчастий вітер; lightning — блискавки.
// v14: щільніше небо мегамістат (хмари-асети по всіх світах)
// v20: хмари у СВІТОВИХ координатах — поле розтягнуто вздовж світу, тому
// кількість підвищена ×~2.5, щоб над містом завжди було кілька хмар
const WX_CFG = {
  clear:   { n: 16, tone: 0, spd: 6,  al: 0.85, shadow: 0.14 },
  cloudy:  { n: 28, tone: 0, spd: 8,  al: 0.85, shadow: 0.18 },
  overcast:{ n: 38, tone: 1, spd: 9,  al: 0.92, shadow: 0.24 },
  rain:    { n: 40, tone: 1, spd: 12, al: 0.85, shadow: 0.26 },
  storm:   { n: 46, tone: 2, spd: 11, al: 0.94, shadow: 0.32, gust: 1, lightning: 1 },
  snow:    { n: 30, tone: 1, spd: 7,  al: 0.80, shadow: 0.20 },
  fog:     { n: 20, tone: 1, spd: 4,  al: 0.50, shadow: 0.12 },
  sand:    { n: 18, tone: 2, spd: 16, al: 0.55, shadow: 0.10, gust: 1 },
  aurora:  { n: 9,  tone: 0, spd: 5,  al: 0.50, shadow: 0.10 },
  meteor:  { n: 9,  tone: 0, spd: 5,  al: 0.55, shadow: 0.10 },
  smog:    { n: 36, tone: 2, spd: 7,  al: 0.92, shadow: 0.30 },   // v26: важкий дим війни
};

export class IsoSky {
  constructor() {
    this.clouds = [];
    this._cur = { n: 6, tone: 0, spd: 6, al: 0.88 };
    this.wind = { gust: 0, gustT: 2, mul: 1, osc: 0 };
    // v19: ВЛАСНИЙ НАПРЯМОК ВІТРУ (фіксований на місто, ±25° коливання).
    // Хмари більше НЕ прив'язані до руху гравця: не залежать від камери,
    // пливуть туди, куди дме вітер — у всі 4 сторони, залежно від міста.
    const wa = Math.random() * Math.PI * 2;
    this.windDir = { x: Math.cos(wa), y: Math.sin(wa) * 0.55 };
    this.flash = 0; this.bolt = null; this.boltDura = 0; this.boltNext = 5;
    this._layer = null;
    this._lastWx = null;
    for (let i = 0; i < 6; i++) this._spawn(true);
  }

  cfgOf(wxId) { return WX_CFG[wxId] || WX_CFG.clear; }

  _spawn(init) {
    const ly = ri(0, 2);
    const sc = [0.55, 0.82, 1.12][ly] * (0.72 + rnd(0, 0.5));
    const tone = this._cur.tone;
    let arch = ri(0, 3);
    // у негоду більше веж і масивів
    if (tone > 0 && arch === 0 && Math.random() < 0.5) arch = ri(1, 3);
    const spr = SPR[IDX(tone, arch)];
    // v19: спавн по всій площі екрана (обидві осі — вітер двовимірний)
    const c = {
      x: rnd(-160, 1500), y: rnd(-60, 1100), ly, spr, sc,
      tone, arch,   // v20: тон/архетип — draw() перечитує свіжий спрайт з SPR
      // смуга хмар широка — пливуть і над містом (не тільки над краєм мапи),
      // близький шар — нижче і більший (динаміка на весь екран)
      tyN: [0.24, 0.42, 0.61][ly] + rnd(-0.05, 0.05),
      sp: 0.7 + rnd(0, 0.6) + ly * 0.2,
      al: init ? this._cur.al : 0, bob: rnd(0, 6.28), bobA: 0.6 + rnd(0, 1.2),
      dead: false, dx: 0, dy: 0,
    };
    this.clouds.push(c);
  }

  // зміна погоди: старий тон розтає, нові хмари приходять новим тоном
  retone() { for (const cl of this.clouds) cl.dead = true; }

  // ---------- 3. ТІК: вітер, дрейф, блискавки ----------
  tick(dt, wxId, W, H) {
    const cfg = this.cfgOf(wxId);
    if (this._lastWx !== wxId) { this._lastWx = wxId; if (wxId) this.retone(); }
    const c = this._cur, k = Math.min(1, dt * 0.5);
    c.n += (cfg.n - c.n) * k; c.al += (cfg.al - c.al) * k; c.spd += (cfg.spd - c.spd) * k;
    c.tone = cfg.tone;
    // ВІТЕР: базова швидкість + коливання + пориви
    const w = this.wind;
    w.osc = Math.sin(performance.now() * 0.0004) * 0.35 + Math.sin(performance.now() * 0.0011) * 0.15;
    w.gustT -= dt;
    if (w.gustT <= 0) {
      if (w.gust > 0) { w.gust = 0; w.gustT = rnd(2.5, 7) / (cfg.gust ? 1.6 : 1); }
      else { w.gust = rnd(1.8, 3.2); w.gustT = rnd(0.8, 2.5); }
    }
    if (w.gust > 0) w.gust = Math.max(0, w.gust - dt * 0.25);
    w.mul = 1 + w.osc * (cfg.gust ? 0.5 : 0.2) + w.gust * (cfg.gust ? 0.85 : 0.35);
    const spd = c.spd * w.mul;
    // популяція
    const want = Math.round(c.n);
    let live = 0;
    for (const cl of this.clouds) if (!cl.dead) live++;
    if (live < want && this.clouds.length < want + 2) this._spawn(false);
    else if (live > want) {
      // v28: колишній filter() будував новий масив щокадру; тепер —
      // вибір k-ї живої хмари двома проходами без алокацій
      const k = (Math.random() * live) | 0;
      let seen = 0;
      for (const cl of this.clouds) {
        if (cl.dead) continue;
        if (seen === k) { cl.dead = true; break; }
        seen++;
      }
    }
    // дрейф — v20: ВІТЕР ДВОВИМІРНИЙ (власний напрямок міста), ніякої
    // прив'язки до руху гравця/камери: хмари пливуть туди, куди дме вітер.
    // Координати хмар — СВІТОВІ (екранні позиції рахує draw()
    // з урахуванням камери), тому екранна обгортка тут не потрібна
    const wdx = this.windDir.x, wdy = this.windDir.y;
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const cl = this.clouds[i];
      const vspd = spd * cl.sp * (0.85 + cl.sc * 0.3) * (W / 900);
      cl.x += wdx * vspd * dt;
      cl.y += wdy * vspd * dt * 0.8;
      cl.dx += wdx * vspd * dt * 0.55;
      cl.dy += wdy * vspd * dt * 0.45;
      if (cl.al < c.al && !cl.dead) cl.al = Math.min(c.al, cl.al + dt * 0.35);
      if (cl.dead) { cl.al -= dt * 0.3; if (cl.al <= 0) { this.clouds.splice(i, 1); continue; } }
    }
    // БЛИСКАВКИ (гроза)
    const litOn = !!cfg.lightning;
    this.boltNext -= dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.6);
    if (this.boltDura > 0) { this.boltDura -= dt; if (this.boltDura <= 0) this.bolt = null; }
    if (litOn && this.boltNext <= 0) {
      const dist = Math.random();
      const inten = clamp(0.85 * (1 - dist * 0.45), 0, 1);
      this.flash = inten;
      if (inten > 0.3) {
        const bx = rnd(W * 0.12, W * 0.88);
        const pts = []; let px = bx, py = rnd(6, 26);
        const steps = 4 + ((Math.random() * 3) | 0);
        const endY = rnd(H * 0.30, H * 0.52);
        for (let s2 = 0; s2 <= steps; s2++) {
          pts.push([px, py]);
          px += (Math.random() - 0.5) * 46; py += (endY - py) / (steps - s2 + 1);
        }
        const brs = [];
        for (let b2 = 0; b2 < ri(1, 2); b2++) {
          const st = pts[1 + ((Math.random() * (pts.length - 2)) | 0)];
          brs.push([[st[0], st[1]], [st[0] + rnd(-34, 34), st[1] + rnd(14, 30)]]);
        }
        this.bolt = { pts, brs }; this.boltDura = 0.26 + Math.random() * 0.12;
      }
      this.boltNext = rnd(4, 11);
    }
    if (!litOn) this.boltNext = rnd(3, 7);
  }

  // ---------- 4. ШАР ХМАР (окремий канвас → бліт) ----------
  // v20: ХМАРИ У СВІТОВИХ КООРДИНАТАХ — прив'язані до СВІТУ (землі), як і
  // тіні хмар: камера/герой їх НЕ рухає. Гравець може йти куди завгодно —
  // хмари лишаються на своїх місцях над містом і пливуть тільки за вітром
  // (позиція екрана = світ − камера, з безшовним загортанням навколо камери).
  draw(g, W, H, nightK, goldenK, camX = 0, camY = 0) {
    const cfg = this.cfgOf(this._lastWx || 'clear');
    if (!this._layer || this._layer.width !== W || this._layer.height !== H) {
      this._layer = mkDest(W, H);
    }
    // хмари → шар
    const L = this._layer, lg = L.g;
    lg.clearRect(0, 0, W, H);
    const K = Math.max(1.1, Math.min(2.7, W / 640));   // масштаб під розмір екрана
    // період загортання: екран + поля з ОБох боків, щоб хмари заходили
    // з кожного краю і покривали весь екран (діапазон [-MX, W+MX))
    const MX = 260;
    const PW = W + MX * 2, PH = H * 1.3, MY = PH * 0.12;
    let any = false;
    for (const cl of this.clouds) {
      if (cl.al <= 0.01) continue;
      any = true;
      // v20: спрайт перечитується з реєстру ЩОРАЗУ — після snapInto у SPR
      // лежить ImageBitmap-знімок; старі посилання на канвас (cl.spr з
      // моменту спавну) деградували у «бліді прямокутники»
      const spr = (cl.tone !== undefined && cl.arch !== undefined)
        ? (SPR[IDX(cl.tone, cl.arch)] || cl.spr) : cl.spr;
      const dw = spr.width * cl.sc * K, dh = spr.height * cl.sc * K;
      if (!isFinite(dw) || !isFinite(dh) || dw <= 0 || dh <= 0) continue;
      // v20: світ − камера + бобінг; хмари НЕ зміщуються разом із героєм
      const bobY = Math.sin(performance.now() * 0.0006 * cl.bobA + cl.bob) * 5
                 + Math.sin(performance.now() * 0.0016 + cl.bob * 2) * 2;
      const sx = mod(cl.x - camX + MX, PW) - MX;
      const sy = mod(cl.tyN * H + cl.y - camY + MY, PH) - MY + bobY;
      cl._x = sx; cl._y = sy;
      lg.globalAlpha = clamp(cl.al, 0, 1);
      lg.drawImage(spr, sx, sy, dw, dh);
    }
    lg.globalAlpha = 1;
    lg.globalCompositeOperation = 'source-over';
    if (any) {
      // тонування шару (тільки хмари, світ не чіпається)
      const nk = clamp(nightK * 1.15, 0, 1);
      if (nk > 0.45) {
        lg.globalCompositeOperation = 'source-atop';
        lg.fillStyle = `rgba(10,16,34,${(0.52 * nk).toFixed(3)})`;
        lg.fillRect(0, 0, W, H);
        // місячні кромки — верх кожної хмари трохи підсвічений
        for (const cl of this.clouds) {
          if (cl.al <= 0.01 || cl._y === undefined) continue;
          const spr = cl.spr, dw = spr.width * cl.sc * K;
          lg.fillStyle = `rgba(150,170,215,${(0.14 * nk * cl.al).toFixed(3)})`;
          lg.fillRect(cl._x, cl._y, dw, Math.max(3, spr.height * cl.sc * K * 0.13));
        }
        lg.globalCompositeOperation = 'source-over';
      } else if (goldenK > 0.12) {
        lg.globalCompositeOperation = 'source-atop';
        lg.fillStyle = `rgba(255,180,110,${(0.34 * goldenK).toFixed(3)})`;
        lg.fillRect(0, 0, W, H);
        lg.globalCompositeOperation = 'source-over';
      }
      // штормові тони трохи прозорі над містом
      g.drawImage(L, 0, 0);
    }
    // блискавка (над хмарами)
    if (this.bolt) {
      const b = this.bolt;
      g.save();
      g.strokeStyle = 'rgba(190,215,255,0.5)'; g.lineWidth = 4.5;
      g.beginPath(); g.moveTo(b.pts[0][0], b.pts[0][1]);
      for (let i = 1; i < b.pts.length; i++) g.lineTo(b.pts[i][0], b.pts[i][1]); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(b.pts[0][0], b.pts[0][1]);
      for (let i = 1; i < b.pts.length; i++) g.lineTo(b.pts[i][0], b.pts[i][1]); g.stroke();
      for (const br of b.brs) {
        g.strokeStyle = 'rgba(220,235,255,0.7)'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(br[0][0], br[0][1]); g.lineTo(br[1][0], br[1][1]); g.stroke();
      }
      g.restore();
    }
    // миготіння неба
    if (this.flash > 0.02) {
      const f = this.flash;
      g.fillStyle = `rgba(210,225,255,${(0.34 * f).toFixed(3)})`; g.fillRect(0, 0, W, H);
      g.fillStyle = `rgba(255,255,255,${(0.22 * f).toFixed(3)})`; g.fillRect(0, 0, W, H * 0.6);
    }
  }

  // ---------- 5. ТІНІ ХМАР НА ЗЕМЛІ (v9: прив'язані до СВІТУ) ----------
  // camX/camY — зміщення камери; periodX/periodY — розмір світу в пікселях
  // екрана. Тіні рухаються РАЗОМ ІЗ ЗЕМЛЕЮ (як і мають), а не за гравцем.
  drawShadows(g, W, H, camX = 0, camY = 0, periodX = 0, periodY = 0) {
    const cfg = this.cfgOf(this._lastWx || 'clear');
    const PW = periodX || W * 4, PH = periodY || H * 4;
    for (const cl of this.clouds) {
      if (cl.al <= 0.05) continue;
      const sc = cl.sc * (0.7 + cl.ly * 0.25);
      const rw = 46 * sc, rh = 16 * sc;
      // по 2 світових плями на хмару, розкидані по періоду світу
      for (let rep = 0; rep < 2; rep++) {
        const bx = cl.x - cl.dx * 0.6 + rep * 11317 + cl.bob * 977;
        const by = cl.tyN * H * 2.4 + 30 + rep * 5329 + cl.bob * 613;
        const sx2 = (((bx - camX) % PW) + PW) % PW - PW / 2 + W / 2;
        const sy2 = (((by - camY) % PH) + PH) % PH - PH / 2 + H / 2;
        if (sx2 < -rw * 2 || sx2 > W + rw * 2 || sy2 < -rh * 2 || sy2 > H + rh * 2) continue;
        g.fillStyle = `rgba(12,22,34,${(cl.al * (cfg.shadow || 0.15) * (0.5 + cl.ly * 0.3)).toFixed(3)})`;
        g.beginPath(); g.ellipse(sx2, sy2, rw, rh, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = `rgba(12,22,34,${(cl.al * (cfg.shadow || 0.15) * 0.5).toFixed(3)})`;
        g.beginPath(); g.ellipse(sx2 + rw * 0.4, sy2 + rh * 0.5, rw * 0.7, rh * 0.6, 0, 0, Math.PI * 2); g.fill();
      }
    }
  }
}
