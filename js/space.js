// ============================================================
// LEGENDA SPACE — КОСМОС (COSMIC LEGEND)
// Дев'ять кольорових галактик: багатошаровий газ, частинки,
// енергетичні потоки, темні каверни; 54 процедурні планети,
// кільцеві станції, Ядро Нексуса, пил-рух, новий LEGEND-01.
// ============================================================
import * as THREE from 'three';
import { WORLD, GALAXIES, PLANETS, ASTEROID_BELTS, FACTIONS } from './data.js';
import { G, Bus, planetById, planetPos, fuelCost, shipFuelMax, addXp, addInv, save } from './systems.js';
import { UI, prompt, toast, TouchState, panelOpen, dialogOpen, hudSpeed } from './ui.js';

const V3 = THREE.Vector3;

// ---------- детермінований ГВЧ ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.30)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function softTexture() {
  // м'який дифузний клубок газу
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  for (let i = 0; i < 46; i++) {
    const px = 30 + Math.random() * 196, py = 30 + Math.random() * 196;
    const r = 26 + Math.random() * 78;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ============================================================
// ПРОЦЕДУРНІ ТЕКСТУРИ ПЛАНЕТ (детерміновані за seed)
// ============================================================
function planetTexture(type, seed) {
  const rnd = mulberry(seed);
  return canvasTexture(512, 256, (ctx, w, h) => {
    const T = {
      terran:    ['#12407c', '#2e7a3e', '#7a5e34', '#e8f4ff'],
      ocean:     ['#0a3a7a', '#1268a8', '#1e8a6e', '#e0f4ff'],
      desert:    ['#b07840', '#d9a060', '#8a5428', '#ffe9c8'],
      ice:       ['#a8c8e0', '#e8f4fc', '#7ea6c4', '#ffffff'],
      volcanic:  ['#1c0f0c', '#3a1c12', '#ff5a1e', '#ffb08a'],
      jungle:    ['#0e4a26', '#1e7a3e', '#0a3a1e', '#c2ff9e'],
      rocky:     ['#6e6254', '#8a7a68', '#4a4034', '#c8bca8'],
      toxic:     ['#7a7a2a', '#a8b83e', '#4a5218', '#e8f08a'],
      crystal:   ['#4a3a8a', '#7e5ec8', '#2a1a5e', '#d0b8ff'],
      gas:       ['#c89858', '#e8c088', '#8a5a2e', '#ffe9c0'],
      anomaly:   ['#141430', '#2a2a5e', '#0a0a1e', '#8a7aff'],
      artificial:['#3a4658', '#5a6e84', '#222c3e', '#9ee8ff'],
      terran2:   ['#12407c', '#2e7a3e', '#7a5e34', '#e8f4ff'],
    }[type] || ['#6e6254', '#8a7a68', '#4a4034', '#c8bca8'];

    // база
    ctx.fillStyle = T[0];
    ctx.fillRect(0, 0, w, h);

    const band = () => Math.floor(rnd() * h);

    if (type === 'gas') {
      // смугастий гігант
      for (let y = 0; y < h; y++) {
        const t = y / h;
        const wave = Math.sin(t * 18 + Math.sin(t * 6.5) * 2.4) * 0.5 + 0.5;
        const fine = Math.sin(t * 58 + Math.sin(t * 16) * 3) * 0.5 + 0.5;
        const mix = wave * 0.76 + fine * 0.24;
        ctx.fillStyle = `hsl(${28 + mix * 14}, ${44 + mix * 20}%, ${26 + mix * 30}%)`;
        ctx.fillRect(0, y, w, 1);
      }
      for (let i = 0; i < 20; i++) {
        ctx.fillStyle = `hsla(${T ? 30 : 30}, 50%, ${rnd() > 0.5 ? 66 : 14}%, 0.28)`;
        ctx.beginPath();
        ctx.ellipse(rnd() * w, band(), 40 + rnd() * 130, 5 + rnd() * 15, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // велика штормова пляма
      ctx.fillStyle = 'rgba(220,110,60,0.55)';
      ctx.beginPath();
      ctx.ellipse(w * (0.2 + rnd() * 0.6), h * (0.35 + rnd() * 0.3), 42, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (type === 'anomaly' || type === 'crystal') {
      // темна основа + неонові тріщини/грані
      for (let i = 0; i < 300; i++) {
        ctx.fillStyle = `hsla(${type === 'crystal' ? 265 : 240}, 50%, ${8 + rnd() * 20}%, ${0.5})`;
        ctx.beginPath();
        ctx.arc(rnd() * w, rnd() * h, 3 + rnd() * 26, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 42; i++) {
        const x = rnd() * w, y = rnd() * h;
        ctx.strokeStyle = type === 'crystal' ? `rgba(190,140,255,${0.25 + rnd() * 0.4})` : `rgba(130,120,255,${0.2 + rnd() * 0.4})`;
        ctx.lineWidth = 0.6 + rnd() * 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        let px = x, py = y;
        for (let s = 0; s < 5; s++) { px += (rnd() - 0.5) * 60; py += (rnd() - 0.5) * 40; ctx.lineTo(px, py); }
        ctx.stroke();
      }
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.1 + rnd() * 0.2})`;
        ctx.beginPath();
        ctx.arc(rnd() * w, rnd() * h, 2 + rnd() * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (type === 'artificial') {
      // панельний світ з вогнями міст
      ctx.fillStyle = T[2];
      ctx.fillRect(0, 0, w, h);
      for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 16; gx++) {
        if (rnd() < 0.72) {
          ctx.fillStyle = `hsla(215, 22%, ${14 + rnd() * 18}%, 1)`;
          ctx.fillRect(gx * 32 + 2, gy * 32 + 2, 28, 28);
        }
      }
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = `rgba(${160 + rnd() * 60},${200 + rnd() * 40},255,${0.25 + rnd() * 0.55})`;
        ctx.fillRect(rnd() * w, rnd() * h, 1.6, 1.6);
      }
      return;
    }

    // континентальні світи: терран/ocean/desert/ice/volcanic/jungle/rocky/toxic
    for (let i = 0; i < 110; i++) {
      const cx = rnd() * w, cy = rnd() * h, cr = 6 + rnd() * 40;
      const hueShift = (rnd() - 0.5) * 26;
      const g = ctx.createRadialGradient(cx, cy, cr * 0.15, cx, cy, cr);
      g.addColorStop(0, T[1 + (rnd() < 0.5 ? 0 : 1)]);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.5 + rnd() * 0.4;
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      if (hueShift > 999) ctx.fillStyle = T[3];
    }
    // полярні шапки (не для вулканічних)
    if (type !== 'volcanic' && type !== 'toxic') {
      const cap = ctx.createLinearGradient(0, 0, 0, h * 0.14);
      cap.addColorStop(0, 'rgba(255,255,255,0.9)');
      cap.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cap; ctx.fillRect(0, 0, w, h * 0.14);
      const cap2 = ctx.createLinearGradient(0, h, 0, h * 0.86);
      cap2.addColorStop(0, 'rgba(255,255,255,0.9)');
      cap2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cap2; ctx.fillRect(0, h * 0.86, w, h * 0.14);
    }
    // лава (вулканічні)
    if (type === 'volcanic') {
      for (let i = 0; i < 60; i++) {
        const x = rnd() * w, y = rnd() * h;
        ctx.strokeStyle = `rgba(255,${90 + rnd() * 90},30,${0.5 + rnd() * 0.4})`;
        ctx.lineWidth = 0.8 + rnd() * 1.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        let px = x, py = y;
        for (let s = 0; s < 4; s++) { px += (rnd() - 0.5) * 46; py += (rnd() - 0.5) * 34; ctx.lineTo(px, py); }
        ctx.stroke();
      }
    }
    // кратери (скелясті/крижані)
    if (type === 'rocky' || type === 'ice' || type === 'desert') {
      for (let i = 0; i < 46; i++) {
        const cx = rnd() * w, cy = rnd() * h, cr = 2 + rnd() * 9;
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath(); ctx.arc(cx - cr * 0.28, cy - cr * 0.28, cr * 0.55, 0, Math.PI * 2); ctx.fill();
      }
    }
    // хмари (терран/ocean/jungle)
    if (type === 'terran' || type === 'ocean' || type === 'jungle' || type === 'artificial') {
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.10 + rnd() * 0.22})`;
        ctx.beginPath();
        ctx.ellipse(rnd() * w, rnd() * h, 14 + rnd() * 44, 3 + rnd() * 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

const TEX_LOADER = new THREE.TextureLoader();
function upgradeToRealTexture(mat, file, aniso = 8) {
  if (!file) return;
  TEX_LOADER.load(
    './assets/textures/' + file,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = aniso;
      mat.map = tex;
      if (mat.emissiveMap) mat.emissiveMap = tex;
      mat.needsUpdate = true;
    },
    undefined,
    () => { /* офлайн — процедурна текстура лишається */ }
  );
}

// ============================================================
export class SpaceWorld {
  constructor() {
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.ship = null;
    this.shipPos = new V3();
    this.shipVel = new V3();
    this.yaw = 0; this.pitch = 0;
    this.jump = null;
    this.miningCd = 0;
    this.boundsCd = 0;
    this.fuelWarned = false;
    this.collisionCd = 0;
    this.mouseNdc = { x: 0, y: 0 };
    this.keys = {};
    this.frozen = false;
    this.anim = [];
    this.planetMeshes = new Map();
    this.asteroids = [];
    this.nebulae = [];
    this.dust = null;
    this.trail = [];
    this.trailCd = 0;
    this.thrusting = false;
    this.built = false;
  }

  // ---------------- побудова світу ----------------
  init(canvas, onProgress = () => {}) {
    const renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040614');
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.5, 40000);
    camera.position.set(0, 160, 900);
    this.camera = camera;

    this.glow = glowTexture();
    this.soft = softTexture();

    // ---- світло ----
    scene.add(new THREE.AmbientLight(0x8899cc, 0.7));
    this.sunLights = [];

    // ---- зорі ----
    this.buildStars(scene);
    onProgress(0.16, 'ЗАПАЛЮЄМО ЗОРІ');

    // ---- туманності й газ дев'яти галактик ----
    this.buildNebulae(scene);
    onProgress(0.4, 'РОЗЛИВАЄМО ГАЗ І ТУМАННОСТІ');

    // ---- Ядро Нексуса в центрі ----
    this.buildNexusCore(scene);
    onProgress(0.5, 'ЗАПАЛЮЄМО ЯДРО НЕКСУСА');

    // ---- 9 сонць + планети ----
    this.buildSuns(scene);
    this.buildPlanets(scene);
    onProgress(0.74, 'ВСТАНОВЛЮЄМО 54 СВІТИ');

    // ---- астероїдні поля ----
    this.buildAsteroids(scene);
    onProgress(0.86, 'РОЗКИДАЄМО АСТЕРОЇДИ');

    // ---- пил (рух космосу) ----
    this.buildDust(scene);

    // ---- корабель ----
    this.buildShip(scene);
    onProgress(0.95, 'ГОТУЄМО LEGEND-01');

    this.bindInput();

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.built = true;
  }

  buildStars(scene) {
    const N = 8000;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const c = new THREE.Color();
    const rnd = mulberry(20261218);
    const palette = GALAXIES.map(g => g.palette);
    for (let i = 0; i < N; i++) {
      const u = rnd(), v = rnd();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const R = 15000 + rnd() * 4000;
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * R;
      pos[i * 3 + 1] = Math.cos(phi) * R;
      pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * R;
      const p = palette[i % palette.length];
      const roll = rnd();
      c.set(roll < 0.5 ? '#ffffff' : roll < 0.8 ? p.star : p.nebA);
      const dim = 0.5 + rnd() * 0.5;
      col[i * 3] = c.r * dim; col[i * 3 + 1] = c.g * dim; col[i * 3 + 2] = c.b * dim;
      seed[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */`
        attribute vec3 aColor; attribute float aSeed;
        uniform float uTime;
        varying vec3 vC; varying float vA;
        void main(){
          vA = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed * 1.4) + aSeed * 90.0);
          vC = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (1.0 + aSeed * 2.4);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vC; varying float vA;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.08, length(c)) * max(0.15, vA);
          gl_FragColor = vec4(vC, a);
        }`,
    });
    this.stars = new THREE.Points(g, m);
    this.stars.frustumCulled = false;
    scene.add(this.stars);
  }

  // ---------------- ТУМАННОСТІ: 9 палітр, багатий газ ----------------
  buildNebulae(scene) {
    const rnd = mulberry(20261219);
    GALAXIES.forEach((gal, idx) => {
      const ga = (idx / GALAXIES.length) * Math.PI * 2 + 0.35;
      const cx = Math.cos(ga) * gal.GR, cz = Math.sin(ga) * gal.GR;
      const p = gal.palette;
      const group = new THREE.Group();
      group.position.set(cx, (rnd() - 0.5) * 500, cz);
      group.userData.spin = 0.004 + rnd() * 0.006;           // рух космосу: обертання зони
      group.userData.dir = rnd() > 0.5 ? 1 : -1;

      // -- широкі шари газу --
      const layers = 15;
      for (let i = 0; i < layers; i++) {
        const col = i % 3 === 0 ? p.nebA : i % 3 === 1 ? p.nebB : p.nebC;
        const dark = i % 3 === 2;
        const body = new THREE.Sprite(new THREE.SpriteMaterial({
          map: rnd() < 0.5 ? this.soft : this.glow, color: col,
          transparent: true,
          opacity: dark ? 0.34 + rnd() * 0.2 : 0.16 + rnd() * 0.16,
          blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
          depthWrite: false, fog: false,
        }));
        body.position.set((rnd() - 0.5) * 4200, (rnd() - 0.5) * 1500, (rnd() - 0.5) * 4200);
        body.scale.set(2400 + rnd() * 3200, 1500 + rnd() * 2200, 1);
        body.material.rotation = rnd() * Math.PI * 2;
        group.add(body);
      }
      // -- яскраві енергетичні потоки --
      for (let i = 0; i < 5; i++) {
        const stream = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.glow, color: i % 2 ? p.star : p.nebA,
          transparent: true, opacity: 0.3 + rnd() * 0.22,
          blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        }));
        stream.position.set((rnd() - 0.5) * 3000, (rnd() - 0.5) * 900, (rnd() - 0.5) * 3000);
        stream.scale.set(2600 + rnd() * 2400, 60 + rnd() * 90, 1);
        stream.material.rotation = (rnd() - 0.5) * 2.4;
        group.add(stream);
      }
      // -- частинки газу (космічний пилок галактики) --
      const PN = 620;
      const pp = new Float32Array(PN * 3);
      const pc = new Float32Array(PN * 3);
      const c = new THREE.Color();
      for (let i = 0; i < PN; i++) {
        pp[i * 3] = (rnd() - 0.5) * 4800;
        pp[i * 3 + 1] = (rnd() - 0.5) * 1400;
        pp[i * 3 + 2] = (rnd() - 0.5) * 4800;
        c.set(rnd() < 0.45 ? p.nebA : rnd() < 0.8 ? p.nebB : p.star);
        const dim = 0.45 + rnd() * 0.55;
        pc[i * 3] = c.r * dim; pc[i * 3 + 1] = c.g * dim; pc[i * 3 + 2] = c.b * dim;
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
      pg.setAttribute('aColor', new THREE.BufferAttribute(pc, 3));
      const pm = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uMap: { value: this.glow } },
        vertexShader: /* glsl */`
          attribute vec3 aColor;
          uniform float uTime;
          varying vec3 vC; varying float vA;
          void main(){
            vC = aColor;
            vA = 0.5 + 0.5 * sin(uTime * 0.4 + position.x * 0.004 + position.z * 0.003);
            vec3 pos = position;
            pos.y += sin(uTime * 0.12 + position.x * 0.002) * 60.0;
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = 30.0 + 26.0 * fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453);
          }`,
        fragmentShader: /* glsl */`
          uniform sampler2D uMap;
          varying vec3 vC; varying float vA;
          void main(){
            vec4 t = texture2D(uMap, gl_PointCoord);
            gl_FragColor = vec4(vC, t.a * (0.35 + 0.3 * vA));
          }`,
      });
      const gas = new THREE.Points(pg, pm);
      gas.frustumCulled = false;
      group.add(gas);

      scene.add(group);
      this.nebulae.push({ group, gas, phase: rnd() * Math.PI * 2, baseOp: [] });
      group.children.forEach((s, i) => {
        if (s.material && s.material.opacity !== undefined) this.nebulae[this.nebulae.length - 1].baseOp.push(s.material.opacity);
        else this.nebulae[this.nebulae.length - 1].baseOp.push(0);
      });
    });
  }

  // ---------------- ЯДРО НЕКСУСА ----------------
  buildNexusCore(scene) {
    const core = new THREE.Group();
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(70, 32, 24),
      new THREE.MeshBasicMaterial({ color: '#cfe0ff' })
    );
    core.add(ball);
    const g1 = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: '#7cb0ff', transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    g1.scale.setScalar(1500);
    core.add(g1);
    const g2 = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: '#ffd76e', transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    g2.scale.setScalar(2600);
    core.add(g2);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(150 + i * 70, 4, 8, 72),
        new THREE.MeshBasicMaterial({ color: i % 2 ? '#7ce0ff' : '#ffd76e', transparent: true, opacity: 0.5 })
      );
      ring.rotation.x = Math.PI / 2 + (i - 1) * 0.5;
      ring.rotation.y = i * 0.7;
      core.add(ring);
      this.anim.push({ fn: (t, dt) => { ring.rotation.z += dt * (0.2 + i * 0.12); } });
    }
    scene.add(core);
    this.anim.push({ fn: (t, dt) => { core.rotation.y += dt * 0.05; } });
  }

  // ---------------- ПЛАНЕТИ (54 + Земля) ----------------
  buildSuns(scene) {
    // кольорове сонце в центрі кожної галактики
    const rnd = mulberry(20261210);
    GALAXIES.forEach((gal, idx) => {
      const ga = (idx / GALAXIES.length) * Math.PI * 2 + 0.35;
      const cx = Math.cos(ga) * gal.GR, cz = Math.sin(ga) * gal.GR;
      const group = new THREE.Group();
      group.position.set(cx, 0, cz);
      const star = new THREE.Mesh(
        new THREE.SphereGeometry(gal.sunR, 40, 28),
        new THREE.MeshBasicMaterial({ color: gal.palette.sun })
      );
      group.add(star);
      const g1 = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: gal.palette.sun, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      g1.scale.setScalar(gal.sunR * 8);
      group.add(g1);
      const g2 = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: gal.palette.nebA, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      g2.scale.setScalar(gal.sunR * 13);
      group.add(g2);
      this.anim.push({ fn: (t, dt) => { star.rotation.y += dt * 0.02; } });
      // світло галактики
      const light = new THREE.PointLight(new THREE.Color(gal.palette.sun), 1.35, 0, 0);
      group.add(light);
      scene.add(group);
    });
  }

  buildPlanets(scene) {
    const rnd = mulberry(20261220);
    for (const p of PLANETS) {
      const pos = p.pos;
      const group = new THREE.Group();
      group.position.set(pos.x, pos.y, pos.z);

      const tex = planetTexture(p.type === 'trade' ? 'terran' : p.type, p.seed);
      const emissiveBoost = ['volcanic', 'anomaly', 'artificial', 'crystal'].includes(p.type) ? 0.5 : (p.emissive ?? 0.15);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: new THREE.Color(p.tint),
        emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: emissiveBoost,
        roughness: 0.85, metalness: 0.02,
      });
      if (p.tex) upgradeToRealTexture(mat, p.tex);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.r, 48, 32), mat);
      group.add(mesh);
      this.planetMeshes.set(p.id, mesh);
      this.anim.push({ fn: (t, dt) => { mesh.rotation.y += dt * 0.03; } });

      // ореол атмосфери — у палітрі галактики
      const pal = GALAXIES.find(g => g.id === p.galaxy)?.palette;
      const haloColor = p.galaxy ? (pal ? pal.nebA : p.tint) : '#7ce0ff';
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: haloColor, transparent: true, opacity: p.hidden ? 0.1 : 0.2,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      halo.scale.setScalar(p.r * 3.0);
      group.add(halo);

      // кільця газових гігантів
      if (p.rings) {
        const ringTex = canvasTexture(512, 512, (ctx, w, h) => {
          const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w / 2);
          g.addColorStop(0, 'rgba(255,233,179,0)');
          g.addColorStop(0.34, 'rgba(255,233,179,0.9)');
          g.addColorStop(0.5, 'rgba(200,160,90,0.35)');
          g.addColorStop(0.62, 'rgba(255,225,150,0.85)');
          g.addColorStop(0.82, 'rgba(170,130,70,0.5)');
          g.addColorStop(1, 'rgba(255,233,179,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        });
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(p.r * 1.35, p.r * 2.3, 96),
          new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, opacity: 0.9, depthWrite: false })
        );
        ring.rotation.x = Math.PI / 2 - 0.32;
        group.add(ring);
      }

      // супутники
      if (p.moons) {
        for (let m = 0; m < p.moons; m++) {
          const pivot = new THREE.Group();
          pivot.rotation.set((m % 2 ? 1 : -1) * 0.2, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.2);
          const moonMesh = new THREE.Mesh(
            new THREE.SphereGeometry(p.r * 0.16, 24, 16),
            new THREE.MeshStandardMaterial({ map: planetTexture('rocky', p.seed + 99), roughness: 0.95, emissive: 0x223344, emissiveIntensity: 0.4 })
          );
          moonMesh.position.x = p.r * 1.7;
          pivot.add(moonMesh);
          group.add(pivot);
          this.anim.push({ fn: (t, dt) => { pivot.rotation.y += dt * 0.06; } });
        }
      }

      // кільцева станція на головних світах + світи з маяками
      if (p.main || p.beacon) {
        group.add(this.buildRingStation(p, rnd));
      } else {
        // станційний маяк над планетою
        const beacon = new THREE.Group();
        const beaconRing = new THREE.Mesh(
          new THREE.TorusGeometry(p.r * 0.22, p.r * 0.02, 8, 40),
          new THREE.MeshBasicMaterial({ color: 0x3fd6ee, transparent: true, opacity: 0.8 })
        );
        beacon.add(beaconRing);
        const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.glow, color: '#3fd6ee', transparent: true, opacity: 0.5,
          blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        }));
        beaconGlow.scale.setScalar(p.r * 0.9);
        beacon.add(beaconGlow);
        beacon.position.set(0, p.r * 1.7, 0);
        group.add(beacon);
        this.anim.push({ fn: (t, dt) => { beaconRing.rotation.z += dt * 0.6; } });
      }

      scene.add(group);
    }
  }

  // кільцева станція «як у галереї фракцій»
  buildRingStation(p, rnd) {
    const st = new THREE.Group();
    const R = p.r * 0.95;
    const hullMat = new THREE.MeshStandardMaterial({ color: '#a9b8cf', roughness: 0.5, metalness: 0.45, emissive: 0x2a3850, emissiveIntensity: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#39445e', roughness: 0.55, metalness: 0.4, emissive: 0x131c30, emissiveIntensity: 0.6 });
    const glowMat = new THREE.MeshBasicMaterial({ color: '#7ce0ff' });
    const facCol = new THREE.Color((FACTIONS[p.faction] || {}).color || '#7ce0ff');

    // головне кільце
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, R * 0.13, 14, 60), hullMat);
    ring.rotation.x = Math.PI / 2 - 0.18;
    st.add(ring);
    // внутрішнє світіння кільця
    const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(R * 1.005, R * 0.05, 10, 60), glowMat);
    ringGlow.rotation.x = Math.PI / 2 - 0.18;
    st.add(ringGlow);
    // центральне ядро + шпиль
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.22, R * 0.3, R * 0.5, 12), hullMat);
    hub.position.y = R * 0.28;
    st.add(hub);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R * 0.24, 16, 12), darkMat);
    dome.position.y = R * 0.62;
    st.add(dome);
    const domeGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: facCol, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    domeGlow.scale.setScalar(R * 1.1);
    domeGlow.position.y = R * 0.66;
    st.add(domeGlow);
    // спиці
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(R * 1.9, R * 0.07, R * 0.1), hullMat);
      spoke.rotation.y = i * Math.PI / 4;
      spoke.rotation.x = Math.PI / 2 - 0.18;
      st.add(spoke);
    }
    // стикові вежі на кільці
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(R * 0.12, R * 0.3, R * 0.12), darkMat);
      tower.position.set(Math.cos(a) * R, Math.sin(a) * R * 0.19, Math.sin(a) * R);
      st.add(tower);
    }
    st.position.y = p.r * 2.0;
    this.anim.push({ fn: (t, dt) => { st.rotation.y += dt * 0.08; } });
    return st;
  }

  // ---------------- АСТЕРОЇДИ: деформовані сфери, не куби ----------------
  buildAsteroids(scene) {
    const rnd = mulberry(20261221);
    // 4 варіанти геометрії з шумовою деформацією
    const variants = [];
    for (let v = 0; v < 4; v++) {
      const geo = new THREE.IcosahedronGeometry(1, 2);
      const posAttr = geo.attributes.position;
      const noise = mulberry(9137 + v * 131);
      const off = Array.from({ length: 12 }, () => noise() * 2 - 1);
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
        const k = 1 + 0.24 * Math.sin(x * 3.1 + off[0]) * Math.cos(y * 2.7 + off[1]) * Math.sin(z * 3.7 + off[2])
                    + 0.1 * Math.sin(x * 9.3 + off[3] + y * 8.1);
        posAttr.setXYZ(i, x * k, y * k * (0.86 + noise() * 0.1), z * k);
      }
      geo.computeVertexNormals();
      variants.push(geo);
    }
    for (const belt of ASTEROID_BELTS) {
      const gal = GALAXIES.find(g => g.id === belt.galaxy);
      const ga = (GALAXIES.indexOf(gal) / GALAXIES.length) * Math.PI * 2 + 0.35;
      const gcx = Math.cos(ga) * gal.GR, gcz = Math.sin(ga) * gal.GR;
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setHSL(0.08 + rnd() * 0.05, 0.24, 0.34 + rnd() * 0.1),
        roughness: 0.92, metalness: 0.08, emissive: 0x18120c, emissiveIntensity: 0.6,
      });
      for (let i = 0; i < belt.count; i++) {
        const a = belt.angleA + rnd() * (belt.angleB - belt.angleA);
        const orbit = belt.orbit + (rnd() - 0.5) * 300;
        const scale = 4 + rnd() * 11;
        const mesh = new THREE.Mesh(variants[i % variants.length], mat);
        mesh.position.set(
          gcx + Math.cos(a) * orbit,
          (rnd() - 0.5) * belt.ySpread,
          gcz + Math.sin(a) * orbit
        );
        mesh.scale.set(scale, scale * (0.7 + rnd() * 0.5), scale);
        mesh.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        scene.add(mesh);
        this.asteroids.push({
          mesh, alive: true, respawnAt: 0,
          home: mesh.position.clone(), spin: 0.2 + rnd() * 0.5,
        });
      }
    }
  }

  // ---------------- ПИЛ: рух космосу ----------------
  buildDust(scene) {
    const N = WORLD.dust;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 1200;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 1200;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 1200;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      color: 0xaec4ff, size: 2.2, sizeAttenuation: true, map: this.glow,
      transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.dust = new THREE.Points(g, m);
    this.dust.frustumCulled = false;
    scene.add(this.dust);
    this.dustBox = 600;
  }

  // ---------------- КОРАБЕЛЬ LEGEND-01 (новий силует) ----------------
  buildShip(scene) {
    const ship = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: '#e9eef6', roughness: 0.5, metalness: 0.18, emissive: 0x36405e, emissiveIntensity: 0.5 });
    const red = new THREE.MeshStandardMaterial({ color: '#d8453c', roughness: 0.5, metalness: 0.15, emissive: 0x4a1410, emissiveIntensity: 0.55 });
    const dark = new THREE.MeshStandardMaterial({ color: '#3a465e', roughness: 0.55, metalness: 0.35, emissive: 0x101a2c, emissiveIntensity: 0.6 });
    const glass = new THREE.MeshStandardMaterial({
      color: '#7ce0ff', roughness: 0.12, metalness: 0.2,
      emissive: 0x2a8ab8, emissiveIntensity: 0.9,
    });

    // фюзеляж — обтічний
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 8.4, 14), white);
    body.rotation.x = Math.PI / 2;
    ship.add(body);
    // ніс
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 4.2, 14), white);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -6.3;
    ship.add(nose);
    // червона смуга по носу
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.87, 0.98, 2.2, 14), red);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.z = -3.9;
    ship.add(stripe);
    // кабіна
    const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), glass);
    cabin.scale.set(1, 0.72, 1.7);
    cabin.position.set(0, 0.85, -1.7);
    ship.add(cabin);
    // крила — стріловидні
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.2, 2.5), white);
      wing.position.set(s * 3.2, -0.15, 1.9);
      wing.rotation.y = s * 0.34;      // стрілоподібний вихил
      wing.rotation.z = s * -0.12;
      ship.add(wing);
      // червона кромка крила
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 2.5), red);
      edge.position.set(s * 5.15, -0.15, 3.1);
      edge.rotation.y = s * 0.34;
      edge.rotation.z = s * -0.12;
      ship.add(edge);
      // кінцеві пілони
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.3, 1.6), dark);
      fin.position.set(s * 5.0, 0.5, 3.3);
      fin.rotation.y = s * 0.34;
      ship.add(fin);
    }
    // верхній киль
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.7, 2.2), white);
    tail.position.set(0, 1.35, 3.4);
    ship.add(tail);
    const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 2.2), red);
    tailTip.position.set(0, 2.2, 3.4);
    ship.add(tailTip);
    // двигуни — два
    for (const s of [-1, 1]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.7, 12), dark);
      eng.rotation.x = Math.PI / 2;
      eng.position.set(s * 1.35, -0.1, 4.7);
      ship.add(eng);
    }
    const engineGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: '#5fe6ff', transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    engineGlow.position.set(0, 0, 6.1);
    engineGlow.scale.setScalar(3.6);
    ship.add(engineGlow);
    this.engineGlow = engineGlow;

    // ---- шлейф двигуна ----
    this.trail = [];
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: '#4fd0ff', transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      s.visible = false;
      scene.add(s);
      this.trail.push({ s, life: 0 });
    }

    ship.scale.setScalar(1.3);
    scene.add(ship);
    this.ship = ship;
  }

  bindInput() {
    window.addEventListener('keydown', (e) => { this.keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('mousemove', (e) => {
      this.mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNdc.y = (e.clientY / window.innerHeight) * 2 - 1;
    });
  }

  // ---------------- розміщення корабля ----------------
  placeNearPlanet(planetId, distFactor = 2.6) {
    const p = planetById(planetId);
    const pos = planetPos(planetId);
    if (!p || !pos) return;
    const target = new V3(pos.x, pos.y + p.r * 0.6, pos.z);
    const dir = new V3(Math.cos(p.angle + 0.7), 0.18, Math.sin(p.angle + 0.7)).normalize();
    this.shipPos.copy(target).addScaledVector(dir, p.r * distFactor);
    this.shipVel.set(0, 0, 0);
    const look = new V3(target.x - this.shipPos.x, target.y - this.shipPos.y, target.z - this.shipPos.z).normalize();
    this.yaw = Math.atan2(-look.x, -look.z);
    this.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(look.y, -1, 1)) * 0.6, -1.2, 1.2);
    if (this.ship) this.ship.position.copy(this.shipPos);
  }

  spawnDefault() {
    this.placeNearPlanet('vesper_nova', 3.8);
    this.shipVel.set(0, 0, 0);
    this.yaw += 0.12;
    this.pitch = 0.05;
  }

  // ---------------- автопілот ----------------
  startJump(planetId) {
    const p = planetById(planetId);
    if (!p || this.jump) return false;
    if (p.hidden && !G.quests.earthUnlocked) {
      toast('КООРДИНАТИ ЗЕМЛІ ПРИХОВАНИЙ — завершіть шлях Зоряних Ключів', 3600, 'warn');
      return false;
    }
    const cost = fuelCost(G.loc.planet, planetId);
    if (G.ship.fuel < cost) {
      toast(`НЕДОСТАТНЬО ПАЛИВА: ${cost}`, 3000, 'warn');
      return false;
    }
    G.ship.fuel -= cost;
    const pos = planetPos(planetId);
    const target = new V3(pos.x, pos.y + p.r * 0.6, pos.z);
    const from = this.shipPos.clone();
    const side = new V3().subVectors(this.shipPos, target);
    if (side.lengthSq() < 1) side.set(0, 0, 1);
    side.normalize();
    const to = target.clone().addScaledVector(side, p.r * 2.6);
    const dist = from.distanceTo(to);
    const dur = THREE.MathUtils.clamp(dist / 900, 4, 18);
    this.jump = { from, to, t: 0, dur, planetId, target };
    G.stats.jumps++;
    const warp = document.getElementById('warp');
    warp.classList.add('show');
    setTimeout(() => warp.classList.remove('show'), 900);
    toast(`АВТОПІЛОТ: КУРС НА ${p.name} — ГРАЙТЕ МУЗИКУ І ВІДПОЧИВАЙТЕ`, 4200);
    save();
    return true;
  }

  emergencyJump() {
    if (G.player.credits < 250) { toast('АВАРІЙНИЙ СТРИБОК КОШТУЄ 250 МОНЕТ', 3000, 'warn'); return; }
    G.player.credits -= 250;
    let best = null, bd = Infinity;
    for (const p of PLANETS) {
      if (p.hidden && !G.quests.earthUnlocked) continue;
      const pos = planetPos(p.id);
      const dd = Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z);
      if (dd < bd) { bd = dd; best = p.id; }
    }
    if (best) {
      this.jump = null;
      G.ship.fuel = Math.max(G.ship.fuel, fuelCost(G.loc.planet, best) * 0.5);
      G.loc.planet = best;
      if (!G.loc.visited.includes(best)) G.loc.visited.push(best);
      this.placeNearPlanet(best, 3.0);
      toast('АВАРІЙНИЙ СТРИБОК ВИКОНАНО — ПАЛИВО ЗНЕЗАПАВЛЕНЕ НАПОЛІВНИЦЮ', 4200, 'good');
      save();
    }
  }

  // ---------------- взаємодія ----------------
  tryInteract() {
    if (this.jump || G.loc.mode !== 'space') return;
    let nearP = null, nd = Infinity;
    for (const p of PLANETS) {
      const pos = planetPos(p.id);
      const d = Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z) - p.r;
      if (d < nd) { nd = d; nearP = p; }
    }
    if (nearP && nd < nearP.r * 1.6) {
      if (nearP.hidden && !G.quests.earthUnlocked) {
        toast('Сигнал Землі заглох — координати ще приховані', 3200, 'warn');
        return;
      }
      Bus.emit('land', nearP.id);
      return;
    }
    let rock = null, rd = Infinity;
    for (const a of this.asteroids) {
      if (!a.alive) continue;
      const d = this.shipPos.distanceTo(a.mesh.position);
      if (d < rd) { rd = d; rock = a; }
    }
    if (rock && rd < 85 && this.miningCd <= 0) {
      this.miningCd = 1.4;
      const n = 2 + Math.floor(Math.random() * 4);
      addInv('crystal', n);
      G.stats.mined += n;
      addXp(5);
      rock.alive = false;
      rock.respawnAt = performance.now() + 70000;
      rock.mesh.visible = false;
      toast(`ВИДОБУТО КРИСТАЛІВ: +${n}`, 2200, 'good');
      save();
    }
  }

  // ---------------- оновлення ----------------
  update(dt, elapsed) {
    if (!this.built) return;
    const mode = G.loc.mode;
    const active = mode === 'space';

    // анімації світу крутяться завжди (фон меню живий)
    for (const a of this.anim) a.fn(elapsed, dt);
    this.stars.material.uniforms.uTime.value = elapsed;

    // рух космосу: обертання зон, дихання газу
    for (let n = 0; n < this.nebulae.length; n++) {
      const nb = this.nebulae[n];
      nb.group.rotation.y += dt * nb.group.userData.spin * nb.group.userData.dir;
      nb.gas.material.uniforms.uTime.value = elapsed;
      nb.group.children.forEach((s, i) => {
        if (s.material && s.material.opacity !== undefined && nb.baseOp[i] > 0.01) {
          s.material.opacity = Math.max(0.05, nb.baseOp[i] + Math.sin(elapsed * 0.16 + nb.phase + i * 0.7) * 0.05);
          if (s.material.rotation !== undefined && i % 4 === 0) s.material.rotation += dt * 0.02 * (i % 2 ? 1 : -1);
        }
      });
    }

    // астероїди
    for (const a of this.asteroids) {
      if (!a.alive) {
        if (performance.now() > a.respawnAt) { a.alive = true; a.mesh.visible = true; a.mesh.position.copy(a.home); }
        continue;
      }
      a.mesh.rotation.y += dt * a.spin * 0.3;
      a.mesh.rotation.x += dt * a.spin * 0.14;
    }

    if (active) {
      if (this.jump) this.updateJump(dt);
      else this.updateFlight(dt);
      this.updateCamera(dt);
      this.updatePrompts();
      this.updateDust(dt);
      this.updateTrail(dt);
    }

    if (this.ship) {
      this.ship.position.copy(this.shipPos);
      this.ship.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.engineGlow.material.opacity = active
        ? (this.thrusting ? 0.95 : 0.45) + Math.sin(elapsed * 22) * 0.06
        : 0.4;
    }

    this.renderer.render(this.scene, this.camera);
  }

  updateDust(dt) {
    // пил обтікає корабель — відчуття швидкості
    const speed = this.shipVel.length();
    const m = this.dust.material;
    m.opacity = Math.min(0.85, 0.18 + speed / 90);
    m.size = 1.3 + Math.min(1.4, speed / 40);
    const d = this.shipVel;
    const pos = this.dust.geometry.attributes.position;
    const arr = pos.array;
    const B = this.dustBox;
    const dx = -d.x * dt * 1.6, dy = -d.y * dt * 1.6, dz = -d.z * dt * 1.6;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += dx; arr[i + 1] += dy; arr[i + 2] += dz;
      // загортання в куб навколо корабля
      if (arr[i] < -B) arr[i] += B * 2; else if (arr[i] > B) arr[i] -= B * 2;
      if (arr[i + 1] < -B) arr[i + 1] += B * 2; else if (arr[i + 1] > B) arr[i + 1] -= B * 2;
      if (arr[i + 2] < -B) arr[i + 2] += B * 2; else if (arr[i + 2] > B) arr[i + 2] -= B * 2;
    }
    pos.needsUpdate = true;
    this.dust.position.copy(this.shipPos);
  }

  updateTrail(dt) {
    // шлейф двигуна
    this.trailCd -= dt;
    if (this.thrusting && this.trailCd <= 0) {
      this.trailCd = 0.03;
      const slot = this.trail.find(t => t.life <= 0);
      if (slot) {
        slot.life = 0.5;
        const back = new V3(
          -Math.sin(this.yaw) * Math.cos(this.pitch),
          Math.sin(this.pitch),
          -Math.cos(this.yaw) * Math.cos(this.pitch)
        ).multiplyScalar(-5.5);
        slot.s.position.copy(this.shipPos).add(back);
        slot.s.visible = true;
        slot.s.scale.setScalar(2.2);
        slot.s.material.opacity = 0.7;
      }
    }
    for (const t of this.trail) {
      if (t.life > 0) {
        t.life -= dt;
        t.s.scale.setScalar(2.2 + (0.5 - t.life) * 9);
        t.s.material.opacity = Math.max(0, t.life * 1.4);
        if (t.life <= 0) t.s.visible = false;
      }
    }
  }

  updateFlight(dt) {
    const eng = G.ship.engine;
    const accel = 66 * (1 + eng * 0.2);
    const maxSpeed = 40 + eng * 10;

    let steerX = 0, steerY = 0;
    const allowInput = !this.frozen && !panelOpen() && !dialogOpen();
    if (allowInput) {
      const dz = (v) => (Math.abs(v) < 0.09 ? 0 : v - Math.sign(v) * 0.09);
      steerX += dz(this.mouseNdc.x) * 2.6;
      steerY += dz(this.mouseNdc.y) * 2.2;
      steerX += TouchState.move.x;
      steerY += TouchState.move.y;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) steerX -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) steerX += 1;
      if (this.keys['ArrowUp']) steerY -= 0.7;
      if (this.keys['ArrowDown']) steerY += 0.7;
    }
    steerX = THREE.MathUtils.clamp(steerX, -1.4, 1.4);
    steerY = THREE.MathUtils.clamp(steerY, -1.2, 1.2);
    this.yaw -= steerX * dt * 1.5;
    this.pitch = THREE.MathUtils.clamp(this.pitch + steerY * dt * 1.05, -1.25, 1.25);

    const wantThrust = allowInput && (this.keys['KeyW'] || TouchState.thrust);
    const wantBrake = allowInput && this.keys['KeyS'];
    const wantBoost = allowInput && (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || TouchState.boost) && G.ship.fuel > 0;
    this.thrusting = !!wantThrust;

    const fwd = new V3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );

    if (wantThrust) {
      const k = G.ship.fuel <= 0 ? 0.45 : 1;
      this.shipVel.addScaledVector(fwd, accel * (wantBoost ? 2.4 : 1) * k * dt);
      if (wantBoost) G.ship.fuel = Math.max(0, G.ship.fuel - 3.4 * dt);
      else G.ship.fuel = Math.max(0, G.ship.fuel - 0.5 * dt);
    } else if (wantBrake) {
      this.shipVel.multiplyScalar(Math.max(0, 1 - dt * 2.2));
    } else {
      this.shipVel.multiplyScalar(Math.max(0, 1 - dt * 0.35));
    }

    const vmax = maxSpeed * (wantBoost ? 3.2 : 1.7);
    if (this.shipVel.length() > vmax) this.shipVel.setLength(vmax);

    this.shipPos.addScaledVector(this.shipVel, dt);

    if (G.ship.fuel < shipFuelMax() * 0.18 && !this.fuelWarned) {
      this.fuelWarned = true;
      toast('ПАЛИВО НА МЕЖІ — купуйте паливні блоки на станції', 4200, 'warn');
    }
    if (G.ship.fuel > shipFuelMax() * 0.25) this.fuelWarned = false;

    // колізії з планетами
    this.collisionCd -= dt;
    for (const p of PLANETS) {
      const pos = planetPos(p.id);
      const d = Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z);
      const min = p.r * 1.02 + 8;
      if (d < min) {
        const n = new V3(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z).normalize();
        this.shipPos.set(pos.x + n.x * min, pos.y + n.y * min, pos.z + n.z * min);
        this.shipVel.multiplyScalar(-0.25);
        if (this.collisionCd <= 0) {
          this.collisionCd = 2;
          G.ship.hp = Math.max(1, G.ship.hp - 4);
          toast('СТОКНЕННЯ З ПОВЕРХНЕЮ — корпус пошкоджено', 2600, 'bad');
        }
      }
    }

    // межі всесвіту
    this.boundsCd -= dt;
    const R = this.shipPos.length();
    if (R > WORLD.bounds) {
      this.shipPos.setLength(WORLD.bounds);
      this.shipVel.multiplyScalar(-0.4);
      if (this.boundsCd <= 0) {
        this.boundsCd = 8;
        toast('МЕЖА ВСЕСВІТУ ЛЕГЕНДИ — поверніть до дев’яти галактик', 3200, 'warn');
      }
    }

    if (TouchState.interact) {
      TouchState.interact = false;
      this.tryInteract();
    }

    hudSpeed(this.shipVel.length());
  }

  updateJump(dt) {
    const j = this.jump;
    j.t += dt;
    const k = THREE.MathUtils.clamp(j.t / j.dur, 0, 1);
    const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const prev = this.shipPos.clone();
    this.shipPos.lerpVectors(j.from, j.to, ease);
    const d = new V3().subVectors(this.shipPos, prev).normalize();
    if (d.lengthSq() > 0.0001) {
      const targetYaw = Math.atan2(-d.x, -d.z);
      const targetPitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
      this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 3);
      this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 3);
    }
    this.shipVel.copy(d).multiplyScalar(260);
    hudSpeed(260 + Math.sin(j.t * 9) * 60);
    prompt(`<span class="pk">АВТОПІЛОТ</span> ${planetById(j.planetId).name} · ${Math.max(0, Math.ceil(j.dur - j.t))} с · КЕРУВАННЯ ВИМКНЕНО`);
    if (k >= 1) {
      const id = j.planetId;
      this.jump = null;
      this.shipVel.multiplyScalar(0.1);
      prompt(null);
      if (!G.loc.visited.includes(id)) G.loc.visited.push(id);
      G.loc.planet = id;
      addXp(12);
      toast(`ПРИБУТТЯ: ${planetById(id).name} — ${planetById(id).station}`, 4200, 'good');
      save();
      Bus.emit('state-changed');
    }
  }

  updateCamera(dt) {
    const fwd = new V3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    const back = this.jump ? 30 : 26;
    const desired = new V3().copy(this.shipPos)
      .addScaledVector(fwd, -back)
      .add(new V3(0, 7.5, 0));
    const k = 1 - Math.exp(-dt * 4.2);
    this.camera.position.lerp(desired, k);
    const lookAt = new V3().copy(this.shipPos).addScaledVector(fwd, 26);
    const cur = this.camera.position;
    const m = new THREE.Matrix4().lookAt(cur, lookAt, new V3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    this.camera.quaternion.slerp(q, 1 - Math.exp(-dt * 5));
  }

  updatePrompts() {
    if (this.jump) return;
    let nearP = null, nd = Infinity;
    for (const p of PLANETS) {
      const pos = planetPos(p.id);
      const d = Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z) - p.r;
      if (d < nd) { nd = d; nearP = p; }
    }
    if (nearP && nd < nearP.r * 1.6) {
      prompt(`<span class="pk">E</span> ПОСАДКА НА ${nearP.name} · ${nearP.station}`);
      return;
    }
    let rock = null, rd = Infinity;
    for (const a of this.asteroids) {
      if (!a.alive) continue;
      const d = this.shipPos.distanceTo(a.mesh.position);
      if (d < rd) { rd = d; rock = a; }
    }
    if (rock && rd < 85) {
      prompt(`<span class="pk">E</span> ВИДОБУТИ КРИСТАЛИ З АСТЕРОЇДА`);
      return;
    }
    prompt(null);
  }

  handleKeyE() {
    if (G.loc.mode === 'space') this.tryInteract();
  }
}
