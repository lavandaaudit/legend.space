import * as THREE from 'three';

// THE COSMIC WEB — a giant hologram of the gallery: glowing nodes threaded by
// luminous filaments, with living video "memories" woven between them.
// The videos play as the traveler approaches; pressing [E] reveals the
// description and the painting the memory belongs to.

const LINE_VERT = /* glsl */`
attribute float aT;      // 0..1 along the filament
attribute float aSeed;
uniform float uTime;
varying float vT;
varying float vSeed;
void main() {
  vT = aT; vSeed = aSeed;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const LINE_FRAG = /* glsl */`
uniform float uTime;
uniform vec3 uColor;
uniform float uBoost;
uniform float uGrow;
varying float vT;
varying float vSeed;
void main() {
  // luminous packets travelling along every thread
  float packet = fract(vT * 2.6 + uTime * (0.11 + vSeed * 0.14) + vSeed * 7.0);
  float pulse = smoothstep(0.12, 0.0, abs(packet - 0.5) * 0.5);
  // the web is alive: threads keep growing out and pulling back
  float grow = smoothstep(vT + 0.04, vT - 0.04, uGrow);
  // nervous flicker of every filament
  float fl = 0.55 + 0.45 * sin(uTime * (2.2 + vSeed * 5.0) + vSeed * 90.0);
  float a = (0.10 + pulse * 0.7) * uBoost * grow * fl;
  gl_FragColor = vec4(uColor * (0.6 + pulse * 1.2), a);
}`;

const NODE_VERT = /* glsl */`
attribute float aSeed;
uniform float uTime;
uniform float uPR;
varying float vA;
varying float vSeed;
void main() {
  vSeed = aSeed;
  // the nodes crawl slowly — the web never stands still
  vec3 p = position;
  p.x += sin(uTime * 0.06 + aSeed * 30.0) * 7.0;
  p.y += cos(uTime * 0.05 + aSeed * 50.0) * 7.0;
  p.z += sin(uTime * 0.04 + aSeed * 70.0) * 7.0;
  float tw = sin(uTime * (0.6 + aSeed * 1.4) + aSeed * 40.0) * 0.5 + 0.5;
  vA = 0.22 + tw * 0.55;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (5.0 + aSeed * 9.0) * uPR * (120.0 / max(1.0, -mv.z));
}`;

const NODE_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uGrow;
varying float vA;
varying float vSeed;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float core = smoothstep(0.18, 0.02, d);
  float halo = smoothstep(0.5, 0.08, d) * vA;
  float grow = smoothstep(vSeed + 0.05, vSeed - 0.05, uGrow);
  gl_FragColor = vec4(uColor + vec3(0.6) * core, (halo + core) * grow);
}`;

// hologram "memory" cells woven into the web
export class CosmicWeb {
  constructor(parent, center) {
    this.group = new THREE.Group();
    this.group.position.fromArray(center);
    parent.add(this.group);

    const rnd = mulberry(777);
    const RX = 120, RY = 58, RZ = 84;
    const nodes = [];
    for (let i = 0; i < 44; i++) {
      nodes.push(new THREE.Vector3(
        (rnd() - 0.5) * 2 * RX,
        (rnd() - 0.5) * 2 * RY,
        (rnd() - 0.5) * 2 * RZ
      ));
    }
    // heart of the web
    const heartIdx = nodes.length;
    nodes.push(new THREE.Vector3(0, 0, 0));

    /* ---- filaments: connect each node to its 2 nearest + 1 random ---- */
    const linePos = [];
    const lineT = [];
    const lineSeed = [];
    for (let i = 0; i < nodes.length; i++) {
      const dists = nodes
        .map((n, j) => ({ j, d: n.distanceTo(nodes[i]) }))
        .filter(x => x.j !== i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2 + Math.floor(rnd() * 2));
      for (const { j } of dists) {
        const a = nodes[i], b = nodes[j];
        const seed = rnd();
        const SEG = 7;
        // subdivide for smoother pulse travel
        for (let s = 0; s < SEG; s++) {
          const t0 = s / SEG, t1 = (s + 1) / SEG;
          linePos.push(
            a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0, a.z + (b.z - a.z) * t0,
            a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1, a.z + (b.z - a.z) * t1
          );
          lineT.push(t0, t1);
          lineSeed.push(seed, seed);
        }
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(linePos), 3));
    lg.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(lineT), 1));
    lg.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(lineSeed), 1));
    this.lineUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#8fd4ff') },
      uBoost: { value: 1 },
      uGrow: { value: 1 },
    };
    this.lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({
      uniforms: this.lineUniforms,
      vertexShader: LINE_VERT, fragmentShader: LINE_FRAG,
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    }));
    this.lines.frustumCulled = false;
    this.group.add(this.lines);

    /* ---- nodes ---- */
    const np = new Float32Array(nodes.length * 3);
    const ns = new Float32Array(nodes.length);
    nodes.forEach((n, i) => { np.set([n.x, n.y, n.z], i * 3); ns[i] = rnd(); });
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.BufferAttribute(np, 3));
    ng.setAttribute('aSeed', new THREE.BufferAttribute(ns, 1));
    this.nodeUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#bfe6ff') },
      uPR: { value: Math.min(window.devicePixelRatio, 2) },
      uGrow: { value: 1 },
    };
    this.nodesMesh = new THREE.Points(ng, new THREE.ShaderMaterial({
      uniforms: this.nodeUniforms,
      vertexShader: NODE_VERT, fragmentShader: NODE_FRAG,
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    }));
    this.nodesMesh.frustumCulled = false;
    this.group.add(this.nodesMesh);

    /* ---- the web heart ---- */
    const hc = document.createElement('canvas'); hc.width = hc.height = 128;
    const hx = hc.getContext('2d');
    const hg = hx.createRadialGradient(64, 64, 0, 64, 64, 64);
    hg.addColorStop(0, 'rgba(200,235,255,0.95)');
    hg.addColorStop(0.3, 'rgba(140,190,255,0.4)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    hx.fillStyle = hg; hx.fillRect(0, 0, 128, 128);
    this.heart = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(hc), transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    this.heart.scale.setScalar(90);
    this.group.add(this.heart);

        this._t = 0;

  }

  update(t, dt) {
    this._t = t;
    this.lineUniforms.uTime.value = t;
    this.nodeUniforms.uTime.value = t;
    // growth breathing: the web keeps reaching out somewhere, then pulls back
    const grow = (Math.sin(t * 0.045) * 0.5 + 0.5) * 1.3 - 0.12;
    const g = Math.max(0, Math.min(1.18, grow));
    this.lineUniforms.uGrow.value = g;
    this.nodeUniforms.uGrow.value = g;
    this.heart.material.opacity = 0.42 + 0.16 * Math.sin(t * 0.7);
    this.group.rotation.y = Math.sin(t * 0.02) * 0.06;
    this.group.position.y = Math.sin(t * 0.035) * 10;
  }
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
