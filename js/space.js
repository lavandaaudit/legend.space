// ============================================================
// LEGENDA SPACE — КОСМОС
// Космос = ТОЧНИЙ порт нашого всесвіту SPACE-STUDIES: ті самі
// зони й палітри, та сама туманність, зорі, галактики, сонце
// і місяць, павутина, потік часу, сяйво й метеори. НІЧОГО НЕ
// ЗМІНЕНО — це наш стиль, наші кольори, наше все.
// Ігровий шар: LEGEND-01, польот, стрибки, кристалічні поля
// (світло замість полігонального каміння) і посадка на 54 світи.
// Головні світи галактик — самі тіла космосу SPACE-STUDIES.
// ============================================================
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { ColorZones } from './world/ColorZones.js';
import { Starfield } from './world/Starfield.js';
import { Nebula } from './world/Nebula.js';
import { NebulaeReal } from './world/NebulaeReal.js';
import { GalaxyFX } from './world/GalaxyFX.js';
import { Environment, planetTexture, dressPlanet } from './world/Environment.js';
import { Sun } from './world/Sun.js';
import { CosmicWeb } from './world/CosmicWeb.js';
import { TimeFlow } from './world/TimeFlow.js';
import { SkyFX } from './world/SkyFX.js';
import { CosmicEvents } from './world/CosmicEvents.js';
import { WORLD, GALAXIES, PLANETS, ASTEROID_BELTS, SPACE_ZONES, SPAWN, EARTH_ID } from './data.js';
import { G, Bus, planetById, planetPos, fuelCost, shipFuelMax, shipEngineBonus, shipHullMax, addXp, addInv, save } from './systems.js';
import { prompt, toast, TouchState, panelOpen, dialogOpen, hudSpeed } from './ui.js';
import { SpaceExtras } from './space-extras.js';
import { loadGLTF, tintObject } from './space-extras.js';
import { addNavLights, updateNavLights } from './space-extras.js';
import { buildFleetShip, SHIP_MODEL_TO_DESIGN, FLEET_PAINTS, FLEET_DESIGNS, disposeGroup } from './fleet3d.js';
import { Cockpit } from './cockpit.js';
import { SHIPS, NATION_TINT } from './data.js';
import { shipGLTF } from './shipfiles.js';

const V3 = THREE.Vector3;

// ---------- детермінований ГВЧ (тільки для ігрових доповнень) ----------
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

function midpoint(a, b, liftK = 1, liftY = 0) {
  return [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2 * liftK + liftY,
    (a[2] + b[2]) / 2,
  ];
}

