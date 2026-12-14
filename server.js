const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Сетка мира (удобное разрешение для быстрой синхронизации и чётких пикселей на телефоне)
const COLS = 160;
const ROWS = 80;

const COLORS = ['#22c55e', '#3b82f6', '#ef4444', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16'];

// Упрощённая маска материков по координатам (gx: 0..COLS-1, gy: 0..ROWS-1)
// 1 = зелёная суша, 0 = синий океан
function isLandCell(gx, gy) {
  const lon = (gx / COLS) * 360 - 180; // -180..180
  const lat = 80 - (gy / ROWS) * 160;  // 80..-80

  // Северная Америка
  if (lat > 15 && lat < 70 && lon > -165 && lon < -55) {
    if (lat < 25 && lon > -82) return false;
    return true;
  }
  // Южная Америка
  if (lat >= -55 && lat <= 12 && lon > -80 && lon < -35) {
    const taper = (12 - lat) / 67;
    if (lon < -80 + taper * 12 && lon > -80 - taper * 10) return true;
    if (lon >= -78 && lon <= -36) return true;
  }
  // Европа
  if (lat >= 36 && lat <= 71 && lon >= -10 && lon <= 40) {
    if (lat < 41 && lon < -2) return false;
    return true;
  }
  // Африка
  if (lat >= -35 && lat < 36 && lon >= -17 && lon <= 51) {
    if (lat > 20 && lon > 36) return false;
    return true;
  }
  // Азия / Россия
  if (lat >= 5 && lat <= 74 && lon > 40 && lon <= 175) {
    if (lat < 20 && lon > 105 && lon < 130) return false;
    return true;
  }
  // Австралия
  if (lat >= -39 && lat <= -11 && lon >= 113 && lon <= 154) {
    return true;
  }

  return false;
}

function isCoastalCell(gx, gy) {
  if (!isLandCell(gx, gy)) return false;
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1]
  ];
  return dirs.some(([dx, dy]) => !isLandCell(gx + dx, gy + dy));
}

function createInitialState() {
  // owners: Uint16Array / массив строк длиной COLS*ROWS (null = ничья)
  const owners = new Array(COLS * ROWS).fill(null);

  return {
    cols: COLS,
    rows: ROWS,
    owners, // индекс = gy * COLS + gx -> playerId или null
    players: {}, // id -> { id, name, color, isBot, troops, money, goods, weaponLv, allianceId }
    // Здания, поставленные игроком в конкретных клетках (gx, gy) своей территории
    // { id, ownerId, type: 'city'|'factory'|'port', gx, gy, level, linkedTo: buildingId|null }
    buildings: [],
    // Активные попиксельные атаки: { id, attackerId, targetGx, targetGy, troops, isNaval, stepCounter }
    pixelAttacks: [],
    tradeOffers: [],
    logs: ['Нажми на зелёную сушу, чтобы появиться как маленький участок и строить инфраструктуру!']
  };
}

let state = createInitialState();

function addLog(msg) {
  state.logs.unshift(msg);
  if (state.logs.length > 25) state.logs.length = 25;
}

function idxOf(gx, gy) {
  return gy * COLS + gx;
}

function inBounds(gx, gy) {
  return gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS;
}

function countOwnedPixels(playerId) {
  let cnt = 0;
  for (let i = 0; i < state.owners.length; i++) {
    if (state.owners[i] === playerId) cnt++;
  }
  return cnt;
}

function playerHasSeaAccess(playerId) {
  for (let gy = 0; gy < ROWS; gy++) {
    for (let gx = 0; gx < COLS; gx++) {
      if (state.owners[idxOf(gx, gy)] === playerId && isCoastalCell(gx, gy)) {
        return true;
      }
    }
  }
  return false;
}

function areAllied(p1Id, p2Id) {
  if (!p1Id || !p2Id) return false;
  if (p1Id === p2Id) return true;
  const p1 = state.players[p1Id];
  const p2 = state.players[p2Id];
  return Boolean(p1 && p2 && p1.allianceId && p1.allianceId === p2.allianceId);
}

