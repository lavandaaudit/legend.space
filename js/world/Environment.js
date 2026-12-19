import * as THREE from 'three';

// A pure, luminous universe: planets, moons, the pearl sphere, portal
// rings and cosmic dust — plus the transparent video holograms of the
// Cosmic Web. No rocks, no ruins, no solid clutter: only light and nebulas.

// Every planet wears a REAL free texture (Solar System Scope, CC BY 4.0):
// Jupiter, Saturn, Mars, Mercury, Neptune, Earth, Venus and the Moon.
// The textures are tinted toward the world's palette so the surfaces stay
// detailed but the colors belong to their galaxy. If a texture file fails
// to load (offline), the procedural canvas texture stays in its place.
const TEX_DIR = 'assets/textures/';
const texLoader = new THREE.TextureLoader();

function upgradeToRealTexture(mat, file, aniso = 8) {
  texLoader.load(
    TEX_DIR + file,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = aniso;
      mat.map = tex;
      if (mat.emissiveMap) mat.emissiveMap = tex;
      mat.needsUpdate = true;
    },
    undefined,
    () => { /* offline — the procedural texture keeps the planet alive */ }
  );
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noiseFill(ctx, w, h, base, blobs, alpha = 0.5) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < blobs; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    const r = 8 + Math.random() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const lum = Math.random() > 0.5 ? 255 : 0;
    g.addColorStop(0, `rgba(${lum},${lum},${lum},${alpha * Math.random()})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function planetTexture(hueA, hueB, banded) {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    if (banded) {
      // gas giant: layered winds with turbulence + a great storm
      for (let y = 0; y < h; y++) {
        const t = y / h;
        const wave = Math.sin(t * 20 + Math.sin(t * 6.5) * 2.2) * 0.5 + 0.5;
        const fine = Math.sin(t * 61 + Math.sin(t * 17) * 3) * 0.5 + 0.5;
        const mix = wave * 0.78 + fine * 0.22;
        ctx.fillStyle = `hsl(${hueA + (hueB - hueA) * mix}, ${34 + mix * 24}%, ${17 + mix * 27}%)`;
        ctx.fillRect(0, y, w, 1);
      }
      noiseFill(ctx, w, h, 'rgba(0,0,0,0)', 90, 0.22);
      // swirls dragged along the bands
      for (let i = 0; i < 26; i++) {
        const sx = Math.random() * w, sy = Math.random() * h;
        const sw = 30 + Math.random() * 130, sh = 6 + Math.random() * 16;
        ctx.fillStyle = `hsla(${hueB}, 45%, ${Math.random() > 0.5 ? 62 : 12}%, 0.3)`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, sw, sh, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // the great storm
      const stx = w * (0.25 + Math.random() * 0.5), sty = h * (0.58 + Math.random() * 0.16);
      const sg = ctx.createRadialGradient(stx, sty, 4, stx, sty, 56);
      sg.addColorStop(0, `hsla(${hueB + 14}, 62%, 66%, 0.9)`);
      sg.addColorStop(0.6, `hsla(${hueA}, 48%, 42%, 0.55)`);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.ellipse(stx, sty, 74, 40, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      // rocky world: base ground, maria, craters with rim light
      noiseFill(ctx, w, h, `hsl(${hueA}, 30%, 22%)`, 210, 0.5);
      for (let i = 0; i < 70; i++) {
        const cx = Math.random() * w, cy = Math.random() * h;
        const cr = 4 + Math.random() * 26;
        const g = ctx.createRadialGradient(cx - cr * 0.3, cy - cr * 0.3, cr * 0.1, cx, cy, cr);
        g.addColorStop(0, `hsla(${hueB}, 34%, 62%, 0.6)`);
        g.addColorStop(0.6, `hsla(${hueA}, 30%, 26%, 0.4)`);
        g.addColorStop(1, `hsla(${hueA - 12}, 32%, 9%, 0.7)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
      }
      // polar caps
      const capH = h * (0.05 + Math.random() * 0.04);
      for (const top of [0, 1]) {
        const py = top ? capH : h - capH;
        const cg = ctx.createLinearGradient(0, top ? 0 : h - capH * 2, 0, top ? capH * 2 : h);
        cg.addColorStop(0, 'rgba(240,244,250,0.75)');
        cg.addColorStop(1, 'rgba(240,244,250,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(0, top ? 0 : h - capH * 2, w, capH * 2);
      }
    }
  });
}

function glowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mulberrySeed(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- туманна оболонка планети (текстура хмар) ----------------
   М'які пасма в кольорах світу; блоби малюються з горизонтальним
   загортанням, щоб на сфері не було шва. */
function nebulaShellTex(hueA, hueB, rnd) {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * w, y = rnd() * h;
      const r = 18 + rnd() * 80;
      const hue = hueA + (hueB - hueA) * rnd();
      const a = 0.09 + rnd() * 0.22;
      const stretch = 0.35 + rnd() * 0.5;
      for (const ox of [0, -w, w]) {
        const g = ctx.createRadialGradient(x + ox, y, 0, x + ox, y, r);
        g.addColorStop(0, `hsla(${hue}, 52%, ${40 + rnd() * 20}%, ${a})`);
        g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x + ox, y, r, r * stretch, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/* ---------------- ОДЯГ ПЛАНЕТИ: атмосфера + туманність ----------------
   Планети більше не «вибиваються» з космосу:
   1) м'яке небо по лімбу (BackSide fresnel у кольорі світу);
   2) газова оболонка з хмар — повільно обертається навколо планети;
   3) пасма туманності навколо — група спрайтів, повільний оберт.
   Викликається для КОЖНОГО тіла (головні світи, Земля, 54 світи гри). */
export function dressPlanet(group, planet, r, hueA, hueB, glow, animList, seed = 1) {
  const rnd = mulberrySeed(((hueA * 131 + hueB * 17 + seed * 977) >>> 0) || 5);
  const hueCol = new THREE.Color().setHSL(((hueA + hueB) / 2) / 360, 0.42, 0.55);
  const seg = r > 80 ? 48 : 36;

  // 1) атмосфера: rim-світіння по краю диска
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.045, seg, seg - 12),
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: hueCol.clone() } },
      transparent: true, depthWrite: false, side: THREE.BackSide,
      blending: THREE.AdditiveBlending, fog: false,
      vertexShader: /* glsl */`
        varying vec3 vN; varying vec3 vV;
        void main() {
          vN = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; varying vec3 vN; varying vec3 vV;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
          gl_FragColor = vec4(uColor, rim * 0.42);
        }`,
    })
  );
  atmo.position.copy(planet.position);
  group.add(atmo);

  // 2) кінотуманність: ДВА газові шари з проти-обертанням — туман
  //    «живе», повільно пливе навколо планети у різні боки
  const shroud = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.16, seg, seg - 12),
    new THREE.MeshBasicMaterial({
      map: nebulaShellTex(hueA, hueB, rnd),
      transparent: true, opacity: 0.72, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
    })
  );
  shroud.position.copy(planet.position);
  shroud.rotation.set(rnd() * 0.6 - 0.3, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.3);
  group.add(shroud);
  animList.push({ obj: shroud, fn: (t, dt) => { shroud.rotation.y += dt * 0.010; } });

  const shroud2 = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.34, seg, seg - 12),
    new THREE.MeshBasicMaterial({
      map: nebulaShellTex(hueB, hueA, rnd),
      transparent: true, opacity: 0.45, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
    })
  );
  shroud2.position.copy(planet.position);
  shroud2.rotation.set((rnd() - 0.5) * 0.8, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.4);
  group.add(shroud2);
  animList.push({ obj: shroud2, fn: (t, dt) => { shroud2.rotation.y -= dt * 0.006; shroud2.rotation.x += dt * 0.0015; } });

  // 3) пасма туманності навколо — повільний оберт групи
  const wisps = new THREE.Group();
  wisps.position.copy(planet.position);
  for (let i = 0; i < 5; i++) {
    const col = new THREE.Color().setHSL((hueA + (hueB - hueA) * rnd()) / 360, 0.5, 0.5);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: col, transparent: true,
      opacity: 0.08 + rnd() * 0.06, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    }));
    const a = rnd() * Math.PI * 2;
    const rr = r * (1.45 + rnd() * 0.7);
    spr.position.set(Math.cos(a) * rr, (rnd() - 0.5) * r * 0.75, Math.sin(a) * rr);
    spr.scale.set(r * (1.8 + rnd() * 0.9), r * (1.05 + rnd() * 0.45), 1);
    wisps.add(spr);
  }
  group.add(wisps);
  animList.push({ obj: wisps, fn: (t, dt) => { wisps.rotation.y += dt * 0.016; } });

  // 4) КОСМІЧНИЙ ПИЛ: орбітальні частинки навколо планети —
  //    повільно кружляють у м'якому світінні світу
  const n = r > 80 ? 240 : 130;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = r * (1.18 + rnd() * 0.62);
    arr[i * 3] = Math.cos(a) * rr;
    arr[i * 3 + 1] = (rnd() - 0.5) * r * 0.55;
    arr[i * 3 + 2] = Math.sin(a) * rr;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    size: Math.max(1.7, r * 0.02), map: glow, color: hueCol.clone(),
    transparent: true, opacity: 0.5, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
  }));
  dust.position.copy(planet.position);
  group.add(dust);
  animList.push({ obj: dust, fn: (t, dt) => { dust.rotation.y += dt * 0.013; } });
}

