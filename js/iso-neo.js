// ============================================================
// LEGENDA SPACE — КІБЕРПАНКОВІ АСЕТИ v7 (108 будівель, 9 наборів)
// Нарізано з превью користувача — КОЛЬОРИ НЕ ЗМІНЕНІ (без тінтування
// планети). Кожен набір — свій стиль планет: біло-сині футуристичні,
// імперські золото-червоні, океанічні куполи, вулканічні бази,
// пустельні колонії, промислові комплекси, каталог, змішане місто,
// міські модулі.
// Індекси — рядками зліва-направо (0..11), порядок як на превью.
// ============================================================

export const NEO_COUNT = 12;

// набір → призначення індексів за районами міста
export const NEO_PURPOSE = {
  city: { downtown: [0, 2, 9], civic: [1, 6, 8, 10], market: [3, 5], residential: [4], industrial: [7, 11], oldtown: [1, 8] },
  modules: { downtown: [3], civic: [0, 1, 2, 5, 7, 10], market: [8], residential: [9], industrial: [4, 11], park: [6], farm: [2] },
  imperial: { downtown: [7, 8], civic: [0, 1, 2, 4, 5, 6, 9, 10], industrial: [3, 11], oldtown: [0, 2, 4, 9, 10] },
  ocean: { downtown: [2, 3, 10, 11], civic: [0, 5, 6, 8], market: [7], residential: [1, 4, 9], oldtown: [8] },
  volcanic: { downtown: [2, 11], civic: [1, 6, 7, 8, 10], industrial: [0, 3, 4, 5, 9] },
  desert: { downtown: [5], civic: [1, 4, 6, 9], residential: [10], industrial: [0, 2, 3, 7, 8], farm: [11] },
  complex: { downtown: [], civic: [1, 6, 10], industrial: [0, 2, 3, 4, 5, 7, 8, 9, 11], farm: [10] },
  catalog: { downtown: [0, 6], civic: [1, 5, 8, 9], market: [], residential: [4, 10], industrial: [2, 3, 7, 11], oldtown: [5, 8] },
  mixedcity: { downtown: [5, 7, 10], civic: [0, 1], market: [6], residential: [4, 9], industrial: [2, 3, 8, 11] },
};

// біом планети → набори асетів (перший — головний, ≥60% забудови)
export const NEO_FOR_BIOME = {
  terran: ['city', 'modules', 'catalog'],
  ocean: ['ocean', 'city', 'modules'],
  volcanic: ['volcanic', 'complex', 'mixedcity'],
  desert: ['desert', 'complex', 'mixedcity'],
  ice: ['city', 'catalog', 'complex'],
  jungle: ['modules', 'city', 'ocean'],
  rocky: ['mixedcity', 'complex', 'desert'],
  toxic: ['mixedcity', 'complex', 'volcanic'],
  crystal: ['catalog', 'city', 'ocean'],
  gas: ['complex', 'mixedcity', 'catalog'],
  anomaly: ['imperial', 'catalog', 'mixedcity'],
  ancient: ['imperial', 'city', 'catalog'],
  artificial: ['catalog', 'city', 'complex'],
  military: ['complex', 'volcanic', 'mixedcity'],
  trade: ['modules', 'catalog', 'mixedcity'],
};

// орієнтири (ставляться на площі/парки — визначні місця)
export const NEO_LANDMARKS = {
  city: [1, 10], modules: [0, 6, 10], imperial: [5, 6, 10], ocean: [0, 3],
  volcanic: [6, 11], desert: [11], complex: [10], catalog: [5, 9], mixedcity: [10],
};

export function neoSheetsFor(planetType) {
  return NEO_FOR_BIOME[planetType] || NEO_FOR_BIOME.terran;
}

// v9: нео-споруди — ВЕЛИКІ КВЕСТОВІ ЛОКАЦІЇ (≈10% кварталів).
// Кожна серія споруд має свої назви-локації; порядок — як на превью.
export const NEO_QUEST_NAMES = {
  city: ['Спайр-Вежа', 'Арка Нексусу', 'Цитадель Корпорації', 'Купол Даних', 'Гелоіс-Центр', 'Оракул-База'],
  modules: ['Модуль-Вузол', 'Ковчег-Модуль', 'Станція Геліос', 'Термінал Сфери', 'Блок-Нексус', 'Модуль-Сад'],
  imperial: ['Палац Імперії', 'Трон-Комплекс', 'Золота Цитадель', 'Арка Легату', 'Бастіон Домініону', 'Престол-Спайр'],
  ocean: ['Гідро-Купол', 'Безодня-База', 'Хвильовий Нексус', 'Пелагіос-Станція', 'Купол Приливу', 'Атлант-Комплекс'],
  volcanic: ['Магма-База', 'Пекельний Форпост', 'Ігніс-Комплекс', 'Кратер-Станція', 'Лава-Нексус', 'Титан-Пек'],
  desert: ['Дюн-Колонія', 'Солярис-База', 'Оазис-Нексус', 'Пісковий Спайр', 'Сірокко-Форпост', 'Каркос-Комплекс'],
  complex: ['Індустріал-Нексус', 'Гігант-Завод', 'Реактор-База', 'Конвейєр-Вежа', 'Фабріка-Купол', 'Терн-Комплекс'],
  catalog: ['Каталог-Арка', 'Протомісто', 'Вежа-Схід', 'Нова-База', 'Каскад-Комплекс', 'Піонер-Спайр'],
  mixedcity: ['Мегатон-Вежа', 'Гібрид-Нексус', 'Кварц-База', 'Уніон-Комплекс', 'Мета-Купол', 'Стела-Центр'],
};
