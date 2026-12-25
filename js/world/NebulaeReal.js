import * as THREE from 'three';
import { SPACE_ZONES } from '../data.js';

// ============================================================
// LEGENDA SPACE — v15 «ВЕЛИКІ ТУМАННОСТІ ГЛИБОКОГО КОСМОСУ»
// П'ять знаменитих туманностей реального неба — великі, далекі,
// кінематографічні. Кожна — окреме процедурне ПОЛОТНО 1024²,
// намальоване на канвасі за реальною морфологією знімків
// (Габбл/JWST): стовпи газу й пилу, філаменти, скалисті гребені,
// тонка вуаль, пісочний годинник. Детермінований шум — кожне
// завантаження малює той самий космос.
//
//   M16  — Стовпи Творіння (Туманність Орла): смарагдовий газ,
//          золотаво-бурі стовпи зі світлим обідком, скупчення
//          молодих зір над верхів'ями;
//   M1   — Крабоподібна: овальна сітка іржавих філаментів,
//          блакитне синхротронне серце, пульсар із променями;
//   NGC 3372 — Космічні скелі (Кіля): безодня синьої порожнечі
//          з іскрами зір над золотим гребенем скель;
//   NGC 6960 — Вуаль: ніжні бірюзові пасма газу, що розвіває
//          зоряний вітер, з малиновими вузлами;
//   M8   — Лагуна: рожево-малиновий пісочний годинник,
//          темні пилові смуги, блакитне відбивальне плямо.
//
// Рендер: спрайти (завжди обличчям до камери) на далекій сфері
// навколо всіх дев'яти галактик — між їх азимутами, над площиною.
// Адитивне змішування, fog:false — сяйво не їдить туман зон.
// Плюс об'ємне скупчення зір біля кожної туманності (пара́лакс).
// ============================================================

