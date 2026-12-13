const WORLD_VICTORY_PCT = 80;

function createRoWorldState() {
  return {
    victoryThreshold: WORLD_VICTORY_PCT,
    winner: null,
    paused: false,
    speed: 1, // 1, 2, 3
    players: {}, // socketId -> { countryCode, name }
    alliances: {
      // allianceId -> { id, name, leader, color, members: [] }
    },
    countries: {
      USA: { code: 'USA', name: 'США', iso: 'USA', color: '#2563eb', money: 250000, manpower: 400000, allianceId: null },
      RUS: { code: 'RUS', name: 'Россия', iso: 'RUS', color: '#dc2626', money: 240000, manpower: 450000, allianceId: null },
      DEU: { code: 'DEU', name: 'Германия', iso: 'DEU', color: '#475569', money: 180000, manpower: 260000, allianceId: null },
      GBR: { code: 'GBR', name: 'Великобритания', iso: 'GBR', color: '#9333ea', money: 190000, manpower: 240000, allianceId: null },
      FRA: { code: 'FRA', name: 'Франция', iso: 'FRA', color: '#0284c7', money: 170000, manpower: 220000, allianceId: null },
      ITA: { code: 'ITA', name: 'Италия', iso: 'ITA', color: '#16a34a', money: 140000, manpower: 190000, allianceId: null },
      POL: { code: 'POL', name: 'Польша', iso: 'POL', color: '#eab308', money: 110000, manpower: 160000, allianceId: null },
      TUR: { code: 'TUR', name: 'Турция', iso: 'TUR', color: '#e11d48', money: 120000, manpower: 180000, allianceId: null },
      EGY: { code: 'EGY', name: 'Египет', iso: 'EGY', color: '#d97706', money: 105000, manpower: 150000, allianceId: null },
      BRA: { code: 'BRA', name: 'Бразилия', iso: 'BRA', color: '#059669', money: 135000, manpower: 210000, allianceId: null }
    },
    // Территории (узлы/провинции с портовым признаком, зданиями и войсками)
    territories: {
      t_ny:     { id: 't_ny',     name: 'Нью-Йорк (Порт)',     owner: 'USA', isPort: true,  lat: 40.71, lng: -74.00, troops: 85000,  cityLv: 3, portLv: 2, factoryLv: 2, neighbors: ['t_dc', 't_london', 't_rio'] },
      t_dc:     { id: 't_dc',     name: 'Вашингтон',           owner: 'USA', isPort: false, lat: 38.90, lng: -77.03, troops: 70000,  cityLv: 2, portLv: 0, factoryLv: 2, neighbors: ['t_ny', 't_rio'] },
      t_rio:    { id: 't_rio',    name: 'Рио-де-Жанейро (Порт)',owner:'BRA', isPort: true,  lat: -22.90,lng: -43.17, troops: 65000,  cityLv: 2, portLv: 2, factoryLv: 1, neighbors: ['t_ny', 't_dc', 't_cairo'] },
      t_london: { id: 't_london', name: 'Лондон (Порт)',       owner: 'GBR', isPort: true,  lat: 51.50, lng: -0.12,  troops: 75000,  cityLv: 3, portLv: 3, factoryLv: 2, neighbors: ['t_ny', 't_paris', 't_berlin'] },
      t_paris:  { id: 't_paris',  name: 'Париж',               owner: 'FRA', isPort: false, lat: 48.85, lng: 2.35,   troops: 70000,  cityLv: 3, portLv: 0, factoryLv: 2, neighbors: ['t_london', 't_berlin', 't_rome'] },
      t_berlin: { id: 't_berlin', name: 'Берлин',              owner: 'DEU', isPort: false, lat: 52.52, lng: 13.40,  troops: 80000,  cityLv: 3, portLv: 0, factoryLv: 3, neighbors: ['t_london', 't_paris', 't_warsaw', 't_rome'] },
      t_warsaw: { id: 't_warsaw', name: 'Варшава',             owner: 'POL', isPort: false, lat: 52.22, lng: 21.01,  troops: 55000,  cityLv: 2, portLv: 0, factoryLv: 1, neighbors: ['t_berlin', 't_moscow', 't_ist'] },
      t_rome:   { id: 't_rome',   name: 'Рим (Порт)',          owner: 'ITA', isPort: true,  lat: 41.90, lng: 12.49,  troops: 60000,  cityLv: 2, portLv: 2, factoryLv: 2, neighbors: ['t_paris', 't_berlin', 't_ist', 't_cairo'] },
      t_ist:    { id: 't_ist',    name: 'Стамбул (Порт)',      owner: 'TUR', isPort: true,  lat: 41.00, lng: 28.97,  troops: 58000,  cityLv: 2, portLv: 2, factoryLv: 1, neighbors: ['t_warsaw', 't_rome', 't_moscow', 't_cairo'] },
      t_cairo:  { id: 't_cairo',  name: 'Каир (Порт)',         owner: 'EGY', isPort: true,  lat: 30.04, lng: 31.23,  troops: 50000,  cityLv: 2, portLv: 2, factoryLv: 1, neighbors: ['t_rome', 't_ist', 't_rio'] },
      t_moscow: { id: 't_moscow', name: 'Москва',              owner: 'RUS', isPort: false, lat: 55.75, lng: 37.61,  troops: 95000,  cityLv: 3, portLv: 0, factoryLv: 3, neighbors: ['t_warsaw', 't_ist', 't_spb'] },
      t_spb:    { id: 't_spb',    name: 'Санкт-Петербург (Порт)',owner:'RUS', isPort: true,  lat: 59.93, lng: 30.33,  troops: 75000,  cityLv: 3, portLv: 2, factoryLv: 2, neighbors: ['t_moscow', 't_warsaw'] }
    },
    events: ['Мир RoWorld запущен! Захвати 80% территорий для победы.']
  };
}

