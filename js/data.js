// ============================================================
// LEGENDA SPACE — COSMIC LEGEND: база всесвіту
// 13 галактик · 74 світи · 7 Зоряних Ключів · Загублена Земля.
// Всесвіт IBONARIUM GAMEWORK; палітри галактик — з референс-галереї
// «Космічні фракції». Планети — детерміновані процедурні тіла
// з текстурами Solar System Scope (CC BY 4.0) на ключовых мирах.
// Ізометричні поселення збираються зі спрайтових сетів (Kenney CC0,
// репозиторій legend) — світи будуємо процедурно.
// ============================================================

export const WORLD = {
  bounds: 22500,         // розширений всесвіт v3: краса космосу вимагає відстаней
  dust: 3200,            // частинки космічного пилу біля корабля (рух космосу)
};

// ------------------------------------------------------------
// ДЕВ'ЯТЬ ЗОН КОСМОСУ — ТОЧНІ (verbatim) ЗОНИ SPACE-STUDIES:
// центри, радіуси й палітри нашого всесвіту. НІЧОГО НЕ ЗМІНЕНО.
// ------------------------------------------------------------
export const SPACE_ZONES = [
  { index: 0, id: 'amber',   name: 'AMBER UNIVERSE',  sub: 'Перший світ',        center: [-635.0, -62.2, -1953.4],  radius: 1200,
    palette: { fog: '#1a0e05', nebA: '#ff8b03', nebB: '#9b3200', star: '#ffe3b0', light: '#ffc27c', accent: '#ffb159', ambient: '#622704' } },
  { index: 1, id: 'magenta', name: 'MAGENTA VOID',    sub: 'Фіолетова порожнеча', center: [1881.2, 336.2, -1947.6],   radius: 1200,
    palette: { fog: '#160517', nebA: '#d027e5', nebB: '#6e03bd', star: '#ffd9f2', light: '#ee9aff', accent: '#e17eff', ambient: '#3b074b' } },
  { index: 2, id: 'emerald', name: 'EMERALD SPACE',   sub: 'Смарагдовий простір', center: [3231.6, 734.6, 926.3],   radius: 1200,
    palette: { fog: '#04140e', nebA: '#00e793', nebB: '#007c6d', star: '#d2ffe8', light: '#64ffc1', accent: '#36ffb9', ambient: '#064530' } },
  { index: 3, id: 'ice',     name: 'ICE GALAXY',      sub: 'Крижаний архів',      center: [834.6, 1133.0, 3927.1],   radius: 1200,
    palette: { fog: '#0a1220', nebA: '#88c2ff', nebB: '#235bcb', star: '#eaf4ff', light: '#b8d5ff', accent: '#b8d5ff', ambient: '#0d2a54' } },
  { index: 4, id: 'crimson', name: 'CRIMSON WORLD',   sub: 'Багровий світ',       center: [-3576.5, 1531.4, 3001.3],  radius: 1200,
    palette: { fog: '#160404', nebA: '#ef0000', nebB: '#7c000f', star: '#ffc9b8', light: '#ff7869', accent: '#ff4034', ambient: '#540703' } },
  { index: 5, id: 'white',   name: 'WHITE DIMENSION', sub: 'Вимір Білого',        center: [-4934.8, 1930.0, -1994.1], radius: 1200,
    palette: { fog: '#101318', nebA: '#c9d7ee', nebB: '#96b2db', star: '#ffffff', light: '#b8cbff', accent: '#c3d7f3', ambient: '#2a3754' } },
  { index: 6, id: 'gold',    name: 'SOLAR GOLD',      sub: 'Сонячне золото',      center: [-1328.0, 1950.5, -3237.0], radius: 1200,
    palette: { fog: '#1c1203', nebA: '#ffc84d', nebB: '#b5641a', star: '#fff3c4', light: '#ffd98c', accent: '#ffbe3d', ambient: '#3c2a08' } },
  { index: 7, id: 'aqua',    name: 'AQUA DEEP',       sub: 'Аква-глибина',        center: [3818.0, 1743.0, 2656.0],   radius: 1200,
    palette: { fog: '#03151c', nebA: '#1cd0e0', nebB: '#0a6c86', star: '#ccf6ff', light: '#7ce0ff', accent: '#3fd6ee', ambient: '#06333e' } },
  { index: 8, id: 'rose',    name: 'ROSE NEBULA',     sub: 'Рожева туманність',   center: [-4648.0, 2324.0, 3652.0], radius: 1200,
    palette: { fog: '#1a0712', nebA: '#ff7eb0', nebB: '#b03368', star: '#ffd9e8', light: '#ffa8cc', accent: '#ff6aa8', ambient: '#3c0c26' } },
  // v21: розширення всесвіту 9→13 — дві галактики ВГОРУ і дві ВНИЗ (порожнеча над і під площиною)
  // v31: Війну (Беллум) і Логіку (матричний дощ) перенесено ДАЛЕКО ВНИЗ,
  // під площину галактик: зі старту їх не видно, туманності більше не
  // перекривають сусідок, і між собою вони за ~26 тис. од.
  { index: 9,  id: 'war',       name: 'WAR EMBER',   sub: 'Гарячий фронт',     center: [5200.0, -4500.0, -6100.0],  radius: 1200,
    palette: { fog: '#170503', nebA: '#ff7a1e', nebB: '#93180a', star: '#ffd0a8', light: '#ff9a5e', accent: '#ff5522', ambient: '#4a0e04' } },
  { index: 10, id: 'logic',     name: 'LOGIC GRID',  sub: 'Мережа алгоритмів', center: [-7300.0, -6500.0, 1900.0],  radius: 1200,
    palette: { fog: '#02140c', nebA: '#39ff6e', nebB: '#0a8a4a', star: '#d2ffe0', light: '#7cffb8', accent: '#22ff88', ambient: '#06331e' } },
  { index: 11, id: 'carpatia',  name: 'CARPATHIA',   sub: 'Ліс і гори',        center: [2300.0, -3100.0, 2400.0],  radius: 1200,
    palette: { fog: '#0a1410', nebA: '#5e9a6e', nebB: '#2e5a42', star: '#e2ffd9', light: '#a8e8c0', accent: '#68d8a0', ambient: '#123824' } },
  { index: 12, id: 'silentium', name: 'SILENTIUM',   sub: 'Архів тиші',        center: [-900.0, -4800.0, -1700.0], radius: 1200,
    palette: { fog: '#0c0d13', nebA: '#8e9ab8', nebB: '#3e4662', star: '#ffffff', light: '#c8d2e8', accent: '#9aa8c8', ambient: '#232838' } },
];

const SPAWN_RAW = { position: [-423.3, 124.5, -845.4], look_at: [-635.0, -62.2, -1953.4] };

// --------------------------------------------------
// РОЗШИРЕННЯ ВСЕСВІТУ v3→v5: галактики розсунуто ×1.7,
// мандри між світами довші — космос великий і порожній,
// як і має бути для повільних кінематографічних подорожей.
// v5: ще ширший розліт — щоб нові візуальні елементи
// (туманності за планетами, наднова, пульсар, червоні гіганти,
// комети) не кучкувались, а дихали простором.
// (до побудови PLANETS — щоб уся сцена була узгоджена)
// --------------------------------------------------
export const WORLD_SCALE = 1.7;
for (const _z of SPACE_ZONES) {
  _z.center[0] *= WORLD_SCALE; _z.center[1] *= WORLD_SCALE; _z.center[2] *= WORLD_SCALE;
  _z.radius *= WORLD_SCALE;
}
export const SPAWN = {
  position: SPAWN_RAW.position.map(c => c * WORLD_SCALE),
  look_at: SPAWN_RAW.look_at.map(c => c * WORLD_SCALE),
};

// ------------------------------------------------------------
// ФРАКЦІЇ (кольори — з галереї «Космічні фракції»)
// ------------------------------------------------------------
export const FACTIONS = {
  'Терранський Союз':    { color: '#7ce0ff', desc: 'Людські колонії. Мета — повернутись додому й відновити зв’язок із Землею.' },
  'Орбітальний Синдикат':{ color: '#ffc27c', desc: 'Торгова федерація. Контролює маршрути, ринки й рідкісні ресурси.' },
  'Старійшини':          { color: '#8ef2a8', desc: 'Давня цивілізація, що створила Нексус. Береже технології мережі.' },
  'Драксійська Імперія': { color: '#ff7869', desc: 'Мілітаристи. Полюють на Зоряні Ключі й панування над Нексусом.' },
  'Дослідницький Альянс':{ color: '#9fdcff', desc: 'Вчені крижаного фронтира. Архіви, зразки, експедиції.' },
  'Пірати Пустоти':      { color: '#ff5a4e', desc: 'Незалежні флотилії. Рейди, контрабанда, сховища.' },
  'Давній Орден':        { color: '#ffdf8e', desc: 'Спадкоємці Старійшин. Храми, архіви, дипломатія.' },
  'Орден Вимірів':       { color: '#c99aff', desc: 'Хранителі зламаних просторів. Досліджують Фрактуру.' },
  'Штаб Нексуса':        { color: '#ffd76e', desc: 'Останні сили мережі Нексус біля Ядра.' },
  'НАСА':                { color: '#fc6d26', desc: 'Агентство старої Землі. Офіційно — за повернення додому. Неофіційно — перехоплює дані Нексуса, вербує пілотів і ховає свої бази по всьому всесвіту.' },
};

// v21: сторони міської війни в галактиці Беллум (js/war.js)
export const WAR_TEAMS = {
  A: { name: 'ЗАЛІЗНИЙ ЛЕГІОН',  color: '#ff5a4e', faction: 'Драксійська Імперія', side: 'наступ' },
  B: { name: 'ПІРАТИ ПУСТОТИ',   color: '#ffc86e', faction: 'Пірати Пустоти',      side: 'оборона' },
};

// ------------------------------------------------------------
// 9 ГАЛАКТИК — колір, газ, туманності
// palette: nebA/nebB/nebC — шари газу, star — колір зір, sun — колір місцевого сонця
// ------------------------------------------------------------
export const GALAXIES = [
  // zone — назва зони SPACE_ZONES; галактика живе у своїй зоні й носить ЇЇ палітру
  { id: 'vesper',   name: 'ВЕСПЕР',   tag: 'Перший сигнал',  chapter: 'I',   zone: 0, palette: SPACE_ZONES[0].palette,
    mainTex: '2k_jupiter.jpg',  mainR: 104, mainHueA: 18,  mainHueB: 42,  mainBanded: true },
  { id: 'obscura',  name: 'ОБСКУРА',  tag: 'Спостерігач',    chapter: 'VI',  zone: 1, palette: SPACE_ZONES[1].palette,
    mainTex: '2k_mercury.jpg',  mainR: 74,  mainHueA: 288, mainHueB: 320, mainBanded: false },
  { id: 'verdant',  name: 'ВЕРДАНТ',  tag: 'Живий світ',     chapter: 'III', zone: 2, palette: SPACE_ZONES[2].palette,
    mainTex: null,              mainR: 88,  mainHueA: 152, mainHueB: 178, mainBanded: false },
  { id: 'cryon',    name: 'КРІОН',    tag: 'Крижаний архів', chapter: 'V',   zone: 3, palette: SPACE_ZONES[3].palette,
    mainTex: '2k_neptune.jpg',  mainR: 88,  mainHueA: 205, mainHueB: 225, mainBanded: false },
  { id: 'inferno',  name: 'ІНФЕРНО',  tag: 'Імперія',        chapter: 'IV',  zone: 4, palette: SPACE_ZONES[4].palette,
    mainTex: '2k_mars.jpg',     mainR: 66,  mainHueA: 352, mainHueB: 12,  mainBanded: false },
  { id: 'celestia', name: 'ЦЕЛЕСТІЯ', tag: 'Старійшини',     chapter: 'VII', zone: 5, palette: SPACE_ZONES[5].palette,
    mainTex: null,              mainR: 116, mainHueA: 220, mainHueB: 230, mainBanded: false },
  { id: 'solaris',  name: 'СОЛАРИС',  tag: 'Золота війна',   chapter: 'II',  zone: 6, palette: SPACE_ZONES[6].palette,
    mainTex: '2k_saturn.jpg',   mainR: 92,  mainHueA: 40,  mainHueB: 55,  mainBanded: true },
  { id: 'origin',   name: 'ОРІДЖИН',  tag: 'Нексус',         chapter: 'IX',  zone: 7, palette: SPACE_ZONES[7].palette,
    mainTex: '2k_earth_daymap.jpg', mainR: 70, mainHueA: 190, mainHueB: 210, mainBanded: false },
  { id: 'fractura', name: 'ФРАКТУРА', tag: 'Розлом',         chapter: 'VIII', zone: 8, palette: SPACE_ZONES[8].palette,
    mainTex: '2k_venus_atmosphere.jpg', mainR: 76, mainHueA: 330, mainHueB: 350, mainBanded: false },
  // v21: галактики розширення — вгору (Війна, Логіка) і вниз (Карпатія, Силленціум)
  { id: 'bellum',    name: 'БЕЛЛУМ',    tag: 'Війна',         chapter: 'X',    zone: 9, palette: SPACE_ZONES[9].palette,
    mainTex: '2k_venus_atmosphere.jpg', mainR: 70, mainHueA: 8,   mainHueB: 28,  mainBanded: false },
  { id: 'logica',    name: 'ЛОГІКА',    tag: 'Мова машин',    chapter: 'XI',   zone: 10, palette: SPACE_ZONES[10].palette,
    mainTex: '2k_mercury.jpg',  mainR: 74,  mainHueA: 130, mainHueB: 160, mainBanded: false },
  { id: 'carpatia',  name: 'КАРПАТІЯ',  tag: 'Ліс і гори',    chapter: 'XII',  zone: 11, palette: SPACE_ZONES[11].palette,
    mainTex: null,              mainR: 90,  mainHueA: 118, mainHueB: 142, mainBanded: false },
  { id: 'silentium', name: 'СИЛЕНЦІУМ', tag: 'Архів тиші',    chapter: 'XIII', zone: 12, palette: SPACE_ZONES[12].palette,
    mainTex: '2k_moon.jpg',     mainR: 82,  mainHueA: 222, mainHueB: 245, mainBanded: false },
];