// ---------- детермінований шум ----------
function hash2(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 974711) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y, seed, oct = 4) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    v += amp * vnoise(x * f, y * f, seed + i * 131);
    amp *= 0.5; f *= 2.03;
  }
  return v; // 0..~1
}
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- канвас-інструменти маляра ----------
function softDot(ctx, x, y, r, rgb, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.45, `rgba(${rgb},${(a * 0.5).toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
// мала зоря — яскраве зернятко з теплим/холодним підбарвям
function starDot(ctx, x, y, r, rgb, a) {
  softDot(ctx, x, y, r * 3.2, rgb, a * 0.35);
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
// велика зоря з хрестом променів (дифракція)
function flareStar(ctx, x, y, r, rgb, long = false) {
  softDot(ctx, x, y, r * 6, rgb, 0.5);
  const len = long ? r * 14 : r * 7;
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const g = ctx.createLinearGradient(x - len * dx, y - len * dy, x + len * dx, y + len * dy);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(${rgb},0.85)`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    const t = Math.max(1.2, r * 0.16);
    ctx.fillRect(x - len * dx - (dy ? t / 2 : 0), y - len * dy - (dx ? t / 2 : 0), dx ? len * 2 : t, dy ? len * 2 : t);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
// газовий фундамент: fbm-поле 512² підфарбовується ф-ією col(n, x01, y01)
// opts: scale — крупність шуму, oct — октави, res — роздільність поля
function tintedGas(ctx, S, seed, col, opts = {}) {
  const W = opts.res || 512;
  const sc = opts.scale || 3.1;
  const oct = opts.oct || 4;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const x = c.getContext('2d');
  const img = x.createImageData(W, W);
  const d = img.data;
  for (let py = 0; py < W; py++) {
    for (let px = 0; px < W; px++) {
      const n = fbm(px / W * sc, py / W * sc, seed, oct);
      const [r, g, b, a] = col(n, px / W, py / W);
      const i = (py * W + px) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a;
    }
  }
  x.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(c, 0, 0, S, S);
}
// вирізання темного пилу (адитивний спрайт не вміє темніти —
// тож пил «вирізаємо» з емісії, як справжні смуги газу)
function carve(ctx, x, y, r, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(0,0,0,${a})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = 'source-over';
}
function edgeFade(ctx, S) {
  const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.18, S / 2, S / 2, S * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.72, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.globalCompositeOperation = 'source-over';
}
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpC(c1, c2, t) {
  return `${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))}`;
}

// ============================================================
// M8 — ТУМАННІСТЬ ЛАГУНА
// Рожево-малиновий пісочний годинник, темні пилові смуги,
// блакитне відбивальне плямо і скупчення молодих зір.
// ============================================================
function paintLagoon(ctx, S, rng) {
  const seed = 6543;
  // годинник: два малинові lobes навколо центру
  tintedGas(ctx, S, seed, (n, x01, y01) => {
    const d1 = Math.hypot((x01 - 0.40) * 1.9, (y01 - 0.36) * 2.0);
    const d2 = Math.hypot((x01 - 0.60) * 1.8, (y01 - 0.64) * 1.8);
    const lobes = Math.exp(-d1 * d1 * 5.5) + Math.exp(-d2 * d2 * 6.5);
    const v = Math.pow(Math.max(0, n - 0.30), 1.5) * Math.min(1, lobes * 1.4);
    const hot = Math.max(0, Math.min(1, lobes - 0.85));           // розпечена талія
    const r = lerp(lerp(90, 205, v * 1.8), 255, hot);
    const g = lerp(lerp(28, 90, v * 1.8), 160, hot);
    const b = lerp(lerp(72, 150, v * 1.8), 200, hot);
    return [Math.round(r), Math.round(g), Math.round(b), Math.round(v * 700 + hot * 130)];
  });
  // м'яке загальне сяйво обох часток
  softDot(ctx, S * 0.40, S * 0.36, S * 0.26, '255,122,176', 0.10);
  softDot(ctx, S * 0.60, S * 0.64, S * 0.24, '255,122,176', 0.10);
  // рожеві клуби по частках
  for (let i = 0; i < 240; i++) {
    const lobe = rng() < 0.5 ? [0.40, 0.36] : [0.60, 0.64];
    const a = rng() * Math.PI * 2, r = Math.pow(rng(), 1.3) * S * 0.24;
    softDot(ctx, lobe[0] * S + Math.cos(a) * r, lobe[1] * S + Math.sin(a) * r * 0.9, 12 + rng() * 44, lerpC([255, 126, 176], [176, 51, 104], rng()), 0.06 + rng() * 0.12);
  }
  // блакитна відбивальне плямо у верхній частці
  for (let i = 0; i < 60; i++) {
    softDot(ctx, S * (0.30 + rng() * 0.14), S * (0.24 + rng() * 0.16), 14 + rng() * 34, '124,184,255', 0.10 + rng() * 0.16);
  }
  // розпечена талія між частками
  for (let i = 0; i < 60; i++) {
    softDot(ctx, S * (0.42 + rng() * 0.18), S * (0.44 + rng() * 0.14), 8 + rng() * 20, '255,208,232', 0.14 + rng() * 0.2);
  }
  // ТЕМНІ ПИЛОВІ СМУГИ — рікою через талію
  for (let lane = 0; lane < 8; lane++) {
    const y0 = S * (0.42 + lane * 0.024 + rng() * 0.02);
    for (let k = 0; k < 22; k++) {
      carve(ctx, S * (0.18 + k / 22 * 0.64 + rng() * 0.02), y0 + (rng() - 0.5) * 18, 14 + rng() * 34, 0.5 + rng() * 0.3);
    }
  }
  // СКУПЧЕННЯ МОЛОДИХ ЗІР у верхній частці
  flareStar(ctx, S * 0.44, S * 0.30, 4.2, '191,224,255', true);
  flareStar(ctx, S * 0.36, S * 0.40, 3, '255,255,255');
  for (let i = 0; i < 130; i++) {
    const inLobe = rng() < 0.6;
    const x = inLobe ? S * (0.30 + rng() * 0.22) : rng() * S;
    const y = inLobe ? S * (0.26 + rng() * 0.20) : rng() * S;
    const col = rng() < 0.5 ? '191,224,255' : rng() < 0.8 ? '255,255,255' : '255,233,201';
    starDot(ctx, x, y, 0.6 + rng() * 1.7, col, 0.35 + rng() * 0.55);
  }
  edgeFade(ctx, S);
}

// ============================================================
// РЕЄСТР ТУМАННОСТЕЙ — v22: Лагуна (M8) + 4 ВЕЛИКІ ТУМАННОСТІ
// біля НОВИХ галактик (глави X–XIII) — кожна у ВЛАСНИХ кольорах
// свого сектора, по можливості в межах прямої видимості:
//   ember    — «Вогняна завіса» Беллуму (гаряча війна, оранжево-багрова);
//   grid     — «Матричний дощ» Логіки (потоки символів-формул);
//   smereka  — «Карпатський туман» (м'який зелений серпанок над
//              силуетом хребта — ліси і гори нової батьківщини);
//   veil     — «Срібна вуаль» Силентціуму (палі газові пасма архіву).
// Позиції — на далекій сфері; Лагуна, Карпатія і Силентціум — НАД
// площиною галактик, а Беллум і Логіка (v31) — навпаки ПІД нею і далече:
// зі старту їх не видно, і вони не перекривають інші туманності.
// Азимут — від центру СВОЄЇ зони (трохи збоку, щоб не висіти «над головою»).
// ============================================================
const NEBULAE = [
  { id: 'm8', name: 'Туманність Лагуна · M8', painter: paintLagoon, dist: 11200, size: 10200, hue: '#ff7eb0', elevDeg: 47, rotSpeed: -0.0042 },
  // v22: туманності чотирьох нових галактик — різні кольори
  { id: 'ember',   name: 'Вогняна завіса · Беллум',   painter: paintEmber,  zone: 'war',       azOff: 0.17,  dist: 17500, size: 8600, hue: '#ff7a1e', elevDeg: -34, rotSpeed: 0.0038, op: 0.84, haloOp: 0.16 },
  { id: 'grid',    name: 'Матричний дощ · Логіка',    painter: paintMatrix,  zone: 'logic',     azOff: -0.15, dist: 18000, size: 8200, hue: '#39ff6e', elevDeg: -38, rotSpeed: -0.0031, op: 0.82, haloOp: 0.15,
    anim: 'rain' },   // v30: ЖИВИЙ ДОЩ — гліфи падають і світяться (анімаційний шар)
  { id: 'smereka', name: 'Карпатський туман',         painter: paintMist,   zone: 'carpatia',  azOff: 0.13,  dist: 11600, size: 10200, hue: '#68d8a0', elevDeg: 38, rotSpeed: 0.0026 },
  { id: 'veil',    name: 'Срібна вуаль · Силентціум', painter: paintVeil,   zone: 'silentium', azOff: -0.13, dist: 12400, size: 9800, hue: '#9aa8c8', elevDeg: 49, rotSpeed: -0.0035 },
];

// ============================================================
// v22 — ЧОТИРИ ПЕЙНТЕРИ НОВИХ ТУМАННОСТЕЙ
// ============================================================
// Беллум — «ВОГНЯНА ЗАВІСА»: гаряча війна в космосі — v23: ТІЛЬКИ ГАЗ
// (без смуг і прямих ліній) і РІЗНОКОЛЬОРОВИЙ: оранжево-багрове ядро,
// золотаві жарини, малинові пасма і фіолетовий дим на окраїнах.
function paintEmber(ctx, S, rng) {
  const seed = 8801;
  tintedGas(ctx, S, seed, (n, x01, y01) => {
    const d1 = Math.hypot((x01 - 0.38) * 1.7, (y01 - 0.42) * 2.1);
    const d2 = Math.hypot((x01 - 0.62) * 1.9, (y01 - 0.60) * 1.7);
    const lobes = Math.exp(-d1 * d1 * 6.0) + Math.exp(-d2 * d2 * 5.2);
    const v = Math.pow(Math.max(0, n - 0.28), 1.4) * Math.min(1, lobes * 1.5);
    const hot = Math.max(0, Math.min(1, lobes - 0.9));
    const r = lerp(lerp(120, 255, v * 1.9), 255, hot);
    const g = lerp(lerp(26, 96, v * 1.7), 178, hot);
    const b = lerp(lerp(14, 44, v * 1.5), 96, hot);
    return [Math.round(r), Math.round(g), Math.round(b), Math.round(v * 640 + hot * 150)];
  });
  softDot(ctx, S * 0.38, S * 0.42, S * 0.24, '255,120,40', 0.11);
  softDot(ctx, S * 0.62, S * 0.60, S * 0.22, '255,90,50', 0.11);
  // оранжево-малинові клуби по частках
  for (let i = 0; i < 210; i++) {
    const lobe = rng() < 0.5 ? [0.38, 0.42] : [0.62, 0.60];
    const a = rng() * Math.PI * 2, r = Math.pow(rng(), 1.3) * S * 0.25;
    softDot(ctx, lobe[0] * S + Math.cos(a) * r, lobe[1] * S + Math.sin(a) * r * 0.9, 10 + rng() * 40, lerpC([255, 132, 42], [168, 30, 16], rng()), 0.07 + rng() * 0.13);
  }
  // v23 РІЗНОКОЛЬОРОВІСТЬ: золотаві жарини, фіолетовий дим, малинові пасма
  for (let i = 0; i < 90; i++) {
    const a = rng() * Math.PI * 2, r = Math.pow(rng(), 1.4) * S * 0.34;
    softDot(ctx, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, 14 + rng() * 44, lerpC([255, 196, 110], [255, 152, 64], rng()), 0.06 + rng() * 0.12);
  }
  for (let i = 0; i < 70; i++) {
    const a = rng() * Math.PI * 2, r = S * (0.24 + rng() * 0.26);
    softDot(ctx, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, 20 + rng() * 52, lerpC([120, 66, 150], [70, 34, 110], rng()), 0.05 + rng() * 0.10);
  }
  for (let i = 0; i < 60; i++) {
    const a = rng() * Math.PI * 2, r = Math.pow(rng(), 1.2) * S * 0.3;
    softDot(ctx, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, 10 + rng() * 30, lerpC([232, 84, 110], [150, 34, 60], rng()), 0.06 + rng() * 0.11);
  }
  // розпечена талія між частками
  for (let i = 0; i < 70; i++) {
    softDot(ctx, S * (0.44 + rng() * 0.14), S * (0.46 + rng() * 0.12), 7 + rng() * 18, '255,196,120', 0.15 + rng() * 0.2);
  }
  // жарини — теплі зірки по всьому полю
  flareStar(ctx, S * 0.52, S * 0.50, 3.6, '255,214,160', true);
  for (let i = 0; i < 120; i++) {
    const col = rng() < 0.55 ? '255,226,178' : rng() < 0.8 ? '255,190,130' : '255,244,224';
    starDot(ctx, rng() * S, rng() * S, 0.6 + rng() * 1.6, col, 0.35 + rng() * 0.55);
  }
  edgeFade(ctx, S);
}

// Логіка — «МАТРИЧНИЙ ДОЩ»: v24 туманність-код галактики алгоритмів.
// Вертикальні ПОТОКИ СИМВОЛІВ (0/1, Σ, ∫, π, √, ∞, ×) з яскравими
// голівками й хвостами, що гаснуть — зелений «дощ» крізь темно-емальодове
// газове тло. Жодних прямих смуг — тільки струмені символів різної довжини
// і яскравості в три шари глибини.
function paintMatrix(ctx, S, rng) {
  const seed = 8802;
  // газове тло: темно-смарагдова хмара (адитивний рендер → клуби світяться)
  tintedGas(ctx, S, seed, (n, x01, y01) => {
    const d = Math.hypot((x01 - 0.5) * 1.6, (y01 - 0.5) * 1.9);
    const core = Math.exp(-d * d * 4.2);
    const v = Math.pow(Math.max(0, n - 0.30), 1.4) * Math.min(1, core * 1.8 + 0.22);
    const r = lerp(6, 42, v * 1.6);
    const g = lerp(30, 130, v * 1.9);
    const b = lerp(14, 62, v * 1.7);
    return [Math.round(r), Math.round(g), Math.round(b), Math.round(v * 430)];
  });
  softDot(ctx, S * 0.5, S * 0.5, S * 0.26, '24,180,92', 0.13);
  for (let i = 0; i < 90; i++) {
    const a = rng() * Math.PI * 2, r = Math.pow(rng(), 1.35) * S * 0.30;
    softDot(ctx, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, 16 + rng() * 44,
      rng() < 0.6 ? '30,160,90' : '14,90,60', 0.07 + rng() * 0.12);
  }
  for (let i = 0; i < 50; i++) {
    const a = rng() * Math.PI * 2, r = S * (0.16 + rng() * 0.28);
    softDot(ctx, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, 12 + rng() * 34, '70,210,140', 0.05 + rng() * 0.10);
  }
  // ---- МАТРИЧНИЙ ДОЩ: струмені символів у три шари глибини ----
  const GLYPHS = '01Σ∫π√∞≈×φλΔ+01Σ01';
  const layers = [
    { n: 64, size: 26, aHead: 0.95, aTail: 0.16, blur: 0 },      // ближній яскравий
    { n: 58, size: 18, aHead: 0.6,  aTail: 0.10, blur: 0 },      // середній
    { n: 52, size: 12, aHead: 0.34, aTail: 0.06, blur: 0 },      // далекий тьмяний
  ];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const L of layers) {
    for (let i = 0; i < L.n; i++) {
      const x = rng() * S;
      const y0 = rng() * S;
      const len = 5 + Math.floor(rng() * 26);
      const step = L.size * 1.12;
      const hot = Math.floor(rng() * len);        // позиція яскравої голівки
      for (let k = 0; k < len; k++) {
        const y = y0 - k * step;
        if (y < -step || y > S + step) continue;
        const t = k / Math.max(1, len - 1);
        const a = (k === hot ? L.aHead : L.aTail + (1 - Math.abs(t - (hot / Math.max(1, len - 1)))) * 0.14);
        const gch = GLYPHS[Math.floor(rng() * GLYPHS.length)];
        if (k === hot) {
          ctx.fillStyle = `rgba(225,255,235,${a})`;
          ctx.font = `bold ${L.size}px monospace`;
          ctx.fillText(gch, x + (rng() - 0.5) * 3, y);
        } else {
          ctx.fillStyle = `rgba(70,235,130,${a})`;
          ctx.font = `${L.size}px monospace`;
          ctx.fillText(gch, x + (rng() - 0.5) * 3, y);
        }
      }
    }
  }
  // декілька «формул-довжин» серед дощу — цільі рядки з формулами
  const FORMULAS = ['e^iπ+1=0', 'Σn=1..∞', '∫e^-x²dx', 'φ=(1+√5)/2'];
  for (let i = 0; i < 5; i++) {
    const x = S * (0.12 + rng() * 0.76);
    const y = S * (0.12 + rng() * 0.76);
    ctx.fillStyle = 'rgba(150,255,190,0.5)';
    ctx.font = `bold ${Math.round(S * 0.02)}px monospace`;
    ctx.fillText(FORMULAS[i % FORMULAS.length], x, y);
  }
  flareStar(ctx, S * 0.50, S * 0.48, 4.4, '214,255,230', true);
  for (let i = 0; i < 110; i++) {
    const col = rng() < 0.5 ? '190,255,214' : rng() < 0.75 ? '120,255,170' : rng() < 0.9 ? '255,236,190' : '255,255,255';
    starDot(ctx, rng() * S, rng() * S, 0.5 + rng() * 1.5, col, 0.3 + rng() * 0.5);
  }
  edgeFade(ctx, S);
}

