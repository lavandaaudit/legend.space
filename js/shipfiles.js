// ============================================================
// LEGENDA SPACE — СПРАВЖНІ GLB-КОРАБЛІ (Sketchfab) v6.3
// Моделі лежать в assets/models/ships/ з такими назвами:
//   second-hand-star-fighter.glb   → корабель гравця
//   shuttle-typ-15.glb             → цивільний трафік (торгові човники)
// Пірат і флоти націй — процедурні (флот v3), як і було раніше.
// Якщо файла немає — роль тихо лишається на процедурних моделях.
// Нормалізація: центр у (0,0,0), ніс у -Z, метали притлумлені.
// ============================================================
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mkCanvas, sourceHealth } from './sprite-safe.js';

export const SHIP_GLB_FILES = {
  // Second Hand Star Fighter · just_polygons · CC-BY 4.0
  hero:   'assets/models/ships/second-hand-star-fighter.glb',
  // Shuttle Typ 15 · riker446 · CC-BY 4.0
  trade:  'assets/models/ships/shuttle-typ-15.glb',
};

// цільова довжина у світових одиницях
const TARGET_LEN = { hero: 6.2, trade: 7.5 };
// ручне докручування (град по Y), якщо автор дивиться не туди
const YAW_FIX = { hero: 0, trade: 0 };

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _c = new THREE.Vector3();

class ShipGLTF {
  constructor() {
    this.loader = new GLTFLoader();
    this.templates = {};       // role -> [THREE.Group]
    this.state = {};           // role -> 'missing'|'loading'|'ready'
    this.ready = false;
    this._listeners = {};
    this._spriteCache = {};
    this._spriteRenderer = null;
  }

  preload() {
    if (this._started) return;
    this._started = true;
    const jobs = Object.entries(SHIP_GLB_FILES).map(([role, url]) => this._loadRole(role, url));
    Promise.allSettled(jobs).then(() => {
      this.ready = true;
      window.__shipGLTF = this;   // налагодження в консолі
      console.info('[shipGLTF] готово:', JSON.stringify(this.state));
    });
  }

  async _loadRole(role, url) {
    // тиха перевірка наявності — без 404-шуму в консолі
    try {
      const head = await fetch(url, { method: 'HEAD' });
      if (!head.ok) { this.state[role] = 'missing'; return; }
    } catch (e) { this.state[role] = 'missing'; return; }
    this.state[role] = 'loading';
    try {
      const gltf = await this.loader.loadAsync(url);
      const scene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      this.templates[role] = [this._normalize(scene, TARGET_LEN[role], YAW_FIX[role])];
      this.state[role] = 'ready';
      (this._listeners[role] || []).forEach(fn => {
        try { fn(this.templates[role]); } catch (e) { console.warn('[shipGLTF] listener', e); }
      });
    } catch (e) {
      console.warn('[shipGLTF] не вдалось завантажити', url, e && e.message);
      this.state[role] = 'error';
    }
  }

  // підписка: викликається одразу, якщо шаблони вже готові.
  // v28 ФІКС: push-семантика нагромаджувала постійні замикання — кожен
  // виклик setShipVisual (кожна покупка/заміна корабля) додавав ще один
  // слухач на все життя сторінки. Тепер — заміна останнього підписника.
  onTemplates(role, fn) {
    if (this.templates[role]) { fn(this.templates[role]); return; }
    this._listeners[role] = [fn];
  }

  // ---------- нормалізація одного корабля ----------
  _normalize(scene, targetLen, yawFixDeg = 0) {
    scene.updateMatrixWorld(true);
    _box.setFromObject(scene);
    _box.getSize(_size);

    // довга горизонтальна вісь → Z (ніс у -Z)
    if (_size.x > _size.z * 1.15) scene.rotation.y += Math.PI / 2;
    if (yawFixDeg) scene.rotation.y += THREE.MathUtils.degToRad(yawFixDeg);
    scene.updateMatrixWorld(true);

    _box.setFromObject(scene);
    _box.getSize(_size);
    const len = Math.max(_size.x, _size.z) || 1;
    const s = targetLen / len;

    const g = new THREE.Group();
    g.scale.setScalar(s);
    g.add(scene);
    _box.setFromObject(g);
    _box.getCenter(_c);
    scene.position.set(-_c.x * s, -_c.y * s, -_c.z * s);

    this._fixMaterials(scene);
    return g;
  }

  // метали без envMap чорніють — притлумлюємо й піднімаємо шорсткість
  _fixMaterials(root) {
    root.traverse(o => {
      if (o.isLight || o.isCamera) { o.parent && o.parent.remove(o); return; }
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.isMeshStandardMaterial) {
            m.metalness = Math.min(0.55, m.metalness * 0.7);
            m.roughness = Math.min(1, Math.max(0.45, m.roughness * 0.9 + 0.15));
          }
          if (m.map) m.map.anisotropy = 4;
        }
      }
    });
  }

  // ---------- спрайт для космодрому в місті ----------
  sprite(role) {
    const tpls = this.templates[role];
    if (!tpls || !tpls.length) return null;
    if (this._spriteCache[role]) return this._spriteCache[role];
    if (!this._spriteRenderer) {
      try {
        this._spriteRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        this._spriteRenderer.setSize(320, 320);
      } catch (e) { return null; }
    }
    const r = this._spriteRenderer;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xdfe8f2, 0x3a465e, 1.15));
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
    sun.position.set(4, 6, 5);
    sc.add(sun);
    const fill = new THREE.DirectionalLight(0x9fd0ff, 0.9);
    fill.position.set(-5, 2, -4);
    sc.add(fill);
    const model = tpls[0].clone(true);
    sc.add(model);
    _box.setFromObject(sc);
    _box.getCenter(_c);
    const size = Math.max(_box.max.x - _box.min.x, _box.max.y - _box.min.y, _box.max.z - _box.min.z) || 1;
    const cam = new THREE.PerspectiveCamera(34, 1, 0.01, 100);
    cam.position.set(_c.x + size * 1.05, _c.y + size * 0.72, _c.z + size * 1.2);
    cam.lookAt(_c);
    r.render(sc, cam);
    // v21: спрайт корабля — CPU-заякорений канвас (не деградує у «сіру коробку»)
    const canvas = mkCanvas(320, 320);
    canvas.g.imageSmoothingEnabled = true;
    canvas.g.drawImage(r.domElement, 0, 0);
    // v11: захист від «сміттєвого» першого кадру WebGL (мобайл/soft-GL):
    // у здоровому спрайті кути прозорі; якщо вся рамка непрозора — кадр
    // битий, НЕ кешуємо і цього кадру малюємо null (наступний кадр
    // згенерує спрайт заново) — інакше «коробка» висить над містом
    try {
      const d = canvas.g.getImageData(0, 0, 320, 320).data;
      const corners = [3, 1279, (319 * 320) * 4 + 3, (319 * 320 + 319) * 4 + 3];
      if (corners.every(c => d[c] > 250)) return null;
    } catch (e) { return null; }
    this._spriteCache[role] = canvas;
    return canvas;
  }
}

/**
 * v21 ВОТЧДОГ: проба кешованих спрайтів корабля. Деградований (суцільна
 * непрозора плашка) — викидається з кеша, наступний sprite() згенерує заново.
 * Повертає true, якщо зцілено.
 */
export function probeShipSprite() {
  const sc = shipGLTF._spriteCache;
  let healed = false;
  for (const role of Object.keys(sc)) {
    if (sourceHealth(sc[role]) === 'opaque') { delete sc[role]; healed = true; }
  }
  return healed;
}

export const shipGLTF = new ShipGLTF();
