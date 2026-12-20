import * as THREE from 'three';

// Volumetric-looking nebula clouds, rendered as one InstancedMesh of camera-
// facing soft quads with per-instance color, size, seed and drift.
// One draw call for the whole sky of clouds.
//
// v5 «КОСМІЧНИЙ ДЕКОР»: три шари замість одного:
//   1) світні туманності (як раніше, розріджені під розширений всесвіт);
//   2) ЕМІСІЙНІ ЗАВІСИ ЗА ПЛАНЕТАМИ — велика хмара газу просто за світом,
//      планета читається силуетом на тлі сяйва (варіант 01);
//   3) ТЕМНІ ПИЛОВІ СМУГИ — NormalBlending шар: чорні стрічки пилу поверх
//      світного газу, дають глибину й драму (варіант 02);
//   плюс СВІТНИЙ ПИЛ НА МАРШРУТАХ (варіант 12) — дрібні зоряні порошинки
//      вздовж ліній автопілота, курс видно оком, не тільки HUD-ом.

const VERT = /* glsl */`
attribute vec3 iColor;
attribute float iSeed;
attribute float iSize;
attribute vec3 instanceTranslation;
uniform vec3 uCamPos;
varying vec2 vUv;
varying vec3 vColor;
varying float vSeed;
varying float vNear;
void main() {
  vUv = uv;
  vColor = iColor;
  vSeed = iSeed;
  float dcam = distance(instanceTranslation, uCamPos);
  // fade clouds out before the camera can touch their hard quad edges
  vNear = smoothstep(48.0, 380.0, dcam);
  vec4 center = vec4(instanceTranslation, 1.0);
  vec4 mv = modelViewMatrix * center;
  mv.x += position.x * iSize;   // camera-facing quad of fixed world size
  mv.y += position.y * iSize;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG_BRIGHT = /* glsl */`
uniform float uTime;
uniform float uBoost;
varying vec2 vUv;
varying vec3 vColor;
varying float vSeed;
varying float vNear;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.03 + vec2(11.3, 7.9); a *= 0.5; }
  return v;
}

void main() {
  // rotate uv very slowly for a living cloud (the gas barely crawls)
  float ang = vSeed * 6.2831 + uTime * 0.002 * (vSeed - 0.5) * 2.0;
  vec2 c = vUv - 0.5;
  vec2 ru = vec2(c.x * cos(ang) - c.y * sin(ang), c.x * sin(ang) + c.y * cos(ang)) + 0.5;
  float n = fbm(ru * 3.4 + vSeed * 17.0);
  n = 0.55 * n + 0.45 * fbm(ru * 7.7 + vSeed * 31.0 + uTime * 0.0015);
  float d = length(vUv - 0.5) * 2.0;
  float fall = smoothstep(1.0, 0.12, d);
  // dark base, structured bright filaments at the folds of the gas
  float body = pow(smoothstep(0.36, 0.86, n), 1.3) * fall;
  float core = smoothstep(0.72, 0.95, n) * fall;
  vec3 col = vColor * (0.42 + body * 1.3) + vec3(1.0, 0.97, 0.9) * core * 0.5;
  float a = body * uBoost * vNear;
  gl_FragColor = vec4(col, a);
}`;

// темні смуги: та сама морфологія газу, але колір — майже чорний;
// малюються NormalBlending поверх світних шарів (silhouette dust)
const FRAG_DARK = /* glsl */`
uniform float uTime;
varying vec2 vUv;
varying vec3 vColor;
varying float vSeed;
varying float vNear;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.03 + vec2(11.3, 7.9); a *= 0.5; }
  return v;
}

