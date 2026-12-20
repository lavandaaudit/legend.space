import * as THREE from 'three';

/* ---------------- ПЛАНЕТЯНІ ХМАРИ (затверджений стиль референсів) ----------------
   Планета окутується хмарами з БЛОКІВ РІЗНИХ ФОРМ і КОЛЬОРІВ:
   1) два деки купчастих хмалів (1024×512 / 512×256) — блоки чотирьох форм
      (циклон / широтна смуга / звислий струмок / дуга), обертаються у
      протилежні боки, нахил хитається у протофазі — блоки «перетікають»;
   2) дрейфуючі бавовняні маси за краєм диска (4 форми × кольори палітри)
      з повільною пульсацією масштабу — переходять з форми в форму;
   3) темні бокові пасми туману — БЕЗ центрального диска за планетою
      (біле пятно навкруги силуету не виникає).
   Кольори muted (світлота ядра ≤88) і похідні від палітри світу,
   тож хмари належать своїй галактиці, а не «вибиваються» з космосу.
   Текстури квантуються і кешуються: 50+ планет не роздувають пам'ять. */

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* квантування кольору — ключ кешу текстур */
function qColor(c) {
  return [Math.round(c[0] / 10) * 10, Math.round(c[1] / 4) * 4, Math.round(c[2] / 4) * 4, Math.round(c[3] / 4) * 4];
}
const FALLBACK_SUN = new THREE.Vector3(0.32, 0.16, -0.93).normalize();
function sstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function qHash(key) {
  let a = 2166136261;
  for (let i = 0; i < key.length; i++) { a ^= key.charCodeAt(i); a = Math.imul(a, 16777619); }
  return a >>> 0;
}