// Карпатія — «КАРПАТСЬКИЙ ТУМАН»: м'який зелено-бірюзовий серпанок
// над СИЛУЕТОМ ХРЕБТА (темні гострі вершини внизу полотна), смерекові
// зорі над пасмом, легка морозна присипка вгорі.
function paintMist(ctx, S, rng) {
  const seed = 8803;
  tintedGas(ctx, S, seed, (n, x01, y01) => {
    const band = Math.exp(-Math.pow((y01 - 0.52) * 2.3, 2));
    const v = Math.pow(Math.max(0, n - 0.26), 1.35) * (0.35 + band * 1.3);
    const r = lerp(20, 108, v * 1.7);
    const g = lerp(70, 226, v * 1.8);
    const b = lerp(56, 176, v * 1.5);
    return [Math.round(r), Math.round(g), Math.round(b), Math.round(v * 520)];
  });
  // пахмари — широкі м'які клуби над майбутнім хребтом
  for (let i = 0; i < 150; i++) {
    const y = S * (0.30 + rng() * 0.36);
    softDot(ctx, rng() * S, y, 26 + rng() * 62, lerpC([120, 226, 160], [52, 110, 90], rng()), 0.05 + rng() * 0.10);
  }
  // бліде холодне сяйво вгорі (морозна присипка)
  for (let i = 0; i < 40; i++) {
    softDot(ctx, rng() * S, S * (0.10 + rng() * 0.22), 18 + rng() * 40, '190,235,205', 0.05 + rng() * 0.09);
  }
  // ХРЕБЕТ — темний силует гострих вершин (вирізаємо газ destination-out)
  const peaks = 9 + Math.floor(rng() * 4);
  let px = S * 0.10;
  for (let k = 0; k <= peaks; k++) {
    const nx = S * (0.10 + (k / peaks) * 0.80);
    const peakY = S * (0.62 - rng() * 0.16);
    const valY = k === 0 ? peakY : S * (0.66 + rng() * 0.06);
    // трикутник вершини: вирізуємо газ вище лінії хребта
    const steps = 26;
    for (let st = 0; st <= steps; st++) {
      const tt = st / steps;
      const xx = px + (nx - px) * tt;
      const yl = k % 2 ? valY + (peakY - valY) * Math.min(1, Math.abs(tt - 0.5) * 2) : peakY + (valY - peakY) * tt;
      carve(ctx, xx, (yl + S) / 2, (S - yl) / 2 + 6, 0.85);
    }
    px = nx;
  }
  // смерекові зорі над пасмом
  flareStar(ctx, S * 0.44, S * 0.30, 3.8, '226,255,217', true);
  for (let i = 0; i < 120; i++) {
    const above = rng() < 0.62;
    const x = rng() * S, y = above ? S * (0.12 + rng() * 0.38) : S * (0.6 + rng() * 0.3);
    const col = rng() < 0.5 ? '226,255,217' : rng() < 0.85 ? '168,232,192' : '255,255,255';
    starDot(ctx, x, y, 0.5 + rng() * 1.5, col, 0.3 + rng() * 0.5);
  }
  edgeFade(ctx, S);
}

