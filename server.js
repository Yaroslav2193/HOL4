const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Намного мельче: 1440x720
const COLS = 1440;
const ROWS = 720;
const COLORS = ['#22c55e', '#3b82f6', '#ef4444', '#eab308', '#a855f7', '#06b6d4', '#f97316', '#ec4899'];

function createState() {
  return {
    cols: COLS,
    rows: ROWS,
    land: new Array(COLS * ROWS).fill(0),
    owners: new Array(COLS * ROWS).fill(null),
    players: {}, // id -> { id, name, color, isBot, troops, money, goods, weaponLv, allianceId }
    buildings: [], // { id, ownerId, type: 'city'|'factory'|'port', gx, gy, linkTo }
    landFronts: [], // { id, attackerId, targetGx, targetGy, troops, acc }
    boats: [], // { id, attackerId, startGx, startGy, curGx, curGy, targetGx, targetGy, troops }
    trades: [],
    logs: ['Нажми на сушу, чтобы появиться на маленьком участке с 1 000 войск!']
  };
}

let state = createState();
let landReady = false;
let dirtyPixels = new Set();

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
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (valid(gx + dx, gy + dy) && state.land[idx(gx + dx, gy + dy)] === 0) {
        return true;
      }
    }
  }
  return false;
}

function setOwner(gx, gy, ownerId) {
  if (!valid(gx, gy)) return;
  const i = idx(gx, gy);
  if (state.owners[i] !== ownerId) {
    state.owners[i] = ownerId;
    dirtyPixels.add(i);
  }
}

function pixelCount(playerId) {
  let c = 0;
  for (let i = 0; i < state.owners.length; i++) {
    if (state.owners[i] === playerId) c++;
  }
  return c;
}

