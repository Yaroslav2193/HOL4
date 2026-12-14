const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const COLORS = ['#ff595e', '#1982c4', '#8ac926', '#ffca3a', '#9b5de5', '#00bbf9', '#f15bb5', '#fb8500'];

function createInitialState() {
  return {
    players: {}, // id -> { id, name, color, isBot, troops, money, goods, weaponLv, allianceId, treatyWith }
    // Владельцы стран по ISO-кодам (если null — нейтральная территория)
    countryOwners: {},
    // Гарнизоны / обороняющиеся войска в каждой стране
    countryGarrisons: {},
    // Строения игрока (суммарные или привязанные к его территориям)
    structures: {}, // playerId -> { cities, ports, factories, coastal }
    // Активные захваты территорий: прогресс (0..100%) идёт прямо по территории, войска тают в бою
    battles: [], // { id, targetIso, attackerId, defenderId, attackingTroops, defendingTroops, captureProgress, weaponLv }
    tradeOffers: [],
    diplomacyRequests: [],
    logs: ['Нажми на любую страну на карте, чтобы появиться там с 1 000 войск!']
  };
}

let state = createInitialState();

function logMsg(text) {
  state.logs.unshift(text);
  if (state.logs.length > 25) state.logs.length = 25;
}

function getPlayerCountries(playerId) {
  return Object.entries(state.countryOwners)
    .filter(([, ownerId]) => ownerId === playerId)
    .map(([iso]) => iso);
}

function hasPort(playerId) {
  return (state.structures[playerId]?.ports || 0) > 0;
}

