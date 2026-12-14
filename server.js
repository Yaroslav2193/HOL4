'use strict';

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Мелкая сетка захвата (960x480) — точные границы без крупных квадратов
const COLS = 960;
const ROWS = 480;
const TOTAL_CELLS = COLS * ROWS;

const PALETTE = [
  '#22c55e',
  '#3b82f6',
  '#ef4444',
  '#eab308',
  '#a855f7',
  '#06b6d4',
  '#f97316',
  '#ec4899',
  '#14b8a6',
  '#84cc16'
];

const BOT_PRESETS = [
  { id: 'bot_1', name: 'Северный Союз', color: '#ef4444', gx: 510, gy: 132 },
  { id: 'bot_2', name: 'Восточная Марка', color: '#eab308', gx: 535, gy: 175 },
  { id: 'bot_3', name: 'Средиземный Корпус', color: '#3b82f6', gx: 486, gy: 148 },
  { id: 'bot_4', name: 'Сахарский Фронт', color: '#f97316', gx: 492, gy: 196 },
  { id: 'bot_5', name: 'Атлантический Дозор', color: '#a855f7', gx: 235, gy: 158 },
  { id: 'bot_6', name: 'Тихоокеанский Пояс', color: '#06b6d4', gx: 765, gy: 185 }
];

const BUILDING_COSTS = {
  city: 750,
  factory: 650,
  port: 850,
  infra: 300
};

const BUILDING_LABELS = {
  city: 'Город',
  factory: 'Завод',
  port: 'Порт',
  infra: 'Связь'
};

const CONTINENT_POLYGONS = [
  // Северная Америка
  [
    [-168, 71], [-155, 71], [-140, 70], [-125, 69], [-110, 68], [-95, 70],
    [-82, 66], [-78, 60], [-78, 54], [-68, 50], [-60, 47], [-66, 43],
    [-70, 41], [-75, 35], [-80, 31], [-81, 25], [-83, 29], [-90, 29],
    [-97, 26], [-96, 19], [-88, 21], [-87, 17], [-83, 10], [-78, 8],
    [-85, 11], [-92, 14], [-98, 17], [-105, 20], [-110, 24], [-115, 31],
    [-122, 37], [-124, 42], [-125, 49], [-134, 57], [-145, 60], [-152, 59],
    [-162, 55], [-166, 61]
  ],
  // Гренландия
  [
    [-73, 77], [-62, 81], [-45, 83], [-25, 82], [-18, 75], [-22, 70],
    [-38, 65], [-44, 60], [-52, 66], [-58, 73], [-68, 75]
  ],
  // Южная Америка
  [
    [-78, 10], [-72, 12], [-62, 10], [-52, 4], [-48, -1], [-35, -6],
    [-37, -11], [-39, -15], [-41, -21], [-48, -27], [-53, -34], [-58, -38],
    [-64, -43], [-66, -49], [-68, -55], [-74, -52], [-73, -42], [-71, -30],
    [-70, -18], [-77, -12], [-81, -5]
  ],
  // Европа
  [
    [-10, 36], [-9, 43], [-4, 43], [1, 43], [3, 43], [1, 47], [-4, 48],
    [2, 51], [6, 53], [9, 55], [10, 58], [6, 60], [11, 64], [18, 69],
    [28, 71], [38, 68], [42, 62], [44, 54], [39, 46], [30, 46], [28, 41],
    [24, 38], [22, 36], [18, 40], [15, 38], [13, 43], [12, 45], [8, 44],
    [3, 42], [-2, 37], [-6, 36]
  ],
  // Африка
  [
    [-17, 15], [-16, 21], [-13, 28], [-6, 36], [3, 37], [10, 37], [12, 33],
    [20, 32], [26, 31], [32, 31], [35, 27], [38, 20], [43, 12], [51, 12],
    [49, 6], [42, -2], [40, -11], [39, -17], [35, -24], [30, -31], [26, -34],
    [18, -35], [15, -27], [12, -16], [13, -6], [9, 1], [9, 6], [3, 6],
    [-4, 5], [-8, 5], [-13, 9]
  ],
  // Мадагаскар
  [
    [44, -25], [47, -25], [50, -16], [49, -12], [46, -16], [44, -21]
  ],
  // Азия / Россия / Ближний Восток / Индия / ЮВА
  [
    [40, 68], [56, 70], [72, 72], [95, 76], [115, 74], [140, 73], [160, 69],
    [172, 65], [162, 55], [144, 54], [140, 48], [135, 43], [130, 42], [127, 35],
    [129, 38], [122, 40], [118, 39], [122, 35], [121, 30], [117, 23], [110, 21],
    [108, 16], [106, 10], [101, 13], [103, 2], [99, 7], [97, 16], [92, 21],
    [88, 22], [84, 18], [80, 13], [77, 8], [73, 15], [70, 22], [66, 25],
    [59, 25], [56, 27], [50, 29], [48, 30], [38, 36], [35, 32], [33, 36],
    [27, 37], [35, 41], [41, 42], [48, 46], [54, 42], [58, 52], [62, 60],
    [52, 65]
  ],
  // Япония
  [
    [130, 31], [134, 33], [137, 35], [141, 37], [142, 41], [145, 44],
    [140, 42], [136, 37], [131, 33]
  ],
  // Суматра, Ява, Борнео, Новая Гвинея
  [
    [95, 5], [100, 0], [105, -6], [114, -8], [106, -6], [101, -1], [97, 4]
  ],
  [
    [109, -2], [114, -4], [118, 1], [117, 6], [113, 4], [110, 1]
  ],
  [
    [131, -1], [136, -3], [141, -3], [146, -8], [149, -10], [143, -9],
    [137, -5], [132, -3]
  ],
  // Австралия и Новая Зеландия
  [
    [114, -22], [122, -17], [130, -12], [136, -15], [142, -11], [145, -16],
    [149, -22], [153, -28], [151, -34], [146, -39], [138, -35], [131, -32],
    [122, -34], [115, -34], [113, -26]
  ],
  [
    [167, -46], [172, -41], [178, -37], [174, -41], [169, -46]
  ],
  // Антарктида
  [
    [-180, -72], [-140, -74], [-100, -73], [-65, -66], [-45, -72], [-15, -70],
    [15, -70], [45, -68], [80, -67], [115, -66], [150, -68], [180, -72],
    [180, -90], [-180, -90]
  ]
];

