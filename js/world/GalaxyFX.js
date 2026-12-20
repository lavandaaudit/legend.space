import * as THREE from 'three';
import { WORLD_SCALE } from '../data.js';

// GALAXY FX — giant faraway living structures that give the sky its depth:
//   * a spiral galaxy (two arms, bulge, HII knots, differential rotation)
//   * a ring galaxy (elliptical halo + luminous bar + hot core)
//   * shell nebulae (Helix-style expanding gas shells with polar jets and a
//     white core) blooming above chosen worlds
//   * v5: SUPERNOVA REMNANT (варіант 04) — волокниста оболонка вибуху
// All are pure particle systems: additive points, slow rotation, no fog.

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const VERT = /* glsl */`
attribute float aSize;
attribute vec3 aColor;
attribute float aSeed;
uniform float uTime;
uniform float uPR;
varying vec3 vColor;
varying float vTw;
void main() {
  vColor = aColor;
  vTw = 0.55 + 0.45 * sin(uTime * (0.6 + aSeed * 2.2) + aSeed * 40.0);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPR * (150.0 / max(1.0, -mv.z));
}`;

const FRAG = /* glsl */`
uniform sampler2D uMap;
varying vec3 vColor;
varying float vTw;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vColor * (0.75 + vTw * 0.6), t.a * vTw);
}`;