// Силентціум — «СРІБНА ВУАЛЬ»: v23 ТІЛЬКИ ГАЗ — без кривих пасм-полосок.
// РІЗНОКОЛЬОРОВА м'яка вуаль: срібно-блакитне серце, рожево-малинові
// поля, фіолетові пасма і тепле золотаве сяйво — палітра архіву.
function paintVeil(ctx, S, rng) {
  const seed = 8804;
  tintedGas(ctx, S, seed, (n, x01, y01) => {
    const d = Math.hypot((x01 - 0.5) * 1.3, (y01 - 0.5) * 1.7);
    const mask = Math.exp(-d * d * 3.4);
    const v = Math.pow(Math.max(0, n - 0.30), 1.4) * Math.min(1, mask * 1.7);
    // срібло → блакить у серці → рожеві поля → фіолетові краї
    const r = lerp(lerp(52, 200, v * 1.7), 214, (1 - v) * 0.35 * (x01 - 0.5 < 0 ? 1 : 0.3));
    const g = lerp(60, 216, v * 1.7);
    const b = lerp(82, 240, v * 1.5);
    return [Math.round(r), Math.round(g), Math.round(b), Math.round(v * 480)];
  });
  // м'які клуби в чотирьох фарбах — жодної лінії, тільки газ:
  // срібло-блакить, троянда, фіолет, тепло-золотий
  for (let i = 0; i < 130; i++) {
    const a = rng() * Math.PI * 2, r = Math.pow(rng(), 1.4) * S * 0.28;
    softDot(ctx, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, 18 + rng() * 52, lerpC([206, 226, 255], [130, 160, 215], rng()), 0.06 + rng() * 0.12);
  }
  for (let i = 0; i < 100; i++) {
    const a = rng() * Math.PI * 2, r = S * (0.14 + rng() * 0.3);
    softDot(ctx, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, 14 + rng() * 44, lerpC([255, 158, 190], [200, 84, 130], rng()), 0.05 + rng() * 0.11);
  }
  for (let i = 0; i < 80; i++) {
    const a = rng() * Math.PI * 2, r = S * (0.2 + rng() * 0.28);
    softDot(ctx, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, 18 + rng() * 50, lerpC([150, 110, 210], [94, 64, 150], rng()), 0.05 + rng() * 0.10);
  }
  for (let i = 0; i < 50; i++) {
    const a = rng() * Math.PI * 2, r = Math.pow(rng(), 1.3) * S * 0.24;
    softDot(ctx, S * 0.5 + Math.cos(a) * r, S * 0.5 + Math.sin(a) * r, 10 + rng() * 30, lerpC([255, 214, 150], [230, 176, 100], rng()), 0.05 + rng() * 0.09);
  }
  // малинові вузли (рідкісні спалахи в тиші)
  for (let i = 0; i < 8; i++) {
    softDot(ctx, S * (0.2 + rng() * 0.6), S * (0.25 + rng() * 0.5), 8 + rng() * 20, '226,120,160', 0.14 + rng() * 0.18);
  }
  flareStar(ctx, S * 0.55, S * 0.42, 3.4, '238,244,255', true);
  for (let i = 0; i < 100; i++) {
    const col = rng() < 0.5 ? '238,244,255' : rng() < 0.75 ? '200,216,240' : rng() < 0.9 ? '255,224,214' : '255,236,214';
    starDot(ctx, rng() * S, rng() * S, 0.5 + rng() * 1.4, col, 0.3 + rng() * 0.5);
  }
  edgeFade(ctx, S);
}