// палітра галактики = палітра її зони космосу (наші кольори SPACE-STUDIES)
export function zoneOf(gal) { return SPACE_ZONES[typeof gal === 'number' ? gal : gal.zone]; }

// ------------------------------------------------------------
// ТИПИ СВІТІВ — біоми ізометрії, сети будівель, пропси, ціни
// set — пул категорій bld_<cat>_i.png; props — спрайти декору
// ------------------------------------------------------------
export const TYPE_DEF = {
  terran: {
    tint: '#d6ecff', emissive: 0.14, rMin: 30, rMax: 38,
    biome: { groundA: '#3e7c3a', groundB: '#2f6330', rock: '#5a6b4a', decor: '#7fce5e', hazard: '#1c5f9e', hazardName: 'вода' },
    set: ['khrus', 'panel9', 'moderna', 'shop1', 'market', 'school', 'admin3', 'tower16'],
    props: ['tree_o', 'tree_o2', 'tree_chestnut', 'bush', 'lamp', 'bench_r', 'fountain', 'crate', 'flowerbed'],
    mult: { crystal: 1.0, metal: 1.0, medkit: 1.0, fuel: 1.0, chip: 1.0, battery: 1.0 },
  },
  desert: {
    tint: '#ffcf9e', emissive: 0.15, rMin: 26, rMax: 34,
    biome: { groundA: '#a89468', groundB: '#8f7c54', rock: '#6e5e40', decor: '#e8c27c', hazard: '#c96a1e', hazardName: 'піщаний вихор' },
    set: ['solom_stal', 'stalin', 'zhek', 'shop1', 'kpi_block', 'khrus'],   // v10: без плоских фабрик factory/factory2
    props: ['mtn_rock', 'mtn_rock2', 'tank', 'crate2', 'container_r', 'lamp_b', 'fpipe_h', 'antenna'],
    mult: { crystal: 0.8, metal: 0.7, medkit: 1.25, fuel: 1.2, chip: 1.15, battery: 1.0 },
  },
  ocean: {
    tint: '#bfe0ff', emissive: 0.18, rMin: 28, rMax: 36,
    biome: { groundA: '#3a7a5e', groundB: '#2c614c', rock: '#4e6e5e', decor: '#7fe0c8', hazard: '#10406e', hazardName: 'глибина' },
    set: ['dacha1', 'pech_villa', 'old_manor', 'stalin', 'shop2', 'moderna'],
    props: ['tree_willow', 'tree_park', 'bush', 'boat_row', 'boat_fish', 'buoy', 'pier_w', 'fence_park'],
    mult: { crystal: 1.1, metal: 0.9, medkit: 1.1, fuel: 1.0, chip: 1.0, battery: 1.05 },
  },
  ice: {
    tint: '#d8f2ff', emissive: 0.2, rMin: 26, rMax: 34,
    biome: { groundA: '#9ec8e8', groundB: '#7fb2d8', rock: '#5a88a8', decor: '#e8f8ff', hazard: '#2e86c9', hazardName: 'крижана щілина' },
    set: ['panel9b', 'khrus3', 'glass', 'stalin', 'khrus', 'clinic'],   // v10: без плоского cool_b (купол зі скріна)
    props: ['mtn_rock3', 'pine', 'mtn_rock', 'lamp', 'barric_win', 'crate'],
    mult: { crystal: 0.65, metal: 1.0, medkit: 1.2, fuel: 0.8, chip: 1.1, battery: 0.85 },
  },
  volcanic: {
    tint: '#ffab84', emissive: 0.22, rMin: 24, rMax: 32,
    biome: { groundA: '#5c3527', groundB: '#46251a', rock: '#331a12', decor: '#ff7a3a', hazard: '#ff5a1e', hazardName: 'лава' },
    set: ['solom_stal', 'kpi_block', 'zhek', 'shop1', 'left_panel'],   // v19: сет синхронізовано з папкою iso
    props: ['chimney', 'tank', 'fmachine', 'fboiler', 'fpipe_valve', 'crate3', 'container_r', 'mtn_rock2'],
    mult: { crystal: 1.3, metal: 1.35, medkit: 0.85, fuel: 1.25, chip: 1.1, battery: 1.2 },
  },
  jungle: {
    tint: '#c2f0c8', emissive: 0.16, rMin: 28, rMax: 36,
    biome: { groundA: '#2e6e3a', groundB: '#22582c', rock: '#3e5e3a', decor: '#a8ff6e', hazard: '#7e2ea0', hazardName: 'спори в повітрі' },
    set: ['dacha1', 'pech_villa', 'old_manor', 'attic', 'shop2', 'market'],
    props: ['tree_o', 'pine', 'tree_lime', 'tree_willow', 'bush', 'bush', 'flowerbed', 'fence_park'],
    mult: { crystal: 1.0, metal: 0.85, medkit: 1.3, fuel: 0.95, chip: 0.9, battery: 1.0 },
  },
  rocky: {
    tint: '#d8c8b8', emissive: 0.12, rMin: 22, rMax: 30,
    biome: { groundA: '#8a7a68', groundB: '#6e6254', rock: '#4e4438', decor: '#a89878', hazard: null, hazardName: '' },
    set: ['solom_stal', 'stalin', 'zhek', 'shop1', 'rinok', 'khrus3'],   // v10: без плоских фабрик
    props: ['mtn_rock', 'mtn_rock2', 'mtn_rock3', 'cone', 'pallet_r', 'planks_r', 'crate'],
    mult: { crystal: 0.9, metal: 1.4, medkit: 1.0, fuel: 0.9, chip: 0.9, battery: 1.0 },
  },
  toxic: {
    tint: '#d8e88a', emissive: 0.2, rMin: 24, rMax: 32,
    biome: { groundA: '#6e7a3a', groundB: '#55622c', rock: '#3e441e', decor: '#d8f06e', hazard: '#9ec41e', hazardName: 'кислотний туман' },
    set: ['solom_stal', 'kpi_block', 'zhek', 'shop1', 'left_panel'],   // v19: сет синхронізовано з папкою iso
    props: ['chimney', 'fpipe_h', 'fpipe_valve', 'tank', 'dumpster', 'barric_door', 'mtn_rock'],
    mult: { crystal: 1.15, metal: 1.1, medkit: 1.45, fuel: 1.1, chip: 1.0, battery: 1.1 },
  },
  crystal: {
    tint: '#d0c2ff', emissive: 0.3, rMin: 22, rMax: 30,
    biome: { groundA: '#5e4e8e', groundB: '#483a72', rock: '#342a56', decor: '#b88aff', hazard: '#7e3aff', hazardName: 'енергетичне поле' },
    set: ['glass', 'moderna', 'admin4', 'holos_tower', 'kpi_block', 'buscenter'],   // v19: сет синхронізовано з папкою iso
    props: ['bcolumn', 'light_d', 'bpipe', 'mtn_rock2', 'antenna'],
    mult: { crystal: 1.5, metal: 0.9, medkit: 1.0, fuel: 1.0, chip: 1.2, battery: 1.3 },
  },
  gas: {
    tint: '#ffd9a6', emissive: 0.14, rMin: 40, rMax: 52,
    biome: { groundA: '#8a6a48', groundB: '#6e5338', rock: '#4e3a26', decor: '#ffcf8a', hazard: 'void', hazardName: 'пропасть' },
    set: ['solom_stal', 'zhek', 'shop1', 'kpi_block', 'stalin'],   // v10: без плоских фабрик і cool_b
    props: ['antenna', 'bpipe', 'fbox', 'crate2', 'tank', 'barr_s'],
    mult: { crystal: 0.75, metal: 1.5, medkit: 1.4, fuel: 0.9, chip: 0.85, battery: 0.8 },
  },
  anomaly: {
    tint: '#b0a0e8', emissive: 0.3, rMin: 22, rMax: 30,
    biome: { groundA: '#3a3a6e', groundB: '#2a2a54', rock: '#1e1e42', decor: '#8a7aff', hazard: '#4a1ea8', hazardName: 'розлом' },
    set: ['hist2', 'admin4', 'old_manor', 'glass'],
    props: ['bcolumn', 'bpipe', 'light_d', 'mtn_rock3', 'antenna', 'lamp_b'],
    mult: { crystal: 1.35, metal: 1.0, medkit: 1.15, fuel: 1.0, chip: 1.4, battery: 1.15 },
  },
  ancient: {
    tint: '#f2e2b8', emissive: 0.2, rMin: 26, rMax: 34,
    biome: { groundA: '#a89868', groundB: '#8e7e50', rock: '#6e5e38', decor: '#ffe9a0', hazard: '#3a6e9e', hazardName: 'стародавня пастка' },
    set: ['hist2', 'hist3', 'old_manor', 'khres_grand', 'podil_merch', 'hist2b'],
    props: ['tree_park', 'fountain', 'flowerbed', 'park_lamp', 'bcolumn', 'park_gate', 'mtn_rock'],
    mult: { crystal: 1.2, metal: 0.8, medkit: 1.0, fuel: 1.0, chip: 1.3, battery: 1.0 },
  },
  artificial: {
    tint: '#cfe2f2', emissive: 0.26, rMin: 28, rMax: 36,
    biome: { groundA: '#5e6e7e', groundB: '#4a5866', rock: '#34404e', decor: '#7ce0ff', hazard: '#1e2e3e', hazardName: 'енергетичний канал' },
    set: ['glass', 'tower16', 'moderna', 'admin4', 'holos_tower', 'kpi_block'],   // v19: сет синхронізовано з папкою iso
    props: ['lamp_b', 'light_d', 'bcolumn', 'bpipe', 'antenna', 'crate3'],
    mult: { crystal: 1.1, metal: 1.2, medkit: 1.0, fuel: 0.9, chip: 1.45, battery: 1.2 },
  },
  military: {
    tint: '#e8b8a8', emissive: 0.14, rMin: 24, rMax: 32,
    biome: { groundA: '#6e5a4a', groundB: '#584638', rock: '#3e3026', decor: '#c98a5e', hazard: '#c94a1e', hazardName: 'мінне поле' },
    // v26: руїни війни — зруйновані панельки, цегла, вежі, бункери,
    // заводи-згарища, церква зі зламаним куполом (Беллум та всі військові світи)
    set: ['ruin1', 'ruin2', 'ruin3', 'bunker', 'wfac', 'church_r', 'kpi_block', 'stalin', 'solom_stal'],
    props: ['war_tank', 'war_tank_wreck', 'war_apc', 'war_truck', 'war_sandbag', 'war_hedgehog', 'war_check', 'war_block', 'war_rubble', 'war_pole', 'war_stop', 'war_ammo', 'war_tower', 'war_board', 'war_deadtree', 'barric_win', 'barric_win2', 'cone', 'barr_s'],
    mult: { crystal: 0.85, metal: 1.3, medkit: 1.2, fuel: 1.15, chip: 0.95, battery: 1.25 },
  },
  trade: {
    tint: '#ffe2b8', emissive: 0.18, rMin: 28, rMax: 36,
    biome: { groundA: '#c9a95c', groundB: '#a8894a', rock: '#7c6432', decor: '#ffe9a0', hazard: null, hazardName: '' },
    set: ['shop1', 'shop2', 'market', 'mall', 'rinok', 'podil_merch', 'moderna'],   // v19: сет синхронізовано з папкою iso
    props: ['lamp', 'bench_r', 'awning_r', 'crate', 'crate2', 'crate3', 'container_r', 'fountain', 'lamp_b'],
    mult: { crystal: 0.95, metal: 0.95, medkit: 0.95, fuel: 0.85, chip: 0.85, battery: 0.9 },
  },
  // v21: альпійський біом — Карпатія: смереки, хребти, села в долинах
  // v22: гущавня й сільський антураж — паркан, гойдалка, паркова брама,
  // дерева-символи Карпат; місто будує iso.js як ГІРСЬКЕ СЕЛО (village)
  alpine: {
    tint: '#d2ecdd', emissive: 0.12, rMin: 26, rMax: 34,
    biome: { groundA: '#3e6e42', groundB: '#31592f', rock: '#5e6e72', decor: '#8ece7e', hazard: '#2e6e8e', hazardName: 'гірська річка' },
    set: ['dacha1', 'pech_villa', 'old_manor', 'shop2', 'stalin', 'khrus'],
    props: ['pine', 'tree_o', 'tree_o2', 'tree_willow', 'tree_lime', 'tree_park', 'bush', 'mtn_rock', 'mtn_rock2', 'lamp_b', 'fence_park', 'fence', 'playground', 'park_gate', 'bench_r'],
    mult: { crystal: 0.9, metal: 0.9, medkit: 1.2, fuel: 1.0, chip: 1.0, battery: 1.1 },
  },
  // v24: біом АЛГОРИТМІВ — Логіка: графітові вежі з неоновими формулами,
  // місто будує iso.js у СТИЛІ МАТРИЦІ (пул algo + нео-сет neo_algo_*)
  algorithm: {
    tint: '#93a896', emissive: 0.24, rMin: 26, rMax: 36,
    biome: { groundA: '#2e3e34', groundB: '#24322a', rock: '#3e4e46', decor: '#4aff9e', hazard: '#1e7e4e', hazardName: 'енергетичний канал' },
    set: ['algo', 'glass', 'moderna', 'admin4', 'holos_tower'],
    props: ['tree_o', 'tree_park', 'bush', 'lamp_b', 'light_d', 'bcolumn', 'antenna', 'fscreen', 'bench_r', 'flowerbed'],
    mult: { crystal: 1.1, metal: 1.0, medkit: 1.0, fuel: 1.0, chip: 1.6, battery: 1.35 },
  },
};

