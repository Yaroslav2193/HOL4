const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const COLS = 220;
const ROWS = 110;

const COLORS = ['#22c55e', '#3b82f6', '#ef4444', '#eab308', '#a855f7', '#06b6d4', '#f97316', '#ec4899'];

function createState() {
  return {
    cols: COLS,
    rows: ROWS,
    // Маска суши (1 = суша, 0 = вода), заполняется из реальной карты мира
    land: new Array(COLS * ROWS).fill(0),
    // Владелец каждого пикселя: playerId или null
    owners: new Array(COLS * ROWS).fill(null),
    players: {}, // id -> { id, name, color, isBot, troops, money, goods, weaponLv, allianceId }
    // Здания на конкретных координатах (gx, gy): { id, ownerId, type: 'city'|'factory'|'port', gx, gy, linkTo }
    buildings: [],
    // Активные попиксельные атаки: { id, attackerId, gx, gy, troops, acc }
    attacks: [],
    trades: [],
    logs: ['Нажми на сушу, чтобы появиться на маленьком участке с 1 000 войск!']
  };
}

let state = createState();
let landInitialized = false;

function log(msg) {
  state.logs.unshift(msg);
  if (state.logs.length > 25) state.logs.length = 25;
}

function idx(gx, gy) {
  return gy * COLS + gx;
}

function valid(gx, gy) {
  return gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS;
}

function isLand(gx, gy) {
  return valid(gx, gy) && state.land[idx(gx, gy)] === 1;
}

function isCoastal(gx, gy) {
  if (!isLand(gx, gy)) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (valid(gx + dx, gy + dy) && state.land[idx(gx + dx, gy + dy)] === 0) {
        return true;
      }
    }
  }
  return false;
}

function pixelCount(playerId) {
  let c = 0;
  for (let i = 0; i < state.owners.length; i++) {
    if (state.owners[i] === playerId) c++;
  }
  return c;
}

function hasSea(playerId) {
  for (let gy = 0; gy < ROWS; gy++) {
    for (let gx = 0; gx < COLS; gx++) {
      if (state.owners[idx(gx, gy)] === playerId && isCoastal(gx, gy)) return true;
    }
  }
  return false;
}

function hasPort(playerId) {
  return state.buildings.some(b => b.ownerId === playerId && b.type === 'port');
}

function allied(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const pa = state.players[a];
  const pb = state.players[b];
  return Boolean(pa && pb && pa.allianceId && pa.allianceId === pb.allianceId);
}

function spawnPatch(playerId, gx, gy) {
  const p = state.players[playerId];
  if (!p) return { ok: false, msg: 'Игрок не найден' };
  if (!isLand(gx, gy)) return { ok: false, msg: 'Появиться можно только на суше!' };

  let placed = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy <= 4) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (isLand(nx, ny)) {
          const cur = state.owners[idx(nx, ny)];
          if (!cur || cur === playerId) {
            state.owners[idx(nx, ny)] = playerId;
            placed++;
          }
        }
      }
    }
  }

  p.troops = Math.max(p.troops, 1000);
  if (!p.money) p.money = 900;
  if (!p.goods) p.goods = 25;
  log(`${p.name} появился на небольшом участке (${placed} пикс.) с 1 000 войск.`);
  return { ok: true };
}

function seedBots() {
  const spots = [
    { id: 'bot_1', name: 'Бот 1', color: '#ef4444', gx: 115, gy: 32 },
    { id: 'bot_2', name: 'Бот 2', color: '#eab308', gx: 118, gy: 48 }
  ];
  for (const s of spots) {
    state.players[s.id] = {
      id: s.id, name: s.name, color: s.color, isBot: true,
      troops: 1000, money: 900, goods: 25, weaponLv: 1, allianceId: null
    };
    if (isLand(s.gx, s.gy)) {
      spawnPatch(s.id, s.gx, s.gy);
    }
  }
}

