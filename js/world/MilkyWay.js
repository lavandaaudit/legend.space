import * as THREE from 'three';

// MILKY WAY — Чумацький Шлях (v5): величезна смуга далекого світу,
// перекинута через усе небо. Складається з:
//   * ~9 тис. дрібних зір уздовж великого кола (тонкий диск + гало + балдж);
//   * м'якого дифузного сяйва (великі additive-спрайти);
//   * темних пилових смуг (NormalBlending) — як у справжньому Чумацькому Шляху.
// Живе у camera-locked skyGroup (як зорі й сонце) — до смуги не долетіти,
// вона повільно пливе навкруги власної осі.

const VERT = /* glsl */`
attribute float aSize;
attribute float aSeed;
attribute float aWarm;
uniform float uTime;
uniform float uPR;
varying float vTw;
varying float vSeed;
varying float vWarm;
void main() {
  vSeed = aSeed;
  vWarm = aWarm;
  vTw = 0.5 + 0.5 * sin(uTime * (0.25 + aSeed * 1.4) + aSeed * 40.0);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPR;
}`;

const FRAG = /* glsl */`
varying float vTw;
varying float vSeed;
varying float vWarm;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.06, d) * (0.55 + vTw * 0.65);
  vec3 col;
  if (vWarm > 1.5) {
    col = vec3(1.0, 0.62, 0.72);            // рожеві HII-вузли
  } else {
    col = mix(vec3(0.86, 0.9, 1.0), vec3(1.0, 0.92, 0.78), vWarm);
  }
  gl_FragColor = vec4(col, a);
}`;

function gauss(rnd) {
  // приблизний нормальний розподіл (сума 4 рівномірних)
  return (rnd() + rnd() + rnd() + rnd() - 2) * 0.5;
}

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

export class MilkyWay {
  constructor(skyGroup) {
    this.group = new THREE.Group();
    skyGroup.add(this.group);

    // вісь смуги: нахилена, щоб Чумацький Шлях ішов по діагоналі неба
    const axis = new THREE.Vector3(0.42, 0.82, 0.39).normalize();
    const e1 = new THREE.Vector3(1, 0, 0).sub(axis.clone().multiplyScalar(axis.x)).normalize();
    const e2 = axis.clone().cross(e1).normalize();
    this.axis = axis;

    const R = 8200;
    const rnd = Math.random;
    const N = 9200;
    const pos = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const seed = new Float32Array(N);
    const warm = new Float32Array(N);
    const bulge = 0.35;   // напрямок балджа на колі

    for (let i = 0; i < N; i++) {
      const kind = rnd();
      let theta, spread, rr;
      if (kind < 0.62) {          // тонкий диск смуги
        theta = rnd() * Math.PI * 2;
        spread = 0.055 + 0.05 * Math.exp(-Math.pow(theta - bulge, 2) / 0.5);
        rr = R + gauss(rnd) * 260;
      } else if (kind < 0.92) {   // розмите гало навкруги смуги
        theta = rnd() * Math.PI * 2;
        spread = 0.16 + rnd() * 0.1;
        rr = R + gauss(rnd) * 420;
      } else {                    // балдж — ядро шляху
        theta = bulge + gauss(rnd) * 0.38;
        spread = 0.13 + rnd() * 0.08;
        rr = R + gauss(rnd) * 300 + 300 * Math.exp(-Math.pow(theta - bulge, 2) / 0.2);
      }
      const dir = e1.clone().multiplyScalar(Math.cos(theta))
        .add(e2.clone().multiplyScalar(Math.sin(theta)))
        .add(axis.clone().multiplyScalar(gauss(rnd) * spread))
        .normalize();
      pos[i * 3] = dir.x * rr;
      pos[i * 3 + 1] = dir.y * rr;
      pos[i * 3 + 2] = dir.z * rr;
      size[i] = (1.2 + Math.pow(rnd(), 2.4) * 4.4) * (0.8 + 0.4 * Math.exp(-Math.pow(theta - bulge, 2) / 0.4));
      seed[i] = rnd();
      warm[i] = rnd() * 0.8;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aWarm', new THREE.BufferAttribute(warm, 1));
    this.uniforms = {
      uTime: { value: 0 },
      uPR: { value: Math.min(window.devicePixelRatio, 2) },
    };
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending,
      vertexShader: VERT, fragmentShader: FRAG,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    // дифузне сяйво смуги + балдж
    const dot = softDot();
    const glows = [
      { th: bulge, s: 5600, o: 0.26, c: '#ffe9cf' },
      { th: bulge + 1.4, s: 4600, o: 0.16, c: '#e8eeff' },
      { th: bulge + 3.0, s: 5000, o: 0.14, c: '#e2e9ff' },
      { th: bulge + 4.4, s: 4600, o: 0.15, c: '#e8e4ff' },
      { th: bulge + 5.5, s: 4200, o: 0.12, c: '#dfe7ff' },
    ];
    for (const gl of glows) {
      const dir = e1.clone().multiplyScalar(Math.cos(gl.th)).add(e2.clone().multiplyScalar(Math.sin(gl.th))).normalize();
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: dot, color: gl.c, transparent: true, opacity: gl.o,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      s.scale.setScalar(gl.s);
      s.position.copy(dir).multiplyScalar(R * 0.96);
      this.group.add(s);
    }

    // темні пилові смуги (NormalBlending) — розриви сяйва
    const darks = 5;
    for (let i = 0; i < darks; i++) {
      const th = bulge + 0.8 + (i / darks) * 5.0 + (rnd() - 0.5) * 0.4;
      const dir = e1.clone().multiplyScalar(Math.cos(th)).add(e2.clone().multiplyScalar(Math.sin(th))).normalize();
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: dot, color: '#04060c', transparent: true, opacity: 0.30,
        blending: THREE.NormalBlending, depthWrite: false, fog: false,
      }));
      s.scale.setScalar(2600 + rnd() * 1800);
      s.position.copy(dir).multiplyScalar(R * 0.985);
      this.group.add(s);
    }
  }

  update(t, dt) {
    this.uniforms.uTime.value = t;
    // повільне пливіння неба навкруги осі шляху
    this.group.rotateOnAxis(this.axis, dt * 0.00045);
  }
}