// ------------------------------------------------------------
// 54 СВІТИ + ПРИХОВАНА ЗЕМЛЯ
// [id, name, type, orbit, angle, y, r, station, chief, trader, desc]
// main — головна планета галактики
// ------------------------------------------------------------
const WORLD_ROWS = [
  // I ВЕСПЕР
  { g: 'vesper', id: 'vesper_nova', name: 'НОВА ПРАЙМ', type: 'terran', main: true, orbit: 900, angle: 0.5, y: 40, r: 38,
    station: 'База Висадка', chief: 'Командир Роуен', trader: 'Квартирмайстер Іра',
    desc: 'Перше людське поселення у Всесвіті. Штаб рейнджерів і точка відліку Легенди.', tex: '2k_earth_daymap.jpg' },
  { g: 'vesper', id: 'vesper_aster', name: 'АСТЕР', type: 'rocky', orbit: 1450, angle: 1.7, y: -70, r: 24,
    station: 'Покинутий Порт', chief: 'Смотритель Дан', trader: 'Мародер Кіо',
    desc: 'Занедбана колонія. Коридори мовчать, вантажі лежать там, де їх кинули.' },
  { g: 'vesper', id: 'vesper_morra', name: 'МОРРА', type: 'desert', orbit: 1900, angle: 3.0, y: 90, r: 28,
    station: 'Шахтарський Рудник', chief: 'Бригадир Орн', trader: 'Торгівець Гасс',
    desc: 'Пустельний видобувний світ Синдикату. Дешеві метали, дороги — з пилу.', quest: 'sq_morra', beacon: 'Сигнальний пост Морри' },
  { g: 'vesper', id: 'vesper_velis', name: 'ВЕЛІС', type: 'ocean', orbit: 1300, angle: 4.3, y: -110, r: 30,
    station: 'Плавучі Доки', chief: 'Адмірал Тесс', trader: 'Купець Ліман',
    desc: 'Океанічна планета. Міста стоять на понтоках, риба світиться вночі.' },
  { g: 'vesper', id: 'vesper_kharon', name: 'ХАРОН', type: 'ancient', orbit: 1750, angle: 5.4, y: 120, r: 27,
    station: 'Руїни Хэрона', chief: 'Археолог Майя', trader: 'Антиквар Сет',
    desc: 'Давні руїни Старійшин. Саме тут спить перший Зоряний Ключ.', beacon: 'Врата Хэрона' },
  { g: 'vesper', id: 'vesper_nox', name: 'НОКС', type: 'anomaly', orbit: 2100, angle: 0.9, y: -40, r: 23,
    station: 'Станція Спостереження', chief: 'Оракул Вейл', trader: 'Тінь Маро',
    desc: 'Світ-аномалія. Час тут тече вбік, а сигнал іде звідусіль і нізвідки.' },

  // II СОЛАРИС
  { g: 'solaris', id: 'solaris_aurelion', name: 'АУРЕЛІОН', type: 'trade', main: true, orbit: 950, angle: 2.2, y: -60, r: 34,
    station: 'Золотий Базар', chief: 'Магнат Оро', trader: 'Пріор Солай',
    desc: 'Торгова столиця Синдикату. Ціни тут блищать, як місцеве сонце.' },
  { g: 'solaris', id: 'solaris_ignis', name: 'ІГНІС', type: 'volcanic', orbit: 1500, angle: 3.6, y: 100, r: 27,
    station: 'Енергетичні Печі', chief: 'Наглядач Ксел', trader: 'Імперський скупник',
    desc: 'Вулканічна енергетика. Медпакети тут рятують життя щодня.', quest: 'sq_ignis' },
  { g: 'solaris', id: 'solaris_helion', name: 'ГЕЛІОН', type: 'desert', orbit: 1850, angle: 5.0, y: -90, r: 28,
    station: 'Сонячна Ферма', chief: 'Пріор Гелія', trader: 'Барахольник Джо',
    desc: 'Сонячна пустеля. Панелі до горизонту, вода — на вагу золота.' },
  { g: 'solaris', id: 'solaris_ceres', name: 'ЦЕРЕС', type: 'rocky', orbit: 1350, angle: 0.7, y: 60, r: 25,
    station: 'Мінеральний Двір', chief: 'Бригадир Юм', trader: 'Скупник Вад',
    desc: 'Мінеральне багатство Соляриса. Конвої часто губляться в піратських рейдах.' },
  { g: 'solaris', id: 'solaris_orbis', name: 'ОРБІС', type: 'trade', orbit: 1750, angle: 1.6, y: -30, r: 30,
    station: 'Кільцева Біржа', chief: 'Брокер Нає', trader: 'Торгівець Гасс',
    desc: 'Планета-ринок. Тут можна продати все, аж до власного корабля.', quest: 'sq_orbis' },
  { g: 'solaris', id: 'solaris_pyra', name: 'ПІРА', type: 'volcanic', orbit: 2050, angle: 4.0, y: 130, r: 26,
    station: 'Нестабільний Пост', chief: 'Начальник Фло', trader: 'Контрабандист Кіо',
    desc: 'Нестабільна зоряна зона. Приливні хвилі плазми — щогодини.' },

  // III ВЕРДАНТ
  { g: 'verdant', id: 'verdant_eden9', name: 'ЕДЕН-9', type: 'jungle', main: true, orbit: 900, angle: 3.8, y: 50, r: 34,
    station: 'Купольний Сад', chief: 'Дослідниця Флора', trader: 'Ботанік Рут',
    desc: 'Джунглі, що дихають. Купола міст приховують біологічні таємниці.' },
  { g: 'verdant', id: 'verdant_flora', name: 'ФЛОРА', type: 'jungle', orbit: 1400, angle: 5.1, y: -80, r: 27,
    station: 'Зеленава', chief: 'Лісничий Оак', trader: 'Травник Іва',
    desc: 'Джунглевий світ. Рослини тут шепочуть, якщо слухати довше.' },
  { g: 'verdant', id: 'verdant_mycel', name: 'МИЦЕЛЬ', type: 'jungle', orbit: 1800, angle: 0.3, y: 110, r: 26,
    station: 'Спорна Лабораторія', chief: 'Мікор Фунг', trader: 'Споролог Пень',
    desc: 'Грибний світ. Мережа міцелію старіша за будь-яку цивілізацію.' },
  { g: 'verdant', id: 'verdant_thalos', name: 'ТАЛОС', type: 'ocean', orbit: 1500, angle: 1.9, y: -120, r: 31,
    station: 'Підводні Вежі', chief: 'Гідролог Сніг', trader: 'Дайвер Кор',
    desc: 'Океанічна цивілізація. Вежі світяться крізь тисячу метрів води.', quest: 'sq_thalos' },
  { g: 'verdant', id: 'verdant_virex', name: 'ВІРЕКС', type: 'toxic', orbit: 1900, angle: 3.1, y: 80, r: 24,
    station: 'Карантинний Кордон', chief: 'Лікар Ксі', trader: 'Медбрат Уро',
    desc: 'Небезпечний біологічний світ. Карантин тримається на честі дронів.' },
  { g: 'verdant', id: 'verdant_sylva', name: 'СИЛЬВА', type: 'jungle', orbit: 2100, angle: 4.6, y: -50, r: 25,
    station: 'Дикий Аванпост', chief: 'Слідопит Гар', trader: 'Збирач Мох',
    desc: 'Дика природа без кінця. Тут навіть компас росте з дерева.' },

  // IV ІНФЕРНО
  { g: 'inferno', id: 'inferno_draxus', name: 'ДРАКСУС', type: 'volcanic', main: true, orbit: 950, angle: 5.6, y: -60, r: 35,
    station: 'Імперська Цитадель', chief: 'Генерал Дракс', trader: 'Зброяр Кров',
    desc: 'Серце Драксійської Імперії. Гарнізони, вежі, і жерло вулкана за палацом.' },
  { g: 'inferno', id: 'inferno_vulcan', name: 'ВУЛКАН', type: 'volcanic', orbit: 1500, angle: 0.9, y: 90, r: 28,
    station: 'Заводські Поля', chief: 'Майстер Ковад', trader: 'Скупник Шлак',
    desc: 'Індустріальний вулканічний світ. Імперія кує тут свої флоти.', quest: 'sq_vulcan' },
  // v28: sq_vulcan тепер існує в SIDE_QUESTS (раніше була мертва ссилка — NPC не мав діалогу)
  { g: 'inferno', id: 'inferno_scorn', name: 'СКОРН', type: 'military', orbit: 1850, angle: 2.3, y: -100, r: 27,
    station: 'Військова Фортеця', chief: 'Полковник Гейл', trader: 'Інтендант Стал',
    desc: 'Фортеця імперії. Радари, бараки, і жодної зайвої деталі декору.' },
  { g: 'inferno', id: 'inferno_mord', name: 'МОРД', type: 'rocky', orbit: 1400, angle: 3.7, y: 70, r: 24,
    station: 'Поле Битви', chief: 'Ветеран Кора', trader: 'Трофейщик Вольт',
    desc: 'Руїни минулих битв. Металошлами тут дорожчий за хліб.', quest: 'sq_mord' },
  { g: 'inferno', id: 'inferno_ashen', name: 'ЕШЕН', type: 'toxic', orbit: 1750, angle: 4.9, y: -40, r: 25,
    station: 'Попеляста Колонія', chief: 'Пріор Ір', trader: 'Зольник Прах',
    desc: 'Колонія попелу. Небо сіре, вантажівки білі, надії чорні.' },
  { g: 'inferno', id: 'inferno_rift', name: 'ТРІЩИНА', type: 'anomaly', orbit: 2050, angle: 1.3, y: 120, r: 23,
    station: 'Розвідвузол', chief: 'Провідник Тінь', trader: 'Торгівець Ір',
    desc: 'Простір тріскається тут по швах. Дрони губляться в повітрі.' },

  // V КРІОН
  { g: 'cryon', id: 'cryon_frostheim', name: 'ФРОСТХАЙМ', type: 'ice', main: true, orbit: 950, angle: 1.1, y: 60, r: 33,
    station: 'Крижана Столиця', chief: 'Гідролог Айс', trader: 'Купець Вітер',
    desc: 'Столиця крижаного фронтиру. Купола, льодосховища, гарячий чай.' },
  { g: 'cryon', id: 'cryon_glacis', name: 'ГЛАКІС', type: 'ice', orbit: 1500, angle: 2.5, y: -80, r: 26,
    station: 'Гірничий Крила', chief: 'Провідник Юр', trader: 'Льодоруб Кріс',
    desc: 'Змерзлі гори. Траншеї довбуть прямо в льодовику.' },
  { g: 'cryon', id: 'cryon_boreal', name: 'БОРЕАЛ', type: 'ice', orbit: 1800, angle: 3.9, y: 100, r: 28,
    station: 'Сніжне Місто', chief: 'Мер Бореал', trader: 'Крамниця Снігу',
    desc: 'Засніжена цивілізація. Ліхтарі горять цілодобово — ніч тут довга.' },
  { g: 'cryon', id: 'cryon_nival', name: 'НІВАЛ', type: 'ice', orbit: 1450, angle: 5.2, y: -50, r: 24,
    station: 'Льодова Станція', chief: 'Керівник Мару', trader: 'Полярник Зен',
    desc: 'Глетчеровий світ. Під кілометром льоду — стародавні коридори.' },
  { g: 'cryon', id: 'cryon_abyss', name: 'АБІС', type: 'ocean', orbit: 1900, angle: 0.5, y: -110, r: 26,
    station: 'Підльодний Порт', chief: 'Капітан Проруб', trader: 'Купець Вітер',
    desc: 'Океан під шаром льоду. Чим глибше — тим гучніше мовчання.' },
  { g: 'cryon', id: 'cryon_zero', name: 'ЗЕРО', type: 'artificial', orbit: 2100, angle: 2.0, y: 40, r: 25,
    station: 'Заморожена Станція', chief: 'Доктор Лін', trader: 'Інженер Юн',
    desc: 'Штучна станція вічного холоду. Архіви тут не тануть тисячоліттями.', quest: 'sq_zero', beacon: 'Крижаний Архів' },

  // VI ОБСКУРА
  { g: 'obscura', id: 'obscura_umbra', name: 'УМБРА', type: 'anomaly', main: true, orbit: 900, angle: 4.4, y: -70, r: 30,
    station: 'Тіньова Пристань', chief: 'Капітан Вух', trader: 'Контрабандист Кіо',
    desc: 'Столиця Піратів Пустоти. Лампи тут горять лише для своїх.' },
  { g: 'obscura', id: 'obscura_eclipse', name: 'ЕКЛІПС', type: 'anomaly', orbit: 1400, angle: 5.8, y: 80, r: 23,
    station: 'Пост Вимірювань', chief: 'Астроном Нуль', trader: 'Продавець Мла',
    desc: 'Вічна темрява. Зорі тут не сходили ні разу за всю історію.' },
  { g: 'obscura', id: 'obscura_phantom', name: 'ФАНТОМ', type: 'anomaly', orbit: 1750, angle: 1.0, y: -90, r: 22,
    station: 'Сигнальна Вежа', chief: 'Медіум Сон', trader: 'Пастір Ехо',
    desc: 'Тут бачать те, чого нема. Спостерігач дивиться звідси.' },
  { g: 'obscura', id: 'obscura_null', name: 'НУЛЬ', type: 'rocky', orbit: 1500, angle: 2.4, y: 60, r: 22,
    station: 'Порожній Дім', chief: 'Смотритель Пусто', trader: 'Оцінювач Мало',
    desc: 'Здається порожнім. Це не завжди так, і це не завжди добре.' },
  { g: 'obscura', id: 'obscura_echo', name: 'ЕХО', type: 'crystal', orbit: 1850, angle: 3.6, y: -40, r: 24,
    station: 'Ретранслятор', chief: 'Оператор Сигнал', trader: 'Тінь Маро',
    desc: 'Планета передає сигнал. Ніхто не знає — кому і чому саме тут.' },
  { g: 'obscura', id: 'obscura_vanta', name: 'ВАНТА', type: 'crystal', orbit: 2050, angle: 5.0, y: 110, r: 25,
    station: 'Гравітаційний Вузол', chief: 'Фізик Гравій', trader: 'Торгівець Вага',
    desc: 'Незвична гравітація. Третій Зоряний Ключ спить у її колисці.', beacon: 'Гравітаційні Врата' },

  // VII ЦЕЛЕСТІЯ
  { g: 'celestia', id: 'celestia_astraeum', name: 'АСТРЕУМ', type: 'ancient', main: true, orbit: 950, angle: 0.2, y: 50, r: 34,
    station: 'Золотий Престол', chief: 'Пріор Солай', trader: 'Літург Овен',
    desc: 'Світлива столиця Старійшин. Архітектура, що старше мови.' },
  { g: 'celestia', id: 'celestia_elysium', name: 'ЕЛІЗІУМ', type: 'artificial', orbit: 1500, angle: 1.5, y: -60, r: 30,
    station: 'Досконала Місто', chief: 'Архонт Сяйво', trader: 'Куратор Ясно',
    desc: 'Цивілізація, що досягла досконалості. І занудьгує від цього.', beacon: 'Врата Зору' },
  { g: 'celestia', id: 'celestia_solum', name: 'СОЛУМ', type: 'ancient', orbit: 1850, angle: 2.9, y: 90, r: 27,
    station: 'Давні Храми', chief: 'Жрець Тихо', trader: 'Паломник Амен',
    desc: 'Храмовий світ. Кожен камінь тут — сторінка втраченої книги.' },
  { g: 'celestia', id: 'celestia_lyra', name: 'ЛІРА', type: 'crystal', orbit: 1450, angle: 4.2, y: -100, r: 24,
    station: 'Акустична Вежа', chief: 'Композитор Тон', trader: 'Музикант Клав',
    desc: 'Планета звучить. Мости тут настроєні на лад вітру.' },
  { g: 'celestia', id: 'celestia_axiom', name: 'АКСІОМ', type: 'artificial', orbit: 1800, angle: 5.5, y: 70, r: 26,
    station: 'Дослідний Ринг', chief: 'Професор Аксі', trader: 'Лаборант Гіпо',
    desc: 'Наукова планета Ордена. Тут доводять навіть те, що очевидно.' },
  { g: 'celestia', id: 'celestia_seraph', name: 'СЕРАФ', type: 'ancient', orbit: 2050, angle: 1.0, y: -30, r: 25,
    station: 'Давній Архів', chief: 'Бібліотекар Сторіж', trader: 'Переписувач Чорнило',
    desc: 'Останній архів Старійшин. Четвертий Ключ лежить під престолом.', beacon: 'Архів Пам’яті' },

  // VIII ФРАКТУРА
  { g: 'fractura', id: 'fractura_paradox', name: 'ПАРАДОКС', type: 'anomaly', main: true, orbit: 900, angle: 2.8, y: -80, r: 30,
    station: 'Зламаний Рінг', chief: 'Провідник Стир', trader: 'Торгівець Вузол',
    desc: 'Столиця зламаних просторів. Тут схід одночасно захід і обидва — неправда.' },
  { g: 'fractura', id: 'fractura_split', name: 'СПЛІТ', type: 'rocky', orbit: 1450, angle: 4.1, y: 90, r: 24,
    station: 'Розколотий Порт', chief: 'Половинка Два', trader: 'Купець Ціле',
    desc: 'Світ, що розколовся. Половини досі сперечаються, чия orbita істинна.' },
  { g: 'fractura', id: 'fractura_mirror', name: 'МІРРОР', type: 'crystal', orbit: 1800, angle: 5.5, y: -100, r: 25,
    station: 'Дзеркальна Пристань', chief: 'Відблеск Перш', trader: 'Продавець Відлунь',
    desc: 'Альтернативні реальності. Твій двійник тут, і він не дуже ввічливий.' },
  { g: 'fractura', id: 'fractura_drift', name: 'ДРІФТ', type: 'anomaly', orbit: 1500, angle: 0.6, y: 60, r: 23,
    station: 'Дрейфуюча База', chief: 'Шкіпатель Хвиля', trader: 'Течією Товар',
    desc: 'Нестабільна орбіта. Мапу доводиться перемальовувати щоранку.' },
  { g: 'fractura', id: 'fractura_loop', name: 'ЛУП', type: 'anomaly', orbit: 1850, angle: 1.9, y: -50, r: 22,
    station: 'Кільце Часу', chief: 'Хронометрист Так', trader: 'Знову Так',
    desc: 'Повторюваний цикл часу. Ви вже були тут. І ще будете.' },
  { g: 'fractura', id: 'fractura_quasar', name: 'КВАЗАР', type: 'crystal', orbit: 2050, angle: 3.3, y: 110, r: 24,
    station: 'Джерело Аномалії', chief: 'Енергетик Пік', trader: 'Випромінювач Світло',
    desc: 'Аномалія-джерело. Звідси витікає вся дивогідь Фрактури.' },

  // IX ОРІДЖИН
  { g: 'origin', id: 'origin_prime', name: 'ОРІДЖИН ПРАЙМ', type: 'artificial', main: true, orbit: 850, angle: 6.0, y: -40, r: 36,
    station: 'Центр Нексуса', chief: 'Голос Нексуса', trader: 'Хранитель Ключів',
    desc: 'Центральний світ мережі Нексус. Фінальна точка великого шляху.', beacon: 'Ядро Нексуса' },
  { g: 'origin', id: 'origin_genesis', name: 'ГЕНЕЗИС', type: 'ancient', orbit: 1400, angle: 1.3, y: 80, r: 28,
    station: 'Давня Колонія', chief: 'Старійшина Еон', trader: 'Хранитель Минуле',
    desc: 'Перша колонія Нексуса. Врата ще пам’ятають відправлення.' },
  { g: 'origin', id: 'origin_ark', name: 'АРК', type: 'artificial', orbit: 1750, angle: 2.7, y: -90, r: 30,
    station: 'Ковчег-Станція', chief: 'Капітан Аркад', trader: 'Бортмайстер Рейс',
    desc: 'Космічний корабель розміром із планету. П’ятий Ключ у його машинному серці.', beacon: 'Машинне Ядро Арка' },
  { g: 'origin', id: 'origin_titan', name: 'ТІТАН', type: 'military', orbit: 1500, angle: 4.0, y: 100, r: 27,
    station: 'Останній Бастіон', chief: 'Командор Щит', trader: 'Квартирмайстер Стал',
    desc: 'Військова фортеця фінальної війни. Флоти збираються саме тут.' },
  { g: 'origin', id: 'origin_eden', name: 'ЕДЕН', type: 'terran', orbit: 1900, angle: 5.3, y: -60, r: 29,
    station: 'Штучний Рай', chief: 'Садівник Світ', trader: 'Прораб Мрія',
    desc: 'Штучний рай. Створений як пам’ять про світ, який не знайдено.' },
  { g: 'origin', id: 'origin_terranova', name: 'ТЕРРА НОВА', type: 'terran', orbit: 2100, angle: 0.8, y: 50, r: 31,
    station: 'Друга Земля', chief: 'Картограф Зоря', trader: 'Переселенець Надія',
    desc: 'Землеподібний світ на краю Оріджина. Шостий Ключ відкриває шлях додому.', beacon: 'Врата Терри' },

  // ================================================================
  // v21: РОЗШИРЕННЯ ВСЕСВІТУ 9→13 — глави X, XI, XII, XIII
  // ================================================================

  // X БЕЛЛУМ — галактика війни: вгору від площини
  { g: 'bellum', id: 'bellum_rupture', name: 'РОЗЛОМ', type: 'military', main: true, orbit: 900, angle: 0.6, y: 60, r: 32,
    station: 'Лінія Оборони', chief: 'Генерал Вир', trader: 'Квартирмайстер Залізо',
    desc: 'Планета, розламана навпіл. Між половинами — вогонь, і жодна сторона не пам’ятає, хто стрілянув першим.', quest: 'sq_rupture' },
  { g: 'bellum', id: 'bellum_front', name: 'ФРОНТ', type: 'military', orbit: 1400, angle: 2.2, y: -80, r: 26,
    station: 'Траншея-17', chief: 'Сержант Грім', trader: 'Мародер Пил',
    desc: 'Тут фронт — це професія. В окопах росте більше заліза, ніж трави.',
    // v28: фікс — sq_front («Прорив фронту») була недосяжна: у рядка не було поля quest
    quest: 'sq_front' },
  { g: 'bellum', id: 'bellum_ember', name: 'ЖАРОВА', type: 'volcanic', orbit: 1800, angle: 3.7, y: 90, r: 28,
    station: 'Гарнізон Згарища', chief: 'Майор Клепка', trader: 'Скупник Шлак',
    desc: 'Вулкани воюють самі. Гарнізон лише фіксує переможців.' },
  { g: 'bellum', id: 'bellum_scorch', name: 'ОПІКИ', type: 'desert', orbit: 1500, angle: 4.8, y: -60, r: 24,
    station: 'Пиловий Блокпост', chief: 'Капітан Барва', trader: 'Барига Руда',
    desc: 'Колишній курорт. Тепер сховище зброї під пісками.' },
  { g: 'bellum', id: 'bellum_veteran', name: 'ВЕТЕРАН', type: 'ancient', orbit: 2100, angle: 5.5, y: 40, r: 25,
    station: 'Меморіал Полів', chief: 'Старий Тихон', trader: 'Антиквар Сет',
    desc: 'Мертвий світ-пам’ятник. Імена на камені читають уголос — щоб чули з орбіти.', quest: 'sq_veteran' },

  // XI ЛОГІКА — галактика алгоритмів: вгору і вбік
  { g: 'logica', id: 'logica_prima', name: 'ПРАЙМ', type: 'algorithm', main: true, orbit: 900, angle: 1.1, y: 50, r: 33,
    station: 'Вузол Нуль', chief: 'Архіваріус IX', trader: 'Сортован Крізь',
    desc: 'Машини тут говорять мовою формул. Дощ із символів не вщухає з початку записів.', quest: 'sq_prima' },
  { g: 'logica', id: 'logica_oracle', name: 'ОРАКУЛ', type: 'ancient', orbit: 1400, angle: 2.6, y: -70, r: 27,
    station: 'Двері Питань', chief: 'Оракул Тета', trader: 'Ваговач Сума',
    desc: 'Двері відкриваються простими числами. Кожне неправильне натискання — мовчання ще на добу.', quest: 'sq_oracle' },
  { g: 'logica', id: 'logica_matrix', name: 'МАТРИЦЯ', type: 'algorithm', orbit: 1800, angle: 3.9, y: 90, r: 29,
    station: 'Потік-Один', chief: 'Куратор Нуль-Один', trader: 'Трендер Дельта',
    desc: 'Планета-обчислювач. Задачі тут не розв’язують — ними дихають.' },
  { g: 'logica', id: 'logica_zeros', name: 'НУЛІ', type: 'rocky', orbit: 1500, angle: 4.9, y: -50, r: 24,
    station: 'Дата-Могильник', chief: 'Хранитель Паритет', trader: 'Скупник Байт',
    desc: 'Сховище старих даних. Нулі важать більше, ніж здається.' },
  { g: 'logica', id: 'logica_theorem', name: 'ТЕОРЕМА', type: 'ice', orbit: 2100, angle: 0.4, y: 30, r: 25,
    station: 'Льодова Лема', chief: 'Професор Мира', trader: 'Асистент Довід',
    desc: 'Докази вмерзають у лід. Найкрасивіші — не завершені.', quest: 'sq_theorem' },

  // XII КАРПАТІЯ — ліс і гори: вниз від площини
  { g: 'carpatia', id: 'carpatia_verh', name: 'ВЕРХОВИНА', type: 'alpine', main: true, orbit: 900, angle: 0.9, y: 40, r: 31,
    station: 'Полонина Небо', chief: 'Толмач Данило', trader: 'Крайня Марічка',
    desc: 'Смуги хребтів, полонини й села в долинах. Колоністи з Землі зберегли рідні гори.', quest: 'sq_verh' },
  { g: 'carpatia', id: 'carpatia_hut', name: 'САДОБА', type: 'alpine', orbit: 1400, angle: 2.4, y: -60, r: 26,
    station: 'Гражда Садиба', chief: 'Кміть Орест', trader: 'Сировар Текля',
    desc: 'Села зі сотні дворів. Сир тут міняють на все — навіть на новини.' },
  { g: 'carpatia', id: 'carpatia_smereka', name: 'СМЕРЕКА', type: 'jungle', orbit: 1800, angle: 3.6, y: 80, r: 28,
    station: 'Лісний Кордон', chief: 'Лісовик Мокош', trader: 'Збирач Мох',
    desc: 'Смереки до неба. Хто зайшов у глибинний ліс — виходить із піснею.' },
  { g: 'carpatia', id: 'carpatia_tuman', name: 'ТУМАН', type: 'ocean', orbit: 1500, angle: 4.7, y: -90, r: 27,
    station: 'Озерний Дзвін', chief: 'Тримач Кажан', trader: 'Рибалка Відро',
    desc: 'Гірські озера в хмарах. Туман тут густіший за карту.' },
  { g: 'carpatia', id: 'carpatia_skarb', name: 'СКАРБ', type: 'ancient', orbit: 2100, angle: 5.8, y: 20, r: 25,
    station: 'Печера Ольха', chief: 'Опішняк Васуль', trader: 'Шукач Крайна',
    desc: 'У печерах сховані артефакти перших колоністів. Карта тут — пісня, а ключ — пісня.', quest: 'sq_skarb' },

  // XIII СИЛЕНЦІУМ — архів тиші: глибоко вниз, кільце монументів
  { g: 'silentium', id: 'silentium_monument', name: 'МОНУМЕНТ', type: 'ancient', main: true, orbit: 900, angle: 1.3, y: 30, r: 30,
    station: 'Кільце Архіву', chief: 'Архіваріус Тиша', trader: 'Реєстратор Полина',
    desc: 'Тринадцятий монумент на кільці мертвих світів. Він питає — і чекає правильного питання.', quest: 'sq_monument' },
  { g: 'silentium', id: 'silentium_echo', name: 'ВІДЛУННЯ', type: 'ancient', orbit: 1400, angle: 2.8, y: -60, r: 26,
    station: 'Зала Голосів', chief: 'Луна Перво', trader: 'Ехо-Майстер',
    desc: 'Тут повторюються події, які вже траплялись. І деякі, які ще ні.' },
  { g: 'silentium', id: 'silentium_lavanda', name: 'ЛАВАНДА', type: 'terran', orbit: 1800, angle: 3.8, y: 70, r: 28,
    station: 'Поля Спокою', chief: 'Садівниця Вета', trader: 'Олійник Квітка',
    desc: 'Планета фіолетових полів. Ніхто не знає, хто їх посадив. Мовчить — як і все тут.', quest: 'sq_lavanda' },
  { g: 'silentium', id: 'silentium_archive', name: 'АРХІВ', type: 'artificial', orbit: 1500, angle: 4.9, y: -40, r: 27,
    station: 'Стек Летопису', chief: 'Бібліотекар Ом', trader: 'Каталогізатор Індекс',
    desc: 'Сховище пам’яті про Загублену Землю. Стеки до горизонту, шлях — за алфавітом.' },
  { g: 'silentium', id: 'silentium_tisha', name: 'ТИША', type: 'rocky', orbit: 2100, angle: 0.7, y: 10, r: 24,
    station: 'Пост Останній', chief: 'Мовчун Сім', trader: 'Реєстратор Нуль',
    desc: 'Світ, де звук заборонений не законом, а повагою.' },
];

