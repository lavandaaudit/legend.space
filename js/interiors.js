// ============================================================
// LEGENDA SPACE — ІНСТИТУЦІЇ МІСТ v3 (COSMIC LEGEND)
// У будинки МОЖНА ЗАХОДИТИ: таверна, клініка, майстерня,
// школа навігаторів, ратуша, транспортний депо, музей, готель,
// офіс НАСА. Кожна інституція сюжетно пришита до світу:
// квест-дошки, чутки, послуги, лор, дошка таксі.
// ============================================================
import { G, Bus, addInv, addXp, save, planetById, cityQuestsOf, nasaDialog } from './systems.js';
import { PLANETS, NASA_QUESTS } from './data.js';
import { toast } from './ui.js';
import { Q_CHARS } from './iso-npcs.js';

// ---------- КАТАЛОГ ІНСТИТУЦІЙ ----------
export const INSTITUTIONS = {
  tavern: {
    name: 'Таверна «Чорна Діра»', keeperRole: 'trader', accent: '#ffcf8e', floor: 'wood',
    keeperNames: ['Шинкарка Йора', 'Тірьтник Панас', 'Барменка Ліда', 'Шинкар Гриць'],
    enter: 'Пахне смаженим сиром і зоряним пилом. За стійкою — місцеві легенди.',
    actions: [
      { id: 'inst-meal', label: 'ОБІД (+40 HP) · 60 монет' },
      { id: 'inst-rumor', label: 'ПОСЛУХАТИ ЧУТКИ' },
      { id: 'inst-job', label: 'ВЗЯТИ ПОСИЛЬНУ ПОСЛУГУ' },
    ],
  },
  clinic: {
    name: 'Клініка «Світлий Костюм»', keeperRole: 'medic', accent: '#8ef2a8', floor: 'tile',
    keeperNames: ['Лікарка Остапчук', 'Медбрат Ілля', 'Фельдшерка Ніна', 'Доктор Гай'],
    enter: 'Білий світло-стерилені коридори, запах антисептику й тихий пульс моніторів.',
    actions: [
      { id: 'inst-heal', label: 'ПОВНЕ ЛІКУВАННЯ (за станом)' },
      { id: 'inst-medkit', label: 'КУПИТИ МЕДПАКЕТ · 180 монет' },
    ],
  },
  workshop: {
    name: 'Майстерня «Гайка й Зірка»', keeperRole: 'trader', accent: '#ffc27c', floor: 'metal',
    keeperNames: ['Майстер Омелян', 'Технік Зоряна', 'Механік Довбуш', 'Інженерка Веста'],
    enter: 'Іскри з-під лазерного різака. Ряди інструментів, запах металу й мастила.',
    actions: [
      { id: 'inst-repair', label: 'РЕМОНТ КОРАБЛЯ (повний корпус) · 120 монет' },
      { id: 'open-arsenal', label: 'ВІДКРИТИ АРСЕНАЛ [I]' },
    ],
  },
  navschool: {
    name: 'Школа Навігаторів', keeperRole: 'trader', accent: '#9fdcff', floor: 'tile',
    keeperNames: ['Навігаторка Ясна', 'Старший Навігатор Кимса', 'Інструкторка Віра'],
    enter: 'Голограми секторів кружляють під стелею. Тут вчать читати порожнечу.',
    actions: [
      { id: 'inst-scan', label: 'СКАН СЕКТОРА (підказка про сусідні світи) · 200 монет' },
    ],
  },
  cityhall: {
    name: 'Міська Рада', keeperRole: 'guard', accent: '#c99aff', floor: 'stone',
    keeperNames: ['Голова Ради Сич', 'Секретарка Міла', 'Чиновник Патрон'],
    enter: 'Мармуровий зал, герб світу, черга з двох роботів і одного мера.',
    actions: [
      { id: 'inst-board', label: 'ДОШКА МІСЬКИХ ЗАВДАНЬ' },
      { id: 'inst-donate', label: 'ВДЯЛИНУ МІСТУ · 100 монет (+досвід)' },
    ],
  },
  depot: {
    name: 'Транспортне Депо', keeperRole: 'trader', accent: '#7ce0ff', floor: 'metal',
    keeperNames: ['Диспетчерка Оля', 'Диспетчер Гніздовий', 'Начальник Депо Кібіть'],
    enter: 'Ряди терміналів, дошка замовлень блимає маршрутами по всьому сектору.',
    actions: [
      { id: 'inst-taxi', label: 'ДОШКА ПАСАЖИРІВ (таксі)' },
    ],
  },
  museum: {
    name: 'Музей Зоряних Ключів', keeperRole: 'trader', accent: '#ffe9ae', floor: 'stone',
    keeperNames: ['Кураторка Емілія', 'Хранитель Тарас', 'Архіваріус Ной'],
    enter: 'Скляні вітрини з уламками Врат. Тихо, як у глибині космосу.',
    actions: [
      { id: 'inst-lore', label: 'ВИВЧИТИ ЕКСПОНАТИ (+досвід)' },
    ],
  },
  hotel: {
    name: 'Готель «Орбіта»', keeperRole: 'trader', accent: '#d8baff', floor: 'carpet',
    keeperNames: ['Портьє Маркіян', 'Адміністраторка Тея', 'Консьєрж Борець'],
    enter: 'М\'яке світло, живі квіти в горщиках — розкіш на краю всесвіту.',
    actions: [
      { id: 'inst-sleep', label: 'СОН ДО РАНКУ · 50 монет (+лікування)' },
    ],
  },
  nasaoffice: {
    name: 'Польовий Офіс НАСА', keeperRole: 'guard', accent: '#fc6d26', floor: 'tile',
    keeperNames: ['Зв\'язкова НАСА', 'Координатор Вежа', 'Представник Агентства'],
    enter: 'Офіційний синій прапор, екрани з архівами Землі. Дуже, дуже ввічливо охороняють.',
    actions: [
      { id: 'inst-nasa', label: 'ЗВ\'ЯЗАТИСЯ З НАСА' },
    ],
  },
};

