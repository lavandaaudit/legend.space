// ============================================================
// LEGENDA SPACE — РОЗШИРЕНИЙ КОСМОС (COSMIC LEGEND)
// Орбітальні станції зі стиковкою (детальні, з процедурними
// текстурами обшивки), чорні діри, кислотні шторми, трафік
// цивільних кораблів флоту v3, піратські рейди й ПЛАВНИЙ бій.
// Космос — це подорож під музику, а не коридор між кнопками.
// Турелі станцій: Quaternius Turret Pack (CC0).
// ============================================================
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { PLANETS, GALAXIES, SPACE_ZONES, BLACK_HOLES, ACID_STORMS,
         NATION_TINT, TURRET_MODELS, FACTIONS } from './data.js';
import { G, Bus, planetById, planetPos, addXp, addInv, save, questProgress } from './systems.js';
import { prompt, toast } from './ui.js';
import { buildFleetShip } from './fleet3d.js';
import { shipGLTF } from './shipfiles.js';

const V3 = THREE.Vector3;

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

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- GLB кеш (кораблі й турелі вантажаться один раз) ----------
const GLTF_CACHE = new Map();
const LOADER = new GLTFLoader();
export function loadGLTF(path) {
  if (!GLTF_CACHE.has(path)) {
    GLTF_CACHE.set(path, new Promise((res, rej) => {
      LOADER.load(path, g => res(g), undefined, rej);
    }));
  }
  return GLTF_CACHE.get(path);
}

// національна фарба: м'яко змішуємо кольори матеріалів до тінту нації
export function tintObject(root, tintHex, k = 0.5) {
  const tint = new THREE.Color(tintHex);
  root.traverse(o => {
    if (o.isMesh && o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const newMats = mats.map(m => {
        const c = m.clone();
        if (c.color) c.color.lerp(tint, k);
        if (c.emissive) c.emissive.lerp(tint, k * 0.4);
        return c;
      });
      o.material = Array.isArray(o.material) ? newMats : newMats[0];
    }
  });
}

// ---------- процедурні міні-кораблі для трафіку (флот v3 — плавні обводи) ----------
const TRAFFIC_DESIGNS = ['Bob', 'Spitfire', 'Aurora', 'Challenger', 'Meridian', 'Pancake', 'Omen', 'Striker', 'Cutlass', 'Trident', 'Ember', 'Vulture', 'Orion3', 'Herald'];
export function buildMiniShip(tintHex, kind = 0) {
  const g = buildFleetShip(TRAFFIC_DESIGNS[kind % TRAFFIC_DESIGNS.length], { tint: tintHex });
  g.scale.setScalar(g.scale.x * 0.55);
  return g;
}

