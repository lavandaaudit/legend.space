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
import { G, Bus, planetById, planetPos, addXp, addInv, save, questProgress, nasaProgress, shipHullMax } from './systems.js';
import { prompt, toast } from './ui.js';
import { buildFleetShip, disposeGroup } from './fleet3d.js';
import { shipGLTF } from './shipfiles.js';

const V3 = THREE.Vector3;
let ZONE_CENTERS = null;   // v28: кеш центрів 13 зон (для currentGalaxy/_nearZone)

// v28 ФІКС (CRITICAL): раніше рядок відкату при нульовому корпусі викликав
// shipHullMax(), який не був імпортований → ReferenceError щокадру, коли
// корпус падав до 0 (чорні діри, кислотні шторми): аварійне відкатовання
// до станції НІКОЛИ не спрацьовувало, консоль спамилась помилками.

// v28 ПЕРФОРМАНС: glowTexture() створював новий 128×128 канвас-текстуру
// на КОЖНИЙ виклик — у трафіку це 60 текстур на сесію. Кешуємо одну.
let _glowTex = null;
function glowTexture() {
  if (_glowTex) return _glowTex;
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
  _glowTex = t;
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

// ---------- v23: РЕАЛЬНІ МОДЕЛІ ТРАФІКУ — УСІ 13 КОРАБЛІВ З ASSETS ----------
// Асети містять 11 GLTF + 2 GLB — тепер усьо в небі: кожен борт трафіку
// отримує свою модель (нормалізовану: ніс у -Z, центр у 0, своя довжина).
const TRAFFIC_MODELS = [
  { path: 'assets/models/ships/shuttle-typ-15.glb',        len: 7.5, yaw: 0 },
  { path: 'assets/models/ships/Bob.gltf',                  len: 7.0, yaw: 0 },
  { path: 'assets/models/ships/Challenger.gltf',           len: 8.5, yaw: 0 },
  { path: 'assets/models/ships/Dispatcher.gltf',           len: 8.0, yaw: 0 },
  { path: 'assets/models/ships/Executioner.gltf',          len: 9.0, yaw: 0 },
  { path: 'assets/models/ships/Imperial.gltf',             len: 9.5, yaw: 0 },
  { path: 'assets/models/ships/Insurgent.gltf',            len: 8.5, yaw: 0 },
  { path: 'assets/models/ships/Omen.gltf',                 len: 8.5, yaw: 0 },
  { path: 'assets/models/ships/Pancake.gltf',              len: 7.5, yaw: 0 },
  { path: 'assets/models/ships/Spitfire.gltf',             len: 8.0, yaw: 0 },
  { path: 'assets/models/ships/Striker.gltf',              len: 8.0, yaw: 0 },
  { path: 'assets/models/ships/Zenith.gltf',               len: 9.0, yaw: 0 },
];

// нормалізація шаблону (як у shipfiles): найдовша горизонтальна вісь → Z,
// ніс у -Z, метали без envMap не чорніють.
// v23: НІС ВИЗНАЧАЄТЬСЯ АВТОМАТИЧНО по геометрії — модель розрізають
// на bins уздовж повздовжньої осі; ніс = кінець з МЕНШИМ середнім
// поперечним радіусом (хвіст з двигунами завжди ширший). Тоді lookAt
// + докрут 180° у трафіку тримають ніс ПО КУРСУ для будь-якої моделі.
const _nBox = new THREE.Box3();
const _nSize = new THREE.Vector3();
const _nC = new THREE.Vector3();
function detectNoseSign(root, axis) {
  // axis: 'z' | 'x' — повздовжня вісь шаблону; повертає +1 | -1 — де ніс
  const pts = [];
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const p = o.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      pts.push(axis === 'z' ? [v.z, Math.hypot(v.x, v.y)] : [v.x, Math.hypot(v.y, v.z)]);
    }
    if (pts.length > 60000) return;   // достатньо вибірки
  });
  if (pts.length < 24) return 1;
  let mn = Infinity, mx = -Infinity;
  for (const [d] of pts) { if (d < mn) mn = d; if (d > mx) mx = d; }
  const L = (mx - mn) || 1;
  const rad = (lo, hi) => {
    let s = 0, n = 0;
    for (const [d, r] of pts) if (d >= lo && d <= hi) { s += r; n++; }
    return n ? s / n : 0;
  };
  // середній радіус у 22% крайових зонах обох кінців
  const radA = rad(mn, mn + L * 0.22);          // кінець мінус
  const radB = rad(mx - L * 0.22, mx);          // кінець плюс
  if (Math.abs(radA - radB) < L * 0.012) return 1;   // симетричний (тарілка) — без докруту
  return radA <= radB ? -1 : 1;                 // ніс там, де тіло ВЖЕ
}
function normalizeShipTemplate(sceneIn, targetLen, yawFixDeg = 0) {
  const scene = sceneIn;
  scene.updateMatrixWorld(true);
  _nBox.setFromObject(scene);
  _nBox.getSize(_nSize);
  let longAxis = 'z';
  if (_nSize.x > _nSize.z * 1.15) longAxis = 'x';
  // v23: авто-ніс — докрут, щоб ніс дивився в -Z
  const noseSign = detectNoseSign(scene, longAxis);
  let rotY = yawFixDeg ? THREE.MathUtils.degToRad(yawFixDeg) : 0;
  if (longAxis === 'x') rotY += noseSign > 0 ? Math.PI / 2 : -Math.PI / 2;   // +X→-Z | -X→-Z
  else if (noseSign > 0) rotY += Math.PI;                                     // +Z→-Z
  if (rotY) scene.rotation.y += rotY;
  scene.updateMatrixWorld(true);
  _nBox.setFromObject(scene);
  _nBox.getSize(_nSize);
  const len = Math.max(_nSize.x, _nSize.z) || 1;
  const s = targetLen / len;
  const g = new THREE.Group();
  g.scale.setScalar(s);
  g.add(scene);
  _nBox.setFromObject(g);
  _nBox.getCenter(_nC);
  scene.position.set(-_nC.x * s, -_nC.y * s, -_nC.z * s);
  scene.traverse(o => {
    if (o.isLight || o.isCamera) { o.parent && o.parent.remove(o); return; }
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.isMeshStandardMaterial) {
          m.metalness = Math.min(0.55, m.metalness * 0.7);
          m.roughness = Math.min(1, Math.max(0.45, m.roughness * 0.9 + 0.15));
        }
        if (m.map) m.map.anisotropy = 4;
      }
    }
  });
  return g;
}