function hasSeaAccess(playerId) {
  return Boolean(state.structures[playerId]?.coastal) || hasPort(playerId);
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

function spawnPlayerCountry(playerId, iso) {
  const p = state.players[playerId];
  if (!p || !iso) return;

  // Если уже есть страна — переносим базу в выбранную страну
  const currentOwned = getPlayerCountries(playerId);
  if (currentOwned.length === 0) {
    state.countryOwners[iso] = playerId;
    state.countryGarrisons[iso] = 650;
    state.structures[playerId] = { cities: 0, ports: 0, factories: 0, coastal: true };
    p.troops = 1000;
    p.money = 800; // Стартовый капитал умеренный, чтобы не скупать всё сразу
    p.goods = 25;
    p.weaponLv = 1;
    logMsg(`${p.name} появился в стране ${iso} (1 000 войск, $800).`);
  } else {
    const oldIso = currentOwned[0];
    delete state.countryOwners[oldIso];
    delete state.countryGarrisons[oldIso];
    state.countryOwners[iso] = playerId;
    state.countryGarrisons[iso] = 650;
    logMsg(`${p.name} перенёс стартовую территорию в ${iso}.`);
  }
}

// Пара разноцветных ботов на старте
function seedBots() {
  const bots = [
    { id: 'bot_1', name: 'Бот Красный', color: '#ff595e', iso: 'DEU' },
    { id: 'bot_2', name: 'Бот Зелёный', color: '#8ac926', iso: 'ITA' }
  ];
  bots.forEach(b => {
    state.players[b.id] = {
      id: b.id, name: b.name, color: b.color, isBot: true,
      troops: 1000, money: 800, goods: 25, weaponLv: 1, allianceId: null, treatyWith: []
    };
    spawnPlayerCountry(b.id, b.iso);
  });
}
seedBots();

function startTerritoryAttack(attackerId, targetIso, sendRatio = 0.45) {
  const att = state.players[attackerId];
  if (!att || !targetIso) return { ok: false, msg: 'Выберите страну для атаки' };

  const owned = getPlayerCountries(attackerId);
  if (owned.length === 0) {
    return { ok: false, msg: 'Сначала нажми на страну, чтобы появиться!' };
  }

  const currentOwner = state.countryOwners[targetIso] || null;
  if (currentOwner === attackerId) {
    return { ok: false, msg: 'Эта территория уже под твоим контролем!' };
  }
  if (currentOwner && areAlliedOrTruced(attackerId, currentOwner)) {
    return { ok: false, msg: 'Нельзя атаковать союзника или страну с перемирием!' };
  }

  const ratio = Math.max(0.15, Math.min(0.85, Number(sendRatio) || 0.45));
  const sent = Math.floor(att.troops * ratio);
  if (sent < 80) {
    return { ok: false, msg: 'Недостаточно войск для наступления (нужно от 80)!' };
  }

  att.troops -= sent;

  // Если уже идёт сражение за эту страну тем же атакующим — подбрасываем подкрепление
  const existing = state.battles.find(b => b.attackerId === attackerId && b.targetIso === targetIso);
  if (existing) {
    existing.attackingTroops += sent;
    existing.weaponLv = att.weaponLv;
    return { ok: true };
  }

  // Начальный гарнизон защищающейся территории
  const baseDef = currentOwner
    ? Math.max(250, Math.min(state.players[currentOwner]?.troops * 0.35 || 500, state.countryGarrisons[targetIso] || 500))
    : (state.countryGarrisons[targetIso] || 450);

  if (currentOwner && state.players[currentOwner]) {
    state.players[currentOwner].troops = Math.max(0, state.players[currentOwner].troops - Math.floor(baseDef * 0.25));
  }

  state.battles.push({
    id: 'bat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    targetIso,
    attackerId,
    defenderId: currentOwner,
    attackingTroops: sent,
    defendingTroops: Math.floor(baseDef),
    captureProgress: 0, // Постепенный захват территории 0..100%
    weaponLv: att.weaponLv
  });

  return { ok: true };
}

// Сбалансированный тик раз в 1 секунду (деньги и войска растут умеренно)
let secTick = 0;
setInterval(() => {
  secTick += 1;

  // 1. Постепенный рост войск от территорий и городов + умеренный доход денег
  for (const p of Object.values(state.players)) {
    const lands = getPlayerCountries(p.id).length;
    const st = state.structures[p.id] || { cities: 0, ports: 0, factories: 0 };

    if (lands > 0) {
      // Рост войск зависит от захваченных территорий и городов
      const troopGain = Math.round(14 + lands * 6 + st.cities * 16);
      p.troops += troopGain;

      // Деньги копятся плавно, а не лавиной
      const moneyGain = Math.round(18 + lands * 8 + st.cities * 10 + st.ports * 14);
      p.money += moneyGain;
    }

    if (st.factories > 0 && secTick % 2 === 0) {
      p.goods += st.factories * 2;
    }
  }

  // 2. Постепенный захват территории и живой бой (войска атакующих и защитников тают!)
  for (let i = state.battles.length - 1; i >= 0; i--) {
    const b = state.battles[i];
    const att = state.players[b.attackerId];
    if (!att) {
      state.battles.splice(i, 1);
      continue;
    }

    const defWeaponLv = b.defenderId && state.players[b.defenderId] ? state.players[b.defenderId].weaponLv : 1;
    const attPower = b.attackingTroops * (1 + (b.weaponLv - 1) * 0.22);
    const defPower = Math.max(1, b.defendingTroops) * (1 + (defWeaponLv - 1) * 0.22);

    // Взаимные потери бойцов каждый тик (оба отряда реально уменьшаются)
    const defCasualties = Math.max(12, Math.floor(attPower * 0.08));
    const attCasualties = Math.max(14, Math.floor(defPower * 0.095));

    b.defendingTroops = Math.max(0, b.defendingTroops - defCasualties);
    b.attackingTroops = Math.max(0, b.attackingTroops - attCasualties);

    // Продвижение захвата территории зависит от перевеса сил и оружия
    if (attPower > defPower && b.attackingTroops > 0) {
      const ratio = attPower / defPower;
      const advance = Math.min(9, Math.max(1.5, (ratio - 0.85) * 3.5));
      b.captureProgress = Math.min(100, b.captureProgress + advance);
    } else {
      // Если нападающих меньше или слабее оружие — наступление захлёбывается и откатывается
      b.captureProgress = Math.max(0, b.captureProgress - 4);
    }

    // Поражение атакующего: бойцы закончились или силы полностью разбиты при нулевом прогрессе
    if (b.attackingTroops <= 0 || (b.captureProgress <= 0 && b.attackingTroops < b.defendingTroops * 0.4)) {
      if (!att.isBot) {
        logMsg(`💀 ${att.name} проиграл бой за ${b.targetIso}: войск не хватило против обороны.`);
      }
      state.battles.splice(i, 1);
      continue;
    }

    // Успешный захват территории при достижении 100%
    if (b.captureProgress >= 100) {
      state.countryOwners[b.targetIso] = b.attackerId;
      state.countryGarrisons[b.targetIso] = Math.max(120, Math.floor(b.attackingTroops * 0.45));
      att.troops += Math.floor(b.attackingTroops * 0.55);

      if (!att.isBot) {
        logMsg(`🚩 ${att.name} захватил территорию ${b.targetIso}! Осталось бойцов: ${Math.floor(b.attackingTroops)}.`);
      }
      state.battles.splice(i, 1);
    }
  }

  // 3. Нечастые действия ботов
  if (secTick % 4 === 0) {
    const bots = Object.values(state.players).filter(p => p.isBot);
    const isoPool = ['FRA', 'ESP', 'POL', 'SWE', 'NOR', 'UKR', 'TUR', 'EGY', 'BRA', 'ARG'];
    for (const bot of bots) {
      if (bot.troops >= 950 && state.battles.filter(b => b.attackerId === bot.id).length < 1 && Math.random() < 0.35) {
        const targetIso = isoPool[Math.floor(Math.random() * isoPool.length)];
        if (state.countryOwners[targetIso] !== bot.id) {
          startTerritoryAttack(bot.id, targetIso, 0.4);
        }
      }
    }
  }

  io.emit('stateUpdate', state);
}, 1000);

io.on('connection', (socket) => {
  const idx = Object.values(state.players).filter(p => !p.isBot).length;
  const color = COLORS[idx % COLORS.length];

  state.players[socket.id] = {
    id: socket.id,
    name: `Игрок ${idx + 1}`,
    color,
    isBot: false,
    troops: 1000,
    money: 800,
    goods: 25,
    weaponLv: 1,
    allianceId: null,
    treatyWith: []
  };

  socket.emit('init', { playerId: socket.id, state });
  io.emit('stateUpdate', state);

  // Клик по стране: спавн в фазе выбора или начало/подкрепление захвата
  socket.on('countryClick', ({ iso, spawnMode, sendRatio }) => {
    const p = state.players[socket.id];
    if (!p || !iso) return;

    const myLands = getPlayerCountries(socket.id);
    if (myLands.length === 0 || spawnMode) {
      spawnPlayerCountry(socket.id, iso);
      io.emit('stateUpdate', state);
      return;
    }

    const res = startTerritoryAttack(socket.id, iso, sendRatio);
    if (!res.ok) socket.emit('toast', res.msg);
    io.emit('stateUpdate', state);
  });

  // Строительство с реалистичными ценами (не скупается за пару секунд)
  socket.on('buildAction', ({ kind }) => {
    const p = state.players[socket.id];
    if (!p) return;
    const lands = getPlayerCountries(socket.id);
    if (lands.length === 0) return socket.emit('toast', 'Сначала выбери страну на карте!');

    state.structures[socket.id] = state.structures[socket.id] || { cities: 0, ports: 0, factories: 0, coastal: true };
    const st = state.structures[socket.id];

    if (kind === 'city') {
      const cost = 1800 + st.cities * 1200;
      if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для города (сейчас $${Math.floor(p.money)}).`);
      p.money -= cost;
      st.cities += 1;
      logMsg(`🏙️ ${p.name} построил город (ур. ${st.cities}) — прирост войск стал быстрее.`);
    } else if (kind === 'port') {
      const cost = 2200 + st.ports * 1400;
      if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для порта (сейчас $${Math.floor(p.money)}).`);
      p.money -= cost;
      st.ports += 1;
      st.coastal = true;
      logMsg(`⚓ ${p.name} построил порт (ур. ${st.ports}) — доступна торговля с игроками!`);
    } else if (kind === 'factory') {
      const cost = 1600 + st.factories * 1100;
      if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для завода (сейчас $${Math.floor(p.money)}).`);
      p.money -= cost;
      st.factories += 1;
      logMsg(`🏭 ${p.name} построил завод (ур. ${st.factories}).`);
    } else if (kind === 'weapon') {
      const cost = 1500 * p.weaponLv;
      if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для улучшения оружия до ур. ${p.weaponLv + 1}.`);
      p.money -= cost;
      p.weaponLv += 1;
      logMsg(`🔫 ${p.name} улучшил оружие до уровня ${p.weaponLv}!`);
    }

    io.emit('stateUpdate', state);
  });

  // Торговля через порт между игроками
  socket.on('createTrade', ({ targetPlayerId, goodsAmount, price }) => {
    const seller = state.players[socket.id];
    const buyer = state.players[targetPlayerId];
    if (!seller || !buyer || seller.id === buyer.id) return;
    if (!hasPort(seller.id) || !hasPort(buyer.id)) {
      return socket.emit('toast', 'Для торговли порт должен быть у обоих игроков!');
    }
    const qty = Math.max(5, Math.min(seller.goods, Number(goodsAmount) || 10));
    const askPrice = Math.max(100, Number(price) || 400);
    if (seller.goods < qty) return socket.emit('toast', 'Недостаточно товаров.');

    state.tradeOffers.push({
      id: 'tr_' + Date.now(),
      sellerId: seller.id,
      targetPlayerId: buyer.id,
      goods: qty,
      price: askPrice
    });
    logMsg(`⚓ ${seller.name} предложил сделку: ${qty} тв. за $${askPrice}.`);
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
      return socket.emit('toast', 'Не хватает денег или товаров для сделки.');
    }
    buyer.money -= offer.price;
    buyer.goods += offer.goods;
    seller.goods -= offer.goods;
    seller.money += offer.price;
    state.tradeOffers.splice(idx, 1);
    logMsg(`🤝 ${buyer.name} купил ${offer.goods} тв. у ${seller.name} за $${offer.price}.`);
    io.emit('stateUpdate', state);
  });

  // Переговоры и альянсы
  socket.on('proposeDiplomacy', ({ targetPlayerId, kind }) => {
    const sender = state.players[socket.id];
    const target = state.players[targetPlayerId];
    if (!sender || !target || sender.id === target.id) return;
    state.diplomacyRequests.push({
      id: 'dip_' + Date.now(),
      fromId: sender.id,
      toId: target.id,
      kind
    });
    logMsg(`📜 ${sender.name} предложил (${kind === 'alliance' ? 'альянс' : 'перемирие'}) игроку ${target.name}.`);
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
        logMsg(`🏳️ ${pFrom.name} и ${pTo.name} объединились в альянс!`);
      } else {
        pFrom.treatyWith = pFrom.treatyWith || [];
        pTo.treatyWith = pTo.treatyWith || [];
        if (!pFrom.treatyWith.includes(pTo.id)) pFrom.treatyWith.push(pTo.id);
        if (!pTo.treatyWith.includes(pFrom.id)) pTo.treatyWith.push(pFrom.id);
        logMsg(`🕊️ ${pFrom.name} и ${pTo.name} заключили перемирие.`);
      }
    }
    io.emit('stateUpdate', state);
  });

  socket.on('disconnect', () => {
    Object.keys(state.countryOwners).forEach(iso => {
      if (state.countryOwners[iso] === socket.id) delete state.countryOwners[iso];
    });
    delete state.players[socket.id];
    delete state.structures[socket.id];
    io.emit('stateUpdate', state);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Cartoon Frontline World server on ${PORT}`));