function nearOwnedLand(playerId, tx, ty) {
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (valid(nx, ny) && state.owners[idx(nx, ny)] === playerId) {
        return true;
      }
    }
  }
  return false;
}

function startAttack(attackerId, tx, ty, ratio = 0.45) {
  const att = state.players[attackerId];
  if (!att || !valid(tx, ty)) return { ok: false, msg: 'Неверная точка' };
  if (!isLand(tx, ty)) return { ok: false, msg: 'Атаковать можно сушу (или берег через море)!' };

  const targetOwner = state.owners[idx(tx, ty)];
  if (targetOwner === attackerId) return { ok: false, msg: 'Это уже твоя территория!' };
  if (targetOwner && allied(attackerId, targetOwner)) return { ok: false, msg: 'Это союзник по альянсу!' };

  const nearLand = nearOwnedLand(attackerId, tx, ty);
  if (!nearLand && !hasSea(attackerId)) {
    return { ok: false, msg: 'Слишком далеко от твоей земли и нет выхода к морю!' };
  }
  if (!nearLand && !isCoastal(tx, ty)) {
    return { ok: false, msg: 'С моря можно высаживаться только на побережье!' };
  }

  const r = Math.max(0.15, Math.min(0.85, Number(ratio) || 0.45));
  const sent = Math.floor(att.troops * r);
  if (sent < 50) return { ok: false, msg: 'Недостаточно войск для атаки (нужно от 50)!' };

  att.troops -= sent;
  state.attacks.push({
    id: 'atk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    attackerId,
    gx: tx,
    gy: ty,
    troops: sent,
    acc: 0
  });

  return { ok: true };
}

function getInfraMultiplier(playerId) {
  const mine = state.buildings.filter(b => b.ownerId === playerId);
  const links = mine.filter(b => b.linkTo && mine.some(o => o.id === b.linkTo)).length;
  const cities = mine.filter(b => b.type === 'city').length;
  const factories = mine.filter(b => b.type === 'factory').length;
  const ports = mine.filter(b => b.type === 'port').length;
  return {
    cities,
    factories,
    ports,
    links,
    mult: 1 + links * 0.15
  };
}