const TEX_DIR = 'assets/textures/';
const TEX_LOADER = new THREE.TextureLoader();
function upgradeToRealTexture(mat, file, aniso = 8) {
  if (!file) return;
  TEX_LOADER.load(
    TEX_DIR + file,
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
    this.atmosGlideCd = 0;      // v14: пауза між тостами атмосферного ковзання
    this.mouseNdc = { x: 0, y: 0 };
    this.keys = {};
    this.frozen = false;
    // ----- КАБІНА ВІД ПЕРШОЇ ОСОБИ -----
    this.cockpitMode = true;      // за замовчуванням летимо з кабіни
    this.cockpit = new Cockpit();
    this.roll = 0;                // м'який крен у бік повороту
    this.smX = 0; this.smY = 0;   // згладжене кермо (без ривків)
    this.boosting = false;
    this.nearestTimer = 0;
    this.nearestName = null;
    this.anim = [];
    this.planetMeshes = new Map();
    this.crystals = [];
    this.trail = [];
    this.trailCd = 0;
    this.thrusting = false;
    this.built = false;
    this.activityTimer = 0;
    this.extras = new SpaceExtras(this);
    this.dmgFlash = 0;
    this.touchFire = false;
    this.shipModelGroup = null;
    // ----- АВТОПІЛОТ (мандруй і насолоджуйся космосом) -----
    this.autopilot = false;
    this.apTarget = null;       // планета-ціль {id, name, r, ...}
    this.apPhase = 'course';    // course → orbit
    this.apWarnCd = 0;          // cooldown попередження про перешкоду
    // v19: ВІЛЬНИЙ ОГЛЯД під час автопілота — кермо обертає КАМЕРУ навколо
    // корабля, а не сам корабель (корабель веде автопілот)
    this.apLookYaw = 0;         // горизонтальний огляд (рад)
    this.apLookPitch = 0;       // вертикальний огляд (рад)
  }

  // ---------------- побудова світу ----------------
  init(canvas, onProgress = () => {}) {
    const renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;   // як у SPACE-STUDIES
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(new THREE.Color(SPACE_ZONES[0].palette.fog), CONFIG.fog.density);
    scene.background = new THREE.Color('#0b0704');
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(
      CONFIG.camera.fov, window.innerWidth / window.innerHeight,
      CONFIG.camera.near, CONFIG.camera.far
    );
    camera.position.fromArray(SPAWN.position);
    camera.lookAt(new THREE.Vector3().fromArray(SPAWN.look_at));
    this.camera = camera;
    // камера в сцені: на неї кріпиться кабіна (діти камери малюються разом з нею)
    scene.add(camera);

    // ---- групи: недосяжні небеса + світ ----
    const skyGroup = new THREE.Group();   // прикута до камери — сонце не наздоженеш
    const worldGroup = new THREE.Group();
    scene.add(skyGroup, worldGroup);
    this.skyGroup = skyGroup;
    this.worldGroup = worldGroup;

    this.glow = glowTexture();

    // ---- палітри зон (наші кольори SPACE-STUDIES) ----
    this.zoneSys = new ColorZones(SPACE_ZONES);
    this.zones = SPACE_ZONES;

    // ---- ВСЕСВІТ (точний конвеєр SPACE-STUDIES) ----
    const collection = { zones: SPACE_ZONES, spawn: { position: SPAWN.position }, rifts: [] };
    this.environment = new Environment(worldGroup, collection);
    onProgress(0.22, 'ПЛАНЕТИ КОСМОСУ SPACE-STUDIES');

    //verdant: зона 2 у космосі без тіла — будуємо головний світ тим самим рецептом
    this.buildEmeraldWorld();

    // v24: головні світи НОВИХ галактик X–XIII (Беллум, Логіка, Карпатія,
    // Силентціум) — без цього виправлення планети алгоритмів не видно в космосі
    this.buildNewGalaxyWorlds();

    // головні світи гри = тіла космосу (позиції беруться зі збудованих мешів)
    this.bindMainWorlds();
    onProgress(0.4, 'ДЕВ’ЯТЬ ГАЛАКТИК НАШОГО СТИЛЮ');

    const sun = new Sun(skyGroup);
    this.sun = sun;

    const galaxyFX = new GalaxyFX(worldGroup, SPACE_ZONES);
    this.galaxyFX = galaxyFX;

    const starfield = new Starfield(skyGroup, worldGroup);
    this.starfield = starfield;

    // газ обіймає кожен світ гри — так само щільно, як обіймав кожну картину
    const pathPoints = SPACE_ZONES.map(z => z.center);
    const stations = PLANETS
      .filter(p => !p.hidden)
      .map(p => ({ position: [p.pos.x, p.pos.y, p.pos.z], zone: p.zone ?? 0, r: p.r }));
    const nebula = new Nebula(worldGroup, SPACE_ZONES, pathPoints, stations);
    this.nebula = nebula;
    onProgress(0.58, 'ГАЗ І ТУМАННОСТІ НАШОГО КОСМОСУ');

    // v15: ВЕЛИКІ ТУМАННОСТІ ГЛИБОКОГО КОСМОСУ — Стовпи Творіння,
    // Крабоподібна, Космічні скелі, Вуаль, Лагуна. Великі, далекі,
    // кінематографічні — деталі у world/NebulaeReal.js
    const nebulaeReal = new NebulaeReal(worldGroup);
    this.nebulaeReal = nebulaeReal;
    onProgress(0.62, 'ВЕЛИКІ ТУМАННОСТІ ГЛИБОКОГО КОСМОСУ');

    const zoneCenters = SPACE_ZONES.map(z => new THREE.Vector3().fromArray(z.center));
    const timeFlow = new TimeFlow(worldGroup, zoneCenters);
    this.timeFlow = timeFlow;

    const skyFX = new SkyFX(worldGroup, SPACE_ZONES);
    this.skyFX = skyFX;

    const webCenter = midpoint(SPACE_ZONES[0].center, SPACE_ZONES[1].center, 1.15, 120);
    const cosmicWeb = new CosmicWeb(worldGroup, webCenter);
    this.cosmicWeb = cosmicWeb;
    onProgress(0.7, 'ПАВУТИНА І ПОТІК ЧАСУ');

    // ---- світло (як у SPACE-STUDIES) ----
    this.ambient = new THREE.AmbientLight(0xffffff, 0.35);   // термінатор: сонце — головне джерело
    scene.add(this.ambient);
    this.hemi = new THREE.HemisphereLight(0x8899bb, 0x201408, 0.3);
    scene.add(this.hemi);
    this.camLight = new THREE.PointLight(0xffffff, 80, 240, 2);
    scene.add(this.camLight);

    // ---- прихована Земля (нижче площини галактик) ----
    this.buildHiddenEarth(worldGroup);

    // ---- інші світи гри — тим самим рецептом планет SPACE-STUDIES ----
    this.buildGamePlanets(worldGroup);
    onProgress(0.8, '54 СВІТИ ЛЕГЕНДИ');

    // ---- кристалічні поля (світло замість полігонального каміння) ----
    this.buildCrystalFields(worldGroup);
    onProgress(0.86, 'КРИСТАЛІЧНІ ПОЛЯ');

    // ---- пил біля корабля (відчуття швидкості) ----
    this.buildDust(worldGroup);

    // ---- РОЗШИРЕНИЙ КОСМОС: станції, чорні діри, шторми, трафік ----
    this.extras.build(worldGroup);

    // ---- ЖИВІ ПОДІЇ КОСМОСУ (v5): комети з хвостами + метеорні потоки ----
    this.cosmicEvents = new CosmicEvents(worldGroup, SPACE_ZONES, this.glow);

    // ---- корабель ----
    this.buildShip(worldGroup);
    onProgress(0.95, 'ГОТУЄМО LEGEND-01');

    // ---- кабіна пілота (приборна дошка від першої особи) ----
    this.cockpit.build(camera);
    onProgress(0.97, 'КАБІНА ПІЛОТА');

    this.bindInput();

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.built = true;
  }

  // ---------------- verdant: головний світ зони 2 ----------------
  // У космосі SPACE-STUDIES зона EMERALD без тіла; для гри будуємо
  // планету тим САМИМ рецептом, що й Environment.buildPlanets.
  buildEmeraldWorld() {
    const g = GALAXIES.find(x => x.id === 'verdant');
    const z = SPACE_ZONES[g.zone];
    const rnd = mulberry(20261222);
    const center = new THREE.Vector3().fromArray(z.center);
    const prev = new THREE.Vector3().fromArray(SPACE_ZONES[g.zone - 1].center);
    const approach = center.clone().sub(prev).normalize();

    const geo = new THREE.SphereGeometry(g.mainR, 64, 48);
    const tex = planetTexture(g.mainHueA, g.mainHueB, g.mainBanded);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: new THREE.Color(z.palette.light),
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05,
      roughness: 0.82, metalness: 0.02,
    });
    const planet = new THREE.Mesh(geo, mat);
    const a = Math.atan2(approach.x, approach.z) + 1 * (1.15 + rnd() * 0.7);
    const d = 260 + rnd() * 130;
    planet.position.set(
      center.x + Math.sin(a) * d,
      center.y - 50 - rnd() * 90,
      center.z + Math.cos(a) * d
    );
    this.worldGroup.add(planet);
    this.environment.anim.push({ obj: planet, fn: (t, dt) => { planet.rotation.y += dt * 0.02; } });

    // атмосфера + кінотуманність без ореолу
    dressPlanet(this.worldGroup, planet, g.mainR, g.mainHueA, g.mainHueB, this.environment.glow, this.environment.anim, 91);

    this.environment.planetList.push({ mesh: planet, zone: g.zone, r: g.mainR });
  }

  // ---------------- головні світи гри = тіла космосу ----------------
  bindMainWorlds() {
    for (const entry of this.environment.planetList) {
      const gal = GALAXIES.find(g => g.zone === entry.zone);
      if (!gal) continue;
      const p = PLANETS.find(pl => pl.main && pl.galaxy === gal.id);
      if (!p) continue;
      p.pos = { x: entry.mesh.position.x, y: entry.mesh.position.y, z: entry.mesh.position.z };
      p.r = entry.r;
      this.planetMeshes.set(p.id, entry.mesh);
    }
  }

  // ---------------- v24: головні світи НОВИХ галактик (X–XIII) ----------------
  // Беллум (9), Логіка (10), Карпатія (11), Силентціум (12) — той самий
  // рецепт, що й Environment.buildPlanets/buildEmeraldWorld: раніше ці
  // чотири планети НЕ БУДУВАЛИСЬ у космосі взагалі (лише дані в data.js).
  buildNewGalaxyWorlds() {
    const rnd = mulberry(20261223);
    for (const g of GALAXIES) {
      if (g.zone < 9) continue;
      const z = SPACE_ZONES[g.zone];
      const prev = SPACE_ZONES[g.zone - 1];
      const center = new THREE.Vector3().fromArray(z.center);
      const approach = center.clone().sub(new THREE.Vector3().fromArray(prev.center)).normalize();
      const geo = new THREE.SphereGeometry(g.mainR, 64, 48);
      const tex = planetTexture(g.mainHueA, g.mainHueB, g.mainBanded);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: new THREE.Color(z.palette.light),
        emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05,
        roughness: 0.82, metalness: 0.02,
      });
      upgradeToRealTexture(mat, g.mainTex);   // реальна текстура, якщо є
      const planet = new THREE.Mesh(geo, mat);
      const a = Math.atan2(approach.x, approach.z) + 1 * (1.15 + rnd() * 0.7);
      const d = 260 + rnd() * 130;
      planet.position.set(
        center.x + Math.sin(a) * d,
        center.y - 50 - rnd() * 90,
        center.z + Math.cos(a) * d
      );
      this.worldGroup.add(planet);
      this.environment.anim.push({ obj: planet, fn: (t, dt) => { planet.rotation.y += dt * 0.02; } });
      // атмосфера + кінотуманність без ореолу
      dressPlanet(this.worldGroup, planet, g.mainR, g.mainHueA, g.mainHueB, this.environment.glow, this.environment.anim, 91 + g.zone);
      this.environment.planetList.push({ mesh: planet, zone: g.zone, r: g.mainR });
    }
  }

  // ---------------- прихована Земля ----------------
  buildHiddenEarth(parent) {
    const earth = PLANETS.find(p => p.id === EARTH_ID);
    if (!earth) return;
    const geo = new THREE.SphereGeometry(earth.r, 64, 48);
    const tex = planetTexture(190, 210, false);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: new THREE.Color('#cfe8ff'),
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05,
      roughness: 0.82, metalness: 0.02,
    });
    upgradeToRealTexture(mat, '2k_earth_daymap.jpg');
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(earth.pos.x, earth.pos.y, earth.pos.z);
    parent.add(mesh);
    this.anim.push({ fn: (t, dt) => { mesh.rotation.y += dt * 0.02; } });
    this.planetMeshes.set(earth.id, mesh);

    dressPlanet(parent, mesh, earth.r, 190, 210, this.glow, this.anim, 77);

    if (earth.moons) this.buildSmallMoon(mesh, earth.r, 0);
  }

  // ---------------- решта світів гри: рецепт планет SPACE-STUDIES ----------------
  buildGamePlanets(parent) {
    const rnd = mulberry(20261220);
    const mains = new Set(PLANETS.filter(p => p.main).map(p => p.id));
    for (const p of PLANETS) {
      if (mains.has(p.id)) continue;          // головні вже збудував космос
      const gal = GALAXIES.find(g => g.id === p.galaxy);
      const z = gal ? SPACE_ZONES[gal.zone] : null;
      const pos = p.pos;

      const nebHue = z ? new THREE.Color(z.palette.nebA).getHSL({ h: 0, s: 0, l: 0 }).h * 360 : 200;
      const tex = planetTexture(nebHue - 14, nebHue + 8, p.type === 'gas');
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: new THREE.Color(z ? z.palette.light : p.tint),
        emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05,
        roughness: 0.82, metalness: 0.02,
      });
      upgradeToRealTexture(mat, p.tex);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.r, 48, 32), mat);
      mesh.position.set(pos.x, pos.y, pos.z);
      mesh.userData.type = p.type;   // для кілець/сяйв у dressPlanet
      parent.add(mesh);
      this.planetMeshes.set(p.id, mesh);
      this.anim.push({ fn: (t, dt) => { mesh.rotation.y += dt * 0.02; } });

      // атмосфера + кінотуманність без ореолу
      dressPlanet(parent, mesh, p.r, nebHue - 14, nebHue + 8, this.glow, this.anim, (p.r * 13 + pos.x) | 0);

      for (let m = 0; m < p.moons; m++) this.buildSmallMoon(mesh, p.r, m);
    }
  }

  // супутник у рецепті Environment.buildMoon (кратерований, повільна орбіта)
  buildSmallMoon(planet, planetR, idx) {
    const geo = new THREE.SphereGeometry(planetR * 0.16, 40, 28);
    const tex = planetTexture(215, 225, false);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.06,
      roughness: 0.95, metalness: 0,
    });
    upgradeToRealTexture(mat, '2k_moon.jpg');
    const moon = new THREE.Mesh(geo, mat);
    const pivot = new THREE.Group();
    pivot.rotation.set(
      (idx % 2 ? 1 : -1) * (0.18 + Math.random() * 0.14),
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.22
    );
    moon.position.x = planetR * 1.55;
    pivot.add(moon);
    pivot.position.copy(planet.position);
    this.worldGroup.add(pivot);
    this.anim.push({ fn: (t, dt) => { pivot.rotation.y += dt * 0.05; moon.rotation.y -= dt * 0.03; } });
  }

  // ---------------- кристалічні поля (замість каміння) ----------------
  buildCrystalFields(parent) {
    const rnd = mulberry(20261221);
    const coreGeo = new THREE.OctahedronGeometry(1, 0);
    for (const belt of ASTEROID_BELTS) {
      const gal = GALAXIES.find(g => g.id === belt.galaxy);
      if (!gal) continue;
      const z = SPACE_ZONES[gal.zone];
      const pal = gal.palette;
      for (let i = 0; i < belt.count; i++) {
        const a = belt.angleA + rnd() * (belt.angleB - belt.angleA);
        const orbit = belt.orbit + (rnd() - 0.5) * 170;
        const group = new THREE.Group();
        const col = new THREE.Color(i % 3 === 2 ? pal.light : pal.nebA);
        const mat = new THREE.MeshStandardMaterial({
          color: col, emissive: col, emissiveIntensity: 0.72,
          roughness: 0.22, metalness: 0.12, transparent: true, opacity: 0.92,
        });
        const n = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          const h = 5 + rnd() * 11;
          const m = new THREE.Mesh(coreGeo, mat);
          m.scale.set(1.5 + rnd() * 1.8, h, 1.5 + rnd() * 1.8);
          m.position.set((rnd() - 0.5) * 7, h * 0.35, (rnd() - 0.5) * 7);
          m.rotation.set((rnd() - 0.5) * 0.7, rnd() * 3, (rnd() - 0.5) * 0.7);
          group.add(m);
        }
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.glow, color: col, transparent: true, opacity: 0.42,
          blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        }));
        glow.scale.setScalar(24 + rnd() * 22);
        group.add(glow);
        group.position.set(
          z.center[0] + Math.cos(a) * orbit,
          z.center[1] + (rnd() - 0.5) * belt.ySpread,
          z.center[2] + Math.sin(a) * orbit
        );
        parent.add(group);
        this.crystals.push({
          mesh: group, alive: true, respawnAt: 0,
          home: group.position.clone(), spin: 0.25 + rnd() * 0.5,
          phase: rnd() * Math.PI * 2,
        });
        this.anim.push({ fn: (t, dt) => { glow.material.opacity = 0.3 + Math.sin(t * 0.7 + group.position.x * 0.01) * 0.14; } });
      }
    }
  }

  // ---------------- пил біля корабля ----------------
  buildDust(parent) {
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
      color: 0xbfcfe8, size: 2.0, sizeAttenuation: true, map: this.glow,
      transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.dust = new THREE.Points(g, m);
    this.dust.frustumCulled = false;
    parent.add(this.dust);
    this.dustBox = 600;
  }

  // ---------------- КОРАБЕЛЬ (флот v3 — плавні обводи) ----------------
  buildShip(scene) {
    const ship = new THREE.Group();

    // шлейф двигуна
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

    scene.add(ship);
    this.ship = ship;
    // візуал: процедурний флот (легкий стартовий або куплений корабель)
    this.setShipVisual(G.ship.model || 'legend01');
    // v22: бортові мигаючі вогні LEGEND-01 (червоний/зелений/строб) —
    // живуть на ship, а не на modelGroup — переживають підміну моделі
    this.heroNav = addNavLights(this.ship, this.glow, { inv: 1, beacon: true, beaconColor: '#57d0ff' });
    // справжні GLB-моделі (Sketchfab) — підхоплюються, якщо файли на місці
    shipGLTF.preload();
  }

  // встановити візуал корабля з процедурного флоту (плавні обводи)
  setShipVisual(shipId) {
    if (!this.ship) return;
    const meta = SHIPS.find(s => s.id === shipId);
    // v28 ФІКС: G.ship.model зберігає SHIPS.id ('bob','aurora','orion3'…),
    // а SHIP_MODEL_TO_DESIGN був проключений на model-назви ('Bob','Aurora'…):
    // 25 із 26 кораблів провалювались у фолбек FLEET_DESIGNS.legend01 —
    // весь куплений флот літав корпусом LEGEND-01. Тепер дивимось meta.model.
    const designId = meta
      ? (SHIP_MODEL_TO_DESIGN[meta.model || shipId] || meta.model || 'legend01')
      : (SHIP_MODEL_TO_DESIGN[shipId] || shipId);
    const oldGroup = this.shipModelGroup;
    if (oldGroup) {
      this.ship.remove(oldGroup);
      // v28: звільняємо GPU-буфери процедурної моделі; GLB-клони шарять
      // геометрію з шаблоном — їх диспозити НЕ можна (зламає наступний клон)
      if (this._shipModelIsProc) disposeGroup(oldGroup);
      this.shipModelGroup = null;
    }
    const tint = meta ? (NATION_TINT[meta.nation] || null) : null;
    const model = buildFleetShip(designId, { tint });
    this._shipModelIsProc = true;
    this.ship.add(model);
    this.shipModelGroup = model;

    // GLB-модель гравця («Second Hand Star Fighter») — ЛИШЕ для LEGEND-01.
    // v28 фікс: раніше GLB-заміна накочувалась на КОЖЕН корабель — щойно
    // куплений «Тиран-Прайм» перетворювався на начинку героя.
    if (shipId === 'legend01') {
      shipGLTF.onTemplates('hero', (tpls) => {
        if (!this.shipModelGroup) return;
        this.shipModelGroup.clear();
        const inst = tpls[0].clone(true);
        this._shipModelIsProc = false;   // клон шарить геометрію шаблона
        this.shipModelGroup.add(inst);
        const bb = new THREE.Box3().setFromObject(this.shipModelGroup);
        const len = (bb.max.z - bb.min.z) || 6;
        this.engineGlow.position.set(0, 0, bb.max.z + len * 0.06);
        this.engineGlow.scale.setScalar(Math.max(1.8, len * 0.28));
      });
    }

    // світло двигуна: колір лівреї + позиція за кормою дизайну
    const paintKey = FLEET_DESIGNS[designId]?.paint || 'Терранський Союз';
    const engColor = (FLEET_PAINTS[paintKey] || FLEET_PAINTS['Терранський Союз']).engine;
    const mul = FLEET_DESIGNS[designId]?.scaleMul || 0.62;
    const rearZ = ((FLEET_DESIGNS[designId]?.hull.len || 8.6) * 0.5 + 1.1) * mul;
    if (!this.engineGlow) {
      this.engineGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      this.ship.add(this.engineGlow);
    }
    this.engineGlow.material.color.set(engColor);
    this.engineGlow.position.set(0, 0, rearZ);
    this.engineGlow.scale.setScalar(2.2 * mul * 1.6);
  }

  // заміна 3D-моделі корабля (сумісність: тепер — процедурний флот)
  applyShipModel(shipId) {
    this.setShipVisual(shipId || 'legend01');
    const meta = SHIPS.find(s => s.id === shipId);
    if (meta) toast(`КОРАБЕЛЬ: ${meta.name} · ${meta.nation}`, 3200, 'good');
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      // V — перемикання виду: кабіна (перша особа) / корабель ззаду
      if (e.code === 'KeyV' && !e.repeat && G.loc.mode === 'space' && !panelOpen() && !dialogOpen()) {
        this.cockpitMode = !this.cockpitMode;
        toast(this.cockpitMode ? 'ВИД: КАБІНА ПІЛОТА (перша особа)' : 'ВИД: КОРАБЕЛЬ ЗОВНІ', 2600);
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('mousemove', (e) => {
      this.mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouseNdc.y = (e.clientY / window.innerHeight) * 2 - 1;
    });

    // ---- v17: КОМП — клік/тап по планеті відкриває досьє ----
    // Працює і мишкою, і пальцем (pointer events). Тап = короткий
    // дотик без руху — рухи керма/джойстика не спрацьовують.
    const raycaster = new THREE.Raycaster();
    const tapNdc = new THREE.Vector2();
    let downX = 0, downY = 0, downT = 0;
    const isUiTarget = (t) => t && t.closest &&
      t.closest('button, #joystick, #panel, #dialog, #menu, #modal, #music-widget, #planet-info, #touch-ui .tbtn, #touch-ui .tbtn-sm');
    window.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      if (isUiTarget(e.target)) return;
      downX = e.clientX; downY = e.clientY; downT = performance.now();
    }, { passive: true });
    window.addEventListener('pointerup', (e) => {
      if (e.button !== 0 || !e.isPrimary || !this.built) return;
      if (isUiTarget(e.target)) return;
      if (G.loc.mode !== 'space') return;
      // тап: коротко і без перетягування
      const dt = performance.now() - downT;
      const dd = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dt > 600 || dd > 14) return;
      tapNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      tapNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(tapNdc, this.camera);
      // найближча планета під пальцем/курсором
      let bestId = null, bestD = Infinity;
      for (const [id, mesh] of this.planetMeshes) {
        if (!mesh.visible) continue;
        const hits = raycaster.intersectObject(mesh, false);
        if (hits.length && hits[0].distance < bestD) { bestD = hits[0].distance; bestId = id; }
      }
      if (bestId) {
        const p = planetById(bestId);
        if (p) {
          const dist = Math.hypot(
            this.shipPos.x - p.pos.x, this.shipPos.y - p.pos.y, this.shipPos.z - p.pos.z
          );
          Bus.emit('planet-info', { id: bestId, dist });
        }
      } else {
        Bus.emit('planet-info-close');   // тап по порожнечі — ховаємо досьє
      }
    }, { passive: true });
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
    this.roll = 0;
    this.smX = 0; this.smY = 0;
    // прибуття — автопілот завершив маршрут
    if (this.autopilot) this.toggleAutopilot(false);
    if (this.ship) this.ship.position.copy(this.shipPos);
  }

  spawnDefault() {
    this.placeNearPlanet('vesper_nova', 3.8);
    this.shipVel.set(0, 0, 0);
    this.yaw += 0.12;
    this.pitch = 0.05;
  }

  // ---------------- автопілот — ПОВІЛЬНИЙ, КІНЕМАТОГРАФІЧНИЙ ----------------
  startJump(planetId) {
    const p = planetById(planetId);
    if (!p || this.jump) return false;
    if (G.loc.mode !== 'space') {
      toast('СПЕРШУ ЗЛЕТІТЬ З ПОВЕРХНІ — автопілот працює тільки в космосі', 3600, 'warn');
      return false;
    }
    if (this.extras.docked) this.extras.undock();
    if (p.hidden && !G.quests.earthUnlocked) {
      toast('КООРДИНАТИ ЗЕМЛІ ПРИХОВАНІ — завершіть шлях Зоряних Ключів', 3600, 'warn');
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
    // ПОВІЛЬНИЙ автопілот: сотні одиниць у секунду замість тисяч —
    // щоб встигнути насолодитись музикою й красою пустоти
    const dur = THREE.MathUtils.clamp(dist / 380, 24, 200);
    // події маршруту: від піратів до астероїдів, дір чорних і кислотних дощів
    const events = [];
    const hasBH = this.extras.blackHoles.some(bh => {
      const mid = new V3().lerpVectors(from, to, 0.5);
      return mid.distanceTo(bh.pos) < bh.pull * 1.6;
    });
    const pool = hasBH ? ['gravity', 'pirates', 'quiet', 'asteroids'] : ['pirates', 'asteroids', 'storm', 'hail', 'quiet'];
    const pick = () => pool[Math.floor(Math.random() * pool.length)];
    events.push({ at: 0.32, type: pick(), done: false });
    if (dur > 50) events.push({ at: 0.64, type: pick(), done: false });
    if (dur > 100) events.push({ at: 0.86, type: 'quiet', done: false });
    this.jump = { from, to, t: 0, dur, planetId, target, events, scenic: 0 };
    G.stats.jumps++;
    const warp = document.getElementById('warp');
    warp.classList.add('show');
    setTimeout(() => warp.classList.remove('show'), 900);
    toast(`АВТОПІЛОТ: КУРС НА ${p.name} · ${Math.round(dur)} С — УВІМКНІТЬ МУЗИКУ І ВІДПОЧИВАЙТЕ`, 5200);
    save();
    return true;
  }

  emergencyJump() {
    // v28 ФІКС: аварійний стрибок не відстиковував корабель — після нього
    // extras.docked вказував на стару станцію: тяга мертва, [E] відкриває
    // меню станції за сотні юнітів від неї. Та сама логіка, що в startJump.
    if (this.extras && this.extras.docked) this.extras.undock();
    if (G.player.credits < 250) { toast('АВАРІЙНИЙ СТРИБОК КОШТУЄ 250 МОНЕТ', 3000, 'warn'); return; }
    G.player.credits -= 250;
    let best = null, bd = Infinity;
    for (const p of PLANETS) {
      if (p.hidden && !G.quests.earthUnlocked) continue;
      const pos = p.pos;   // v28: без O(n).find (planetPos повертав p.pos)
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
    if (G.loc.mode !== 'space') return;
    // станції: стикування / відстикування — перший приоритет
    const ex = this.extras.interactE();
    if (ex) return;
    if (this.jump) return;
    let nearP = null, nd = Infinity;
    for (const p of PLANETS) {
      const pos = p.pos;   // v28: без O(n).find (planetPos повертав p.pos)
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
    for (const c of this.crystals) {
      if (!c.alive) continue;
      const d = this.shipPos.distanceTo(c.mesh.position);
      if (d < rd) { rd = d; rock = c; }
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
    if (active) this.updateApHud();

    // ======= КОСМОС SPACE-STUDIES — точний цикл нашого всесвіту =======
    // небеса прикуті до камери: сонце не наздоженеш
    this.skyGroup.position.copy(this.camera.position);
    this.camLight.position.copy(this.camera.position);
    this.camLight.color.copy(this.zoneSys.blended.light);

    // палітри зон: туман, фон, світло
    const palette = this.zoneSys.update(this.camera.position);
    const bg = this._bg || (this._bg = new THREE.Color());
    this.scene.fog.color.copy(palette.fog);
    bg.copy(palette.fog).multiplyScalar(0.5);
    this.scene.background.copy(bg);
    this.ambient.color.copy(palette.ambient);
    this.hemi.color.copy(palette.light);
    this.hemi.groundColor.copy(palette.ambient);

    // живий космос: зорі, газ, галактики, планети,
    // сонце, павутина, ріка часу, сяйво й метеори
    this.starfield.update(elapsed, dt, palette);
    this.nebula.update(elapsed, dt, this.camera.position);
    this.nebulaeReal.update(elapsed, dt, this.camera.position);   // v30: camPos для живого дощу
    this.galaxyFX.update(elapsed, dt);
    this.environment.update(elapsed, dt, palette);
    this.sun.update(dt, elapsed, this.camera.position);
    this.cosmicWeb.update(elapsed, dt);
    this.timeFlow.update(elapsed, dt, palette);
    this.skyFX.update(elapsed, dt, this.camera);
    // комети й метеорні потоки живуть і в меню — космос завжди дихає
    this.cosmicEvents.update(elapsed, dt, this.shipPos);

    // сонячна активність тихо дихає (без штормів)
    this.activityTimer -= dt;
    if (this.activityTimer <= 0) {
      this.activityTimer = 2.5;
      this.sun.setActivity(1.6 + Math.sin(elapsed * 0.045) * 0.5, false);
    }

    // ======= ігровий шар =======
    for (const a of this.anim) a.fn(elapsed, dt);

    // кристалічні поля: повільне обертання й дихання (рух космосу)
    for (const c of this.crystals) {
      if (!c.alive) {
        if (performance.now() > c.respawnAt) { c.alive = true; c.mesh.visible = true; c.mesh.position.copy(c.home); }
        continue;
      }
      c.mesh.rotation.y += dt * c.spin * 0.4;
      c.mesh.position.y = c.home.y + Math.sin(elapsed * 0.4 + c.phase) * 3.5;
    }

    if (active) {
      if (this.jump) this.updateJump(dt);
      else this.updateFlight(dt);
      // РОЗШИРЕНИЙ КОСМОС: станції/шторми/діри/трафік/бій
      // v28 ФІКС: у меню (frozen) простріли/діри/шторми продовжували бити
      // корабель (на 25% швидкості). На паузі розширений космос спить.
      if (!this.frozen) this.extras.update(dt, elapsed);
      // ВИД: кабіна від першої особи (за замовленням) або корабель ззаду [V]
      if (this.cockpitMode) this.updateCockpit(dt);
      else this.updateCamera(dt);
      this.updatePrompts();
      this.updateDust(dt);
      if (!this.cockpitMode) this.updateTrail(dt);   // шлейф видно лише ззовні
      // живі дані на приборній дошці — ТІЛЬКИ коли кабіна видима.
      // v28: у зовнішньому виді прибирайка невидима, а updateCockpitData
      // алокував об'єкт даних щокадру і гнав 10 Гц канваси задарма.
      if (this.cockpitMode) this.updateCockpitData(dt);
      if (this._lastCockpitMode !== this.cockpitMode) {
        this._lastCockpitMode = this.cockpitMode;
        document.body.classList.toggle('in-cockpit', this.cockpitMode);
      }
      // червона спалах на пошкодження — DOM пишемо лише при переході 0↔світло
      this.dmgFlash = Math.max(0, this.dmgFlash - dt * 1.4);
      const fl = Math.min(0.55, this.dmgFlash);
      const on = fl > 0.02;
      if (on !== this._flashOn || (on && Math.abs(fl - (this._lastFl || 0)) > 0.08)) {
        this._flashOn = on;
        this._lastFl = fl;
        if (!this._flashEl) this._flashEl = document.getElementById('dmg-flash');
        if (this._flashEl) this._flashEl.style.opacity = on ? fl : 0;
      }
      // v30: важке пошкодження корпусу — тріщини й глічі на склі
      this.updateHullDamageFx();
    } else {
      // фон меню: корабель м'яко висить біля точки старту
      if (this.ship) this.ship.position.copy(this.shipPos);
    }

    // видимість: у кабіні корпус корабля прихований, у меню — видно корабель
    const cockpitOn = active && this.cockpitMode;
    if (this.cockpit) this.cockpit.setVisible(cockpitOn);
    if (this.ship) {
      this.ship.visible = !cockpitOn;
      this.ship.position.copy(this.shipPos);
      this.ship.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');
      // v22: мигаючі бортові вогні LEGEND-01
      updateNavLights(this.heroNav, elapsed);
      if (this.engineGlow) {
        this.engineGlow.visible = !cockpitOn;
        this.engineGlow.material.opacity = active
          ? (this.thrusting ? 0.95 : 0.45) + Math.sin(elapsed * 22) * 0.06
          : 0.4;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  // ---------------- КАБІНА: камера від першої особи ----------------
  updateCockpit(dt) {
    // око пілота: трохи вище й попереду центру корпусу
    const fwd = new V3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    const eye = new V3().copy(this.shipPos)
      .addScaledVector(fwd, 1.1)
      .add(new V3(0, 1.55, 0));
    this.camera.position.copy(eye);
    // обертання м'яке: кабіна слідкує за курсом з відчутною мікрозатримкою — без ривків
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ'));
    // v19: ВІЛЬНИЙ ОГЛЯД автопілота — камера довертає кут огляду гравця
    if (Math.abs(this.apLookYaw) > 0.002 || Math.abs(this.apLookPitch) > 0.002) {
      const lookQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.apLookPitch, this.apLookYaw, 0, 'YXZ'));
      q.multiply(lookQ);
    }
    this.camera.quaternion.slerp(q, 1 - Math.exp(-dt * 6.5));
    // легке розширення кута огляду на форсажі — відчуття прискорення
    const targetFov = CONFIG.camera.fov + (this.boosting ? 5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-dt * 3));
      this.camera.updateProjectionMatrix();
    }
  }

  // ---------------- дані на приборну дошку ----------------
  updateCockpitData(dt) {
    if (!this.cockpit || !this.cockpit.built) return;
    this.nearestTimer -= dt;
    if (this.nearestTimer <= 0 || !this.nearestName) {
      this.nearestTimer = 0.5;
      let nd = Infinity, name = '—';
      for (const p of PLANETS) {
        const pos = p.pos;   // v28: без O(n).find (planetPos повертав p.pos)
        const dd = Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z);
        if (dd < nd) { nd = dd; name = p.name; }
      }
      this.nearestName = name;
    }
    // v14: стан сигнальних ламп — АТАКА (пірати), БУРЯ (кислотні хмари,
    // чорні діри поруч), СПОКІЙ (все тихо)
    const hostiles = this.extras.enemies.length;
    const stormNear = !this.extras.docked && this.extras.storms.some(s => this.shipPos.distanceTo(s.pos) < s.r * 1.3);
    const bhNear = this.extras.blackHoles.some(b => this.shipPos.distanceTo(b.pos) < b.pull * 1.6);
    this.cockpit.update(dt, {
      speed: this.shipVel.length(),
      thrust: this.thrusting,
      boost: !!this.boosting,
      fuel: shipFuelMax() > 0 ? G.ship.fuel / shipFuelMax() : 1,
      hull: shipHullMax() > 0 ? G.ship.hp / shipHullMax() : 1,
      shield: Math.max(0, Math.min(1, G.player.hp / Math.max(1, G.player.hpMax))),
      planet: this.jump ? (planetById(this.jump.planetId)?.name || '—') : (this.nearestName || '—'),
      mode: this.jump ? 'АВТОПІЛОТ' : (this.extras.docked ? 'СТИКОВКА' : hostiles ? 'БІЙ' : stormNear ? 'ШТОРМ' : 'РУЧНЕ'),
      hostiles,
      state: hostiles > 0 ? 'attack' : (stormNear || bhNear) ? 'storm' : 'calm',
      crystals: G.player.crystals || 0,
      credits: G.player.credits || 0,
    });
  }

  updateDust(dt) {
    // пил обтікає корабель — відчуття швидкості
    const speed = this.shipVel.length();
    const m = this.dust.material;
    m.opacity = Math.min(0.7, 0.14 + speed / 110);
    m.size = 1.2 + Math.min(1.2, speed / 45);
    const d = this.shipVel;
    const pos = this.dust.geometry.attributes.position;
    const arr = pos.array;
    const B = this.dustBox;
    const dx = -d.x * dt * 1.6, dy = -d.y * dt * 1.6, dz = -d.z * dt * 1.6;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += dx; arr[i + 1] += dy; arr[i + 2] += dz;
      if (arr[i] < -B) arr[i] += B * 2; else if (arr[i] > B) arr[i] -= B * 2;
      if (arr[i + 1] < -B) arr[i + 1] += B * 2; else if (arr[i + 1] > B) arr[i + 1] -= B * 2;
      if (arr[i + 2] < -B) arr[i + 2] += B * 2; else if (arr[i + 2] > B) arr[i + 2] -= B * 2;
    }
    pos.needsUpdate = true;
    this.dust.position.copy(this.shipPos);
  }

  updateTrail(dt) {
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

  // ================= v30: ВАЖКЕ ПОШКОДЖЕННЯ — ТРІЩИНИ + ГЛІЧІ =================
  // Коли корпус нижче 35% — на склі з'являються тріщини (SVG-сітка) і
  // цифрові глічі (стримані смуги + RGB-стрясіння). Нижче 18% — сильніший
  // гліч. Оверлей створюється з JS (deployment — тільки папка js/).
  ensureHullOverlay() {
    if (this._hullOv && document.body.contains(this._hullOv)) return this._hullOv;
    if (!document.getElementById('hull-dmg-css')) {
      const st = document.createElement('style');
      st.id = 'hull-dmg-css';
      st.textContent = `
#hull-dmg { position: fixed; inset: 0; pointer-events: none; z-index: 64; opacity: 0; transition: opacity .6s ease; }
#hull-dmg .crk { position: absolute; inset: 0; width: 100%; height: 100%; }
#hull-dmg .gbar { position: absolute; left: -4%; right: -4%; height: 2px; background: rgba(124,224,255,0.0); }
body.hull-glitch #hull-dmg .gbar.b1 { animation: hgdg1 1.9s steps(3) infinite; }
body.hull-glitch #hull-dmg .gbar.b2 { animation: hgdg2 1.3s steps(2) infinite; }
body.hull-glitch #hull-dmg .gbar.b3 { animation: hgdg3 2.4s steps(4) infinite; }
body.hull-glitch #hull-dmg .crk { animation: hgshake 0.55s steps(2) infinite; }
@keyframes hgdg1 { 0%,72% { opacity: 0; top: 22%; } 74% { opacity: .5; top: 31%; } 78% { opacity: .34; top: 30.4%; } 82% { opacity: 0; top: 22%; } 100% { opacity: 0; } }
@keyframes hgdg2 { 0%,58% { opacity: 0; top: 64%; } 60% { opacity: .42; top: 58%; } 66% { opacity: .2; top: 57.5%; } 70% { opacity: 0; top: 64%; } 100% { opacity: 0; } }
@keyframes hgdg3 { 0%,84% { opacity: 0; top: 45%; } 86% { opacity: .3; top: 49%; } 92% { opacity: 0; top: 45%; } 100% { opacity: 0; } }
@keyframes hgshake { 0% { transform: translate(0,0); } 50% { transform: translate(1.2px,-0.8px); } 100% { transform: translate(-0.6px,0.5px); } }
body.hull-glitch #hud { animation: hudjitter 0.9s steps(2) infinite; }
@keyframes hudjitter { 0%,88% { transform: none; opacity: 1; } 90% { transform: translateX(1.4px); opacity: .82; } 94% { transform: translateX(-1px); opacity: 1; } 100% { transform: none; } }
`;
      document.head.appendChild(st);
    }
    const ov = document.createElement('div');
    ov.id = 'hull-dmg';
    // детерміновані тріщини: 4 основні + відгалуження
    let s = 0x9E3779B9;
    const rnd = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const paths = [];
    const seg = (d) => `<path d="${d}"/>`;
    for (let c = 0; c < 4; c++) {
      let x = 12 + rnd() * 76, y = 2 + rnd() * 14;
      let d = `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      const branchAt = 2 + Math.floor(rnd() * 4);
      for (let i = 0; i < 9; i++) {
        x += (rnd() - 0.42) * 14; y += 7 + rnd() * 9;
        d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
        if (i === branchAt) {   // відгалуження тріщини
          let bx = x, by = y, bd = `M ${x.toFixed(1)} ${y.toFixed(1)}`;
          for (let k = 0; k < 3; k++) { bx += (rnd() - 0.5) * 12; by += 4 + rnd() * 6; bd += ` L ${bx.toFixed(1)} ${by.toFixed(1)}`; }
          paths.push(seg(bd));
        }
      }
      paths.push(seg(d));
    }
    ov.innerHTML = `<svg class="crk" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none"
      stroke="rgba(214,238,255,0.42)" stroke-width="0.32" stroke-linecap="round">${paths.join('')}</svg>
      <div class="gbar b1"></div><div class="gbar b2"></div><div class="gbar b3"></div>`;
    document.body.appendChild(ov);
    this._hullOv = ov;
    return ov;
  }

  updateHullDamageFx() {
    const hullFrac = shipHullMax() > 0 ? G.ship.hp / shipHullMax() : 1;
    const heavy = hullFrac < 0.35;
    const lvl = heavy ? Math.min(1, (0.35 - hullFrac) / 0.30) : 0;   // 0..1
    if (heavy !== this._hullHeavy || (heavy && Math.abs(lvl - (this._hullLvlShown ?? -1)) > 0.08)) {
      this._hullHeavy = heavy;
      this._hullLvlShown = lvl;
      const ov = this.ensureHullOverlay();
      ov.style.opacity = heavy ? (0.28 + lvl * 0.6).toFixed(2) : '0';
      document.body.classList.toggle('hull-glitch', heavy && hullFrac < 0.18);
    }
    if (!heavy && this._hullHeavy !== false) {
      this._hullHeavy = false;
      document.body.classList.remove('hull-glitch');
      if (this._hullOv) this._hullOv.style.opacity = '0';
    }
  }

  updateFlight(dt) {
    const eng = G.ship.engine + shipEngineBonus();
    // ПОВІЛЬНИЙ КІНОПОЛІТ v5: повороти ніжні, кермо набирає поступово.
    // Всесвіт розширено ×1.7 — крейсерська швидкість пропорційно вгору,
    // щоб мандри лишалися такими ж тривалими за часом.
    // v30: розбитий корпус тягне корабель — тяга й максимум падає.
    const hullFrac = shipHullMax() > 0 ? G.ship.hp / shipHullMax() : 1;
    this.hullHeavy = hullFrac < 0.35;
    if (this.hullHeavy && !this._heavyWarned) {
      this._heavyWarned = true;
      toast('КОРПУС КРИТИЧНИЙ — ТЯГА ОБМЕЖЕНА, ЛЕТИМО ПОВІЛЬНІШЕ', 4200, 'warn');
    }
    if (!this.hullHeavy) this._heavyWarned = false;
    const accel = 30 * (1 + eng * 0.16) * (this.hullHeavy ? 0.78 : 1);
    const maxSpeed = 27 + eng * 7;

    let steerX = 0, steerY = 0;
    const allowInput = !this.frozen && !panelOpen() && !dialogOpen();
    if (allowInput) {
      const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.6);
      const dz = (v, d) => {
        const a = Math.abs(v);
        return a < d ? 0 : Math.sign(v) * (a - d) / (1 - d);
      };
      // МИШИНЕ КЕРМУВАННЯ — ТІЛЬКИ ДЕСКТОП: на телефоні синтетичні
      // mousemove від дотиків плюс джойстик крутять корабель разом —
      // саме тому «кидає і крутить». Тепер на тачі кермує ЛИШЕ джойстик.
      if (!document.body.classList.contains('is-touch')) {
        const mx = THREE.MathUtils.clamp(dz(this.mouseNdc.x, 0.12), -1, 1);
        const my = THREE.MathUtils.clamp(dz(this.mouseNdc.y, 0.12), -1, 1);
        steerX += curve(mx) * 0.8;
        steerY += curve(my) * 0.66;
      }
      // джойстик/стрілки — повільні рухи вліво-вправо, верх-низ
      steerX += curve(THREE.MathUtils.clamp(TouchState.move.x, -1, 1)) * 0.6;
      steerY += curve(THREE.MathUtils.clamp(TouchState.move.y, -1, 1)) * 0.6;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) steerX -= 0.6;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) steerX += 0.6;
      if (this.keys['ArrowUp']) steerY -= 0.45;
      if (this.keys['ArrowDown']) steerY += 0.45;
    }
    // v19: СИРИЙ вхід гравця — потрібен для вільного огляду під час АП
    const rawX = steerX, rawY = steerY;
    // АВТОПІЛОТ веде корабель сам (працює навіть із відкритою панеллю
    // карти — курс тримається, поки гравець дивиться на мапу)
    // v19: ВІЛЬНИЙ ОГЛЯД — під час автопілота кермо (мишка/джойстик/стрілки)
    // обертає КАМЕРУ навколо корабля, а корабель свій курс тримає.
    let apThrust = 0;
    if (this.autopilot && this.apTarget && !this.frozen) {
      this.apWarnCd -= dt;
      if (this.extras.enemies && this.extras.enemies.length > 0 && this.apWarnCd <= 0) {
        this.apWarnCd = 12;
        toast('АВТОПІЛОТ: ПЕРЕШКОДА — ВОГОНЬ або вимкніть автопілот', 3600, 'warn');
      }
      const ap = this.autopilotSteer();
      steerX = ap.steerX; steerY = ap.steerY; apThrust = ap.thrust;
      // вхід гравця → вільний огляд камери (корабель НЕ повертаємо)
      this.apLookYaw += THREE.MathUtils.clamp(rawX, -1.2, 1.2) * dt * 1.25;
      this.apLookPitch += THREE.MathUtils.clamp(rawY, -1.0, 1.0) * dt * 0.9;
      this.apLookYaw = THREE.MathUtils.clamp(this.apLookYaw, -Math.PI * 1.45, Math.PI * 1.45);
      this.apLookPitch = THREE.MathUtils.clamp(this.apLookPitch, -1.05, 1.05);
    } else {
      // без автопілота огляд м'яко повертається до курсу корабля
      const backK = 1 - Math.exp(-dt * 3.2);
      this.apLookYaw += (0 - this.apLookYaw) * backK;
      this.apLookPitch += (0 - this.apLookPitch) * backK;
      steerX = THREE.MathUtils.clamp(steerX, -1.05, 1.05);
      steerY = THREE.MathUtils.clamp(steerY, -0.95, 0.95);
    }
    // ПЛАВНИЙ ПОЛІТ: кермо набирає і відпускає значення поступово
    // (експоненційне згладжування) — жодних ривків, корабель не «кидає»
    const ks = 1 - Math.exp(-dt * 1.6);
    this.smX += (steerX - this.smX) * ks;
    this.smY += (steerY - this.smY) * ks;
    this.yaw -= this.smX * dt * 0.62;
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.smY * dt * 0.5, -1.0, 1.0);
    // м'який крен у бік повороту — кабіна нахиляється природно
    this.roll += (-this.smX * 0.11 - this.roll) * (1 - Math.exp(-dt * 1.8));

    const wantThrust = (!this.frozen && apThrust > 0) ||
      (allowInput && (this.keys['KeyW'] || TouchState.thrust));
    const wantBrake = allowInput && this.keys['KeyS'];
    // форсаж лишається тільки на клавіатурі (Shift) — на мобілі його
    // замінює автопілот
    const wantBoost = allowInput && !this.autopilot &&
      (this.keys['ShiftLeft'] || this.keys['ShiftRight']) && G.ship.fuel > 0;
    this.thrusting = !!wantThrust;
    this.boosting = !!wantBoost;
    this.touchFire = !!TouchState.fire;

    const fwd = new V3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );

    if (this.extras.docked) {
      // пришвартований — лише невеликий дрейф
      this.shipVel.multiplyScalar(Math.max(0, 1 - dt * 3));
    } else if (wantThrust) {
      const k = G.ship.fuel <= 0 ? 0.45 : 1;
      const gain = apThrust > 0 ? apThrust : 1;   // автопілот тягне м'якше
      this.shipVel.addScaledVector(fwd, accel * gain * k * dt);
      if (wantBoost) G.ship.fuel = Math.max(0, G.ship.fuel - 2.6 * dt);
      else G.ship.fuel = Math.max(0, G.ship.fuel - (0.14 + gain * 0.14) * dt);
    } else if (wantBrake) {
      this.shipVel.multiplyScalar(Math.max(0, 1 - dt * 2.2));
    } else {
      this.shipVel.multiplyScalar(Math.max(0, 1 - dt * 0.32));
    }

    const vmax = maxSpeed * (wantBoost ? 2.0 : apThrust > 0 ? 0.62 : 1.4) * (this.hullHeavy ? 0.62 : 1);
    if (this.shipVel.length() > vmax) this.shipVel.setLength(vmax);

    // синхронізація автопілота з кнопкою на екрані
    if (TouchState.ap !== this.autopilot) this.toggleAutopilot(TouchState.ap);

    this.shipPos.addScaledVector(this.shipVel, dt);

    if (G.ship.fuel < shipFuelMax() * 0.18 && !this.fuelWarned) {
      this.fuelWarned = true;
      toast('ПАЛИВО НА МЕЖІ — купуйте паливні блоки на станції', 4200, 'warn');
    }
    if (G.ship.fuel > shipFuelMax() * 0.25) this.fuelWarned = false;

    // v14: АТМОСФЕРНЕ КОВЗАННЯ — планети ВІДШТОВХУЮТЬ корабель.
    // Врізатися не можна: вхідна (радіальна) складова швидкості м'яко
    // знімається, курс сам загинається дугою — корабель, як планер у
    // верхніх шарах атмосфери, пролітає повз світ і виходить у космос.
    // Пошкоджень і відскоків немає — тільки світло й легке нагрівання скла.
    this.atmosGlideCd -= dt;
    for (const p of PLANETS) {
      const pos = p.pos;   // v28: без O(n).find (planetPos повертав p.pos)
      const dx = this.shipPos.x - pos.x, dy = this.shipPos.y - pos.y, dz = this.shipPos.z - pos.z;
      const d = Math.hypot(dx, dy, dz);
      const shell = p.r * 1.04 + 6;       // межа твердої поверхні
      const atmos = p.r * 1.5 + 40;       // зовнішня межа атмосфери
      if (d < shell && d > 0.001) {
        // поверхня недосяжна: тримаємо корабель на оболонці й повертаємо по дузі
        const n = new V3(dx / d, dy / d, dz / d);
        this.shipPos.set(pos.x + n.x * shell, pos.y + n.y * shell, pos.z + n.z * shell);
        this.glideAlongAtmosphere(n);
      } else if (d < atmos && d > 0.001) {
        // шар атмосфери: ніжне відштовхування — вхідний вектор гнеться до дотичної
        const n = new V3(dx / d, dy / d, dz / d);
        const inward = this.shipVel.dot(n);   // < 0 — летимо на планету
        if (inward < 0) {
          const depth = 1 - (d - shell) / Math.max(1, atmos - shell);   // 0 межа → 1 поверхня
          const k = Math.min(1, dt * 5) * (0.3 + 0.7 * depth);
          this.shipVel.addScaledVector(n, -inward * k);
        }
      }
    }

    // колізії з кристалічними полями (астероїдні затори) —
    // v14: поля теж ВІДШТОВХУЮТЬ, курс загинається дугою, без пошкоджень
    for (const c of this.crystals) {
      if (!c.alive) continue;
      const d = this.shipPos.distanceTo(c.mesh.position);
      if (d < 14 && d > 0.001) {
        const n = new V3().subVectors(this.shipPos, c.mesh.position).divideScalar(d);
        this.shipPos.addScaledVector(n, 14 - d);
        const inward = this.shipVel.dot(n);
        if (inward < 0) this.shipVel.addScaledVector(n, -inward * 1.35).multiplyScalar(0.86);
        this.dmgFlash = Math.min(0.22, this.dmgFlash + 0.08);   // легкий спалах від дотику
      }
    }

    // м'яка межа всесвіту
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

  // ---------------- АТМОСФЕРНЕ КОВЗАННЯ (v14) ----------------
  // Корабель торкнувся оболонки планети: знімаємо вхідну складову
  // швидкості, лишаємо дотичну — корабель сам вибігає на дугу атмосфери,
  // облітає світ і виходить у космос. Лобовий удар теж не креш: курс
  // будується від напряму корабля, тож планета завжди «згоняє» по дузі.
  glideAlongAtmosphere(n) {
    const sp = this.shipVel.length();
    const inward = this.shipVel.dot(n);
    let tangent = this.shipVel.clone().addScaledVector(n, -inward);   // v − (v·n)n
    if (tangent.lengthSq() < 4) {
      // лобовий удар — будуємо дотичну з курсу корабля
      const fwd = new V3(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      tangent = fwd.addScaledVector(n, -fwd.dot(n));
      if (tangent.lengthSq() < 1) tangent.set(-n.z, 0, n.x);
    }
    tangent.normalize();
    const keep = Math.max(sp * 0.88, 15);
    this.shipVel.copy(tangent).multiplyScalar(keep).addScaledVector(n, keep * 0.3);
    if (this.atmosGlideCd <= 0) {
      this.atmosGlideCd = 5;
      toast('АТМОСФЕРА: LEGEND-01 ковзає по дузі й м\'яко виходить у космос', 3200, 'warn');
    }
    // легке нагрівання скла від гальмування об атмосферу
    this.dmgFlash = Math.min(0.3, this.dmgFlash + 0.14);
  }

  // ================= АВТОПІЛОТ =================
  // Основна ідея гри — МАНДРУВАТИ І НАСОЛОДЖУВАТИСЬ КОСМОСОМ: натискаєш
  // АВТОПІЛОТ — відкривається СПИСОК УСІХ ПЛАНЕТ (v19), вибираєш ціль —
  // корабель сам повільно йде курсом, а ти МОЖЕШ КРУТИТИ КАМЕРУ
  // вліво/вправо/вгору/вниз і розглядати космос — корабель свій курс
  // тримає. Долетів — повільна орбіта навколо планети.
  toggleAutopilot(force) {
    const want = force !== undefined ? force : !this.autopilot;
    if (want && (!this.autopilot || !this.apTarget)) {
      // v19: список УСІХ планет — гравець обирає ціль сам
      Bus.emit('ap-select');
      TouchState.ap = this.autopilot;   // кнопка лишається у попередньому стані
      const b = document.querySelector('.tbtn-ap');
      if (b) b.classList.toggle('on', this.autopilot);
      return;
    } else if (!want && this.autopilot) {
      this.autopilot = false;
      this.apTarget = null;
      toast('АВТОПІЛОТ ВИМКЕНО — кермо ваше', 2200);
    }
    TouchState.ap = this.autopilot;
    const b = document.querySelector('.tbtn-ap');
    if (b) b.classList.toggle('on', this.autopilot);
  }

  // v19: запуск автопілота на ВИБРАНУ планету (зі списку)
  startAutopilotTo(id) {
    const p = planetById(id);
    if (!p || p.hidden) return;
    if (G.loc.mode !== 'space') { toast('Автопілот працює тільки в космосі', 2400, 'warn'); return; }
    // v28 ФІКС: у пришвартованому стані автопілот мовчки ігнорувався
    // (гілка docked у updateFlight не дає тяги). Відстиковуємо, як у startJump.
    if (this.extras && this.extras.docked) { this.extras.undock(); toast('ВІДШТИВУВАННЯ — автопілот набирає курс', 2600); }
    this.apTarget = p;
    this.autopilot = true;
    this.apPhase = 'course';
    this.apWarnCd = 4;
    TouchState.ap = true;
    const b = document.querySelector('.tbtn-ap');
    if (b) b.classList.add('on');
    toast(`АВТОПІЛОТ: КУРС НА ${p.name.toUpperCase()} — корабель летить сам, камера вільна: крутіть і розглядайте космос`, 5200, 'good');
  }

  // м'яке ведення курсу: пропорційне кермування до бажаного напряму
  autopilotSteer() {
    const p = this.apTarget;
    const pos = p.pos;   // v28: без O(n).find (planetPos повертав p.pos)
    if (!pos) { this.toggleAutopilot(false); return { steerX: 0, steerY: 0, thrust: 0 }; }
    const rel = new V3(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z);
    const d = rel.length();
    const orbitR = p.r * 2.2 + 26;
    if (this.apPhase !== 'orbit' && d <= orbitR * 1.02) {
      this.apPhase = 'orbit';
      toast(`АВТОПІЛОТ: ОРБІТА ${p.name.toUpperCase()} — дивіться у вікно`, 3600, 'good');
    } else if (this.apPhase === 'orbit' && d > orbitR * 1.35) {
      this.apPhase = 'course';
    }
    let want, thrust;
    if (this.apPhase === 'orbit') {
      // повільна орбіта: тангенс + м'яке тримання радіуса й висоти
      const radial = rel.clone().normalize();
      const tangent = new V3(-radial.z, 0, radial.x).normalize();
      want = tangent.clone().addScaledVector(radial, THREE.MathUtils.clamp((d - orbitR) / orbitR, -0.5, 0.5) * 0.9);
      want.y = THREE.MathUtils.clamp((pos.y + p.r * 0.45 - this.shipPos.y) * 0.01, -0.35, 0.35);
      want.normalize();
      thrust = 0.34;
    } else {
      want = rel.clone().negate().normalize();
      thrust = 0.55;
    }
    const yawTo = Math.atan2(-want.x, -want.z);
    let dyaw = yawTo - this.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const pitchTo = Math.asin(THREE.MathUtils.clamp(want.y, -1, 1));
    const dpitch = THREE.MathUtils.clamp(pitchTo - this.pitch, -1.2, 1.2);
    const steerX = THREE.MathUtils.clamp(-dyaw * 1.5, -0.55, 0.55);
    const steerY = THREE.MathUtils.clamp(dpitch * 1.5, -0.5, 0.5);
    return { steerX, steerY, thrust: Math.abs(dyaw) < 1.3 ? thrust : 0.08 };
  }

  // маленький чип стану автопілота (вгорі праворуч, не в центрі)
  updateApHud() {
    const el = document.getElementById('hud-ap');
    if (!el) return;
    if (!this.autopilot || !this.apTarget || G.loc.mode !== 'space') {
      if (!el.classList.contains('hidden')) el.classList.add('hidden');
      return;
    }
    const pos = planetPos(this.apTarget.id);
    const dist = pos ? Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z) - this.apTarget.r : 0;
    const txt = this.apPhase === 'orbit'
      ? `АВТОПІЛОТ · ОРБІТА: ${this.apTarget.name.toUpperCase()} · [E] ПОСАДКА · КАМЕРА ВІЛЬНА`
      : `АВТОПІЛОТ · КУРС: ${this.apTarget.name.toUpperCase()} · ${Math.max(0, Math.round(dist))} а.о. · КАМЕРА ВІЛЬНА`;
    if (el.textContent !== txt) el.textContent = txt;
    el.classList.remove('hidden');
    el.classList.toggle('warn', !!(this.extras.enemies && this.extras.enemies.length > 0));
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
      // М'ЯКИЙ автопілот: повільний доворот курсу + крен у бік повороту
      this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 2.4);
      this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 2.4);
      const yawErr = targetYaw - this.yaw;
      this.roll += (THREE.MathUtils.clamp(-yawErr * 0.3, -0.2, 0.2) - this.roll) * (1 - Math.exp(-dt * 2));
    }
    const cruise = 300;
    this.shipVel.copy(d).multiplyScalar(cruise);
    hudSpeed(cruise + Math.sin(j.t * 9) * 24);

    // ---- події маршруту: щоб політ був пригодою, а не телепортом ----
    for (const ev of (j.events || [])) {
      if (!ev.done && k >= ev.at) {
        ev.done = true;
        if (ev.type === 'pirates') {
          toast('ПІРАТСЬКА ЗАСІДКА НА МАРШРУТІ — АВТОПІЛОТ ВІДКЛЮЧЕНО', 4200, 'bad');
          this.jump = null;
          prompt(null);
          this.extras.spawnPirates(2 + Math.floor(Math.random() * 2), this.shipPos);
          return;
        }
        if (ev.type === 'asteroids') {
          toast('АСТЕРОЇДНИЙ ПОТІК ПЕРЕХРЕЩУЄ КУРС — автообліт виконано', 3600, 'warn');
          G.ship.hp = Math.max(6, G.ship.hp - 8);
          this.dmgFlash = Math.min(0.5, this.dmgFlash + 0.2);
          Bus.emit('state-changed');
        }
        if (ev.type === 'storm') {
          toast('КИСЛОТНА ХМАРА НА МАРШРУТІ — корпус шипить', 3600, 'warn');
          G.ship.hp = Math.max(6, G.ship.hp - 10);
          this.dmgFlash = Math.min(0.5, this.dmgFlash + 0.25);
          Bus.emit('state-changed');
        }
        if (ev.type === 'gravity') {
          toast('ГРАВІТАЦІЙНИЙ КОЛОДЯЗЬ ПОБЛИЗУ — автопілот тримає оберт', 3600, 'warn');
          const bh = this.extras.blackHoles[0];
          if (bh) {
            const dir = new V3().subVectors(bh.pos, this.shipPos).normalize();
            this.shipVel.addScaledVector(dir, 60);
          }
        }
        if (ev.type === 'hail') {
          const names = ['«КОБРА-7»', '«СИРЕНА»', '«ЖУРАВЛИНКА»', '«ПОЛУНИЦЯ»', '«СТРИЖІВКА»'];
          const nm = names[Math.floor(Math.random() * names.length)];
          toast(`ТРАФІК: пілот ${nm} у вікні зв’язку: «Чистих доріг, ${'рейнджере'}»`, 3800);
        }
        if (ev.type === 'quiet') {
          toast('ТИША. ЛИШЕ МУЗИКА І ЗОРІ. САМЕ ЗА РАДИ ЦЬОГО МИ ЛЕТАЄМО', 4600, 'good');
        }
      }
    }

    prompt(`<span class="pk">АВТОПІЛОТ</span> ${planetById(j.planetId).name} · ${Math.max(0, Math.ceil(j.dur - j.t))} С · КЕРУВАННЯ ВИМКНЕНО`);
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
    // v19: у виді ззовні теж враховуємо вільний огляд автопілота —
    // камера оглядає корабель з боку, куди дивиться гравець
    const lookYaw = this.yaw + this.apLookYaw;
    const lookPitch = THREE.MathUtils.clamp(this.pitch + this.apLookPitch, -1.35, 1.35);
    const fwd = new V3(
      -Math.sin(lookYaw) * Math.cos(lookPitch),
      Math.sin(lookPitch),
      -Math.cos(lookYaw) * Math.cos(lookPitch)
    );
    const back = this.jump ? 30 : 17;   // корабель менший — камера ближча
    const up = this.jump ? 9 : 5.4;
    const desired = new V3().copy(this.shipPos)
      .addScaledVector(fwd, -back)
      .add(new V3(0, up, 0));
    const k = 1 - Math.exp(-dt * 4.2);
    this.camera.position.lerp(desired, k);
    const lookAt = new V3().copy(this.shipPos).addScaledVector(fwd, 22);
    const cur = this.camera.position;
    const m = new THREE.Matrix4().lookAt(cur, lookAt, new V3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    this.camera.quaternion.slerp(q, 1 - Math.exp(-dt * 5));
  }

  updatePrompts() {
    // v28: перший ранній вихід — під час стрибка жодні інші промпти не мають
    // сенсу; раніше він стояв ПІСЛЯ extras.promptFor() — при події «пірати
    // переривають стрибок» за кадр промпт кліпався двічі.
    if (this.jump) return;
    // РОЗШИРЕННИЙ КОСМОС має свої підказки: станції, діри, шторми, бій
    const exPrompt = this.extras.promptFor();
    if (exPrompt) { prompt(exPrompt); return; }
    if (this.extras.enemies.length > 0) {
      prompt(`<span class="pk">ПРОБІЛ / F</span> ВОГОНЬ · ПІРАТІВ ЛИШИЛОСЬ: ${this.extras.enemies.length}`);
      return;
    }
    let nearP = null, nd = Infinity;
    // v28: planetPos(p.id) = O(n) .find на КАЖДУ планету за кадр (~2 800
    // порівнянь/кадр). p.pos — те саме значення за O(1).
    for (const p of PLANETS) {
      const pos = p.pos;
      const d = Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z) - p.r;
      if (d < nd) { nd = d; nearP = p; }
    }
    if (nearP && nd < nearP.r * 1.6) {
      prompt(`<span class="pk">E</span> ПОСАДКА НА ${nearP.name} · ${nearP.station}`);
      return;
    }
    let rock = null, rd = Infinity;
    for (const c of this.crystals) {
      if (!c.alive) continue;
      const d = this.shipPos.distanceTo(c.mesh.position);
      if (d < rd) { rd = d; rock = c; }
    }
    if (rock && rd < 85) {
      prompt(`<span class="pk">E</span> ЗІБРАТИ СВІТНІ КРИСТАЛИ`);
      return;
    }
    prompt(null);
  }

  handleKeyE() {
    if (G.loc.mode === 'space') this.tryInteract();
  }

  // небезпека сектора — для складності піратів
  nearPlanetDanger() {
    let nd = Infinity, danger = 2;
    for (const p of PLANETS) {
      const pos = p.pos;   // v28: без O(n).find (planetPos повертав p.pos)
      const d = Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z);
      if (d < nd) { nd = d; danger = p.danger || 2; }
    }
    return danger;
  }
}
