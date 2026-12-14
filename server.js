const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#06b6d4', '#f97316', '#ec4899'];

// Небольшие стартовые территории / точки по миру (без целых стран и городов)
function createInitialState() {
  const sectors = {
    s1:  { id: 's1',  name: 'Сектор Атлантика-Север', lat: 51.5, lng: -1.5,  coastal: true,  ownerId: null, troops: 400, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s2:  { id: 's2',  name: 'Сектор Ла-Манш',          lat: 48.8, lng: 2.3,   coastal: true,  ownerId: null, troops: 400, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s3:  { id: 's3',  name: 'Сектор Рейн-Центр',      lat: 50.9, lng: 7.0,   coastal: false, ownerId: null, troops: 450, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s4:  { id: 's4',  name: 'Сектор Эльба',           lat: 52.5, lng: 13.4,  coastal: false, ownerId: null, troops: 450, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s5:  { id: 's5',  name: 'Сектор Висла',           lat: 52.2, lng: 21.0,  coastal: false, ownerId: null, troops: 400, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s6:  { id: 's6',  name: 'Сектор Балтика-Юг',      lat: 54.4, lng: 18.6,  coastal: true,  ownerId: null, troops: 400, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s7:  { id: 's7',  name: 'Сектор Дунай',           lat: 48.2, lng: 16.3,  coastal: false, ownerId: null, troops: 400, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s8:  { id: 's8',  name: 'Сектор Тибр',             lat: 41.9, lng: 12.5,  coastal: true,  ownerId: null, troops: 400, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s9:  { id: 's9',  name: 'Сектор Пиренеи',         lat: 40.4, lng: -3.7,  coastal: true,  ownerId: null, troops: 400, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s10: { id: 's10', name: 'Сектор Днепр',           lat: 50.4, lng: 30.5,  coastal: false, ownerId: null, troops: 450, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s11: { id: 's11', name: 'Сектор Волга-Запад',     lat: 55.7, lng: 37.6,  coastal: false, ownerId: null, troops: 500, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s12: { id: 's12', name: 'Сектор Нева',            lat: 59.9, lng: 30.3,  coastal: true,  ownerId: null, troops: 450, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s13: { id: 's13', name: 'Сектор Босфор',          lat: 41.0, lng: 29.0,  coastal: true,  ownerId: null, troops: 450, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s14: { id: 's14', name: 'Сектор Нил-Дельта',      lat: 30.0, lng: 31.2,  coastal: true,  ownerId: null, troops: 400, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s15: { id: 's15', name: 'Сектор Гудзон',          lat: 40.7, lng: -74.0, coastal: true,  ownerId: null, troops: 450, city: 0, port: 0, factory: 0, radiusKm: 180 },
    s16: { id: 's16', name: 'Сектор Гуанабара',       lat: -22.9,lng: -43.2, coastal: true,  ownerId: null, troops: 400, city: 0, port: 0, factory: 0, radiusKm: 180 }
  };

  return {
    players: {}, // id -> { id, name, color, isBot, troops, money, goods, weaponLv, allianceId, treatyWith: [] }
    sectors,
    // Захват идёт прямо на карте: от стартовой точки к цели, медленно или быстро в зависимости от сил
    campaigns: [],
    // Торговые предложения между игроками при наличии порта
    tradeOffers: [],
    // Переговоры / запросы в альянс
    diplomacyRequests: [],
    logs: ['Нажми в любую точку на карте, чтобы появиться на маленькой территории с 1 000 войск!']
  };
}

let state = createInitialState();

function logMsg(text) {
  state.logs.unshift(text);
  if (state.logs.length > 25) state.logs.length = 25;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function hasPort(playerId) {
  return Object.values(state.sectors).some(s => s.ownerId === playerId && s.port > 0);
}

function hasCoastalTerritory(playerId) {
  return Object.values(state.sectors).some(s => s.ownerId === playerId && s.coastal);
}

function areAlliedOrTruced(p1Id, p2Id) {
  if (!p1Id || !p2Id || p1Id === p2Id) return true;
  const p1 = state.players[p1Id];
  const p2 = state.players[p2Id];
  if (!p1 || !p2) return false;
  if (p1.allianceId && p1.allianceId === p2.allianceId) return true;
  if (Array.isArray(p1.treatyWith) && p1.treatyWith.includes(p2Id)) return true;
  return false;
}

function findNearestSector(lat, lng) {
  let best = null;
  let bestDist = Infinity;
  for (const s of Object.values(state.sectors)) {
    const d = haversineKm(lat, lng, s.lat, s.lng);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

function spawnAtPoint(playerId, lat, lng) {
  const p = state.players[playerId];
  if (!p) return;

  // Если игрок уже спавнился — переносим маленькую стартовую территорию в выбранную точку
  let owned = Object.values(state.sectors).filter(s => s.ownerId === playerId);
  if (owned.length === 0) {
    const nearest = findNearestSector(lat, lng) || Object.values(state.sectors)[0];
    nearest.ownerId = playerId;
    nearest.lat = lat;
    nearest.lng = lng;
    nearest.radiusKm = 160;
    nearest.troops = 1000;
    p.troops = 1000;
    p.money = 1500;
    p.goods = 40;
    p.weaponLv = 1;
    logMsg(`${p.name} появился на маленькой территории «${nearest.name}» (1 000 войск).`);
  } else {
    const base = owned[0];
    base.lat = lat;
    base.lng = lng;
    base.radiusKm = 160;
    logMsg(`${p.name} перенёс базовый сектор в новую точку.`);
  }
}

// Инициализируем пару разноцветных ботов на старте, чтобы мир сразу жил
function seedInitialBots() {
  const botCoords = [
    { name: 'Бот Север', lat: 52.3, lng: 13.5, color: '#ef4444' },
    { name: 'Бот Юг',    lat: 41.9, lng: 12.5, color: '#22c55e' }
  ];
  botCoords.forEach((b, idx) => {
    const id = 'bot_seed_' + (idx + 1);
    state.players[id] = {
      id,
      name: b.name,
      color: b.color,
      isBot: true,
      troops: 1000,
      money: 1500,
      goods: 50,
      weaponLv: 1,
      allianceId: null,
      treatyWith: []
    };
    spawnAtPoint(id, b.lat, b.lng);
  });
}

seedInitialBots();

// Запуск затяжного наступления к заданным координатам на карте
function startCampaign(attackerId, targetLat, targetLng, forceAmount) {
  const att = state.players[attackerId];
  if (!att) return { ok: false, msg: 'Игрок не найден' };

  const mySectors = Object.values(state.sectors).filter(s => s.ownerId === attackerId);
  if (mySectors.length === 0) {
    return { ok: false, msg: 'Сначала нажми на карту, чтобы появиться на территории!' };
  }

  const send = Math.max(100, Math.min(att.troops, Number(forceAmount) || Math.floor(att.troops * 0.4)));
  if (att.troops < send || send < 100) {
    return { ok: false, msg: 'Недостаточно войск для наступления (нужно от 100)!' };
  }

  // Находим ближайший наш сектор как точку старта атаки
  let startSec = mySectors[0];
  let minD = Infinity;
  for (const s of mySectors) {
    const d = haversineKm(s.lat, s.lng, targetLat, targetLng);
    if (d < minD) {
      minD = d;
      startSec = s;
    }
  }

  // Если цель далеко по воде — проверяем выход к морю у игрока
  const isSeaCrossing = minD > 950;
  if (isSeaCrossing && !hasCoastalTerritory(attackerId)) {
    return { ok: false, msg: 'Слишком далеко через море! Сначала займи прибрежную территорию.' };
  }

  // Проверяем, нет ли в точке цели союзника или страны с перемирием
  const targetSec = findNearestSector(targetLat, targetLng);
  if (targetSec && targetSec.ownerId && targetSec.ownerId !== attackerId) {
    if (areAlliedOrTruced(attackerId, targetSec.ownerId)) {
      return { ok: false, msg: 'Нельзя атаковать союзника или сторону переговоров!' };
    }
  }

  att.troops -= send;

  state.campaigns.push({
    id: 'cmp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    attackerId,
    startLat: startSec.lat,
    startLng: startSec.lng,
    curLat: startSec.lat,
    curLng: startSec.lng,
    targetLat,
    targetLng,
    troops: send,
    weaponLv: att.weaponLv,
    isSeaCrossing,
    status: 'MARCHING' // 'MARCHING' -> 'FIGHTING'
  });

  return { ok: true };
}

// Тик каждые 400 мс: рост войск от городов и территорий, торговля, затяжные бои и продвижение по карте
setInterval(() => {
  const territoryCountByOwner = {};
  const citySumByOwner = {};
  const factorySumByOwner = {};

  for (const s of Object.values(state.sectors)) {
    if (s.ownerId) {
      territoryCountByOwner[s.ownerId] = (territoryCountByOwner[s.ownerId] || 0) + 1;
      citySumByOwner[s.ownerId] = (citySumByOwner[s.ownerId] || 0) + (s.city || 0);
      factorySumByOwner[s.ownerId] = (factorySumByOwner[s.ownerId] || 0) + (s.factory || 0);
    }
  }

  // 1. Пополнение войск (зависит от захваченных территорий и построенных городов) и производство товаров на заводах
  for (const p of Object.values(state.players)) {
    const lands = territoryCountByOwner[p.id] || 0;
    const cities = citySumByOwner[p.id] || 0;
    const factories = factorySumByOwner[p.id] || 0;

    if (lands > 0) {
      // Чем больше захваченных территорий и городов — тем быстрее появляются войска
      const troopGain = Math.round(12 + lands * 8 + cities * 18);
      p.troops += troopGain;
      p.money += Math.round(15 + lands * 10 + cities * 12);
    }
    if (factories > 0) {
      p.goods += factories * 2;
    }
  }

  // 2. Продвижение кампаний прямо по карте и затяжные сражения с учётом войск и оружия
  for (let i = state.campaigns.length - 1; i >= 0; i--) {
    const cmp = state.campaigns[i];
    const att = state.players[cmp.attackerId];
    if (!att || cmp.troops <= 0) {
      state.campaigns.splice(i, 1);
      continue;
    }

    const distToTarget = haversineKm(cmp.curLat, cmp.curLng, cmp.targetLat, cmp.targetLng);

    // Скорость продвижения на карте зависит от численности войск (больше войск — быстрее марш)
    const troopSpeedFactor = Math.min(2.6, Math.max(0.55, cmp.troops / 700));
    const stepKm = (cmp.isSeaCrossing ? 28 : 42) * troopSpeedFactor;

    if (distToTarget > stepKm) {
      // Медленное или быстрое продвижение координат по карте к цели
      const ratio = stepKm / distToTarget;
      cmp.curLat += (cmp.targetLat - cmp.startLat) * 0.08 * troopSpeedFactor;
      // Точное направление к цели
      const dLat = cmp.targetLat - cmp.curLat;
      const dLng = cmp.targetLng - cmp.curLng;
      const len = Math.hypot(dLat, dLng) || 1;
      const degStep = (stepKm / 111);
      cmp.curLat += (dLat / len) * degStep;
      cmp.curLng += (dLng / len) * degStep;
      cmp.status = 'MARCHING';
    } else {
      // Дошли до точки цели — начинается затяжное сражение!
      cmp.curLat = cmp.targetLat;
      cmp.curLng = cmp.targetLng;
      cmp.status = 'FIGHTING';

      const targetSec = findNearestSector(cmp.targetLat, cmp.targetLng);
      const defender = targetSec && targetSec.ownerId && targetSec.ownerId !== cmp.attackerId
        ? state.players[targetSec.ownerId]
        : null;

      const attFirepower = cmp.troops * (1 + (cmp.weaponLv - 1) * 0.28);
      const defTroops = defender ? Math.max(80, Math.min(defender.troops * 0.35, targetSec.troops + 150)) : (targetSec ? targetSec.garrison : 120);
      const defWeaponLv = defender ? defender.weaponLv : 1;
      const defFirepower = defTroops * (1 + (defWeaponLv - 1) * 0.28);

      // Затяжной бой: урон наносится порциями каждый тик
      const attDmg = Math.max(15, Math.floor(attFirepower * 0.09));
      const defDmg = Math.max(15, Math.floor(defFirepower * 0.11));

      if (targetSec && targetSec.ownerId !== cmp.attackerId) {
        targetSec.garrison = Math.max(0, targetSec.garrison - attDmg);
        if (defender) {
          defender.troops = Math.max(0, defender.troops - Math.floor(attDmg * 0.4));
        }
      }
      cmp.troops -= defDmg;

      // Проверяем исход боя
      const currentDefStrength = targetSec && targetSec.ownerId !== cmp.attackerId
        ? targetSec.garrison * (1 + (defWeaponLv - 1) * 0.25)
        : 0;

      if (cmp.troops <= 0) {
        // Атакующий проиграл сражение (меньше войск или слабее оружие)
        if (!att.isBot) {
          logMsg(`💀 ${att.name} проиграл сражение (оружие ур.${cmp.weaponLv})!`);
        }
        state.campaigns.splice(i, 1);
      } else if (currentDefStrength <= 10) {
        // Захват завершён: расширяем территорию и присоединяем сектор
        if (targetSec) {
          targetSec.ownerId = cmp.attackerId;
          targetSec.garrison = Math.floor(cmp.troops * 0.4);
          targetSec.radiusKm = Math.min(420, (targetSec.radiusKm || 180) + 60);
        }
        att.troops += Math.floor(cmp.troops * 0.6);
        if (!att.isBot) {
          logMsg(`🚩 ${att.name} захватил территорию (осталось сил: ${Math.floor(cmp.troops)})!`);
        }
        state.campaigns.splice(i, 1);
      }
    }
  }

  // 3. Простой ИИ ботов (строят города/порты/заводы и начинают наступления)
  const bots = Object.values(state.players).filter(p => p.isBot);
  for (const bot of bots) {
    const botSecs = Object.values(state.sectors).filter(s => s.ownerId === bot.id);
    if (botSecs.length > 0 && bot.money >= 900 && Math.random() < 0.15) {
      const sec = botSecs[0];
      bot.money -= 900;
      sec.city += 1;
    }
    if (bot.troops >= 900 && state.campaigns.filter(c => c.attackerId === bot.id).length < 2 && Math.random() < 0.12) {
      const base = botSecs[0];
      if (base) {
        startCampaign(bot.id, base.lat + (Math.random() - 0.5) * 14, base.lng + (Math.random() - 0.5) * 18, 450);
      }
    }
  }

  io.emit('stateUpdate', state);
}, 400);

io.on('connection', (socket) => {
  const idx = Object.values(state.players).filter(p => !p.isBot).length;
  const color = COLORS[idx % COLORS.length];

  state.players[socket.id] = {
    id: socket.id,
    name: `Игрок ${idx + 1}`,
    color,
    isBot: false,
    troops: 1000,
    money: 1500,
    goods: 40,
    weaponLv: 1,
    allianceId: null,
    treatyWith: []
  };

  socket.emit('init', { playerId: socket.id, state });
  io.emit('stateUpdate', state);

  // Клик в любую точку на карте: спавн на маленькой территории (1000 войск) либо начало наступления
  socket.on('mapClick', ({ lat, lng, mode, sendRatio }) => {
    const p = state.players[socket.id];
    if (!p) return;

    const mySecs = Object.values(state.sectors).filter(s => s.ownerId === socket.id);
    if (mySecs.length === 0 || mode === 'spawn') {
      spawnAtPoint(socket.id, lat, lng);
      io.emit('stateUpdate', state);
      return;
    }

    const ratio = Math.max(0.15, Math.min(0.9, Number(sendRatio) || 0.45));
    const amount = Math.floor(p.troops * ratio);
    const res = startCampaign(socket.id, lat, lng, amount);
    if (!res.ok) socket.emit('toast', res.msg);
    io.emit('stateUpdate', state);
  });

  // Строительство: город (ускоряет появление войск), порт (открывает торговлю), завод (производит товары), улучшение оружия
  socket.on('buildAction', ({ kind }) => {
    const p = state.players[socket.id];
    if (!p) return;
    const mySecs = Object.values(state.sectors).filter(s => s.ownerId === socket.id);
    if (mySecs.length === 0) return socket.emit('toast', 'Сначала появись на карте!');

    const baseSec = mySecs[0];

    if (kind === 'city') {
      const cost = 700 + baseSec.city * 400;
      if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для строительства города.`);
      p.money -= cost;
      baseSec.city += 1;
      logMsg(`🏙️ ${p.name} построил город (ур. ${baseSec.city}) — прирост войск ускорен!`);
    } else if (kind === 'port') {
      const cost = 800 + baseSec.port * 450;
      if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для строительства порта.`);
      p.money -= cost;
      baseSec.port += 1;
      baseSec.coastal = true;
      logMsg(`⚓ ${p.name} построил порт (ур. ${baseSec.port}) — доступна торговля с игроками!`);
    } else if (kind === 'factory') {
      const cost = 650 + baseSec.factory * 350;
      if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для завода.`);
      p.money -= cost;
      baseSec.factory += 1;
      logMsg(`🏭 ${p.name} построил завод (ур. ${baseSec.factory}) — идёт производство товаров.`);
    } else if (kind === 'weapon') {
      const cost = 600 * p.weaponLv;
      if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для улучшения оружия до ур. ${p.weaponLv + 1}.`);
      p.money -= cost;
      p.weaponLv += 1;
      logMsg(`🔫 ${p.name} улучшил вооружение до уровня ${p.weaponLv}!`);
    }

    io.emit('stateUpdate', state);
  });

  // Торговля с другими игроками (требуется наличие порта)
  socket.on('createTrade', ({ targetPlayerId, goodsAmount, price }) => {
    const seller = state.players[socket.id];
    const buyer = state.players[targetPlayerId];
    if (!seller || !buyer || seller.id === buyer.id) return;

    if (!hasPort(seller.id) || !hasPort(buyer.id)) {
      return socket.emit('toast', 'Для торговли порт должен быть у обоих игроков!');
    }

    const qty = Math.max(5, Math.min(seller.goods, Number(goodsAmount) || 10));
    const askPrice = Math.max(50, Number(price) || 300);
    if (seller.goods < qty) return socket.emit('toast', 'Недостаточно товаров на складе.');

    state.tradeOffers.push({
      id: 'tr_' + Date.now(),
      sellerId: seller.id,
      targetPlayerId: buyer.id,
      goods: qty,
      price: askPrice
    });
    logMsg(`⚓ ${seller.name} выставил торговое предложение (${qty} тв. за $${askPrice}) для ${buyer.name}.`);
    io.emit('stateUpdate', state);
  });

  socket.on('acceptTrade', (offerId) => {
    const idx = state.tradeOffers.findIndex(o => o.id === offerId);
    if (idx === -1) return;
    const offer = state.tradeOffers[idx];
    const buyer = state.players[socket.id];
    const seller = state.players[offer.sellerId];
    if (!buyer || !seller || buyer.id !== offer.targetPlayerId) return;
    if (buyer.money < offer.price || seller.goods < offer.goods) {
      return socket.emit('toast', 'Недостаточно средств или товаров для сделки.');
    }

    buyer.money -= offer.price;
    buyer.goods += offer.goods;
    seller.goods -= offer.goods;
    seller.money += offer.price;
    state.tradeOffers.splice(idx, 1);
    logMsg(`🤝 Морская сделка: ${buyer.name} купил ${offer.goods} тв. у ${seller.name} за $${offer.price}.`);
    io.emit('stateUpdate', state);
  });

  // Переговоры и вступление в альянсы
  socket.on('proposeDiplomacy', ({ targetPlayerId, kind }) => {
    const sender = state.players[socket.id];
    const target = state.players[targetPlayerId];
    if (!sender || !target || sender.id === target.id) return;

    state.diplomacyRequests.push({
      id: 'dip_' + Date.now(),
      fromId: sender.id,
      toId: target.id,
      kind // 'alliance' или 'truce'
    });
    logMsg(`📜 ${sender.name} отправил предложение (${kind === 'alliance' ? 'вступить в альянс' : 'перемирие'}) игроку ${target.name}.`);
    io.emit('stateUpdate', state);
  });

  socket.on('replyDiplomacy', ({ reqId, accept }) => {
    const idx = state.diplomacyRequests.findIndex(r => r.id === reqId);
    if (idx === -1) return;
    const req = state.diplomacyRequests[idx];
    const pFrom = state.players[req.fromId];
    const pTo = state.players[req.toId];
    state.diplomacyRequests.splice(idx, 1);

    if (accept && pFrom && pTo) {
      if (req.kind === 'alliance') {
        const alId = pFrom.allianceId || pTo.allianceId || ('ally_' + Date.now());
        pFrom.allianceId = alId;
        pTo.allianceId = alId;
        logMsg(`🏳️ ${pFrom.name} и ${pTo.name} заключили альянс!`);
      } else {
        pFrom.treatyWith = pFrom.treatyWith || [];
        pTo.treatyWith = pTo.treatyWith || [];
        if (!pFrom.treatyWith.includes(pTo.id)) pFrom.treatyWith.push(pTo.id);
        if (!pTo.treatyWith.includes(pFrom.id)) pTo.treatyWith.push(pFrom.id);
        logMsg(`🕊️ ${pFrom.name} и ${pTo.name} договорились о перемирии.`);
      }
    }
    io.emit('stateUpdate', state);
  });

  socket.on('disconnect', () => {
    Object.values(state.sectors).forEach(s => {
      if (s.ownerId === socket.id) s.ownerId = null;
    });
    delete state.players[socket.id];
    io.emit('stateUpdate', state);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`RoWorld Frontline War server on ${PORT}`));