void main() {
  float ang = vSeed * 6.2831 + uTime * 0.0025 * (vSeed - 0.5) * 2.0;
  vec2 c = vUv - 0.5;
  vec2 ru = vec2(c.x * cos(ang) - c.y * sin(ang), c.x * sin(ang) + c.y * cos(ang)) + 0.5;
  float n = fbm(ru * 4.1 + vSeed * 23.0);
  n = 0.5 * n + 0.5 * fbm(ru * 8.9 + vSeed * 41.0);
  float d = length(vUv - 0.5) * 2.0;
  float fall = smoothstep(1.0, 0.18, d);
  // витягнуті пасма: підсилюємо смугастість по вертикалі квадра
  float band = smoothstep(0.30, 0.75, n) * smoothstep(0.55, 0.12, abs(c.y)) * fall;
  vec3 col = vColor * 0.35;                    // майже чорний із підтуркою
  float a = band * 0.78 * vNear;
  gl_FragColor = vec4(col, a);
}`;

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Nebula {
  constructor(parent, zones, pathPoints, artworks = []) {
    // normalize: raw collection zones -> {center, colors}
    const Z = zones.map(z => ({
      center: new THREE.Vector3().fromArray(z.center),
      nebA: z.palette.nebA,
      nebB: z.palette.nebB,
      light: z.palette.light,
    }));

    const bright = [];   // {p, colorA, colorB, size, seed}
    const dark = [];     // {p, tint, size, seed}

    // clusters around every zone — розріджені ширше: всесвіт v5 більший,
    // газ має дихати простором, а не кучкуватись біля центру
    for (const z of Z) {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 420 + Math.random() * 1550;
        bright.push({
          p: [z.center.x + Math.cos(a) * r, z.center.y + (Math.random() - 0.5) * 760, z.center.z + Math.sin(a) * r],
          colorA: z.nebA, colorB: z.nebB,
          size: 640 + Math.random() * 1150,
          seed: Math.random(),
        });
      }
      // гігантська завіса — «стіна» газу над самою галактикою
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        const rr = 420 + Math.random() * 980;
        bright.push({
          p: [z.center.x + Math.cos(a) * rr, z.center.y + 900 + Math.random() * 460, z.center.z + Math.sin(a) * rr],
          colorA: z.nebA, colorB: z.nebB,
          size: 2100 + Math.random() * 1500,
          seed: Math.random(),
        });
      }
      // ТЕМНІ СМУГИ ПО ЗОНІ (варіант 02): кілька пасм пилу крізь світний газ
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 520 + Math.random() * 1350;
        dark.push({
          p: [z.center.x + Math.cos(a) * r, z.center.y + (Math.random() - 0.5) * 620, z.center.z + Math.sin(a) * r],
          tint: Math.random() < 0.5 ? z.nebB : z.nebA,
          size: 700 + Math.random() * 950,
          seed: Math.random(),
        });
      }
    }

    // ЕМІСІЙНІ ЗАВІСИ ЗА ПЛАНЕТАМИ (варіант 01) + темні пасма попереду них:
    // artworks у v5 = реєстр світів гри {position, zone, r}
    for (const a of artworks) {
      const ap = a.position;
      const pal = Z[a.zone % Z.length] || Z[0];
      const r = Math.max(22, a.r || 40);
      // напрямок «за планету» — назовні від центру зони: підлітаєш із боку
      // центру і бачиш світ на тлі сяйва
      const out = new THREE.Vector3(ap[0] - pal.center.x, (ap[1] - pal.center.y) * 0.4, ap[2] - pal.center.z);
      if (out.lengthSq() < 1) out.set(Math.random() - 0.5, 0.2, Math.random() - 0.5);
      out.normalize();
      const side = new THREE.Vector3(-out.z, 0.18, out.x).normalize();
      // 3 великі хмари просто за світом
      for (let i = 0; i < 3; i++) {
        const dd = r * (1.9 + Math.random() * 1.1);
        const lat = (Math.random() - 0.5) * r * 1.1;
        bright.push({
          p: [
            ap[0] + out.x * dd + side.x * (Math.random() - 0.5) * r,
            ap[1] + lat,
            ap[2] + out.z * dd + side.z * (Math.random() - 0.5) * r,
          ],
          colorA: pal.nebA, colorB: pal.nebB,
          size: Math.min(1050, Math.max(380, r * (2.4 + Math.random() * 1.8))),
          seed: Math.random(),
        });
      }
      // 2 бокові пасма-обійми (як раніше «frames in gas»)
      for (let i = 0; i < 2; i++) {
        const a2 = Math.random() * Math.PI * 2;
        const r2 = r * (1.3 + Math.random() * 0.9);
        bright.push({
          p: [ap[0] + Math.cos(a2) * r2, ap[1] + (Math.random() - 0.5) * r, ap[2] + Math.sin(a2) * r2],
          colorA: pal.nebA, colorB: pal.nebB,
          size: r * (1.4 + Math.random() * 1.2),
          seed: Math.random(),
        });
      }
      // темна смуга попереду завіси — силуетні шари в глибині кадру
      for (let i = 0; i < 2; i++) {
        const dd = r * (1.0 + Math.random() * 0.8);
        dark.push({
          p: [
            ap[0] + out.x * dd * 0.4 + side.x * (Math.random() - 0.5) * r * 1.6,
            ap[1] + (Math.random() - 0.5) * r * 0.9,
            ap[2] + out.z * dd * 0.4 + side.z * (Math.random() - 0.5) * r * 1.6,
          ],
          tint: pal.nebB,
          size: r * (2.2 + Math.random() * 1.6),
          seed: Math.random(),
        });
      }
    }

    // scattered along the journey path — тихі хмари на кожен waypoint
    for (let i = 0; i < pathPoints.length; i++) {
      const p = pathPoints[i];
      for (let k = 0; k < 2; k++) {
        bright.push({
          p: [p[0] + (Math.random() - 0.5) * 1750, p[1] + (Math.random() - 0.5) * 820, p[2] + (Math.random() - 0.5) * 1750],
          colorA: Z[i % Z.length].nebA,
          colorB: Z[i % Z.length].nebB,
          size: 620 + Math.random() * 880,
          seed: Math.random(),
        });
      }
    }
    // «міжгалактичні» туманності — величезні стрічки посеред порожнечі
    for (let i = 0; i < pathPoints.length - 1; i++) {
      const a = new THREE.Vector3().fromArray(pathPoints[i]);
      const b = new THREE.Vector3().fromArray(pathPoints[i + 1]);
      const ribbonN = 6;
      for (let k = 0; k < ribbonN; k++) {
        const t = (k + Math.random() * 0.6) / ribbonN;
        const mid = a.clone().lerp(b, t);
        const sidev = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5) * 0.4, (Math.random() - 0.5)).normalize().multiplyScalar(260 + Math.random() * 560);
        bright.push({
          p: [mid.x + sidev.x, mid.y + sidev.y, mid.z + sidev.z],
          colorA: Z[i % Z.length].nebA,
          colorB: Z[(i + 1) % Z.length].nebB,
          size: 1250 + Math.random() * 1250,
          seed: Math.random(),
        });
      }
    }

    this.mesh = this._buildInstanced(parent, bright, FRAG_BRIGHT, THREE.AdditiveBlending, {
      uBoost: { value: 0.5 },
    }, 2);
    this.darkMesh = this._buildInstanced(parent, dark, FRAG_DARK, THREE.NormalBlending, {}, 3);

    // СВІТНИЙ ПИЛ НА МАРШРУТАХ (варіант 12): дрібні порошинки вздовж
    // ліній між зонами — м'які, з легким підсвічуванням палітри
    this._buildRouteDust(parent, pathPoints, Z);
  }

  /* одна InstancedMesh м'яких квадрів на весь шар */
  _buildInstanced(parent, items, frag, blending, extraUniforms, renderOrder) {
    const geo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    geo.index = plane.index;
    geo.attributes.position = plane.attributes.position;
    geo.attributes.uv = plane.attributes.uv;
    const N = Math.max(1, items.length);
    const colors = new Float32Array(N * 3);
    const seeds = new Float32Array(N);
    const sizes = new Float32Array(N);
    const offs = new Float32Array(N * 3);
    const cA = new THREE.Color(); const cB = new THREE.Color();
    items.forEach((inst, i) => {
      cA.set(inst.colorA);
      if (inst.colorB) { cB.set(inst.colorB); cA.lerp(cB, Math.random() * 0.85); }
      if (inst.tint) cA.set(inst.tint);
      cA.offsetHSL((Math.random() - 0.5) * 0.04, 0.16, (Math.random() - 0.5) * 0.12); // saturated, alive
      colors.set([cA.r, cA.g, cA.b], i * 3);
      seeds[i] = inst.seed;
      sizes[i] = inst.size;
      offs.set(inst.p, i * 3);
    });
    geo.setAttribute('iColor', new THREE.InstancedBufferAttribute(colors, 3));
    geo.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(sizes, 1));
    geo.setAttribute('instanceTranslation', new THREE.InstancedBufferAttribute(offs, 3));

    const uniforms = {
      uTime: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
      ...extraUniforms,
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    parent.add(mesh);
    mesh.userData.uniforms = uniforms;
    return mesh;
  }

  /* порошинки вздовж кожного сегмента маршруту */
  _buildRouteDust(parent, pathPoints, Z) {
    const perSeg = 30;
    const pts = [];
    const cols = [];
    const cA = new THREE.Color(); const cB = new THREE.Color();
    for (let i = 0; i < pathPoints.length - 1; i++) {
      const a = new THREE.Vector3().fromArray(pathPoints[i]);
      const b = new THREE.Vector3().fromArray(pathPoints[i + 1]);
      cA.set(Z[i % Z.length].nebA); cB.set(Z[i % Z.length].light);
      for (let k = 0; k < perSeg; k++) {
        const t = Math.random();
        const mid = a.clone().lerp(b, t);
        // легка дуга над прямою — порошинки не лінією, а рікою
        const lift = Math.sin(t * Math.PI) * 150;
        pts.push([
          mid.x + (Math.random() - 0.5) * 460,
          mid.y + lift + (Math.random() - 0.5) * 340,
          mid.z + (Math.random() - 0.5) * 460,
        ]);
        const c = cA.clone().lerp(cB, Math.random() * 0.7).offsetHSL(0, 0, 0.18);
        cols.push([c.r, c.g, c.b]);
      }
    }
    const N = pts.length;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    pts.forEach((p, i) => pos.set(p, i * 3));
    cols.forEach((c, i) => col.set(c, i * 3));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({
      size: 26, map: softDot(), vertexColors: true, transparent: true,
      opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
      sizeAttenuation: true, fog: false,
    });
    this.routeDust = new THREE.Points(g, m);
    this.routeDust.frustumCulled = false;
    this.routeDust.renderOrder = 2;
    parent.add(this.routeDust);
  }

  update(t, dt, camPos) {
    this.mesh.userData.uniforms.uTime.value = t;
    this.darkMesh.userData.uniforms.uTime.value = t;
    if (camPos) {
      this.mesh.userData.uniforms.uCamPos.value.copy(camPos);
      this.darkMesh.userData.uniforms.uCamPos.value.copy(camPos);
      // порошинки маршруту трохи мерехтять
      this.routeDust.material.opacity = 0.42 + 0.14 * Math.sin(t * 0.6);
    }
  }
}
