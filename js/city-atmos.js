// ============================================================
// LEGENDA SPACE — АТМОСФЕРА МІСТ v4 (COSMIC LEGEND)
// Час доби + ПОГОДА (10 кастомних варіантів) для ізометричних
// міст. Небо, сонце/місяць, зорі, сяйво, ВОКСЕЛЬНІ ІЗОХМАРИ
// (порт із «МОРЕ ЛЕГЕНДА» legend_3_v1), дощ/сніг/пісок/зоряні
// дощі, гріми, туман, нічне затемнення — усе мінливе візуально.
// ============================================================

import { IsoSky, rebuildCloudSprites } from './iso-clouds.js';

// ---------- 10 ВАРІАНТІВ ПОГОДИ ----------
// sky: [верх, середина, низ] для дня; night — окрема нічна палітра;
// shade — затемнення світу; particles — тип частинок; fogVeil — туман.
export const CITY_WEATHERS = {
  clear: {
    name: 'ЯСНО', icon: '☀',
    sky: ['#3e78b8', '#6ca6d8', '#a4cee8'], night: ['#050a16', '#081226', '#0e1c34'],
    cloud: 0.06, shade: 1.0, wind: 0.25,
  },
  cloudy: {
    name: 'ХМАРНО', icon: '⛅',
    sky: ['#4e6e94', '#7c92b4', '#a8b8cc'], night: ['#060a14', '#0a1220', '#121a28'],
    cloud: 0.5, shade: 0.9, wind: 0.5,
  },
  overcast: {
    name: 'ПОХМУРО', icon: '☁',
    sky: ['#4a5a72', '#6a7c92', '#8e9cb0'], night: ['#05070f', '#0a0e18', '#12161f'],
    cloud: 0.95, shade: 0.76, wind: 0.6,
  },
  rain: {
    name: 'ДОЩ', icon: '🌧',
    sky: ['#3a4a62', '#54647c', '#7c8c9e'], night: ['#04060c', '#080c16', '#0e141e'],
    cloud: 0.85, shade: 0.64, particles: 'rain', wind: 0.85, wet: true,
  },
  storm: {
    name: 'ГРОЗА', icon: '⛈',
    sky: ['#2c3850', '#42506a', '#66748a'], night: ['#03050a', '#070a14', '#0c1018'],
    cloud: 0.98, shade: 0.52, particles: 'rain', wind: 1.2, lightning: true, wet: true,
  },
  snow: {
    name: 'СНІГ', icon: '🌨',
    sky: ['#5a728c', '#889cb0', '#b6c4d2'], night: ['#05080e', '#0a1018', '#121820'],
    cloud: 0.7, shade: 0.86, particles: 'snow', wind: 0.4,
  },
  fog: {
    name: 'ТУМАН', icon: '🌫',
    sky: ['#54647a', '#7c8c9e', '#a4b0bc'], night: ['#06080c', '#0a0e14', '#12161c'],
    cloud: 0.4, shade: 0.78, particles: null, fogVeil: 0.6, wind: 0.15,
  },
  sand: {
    name: 'ПИЩАНА БУРЯ', icon: '🌪',
    sky: ['#8e6a3e', '#b08a52', '#d8b078'], night: ['#0e0a04', '#140e06', '#1a1208'],
    cloud: 0.35, shade: 0.8, particles: 'sand', tint: 'rgba(216,176,120,0.14)', fogVeil: 0.42, wind: 1.5,
  },
  aurora: {
    name: 'СЯЙВО', icon: '🌠',
    sky: ['#2c5a8e', '#3e7ab4', '#68a8d0'], night: ['#04101f', '#0a2138', '#103248'],
    cloud: 0.1, shade: 1.0, aurora: true, wind: 0.2,
  },
  meteor: {
    name: 'ЗОРЯНИЙ ДОЩ', icon: '✨',
    sky: ['#34497e', '#546ab0', '#8496c8'], night: ['#050a18', '#0a1428', '#122038'],
    cloud: 0.12, shade: 1.0, particles: 'meteor', wind: 0.2,
  },
  // v26: війна — сепійне небо в диму, важкі темні хмари, похмурість
  smog: {
    name: 'ВОЄННИЙ ДИМ', icon: '☁',
    sky: ['#3a3026', '#544434', '#786048'], night: ['#060402', '#0a0604', '#100b06'],
    cloud: 0.92, shade: 0.6, tint: 'rgba(120,84,44,0.16)', fogVeil: 0.42, wind: 0.5,
  },
};