function buildServerLandMask() {
  const mask = new Uint8Array(TOTAL_CELLS);

  for (const poly of CONTINENT_POLYGONS) {
    let minX = COLS;
    let maxX = 0;
    let minY = ROWS;
    let maxY = 0;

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
          const xi = pts[i][0];
          const yi = pts[i][1];
          const xj = pts[j][0];
          const yj = pts[j][1];
          const intersect =
            yi > y !== yj > y &&
            x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi;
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

function createGameState() {
  return {
    cols: COLS,
    rows: ROWS,
    owners: new Array(TOTAL_CELLS).fill(null),
    players: {},
    buildings: [],
    landFronts: [],
    boats: [],
    trades: [],
    logs: ['Нажми на любой участок суши, чтобы разместить столицу и начать игру.']
  };
}

let state = createGameState();
let dirtyPixels = new Set();

function pushLog(message) {
  state.logs.unshift(message);
  if (state.logs.length > 30) {
    state.logs.length = 30;
  }
}

function cellIndex(gx, gy) {
  return gy * COLS + gx;
}

function isValidCoord(gx, gy) {
  return Number.isInteger(gx) && Number.isInteger(gy) && gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS;
}

function isPureLand(gx, gy) {
  if (!isValidCoord(gx, gy)) return false;
  return SERVER_LAND[cellIndex(gx, gy)] === 1;
}

function isLandWithShoreTolerance(gx, gy) {
  if (!isValidCoord(gx, gy)) return false;
  if (SERVER_LAND[cellIndex(gx, gy)] === 1) return true;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = gx + dx;
      const ny = gy + dy;
      if (isValidCoord(nx, ny) && SERVER_LAND[cellIndex(nx, ny)] === 1) {
        return true;
      }
    }
  }
  return false;
}

function isCoastalCell(gx, gy) {
  if (!isLandWithShoreTolerance(gx, gy)) return false;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = gx + dx;
      const ny = gy + dy;
      if (isValidCoord(nx, ny) && SERVER_LAND[cellIndex(nx, ny)] === 0) {
        return true;
      }
    }
  }
  return false;
}