function makeCloud(parent, items, opts) {
  // items: [{x,y,z,size,seed,col:THREE.Color}]
  const n = items.length;
  const pos = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const col = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  items.forEach((p, i) => {
    pos.set([p.x, p.y, p.z], i * 3);
    size[i] = p.size;
    seed[i] = p.seed;
    col.set([p.col.r, p.col.g, p.col.b], i * 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPR: { value: Math.min(window.devicePixelRatio, 2) },
      uMap: { value: softDot() },
    },
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m);
  pts.position.fromArray(opts.position);
  pts.rotation.set(opts.tilt || 0, opts.yaw || 0, opts.roll || 0);
  pts.frustumCulled = false;
  parent.add(pts);
  return { pts, uniforms: m.uniforms, spin: opts.spin || 0.01 };
}

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class GalaxyFX {
  constructor(parent, zones) {
    this.items = [];

    /* ---------- I. the spiral galaxy (variant 1) ---------- */
    this._buildSpiral(parent, [150 * WORLD_SCALE, 780, -470 * WORLD_SCALE]);

    /* ---------- II. the ring galaxy (variant 2) ---------- */
    this._buildRing(parent, [560 * WORLD_SCALE, 1080, 790 * WORLD_SCALE]);

    /* ---------- III. shell nebulae (Helix, варіант 03) — тепер шість,
       біля головних світів шести зон, ближче й більші ---------- */
    const shellZones = [0, 2, 3, 5, 7, 8];
    for (const zi of shellZones) {
      const z = zones[zi] || zones[0];
      const a = 0.7 + zi * 1.9;
      const d = 520 + (zi % 3) * 130;
      this._buildShell(parent, [
        z.center[0] + Math.cos(a) * d,
        z.center[1] + 300 + (zi % 4) * 60,
        z.center[2] + Math.sin(a) * d,
      ], z.palette, zi * 3.1);
    }

    /* ---------- IV. наднова (варіант 04) — між Багровим світом
       і Аква-глибиною, посеред ніде ---------- */
    const snA = new THREE.Vector3().fromArray(zones[4].center);
    const snB = new THREE.Vector3().fromArray(zones[7].center);
    const snPos = snA.clone().lerp(snB, 0.5).add(new THREE.Vector3(140, 360, -220));
    this._buildSupernova(parent, snPos.toArray(), zones[4].palette);
  }

  /* spiral: bulge + two winding arms + pink HII knots + blue rim */
  _buildSpiral(parent, at) {
    const rnd = mulberry(77);
    const items = [];
    const C = {
      core: new THREE.Color('#ffe6b8'),
      mid: new THREE.Color('#ffc9a0'),
      hii: new THREE.Color('#ff8fb8'),
      arm: new THREE.Color('#9fb8ff'),
    };
    const N = 9000;
    for (let i = 0; i < N; i++) {
      const bulge = i < 1800;
      let r, a0, z, size, col;
      if (bulge) {
        r = Math.pow(rnd(), 2.2) * 90 + 6;
        a0 = rnd() * 6.2831;
        z = (rnd() - 0.5) * 40 * Math.exp(-r / 60);
        size = 5 + rnd() * 10;
        col = C.core;
      } else {
        const arm = (i % 2) * Math.PI;
        r = 90 + Math.pow(rnd(), 0.8) * 330;
        const spread = (rnd() - 0.5) * (rnd() - 0.5) * 0.9;
        a0 = arm + r * 0.052 + spread * 1.2;
        z = (rnd() - 0.5) * 26 * (1 - r / 520);
        size = 4 + rnd() * 11;
        col = rnd() < 0.06 ? C.hii : (rnd() < 0.45 ? C.mid : C.arm);
      }
      const tw = 0.55 + 0.45 * Math.sin(rnd() * 6.2831);
      const a = a0;
      items.push({
        x: Math.cos(a) * r, y: Math.sin(a) * r * 1.0, z: z * 1.0,
        size: size * tw, seed: rnd(), col,
      });
    }
    // soft halo glow at the core
    items.push({ x: 0, y: 0, z: 0, size: 260, seed: 0.4, col: C.core });
    const g = makeCloud(parent, items, {
      position: at, tilt: 1.05, yaw: 0.2, spin: 0.0045,
    });
    this.items.push(g);
  }

  /* ring: luminous elliptical halo + tilted bar + blazing nucleus */
  _buildRing(parent, at) {
    const rnd = mulberry(313);
    const items = [];
    const C = {
      ring: new THREE.Color('#7fe0ff'),
      outer: new THREE.Color('#4a8ac0'),
      bar: new THREE.Color('#ffd9a0'),
      core: new THREE.Color('#fff2dd'),
    };
    const N = 7200;
    for (let i = 0; i < N; i++) {
      let r, a, size, col;
      if (i < 900) { // the bar
        const u = (rnd() - 0.5) * 2;
        const x = u * 210, y = (rnd() - 0.5) * 16;
        size = 4 + rnd() * 9;
        col = rnd() < 0.25 ? C.core : C.bar;
        items.push({ x, y, z: y * 0.4, size, seed: rnd(), col });
        continue;
      }
      if (i < 1400) { // nucleus
        r = Math.pow(rnd(), 1.8) * 46;
        a = rnd() * 6.2831;
        size = 6 + rnd() * 12;
        col = C.core;
      } else { // the ring + sparse halo
        const ringed = rnd() < 0.8;
        r = ringed ? 330 + (rnd() - 0.5) * 60 : Math.pow(rnd(), 0.6) * 330;
        a = rnd() * 6.2831;
        size = 3.5 + rnd() * 9;
        col = ringed ? (rnd() < 0.2 ? C.core : C.ring) : C.outer;
      }
      items.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.94, z: (rnd() - 0.5) * 18, size, seed: rnd(), col });
    }
    items.push({ x: 0, y: 0, z: 0, size: 210, seed: 0.6, col: C.core });
    const g = makeCloud(parent, items, {
      position: at, tilt: 0.85, yaw: -0.5, roll: 0.25, spin: -0.003,
    });
    this.items.push(g);
  }

  /* shell nebula: three expanding gas shells, bright equatorial rim,
     polar jets, white dwarf core */
  _buildShell(parent, at, palette, seed = 0) {    const rnd = mulberry((Math.round(at[0] + at[2]) | 0) + Math.round(seed * 1000));
    const C = {
      rim: new THREE.Color(palette.light),
      rim2: new THREE.Color(palette.accent),
      gas: new THREE.Color(palette.nebB),
      jet: new THREE.Color(palette.nebA),
    };
    const items = [];
    const shells = 3;
    const per = 1200;
    const baseR = 200;
    for (let k = 0; k < shells; k++) {
      for (let i = 0; i < per; i++) {
        const a = rnd() * 6.2831;
        const b = Math.acos(2 * rnd() - 1);
        const th = (rnd() - 0.5);
        const R = baseR + k * 115 + th * 34;
        const sb = Math.sin(b), cb = Math.cos(b);
        const dx = sb * Math.cos(a), dy = cb, dz = sb * Math.sin(a);
        const rim = Math.exp(-Math.pow(cb / 0.4, 2));
        const col = rim > 0.45 ? (rim > 0.75 ? C.rim : C.rim2) : C.gas;
        items.push({
          x: dx * R, y: dy * R, z: dz * R,
          size: (3 + rim * 8) * (0.7 + rnd() * 0.6),
          seed: rnd(), col,
        });
      }
    }
    for (let i = 0; i < 320; i++) { // polar jets
      const d = rnd();
      const L = 320 * d;
      const spread = (rnd() - 0.5) * 40 * (0.3 + d);
      const ph = rnd() * 6.2831;
      const up = i % 2 === 0 ? 1 : -1;
      items.push({
        x: spread * Math.cos(ph), y: up * L, z: spread * Math.sin(ph),
        size: (2.5 + d * 5), seed: rnd(), col: C.jet,
      });
    }
    items.push({ x: 0, y: 0, z: 0, size: 170, seed: 0.3, col: new THREE.Color('#ffffff') });
    const g = makeCloud(parent, items, {
      position: at, tilt: 0.55, yaw: rnd() * 6.28, spin: 0.008,
    });
    this.items.push(g);
  }

  /* наднова (варіант 04): волокниста оболонка вибуху — нитки-пасма
     по сфері, яскравий обід ударної хвилі, сліпуче ядро */
  _buildSupernova(parent, at, palette) {
    const rnd = mulberry(90210);
    const C = {
      core: new THREE.Color('#fff6e0'),
      hot: new THREE.Color(palette.light),
      fil: new THREE.Color(palette.nebA),
      deep: new THREE.Color(palette.nebB),
      edge: new THREE.Color('#8fd8ff'),
    };
    const items = [];
    const filaments = 26;
    const R = 330;
    for (let f = 0; f < filaments; f++) {
      // випадкова дуга на сфері — «нитка» викинутого газу
      const ax = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      const up = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(ax).normalize();
      const span = 1.2 + rnd() * 2.2;
      const a0 = rnd() * 6.2831;
      const wobble = rnd() * 0.5;
      const per = 130;
      for (let i = 0; i < per; i++) {
        const t = i / per;
        const ang = a0 + t * span;
        const rr = R * (0.72 + 0.3 * Math.sin(t * Math.PI) + (rnd() - 0.5) * 0.14 + wobble * Math.sin(ang * 2.0) * 0.08);
        const dir = ax.clone().multiplyScalar(Math.cos(ang)).add(up.clone().multiplyScalar(Math.sin(ang))).normalize();
        const rimT = Math.exp(-Math.pow((rr / R - 1.0) / 0.16, 2));   // обід ударної хвилі
        const col = rimT > 0.5 ? (rnd() < 0.5 ? C.edge : C.hot) : (rnd() < 0.6 ? C.fil : C.deep);
        items.push({
          x: dir.x * rr, y: dir.y * rr, z: dir.z * rr,
          size: (2.5 + rimT * 6 + rnd() * 3),
          seed: rnd(), col,
        });
      }
    }
    for (let i = 0; i < 700; i++) { // розсіяний газ навколо вибуху
      const a = rnd() * 6.2831;
      const b = Math.acos(2 * rnd() - 1);
      const rr = R * (0.4 + Math.pow(rnd(), 0.7) * 0.75);
      const sb = Math.sin(b);
      items.push({
        x: sb * Math.cos(a) * rr, y: Math.cos(b) * rr, z: sb * Math.sin(a) * rr,
        size: 2 + rnd() * 4, seed: rnd(),
        col: rnd() < 0.5 ? C.deep : C.fil,
      });
    }
    items.push({ x: 0, y: 0, z: 0, size: 240, seed: 0.35, col: C.core });
    const g = makeCloud(parent, items, {
      position: at, tilt: 0.4, yaw: rnd() * 6.28, spin: 0.005,
    });
    this.items.push(g);
  }

  update(t, dt) {
    for (const it of this.items) {
      it.uniforms.uTime.value = t;
      if (it.spin) it.pts.rotation.y += dt * it.spin;
    }
  }
}
