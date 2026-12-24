// ============================================================
// LEGENDA SPACE — ФЛОТ v3 (COSMIC LEGEND)
// Процедурні кораблі ПЛАВНИХ ОБВОДІВ: токарні фюзеляжі (lathe),
// крила з фасками й гладкими нормалями, капсульні гондоли,
// скло-канопі з clearcoat. Жодних прямих «коробок» — усе
// заокруглене, чітке, з національними лівреями.
// CC0-стиль IBONARIUM GAMEWORK.
// ============================================================
import * as THREE from 'three';
import { mergeVertices } from '../vendor/utils/BufferGeometryUtils.js';

// ---------- ЛІВРЕЇ НАЦІЙ ----------
export const FLEET_PAINTS = {
  'Терранський Союз':     { hull: '#e9eef6', accent: '#d8453c', dark: '#3a465e', glass: '#9fe4ff', engine: '#5fe6ff' },
  'Орбітальний Синдикат': { hull: '#f2dfc0', accent: '#e08a2c', dark: '#4e4234', glass: '#ffd9a6', engine: '#ffbe5e' },
  'Драксійська Імперія':  { hull: '#5e3038', accent: '#ff5a3c', dark: '#33181e', glass: '#ffb09e', engine: '#ff7a4e' },
  'Пірати Пустоти':       { hull: '#5e5448', accent: '#e8a83c', dark: '#33291f', glass: '#ffc27c', engine: '#ff9a4e' },
  'Дослідницький Альянс': { hull: '#dfe8f2', accent: '#3e88c8', dark: '#3a4a5e', glass: '#bfe0ff', engine: '#7ce0ff' },
  'Давній Орден':         { hull: '#f2ecd8', accent: '#d8b04e', dark: '#5e5238', glass: '#ffe9ae', engine: '#ffd76e' },
  'Штаб Нексуса':         { hull: '#e8e4d0', accent: '#c8a83c', dark: '#4e4a34', glass: '#fff2c0', engine: '#ffe38e' },
  'Орден Вимірів':        { hull: '#ded4ec', accent: '#9a6ec8', dark: '#423a52', glass: '#e2c8ff', engine: '#c99aff' },
  'Старійшини':           { hull: '#e2f0dc', accent: '#5ec88a', dark: '#3a4a3e', glass: '#c8ffe0', engine: '#8ef2a8' },
  'НАСА':                 { hull: '#f2f4f8', accent: '#fc6d26', dark: '#3e4450', glass: '#bfe4ff', engine: '#7cd6ff' },
  'Пірати Глибини':       { hull: '#4a4a5c', accent: '#ff4e5e', dark: '#26262f', glass: '#ff9a9e', engine: '#ff5a6e' },
};

// ---------- ГЕОМЕТРІЯ-ХЕЛПЕРИ ----------

// плавний профіль радіусів по довжині: контрольні точки → cosine-згладжування
function radiusAt(t, ctrl) {
  // ctrl = [r_tail, r_rear, r_mid, r_front, r_nose]; t: 0 (хвіст) → 1 (ніс)
  const n = ctrl.length - 1;
  const x = t * n;
  const i = Math.min(n - 1, Math.floor(x));
  const f = x - i;
  const s = (1 - Math.cos(f * Math.PI)) / 2;
  return ctrl[i] * (1 - s) + ctrl[i + 1] * s;
}

// токарний фюзеляж: гладкий оберт по Z, ніс у -Z
function latheHull(len, ctrl, squash = 1, segments = 48, rings = 46) {
  const pts = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    pts.push(new THREE.Vector2(Math.max(0.001, radiusAt(t, ctrl)), t * len));
  }
  let geo = new THREE.LatheGeometry(pts, segments);
  geo.translate(0, -len * 0.55, 0);          // центр у середині
  geo.rotateX(-Math.PI / 2);                 // +Y (ніс) → -Z
  if (squash !== 1) geo.scale(1, squash, 1); // сплюснутий «аеродинамічний» корпус
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  geo.computeVertexNormals();
  return geo;
}

// радіус корпусу в точці z (для смуг/кільців)
function hullRadiusAt(design, zWorld) {
  const len = design.hull.len;
  const t = THREE.MathUtils.clamp((zWorld + len * 0.55) / len, 0, 1);
  return radiusAt(t, design.hull.ctrl) * (design.hull.squash ?? 1);
}

// дзеркальна копія геометрії по X з виправленою намоткою
function mirrorGeo(geo) {
  const g = geo.clone();
  g.scale(-1, 1, 1);
  if (g.index) {
    const idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const tmp = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = tmp;
    }
    g.index.needsUpdate = true;
  }
  g.computeVertexNormals();
  return g;
}