function setCellOwner(gx, gy, ownerId) {
  if (!isValidCoord(gx, gy)) return;
  const idx = cellIndex(gx, gy);
  if (state.owners[idx] !== ownerId) {
    state.owners[idx] = ownerId;
    dirtyPixels.add(idx);
  }
}

function countOwnedCells(playerId) {
  let count = 0;
  for (let i = 0; i < TOTAL_CELLS; i++) {
    if (state.owners[i] === playerId) count++;
  }
  return count;
}

function findPlayerPort(playerId) {
  const port = state.buildings.find((b) => b.ownerId === playerId && b.type === 'port');
  return port ? { gx: port.gx, gy: port.gy } : null;
}

function playerHasPort(playerId) {
  return state.buildings.some((b) => b.ownerId === playerId && b.type === 'port');
}

function areAllied(idA, idB) {
  if (!idA || !idB) return false;
  if (idA === idB) return true;
  const pA = state.players[idA];
  const pB = state.players[idB];
  return Boolean(pA && pB && pA.allianceId && pA.allianceId === pB.allianceId);
}

function spawnTerritoryPatch(playerId, gx, gy) {
  const player = state.players[playerId];
  if (!player) return { ok: false, message: 'Игрок не найден.' };
  if (!isLandWithShoreTolerance(gx, gy)) {
    return { ok: false, message: 'Выберите участок суши (материк, остров или ледяной регион).' };
  }

  let placed = 0;
  const radius = 7;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (isValidCoord(nx, ny) && SERVER_LAND[cellIndex(nx, ny)] === 1) {
          const currentOwner = state.owners[cellIndex(nx, ny)];
          if (!currentOwner || currentOwner === playerId) {
            setCellOwner(nx, ny, playerId);
            placed++;
          }
        }
      }
    }
  }

  if (placed === 0) {
    setCellOwner(gx, gy, playerId);
    placed = 1;
  }

  player.troops = Math.max(player.troops, 1000);
  if (!player.money) player.money = 950;
  if (!player.goods) player.goods = 25;

  pushLog(`${player.name} разместил стартовый участок (${placed} кл.) с 1 000 войск.`);
  return { ok: true };
}

function seedBots() {
  for (const bot of BOT_PRESETS) {
    state.players[bot.id] = {
      id: bot.id,
      name: bot.name,
      color: bot.color,
      isBot: true,
      troops: 1000,
      money: 950,
      goods: 25,
      weaponLv: 1,
      allianceId: null
    };
    spawnTerritoryPatch(bot.id, bot.gx, bot.gy);
  }
}
seedBots();

function findNearestOwnedCell(playerId, targetX, targetY) {
  let best = null;
  let bestDist = Infinity;

  for (let gy = 0; gy < ROWS; gy += 4) {
    for (let gx = 0; gx < COLS; gx += 4) {
      if (state.owners[cellIndex(gx, gy)] === playerId) {
        const dist = Math.hypot(gx - targetX, gy - targetY);
        if (dist < bestDist) {
          bestDist = dist;
          best = { gx, gy, dist };
        }
      }
    }
  }

  return best;
}

