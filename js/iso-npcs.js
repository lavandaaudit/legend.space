// ============================================================
// LEGENDA SPACE — NPC МІСТ: персонажі Quaternius
// «Ultimate Animated Character» (CC0), офлайн-рендер у спрайти.
// 4 напрямки × 4 фази ходьби на персонажа.
// ============================================================
import { snapInto, mkCanvas, imgReady, sourceHealth } from './sprite-safe.js';

export const Q_CHARS = [
  'Worker_Male', 'Worker_Female', 'Suit_Male', 'Suit_Female',
  'Soldier_Male', 'Soldier_Female', 'BlueSoldier_Male', 'BlueSoldier_Female',
  'Casual_Male', 'Casual_Female', 'OldClassy_Male', 'Doctor_Female_Young',
  'Chef_Male', 'Cowboy_Male', 'Cowboy_Female', 'Pirate_Male', 'Pirate_Female',
];

const DIRS = ['F', 'B', 'R', 'L'];
const FRAMES = 4;

const IMG = {};   // key q_<Char>_<dir><i> -> Image
let listed = false;

// v21: спрайти NPC у .webp; помилка загрузки → фолбек на .png
function srcFor(char, dir, i) {
  return `./assets/npc/q_${char}_${dir}${i}.webp`;
}

export function preloadNpcSprites() {
  for (const ch of Q_CHARS) {
    for (const d of DIRS) {
      for (let i = 0; i < FRAMES; i++) {
        const key = `q_${ch}_${d}${i}`;
        if (IMG[key]) continue;
        const im = new Image();
        IMG[key] = im;
        // v27: пікселі одразу в CPU-заякорений канвас — сирі <img> не малюються
        // (GPU-евікція бекінг-стори неможлива, гонка готовності зникла)
        im.onload = () => {
          try {
            const c = mkCanvas(im.naturalWidth || im.width, im.naturalHeight || im.height);
            c.g.imageSmoothingEnabled = false;
            c.g.drawImage(im, 0, 0);
            IMG[key] = c;
          } catch (e) { IMG[key] = im; }
        };
        im.onerror = () => {
          // v21: webp не завантажився → фолбек на png
          if (!im.dataset.fb) {
            im.dataset.fb = '1';
            im.src = `./assets/npc/q_${ch}_${d}${i}.png`;
          } else {
            IMG[key] = null;
          }
        };
        im.src = srcFor(ch, d, i);
      }
    }
  }
  listed = true;
}

// v28 ПЕРФОРМАНС: npcFramesFor будував 4 нові масиви + об'єкт для КОЖНОГО
// NPC на екрані щокадру (~190 NPC × 60 fps). Кадри персонажа статичні —
// кешуємо за char; карта недозавантажених кадрів переганяється lazy.
const _frCache = new Map();
export function npcFramesFor(char) {
  if (!listed) preloadNpcSprites();
  let out = _frCache.get(char);
  if (out) {
    // оновити недозавантажені кадри (once loaded), не перебираючи все щокадру
    let pending = false;
    for (const d of DIRS) {
      const arr = out[d];
      for (let i = 0; i < FRAMES; i++) {
        if (!arr[i]) {
          const im = IMG[`q_${char}_${d}${i}`];
          if (imgReady(im)) arr[i] = im;
          else pending = true;
        }
      }
    }
    return out;
  }
  out = {};
  for (const d of DIRS) {
    const arr = [];
    for (let i = 0; i < FRAMES; i++) {
      const im = IMG[`q_${char}_${d}${i}`];
      // v27: imgReady замість im.width — «напівзавантажений» кадр не проходить
      arr.push(imgReady(im) ? im : null);
    }
    out[d] = arr;
  }
  _frCache.set(char, out);
  return out;
}

// простий тінт-кеш: фарбуємо спрайт під націю/роль
const TINTED = {};
export function tintedNpcFrame(char, dir, i, tintHex) {
  if (!tintHex) return npcFramesFor(char)[dir][i];
  const key = `${char}_${dir}${i}_${tintHex}`;
  if (TINTED[key] !== undefined) return TINTED[key];
  const im = npcFramesFor(char)[dir][i];
  // v27: ЛИШЕ повністю готове джерело — «напівзавантажений» кадр більше не
  // запікається «білим прямокутником» у тінт-кеші; тінт — CPU-заякорений
  if (!imgReady(im)) return null;
  const c = mkCanvas(im.width, im.height);
  const x = c.g;
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = tintHex;
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(im, 0, 0);
  TINTED[key] = c;
  snapInto(TINTED, key);   // v20: знімок — NPC не деградують у «білі квадрати»
  return c;
}

/**
 * v27 ВОТЧДОГ: проба живих NPC-джерел. Деградовані тінти скидаються
 * (перегенеруються ліниво), сирі картинки перезавантажуються. true — зцілено.
 */
export function probeNpcFrames() {
  let healed = false;
  for (const k of Object.keys(TINTED)) {
    const v = TINTED[k];
    if (!v || !v.width || !v.height) continue;
    if (sourceHealth(v) === 'opaque') { delete TINTED[k]; healed = true; }
  }
  for (const k of Object.keys(IMG)) {
    const v = IMG[k];
    if (!imgReady(v)) continue;
    if (sourceHealth(v) === 'opaque') {
      const m = /^q_(.*)_([FBRL])(\d)$/.exec(k);
      const im = new Image();
      im.onload = () => {
        try {
          const c = mkCanvas(im.naturalWidth || im.width, im.naturalHeight || im.height);
          c.g.imageSmoothingEnabled = false;
          c.g.drawImage(im, 0, 0);
          IMG[k] = c;
        } catch (e) { IMG[k] = im; }
      };
      im.onerror = () => { IMG[k] = null; };
      im.src = m ? srcFor(m[1], m[2], m[3]) : './assets/npc/' + k + '.webp';
      IMG[k] = im;
      healed = true;
    }
  }
  return healed;
}

export function npcSpriteReady(char) {
  const f = npcFramesFor(char)[('F')];
  return f && f[0];
}