// крило з плавним контуром + фаска (bevel) → округле ребро
function wingGeo(kind, span, chord, thick) {
  const s = new THREE.Shape();
  if (kind === 'delta') {
    s.moveTo(0, chord * 0.42);
    s.quadraticCurveTo(span * 0.55, chord * 0.30, span, chord * 0.02);
    s.quadraticCurveTo(span * 0.72, chord * 0.62, span * 0.55, chord * 0.9);
    s.quadraticCurveTo(span * 0.24, chord * 1.02, 0, chord * 0.96);
  } else if (kind === 'elliptic') {
    s.moveTo(0, chord * 0.5);
    for (let i = 1; i <= 12; i++) {
      const u = i / 12;
      s.lineTo(span * u, chord * 0.5 + Math.sin(u * Math.PI) * chord * 0.34 * (1 - u * 0.55));
    }
    for (let i = 12; i >= 0; i--) {
      const u = i / 12;
      s.lineTo(span * u, chord * 0.5 - Math.sin(u * Math.PI) * chord * 0.34 * (1 - u * 0.55));
    }
  } else if (kind === 'stubby') {
    s.moveTo(0, chord * 0.38);
    s.quadraticCurveTo(span * 0.4, chord * 0.1, span, chord * 0.14);
    s.quadraticCurveTo(span * 1.02, chord * 0.5, span * 0.9, chord * 0.78);
    s.quadraticCurveTo(span * 0.4, chord * 0.9, 0, chord * 0.84);
  } else { // swept — стрілоподібне, м'який передній край
    s.moveTo(0, chord * 0.34);
    s.quadraticCurveTo(span * 0.52, chord * 0.06, span, chord * 0.0);
    s.quadraticCurveTo(span * 0.96, chord * 0.42, span * 0.82, chord * 0.66);
    s.quadraticCurveTo(span * 0.36, chord * 0.94, 0, chord * 0.9);
  }
  let geo = new THREE.ExtrudeGeometry(s, {
    depth: thick, bevelEnabled: true,
    bevelThickness: thick * 0.42, bevelSize: thick * 0.5, bevelSegments: 4, curveSegments: 22,
  });
  geo.translate(0, 0, -thick / 2 - thick * 0.42);   // центр по товщині
  geo.rotateX(Math.PI / 2);                          // контур (XZ) → горизонталь
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  geo.computeVertexNormals();
  return geo;
}

// вертикальний киль (плавний серп)
function finGeo(h, len, curve = 0.42) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(len * 0.12, h * 0.62, len * (0.4 + curve * 0.4), h);
  s.quadraticCurveTo(len * 0.62, h * 0.9, len * 0.88, h * 0.34);
  s.quadraticCurveTo(len * 0.94, h * 0.12, len, 0);
  s.lineTo(0, 0);
  let geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.14, bevelEnabled: true,
    bevelThickness: 0.06, bevelSize: 0.07, bevelSegments: 3, curveSegments: 18,
  });
  geo.translate(0, 0, -0.07);
  geo.rotateY(Math.PI / 2);       // довга вісь уздовж Z
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  geo.computeVertexNormals();
  return geo;
}

function capsuleZ(r, len, seg = 20) {
  const geo = new THREE.CapsuleGeometry(r, len, 8, seg);
  geo.rotateX(Math.PI / 2);
  return geo;
}

// ---------- ПАРАМЕТРИ ДИЗАЙНІВ ----------
// hull.ctrl — радіуси [хвіст, корма, середина, перед, ніс]
const D = (o) => o;