function beginAttack(attackerId, targetX, targetY, ratio = 0.45) {
  const attacker = state.players[attackerId];
  if (!attacker || !isValidCoord(targetX, targetY)) {
    return { ok: false, message: 'Неверная координата цели.' };
  }
  if (!isLandWithShoreTolerance(targetX, targetY)) {
    return { ok: false, message: 'Атаковать можно только сушу.' };
  }

  const targetOwner = state.owners[cellIndex(targetX, targetY)];
  if (targetOwner === attackerId) {
    return { ok: false, message: 'Этот участок уже под вашим контролем.' };
  }
  if (targetOwner && areAllied(attackerId, targetOwner)) {
    return { ok: false, message: 'Нельзя атаковать союзника по альянсу.' };
  }

  const clampedRatio = Math.max(0.15, Math.min(0.85, Number(ratio) || 0.45));
  const sentTroops = Math.floor(attacker.troops * clampedRatio);
  if (sentTroops < 120) {
    return { ok: false, message: 'Нужно минимум 120 войск для начала наступления.' };
  }

  const nearest = findNearestOwnedCell(attackerId, targetX, targetY);
  const requiresNaval = !nearest || nearest.dist > 74;

  if (requiresNaval) {
    const port = findPlayerPort(attackerId);
    if (!port) {
      return { ok: false, message: 'Для морского перехода сначала постройте Порт у воды.' };
    }
    if (!isCoastalCell(targetX, targetY)) {
      return { ok: false, message: 'Высадка с моря возможна только на прибрежную сушу.' };
    }

    attacker.troops -= sentTroops;
    state.boats.push({
      id: 'boat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      attackerId,
      startGx: port.gx,
      startGy: port.gy,
      curGx: port.gx,
      curGy: port.gy,
      targetGx: targetX,
      targetGy: targetY,
      troops: sentTroops
    });
    pushLog(`${attacker.name} отправил морской отряд (${sentTroops} чел.) из порта.`);
    return { ok: true };
  }

  attacker.troops -= sentTroops;
  state.landFronts.push({
    id: 'front_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    attackerId,
    targetGx: targetX,
    targetGy: targetY,
    troops: sentTroops,
    acc: 0
  });
  return { ok: true };
}

function calculateInfrastructure(playerId) {
  const mine = state.buildings.filter((b) => b.ownerId === playerId);
  const links = mine.filter((b) => b.linkTo && mine.some((other) => other.id === b.linkTo)).length;
  const cities = mine.filter((b) => b.type === 'city').length;
  const factories = mine.filter((b) => b.type === 'factory').length;
  const ports = mine.filter((b) => b.type === 'port').length;

  return {
    cities,
    factories,
    ports,
    links,
    multiplier: 1 + links * 0.15
  };
}

function stepEconomy() {
  for (const player of Object.values(state.players)) {
    const owned = countOwnedCells(player.id);
    if (owned === 0) continue;
    const infra = calculateInfrastructure(player.id);

    player.troops += Math.round((10 + owned * 0.03 + infra.cities * 14) * infra.multiplier);
    player.money += Math.round((12 + owned * 0.025 + infra.ports * 15 + infra.factories * 12) * infra.multiplier);
    if (infra.factories > 0) {
      player.goods += Math.max(1, Math.round(infra.factories * 1.4 * infra.multiplier));
    }
  }
}

function stepBoats() {
  for (let i = state.boats.length - 1; i >= 0; i--) {
    const boat = state.boats[i];
    const attacker = state.players[boat.attackerId];
    if (!attacker || boat.troops <= 0) {
      state.boats.splice(i, 1);
      continue;
    }

    const dx = boat.targetGx - boat.curGx;
    const dy = boat.targetGy - boat.curGy;
    const dist = Math.hypot(dx, dy);
    const speed = 6.5;

    if (dist <= speed) {
      state.landFronts.push({
        id: 'front_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        attackerId: boat.attackerId,
        targetGx: boat.targetGx,
        targetGy: boat.targetGy,
        troops: boat.troops,
        acc: 0
      });
      if (!attacker.isBot) {
        pushLog(`Отряд ${attacker.name} высадился на берег и начал наступление.`);
      }
      state.boats.splice(i, 1);
    } else {
      boat.curGx += (dx / dist) * speed;
      boat.curGy += (dy / dist) * speed;
    }
  }
}