export class Environment {  constructor(worldGroup, collection) {
    this.group = worldGroup;
    this.anim = [];       // {obj, fn(t, dt)}
    this.planetList = []; // реєстр тіл для ігрового шару (mesh, zone, r)
    this.zones = collection.zones.map(z => ({
      ...z,
      center: new THREE.Vector3().fromArray(z.center),
    }));
    this.spawn = new THREE.Vector3().fromArray(collection.spawn.position);
    this.rifts = collection.rifts;
    this.glow = glowTex();
    this.buildPlanets(this.zones);
    this.buildZoneProps(this.zones);
    this.buildDust(this.zones);
    this.buildSpawnGas();
  }

  /* ---------------- ground haze: the gases of home ----------------
     A low layer of cold, muted gas drifting around the spawn point —
     the sky near "earth" is never fully clear. */
  buildSpawnGas() {
    const s = this.spawn;
    const tones = ['#5c6a72', '#4f6a64', '#6e6552', '#585e70', '#52626e'];
    this.gas = [];
    const rnd = mulberrySeed(20260117);
    for (let i = 0; i < 16; i++) {
      const col = new THREE.Color(tones[i % tones.length]);
      const body = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: col,
        transparent: true, opacity: 0.07 + rnd() * 0.07,
        blending: THREE.NormalBlending, depthWrite: false, fog: false,
      }));
      const wisp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glow, color: col.clone().offsetHSL(0, 0.05, 0.16),
        transparent: true, opacity: 0.05 + rnd() * 0.06,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      }));
      const a = rnd() * Math.PI * 2;
      const r = 60 + rnd() * 380;
      const y = s.y - 70 + rnd() * 130;
      const p = new THREE.Vector3(s.x + Math.cos(a) * r, y, s.z + Math.sin(a) * r);
      body.position.copy(p);
      wisp.position.copy(p);
      const sc = 200 + rnd() * 340;
      body.scale.set(sc * 1.6, sc * 0.9, 1);   // flattened — a layer, not a ball
      wisp.scale.setScalar(sc * 0.8);
      this.group.add(body, wisp);
      this.gas.push({ body, wisp, phase: rnd() * Math.PI * 2, base: p.y });
    }
  }

  /* ---------------- planets (real textures, one giant per world) ---------------- */
  buildPlanets(zones) {
    const approach = zones.map((z, i) => {
      const from = i === 0 ? this.spawn : zones[i - 1].center;
      return z.center.clone().sub(from).normalize();
    });
    const specs = [
      { zone: 0, r: 104, tex: '2k_jupiter.jpg',  tint: '#ffd9a6', hueA: 18,  hueB: 42,  banded: true },
      { zone: 1, r: 74,  tex: '2k_mercury.jpg',  tint: '#d9a6ff', hueA: 288, hueB: 320, banded: false },
      { zone: 3, r: 88,  tex: '2k_neptune.jpg',  tint: '#a6c4ff', hueA: 205, hueB: 225, banded: false },
      { zone: 4, r: 66,  tex: '2k_mars.jpg',     tint: '#ffb3a0', hueA: 352, hueB: 12,  banded: false },
      { zone: 6, r: 92,  tex: '2k_saturn.jpg',   tint: '#ffe9b3', hueA: 40,  hueB: 55,  banded: true },
      { zone: 7, r: 70,  tex: '2k_earth_daymap.jpg', tint: '#a6f2ff', hueA: 190, hueB: 210, banded: false },
      { zone: 8, r: 76,  tex: '2k_venus_atmosphere.jpg', tint: '#ffc9dc', hueA: 330, hueB: 350, banded: false },
    ];
    // worlds that get a cratered moon on a slow orbit
    const MOONS = { 0: 1, 4: 1, 6: 1 };
    const sideCount = {};
    for (const s of specs) {
      const z = zones[s.zone];
      if (!z) continue;
      const geo = new THREE.SphereGeometry(s.r, 64, 48);
      const tex = planetTexture(s.hueA, s.hueB, s.banded);   // instant + offline fallback
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: new THREE.Color(s.tint),   // subtle tint toward the world palette
        emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14,
        roughness: 0.82, metalness: 0.02,
      });
      upgradeToRealTexture(mat, s.tex);
      const planet = new THREE.Mesh(geo, mat);
      sideCount[s.zone] = (sideCount[s.zone] || 0) + 1;
      const side = sideCount[s.zone] % 2 === 1 ? 1 : -1;
      const travel = approach[s.zone];
      const travelAngle = Math.atan2(travel.x, travel.z);
      const a = travelAngle + side * (1.15 + Math.random() * 0.7);
      const d = 260 + Math.random() * 130;
      planet.position.set(
        z.center.x + Math.sin(a) * d,
        z.center.y - 50 - Math.random() * 90,
        z.center.z + Math.cos(a) * d
      );
      this.group.add(planet);
      this.planetList.push({ mesh: planet, zone: s.zone, r: s.r, tex: s.tex });
      this.anim.push({ obj: planet, fn: (t, dt) => { planet.rotation.y += dt * 0.02; } });

      // атмосфера + кінотуманність (без ореолу — він «вибиває» планету)
      dressPlanet(this.group, planet, s.r, s.hueA, s.hueB, this.glow, this.anim, s.zone + 3);

      // cratered moons on slow, slightly tilted orbits
      const moonCount = MOONS[s.zone] || 0;
      for (let m = 0; m < moonCount; m++) this.buildMoon(planet, s.r, m);
    }
  }

  /* ---------------- a cratered moon orbiting a planet ----------------
     Real lunar surface (Solar System Scope, CC BY 4.0); procedural
     regolith as the instant fallback. Small, slow, a little tilted. */
  buildMoon(planet, planetR, idx) {
    const geo = new THREE.SphereGeometry(planetR * 0.16, 40, 28);
    const tex = planetTexture(215, 225, false);   // gray-ish fallback
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2,
      roughness: 0.95, metalness: 0,
    });
    upgradeToRealTexture(mat, '2k_moon.jpg');
    const moon = new THREE.Mesh(geo, mat);
    const pivot = new THREE.Group();
    pivot.rotation.set(
      (idx % 2 ? 1 : -1) * (0.18 + Math.random() * 0.14),
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.22
    );
    moon.position.x = planetR * 1.55;
    pivot.add(moon);
    pivot.position.copy(planet.position);
    this.group.add(pivot);
    this.anim.push({ obj: pivot, fn: (t, dt) => { pivot.rotation.y += dt * 0.05; moon.rotation.y -= dt * 0.03; } });
  }

  /* ---------------- per-zone props ---------------- */
  buildZoneProps(zones) {
    // WHITE DIMENSION: the pearl sphere — kept, a little grander
    const white = zones[5];
    const pearl = new THREE.Mesh(
      new THREE.SphereGeometry(116, 64, 48),
      new THREE.MeshStandardMaterial({
        color: 0xf5f2ea, emissive: 0xcfd8e6, emissiveIntensity: 0.32,
        roughness: 0.35, metalness: 0.1,
      })
    );
    pearl.position.set(white.center.x - 160, white.center.y + 40, white.center.z - 70);
    this.group.add(pearl);
    this.planetList.push({ mesh: pearl, zone: 5, r: 116 });
    // перлина — без ореолу, тільки м'яка туманна оболонка
    dressPlanet(this.group, pearl, 116, 205, 225, this.glow, this.anim, 55);
  }

  /* ---------------- cosmic dust ---------------- */
  buildDust(zones) {
    const N = 1300;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const all = [];
    for (const z of zones) {
      for (let i = 0; i < N / zones.length; i++) {
        all.push([
          z.center.x + (Math.random() - 0.5) * 480,
          z.center.y + (Math.random() - 0.5) * 260,
          z.center.z + (Math.random() - 0.5) * 480,
        ]);
      }
    }
    for (let i = 0; i < N; i++) {
      pos.set(all[i], i * 3);
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.dustUniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#ffb35c') },
      uPR: { value: Math.min(window.devicePixelRatio, 2) },
    };
    const m = new THREE.ShaderMaterial({
      uniforms: this.dustUniforms,
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float aSeed;
        uniform float uTime; uniform float uPR;
        varying float vA;
        void main(){
          vec3 p = position;
          p.x += sin(uTime * 0.05 + aSeed * 40.0) * 6.0;
          p.y += cos(uTime * 0.04 + aSeed * 60.0) * 6.0;
          p.z += sin(uTime * 0.03 + aSeed * 80.0) * 6.0;
          vA = 0.12 + 0.3 * (0.5 + 0.5 * sin(uTime * (0.2 + aSeed * 0.4) + aSeed * 30.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (1.2 + aSeed * 2.6) * uPR;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor;
        varying float vA;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.05, length(c)) * vA;
          gl_FragColor = vec4(uColor, a);
        }`,
    });
    this.dust = new THREE.Points(g, m);
    this.dust.frustumCulled = false;
    this.group.add(this.dust);
  }

  update(t, dt, palette) {
    for (const a of this.anim) a.fn(t, dt);
    this.dustUniforms.uTime.value = t;
    this.dustUniforms.uColor.value.lerp(palette.light, 0.03);
    // home gases breathe (very slowly)
    if (this.gas) {
      for (const g of this.gas) {
        const b = Math.sin(t * 0.05 + g.phase);
        g.body.position.y = g.base + b * 9;
        g.wisp.position.y = g.base + b * 11 + 4;
        g.body.material.opacity = Math.max(0.04, g.body.material.opacity);
      }
    }
  }
}