function hexToRgbStr(hex) {
  const h = hex.replace('#', '');
  return `${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)}`;
}
function haloTexture(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(${rgb},0.55)`);
  g.addColorStop(0.4, `rgba(${rgb},0.18)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function starSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ============================================================
// v30 — ЖИВИЙ МАТРИЧНИЙ ДОЩ (туманність «grid»)
// Статичне полотно лишається підкладкою (глибина), а зверху працює
// анімаційний шар: невеликий канвас 384×512, що перемальовується
// ~11 раз/с — колонки гліфів падають, голівки спалахують білим
// і пульсують. Перемальовка гейтується кутовим розміром туманності:
// поки вона менша за ~5° на екрані — шар спить (перформанс).
// ============================================================
const RAIN_GLYPHS = '01Σ∫π√∞≈×φλΔ+01Σ01';
function buildRainLayer(spec, rng) {
  const W = 384, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const cx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  // колонки дощу: різні шари глибини, швидкості й довжини хвостів
  const N = 34;
  const cols = [];
  for (let i = 0; i < N; i++) {
    const size = (rng() < 0.3 ? 20 : (rng() < 0.55 ? 15 : 11));
    const len = 6 + Math.floor(rng() * 14);
    cols.push({
      x: rng() * W,
      y: rng() * H,
      spd: (26 + rng() * 60) * (size / 20),   // ближні — швидші
      size, len, step: size * 1.16,
      gl: Array.from({ length: len + 2 }, () => RAIN_GLYPHS[Math.floor(rng() * RAIN_GLYPHS.length)]),
      hot: 0,                                  // фаза пульсу голівки
    });
  }
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, fog: false, opacity: 0.9,
  }));
  spr.renderOrder = 1.5;
  return { cv, cx, tex, spr, cols, acc: 0 };
}

