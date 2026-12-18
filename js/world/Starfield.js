import * as THREE from 'three';

// Two star layers:
//  - far shell inside the camera-locked sky group (the unreachable heavens)
//  - near drifting stars inside the world (parallax while flying)
export class Starfield {
  constructor(skyGroup, worldGroup) {
    this.uniforms = [];

    // ---- far shell ----
    const N = 2800;
    const pos = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const phase = new Float32Array(N);
    const warm = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      // random direction on sphere, radius 7200..9400
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const r = 7200 + Math.random() * 2200;
      pos[i * 3] = Math.cos(a) * s * r;
      pos[i * 3 + 1] = u * r;
      pos[i * 3 + 2] = Math.sin(a) * s * r;
      size[i] = 0.6 + Math.pow(Math.random(), 2.6) * 2.6;
      phase[i] = Math.random() * Math.PI * 2;
      warm[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aWarm', new THREE.BufferAttribute(warm, 1));
    this.farUniforms = {
      uTime: { value: 0 },
      uTint: { value: new THREE.Color('#ffe3b0') },
      uPR: { value: Math.min(window.devicePixelRatio, 2) },
    };
    const m = new THREE.ShaderMaterial({
      uniforms: this.farUniforms,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float aSize; attribute float aPhase; attribute float aWarm;
        uniform float uTime; uniform float uPR;
        varying float vAlpha; varying float vWarm;
        void main() {
          vWarm = aWarm;
          float tw = sin(uTime * (0.6 + aWarm * 1.8) + aPhase) * 0.5 + 0.5;
          vAlpha = 0.35 + tw * 0.65;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPR;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTint;
        varying float vAlpha; varying float vWarm;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          float a = smoothstep(0.5, 0.08, d) * vAlpha;
          vec3 col = mix(vec3(0.92, 0.95, 1.0), uTint, vWarm * 0.45);
          gl_FragColor = vec4(col, a);
        }`,
    });
    this.far = new THREE.Points(g, m);
    this.far.frustumCulled = false;
    skyGroup.add(this.far);

    // ---- near drifting stars ----
    const M = 520;
    const p2 = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) {
      p2[i * 3] = (Math.random() - 0.5) * 3200;
      p2[i * 3 + 1] = (Math.random() - 0.5) * 1400;
      p2[i * 3 + 2] = (Math.random() - 0.5) * 3200;
    }
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.BufferAttribute(p2, 3));
    const m2 = new THREE.PointsMaterial({
      color: 0xbfcfe8, size: 1.5, sizeAttenuation: true, transparent: true,
      opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.near = new THREE.Points(g2, m2);
    this.near.frustumCulled = false;
    worldGroup.add(this.near);
  }

  update(t, dt, palette) {
    this.farUniforms.uTime.value = t;
    this.farUniforms.uTint.value.lerp(palette.star, 0.02);
    this.near.rotation.y += dt * 0.004;
    this.near.rotation.z += dt * 0.0016;
  }
}