// Сонячні текстури для найбільш відповідних світів (Solar System Scope, CC BY 4.0)
const REAL_TEX = {
  vesper_nova: '2k_earth_daymap.jpg',
  vesper_morra: '2k_mars.jpg',
  vesper_velis: '2k_earth_daymap.jpg',
  vesper_nox: '2k_moon.jpg',
  solaris_pyra: '2k_venus_atmosphere.jpg',
  solaris_ignis: '2k_venus_atmosphere.jpg',
  solaris_helion: '2k_mars.jpg',
  solaris_aurelion: '2k_saturn.jpg',
  inferno_draxus: '2k_venus_atmosphere.jpg',
  cryon_frostheim: '2k_neptune.jpg',
  verdant_thalos: '2k_earth_daymap.jpg',
  origin_terranova: '2k_earth_daymap.jpg',
  origin_genesis: '2k_mars.jpg',
  obscura_echo: '2k_neptune.jpg',
  celestia_lyra: '2k_venus_atmosphere.jpg',
  fractura_mirror: '2k_venus_atmosphere.jpg',
};

// Біоми й сети для конкретних винятків (перевизначення типу)
const OVERRIDES = {
  vesper_nova: { station: 'Штаб LEGENDA' },
  origin_eden: { type: 'terran' },
};

