// ============================================================
// LEGENDA SPACE — дані світу
// Всесвіт успадковано з SPACE-STUDIES (IBONARIUM): палітри дев'яти
// зон стали туманностями, планети носять реальні текстури
// Solar System Scope (CC BY 4.0). Музика — альбом каналу
// LAVANDA SPACE MUSIC з YouTube.
// ============================================================

export const WORLD = {
  sun: { radius: 220, color: '#ffdf9e', glowScale: 2400 },
  bounds: 9800,
};

// Палітри дев'яти зон галереї -> кольори далеких туманностей
export const NEBULA_PALETTES = [
  { id: 'amber',   name: 'Бурштинова',    nebA: '#ff8b03', nebB: '#9b3200', star: '#ffe3b0' },
  { id: 'magenta', name: 'Магентова',     nebA: '#d027e5', nebB: '#6e03bd', star: '#ffd9f2' },
  { id: 'emerald', name: 'Смарагдова',    nebA: '#00e793', nebB: '#007c6d', star: '#d2ffe8' },
  { id: 'ice',     name: 'Крижана',       nebA: '#88c2ff', nebB: '#235bcb', star: '#eaf4ff' },
  { id: 'crimson', name: 'Багряна',       nebA: '#ef0000', nebB: '#7c000f', star: '#ffc9b8' },
  { id: 'white',   name: 'Перлова',       nebA: '#c9d7ee', nebB: '#96b2db', star: '#ffffff' },
  { id: 'gold',    name: 'Сонячне золото',nebA: '#ffc84d', nebB: '#b5641a', star: '#fff3c4' },
  { id: 'aqua',    name: 'Аквамаринова',  nebA: '#1cd0e0', nebB: '#0a6c86', star: '#ccf6ff' },
  { id: 'rose',    name: 'Трояндова',     nebA: '#ff7eb0', nebB: '#b03368', star: '#ffd9e8' },
];