// допустима погода за типом світу
const WEATHER_BY_TYPE = {
  terran: ['clear', 'cloudy', 'overcast', 'rain', 'storm', 'fog', 'aurora', 'meteor', 'snow', 'cloudy'],
  trade: ['clear', 'cloudy', 'overcast', 'rain', 'fog', 'aurora', 'meteor', 'clear', 'cloudy'],
  ocean: ['clear', 'cloudy', 'rain', 'storm', 'fog', 'aurora', 'meteor', 'rain', 'overcast'],
  desert: ['clear', 'cloudy', 'sand', 'fog', 'meteor', 'aurora', 'sand', 'clear', 'overcast'],
  rocky: ['clear', 'cloudy', 'sand', 'overcast', 'meteor', 'aurora', 'fog', 'clear', 'cloudy'],
  ice: ['clear', 'cloudy', 'snow', 'overcast', 'fog', 'aurora', 'snow', 'storm', 'meteor'],
  volcanic: ['clear', 'cloudy', 'storm', 'overcast', 'meteor', 'aurora', 'storm', 'clear'],
  jungle: ['clear', 'cloudy', 'rain', 'storm', 'fog', 'overcast', 'aurora', 'meteor', 'rain'],
  anomaly: ['aurora', 'meteor', 'fog', 'clear', 'storm', 'aurora', 'cloudy', 'meteor'],
  crystal: ['aurora', 'meteor', 'clear', 'cloudy', 'fog', 'aurora', 'meteor', 'clear'],
  gas: ['clear', 'cloudy', 'storm', 'meteor', 'aurora', 'overcast', 'clear'],
  ancient: ['clear', 'cloudy', 'fog', 'aurora', 'meteor', 'overcast', 'aurora', 'clear'],
  military: ['clear', 'cloudy', 'overcast', 'storm', 'sand', 'meteor', 'clear'],
};

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 14)) >>> 0) / 4294967296;
    return t;
  };
}
function lerp(a, b, k) { return a + (b - a) * k; }
function hexLerp(h1, h2, k) {
  const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const a = p(h1), b = p(h2);
  return `rgb(${Math.round(lerp(a[0], b[0], k))},${Math.round(lerp(a[1], b[1], k))},${Math.round(lerp(a[2], b[2], k))})`;
}

const DAY_CYCLE = 520;      // повна доба — ~8.7 хвилин реального часу
const WEATHER_MIN = 75, WEATHER_MAX = 135;
const TRANSITION = 7;       // секунди на плавну зміну погоди

export class CityAtmos {
  constructor(planet) {
    rebuildCloudSprites();   // свіжі спрайти хмар на кожне місто (лікує деградацію канвасів)
    const rnd = mulberry(hashStr('atmos:' + planet.id));
    // v26: місто війни (Беллум) живе під ВОЄННИМ ДИМОМ — інша погода не буває
    const pool = planet.galaxy === 'bellum' ? ['smog']
      : (WEATHER_BY_TYPE[planet.type] || WEATHER_BY_TYPE.terran);
    this.pool = pool;
    this.cur = pool[Math.floor(rnd() * pool.length)];
    this.next = null;
    this.blend = 1;              // 1 — cur повністю
    this.weatherT = WEATHER_MIN + rnd() * (WEATHER_MAX - WEATHER_MIN);
    this.tod = 0.30 + rnd() * 0.12;   // ранок
    this.nightK = 0; this.dayK = 1; this.duskK = 0;
    this.flash = 0;              // спалах блискавки (веде IsoSky)
    this.lightT = 5 + rnd() * 8;
    // ВОКСЕЛЬНІ ІЗОХМАРИ: поле хмар + вітер + блискавки (legend_3_v1)
    this.isoSky = new IsoSky();
    this.W = 1280; this.H = 800;   // оновлюється у drawSky
    // частинки (екранний простір)
    this.drops = []; this.flakes = []; this.streaks = []; this.meteors = [];
    // хмари: фіксовані кущі, що дрейфують
    this.clouds = [];
    for (let i = 0; i < 9; i++) {
      this.clouds.push({ x: rnd(), y: 0.06 + rnd() * 0.30, w: 0.18 + rnd() * 0.3, h: 0.05 + rnd() * 0.07, s: 0.4 + rnd() * 0.8, ph: rnd() * 10 });
    }
    // зорі для ночі
    this.stars = [];
    for (let i = 0; i < 130; i++) this.stars.push({ x: rnd(), y: rnd() * 0.55, a: 0.25 + rnd() * 0.75, ph: rnd() * 7 });
    this.rnd = rnd;
  }