// ------------------------------------------------------------
// ЗОРЯНІ КЛЮЧІ
// ------------------------------------------------------------
export const KEYS = [
  { id: 'k1', name: 'Зоряний Ключ I · НАВІГАЦІЯ', planet: 'vesper_kharon', color: '#ffd76e', desc: 'Відкриває перші давні врата. Знайдений у руїнах Херона.' },
  { id: 'k2', name: 'Зоряний Ключ II · ЗІР',       planet: 'celestia_elysium', color: '#7ce0ff', desc: 'Відкриває приховані світи й маршрути.' },
  { id: 'k3', name: 'Зоряний Ключ III · ГРАВІТАЦІЯ', planet: 'obscura_vanta', color: '#c99aff', desc: 'Керує просторовими аномаліями.' },
  { id: 'k4', name: 'Зоряний Ключ IV · ПАМ’ЯТЬ',  planet: 'celestia_seraph', color: '#8ef2a8', desc: 'Оживляє давні станції й архіви.' },
  { id: 'k5', name: 'Зоряний Ключ V · ОРІДЖИН',   planet: 'origin_ark', color: '#ff9a6e', desc: 'Розкриває історію Старійшин.' },
  { id: 'k6', name: 'Зоряний Ключ VI · ТЕРРА',    planet: 'origin_terranova', color: '#ff7eb0', desc: 'Відкриває координати Землі.' },
  // v21: тринадцятий ключ — нагорода Архіву Тиші (Силленціум)
  { id: 'k13', name: 'Зоряний Ключ XIII · ПЕРШОДЖЕРЕЛО', planet: 'silentium_monument', color: '#c8d2e8', desc: 'Ключ, якого не існувало. Архів Тиші віддає його тому, хто збере спогади всіх галактик.' },
];
export const EARTH_ID = 'earth_hidden';

// ------------------------------------------------------------
// РОЗШИРЕННЯ РЯДІВ У ПОВНІ ОБ'ЄКТИ ПЛАНЕТ
// ------------------------------------------------------------
// v30: ГАЛАКТИЧНИЙ СТИЛЬ СИЛЕНЦІУМУ — «МІСТО-АРХІВ».
// П'ять світів тринадцятої галактики більше не успадковують біоми
// типів — уся галактика одягнена в єдиний образ Архіву Тиші:
// сріблясто-сланцевий камінь, лавандові поля, монументальні колони,
// парки-меморіали й старі будівлі-стеки. hazardName — «поле тиші».
const GALAXY_STYLE = {
  silentium: {
    tint: '#c9d2ea', emissive: 0.18,
    biome: { groundA: '#928ea8', groundB: '#7c7894', rock: '#5c5876', decor: '#c0a8ee', hazard: '#3a2e62', hazardName: 'поле тиші' },
    set: ['hist2', 'hist2b', 'hist3', 'khres_grand', 'admin4', 'glass', 'holos_tower', 'moderna'],
    props: ['bcolumn', 'park_lamp', 'park_gate', 'fountain', 'flowerbed', 'tree_park', 'tree_o', 'antenna', 'light_d', 'bench_r', 'lamp_b'],
  },
};

function planetPosStatic(p) {
  const g = GALAXIES.find(x => x.id === p.g);
  if (!g) return { x: 0, y: p.y * 4, z: 0 };
  const z = SPACE_ZONES[g.zone];
  // головні світи позиціонує Environment (космос SPACE-STUDIES) — тут приблизно,
  // точні координати проставляються у space.init() зі збудованих тіл
  const orbit = p.main ? 1150 : (520 + Math.min(760, (p.orbit - 900) * 0.62));
  return { x: z.center[0] + Math.cos(p.angle) * orbit, y: p.y * 4 + z.center[1], z: z.center[2] + Math.sin(p.angle) * orbit };
}

export const PLANETS = WORLD_ROWS.map((row, i) => {
  const t = TYPE_DEF[(OVERRIDES[row.id] && OVERRIDES[row.id].type) || row.type] || TYPE_DEF.terran;
  const g = GALAXIES.find(x => x.id === row.g);
  // v30: галактичний стиль перекриває біом типу (Силентціум — місто-архів)
  const st = GALAXY_STYLE[row.g];
  const pos = planetPosStatic(row);
  const zone = g ? SPACE_ZONES[g.zone] : null;
  return {
    id: row.id, name: row.name, galaxy: row.g, main: !!row.main,
    type: (OVERRIDES[row.id] && OVERRIDES[row.id].type) || row.type,
    seed: 1000 + i * 77,
    orbit: row.orbit, angle: row.angle, y: row.y,
    // головні світи — великі тіла космосу SPACE-STUDIES (радіус зони-специфікації)
    r: row.main ? g.mainR : row.r,
    rings: false,                  // чистий космос SPACE-STUDIES — без штучних кілець
    moons: row.id === EARTH_ID ? 1 : (row.main ? ['vesper', 'solaris', 'inferno'].includes(row.g) ? 1 : 0 : 0),
    tex: row.main ? g.mainTex : (REAL_TEX[row.id] || null),
    // tint лишається біомним — ним тінтується ізометричний світ; космос тінтує зона
    tint: st ? st.tint : t.tint, emissive: st ? st.emissive : t.emissive,
    zone: g ? g.zone : null,
    biome: st ? st.biome : t.biome, set: st ? st.set : t.set, props: st ? st.props : t.props,
    faction: g ? {
      vesper: 'Терранський Союз', solaris: 'Орбітальний Синдикат', verdant: 'Старійшини',
      inferno: 'Драксійська Імперія', cryon: 'Дослідницький Альянс', obscura: 'Пірати Пустоти',
      celestia: 'Давній Орден', fractura: 'Орден Вимірів', origin: 'Штаб Нексуса',
      bellum: 'Драксійська Імперія', logica: 'Штаб Нексуса', carpatia: 'Терранський Союз', silentium: 'Старійшини',
    }[row.g] : 'Терранський Союз',
    danger: row.main ? 1 : (row.type === 'anomaly' || row.type === 'volcanic' ? 4 : (row.type === 'ice' || row.type === 'ocean' ? 2 : 3)),
    station: (OVERRIDES[row.id] && OVERRIDES[row.id].station) || row.station,
    chief: row.chief, trader: row.trader,
    quest: row.quest || null, beacon: row.beacon || null,
    desc: row.desc,
    mult: t.mult,
    pos,
  };
});

// Прихована Земля — окреме призначення поза дев'ятьма галактиками
PLANETS.push({
  id: EARTH_ID, name: 'ЗЕМЛЯ', galaxy: null, main: false, hidden: true,
  type: 'terran', seed: 777, orbit: 0, angle: 0, y: -5600 * WORLD_SCALE, r: 60,
  rings: false, moons: 1, tex: '2k_earth_daymap.jpg',
  tint: '#cfe8ff', emissive: 0.15,
  biome: TYPE_DEF.terran.biome, set: TYPE_DEF.terran.set, props: TYPE_DEF.terran.props,
  faction: 'Терранський Союз', danger: 0,
  station: 'Остання Присутність', chief: 'Слід Людства', trader: 'Старий Зв’язківець',
  quest: null, beacon: 'Оригінальне Ядро Нексуса',
  desc: 'Загублена колиска людства. Океани, материки, мертві міста й оригінальне ядро Нексуса.',
  mult: TYPE_DEF.terran.mult,
  pos: { x: 0, y: -5600 * WORLD_SCALE, z: 0 },
});

// Позиція з урахуванням живого сцени (мета-сумісність зі старим кодом)
export function galaxyCenter(gid) {
  const g = GALAXIES.find(x => x.id === gid);
  if (!g) return { x: 0, y: 0, z: 0 };
  const z = SPACE_ZONES[g.zone];
  return { x: z.center[0], y: z.center[1], z: z.center[2] };
}

export const ASTEROID_BELTS = [
  // кристалічні поля (замість полігонального каміння): світні скупчення кристалів
  { galaxy: 'vesper', orbit: 1780, angleA: 2.2, angleB: 4.0, count: 42, ySpread: 260, label: 'Кристали Веспера' },
  { galaxy: 'solaris', orbit: 1950, angleA: 0.4, angleB: 2.0, count: 40, ySpread: 240, label: 'Золоті Кристали' },
  { galaxy: 'inferno', orbit: 1870, angleA: 3.4, angleB: 5.2, count: 40, ySpread: 280, label: 'Багрові Осколки' },
  { galaxy: 'cryon', orbit: 1950, angleA: 4.6, angleB: 6.0, count: 38, ySpread: 220, label: 'Льодяні Призми' },
  { galaxy: 'obscura', orbit: 1740, angleA: 0.2, angleB: 2.4, count: 36, ySpread: 300, label: 'Фіолетові Голки' },
  // v21: осколки війни Беллума — уламки розламаних планет
  { galaxy: 'bellum', orbit: 1620, angleA: 0.6, angleB: 2.6, count: 46, ySpread: 320, label: 'Уламки Розлому' },
  { galaxy: 'bellum', orbit: 2050, angleA: 3.2, angleB: 5.4, count: 38, ySpread: 280, label: 'Прах Ветерана' },
  { galaxy: 'silentium', orbit: 1880, angleA: 1.0, angleB: 3.0, count: 34, ySpread: 240, label: 'Срібний Пил Архіву' },
];

// ------------------------------------------------------------
// ТОВАРИ / ЗБРОЯ / АПГРЕЙДИ (без змін — економіка лишається)
// ------------------------------------------------------------
export const GOODS = {
  crystal: { name: 'Енергетичні кристали', base: 120, coins: true, desc: 'Універсальне паливо технологій. Апгрейди корабля купуються за кристали.' },
  metal:   { name: 'Рідкісні метали',      base: 240, coins: true, desc: 'Корпусні сплави. Конструкційна сировина станцій.' },
  medkit:  { name: 'Медпакети',            base: 180, coins: true, desc: 'Польова медицина. Лікує рейнджера на поверхні.' },
  fuel:    { name: 'Паливні блоки',        base: 90,  coins: true, desc: '1 блок = +40 одиниць палива корабля.' },
  chip:    { name: 'Дата-чипи',            base: 300, coins: true, desc: 'Звірка даних. Дослідники платять щедро.' },
  battery: { name: 'Енергобатареї',        base: 60,  coins: true, desc: '1 батарея = повна перезарядка всієї зброї.' },
};
export const SELL_MULT = 0.72;

export const WEAPONS = {
  pistol:  { name: 'Рейнджерський пістолет', tier: 'ЗВИЧАЙНА', dmg: 25,  acc: 0.85, ammoMax: 12, range: 4.0, price: 0,    desc: 'Надійний напарник кожного рейнджера.' },
  rifle:   { name: 'Імпульсна гвинтівка',    tier: 'ЯКІСНА',   dmg: 40,  acc: 0.80, ammoMax: 24, range: 5.2, price: 900,  desc: 'Подвійні імпульси пробивають щити дронів.' },
  plasma:  { name: 'Плазмовий карабін',      tier: 'РІДКІСНА', dmg: 65,  acc: 0.75, ammoMax: 18, range: 6.2, price: 2200, desc: 'Перегріта плазма випаровує броню.' },
  rockets: { name: 'Ракетна установка',      tier: 'ЛЕГЕНДАРНА', dmg: 110, acc: 0.70, ammoMax: 6, range: 7.5, price: 4800, desc: 'Спадщина перших рейнджерів. Один постріл — один дрон.' },
};

