// ============================================================
// LEGENDA SPACE — РОЗШИРЕНИЙ КОСМОС (COSMIC LEGEND)
// Орбітальні станції зі стиковкою, чорні діри, кислотні шторми,
// трафік цивільних кораблів, піратські рейди й ПЛАВНИЙ бій.
// Космос — це подорож під музику, а не коридор між кнопками.
// Моделі кораблів: Quaternius Ultimate Spaceships (CC0).
// Турелі станцій: Quaternius Turret Pack (CC0).
// ============================================================
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { PLANETS, GALAXIES, SPACE_ZONES, BLACK_HOLES, ACID_STORMS,
         NATION_TINT, TURRET_MODELS, FACTIONS } from './data.js';
import { G, Bus, planetById, planetPos, addXp, addInv, save, questProgress } from './systems.js';
import { prompt, toast } from './ui.js';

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

// ---------- процедурні міні-кораблі для трафіку ----------
export function buildMiniShip(tintHex, kind = 0) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({
    color: '#cfd8e6', roughness: 0.5, metalness: 0.25, emissive: 0x2a3244, emissiveIntensity: 0.5,
  });
  const dark = new THREE.MeshStandardMaterial({ color: '#39445c', roughness: 0.55, metalness: 0.4 });
  if (kind === 0) {
    // шатл
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 3.4, 6, 10), body);
    hull.rotation.x = Math.PI / 2; g.add(hull);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 10), body);
    nose.rotation.x = -Math.PI / 2; nose.position.z = -3.2; g.add(nose);
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.5), body);
      w.position.set(s * 1.6, -0.1, 1.2); w.rotation.y = s * 0.3; g.add(w);
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 1.0, 8), dark);
      eng.rotation.x = Math.PI / 2; eng.position.set(s * 0.8, -0.1, 2.2); g.add(eng);
    }
  } else if (kind === 1) {
    // вантажівка
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 5.2), body);
    g.add(hull);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 1.6), dark);
    cab.position.z = -3.0; g.add(cab);
    for (const s of [-1, 1]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 2.6), body);
      box.position.set(s * 1.8, 0, 0.4); g.add(box);
    }
  } else {
    // перехоплювач
    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.8, 5.4, 8), body);
    hull.rotation.x = -Math.PI / 2; g.add(hull);
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.14, 1.2), dark);
      w.position.set(s * 1.7, 0, 1.4); w.rotation.z = s * -0.16; g.add(w);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 1.1), dark);
      fin.position.set(s * 3.0, 0.5, 1.8); g.add(fin);
    }
  }
  tintObject(g, tintHex, 0.42);
  g.scale.setScalar(1.35);
  return g;
}

// ---------- піратський рейдер (на GLB Insurgent або процедурний) ----------
function buildRaider(fallbackGlow) {
  const g = new THREE.Group();
  const hullM = new THREE.MeshStandardMaterial({
    color: '#7e3a34', roughness: 0.45, metalness: 0.4, emissive: 0x35100c, emissiveIntensity: 0.7,
  });
  const darkM = new THREE.MeshStandardMaterial({ color: '#2c2026', roughness: 0.5, metalness: 0.5 });
  const hull = new THREE.Mesh(new THREE.ConeGeometry(1.1, 6.0, 6), hullM);
  hull.rotation.x = -Math.PI / 2; g.add(hull);
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.2, 1.6), darkM);
    w.position.set(s * 2.0, 0, 1.6); w.rotation.y = s * 0.42; w.rotation.z = s * -0.14; g.add(w);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.4, 6), darkM);
    gun.rotation.x = Math.PI / 2; gun.position.set(s * 1.2, -0.3, -2.2); g.add(gun);
  }
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.6, 6), darkM);
  spike.rotation.x = Math.PI / 2; spike.position.z = 3.4; g.add(spike);
  const eng = new THREE.Sprite(new THREE.SpriteMaterial({
    map: fallbackGlow, color: '#ff7a5a', transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  eng.position.z = 4.2; eng.scale.setScalar(2.6); g.add(eng);
  g.scale.setScalar(1.5);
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
    this.built = true;
  }

  // ---------------- ОРБІТАЛЬНІ СТАНЦІЇ ----------------
  buildStationMesh(faction) {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({
      color: '#93a2b8', roughness: 0.42, metalness: 0.55, emissive: 0x1c2636, emissiveIntensity: 0.55,
    });
    const dark = new THREE.MeshStandardMaterial({ color: '#3a465e', roughness: 0.5, metalness: 0.6 });
    const accentC = FACTIONS[faction] ? FACTIONS[faction].color : '#7ce0ff';
    const accent = new THREE.MeshStandardMaterial({
      color: accentC, emissive: new THREE.Color(accentC), emissiveIntensity: 1.4, roughness: 0.3,
    });
    // головне кільце
    const ring = new THREE.Mesh(new THREE.TorusGeometry(58, 6.5, 10, 40), metal);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    // світні вікна по кільцю
    const winRing = new THREE.Mesh(new THREE.TorusGeometry(58, 2.2, 6, 40), accent);
    winRing.rotation.x = Math.PI / 2;
    winRing.position.y = 4.4;
    g.add(winRing);
    // центральний хаб
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(11, 13, 46, 12), metal);
    g.add(hub);
    const hubTop = new THREE.Mesh(new THREE.SphereGeometry(9, 12, 10), accent);
    hubTop.position.y = 24; g.add(hubTop);
    // спиці
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(52, 2.4, 3.4), dark);
      spoke.rotation.y = (i / 4) * Math.PI * 2;
      g.add(spoke);
    }
    // стикувальні бокси (docking bays)
    for (const s of [-1, 1]) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 22), dark);
      bay.position.set(s * 30, -2, 0);
      g.add(bay);
      const bayLight = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: accentC, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      bayLight.position.set(s * 30, -2, -11);
      bayLight.scale.setScalar(9);
      g.add(bayLight);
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
    beacon.position.y = 30;
    beacon.scale.setScalar(16);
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
    g.userData.spin = ring;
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
      const mesh = buildMiniShip(NATION_TINT[nation], i % 3);
      parent.add(mesh);
      this.traffic.push({
        mesh, name: NAMES[i % NAMES.length], nation,
        from: null, to: null, t: 0, dur: 1, speed: 14 + Math.random() * 10,
        hailed: false,
      });
      this.newRoute(this.traffic[i]);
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

    // станції обертаються повільно, вогні пульсують
    for (const st of this.stations) {
      if (st.mesh.userData.spin) st.mesh.userData.spin.rotation.z += dt * 0.04;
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