export const FLEET_DESIGNS = {
  // ---- стартовий рейнджерський (нове тіло — плавне й струнке) ----
  legend01: D({
    paint: 'Терранський Союз', scaleMul: 0.62,
    hull: { len: 8.6, ctrl: [0.34, 0.62, 0.8, 0.66, 0.05], squash: 0.9, canopy: { z: -1.7, r: 0.62, w: 0.92, kind: 'bubble' }, stripe: { z: -3.1, r: 0.1 } },
    wings: { kind: 'elliptic', span: 3.6, chord: 2.2, thick: 0.15, y: -0.16, z: 1.7, dihedral: -0.1, tips: 'engine' },
    fins: { h: 1.15, len: 1.9, z: 2.6, twin: false },
    engines: [{ x: 0, y: -0.05, z: 4.1, r: 0.5, len: 1.5, ring: true }, { x: 0, y: -0.05, z: 4.1, r: 0.5, len: 1.5, ring: false }],
    pods: [{ x: 1.62, y: -0.3, z: 2.9, r: 0.3, len: 1.5 }],
  }),

  // ---- ТЕРРАНСЬКИЙ СОЮЗ ----
  Bob: D({
    paint: 'Терранський Союз', scaleMul: 0.58,
    hull: { len: 6.8, ctrl: [0.42, 0.6, 0.72, 0.5, 0.22], squash: 1, canopy: { z: -1.2, r: 0.5, w: 1, kind: 'striped' } },
    wings: { kind: 'stubby', span: 2.8, chord: 1.8, thick: 0.18, y: -0.1, z: 1.2, dihedral: 0.06, tips: 'light' },
    fins: { h: 0.9, len: 1.5, z: 2.1, twin: false },
    engines: [{ x: 0.85, y: 0, z: 3.1, r: 0.36, len: 1.0 }, { x: 0, y: 0, z: 3.1, r: 0.36, len: 1.0 }],
  }),
  Spitfire: D({
    paint: 'Терранський Союз', scaleMul: 0.6,
    hull: { len: 8.0, ctrl: [0.3, 0.5, 0.62, 0.44, 0.04], squash: 0.82, canopy: { z: -1.5, r: 0.48, w: 0.9, kind: 'bubble' } },
    wings: { kind: 'swept', span: 3.8, chord: 1.9, thick: 0.13, y: -0.14, z: 1.5, dihedral: -0.18, tips: 'light' },
    fins: { h: 1.0, len: 1.7, z: 2.3, twin: true },
    engines: [{ x: 0.7, y: -0.1, z: 3.7, r: 0.32, len: 1.2 }],
  }),
  Aurora: D({
    paint: 'Терранський Союз', scaleMul: 0.56,
    hull: { len: 7.4, ctrl: [0.36, 0.52, 0.58, 0.4, 0.03], squash: 0.86, canopy: { z: -1.9, r: 0.44, w: 0.86, kind: 'bubble' } },
    wings: { kind: 'elliptic', span: 3.4, chord: 1.7, thick: 0.12, y: -0.08, z: 1.9, dihedral: 0.12, tips: null },
    fins: { h: 0.8, len: 1.5, z: 2.4, twin: false },
    engines: [{ x: 0, y: 0, z: 3.4, r: 0.42, len: 1.3, ring: true }],
    pods: [{ x: 1.35, y: 0.34, z: 1.6, r: 0.24, len: 1.9 }],
  }),
  Trident: D({
    paint: 'Терранський Союз', scaleMul: 0.66,
    hull: { len: 9.4, ctrl: [0.4, 0.66, 0.78, 0.6, 0.1], squash: 0.94, canopy: { z: -2.0, r: 0.52, w: 0.94, kind: 'striped' } },
    wings: { kind: 'swept', span: 4.4, chord: 2.2, thick: 0.16, y: -0.2, z: 2.0, dihedral: -0.12, tips: 'pod' },
    fins: { h: 1.3, len: 2.0, z: 2.9, twin: false },
    engines: [{ x: 1.1, y: -0.1, z: 4.3, r: 0.4, len: 1.4 }, { x: 0, y: 0.28, z: 4.3, r: 0.4, len: 1.4 }],
  }),

  // ---- ОРБІТАЛЬНИЙ СИНДИКАТ ----
  Challenger: D({
    paint: 'Орбітальний Синдикат', scaleMul: 0.62,
    hull: { len: 9.2, ctrl: [0.5, 0.72, 0.8, 0.6, 0.14], squash: 1, canopy: { z: -1.6, r: 0.5, w: 1.05, kind: 'striped' } },
    wings: { kind: 'stubby', span: 3.0, chord: 2.0, thick: 0.2, y: -0.28, z: 1.6, dihedral: 0.1, tips: 'pod' },
    fins: { h: 1.0, len: 1.8, z: 2.8, twin: true },
    engines: [{ x: 0.9, y: 0, z: 4.0, r: 0.44, len: 1.6 }, { x: 0, y: 0, z: 4.0, r: 0.44, len: 1.6 }],
  }),
  Dispatcher: D({
    paint: 'Орбітальний Синдикат', scaleMul: 0.68,
    hull: { len: 10.2, ctrl: [0.58, 0.84, 0.9, 0.7, 0.2], squash: 1.06, canopy: { z: -2.4, r: 0.56, w: 1.1, kind: 'cockpit' } },
    wings: { kind: 'stubby', span: 3.4, chord: 2.4, thick: 0.24, y: -0.34, z: 2.2, dihedral: 0.04, tips: 'pod' },
    fins: { h: 1.5, len: 2.1, z: 3.3, twin: false },
    engines: [{ x: 1.2, y: 0, z: 4.6, r: 0.5, len: 1.8 }, { x: 0, y: 0, z: 4.6, r: 0.5, len: 1.8 }],
    pods: [{ x: 0, y: 1.0, z: 0.6, r: 0.5, len: 3.4 }],
  }),
  Bulwark: D({
    paint: 'Орбітальний Синдикат', scaleMul: 0.74,
    hull: { len: 11.0, ctrl: [0.66, 0.9, 0.98, 0.8, 0.3], squash: 1.12, canopy: { z: -2.8, r: 0.6, w: 1.15, kind: 'cockpit' } },
    wings: { kind: 'stubby', span: 3.8, chord: 2.6, thick: 0.28, y: -0.4, z: 2.6, dihedral: 0.02, tips: 'engine' },
    fins: { h: 1.7, len: 2.3, z: 3.6, twin: true },
    engines: [{ x: 1.4, y: 0, z: 5.0, r: 0.54, len: 2.0 }, { x: 0, y: 0, z: 5.0, r: 0.54, len: 2.0 }],
    pods: [{ x: 0, y: 1.15, z: 0.4, r: 0.55, len: 4.2 }],
  }),
  Meridian: D({
    paint: 'Орбітальний Синдикат', scaleMul: 0.6,
    hull: { len: 8.8, ctrl: [0.44, 0.62, 0.76, 0.52, 0.08], squash: 0.96, canopy: { z: -1.8, r: 0.48, w: 1, kind: 'striped' } },
    wings: { kind: 'swept', span: 4.0, chord: 2.0, thick: 0.16, y: -0.24, z: 1.8, dihedral: 0.14, tips: 'light' },
    fins: { h: 1.1, len: 1.9, z: 2.7, twin: false },
    engines: [{ x: 0.95, y: -0.06, z: 3.9, r: 0.4, len: 1.5 }, { x: 0, y: 0.3, z: 3.9, r: 0.36, len: 1.3 }],
  }),

  // ---- ДРАКСІЙСЬКА ІМПЕРІЯ ----
  Executioner: D({
    paint: 'Драксійська Імперія', scaleMul: 0.72,
    hull: { len: 10.6, ctrl: [0.52, 0.8, 0.92, 0.72, 0.16], squash: 1.1, canopy: { z: -2.2, r: 0.5, w: 1.1, kind: 'cockpit' } },
    wings: { kind: 'swept', span: 4.6, chord: 2.4, thick: 0.2, y: -0.3, z: 2.2, dihedral: -0.22, tips: 'gun' },
    fins: { h: 1.8, len: 2.4, z: 3.2, twin: false },
    engines: [{ x: 1.2, y: 0, z: 4.7, r: 0.48, len: 1.8 }, { x: 0, y: 0, z: 4.7, r: 0.48, len: 1.8 }],
    pods: [{ x: 0, y: 0.95, z: 1.2, r: 0.42, len: 3.0 }],
  }),
  Imperial: D({
    paint: 'Драксійська Імперія', scaleMul: 0.68,
    hull: { len: 9.8, ctrl: [0.6, 0.86, 0.88, 0.66, 0.26], squash: 1.18, canopy: { z: -2.0, r: 0.52, w: 1.1, kind: 'cockpit' } },
    wings: { kind: 'stubby', span: 3.6, chord: 2.4, thick: 0.24, y: -0.44, z: 2.0, dihedral: 0.08, tips: 'pod' },
    fins: { h: 1.6, len: 2.2, z: 3.0, twin: true },
    engines: [{ x: 1.3, y: 0, z: 4.4, r: 0.5, len: 1.7 }, { x: 0, y: 0, z: 4.4, r: 0.5, len: 1.7 }],
  }),
  Tyrant: D({
    paint: 'Драксійська Імперія', scaleMul: 0.82,
    hull: { len: 12.4, ctrl: [0.7, 0.98, 1.08, 0.86, 0.34], squash: 1.14, canopy: { z: -3.0, r: 0.58, w: 1.2, kind: 'cockpit' } },
    wings: { kind: 'delta', span: 5.0, chord: 2.8, thick: 0.26, y: -0.42, z: 2.6, dihedral: -0.24, tips: 'gun' },
    fins: { h: 2.0, len: 2.6, z: 3.8, twin: true },
    engines: [{ x: 1.5, y: 0, z: 5.6, r: 0.56, len: 2.2 }, { x: 0, y: 0.5, z: 5.6, r: 0.44, len: 1.8 }],
    pods: [{ x: 0, y: 1.2, z: 0.8, r: 0.5, len: 4.6 }],
  }),
  Ember: D({
    paint: 'Драксійська Імперія', scaleMul: 0.58,
    hull: { len: 7.8, ctrl: [0.34, 0.54, 0.66, 0.5, 0.06], squash: 0.84, canopy: { z: -1.6, r: 0.44, w: 0.9, kind: 'bubble' } },
    wings: { kind: 'delta', span: 3.9, chord: 2.0, thick: 0.14, y: -0.18, z: 1.4, dihedral: -0.2, tips: 'light' },
    fins: { h: 1.0, len: 1.7, z: 2.2, twin: false },
    engines: [{ x: 0.75, y: -0.08, z: 3.6, r: 0.36, len: 1.3 }, { x: 0, y: 0.26, z: 3.6, r: 0.3, len: 1.1 }],
  }),

  // ---- ПІРАТИ ПУСТОТИ ----
  Insurgent: D({
    paint: 'Пірати Пустоти', scaleMul: 0.62,
    hull: { len: 8.8, ctrl: [0.46, 0.68, 0.74, 0.54, 0.18], squash: 1.0, canopy: { z: -1.7, r: 0.48, w: 1, kind: 'striped' } },
    wings: { kind: 'swept', span: 4.1, chord: 2.1, thick: 0.18, y: -0.26, z: 1.7, dihedral: -0.16, tips: 'gun' },
    fins: { h: 1.3, len: 2.0, z: 2.6, twin: true },
    engines: [{ x: 1.0, y: 0, z: 3.9, r: 0.42, len: 1.5 }, { x: 0, y: 0, z: 3.9, r: 0.42, len: 1.5 }],
  }),
  Striker: D({
    paint: 'Пірати Пустоти', scaleMul: 0.56,
    hull: { len: 7.6, ctrl: [0.3, 0.48, 0.6, 0.42, 0.05], squash: 0.8, canopy: { z: -1.5, r: 0.42, w: 0.88, kind: 'bubble' } },
    wings: { kind: 'delta', span: 3.6, chord: 1.8, thick: 0.13, y: -0.16, z: 1.4, dihedral: -0.26, tips: 'gun' },
    fins: { h: 0.95, len: 1.6, z: 2.1, twin: false },
    engines: [{ x: 0.7, y: -0.08, z: 3.4, r: 0.34, len: 1.4 }, { x: 0, y: 0.24, z: 3.4, r: 0.28, len: 1.2 }],
  }),
  Cutlass: D({
    paint: 'Пірати Пустоти', scaleMul: 0.64,
    hull: { len: 9.0, ctrl: [0.44, 0.66, 0.78, 0.56, 0.12], squash: 0.92, canopy: { z: -1.9, r: 0.46, w: 0.98, kind: 'bubble' } },
    wings: { kind: 'swept', span: 4.2, chord: 2.1, thick: 0.16, y: -0.24, z: 1.8, dihedral: -0.2, tips: 'pod' },
    fins: { h: 1.35, len: 2.0, z: 2.7, twin: false },
    engines: [{ x: 1.05, y: 0, z: 4.0, r: 0.42, len: 1.6 }, { x: 0, y: 0.3, z: 4.0, r: 0.34, len: 1.3 }],
    pods: [{ x: 0, y: 0.85, z: 1.4, r: 0.36, len: 2.6 }],
  }),
  Vulture: D({
    paint: 'Пірати Глибини', scaleMul: 0.6,
    hull: { len: 8.4, ctrl: [0.4, 0.6, 0.7, 0.5, 0.1], squash: 1.04, canopy: { z: -1.6, r: 0.46, w: 1.02, kind: 'striped' } },
    wings: { kind: 'stubby', span: 3.3, chord: 2.1, thick: 0.2, y: -0.3, z: 1.6, dihedral: 0.12, tips: 'gun' },
    fins: { h: 1.2, len: 1.9, z: 2.5, twin: true },
    engines: [{ x: 0.9, y: 0, z: 3.7, r: 0.4, len: 1.4 }, { x: 0, y: 0, z: 3.7, r: 0.4, len: 1.4 }],
  }),

  // ---- ДОСЛІДНИЦЬКИЙ АЛЬЯНС ----
  Omen: D({
    paint: 'Дослідницький Альянс', scaleMul: 0.64,
    hull: { len: 9.4, ctrl: [0.5, 0.7, 0.78, 0.58, 0.1], squash: 1.0, canopy: { z: -1.9, r: 0.5, w: 1.02, kind: 'bubble' } },
    wings: { kind: 'elliptic', span: 4.0, chord: 2.0, thick: 0.15, y: -0.22, z: 1.9, dihedral: 0.16, tips: 'light' },
    fins: { h: 1.1, len: 1.9, z: 2.8, twin: false },
    engines: [{ x: 0.95, y: 0, z: 4.2, r: 0.42, len: 1.5 }, { x: 0, y: 0, z: 4.2, r: 0.42, len: 1.5 }],
    pods: [{ x: 0, y: 0.92, z: 0.8, r: 0.4, len: 3.2 }, { x: 0, y: -0.8, z: 1.6, r: 0.3, len: 2.2 }],
  }),
  Pancake: D({
    paint: 'Дослідницький Альянс', scaleMul: 0.62,
    hull: { len: 7.2, ctrl: [0.5, 0.72, 0.8, 0.7, 0.3], squash: 0.6, canopy: { z: -1.1, r: 0.5, w: 1.15, kind: 'striped' } },
    wings: { kind: 'elliptic', span: 4.4, chord: 2.4, thick: 0.14, y: -0.2, z: 1.2, dihedral: 0.0, tips: 'engine' },
    fins: null,
    engines: [{ x: 1.8, y: -0.2, z: 3.0, r: 0.36, len: 1.2 }, { x: 0, y: -0.2, z: 3.0, r: 0.36, len: 1.2 }],
  }),
  Vector: D({
    paint: 'Дослідницький Альянс', scaleMul: 0.6,
    hull: { len: 8.6, ctrl: [0.44, 0.64, 0.7, 0.5, 0.08], squash: 0.94, canopy: { z: -1.8, r: 0.46, w: 0.96, kind: 'bubble' } },
    wings: { kind: 'swept', span: 3.9, chord: 1.9, thick: 0.15, y: -0.2, z: 1.7, dihedral: 0.2, tips: 'pod' },
    fins: { h: 1.05, len: 1.8, z: 2.5, twin: false },
    engines: [{ x: 0.85, y: 0, z: 3.8, r: 0.4, len: 1.4 }, { x: 0, y: 0.3, z: 3.8, r: 0.32, len: 1.2 }],
    pods: [{ x: 0, y: -0.75, z: 0.4, r: 0.42, len: 2.8 }],
  }),

  // ---- ДАВНІЙ ОРДЕН ----
  Zenith: D({
    paint: 'Давній Орден', scaleMul: 0.7,
    hull: { len: 10.0, ctrl: [0.48, 0.74, 0.86, 0.64, 0.12], squash: 1.04, canopy: { z: -2.1, r: 0.52, w: 1.06, kind: 'bubble' }, stripe: { z: -0.6, r: 0.09 } },
    wings: { kind: 'elliptic', span: 4.4, chord: 2.3, thick: 0.16, y: -0.26, z: 2.1, dihedral: 0.18, tips: 'light' },
    fins: { h: 1.5, len: 2.2, z: 3.0, twin: false },
    engines: [{ x: 1.05, y: 0, z: 4.5, r: 0.46, len: 1.6 }, { x: 0, y: 0, z: 4.5, r: 0.46, len: 1.6 }],
    pods: [{ x: 0, y: 1.0, z: 1.0, r: 0.4, len: 3.0 }],
  }),
  Solstice: D({
    paint: 'Давній Орден', scaleMul: 0.66,
    hull: { len: 9.6, ctrl: [0.5, 0.72, 0.82, 0.6, 0.16], squash: 1.1, canopy: { z: -2.2, r: 0.5, w: 1.05, kind: 'striped' } },
    wings: { kind: 'swept', span: 4.2, chord: 2.2, thick: 0.17, y: -0.28, z: 2.0, dihedral: 0.22, tips: 'light' },
    fins: { h: 1.4, len: 2.1, z: 2.9, twin: false },
    engines: [{ x: 0, y: -0.05, z: 4.3, r: 0.5, len: 1.7, ring: true }],
    pods: [{ x: 1.15, y: 0.45, z: 1.2, r: 0.32, len: 2.4 }, { x: 0, y: 0.95, z: 0.6, r: 0.36, len: 2.8 }],
  }),

  // ---- ШТАБ НЕКСУСА ----
  Herald: D({
    paint: 'Штаб Нексуса', scaleMul: 0.64,
    hull: { len: 9.2, ctrl: [0.46, 0.7, 0.8, 0.58, 0.14], squash: 1.06, canopy: { z: -2.0, r: 0.5, w: 1.04, kind: 'cockpit' } },
    wings: { kind: 'elliptic', span: 3.9, chord: 2.1, thick: 0.16, y: -0.24, z: 1.8, dihedral: -0.12, tips: 'engine' },
    fins: { h: 1.3, len: 2.0, z: 2.8, twin: true },
    engines: [{ x: 0.95, y: 0, z: 4.1, r: 0.44, len: 1.5 }, { x: 0, y: 0, z: 4.1, r: 0.44, len: 1.5 }],
    pods: [{ x: 0, y: 0.9, z: 0.4, r: 0.44, len: 3.4 }],
  }),

  // ---- ОРДЕН ВИМІРІВ / СТАРІЙШИНИ (місія Фрактури) ----
  RiftRunner: D({
    paint: 'Орден Вимірів', scaleMul: 0.6,
    hull: { len: 8.6, ctrl: [0.42, 0.62, 0.74, 0.52, 0.1], squash: 0.9, canopy: { z: -1.8, r: 0.46, w: 0.94, kind: 'bubble' } },
    wings: { kind: 'swept', span: 3.8, chord: 2.0, thick: 0.15, y: -0.2, z: 1.7, dihedral: -0.14, tips: 'light' },
    fins: { h: 1.15, len: 1.9, z: 2.5, twin: false },
    engines: [{ x: 0.9, y: 0, z: 3.8, r: 0.4, len: 1.5, ring: true }, { x: 0, y: 0.32, z: 3.8, r: 0.32, len: 1.2 }],
  }),

  // ---- НАСА ----
  Artemis9: D({
    paint: 'НАСА', scaleMul: 0.64,
    hull: { len: 9.0, ctrl: [0.48, 0.7, 0.78, 0.6, 0.2], squash: 1.02, canopy: { z: -1.8, r: 0.5, w: 1.05, kind: 'striped' }, stripe: { z: -0.8, r: 0.1 } },
    wings: { kind: 'stubby', span: 3.4, chord: 2.2, thick: 0.2, y: -0.28, z: 1.7, dihedral: 0.1, tips: 'pod' },
    fins: { h: 1.2, len: 2.0, z: 2.7, twin: false },
    engines: [{ x: 1.0, y: 0, z: 4.0, r: 0.44, len: 1.5 }, { x: 0, y: 0, z: 4.0, r: 0.44, len: 1.5 }],
  }),
  Orion3: D({
    paint: 'НАСА', scaleMul: 0.6,
    hull: { len: 8.2, ctrl: [0.44, 0.62, 0.7, 0.5, 0.12], squash: 0.96, canopy: { z: -1.6, r: 0.46, w: 1, kind: 'bubble' } },
    wings: { kind: 'elliptic', span: 3.6, chord: 2.0, thick: 0.15, y: -0.22, z: 1.5, dihedral: 0.14, tips: 'light' },
    fins: { h: 1.05, len: 1.8, z: 2.4, twin: false },
    engines: [{ x: 0.85, y: 0, z: 3.6, r: 0.4, len: 1.4 }, { x: 0, y: 0, z: 3.6, r: 0.4, len: 1.4 }],
    pods: [{ x: 0, y: 0.85, z: 1.2, r: 0.34, len: 2.4 }],
  }),
};