export const UPGRADES = {
  engine: { name: 'Двигун',  desc: 'Швидкість і прискорення', costs: [200, 400, 600, 900, 1300], effect: l => `+${l * 18}% тяги` },
  tank:   { name: 'Паливний бак', desc: 'Запас палива', costs: [150, 300, 500, 800, 1200], effect: l => `${100 + l * 40} од. палива` },
  cargo:  { name: 'Вантажний трюм', desc: 'Місткість товарів', costs: [150, 350, 550, 850, 1250], effect: l => `${50 + l * 30} од. вантажу` },
  hull:   { name: 'Корпус', desc: 'Міцність корабля', costs: [200, 380, 600, 900, 1350], effect: l => `${100 + l * 40} од. корпусу` },
  shield: { name: 'Щит костюма', desc: 'Захист на поверхні планет', costs: [250, 450, 700, 1000, 1500], effect: l => `${100 + l * 15} од. щита` },
};

// ------------------------------------------------------------
// СЮЖЕТ — ГОЛОВНА ЛІНІЯ «ЗАГУБЛЕНА ЗЕМЛЯ» (9 глав, 6 ключів)
// ------------------------------------------------------------
export const MAIN_QUEST = [
  {
    id: 'm0', chapter: 'I · ВЕСПЕР', title: 'Перший сигнал',
    desc: 'Навігація LEGEND-01 ловить незнайому передачу: «ЗЕМЛЯ ІСНУЄ. НЕКСУС ПОЛАМАНО. ШІСТЬ КЛЮЧІВ. ДЕВ’ЯТЬ ГАЛАКТИК. ЗНАЙДІТЬ ОРІДЖИН». Приземліться на Новій Прайм і доповідьте командиру Роуену.',
    target: 'vesper_nova', npc: 'chief', verb: 'Доповісти командиру Роуену',
  },
  {
    id: 'm1', chapter: 'I · ВЕСПЕР', title: 'Перший Зоряний Ключ',
    desc: 'Сигнал вказує на руїни Херона у Веспері. Стародавні Врата Херона сховують Зоряний Ключ I — Навігацію. Планета: ХЕРОН (Веспер). Як дістатись: мапа [M] → Херон → «АВТОПІЛОТ», або R у космосі → список планет. На поверхні: ТЕЛЕФОН [P] → МІСЦЯ → МАРШРУТ до врат; у місті гуляє капітан — розпитайте перехожих [E], вони підкажуть район.',
    target: 'vesper_kharon', npc: 'beacon', verb: 'Просканувати Врата Херона',
  },
  {
    id: 'm2', chapter: 'II–VI · ДЕВ’ЯТЬ ГАЛАКТИК', title: 'Ключі II–IV',
    desc: 'Врата відкрили три координати. ЯК ЗНАЙТИ: відкрий мапу [M] — сюжетна ціль підсвічена золотим кільцем «СЮЖЕТНА ЦІЛЬ — ВРАТА». Лети автопілотом (кнопка на карті або R → вибір зі списку). Приземлись → ТЕЛЕФОН [P] → МІСЦЯ → МАРШРУТ до врат → скан [E]. У кожному місті перехожі підкажуть, де гуляє капітан — він розповість історію Врат.',
    target: null, need: 3, verb: 'Зібрати ключі (0/3)',
  },
  {
    id: 'm3', chapter: 'VII · ЦЕЛЕСТІЯ', title: 'Доповідь Старійшин',
    desc: 'Три ключі зібрано. Поверніться на Нову Прайм — командир Роуен зібрав дані Старійшин і знає, де шукати п’ятий ключ.',
    target: 'vesper_nova', npc: 'chief', verb: 'Доповісти командиру',
  },
  {
    id: 'm4', chapter: 'IX · ОРІДЖИН', title: 'Ключ Оріджина',
    desc: 'Координати вказують на Арк у галактиці Оріджин — корабель розміром із планету. Його машинне ядро тримає Зоряний Ключ V.',
    target: 'origin_ark', npc: 'beacon', verb: 'Активувати Машинне Ядро Арка',
  },
  {
    id: 'm5', chapter: 'IX · ОРІДЖИН', title: 'Ключ Терри',
    desc: 'Ядро Арка відкрило останню мапу шляхів. Зоряний Ключ VI — Терра — чекає на Вратах Терри на Тері Новій. Він покаже координати загубленої Землі.',
    target: 'origin_terranova', npc: 'beacon', verb: 'Активувати Врата Терри',
  },
  {
    id: 'm6', chapter: 'IX · ОРІДЖИН', title: 'Центр Нексуса',
    desc: 'Шість ключів в руках. Ядро Нексуса на Оріджині Прайм чекає остаточного рішення. Імперія збирає флоти. Виберіть майбутнє Всесвіту.',
    target: 'origin_prime', npc: 'beacon', verb: 'З’єднатися з Ядром Нексуса',
  },
  {
    id: 'm7', chapter: 'ФІНАЛ · ТЕРРА', title: 'Загублена Земля',
    desc: 'Координати Землі відкриті. Рейс крізь порожнечу до блакитної колиски людства. Приземліться — і завершіть Легенду.',
    target: EARTH_ID, npc: 'beacon', verb: 'Пристикуватись до Оригінального Ядра',
  },
  {
    id: 'm8', chapter: 'ЕПІЛОГ', title: 'ЛЕГЕНДА',
    desc: 'Земля знайдена, Нексус вирішено, ім’я внесено до Галактичного реєстру. ЛЕГЕНДА має обличчя. Дякуємо, що грали. Вільний політ, торгівля й полювання на піратів тривають.',
    target: null, verb: '',
  },
];

export const ENDINGS = [
  { id: 'home',    title: 'ПОВЕРНЕННЯ ДО ДОМУ',   desc: 'Легенд веде флоти Союзу до Землі. Людство повертається додому, і реєстр Нексуса вписує нову зоряну дорогу.' },
  { id: 'alliance',title: 'ОБ’ЄДНАНІ ГАЛАКТИКИ',  desc: 'Тринадцять галактик підписують Союзний Кодекс. Нексус стає мостом, а не зброєю.' },
  { id: 'master',  title: 'ВОЛОДАР НЕКСУСА',      desc: 'Легенд приймає керування мережею. Двері тринадцяти галактик відкриває одна рука.' },
  { id: 'destroy', title: 'ЗНИЩИТИ НЕКСУС',       desc: 'Мережу закрито назавжди. Ніхто більше не повторить війну Старійшин.' },
  { id: 'unknown', title: 'НЕВІДОМЕ',             desc: 'За дев’ятьма галактиками відкрились ще чотири шляхи — Війна, Логіка, Ліс і Тиша. Легенд іде всіма — і тринадцятим першим.' },
];

// Побічні завдання станцій (переприв’язані до нових світів)
export const SIDE_QUESTS = [
  { id: 'sq_morra',  planet: 'vesper_morra',  title: 'Кришталеве замовлення', giver: 'Торгівець Гасс', desc: 'Гасс платить за енергетичні кристали: принесіть 8 штук з астероїдних полів або видобутку.', need: 8, kind: 'deliver', item: 'crystal', reward: { coins: 400, crystals: 20 } },
  { id: 'sq_ignis',  planet: 'solaris_ignis', title: 'Медична місія',     giver: 'Наглядач Ксел', desc: 'На Енергетичних Печах бракує медицини. Доставте 3 медпакети наглядачу Кселу.', need: 3, kind: 'deliver', item: 'medkit', reward: { coins: 500, crystals: 15 } },
  { id: 'sq_orbis',  planet: 'solaris_orbis', title: 'Метал для біржі',   giver: 'Брокер Нає', desc: 'Кільцева Біржа будує новий ангар. Принесіть 6 одиниць рідкісних металів.', need: 6, kind: 'deliver', item: 'metal', reward: { coins: 450, crystals: 10 } },
  { id: 'sq_thalos', planet: 'verdant_thalos',title: 'Дані з глибини',    giver: 'Гідролог Сніг', desc: 'Підводні Вежі хочуть дата-чипи для сонара. Купіть 2 і віднесіть Снігу.', need: 2, kind: 'deliver', item: 'chip', reward: { coins: 700, crystals: 35 } },
  { id: 'sq_mord',   planet: 'inferno_mord',  title: 'Чистка секторів',   giver: 'Ветеран Кора', desc: 'Піратські дрони гніздяться у руїнах Морда. Знищіть 5 дронів.', need: 5, kind: 'kill', item: null, reward: { coins: 600, crystals: 25 } },
  // v28: sq_vulcan — відновлена лінія для inferno_vulcan (раніше рядок посилався на неіснуючий квест)
  { id: 'sq_vulcan', planet: 'inferno_vulcan', title: 'Заготовки імперії', giver: 'Майстер Ковад', desc: 'Заводи Вулкана стоять без металу: імперія кує флоти, а каравани не приходять. Принесіть майстру Коваду 6 одиниць металу — і ковадло загориться знову.', need: 6, kind: 'deliver', item: 'metal', reward: { coins: 750, crystals: 30 } },
  { id: 'sq_zero',   planet: 'cryon_zero',    title: 'Криогенні метали',  giver: 'Інженер Юн', desc: 'Заморожена Станція розвалюється. Принесіть інженеру Юну 4 одиниці металів.', need: 4, kind: 'deliver', item: 'metal', reward: { coins: 800, crystals: 30 } },
  // v21: квести розширення — Беллум, Логіка, Карпатія, Силленціум
  { id: 'sq_rupture', planet: 'bellum_rupture', title: 'Кров і пил',      giver: 'Генерал Вир', desc: 'Легіон і Пірати ділять Розлом. Оберіть бік у командира і знищіть 12 бійців ворога на вулицях міста.', need: 12, kind: 'kill', item: null, progLabel: 'Знищено бійців ворога', reward: { coins: 900, crystals: 40 } },
  // v26: квест прориву крізь обстріл — ракети, бомбардувальники, дрони
  { id: 'sq_front',  planet: 'bellum_front',  title: 'Прорив фронту',    giver: 'Сержант Грім', desc: 'Місто розрізане фронтом навпіл: ракети, бомбардувальники й дрони накривають обидві половини. Пройди крізь обстріл і дійди до командного пункту ворога — 3 прориви, і фронт вважатиме тебе своїм.', need: 3, kind: 'breakthrough', item: null, progLabel: 'Проривів зроблено', reward: { coins: 1100, crystals: 45 } },
  { id: 'sq_veteran', planet: 'bellum_veteran', title: 'Плити пам’яті',   giver: 'Старий Тихон', desc: 'Меморіал Полів потребує 6 одиниць металів на нові плити імен. Принесіть — імена чекатимуть вічно.', need: 6, kind: 'deliver', item: 'metal', reward: { coins: 650, crystals: 25 } },
  { id: 'sq_prima',   planet: 'logica_prima',   title: 'Мова формул',     giver: 'Архіваріус IX', desc: 'Вузол Нуль перекладає мову Нексуса. Принесіть 4 дата-чипи — Архів віддасть частину висновків.', need: 4, kind: 'deliver', item: 'chip', reward: { coins: 750, crystals: 35 } },
  { id: 'sq_oracle',  planet: 'logica_oracle',  title: 'Двері Питань',    giver: 'Оракул Тета', desc: 'Двері відкриваються числами. Розв’яжіть 3 задачі Оракула — і він віддасть фрагмент мови Нексуса.', need: 3, kind: 'math', item: null, progLabel: 'Задач розв’язано', reward: { coins: 900, crystals: 45 } },
  { id: 'sq_theorem', planet: 'logica_theorem', title: 'Льодова лема',    giver: 'Професор Мира', desc: 'Обчислення на ТЕОРЕМІ їдять заряди. Принесіть 5 батарей — і докази відтануть.', need: 5, kind: 'deliver', item: 'battery', reward: { coins: 700, crystals: 30 } },
  { id: 'sq_verh',    planet: 'carpatia_verh',  title: 'Полонина Небо',   giver: 'Толмач Данило', desc: 'На полонині гірські шторми. Принесіть 4 медпакети — пастухи збираються в гори.', need: 4, kind: 'deliver', item: 'medkit', reward: { coins: 600, crystals: 25 } },
  { id: 'sq_skarb',   planet: 'carpatia_skarb', title: 'Пісня печер',     giver: 'Опішняк Васуль', desc: 'Мародери тягнуть артефакти перших колоністів із печер Ольхи. Знищіть 6 мародерів — скарб лишиться в горах.', need: 6, kind: 'kill', item: null, progLabel: 'Знищено мародерів', reward: { coins: 850, crystals: 35 } },
  { id: 'sq_lavanda', planet: 'silentium_lavanda', title: 'Поля спокою',  giver: 'Садівниця Вета', desc: 'Лаванда світиться від сонячних батарей. Принесіть 3 кристали — і поля зацвітуть яскравіше.', need: 3, kind: 'deliver', item: 'crystal', reward: { coins: 800, crystals: 20 } },
  { id: 'sq_monument', planet: 'silentium_monument', title: 'Тринадцятий спогад', giver: 'Архіваріус Тиша', desc: 'Архів мовчить, бо його ніхто не питає. Зберіть 5 спогадів Силленціуму (Відлуння, Лаванда, Архів, Тиша, Монумент) — і Архів віддасть Ключ XIII.', need: 5, kind: 'memory', item: null, progLabel: 'Зібрано спогадів', reward: { coins: 1200, crystals: 50 } },
];