// ---------- процедурні міні-кораблі для трафіку (флот v3 — плавні обводи) ----------
const TRAFFIC_DESIGNS = ['Bob', 'Spitfire', 'Aurora', 'Challenger', 'Meridian', 'Pancake', 'Omen', 'Striker', 'Cutlass', 'Trident', 'Ember', 'Vulture', 'Orion3', 'Herald'];
export function buildMiniShip(tintHex, kind = 0) {
  const g = buildFleetShip(TRAFFIC_DESIGNS[kind % TRAFFIC_DESIGNS.length], { tint: tintHex });
  g.scale.setScalar(g.scale.x * 0.55);
  // v22: бортові мигаючі вогні — корабель видно здалеку у порожнечі
  addNavLights(g, glowTexture(), { inv: 1 / g.scale.x });
  return g;
}

// ---------- v22: БОРТОВІ ВОГНІ — мигаючі строби усіх кораблів ----------
// червоний — лівий борт, зелений — правий, білий строб — корма;
// у піратів — червоний маяк над рубкою (opts.beacon). Список вогнів
// живе в group.userData.navLights — updateNavLights мигає щокадру.
export function addNavLights(group, glowTex, opts = {}) {
  const inv = opts.inv || 1;   // локальні координати → постійний РОЗМІР у світі
  group.userData.navLights = group.userData.navLights || [];
  const mk = (color, x, y, z, size, phase, period) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.position.set(x * inv, y * inv, z * inv);
    sp.scale.setScalar(size * inv);
    group.add(sp);
    group.userData.navLights.push({ s: sp, phase, period, hot: 1.0 });
  };
  mk('#ff4a3a', -2.6, 0.6, 0.4, 1.5, 0.00, 1.1);
  mk('#3aff7a', 2.6, 0.6, 0.4, 1.5, 0.55, 1.1);
  mk('#ffffff', 0, 0.8, -2.4, 1.7, 0.30, 1.7);
  if (opts.beacon) mk(opts.beaconColor || '#ff2e1e', 0, 1.8, 0.6, 2.6, 0.62, 0.9);
  return group.userData.navLights;
}
// короткий спалах → тліювання → пауза (як справжні авіаційні строби)
export function updateNavLights(list, elapsed) {
  if (!list) return;
  for (const l of list) {
    const ph = ((elapsed + l.phase) % l.period) / l.period;
    l.s.material.opacity = ph < 0.14 ? l.hot : (ph < 0.32 ? 0.4 : 0.07);
  }
}