// Мапа id корабля SHIPS → дизайн флоту (стара назва моделі → новий дизайн)
export const SHIP_MODEL_TO_DESIGN = {
  legend01: 'legend01', Bob: 'Bob', Spitfire: 'Spitfire', Challenger: 'Challenger',
  Dispatcher: 'Dispatcher', Executioner: 'Executioner', Imperial: 'Imperial',
  Insurgent: 'Insurgent', Striker: 'Striker', Omen: 'Omen', Pancake: 'Pancake',
  Zenith: 'Zenith', Artemis: 'Artemis9',
};

// ---------- МАТЕРІАЛИ ----------
function makeMats(paintKey, tint) {
  const P = FLEET_PAINTS[paintKey] || FLEET_PAINTS['Терранський Союз'];
  const tintC = tint ? new THREE.Color(tint) : null;
  const adj = (hex, lerpK = 0.45) => {
    if (!tintC) return hex;
    const c = new THREE.Color(hex).lerp(tintC, lerpK);
    return '#' + c.getHexString();
  };
  return {
    hull: new THREE.MeshStandardMaterial({ color: adj(P.hull), roughness: 0.34, metalness: 0.5, emissive: new THREE.Color('#0a1020'), emissiveIntensity: 0.35 }),
    accent: new THREE.MeshStandardMaterial({ color: adj(P.accent), roughness: 0.4, metalness: 0.35, emissive: new THREE.Color(adj(P.accent)).multiplyScalar(0.18), emissiveIntensity: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: adj(P.dark), roughness: 0.5, metalness: 0.6, emissive: new THREE.Color('#060a12'), emissiveIntensity: 0.4 }),
    glass: new THREE.MeshPhysicalMaterial({ color: adj(P.glass), roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06, emissive: new THREE.Color(adj(P.glass)).multiplyScalar(0.35), emissiveIntensity: 0.7, transparent: true, opacity: 0.92 }),
    engine: new THREE.MeshStandardMaterial({ color: adj(P.engine), emissive: new THREE.Color(adj(P.engine)), emissiveIntensity: 2.6, roughness: 0.3 }),
  };
}

