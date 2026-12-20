import * as THREE from 'three';

/* PlanetLife — життя навколо планет LEGENDA.SPACE:
   1) супутники (1–3 місяці) на нахилених орбітах;
   2) кораблі-супутники, що кружляють навколо планети (з пульсуючим
      двигуном);
   3) маленькі ланцюжки астероїдів (дуги з каменів, що повільно
       обертаються і кувирляються);
   4) мусор/уламки — дрібні металеві шматки в оболонці біля планети;
   5) легкі світіння-маяки (теплі/холодні, м'яко миготять — без
      великих ореолів).
   Все дешеве: спільні геометрії/матеріали, невеликі розміри,
   обертання через animList. Освітлення — від сонця (Lambert/Standard),
   тому на нічній стороні супутники темніють разом з планетою. */

function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- спільні ресурси (створюються один раз) ----------
const MOON_GEO = new THREE.SphereGeometry(1, 24, 16);

function makeRockGeo(variant) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = 0.72 + 0.5 * Math.abs(Math.sin(v.x * 3.1 + variant * 2.7) * Math.cos(v.y * 2.3 - variant));
    v.multiplyScalar(n * (variant === 2 ? 0.8 : 1));
    pos.setXYZ(i, v.x, v.y, v.z * 0.82); // трохи сплюснуті
  }
  g.computeVertexNormals();
  return g;
}
const ROCK_GEOS = [makeRockGeo(0), makeRockGeo(1), makeRockGeo(2)];

const DEBRIS_GEOS = [
  new THREE.BoxGeometry(1, 0.22, 0.62),
  new THREE.BoxGeometry(0.6, 0.6, 0.14),
  new THREE.TetrahedronGeometry(0.62),
];

const glowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

// текстура місяця: сірий реголіт з кратерами, підфарбована під світ
function moonTexture(hue, seed) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const x = c.getContext('2d');
  const rnd = mulberry(seed * 7 + 3);
  x.fillStyle = `hsl(${hue}, 8%, 62%)`;
  x.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 40; i++) {
    const mx = rnd() * 128, my = rnd() * 64, mr = 1.5 + rnd() * 6;
    x.fillStyle = `hsla(${hue}, 10%, ${38 + rnd() * 14}%, ${0.35 + rnd() * 0.3})`;
    x.beginPath(); x.arc(mx, my, mr, 0, 6.29); x.fill();
    x.fillStyle = `hsla(${hue}, 12%, 78%, 0.25)`;
    x.beginPath(); x.arc(mx - mr * 0.25, my - mr * 0.25, mr * 0.55, 0, 6.29); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// кеш матеріалів за квантованим відтінком (щоб не плодити на планету)
const matCache = new Map();
function bucket(hue) { return Math.round(((hue % 360) + 360) % 360 / 15) * 15; }

function moonMat(hue) {
  const k = 'moon' + bucket(hue);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ map: moonTexture(bucket(hue), bucket(hue)) }));
  return matCache.get(k);
}
function rockMat(hue) {
  const k = 'rock' + bucket(hue);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({
    color: new THREE.Color().setHSL((((bucket(hue) + 20) % 360) / 360), 0.14, 0.4),
  }));
  return matCache.get(k);
}
function debrisMat(hue) {
  const k = 'deb' + bucket(hue);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL((((bucket(hue) + 200) % 360) / 360), 0.12, 0.52),
    roughness: 0.55, metalness: 0.6,
  }));
  return matCache.get(k);
}
function shipMat(hue) {
  const k = 'ship' + bucket(hue);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL((((bucket(hue) + 40) % 360) / 360), 0.2, 0.6),
    roughness: 0.4, metalness: 0.5, emissive: 0x1a1f2a, emissiveIntensity: 0.5,
  }));
  return matCache.get(k);
}

