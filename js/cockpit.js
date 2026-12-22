// ============================================================
// LEGENDA SPACE — КАБІНА ПІЛОТА (вид від першої особи) v3
// ФРЕЙМ-ОВЕРЛЕЙ (стрімерський арт-набір, EPS → PNG з альфою):
// темна рама з червоними світними акцентами на ВЕСЬ екран,
// крізь прозорий центр видно космос. На нижній панелі фрейму —
// живий стріп приборів (canvas ~10 Гц): ШВИДКІСТЬ+бари |
// РАДАР | ТЯГА | НАВІГАЦІЯ; на верхній планці — тег LEGEND-01.
// Запечені написи арт-набору стерті з плит.
// Якщо PNG фрейму недоступний — автоматично будується 3D
// процедурна консоль (fallback).
// ============================================================
import * as THREE from 'three';

const FRAME_URL = 'assets/ui/cockpit-frame.png';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ---- профіль консолі (fallback 3D, площина z,y) ----
function dashGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-1.62, -0.80);
  s.lineTo(-1.15, -1.11);
  s.lineTo(-1.05, -1.16);
  s.lineTo(-1.12, -1.35);
  s.lineTo(-2.00, -1.40);
  s.lineTo(-2.08, -0.68);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 6.6, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, steps: 1 });
  geo.translate(0, 0, -3.3);
  return geo;
}

export class Cockpit {
  constructor() {
    this.built = false;
    this.visible = true;
    this.frameMode = false;   // фрейм-оверлей активний
    this.t = 0;
    this.sweep = 0;
    this.blink = 0;
    this.accBanner = 0;
    this.data = {
      speed: 0, thrust: false, boost: false,
      fuel: 1, hull: 1, shield: 1,
      planet: '—', mode: 'РУЧНЕ', hostiles: 0,
      crystals: 0, credits: 0,
      state: 'calm',   // v14: calm | storm | attack — стан бічних ламп
    };
  }

  build(camera) {
    this.camera = camera;
    this.group = null;
    this.built = true;
    this.buildOverlay();
  }

  // ================= ФРЕЙМ-ОВЕРЛЕЙ =================
  buildOverlay() {
    const wrap = document.createElement('div');
    wrap.id = 'cockpit-frame-overlay';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:20;pointer-events:none;display:none;';
    const img = document.createElement('img');
    img.src = FRAME_URL;
    img.alt = '';
    img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:fill;';

    // ---- ЧОРНИЙ ПЕРИМЕТР: суцільна чорнота за фреймом, без просвітів ----
    // видно тільки скло в центрі. Межі скла виміряні з фрейм-PNG
    // (1993×1360): x 7.9–92.0%, y 13.0–86.6%. Проріз трохи вужчий —
    // чорний край завжди заходить ПІД арт рами, тому швів не видно.
    const WIN = { x0: 8.2, x1: 91.8, y0: 13.2, y1: 86.4 };
    const blackWrap = document.createElement('div');
    blackWrap.style.cssText = 'position:absolute;inset:0;';
    const bar = (css) => {
      const d = document.createElement('div');
      d.style.cssText = css + ';position:absolute;background:#000;';
      blackWrap.appendChild(d);
    };
    bar(`left:0;top:0;width:100%;height:${WIN.y0}%;`);
    bar(`left:0;bottom:0;width:100%;height:${100 - WIN.y1}%;`);
    bar(`left:0;top:${WIN.y0}%;width:${WIN.x0}%;height:${WIN.y1 - WIN.y0}%;`);
    bar(`right:0;top:${WIN.y0}%;width:${100 - WIN.x1}%;height:${WIN.y1 - WIN.y0}%;`);

    // затемнені кути скла: погляд тримається екрана
    const vig = document.createElement('div');
    vig.style.cssText = 'position:absolute;inset:0;background:radial-gradient(ellipse 40% 38% at 50% 49%, rgba(0,0,0,0) 38%, rgba(0,0,0,0.30) 72%, rgba(0,0,0,0.62) 100%);';

    // легкий блік скла кабіни
    const sheen = document.createElement('div');
    sheen.style.cssText = 'position:absolute;inset:0;background:linear-gradient(118deg, rgba(168,216,255,0.05) 0%, rgba(168,216,255,0) 34%), linear-gradient(0deg, rgba(10,16,30,0.16) 0%, rgba(10,16,30,0) 24%);';

    // живий стріп приборів — над нижньою панеллю фрейму
    this.scStrip = makeCanvas(1600, 170);
    const strip = this.scStrip;
    strip.style.cssText = 'position:absolute;left:3%;top:85.5%;width:94%;height:14.5%;';

    // тег LEGEND-01 — над верхньою планкою
    this.scTag = makeCanvas(800, 96);
    const tag = this.scTag;
    tag.style.cssText = 'position:absolute;left:25%;top:2.2%;width:50%;height:8.2%;';

    // v14: БІЧНІ СИГНАЛЬНІ ЛАМПИ — живі вогні на бічних планках фрейма.
    // Кольори і ритм миготіння = стан корабля: СПОКІЙ (тиха зелень),
    // БУРЯ (янтарний погон), АТАКА (червона тривога). Лівий і правий борти.
    this.scLampsL = makeCanvas(72, 480);
    const lampsL = this.scLampsL;
    lampsL.style.cssText = 'position:absolute;left:1.0%;top:17%;width:6.2%;height:66%;';
    this.scLampsR = makeCanvas(72, 480);
    const lampsR = this.scLampsR;
    lampsR.style.cssText = 'position:absolute;right:1.0%;top:17%;width:6.2%;height:66%;';

    wrap.appendChild(blackWrap);
    wrap.appendChild(vig);
    wrap.appendChild(img);
    wrap.appendChild(sheen);
    wrap.appendChild(strip);
    wrap.appendChild(tag);
    wrap.appendChild(lampsL);
    wrap.appendChild(lampsR);
    document.body.appendChild(wrap);
    this.overlay = wrap;
    this.imgFrame = img;

    img.onload = () => {
      this.frameMode = true;
      if (this.group) this.group.visible = false;
      this.setVisible(this.visible);   // v16: через guard — рамка не з'явиться на поверхні
      this.drawTag();
      this.drawLamps();
    };
    img.onerror = () => {
      // фрейм недоступний -> 3D процедурна консоль
      this.frameMode = false;
      wrap.style.display = 'none';
      if (!this.group) this.buildConsole3D();
    };
  }

