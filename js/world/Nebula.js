import * as THREE from 'three';

// Volumetric-looking nebula clouds, rendered as one InstancedMesh of camera-
// facing soft quads with per-instance color, size, seed and drift.
// One draw call for the whole sky of clouds.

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

const FRAG = /* glsl */`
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

export class Nebula {
  constructor(parent, zones, pathPoints, artworks = []) {
    const instances = [];
    // normalize: raw collection zones -> {center, colors}
    const Z = zones.map(z => ({
      center: new THREE.Vector3().fromArray(z.center),
      nebA: z.palette.nebA,
      nebB: z.palette.nebB,
    }));
    // clusters around every zone — гущі й величіні; драма лишається у складках
    for (const z of Z) {
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 260 + Math.random() * 1050;
        instances.push({
          p: [z.center.x + Math.cos(a) * r, z.center.y + (Math.random() - 0.5) * 560, z.center.z + Math.sin(a) * r],
          colorA: z.nebA, colorB: z.nebB,
          size: 500 + Math.random() * 860,
          seed: Math.random(),
        });
      }
      // гігантська завіса — «стіна» газу над самою галактикою (v3: нові великі туманності)
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        const rr = 300 + Math.random() * 700;
        instances.push({
          p: [z.center.x + Math.cos(a) * rr, z.center.y + 620 + Math.random() * 340, z.center.z + Math.sin(a) * rr],
          colorA: z.nebA, colorB: z.nebB,
          size: 1500 + Math.random() * 1100,
          seed: Math.random(),
        });
      }
    }
    // small clouds hugging every artwork station — the frames sit IN gas,
    // edges of each work sink into the cloud (count trimmed for mobile GPUs)
    for (const a of artworks) {
      const ap = a.position;
      const pal = Z[a.zone % Z.length] || Z[0];
      for (let i = 0; i < 7; i++) {
        const a2 = Math.random() * Math.PI * 2;
        const r2 = 22 + Math.random() * 78;
        instances.push({
          p: [ap[0] + Math.cos(a2) * r2, ap[1] + (Math.random() - 0.5) * 60, ap[2] + Math.sin(a2) * r2],
          colorA: pal.nebA, colorB: pal.nebB,
          size: 130 + Math.random() * 230,
          seed: Math.random(),
        });
      }
      // close veils right across the frame — the picture seen through torn gas
      for (let i = 0; i < 3; i++) {
        instances.push({
          p: [ap[0] + (Math.random() - 0.5) * 66, ap[1] + (Math.random() - 0.5) * 44, ap[2] + (Math.random() - 0.5) * 34],
          colorA: pal.nebA, colorB: pal.nebB,
          size: 200 + Math.random() * 240,
          seed: Math.random(),
        });
      }
    }
    // scattered along the journey path — два тихі хмари на кожен waypoint + величінні рибони між галактиками
    for (let i = 0; i < pathPoints.length; i++) {
      const p = pathPoints[i];
      for (let k = 0; k < 2; k++) {
        instances.push({
          p: [p[0] + (Math.random() - 0.5) * 1300, p[1] + (Math.random() - 0.5) * 620, p[2] + (Math.random() - 0.5) * 1300],
          colorA: Z[i % Z.length].nebA,
          colorB: Z[i % Z.length].nebB,
          size: 460 + Math.random() * 640,
          seed: Math.random(),
        });
      }
    }
    // v3: нові «міжгалактичні» туманності — величезні стрічки посеред порожнечі
    for (let i = 0; i < pathPoints.length - 1; i++) {
      const a = new THREE.Vector3().fromArray(pathPoints[i]);
      const b = new THREE.Vector3().fromArray(pathPoints[i + 1]);
      const ribbonN = 7;
      for (let k = 0; k < ribbonN; k++) {
        const t = (k + Math.random() * 0.6) / ribbonN;
        const mid = a.clone().lerp(b, t);
        const side = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5) * 0.4, (Math.random() - 0.5)).normalize().multiplyScalar(180 + Math.random() * 420);
        instances.push({
          p: [mid.x + side.x, mid.y + side.y, mid.z + side.z],
          colorA: Z[i % Z.length].nebA,
          colorB: Z[(i + 1) % Z.length].nebB,
          size: 950 + Math.random() * 950,
          seed: Math.random(),
        });
      }
    }

    const geo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    geo.index = plane.index;
    geo.attributes.position = plane.attributes.position;
    geo.attributes.uv = plane.attributes.uv;
    const N = instances.length;
    const colors = new Float32Array(N * 3);
    const seeds = new Float32Array(N);
    const sizes = new Float32Array(N);
    const offs = new Float32Array(N * 3);
    const cA = new THREE.Color(); const cB = new THREE.Color();
    instances.forEach((inst, i) => {
      cA.set(inst.colorA); cB.set(inst.colorB);
      cA.lerp(cB, Math.random() * 0.85);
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

    this.uniforms = { uTime: { value: 0 }, uBoost: { value: 0.5 }, uCamPos: { value: new THREE.Vector3() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  update(t, dt, camPos) {
    this.uniforms.uTime.value = t;
    if (camPos) this.uniforms.uCamPos.value.copy(camPos);
  }
}