function findPortCell(playerId) {
  const port = state.buildings.find(b => b.ownerId === playerId && b.type === 'port');
  return port ? { gx: port.gx, gy: port.gy } : null;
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
  if (!isLand(gx, gy)) return { ok: false, msg: 'Появляться можно только на суше!' };

  let placed = 0;
  const r = 10;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (isLand(nx, ny)) {
          const cur = state.owners[idx(nx, ny)];
          if (!cur || cur === playerId) {
            setOwner(nx, ny, playerId);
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
    { id: 'bot_1', name: 'Бот 1', color: '#ef4444', gx: 756, gy: 207 },
    { id: 'bot_2', name: 'Бот 2', color: '#eab308', gx: 780, gy: 315 }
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

function nearestOwnedBorderTo(playerId, tx, ty) {
  let best = null;
  let bestD = Infinity;
  for (let gy = 0; gy < ROWS; gy += 6) {
    for (let gx = 0; gx < COLS; gx += 6) {
      if (state.owners[idx(gx, gy)] === playerId) {
        const d = Math.hypot(gx - tx, gy - ty);
        if (d < bestD) {
          bestD = d;
          best = { gx, gy, dist: d };
        }
      }
    }
  }
  return best;
}

function launchAttack(attackerId, tx, ty, ratio = 0.45) {
  const att = state.players[attackerId];
  if (!att || !valid(tx, ty)) return { ok: false, msg: 'Неверная точка' };
  if (!isLand(tx, ty)) return { ok: false, msg: 'Атаковать можно сушу (или берег лодкой)!' };

  const targetOwner = state.owners[idx(tx, ty)];
  if (targetOwner === attackerId) return { ok: false, msg: 'Эта территория уже твоя!' };
  if (targetOwner && allied(attackerId, targetOwner)) return { ok: false, msg: 'Нельзя атаковать союзника!' };

  const r = Math.max(0.15, Math.min(0.85, Number(ratio) || 0.45));
  const sent = Math.floor(att.troops * r);
  if (sent < 120) return { ok: false, msg: 'Нужно минимум 120 бойцов для атаки!' };

  const nearest = nearestOwnedBorderTo(attackerId, tx, ty);
  const isFarOrSea = !nearest || nearest.dist > 110;

  if (isFarOrSea) {
    const port = findPortCell(attackerId);
    if (!port) {
      return { ok: false, msg: 'Для атаки через море сначала построй Порт (⚓) на берегу!' };
    }
    if (!isCoastal(tx, ty)) {
      return { ok: false, msg: 'Лодка может высадиться только на прибрежную сушу!' };
    }
    att.troops -= sent;
    state.boats.push({
      id: 'boat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      attackerId,
      startGx: port.gx,
      startGy: port.gy,
      curGx: port.gx,
      curGy: port.gy,
      targetGx: tx,
      targetGy: ty,
      troops: sent
    });
    log(`⛵ ${att.name} отправил лодку с ${sent} бойцами из порта!`);
    return { ok: true };
  }

  att.troops -= sent;
  state.landFronts.push({
    id: 'lf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    attackerId,
    targetGx: tx,
    targetGy: ty,
    troops: sent,
    acc: 0
  });
  return { ok: true };
}

function getInfra(playerId) {
  const mine = state.buildings.filter(b => b.ownerId === playerId);
  const links = mine.filter(b => b.linkTo && mine.some(o => o.id === b.linkTo)).length;
  const cities = mine.filter(b => b.type === 'city').length;
  const factories = mine.filter(b => b.type === 'factory').length;
  const ports = mine.filter(b => b.type === 'port').length;
  return { cities, factories, ports, links, mult: 1 + links * 0.15 };
}

let tick = 0;
setInterval(() => {
  tick += 1;
  dirtyPixels.clear();

  if (tick % 3 === 0) {
    for (const p of Object.values(state.players)) {
      const px = pixelCount(p.id);
      if (px === 0) continue;
      const inf = getInfra(p.id);

      p.troops += Math.round((10 + px * 0.015 + inf.cities * 14) * inf.mult);
      p.money += Math.round((12 + px * 0.012 + inf.ports * 15 + inf.factories * 12) * inf.mult);
      if (inf.factories > 0) {
        p.goods += Math.max(1, Math.round(inf.factories * 1.4 * inf.mult));
      }
    }
  }

  for (let i = state.boats.length - 1; i >= 0; i--) {
    const b = state.boats[i];
    const att = state.players[b.attackerId];
    if (!att || b.troops <= 0) {
      state.boats.splice(i, 1);
      continue;
    }

    const dx = b.targetGx - b.curGx;
    const dy = b.targetGy - b.curGy;
    const dist = Math.hypot(dx, dy);
    const speed = 9.5;

    if (dist <= speed) {
      state.landFronts.push({
        id: 'lf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        attackerId: b.attackerId,
        targetGx: b.targetGx,
        targetGy: b.targetGy,
        troops: b.troops,
        acc: 0
      });
      if (!att.isBot) {
        log(`⚓ Лодка ${att.name} причалила к берегу и начала наступление!`);
      }
      state.boats.splice(i, 1);
    } else {
      b.curGx += (dx / dist) * speed;
      b.curGy += (dy / dist) * speed;
    }
  }

  for (let i = state.landFronts.length - 1; i >= 0; i--) {
    const f = state.landFronts[i];
    const att = state.players[f.attackerId];
    if (!att || f.troops <= 0) {
      state.landFronts.splice(i, 1);
      continue;
    }

    const power = f.troops * (1 + (att.weaponLv - 1) * 0.25);
    const pace = Math.min(2.8, Math.max(0.7, power / 900));
    f.acc += 1.2 * pace;

    while (f.acc >= 1 && f.troops > 0) {
      f.acc -= 1;

      const frontier = [];
      const minX = Math.max(1, Math.min(f.targetGx - 90, COLS - 2));
      const maxX = Math.min(COLS - 2, Math.max(f.targetGx + 90, 1));
      const minY = Math.max(1, Math.min(f.targetGy - 70, ROWS - 2));
      const maxY = Math.min(ROWS - 2, Math.max(f.targetGy + 70, 1));

      for (let gy = minY; gy <= maxY; gy++) {
        for (let gx = minX; gx <= maxX; gx++) {
          if (!isLand(gx, gy)) continue;
          const curOwner = state.owners[idx(gx, gy)];
          if (curOwner === f.attackerId || allied(f.attackerId, curOwner)) continue;

          const touchesMine =
            state.owners[idx(gx + 1, gy)] === f.attackerId ||
            state.owners[idx(gx - 1, gy)] === f.attackerId ||
            state.owners[idx(gx, gy + 1)] === f.attackerId ||
            state.owners[idx(gx, gy - 1)] === f.attackerId;

          if (touchesMine) {
            frontier.push({
              gx,
              gy,
              curOwner,
              dTarget: Math.hypot(gx - f.targetGx, gy - f.targetGy)
            });
          }
        }
      }

      if (frontier.length === 0) {
        att.troops += Math.floor(f.troops);
        f.troops = 0;
        break;
      }

      frontier.sort((a, b) => a.dTarget - b.dTarget);
      const steps = Math.min(7, frontier.length);

      for (let s = 0; s < steps && f.troops > 0; s++) {
        const cell = frontier[s];
        const def = cell.curOwner ? state.players[cell.curOwner] : null;
        const defStrength = (cell.curOwner ? 24 : 11) * (1 + ((def?.weaponLv || 1) - 1) * 0.25);

        if (power >= defStrength) {
          const loss = Math.max(2, Math.floor(defStrength * 0.35));
          f.troops = Math.max(0, f.troops - loss);
          setOwner(cell.gx, cell.gy, f.attackerId);
          if (def && def.troops > 10) {
            def.troops = Math.max(0, def.troops - 3);
          }
        } else {
          f.troops -= Math.max(15, Math.floor(defStrength * 0.65));
          if (f.troops <= 0 && !att.isBot) {
            log(`💀 ${att.name} проиграл бой на фронте: не хватило войск или оружия.`);
          }
        }
      }
    }

    if (f.troops <= 0) {
      state.landFronts.splice(i, 1);
    }
  }

  const changes = [];
  dirtyPixels.forEach(i => {
    changes.push([i, state.owners[i]]);
  });

  io.emit('delta', {
    changes,
    players: state.players,
    buildings: state.buildings,
    landFronts: state.landFronts,
    boats: state.boats,
    trades: state.trades,
    logs: state.logs
  });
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

  socket.on('syncLandMask', (maskArr) => {
    if (Array.isArray(maskArr) && maskArr.length === COLS * ROWS && !landReady) {
      state.land = maskArr.map(v => (v ? 1 : 0));
      landReady = true;
      seedBots();
      io.emit('fullSync', state);
    }
  });

  socket.on('clickCell', ({ gx, gy, tool, ratio }) => {
    const p = state.players[socket.id];
    if (!p || !valid(gx, gy)) return;

    if (pixelCount(socket.id) === 0 || tool === 'spawn') {
      const res = spawnPatch(socket.id, gx, gy);
      if (!res.ok) socket.emit('toast', res.msg);
      return;
    }

    if (tool === 'city' || tool === 'factory' || tool === 'port') {
      if (state.owners[idx(gx, gy)] !== socket.id) {
        return socket.emit('toast', 'Строить можно только на своей территории!');
      }
      if (tool === 'port' && !isCoastal(gx, gy)) {
        return socket.emit('toast', 'Порт нужно ставить на берегу у воды!');
      }
      const costs = { city: 750, factory: 650, port: 850 };
      const cost = costs[tool];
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
      return;
    }

    const res = launchAttack(socket.id, gx, gy, ratio);
    if (!res.ok) socket.emit('toast', res.msg);
  });

  socket.on('upgradeWeapon', () => {
    const p = state.players[socket.id];
    if (!p) return;
    const cost = 800 * p.weaponLv;
    if (p.money < cost) return socket.emit('toast', `Нужно $${cost} для улучшения оружия.`);
    p.money -= cost;
    p.weaponLv += 1;
    log(`🔫 ${p.name} улучшил оружие до ур. ${p.weaponLv}!`);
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
  });

  socket.on('allyWith', (toId) => {
    const me = state.players[socket.id];
    const other = state.players[toId];
    if (!me || !other || me.id === other.id) return;
    const aid = me.allianceId || other.allianceId || ('ally_' + Date.now());
    me.allianceId = aid;
    other.allianceId = aid;
    log(`🏳️ ${me.name} и ${other.name} вступили в альянс!`);
  });

  socket.on('disconnect', () => {
    for (let i = 0; i < state.owners.length; i++) {
      if (state.owners[i] === socket.id) {
        state.owners[i] = null;
        dirtyPixels.add(i);
      }
    }
    state.buildings = state.buildings.filter(b => b.ownerId !== socket.id);
    delete state.players[socket.id];
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on ${PORT}`));