function pushEvent(state, text) {
  state.events.unshift(text);
  if (state.events.length > 25) state.events.length = 25;
}

function areAllied(state, c1, c2) {
  if (!c1 || !c2) return false;
  if (c1 === c2) return true;
  const a1 = state.countries[c1]?.allianceId;
  const a2 = state.countries[c2]?.allianceId;
  return Boolean(a1 && a1 === a2);
}

function getWorldControlStats(state) {
  const allTerritories = Object.values(state.territories);
  const total = allTerritories.length || 1;
  const counts = {};
  for (const t of allTerritories) {
    counts[t.owner] = (counts[t.owner] || 0) + 1;
  }
  const pctByCountry = {};
  for (const code of Object.keys(state.countries)) {
    pctByCountry[code] = Math.round(((counts[code] || 0) / total) * 100);
  }
  return { counts, total, pctByCountry };
}

function calculateCountryIncome(state, countryCode) {
  let moneyPerSec = 1200;
  let manpowerPerSec = 1500;
  for (const t of Object.values(state.territories)) {
    if (t.owner === countryCode) {
      moneyPerSec += 1800 + t.cityLv * 1400 + t.portLv * 1900 + t.factoryLv * 1200;
      manpowerPerSec += 1200 + t.cityLv * 1500;
    }
  }
  return { moneyPerSec, manpowerPerSec };
}

function tickRoWorld(state) {
  if (state.paused || state.winner) return;

  const mult = state.speed || 1;

  // Экономика и прирост войск в территориях
  for (const code of Object.keys(state.countries)) {
    const inc = calculateCountryIncome(state, code);
    state.countries[code].money += inc.moneyPerSec * mult;
    state.countries[code].manpower += inc.manpowerPerSec * mult;
  }

  for (const t of Object.values(state.territories)) {
    const cap = 150000 + t.cityLv * 60000 + t.factoryLv * 45000;
    if (t.troops < cap) {
      const growth = (1200 + t.cityLv * 700 + t.factoryLv * 900) * mult;
      t.troops = Math.min(cap, t.troops + growth);
    }
  }

  // Проверка победы при контроле 80% мира (в одиночку или альянсом)
  const { pctByCountry } = getWorldControlStats(state);
  for (const [code, pct] of Object.entries(pctByCountry)) {
    if (pct >= state.victoryThreshold) {
      state.winner = { code, name: state.countries[code].name, pct };
      pushEvent(state, `🏆 ПОБЕДА! ${state.countries[code].name} контролирует ${pct}% мира!`);
      break;
    }
  }
}

function deployTroops(state, countryCode, territoryId, amount) {
  const c = state.countries[countryCode];
  const t = state.territories[territoryId];
  if (!c || !t || t.owner !== countryCode || state.winner) return { ok: false, reason: 'Нельзя развернуть войска здесь' };

  const troopsToAdd = Math.max(1000, Math.floor(amount));
  const moneyCost = troopsToAdd * 2;
  if (c.money < moneyCost || c.manpower < troopsToAdd) {
    return { ok: false, reason: 'Недостаточно средств или людских ресурсов' };
  }

  c.money -= moneyCost;
  c.manpower -= troopsToAdd;
  t.troops += troopsToAdd;
  return { ok: true };
}