function stepLandFronts() {
  for (let i = state.landFronts.length - 1; i >= 0; i--) {
    const front = state.landFronts[i];
    const attacker = state.players[front.attackerId];
    if (!attacker || front.troops <= 0) {
      state.landFronts.splice(i, 1);
      continue;
    }

    const power = front.troops * (1 + (attacker.weaponLv - 1) * 0.25);
    const pace = Math.min(2.5, Math.max(0.6, power / 900));
    front.acc += 1.0 * pace;

    while (front.acc >= 1 && front.troops > 0) {
      front.acc -= 1;

      const frontier = [];
      const minX = Math.max(1, Math.min(front.targetGx - 65, COLS - 2));
      const maxX = Math.min(COLS - 2, Math.max(front.targetGx + 65, 1));
      const minY = Math.max(1, Math.min(front.targetGy - 50, ROWS - 2));
      const maxY = Math.min(ROWS - 2, Math.max(front.targetGy + 50, 1));

      for (let gy = minY; gy <= maxY; gy++) {
        for (let gx = minX; gx <= maxX; gx++) {
          if (!isPureLand(gx, gy)) continue;
          const currentOwner = state.owners[cellIndex(gx, gy)];
          if (currentOwner === front.attackerId || areAllied(front.attackerId, currentOwner)) continue;

          const adjacentOwned =
            state.owners[cellIndex(gx + 1, gy)] === front.attackerId ||
            state.owners[cellIndex(gx - 1, gy)] === front.attackerId ||
            state.owners[cellIndex(gx, gy + 1)] === front.attackerId ||
            state.owners[cellIndex(gx, gy - 1)] === front.attackerId;

          if (adjacentOwned) {
            frontier.push({
              gx,
              gy,
              currentOwner,
              distance: Math.hypot(gx - front.targetGx, gy - front.targetGy)
            });
          }
        }
      }

      if (frontier.length === 0) {
        attacker.troops += Math.floor(front.troops);
        front.troops = 0;
        break;
      }

      frontier.sort((a, b) => a.distance - b.distance);
      const stepLimit = Math.min(4, frontier.length);

      for (let s = 0; s < stepLimit && front.troops > 0; s++) {
        const cell = frontier[s];
        const defender = cell.currentOwner ? state.players[cell.currentOwner] : null;
        const defenseStrength =
          (cell.currentOwner ? 38 : 16) * (1 + ((defender && defender.weaponLv) || 1 - 1) * 0.25);

        if (power >= defenseStrength) {
          const loss = Math.max(4, Math.floor(defenseStrength * 0.42));
          front.troops = Math.max(0, front.troops - loss);
          setCellOwner(cell.gx, cell.gy, front.attackerId);
          if (defender && defender.troops > 10) {
            defender.troops = Math.max(0, defender.troops - 5);
          }
        } else {
          front.troops -= Math.max(18, Math.floor(defenseStrength * 0.72));
          if (front.troops <= 0 && !attacker.isBot) {
            pushLog(`${attacker.name} понёс критические потери и отступил с фронта.`);
          }
        }
      }
    }

    if (front.troops <= 0) {
      state.landFronts.splice(i, 1);
    }
  }
}