let tick = 0;
setInterval(() => {
  tick += 1;

  if (tick % 3 === 0) {
    for (const p of Object.values(state.players)) {
      const px = pixelCount(p.id);
      if (px === 0) continue;
      const inf = getInfraMultiplier(p.id);

      // Войска растут от захваченных пикселей, городов и связанной инфраструктуры
      p.troops += Math.round((10 + px * 1.2 + inf.cities * 15) * inf.mult);
      // Деньги копятся плавно от территории, портов, заводов и инфраструктуры
      p.money += Math.round((12 + px * 1.0 + inf.ports * 16 + inf.factories * 12) * inf.mult);
      // Заводы дают товары для торговли
      if (inf.factories > 0) {
        p.goods += Math.max(1, Math.round(inf.factories * 1.5 * inf.mult));
      }
    }
  }

  // Попиксельный захват шаг за шагом
  for (let i = state.attacks.length - 1; i >= 0; i--) {
    const a = state.attacks[i];
    const att = state.players[a.attackerId];
    if (!att || a.troops <= 0) {
      state.attacks.splice(i, 1);
      continue;
    }

    const power = a.troops * (1 + (att.weaponLv - 1) * 0.25);
    const speed = Math.min(2.6, Math.max(0.5, power / 600));
    a.acc += 0.7 * speed;

    while (a.acc >= 1 && a.troops > 0) {
      a.acc -= 1;

      // Ищем ближайший неподконтрольный пиксель суши рядом с текущей точкой фронта
      let best = null;
      let bestDist = Infinity;
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const nx = a.gx + dx;
          const ny = a.gy + dy;
          if (!isLand(nx, ny)) continue;
          const curOwner = state.owners[idx(nx, ny)];
          if (curOwner !== a.attackerId && !allied(a.attackerId, curOwner)) {
            const d = Math.hypot(dx, dy);
            if (d < bestDist) {
              bestDist = d;
              best = { nx, ny, curOwner };
            }
          }
        }
      }

      if (!best) {
        att.troops += Math.floor(a.troops);
        a.troops = 0;
        break;
      }

      const def = best.curOwner ? state.players[best.curOwner] : null;
      const defPower = (best.curOwner ? 85 : 40) * (1 + ((def?.weaponLv || 1) - 1) * 0.25);

      if (power >= defPower) {
        const loss = Math.max(10, Math.floor(defPower * 0.42));
        a.troops = Math.max(0, a.troops - loss);
        state.owners[idx(best.nx, best.ny)] = a.attackerId;
        a.gx = best.nx;
        a.gy = best.ny;
        if (def && def.troops > 10) {
          def.troops = Math.max(0, def.troops - 12);
        }
      } else {
        a.troops -= Math.max(22, Math.floor(defPower * 0.65));
        if (a.troops <= 0 && !att.isBot) {
          log(`💀 ${att.name} проиграл бой при захвате: не хватило войск/оружия.`);
        }
      }
    }

    if (a.troops <= 0) {
      state.attacks.splice(i, 1);
    }
  }

  // Небольшая активность ботов
  if (tick % 8 === 0) {
    for (const bot of Object.values(state.players).filter(p => p.isBot)) {
      if (bot.troops >= 800 && state.attacks.filter(a => a.attackerId === bot.id).length < 2) {
        for (let gy = 2; gy < ROWS - 2; gy++) {
          for (let gx = 2; gx < COLS - 2; gx++) {
            if (state.owners[idx(gx, gy)] === bot.id) {
              const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
              for (const [dx, dy] of dirs) {
                if (isLand(gx + dx, gy + dy) && state.owners[idx(gx + dx, gy + dy)] !== bot.id) {
                  startAttack(bot.id, gx + dx, gy + dy, 0.35);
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

  io.emit('state', state);
}, 300);

io.on('connection', (socket) => {
  const idxNum = Object.values(state.players).filter(p => !p.isBot).length;
  const color = COLORS[idxNum % COLORS.length];

  state.players[socket.id] = {
    id: socket.id,
    name: `Игрок ${idxNum + 1}`,
    color,
    isBot: false,
    troops: 1000,
    money: 900,
    goods: 25,
    weaponLv: 1,
    allianceId: null
  };

  socket.emit('init', { id: socket.id, state });
  io.emit('state', state);

  // Клиент присылает реальную маску суши/океана по карте мира один раз при загрузке
  socket.on('syncLandMask', (maskArr) => {
    if (Array.isArray(maskArr) && maskArr.length === COLS * ROWS && !landInitialized) {
      state.land = maskArr.map(v => (v ? 1 : 0));
      landInitialized = true;
      seedBots();
      io.emit('state', state);
    }
  });

  socket.on('clickCell', ({ gx, gy, tool, ratio }) => {
    const p = state.players[socket.id];
    if (!p || !valid(gx, gy)) return;

    if (pixelCount(socket.id) === 0 || tool === 'spawn') {
      const res = spawnPatch(socket.id, gx, gy);
      if (!res.ok) socket.emit('toast', res.msg);
      io.emit('state', state);
      return;
    }

    if (tool === 'city' || tool === 'factory' || tool === 'port') {
      if (state.owners[idx(gx, gy)] !== socket.id) {
        return socket.emit('toast', 'Строить можно только на своей территории!');
      }
      if (tool === 'port' && !isCoastal(gx, gy)) {
        return socket.emit('toast', 'Порт нужно ставить на берегу у воды!');
      }
      const priceMap = { city: 750, factory: 650, port: 850 };
      const cost = priceMap[tool];
      if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для постройки.`);

      p.money -= cost;
      const prev = state.buildings.find(b => b.ownerId === socket.id);
      const b = {
        id: 'b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        ownerId: socket.id,
        type: tool,
        gx,
        gy,
        linkTo: prev ? prev.id : null
      };
      state.buildings.push(b);
      const labels = { city: 'Город', factory: 'Завод', port: 'Порт' };
      log(`${p.name} поставил ${labels[tool]} на своей земле.`);
      io.emit('state', state);
      return;
    }

    if (tool === 'infra') {
      if (state.owners[idx(gx, gy)] !== socket.id) {
        return socket.emit('toast', 'Инфраструктура строится только на своей земле!');
      }
      if (p.money < 300) return socket.emit('toast', 'Нужно $300 для прокладки связи.');
      const mine = state.buildings.filter(b => b.ownerId === socket.id);
      if (mine.length < 2) return socket.emit('toast', 'Нужно минимум 2 строения, чтобы связать их!');
      p.money -= 300;
      mine[mine.length - 1].linkTo = mine[0].id;
      log(`${p.name} провёл инфраструктуру между строениями!`);
      io.emit('state', state);
      return;
    }

    const res = startAttack(socket.id, gx, gy, ratio);
    if (!res.ok) socket.emit('toast', res.msg);
    io.emit('state', state);
  });

  socket.on('upgradeWeapon', () => {
    const p = state.players[socket.id];
    if (!p) return;
    const cost = 800 * p.weaponLv;
    if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для улучшения оружия.`);
    p.money -= cost;
    p.weaponLv += 1;
    log(`🔫 ${p.name} улучшил оружие до ур. ${p.weaponLv}!`);
    io.emit('state', state);
  });

  socket.on('makeTrade', ({ toId, goods, price }) => {
    const seller = state.players[socket.id];
    const buyer = state.players[toId];
    if (!seller || !buyer || seller.id === buyer.id) return;
    if (!hasPort(seller.id) || !hasPort(buyer.id)) {
      return socket.emit('toast', 'Для торговли порт должен быть у обоих игроков!');
    }
    const g = Math.max(5, Math.min(seller.goods, Number(goods) || 10));
    const pr = Math.max(50, Number(price) || 350);
    if (seller.goods < g) return socket.emit('toast', 'Недостаточно товаров.');

    state.trades.push({ id: 'tr_' + Date.now(), sellerId: seller.id, toId: buyer.id, goods: g, price: pr });
    log(`⚓ ${seller.name} предложил торговлю: ${g} тв. за $${pr}.`);
    io.emit('state', state);
  });

  socket.on('acceptTrade', (id) => {
    const idxT = state.trades.findIndex(t => t.id === id);
    if (idxT === -1) return;
    const tr = state.trades[idxT];
    const buyer = state.players[socket.id];
    const seller = state.players[tr.sellerId];
    if (!buyer || !seller || buyer.id !== tr.toId) return;
    if (buyer.money < tr.price || seller.goods < tr.goods) return socket.emit('toast', 'Не хватает средств/товаров.');

    buyer.money -= tr.price;
    buyer.goods += tr.goods;
    seller.goods -= tr.goods;
    seller.money += tr.price;
    state.trades.splice(idxT, 1);
    log(`🤝 ${buyer.name} купил ${tr.goods} тв. у ${seller.name} за $${tr.price}.`);
    io.emit('state', state);
  });

  socket.on('allyWith', (toId) => {
    const me = state.players[socket.id];
    const other = state.players[toId];
    if (!me || !other || me.id === other.id) return;
    const aid = me.allianceId || other.allianceId || ('ally_' + Date.now());
    me.allianceId = aid;
    other.allianceId = aid;
    log(`🏳️ ${me.name} и ${other.name} вступили в альянс!`);
    io.emit('state', state);
  });

  socket.on('disconnect', () => {
    for (let i = 0; i < state.owners.length; i++) {
      if (state.owners[i] === socket.id) state.owners[i] = null;
    }
    state.buildings = state.buildings.filter(b => b.ownerId !== socket.id);
    delete state.players[socket.id];
    io.emit('state', state);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on ${PORT}`));