// маленький корабель-супутник: корпус + кабіна + плавники + двигун
const SHIP_HULL = new THREE.CylinderGeometry(0.14, 0.4, 1.7, 6);
const SHIP_COCK = new THREE.SphereGeometry(0.16, 8, 6);
const SHIP_FIN = new THREE.BoxGeometry(0.06, 0.5, 0.5);
function buildShip(hue, size) {
  const g = new THREE.Group();
  const mat = shipMat(hue);
  const hull = new THREE.Mesh(SHIP_HULL, mat);
  hull.rotation.x = Math.PI / 2;
  g.add(hull);
  const cock = new THREE.Mesh(SHIP_COCK, mat);
  cock.position.z = 0.85;
  g.add(cock);
  for (const sx of [-1, 1]) {
    const fin = new THREE.Mesh(SHIP_FIN, mat);
    fin.position.set(sx * 0.3, 0.12, -0.45);
    fin.rotation.z = sx * 0.5;
    g.add(fin);
  }
  const eng = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0x9fd8ff, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  eng.scale.setScalar(0.9);
  eng.position.z = -1.05;
  g.add(eng);
  g.userData.engine = eng;
  g.scale.setScalar(size);
  return g;
}

/* ---------- головна функція ---------- */
export function addPlanetLife({ group, planet, r, hueA, hueB, animList, seed = 1 }) {
  const rnd = mulberry(((seed * 7919 + r * 13) >>> 0) || 7);
  const pos = planet.position;
  const mid = (hueA + hueB) / 2;

  // ---- 1) СУПУТНИКИ: 1–3 місяці на нахилених орбітах ----
  const nMoons = r > 60 ? (rnd() < 0.5 ? 3 : 2) : (rnd() < 0.55 ? 2 : 1);
  for (let i = 0; i < nMoons; i++) {
    const dist = r * (1.75 + rnd() * 1.3 + i * 0.55);
    const size = r * (0.09 + rnd() * 0.07) * (r > 60 ? 1 : 1.25);
    const host = new THREE.Group();
    host.position.copy(pos);
    host.rotation.set((rnd() - 0.5) * 0.7, rnd() * 6.28, (rnd() - 0.5) * 0.5);
    const moon = new THREE.Mesh(MOON_GEO, moonMat(mid + (rnd() - 0.5) * 40));
    moon.scale.setScalar(size);
    moon.position.set(dist, 0, 0);
    moon.rotation.z = (rnd() - 0.5) * 0.6;
    host.add(moon);
    group.add(host);
    const speed = (0.02 + rnd() * 0.055) * (rnd() < 0.2 ? -1 : 1);
    animList.push({ obj: host, fn: (t, dt) => {
      host.rotation.y += dt * speed;
      moon.rotation.y += dt * 0.05;
    } });
  }

  // ---- 2) КОРАБЛІ-СУПУТНИКИ: кружляють, двигун пульсує ----
  const nShips = r > 60 ? 3 + (rnd() < 0.5 ? 1 : 0) : 2;
  for (let i = 0; i < nShips; i++) {
    const dist = r * (1.35 + rnd() * 0.55);
    const host = new THREE.Group();
    host.position.copy(pos);
    host.rotation.set((rnd() - 0.5) * 1.1, rnd() * 6.28, (rnd() - 0.5) * 0.9);
    const ship = buildShip(mid, Math.max(0.8, r * (0.035 + rnd() * 0.02)));
    ship.position.set(dist, 0, 0);
    ship.rotation.y = Math.PI / 2;   // ніс по напряму польоту
    host.add(ship);
    group.add(host);
    const speed = (0.14 + rnd() * 0.18) * (rnd() < 0.3 ? -1 : 1);
    const phase = rnd() * 6.28;
    const bobAmp = r * 0.05;
    animList.push({ obj: host, fn: (t, dt) => {
      host.rotation.y += dt * speed;
      ship.position.y = Math.sin(t * 0.7 + phase) * bobAmp;
      ship.rotation.z = Math.sin(t * 0.7 + phase) * 0.25;
      ship.userData.engine.material.opacity = 0.5 + 0.4 * Math.sin(t * 3 + phase);
    } });
  }

  // ---- 3) ЛАНЦЮЖКИ АСТЕРОЇДІВ: дуги каменів, повільний дрейф ----
  const nChains = r > 60 ? 2 : (rnd() < 0.6 ? 1 : 0);
  for (let cI = 0; cI < nChains; cI++) {
    const chain = new THREE.Group();
    chain.position.copy(pos);
    chain.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.4);
    const baseR = r * (1.55 + rnd() * 0.75);
    const span = 0.8 + rnd() * 0.9;
    const a0 = rnd() * 6.28;
    const nRocks = 10 + Math.floor(rnd() * 7);
    for (let i = 0; i < nRocks; i++) {
      const a = a0 + (i / nRocks) * span;
      const rr = baseR + (rnd() - 0.5) * r * 0.12;
      const rock = new THREE.Mesh(ROCK_GEOS[(rnd() * 3) | 0], rockMat(mid));
      rock.scale.setScalar(r * (0.018 + rnd() * 0.03));
      rock.position.set(Math.cos(a) * rr, (rnd() - 0.5) * r * 0.07, Math.sin(a) * rr);
      rock.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
      chain.add(rock);
      const tumble = 0.2 + rnd() * 0.5;
      animList.push({ obj: rock, fn: (t, dt) => {
        rock.rotation.x += dt * tumble;
        rock.rotation.y += dt * tumble * 0.7;
      } });
    }
    group.add(chain);
    const spin = (0.012 + rnd() * 0.02) * (cI % 2 ? -1 : 1);
    animList.push({ obj: chain, fn: (t, dt) => { chain.rotation.y += dt * spin; } });
  }

  // ---- 4) МУСОР: уламки в оболонці, повільна орбіта групи ----
  const debris = new THREE.Group();
  debris.position.copy(pos);
  const nDeb = 12 + Math.floor(rnd() * 7);
  for (let i = 0; i < nDeb; i++) {
    const piece = new THREE.Mesh(DEBRIS_GEOS[(rnd() * 3) | 0], debrisMat(mid));
    piece.scale.setScalar(r * (0.012 + rnd() * 0.02));
    const a = rnd() * 6.28;
    const rr = r * (1.3 + rnd() * 0.8);
    piece.position.set(Math.cos(a) * rr, (rnd() - 0.5) * r * 0.9, Math.sin(a) * rr);
    piece.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
    debris.add(piece);
    const t1 = 0.3 + rnd() * 0.8;
    animList.push({ obj: piece, fn: (t, dt) => {
      piece.rotation.x += dt * t1;
      piece.rotation.z += dt * t1 * 0.6;
    } });
  }
  group.add(debris);
  const debSpin = 0.008 + rnd() * 0.012;
  animList.push({ obj: debris, fn: (t, dt) => { debris.rotation.y += dt * debSpin; } });

  // ---- 5) МАЯКИ-СВІТІННЯ: маленькі теплі/холодні крапки, м'яко миготять ----
  const accents = [mid + 152, mid - 152, mid + 40];
  const nBeacons = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < nBeacons; i++) {
    const hue = accents[i % accents.length];
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex,
      color: new THREE.Color().setHSL((((hue % 360) + 360) % 360) / 360, 0.75, 0.62),
      transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    spr.scale.setScalar(r * (0.05 + rnd() * 0.05));
    const a = rnd() * 6.28;
    const rr = r * (1.28 + rnd() * 0.6);
    spr.position.set(Math.cos(a) * rr, (rnd() - 0.5) * r * 0.8, Math.sin(a) * rr);
    group.add(spr);
    const phase = rnd() * 6.28, f = 1.2 + rnd() * 1.6;
    const baseOp = 0.35 + rnd() * 0.3;
    animList.push({ obj: spr, fn: (t) => {
      spr.material.opacity = baseOp * (0.55 + 0.45 * Math.sin(t * f + phase));
    } });
  }
}