function paintRainLayer(rl, dt) {
  const { cx, cv, cols } = rl;
  const W = cv.width, H = cv.height;
  cx.clearRect(0, 0, W, H);
  cx.textAlign = 'center';
  cx.textBaseline = 'middle';
  const t = performance.now() * 0.001;
  for (const c of cols) {
    c.y += c.spd * dt;
    if (c.y - c.len * c.step > H + 30) {
      c.y = -10;
      c.x = Math.random() * W;
      // оновити кілька гліфів хвоста — потік «живий»
      for (let k = 0; k < 3; k++) c.gl[Math.floor(Math.random() * c.gl.length)] = RAIN_GLYPHS[Math.floor(Math.random() * RAIN_GLYPHS.length)];
    }
    const glow = 0.72 + 0.28 * Math.sin(t * 3.1 + c.x);   // дихання голівки
    for (let k = 0; k < c.len; k++) {
      const y = c.y - k * c.step;
      if (y < -c.step || y > H + c.step) continue;
      const tt = k / Math.max(1, c.len - 1);
      const a = (1 - tt) * (1 - tt);
      if (k === 0) {
        // голівка: світіння з двох проходів (ореол + біле ядро)
        cx.font = `bold ${c.size + 4}px monospace`;
        cx.fillStyle = `rgba(80,255,150,${(0.35 * glow).toFixed(3)})`;
        cx.fillText(c.gl[0], c.x, y);
        cx.font = `bold ${c.size}px monospace`;
        cx.fillStyle = `rgba(235,255,242,${(0.95 * glow).toFixed(3)})`;
        cx.fillText(c.gl[0], c.x, y);
      } else {
        cx.font = `${c.size}px monospace`;
        cx.fillStyle = `rgba(70,235,130,${(0.10 + a * 0.62).toFixed(3)})`;
        cx.fillText(c.gl[k], c.x, y);
      }
    }
  }
  rl.tex.needsUpdate = true;
}

