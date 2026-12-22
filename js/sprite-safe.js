// ============================================================
// LEGENDA SPACE — ІМУННІСТЬ СПРАЙТІВ ДО «БІЛИХ КВАДРАТІВ» (v20)
// Проблема: за довгими сесіями (особливо на телефонах) бекінг-стори
// згенерованих канвасів деградують у Chrome/SwiftShader — drawImage
// починає малювати замість спрайта суцільний блідий прямокутник
// («білі квадрати» на дорогах і тротуарах).
// Лікування: одразу після генерації робимо ЗНІМОК спрайта в
// ImageBitmap — це незмінна копія пікселів, яка не деградує разом
// із канвасом-джерелом. Малюємо бітмап; канвас лишається фолбеком,
// поки знімок не готовий (createImageBitmap асинхронний).
// ============================================================

const PENDING = new WeakSet();

/**
 * Замінює store[key] на ImageBitmap-знімок канваса (асинхронно).
 * Працює з будь-яким індексованим сховищем: об'єкт-реєстр, масив,
 * об'єкт-кусок { c: canvas } тощо.
 * @param {object|Array} store  сховище спрайтів
 * @param {string|number} key   ключ/індекс канваса всередині сховища
 */
export function snapInto(store, key) {
  const c = store && store[key];
  if (!c || typeof c.getContext !== 'function') return c;
  if (PENDING.has(c) || typeof createImageBitmap !== 'function') return c;
  PENDING.add(c);
  createImageBitmap(c)
    .then((bmp) => { store[key] = bmp; })
    .catch(() => { /* старі браузери без createImageBitmap — лишається канвас */ });
  return c;
}

/** Знімає копії всіх елементів сховища, які є канвасами. */
export function snapAll(store) {
  if (!store) return;
  for (const k in store) {
    if (Object.prototype.hasOwnProperty.call(store, k)) snapInto(store, k);
  }
}
