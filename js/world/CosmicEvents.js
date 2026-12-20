import * as THREE from 'three';
import { WORLD_SCALE } from '../data.js';

// COSMIC EVENTS — живі події космосу (v5):
//   * КОМЕТИ (варіант 06): три мандрівники на широких еліптичних орбітах
//     навколо центрів галактик, із довгим іонним хвостом-шлейфом;
//   * МЕТЕОРНІ ПОТОКИ (варіант 07): періодичні зорепади поруч із курсом
//     корабля — гарячі іскри проносяться крізь кадр і згорають.
// Усе — легкі Points/спрайти в стилі решти світу (additive, soft dots).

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

const TAIL = 90;   // довжина хвоста комети (слотів)

class Comet {
  constructor(parent, center, tint, glow, phase) {
    this.center = center.clone();
    this.phase = phase;
    this.speed = 0.045 + Math.random() * 0.03;        // рад/с — повільний кинематограф
    this.orbitR = (1500 + Math.random() * 900) * WORLD_SCALE * 0.62;
    this.tilt = (Math.random() - 0.5) * 0.9;
    this.color = new THREE.Color(tint).lerp(new THREE.Color('#cfeaff'), 0.55);

    // ядро: яскравий спрайт + маленька крижана куля
    this.head = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: 0xeaf6ff, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    this.head.scale.setScalar(42);
    parent.add(this.head);

    this.rock = new THREE.Mesh(
      new THREE.SphereGeometry(7, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x9fb2c8, roughness: 0.9, metalness: 0.05, emissive: 0x2a3846, emissiveIntensity: 0.5 })
    );
    parent.add(this.rock);

    // хвіст: кільцевий буфер позицій — голова зсуває решту
    this.pos = new Float32Array(TAIL * 3);
    for (let i = 0; i < TAIL; i++) this.pos.set(center.toArray(), i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.tailMat = new THREE.PointsMaterial({
      size: 17, map: softDot(), color: this.color, transparent: true,
      opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending,
      sizeAttenuation: true, fog: false,
    });
    this.tail = new THREE.Points(g, this.tailMat);
    this.tail.frustumCulled = false;
    parent.add(this.tail);

    this.shiftCd = 0;
    this.position = new THREE.Vector3();
    this.update(0, 0);   // поставити на орбіту одразу
  }

  update(t, dt) {
    const a = this.phase + t * this.speed;
    const rr = this.orbitR * (1 + 0.16 * Math.sin(a * 1.7 + this.phase * 3.0));
    this.position.set(
      this.center.x + Math.cos(a) * rr,
      this.center.y + Math.sin(a * 0.6 + this.phase) * 240 + Math.sin(this.phase) * 180,
      this.center.z + Math.sin(a) * rr * (1 + 0.05 * this.tilt)
    );
    this.head.position.copy(this.position);
    this.rock.position.copy(this.position);
    this.rock.rotation.y += dt * 0.8;
    this.rock.rotation.x += dt * 0.45;
    // хвіст тягнеться за ядром (кадри рідкі — зсуваємо за часом, не за кадром)
    this.shiftCd -= dt;
    if (this.shiftCd <= 0) {
      this.shiftCd = 0.05;
      this.pos.copyWithin(3, 0, (TAIL - 1) * 3);
      this.pos[0] = this.position.x;
      this.pos[1] = this.position.y;
      this.pos[2] = this.position.z;
      this.tail.geometry.attributes.position.needsUpdate = true;
    }
    // хвіст дихає
    this.tailMat.opacity = 0.34 + 0.12 * Math.sin(t * 1.7 + this.phase * 5.0);
  }
}

const METEOR_MAX = 40;

class MeteorShower {
  constructor(parent, glow) {
    // два слоти на метеор: яскрава голова + тьмяний хвіст позаду
    this.max = METEOR_MAX;
    this.pos = new Float32Array(this.max * 2 * 3);
    this.col = new Float32Array(this.max * 2 * 3);
    this.list = [];
    this.timer = 8 + Math.random() * 10;
    this.activeUntil = 0;
    this.spawnCd = 0;
    this.tmp = new THREE.Vector3();
    this.tmp2 = new THREE.Vector3();

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.PointsMaterial({
      size: 13, map: softDot(), vertexColors: true, transparent: true,
      opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending,
      sizeAttenuation: true, fog: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    parent.add(this.points);
    this.glow = glow;
  }

  start(shipPos) {
    this.activeUntil = 11 + Math.random() * 7;
    this.timer = 42 + Math.random() * 40;
    // напрямок потоку — випадковий, але з «дую» уперед
    this.dir = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).normalize();
    this.anchor = shipPos.clone();
  }

  update(t, dt, shipPos) {
    this.timer -= dt;
    if (this.timer <= 0 && this.activeUntil <= 0) this.start(shipPos);
    const active = this.activeUntil > 0;
    if (active) {
      this.activeUntil -= dt;
      this.spawnCd -= dt;
      if (this.spawnCd <= 0 && this.list.length < this.max) {
        this.spawnCd = 0.12;
        // метеори народжуються поза кадром навколо корабля і проносяться крізь нього
        const side = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize();
        const p = shipPos.clone()
          .add(side.multiplyScalar(260 + Math.random() * 420))
          .add(this.dir.clone().multiplyScalar(-420 - Math.random() * 260));
        this.list.push({
          p,
          v: this.dir.clone().multiplyScalar(300 + Math.random() * 160).add(side.multiplyScalar(30)),
          life: 2.4 + Math.random() * 1.4,
          warm: Math.random(),
        });
      }
    }

    // рух і запис у буфер
    const warmC = new THREE.Color('#ffd9a8');
    const coldC = new THREE.Color('#cfe6ff');
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i];
      m.life -= dt;
      if (m.life <= 0) { this.list.splice(i, 1); continue; }
      m.p.addScaledVector(m.v, dt);
      if (n < this.max) {
        const c = coldC.clone().lerp(warmC, m.warm);
        const fade = Math.min(1, m.life / 0.8);
        // голова
        this.pos.set([m.p.x, m.p.y, m.p.z], n * 6);
        this.col.set([c.r * fade, c.g * fade, c.b * fade], n * 6);
        // хвіст позаду
        this.tmp.copy(m.p).addScaledVector(m.v, -0.07);
        this.pos.set([this.tmp.x, this.tmp.y, this.tmp.z], n * 6 + 3);
        this.col.set([c.r * fade * 0.35, c.g * fade * 0.35, c.b * fade * 0.35], n * 6 + 3);
        n++;
      }
    }
    for (let i = n * 6; i < this.max * 6; i++) { this.pos[i] = 0; this.col[i] = 0; }
    this.points.geometry.setDrawRange(0, n * 2);
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

export class CosmicEvents {
  constructor(parent, zones, glow) {
    this.group = new THREE.Group();
    parent.add(this.group);
    this.comets = [];
    // три комети: біля Веспера (amber), біля Целестії (white) і біля Рожевої
    const cometZones = [0, 5, 8];
    for (let i = 0; i < cometZones.length; i++) {
      const z = zones[cometZones[i]];
      this.comets.push(new Comet(this.group, new THREE.Vector3().fromArray(z.center), z.palette.nebA, glow, i * 2.4 + 0.6));
    }
    this.meteors = new MeteorShower(this.group, glow);
  }

  update(t, dt, shipPos) {
    for (const c of this.comets) c.update(t, dt);
    this.meteors.update(t, dt, shipPos || new THREE.Vector3());
  }
}