// ---------- СБІРКА КОРАБЛЯ ----------
let GEO_CACHE = null;
function geoCache() {
  if (!GEO_CACHE) {
    // v28: усі геометрії кеша — SHARED між кораблями; disposeGroup() їх не чіпає
    GEO_CACHE = {
      sphereHi: new THREE.SphereGeometry(1, 24, 18),
      torusThin: new THREE.TorusGeometry(1, 0.05, 8, 40),
      ringNozzle: new THREE.TorusGeometry(1, 0.16, 10, 28),
      disc: new THREE.CircleGeometry(1, 24),
      antenna: new THREE.CylinderGeometry(0.022, 0.045, 1, 6),
      tipPod: capsuleZ(0.3, 0.9),
      tipGun: capsuleZ(0.12, 1.3),
      tipLight: new THREE.SphereGeometry(0.16, 12, 10),
    };
    for (const k of Object.keys(GEO_CACHE)) GEO_CACHE[k].__sharedGeo = true;
  }
  return GEO_CACHE;
}

export function buildFleetShip(designId, opts = {}) {
  const design = FLEET_DESIGNS[designId] || FLEET_DESIGNS.legend01;
  const mats = makeMats(design.paint, opts.tint);
  const C = geoCache();
  const g = new THREE.Group();

  // ---- фюзеляж ----
  const hull = new THREE.Mesh(latheHull(design.hull.len, design.hull.ctrl, design.hull.squash ?? 1), mats.hull);
  g.add(hull);

  // ---- носовий обтік (гладка сфера, врощена в ніс) ----
  const noseCap = new THREE.Mesh(C.sphereHi, mats.hull);
  noseCap.scale.set(design.hull.ctrl[3] * 1.02, design.hull.ctrl[3] * 0.92 * (design.hull.squash ?? 1), design.hull.ctrl[3] * 1.15);
  noseCap.position.z = -design.hull.len * 0.44;
  g.add(noseCap);

  // ---- канопі ----
  const cp = design.hull.canopy;
  if (cp) {
    const canopy = new THREE.Mesh(C.sphereHi, mats.glass);
    canopy.scale.set(cp.r * cp.w, cp.r * 0.62, cp.r * 1.75);
    canopy.position.set(0, hullRadiusAt(design, cp.z) * 0.72, cp.z);
    g.add(canopy);
    // обід канопі — тонкий шпангоут
    const rim = new THREE.Mesh(C.torusThin, mats.dark);
    rim.scale.setScalar(cp.r * 1.02);
    rim.position.copy(canopy.position);
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
  }

  // ---- декоративна смуга по корпусу ----
  if (design.hull.stripe) {
    const st = design.hull.stripe;
    const r = hullRadiusAt(design, st.z) * (design.hull.squash ? Math.max(1, design.hull.squash * 0.92) : 1) + 0.02;
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, st.r, 10, 44), mats.accent);
    band.rotation.x = Math.PI / 2;
    band.position.z = st.z;
    band.scale.y = design.hull.squash ?? 1;
    g.add(band);
  }

  // ---- крила ----
  const w = design.wings;
  if (w && w.kind !== 'none') {
    const wg = wingGeo(w.kind, w.span, w.chord, w.thick);
    for (const side of [1, -1]) {
      const wing = new THREE.Mesh(side > 0 ? wg : mirrorGeo(wg), mats.hull);
      wing.position.set(side * design.hull.ctrl[2] * 0.42, w.y, w.z);
      wing.rotation.z = w.dihedral ?? 0;
      wing.rotation.y = -side * (w.kind === 'swept' ? 0.16 : 0.1);
      g.add(wing);
      // законцівки — точна позиція КІНЧИКА крила (через матрицю меша)
      wing.updateMatrixWorld(true);
      const tipW = wing.localToWorld(new THREE.Vector3(side * w.span * 0.94, 0, w.chord * 0.45));
      const tipX = tipW.x, tipY = tipW.y, tipZ = tipW.z;
      if (w.tips === 'engine') {
        const pod = new THREE.Mesh(capsuleZ(0.22, 0.8), mats.dark);
        pod.position.set(tipX, tipY, tipZ + 0.3);
        g.add(pod);
        const nozzle = new THREE.Mesh(C.disc, mats.engine);
        nozzle.scale.setScalar(0.16);
        nozzle.position.set(tipX, tipY, tipZ + 0.78);
        g.add(nozzle);
      } else if (w.tips === 'pod') {
        const pod = new THREE.Mesh(C.tipPod, mats.dark);
        pod.scale.setScalar(0.8);
        pod.position.set(tipX, tipY, tipZ + 0.2);
        g.add(pod);
      } else if (w.tips === 'gun') {
        const gun = new THREE.Mesh(C.tipGun, mats.dark);
        gun.position.set(tipX, tipY, tipZ + 0.4);
        g.add(gun);
      } else if (w.tips === 'light') {
        const lamp = new THREE.Mesh(C.tipLight, mats.engine);
        lamp.position.set(tipX, tipY, tipZ + 0.12);
        g.add(lamp);
      }
    }
  }

  // ---- кілі ----
  if (design.fins) {
    const f = design.fins;
    const fg = finGeo(f.h, f.len);
    const mk = (xoff) => {
      const fin = new THREE.Mesh(fg, mats.hull);
      fin.position.set(xoff, hullRadiusAt(design, f.z) * 0.55, f.z - f.len * 0.4);
      fin.rotation.x = -0.06;
      return fin;
    };
    g.add(mk(0));
    if (f.twin) {
      const a = mk(0.36), b = mk(-0.36);
      a.rotation.z = 0.3; b.rotation.z = -0.3;
      g.add(a, b);
    }
  }

  // ---- двигуни (капсули з соплами-кільцями) ----
  for (const e of design.engines) {
    for (const x of (e.x === 0 ? [0] : [e.x, -e.x])) {
      const nac = new THREE.Mesh(capsuleZ(e.r, e.len), mats.dark);
      nac.position.set(x, e.y ?? 0, e.z);
      g.add(nac);
      const ringM = new THREE.Mesh(C.ringNozzle, mats.hull);
      ringM.scale.setScalar(e.r * 1.06);
      ringM.position.set(x, e.y ?? 0, e.z + e.len / 2 + e.r * 0.28);
      g.add(ringM);
      const disc = new THREE.Mesh(C.disc, mats.engine);
      disc.scale.setScalar(e.r * 0.82);
      disc.position.set(x, e.y ?? 0, e.z + e.len / 2 + e.r * 0.3);
      g.add(disc);
    }
  }

  // ---- гондоли/паливні баки ----
  if (design.pods) {
    for (const p of design.pods) {
      for (const x of (p.x === 0 ? [0] : [p.x, -p.x])) {
        const pod = new THREE.Mesh(capsuleZ(p.r, p.len), mats.accent);
        pod.position.set(x, p.y, p.z);
        g.add(pod);
      }
    }
  }

  // ---- антена ----
  if (design.hull.antenna) {
    const ant = new THREE.Mesh(C.antenna, mats.dark);
    ant.scale.y = 1.5;
    ant.position.set(0, hullRadiusAt(design, 1.8) * 0.7 + 0.7, 1.8);
    g.add(ant);
  }

  // нормалізація розміру: усі дизайни ≈ довжина 8.6 * scaleMul
  g.scale.setScalar(design.scaleMul ?? 0.62);
  return g;
}

// малий цивільний корабель для трафіку
export function buildMiniFleetShip(designId, tint, scale = 0.32) {
  const s = buildFleetShip(designId, { tint });
  s.scale.setScalar(scale);
  return s;
}

// v28: повне звільнення GPU-ресурсів процедурної моделі (геометрія +
// матеріали). three.js НЕ звільняє буфери при просто remove() зі сцени:
// без dispose кожен замінений корабель, піат і трафік-свап тікав у
// відеопам'ять до перезавантаження сторінки. НЕ застосовувати до GLB-клонів
// (вони шарять геометрію з шаблоном).
export function disposeGroup(root) {
  if (!root) return;
  root.traverse((o) => {
    // __sharedGeo: геометрія з модульного кеша (sphereHi/antenna/…) — живить
    // усі кораблі одночас, диспозити її можна тільки разом з грою
    if (o.geometry && !o.geometry.__sharedGeo) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) m.dispose();
  });
}