/* купа хмар: сірувата тінь знизу, приглушене світло зверху (макс 88%), м'яке ядро */
function puff(ctx, x, y, r, strong, c, w) {
  for (const ox of [0, -w, w]) {
    let g = ctx.createRadialGradient(x + ox, y + r * 0.35, 0, x + ox, y + r * 0.35, r);
    g.addColorStop(0, `hsla(${c[0]}, ${c[1]}%, ${c[3]}%, ${0.26 + strong * 0.24})`);
    g.addColorStop(0.55, `hsla(${c[0]}, ${c[1]}%, ${c[3]}%, ${(0.26 + strong * 0.24) * 0.45})`);
    g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x + ox, y + r * 0.35, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    const hi = 0.6 + strong * 0.36;
    g = ctx.createRadialGradient(x + ox, y - r * 0.15, 0, x + ox, y - r * 0.15, r * 0.95);
    g.addColorStop(0, `hsla(${c[0]}, ${c[1]}%, ${c[2]}%, ${hi})`);
    g.addColorStop(0.45, `hsla(${c[0]}, ${c[1]}%, ${c[2]}%, ${hi * 0.6})`);
    g.addColorStop(0.75, `hsla(${c[0]}, ${c[1]}%, ${c[2]}%, ${hi * 0.2})`);
    g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x + ox, y - r * 0.15, r * 0.95, r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
    g = ctx.createRadialGradient(x + ox, y - r * 0.3, 0, x + ox, y - r * 0.3, r * 0.42);
    g.addColorStop(0, `hsla(${c[0]}, ${Math.max(2, c[1] - 6)}%, ${Math.min(88, c[2] + 3)}%, ${hi * 0.5})`);
    g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x + ox, y - r * 0.3, r * 0.42, r * 0.36, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/* текса-дека: блоки чотирьох форм, квантована палітра, кеш */
const deckCache = new Map();
function cloudDeckMultiTex(seed, colors, hiRes) {
  const q = colors.map(qColor);
  const key = hiRes + '|' + q.map((c) => c.join(',')).join('|') + '|' + (seed % 6);
  if (deckCache.has(key)) return deckCache.get(key);
  const w = hiRes ? 1024 : 512, h = w / 2, k = hiRes ? 1 : 0.62;
  const rnd = mulberry(qHash(key) || 11);
  const tex = canvasTexture(w, h, (ctx) => {
    ctx.clearRect(0, 0, w, h);
    const jc = (c) => {
      const cc = c.slice();
      cc[0] += (rnd() - 0.5) * 46;
      cc[1] = Math.max(4, cc[1] + (rnd() - 0.5) * 14);
      cc[2] = Math.min(88, cc[2] + (rnd() - 0.5) * 10);
      cc[3] = Math.max(18, cc[3] + (rnd() - 0.5) * 10);
      return cc;
    };
    // форма 1: циклон
    const drawCyclone = (cx, cy, c0) => {
      const c = jc(c0), turns = 2 + rnd() * 2, rad = (40 + rnd() * 70) * k;
      for (let i = 0; i < 26; i++) {
        const t = (i / 26) * Math.PI * 2 * turns;
        const rr = rad * (1 - i / 30);
        puff(ctx, cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * 0.6, (16 + rnd() * 20) * k, 0.9, c, w);
      }
    };
    // форма 2: широтна смуга
    const drawBand = (x0, y0, c0) => {
      const c = jc(c0);
      for (let i = 0; i < 16; i++) { x0 += (14 + rnd() * 30) * k; puff(ctx, ((x0 % w) + w) % w, y0 + (rnd() - 0.5) * 26 * k, (12 + rnd() * 22) * k, 0.6, c, w); }
    };
    // форма 3: звислий струмок
    const drawWisp = (x0, y0, c0) => {
      const c = jc(c0), len = (130 + rnd() * 170) * k, ph = rnd() * 6.28;
      for (let i = 0; i < 15; i++) {
        const t = i / 14;
        puff(ctx, ((x0 + len * t) % w + w) % w, y0 + Math.sin(t * 3.2 + ph) * 24 * k, (8 + rnd() * 11) * k, 0.55, c, w);
      }
    };
    // форма 4: дуга
    const drawArc = (cx, cy, c0) => {
      const c = jc(c0), rad = (50 + rnd() * 60) * k, a0 = rnd() * 6.28;
      for (let i = 0; i < 18; i++) {
        const a = a0 + (i / 17) * 3.6;
        puff(ctx, ((cx + Math.cos(a) * rad) % w + w) % w, cy + Math.sin(a) * rad * 0.7, (10 + rnd() * 14) * k, 0.6, c, w);
      }
    };
    const cyc = hiRes ? 9 : 5, bands = hiRes ? 6 : 3, wisps = hiRes ? 8 : 5, arcs = hiRes ? 6 : 3;
    for (let i = 0; i < cyc; i++) drawCyclone(rnd() * w, rnd() * h, colors[i % colors.length]);
    for (let i = 0; i < bands; i++) drawBand(rnd() * w, h * (0.1 + rnd() * 0.8), colors[(i + 1) % colors.length]);
    for (let i = 0; i < wisps; i++) drawWisp(rnd() * w, rnd() * h, colors[(i + 2) % colors.length]);
    for (let i = 0; i < arcs; i++) drawArc(rnd() * w, rnd() * h, colors[(i + 3) % colors.length]);
    // розкидані купи — послідовними групами: суцільні кольорові блоки
    const grp = hiRes ? [10, 10, 8, 8] : [8, 8, 6, 6];
    for (let g2 = 0; g2 < grp.length; g2++) {
      const c = jc(colors[(g2 + 2) % colors.length]);
      const gx = rnd() * w, gy = rnd() * h;
      for (let i = 0; i < grp[g2]; i++) {
        puff(ctx, (gx + (rnd() - 0.5) * 220 * k + w) % w, (gy + (rnd() - 0.5) * 130 * k + h) % h, (14 + rnd() * 26) * k, 0.6, c, w);
      }
    }
  });
  deckCache.set(key, tex);
  return tex;
}

/* бавовняна маса одного кольору і форми (за краєм диска) */
const clusterCache = new Map();
function cumulusClusterTexC(c0, shape) {
  const c = qColor(c0);
  const key = c.join(',') + '|' + shape;
  if (clusterCache.has(key)) return clusterCache.get(key);
  const rnd = mulberry(qHash(key) || 23);
  const tex = canvasTexture(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const puffS = (x, y, r) => puff(ctx, x, y, r, 0.7, c, 256);
    if (shape === 0) {          // кругла купа
      for (let i = 0; i < 15; i++) puffS(128 + (rnd() - 0.5) * 90, 138 + (rnd() - 0.5) * 70, 20 + rnd() * 26);
    } else if (shape === 1) {   // витягнута
      for (let i = 0; i < 13; i++) puffS(128 + (rnd() - 0.5) * 150, 132 + (rnd() - 0.5) * 44, 16 + rnd() * 22);
    } else if (shape === 2) {   // струмок
      for (let i = 0; i < 11; i++) { const t = i / 10; puffS(58 + t * 142, 122 + Math.sin(t * 5) * 34 + (rnd() - 0.5) * 14, 14 + rnd() * 16); }
    } else {                    // розсип дрібних
      for (let i = 0; i < 16; i++) puffS(60 + rnd() * 136, 100 + rnd() * 80, 10 + rnd() * 16);
    }
  });
  clusterCache.set(key, tex);
  return tex;
}

/* темне бокове пасмо туману — один спільний кеш (без білого диска) */
let fogTexGlobal = null;
function cloudFogTexShared() {
  if (fogTexGlobal) return fogTexGlobal;
  fogTexGlobal = canvasTexture(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const rnd = mulberry(20261224);
    for (let i = 0; i < 26; i++) {
      const x = 40 + rnd() * 176, y = 40 + rnd() * 176;
      const r = 30 + rnd() * 60;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(104,106,112, ${0.14 + rnd() * 0.16})`);
      g.addColorStop(1, 'rgba(104,106,112, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  return fogTexGlobal;
}

/* палітра хмалів планети: похідна від кольорів світу (hueA/hueB) + акцент.
   Muted: світлота ≤86-88, «біла» тільки сірувата. Різні seed → різні відтінки. */
export function planetCloudPalette(hueA, hueB, seed = 1) {
  const rnd = mulberry((((hueA * 131 + hueB * 17 + seed * 977) >>> 0) || 5) + 41);
  const mid = (hueA + hueB) / 2;
  const acc1 = mid + 152, acc2 = mid - 152 + 30;
  const J = (v, n) => v + (rnd() - 0.5) * n;
  return [
    [((J(hueA, 20) % 360) + 360) % 360, J(30, 12), J(82, 6), J(42, 6)],  // основний світ
    [((J(hueB, 20) % 360) + 360) % 360, J(28, 12), J(76, 6), J(38, 6)],  // вторинний світ
    [((J(mid, 16) % 360) + 360) % 360, J(20, 8), J(86, 3), J(48, 6)],    // сірувата світла
    [((acc1 % 360) + 360) % 360, J(30, 12), J(78, 6), J(40, 6)],         // акцент 1
    [((acc2 % 360) + 360) % 360, J(34, 10), J(72, 6), J(36, 6)],         // акцент 2
  ];
}

/* головний вхід: окутати планету хмарами (викликається з dressPlanet) */
export function addPlanetClouds({ group, planet, r, colors, animList, seed = 1 }) {
  const rnd = mulberry((((seed * 2654435761) >>> 0) || 7) + 17);
  const hiRes = r > 60;
  const seg = r > 80 ? 48 : 36;
  const pos = planet.position;

  // 1) два деки — блоки різних форм, проти-обертання, хиткий нахил
  const deck1 = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.01, seg, seg - 12),
    new THREE.MeshLambertMaterial({ map: cloudDeckMultiTex(seed, colors, hiRes), transparent: true, opacity: 0.82, depthWrite: false, alphaTest: 0.02, fog: false })
  );
  const deck2 = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.04, seg, seg - 12),
    new THREE.MeshLambertMaterial({ map: cloudDeckMultiTex(seed * 7 + 101, colors, hiRes), transparent: true, opacity: 0.68, depthWrite: false, alphaTest: 0.02, fog: false })
  );
  deck1.renderOrder = 2; deck2.renderOrder = 3;
  deck1.position.copy(pos); deck2.position.copy(pos);
  deck1.rotation.set(rnd() * 0.4 - 0.2, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.2);
  deck2.rotation.set(rnd() * 0.4 - 0.2, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.2);
  group.add(deck1); group.add(deck2);
  const spd1 = 0.013 + rnd() * 0.006, spd2 = -(0.008 + rnd() * 0.005);
  const ph1 = rnd() * 6.28, ph2 = rnd() * 6.28;
  animList.push({ obj: deck1, fn: (t, dt) => {
    deck1.rotation.y += dt * spd1;
    deck2.rotation.y += dt * spd2;
    deck1.rotation.z = Math.sin(t * 0.1 + ph1) * 0.07;
    deck2.rotation.z = Math.sin(t * 0.085 + ph2) * -0.08;
  } });

  // 2) дрейфуючі маси за краєм: більше, ближче до диска, прозоріші.
  //    На нічній стороні приглушуються (замість білих «переливів» — вогні міст)
  const clusters = [];
  for (const c of colors) for (let sh = 0; sh < 4; sh++) clusters.push(cumulusClusterTexC(c, sh));
  const nMass = hiRes ? 32 : (r > 34 ? 20 : 14);
  for (let i = 0; i < nMass; i++) {
    const lat = Math.asin((rnd() - 0.5) * 2) * 0.9;
    const lon = rnd() * Math.PI * 2;
    const rr = r * (1.04 + rnd() * 0.28);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: clusters[(i * 3 + (i % 4)) % clusters.length], transparent: true,
      opacity: 0.5 + rnd() * 0.16, depthWrite: false, fog: false,
      rotation: (rnd() - 0.5) * 0.8,
    }));
    const baseOp = spr.material.opacity;
    const baseScale = r * (0.5 + rnd() * 0.5);
    spr.scale.setScalar(baseScale);
    const host = new THREE.Group();
    spr.position.set(0, 0, rr);
    host.add(spr);
    host.rotation.set(lat, lon, 0);
    host.position.copy(pos);
    group.add(host);
    const speed = (0.007 + rnd() * 0.016) * (i % 3 ? 1 : -1);
    const phase = rnd() * 6.28;
    const off = new THREE.Vector3();
    animList.push({ obj: host, fn: (t, dt) => {
      host.rotation.y += dt * speed;
      spr.material.rotation += dt * 0.02;
      const kk = baseScale * (1 + 0.13 * Math.sin(t * 0.3 + phase));
      spr.scale.set(kk, kk, 1);
      off.set(0, 0, rr).applyEuler(host.rotation);
      const sd = window.__SUN_DIR || FALLBACK_SUN;
      spr.material.opacity = baseOp * (1 - 0.72 * sstep(0.3, -0.1, off.dot(sd) / rr));
    } });
  }

  // 3) НІЧНІ ВОГНІ МІСТ: теплі крапки-кластери на темній стороні
  //    (світяться, як нічна Земля з космосу); обертаються разом з планетою
  const lights = buildCityLights(r, rnd);
  planet.add(lights);
  animList.push({ obj: lights, fn: (t, dt) => {
    lights.material.uniforms.uSunDir.value.copy(window.__SUN_DIR || FALLBACK_SUN);
    lights.material.uniforms.uTime.value = t;
  } });
}

/* нічні вогні міст: кластери теплих крапок на темній стороні сфери.
   Шейдер гасить вогні на сонячній стороні (маска dot(нормаль, сонце)),
   тому вдень їх не видно — лише ніч, як у нічній Землі з космосу. */
function buildCityLights(r, rnd) {
  const nClusters = r > 60 ? 16 : 9;
  const pts = [];
  const seeds = [];
  for (let cI = 0; cI < nClusters; cI++) {
    const phi = 0.35 + rnd() * 1.1;                 // уникати полюсів
    const theta = rnd() * Math.PI * 2;
    const cx = Math.sin(phi) * Math.cos(theta);
    const cy = Math.cos(phi);
    const cz = Math.sin(phi) * Math.sin(theta);
    const nPts = 26 + Math.floor(rnd() * 46);
    const spread = 0.16 + rnd() * 0.12;
    for (let i = 0; i < nPts; i++) {
      const v = new THREE.Vector3(
        cx + (rnd() - 0.5) * spread,
        cy + (rnd() - 0.5) * spread,
        cz + (rnd() - 0.5) * spread
      ).normalize().multiplyScalar(r * 1.004);
      pts.push(v.x, v.y, v.z);
      seeds.push(rnd());
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(seeds), 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: FALLBACK_SUN.clone() },
      uTime: { value: 0 },
      uPR: { value: Math.min(window.devicePixelRatio, 2) },
      uSize: { value: Math.max(1.5, r * 0.018) },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute float aSeed;
      uniform float uSize; uniform float uPR;
      varying vec3 vN; varying float vSeed;
      void main() {
        vSeed = aSeed;
        vN = normalize(mat3(modelMatrix) * position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec4 vp = viewMatrix * wp;
        gl_Position = projectionMatrix * vp;
        gl_PointSize = min(8.0 * uPR, uSize * uPR * (220.0 / max(1.0, -vp.z)));
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSunDir; uniform float uTime;
      varying vec3 vN; varying float vSeed;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float a = smoothstep(0.5, 0.08, length(c));
        float night = smoothstep(0.22, -0.12, dot(normalize(vN), normalize(uSunDir)));
        if (night < 0.01) discard;
        float tw = 0.7 + 0.3 * sin(uTime * (1.5 + vSeed * 3.0) + vSeed * 40.0);
        vec3 warm = mix(vec3(1.0, 0.78, 0.45), vec3(1.0, 0.58, 0.3), fract(vSeed * 7.31));
        gl_FragColor = vec4(warm, a * night * tw * 0.85);
      }`,
  });
  const pts3 = new THREE.Points(geo, mat);
  pts3.renderOrder = 4;
  return pts3;
}