// ------------------------------------------------------------
// ПЛАНЕТИ (9 свiтiв-локацій + Сонце в центрі)
// orbit — радіус орбіти, angle — кут розташування, y — вертикальний зсув
// biome — кольори ізометричної землі, mult — множники цін товарів
// ------------------------------------------------------------
export const PLANETS = [
  {
    id: 'mercury', name: 'МЕРКУРІЙ', station: 'Фортеця Геліос',
    faction: 'Орбітальний Синдикат', danger: 1,
    orbit: 1500, angle: 0.6, y: 60, r: 56,
    tex: '2k_mercury.jpg', tint: '#e8dcc8', emissive: 0.14,
    biome: { groundA: '#a89468', groundB: '#8f7c54', rock: '#6e5e40', decor: '#c9b98c', hazard: null, hazardName: '' },
    mult: { crystal: 0.75, metal: 0.6, medkit: 1.25, fuel: 1.15, chip: 1.2, battery: 1.0 },
    desc: 'Шахтарський світ Синдикату. Дешеві метали, крихка поверхня.',
    chief: 'Бригадир Орн', trader: 'Торгівець Гасс', quest: 'sq_mercury', beacon: 'Сигнальний пост Меркурія',
  },
  {
    id: 'venus', name: 'ВЕНЕРА', station: 'Вулкан-Пост',
    faction: 'Драксійська Імперія', danger: 4,
    orbit: 2150, angle: 2.4, y: -80, r: 62,
    tex: '2k_venus_atmosphere.jpg', tint: '#ffd9c2', emissive: 0.16,
    biome: { groundA: '#5c3527', groundB: '#46251a', rock: '#331a12', decor: '#e8763a', hazard: '#ff5a1e', hazardName: 'лава' },
    mult: { crystal: 1.35, metal: 1.4, medkit: 0.8, fuel: 1.3, chip: 1.15, battery: 1.25 },
    desc: 'Вулканічна імперія Драксіанів. Медпакети тут рятують життя.',
    chief: 'Наглядач Ксел', trader: 'Імперський скупник', quest: 'sq_venus', beacon: null,
  },
  {
    id: 'earth', name: 'ЗЕМЛЯ', station: 'Штаб LEGENDA',
    faction: 'Терранський Союз', danger: 0,
    orbit: 2900, angle: 4.1, y: 0, r: 66, moon: true,
    tex: '2k_earth_daymap.jpg', tint: '#cfe8ff', emissive: 0.15,
    biome: { groundA: '#3e7c3a', groundB: '#2f6330', rock: '#5a6b4a', decor: '#7fce5e', hazard: '#1c5f9e', hazardName: 'вода' },
    mult: { crystal: 1.0, metal: 1.0, medkit: 1.0, fuel: 1.0, chip: 1.0, battery: 1.0 },
    desc: 'Домашній світ. Штаб Рейнджерів і командир Кай.',
    chief: 'Командир Кай', trader: 'Квартирмайстер Іра', quest: null, beacon: null,
  },
  {
    id: 'moon', name: 'МІСЯЦЬ', station: 'Місячний Аванпост',
    faction: 'Дослідницький Альянс', danger: 1,
    orbit: 2900, angle: 4.1, y: 0, moonOf: 'earth', moonDist: 520, r: 26,
    tex: '2k_moon.jpg', tint: '#d9d9d9', emissive: 0.2,
    biome: { groundA: '#9a9a94', groundB: '#7f7f7a', rock: '#63625e', decor: '#c5c4bd', hazard: null, hazardName: '' },
    mult: { crystal: 0.9, metal: 0.85, medkit: 1.1, fuel: 1.2, chip: 0.9, battery: 0.9 },
    desc: 'Аванпост Альянсу. Саме тут мовчить загублений маяк.',
    chief: 'Доктор Лін', trader: 'Інженер Юн', quest: 'sq_moon', beacon: 'Маяк-7',
  },
  {
    id: 'mars', name: 'МАРС', station: 'Колонія Арес',
    faction: 'Марсіанські Колоністи', danger: 3,
    orbit: 3600, angle: 5.6, y: 110, r: 52,
    tex: '2k_mars.jpg', tint: '#ffcdb2', emissive: 0.14,
    biome: { groundA: '#a5502e', groundB: '#8a3f22', rock: '#5e2c18', decor: '#d98850', hazard: null, hazardName: '' },
    mult: { crystal: 1.1, metal: 1.25, medkit: 0.9, fuel: 0.85, chip: 1.0, battery: 1.0 },
    desc: 'Колоністи копають червоні каньйони. Пірати люблять ці каньйони.',
    chief: 'Президент Тара', trader: 'Барахольник Джо', quest: 'sq_mars', beacon: 'Сигнальний пост Марса',
  },
  {
    id: 'jupiter', name: 'ЮПІТЕР', station: 'Дрейфова Платформа',
    faction: 'Пірати Пустоти', danger: 5,
    orbit: 4500, angle: 1.5, y: -140, r: 132,
    tex: '2k_jupiter.jpg', tint: '#ffd9a6', emissive: 0.12, moons: 2,
    biome: { groundA: '#8a6a48', groundB: '#6e5338', rock: '#4e3a26', decor: '#d9a668', hazard: 'void', hazardName: 'пропасть' },
    mult: { crystal: 0.7, metal: 1.5, medkit: 1.5, fuel: 0.9, chip: 0.85, battery: 0.8 },
    desc: 'Плавучі платформи Піратів Пустоти. Максимальна небезпека.',
    chief: 'Капітан Вух', trader: 'Контрабандист Кіо', quest: null, beacon: null,
  },
  {
    id: 'saturn', name: 'САТУРН', station: 'Золота Тераса',
    faction: 'Давній Орден', danger: 2,
    orbit: 5400, angle: 3.3, y: 150, r: 112, rings: true,
    tex: '2k_saturn.jpg', tint: '#ffe9b3', emissive: 0.12,
    biome: { groundA: '#c9a95c', groundB: '#a8894a', rock: '#7c6432', decor: '#ffe9a0', hazard: 'void', hazardName: 'пропасть' },
    mult: { crystal: 1.2, metal: 0.9, medkit: 1.0, fuel: 1.1, chip: 1.4, battery: 1.1 },
    desc: 'Золоті тераси Давнього Ордена над кільцями.',
    chief: 'Пріор Солай', trader: 'Літург Овен', quest: 'sq_saturn', beacon: null,
  },
  {
    id: 'uranus', name: 'УРАН', station: 'Кріо-База',
    faction: 'Крижаний Альянс', danger: 2,
    orbit: 6100, angle: 0.1, y: -60, r: 78, procTex: 'ice',
    tex: null, tint: '#bff0ff', emissive: 0.18,
    biome: { groundA: '#7cc4dd', groundB: '#5da3c2', rock: '#3e7c96', decor: '#d8f4ff', hazard: '#3ea6c9', hazardName: 'крижана щілина' },
    mult: { crystal: 0.65, metal: 1.0, medkit: 1.2, fuel: 0.75, chip: 1.1, battery: 0.85 },
    desc: 'Крижані поля Альянсу. Дешеві кристали й паливо.',
    chief: 'Гідролог Сніг', trader: 'Купець Вітер', quest: 'sq_uranus', beacon: null,
  },
  {
    id: 'neptune', name: 'НЕПТУН', station: 'Станція Тіней',
    faction: 'Порядок Вимірів', danger: 4,
    orbit: 6800, angle: 2.0, y: 90, r: 74,
    tex: '2k_neptune.jpg', tint: '#a6c4ff', emissive: 0.2,
    biome: { groundA: '#2e4a8e', groundB: '#223a72', rock: '#16265c', decor: '#6e8fe0', hazard: '#12083c', hazardName: 'темний розлом' },
    mult: { crystal: 1.4, metal: 1.2, medkit: 1.3, fuel: 1.25, chip: 0.7, battery: 1.2 },
    desc: 'Край відомого космосу. Станція Тіней зберігає таємницю сигналу.',
    chief: 'Оракул Вейл', trader: 'Тінь Маро', quest: null, beacon: 'Сигнальний пост Нептуна',
  },
];