// Спавн маленького стартового участка (радиус ~2 пикселя) в выбранной точке суши
function spawnSmallPatch(playerId, gx, gy) {
  const p = state.players[playerId];
  if (!p) return { ok: false, msg: 'Игрок не найден' };
  if (!inBounds(gx, gy) || !isLandCell(gx, gy)) {
    return { ok: false, msg: 'Появляться можно только на зелёной суше!' };
  }

  // Если уже есть участок — ставим новый маленький стартовый очаг в выбранной точке
  let claimed = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy <= 4) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (inBounds(nx, ny) && isLandCell(nx, ny)) {
          const curOwner = state.owners[idxOf(nx, ny)];
          if (!curOwner || curOwner === playerId) {
            state.owners[idxOf(nx, ny)] = playerId;
            claimed++;
          }
        }
      }
    }
  }

  p.troops = Math.max(p.troops, 1000);
  if (!p.money) p.money = 900;
  if (!p.goods) p.goods = 30;
  addLog(`${p.name} основал небольшой участок (${claimed} пикс.) на суше.`);
  return { ok: true };
}

// Инициализируем пару стартовых ботов
function seedBots() {
  const bots = [
    { id: 'bot_1', name: 'Бот Зелёный', color: '#16a34a', gx: 84, gy: 24 },
    { id: 'bot_2', name: 'Бот Красный', color: '#dc2626', gx: 86, gy: 38 }
  ];
  for (const b of bots) {
    state.players[b.id] = {
      id: b.id, name: b.name, color: b.color, isBot: true,
      troops: 1000, money: 900, goods: 30, weaponLv: 1, allianceId: null
    };
    spawnSmallPatch(b.id, b.gx, b.gy);
  }
}
seedBots();

// Проверка: граничит ли клетка (tx, ty) по суше с пикселем игрока
function bordersPlayerOnLand(playerId, tx, ty) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  return dirs.some(([dx, dy]) => {
    const nx = tx + dx;
    const ny = ty + dy;
    return inBounds(nx, ny) && state.owners[idxOf(nx, ny)] === playerId;
  });
}

// Запуск попиксельного захвата от нажатой точки
function startPixelAttack(attackerId, tx, ty, sendRatio = 0.45) {
  const att = state.players[attackerId];
  if (!att) return { ok: false, msg: 'Игрок не найден' };
  if (!inBounds(tx, ty)) return { ok: false, msg: 'Вне карты' };

  const targetOwner = state.owners[idxOf(tx, ty)];
  if (targetOwner === attackerId) {
    return { ok: false, msg: 'Этот пиксель уже твой!' };
  }
  if (targetOwner && areAllied(attackerId, targetOwner)) {
    return { ok: false, msg: 'Нельзя атаковать союзника по альянсу!' };
  }

  const onLand = isLandCell(tx, ty);
  const byLand = onLand && bordersPlayerOnLand(attackerId, tx, ty);
  let isNaval = false;

  if (!byLand) {
    // Без сухопутной границы захват возможен только при наличии выхода к морю
    if (!playerHasSeaAccess(attackerId)) {
      return { ok: false, msg: 'Нет сухопутной границы и нет выхода к морю!' };
    }
    if (!onLand || !isCoastalCell(tx, ty)) {
      return { ok: false, msg: 'Морской захват возможен только на прибрежную сушу!' };
    }
    isNaval = true;
  }

  const ratio = Math.max(0.15, Math.min(0.85, Number(sendRatio) || 0.45));
  const sent = Math.floor(att.troops * ratio);
  if (sent < 60) {
    return { ok: false, msg: 'Недостаточно войск для наступления (нужно от 60)!' };
  }

  att.troops -= sent;
  state.pixelAttacks.push({
    id: 'pa_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    attackerId,
    targetGx: tx,
    targetGy: ty,
    troops: sent,
    isNaval,
    tickAcc: 0
  });

  return { ok: true };
}

// Подсчёт силы инфраструктуры игрока (связанные между собой города, заводы и порты усиливают друг друга)
function getInfraStats(playerId) {
  const myB = state.buildings.filter(b => b.ownerId === playerId);
  const cities = myB.filter(b => b.type === 'city');
  const factories = myB.filter(b => b.type === 'factory');
  const ports = myB.filter(b => b.type === 'port');

  // Считаем связи инфраструктуры (линии между зданиями игрока)
  let linksCount = 0;
  for (const b of myB) {
    if (b.linkedTo && myB.some(other => other.id === b.linkedTo)) {
      linksCount++;
    }
  }

  const infraBonus = 1 + linksCount * 0.15;
  return {
    citiesCount: cities.length,
    factoriesCount: factories.length,
    portsCount: ports.length,
    linksCount,
    infraBonus
  };
}

