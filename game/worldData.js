function createInitialState() {
  return {
    date: { year: 1936, month: 1, day: 1, hour: 6 },
    paused: true,
    speed: 2,
    players: {},
    wars: [],
    templates: {
      infantry: {
        key: 'infantry',
        name: 'Пехотная дивизия',
        icon: '🪖',
        manpower: 10000,
        eqInf: 45,
        eqArmor: 0,
        maxOrg: 100,
        atk: 16,
        def: 22,
        breakthrough: 8,
        width: 18,
        speed: 1.0
      },
      motorized: {
        key: 'motorized',
        name: 'Моторизованная див.',
        icon: '🚛',
        manpower: 11000,
        eqInf: 55,
        eqArmor: 10,
        maxOrg: 95,
        atk: 24,
        def: 18,
        breakthrough: 18,
        width: 20,
        speed: 1.45
      },
      armor: {
        key: 'armor',
        name: 'Танковая дивизия',
        icon: '🛡️',
        manpower: 12000,
        eqInf: 25,
        eqArmor: 40,
        maxOrg: 85,
        atk: 38,
        def: 20,
        breakthrough: 34,
        width: 24,
        speed: 1.65
      },
      mountaineer: {
        key: 'mountaineer',
        name: 'Горнострелковая див.',
        icon: '⛰️',
        manpower: 9500,
        eqInf: 45,
        eqArmor: 0,
        maxOrg: 110,
        atk: 20,
        def: 28,
        breakthrough: 12,
        width: 16,
        speed: 1.15
      }
    },
    focuses: [
      { id: 'f_industry', title: 'Четырёхлетний план индустрии', desc: '+2 гражданские фабрики и +60 Политвласти', days: 10, ppCost: 15 },
      { id: 'f_rearm', title: 'Ускоренное перевооружение', desc: '+2 военных завода и +250 пехотного снаряжения', days: 12, ppCost: 20 },
      { id: 'f_armor_doct', title: 'Доктрина глубокого прорыва', desc: '+120 бронетехники и +5% к атаке дивизий', days: 14, ppCost: 25 },
      { id: 'f_mobilization', title: 'Скрытая мобилизация', desc: '+250 000 людских ресурсов и +10% поддержки войны', days: 10, ppCost: 20 }
    ],
    countries: {
      DEU: {
        code: 'DEU', name: 'Германский Рейх', flag: '🇩🇪', leader: 'Адольф Гитлер', ideology: 'Фашизм',
        color: '#4a5568', pp: 65, stability: 75, warSupport: 80, manpower: 950000,
        civFactories: 16, milFactories: 14,
        equipment: { infantry: 420, armor: 140 }
      },
      RUS: {
        code: 'RUS', name: 'Советский Союз', flag: '🚩', leader: 'Иосиф Сталин', ideology: 'Коммунизм',
        color: '#c53030', pp: 70, stability: 62, warSupport: 78, manpower: 1850000,
        civFactories: 20, milFactories: 18,
        equipment: { infantry: 600, armor: 220 }
      },
      POL: {
        code: 'POL', name: 'Польская Республика', flag: '🇵🇱', leader: 'Игнаций Мосцицкий', ideology: 'Нейтралитет',
        color: '#d69e2e', pp: 45, stability: 68, warSupport: 65, manpower: 410000,
        civFactories: 8, milFactories: 6,
        equipment: { infantry: 240, armor: 30 }
      },
      FRA: {
        code: 'FRA', name: 'Французская Республика', flag: '🇫🇷', leader: 'Альбер Лебрен', ideology: 'Демократия',
        color: '#3182ce', pp: 40, stability: 50, warSupport: 40, manpower: 650000,
        civFactories: 15, milFactories: 10,
        equipment: { infantry: 380, armor: 95 }
      },
      ITA: {
        code: 'ITA', name: 'Королевство Италия', flag: '🇮🇹', leader: 'Бенито Муссолини', ideology: 'Фашизм',
        color: '#38a169', pp: 55, stability: 72, warSupport: 74, manpower: 540000,
        civFactories: 11, milFactories: 9,
        equipment: { infantry: 280, armor: 65 }
      },
      GBR: {
        code: 'GBR', name: 'Великобритания', flag: '🇬🇧', leader: 'Стэнли Болдуин', ideology: 'Демократия',
        color: '#9f7aea', pp: 60, stability: 82, warSupport: 45, manpower: 700000,
        civFactories: 17, milFactories: 12,
        equipment: { infantry: 350, armor: 80 }
      },
      CZE: {
        code: 'CZE', name: 'Чехословакия', flag: '🇨🇿', leader: 'Эдвард Бенеш', ideology: 'Демократия',
        color: '#319795', pp: 50, stability: 76, warSupport: 70, manpower: 260000,
        civFactories: 7, milFactories: 7,
        equipment: { infantry: 200, armor: 40 }
      }
    },
    regions: {
      berlin:    { id: 'berlin',    name: 'Берлин',        owner: 'DEU', lat: 52.52, lng: 13.40, civFactories: 4, milFactories: 4, forts: 1, neighbors: ['rhine', 'munich', 'breslau', 'konigs'] },
      rhine:     { id: 'rhine',     name: 'Рейнланд',      owner: 'DEU', lat: 50.93, lng: 6.96,  civFactories: 5, milFactories: 4, forts: 2, neighbors: ['berlin', 'munich', 'paris', 'lowlands'] },
      munich:    { id: 'munich',    name: 'Бавария',       owner: 'DEU', lat: 48.13, lng: 11.58, civFactories: 3, milFactories: 3, forts: 1, neighbors: ['berlin', 'rhine', 'prague', 'vienna', 'rome'] },
      breslau:   { id: 'breslau',   name: 'Силезия',       owner: 'DEU', lat: 51.10, lng: 17.03, civFactories: 2, milFactories: 2, forts: 1, neighbors: ['berlin', 'prague', 'warsaw'] },
      konigs:    { id: 'konigs',    name: 'Вост. Пруссия', owner: 'DEU', lat: 54.71, lng: 20.51, civFactories: 2, milFactories: 1, forts: 2, neighbors: ['berlin', 'warsaw', 'minsk'] },
      vienna:    { id: 'vienna',    name: 'Австрия',       owner: 'DEU', lat: 48.20, lng: 16.37, civFactories: 2, milFactories: 2, forts: 1, neighbors: ['munich', 'prague', 'rome'] },
      prague:    { id: 'prague',    name: 'Богемия',       owner: 'CZE', lat: 50.07, lng: 14.43, civFactories: 4, milFactories: 4, forts: 3, neighbors: ['munich', 'breslau', 'vienna', 'warsaw'] },
      warsaw:    { id: 'warsaw',    name: 'Варшава',       owner: 'POL', lat: 52.22, lng: 21.01, civFactories: 4, milFactories: 3, forts: 1, neighbors: ['breslau', 'konigs', 'prague', 'lviv', 'minsk'] },
      lviv:      { id: 'lviv',      name: 'Волынь и Львов',owner: 'POL', lat: 49.83, lng: 24.02, civFactories: 2, milFactories: 2, forts: 1, neighbors: ['warsaw', 'kiev', 'minsk'] },
      minsk:     { id: 'minsk',     name: 'Беларусь',      owner: 'RUS', lat: 53.90, lng: 27.56, civFactories: 3, milFactories: 3, forts: 1, neighbors: ['konigs', 'warsaw', 'lviv', 'smolensk', 'kiev'] },
      kiev:      { id: 'kiev',      name: 'Киев',          owner: 'RUS', lat: 50.45, lng: 30.52, civFactories: 4, milFactories: 4, forts: 1, neighbors: ['lviv', 'minsk', 'smolensk'] },
      smolensk:  { id: 'smolensk',  name: 'Смоленск',      owner: 'RUS', lat: 54.78, lng: 32.04, civFactories: 3, milFactories: 3, forts: 1, neighbors: ['minsk', 'kiev', 'moscow'] },
      moscow:    { id: 'moscow',    name: 'Москва',        owner: 'RUS', lat: 55.75, lng: 37.61, civFactories: 6, milFactories: 6, forts: 2, neighbors: ['smolensk'] },
      lowlands:  { id: 'lowlands',  name: 'Бенилюкс',      owner: 'FRA', lat: 50.85, lng: 4.35,  civFactories: 3, milFactories: 2, forts: 1, neighbors: ['rhine', 'paris', 'london'] },
      paris:     { id: 'paris',     name: 'Иль-де-Франс',  owner: 'FRA', lat: 48.85, lng: 2.35,  civFactories: 7, milFactories: 5, forts: 3, neighbors: ['rhine', 'lowlands', 'rome', 'london'] },
      rome:      { id: 'rome',      name: 'Лацио',         owner: 'ITA', lat: 41.90, lng: 12.49, civFactories: 5, milFactories: 5, forts: 1, neighbors: ['munich', 'vienna', 'paris'] },
      london:    { id: 'london',    name: 'Лондон',        owner: 'GBR', lat: 51.50, lng: -0.12, civFactories: 7, milFactories: 6, forts: 2, neighbors: ['lowlands', 'paris'] }
    },
    divisions: [
      { id: 'd1',  owner: 'DEU', templateKey: 'infantry',    name: '1. Infanterie-Div.',  region: 'breslau',  org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 },
      { id: 'd2',  owner: 'DEU', templateKey: 'armor',       name: '1. Panzer-Division',  region: 'breslau',  org: 85,  maxOrg: 85,  str: 100, atk: 38, def: 20, breakthrough: 34, width: 24, speed: 1.65, movingTo: null, progress: 0 },
      { id: 'd3',  owner: 'DEU', templateKey: 'infantry',    name: '11. Infanterie-Div.', region: 'konigs',   org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 },
      { id: 'd4',  owner: 'DEU', templateKey: 'motorized',   name: '2. Motorisierte',     region: 'rhine',    org: 95,  maxOrg: 95,  str: 100, atk: 24, def: 18, breakthrough: 18, width: 20, speed: 1.45, movingTo: null, progress: 0 },
      { id: 'd5',  owner: 'DEU', templateKey: 'mountaineer', name: '1. Gebirgs-Div.',     region: 'munich',   org: 110, maxOrg: 110, str: 100, atk: 20, def: 28, breakthrough: 12, width: 16, speed: 1.15, movingTo: null, progress: 0 },

      { id: 'd6',  owner: 'POL', templateKey: 'infantry',    name: '1. Dywizja Piechoty', region: 'warsaw',   org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 },
      { id: 'd7',  owner: 'POL', templateKey: 'infantry',    name: 'Armia Kraków',        region: 'lviv',     org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 },

      { id: 'd8',  owner: 'RUS', templateKey: 'infantry',    name: '1-я Стрелковая',      region: 'minsk',    org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 },
      { id: 'd9',  owner: 'RUS', templateKey: 'armor',       name: '1-й Мехкорпус',       region: 'kiev',     org: 85,  maxOrg: 85,  str: 100, atk: 38, def: 20, breakthrough: 34, width: 24, speed: 1.65, movingTo: null, progress: 0 },
      { id: 'd10', owner: 'RUS', templateKey: 'infantry',    name: '7-я Стрелковая',      region: 'smolensk', org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 },
      { id: 'd11', owner: 'RUS', templateKey: 'armor',       name: '2-й Танковый корпус', region: 'moscow',   org: 85,  maxOrg: 85,  str: 100, atk: 38, def: 20, breakthrough: 34, width: 24, speed: 1.65, movingTo: null, progress: 0 },

      { id: 'd12', owner: 'FRA', templateKey: 'infantry',    name: '1re Division d’Inf.', region: 'paris',    org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 },
      { id: 'd13', owner: 'FRA', templateKey: 'armor',       name: '1re Division Cuir.',  region: 'lowlands', org: 85,  maxOrg: 85,  str: 100, atk: 38, def: 20, breakthrough: 34, width: 24, speed: 1.65, movingTo: null, progress: 0 },

      { id: 'd14', owner: 'ITA', templateKey: 'infantry',    name: 'Divisione Ariete',    region: 'rome',     org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 },
      { id: 'd15', owner: 'GBR', templateKey: 'infantry',    name: '1st Infantry Div.',   region: 'london',   org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 },
      { id: 'd16', owner: 'CZE', templateKey: 'infantry',    name: '1. Pěší Divize',      region: 'prague',   org: 100, maxOrg: 100, str: 100, atk: 16, def: 22, breakthrough: 8,  width: 18, speed: 1.0,  movingTo: null, progress: 0 }
    ],
    logs: ['[1936.01.01 06:00] Старт сценария 1936 года. Выберите страну и отдавайте приказы.']
  };
}

module.exports = { createInitialState };