export const ASTEROID_BELTS = [
  { orbit: 3200, angleA: 0.8, angleB: 2.6, count: 60, ySpread: 140, label: 'Пояс астероїдів' },
  { orbit: 5750, angleA: 4.4, angleB: 5.8, count: 44, ySpread: 120, label: 'Кільцеві скелі Сатурна' },
];

// ------------------------------------------------------------
// ТОВАРИ (валюти: монети + кристали)
// ------------------------------------------------------------
export const GOODS = {
  crystal: { name: 'Енергетичні кристали', base: 120, coins: true, desc: 'Універсальне паливо технологій. Апгрейди корабля купуються за кристали.' },
  metal:   { name: 'Рідкісні метали',      base: 240, coins: true, desc: 'Корпусні сплави. Конструїкційна сировина станцій.' },
  medkit:  { name: 'Медпакети',            base: 180, coins: true, desc: 'Польова медицина. Лікує рейнджера на поверхні.' },
  fuel:    { name: 'Паливні блоки',        base: 90,  coins: true, desc: '1 блок = +40 одиниць палива корабля.' },
  chip:    { name: 'Дата-чипи',            base: 300, coins: true, desc: 'Звіртка даних. Дослідники платують щедро.' },
  battery: { name: 'Енергобатареї',        base: 60,  coins: true, desc: '1 батарея = повна перезарядка всієї зброї.' },
};
export const SELL_MULT = 0.72;