function constructBuilding(state, countryCode, territoryId, buildingType) {
  const c = state.countries[countryCode];
  const t = state.territories[territoryId];
  if (!c || !t || t.owner !== countryCode || state.winner) return { ok: false, reason: 'Недоступно' };

  if (buildingType === 'city') {
    if (t.cityLv >= 10) return { ok: false, reason: 'Макс. уровень города (10)' };
    const cost = 45000 * t.cityLv;
    if (c.money < cost) return { ok: false, reason: `Нужно $${cost.toLocaleString()}` };
    c.money -= cost;
    t.cityLv += 1;
    pushEvent(state, `🏙️ ${c.name} развил город в «${t.name}» до ур. ${t.cityLv}`);
    return { ok: true };
  }

  if (buildingType === 'port') {
    if (!t.isPort) return { ok: false, reason: 'Порт можно строить только в прибрежных регионах' };
    if (t.portLv >= 10) return { ok: false, reason: 'Макс. уровень порта (10)' };
    const cost = 55000 * (t.portLv + 1);
    if (c.money < cost) return { ok: false, reason: `Нужно $${cost.toLocaleString()}` };
    c.money -= cost;
    t.portLv += 1;
    pushEvent(state, `⚓ ${c.name} расширил порт в «${t.name}» до ур. ${t.portLv}`);
    return { ok: true };
  }

  if (buildingType === 'factory') {
    if (t.factoryLv >= 10) return { ok: false, reason: 'Макс. уровень заводов (10)' };
    const cost = 50000 * t.factoryLv;
    if (c.money < cost) return { ok: false, reason: `Нужно $${cost.toLocaleString()}` };
    c.money -= cost;
    t.factoryLv += 1;
    pushEvent(state, `🏭 ${c.name} построил завод в «${t.name}» до ур. ${t.factoryLv}`);
    return { ok: true };
  }

  return { ok: false, reason: 'Неизвестная постройка' };
}

function attackTerritory(state, countryCode, fromId, toId) {
  if (state.winner) return { ok: false, reason: 'Партия уже завершена' };
  const from = state.territories[fromId];
  const to = state.territories[toId];
  if (!from || !to || from.owner !== countryCode) return { ok: false, reason: 'Выберите свою территорию' };
  if (!from.neighbors.includes(toId)) return { ok: false, reason: 'Регионы не соединены напрямую' };
  if (to.owner === countryCode) return { ok: false, reason: 'Это уже ваша территория' };
  if (areAllied(state, countryCode, to.owner)) return { ok: false, reason: 'Нельзя атаковать союзника по альянсу!' };
  if (from.troops < 5000) return { ok: false, reason: 'Мало войск для атаки (нужно от 5 000)' };

  // Морской бонус, если атака идёт из региона с портом
  const portAttackBonus = from.portLv > 0 ? 1 + from.portLv * 0.05 : 1;
  const defBonus = 1 + to.cityLv * 0.04;

  const sending = Math.floor(from.troops * 0.75);
  from.troops -= sending;

  const effectiveAtk = sending * portAttackBonus;
  const effectiveDef = to.troops * defBonus;

  if (effectiveAtk > effectiveDef) {
    const survivors = Math.max(2000, Math.floor((effectiveAtk - effectiveDef) / portAttackBonus));
    const prevOwnerName = state.countries[to.owner]?.name || to.owner;
    to.owner = countryCode;
    to.troops = survivors;
    pushEvent(state, `⚔️ ${state.countries[countryCode].name} захватил «${to.name}» у ${prevOwnerName}!`);
    return { ok: true, captured: true };
  } else {
    const remainingDef = Math.max(1000, Math.floor((effectiveDef - effectiveAtk) / defBonus));
    to.troops = remainingDef;
    pushEvent(state, `🛡️ Атака ${state.countries[countryCode].name} на «${to.name}» отбита!`);
    return { ok: true, captured: false };
  }
}

function createOrJoinAlliance(state, countryCode, allianceNameOrId) {
  const c = state.countries[countryCode];
  if (!c) return { ok: false };

  // Если передан существующий ID альянса — вступаем
  if (state.alliances[allianceNameOrId]) {
    const al = state.alliances[allianceNameOrId];
    if (!al.members.includes(countryCode)) {
      al.members.push(countryCode);
    }
    c.allianceId = al.id;
    pushEvent(state, `🤝 ${c.name} вступил в альянс «${al.name}»!`);
    return { ok: true };
  }

  // Иначе создаём новый альянс
  const id = 'al_' + countryCode + '_' + Date.now().toString(36);
  const name = (allianceNameOrId && allianceNameOrId.trim()) || `Союз ${c.name}`;
  state.alliances[id] = {
    id,
    name,
    leader: countryCode,
    color: c.color,
    members: [countryCode]
  };
  c.allianceId = id;
  pushEvent(state, `🏳️ ${c.name} основал альянс «${name}»!`);
  return { ok: true };
}

function leaveAlliance(state, countryCode) {
  const c = state.countries[countryCode];
  if (!c || !c.allianceId) return { ok: false };
  const al = state.alliances[c.allianceId];
  if (al) {
    al.members = al.members.filter(m => m !== countryCode);
    if (al.members.length === 0) {
      delete state.alliances[al.id];
    }
  }
  c.allianceId = null;
  pushEvent(state, `🚪 ${c.name} вышел из альянса.`);
  return { ok: true };
}

module.exports = {
  createRoWorldState,
  tickRoWorld,
  deployTroops,
  constructBuilding,
  attackTerritory,
  createOrJoinAlliance,
  leaveAlliance,
  getWorldControlStats,
  calculateCountryIncome
};