// Звання / підказки
export const RANKS = ['КАДЕТ', 'РЕЙНДЖЕР III', 'РЕЙНДЖЕР II', 'РЕЙНДЖЕР I', 'АС-РЕЙНДЖЕР', 'ВЕТЕРАН', 'ЛЕГЕНДА'];
export const xpForLevel = (lvl) => Math.round(120 * Math.pow(lvl, 1.35));

export const TIPS = [
  'Порада: галактична мапа [M] — виберіть галактику чіпом, потім планету.',
  'Порада: автопілот між галактиками коштує багато палива — тримайте бак повним.',
  'Порада: астероїдні поля приховують кристали — підлетіть і натисніть [E].',
  'Порада: паливо закінчується? Купуйте паливні блоки на будь-якій станції.',
  'Порада: у Обскурі краще не з’являтися без хорошої зброї — там пірати.',
  'Порада: кожна планета купує товари за своїми цінами — торгівля приносить монети.',
  'Порада: енергобатареї перезаряджають всю зброю до повного магазину.',
  'Порада: медпакет [X] лікує костюм на поверхні планети.',
  'Порада: шість старих Зоряних Ключів — шість світів зі Вратами: Херон, Елізіум, Ванта, Сераф, Арк, Терра Нова. Сьомий чекає в Архіві Тиші.',
  'Порада: музика — це альбом LAVANDA SPACE MUSIC. Інших звуків у LEGEND.SPACE немає.',
  'Порада: поселення на планетах різні — теранські квартали, шахти, храми, крижані станції.',
  'Порада: після фіналу на Оріджині Прайм відкриється Земля.',
];

// ============================================================
// ФЛОТ ЛЕГЕНДИ — кораблі дев'яти націй + НАСА.
// Моделі: Quaternius «Ultimate Spaceships» (CC0).
// stats — бонуси поверх апгрейдів: hull/fuel/cargo/engine/shield.
// nation — хто будує; tint — колір нації для фарби корпусу.
// ============================================================
export const NATION_TINT = {
  'Терранський Союз': '#bfe4f5',
  'Орбітальний Синдикат': '#ffcf8e',
  'Старійшини': '#a8f2c0',
  'Драксійська Імперія': '#ff9a8c',
  'Дослідницький Альянс': '#cfe8ff',
  'Пірати Пустоти': '#e88a80',
  'Давній Орден': '#ffe9ae',
  'Орден Вимірів': '#d8baff',
  'Штаб Нексуса': '#ffe38e',
  'НАСА': '#f2f4f8',
};

export const SHIPS = [
  { id: 'legend01',    model: null,          name: 'LEGEND-01',            nation: 'Терранський Союз', role: 'Рейнджерський багатоцільовик',
    price: 0, hull: 0, fuel: 0, cargo: 0, engine: 0, shield: 0,
    desc: 'Твій перший корабель. Нічого зайвого — але саме він почав цю Легенду.' },
  { id: 'bob',         model: 'Bob',         name: 'СКР-1 «БЛАГОДІЙ»',     nation: 'Терранський Союз', role: 'Розвідник',
    price: 2600, hull: 10, fuel: 30, cargo: 10, engine: 1, shield: 5,
    desc: 'Компактний розвідник Союзу. Економний, слухняний, завжди повертається.' },
  { id: 'spitfire',    model: 'Spitfire',    name: '«СПІТФАЙР MK-VII»',    nation: 'Терранський Союз', role: 'Винищувач',
    price: 4200, hull: 20, fuel: 10, cargo: 0, engine: 3, shield: 10,
    desc: 'Істребитель прикордонних патрулів. Швидкий, злий, з гарною історією.' },
  { id: 'challenger',  model: 'Challenger',  name: '«ЧЕЛЕНДЖЕР»',          nation: 'Орбітальний Синдикат', role: 'Кур\'єрський',
    price: 3600, hull: 15, fuel: 40, cargo: 25, engine: 2, shield: 0,
    desc: 'Улюбленець синдикатських кур\'єрів: бак довгий, трюм непрозорий для митниці.' },
  { id: 'dispatcher',  model: 'Dispatcher',  name: '«ДИСПЕТЧЕР»',          nation: 'Орбітальний Синдикат', role: 'Транспорт',
    price: 5400, hull: 35, fuel: 25, cargo: 45, engine: 1, shield: 5,
    desc: 'Малий вантажник Синдикату. Не найшвидший — зате борг вайперам вже виплачений.' },
  { id: 'executioner', model: 'Executioner', name: '«ЕКЗЕКУТОР»',          nation: 'Драксійська Імперія', role: 'Важкий крейсер',
    price: 7800, hull: 55, fuel: 15, cargo: 15, engine: 2, shield: 20,
    desc: 'Крейсер імперського флоту. Червоний корпус — не декор, це попередження.' },
  { id: 'imperial',    model: 'Imperial',    name: '«ІМПЕРІАЛ-ЛАНДЕР»',    nation: 'Драксійська Імперія', role: 'Десантний транспорт',
    price: 6600, hull: 45, fuel: 20, cargo: 35, engine: 1, shield: 15,
    desc: 'Возить війська і міжпланетний товар. Імперія не визнає різниці.' },
  { id: 'insurgent',   model: 'Insurgent',   name: '«ІНСУРГЕНТО»',         nation: 'Пірати Пустоти', role: 'Рейдер',
    price: 4900, hull: 25, fuel: 30, cargo: 20, engine: 3, shield: 5,
    desc: 'Рейдер Піратів Пустоти. Кажуть, у трюмі досі пахне пограбованим золотом.' },
  { id: 'striker',     model: 'Striker',     name: '«СТРАЙКЕР ДЕЛЬТА»',    nation: 'Пірати Пустоти', role: 'Перехоплювач',
    price: 3900, hull: 15, fuel: 20, cargo: 5, engine: 4, shield: 0,
    desc: 'Перехоплювач з паралельного ринку. Найшвидша річ, яку можна купити за монети.' },
  { id: 'omen',        model: 'Omen',        name: '«ОМЕН»',               nation: 'Дослідницький Альянс', role: 'Науковий',
    price: 5900, hull: 20, fuel: 45, cargo: 20, engine: 2, shield: 10,
    desc: 'Мобільна лабораторія Альянсу. Сенсори бачать крізь туманності — і трохи крізь час.' },
  { id: 'pancake',     model: 'Pancake',     name: '«ПАНКЕЙК»',            nation: 'Дослідницький Альянс', role: 'Планетарний',
    price: 3200, hull: 20, fuel: 20, cargo: 30, engine: 1, shield: 10,
    desc: 'Плоский, як млинець, і широкий, як щедрість. Ідеальний для поверхневих робіт.' },
  { id: 'zenith',      model: 'Zenith',      name: '«ЗЕНІТ-ПРАЙМ»',        nation: 'Давній Орден', role: 'Дипломатичний',
    price: 8800, hull: 40, fuel: 40, cargo: 25, engine: 3, shield: 25,
    desc: 'Флагман дипломатів Ордену. Золоті гравіювання — це мапа старих Врат.' },
  { id: 'artemis',     model: 'Artemis',     name: 'НАСА «АРТЕМІДА-9»',    nation: 'НАСА', role: 'Місцевий',
    price: 5200, hull: 20, fuel: 35, cargo: 15, engine: 2, shield: 15,
    desc: 'Біла з помаранчевим — кольори старої Землі. Агентство продає тільки своїм.' },
  // ---- v3: нові корпуси (плавні обводи, процедурний флот) ----
  { id: 'aurora',      model: 'Aurora',      name: '«АВРОРА-СКУТ»',        nation: 'Терранський Союз', role: 'Розвідник-стелс',
    price: 3400, hull: 10, fuel: 25, cargo: 8, engine: 3, shield: 8,
    desc: 'Гладкий, тихий, майже невидимий на радарах. Очі Союзу на кордоні.' },
  { id: 'trident',     model: 'Trident',     name: '«ТРИЗУБ-М»',           nation: 'Терранський Союз', role: 'Патрульний',
    price: 5600, hull: 30, fuel: 20, cargo: 12, engine: 2, shield: 14,
    desc: 'Патрульний корвет прикордонної флотилії. Три двигуни — три честь і подпис.' },
  { id: 'meridian',    model: 'Meridian',    name: '«МЕРИДІАН»',           nation: 'Орбітальний Синдикат', role: 'Далекий кур\'єр',
    price: 6100, hull: 18, fuel: 55, cargo: 22, engine: 3, shield: 6,
    desc: 'Кур\'єр далеких маршрутів: бак довжиною з мандри, салон — як у готелю.' },
  { id: 'bulwark',     model: 'Bulwark',     name: '«БАСТІОН»',            nation: 'Орбітальний Синдикат', role: 'Броньований барж',
    price: 7600, hull: 50, fuel: 30, cargo: 55, engine: 1, shield: 12,
    desc: 'Броньований барж Синдикату. Пірати відступають одне його силуэту.' },
  { id: 'tyrant',      model: 'Tyrant',      name: '«ТИРАН-ПРАЙМ»',        nation: 'Драксійська Імперія', role: 'Флагман-дредноут',
    price: 12800, hull: 70, fuel: 25, cargo: 30, engine: 2, shield: 30,
    desc: 'Флагман імперського флоту. Кажуть, його тінь пугає навіть чорні діри.' },
  { id: 'ember',       model: 'Ember',       name: '«ЖАР-ПТИЦЯ»',          nation: 'Драксійська Імперія', role: 'Штурмовик',
    price: 6400, hull: 22, fuel: 18, cargo: 6, engine: 4, shield: 8,
    desc: 'Штурмовик імперії. Плазмові шлейфи залишають після себе лише попіл.' },
  { id: 'cutlass',     model: 'Cutlass',     name: '«АБОРДАЖ»',            nation: 'Пірати Пустоти', role: 'Корвет-рейдер',
    price: 5900, hull: 28, fuel: 28, cargo: 24, engine: 3, shield: 6,
    desc: 'Корвет рейдових флотилій. У кожному порту за нього дві нагороди.' },
  { id: 'vulture',     model: 'Vulture',     name: '«СТЕРВ\'ЯТНИК»',       nation: 'Пірати Пустоти', role: 'Мисливець за караванами',
    price: 4700, hull: 24, fuel: 22, cargo: 18, engine: 2, shield: 4,
    desc: 'Падає на каравани з темряви. Назву виправдовує повністю.' },
  { id: 'vector',      model: 'Vector',      name: '«ВЕКТОР-ЛБ»',          nation: 'Дослідницький Альянс', role: 'Геологічна розвідка',
    price: 6900, hull: 20, fuel: 40, cargo: 28, engine: 2, shield: 12,
    desc: 'Розвідка родовищ: бортові сенсори чують кристали крізь 200 км порід.' },
  { id: 'solstice',    model: 'Solstice',    name: '«СОЛСТІС»',            nation: 'Давній Орден', role: 'Паломницький',
    price: 9900, hull: 34, fuel: 45, cargo: 20, engine: 2, shield: 22,
    desc: 'Паломницький корабель Ордену. Його кільце-двигун співає на переходах.' },
  { id: 'herald',      model: 'Herald',      name: '«ГЕРАЛЬД»',            nation: 'Штаб Нексуса', role: 'Ретранслятор',
    price: 7700, hull: 26, fuel: 38, cargo: 18, engine: 2, shield: 16,
    desc: 'Живий вузол мережі Нексус: передає голоси галактик крізь тишу.' },
  { id: 'riftrunner',  model: 'RiftRunner',  name: '«РИФ-БІГУН»',          nation: 'Орден Вимірів', role: 'Розвідник розломів',
    price: 8400, hull: 22, fuel: 42, cargo: 14, engine: 4, shield: 14,
    desc: 'Єдиний серійний корабель, що виживає у Фрактурі. Двічі.' },
  { id: 'orion3',      model: 'Orion3',      name: 'НАСА «ОРІОН-III»',     nation: 'НАСА', role: 'Човник',
    price: 7400, hull: 24, fuel: 40, cargo: 16, engine: 2, shield: 16,
    desc: 'Човник старої програми НАСА. Надійний, як легенда про Землю.' },
];

// кораблі, які початково є у гравця/у продажу на станціях столиць
export const CAPITAL_SHIPYARD = {
  vesper_nova: ['bob', 'spitfire', 'aurora'],
  solaris_aurelion: ['challenger', 'dispatcher', 'meridian'],
  inferno_draxus: ['executioner', 'imperial', 'ember'],
  cryon_frostheim: ['omen', 'pancake', 'vector'],
  obscura_umbra: ['insurgent', 'striker', 'cutlass'],
  celestia_astraeum: ['zenith', 'solstice'],
};

// ============================================================
// НЕБЕЗПЕКИ ГЛИБИНИ — чорні діри й кислотні шторми
// ============================================================
export const BLACK_HOLES = [
  { id: 'bh_vanta', name: 'Чорна Діра Ванти', galaxy: 'obscura',
    pos: [2820.0 * WORLD_SCALE, 120.0 * WORLD_SCALE, -1300.0 * WORLD_SCALE], r: 95, pull: 950 * WORLD_SCALE, dmg: 7,
    desc: 'Гравітаційний колодязь на краю Обскури. Тягне кораблі в тишу, що не має кінця.' },
  { id: 'bh_fractura', name: 'Діра Фрактури', galaxy: 'fractura',
    pos: [-3880.0 * WORLD_SCALE, 2490.0 * WORLD_SCALE, 3140.0 * WORLD_SCALE], r: 75, pull: 800 * WORLD_SCALE, dmg: 6,
    desc: 'Розлом усередині розлому. Світло гнеться навколо неї спіраллю.' },
  { id: 'bh_between', name: '«Рот» — Порожнеча Між Галактиками', galaxy: null,
    pos: [-2500.0 * WORLD_SCALE, 950.0 * WORLD_SCALE, 850.0 * WORLD_SCALE], r: 115, pull: 1150 * WORLD_SCALE, dmg: 9,
    desc: 'Нічиї координати посеред пустоти. Пілоти кажуть: «летиш повз — не дивись у бік».' },
];