// ------------------------------------------------------------
// ЗБРОЯ (isометричний бій)
// ------------------------------------------------------------
export const WEAPONS = {
  pistol:  { name: 'Рейнджерський пістолет', tier: 'ЗВИЧАЙНА', dmg: 25,  acc: 0.85, ammoMax: 12, range: 4.0, price: 0,    desc: 'Надійний напарник кожного рейнджера.' },
  rifle:   { name: 'Імпульсна гвинтівка',    tier: 'ЯКІСНА',   dmg: 40,  acc: 0.80, ammoMax: 24, range: 5.2, price: 900,  desc: 'Подвійні імпульси пробивають щити дронів.' },
  plasma:  { name: 'Плазмовий карабін',      tier: 'РІДКІСНА', dmg: 65,  acc: 0.75, ammoMax: 18, range: 6.2, price: 2200, desc: 'Перегріта плазма випаровує броню.' },
  rockets: { name: 'Ракетна установка',      tier: 'ЛЕГЕНДАРНА', dmg: 110, acc: 0.70, ammoMax: 6, range: 7.5, price: 4800, desc: 'Спадщина перших рейнджерів. Один постріл — один дрон.' },
};

// ------------------------------------------------------------
// АПГРЕЙДИ КОРАБЛЯ LEGEND-01 (ціни — в кристалах)
// ------------------------------------------------------------
export const UPGRADES = {
  engine: { name: 'Двигун',  desc: 'Швидкість і прискорення', costs: [200, 400, 600, 900, 1300], effect: l => `+${l * 18}% тяги` },
  tank:   { name: 'Паливний бак', desc: 'Запас палива', costs: [150, 300, 500, 800, 1200], effect: l => `${100 + l * 40} од. палива` },
  cargo:  { name: 'Вантажний трюм', desc: 'Місткість товарів', costs: [150, 350, 550, 850, 1250], effect: l => `${50 + l * 30} од. вантажу` },
  hull:   { name: 'Корпус', desc: 'Міцність корабля', costs: [200, 380, 600, 900, 1350], effect: l => `${100 + l * 40} од. корпусу` },
  shield: { name: 'Щит костюма', desc: 'Захист на поверхні планет', costs: [250, 450, 700, 1000, 1500], effect: l => `${100 + l * 15} од. щита` },
};

// ------------------------------------------------------------
// КВЕСТИ
// ------------------------------------------------------------
export const MAIN_QUEST = [
  {
    id: 'm0', title: 'Загублений сигнал',
    desc: 'Рейнджер, на зв’язку командир Кай. Приземліться на Землі та з’явіться в Штабі LEGENDA. На орбіті Землі зафіксовано дивний сигнал, який повторює ваше ім’я.',
    target: 'earth', npc: 'chief', verb: 'Доповісти командиру',
  },
  {
    id: 'm1', title: 'Слід на Місяці',
    desc: 'Сигнал іде з Місячного Аванпосту. Приземліться на Місяці та проскануйте Маяк-7 — останнє, що бачив Аванпост до мовчання.',
    target: 'moon', npc: 'beacon', verb: 'Просканувати Маяк-7',
  },
  {
    id: 'm2', title: 'Осколки сигналу',
    desc: 'Маяк розпався на три фрагменти даних. Сліди ведуть на Меркурій, Марс і Нептун — знайдіть сигнальні пости та зберіть усі три осколки. Охорону постів тримають дрони.',
    target: null, need: 3, verb: 'Зібрати осколки (0/3)',
  },
  {
    id: 'm3', title: 'Доповідь',
    desc: 'Усі три осколки зібрано. Поверніться на Землю — командир Кай чекає доповіді в Штабі LEGENDA.',
    target: 'earth', npc: 'chief', verb: 'Доповісти командиру',
  },
  {
    id: 'm4', title: 'Координати Тіней',
    desc: 'Кай розшифрував сигнал: це клич про допомогу зі Станції Тіней на Нептуні. Активуйте Зоряний Ключ на посту зв’язку Нептуна та відкрийте шлях.',
    target: 'neptune', npc: 'beacon', verb: 'Активувати Зоряний Ключ',
  },
  {
    id: 'm5', title: 'ЛЕГЕНДА',
    desc: 'Сигнал заглох — Станція Тіней врятована, а Ваше ім’я внесено до Галактичного реєстру. ЛЕГЕНДА має обличчя. Дякуємо, що грали.',
    target: null, verb: '',
  },
];