// ---------- піратський рейдер (флот v3: хижий Cutlass / Vulture) ----------
function buildRaider(fallbackGlow) {
  const g = buildFleetShip(Math.random() < 0.5 ? 'Cutlass' : 'Vulture', { tint: '#7e3a34' });
  g.scale.setScalar(g.scale.x * 2.3);
  const eng = new THREE.Sprite(new THREE.SpriteMaterial({
    map: fallbackGlow, color: '#ff7a5a', transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  eng.position.z = 4.4; eng.scale.setScalar(2.6); g.add(eng);
  return g;
}

// ============================================================
export class SpaceExtras {
  constructor(world) {
    this.w = world;                    // посилання на SpaceWorld
    this.glow = null;
    this.stations = [];                // {group, pos, name, faction, planetId, ring}
    this.blackHoles = [];              // {group, pos, r, pull, dmg, disk, name}
    this.storms = [];                  // {group, pos, r, dmg, name, planetId}
    this.traffic = [];                 // цивільні кораблі
    this.enemies = [];                 // пірати в бою
    this.lasers = [];
    this.explosions = [];
    this.fireCd = 0;
    this.roamCd = 12;
    this.hailCd = 0;
    this.docked = null;
    this.dmgCd = 0;
    this.built = false;
  }

  build(parent) {
    this.glow = this.w.glow || glowTexture();
    this.buildStations(parent);
    this.buildBlackHoles(parent);
    this.buildStorms(parent);
    this.spawnTraffic(parent);
    this.buildMatrixRain(parent);
    this.built = true;
  }

  // ---------------- v21: ДОЩ МАТРИЦІ (зона LOGIC — галактика Логіка) ----------------
  // потоки зелених символів падають крізь зону — «планети окутані формулами»
  buildMatrixRain(parent) {
    const z = SPACE_ZONES.find(s => s.id === 'logic');
    if (!z) return;
    // текстура потоку: вертикальна смуга з «символами», що гасне донизу
    const c = document.createElement('canvas'); c.width = 32; c.height = 128;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(57,255,110,0)');
    g.addColorStop(0.55, 'rgba(57,255,110,0.5)');
    g.addColorStop(0.9, 'rgba(220,255,230,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(12, 0, 8, 128);
    x.fillStyle = 'rgba(220,255,230,0.85)';
    x.font = 'bold 14px monospace';
    const glyphs = '01ΛΣΩ∑√∞≈≠∑∫◦◆01';
    for (let i = 0; i < 7; i++) x.fillText(glyphs[Math.floor(Math.random() * glyphs.length)], 8, 18 + i * 17);
    const tex = new THREE.CanvasTexture(c);
    const N = 460;
    const pos = new Float32Array(N * 3);
    this.mrSpeed = new Float32Array(N);
    this.mrBase = new THREE.Vector3(z.center[0], z.center[1], z.center[2]);
    const R = 1500;
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = 220 + Math.random() * (R - 220);
      pos[i * 3] = this.mrBase.x + Math.cos(a) * rr;
      pos[i * 3 + 1] = this.mrBase.y + (Math.random() - 0.5) * 1150;
      pos[i * 3 + 2] = this.mrBase.z + Math.sin(a) * rr;
      this.mrSpeed[i] = 60 + Math.random() * 150;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: tex, size: 26, transparent: true, opacity: 0.75,
      depthWrite: false, blending: THREE.AdditiveBlending, color: 0x9fffc0, sizeAttenuation: true,
    });
    this.matrixRain = new THREE.Points(geo, mat);
    this.matrixRain.frustumCulled = false;
    parent.add(this.matrixRain);
  }

  updateMatrixRain(dt) {
    const pos = this.matrixRain.geometry.attributes.position.array;
    const N = this.mrSpeed.length;
    for (let i = 0; i < N; i++) {
      pos[i * 3 + 1] -= this.mrSpeed[i] * dt;
      if (pos[i * 3 + 1] < this.mrBase.y - 600) {
        pos[i * 3 + 1] = this.mrBase.y + 600;
        const a = Math.random() * Math.PI * 2;
        const rr = 220 + Math.random() * 1280;
        pos[i * 3] = this.mrBase.x + Math.cos(a) * rr;
        pos[i * 3 + 2] = this.mrBase.z + Math.sin(a) * rr;
      }
    }
    this.matrixRain.geometry.attributes.position.needsUpdate = true;
  }

  // ---------------- ОРБІТАЛЬНІ СТАНЦІЇ (v3: реалістична обшивка) ----------------
  // процедурні текстури обшивки: панелі, шви, заклепки, бруд, світні вікна
  stationTexCache = null;
  stationTextures(accentColor) {
    if (!this.stationTexCache) {
      // --- обшивка корпусу ---
      const c = document.createElement('canvas'); c.width = c.height = 1024;
      const x = c.getContext('2d');
      x.fillStyle = '#8e9ab0'; x.fillRect(0, 0, 1024, 1024);
      // панельна сітка з варіаціями відтінку
      const rows = 8, cols = 8;
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const w = 1024 / cols, h = 1024 / rows;
        const shade = 0.82 + Math.random() * 0.26;
        const base = Math.floor(142 * shade);
        x.fillStyle = `rgb(${base},${base + 8},${base + 22})`;
        x.fillRect(j * w + 3, i * h + 3, w - 6, h - 6);
        // внутрішні панелі меншого рівня
        for (let k = 0; k < 3; k++) {
          const pw = w * (0.2 + Math.random() * 0.4), ph = h * (0.2 + Math.random() * 0.4);
          const px = j * w + 8 + Math.random() * (w - pw - 16);
          const py = i * h + 8 + Math.random() * (h - ph - 16);
          x.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.07})`;
          x.fillRect(px, py, pw, ph);
          x.strokeStyle = 'rgba(30,40,55,0.5)'; x.lineWidth = 1.4;
          x.strokeRect(px, py, pw, ph);
          // заклепки по кутах
          x.fillStyle = 'rgba(40,52,68,0.8)';
          for (const [rx, ry] of [[px + 5, py + 5], [px + pw - 5, py + 5], [px + 5, py + ph - 5], [px + pw - 5, py + ph - 5]]) {
            x.beginPath(); x.arc(rx, ry, 2.2, 0, Math.PI * 2); x.fill();
          }
        }
        // шви між панелями
        x.strokeStyle = 'rgba(25,32,44,0.85)'; x.lineWidth = 3;
        x.strokeRect(j * w + 3, i * h + 3, w - 6, h - 6);
      }
      // потяги бруду та вицвітання
      for (let k = 0; k < 44; k++) {
        const gx = Math.random() * 1024, gy = Math.random() * 1024;
        const gl = 40 + Math.random() * 160;
        const gg = x.createLinearGradient(gx, gy, gx + gl * 0.3, gy + gl);
        gg.addColorStop(0, 'rgba(40,46,58,0.28)');
        gg.addColorStop(1, 'rgba(40,46,58,0)');
        x.fillStyle = gg;
        x.save(); x.translate(gx, gy); x.rotate(0.2 + Math.random() * 0.3);
        x.fillRect(0, 0, 6 + Math.random() * 10, gl); x.restore();
      }
      // попереджувальна жовто-чорна смуга
      for (let k = 0; k < 1024; k += 42) {
        x.fillStyle = (k / 42) % 2 ? '#d8a028' : '#2a2e38';
        x.save(); x.translate(k, 508); x.rotate(0.5); x.fillRect(0, -14, 34, 26); x.restore();
      }
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      // --- карта шорсткості/рельєфу ---
      const b = document.createElement('canvas'); b.width = b.height = 512;
      const bx = b.getContext('2d');
      bx.fillStyle = '#808080'; bx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        const w = 512 / 8, h = 512 / 8;
        bx.fillStyle = `rgb(${140 + Math.floor(Math.random() * 50)},140,150)`;
        bx.fillRect(j * w + 2, i * h + 2, w - 4, h - 4);
        bx.strokeStyle = '#404040'; bx.lineWidth = 2;
        bx.strokeRect(j * w + 2, i * h + 2, w - 4, h - 4);
      }
      const bump = new THREE.CanvasTexture(b);
      bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
      // --- текстура сонячних панелей ---
      const s = document.createElement('canvas'); s.width = s.height = 256;
      const sx = s.getContext('2d');
      sx.fillStyle = '#0e2a52'; sx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        sx.fillStyle = `hsl(${210 + Math.random() * 18}, 64%, ${16 + Math.random() * 14}%)`;
        sx.fillRect(j * 32 + 2, i * 32 + 2, 28, 28);
        sx.strokeStyle = 'rgba(140,190,255,0.4)'; sx.lineWidth = 1;
        sx.strokeRect(j * 32 + 2, i * 32 + 2, 28, 28);
      }
      const solar = new THREE.CanvasTexture(s);
      solar.colorSpace = THREE.SRGBColorSpace;
      solar.wrapS = solar.wrapT = THREE.RepeatWrapping;
      this.stationTexCache = { map, bump, solar };
    }
    // світні вікна — свої для кольору фракції
    const wkey = 'win:' + accentColor;
    if (!this.stationTexCache['win_' + accentColor]) {
      const w = document.createElement('canvas'); w.width = 512; w.height = 128;
      const wx = w.getContext('2d');
      wx.fillStyle = '#04070c'; wx.fillRect(0, 0, 512, 128);
      for (let i = 0; i < 128; i++) {
        const lit = Math.random() < 0.62;
        const wx0 = (i % 32) * 16 + 3, wy0 = Math.floor(i / 32) * 32 + 8;
        wx.fillStyle = lit
          ? (Math.random() < 0.5 ? accentColor : '#e8f2ff')
          : 'rgba(60,72,92,0.4)';
        wx.fillRect(wx0, wy0, 10, 14);
        if (lit) { wx.fillStyle = 'rgba(255,255,255,0.5)'; wx.fillRect(wx0 + 2, wy0 + 2, 4, 4); }
      }
      const tex = new THREE.CanvasTexture(w);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      this.stationTexCache['win_' + accentColor] = tex;
    }
    return this.stationTexCache;
  }

  buildStationMesh(faction) {
    const g = new THREE.Group();
    const accentC = FACTIONS[faction] ? FACTIONS[faction].color : '#7ce0ff';
    const { map, bump, solar } = this.stationTextures(accentC);

    const hullMat = new THREE.MeshStandardMaterial({
      map, bumpMap: bump, bumpScale: 0.6,
      color: '#c9d2e2', roughness: 0.52, metalness: 0.62,
      emissive: 0x1a2438, emissiveIntensity: 0.85,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      map, color: '#6e788c', roughness: 0.58, metalness: 0.7, bumpMap: bump, bumpScale: 0.5,
    });
    const accent = new THREE.MeshStandardMaterial({
      color: accentC, emissive: new THREE.Color(accentC), emissiveIntensity: 1.4, roughness: 0.3,
    });
    const winMat = new THREE.MeshStandardMaterial({
      color: '#0a0e16', emissive: 0xffffff, emissiveMap: this.stationTextures(accentC)['win_' + accentC],
      emissiveIntensity: 1.15, roughness: 0.4, metalness: 0.3,
    });
    const solarMat = new THREE.MeshStandardMaterial({
      map: solar, color: '#aec2e0', roughness: 0.28, metalness: 0.4, side: THREE.DoubleSide,
      emissive: 0x0a1e3e, emissiveIntensity: 0.5,
    });

    // ---- головне кільце (гладке, з обшивкою) ----
    const ring = new THREE.Mesh(new THREE.TorusGeometry(58, 7.2, 26, 96), hullMat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    // світна смуга вікон по зовнішньому кільцю
    const winRing = new THREE.Mesh(new THREE.CylinderGeometry(63.5, 63.5, 5.4, 96, 1, true), winMat);
    winRing.rotation.x = Math.PI / 2;
    g.add(winRing);
    // ---- внутрішнє житлове кільце (обертається) ----
    const hab = new THREE.Group();
    const habTorus = new THREE.Mesh(new THREE.TorusGeometry(38, 4.6, 18, 72), hullMat);
    habTorus.rotation.x = Math.PI / 2;
    hab.add(habTorus);
    const habWin = new THREE.Mesh(new THREE.CylinderGeometry(41.5, 41.5, 3.6, 72, 1, true), winMat);
    habWin.rotation.x = Math.PI / 2;
    hab.add(habWin);
    // каюти по кільцю
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 3.2, 6, 14), hullMat);
      pod.position.set(Math.cos(a) * 38, 4.6, Math.sin(a) * 38);
      hab.add(pod);
    }
    hab.position.y = 10.5;
    g.add(hab);
    g.userData.spin = hab;

    // ---- центральний хаб ----
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(11, 13.5, 46, 48), hullMat);
    g.add(hub);
    const hubWin = new THREE.Mesh(new THREE.CylinderGeometry(13.7, 13.7, 26, 48, 1, true), winMat);
    g.add(hubWin);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(9.5, 32, 22), accent);
    dome.position.y = 23.5; g.add(dome);
    const hubBottom = new THREE.Mesh(new THREE.ConeGeometry(9, 12, 32), hullMat);
    hubBottom.rotation.x = Math.PI; hubBottom.position.y = -28; g.add(hubBottom);

    // ---- спиці-ферми (гладкі циліндри з перекладинами) ----
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, 48, 14), darkMat);
      spoke.position.set(Math.cos(a) * 26, 0, Math.sin(a) * 26);
      spoke.rotation.z = Math.PI / 2 - 0.35;
      spoke.rotation.y = -a;
      g.add(spoke);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 44, 10), darkMat);
      brace.position.set(Math.cos(a + 0.16) * 24, 2.6, Math.sin(a + 0.16) * 24);
      brace.rotation.z = Math.PI / 2 - 0.5;
      brace.rotation.y = -a - 0.16;
      g.add(brace);
    }

    // ---- стикувальні рукави з боксами й світними воротами ----
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 26, 16), darkMat);
      arm.position.set(dir.x * 71, -2, dir.z * 71);
      arm.rotation.z = Math.PI / 2; arm.rotation.y = -a;
      g.add(arm);
      const bay = new THREE.Mesh(new THREE.BoxGeometry(15, 10, 20), hullMat);
      bay.position.set(dir.x * 86, -2, dir.z * 86);
      bay.rotation.y = -a;
      g.add(bay);
      const door = new THREE.Mesh(new THREE.CircleGeometry(5.4, 24), accent);
      door.position.set(dir.x * 96.2, -2, dir.z * 96.2);
      door.rotation.y = -a + Math.PI / 2;
      g.add(door);
      const bayLight = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: accentC, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      bayLight.position.set(dir.x * 99, -2, dir.z * 99);
      bayLight.scale.setScalar(10);
      g.add(bayLight);
    }

    // ---- радіотелескоп (плавна тарілка) ----
    const dishPts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      dishPts.push(new THREE.Vector2(2 + Math.sin(t * Math.PI * 0.5) * 10.5, 4.6 * t * t));
    }
    const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 30), hullMat);
    dish.position.set(-16, 34, 6);
    dish.rotation.x = -0.9;
    g.add(dish);
    const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 12, 10), darkMat);
    dishMast.position.set(-16, 28, 6); g.add(dishMast);
    g.userData.dish = dish;

    // ---- сонячні батареї ----
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(34, 0.7, 15), solarMat);
      wing.position.set(s * 22, 30, 0);
      wing.rotation.z = s * 0.12;
      g.add(wing);
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 10, 10), darkMat);
      boom.position.set(s * 8, 28.4, 0); boom.rotation.z = Math.PI / 2;
      g.add(boom);
    }
    g.userData.solar = g.children.filter(c => c.material === solarMat);

    // ---- антени-мачти ----
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 16 + i * 5, 8), darkMat);
      mast.position.set(Math.cos(a) * 58, 12 + i * 2, Math.sin(a) * 58);
      g.add(mast);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), accent);
      tip.position.set(Math.cos(a) * 58, 20 + i * 2, Math.sin(a) * 58);
      g.add(tip);
    }

    // ---- гребінці-грівлі по кільцу (капсули — плавно) ----
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 8;
      const r = 58 + (Math.random() < 0.5 ? -7.6 : 7.6);
      const gr = new THREE.Mesh(new THREE.CapsuleGeometry(1 + Math.random() * 1.4, 3 + Math.random() * 6, 4, 10), darkMat);
      gr.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      gr.rotation.y = -a;
      g.add(gr);
    }

    // турелі на станції (Quaternius Turret Pack)
    const tpath = 'assets/models/turrets/';
    for (let i = 0; i < 2; i++) {
      loadGLTF(tpath + TURRET_MODELS[i % TURRET_MODELS.length] + '.glb').then(gltf => {
        const t = gltf.scene.clone(true);
        t.scale.setScalar(9);
        const a = (i / 2) * Math.PI * 2 + 0.7;
        t.position.set(Math.cos(a) * 58, 8, Math.sin(a) * 58);
        t.rotation.y = -a;
        g.add(t);
      }).catch(() => {});
    }
    // миготливий маяк
    const beacon = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: accentC, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    beacon.position.y = 34;
    beacon.scale.setScalar(7);
    g.add(beacon);
    this.stationBeacon = beacon;
    // вогні по кільцю — станцію видно здалеку
    g.userData.ringLights = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const lt = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: accentC, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      lt.position.set(Math.cos(a) * 58, 6, Math.sin(a) * 58);
      lt.scale.setScalar(10);
      g.add(lt);
      g.userData.ringLights.push(lt);
    }
    return g;
  }

  buildStations(parent) {
    const addStation = (planetId, name, faction, extraOffset = 0) => {
      const p = planetById(planetId);
      if (!p) return;
      const pos = planetPos(planetId);
      const mesh = this.buildStationMesh(faction);
      const dir = new V3(Math.cos(p.angle + 2.4), 0.22, Math.sin(p.angle + 2.4)).normalize();
      const stPos = new V3(pos.x, pos.y, pos.z).addScaledVector(dir, p.r * 1.9 + 150 + extraOffset);
      mesh.position.copy(stPos);
      mesh.rotation.z = 0.12;
      parent.add(mesh);
      this.stations.push({ mesh, pos: stPos, name, faction, planetId });
    };
    for (const p of PLANETS) {
      if (!p.main || p.hidden) continue;
      addStation(p.id, `ОРБІТАЛЬНА СТАНЦІЯ · ${p.station.toUpperCase()}`, p.faction);
    }
    // станція НАСА — розвідвузол агентства біля Генезису (інтриги за Землею)
    addStation('origin_genesis', 'НАСА · СТАНЦІЯ «АРТЕМІДА»', 'НАСА', 60);
  }

  // ---------------- ЧОРНІ ДІРИ ----------------
  buildBlackHoles(parent) {
    for (const bh of BLACK_HOLES) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(bh.r, 32, 24),
        new THREE.MeshBasicMaterial({ color: '#000000' })
      );
      g.add(core);
      // акреційний диск
      const diskGeo = new THREE.RingGeometry(bh.r * 1.35, bh.r * 2.7, 48);
      const pos = diskGeo.attributes.position;
      const col = [];
      const cIn = new THREE.Color('#ffd9a0'), cOut = new THREE.Color('#ff5a3c');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        const rr = Math.hypot(x, y);
        const t = THREE.MathUtils.clamp((rr - bh.r * 1.35) / (bh.r * 1.35), 0, 1);
        const c = cIn.clone().lerp(cOut, t);
        col.push(c.r, c.g, c.b);
      }
      diskGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const disk = new THREE.Mesh(diskGeo, new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
      }));
      disk.rotation.x = Math.PI / 2.25;
      g.add(disk);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: '#ffb27c', transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      halo.scale.setScalar(bh.r * 5);
      g.add(halo);
      const p = new V3().fromArray(bh.pos);
      g.position.copy(p);
      parent.add(g);
      this.blackHoles.push({ ...bh, group: g, disk, pos: p });
    }
  }

  // ---------------- КИСЛОТНІ ШТОРМИ ----------------
  buildStorms(parent) {
    for (const st of ACID_STORMS) {
      const p = planetById(st.planet);
      if (!p) continue;
      const pos = planetPos(st.planet);
      const g = new THREE.Group();
      const rnd = mulberry(st.id.length * 977);
      const mat = new THREE.SpriteMaterial({
        map: this.glow, color: '#9eff5a', transparent: true, opacity: 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      for (let i = 0; i < 46; i++) {
        const s = new THREE.Sprite(mat.clone());
        const a = rnd() * Math.PI * 2, rr = rnd() * st.r * 0.9;
        s.position.set(Math.cos(a) * rr, (rnd() - 0.5) * st.r * 0.6, Math.sin(a) * rr);
        s.scale.setScalar(st.r * (0.35 + rnd() * 0.5));
        s.userData = { ph: rnd() * 6 };
        g.add(s);
      }
      g.position.set(pos.x, pos.y, pos.z);
      parent.add(g);
      this.storms.push({ ...st, group: g, pos: new V3(pos.x, pos.y, pos.z), sprites: g.children });
    }
  }

  // ---------------- ТРАФІК (інші пілоти) ----------------
  spawnTraffic(parent) {
    const NAMES = ['КОБРА-7', 'СИРЕНА', 'ВИЙ', 'ЖУРАВЛИНКА', 'МАРІЯ-9', 'ПОЛУНИЦЯ',
                   'СТРИЖІВКА', 'ТАВСАНЬ', 'БАРВІНОК', 'ЛЕЛЕКА', 'ЧАЙКА-2', 'ГОРІХ'];
    for (let i = 0; i < 12; i++) {
      const nations = Object.keys(NATION_TINT);
      const nation = nations[i % nations.length];
      // уесь трафік — торгові човники (GLB «Shuttle Typ 15»);
      // поки GLB не готові — процедурний флот v3
      const role = 'trade';
      const mesh = buildMiniShip(NATION_TINT[nation], i % 3);
      parent.add(mesh);
      this.traffic.push({
        mesh, name: NAMES[i % NAMES.length], nation, role,
        from: null, to: null, t: 0, dur: 1, speed: 14 + Math.random() * 10,
        hailed: false,
      });
      this.newRoute(this.traffic[i]);
    }
    this._trafficParent = parent;
    // GLB-моделі: як тільки файли на місці — процедурні корпуси підмінюються
    shipGLTF.onTemplates('trade', (tpls) => this._glbTraffic(tpls, 'trade'));
  }

  // підміна корпусів трафіку на справжні моделі (маршрути не чіпаємо)
  _glbTraffic(tpls, role) {
    let i = 0;
    for (const t of this.traffic) {
      if (t.role !== role) continue;
      const nm = tpls[(i++) % tpls.length].clone(true);
      this._trafficParent.add(nm);
      this._trafficParent.remove(t.mesh);
      t.mesh = nm;
    }
    if (i) console.info('[shipGLTF] трафік', role, '— GLB-кораблів:', i);
  }

  newRoute(ship) {
    // маршрут: пара планет у межах двох сусідніх галактик від гравця
    const near = PLANETS.filter(p => !p.hidden && planetPos(p.id)).sort((a, b) => {
      const pa = planetPos(a.id), pb = planetPos(b.id);
      const da = this.w.shipPos.distanceTo(new V3(pa.x, pa.y, pa.z));
      const db = this.w.shipPos.distanceTo(new V3(pb.x, pb.y, pb.z));
      return da - db;
    }).slice(0, 14);
    if (near.length < 2) return;
    const a = near[Math.floor(Math.random() * near.length)];
    let b = near[Math.floor(Math.random() * near.length)];
    let guard = 0;
    while ((b.id === a.id) && guard++ < 8) b = near[Math.floor(Math.random() * near.length)];
    const pa = planetPos(a.id), pb = planetPos(b.id);
    ship.from = new V3(pa.x, pa.y, pa.z);
    ship.to = new V3(pb.x, pb.y, pb.z);
    const d = ship.from.distanceTo(ship.to) || 1;
    ship.dur = d / ship.speed;
    ship.t = Math.random() * ship.dur;
    ship.hailed = false;
  }

  // ---------------- ПІРАТИ ----------------
  spawnPirates(count, nearPos) {
    for (let i = 0; i < count; i++) {
      const mesh = buildRaider(this.glow);
      const a = Math.random() * Math.PI * 2;
      const rr = 320 + Math.random() * 220;
      mesh.position.copy(nearPos).add(new V3(Math.cos(a) * rr, (Math.random() - 0.5) * 140, Math.sin(a) * rr));
      this.w.worldGroup.add(mesh);
      const hpMax = 60 + (this.w.nearPlanetDanger?.() ?? 2) * 18;
      this.enemies.push({
        mesh, hp: hpMax, hpMax, speed: 15 + Math.random() * 7,
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        fireCd: 1.2 + Math.random(), flash: 0,
      });
    }
    if (count > 0) toast('ПІРАТСЬКИЙ РЕЙД — ВОГОНЬ [ПРОБІЛ / F]', 3600, 'bad');
  }

  clearEnemies() {
    for (const e of this.enemies) this.w.worldGroup.remove(e.mesh);
    this.enemies = [];
  }

  playerFire() {
    if (this.fireCd > 0 || this.docked) return;
    this.fireCd = 0.17;
    const fwd = new V3(
      -Math.sin(this.w.yaw) * Math.cos(this.w.pitch),
      Math.sin(this.w.pitch),
      -Math.cos(this.w.yaw) * Math.cos(this.w.pitch)
    );
    const right = new V3(fwd.z, 0, -fwd.x).normalize().multiplyScalar(1.6);
    for (const s of [-1, 1]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: '#7cf2ff', transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      sp.scale.setScalar(3.2);
      sp.position.copy(this.w.shipPos).addScaledVector(right, s).addScaledVector(fwd, 4);
      this.w.scene.add(sp);
      this.lasers.push({
        s: sp, vel: fwd.clone().multiplyScalar(300).addScaledVector(this.w.shipVel, 0.4),
        life: 1.6, dmg: 26, hostile: false,
      });
    }
  }

  enemyFire(e) {
    const from = e.mesh.position;
    const dir = new V3().subVectors(this.w.shipPos, from).normalize();
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: '#ff5a4e', transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.scale.setScalar(3.4);
    sp.position.copy(from);
    this.w.scene.add(sp);
    this.lasers.push({
      s: sp, vel: dir.multiplyScalar(130).addScaledVector(this.w.shipVel, 0.55),
      life: 2.6, dmg: 7 + Math.round(Math.random() * 4), hostile: true,
    });
  }

  explode(pos, color = '#ffb27c') {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.position.copy(pos);
    sp.scale.setScalar(4);
    this.w.scene.add(sp);
    this.explosions.push({ s: sp, t: 0 });
  }

  // ---------------- СТИКУВАННЯ ----------------
  nearestStation() {
    let best = null, bd = Infinity;
    for (const st of this.stations) {
      const d = this.w.shipPos.distanceTo(st.pos);
      if (d < bd) { bd = d; best = st; }
    }
    return { st: best, d: bd };
  }

  dock(st) {
    this.docked = st;
    this.w.shipVel.set(0, 0, 0);
    this.w.shipPos.copy(st.pos).add(new V3(0, 8, 44));
    this.w.jump = null;
    toast(`СТИКУВАННЯ · ${st.name}`, 3200, 'good');
    save();
    Bus.emit('station-menu', st);
  }

  undock() {
    if (!this.docked) return;
    this.w.shipPos.add(new V3(0, 16, 40));
    this.w.shipVel.set(0, 8, -16);
    toast('ВІДСТИКУВАННЯ ВИКОНАНО', 2200);
    this.docked = null;
    save();
  }

  // ---------------- ОНОВЛЕННЯ ----------------
  update(dt, elapsed) {
    if (!this.built) return;
    const w = this.w;

    // v21: дощ матриці в зоні Логіки
    if (this.matrixRain) this.updateMatrixRain(dt);

    // станції обертаються повільно, вогні пульсують
    for (const st of this.stations) {
      if (st.mesh.userData.spin) st.mesh.userData.spin.rotation.y += dt * 0.05;
      if (st.mesh.userData.dish) st.mesh.userData.dish.rotation.y += dt * 0.09;
      if (st.mesh.userData.solar) {
        for (const p of st.mesh.userData.solar) p.rotation.y = Math.sin(elapsed * 0.045) * 0.35;
      }
      st.mesh.rotation.y += dt * 0.006;
      const lights = st.mesh.userData.ringLights;
      if (lights) {
        for (let i = 0; i < lights.length; i++) {
          lights[i].material.opacity = 0.45 + Math.sin(elapsed * 2.2 + i * 0.8) * 0.35;
        }
      }
    }

    // чорні діри: диск крутиться + гравітація
    for (const bh of this.blackHoles) {
      bh.disk.rotation.z += dt * 0.6;
      const d = w.shipPos.distanceTo(bh.pos);
      const pullR = bh.pull;
      if (d < pullR && !this.docked) {
        const k = (1 - d / pullR);
        const dir = new V3().subVectors(bh.pos, w.shipPos).normalize();
        w.shipVel.addScaledVector(dir, k * k * 90 * dt);
        if (d < bh.r * 2.2) {
          this.hurt(bh.dmg * dt * 2.6, 'ПРОСТІР СКЛАДАЄТЬСЯ ВСЕРЕДИНІ — ВТЕЧА [W]');
        }
        if (d < pullR * 0.75 && this.dmgCd <= 0) {
          this.dmgCd = 4;
          toast('ГРАВІТАЦІЯ ЧОРНОЇ ДІРИ — ТЯГА НА ОБЕРІГ', 3200, 'warn');
        }
      }
    }

    // кислотні шторми: шепіт частинок + пошкодження
    for (const st of this.storms) {
      for (const s of st.sprites) {
        s.material.opacity = 0.12 + Math.sin(elapsed * 0.8 + s.userData.ph) * 0.05;
        s.position.y += Math.sin(elapsed * 0.5 + s.userData.ph) * dt * 2;
      }
      const d = w.shipPos.distanceTo(st.pos);
      if (d < st.r && !this.docked) {
        this.hurt(st.dmg * dt, `${st.name.toUpperCase()} — КОРПУС РУЙНУЄТЬСЯ`);
      }
    }

    // трафік
    for (const t of this.traffic) {
      if (!t.from || !t.to) { this.newRoute(t); continue; }
      t.t += dt;
      if (t.t >= t.dur) { this.newRoute(t); continue; }
      const k = t.t / t.dur;
      const p = new V3().lerpVectors(t.from, t.to, k);
      // плавна дуга, щоб не летіли крізь планети
      p.y += Math.sin(k * Math.PI) * 90;
      const ahead = new V3().lerpVectors(t.from, t.to, Math.min(1, k + 0.01));
      t.mesh.position.copy(p);
      t.mesh.lookAt(ahead);
      const dp = w.shipPos.distanceTo(p);
      if (dp < 130 && !t.hailed && this.hailCd <= 0) {
        t.hailed = true;
        this.hailCd = 6;
        toast(`ПІЛОТ «${t.name}» (${t.nation}): «Чистих доріг, мандрівнику»`, 3400);
      }
    }

    // пірати-ромери: у небезпечних секторах час від часу
    this.roamCd -= dt;
    if (this.roamCd <= 0 && !w.jump && this.enemies.length === 0 && !this.docked) {
      this.roamCd = 26 + Math.random() * 26;
      const gal = this.currentGalaxy();
      const risky = gal && (gal.id === 'obscura' || gal.id === 'inferno' || gal.id === 'fractura');
      if (risky && Math.random() < 0.65) {
        this.spawnPirates(1 + Math.floor(Math.random() * 2), w.shipPos);
      }
    }

    // бій
    this.updateCombat(dt);
  }

  currentGalaxy() {
    let best = null, bd = Infinity;
    for (const g of GALAXIES) {
      const z = SPACE_ZONES[g.zone];
      const c = new V3().fromArray(z.center);
      const d = this.w.shipPos.distanceTo(c);
      if (d < bd) { bd = d; best = g; }
    }
    return bd < SPACE_ZONES[best.zone].radius * 1.6 ? best : null;
  }

  updateCombat(dt) {
    const w = this.w;
    this.fireCd -= dt;
    this.dmgCd -= dt;
    this.hailCd -= dt;

    // вогонь гравця
    const wantFire = (w.keys['Space'] || w.keys['KeyF'] || w.touchFire) && !w.jump && !this.docked;
    if (wantFire) this.playerFire();

    // вороги
    for (const e of this.enemies) {
      e.flash = Math.max(0, e.flash - dt);
      const toP = new V3().subVectors(w.shipPos, e.mesh.position);
      const d = toP.length();
      // підхід до орбіти 70, потім плавний стрейф
      const desired = d > 78
        ? toP.clone().normalize()
        : toP.clone().normalize().cross(new V3(0, 1, 0)).multiplyScalar(e.strafeDir)
            .addScaledVector(toP.clone().normalize(), (d - 70) / 40);
      e.mesh.position.addScaledVector(desired.normalize(), e.speed * dt);
      e.mesh.lookAt(w.shipPos);
      e.fireCd -= dt;
      if (e.fireCd <= 0 && d < 200) {
        e.fireCd = 1.7 + Math.random() * 1.1;
        this.enemyFire(e);
      }
    }

    // лазери
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.life -= dt;
      l.s.position.addScaledVector(l.vel, dt);
      l.s.material.opacity = Math.min(1, l.life * 1.8);
      let hit = false;
      if (l.life <= 0) hit = true;
      else if (!l.hostile) {
        for (const e of this.enemies) {
          if (l.s.position.distanceTo(e.mesh.position) < 12) {
            e.hp -= l.dmg;
            e.flash = 0.2;
            this.explode(e.mesh.position, '#aee6ff');
            hit = true;
            break;
          }
        }
      } else if (l.s.position.distanceTo(w.shipPos) < 10) {
        this.hurt(l.dmg, 'ПОРАЗКА КОРПУСУ');
        this.explode(w.shipPos, '#ff8a7a');
        hit = true;
      }
      if (hit) {
        w.scene.remove(l.s);
        this.lasers.splice(i, 1);
      }
    }

    // смерть ворогів
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp > 0) {
        const m = e.mesh;
        m.traverse(o => { if (o.isMesh && o.material && o.material.emissive) {
          o.material.emissiveIntensity = 0.7 + e.flash * 4;
        }});
        continue;
      }
      this.explode(e.mesh.position, '#ffb27c');
      this.explode(e.mesh.position, '#ff5a4e');
      w.worldGroup.remove(e.mesh);
      this.enemies.splice(i, 1);
      const coins = 60 + Math.floor(Math.random() * 40);
      G.player.credits += coins;
      G.kills.total++;
      addInv('crystal', 1 + Math.floor(Math.random() * 3));
      addXp(22);
      questProgress('sq_mord', 1);
      questProgress('nq3', 1);
      toast(`ПІРАТА ЗБИТО — +${coins} монет`, 2400, 'good');
      save();
      Bus.emit('state-changed');
    }
    if (this.enemies.length === 0 && this._hadEnemies) {
      this._hadEnemies = false;
      toast('СЕКТОР ЧИСТИЙ — МУЗИКА МОЖЕ ГРАТИ ДАЛІ', 2800, 'good');
      prompt(null);
    }
    if (this.enemies.length > 0) this._hadEnemies = true;

    // вибухи
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.t += dt;
      ex.s.scale.setScalar(4 + ex.t * 46);
      ex.s.material.opacity = Math.max(0, 0.95 - ex.t * 1.9);
      if (ex.t > 0.55) {
        w.scene.remove(ex.s);
        this.explosions.splice(i, 1);
      }
    }
  }

  hurt(n, warn) {
    const w = this.w;
    if (G.ship.hp <= 0) return;
    G.ship.hp = Math.max(0, G.ship.hp - n);
    w.dmgFlash = Math.min(0.5, (w.dmgFlash ?? 0) + n * 0.02);
    if (warn && this.dmgCd <= 0) { this.dmgCd = 3; toast(warn, 2600, 'bad'); }
    if (G.ship.hp <= 0) {
      G.ship.hp = Math.max(1, shipHullMax() * 0.25);
      toast('КОРПУС НА МЕЖІ — АВАРІЙНЕ ВІДКАТОВАННЯ ДО СТАНЦІЇ', 4200, 'bad');
      const st = this.nearestStation().st || this.stations[0];
      if (st) { this.docked = null; w.shipPos.copy(st.pos).add(new V3(0, 20, 60)); w.shipVel.set(0, 0, 0); G.ship.fuel = Math.max(G.ship.fuel, 30); }
    }
    Bus.emit('state-changed');
  }

  // підказки серед космосу
  promptFor() {
    const w = this.w;
    if (this.docked) return `<span class="pk">E</span> ВІДСТИКУВАТИСЬ · ${this.docked.name}`;
    const { st, d } = this.nearestStation();
    if (st && d < 240 && !w.jump) return `<span class="pk">E</span> СТИКУВАННЯ · ${st.name}`;
    for (const bh of this.blackHoles) {
      if (w.shipPos.distanceTo(bh.pos) < bh.pull * 0.8) {
        return `<span class="warn">⚠ ГРАВІТАЦІЯ: ${bh.name}</span> — ТЯГА ВІД НЬОГО [W]`;
      }
    }
    for (const s of this.storms) {
      if (w.shipPos.distanceTo(s.pos) < s.r * 1.1) {
        return `<span class="warn">⚠ ${s.name.toUpperCase()}</span> — КОРПУС ПІДГРИЗАЄ КИСЛОТА`;
      }
    }
    return null;
  }

  interactE() {
    const w = this.w;
    if (this.docked) { Bus.emit('station-menu', this.docked); return 'menu'; }
    const { st, d } = this.nearestStation();
    if (st && d < 240) { this.dock(st); return 'docked'; }
    return null;
  }
}
