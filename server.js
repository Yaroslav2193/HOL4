const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Мелкие ячейки (960x480) — баланс детализации и производительности на телефоне
const COLS = 960;
const ROWS = 480;
const COLORS = ['#22c55e', '#3b82f6', '#ef4444', '#eab308', '#a855f7', '#06b6d4', '#f97316', '#ec4899'];

function buildServerLandMask() {
  const mask = new Uint8Array(COLS * ROWS);
  // Строим подробную маску материков по географическим полигонам на сервере
  const continents = [
    // Северная Америка
    [[-168, 71], [-140, 70], [-125, 69], [-95, 70], [-82, 66], [-78, 54], [-60, 47], [-66, 43], [-75, 35], [-81, 25], [-83, 29], [-90, 29], [-97, 26], [-96, 19], [-87, 21], [-83, 10], [-78, 8], [-86, 12], [-95, 16], [-105, 20], [-110, 24], [-115, 31], [-124, 40], [-125, 49], [-135, 58], [-150, 61], [-162, 55], [-166, 61]],
    // Гренландия (на карте рисуется белым льдом, но это суша)
    [[-73, 77], [-55, 82], [-20, 82], [-18, 70], [-42, 60], [-52, 68], [-68, 75]],
    // Южная Америка
    [[-78, 10], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-39, -14], [-42, -23], [-49, -28], [-53, -34], [-62, -40], [-66, -47], [-68, -55], [-74, -52], [-73, -42], [-71, -30], [-70, -18], [-77, -12], [-81, -5]],
    // Европа
    [[-10, 36], [-9, 43], [-2, 43], [3, 43], [1, 47], [-4, 48], [2, 51], [8, 54], [10, 57], [5, 59], [11, 63], [20, 69], [28, 71], [40, 68], [42, 55], [38, 46], [30, 46], [28, 41], [23, 37], [18, 40], [15, 38], [12, 44], [8, 44], [3, 42], [-5, 36]],
    // Африка
    [[-17, 15], [-16, 21], [-13, 28], [-6, 36], [10, 37], [12, 33], [25, 32], [32, 31], [35, 22], [43, 12], [51, 12], [49, 5], [41, -3], [40, -15], [35, -24], [28, -33], [18, -34], [15, -26], [12, -16], [13, -6], [9, 1], [9, 6], [2, 6], [-8, 5], [-13, 9]],
    // Азия / Россия / Ближний Восток / Индия / ЮВА / Китай / Корея / Япония
    [[40, 68], [58, 70], [72, 72], [105, 77], [140, 73], [170, 66], [162, 55], [142, 53], [136, 44], [130, 43], [127, 35], [129, 38], [122, 40], [118, 39], [122, 31], [117, 23], [109, 21], [106, 10], [100, 13], [103, 2], [98, 6], [96, 16], [88, 22], [80, 13], [77, 8], [72, 20], [66, 25], [57, 25], [51, 29], [48, 30], [36, 36], [35, 32], [33, 36], [27, 37], [40, 42], [48, 46], [54, 38], [62, 55], [60, 65]],
    // Япония
    [[130, 31], [136, 34], [141, 36], [145, 43], [140, 42], [136, 37], [131, 33]],
    // Индонезия / Суматра / Ява / Борнео / Новая Гвинея
    [[95, 5], [105, -6], [114, -8], [106, -6], [109, -2], [118, 1], [117, 6], [110, 2]],
    [[131, -1], [141, -3], [148, -9], [141, -8], [134, -4]],
    // Австралия
    [[114, -22], [122, -17], [131, -12], [136, -15], [142, -11], [146, -19], [153, -28], [150, -37], [138, -35], [131, -32], [115, -34], [113, -26]],
    // Антарктида
    [[-180, -72], [-120, -74], [-60, -66], [-20, -70], [30, -69], [90, -67], [150, -68], [180, -72], [180, -90], [-180, -90]]
  ];

  // Растеризуем полигоны на сетку COLS x ROWS
  for (const poly of continents) {
    let minX = COLS, maxX = 0, minY = ROWS, maxY = 0;
    const pts = poly.map(([lon, lat]) => {
      const x = ((lon + 180) / 360) * (COLS - 1);
      const y = ((90 - lat) / 180) * (ROWS - 1);
      if (x < minX) minX = Math.floor(x);
      if (x > maxX) maxX = Math.ceil(x);
      if (y < minY) minY = Math.floor(y);
      if (y > maxY) maxY = Math.ceil(y);
      return [x, y];
    });

    minX = Math.max(0, minX);
    maxX = Math.min(COLS - 1, maxX);
    minY = Math.max(0, minY);
    maxY = Math.min(ROWS - 1, maxY);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const xi = pts[i][0], yi = pts[i][1];
          const xj = pts[j][0], yj = pts[j][1];
          const intersect = ((yi > y) !== (yj > y)) &&
            (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi);
          if (intersect) inside = !inside;
        }
        if (inside) {
          mask[y * COLS + x] = 1;
        }
      }
    }
  }

  return mask;
}