export const SIDE_QUESTS = [
  { id: 'sq_mercury', planet: 'mercury', title: 'Кришталевий заказ', giver: 'Торгівець Гасс', desc: 'Гасс платить за енергетичні кристали: принесіть 8 штук з астероїдних полів або видобутку.', need: 8, kind: 'deliver', item: 'crystal', reward: { coins: 400, crystals: 20 } },
  { id: 'sq_moon', planet: 'moon', title: 'Метеоритний метал', giver: 'Інженер Юн', desc: 'Аванпост розвалюється. Принесіть інженеру Юну 6 одиниць рідкісних металів.', need: 6, kind: 'deliver', item: 'metal', reward: { coins: 450, crystals: 10 } },
  { id: 'sq_mars', planet: 'mars', title: 'Чистка секторів', giver: 'Президент Тара', desc: 'Піратські дрони сюдять колонію. Знищіть 5 дронів на Марсі.', need: 5, kind: 'kill', item: null, reward: { coins: 600, crystals: 25 } },
  { id: 'sq_venus', planet: 'venus', title: 'Медична місія', giver: 'Наглядач Ксел', desc: 'На Вулкан-Пості бракує медицини. Доставте 3 медпакети наглядачу Кселу.', need: 3, kind: 'deliver', item: 'medkit', reward: { coins: 500, crystals: 15 } },
  { id: 'sq_saturn', planet: 'saturn', title: 'Золото ордену', giver: 'Літург Овен', desc: 'Орден збудує нову терасу. Доставте 4 одиниці рідкісних металів літургу Овену.', need: 4, kind: 'deliver', item: 'metal', reward: { coins: 800, crystals: 30 } },
  { id: 'sq_uranus', planet: 'uranus', title: 'Криогенні дані', giver: 'Купець Вітер', desc: 'Кріо-База застрягла без дослідницьких даних. Купіть 2 дата-чипи та віднесіть їх Вітру.', need: 2, kind: 'deliver', item: 'chip', reward: { coins: 700, crystals: 35 } },
];

// ------------------------------------------------------------
// ЗВАННЯ / РАНГИ
// ------------------------------------------------------------
export const RANKS = [
  'КАДЕТ', 'РЕЙНДЖЕР III', 'РЕЙНДЖЕР II', 'РЕЙНДЖЕР I', 'АС-РЕЙНДЖЕР', 'ВЕТЕРАН', 'ЛЕГЕНДА',
];
export const xpForLevel = (lvl) => Math.round(120 * Math.pow(lvl, 1.35));

// ------------------------------------------------------------
// ПІДКАЗКИ НА ЕКРАНІ ЗАВАНТАЖЕННЯ
// ------------------------------------------------------------
export const TIPS = [
  'Порада: галактична мапа [M] — ваш найкращий інструмент планування маршруту.',
  'Порада: автопілот до планети витрачає менше пального, ніж вільний політ.',
  'Порада: астероїдні поля приховують кристали — підлетіть і натисніть [E].',
  'Порада: паливо закінчується? Купуйте паливні блоки на будь-якій станції.',
  'Порада: на Юпітері краще не з’являтися без хорошої зброї.',
  'Порада: кожна планета купує товари за своїми цінами — торгівля приносить монети.',
  'Порада: енергобатареї перезаряджають всю зброю до повного магазину.',
  'Порада: медпакет [X] лікує костюм на поверхні планети.',
  'Порада: цінні осколки сигналу — у сигнальних постах Меркурія, Марса і Нептуна.',
  'Порада: музика — це альбом LAVANDA SPACE MUSIC. Інших звуків у LEGENDA немає.',
];