export const ACID_STORMS = [
  { id: 'storm_virex', name: 'Кислотні Дощі Вірекста', planet: 'verdant_virex', r: 460, dmg: 2.2,
    desc: 'Зелені хмари їдкої іржі колосяться навколо карантинного світу.' },
  { id: 'storm_ashen', name: 'Попелясті Дощі Ешена', planet: 'inferno_ashen', r: 400, dmg: 2.6,
    desc: 'Небо Ешена плаче кислотою — корпуси беруть дірки за хвилини.' },
  { id: 'storm_morra', name: 'Пилова Буря Морри', planet: 'vesper_morra', r: 360, dmg: 1.6,
    desc: 'Не кислота — гірше: пил, що забиває фільтри й охолодження.' },
];

// турелі (Quaternius Turret Pack, CC0) — 3D для станцій, спрайти для міст
export const TURRET_MODELS = ['Cannon_1', 'Cannon_3', 'Cannon_5', 'Laser_1', 'Laser_Doble', 'Gun_3'];
export const TURRET_SPRITES = ['Cannon_1', 'Cannon_3', 'Laser_1', 'Laser_Doble', 'Gun_3'];

// ============================================================
// ЛЮДИ МІСТ — імена, ролі, діалоги, таксі-пасажири, мініквести
// ============================================================
export const CITIZEN_NAMES = [
  'Оля', 'Максим', 'Дара', 'Тарас', 'Йоко', 'Вейт', 'Ліна', 'Гринь',
  'Славко', 'Мія', 'Одарка', 'Богдан', 'Ніка', 'Юстим', 'Хана', 'Кузьма',
  'Роксолана', 'Тиміш', 'Емма', 'Данило', 'Зоряна', 'Пріп\'ятко',
];
export const CITIZEN_ROLES = [
  { id: 'worker',  label: 'робітник',   chars: ['Worker_Male', 'Worker_Female'] },
  { id: 'suit',    label: 'чиновник',   chars: ['Suit_Male', 'Suit_Female'] },
  { id: 'soldier', label: 'солдат',     chars: ['Soldier_Male', 'BlueSoldier_Male', 'BlueSoldier_Female'] },
  { id: 'casual',  label: 'мешканець',  chars: ['Casual_Male', 'Casual_Female', 'OldClassy_Male'] },
  { id: 'doctor',  label: 'лікар',      chars: ['Doctor_Female_Young'] },
  { id: 'chef',    label: 'кухар',      chars: ['Chef_Male'] },
  { id: 'cowboy',  label: 'пастух',     chars: ['Cowboy_Male', 'Cowboy_Female'] },
  { id: 'pirate',  label: 'пірат',      chars: ['Pirate_Male', 'Pirate_Female'] },
];

export const SMALL_TALK = [
  'Космос великий… а мій балкон — ще менший. Але звідси видно, як вежі центра ловлять світло двох сонць одразу. Хочеш, покажу де найкращий вид на місто? — на даху старого зерносховища, тільки не кажіть наглядачу.',
  'Ти той рейнджер з Нової Прайм? Мені сестра писала про тебе. Каже, ти без страху сходиш у кислотні шторми. Сюди, до нас, такі як ти завжди потрібні — дрони щовечора кружляють околиці.',
  'Ціни на кристали знову підскочили. Синдикат кружає голови, а нам дешевих батарей не бачити до наступного кварталу. Тримай свій трюм повним — зараз кожен блок металу на вагу золота.',
  'Мій дід літав ще на вуглеводних двигунах. Казав: «тиша — це теж дорога». Я його не розумів, поки сам не побачив порожнечу між галактиками. Там так тихо, що чуєш, як гуде твій сканер.',
  'Якщо полетиш у бік Обскури — тримай стінки корпуса міцнішими і зброю зарядженою. Там пірати Драксія шукають здобич біля кожної станції. Автопілот у них, кажуть, зламаний спеціально — щоб ніхто не втік.',
  'У нас дощі третій тиждень. Дивні якісь — світяться вночі. Наука каже — спори з верхніх шарів атмосфери. Старі кажуть — душі кораблів, що не долетіли. Я слушаю старих: у них цікавіше.',
  'Говорять, НАСА знову скупала дата-чипи. Не питай навіщо. Але якщо бачиш їхню агентку в місті — помаранчевий плащ — розмова з нею завжди приносить більше, ніж просто новини.',
  'Імперці минулого тижня конфіскували половину ринку. «Карантин», мовлять. Люди шепочуться, що справжня причина — їхній інтерес до давніх Врат. Ось уже рік усі шляхи ведуть до каменів, що гудуть.',
  'Бачив учора над кратером ліхтарик — то був не ліхтарик. Рухався проти вітру і мав два крила. Наші дрони так не літають. Ніхто з наших так не літає.',
  'Пірни у крижані поля Кріону — там краса, від якої плачуть щитки. І ще там НАСАшні бурові платформи — якщо знайдеш таку, скажи, що я просив клапан для бурової установки. Вони знають.',
  'Мій брат таксує вантажі між галактиками. Заробляє непогано, повертається рідко. Каже — найкращі чутки в секторі не в тавернах, а в таксі на задньому сидінні. Пасажири бояться мовчати.',
  'Стара станція над нами вже п\'ятдесят років крутиться. І нікому нема діла. Кажуть, у її ядрі досі жива машина Нексуса — та сама мережа, що колись з\'єднувала дев\'ять галактик. Ось тільки мертва.',
  'Якщо зустрінеш у порожнечі «Рот» — не зупиняйся. Просто не зупиняйся. І не відповідай на жодний сигнал, навіть якщо він говоритиме голосом твоєї матері. Особливо якщо голосом твоєї матері.',
  'У нас у школі вчать шість ключів як таблицю множення. Діти мріють їх знайти. Я вчив ту саму таблицю тридцять років тому — і ось ти тут, справжня, з кораблем і ключем на борту. Мої діти тобі позаздрять.',
  'Музику з каналів LAVANDA пускають у портових барах цілу ніч. Ходять легенди, що автор — пілот, що не повернувся з останнього рейсу до Землі. Послухай уважно третій трек — там звук його двигуна.',
  'О, рейнджер! Скажи — це правда, що Врати Херона гудуть під землею, коли прикласти долоню? Мій кузен працював на розкопках і кляниться, що камінь відповів йому теплом. Досі не спить.',
  'Не ходи вночі в промзону без ліхтаря й меча. Не тому що темно — тому що там тусуються «Клешні». Вони не вбивають, але життя в них теж чіпке. Міська варта їх розганяє, але вони як тіні повертаються.',
  'Кажуть, у кожному місті, де є Врата, живе хтось із капітанів старого флоту. Вони ходять поміж нас просто людьми, тільки погляд у них — на горизонт. Знайди такого і розпитай — вони знають більше за архіви.',
  'Таксі в нас працюють чесно і швидко. Виклич через телефон — приїде за хвилину. Якщо ліниво йти пішки до іншого району — це найкращий спосіб. Водії знають кожен провулок і кожну історію кожного провулка.',
  'Ніч у нас справжня — темно, як у порожнечі. Фонарі тільки вздовж головних вулиць. Носи ліхтарик, рейнджере. І вікна наших будинків світяться всю ніч — так легше не загубитися, дивлячись згори.',
];

export const PASSENGER_WANTS = [
  'Мені ТЕРМІНОВО до {to}. Родина, рахунки, усе як завжди.',
  'Відрядження на {to}. Проплачене відрядження — святе.',
  'Я лічуся на {to}. Лікар сказав: клімат сухий і зоряний.',
  'Доставка документів на {to}. Папери не терплять пустоти.',
  'Вчений з Академії. Потрібно на {to} до початку циклу спостережень.',
  'Я до доньки на {to}. Внучку не бачив два стрибки.',
  'Контракт на {to}. Шахтарське щастя — воно скрізь однакове.',
  'Музикант з портового бару. Виступ на {to} завтра вночі.',
];

export const NASA_QUESTS = [
  {
    id: 'nq1', title: 'Звірка архіву Землі',
    desc: 'Агентка НАСА просить принести 3 дата-чипи: агентство оцифровує останні архіви старої Землі.',
    need: 3, item: 'chip', reward: { coins: 700, crystals: 25 },
    intro: 'НАСА за Землю, рейнджере. Але архіви старої Землі розсипаються — нам потрібні дата-чипи для оцифровки. Офіційно, звісно.',
    outro: 'Чудово. Формально це «дослідження культурної спадщини». Неформально — не питай.',
  },
  {
    id: 'nq2', title: 'Сканування Врат для агентства',
    desc: 'НАСА хоче дані сканування будь-яких давніх Врат. Скануйте маяк на світі з Вратами і поверніться до агентки.',
    need: 1, item: null, kind: 'scan',
    reward: { coins: 900, crystals: 30 },
    intro: 'Врати Старійшин випромінюють сигнали, які наша апаратура бачить крізь туманності. Проскануйте будь-які Врата — ми заплатимо.',
    outro: 'Дані чудові. Дирекція вже питає, чи ти помітив… певні невідповідності в мережі Нексус.',
  },
  {
    id: 'nq3', title: 'Інтрига: викрити подвійну гру',
    desc: 'Агентка зізнається: НАСА приховує фрагмент координатів Землі у власному сховищі. Допоможіть перекрити канал витоку даних до Імперії — знищіть 4 піратські вишки-дрони в секторі.',
    need: 4, item: null, kind: 'kill',
    reward: { coins: 1600, crystals: 60 },
    intro: 'Говорю тільки вам: хтось всередині НАСА продає фрагменти мапи Землі Імперії. Перебийте їхніх кур\'єрів-дронів у секторі — і агентство будете винне вам більше, ніж монет.',
    outro: 'Канал перекрито. Тепер ви знаєте, що НАСА — не просто за Землю. І це робить вас потрібнішим, ніж будь-коли.',
  },
];

// БЕЗПЕКИ-ПІДКАЗКИ для розширеного космосу
TIPS.push(
  'Порада: космос став величезним — увімкніть альбом і віддайте курс автопілоту.',
  'Порада: чорні діри видно за світінням диска. Не летіть у світло — воно не сонце.',
  'Порада: у кислотних штормах корпус руйнується повільно — розвернись або леть навскіс.',
  'Порада: кораблі інших пілотів мають гніт на борті — привітайте їх зустрічним сигналом.',
  'Порада: орбітальні станції продають паливо, ремонт і кораблі — шукайте миготливі вогні.',
  'Порада: у кожному місті є ШИПЯРД — магазин кораблів різних націй.',
  'Порада: пасажири в містах платять за таксі до інших планет — беріть попутників.',
  'Порада: турелі в містах стріляють у дронів самі — наводьте ворога ближче до них.',
);

// ПІДКАЗКИ v3 — міста, інституції, погода, флот
TIPS.push(
  'Порада: у будинки з підсвіченими дверима МОЖНА ЗАХОДИТИ — таверна, клініка, майстерня, ратуша, музей.',
  'Порада: таверна — чутки і підробіток; клініка — лікування; майстерня — ремонт корабля за монети.',
  'Порада: школа навігаторів сканує сектор і підказує курс до найближчого невідвіданого світу.',
  'Порада: транспортне депо — дошка пасажирів для таксі між планетами.',
  'Порада: готель — сон до ранку: час доби перескочить, сили відновляться.',
  'Порада: у містах є час доби і 10 видів погоди: дощ, гроза, сніг, туман, сяйво, зоряні дощі.',
  'Порада: вночі вмикаються фонарі й вікна — місто виглядає зовсім інакше.',
  'Порада: ратуша платить за щедрість і веде дошку міських завдань.',
  'Порада: у шип\'ярдах тепер 26 кораблів дев\'яти націй + НАСА — від скута до дредноута.',
  'Порада: LEGEND-01 перевірені роками — але нові корпуси значно швидші й міцніші.',
  'Порада: офіс НАСА є не в кожному місті — шукайте помаранчеву табличку.',
  'Порада: музей дає досвід за вивчення експозиції — раз на місто.',
  'Порада: станції обертають кільцями й сонячними батареями — стикуйтесь [E] коло дверей ангара.',
  'Порада: інтер\'єр має вихід у верхній частині кімнати — натисніть [E] коло дверей.',
  'Порада: ТЕЛЕФОН [P] — інфа про місто, список місць з маршрутом, таксі і сюжет.',
  'Порада: ТАКСІ у телефоні — викличте машину, вона під\u2019їде, [E] — сісти і їхати.',
  'Порада: ніч справді темна — увімкніть ФОНАРИК [L], промінь світить у бік руху.',
  'Порада: у промзоні й біля ринків бувають банди — МЕЧ [G] або ВОГОНЬ [Пробіл].',
  'Порада: врата на мапі [M] — золотий ромб; сюжетна ціль — пульсуюче золоте кільце.',
  'Порада: R у космосі — список УСІХ планет для автопілота; у польоті камера вільна.',
  'Порада: капітани старого флоту гуляють містом як звичайні люди — розпитайте перехожих.',
);

// ПІДКАЗКИ v21 — розширення всесвіту 9→13
TIPS.push(
  'Порада: над старими дев’ятьма галактиками є ще дві — БЕЛЛУМ (війна) і ЛОГІКА (мова машин). Лети угору.',
  'Порада: під площиною галактик — КАРПАТІЯ (ліс і гори) і СИЛЕНЦІУМ (архів тиші). Лети вниз.',
  'Порада: у містах Беллума йде війна банд 50×50 — обери бік, воюй мечем [G] чи вогнем [Пробіл].',
  'Порада: в Оракула (Логіка) двері відкриває ряд простих чисел. Розв’язуй задачі — отримуй кристали.',
  'Порада: у Карпатії шукай артефакти перших колоністів — вони сховані в печерах і під смереками.',
  'Порада: Силленціум питає не про зброю, а про пам’ять. Ключ XIII — тому, хто зібрав спогади.',
);