const SERVER_LAND = buildServerLandMask();

function createState() {
  return {
    cols: COLS,
    rows: ROWS,
    owners: new Array(COLS * ROWS).fill(null),
    players: {},
    buildings: [],
    landFronts: [],
    boats: [],
    trades: [],
    logs: ['Нажми на сушу, чтобы появиться на маленьком участке с 1 000 войск!']
  };
}

let state = createState();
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
  if (!valid(gx, gy)) return false;
  if (SERVER_LAND[idx(gx, gy)] === 1) return true;
  // Небольшой допуск у береговой линии, чтобы клик по краю суши всегда срабатывал
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = gx + dx;
      const ny = gy + dy;
      if (valid(nx, ny) && SERVER_LAND[idx(nx, ny)] === 1) {
        return true;
      }
    }
  }
  return false;
}

function isCoastal(gx, gy) {
  if (!isLand(gx, gy)) return false;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (valid(gx + dx, gy + dy) && SERVER_LAND[idx(gx + dx, gy + dy)] === 0) {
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
  if (!isLand(gx, gy)) return { ok: false, msg: 'Нажми именно на сушу (зелёную или белую)!' };

  let placed = 0;
  const r = 7;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (valid(nx, ny) && SERVER_LAND[idx(nx, ny)] === 1) {
          const cur = state.owners[idx(nx, ny)];
          if (!cur || cur === playerId) {
            setOwner(nx, ny, playerId);
            placed++;
          }
        }
      }
    }
  }

  // Если попали на самый край берега, ставим хотя бы центральный пиксель
  if (placed === 0) {
    setOwner(gx, gy, playerId);
    placed = 1;
  }

  p.troops = Math.max(p.troops, 1000);
  if (!p.money) p.money = 900;
  if (!p.goods) p.goods = 25;
  log(`${p.name} появился на небольшом участке (${placed} пикс.) с 1 000 войск.`);
  return { ok: true };
}

function seedBots() {
  const spots = [
    { id: 'bot_1', name: 'Бот 1', color: '#ef4444', gx: 504, gy: 138 },
    { id: 'bot_2', name: 'Бот 2', color: '#eab308', gx: 520, gy: 210 }
  ];
  for (const s of spots) {
    state.players[s.id] = {
      id: s.id, name: s.name, color: s.color, isBot: true,
      troops: 1000, money: 900, goods: 25, weaponLv: 1, allianceId: null
    };
    spawnPatch(s.id, s.gx, s.gy);
  }
}
seedBots();

function nearestOwnedBorderTo(playerId, tx, ty) {
  let best = null;
  let bestD = Infinity;
  for (let gy = 0; gy < ROWS; gy += 4) {
    for (let gx = 0; gx < COLS; gx += 4) {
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
  const isFarOrSea = !nearest || nearest.dist > 72;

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

      p.troops += Math.round((10 + px * 0.03 + inf.cities * 14) * inf.mult);
      p.money += Math.round((12 + px * 0.025 + inf.ports * 15 + inf.factories * 12) * inf.mult);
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
    const speed = 6.2;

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
    const pace = Math.min(2.5, Math.max(0.6, power / 900));
    f.acc += 1.0 * pace;

    while (f.acc >= 1 && f.troops > 0) {
      f.acc -= 1;

      const frontier = [];
      const minX = Math.max(1, Math.min(f.targetGx - 65, COLS - 2));
      const maxX = Math.min(COLS - 2, Math.max(f.targetGx + 65, 1));
      const minY = Math.max(1, Math.min(f.targetGy - 50, ROWS - 2));
      const maxY = Math.min(ROWS - 2, Math.max(f.targetGy + 50, 1));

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
      const steps = Math.min(4, frontier.length);

      for (let s = 0; s < steps && f.troops > 0; s++) {
        const cell = frontier[s];
        const def = cell.curOwner ? state.players[cell.curOwner] : null;
        const defStrength = (cell.curOwner ? 36 : 16) * (1 + ((def?.weaponLv || 1) - 1) * 0.25);

        if (power >= defStrength) {
          const loss = Math.max(4, Math.floor(defStrength * 0.42));
          f.troops = Math.max(0, f.troops - loss);
          setOwner(cell.gx, cell.gy, f.attackerId);
          if (def && def.troops > 10) {
            def.troops = Math.max(0, def.troops - 5);
          }
        } else {
          f.troops -= Math.max(18, Math.floor(defStrength * 0.7));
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