  // ================= 3D КОНСОЛЬ (fallback) =================
  buildConsole3D() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0x262a31 });
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x0e1116 });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0x454c56 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x59e6ff, toneMapped: false });
    const glowDim = new THREE.MeshBasicMaterial({ color: 0x2fb9e0, toneMapped: false });
    const slopeY = (z) => -0.80 - 0.66 * (1.62 - z);
    const N = { y: 0.835, z: 0.551 };
    const sp = (x, z, lift = 0) => new THREE.Vector3(x, slopeY(z) + N.y * lift, -z + N.z * lift);

    g.add(new THREE.Mesh(dashGeometry(), bodyMat));
    const trim = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.03, 0.09), trimMat);
    trim.position.copy(sp(0, 1.618, 0.012));
    trim.rotation.x = -0.988;
    g.add(trim);
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.014, 0.014), glowMat);
      strip.position.copy(sp(side * 1.55, 1.55, 0.012));
      strip.rotation.x = -0.988;
      g.add(strip);
      const strip2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.010, 0.010), glowDim);
      strip2.position.copy(sp(side * 1.62, 1.32, 0.010));
      strip2.rotation.x = -0.988;
      g.add(strip2);
    }
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.42, 0.05), darkMat);
    bezel.position.copy(sp(0, 1.465, -0.03));
    bezel.rotation.x = -0.988;
    g.add(bezel);
    this.scBanner = makeCanvas(1024, 176);
    this.texBanner = new THREE.CanvasTexture(this.scBanner);
    this.texBanner.colorSpace = THREE.SRGBColorSpace;
    this.texBanner.anisotropy = 4;
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.34),
      new THREE.MeshBasicMaterial({ map: this.texBanner, toneMapped: false }));
    banner.position.copy(sp(0, 1.46, 0.02));
    banner.rotation.x = -0.988;
    g.add(banner);
    const brow = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.16, 8, 48, 1.5), bodyMat);
    brow.position.set(0, -1.2, -3.35);
    brow.rotation.x = 0.10;
    brow.rotation.z = Math.PI / 2 - 0.75;
    g.add(brow);
    this.camera.add(g);
    this.group = g;
    this.drawBanner();
    if (this.frameMode) g.visible = false;
  }

  setVisible(v) {
    this.visible = !!v;
    // v16: РАМКА КАБІНИ НІКОЛИ не показується на поверхні планети (режим
    // Землі) — головний тіло-захист: головний.js ставить body.mode-surface,
    // тому навіть пізній img.onload чи сторонній setVisible(true) не зможе
    // накласти фрейм на місто
    const onSurface = document.body.classList.contains('mode-surface');
    const show = this.visible && !onSurface;
    if (this.overlay) {
      this.overlay.style.display = (this.frameMode && show) ? 'block' : 'none';
    }
    if (this.group) this.group.visible = (!this.frameMode) && show;
  }

  update(dt, data) {
    if (!this.built) return;
    this.t += dt;
    this.sweep += dt * 1.6;
    this.blink += dt;
    if (data) Object.assign(this.data, data);
    // прибори ~10 Гц
    this.accBanner += dt;
    if (this.accBanner >= 0.1) {
      this.accBanner = 0;
      if (this.frameMode) { this.drawStrip(); this.drawLamps(); }
      else if (this.group) this.drawBanner();
    }
  }

  // ================= БІЧНІ ЛАМПИ (72×480, ~10 Гц) =================
  // v16 «КІНЕМАТОГРАФІЧНІ»: маленькі ЯСКРАВІ сигнальні вогні на бічних
  // планках фрейма — гаряче біле ядро + багатошарове сяйво + відблиск на
  // планці. Стан приходить з космосу:
  //   calm   — СПОКІЙ: яскраве зелене дихання, рідкі іскри
  //   storm  — БУРЯ: янтарний погон з хвостом (вогні бігають по колу)
  //   attack — АТАКА: червона тривога, різке стробування всім бортом
  drawLamps() {
    if (!this.scLampsL) return;
    const d = this.data;
    const st = d.state || 'calm';
    const t = this.t, blink = this.blink;
    const THEMES = {
      calm:   { col: '70, 232, 156',  hot: '224, 255, 240', label: 'СПОКІЙ' },
      storm:  { col: '255, 177, 78',  hot: '255, 238, 204', label: 'ШТОРМ' },
      attack: { col: '255, 64, 48',   hot: '255, 226, 214', label: 'ТРИВОГА' },
    };
    const th = THEMES[st] || THEMES.calm;

    for (const cv of [this.scLampsL, this.scLampsR]) {
      const x = cv.getContext('2d');
      x.clearRect(0, 0, cv.width, cv.height);
      const W = cv.width, cx = W / 2;

      // вузька напрямна планка
      x.fillStyle = 'rgba(255,120,90,0.16)';
      x.fillRect(cx - 1.5, 26, 3, 386);

      // 4 маленькі яскраві лампи
      for (let i = 0; i < 4; i++) {
        const y = 58 + i * 104;
        let a = 0.7, flash = 0;
        if (st === 'attack') {
          // різке стробування зі зсунутими фазами (борт блимає хвилею)
          a = Math.sin(blink * 9 + i * 1.1) > 0.15 ? 1 : 0.08;
          flash = a > 0.9 ? 1 : 0;
        } else if (st === 'storm') {
          // погон з хвостом: головний вогонь + приглушений слід позаду
          const chase = (blink * 2.4) % 4;
          const dch = Math.abs(chase - i);
          a = dch < 0.8 ? 1 : (dch < 1.7 ? 0.42 : 0.14);
          flash = dch < 0.8 ? 0.55 : 0;
        } else {
          // спокій: впевнене яскраве дихання + рідка іскра-блимання
          a = 0.62 + 0.30 * Math.sin(t * 1.35 + i * 1.6);
          if (Math.sin(t * 0.23 + i * 2.7) > 0.985) a = 1;
        }
        const r = 8.5;   // v16: менші лампи (були 15)

        // 1) широке м'яке кінематографічне сяйво
        if (a > 0.2) {
          const glow = x.createRadialGradient(cx, y, 0, cx, y, r * 5.2);
          glow.addColorStop(0, `rgba(${th.col},${(0.50 * a).toFixed(2)})`);
          glow.addColorStop(0.45, `rgba(${th.col},${(0.16 * a).toFixed(2)})`);
          glow.addColorStop(1, `rgba(${th.col},0)`);
          x.fillStyle = glow;
          x.beginPath(); x.arc(cx, y, r * 5.2, 0, Math.PI * 2); x.fill();
        }
        // 2) вертикальний відблиск на планці — світло відбивається від металу
        if (a > 0.35) {
          const rail = x.createLinearGradient(0, y - r * 4, 0, y + r * 4);
          rail.addColorStop(0, `rgba(${th.col},0)`);
          rail.addColorStop(0.5, `rgba(${th.col},${(0.30 * a).toFixed(2)})`);
          rail.addColorStop(1, `rgba(${th.col},0)`);
          x.fillStyle = rail;
          x.fillRect(cx - 1.5, y - r * 4, 3, r * 8);
        }
        // 3) темне гніздо лампи
        x.fillStyle = 'rgba(12,8,8,0.92)';
        x.beginPath(); x.arc(cx, y, r + 2.5, 0, Math.PI * 2); x.fill();
        // 4) гаряче ядро: білий центр → колір стану
        const core = x.createRadialGradient(cx, y, 0, cx, y, r);
        core.addColorStop(0, `rgba(${th.hot},${Math.min(1, a + 0.15).toFixed(2)})`);
        core.addColorStop(0.55, `rgba(${th.col},${a.toFixed(2)})`);
        core.addColorStop(1, `rgba(${th.col},${(a * 0.25).toFixed(2)})`);
        x.fillStyle = core;
        x.beginPath(); x.arc(cx, y, r, 0, Math.PI * 2); x.fill();
        // 5) білий спалах (строб/погон)
        if (flash > 0) {
          x.fillStyle = `rgba(255,255,255,${(0.85 * flash).toFixed(2)})`;
          x.beginPath(); x.arc(cx - 2, y - 2, 3.2, 0, Math.PI * 2); x.fill();
        }
        // 6) тонкий обід гнізда
        x.strokeStyle = `rgba(${th.col},${(0.35 + a * 0.55).toFixed(2)})`;
        x.lineWidth = 1;
        x.beginPath(); x.arc(cx, y, r + 2.5, 0, Math.PI * 2); x.stroke();
      }

      // підпис стану внизу планки
      x.textAlign = 'center';
      const la = st === 'attack' ? (Math.sin(blink * 9) > 0 ? 1 : 0.2) : (st === 'storm' ? 0.9 : 0.7);
      x.fillStyle = `rgba(${th.col},${la.toFixed(2)})`;
      try { x.letterSpacing = '3px'; } catch (e) {}
      x.font = '400 12px "Russo One", "Segoe UI", system-ui, sans-serif';
      x.fillText(th.label, cx, 470);
      try { x.letterSpacing = '0px'; } catch (e) {}
      x.textAlign = 'left';
    }
  }

  // ================= ЖИВИЙ СТРІП (1600×170, ~10 Гц) =================
  // прозорий фон — малюємо поверх плит фрейму
  drawStrip() {
    const c = this.scStrip, x = c.getContext('2d');
    const W = c.width, H = c.height;
    const d = this.data;
    const alert = d.hostiles > 0;
    x.clearRect(0, 0, W, H);
    const RED = alert ? '#ff4a3a' : 'rgba(255,110,80,0.85)';
    const RED_SOFT = 'rgba(255,120,90,0.5)';
    const WHITE = '#f4f6ff';

    // ---- ліва плита: ШВИДКІСТЬ + бари ----
    const lx = 200;
    x.textAlign = 'left';
    x.fillStyle = RED;
    x.font = '600 13px "Segoe UI", system-ui, sans-serif';
    x.fillText('ШВИДКІСТЬ', lx, 28);
    x.fillStyle = WHITE;
    x.font = '800 36px "Segoe UI", system-ui, sans-serif';
    x.shadowColor = alert ? '#ff3020' : '#ff6a40';
    x.shadowBlur = 12;
    x.fillText(String(Math.round(d.speed)).padStart(3, '0'), lx, 68);
    x.shadowBlur = 0;
    x.fillStyle = alert ? RED : d.state === 'storm' ? '#ffb14e' : 'rgba(244,246,255,0.6)';
    x.font = '500 11px "Segoe UI", system-ui, sans-serif';
    x.fillText(alert ? 'ТРИВОГА' : d.mode, lx, 88);
    const bars = [['ПАЛИВО', d.fuel, '#ff7a4e'], ['КОРПУС', d.hull, '#ffb14e'], ['ЩИТ', d.shield, '#ff4a3a']];
    let by = 106;
    for (const [label, v, col] of bars) {
      x.fillStyle = 'rgba(255,150,120,0.8)';
      x.font = '600 10px "Segoe UI", system-ui, sans-serif';
      x.fillText(label, lx, by + 8);
      x.fillStyle = 'rgba(10,14,26,0.75)';
      x.fillRect(lx + 58, by, 120, 9);
      const low = v < 0.2 && (Math.sin(this.blink * 5) > 0);
      x.fillStyle = low ? WHITE : col;
      x.fillRect(lx + 58, by, Math.max(3, 120 * Math.min(1, Math.max(0, v))), 9);
      by += 19;
    }

    // ---- радар (між плитами) ----
    const cx = 505, cy = 86, R = 64;
    x.save();
    x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.clip();
    const sweepAng = this.sweep % (Math.PI * 2);
    const grad = x.createConicGradient(sweepAng, cx, cy);
    grad.addColorStop(0, 'rgba(255,90,64,0.45)');
    grad.addColorStop(0.12, 'rgba(255,90,64,0.06)');
    grad.addColorStop(0.2, 'rgba(255,90,64,0)');
    grad.addColorStop(1, 'rgba(255,90,64,0)');
    x.fillStyle = grad;
    x.fillRect(cx - R, cy - R, R * 2, R * 2);
    x.restore();
    x.strokeStyle = RED_SOFT;
    x.lineWidth = 1.3;
    for (const r of [R * 0.33, R * 0.66, R]) { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke(); }
    x.strokeStyle = 'rgba(255,120,90,0.3)';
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
      x.fillStyle = i === 2 && alert
        ? `rgba(255,255,255,${pulse.toFixed(2)})`
        : `rgba(255,150,110,${(pulse * 0.85).toFixed(2)})`;
      x.beginPath(); x.arc(px, py, i === 2 && alert ? 4 : 2.8, 0, Math.PI * 2); x.fill();
    }
    x.strokeStyle = WHITE;
    x.lineWidth = 1.4;
    x.strokeRect(cx - 6, cy - 6, 12, 12);

    // ---- ТЯГА (праворуч від крила) ----
    const tx = 1030;
    x.fillStyle = RED;
    x.font = '600 11px "Segoe UI", system-ui, sans-serif';
    x.fillText('ТЯГА', tx, 26);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const bh = d.thrust
        ? 18 + 42 * Math.abs(Math.sin(this.t * 6 + i * 0.9)) * (d.boost ? 1.35 : 1)
        : 8 + 10 * Math.abs(Math.sin(this.t * 1.2 + i));
      x.fillStyle = d.boost && d.thrust ? WHITE : RED;
      x.globalAlpha = 0.35 + 0.65 * (i / n < Math.min(1, (d.thrust ? 0.7 : 0.15)) ? 1 : 0.35);
      x.fillRect(tx + i * 17, 120 - bh, 11, bh);
      x.globalAlpha = 1;
    }

    // ---- права плита: НАВІГАЦІЯ ----
    const rx = 1190;
    x.fillStyle = RED;
    x.font = '600 13px "Segoe UI", system-ui, sans-serif';
    x.fillText('НАВІГАЦІЯ', rx, 28);
    let planetTxt = String(d.planet).slice(0, 14).toUpperCase();
    let pf = 20;
    x.font = `800 ${pf}px "Segoe UI", system-ui, sans-serif`;
    while (x.measureText(planetTxt).width > 180 && pf > 13) {
      pf -= 2;
      x.font = `800 ${pf}px "Segoe UI", system-ui, sans-serif`;
    }
    x.fillStyle = WHITE;
    x.shadowColor = alert ? '#ff3020' : '#ff6a40';
    x.shadowBlur = 10;
    x.fillText(planetTxt, rx, 58);
    x.shadowBlur = 0;
    x.fillStyle = 'rgba(244,246,255,0.75)';
    x.font = '600 11px "Segoe UI", system-ui, sans-serif';
    x.fillText(`КРИСТАЛИ: ${d.crystals} · МОНЕТИ: ${d.credits}`, rx, 86);
    x.fillStyle = alert ? RED : 'rgba(244,246,255,0.5)';
    x.font = '500 10px "Segoe UI", system-ui, sans-serif';
    x.fillText(alert ? `ПІРАТІВ: ${d.hostiles} · БОЙОВИЙ РЕЖИМ` : 'СИСТЕМИ НОРМА', rx, 110);
    x.textAlign = 'left';
  }

  // ================= ТЕГ НА ВЕРХНІЙ ПЛАНЦІ (800×96, статичний) =================
  drawTag() {
    const c = this.scTag, x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    x.textAlign = 'center';
    x.fillStyle = '#f4f6ff';
    x.font = '800 22px "Segoe UI", system-ui, sans-serif';
    x.shadowColor = '#ff3a28';
    x.shadowBlur = 10;
    x.fillText('LEGEND-01', c.width / 2, 44);
    x.shadowBlur = 0;
    x.fillStyle = 'rgba(255,130,100,0.8)';
    x.font = '600 10px "Segoe UI", system-ui, sans-serif';
    x.fillText('ПІЛОТСЬКА КАБІНА · РЕЖИМ ПОЛЬОТУ', c.width / 2, 66);
    x.textAlign = 'left';
  }

  // ================= БАНЕР 3D-КОНСОЛІ (fallback 1024×176) =================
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
    } else if (d.state === 'storm') {
      const a = 0.18 + 0.18 * Math.sin(this.blink * 3);
      x.strokeStyle = `rgba(255,177,78,${a.toFixed(2)})`;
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
