// ============================================================
// LEGENDA SPACE — КАБІНА ПІЛОТА v3 (GLB-модель)
// Основа: справжня 3D-модель кабіни «Spaceship Cockpit + Seat»
// (SPARSHGUPTA, Sketchfab, CC-BY 4.0 — assets/models/cockpit/).
// Камера пілота «сидить» у кріслі моделі; широкий консольний
// екран по центру — ЖИВИЙ: окремий квад з canvas-текстурою
// (радар, швидкість, бари, навігація) поверх штатного екрана.
// Лівий/правий екрани й вся фурнітура — рідні запечені.
// Fallback: якщо GLB недоступний — процедурна консоль v2.
// Матеріали корпусу fallback — UNLIT (basic).
// ============================================================
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

const MODEL_URL = 'assets/models/cockpit/spaceship_cockpit__seat.glb';
// посадка моделі: око пілота → (0,0,0) камери, ніс моделі → -Z камери
// T = -R_y(π)·EYE = (EYE.x, -EYE.y, EYE.z)
const EYE = { x: 0.18, y: 1.74, z: -0.18 };
// ЖИВИЙ ЕКРАН — квад у ЛОКАЛЬНИХ координатах меша CockpitScreens
// (успадковує нод-трансформ екрана): центр острова (0, 0.0135, 0.0005),
// нахил -0.367 рад (нормаль (0, 0.359, 0.932) у local меша), розмір
// трохи більший за острів (0.584×0.234), щоб перекрити запечений екран
const QUAD = { w: 0.635, h: 0.27, pos: { x: 0, y: -0.0011, z: 0.0145 }, tilt: -0.367 };

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ---- процедурний fallback: профіль консолі (площина z,y) ----
function dashGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-1.62, -0.80);
  s.lineTo(-1.15, -1.11);
  s.lineTo(-1.05, -1.16);
  s.lineTo(-1.12, -1.95);
  s.lineTo(-2.00, -2.00);
  s.lineTo(-2.08, -0.68);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 6.6, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, steps: 1 });
  geo.translate(0, 0, -3.3);
  return geo;
}

export class Cockpit {
  constructor() {
    this.built = false;
    this.modelReady = false;
    this.visible = true;
    this.t = 0;
    this.sweep = 0;
    this.blink = 0;
    this.accBanner = 0;
    this.accBank = 0;
    this.data = {
      speed: 0, thrust: false, boost: false,
      fuel: 1, hull: 1, shield: 1,
      planet: '—', mode: 'РУЧНЕ', hostiles: 0,
      crystals: 0, credits: 0,
    };
  }

