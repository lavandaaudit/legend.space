import * as THREE from 'three';

// THE FLOW OF TIME — a luminous river of moments running along the journey
// between the worlds.

const RIVER_VERT = /* glsl */`
attribute float aSize;
attribute float aSeed;
uniform float uTime;
uniform float uPR;
varying float vA;
varying float vSeed;
void main() {
  vSeed = aSeed;
  float tw = sin(uTime * (0.8 + aSeed * 2.0) + aSeed * 50.0) * 0.5 + 0.5;
  vA = 0.35 + tw * 0.65;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPR * (130.0 / max(1.0, -mv.z));
}`;

const RIVER_FRAG = /* glsl */`
uniform vec3 uColor;
varying float vA;
varying float vSeed;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float core = smoothstep(0.16, 0.02, d);
  float a = (smoothstep(0.5, 0.08, d) * vA + core) * 0.9;
  gl_FragColor = vec4(uColor * (0.7 + core * 1.4), a);
}`;

export class TimeFlow {
  constructor(parent, zoneCenters, paletteGetter) {
    this.paletteGetter = paletteGetter;
    this.group = new THREE.Group();
    parent.add(this.group);

    // path through the worlds, lifted a little above the corridor
    const pts = zoneCenters.map(c => new THREE.Vector3(c.x, c.y + 26, c.z));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.6);

    // pre-sample the curve
    const SAMPLES = 2048;
    this.samples = [];
    for (let i = 0; i <= SAMPLES; i++) this.samples.push(this.curve.getPointAt(i / SAMPLES));

    /* ---- the river of moments ---- */
    const N = 1100;
    const pos = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const seed = new Float32Array(N);
    this.flow = [];
    for (let i = 0; i < N; i++) {
      this.flow.push({
        t: Math.random(),
        speed: 0.0035 + Math.random() * 0.010,
        offR: 3 + Math.pow(Math.random(), 1.6) * 30,
        offA: Math.random() * Math.PI * 2,
        seed: Math.random(),
      });
      size[i] = 1.2 + Math.random() * 3.4;
      seed[i] = this.flow[i].seed;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.riverUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#ffd9a0') },
      uPR: { value: Math.min(window.devicePixelRatio, 2) },
    };
    this.river = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.riverUniforms,
      vertexShader: RIVER_VERT, fragmentShader: RIVER_FRAG,
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    }));
    this.river.frustumCulled = false;
    this.group.add(this.river);
  }

  _tmp = new THREE.Vector3();

  _pointAt(t) {
    const s = this.samples;
    const f = t * (s.length - 1);
    const i = Math.floor(f);
    const a = s[Math.min(i, s.length - 1)];
    const b = s[Math.min(i + 1, s.length - 1)];
    return this._tmp.copy(a).lerp(b, f - i); // never mutate the samples
  }

  update(t, dt, palette) {
    this.riverUniforms.uTime.value = t;
    this.riverUniforms.uColor.value.lerp(palette.light, 0.02);
    const pos = this.river.geometry.attributes.position;
    const arr = pos.array;
    for (let i = 0; i < this.flow.length; i++) {
      const f = this.flow[i];
      f.t = (f.t + f.speed * dt) % 1;
      const p = this._pointAt(f.t);
      // stable perpendicular offset
      const wob = Math.sin(t * 0.4 + f.seed * 30.0);
      arr[i * 3] = p.x + Math.cos(f.offA + t * 0.05) * f.offR;
      arr[i * 3 + 1] = p.y + Math.sin(f.offA * 2.0 + wob) * f.offR * 0.45;
      arr[i * 3 + 2] = p.z + Math.sin(f.offA + t * 0.05) * f.offR;
    }
    pos.needsUpdate = true;
  }
}