  // ---------- час доби ----------
  get clock() {
    const h24 = this.tod * 24;
    const h = Math.floor(h24), m = Math.floor((h24 - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  update(dt) {
    // доба
    this.tod = (this.tod + dt / DAY_CYCLE) % 1;
    // фаза
    const t = this.tod;
    const nightZone = (x) => Math.max(0, Math.min(1, (x)));
    // nightK: 1 глибоко вночі (0..0.2 і 0.82..1), 0 вдень (0.34..0.7)
    let nk = 0;
    if (t < 0.26) nk = 1 - t / 0.26 * 0;                      // глибока ніч → світанок
    if (t < 0.22) nk = 1;
    else if (t < 0.34) nk = 1 - (t - 0.22) / 0.12;
    else if (t < 0.70) nk = 0;
    else if (t < 0.82) nk = (t - 0.70) / 0.12;
    else nk = 1;
    const dk = 1 - nk;
    this.nightK = lerp(this.nightK, nk, Math.min(1, dt * 2.5));
    this.dayK = dk;
    // зміна погоди
    if (this.next) {
      this.blend = Math.min(1, this.blend + dt / TRANSITION);
      if (this.blend >= 1) { this.cur = this.next; this.next = null; this.blend = 1; }
    } else {
      this.weatherT -= dt;
      if (this.weatherT <= 0) {
        const pool = this.pool;
        let pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick === this.cur) pick = pool[(pool.indexOf(pick) + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length];
        this.next = pick;
        this.blend = 0;
        this.weatherT = WEATHER_MIN + Math.random() * (WEATHER_MAX - WEATHER_MIN);
        return pick;   // сигнал назовні: погода змінилась
      }
    }
    // блискавки веде IsoSky (зигзаг-болт + миготіння неба)
    const w = this.blended();
    this.lightT = w.lightning ? this.lightT : 5;
    this.isoSky.tick(dt, this.next && this.blend > 0.5 ? this.next : this.cur, this.W, this.H);
    this.flash = this.isoSky.flash;
    return null;
  }

  // v28 ПЕРФОРМАНС: blended() викликається мінімум 4 рази за кадр
  // (update/drawSky/drawWeatherFX/drawNightTint) і будував новий об'єкт +
  // новий Set з ключами щоразу. Кеш: перебудова лише при зміні погоди або
  // кроці змішування (20 кроків на перехід) — 60-кратна економія алокацій.
  blended() {
    if (!this.next) return CITY_WEATHERS[this.cur];
    const step = Math.round(this.blend * 20);
    const ck = this.cur + '|' + this.next + '|' + step;
    if (this._blendCache && this._blendKey === ck) return this._blendCache;
    const A = CITY_WEATHERS[this.cur], B = CITY_WEATHERS[this.next];
    const out = {};
    const seen = {};
    for (const k in A) seen[k] = 1;
    for (const k in B) seen[k] = 1;
    for (const k in seen) {
      const a = A[k], b = B[k];
      out[k] = (typeof a === 'number' && typeof b === 'number') ? lerp(a, b, this.blend)
        : (this.blend > 0.5 ? b : a);
    }
    this._blendCache = out;
    this._blendKey = ck;
    return out;
  }

  // ---------- кольори неба ----------
  skyStops() {
    const w = this.blended();
    const night = w.night || CITY_WEATHERS.clear.night;
    const day = w.sky || CITY_WEATHERS.clear.sky;
    const k = this.nightK;
    return [hexLerp(day[0], night[0], k), hexLerp(day[1], night[1], k), hexLerp(day[2], night[2], k)];
  }

  // золота година для тонування хмар (порт goldenHour із legend)
  goldenK() {
    const h = this.tod * 24;
    const m = Math.max(0, 1 - Math.abs(h - 6.25) / 1.15);
    const e = Math.max(0, 1 - Math.abs(h - 19.75) / 1.6);
    return Math.min(1, Math.max(m, e));
  }

  // шар ізохмар НАД МІСТОМ (викликається з iso.js після об'єктів): воксельні
  // хмари пливуть поверх міста; v9 — камера передається для паралакса
  drawCloudsOver(ctx, W, H, camX = 0, camY = 0) {
    this.isoSky.draw(ctx, W, H, this.nightK, this.goldenK(), camX, camY);
  }

  // тіні хмар на землі (викликається з iso.js після землі, до об'єктів);
  // v9 — тіні прив'язані до СВІТУ (період світу для безшовного загортання)
  drawGroundShadows(ctx, W, H, camX = 0, camY = 0, periodX = 0, periodY = 0) {
    this.isoSky.drawShadows(ctx, W, H, camX, camY, periodX, periodY);
  }

  // ---------- РЕНДЕР: небо ----------
  drawSky(ctx, W, H, elapsed) {
    this.W = W; this.H = H;
    const [c0, c1, c2] = this.skyStops();
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, c0); sky.addColorStop(0.55, c1); sky.addColorStop(1, c2);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    // зорі вночі
    if (this.nightK > 0.15) {
      for (const s of this.stars) {
        const tw = 0.55 + Math.sin(elapsed * 1.7 + s.ph) * 0.45;
        ctx.fillStyle = `rgba(220,232,255,${s.a * tw * this.nightK * 0.85})`;
        ctx.fillRect(s.x * W, s.y * H, 2, 2);
      }
    }
    // сонце / місяць — дуга по дню
    const sunA = (this.tod - 0.26) / 0.5;                  // 0..1 вдень
    if (sunA > -0.08 && sunA < 1.08) {
      const sx = W * (0.12 + sunA * 0.76);
      const sy = H * (0.52 - Math.sin(Math.max(0, Math.min(1, sunA)) * Math.PI) * 0.4);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, W * 0.14);
      g.addColorStop(0, 'rgba(255,236,190,0.95)');
      g.addColorStop(0.25, 'rgba(255,214,140,0.4)');
      g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = g; ctx.fillRect(sx - W * 0.14, sy - W * 0.14, W * 0.28, W * 0.28);
    } else {
      // місяць
      const mx = W * 0.74, my = H * 0.18;
      ctx.fillStyle = `rgba(226,234,248,${0.85 * this.nightK})`;
      ctx.beginPath(); ctx.arc(mx, my, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(180,196,220,${0.5 * this.nightK})`;
      ctx.beginPath(); ctx.arc(mx - 9, my - 5, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 7, my + 6, 7, 0, Math.PI * 2); ctx.fill();
    }
    // сяйво (аврора) — хвильові стрічки вночі
    const w = this.blended();
    if (w.aurora && this.nightK > 0.3) {
      for (let band = 0; band < 3; band++) {
        const baseY = H * (0.10 + band * 0.07);
        const col = ['rgba(60,240,190,', 'rgba(90,200,255,', 'rgba(170,120,255,'][band];
        ctx.beginPath();
        for (let x = 0; x <= W; x += 26) {
          const y = baseY + Math.sin(x * 0.006 + elapsed * (0.5 + band * 0.16) + band * 2) * 26
                  + Math.sin(x * 0.017 - elapsed * 0.7) * 12;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = col + (0.16 + Math.sin(elapsed * 0.9 + band) * 0.07) * this.nightK + ')';
        ctx.lineWidth = 30 - band * 6;
        ctx.stroke();
      }
    }
    // ВОКСЕЛЬНІ ІЗОХМАРИ малюються НАД МІСТОМ — шар викликає iso.js
    // після об'єктів (drawCloudsOver), щоб хмари пливли поверх кварталів
  }

  // ---------- РЕНДЕР: частинки й оверлеї погоди ----------
  drawWeatherFX(ctx, W, H, elapsed, dt) {
    const w = this.blended();
    const wind = w.wind ?? 0.4;

    // ---- дощ ----
    if (w.particles === 'rain') {
      if (this.drops.length < 150) {
        for (let i = 0; i < 6; i++) this.drops.push({ x: Math.random() * W * 1.2 - W * 0.1, y: -20, v: 700 + Math.random() * 500, l: 14 + Math.random() * 16 });
      }
      ctx.strokeStyle = 'rgba(170,205,235,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const d = this.drops[i];
        d.y += d.v * dt; d.x += wind * 160 * dt;
        if (d.y > H + 30) { this.drops.splice(i, 1); continue; }
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - wind * 7, d.y + d.l);
      }
      ctx.stroke();
      if (this.drops.length > 220) this.drops.splice(0, this.drops.length - 220);
    }

    // ---- сніг ----
    if (w.particles === 'snow') {
      if (this.flakes.length < 120 && Math.random() < 0.7) {
        this.flakes.push({ x: Math.random() * W, y: -12, v: 46 + Math.random() * 60, ph: Math.random() * 7, s: 1.6 + Math.random() * 2.6 });
      }
      ctx.fillStyle = 'rgba(236,244,252,0.85)';
      for (let i = this.flakes.length - 1; i >= 0; i--) {
        const f = this.flakes[i];
        f.y += f.v * dt; f.x += Math.sin(elapsed * 1.4 + f.ph) * 22 * dt + wind * 30 * dt;
        if (f.y > H + 14) { this.flakes.splice(i, 1); continue; }
        ctx.beginPath(); ctx.arc(f.x, f.y, f.s, 0, Math.PI * 2); ctx.fill();
      }
    }

    // ---- пісок ----
    if (w.particles === 'sand') {
      if (this.streaks.length < 90) {
        this.streaks.push({ x: Math.random() * W, y: Math.random() * H, v: 380 + Math.random() * 420, l: 18 + Math.random() * 30 });
      }
      ctx.strokeStyle = 'rgba(216,186,130,0.4)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = this.streaks.length - 1; i >= 0; i--) {
        const s = this.streaks[i];
        s.x += s.v * dt; s.y += Math.sin(elapsed * 3 + s.v) * 14 * dt;
        if (s.x > W + 40) { s.x = -40; s.y = Math.random() * H; }
        ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.l, s.y + s.l * 0.08);
      }
      ctx.stroke();
    }

    // ---- метеорний потік ----
    if (w.particles === 'meteor' && Math.random() < dt * 2.4) {
      const sx = Math.random() * W, sy = Math.random() * H * 0.4;
      const a = Math.PI * 0.75 + (Math.random() - 0.5) * 0.3;
      this.meteors.push({ x: sx, y: sy, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, life: 0.5 + Math.random() * 0.4 });
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.x += m.vx * dt; m.y += m.vy * dt; m.life -= dt;
      if (m.life <= 0 || m.x > W + 100 || m.y > H + 100) { this.meteors.splice(i, 1); continue; }
      const tail = 0.14;
      const mg = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * tail, m.y - m.vy * tail);
      mg.addColorStop(0, `rgba(255,250,220,${Math.min(1, m.life * 2)})`);
      mg.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.strokeStyle = mg; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * tail, m.y - m.vy * tail); ctx.stroke();
    }

    // ---- туманна завіса ----
    if (w.fogVeil) {
      const fg = ctx.createLinearGradient(0, H * 0.25, 0, H);
      fg.addColorStop(0, `rgba(180,192,206,${w.fogVeil * (0.16 + this.nightK * 0.1)})`);
      fg.addColorStop(1, `rgba(168,182,198,${w.fogVeil * (0.4 + this.nightK * 0.2)})`);
      ctx.fillStyle = fg; ctx.fillRect(0, 0, W, H);
      // пасма туману, що пливуть
      for (const c of this.clouds.slice(0, 4)) {
        const cx = ((c.x + elapsed * 0.003) % 1.3 - 0.15) * W;
        const cy = H * (0.45 + c.y * 0.8);
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, c.w * W * 0.5);
        cg.addColorStop(0, `rgba(190,200,214,${w.fogVeil * 0.22})`);
        cg.addColorStop(1, 'rgba(190,200,214,0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.ellipse(cx, cy, c.w * W * 0.55, c.h * H * 1.1, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // ---- кольоровий тінт погоди ----
    if (w.tint) { ctx.fillStyle = w.tint; ctx.fillRect(0, 0, W, H); }
  }

  // ---------- нічне затемнення світу ----------
  // v19: НІЧ — СПРАВДІ ТЕМНА (зауваження гравця: «ніч — не темно»). Тепер
  // затемнення глибше і з холодним синім відтінком; фонарі/вікна/фари/
  // ліхтарик малюються поверх (lighter), тому місто читається, але темне.
  drawNightTint(ctx, W, H) {
    if (this.nightK > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      const k = this.nightK;
      ctx.fillStyle = `rgba(${Math.round(lerp(255, 52, k))},${Math.round(lerp(255, 66, k))},${Math.round(lerp(255, 116, k))},1)`;
      ctx.globalAlpha = 0.94 * k + 0.0;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      // додатковий «синій «шар» ночі — відчуття глибини (не чіпає вогні,
      // бо малюється ДО lighter-шару night lights)
      ctx.save();
      ctx.fillStyle = `rgba(6,10,30,${0.16 * k})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    const w = this.blended();
    if (w.shade !== undefined && w.shade < 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      const s = w.shade;
      ctx.fillStyle = `rgba(${Math.round(255 * s)},${Math.round(255 * s)},${Math.round(255 * (s + 0.03))},1)`;
      ctx.globalAlpha = (1 - s) * (1 - this.nightK * 0.6);
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  hudInfo() {
    const w = this.blended();
    return { clock: this.clock, name: w.name || '', night: this.nightK > 0.55 };
  }
}
