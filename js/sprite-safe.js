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

// v20d: LRU-реєстр усіх створених знімків. Тінт-кеші будівель/пропсів/NPC
// ключуються за планетою (seed:назва) і НІКОЛИ не висловлювались — за
// подорож усім всесвітом (55 міст × ~50МБ знімків) накопичувались
// гігабайти нативної пам'яті ImageBitmap, і Skia починала трешити аж до
// «зависання» вкладки. Тепер найстаріші знімки висловлюються та закриваються.
const LRU = [];
const LRU_CAP = 900;   // ≈ 250-350МБ нативних пікселів у піку

function lruRemember(store, key, bmp) {
  LRU.push({ store, key, bmp });
  while (LRU.length > LRU_CAP) {
    const old = LRU.shift();
    try {
      if (old.store[old.key] === old.bmp) {
        delete old.store[old.key];          // слот живий → висловлюємо
        if (typeof old.bmp.close === 'function') old.bmp.close();
      }
      // слот уже замінили/висловили іншим шляхом — бітмап закриє той код
    } catch (e) { /* вже закритий/видалений */ }
  }
}

/**
 * Замінює store[key] на ImageBitmap-знімок канваса (асинхронно).
 * Працює з будь-яким індексованим сховищем: об'єкт-реєстр, масив,
 * об'єкт-кусок { c: canvas } тощо.
 * @param {object|Array} store  сховище спрайтів
 * @param {string|number} key   ключ/індекс канваса всередині сховища
 */
export function snapInto(store, key, opts) {
  const c = store && store[key];
  if (!c || typeof c.getContext !== 'function') return c;
  if (PENDING.has(c) || typeof createImageBitmap !== 'function') return c;
  PENDING.add(c);
  const pin = !!(opts && opts.pin);
  const p = createImageBitmap(c);
  // v20d: обіцянку чіпляємо до канваса — власник сховища зможе закрити
  // бітмап навіть тоді, коли заміна сталася РАНІШЕ, ніж бітмап створився
  // (швидкі входи в місто підряд): інакше бітмап орфаниться і тримає
  // нативну пам'ять до кінця сесії.
  p.__snapFor = c;
  c.__snapP = p;
  p.then((bmp) => {
    // старий ImageBitmap у слоті більше не потрібен — ЗАКРИВАЄМО.
    // ImageBitmap тримає нативну пам'ять до .close()/фіналізації GC:
    // без close() за довгими сесіями накопичуються сотні МБ піксельних
    // даних, і Skia починає трешити аж до «зависання» вкладки.
    const prev = store[key];
    if (prev && typeof prev.close === 'function' && prev !== bmp) {
      try { prev.close(); } catch (e) { /* вже закритий */ }
    }
    store[key] = bmp;
    if (pin) return;   // незмінні набори (кадри героя, машини) — LRU не висловлює
    lruRemember(store, key, bmp);
  }).catch(() => { /* старі браузери без createImageBitmap — лишається канвас */ });
  return c;
}

/**
 * Закриває ImageBitmap-знімок елемента сховища (v20d).
 * Безпечно за будь-якого стану: канвас, готовий бітмап чи бітмап,
 * який ще створюється (закриється в .then, як буде готовий).
 */
export function closeSnap(item) {
  if (!item) return;
  if (typeof item.close === 'function') { try { item.close(); } catch (e) { /* вже закритий */ } return; }
  if (item.__snapP && typeof item.__snapP.then === 'function') {
    item.__snapP.then((bmp) => { try { bmp.close(); } catch (e) { /* вже закритий */ } })
      .catch(() => { /* бітмап не створився — закривати нічого */ });
    item.__snapP = null;
  }
}

/** Закриває ImageBitmap-знімки у сховищі, яке йде у сміття (v20d). */
export function closeAll(store) {
  if (!store) return;
  for (const k in store) {
    if (Object.prototype.hasOwnProperty.call(store, k)) closeSnap(store[k]);
    store[k] = null;
  }
}

/** Знімає копії всіх елементів сховища, які є канвасами. */
export function snapAll(store, opts) {
  if (!store) return;
  for (const k in store) {
    if (Object.prototype.hasOwnProperty.call(store, k)) snapInto(store, k, opts);
  }
}