  build(camera) {
    // камерне світло для PBR-матеріалів моделі (локальне, м'яке)
    const camLight = new THREE.PointLight(0xcfe4ff, 2.2, 5, 2);
    camLight.position.set(0, 0.35, 0.2);
    camera.add(camLight);

    // ---------- ПРОЦЕДУРНИЙ FALLBACK (видимий, поки модель вантажиться) ----------
    const fb = new THREE.Group();
    this.fallback = fb;
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0x262a31 });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x0e1116 });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0x454c56 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x59e6ff, toneMapped: false });
    const glowDim = new THREE.MeshBasicMaterial({ color: 0x2fb9e0, toneMapped: false });
    const slopeY = (z) => -0.80 - 0.66 * (1.62 - z);
    const N = { y: 0.835, z: 0.551 };
    const sp = (x, z, lift = 0) => new THREE.Vector3(x, slopeY(z) + N.y * lift, -z + N.z * lift);

    fb.add(new THREE.Mesh(dashGeometry(), bodyMat));
    const trim = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.03, 0.09), trimMat);
    trim.position.copy(sp(0, 1.618, 0.012));
    trim.rotation.x = -0.988;
    fb.add(trim);
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.014, 0.014), glowMat);
      strip.position.copy(sp(side * 1.55, 1.55, 0.012));
      strip.rotation.x = -0.988;
      fb.add(strip);
      const strip2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.010, 0.010), glowDim);
      strip2.position.copy(sp(side * 1.62, 1.32, 0.010));
      strip2.rotation.x = -0.988;
      fb.add(strip2);
    }
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.42, 0.05), darkMat);
    bezel.position.copy(sp(0, 1.465, -0.03));
    bezel.rotation.x = -0.988;
    fb.add(bezel);
    this.scBanner = makeCanvas(1024, 176);
    this.texBanner = new THREE.CanvasTexture(this.scBanner);
    this.texBanner.colorSpace = THREE.SRGBColorSpace;
    this.texBanner.anisotropy = 4;
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.34),
      new THREE.MeshBasicMaterial({ map: this.texBanner, toneMapped: false }));
    banner.position.copy(sp(0, 1.46, 0.02));
    banner.rotation.x = -0.988;
    fb.add(banner);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 0.35), bodyMat);
      wall.position.set(side * 2.1, 0.15, -1.5);
      wall.rotation.y = side * -0.20;
      fb.add(wall);
    }
    const brow = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.16, 8, 48, 1.5), bodyMat);
    brow.position.set(0, -1.2, -3.35);
    brow.rotation.x = 0.10;
    brow.rotation.z = Math.PI / 2 - 0.75;
    fb.add(brow);
    camera.add(fb);
    this.drawBanner();

    // ---------- ЖИВИЙ ЕКРАН (canvas 1024×436) ----------
    this.scBank = makeCanvas(1024, 436);
    this.texBank = new THREE.CanvasTexture(this.scBank);
    this.texBank.colorSpace = THREE.SRGBColorSpace;
    this.texBank.anisotropy = 4;
    this.drawBank();

    // ---------- GLB-МОДЕЛЬ КАБІНИ ----------
    new GLTFLoader().load(MODEL_URL, (gltf) => {
      const model = gltf.scene;
      // УСІ матеріали моделі → unlit (MeshBasic): кабіна стабільно темна
      // в будь-якій зоні (сонце/туманності не засвічують корпус).
      // Екрани з emissive-текстурою світяться самі (toneMapped false).
      model.traverse((o) => {
        if (!o.isMesh) return;
        const src = Array.isArray(o.material) ? o.material : [o.material];
        const out = src.map((m) => {
          const emis = m.emissiveMap;
          if (emis) {
            const nm = new THREE.MeshBasicMaterial({ map: emis, color: 0xffffff, toneMapped: false });
            nm.transparent = !!m.transparent;
            nm.opacity = m.opacity ?? 1;
            nm.side = m.side;
            return nm;
          }
          const nm = new THREE.MeshBasicMaterial({ map: m.map || null, toneMapped: true });
          nm.color.copy(m.color || new THREE.Color(1, 1, 1)).multiplyScalar(0.55);
          nm.transparent = !!m.transparent;
          nm.opacity = m.opacity ?? 1;
          nm.side = m.side;
          if (m.alphaMap) nm.alphaMap = m.alphaMap;
          return nm;
        });
        o.material = Array.isArray(o.material) ? out : out[0];
      });
      // посадка пілота: аналітична (перевірено рендером)
      const g = new THREE.Group();
      g.rotation.y = Math.PI;
      g.position.set(EYE.x, -EYE.y, EYE.z);
      g.add(model);
      camera.add(g);
      // живий квад — ДИТИНА меша екрана: успадковує нод-трансформ
      let scr = null;
      model.traverse((o) => { if (o.isMesh && o.name.indexOf('CockpitScreens') >= 0) scr = o; });
      const quadHost = scr || model;
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(QUAD.w, QUAD.h),
        new THREE.MeshBasicMaterial({ map: this.texBank, toneMapped: false,
          polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      quad.position.set(QUAD.pos.x, QUAD.pos.y, QUAD.pos.z);
      quad.rotation.set(QUAD.tilt, 0, Math.PI);   // π у площині екрана — інакше канва догори дригом
      quadHost.add(quad);
      this.quad = quad;
      this.modelGroup = g;
      this.modelReady = true;
      fb.visible = false;   // fallback більше не потрібен
    }, undefined, (err) => {
      console.warn('[cockpit] GLB не завантажився — процедурна консоль:', err);
    });

    this.built = true;
  }

  setVisible(v) {
    if (this.fallback) this.fallback.visible = !!v && !this.modelReady;
    if (this.modelGroup) this.modelGroup.visible = !!v;
    this.visible = !!v;
  }

  update(dt, data) {
    if (!this.built) return;
    this.t += dt;
    this.sweep += dt * 1.6;
    this.blink += dt;
    if (data) Object.assign(this.data, data);
    // живий екран ~10 Гц
    this.accBank += dt;
    if (this.accBank >= 0.1) {
      this.accBank = 0;
      this.drawBank();
    }
    // fallback-банер ~10 Гц (поки модель не готова)
    if (!this.modelReady) {
      this.accBanner += dt;
      if (this.accBanner >= 0.1) {
        this.accBanner = 0;
        this.drawBanner();
      }
    }
  }

  // ================= ЖИВИЙ КОНСОЛЬНИЙ ЕКРАН (1024×620) =================
  drawBank() {
    const c = this.scBank, x = c.getContext('2d');
    const W = c.width, H = c.height;
    const d = this.data;

    const bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#04121f');
    bg.addColorStop(0.65, '#03101c');
    bg.addColorStop(1, '#020a12');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(90,220,255,0.06)';
    x.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 52) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
    for (let gy = 0; gy < H; gy += 52) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }

    if (d.hostiles > 0) {
      const a = 0.3 + 0.3 * Math.sin(this.blink * 6);
      x.strokeStyle = `rgba(255,80,64,${a.toFixed(2)})`;
      x.lineWidth = 10;
      x.strokeRect(6, 6, W - 12, H - 12);
    }

    // ---------- ЛІВА КОЛОНКА: швидкість + бари ----------
    const lx = 26;
    x.textAlign = 'left';
    x.fillStyle = 'rgba(140,230,255,0.85)';
    x.font = '600 24px "Segoe UI", system-ui, sans-serif';
    x.fillText('ШВИДКІСТЬ', lx, 40);
    x.fillStyle = '#eafcff';
    x.font = '800 66px "Segoe UI", system-ui, sans-serif';
    x.shadowColor = '#59e6ff'; x.shadowBlur = 18;
    x.fillText(String(Math.round(d.speed)).padStart(3, '0'), lx, 112);
    x.shadowBlur = 0;
    x.fillStyle = 'rgba(140,230,255,0.7)';
    x.font = '500 20px "Segoe UI", system-ui, sans-serif';
    x.fillText(d.mode, lx, 146);

    const bars = [
      ['ПАЛИВО', d.fuel, '#59e6ff'],
      ['КОРПУС', d.hull, '#7cffb2'],
      ['ЩИТ', d.shield, '#ffd166'],
    ];
    let by = 205;
    for (const [label, v, col] of bars) {
      x.fillStyle = 'rgba(140,230,255,0.85)';
      x.font = '600 19px "Segoe UI", system-ui, sans-serif';
      x.fillText(label, lx, by);
      x.fillStyle = 'rgba(10,40,60,0.9)';
      x.fillRect(lx, by + 10, 210, 16);
      const low = v < 0.2 && (Math.sin(this.blink * 5) > 0);
      x.fillStyle = low ? '#ff5a4e' : col;
      x.fillRect(lx, by + 10, Math.max(3, 210 * Math.min(1, Math.max(0, v))), 16);
      x.fillStyle = 'rgba(234,252,255,0.8)';
      x.font = '600 16px "Segoe UI", system-ui, sans-serif';
      x.fillText(`${Math.round(v * 100)}%`, lx + 222, by + 14);
      by += 56;
    }
    x.fillStyle = 'rgba(90,200,240,0.55)';
    x.font = '500 18px "Segoe UI", system-ui, sans-serif';
    x.fillText('LEGEND-01 · БОРТ:', lx, H - 90);
    x.fillText('СИСТЕМА ЖИВЛЕННЯ · НОМ', lx, H - 62);

    // ---------- ЦЕНТР: РАДАР ----------
    const cx = 512, cy = 235, R = 175;
    x.save();
    x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.clip();
    const sweepAng = this.sweep % (Math.PI * 2);
    const grad = x.createConicGradient(sweepAng, cx, cy);
    grad.addColorStop(0, 'rgba(90,230,255,0.42)');
    grad.addColorStop(0.12, 'rgba(90,230,255,0.06)');
    grad.addColorStop(0.2, 'rgba(90,230,255,0)');
    grad.addColorStop(1, 'rgba(90,230,255,0)');
    x.fillStyle = grad;
    x.fillRect(cx - R, cy - R, R * 2, R * 2);
    // зоряний фон у полі радара
    for (let i = 0; i < 110; i++) {
      const sa = Math.sin(i * 37.7) * Math.PI * 2;
      const sr = R * (0.15 + 0.85 * Math.abs(Math.sin(i * 13.3)));
      const sx = cx + Math.cos(sa) * sr, sy = cy + Math.sin(sa) * sr;
      x.fillStyle = `rgba(150,200,255,${0.12 + 0.2 * (i % 3 === 0 ? 1 : 0.3)})`;
      x.fillRect(sx, sy, 2.4, 2.4);
    }
    x.restore();

    x.strokeStyle = 'rgba(120,225,255,0.5)';
    x.lineWidth = 2;
    for (const r of [R * 0.33, R * 0.66, R]) {
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
    }
    x.strokeStyle = 'rgba(120,225,255,0.25)';
    x.beginPath(); x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.stroke();
    x.beginPath(); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); x.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r1 = R - (i % 2 ? 7 : 15);
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      x.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      x.stroke();
    }
    // цілі
    for (let i = 0; i < 6; i++) {
      const seed = Math.sin(i * 37.7 + Math.floor(this.t * 0.9) * 13.1);
      const a = seed * Math.PI * 2;
      const r = R * (0.25 + 0.6 * Math.abs(Math.sin(i * 11.3 + this.t * 0.35)));
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * 0.92;
      const pulse = 0.45 + 0.45 * Math.sin(this.t * 3 + i);
      x.fillStyle = i === 2 && d.hostiles > 0
        ? `rgba(255,90,70,${pulse.toFixed(2)})`
        : `rgba(140,240,255,${(pulse * 0.8).toFixed(2)})`;
      x.beginPath(); x.arc(px, py, i === 2 && d.hostiles > 0 ? 10 : 7, 0, Math.PI * 2); x.fill();
    }
    // курсова марка
    x.strokeStyle = '#bfefff';
    x.lineWidth = 2.5;
    x.strokeRect(cx - 13, cy - 13, 26, 26);
    x.beginPath(); x.moveTo(cx - 22, cy); x.lineTo(cx - 13, cy); x.stroke();
    x.beginPath(); x.moveTo(cx + 13, cy); x.lineTo(cx + 22, cy); x.stroke();

    // ---------- ПРАВА КОЛОНКА: навігація + тяга ----------
    const rx = 716;
    x.fillStyle = 'rgba(140,230,255,0.85)';
    x.font = '600 24px "Segoe UI", system-ui, sans-serif';
    x.fillText('НАВІГАЦІЯ', rx, 40);
    let planetTxt = String(d.planet).slice(0, 14).toUpperCase();
    let pf = 38;
    x.font = `800 ${pf}px "Segoe UI", system-ui, sans-serif`;
    while (x.measureText(planetTxt).width > 280 && pf > 16) {
      pf -= 2;
      x.font = `800 ${pf}px "Segoe UI", system-ui, sans-serif`;
    }
    x.fillStyle = '#eafcff';
    x.shadowColor = '#59e6ff'; x.shadowBlur = 12;
    x.fillText(planetTxt, rx, 92);
    x.shadowBlur = 0;

    x.fillStyle = 'rgba(140,230,255,0.7)';
    x.font = '600 20px "Segoe UI", system-ui, sans-serif';
    x.fillText('ТЯГА', rx, 152);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const bh = d.thrust
        ? 30 + 70 * Math.abs(Math.sin(this.t * 6 + i * 0.9)) * (d.boost ? 1.4 : 1)
        : 14 + 16 * Math.abs(Math.sin(this.t * 1.2 + i));
      x.fillStyle = d.boost && d.thrust ? '#ffd166' : '#59e6ff';
      x.globalAlpha = 0.35 + 0.65 * ((i / n) < Math.min(1, d.thrust ? 0.7 : 0.15) ? 1 : 0.35);
      x.fillRect(rx + 56 + i * 38, 250 - bh, 28, bh);
      x.globalAlpha = 1;
    }
    // статусний рядок
    x.fillStyle = d.hostiles > 0 ? '#ff8a7a' : 'rgba(140,230,255,0.75)';
    x.font = '600 20px "Segoe UI", system-ui, sans-serif';
    x.fillText(
      d.hostiles > 0 ? `ТРИВОГА · ПІРАТІВ: ${d.hostiles}` : `КРИСТАЛИ: ${d.crystals} · МОНЕТИ: ${d.credits}`,
      rx, 310
    );
    x.fillStyle = 'rgba(140,230,255,0.5)';
    x.font = '500 18px "Segoe UI", system-ui, sans-serif';
    x.fillText(`РЕЖИМ: ${d.mode}`, rx, 352);

    // нижній статус-рядок по всій ширині
    x.textAlign = 'right';
    x.fillStyle = 'rgba(90,200,240,0.55)';
    x.font = '500 18px "Segoe UI", system-ui, sans-serif';
    x.fillText(`ПАЛИВО ${Math.round(d.fuel * 100)}% · КОРПУС ${Math.round(d.hull * 100)}% · ЩИТ ${Math.round(d.shield * 100)}%`, W - 24, H - 24);
    x.textAlign = 'left';

    // ковзний скан-рядок
    const sy = (this.t * 90) % (H + 60) - 30;
    const sl = x.createLinearGradient(0, sy - 16, 0, sy + 16);
    sl.addColorStop(0, 'rgba(90,230,255,0)');
    sl.addColorStop(0.5, 'rgba(90,230,255,0.08)');
    sl.addColorStop(1, 'rgba(90,230,255,0)');
    x.fillStyle = sl;
    x.fillRect(0, sy - 16, W, 32);

    this.texBank.needsUpdate = true;
  }

  // ================= FALLBACK-БАНЕР (1024×176) =================
  drawBanner() {
    const c = this.scBanner, x = c.getContext('2d');
    const W = c.width, H = c.height;
    const d = this.data;
    const bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#052033');
    bg.addColorStop(0.6, '#03111d');
    bg.addColorStop(1, '#020a12');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(90,220,255,0.07)';
    x.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 44) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
    for (let gy = 0; gy < H; gy += 44) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }
    if (d.hostiles > 0) {
      const a = 0.25 + 0.25 * Math.sin(this.blink * 6);
      x.strokeStyle = `rgba(255,80,64,${a.toFixed(2)})`;
      x.lineWidth = 6;
      x.strokeRect(4, 4, W - 8, H - 8);
    }
    const lx = 30;
    x.textAlign = 'left';
    x.fillStyle = 'rgba(140,230,255,0.85)';
    x.font = '600 15px "Segoe UI", system-ui, sans-serif';
    x.fillText('ШВИДКІСТЬ', lx, 20);
    x.fillStyle = '#eafcff';
    x.font = '800 32px "Segoe UI", system-ui, sans-serif';
    x.shadowColor = '#59e6ff'; x.shadowBlur = 12;
    x.fillText(String(Math.round(d.speed)).padStart(3, '0'), lx, 52);
    x.shadowBlur = 0;
    x.fillStyle = 'rgba(140,230,255,0.65)';
    x.font = '500 12px "Segoe UI", system-ui, sans-serif';
    x.fillText(d.mode, lx, 70);
    const bars = [['ПАЛИВО', d.fuel, '#59e6ff'], ['КОРПУС', d.hull, '#7cffb2'], ['ЩИТ', d.shield, '#ffd166']];
    let by = 90;
    for (const [label, v, col] of bars) {
      x.fillStyle = 'rgba(140,230,255,0.85)';
      x.font = '600 11px "Segoe UI", system-ui, sans-serif';
      x.fillText(label, lx, by + 4);
      x.fillStyle = 'rgba(10,40,60,0.9)';
      x.fillRect(lx + 62, by - 6, 100, 8);
      const low = v < 0.2 && (Math.sin(this.blink * 5) > 0);
      x.fillStyle = low ? '#ff5a4e' : col;
      x.fillRect(lx + 62, by - 6, Math.max(2, 100 * Math.min(1, Math.max(0, v))), 8);
      by += 20;
    }
    const cx = 500, cy = 86, R = 62;
    x.save();
    x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.clip();
    const sweepAng = this.sweep % (Math.PI * 2);
    const grad = x.createConicGradient(sweepAng, cx, cy);
    grad.addColorStop(0, 'rgba(90,230,255,0.40)');
    grad.addColorStop(0.12, 'rgba(90,230,255,0.05)');
    grad.addColorStop(0.2, 'rgba(90,230,255,0)');
    grad.addColorStop(1, 'rgba(90,230,255,0)');
    x.fillStyle = grad;
    x.fillRect(cx - R, cy - R, R * 2, R * 2);
    x.restore();
    x.strokeStyle = 'rgba(120,225,255,0.5)';
    x.lineWidth = 1.3;
    for (const r of [R * 0.33, R * 0.66, R]) { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke(); }
    x.strokeStyle = 'rgba(120,225,255,0.28)';
    x.beginPath(); x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.stroke();
    x.beginPath(); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); x.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r1 = R - (i % 2 ? 3 : 7);
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      x.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      x.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const seed = Math.sin(i * 37.7 + Math.floor(this.t * 0.9) * 13.1);
      const a = seed * Math.PI * 2;
      const r = R * (0.25 + 0.6 * Math.abs(Math.sin(i * 11.3 + this.t * 0.35)));
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * 0.9;
      const pulse = 0.45 + 0.45 * Math.sin(this.t * 3 + i);
      x.fillStyle = i === 2 && d.hostiles > 0
        ? `rgba(255,90,70,${pulse.toFixed(2)})`
        : `rgba(140,240,255,${(pulse * 0.8).toFixed(2)})`;
      x.beginPath(); x.arc(px, py, i === 2 && d.hostiles > 0 ? 4 : 2.8, 0, Math.PI * 2); x.fill();
    }
    x.strokeStyle = '#bfefff';
    x.lineWidth = 1.4;
    x.strokeRect(cx - 7, cy - 7, 14, 14);
    x.beginPath(); x.moveTo(cx - 12, cy); x.lineTo(cx - 7, cy); x.stroke();
    x.beginPath(); x.moveTo(cx + 7, cy); x.lineTo(cx + 12, cy); x.stroke();
    const rx = 700;
    x.fillStyle = 'rgba(140,230,255,0.85)';
    x.font = '600 15px "Segoe UI", system-ui, sans-serif';
    x.fillText('НАВІГАЦІЯ', rx, 20);
    let planetTxt = String(d.planet).slice(0, 16).toUpperCase();
    let pf = 22;
    x.font = `800 ${pf}px "Segoe UI", system-ui, sans-serif`;
    while (x.measureText(planetTxt).width > 270 && pf > 14) {
      pf -= 2;
      x.font = `800 ${pf}px "Segoe UI", system-ui, sans-serif`;
    }
    x.fillStyle = '#eafcff';
    x.shadowColor = '#59e6ff'; x.shadowBlur = 10;
    x.fillText(planetTxt, rx, 48);
    x.shadowBlur = 0;
    x.fillStyle = 'rgba(140,230,255,0.7)';
    x.font = '600 12px "Segoe UI", system-ui, sans-serif';
    x.fillText('ТЯГА', rx, 70);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const bh = d.thrust
        ? 12 + 16 * Math.abs(Math.sin(this.t * 6 + i * 0.9)) * (d.boost ? 1.4 : 1)
        : 5 + 4 * Math.abs(Math.sin(this.t * 1.2 + i));
      x.fillStyle = d.boost && d.thrust ? '#ffd166' : '#59e6ff';
      x.globalAlpha = 0.35 + 0.65 * (i / n < Math.min(1, (d.thrust ? 0.7 : 0.15)) ? 1 : 0.35);
      x.fillRect(rx + 48 + i * 16, 102 - bh, 10, bh);
      x.globalAlpha = 1;
    }
    x.fillStyle = d.hostiles > 0 ? '#ff8a7a' : 'rgba(140,230,255,0.75)';
    x.font = '600 12px "Segoe UI", system-ui, sans-serif';
    x.fillText(
      d.hostiles > 0 ? `ТРИВОГА · ПІРАТІВ: ${d.hostiles}` : `КРИСТАЛИ: ${d.crystals} · МОНЕТИ: ${d.credits}`,
      rx, 126
    );
    x.fillStyle = 'rgba(90,200,240,0.5)';
    x.font = '500 12px "Segoe UI", system-ui, sans-serif';
    x.fillText('LEGEND-01 · СИСТЕМА ЖИВЛЕННЯ', lx, 152);
    x.textAlign = 'right';
    x.fillText(`ПАЛИВО ${Math.round(d.fuel * 100)}% · КОРПУС ${Math.round(d.hull * 100)}% · ЩИТ ${Math.round(d.shield * 100)}%`, W - 26, 152);
    x.textAlign = 'left';
    const sy = (this.t * 60) % (H + 40) - 20;
    const sl = x.createLinearGradient(0, sy - 10, 0, sy + 10);
    sl.addColorStop(0, 'rgba(90,230,255,0)');
    sl.addColorStop(0.5, 'rgba(90,230,255,0.07)');
    sl.addColorStop(1, 'rgba(90,230,255,0)');
    x.fillStyle = sl;
    x.fillRect(0, sy - 10, W, 20);
    this.texBanner.needsUpdate = true;
  }
}