// ---------- піратський рейдер (флот v3: хижий Cutlass / Vulture) ----------
// v22: СВІТЛИЙ червоний корпус + червоний маяк-строб — піратів ВИДНО,
// вони більше не «темні плями» на тлі пустки
function buildRaider(fallbackGlow) {
  const g = buildFleetShip(Math.random() < 0.5 ? 'Cutlass' : 'Vulture', { tint: '#b04a34' });
  g.scale.setScalar(g.scale.x * 2.5);
  const eng = new THREE.Sprite(new THREE.SpriteMaterial({
    map: fallbackGlow, color: '#ff7a5a', transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  eng.position.z = 4.4; eng.scale.setScalar(3.2); g.add(eng);
  // мигаючі вогні + червоний маяк пірata (сильний строб)
  addNavLights(g, fallbackGlow, { inv: 1 / g.scale.x, beacon: true, beaconColor: '#ff2e1e' });
  return g;
}

// ============================================================
// ============================================================
// v24 «СВІТ АЛГОРИТМІВ» — ЛОГІКА: формули, що світяться
// Текстурні генератори формул: цільові (глоу) і «розсипані»
// (кожен символ — з власним зсувом/поворотом, пил дробинки).
// ============================================================
const FORMULA_STRINGS = [
  'e^iπ+1=0', '∫e^(-x²)dx=√π', 'x=(-b±√(b²-4ac))/2a', 'a²+b²=c²',
  'φ=(1+√5)/2', 'Σn=1..∞', 'sin²x+cos²x=1', 'lim(1+1/n)^n=e',
  '0110100110', 'λx.x+x', 'd/dx e^x=e^x', '1+1=10',
];
const FORMULA_FONT = '"DejaVu Sans Mono", "Courier New", monospace';

function formulaTexture(text, size = 44) {
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `bold ${size}px ${FORMULA_FONT}`;
  const w = Math.max(160, Math.ceil(probe.measureText(text).width) + 90);
  const c = document.createElement('canvas');
  c.width = w; c.height = Math.round(size * 2.6);
  const x = c.getContext('2d');
  x.font = `bold ${size}px ${FORMULA_FONT}`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = 'rgba(57,255,110,0.95)';
  x.shadowBlur = size * 0.5;
  x.fillStyle = 'rgba(150,255,200,0.95)';
  x.fillText(text, w / 2, c.height / 2);
  x.shadowBlur = size * 0.16;
  x.fillStyle = 'rgba(238,255,244,0.95)';
  x.fillText(text, w / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function formulaScatterTexture(text, size = 44) {
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `bold ${size}px ${FORMULA_FONT}`;
  const w = Math.max(220, Math.ceil(probe.measureText(text).width) + 240);
  const c = document.createElement('canvas');
  c.width = w; c.height = Math.round(size * 4.2);
  const x = c.getContext('2d');
  x.textAlign = 'left'; x.textBaseline = 'middle';
  let cx = (w - probe.measureText(text).width) / 2;
  for (const ch of text) {
    const dx = (Math.random() - 0.5) * 70;
    const dy = (Math.random() - 0.5) * size * 1.9;
    x.save();
    x.translate(cx + dx, c.height / 2 + dy);
    x.rotate((Math.random() - 0.5) * 0.9);
    x.font = `bold ${Math.round(size * (0.55 + Math.random() * 0.55))}px ${FORMULA_FONT}`;
    x.shadowColor = 'rgba(57,255,110,0.9)';
    x.shadowBlur = 14;
    x.fillStyle = `rgba(150,255,200,${0.45 + Math.random() * 0.4})`;
    x.fillText(ch, 0, 0);
    x.restore();
    cx += probe.measureText(ch).width;
  }
  // пил розсипання
  for (let i = 0; i < 30; i++) {
    x.fillStyle = `rgba(70,235,130,${0.22 + Math.random() * 0.3})`;
    x.beginPath();
    x.arc(Math.random() * w, c.height * 0.15 + Math.random() * c.height * 0.7, 1 + Math.random() * 2.6, 0, Math.PI * 2);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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
    // v24 СВІТ АЛГОРИТМІВ: формули навколо планет Логіки + поля формул
    this.buildFormulaRings(parent);
    this.buildFormulaField(parent);
    // v26 ГАЛАКТИКА ВІЙНИ: розломані планети Беллума + мусор + труни
    this.buildWarRifts(parent);
    // v30 СИЛЕНЦІУМ: моноліти-стеки пам'яті, що дрейфують у тиші
    this.buildSilentiumMonoliths(parent);
    this.built = true;
  }

  // ---------------- v21: ДОЩ МАТРИЦІ (зона LOGIC — галактика Логіка) ----------------
  // потоки зелених символів падають крізь зону — «планети окутані формулами»
  buildMatrixRain(parent) {
    const z = SPACE_ZONES.find(s => s.id === 'logic');
    if (!z) return;
    // v24: текстура ПОТОКУ СИМВОЛІВ — колонка матричних знаків з яскравою
    // голівкою і хвостом, що гасне (замість порожньої смуги v21)
    const c = document.createElement('canvas'); c.width = 48; c.height = 256;
    const x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const glyphs = '01Σ∫π√∞≈λφ01Σ01';
    const nG = 11;
    for (let i = 0; i < nG; i++) {
      const t = i / (nG - 1);                    // 0 = верх (хвіст) → 1 = низ (голівка)
      const a = 0.12 + t * t * 0.75;
      x.font = `bold ${18 - Math.floor(t * 2)}px monospace`;
      x.fillStyle = t > 0.92 ? `rgba(235,255,242,${a})` : `rgba(87,235,140,${a})`;
      x.fillText(glyphs[Math.floor(Math.random() * glyphs.length)], 24, 18 + i * 22);
    }
    const tex = new THREE.CanvasTexture(c);
    const N = 720;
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
      map: tex, size: 30, transparent: true, opacity: 0.8,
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

  // ---------------- v24: ФОРМУЛИ НАВКОЛО ПЛАНЕТ ЛОГІКИ ----------------
  // кожна планета галактики Логіка несе орбіти світних формул —
  // «планети окутані алгоритмами»: спрайти з глоу-текстом кружляють тілом.
  buildFormulaRings(parent) {
    if (!SPACE_ZONES.some(s => s.id === 'logic')) return;
    this.formulaRings = [];
    const rng = mulberry(24601);
    for (const p of PLANETS) {
      if (p.galaxy !== 'logica') continue;
      const mesh = this.w.planetMeshes && this.w.planetMeshes.get(p.id);
      const center = mesh ? mesh.position.clone() : new V3(p.pos.x, p.pos.y, p.pos.z);
      const n = p.main ? 9 : 6;
      for (let i = 0; i < n; i++) {
        const text = FORMULA_STRINGS[Math.floor(rng() * FORMULA_STRINGS.length)];
        const tex = formulaTexture(text, 40);
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({
          map: tex, transparent: true, depthWrite: false, fog: false,
          blending: THREE.AdditiveBlending, opacity: 0.85,
        }));
        const orbitR = p.r * (1.55 + rng() * 1.0);
        const scale = p.r * (0.5 + rng() * 0.4);
        spr.scale.set(scale * 2.8, scale, 1);
        spr.position.copy(center);
        parent.add(spr);
        this.formulaRings.push({
          spr, center, orbitR,
          tilt: (rng() - 0.5) * 1.4,
          phase: rng() * Math.PI * 2,
          speed: (0.1 + rng() * 0.2) * (rng() < 0.5 ? 1 : -1),
          yAmp: orbitR * (0.2 + rng() * 0.5),
          baseOp: 0.6 + rng() * 0.3,
        });
      }
    }
  }

  updateFormulaRings(dt, elapsed) {
    if (!this.formulaRings) return;
    for (const f of this.formulaRings) {
      const a = f.phase + elapsed * f.speed;
      f.spr.position.set(
        f.center.x + Math.cos(a) * f.orbitR,
        f.center.y + Math.sin(a * 1.7 + f.tilt) * f.yAmp,
        f.center.z + Math.sin(a) * f.orbitR
      );
      f.spr.material.opacity = f.baseOp * (0.7 + 0.3 * Math.sin(elapsed * 1.9 + f.phase * 5));
    }
  }

  // ---------------- v24: ПОЛЕ ФОРМУЛ — «з'являються і розсипаються» ----------------
  // під час польоту крізь зону Логіки формули проявляються попереду курсу,
  // висять, а потім РОЗСИПАЮТЬСЯ на символи й гаснуть.
  buildFormulaField(parent) {
    const zone = SPACE_ZONES.find(s => s.id === 'logic');
    if (!zone) return;
    this.logicZone = zone;
    this.logicCenter = new V3(zone.center[0], zone.center[1], zone.center[2]);
    this.formulaTex = FORMULA_STRINGS.map(t => ({ in: formulaTexture(t, 46), out: formulaScatterTexture(t, 46) }));
    this.formulaField = [];
    for (let i = 0; i < 24; i++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.formulaTex[0].in, transparent: true, depthWrite: false, fog: false,
        blending: THREE.AdditiveBlending, opacity: 0,
      }));
      const sc = 20 + Math.random() * 26;
      spr.scale.set(sc * 2.6, sc, 1);
      spr.visible = false;
      parent.add(spr);
      this.formulaField.push({
        spr, state: 'idle', t: 0, hold: 0, fi: 0, s0: sc,
        drift: new V3(), pos: new V3(),
      });
    }
  }

  spawnFormula(f) {
    const z = this.logicZone, C = this.logicCenter, sp = this.w.shipPos;
    let p = null;
    for (let tries = 0; tries < 9; tries++) {
      p = new V3(
        C.x + (Math.random() - 0.5) * 2500,
        C.y + (Math.random() - 0.5) * 1250,
        C.z + (Math.random() - 0.5) * 2500
      );
      const d = p.distanceTo(sp);
      if (d > 260 && d < 1500) break;      // бажано попереду курсу, не під носом
      p = null;
    }
    if (!p) return;
    f.pos.copy(p);
    f.fi = Math.floor(Math.random() * this.formulaTex.length);
    f.spr.material.map = this.formulaTex[f.fi].in;
    f.spr.position.copy(p);
    f.spr.scale.set(f.s0 * 2.6, f.s0, 1);
    f.state = 'in'; f.t = 0;
    f.hold = 2.0 + Math.random() * 3.4;
    f.drift.set((Math.random() - 0.5) * 9, 5 + Math.random() * 12, (Math.random() - 0.5) * 9);
    f.spr.visible = true;
  }

  updateFormulaField(dt) {
    if (!this.formulaField) return;
    const near = this.logicCenter && this.w.shipPos.distanceTo(this.logicCenter) < this.logicZone.radius * 1.9;
    for (const f of this.formulaField) {
      if (!near) {
        if (f.spr.visible) { f.spr.visible = false; f.spr.material.opacity = 0; f.state = 'idle'; }
        continue;
      }
      f.t += dt;
      if (f.state === 'idle') {
        if (Math.random() < dt * 0.55) this.spawnFormula(f);
        continue;
      }
      f.spr.position.addScaledVector(f.drift, dt);
      if (f.state === 'in') {
        const k = Math.min(1, f.t / 0.8);
        f.spr.material.opacity = k * 0.8;
        if (k >= 1) { f.state = 'hold'; f.t = 0; }
      } else if (f.state === 'hold') {
        f.spr.material.opacity = 0.68 + Math.sin(f.t * 2.4) * 0.12;
        if (f.t > f.hold) {
          f.state = 'out'; f.t = 0;
          f.spr.material.map = this.formulaTex[f.fi].out;   // розсипання
        }
      } else if (f.state === 'out') {
        const k = Math.min(1, f.t / 1.15);
        f.spr.material.opacity = (1 - k) * 0.75;
        const g = f.s0 * (1 + k * 0.55);
        f.spr.scale.set(g * 2.6, g, 1);
        if (k >= 1) { f.state = 'idle'; f.t = 0; f.spr.visible = false; }
      }
    }
  }

  // ============================================================
  // v26 «ГАЛАКТИКА ВІЙНИ» — БЕЛЛУМ: планети, розломані навпіл.
  // Вогняний шов крізь тіло, пожежі на поверхні, уламки й труни
  // кораблів навколо, обстріл (трасери на планету), вибухи.
  // ============================================================
  // v30: ГЕНЕРАТОР ШВІВ З ПАРАМЕТРАМИ — кожна планета Беллума має СВІЙ
  // розлом: свій зигзаг, гілки, ширина і тло. Раніше всі планети ділили
  // одну текстуру → виглядали клонами.
  warCrackTexture(seed = 1, opts = {}) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const x = c.getContext('2d');
    let s = (seed * 2654435761) | 0;
    const rnd = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const amp = opts.amp || 14;
    const wob = opts.wobble ?? 0.7;   // 0 = рівний шов, 1 = уривчастий
    // шлях шва: плавна хвиля з ЛЕГКИМ дрижанням (детермінована від seed).
    // v30b: дрижання зменшено ×0.35 — шов читається як розлом тектоніки,
    // а не як пилкоподібна блискавка
    const jag = (drawSeed) => {
      x.beginPath();
      for (let i = 0; i <= 64; i++) {
        const px = i / 64 * 512;
        // v30b: низькочастотна «тектонічна» хвиля + ледь помітна дрібка —
        // шов виглядає як розлом кори, а не як блискавка
        const py = 64 + Math.sin(i * 0.14 + drawSeed * 3.1) * amp * 0.85
          + Math.sin(i * 0.37 + drawSeed * 1.3) * amp * 0.34
          + Math.sin(i * 0.83 + seed * 2.1) * amp * 0.10
          + (rnd() - 0.5) * amp * 0.16 * wob;
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
    };
    // зовнішнє оранжеве сяйво (м'які, тонші смуги)
    x.lineCap = 'round';
    jag(0.7 + rnd() * 0.5); x.strokeStyle = 'rgba(255,120,30,0.12)'; x.lineWidth = 20 + rnd() * 10; x.stroke();
    jag(0.7 + rnd() * 0.5); x.strokeStyle = 'rgba(255,140,44,0.22)'; x.lineWidth = 12 + rnd() * 6; x.stroke();
    jag(1.1 + rnd() * 0.6); x.strokeStyle = 'rgba(255,170,60,0.42)'; x.lineWidth = 7 + rnd() * 4; x.stroke();
    // ядро шва — біло-жовте розпечене
    jag(1.1 + rnd() * 0.6); x.strokeStyle = 'rgba(255,224,150,0.85)'; x.lineWidth = 3 + rnd() * 2.5; x.stroke();
    jag(1.6 + rnd() * 0.6); x.strokeStyle = 'rgba(255,250,230,0.9)'; x.lineWidth = 1.2 + rnd() * 1.2; x.stroke();
    // v30: ГІЛКИ — короткі тріщини від основного шва (у кожної планети своє количество)
    const nBr = opts.branches ?? (2 + Math.floor(rnd() * 4));
    for (let b = 0; b < nBr; b++) {
      const px = rnd() * 512, py = 64 + (rnd() - 0.5) * 22;
      let bx = px, by = py;
      x.beginPath(); x.moveTo(bx, by);
      const dir = rnd() < 0.5 ? -1 : 1;
      for (let k = 0; k < 5; k++) {
        bx += 8 + rnd() * 16; by += dir * (3 + rnd() * 9);
        x.lineTo(bx, by);
      }
      x.strokeStyle = `rgba(255,${170 + Math.floor(rnd() * 60) | 0},70,${(0.22 + rnd() * 0.3).toFixed(2)})`;
      x.lineWidth = 1 + rnd() * 1.8;
      x.stroke();
    }
    // вогненні бризки
    const nSp = 18 + Math.floor(rnd() * 18);
    for (let i = 0; i < nSp; i++) {
      const px = Math.random() * 512, py = 64 + (Math.random() - 0.5) * 44;
      x.fillStyle = `rgba(255,${150 + Math.random() * 80 | 0},60,${0.35 + Math.random() * 0.4})`;
      x.beginPath(); x.arc(px, py, 1 + Math.random() * 2.6, 0, Math.PI * 2); x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  warRockTexture() {
    const c = document.createElement('canvas'); c.width = 96; c.height = 96;
    const x = c.getContext('2d');
    const cx = 48, cy = 48;
    x.beginPath();
    for (let i = 0; i <= 10; i++) {
      const a = i / 10 * Math.PI * 2;
      const r = 26 + Math.random() * 16;
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * 0.8;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath();
    x.fillStyle = '#4a4038'; x.fill();
    x.strokeStyle = '#2a2420'; x.lineWidth = 3; x.stroke();
    // грані
    for (let i = 0; i < 5; i++) {
      x.fillStyle = `rgba(${110 + Math.random() * 40 | 0},${92 + Math.random() * 30 | 0},74,0.5)`;
      x.beginPath();
      x.moveTo(cx, cy);
      const a = Math.random() * Math.PI * 2;
      x.lineTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 16);
      x.lineTo(cx + Math.cos(a + 1) * 18, cy + Math.sin(a + 1) * 14);
      x.closePath(); x.fill();
    }
    // обгорілі краї
    x.strokeStyle = 'rgba(255,120,40,0.5)'; x.lineWidth = 2;
    x.beginPath(); x.arc(cx + 12, cy + 6, 22, 0.4, 1.6); x.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  warStreakTexture() {
    const c = document.createElement('canvas'); c.width = 24; c.height = 160;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 160);
    g.addColorStop(0, 'rgba(255,140,50,0)');
    g.addColorStop(0.7, 'rgba(255,180,90,0.55)');
    g.addColorStop(1, 'rgba(255,240,210,0.95)');
    x.fillStyle = g;
    x.fillRect(9, 0, 6, 160);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  buildWarRifts(parent) {
    const zone = SPACE_ZONES.find(z => z.id === 'war');
    if (!zone) return;
    this.warZone = zone;
    this.warCenter = new V3(zone.center[0], zone.center[1], zone.center[2]);
    this.warRifts = [];    // шви планет
    this.warFires = [];    // пожежі на поверхнях
    this.warDebris = [];   // уламки навколо планет
    this.warWrecks = [];   // труни кораблів
    this.warStreaks = [];  // обстріл планет (лінії)
    this.warFlashCd = 0;
    this.warStreakCd = 0.5;
    this.warTex = { rock: this.warRockTexture(), streak: this.warStreakTexture() };
    // v30: 8 варіантів швів — у кожної планети СВІЙ розлом (форма/гілки/нахил)
    this.warCracks = [];
    for (let v = 0; v < 8; v++) {
      this.warCracks.push(this.warCrackTexture(v + 1, {
        amp: 8 + (v % 4) * 4,
        wobble: (v % 3) * 0.45,
        branches: 1 + v,
      }));
    }
    const rng = mulberry(2601);
    for (const p of PLANETS) {
      if (p.galaxy !== 'bellum') continue;
      const mesh = this.w.planetMeshes && this.w.planetMeshes.get(p.id);
      const center = mesh ? mesh.position.clone() : new V3(p.pos.x, p.pos.y, p.pos.z);
      // 1) ВОГНЯНИЙ ШОВ — планета розломана навпіл
      // v30: власний варіант шва на кожну планету + свій масштаб/нахил;
      // головні світи — ПОДВІЙНИЙ розлом (перехресні шви)
      const mkSeam = (tex, rotJitter, wMul, hMul) => {
        const seam = new THREE.Sprite(new THREE.SpriteMaterial({
          map: tex, transparent: true, depthWrite: false, fog: false,
          depthTest: false,               // v26: шов видно ПОВЕРХ диска планети
          blending: THREE.AdditiveBlending, opacity: 0.85,
        }));
        seam.scale.set(p.r * 2.7 * wMul, p.r * 0.7 * hMul, 1);
        seam.material.rotation = rotJitter;
        seam.position.copy(center);
        seam.renderOrder = 5;
        parent.add(seam);
        this.warRifts.push({ spr: seam, base: 0.72 + rng() * 0.25, phase: rng() * 9, planet: p.id, rot: seam.material.rotation });
        return seam;
      };
      const crackTex = this.warCracks[Math.floor(rng() * this.warCracks.length)];
      const rot0 = 0.42 + (rng() - 0.5) * 1.1;
      mkSeam(crackTex, rot0, 0.85 + rng() * 0.45, 0.8 + rng() * 0.5);
      if (p.main) {
        // головний світ: другий шов навхрест — інший текстурний варіант
        const crackTex2 = this.warCracks[(Math.floor(rng() * this.warCracks.length) + 3) % this.warCracks.length];
        mkSeam(crackTex2, rot0 + (rng() < 0.5 ? 1.1 : -1.1) + (rng() - 0.5) * 0.3, 0.75 + rng() * 0.3, 0.7 + rng() * 0.3);
      }
      // 2) ПОЖЕЖІ НА ПОВЕРХНІ — оранжеві осередки по диску
      const nF = p.main ? 8 : 5;
      for (let i = 0; i < nF; i++) {
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.glow, color: '#ff8a3a', transparent: true, depthWrite: false, fog: false,
          depthTest: false,               // v26: пожежі світять крізь диск — «планета в вогні»
          blending: THREE.AdditiveBlending, opacity: 0.5,
        }));
        spr.scale.setScalar(p.r * (0.3 + rng() * 0.34));
        spr.renderOrder = 4;
        spr.position.copy(center);
        parent.add(spr);
        this.warFires.push({
          spr, center, r: p.r,
          dir: new V3(rng() * 2 - 1, (rng() - 0.5) * 1.4, rng() * 2 - 1).normalize(),
          base: 0.3 + rng() * 0.3, phase: rng() * 9, spd: 1.4 + rng() * 2.4,
        });
      }
      // 3) УЛАМКИ — поле мусора навколо планети
      const nD = p.main ? 15 : 9;
      for (let i = 0; i < nD; i++) {
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.warTex.rock, transparent: true, depthWrite: false, fog: false, opacity: 0.96,
        }));
        const sc = p.r * (0.1 + rng() * 0.14);
        spr.scale.set(sc * (0.8 + rng() * 0.6), sc * (0.7 + rng() * 0.5), 1);
        parent.add(spr);
        this.warDebris.push({
          spr, center, orbitR: p.r * (1.45 + rng() * 1.5),
          phase: rng() * Math.PI * 2, speed: (0.03 + rng() * 0.08) * (rng() < 0.5 ? 1 : -1),
          yAmp: p.r * (0.25 + rng() * 0.6), tilt: rng() * Math.PI * 2,
        });
      }
      // 4) ТРУНИ КОРАБЛІВ — темні остови у мусорі
      const nW = p.main ? 3 : 2;
      for (let i = 0; i < nW; i++) {
        const wreck = buildRaider(this.glow);
        tintObject(wreck, '#26221f', 0.9);
        wreck.scale.setScalar(wreck.scale.x * (0.8 + rng() * 0.7));
        parent.add(wreck);
        this.warWrecks.push({
          mesh: wreck, center, orbitR: p.r * (1.7 + rng() * 1.3),
          phase: rng() * Math.PI * 2, speed: 0.02 + rng() * 0.05,
          yAmp: p.r * (0.3 + rng() * 0.7), tilt: rng() * Math.PI * 2,
          spin: (V3) => {},
        });
      }
    }
  }

  // ============================================================
  // v30 «СИЛЕНЦІУМ» — КІЛЬЦЕ МОНОЛІТІВ: темні обеліски-стеки
  // пам'яті Архіву дрейфують у срібній тиші; на верхів'ях — світлі
  // срібні вогники, що дихають. Це «будівлі» тринадцятої галактики
  // з боку космосу: місто-архів має виглядати як поле монументів.
  // ============================================================
  buildSilentiumMonoliths(parent) {
    const zone = SPACE_ZONES.find(z => z.id === 'silentium');
    if (!zone) return;
    this.silZone = zone;
    this.silCenter = new V3(zone.center[0], zone.center[1], zone.center[2]);
    this.silMono = [];
    const rng = mulberry(13131);
    const stone = new THREE.MeshStandardMaterial({
      color: '#565a78', roughness: 0.7, metalness: 0.45,
      emissive: new THREE.Color('#9fb0e8'), emissiveIntensity: 0.5,
    });
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.5;
      const rr = 620 + rng() * 940;
      const h = 26 + rng() * 44;
      const w = 5 + rng() * 6;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.5), stone);
      m.position.set(
        this.silCenter.x + Math.cos(a) * rr,
        this.silCenter.y + (rng() - 0.5) * 520,
        this.silCenter.z + Math.sin(a) * rr
      );
      m.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI * 2, (rng() - 0.5) * 0.35);
      parent.add(m);
      // срібний вогник на верхів'ї — «пам'ять дихає»
      const tip = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: '#d6e2ff', transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      tip.scale.setScalar(w * 2.4);
      tip.position.copy(m.position);
      parent.add(tip);
      this.silMono.push({
        m, tip,
        home: m.position.clone(),
        spin: 0.02 + rng() * 0.05,
        phase: rng() * Math.PI * 2,
        bobA: 2 + rng() * 5,
        baseTip: 0.4 + rng() * 0.4,
      });
    }
  }

  updateMonoliths(dt, elapsed) {
    if (!this.silMono) return;
    for (const o of this.silMono) {
      o.m.rotation.y += dt * o.spin;
      o.m.position.y = o.home.y + Math.sin(elapsed * 0.22 + o.phase) * o.bobA;
      o.tip.position.y = o.m.position.y + o.m.geometry.parameters.height * 0.55;
      o.tip.material.opacity = o.baseTip * (0.75 + 0.25 * Math.sin(elapsed * 0.9 + o.phase * 2.1));
    }
  }

  updateWarRifts(dt, elapsed) {
    if (!this.warRifts) return;
    const w = this.w;
    const near = this.warCenter && w.shipPos.distanceTo(this.warCenter) < this.warZone.radius * 2.4;
    // шви пульсують і повільно «дихають» поворотом
    for (const s of this.warRifts) {
      s.spr.material.opacity = s.base * (0.82 + Math.sin(elapsed * 1.7 + s.phase) * 0.18);
      s.spr.material.rotation = s.rot + Math.sin(elapsed * 0.16 + s.phase) * 0.14;
    }
    // пожежі трипають
    for (const f of this.warFires) {
      const flick = 0.62 + Math.sin(elapsed * f.spd + f.phase) * 0.38;
      f.spr.material.opacity = f.base * flick;
      f.spr.position.set(
        f.center.x + f.dir.x * f.r * 1.02,
        f.center.y + f.dir.y * f.r * 1.02,
        f.center.z + f.dir.z * f.r * 1.02
      );
    }
    // уламки дрейфують навколо планет
    for (const d of this.warDebris) {
      const a = d.phase + elapsed * d.speed;
      d.spr.position.set(
        d.center.x + Math.cos(a) * d.orbitR,
        d.center.y + Math.sin(a * 1.3 + d.tilt) * d.yAmp,
        d.center.z + Math.sin(a) * d.orbitR
      );
      d.spr.material.rotation = a * 2.4 + d.tilt;
    }
    // труни пливуть повільно
    for (const wr of this.warWrecks) {
      const a = wr.phase + elapsed * wr.speed;
      wr.mesh.position.set(
        wr.center.x + Math.cos(a) * wr.orbitR,
        wr.center.y + Math.sin(a * 1.2 + wr.tilt) * wr.yAmp,
        wr.center.z + Math.sin(a) * wr.orbitR
      );
      wr.mesh.rotation.x = wr.tilt + elapsed * 0.06;
      wr.mesh.rotation.y = a * 1.4;
      wr.mesh.rotation.z = wr.tilt * 0.5;
      for (const nl of wr.mesh.userData.navLights || []) { nl.s.material.opacity = 0.18; }   // мертві кораблі — тліючі маяки
    }
    if (!near) return;
    // обстріл: трасери падають на планети Беллума
    this.warStreakCd -= dt;
    if (this.warStreakCd <= 0) {
      this.warStreakCd = 0.3 + Math.random() * 0.7;
      const bellum = PLANETS.filter(p => p.galaxy === 'bellum');
      if (bellum.length) {
        const p = bellum[Math.floor(Math.random() * bellum.length)];
        const mesh = this.w.planetMeshes && this.w.planetMeshes.get(p.id);
        const center = mesh ? mesh.position.clone() : new V3(p.pos.x, p.pos.y, p.pos.z);
        const a1 = Math.random() * Math.PI * 2;
        const dir = new V3(Math.cos(a1), 0.5 + Math.random() * 0.6, Math.sin(a1)).normalize();
        const from = center.clone().addScaledVector(dir, p.r * 3.4);
        const to = center.clone().addScaledVector(
          new V3(Math.random() - 0.5, (Math.random() - 0.5) * 0.7, Math.random() - 0.5).normalize(), p.r * 0.98);
        const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
          color: 0xffb060, transparent: true, opacity: 0.85,
          blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        this.w.scene.add(line);
        this.warStreaks.push({ line, from, to, t: 0, dur: 0.7 });
      }
    }
    for (let i = this.warStreaks.length - 1; i >= 0; i--) {
      const s = this.warStreaks[i];
      s.t += dt;
      const k = Math.min(1, s.t / s.dur);
      const pts = [s.from, s.from.clone().lerp(s.to, k * k)];
      s.line.geometry.setFromPoints(pts);
      s.line.material.opacity = 0.85;
      if (k >= 1) {
        this.explode(s.to, '#ffb27c');
        this.w.scene.remove(s.line);
        s.line.geometry.dispose();
        this.warStreaks.splice(i, 1);
      }
    }
    // періодичні вибухи на поверхнях
    this.warFlashCd -= dt;
    if (this.warFlashCd <= 0) {
      this.warFlashCd = 1.1 + Math.random() * 2.2;
      const bellum = PLANETS.filter(p => p.galaxy === 'bellum');
      if (bellum.length) {
        const p = bellum[Math.floor(Math.random() * bellum.length)];
        const mesh = this.w.planetMeshes && this.w.planetMeshes.get(p.id);
        const center = mesh ? mesh.position.clone() : new V3(p.pos.x, p.pos.y, p.pos.z);
        const dir = new V3(Math.random() - 0.5, (Math.random() - 0.5) * 0.8, Math.random() - 0.5).normalize();
        this.explode(center.clone().addScaledVector(dir, p.r * 1.04), '#ff8a44');
      }
    }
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
    // v23: 36 → 60 кораблів — космос НАСИЧЕНИЙ: усі 13 моделей з асетів,
    // бортові вогні видно здалеку. Поки GLTF вантажаться — процедурний флот v3.
    for (let i = 0; i < 60; i++) {
      const nations = Object.keys(NATION_TINT);
      const nation = nations[i % nations.length];
      const role = 'trade';
      const mesh = buildMiniShip(NATION_TINT[nation], i % 3);
      parent.add(mesh);
      this.traffic.push({
        mesh, name: NAMES[i % NAMES.length] + (i >= NAMES.length ? '-' + (Math.floor(i / NAMES.length) + 1) : ''), nation, role,
        from: null, to: null, t: 0, dur: 1, speed: 14 + Math.random() * 10,
        hailed: false,
      });
      this.newRoute(this.traffic[i]);
    }
    this._trafficParent = parent;
    // v23: вантажимо УСІ моделі трафіку (11 GLTF + шатл) — по мірі готовності
    // процедурні корпуси підмінюються справжніми, маршрути не чіпаємо
    this._loadTrafficModels();
  }

  // v23: асинхронне завантаження всіх 12 шаблонів ПАРАЛЕЛЬНО; підміна
  // двома хвилями — після перших 4 моделей і після всіх 12 (шатл + 11 GLTF)
  async _loadTrafficModels() {
    let ok = 0;
    await Promise.allSettled(TRAFFIC_MODELS.map(async (spec) => {
      try {
        const gltf = await loadGLTF(spec.path);
        const scene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!scene) return;
        const tpl = normalizeShipTemplate(scene.clone(true), spec.len, spec.yaw);
        this._trafficTpls = this._trafficTpls || [];
        this._trafficTpls.push(tpl);
        ok++;
        if (ok === 4 || ok === TRAFFIC_MODELS.length) this._swapTrafficToGLB();
      } catch (e) {
        console.warn('[traffic] модель не завантажилась', spec.path, e && e.message);
      }
    }));
    if (ok) console.info('[traffic] GLTF-кораблі в небі:', ok, '/', TRAFFIC_MODELS.length);
  }

  // підміна корпусів на реальні моделі (позицію/курс не чіпаємо);
  // викликається двічі — хвиля 4 моделей і хвиля всіх 12
  _swapTrafficToGLB() {
    const tpls = this._trafficTpls;
    if (!tpls || !tpls.length || !this._trafficParent) return;
    for (let i = 0; i < this.traffic.length; i++) {
      const t = this.traffic[i];
      if (t.role !== 'trade') continue;
      if (t.mesh.userData.isGlb && t.mesh.userData.tplSet === tpls.length) continue;
      const nm = tpls[i % tpls.length].clone(true);
      nm.userData.isGlb = true;
      nm.userData.tplSet = tpls.length;
      // національна ліврея на реальному корпусі
      tintObject(nm, NATION_TINT[t.nation], 0.45);
      nm.position.copy(t.mesh.position);
      nm.quaternion.copy(t.mesh.quaternion);
      this._trafficParent.add(nm);
      this._trafficParent.remove(t.mesh);
      // v28: стара процедурна модель трафіку — dispose (GLB-клони шарять
      // шаблон — their теж не чіпаємо)
      if (!t.mesh.userData.isGlb) disposeGroup(t.mesh);
      // v22: не губимо бортові вогні після підміни корпусу
      addNavLights(nm, this.glow, { inv: 1 / (nm.scale.x || 1) });
      t.mesh = nm;
    }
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
    const vA = new V3(pa.x, pa.y, pa.z), vB = new V3(pb.x, pb.y, pb.z);
    // v23: маршрут НАД ПОВЕРХНЕЮ планет (раніше з ядра — кораблі «виринали»
    // зсередини планети, «корабель в неправильному положенні»)
    const dir = new V3().subVectors(vB, vA).normalize();
    const offA = dir.clone().multiplyScalar((a.r || 60) + 30);
    const offB = dir.clone().multiplyScalar(-(b.r || 60) - 30);
    ship.from = vA.add(offA);
    ship.to = vB.add(offB);
    const d = ship.from.distanceTo(ship.to) || 1;
    ship.dur = d / ship.speed;
    ship.t = Math.random() * ship.dur;
    ship.hailed = false;
  }

  // ---------------- ПІРАТИ ----------------
  spawnPirates(count, nearPos, silent = false) {
    for (let i = 0; i < count; i++) {
      const mesh = buildRaider(this.glow);
      const a = Math.random() * Math.PI * 2;
      const rr = 300 + Math.random() * 200;
      mesh.position.copy(nearPos).add(new V3(Math.cos(a) * rr, (Math.random() - 0.5) * 140, Math.sin(a) * rr));
      this.w.worldGroup.add(mesh);
      const hpMax = 60 + (this.w.nearPlanetDanger?.() ?? 2) * 18;
      this.enemies.push({
        mesh, hp: hpMax, hpMax, speed: 15 + Math.random() * 7,
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        fireCd: 1.2 + Math.random(), flash: 0,
      });
    }
    if (count > 0 && !silent) toast('ПІРАТСЬКИЙ РЕЙД — ЧЕРВОНІ МАЯКИ НА ГОРИЗОНТІ · ВОГОНЬ [ПРОБІЛ / F]', 3600, 'bad');
    else if (count > 0 && !this._warPackWarned) {
      this._warPackWarned = true;
      toast('ФРОНТ ПІРАТІВ БЕЛЛУМА — РЕЙДЕРИ АТУЮВАЛИ ТВОЙ СЕКТОР · ВОГОНЬ [ПРОБІЛ / F]', 4200, 'bad');
    }
  }

  clearEnemies() {
    // v28: пірати — процедурні моделі: звільняємо GPU-буфери, а не тільки remove
    for (const e of this.enemies) { this.w.worldGroup.remove(e.mesh); disposeGroup(e.mesh); }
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
    // v30: приціл із РОЗКИДОМ — не кожна черга пірата досягає цілі
    const SPREAD = 30;
    const dir = new V3(
      this.w.shipPos.x - from.x + (Math.random() - 0.5) * SPREAD,
      this.w.shipPos.y - from.y + (Math.random() - 0.5) * SPREAD * 0.7,
      this.w.shipPos.z - from.z + (Math.random() - 0.5) * SPREAD
    ).normalize();
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: '#ff5a4e', transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.scale.setScalar(3.4);
    sp.position.copy(from);
    this.w.scene.add(sp);
    this.lasers.push({
      s: sp, vel: dir.multiplyScalar(130).addScaledVector(this.w.shipVel, 0.55),
      // v30: урон знижено (7-11 → 4-6) — пірати не калічать, тільки тиснуть
      life: 2.6, dmg: 4 + Math.round(Math.random() * 2), hostile: true,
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
    // v28 ПЕРФОРМАНС: декоративні системи (дощ формул/матриці/розломи) —
    // 720-точкові CPU-цикли + needsUpdate щокадру, хоча видно їх лише
    // у своїх зонах. Гейтуємо відстанню до центру зони.
    if (this.matrixRain) {
      if (this._nearZone('logica', 1.3)) this.updateMatrixRain(dt);
    }
    // v24: формули навколо планет і поля формул
    if (this.formulaRings && this._nearZone('fractura', 1.35)) this.updateFormulaRings(dt, elapsed);
    if (this.formulaField) this.updateFormulaField(dt);
    // v26: галактика війни — розломи, мусор, обстріл планет
    if (this.warRifts && this._nearZone('bellum', 1.4)) this.updateWarRifts(dt, elapsed);
    // v30: Силентціум — моноліти пам'яті
    if (this.silMono && this._nearZone('silentium', 2.2)) this.updateMonoliths(dt, elapsed);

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
      ahead.y += Math.sin(Math.min(1, k + 0.01) * Math.PI) * 90;   // v23: ніс і по дузі
      t.mesh.position.copy(p);
      t.mesh.lookAt(ahead);
      // v23 ВИПРАВЛЕННЯ ПОЛОЖЕННЯ: ніс моделі в -Z, а lookAt цілиць +Z —
      // раніше кораблі летіли ХВОСТОМ уперед. Докрут на 180° — ніс по курсу.
      t.mesh.rotateY(Math.PI);
      const dp = w.shipPos.distanceTo(p);
      if (dp < 130 && !t.hailed && this.hailCd <= 0) {
        t.hailed = true;
        this.hailCd = 6;
        toast(`ПІЛОТ «${t.name}» (${t.nation}): «Чистих доріг, мандрівнику»`, 3400);
      }
    }

    // v22: мигаючі бортові вогні УСІХ кораблів (трафік + пірати)
    for (const t of this.traffic) updateNavLights(t.mesh.userData.navLights, elapsed);
    for (const e of this.enemies) updateNavLights(e.mesh.userData.navLights, elapsed);

    // v31 ПІРАТИ: одна ГРУПА (3 рейдери) за раз — без безкінченних хвиль.
    // Поки група жива, нових не спавнить; наступна група приходить
    // лише після довгої паузи. Раніше Беллум тискав хвилі по 3-6
    // щосек 6.5-12 і тримав до 9 одночасно — «їх більше і більше».
    this.warPackCd = (this.warPackCd || 0) - dt;
    const gal = this.currentGalaxy();
    if (gal && gal.id === 'bellum' && !w.jump && !this.docked) {
      if (this.enemies.length < 3 && this.warPackCd <= 0) {
        this.warPackCd = 25 + Math.random() * 20;
        this.spawnPirates(3, w.shipPos, true);
      }
    } else {
      this.roamCd -= dt;
      if (this.roamCd <= 0 && !w.jump && this.enemies.length === 0 && !this.docked) {
        this.roamCd = 22 + Math.random() * 16;
        const risky = gal && ['obscura', 'inferno', 'fractura'].includes(gal.id);
        if (risky ? Math.random() < 0.7 : Math.random() < 0.35) {
          this.spawnPirates(3, w.shipPos);
        }
      }
    }

    // бій
    this.updateCombat(dt);
  }

  // v28: чи гравець близько до центру зони галактики (гейт декоративних
  // систем — щоб CPU-цикли не крутились, коли їх ніхто не бачить)
  _nearZone(galId, mult = 1.3) {
    const g = GALAXIES.find(x => x.id === galId);
    if (!g) return true;
    const z = SPACE_ZONES[g.zone];
    const c = ZONE_CENTERS || (ZONE_CENTERS = SPACE_ZONES.map(q => new V3().fromArray(q.center)));
    return this.w.shipPos.distanceTo(c[z.index ?? SPACE_ZONES.indexOf(z)]) < z.radius * mult;
  }

  currentGalaxy() {
    // v28: раніше будувався новий Vector3 для всіх 13 зон ЩОКАДРУ —
    // центри кешуються один раз (SPACE_ZONES статичні)
    if (!ZONE_CENTERS) {
      ZONE_CENTERS = SPACE_ZONES.map(z => new V3().fromArray(z.center));
    }
    let best = null, bd = Infinity;
    for (const g of GALAXIES) {
      const c = ZONE_CENTERS[g.zone];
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
      // v23: ніс у -Z, lookAt цілиць +Z — пірат летів хвостом уперед; фікс
      e.mesh.rotateY(Math.PI);
      e.fireCd -= dt;
      if (e.fireCd <= 0 && d < 200) {
        e.fireCd = 2.3 + Math.random() * 1.4;   // v30: рідші постріли — бій триваліший, але м'якший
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
      // v28 ФІКС: безумовний questProgress('sq_mord', 1) писав у квест,
      // прив'язаний до inferno_mord, з КОСМОСУ будь-якого сектора; а
      // nq3 писав у G.quests.side, якого не існує → НАСА стояла. Тепер:
      // лінк НАСА — через nasaProgress (кіл-квест агентства «у секторі»).
      nasaProgress(1);
      toast(`ПІРАТА ЗБИТО — +${coins} монет`, 2400, 'good');
      save();
      Bus.emit('state-changed');
      // v28: піат мав процедурну модель (buildFleetShip) — без dispose
      // GPU-буфери тікали на кожну смерть (рейди спавнять піратів вічно)
      disposeGroup(e.mesh);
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
