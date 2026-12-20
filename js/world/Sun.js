import * as THREE from 'three';
import { CONFIG } from '../config.js';

// The unreachable sun. Lives inside the camera-locked sky group, so flying
// toward it never shortens the distance. Rebuilds the "SONYACHNA SYSTEMA"
// reference (august.2026): pulsing core, random flares, solar wind streams,
// radiating energy particles — now modulated by real NOAA space weather.
// The moon opposite wears a real lunar texture (Solar System Scope, CC BY 4.0).

const moonTexLoader = new THREE.TextureLoader();

function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,190,90,0.55)') {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, inner);
  g.addColorStop(0.28, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Sun {
  constructor(skyGroup) {
    const cfg = CONFIG.sun;
    this.group = new THREE.Group();
    const dir = new THREE.Vector3(0.32, 0.16, -0.93).normalize();
    this.direction = dir;
    window.__SUN_DIR = dir.clone();   // напрямок сонця для нічних вогнів (PlanetClouds)
    this.group.position.copy(dir).multiplyScalar(cfg.distance);
    skyGroup.add(this.group);

    this.activity = 1.6;   // space-weather factor 0.6..3
    this.storm = false;
    this.hue = 44;         // energy hue (august.2026 style)
    this.time = 0;
    this.flareEnvelope = 0; // 0..1..0 during a flare event

    // ---------- core ----------
    const coreGeo = new THREE.SphereGeometry(cfg.radius, 48, 48);
    this.coreUniforms = {
      uTime: { value: 0 },
      uActivity: { value: 1.6 },
      uHue: { value: this.hue },
    };
    const coreMat = new THREE.ShaderMaterial({
      uniforms: this.coreUniforms,
      fog: false,
      vertexShader: /* glsl */`
        varying vec3 vN; varying vec3 vP;
        void main() {
          vN = normalize(normalMatrix * normal);
          vP = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uActivity; uniform float uHue;
        varying vec3 vN; varying vec3 vP;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float noise(vec3 p){
          vec3 i = floor(p); vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float n000 = hash(i), n100 = hash(i + vec3(1,0,0)), n010 = hash(i + vec3(0,1,0)), n110 = hash(i + vec3(1,1,0));
          float n001 = hash(i + vec3(0,0,1)), n101 = hash(i + vec3(1,0,1)), n011 = hash(i + vec3(0,1,1)), n111 = hash(i + vec3(1,1,1));
          return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
                     mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
        }
        float fbm(vec3 p){
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.05 + vec3(9.1, 3.7, 1.3); a *= 0.5; }
          return v;
        }
        vec3 ramp(float x){
          // deep orange -> gold -> white
          vec3 a = vec3(0.55, 0.12, 0.02);
          vec3 b = vec3(1.0, 0.62, 0.15);
          vec3 c = vec3(1.0, 0.95, 0.82);
          return x < 0.55 ? mix(a, b, x / 0.55) : mix(b, c, (x - 0.55) / 0.45);
        }
        void main() {
          vec3 p = normalize(vP);
          float t = uTime;
          float turb = fbm(p * 5.0 + vec3(t * 0.10 * uActivity, -t * 0.07 * uActivity, t * 0.05));
          turb = 0.6 * turb + 0.4 * fbm(p * 11.0 - vec3(0.0, t * 0.14 * uActivity, 0.0));
          float heat = clamp(turb * 1.25 * (0.55 + 0.45 * uActivity), 0.0, 1.0);
          float rim = pow(1.0 - abs(dot(vN, vec3(0.0, 0.0, 1.0))), 1.6);
          vec3 col = ramp(heat);
          col += vec3(1.0, 0.85, 0.6) * rim * (0.7 + 0.5 * uActivity);
          col *= 1.25 + 0.35 * uActivity;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.core = new THREE.Mesh(coreGeo, coreMat);
    this.group.add(this.core);

    // ---------- the MOON, opposite the sun (reachable only in the sky) ----------
    // textured sphere with craters; glows softly on its own so the night side
    // is never a dead black disc
    this.moon = this._buildMoon(dir.clone().multiplyScalar(-1), cfg.distance);
    skyGroup.add(this.moon.group);

    // ---------- corona sprites ----------
    const tex = glowTexture('rgba(255,244,220,0.95)', 'rgba(255,170,60,0.4)');
    this.coronas = [];
    const specs = [
      { s: 2.6, o: 0.85 }, { s: 4.1, o: 0.42 }, { s: 6.6, o: 0.2 },
    ];
    for (const sp of specs) {
      const m = new THREE.SpriteMaterial({
        map: tex, color: 0xffffff, transparent: true, opacity: sp.o,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      });
      const s = new THREE.Sprite(m);
      s.scale.setScalar(cfg.radius * sp.s);
      this.group.add(s);
      this.coronas.push({ sprite: s, base: sp.o, scale: cfg.radius * sp.s });
    }

    // ---------- solar wind (radial streams) ----------
    const windCount = 64;
    const wPos = new Float32Array(windCount * 6);
    const wT = new Float32Array(windCount * 2);
    const wPhase = new Float32Array(windCount);
    for (let i = 0; i < windCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const tilt = (Math.random() - 0.5) * Math.PI;
      const dx = Math.cos(a) * Math.cos(tilt), dy = Math.sin(tilt), dz = Math.sin(a) * Math.cos(tilt);
      const len = (260 + Math.random() * 620) * (1 + this.activity * 0.3);
      const r0 = cfg.radius * (1.02 + Math.random() * 0.2);
      wPos[i * 6] = dx * r0; wPos[i * 6 + 1] = dy * r0; wPos[i * 6 + 2] = dz * r0;
      wPos[i * 6 + 3] = dx * (r0 + len); wPos[i * 6 + 4] = dy * (r0 + len); wPos[i * 6 + 5] = dz * (r0 + len);
      wT[i * 2] = 0; wT[i * 2 + 1] = 1;
      wPhase[i] = Math.random() * Math.PI * 2;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    wGeo.setAttribute('aT', new THREE.BufferAttribute(wT, 1));
    wGeo.setAttribute('aPhase', new THREE.BufferAttribute(wPhase, 1));
    this.windUniforms = {
      uTime: { value: 0 },
      uAlpha: { value: 0.5 },
      uHue: { value: this.hue },
    };
    const windMat = new THREE.ShaderMaterial({
      uniforms: this.windUniforms,
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float aT; attribute float aPhase;
        varying float vT; varying float vPhase;
        void main(){ vT = aT; vPhase = aPhase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform float uAlpha; uniform float uHue;
        varying float vT; varying float vPhase;
        vec3 hsl2rgb(float h){
          vec3 k = vec3(1.0, 2.0/3.0, 1.0/3.0);
          return clamp(abs(fract(vec3(h) + k) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
        }
        void main(){
          float wave = 0.55 + 0.45 * sin(uTime * 1.5 + vPhase);
          float a = sin(vT * 3.14159) * uAlpha * wave * 0.5;
          vec3 col = hsl2rgb(fract(uHue / 360.0 + sin(uTime * 0.4) * 0.03));
          col = mix(col, vec3(1.0, 0.9, 0.7), 0.3);
          gl_FragColor = vec4(col * 1.6, a);
        }`,
    });
    this.wind = new THREE.LineSegments(wGeo, windMat);
    this.wind.frustumCulled = false;
    this.group.add(this.wind);

    // ---------- flares ----------
    const flareCount = 10;
    const fPos = new Float32Array(flareCount * 6);
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    const fMat = new THREE.LineBasicMaterial({
      color: 0xffdca8, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    this.flares = new THREE.LineSegments(fGeo, fMat);
    this.flares.frustumCulled = false;
    this.group.add(this.flares);
    this.flareTimer = 0;

    // ---------- energy particles ----------
    this.pCount = 300;
    this.parts = [];
    for (let i = 0; i < this.pCount; i++) {
      this.parts.push({
        angle: Math.random() * Math.PI * 2,
        tilt: (Math.random() - 0.5) * Math.PI,
        dist: Math.random() * cfg.radius,
        speed: (26 + Math.random() * 84) * this.activity,
        size: 2.4 + Math.random() * 7,
        life: 40 + Math.random() * 90,
        maxDist: 1100 + Math.random() * 1600,
        hueShift: (Math.random() - 0.5) * 60,
        idx: i,
      });
    }
    const pPos = new Float32Array(this.pCount * 3);
    const pCol = new Float32Array(this.pCount * 3);
    const pSize = new Float32Array(this.pCount);
    const pAlpha = new Float32Array(this.pCount);
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aColor', new THREE.BufferAttribute(pCol, 3));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
    pGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pAlpha, 1));
    this.pUniforms = { uPR: { value: Math.min(window.devicePixelRatio, 2) } };
    const pMat = new THREE.ShaderMaterial({
      uniforms: this.pUniforms,
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        uniform float uPR;
        varying vec3 vC; varying float vA;
        void main(){ vC = aColor; vA = aAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPR; }`,
      fragmentShader: /* glsl */`
        varying vec3 vC; varying float vA;
        void main(){ vec2 c = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.1, length(c)) * vA;
          gl_FragColor = vec4(vC, a); }`,
    });
    this.particles = new THREE.Points(pGeo, pMat);
    this.particles.frustumCulled = false;
    this.group.add(this.particles);
    this._pPos = pPos; this._pCol = pCol; this._pSize = pSize; this._pAlpha = pAlpha;
    this._hsl = new THREE.Color();

    // directional light that follows the sun direction (relative to camera)
    this.light = new THREE.DirectionalLight(0xffb35c, 2.4);
    skyGroup.add(this.light);
    this.lightTarget = new THREE.Object3D();
    skyGroup.add(this.lightTarget);
    this.light.target = this.lightTarget;
    this.light.position.copy(dir).multiplyScalar(1400);
    this.lightTarget.position.set(0, 0, 0);

    this.onFlare = null; // audio hook
  }

  /* ---------------- the moon ----------------
     Textured sphere with craters hanging opposite the sun; glows softly
     on its own (emissive) so the night side is never a dead black disc. */
  _buildMoon(dir, distance) {
    const group = new THREE.Group();
    group.position.copy(dir).multiplyScalar(distance);

    // procedural texture: gray regolith, dark maria, rim-lit craters
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#b8bcc4';
    x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 26; i++) { // maria
      const mx = Math.random() * 512, my = Math.random() * 256;
      const mr = 24 + Math.random() * 62;
      const g = x.createRadialGradient(mx, my, 0, mx, my, mr);
      g.addColorStop(0, 'rgba(66,70,80,0.55)');
      g.addColorStop(1, 'rgba(66,70,80,0)');
      x.fillStyle = g;
      x.beginPath(); x.arc(mx, my, mr, 0, Math.PI * 2); x.fill();
    }
    for (let i = 0; i < 110; i++) { // craters
      const cx = Math.random() * 512, cy = Math.random() * 256;
      const cr = 2 + Math.random() * 12;
      const g = x.createRadialGradient(cx - cr * 0.25, cy - cr * 0.25, cr * 0.1, cx, cy, cr);
      g.addColorStop(0, 'rgba(235,238,244,0.85)');  // rim catch light
      g.addColorStop(0.55, 'rgba(148,152,162,0.5)');
      g.addColorStop(1, 'rgba(52,55,64,0.75)');     // inner shadow
      x.fillStyle = g;
      x.beginPath(); x.arc(cx, cy, cr, 0, Math.PI * 2); x.fill();
    }
    for (let i = 0; i < 900; i++) { // fine regolith grain
      x.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '30,32,40'},${(Math.random() * 0.16).toFixed(3)})`;
      x.fillRect(Math.random() * 512, Math.random() * 256, 1.6, 1.6);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const r = 118;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      // the moon shines on its own — a full moon hanging opposite the sun
      emissive: 0xd6e0ef, emissiveMap: tex, emissiveIntensity: 0.95,
      roughness: 1, metalness: 0,
      fog: false, // it lives in the sky, far beyond the world fog
    });
    // real lunar surface replaces the procedural one once loaded (offline-safe)
    moonTexLoader.load(
      'assets/textures/2k_moon.jpg',
      (realTex) => {
        realTex.colorSpace = THREE.SRGBColorSpace;
        realTex.anisotropy = 8;
        mat.map = realTex;
        mat.emissiveMap = realTex;
        mat.needsUpdate = true;
      },
      undefined,
      () => { /* offline — the procedural regolith keeps shining */ }
    );

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 56, 40),
      mat
    );
    mesh.rotation.z = 0.09;
    group.add(mesh);

    // cold halo so the moon reads as a light in the sky
    const haloTex = glowTexture('rgba(214,226,255,0.9)', 'rgba(160,180,220,0.25)');
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    halo.scale.setScalar(r * 5.0);
    group.add(halo);

    return { group, mesh, halo };
  }

  setActivity(factor, storm) {
    this.activity = factor;
    this.storm = !!storm;
    this.coreUniforms.uActivity.value = factor;
    this.hue = storm ? 8 : Math.max(28, 46 - factor * 4);
    this.coreUniforms.uHue.value = this.hue / 360;
    this.windUniforms.uHue.value = this.hue / 360;
    this.light.intensity = 1.9 + factor * 0.5;
    this.light.color.setHSL(this.storm ? 0.02 : 0.09, 0.75, 0.62);
    for (const p of this.parts) p.speed = (26 + (p.speed % 84)) * factor * (storm ? 1.5 : 1);
  }

  _triggerFlare() {
    const pos = this.flares.geometry.attributes.position;
    const n = pos.count / 2;
    const R = CONFIG.sun.radius;
    const reach = R * (1.6 + Math.random() * 1.4) * (0.7 + this.activity * 0.35);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const dx = Math.cos(a) * s, dy = u, dz = Math.sin(a) * s;
      const len = reach * (0.4 + Math.random() * 0.9);
      pos.setXYZ(i * 2, dx * R * 0.98, dy * R * 0.98, dz * R * 0.98);
      pos.setXYZ(i * 2 + 1, dx * (R + len), dy * (R + len), dz * (R + len));
    }
    pos.needsUpdate = true;
    this.flareEnvelope = 1;
    if (this.onFlare) this.onFlare();
  }

  update(dt, t, cameraPos) {
    this.time += dt;
    // august.2026 global pulse: layered sines
    const pulse = Math.sin(this.time * 0.9) * 0.16 + Math.cos(this.time * 1.8) * 0.11;

    this.coreUniforms.uTime.value = this.time;
    this.windUniforms.uTime.value = this.time;

    // the moon slowly turns its face
    if (this.moon) this.moon.mesh.rotation.y += dt * 0.012;

    // corona breathing
    for (const c of this.coronas) {
      const s = c.scale * (1 + pulse * 0.32 + this.flareEnvelope * 0.4);
      c.sprite.scale.setScalar(s);
      c.sprite.material.opacity = c.base * (0.8 + pulse * 0.5 + this.flareEnvelope * 0.8);
    }

    // flare events: more frequent with high activity / storms
    const chance = dt * (0.10 + this.activity * 0.12) * (this.storm ? 2.2 : 1);
    if (Math.random() < chance && this.flareEnvelope <= 0.02) this._triggerFlare();
    if (this.flareEnvelope > 0) {
      this.flareEnvelope = Math.max(0, this.flareEnvelope - dt * 0.8);
      this.flares.material.opacity = Math.sin(Math.min(1, this.flareEnvelope) * Math.PI) * 0.75;
    } else {
      this.flares.material.opacity = 0;
    }

    // solar wind shimmer
    this.windUniforms.uAlpha.value = 0.4 + pulse * 0.35 + (this.storm ? 0.35 : 0) + this.activity * 0.1;

    // energy particles
    const pos = this.particles.geometry.attributes.position;
    const col = this.particles.geometry.attributes.aColor;
    const siz = this.particles.geometry.attributes.aSize;
    const alp = this.particles.geometry.attributes.aAlpha;
    const R = CONFIG.sun.radius;
    for (let i = 0; i < this.pCount; i++) {
      const p = this.parts[i];
      p.dist += p.speed * (0.9 + pulse * 0.6) * dt;
      p.life -= dt * 60;
      if (p.life < 0 || p.dist > p.maxDist) {
        p.dist = R * (1.02 + Math.random() * 0.1);
        p.life = 45 + Math.random() * 90;
        p.angle = Math.random() * Math.PI * 2;
        p.tilt = (Math.random() - 0.5) * Math.PI;
      }
      const a = p.angle + Math.sin(this.time * 0.8 + p.idx) * 0.12;
      const ca = Math.cos(a) * Math.cos(p.tilt), sa = Math.sin(a) * Math.cos(p.tilt);
      const cy = Math.sin(p.tilt);
      pos.setXYZ(i, ca * p.dist, cy * p.dist, sa * p.dist);
      const alpha = Math.min(1, p.life / 110) * (0.5 + Math.sin(this.time * 3.5 + p.idx) * 0.45);
      this._hsl.setHSL(((this.hue + p.hueShift + Math.sin(this.time * 0.7 + p.idx) * 28) % 360) / 360, 1.0, 0.72);
      col.setXYZ(i, this._hsl.r, this._hsl.g, this._hsl.b);
      siz.setX(i, p.size * (1 + pulse * 0.3));
      alp.setX(i, Math.max(0, alpha));
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    siz.needsUpdate = true; alp.needsUpdate = true;

    // keep the light aimed at the camera-locked origin
    this.light.position.copy(this.direction).multiplyScalar(1400);
    this.lightTarget.position.set(0, 0, 0);
  }
}
