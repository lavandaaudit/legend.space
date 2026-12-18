// ============================================================
// LEGENDA SPACE — КОСМОС: порт всесвіту SPACE-STUDIES
// Сонце, 9 світів із реальними текстурами (Solar System Scope,
// CC BY 4.0), туманності дев'яти палітр галереї, зорі, пил,
// астероїдні поля, корабель LEGEND-01, автопілот і вільний політ.
// ============================================================
import * as THREE from 'three';
import { WORLD, PLANETS, NEBULA_PALETTES, ASTEROID_BELTS } from './data.js';
import { G, Bus, planetById, planetPos, fuelCost, shipFuelMax, addXp, addInv, save } from './systems.js';
import { UI, prompt, toast, TouchState, panelOpen, dialogOpen, hudSpeed } from './ui.js';

const V3 = THREE.Vector3;

// ---------- маленькі утиліти ----------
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
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function noiseFill(ctx, w, h, base, blobs, alpha = 0.5) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < blobs; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    const r = 8 + Math.random() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const lum = Math.random() > 0.5 ? 255 : 0;
    g.addColorStop(0, `rgba(${lum},${lum},${lum},${alpha * Math.random()})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}
function proceduralPlanetTexture(hueA, hueB, banded) {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    if (banded) {
      for (let y = 0; y < h; y++) {
        const t = y / h;
        const wave = Math.sin(t * 20 + Math.sin(t * 6.5) * 2.2) * 0.5 + 0.5;
        const fine = Math.sin(t * 61 + Math.sin(t * 17) * 3) * 0.5 + 0.5;
        const mix = wave * 0.78 + fine * 0.22;
        ctx.fillStyle = `hsl(${hueA + (hueB - hueA) * mix}, ${34 + mix * 24}%, ${17 + mix * 27}%)`;
        ctx.fillRect(0, y, w, 1);
      }
      for (let i = 0; i < 26; i++) {
        const sx = Math.random() * w, sy = Math.random() * h;
        ctx.fillStyle = `hsla(${hueB}, 45%, ${Math.random() > 0.5 ? 62 : 12}%, 0.3)`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 30 + Math.random() * 130, 6 + Math.random() * 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      noiseFill(ctx, w, h, `hsl(${hueA}, 30%, 22%)`, 210, 0.5);
      for (let i = 0; i < 70; i++) {
        const cx = Math.random() * w, cy = Math.random() * h;
        const cr = 4 + Math.random() * 26;
        const g = ctx.createRadialGradient(cx - cr * 0.3, cy - cr * 0.3, cr * 0.1, cx, cy, cr);
        g.addColorStop(0, `hsla(${hueB}, 34%, 62%, 0.6)`);
        g.addColorStop(1, `hsla(${hueA - 12}, 32%, 9%, 0.7)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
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
    this.jump = null;             // {from,to,t,dur,planetId}
    this.miningCd = 0;
    this.boundsCd = 0;
    this.fuelWarned = false;
    this.collisionCd = 0;
    this.mouseNdc = { x: 0, y: 0 };
    this.keys = {};
    this.frozen = false;
    this.anim = [];
    this.planetMeshes = new Map(); // id -> mesh
    this.asteroids = [];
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
    renderer.toneMappingExposure = 1.12;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040814');
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.5, 24000);
    camera.position.set(0, 160, 900);
    this.camera = camera;

    // ---- світло ----
    scene.add(new THREE.AmbientLight(0x8899bb, 0.55));
    const sunLight = new THREE.PointLight(0xffe0b0, 2.4, 0, 0);
    scene.add(sunLight);

    // ---- Сонце ----
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(WORLD.sun.radius, 48, 32),
      new THREE.MeshBasicMaterial({ color: WORLD.sun.color })
    );
    scene.add(sun);
    const glow = this.glow = glowTexture();
    const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: '#ffd9a6', transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    sunGlow.scale.setScalar(WORLD.sun.glowScale);
    scene.add(sunGlow);
    const sunGlow2 = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: '#fff3d9', transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    sunGlow2.scale.setScalar(WORLD.sun.glowScale * 0.42);
    scene.add(sunGlow2);

    onProgress(0.2, 'РОЗПАЛЮЄМО СОНЦЕ');

    // ---- зорі (шар далеких сяйв) ----
    this.buildStars(scene);
    onProgress(0.35, 'ЗАПАЛЮЄМО ЗОРІ');

    // ---- туманності (дев'ять палітр зон) ----
    this.buildNebulae(scene);
    onProgress(0.5, 'РОЗЛИВАЄМО ТУМАННОСТІ');

    // ---- планети ----
    this.buildPlanets(scene);
    onProgress(0.72, 'ВСТАНОВЛЮЄМО ПЛАНЕТИ');

    // ---- астероїдні поля ----
    this.buildAsteroids(scene);
    onProgress(0.85, 'РОЗКИДАЄМО АСТЕРОЇДИ');

    // ---- корабель ----
    this.buildShip(scene);
    onProgress(0.95, 'ГОТУЄМО LEGEND-01');

    // ---- ввід ----
    this.bindInput();

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.built = true;
  }

  buildStars(scene) {
    const N = 6500;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const c = new THREE.Color();
    const rnd = mulberry(20260218);
    for (let i = 0; i < N; i++) {
      // сфера далеких зір
      const u = rnd(), v = rnd();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const R = 8600 + rnd() * 900;
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * R;
      pos[i * 3 + 1] = Math.cos(phi) * R;
      pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * R;
      const p = NEBULA_PALETTES[i % NEBULA_PALETTES.length];
      c.set(Math.random() < 0.6 ? '#ffffff' : p.star);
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
          gl_PointSize = (1.0 + aSeed * 2.2);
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

  buildNebulae(scene) {
    this.nebulae = [];
    const rnd = mulberry(20260219);
    NEBULA_PALETTES.forEach((p, idx) => {
      const dir = new V3(Math.cos(idx / NEBULA_PALETTES.length * Math.PI * 2), (rnd() - 0.5) * 0.7, Math.sin(idx / NEBULA_PALETTES.length * Math.PI * 2)).normalize();
      const center = dir.multiplyScalar(6800 + rnd() * 2200);
      const group = new THREE.Group();
      group.position.copy(center);
      for (let i = 0; i < 6; i++) {
        const body = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.glow, color: i % 2 ? p.nebA : p.nebB,
          transparent: true, opacity: 0.10 + rnd() * 0.08,
          blending: i % 2 ? THREE.AdditiveBlending : THREE.NormalBlending,
          depthWrite: false, fog: false,
        }));
        body.position.set((rnd() - 0.5) * 3400, (rnd() - 0.5) * 2200, (rnd() - 0.5) * 3400);
        body.scale.set(1900 + rnd() * 2200, 1300 + rnd() * 1600, 1);
        group.add(body);
      }
      for (let i = 0; i < 3; i++) {
        const wisp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.glow, color: p.star,
          transparent: true, opacity: 0.08 + rnd() * 0.07,
          blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
        }));
        wisp.position.set((rnd() - 0.5) * 2600, (rnd() - 0.5) * 1800, (rnd() - 0.5) * 2600);
        wisp.scale.setScalar(700 + rnd() * 900);
        group.add(wisp);
      }
      scene.add(group);
      this.nebulae.push({ group, phase: rnd() * Math.PI * 2 });
    });
  }

  buildPlanets(scene) {
    const rnd = mulberry(20260220);
    const texLoader = TEX_LOADER;
    for (const p of PLANETS) {
      const pos = planetPos(p.id);
      const group = new THREE.Group();
      group.position.set(pos.x, pos.y, pos.z);

      // процедурна текстура як миттєвий фолбек
      const proc = p.procTex === 'ice'
        ? proceduralPlanetTexture(185, 215, true)
        : proceduralPlanetTexture(210, 225, false);
      const mat = new THREE.MeshStandardMaterial({
        map: proc,
        color: new THREE.Color(p.tint),
        emissive: 0xffffff, emissiveMap: proc, emissiveIntensity: p.emissive ?? 0.15,
        roughness: 0.85, metalness: 0.02,
      });
      upgradeToRealTexture(mat, p.tex);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.r, 48, 32), mat);
      group.add(mesh);
      this.planetMeshes.set(p.id, mesh);
      this.anim.push({ fn: (t, dt) => { mesh.rotation.y += dt * 0.02; } });

      // ореол планети
      const haloColor = new THREE.Color(p.tint);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: haloColor, transparent: true, opacity: 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      halo.scale.setScalar(p.r * 2.9);
      group.add(halo);

      // кільця Сатурна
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
          new THREE.RingGeometry(p.r * 1.35, p.r * 2.35, 96),
          new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, opacity: 0.9, depthWrite: false })
        );
        ring.rotation.x = Math.PI / 2 - 0.32;
        group.add(ring);
      }

      // малі супутники (Юпітер)
      if (p.moons) {
        for (let m = 0; m < p.moons; m++) {
          const pivot = new THREE.Group();
          pivot.rotation.set((m % 2 ? 1 : -1) * 0.2, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.2);
          const moonMesh = new THREE.Mesh(
            new THREE.SphereGeometry(p.r * 0.14, 24, 16),
            new THREE.MeshStandardMaterial({ map: proceduralPlanetTexture(215, 225, false), roughness: 0.95, emissive: 0x223344, emissiveIntensity: 0.4 })
          );
          moonMesh.position.x = p.r * 1.6;
          pivot.add(moonMesh);
          group.add(pivot);
          this.anim.push({ fn: (t, dt) => { pivot.rotation.y += dt * 0.05; } });
        }
      }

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

      scene.add(group);
    }
    // місяць Землі вже є планетою-об'єктом (id 'moon') — він позиціонується у planetPos
  }

  buildAsteroids(scene) {
    const rnd = mulberry(20260311);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: '#8a7a68', roughness: 0.95, metalness: 0.05, emissive: 0x33281e, emissiveIntensity: 0.5 });
    for (const belt of ASTEROID_BELTS) {
      for (let i = 0; i < belt.count; i++) {
        const a = belt.angleA + rnd() * (belt.angleB - belt.angleA);
        const orbit = belt.orbit + (rnd() - 0.5) * 260;
        const scale = 5 + rnd() * 12;
        const mesh = new THREE.Mesh(rockGeo, rockMat);
        mesh.position.set(
          Math.cos(a) * orbit,
          (rnd() - 0.5) * belt.ySpread,
          Math.sin(a) * orbit
        );
        mesh.scale.setScalar(scale);
        mesh.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        scene.add(mesh);
        this.asteroids.push({
          mesh, alive: true, respawnAt: 0,
          home: mesh.position.clone(), spin: 0.2 + rnd() * 0.5,
        });
      }
    }
  }

  buildShip(scene) {
    const ship = new THREE.Group();
    const hull = new THREE.MeshStandardMaterial({ color: '#9fb2d0', roughness: 0.4, metalness: 0.7 });
    const accent = new THREE.MeshStandardMaterial({ color: '#12314a', roughness: 0.5, metalness: 0.6, emissive: 0x0a2a3f, emissiveIntensity: 0.6 });

    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.6, 6.5, 10), hull);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -6.5;
    ship.add(nose);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.1, 7, 10), hull);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.4;
    ship.add(body);

    const cabin = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), accent);
    cabin.position.set(0, 1.35, -1.6);
    ship.add(cabin);

    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.28, 2.6), hull);
      wing.position.set(s * 3.6, 0, 2.6);
      wing.rotation.z = s * -0.16;
      ship.add(wing);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.7, 2.0), accent);
      fin.position.set(s * 5.6, 0.85, 3.1);
      ship.add(fin);
    }

    const engine = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.7, 1.6, 10), accent);
    engine.rotation.x = Math.PI / 2;
    engine.position.z = 4.6;
    ship.add(engine);

    const engineGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow, color: '#5fe6ff', transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    engineGlow.position.set(0, 0, 6);
    engineGlow.scale.setScalar(3.4);
    ship.add(engineGlow);
    this.engineGlow = engineGlow;

    ship.scale.setScalar(1.15);
    scene.add(ship);
    this.ship = ship;
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
    });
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
    this.yaw = Math.atan2(-look.x, -look.z) + Math.PI;
    this.pitch = Math.asin(THREE.MathUtils.clamp(look.y, -1, 1)) * -0.5;
    if (this.ship) this.ship.position.copy(this.shipPos);
  }

  spawnDefault() {
    this.shipPos.set(260, 220, 1150);
    this.shipVel.set(0, 0, -20);
    this.yaw = Math.PI;
    this.pitch = -0.05;
  }

  // ---------------- автопілот ----------------
  startJump(planetId) {
    const p = planetById(planetId);
    if (!p || this.jump) return false;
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
    const dur = THREE.MathUtils.clamp(dist / 420, 5, 15);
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
    // посадка?
    let nearP = null, nd = Infinity;
    for (const p of PLANETS) {
      const pos = planetPos(p.id);
      const d = Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - pos.y, this.shipPos.z - pos.z) - p.r;
      if (d < nd) { nd = d; nearP = p; }
    }
    if (nearP && nd < nearP.r * 1.6) {
      Bus.emit('land', nearP.id);
      return;
    }
    // видобуток?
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
      rock.respawnAt = performance.now() + 90000;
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
    for (const n of this.nebulae) {
      n.group.children.forEach((s, i) => {
        if (s.material && s.material.opacity) s.material.opacity = Math.max(0.06, s.material.opacity + Math.sin(elapsed * 0.14 + n.phase + i) * 0.0004);
      });
    }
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

  updateFlight(dt) {
    const eng = G.ship.engine;
    const accel = 60 * (1 + eng * 0.18);
    const maxSpeed = 34 + eng * 8;

    // --- керування курсом ---
    let steerX = 0, steerY = 0;
    const allowInput = !this.frozen && !panelOpen() && !dialogOpen();
    if (allowInput) {
      // мишка = рух голови: відхилення від центру екрана веде курс
      const dz = (v) => (Math.abs(v) < 0.09 ? 0 : v - Math.sign(v) * 0.09);
      steerX += dz(this.mouseNdc.x) * 2.6;
      steerY += dz(this.mouseNdc.y) * 2.2;
      // джойстик (телефон)
      steerX += TouchState.move.x;
      steerY += TouchState.move.y;
      // клавіші-альтернатива
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) steerX -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) steerX += 1;
      if (this.keys['ArrowUp']) steerY -= 0.7;
      if (this.keys['ArrowDown']) steerY += 0.7;
    }
    steerX = THREE.MathUtils.clamp(steerX, -1.4, 1.4);
    steerY = THREE.MathUtils.clamp(steerY, -1.2, 1.2);
    this.yaw -= steerX * dt * 1.5;
    this.pitch = THREE.MathUtils.clamp(this.pitch + steerY * dt * 1.05, -1.25, 1.25);

    // --- тяга ---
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
      const k = G.ship.fuel <= 0 ? 0.45 : 1; // без палива — аварійний рамджет
      this.shipVel.addScaledVector(fwd, accel * (wantBoost ? 2.4 : 1) * k * dt);
      if (wantBoost) G.ship.fuel = Math.max(0, G.ship.fuel - 3.4 * dt);
      else G.ship.fuel = Math.max(0, G.ship.fuel - 0.5 * dt);
    } else if (wantBrake) {
      this.shipVel.multiplyScalar(Math.max(0, 1 - dt * 2.2));
    } else {
      this.shipVel.multiplyScalar(Math.max(0, 1 - dt * 0.35));
    }

    // обмеження швидкості
    const vmax = maxSpeed * (wantBoost ? 3.1 : 1.6);
    if (this.shipVel.length() > vmax) this.shipVel.setLength(vmax);

    this.shipPos.addScaledVector(this.shipVel, dt);

    // паливо — попередження
    if (G.ship.fuel < shipFuelMax() * 0.18 && !this.fuelWarned) {
      this.fuelWarned = true;
      toast('ПАЛИВО НА МЕЖІ — купуйте паливні блоки на станції', 4200, 'warn');
    }
    if (G.ship.fuel > shipFuelMax() * 0.25) this.fuelWarned = false;

    // --- колізії з планетами ---
    this.collisionCd -= dt;
    for (const p of PLANETS) {
      const pos = planetPos(p.id);
      const d = Math.hypot(this.shipPos.x - pos.x, this.shipPos.y - (pos.y), this.shipPos.z - pos.z);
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

    // межі сектора
    this.boundsCd -= dt;
    const R = this.shipPos.length();
    if (R > WORLD.bounds) {
      this.shipPos.setLength(WORLD.bounds);
      this.shipVel.multiplyScalar(-0.4);
      if (this.boundsCd <= 0) {
        this.boundsCd = 8;
        toast('МЕЖА СЕКТОРА ЛЕГЕНДА — поверніть до відомих світів', 3200, 'warn');
      }
    }

    // видобуток (кнопка ДІЯ на телефоні)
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
    this.shipVel.copy(d).multiplyScalar(180);
    hudSpeed(180 + Math.sin(j.t * 9) * 40);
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
    const back = this.jump ? 24 : 15;
    const desired = new V3().copy(this.shipPos)
      .addScaledVector(fwd, -back)
      .add(new V3(0, 5.5, 0));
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