let simulationTick = 0;
setInterval(() => {
  simulationTick += 1;
  dirtyPixels.clear();

  if (simulationTick % 3 === 0) {
    stepEconomy();
  }

  stepBoats();
  stepLandFronts();

  const changes = [];
  dirtyPixels.forEach((cellIdx) => {
    changes.push([cellIdx, state.owners[cellIdx]]);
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
  const humanCount = Object.values(state.players).filter((p) => !p.isBot).length;
  const color = PALETTE[humanCount % PALETTE.length];

  state.players[socket.id] = {
    id: socket.id,
    name: `Держава ${humanCount + 1}`,
    color,
    isBot: false,
    troops: 1000,
    money: 950,
    goods: 25,
    weaponLv: 1,
    allianceId: null
  };

  socket.emit('init', { id: socket.id, state });

  socket.on('clickCell', ({ gx, gy, tool, ratio }) => {
    const player = state.players[socket.id];
    if (!player || !isValidCoord(gx, gy)) return;

    if (countOwnedCells(socket.id) === 0 || tool === 'spawn') {
      const result = spawnTerritoryPatch(socket.id, gx, gy);
      if (!result.ok) socket.emit('toast', result.message);
      return;
    }

    if (tool === 'city' || tool === 'factory' || tool === 'port') {
      if (state.owners[cellIndex(gx, gy)] !== socket.id) {
        return socket.emit('toast', 'Возводить объекты можно только на своей территории.');
      }
      if (tool === 'port' && !isCoastalCell(gx, gy)) {
        return socket.emit('toast', 'Порт можно разместить только на прибрежной линии.');
      }

      const cost = BUILDING_COSTS[tool];
      if (player.money < cost) {
        return socket.emit('toast', `Недостаточно средств: требуется $${cost}.`);
      }

      player.money -= cost;
      const previous = state.buildings.find((b) => b.ownerId === socket.id);
      const building = {
        id: 'b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        ownerId: socket.id,
        type: tool,
        gx,
        gy,
        linkTo: previous ? previous.id : null
      };
      state.buildings.push(building);
      pushLog(`${player.name}: построен ${BUILDING_LABELS[tool]}.`);
      return;
    }

    if (tool === 'infra') {
      if (state.owners[cellIndex(gx, gy)] !== socket.id) {
        return socket.emit('toast', 'Инфраструктура прокладывается только на своей земле.');
      }
      const cost = BUILDING_COSTS.infra;
      if (player.money < cost) {
        return socket.emit('toast', `Недостаточно средств: требуется $${cost}.`);
      }
      const mine = state.buildings.filter((b) => b.ownerId === socket.id);
      if (mine.length < 2) {
        return socket.emit('toast', 'Нужно минимум два объекта для прокладки связи.');
      }

      player.money -= cost;
      mine[mine.length - 1].linkTo = mine[0].id;
      pushLog(`${player.name}: проложена инфраструктурная связь.`);
      return;
    }

    const attackResult = beginAttack(socket.id, gx, gy, ratio);
    if (!attackResult.ok) socket.emit('toast', attackResult.message);
  });

  socket.on('upgradeWeapon', () => {
    const player = state.players[socket.id];
    if (!player) return;
    const cost = 800 * player.weaponLv;
    if (player.money < cost) {
      return socket.emit('toast', `Для улучшения вооружения нужно $${cost}.`);
    }
    player.money -= cost;
    player.weaponLv += 1;
    pushLog(`${player.name}: уровень вооружения повышен до ${player.weaponLv}.`);
  });

  socket.on('makeTrade', ({ toId, goods, price }) => {
    const seller = state.players[socket.id];
    const buyer = state.players[toId];
    if (!seller || !buyer || seller.id === buyer.id) return;

    if (!playerHasPort(seller.id) || !playerHasPort(buyer.id)) {
      return socket.emit('toast', 'Для морской торговли порты нужны у обеих сторон.');
    }

    const qty = Math.max(5, Math.min(seller.goods, Number(goods) || 10));
    const totalPrice = Math.max(50, Number(price) || 350);
    if (seller.goods < qty) {
      return socket.emit('toast', 'Недостаточно товаров на складе.');
    }

    state.trades.push({
      id: 'tr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      sellerId: seller.id,
      toId: buyer.id,
      goods: qty,
      price: totalPrice
    });
    pushLog(`${seller.name} направил торговое предложение (${qty} ед. за $${totalPrice}).`);
  });

  socket.on('acceptTrade', (tradeId) => {
    const tradeIdx = state.trades.findIndex((t) => t.id === tradeId);
    if (tradeIdx === -1) return;

    const trade = state.trades[tradeIdx];
    const buyer = state.players[socket.id];
    const seller = state.players[trade.sellerId];
    if (!buyer || !seller || buyer.id !== trade.toId) return;
    if (buyer.money < trade.price || seller.goods < trade.goods) {
      return socket.emit('toast', 'Недостаточно средств или товаров для завершения сделки.');
    }

    buyer.money -= trade.price;
    buyer.goods += trade.goods;
    seller.goods -= trade.goods;
    seller.money += trade.price;
    state.trades.splice(tradeIdx, 1);
    pushLog(`${buyer.name} заключил торговую сделку с ${seller.name} на $${trade.price}.`);
  });

  socket.on('allyWith', (targetId) => {
    const me = state.players[socket.id];
    const other = state.players[targetId];
    if (!me || !other || me.id === other.id) return;

    const allianceId = me.allianceId || other.allianceId || 'ally_' + Date.now();
    me.allianceId = allianceId;
    other.allianceId = allianceId;
    pushLog(`${me.name} и ${other.name} подписали союзный договор.`);
  });

  socket.on('disconnect', () => {
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (state.owners[i] === socket.id) {
        state.owners[i] = null;
        dirtyPixels.add(i);
      }
    }
    state.buildings = state.buildings.filter((b) => b.ownerId !== socket.id);
    delete state.players[socket.id];
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
