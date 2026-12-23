// ============================================================
// LEGENDA SPACE — NPC МІСТ: персонажі Quaternius
// «Ultimate Animated Character» (CC0), офлайн-рендер у спрайти.
// 4 напрямки × 4 фази ходьби на персонажа.
// ============================================================
import { snapInto } from './sprite-safe.js';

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
        im.onload = () => { IMG[key] = im; };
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
  if (!im) return null;
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const x = c.getContext('2d');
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

export function npcSpriteReady(char) {
  const f = npcFramesFor(char)[('F')];
  return f && f[0];
}