// ============================================================
export class NebulaeReal {
  constructor(parent) {
    this.items = [];
    // азимути дев'яти галактик → ставимо туманності ПОМІЖ сусідками,
    // щоб кожна висіла в чистому небі, а не поверх зони
    const azs = SPACE_ZONES.map(z => Math.atan2(z.center[2], z.center[0])).sort((a, b) => a - b);
    // середини проміжків між сусідніми азимутами (останній — через 2π)
    const azMid = azs.map((a, i) => {
      const next = i === azs.length - 1 ? azs[0] + Math.PI * 2 : azs[i + 1];
      return a + (next - a) / 2;
    });
    const dots = starSprite();

    NEBULAE.forEach((spec, i) => {
      const rng = mulberry(9000 + i * 77);
      // v22: нові туманності — азимут від центру СВОЄЇ зони (трохи збоку);
      // Лагуна — як раніше, у проміжку між сусідніми галактиками
      let az;
      if (spec.zone) {
        const z = SPACE_ZONES.find(s => s.id === spec.zone);
        az = (z ? Math.atan2(z.center[2], z.center[0]) : azMid[i % azMid.length]) + (spec.azOff || 0);
      } else {
        az = azMid[(i * 2) % azMid.length] + 0.09;
      }
      const elev = (spec.elevDeg * Math.PI) / 180;
      const pos = new THREE.Vector3(
        Math.cos(elev) * Math.cos(az) * spec.dist,
        Math.sin(elev) * spec.dist,
        Math.cos(elev) * Math.sin(az) * spec.dist
      );

      // ПОЛОТНО туманності
      const cv = document.createElement('canvas');
      cv.width = cv.height = 1024;
      const ctx = cv.getContext('2d');
      spec.painter(ctx, 1024, rng);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;

      const mat = new THREE.SpriteMaterial({
        map: tex, blending: THREE.AdditiveBlending, transparent: true,
        depthWrite: false, fog: false, opacity: 0.94,
        rotation: (rng() - 0.5) * 0.22,   // легкий детермінований нахил — композиція «нізами до землі»
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(pos);
      sprite.scale.set(spec.size, spec.size, 1);
      sprite.renderOrder = 1;
      parent.add(sprite);

      // ГАЛО — м'яка атмосфера навколо полотна
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: haloTexture(hexToRgbStr(spec.hue)), blending: THREE.AdditiveBlending, transparent: true,
        depthWrite: false, fog: false, opacity: 0.22,
      }));
      halo.position.copy(pos);
      halo.scale.set(spec.size * 1.45, spec.size * 1.45, 1);
      halo.renderOrder = 1;
      parent.add(halo);

      // СКУПЧЕННЯ ЗІР біля туманності — об'єм, параллакс під час польоту
      const n = 110;
      const posArr = new Float32Array(n * 3);
      const colArr = new Float32Array(n * 3);
      const nrm = pos.clone().normalize();
      const t1 = new THREE.Vector3(-nrm.z, 0, nrm.x).normalize();
      const t2 = new THREE.Vector3().crossVectors(nrm, t1);
      const cW = new THREE.Color('#ffffff');
      const cB = new THREE.Color('#bfe0ff');
      const cG = new THREE.Color('#ffd9a0');
      for (let k = 0; k < n; k++) {
        const a = rng() * Math.PI * 2, r = Math.pow(rng(), 1.5) * spec.size * 0.30;
        const depth = (rng() - 0.5) * spec.size * 0.22;
        const px = pos.x + t1.x * Math.cos(a) * r + t2.x * Math.sin(a) * r + nrm.x * depth;
        const py = pos.y + t1.y * Math.cos(a) * r + t2.y * Math.sin(a) * r + nrm.y * depth;
        const pz = pos.z + t1.z * Math.cos(a) * r + t2.z * Math.sin(a) * r + nrm.z * depth;
        posArr.set([px, py, pz], k * 3);
        const c = rng() < 0.6 ? cW : (rng() < 0.65 ? cB : cG);
        colArr.set([c.r, c.g, c.b], k * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      const smat = new THREE.PointsMaterial({
        size: 34, map: dots, vertexColors: true, transparent: true, opacity: 0.85,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
      });
      const stars = new THREE.Points(geo, smat);
      stars.frustumCulled = false;
      stars.renderOrder = 2;
      parent.add(stars);

      this.items.push({
        spec, sprite, halo, stars, pos,
        // v31: приглушені завіси Беллума/Логіки — щоб не «вибивались» з неба
        baseOpacity: spec.op ?? 0.94, baseHalo: spec.haloOp ?? 0.22, phase: rng() * Math.PI * 2,
      });

      // v30: анімаційний шар матричного дощу
      if (spec.anim === 'rain') {
        const rl = buildRainLayer(spec, rng);
        rl.spr.position.copy(pos);
        rl.spr.scale.set(spec.size * 1.02, spec.size * 1.02, 1);
        parent.add(rl.spr);
        this.rain = rl;
      }
    });
    // eslint-disable-next-line no-console
    console.info('[NebulaeReal] великі туманності глибокого космосу готові:', this.items.map(it => it.spec.id).join(', '));
  }

  // кінематографічне життя: повільне обертання полотна, дихання
  // яскравості, мерехтіння скупчень зір
  // v30: camPos — для гейту живого дощу (перемальовка лише коли
  // туманність достатньо велика на екрані)
  update(t, dt, camPos) {
    for (const it of this.items) {
      it.sprite.material.rotation += it.spec.rotSpeed * dt;
      it.halo.material.rotation -= it.spec.rotSpeed * dt * 0.6;
      const br = 0.92 + 0.08 * Math.sin(t * 0.11 + it.phase);
      it.sprite.material.opacity = it.baseOpacity * br;
      it.halo.material.opacity = it.baseHalo * (0.9 + 0.16 * Math.sin(t * 0.07 + it.phase * 1.7));
      it.stars.material.opacity = 0.72 + 0.24 * Math.sin(t * 0.9 + it.phase * 2.3);
    }
    // живий матричний дощ: рух гліфів ~11 перемальовок/с
    if (this.rain) {
      let big = true;
      if (camPos) {
        const d = Math.max(1, camPos.distanceTo(this.rain.spr.position));
        big = (this.items.find(i => i.spec.anim === 'rain')?.spec.size || 9200) / d > 0.09;
      }
      if (big) {
        this.rain.acc += dt;
        const TICK = 0.09;
        if (this.rain.acc >= TICK) {
          const step = this.rain.acc;
          this.rain.acc = 0;
          paintRainLayer(this.rain, step);
        }
      }
    }
  }
}
