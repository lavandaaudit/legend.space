import * as THREE from 'three';

// Six cosmic worlds placed along a spiral. As the traveler flies, palettes
// cross-fade smoothly: fog, lights, nebulae, dust and interface accent color.

const _c = new THREE.Color();
const _c2 = new THREE.Color();

function hex(c) { return new THREE.Color(c); }

export class ColorZones {
  constructor(zones) {
    this.zones = zones.map(z => ({
      index: z.index,
      id: z.id,
      name: z.name,
      sub: z.sub,
      center: new THREE.Vector3().fromArray(z.center),
      radius: z.radius,
      p: {
        fog: hex(z.palette.fog),
        nebA: hex(z.palette.nebA),
        nebB: hex(z.palette.nebB),
        star: hex(z.palette.star),
        light: hex(z.palette.light),
        accent: hex(z.palette.accent),
        ambient: hex(z.palette.ambient),
      },
    }));
    this.weights = new Float32Array(this.zones.length);
    this.blended = {
      fog: new THREE.Color(), nebA: new THREE.Color(), nebB: new THREE.Color(),
      star: new THREE.Color(), light: new THREE.Color(), accent: new THREE.Color(),
      ambient: new THREE.Color(),
    };
    this.dominant = 0;
    this.onZoneChange = null;
    this._lastDominant = -1;
  }

  zoneColor(index, key, out) {
    return out.copy(this.zones[index].p[key]);
  }

  // Nearest blended color at an arbitrary point (used for static tinting).
  blendAtPosition(pos, out, key) {
    let total = 0;
    _c.setRGB(0, 0, 0);
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      const d = pos.distanceTo(z.center);
      const w = Math.max(0, 1 - Math.max(0, d - z.radius * 0.4) / (z.radius * 1.05));
      const ws = w * w;
      const col = z.p[key];
      _c.r += col.r * ws; _c.g += col.g * ws; _c.b += col.b * ws;
      total += ws;
    }
    if (total <= 0) return out.copy(this.zones[0].p[key]);
    return out.copy(_c).multiplyScalar(1 / total);
  }

  update(cameraPos) {
    const w = this.weights;
    let total = 0;
    let best = 0, bestW = -1;
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      const d = cameraPos.distanceTo(z.center);
      // wide influence so neighbours overlap and cross-fade
      const infl = Math.max(0, 1 - Math.max(0, d - z.radius * 0.42) / (z.radius * 1.15));
      const v = infl * infl;
      w[i] = v;
      total += v;
      if (v > bestW) { bestW = v; best = i; }
    }
    if (total < 1e-4) { w[best] = 1; total = 1; }
    for (let i = 0; i < this.zones.length; i++) w[i] /= total;
    this.dominant = best;

    const b = this.blended;
    for (const key of ['fog', 'nebA', 'nebB', 'star', 'light', 'accent', 'ambient']) {
      _c.setRGB(0, 0, 0);
      for (let i = 0; i < this.zones.length; i++) {
        const col = this.zones[i].p[key];
        const w = this.weights[i];
        _c.r += col.r * w; _c.g += col.g * w; _c.b += col.b * w;
      }
      b[key].copy(_c);
    }

    if (best !== this._lastDominant) {
      this._lastDominant = best;
      if (this.onZoneChange) this.onZoneChange(this.zones[best]);
    }
    return b;
  }

  accentCss() {
    _c2.copy(this.blended.accent).convertSRGBToLinear ? null : null;
    return '#' + this.blended.accent.getHexString();
  }
}
