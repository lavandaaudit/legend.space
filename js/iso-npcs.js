// ============================================================
// LEGENDA SPACE — NPC МІСТ: персонажі Quaternius
// «Ultimate Animated Character» (CC0), офлайн-рендер у спрайти.
// 4 напрямки × 4 фази ходьби на персонажа.
// ============================================================
import { snapInto, mkCanvas, sourceHealth } from './sprite-safe.js';

export const Q_CHARS = [
  'Worker_Male', 'Worker_Female', 'Suit_Male', 'Suit_Female',
  'Soldier_Male', 'Soldier_Female', 'BlueSoldier_Male', 'BlueSoldier_Female',
  'Casual_Male', 'Casual_Female', 'OldClassy_Male', 'Doctor_Female_Young',
  'Chef_Male', 'Cowboy_Male', 'Cowboy_Female', 'Pirate_Male', 'Pirate_Female',
];

const DIRS = ['F', 'B', 'R', 'L'];
const FRAMES = 4;

const IMG = {};   // key q_<Char>_<dir><i> -> canvas (v21: CPU-заякорені джерела)
let listed = false;

function srcFor(char, dir, i) {
  return `./assets/npc/q_${char}_${dir}${i}.png`;
}

export function preloadNpcSprites() {
  for (const ch of Q_CHARS) {
    for (const d of DIRS) {
      for (let i = 0; i < FRAMES; i++) {
        const key = `q_${ch}_${d}${i}`;
        if (IMG[key]) continue;
        const im = new Image();
        IMG[key] = im;
        // v21: після завантаження переносимо пікселі в CPU-канвас — сирі <img>
        // більше не малюються напряму (мобільний Chrome під тиском пам'яті
        // малював замість них «білі прямокутники»)
        im.onload = () => {
          try {
            const c = mkCanvas(im.naturalWidth || im.width, im.naturalHeight || im.height);
            c.g.drawImage(im, 0, 0);
            IMG[key] = (c.width > 0 && c.height > 0) ? c : im;
          } catch (e) { IMG[key] = im; }
        };
        im.onerror = () => { IMG[key] = null; };
        im.src = srcFor(ch, d, i);
      }
    }
  }
  listed = true;
}

export function npcFramesFor(char) {
  if (!listed) preloadNpcSprites();
  const out = {};
  for (const d of DIRS) {
    const arr = [];
    for (let i = 0; i < FRAMES; i++) {
      const im = IMG[`q_${char}_${d}${i}`];
      arr.push(im && im.width ? im : null);
    }
    out[d] = arr;
  }
  return out;
}

// простий тінт-кеш: фарбуємо спрайт під націю/роль
const TINTED = {};
export function tintedNpcFrame(char, dir, i, tintHex) {
  if (!tintHex) return npcFramesFor(char)[dir][i];
  const key = `${char}_${dir}${i}_${tintHex}`;
  if (TINTED[key] !== undefined) return TINTED[key];
  const im = npcFramesFor(char)[dir][i];
  // v21b: та сама гард-гонки, що й у iso.js tinted(): <img> з метаданими,
  // але без тіла — «запік» би суцільний блідий прямокутник у кеш
  const ready = im && (im.complete === undefined ? (im.width > 0) : (im.complete === true && (im.naturalWidth || 0) > 0));
  if (!ready) return null;
  // v21: CPU-заякорений канвас (не деградує)
  const c = mkCanvas(im.width, im.height);
  const x = c.g;
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = tintHex;
  x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(im, 0, 0);
  TINTED[key] = c;
  return c;
}

export function npcSpriteReady(char) {
  const f = npcFramesFor(char)[('F')];
  return f && f[0];
}

/**
 * v21 ВОТЧДОГ: проба тінтованих кадрів NPC і картинок-джерел.
 * Деградований запис скидається (тінт відновиться ліниво, картинка —
 * перезавантажиться). Повертає true, якщо зцілення відбулося.
 */
export function probeNpcFrames() {
  let healed = 0;
  const keys = Object.keys(TINTED);
  for (let i = 0; i < 4 && keys.length; i++) {
    const k = keys.splice((Math.random() * keys.length) | 0, 1)[0];
    if (sourceHealth(TINTED[k]) === 'opaque') { delete TINTED[k]; healed++; }
  }
  const ikeys = Object.keys(IMG).filter(k => IMG[k] && IMG[k].width);
  for (let i = 0; i < 2 && ikeys.length; i++) {
    const k = ikeys.splice((Math.random() * ikeys.length) | 0, 1)[0];
    if (sourceHealth(IMG[k]) === 'opaque') { delete IMG[k]; preloadNpcSprites(); healed++; }
  }
  return healed > 0;
}