// набір інституцій для міста: 4 базові + випадкові 2-3; НАСА — за присутності агентки
export function pickInstitutions(planet, rnd, hasNasa) {
  const base = ['tavern', 'clinic', 'workshop'];
  const extra = ['navschool', 'cityhall', 'depot', 'museum', 'hotel'];
  const pool = [...extra];
  const picked = [...base];
  const nExtra = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < nExtra && pool.length; i++) {
    const idx = Math.floor(rnd() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  if (hasNasa) picked.push('nasaoffice');
  return picked;
}

// ---------- КІМНАТА-ІНТЕР'ЄР ----------
// невелика кімната 11×8: стіни по периметру, двері зверху,
// стійка, крамники, 1-2 гості. Уся логіка руху/промптів — через IsoWorld.
export const ROOM_W = 11;
export const ROOM_H = 8;

export function buildInteriorRoom(planet, instId, rnd) {
  const def = INSTITUTIONS[instId];
  const W = ROOM_W, H = ROOM_H;
  const tiles = new Uint8Array(W * H);            // 0 підлога, 1 стіна, 2 двері, 3 стійка
  const doorX = 5;
  for (let x = 0; x < W; x++) { tiles[x] = 1; tiles[(H - 1) * W + x] = 1; }
  for (let y = 0; y < H; y++) { tiles[y * W] = 1; tiles[y * W + W - 1] = 1; }
  tiles[doorX] = 2;                                // двері (північ)
  tiles[doorX + 1] = 1;
  // стійка/прилавок — по типу інституції
  const counter = [];
  const counterShape = {
    tavern: [[3, 2], [4, 2], [5, 2], [6, 2], [7, 2]],
    clinic: [[3, 2], [4, 2], [5, 2]],
    workshop: [[3, 2], [4, 2], [5, 2], [6, 2]],
    navschool: [[4, 2], [5, 2], [6, 2]],
    cityhall: [[3, 2], [4, 2], [5, 2], [6, 2], [7, 2]],
    depot: [[3, 2], [4, 2], [5, 2], [6, 2]],
    museum: [[4, 2], [5, 2], [6, 2]],
    hotel: [[3, 2], [4, 2], [5, 2]],
    nasaoffice: [[3, 2], [4, 2], [5, 2], [6, 2]],
  };
  for (const [cx, cy] of (counterShape[instId] || counterShape.tavern)) {
    tiles[cy * W + cx] = 3;
    counter.push({ x: cx, y: cy });
  }
  // декоративні об'єкти (ящики/квіти) по кутах
  const props = [];
  const propSpots = [[1.6, H - 2.2], [W - 1.7, H - 2.3], [1.6, 1.8], [W - 1.7, 1.9]];
  for (const [px, py] of propSpots) if (rnd() < 0.75) props.push({ x: px, y: py });
  // кепер за стійкою
  const keeper = {
    kind: 'keeper', name: def.keeperNames[Math.floor(rnd() * def.keeperNames.length)],
    x: counter[1].x + 0.5, y: counter[0].y - 0.75,
    role: def.keeperRole, dir: 'F',
  };
  // гості (1-2) — ходять кімнатою
  const guests = [];
  const guestNames = ['Мешканець', 'Пілот на перерві', 'Курсант', 'Торгівець', 'Рейнджер'];
  const nGuests = 1 + Math.floor(rnd() * 2);
  for (let i = 0; i < nGuests; i++) {
    guests.push({
      kind: 'guest', name: guestNames[Math.floor(rnd() * guestNames.length)],
      char: Q_CHARS[Math.floor(rnd() * Q_CHARS.length)],
      x: 2.5 + rnd() * (W - 5), y: 3.5 + rnd() * (H - 5.5),
      vx: 0, vy: 0, walkT: rnd() * 3, wanderT: rnd() * 2, dir: 'F', tint: null,
    });
  }
  return { instId, def, W, H, tiles, counter, props, keeper, guests, doorX, planet };
}

// дії інституцій (викликаються з main.js по act-строках)
export const RUMORS = [
  '«Пастки біля Врат Хэрона старі, але зуби ще ті.»',
  '«НАСА шукає щось у архівах Нексуса. Не їх це.»',
  '«Чорна діра на Фрактурі цього місяця ковтнула два конвої. Пілоти мовчать.»',
  '«Синдикат підняв ціни на паливо. Знову. Купуй заздалегідь.»',
  '«Бачив корабель без прапора біля Нокса. Він просто стояв і дивився.»',
  '«Старійшини лишили ключі не людям. А ми їх збираємо. Дивно, чи не так?»',
  '«Турелі на маяку зламані — дрони тиснуть звідти щовечора.»',
  '«Кажуть, у трюмі «Інсурґенто» досі пахне пограбованим золотом.»',
  '«На Оріджині щось прокинулося. Навігатори відмовляються там летіти.»',
  '«Курсант, якщо побачиш кислотні хмари — вмикай форсаж і не озирайся.»',
  '«Ратуша платить за goodwill. Дурні? Ні, розумніші за нас.»',
  '«Мій дід літав на «Спітфайрі». Каже — досі найшвидша річ у союзі.»',
];

export function instAction(act, data) {
  const p = planetById(data.planetId) || planetById(G.loc.planet);
  switch (act) {
    case 'inst-meal': {
      if (G.player.credits < 60) { toast('НЕДОСТАТНЬО МОНЕТ (60)', 2200, 'warn'); return; }
      G.player.credits -= 60;
      G.player.hp = Math.min(G.player.hpMax, G.player.hp + 40);
      toast('ГАРЯЧИЙ ОБІД — +40 HP. Смачного!', 2600, 'good');
      save();
      return;
    }
    case 'inst-rumor': {
      const r = RUMORS[Math.floor(Math.random() * RUMORS.length)];
      Bus.emit('dialog', {
        title: 'Чутки таверни',
        text: r + '\n\n(Чутки — теж карта. Запам\'ятовуй.)',
        actions: [
          { label: 'Ще одну', act: 'inst-rumor' },
          { label: 'Дякую', act: 'close' },
        ],
      });
      return;
    }
    case 'inst-job': {
      if (G.flags['tavernjob_' + p.id]) {
        Bus.emit('dialog', {
          title: 'Посильна служба',
          text: '«Сьогодні все роздали. Заглянь наступного раза — чутки безкоштовні.»',
          actions: [{ label: 'Гаразд', act: 'close' }],
        });
        return;
      }
      G.flags['tavernjob_' + p.id] = true;
      addXp(20);
      const coins = 140 + Math.floor(Math.random() * 120);
      G.player.credits += coins;
      toast(`ПОСИЛЬНУ ВИКОНАНО — +${coins} монет, +20 досвіду`, 3000, 'good');
      save();
      return;
    }
    case 'inst-heal': {
      const missing = Math.max(0, G.player.hpMax - G.player.hp);
      if (missing <= 0) { toast('ВИ У ПОВНОМУ ПОРЯДКУ', 2200); return; }
      const cost = Math.ceil(missing * 2.2);
      if (G.player.credits < cost) {
        Bus.emit('dialog', {
          title: 'Клініка',
          text: `Лікування коштує ${cost} монет (у вас ${Math.floor(G.player.credits)}). Можемо вколоти стимулятор безкоштовно — але це медпакет з вашого трюму.`,
          actions: [
            { label: 'Заплатити', act: 'inst-heal-pay', data: { cost } },
            { label: 'Закрити', act: 'close' },
          ],
        });
        return;
      }
      G.player.credits -= cost;
      G.player.hp = G.player.hpMax;
      toast(`ВИЛІКУВАНО ПОВНІСТЮ — ${cost} монет`, 2600, 'good');
      save();
      return;
    }
    case 'inst-heal-pay': {
      const cost = data.cost || 0;
      if (G.player.credits < cost) { toast('НЕДОСТАТНЬО МОНЕТ', 2200, 'warn'); return; }
      G.player.credits -= cost;
      G.player.hp = G.player.hpMax;
      toast('ВИЛІКУВАНО ПОВНІСТЮ', 2600, 'good');
      save();
      return;
    }
    case 'inst-medkit': {
      if (G.player.credits < 180) { toast('НЕДОСТАТНЬО МОНЕТ (180)', 2200, 'warn'); return; }
      G.player.credits -= 180;
      addInv('medkit', 1);
      toast('МЕДПАКЕТ ДОБАВЛЕНО ДО ТРЮМА', 2400, 'good');
      save();
      return;
    }
    case 'inst-repair': {
      if (G.player.credits < 120) { toast('НЕДОСТАТНЬО МОНЕТ (120)', 2200, 'warn'); return; }
      G.player.credits -= 120;
      G.ship.hp = 100 + (G.ship.hull || 0) * 40;
      toast('КОРПУС ВІДРЕМОНТОВАНО ПОВНІСТЮ', 2800, 'good');
      save();
      return;
    }
    case 'inst-scan': {
      if (G.flags['scan_' + p.id]) {
        Bus.emit('dialog', {
          title: 'Школа Навігаторів',
          text: '«Сектор уже проскановано вашими даними. Нових сигналів немає.»',
          actions: [{ label: 'Гаразд', act: 'close' }],
        });
        return;
      }
      if (G.player.credits < 200) { toast('НЕДОСТАТНЬО МОНЕТ (200)', 2200, 'warn'); return; }
      G.player.credits -= 200;
      G.flags['scan_' + p.id] = true;
      const near = PLANETS
        .filter(pl => pl.galaxy === p.galaxy && !G.loc.visited.includes(pl.id) && !pl.hidden)
        .map(pl => ({ pl, d: Math.hypot((pl.pos.x - p.pos.x), (pl.pos.y - p.pos.y), (pl.pos.z - p.pos.z)) }))
        .sort((a, b) => a.d - b.d)[0];
      addXp(15);
      Bus.emit('dialog', {
        title: 'СКАН СЕКТОРА',
        text: near
          ? `Найближчий невідвіданий світ: ${near.pl.name} (${near.pl.station}).\nДистанція ≈ ${Math.round(near.d)} од. Палива на курс: ${Math.max(8, Math.round(near.d / 300))}.`
          : 'Усі світи цієї галактики вже відзначено на вашій карті. Гарний прогрес, рейнджере.',
        actions: [{ label: 'Дякую', act: 'close' }],
      });
      save();
      return;
    }
    case 'inst-board': {
      const qs = cityQuestsOf(p.id);
      const lines = Object.keys(qs).map(k => {
        const st = qs[k];
        const status = st.state === 'done' ? 'ВИКОНАНО' : st.state === 'active' ? `у процесі ${st.progress || 0}/${st.need}` : 'ЧЕКАЄ ВИКОНАВЦЯ';
        return `• ${st.type === 'deliver' ? 'Доставка' : st.type === 'kill' ? 'Оборона' : 'Сканування'} — ${status}`;
      });
      const pax = G.passenger ? `\n\nАктивне таксі: ${G.passenger.name} → ${G.passenger.target}.` : '';
      Bus.emit('dialog', {
        title: `Дошка завдань · ${p.name}`,
        text: (lines.join('\n') || 'Дошка порожня — місто спить спокійно.') + pax +
          '\n\nГоворіть із мешканцями на вулицях, щоб брати ці завдання.',
        actions: [{ label: 'Гаразд', act: 'close' }],
      });
      return;
    }
    case 'inst-donate': {
      if (G.player.credits < 100) { toast('НЕДОСТАТНЬО МОНЕТ (100)', 2200, 'warn'); return; }
      G.player.credits -= 100;
      addXp(30);
      toast('МІСТО ВАМ ВДЯЛЕ — +30 досвіду', 2600, 'good');
      save();
      return;
    }
    case 'inst-taxi': {
      const world = window.__isoWorld;
      if (world) {
        const pax = world.npcs.filter(n => n.kind === 'passenger');
        if (!pax.length) {
          Bus.emit('dialog', {
            title: 'Депо',
            text: '«На жаль, пасажирів зараз немає. Загляньте після наступного рейсу.»',
            actions: [{ label: 'Гаразд', act: 'close' }],
          });
          return;
        }
        const lines = pax.map(n => `• ${n.name} → ${planetById(n.target)?.name || '???'} · ${n.reward} монет`).join('\n');
        Bus.emit('dialog', {
          title: 'Дошка пасажирів',
          text: `${lines}\n\nПасажири чекають на площі біля космодрому. Підійдіть і натисніть [E].`,
          actions: [{ label: 'Гаразд', act: 'close' }],
        });
      }
      return;
    }
    case 'inst-lore': {
      if (!G.flags['museum_' + p.id]) {
        G.flags['museum_' + p.id] = true;
        addXp(25);
        save();
      }
      const lore = (NASA_QUESTS && NASA_QUESTS[0]) ? NASA_QUESTS[0].desc : null;
      Bus.emit('dialog', {
        title: `Музей · ${p.name}`,
        text: `Експозиція світу:\n${p.desc}\n\nАрхів куратора: «${lore || 'Нексус старший за нас усіх. Він чекає, коли хтось прочитає його до кінця.'}»\n\nСправа НАСА: агентство оцифровує архіви Землі — і щось приховує.`,
        actions: [{ label: 'Гаразд', act: 'close' }],
      });
      return;
    }
    case 'inst-sleep': {
      if (G.player.credits < 50) { toast('НЕДОСТАТНЬО МОНЕТ (50)', 2200, 'warn'); return; }
      G.player.credits -= 50;
      G.player.hp = Math.min(G.player.hpMax, G.player.hp + Math.round(G.player.hpMax * 0.5));
      const world = window.__isoWorld;
      if (world && world.atmos) {
        world.atmos.tod = 0.31;                       // ранок
        const changed = world.atmos.update(0.01);     // м'який перерахунок
        if (changed) world.onWeatherChange?.(changed);
      }
      toast('ВИ СПАЛИ ДО РАНКУ — сили відновлено', 3000, 'good');
      save();
      return;
    }
    case 'inst-nasa': {
      const res = nasaDialog();
      if (res) Bus.emit('dialog', res);
      return;
    }
  }
}
