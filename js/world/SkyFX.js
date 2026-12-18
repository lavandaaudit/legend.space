import * as THREE from 'three';

// SKY FX — aurora curtains breathing over the worlds + meteors streaking
// across the deep. Pure additive light, nothing low-poly.

const AURORA_VERT = /* glsl */`
varying vec2 vUv;
uniform float uTime;
uniform float uSeed;
void main() {
  vUv = uv;
  vec3 p = position;
  // layered curtain sway
  float x01 = uv.x;
  p.z += sin(x01 * 7.0 + uTime * 0.5 + uSeed * 10.0) * 6.0
       + sin(x01 * 13.0 - uTime * 0.3 + uSeed * 20.0) * 3.2;
  p.y += sin(x01 * 4.0 + uTime * 0.22 + uSeed * 30.0) * 4.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const AURORA_FRAG = /* glsl */`
varying vec2 vUv;
uniform float uTime;
uniform vec3 uColA;
uniform vec3 uColB;
uniform float uSeed;
void main() {
  // vertical light bands with curtain falloff
  float band = 0.0;
  float x = vUv.x;
  band += 0.5 * smoothstep(0.15, 0.5, sin(x * 9.0 + uSeed * 30.0 + uTime * 0.35) * 0.5 + 0.5);
  band += 0.35 * smoothstep(0.2, 0.6, sin(x * 17.0 - uTime * 0.5 + uSeed * 50.0) * 0.5 + 0.5);
  band += 0.3 * smoothstep(0.3, 0.7, sin(x * 29.0 + uTime * 0.7 + uSeed * 70.0) * 0.5 + 0.5);
  float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
  float edges = smoothstep(0.0, 0.08, x) * smoothstep(1.0, 0.92, x);
  vec3 col = mix(uColA, uColB, vUv.y);
  float breathe = 0.75 + 0.25 * sin(uTime * 0.4 + uSeed * 12.0);
  float a = band * vert * edges * 0.34 * breathe;
  gl_FragColor = vec4(col * (0.7 + band * 0.6), a);
}`;

const METEOR_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  // streak: bright head at the right edge, tail fading left
  float along = smoothstep(0.0, 0.85, vUv.x);
  float thin = smoothstep(0.5, 0.08, abs(vUv.y - 0.5));
  float a = along * thin * uOpacity;
  gl_FragColor = vec4(uColor * (0.6 + along * 1.2), a);
}`;

const METEOR_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export class SkyFX {
  constructor(parent, zones) {
    this.group = parent;
    this.anim = [];

    /* ---- aurora curtains ---- */
    const PALETTE = [
      ['#3fe8b0', '#1fae7a'],
      ['#e879ff', '#a83bb5'],
      ['#9fc6ff', '#7fb2e8'],
      ['#f0a24a', '#c97a1e'],
      ['#ff5c4a', '#b52020'],
      ['#f4f7ff', '#cfd8e6'],
    ];
    zones.forEach((z, i) => {
      const n = i % 2 === 0 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const [colA, colB] = PALETTE[i % PALETTE.length];
        const uniforms = {
          uTime: { value: Math.random() * 50 },
          uColA: { value: new THREE.Color(colA) },
          uColB: { value: new THREE.Color(colB) },
          uSeed: { value: Math.random() },
        };
        const w = 200 + Math.random() * 140;
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(w, 70 + Math.random() * 40, 48, 1),
          new THREE.ShaderMaterial({
            uniforms,
            vertexShader: AURORA_VERT, fragmentShader: AURORA_FRAG,
            transparent: true, depthWrite: false, fog: false,
            blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
          })
        );
        const a = Math.random() * Math.PI * 2;
        const r = 90 + Math.random() * 200;
        m.position.set(
          z.center.x + Math.cos(a) * r,
          z.center.y + 70 + Math.random() * 90,
          z.center.z + Math.sin(a) * r
        );
        m.rotation.y = Math.random() * Math.PI * 2;
        m.rotation.z = (Math.random() - 0.5) * 0.5;
        parent.add(m);
        this.anim.push((t) => { uniforms.uTime.value = t; });
      }
    });

    /* ---- meteors ---- */
    this.meteors = [];
    const METN = 10;
    for (let i = 0; i < METN; i++) {
      const uniforms = {
        uColor: { value: new THREE.Color(['#fff2d0', '#cfe4ff', '#ffd9f2'][i % 3]) },
        uOpacity: { value: 0 },
      };
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(90, 2.6),
        new THREE.ShaderMaterial({
          uniforms,
          vertexShader: METEOR_VERT, fragmentShader: METEOR_FRAG,
          transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        })
      );
      parent.add(m);
      this.meteors.push({
        mesh: m,
        uniforms,
        life: Math.random() * 12,
        dur: 1.6 + Math.random() * 2.2,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
      });
      this._respawn(this.meteors[i], true);
    }
  }

  _respawn(m, initial = false) {
    const R = 900;
    m.pos.set(
      (Math.random() - 0.5) * 2 * R,
      Math.random() * 500 - 100,
      (Math.random() - 0.5) * 2 * R
    );
    const dir = new THREE.Vector3(
      (Math.random() - 0.5) * 2,
      -0.35 - Math.random() * 0.5,
      (Math.random() - 0.5) * 2
    ).normalize();
    m.vel.copy(dir).multiplyScalar(320 + Math.random() * 260);
    m.life = initial ? Math.random() * 8 : -Math.random() * 6; // negative = waiting offscreen
    m.uniforms.uOpacity.value = 0;
  }

  update(t, dt, camera) {
    for (const fn of this.anim) fn(t);
    for (const m of this.meteors) {
      m.life += dt;
      if (m.life < 0) continue;
      const u = m.life / m.dur;
      if (u >= 1) { this._respawn(m); continue; }
      m.uniforms.uOpacity.value = Math.sin(Math.min(1, u) * Math.PI) * 0.85;
      m.pos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.pos);
      // orient the streak along its motion, facing the camera
      m.mesh.lookAt(m.pos.clone().add(m.vel));
      m.mesh.rotateY(Math.PI / 2);
    }
  }
}