// Тик каждые 300 мс: попиксельный захват, работа инфраструктуры и рост войск/денег
let loopTick = 0;
setInterval(() => {
  loopTick += 1;

  // 1. Каждую секунду (~3.3 тика): экономика, инфраструктура и рост войск
  if (loopTick % 3 === 0) {
    for (const p of Object.values(state.players)) {
      const pixels = countOwnedPixels(p.id);
      if (pixels === 0) continue;

      const inf = getInfraStats(p.id);
      // Появление войск зависит от площади захваченной территории, числа городов и связанной инфраструктуры
      const troopRate = Math.round((8 + pixels * 1.6 + inf.citiesCount * 14) * inf.infraBonus);
      p.troops += troopRate;

      // Доход денег зависит от территории, портов, заводов и инфраструктуры
      const moneyRate = Math.round((10 + pixels * 1.4 + inf.portsCount * 18 + inf.factoriesCount * 12) * inf.infraBonus);
      p.money += moneyRate;

      // Заводы производят товары для торговли через порт
      if (inf.factoriesCount > 0) {
        p.goods += Math.max(1, Math.round(inf.factoriesCount * 1.5 * inf.infraBonus));
      }
    }
  }

  // 2. Попиксельное продвижение: наступающий захватывает пиксели по одному, тратя бойцов в столкновениях
  for (let i = state.pixelAttacks.length - 1; i >= 0; i--) {
    const atk = state.pixelAttacks[i];
    const pAtt = state.players[atk.attackerId];
    if (!pAtt || atk.troops <= 0) {
      state.pixelAttacks.splice(i, 1);
      continue;
    }

    // Скорость захвата пикселей зависит от оставшихся бойцов и уровня оружия
    const power = atk.troops * (1 + (pAtt.weaponLv - 1) * 0.25);
    const speedFactor = Math.min(2.5, Math.max(0.5, power / 650));
    atk.tickAcc += (atk.isNaval ? 0.35 : 0.65) * speedFactor;

    if (atk.tickAcc >= 1) {
      atk.tickAcc -= 1;

      // Находим ближайший неподконтрольный пиксель суши рядом с очагом атаки
      const candidates = [];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = atk.targetGx + dx;
          const ny = atk.targetGy + dy;
          if (!inBounds(nx, ny) || !isLandCell(nx, ny)) continue;
          const owner = state.owners[idxOf(nx, ny)];
          if (owner !== atk.attackerId && !areAllied(atk.attackerId, owner)) {
            const dist = Math.hypot(dx, dy);
            candidates.push({ nx, ny, owner, dist });
          }
        }
      }

      if (candidates.length === 0) {
        // Возвращаем остаток бойцов в резерв
        pAtt.troops += Math.floor(atk.troops);
        state.pixelAttacks.splice(i, 1);
        continue;
      }

      candidates.sort((a, b) => a.dist - b.dist);
      const cell = candidates[0];

      // Оборона пикселя (если принадлежит врагу/боту — сильнее, если нейтральный — слабее)
      const defPlayer = cell.owner ? state.players[cell.owner] : null;
      const defWeapon = defPlayer ? defPlayer.weaponLv : 1;
      const defCost = (cell.owner ? 95 : 45) * (1 + (defWeapon - 1) * 0.25);

      if (power >= defCost) {
        // Захватываем 1 пиксель и теряем часть бойцов на штурме
        const loss = Math.max(12, Math.floor(defCost * 0.45));
        atk.troops = Math.max(0, atk.troops - loss);
        state.owners[idxOf(cell.nx, cell.ny)] = atk.attackerId;
        atk.targetGx = cell.nx;
        atk.targetGy = cell.ny;

        if (defPlayer && defPlayer.troops > 20) {
          defPlayer.troops = Math.max(0, defPlayer.troops - 15);
        }
      } else {
        // Бойцов или оружия не хватает для прорыва пикселя — отряд несёт потери и может проиграть
        atk.troops -= Math.max(25, Math.floor(defCost * 0.6));
        if (atk.troops <= 0) {
          if (!pAtt.isBot) {
            addLog(`💀 ${pAtt.name} потерял отряд при попиксельном захвате (не хватило сил/оружия).`);
          }
          state.pixelAttacks.splice(i, 1);
        }
      }
    }
  }

  // 3. Поведение ботов: попиксельно расширяются на суше
  if (loopTick % 6 === 0) {
    for (const bot of Object.values(state.players).filter(p => p.isBot)) {
      if (bot.troops >= 750 && state.pixelAttacks.filter(a => a.attackerId === bot.id).length < 2) {
        // Ищем пограничный пиксель бота
        for (let gy = 1; gy < ROWS - 1; gy++) {
          for (let gx = 1; gx < COLS - 1; gx++) {
            if (state.owners[idxOf(gx, gy)] === bot.id) {
              const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]];
              for (const [dx, dy] of adj) {
                const nx = gx + dx;
                const ny = gy + dy;
                if (isLandCell(nx, ny) && state.owners[idxOf(nx, ny)] !== bot.id) {
                  startPixelAttack(bot.id, nx, ny, 0.35);
                  break;
                }
              }
              break;
            }
          }
        }
      }
    }
  }

  io.emit('stateUpdate', state);
}, 300);

io.on('connection', (socket) => {
  const idx = Object.values(state.players).filter(p => !p.isBot).length;
  const color = COLORS[idx % COLORS.length];

  state.players[socket.id] = {
    id: socket.id,
    name: `Игрок ${idx + 1}`,
    color,
    isBot: false,
    troops: 1000,
    money: 900,
    goods: 30,
    weaponLv: 1,
    allianceId: null
  };

  socket.emit('init', { playerId: socket.id, state });
  io.emit('stateUpdate', state);

  // Клик по клетке карты (gx, gy): спавн, постройка города/завода/порта на своей земле, прокладка инфраструктуры или попиксельная атака
  socket.on('cellClick', ({ gx, gy, tool, sendRatio }) => {
    const p = state.players[socket.id];
    if (!p || !inBounds(gx, gy)) return;

    const myPixels = countOwnedPixels(socket.id);
    if (myPixels === 0 || tool === 'spawn') {
      const res = spawnSmallPatch(socket.id, gx, gy);
      if (!res.ok) socket.emit('toast', res.msg);
      io.emit('stateUpdate', state);
      return;
    }

    // Установка города / завода / порта в конкретной точке СВОЕЙ территории
    if (tool === 'city' || tool === 'factory' || tool === 'port') {
      if (state.owners[idxOf(gx, gy)] !== socket.id) {
        return socket.emit('toast', 'Строить города, заводы и порты можно только на своей территории!');
      }
      if (tool === 'port' && !isCoastalCell(gx, gy)) {
        return socket.emit('toast', 'Порт нужно ставить на берегу (возле синего океана)!');
      }

      const costs = { city: 750, factory: 650, port: 850 };
      const cost = costs[tool];
      if (p.money < cost) {
        return socket.emit('toast', `Не хватает денег (нужно $${cost}).`);
      }

      p.money -= cost;
      const prevBuilding = state.buildings.find(b => b.ownerId === socket.id);
      const newB = {
        id: 'b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        ownerId: socket.id,
        type: tool,
        gx,
        gy,
        level: 1,
        // Автоматически соединяем линией инфраструктуры с предыдущим зданием игрока
        linkedTo: prevBuilding ? prevBuilding.id : null
      };
      state.buildings.push(newB);

      const names = { city: 'Город', factory: 'Завод', port: 'Порт' };
      addLog(`${p.name} построил ${names[tool]} (${gx},${gy})${newB.linkedTo ? ' и провёл инфраструктуру' : ''}.`);
      io.emit('stateUpdate', state);
      return;
    }

    // Прокладка/соединение инфраструктуры между двумя своими зданиями
    if (tool === 'infra') {
      if (state.owners[idxOf(gx, gy)] !== socket.id) {
        return socket.emit('toast', 'Инфраструктура строится только на своей территории!');
      }
      if (p.money < 300) {
        return socket.emit('toast', 'Нужно $300 для прокладки инфраструктуры.');
      }
      const myB = state.buildings.filter(b => b.ownerId === socket.id);
      if (myB.length < 2) {
        return socket.emit('toast', 'Построй минимум 2 объекта (город, завод или порт), чтобы связать их!');
      }
      p.money -= 300;
      const last = myB[myB.length - 1];
      const first = myB[0];
      last.linkedTo = first.id;
      addLog(`${p.name} соединил объекты инфраструктурой — производство и рост войск ускорены!`);
      io.emit('stateUpdate', state);
      return;
    }

    // По умолчанию: попиксельный захват выбранной точки
    const res = startPixelAttack(socket.id, gx, gy, sendRatio);
    if (!res.ok) socket.emit('toast', res.msg);
    io.emit('stateUpdate', state);
  });

  // Улучшение оружия
  socket.on('upgradeWeapon', () => {
    const p = state.players[socket.id];
    if (!p) return;
    const cost = 800 * p.weaponLv;
    if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для улучшения оружия.`);
    p.money -= cost;
    p.weaponLv += 1;
    addLog(`🔫 ${p.name} улучшил оружие до уровня ${p.weaponLv}!`);
    io.emit('stateUpdate', state);
  });

  // Торговля между игроками (работает при наличии порта)
  socket.on('sendTrade', ({ targetId, goods, price }) => {
    const seller = state.players[socket.id];
    const buyer = state.players[targetId];
    if (!seller || !buyer || seller.id === buyer.id) return;

    const sellerPorts = state.buildings.filter(b => b.ownerId === seller.id && b.type === 'port').length;
    const buyerPorts = state.buildings.filter(b => b.ownerId === buyer.id && b.type === 'port').length;
    if (sellerPorts === 0 || buyerPorts === 0) {
      return socket.emit('toast', 'Для торговли порт должен быть построен у обоих игроков!');
    }

    const qty = Math.max(5, Math.min(seller.goods, Number(goods) || 10));
    const ask = Math.max(50, Number(price) || 350);
    if (seller.goods < qty) return socket.emit('toast', 'Недостаточно товаров.');

    state.tradeOffers.push({
      id: 'tr_' + Date.now(),
      sellerId: seller.id,
      targetId: buyer.id,
      goods: qty,
      price: ask
    });
    addLog(`⚓ ${seller.name} предложил сделку: ${qty} тв. за $${ask}.`);
    io.emit('stateUpdate', state);
  });

  socket.on('buyTrade', (offerId) => {
    const idx = state.tradeOffers.findIndex(o => o.id === offerId);
    if (idx === -1) return;
    const offer = state.tradeOffers[idx];
    const buyer = state.players[socket.id];
    const seller = state.players[offer.sellerId];
    if (!buyer || !seller || buyer.id !== offer.targetId) return;
    if (buyer.money < offer.price || seller.goods < offer.goods) {
      return socket.emit('toast', 'Не хватает денег или товаров.');
    }
    buyer.money -= offer.price;
    buyer.goods += offer.goods;
    seller.goods -= offer.goods;
    seller.money += offer.price;
    state.tradeOffers.splice(idx, 1);
    addLog(`🤝 ${buyer.name} купил ${offer.goods} тв. у ${seller.name} за $${offer.price}.`);
    io.emit('stateUpdate', state);
  });

  // Альянс с другим игроком
  socket.on('joinAllianceWith', (targetId) => {
    const me = state.players[socket.id];
    const other = state.players[targetId];
    if (!me || !other || me.id === other.id) return;
    const allyId = me.allianceId || other.allianceId || ('ally_' + Date.now());
    me.allianceId = allyId;
    other.allianceId = allyId;
    addLog(`🏳️ ${me.name} и ${other.name} заключили альянс!`);
    io.emit('stateUpdate', state);
  });

  socket.on('disconnect', () => {
    for (let i = 0; i < state.owners.length; i++) {
      if (state.owners[i] === socket.id) state.owners[i] = null;
    }
    state.buildings = state.buildings.filter(b => b.ownerId !== socket.id);
    delete state.players[socket.id];
    io.emit('stateUpdate', state);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Pixel RoWorld Infrastructure server running on ${PORT}`));
