'use strict';

const socket = io();

let myId = null;
let gameState = null;
let activeTool = 'attack';
let forceRatio = 0.45;
let openDrawer = null;

let camScale = 1.0;
let camX = 0.0;
let camY = 0.0;

let isTouching = false;
let touchMoved = false;
let lastTouchX = 0;
let lastTouchY = 0;
let pinchStartDistance = 0;
let pinchStartScale = 1.0;

let isMouseDown = false;
let mouseMoved = false;
let lastMouseX = 0;
let lastMouseY = 0;

const canvas = document.getElementById('mapCanvas');
const ctx = canvas.getContext('2d');
const drawerEl = document.getElementById('drawer');

let terrainCanvas = null;
let territoryCanvas = null;
let territoryCtx = null;

const TOOL_TITLES = {
  pan: 'Перемещение карты',
  attack: 'Наступление',
  spawn: 'Выбор старта',
  city: 'Город ($750)',
  factory: 'Завод ($650)',
  port: 'Порт ($850)',
  infra: 'Связь ($300)'
};

const WORLD_REGIONS = [
  {
    biome: 'temperate',
    pts: [
      [-168, 71], [-140, 70], [-125, 69], [-95, 70], [-82, 66], [-78, 54],
      [-60, 47], [-66, 43], [-75, 35], [-81, 25], [-83, 29], [-90, 29],
      [-97, 26], [-96, 19], [-87, 21], [-83, 10], [-78, 8], [-86, 12],
      [-95, 16], [-105, 20], [-110, 24], [-115, 31], [-124, 40], [-125, 49],
      [-135, 58], [-150, 61], [-162, 55], [-166, 61]
    ]
  },
  {
    biome: 'ice',
    pts: [
      [-73, 77], [-55, 82], [-20, 82], [-18, 70], [-42, 60], [-52, 68], [-68, 75]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [-78, 10], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-39, -14],
      [-42, -23], [-49, -28], [-53, -34], [-62, -40], [-66, -47], [-68, -55],
      [-74, -52], [-73, -42], [-71, -30], [-70, -18], [-77, -12], [-81, -5]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [-10, 36], [-9, 43], [-2, 43], [3, 43], [1, 47], [-4, 48], [2, 51],
      [8, 54], [10, 57], [5, 59], [11, 63], [20, 69], [28, 71], [40, 68],
      [42, 55], [38, 46], [30, 46], [28, 41], [23, 37], [18, 40], [15, 38],
      [12, 44], [8, 44], [3, 42], [-5, 36]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [-17, 15], [-16, 21], [-13, 28], [-6, 36], [10, 37], [12, 33], [25, 32],
      [32, 31], [35, 22], [43, 12], [51, 12], [49, 5], [41, -3], [40, -15],
      [35, -24], [28, -33], [18, -34], [15, -26], [12, -16], [13, -6], [9, 1],
      [9, 6], [2, 6], [-8, 5], [-13, 9]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [40, 68], [58, 70], [72, 72], [105, 77], [140, 73], [170, 66], [162, 55],
      [142, 53], [136, 44], [130, 43], [127, 35], [129, 38], [122, 40], [118, 39],
      [122, 31], [117, 23], [109, 21], [106, 10], [100, 13], [103, 2], [98, 6],
      [96, 16], [88, 22], [80, 13], [77, 8], [72, 20], [66, 25], [57, 25],
      [51, 29], [48, 30], [36, 36], [35, 32], [33, 36], [27, 37], [40, 42],
      [48, 46], [54, 38], [62, 55], [60, 65]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [130, 31], [136, 34], [141, 36], [145, 43], [140, 42], [136, 37], [131, 33]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [95, 5], [105, -6], [114, -8], [106, -6], [109, -2], [118, 1], [117, 6], [110, 2]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [131, -1], [141, -3], [148, -9], [141, -8], [134, -4]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [114, -22], [122, -17], [131, -12], [136, -15], [142, -11], [146, -19],
      [153, -28], [150, -37], [138, -35], [131, -32], [115, -34], [113, -26]
    ]
  },
  {
    biome: 'ice',
    pts: [
      [-180, -72], [-120, -74], [-60, -66], [-20, -70], [30, -69], [90, -67],
      [150, -68], [180, -72], [180, -90], [-180, -90]
    ]
  }
];

const MAP_CITIES = [
  { name: 'Москва', lon: 37.6, lat: 55.7 },
  { name: 'Лондон', lon: -0.1, lat: 51.5 },
  { name: 'Париж', lon: 2.3, lat: 48.8 },
  { name: 'Берлин', lon: 13.4, lat: 52.5 },
  { name: 'Рим', lon: 12.5, lat: 41.9 },
  { name: 'Каир', lon: 31.2, lat: 30.0 },
  { name: 'Лагос', lon: 3.4, lat: 6.5 },
  { name: 'Кейптаун', lon: 18.4, lat: -33.9 },
  { name: 'Дели', lon: 77.2, lat: 28.6 },
  { name: 'Пекин', lon: 116.4, lat: 39.9 },
  { name: 'Токио', lon: 139.7, lat: 35.7 },
  { name: 'Сидней', lon: 151.2, lat: -33.9 },
  { name: 'Нью-Йорк', lon: -74.0, lat: 40.7 },
  { name: 'Мехико', lon: -99.1, lat: 19.4 },
  { name: 'Сан-Паулу', lon: -46.6, lat: -23.5 },
  { name: 'Буэнос-Айрес', lon: -58.4, lat: -34.6 }
];

function buildStyledTerrain() {
  const width = 1600;
  const height = 800;
  terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = width;
  terrainCanvas.height = height;
  const tctx = terrainCanvas.getContext('2d');

  tctx.lineJoin = 'round';
  tctx.lineCap = 'round';

  const oceanGrad = tctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#5f7f9b');
  oceanGrad.addColorStop(0.5, '#54738f');
  oceanGrad.addColorStop(1, '#47647e');
  tctx.fillStyle = oceanGrad;
  tctx.fillRect(0, 0, width, height);

  const biomeGrad = tctx.createLinearGradient(0, 0, 0, height);
  biomeGrad.addColorStop(0.0, '#dce7ef');
  biomeGrad.addColorStop(0.14, '#9ec496');
  biomeGrad.addColorStop(0.36, '#c7be96');
  biomeGrad.addColorStop(0.5, '#9ec496');
  biomeGrad.addColorStop(0.68, '#b8be94');
  biomeGrad.addColorStop(0.86, '#9ec496');
  biomeGrad.addColorStop(1.0, '#dce7ef');

  for (const region of WORLD_REGIONS) {
    tctx.beginPath();
    region.pts.forEach(([lon, lat], idx) => {
      const x = ((lon + 180) / 360) * width;
      const y = ((90 - lat) / 180) * height;
      if (idx === 0) tctx.moveTo(x, y);
      else tctx.lineTo(x, y);
    });
    tctx.closePath();

    tctx.lineWidth = 5;
    tctx.strokeStyle = region.biome === 'ice' ? 'rgba(224, 242, 254, 0.7)' : 'rgba(187, 222, 186, 0.55)';
    tctx.stroke();

    tctx.fillStyle = region.biome === 'ice' ? '#eef4f8' : biomeGrad;
    tctx.fill();

    tctx.lineWidth = 1.3;
    tctx.strokeStyle = region.biome === 'ice' ? 'rgba(148, 163, 184, 0.65)' : 'rgba(71, 105, 76, 0.45)';
    tctx.stroke();
  }
}
buildStyledTerrain();

function ensureTerritoryBuffer(cols, rows) {
  if (!territoryCanvas || territoryCanvas.width !== cols || territoryCanvas.height !== rows) {
    territoryCanvas = document.createElement('canvas');
    territoryCanvas.width = cols;
    territoryCanvas.height = rows;
    territoryCtx = territoryCanvas.getContext('2d');
  }
}

// Рисуем с небольшим перекрытием (1.35x1.35), чтобы между соседними клетками не было никаких щелей
function paintSeamlessCell(gx, gy, color) {
  if (!territoryCtx) return;
  if (color) {
    territoryCtx.fillStyle = color;
    territoryCtx.fillRect(gx - 0.18, gy - 0.18, 1.36, 1.36);
  } else {
    territoryCtx.clearRect(gx - 0.2, gy - 0.2, 1.4, 1.4);
  }
}

function rebuildTerritoryBuffer() {
  if (!gameState || !territoryCanvas) return;
  territoryCtx.clearRect(0, 0, territoryCanvas.width, territoryCanvas.height);
  const { cols, rows, owners, players } = gameState;

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const ownerId = owners[gy * cols + gx];
      if (ownerId && players[ownerId]) {
        paintSeamlessCell(gx, gy, players[ownerId].color);
      }
    }
  }
}

function applyDeltaToTerritoryBuffer(changes) {
  if (!gameState || !territoryCanvas || !Array.isArray(changes)) return;
  const { cols, owners, players } = gameState;

  for (const [cellIdx, ownerId] of changes) {
    owners[cellIdx] = ownerId;
    const gx = cellIdx % cols;
    const gy = Math.floor(cellIdx / cols);
    if (ownerId && players[ownerId]) {
      paintSeamlessCell(gx, gy, players[ownerId].color);
    } else {
      paintSeamlessCell(gx, gy, null);
    }
  }
}

function handleResize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = Math.max(320, Math.floor(rect.width));
  canvas.height = Math.max(200, Math.floor(rect.height));
  renderScene();
}

window.addEventListener('resize', handleResize);
handleResize();

function setTool(nextTool) {
  activeTool = nextTool;
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === nextTool);
  });
  document.getElementById('bannerMode').textContent = `Режим: ${TOOL_TITLES[nextTool] || nextTool}`;
}

document.querySelectorAll('[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => setTool(btn.dataset.tool));
});

document.getElementById('panQuickBtn').addEventListener('click', () => {
  setTool(activeTool === 'pan' ? 'attack' : 'pan');
});

document.getElementById('zoomResetBtn').addEventListener('click', () => {
  camScale = 1.0;
  camX = 0.0;
  camY = 0.0;
  updateHud();
  renderScene();
});

document.getElementById('ratioSlider').addEventListener('input', (e) => {
  forceRatio = Number(e.target.value) / 100;
  document.getElementById('ratioValue').textContent = `${e.target.value}%`;
});

document.getElementById('upgradeWeaponBtn').addEventListener('click', () => {
  socket.emit('upgradeWeapon');
});

document.getElementById('tradeDrawerBtn').addEventListener('click', () => toggleDrawer('trade'));
document.getElementById('allyDrawerBtn').addEventListener('click', () => toggleDrawer('ally'));

function toggleDrawer(name) {
  if (openDrawer === name) {
    openDrawer = null;
    drawerEl.classList.remove('open');
  } else {
    openDrawer = name;
    drawerEl.classList.add('open');
    renderDrawer();
  }
}

function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  return {
    wx: (sx - camX) / camScale,
    wy: (sy - camY) / camScale
  };
}

function getTouchDistance(t1, t2) {
  return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
}

canvas.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length === 2) {
      isTouching = false;
      pinchStartDistance = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartScale = camScale;
    } else if (e.touches.length === 1) {
      isTouching = true;
      touchMoved = false;
      lastTouchX = e.touches[0].clientX;
      lastTouchY = e.touches[0].clientY;
    }
  },
  { passive: false }
);

canvas.addEventListener(
  'touchmove',
  (e) => {
    e.preventDefault();
    if (e.touches.length === 2) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      if (pinchStartDistance > 0) {
        const nextScale = Math.max(1.0, Math.min(6.0, pinchStartScale * (dist / pinchStartDistance)));
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        const factor = nextScale / camScale;

        camX = midX - (midX - camX) * factor;
        camY = midY - (midY - camY) * factor;
        camScale = nextScale;

        if (camScale <= 1.01) {
          camScale = 1.0;
          camX = 0.0;
          camY = 0.0;
        }
        updateHud();
        renderScene();
      }
    } else if (e.touches.length === 1 && isTouching) {
      const touch = e.touches[0];
      const dx = touch.clientX - lastTouchX;
      const dy = touch.clientY - lastTouchY;
      lastTouchX = touch.clientX;
      lastTouchY = touch.clientY;

      if (Math.hypot(dx, dy) > 5) {
        touchMoved = true;
      }

      if (activeTool === 'pan' || camScale > 1.02) {
        camX += dx;
        camY += dy;
        renderScene();
      }
    }
  },
  { passive: false }
);

canvas.addEventListener('touchend', (e) => {
  if (e.touches.length < 2) {
    pinchStartDistance = 0;
  }
  if (e.touches.length === 0) {
    const wasPanGesture = isTouching && touchMoved && (activeTool === 'pan' || camScale > 1.02);
    isTouching = false;
    if (!wasPanGesture && e.changedTouches.length > 0 && gameState) {
      const changed = e.changedTouches[0];
      submitCellClick(changed.clientX, changed.clientY);
    }
  }
});

canvas.addEventListener('mousedown', (e) => {
  isMouseDown = true;
  mouseMoved = false;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});

canvas.addEventListener('mousemove', (e) => {
  if (!isMouseDown) return;
  const dx = e.clientX - lastMouseX;
  const dy = e.clientY - lastMouseY;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  if (Math.hypot(dx, dy) > 4) {
    mouseMoved = true;
  }
  if (activeTool === 'pan' || camScale > 1.02) {
    camX += dx;
    camY += dy;
    renderScene();
  }
});

canvas.addEventListener('mouseup', (e) => {
  const wasPanDrag = isMouseDown && mouseMoved && (activeTool === 'pan' || camScale > 1.02);
  isMouseDown = false;
  if (!wasPanDrag && gameState) {
    submitCellClick(e.clientX, e.clientY);
  }
});

function submitCellClick(clientX, clientY) {
  if (!gameState) return;
  const { wx, wy } = screenToWorld(clientX, clientY);
  const cw = canvas.width / gameState.cols;
  const ch = canvas.height / gameState.rows;
  const gx = Math.floor(wx / cw);
  const gy = Math.floor(wy / ch);

  if (gx >= 0 && gx < gameState.cols && gy >= 0 && gy < gameState.rows) {
    socket.emit('clickCell', {
      gx,
      gy,
      tool: activeTool,
      ratio: forceRatio
    });

    if (activeTool === 'spawn') {
      setTool('attack');
    }
  }
}

socket.on('init', ({ id, state }) => {
  myId = id;
  gameState = state;
  ensureTerritoryBuffer(state.cols, state.rows);
  rebuildTerritoryBuffer();
  updateHud();
  renderScene();
  if (openDrawer) renderDrawer();
});

socket.on('delta', (patch) => {
  if (!gameState) return;
  ensureTerritoryBuffer(gameState.cols, gameState.rows);
  applyDeltaToTerritoryBuffer(patch.changes);
  gameState.players = patch.players;
  gameState.buildings = patch.buildings;
  gameState.landFronts = patch.landFronts;
  gameState.boats = patch.boats;
  gameState.trades = patch.trades;
  gameState.logs = patch.logs;
  updateHud();
  renderScene();
  if (openDrawer) renderDrawer();
});

socket.on('toast', (msg) => {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    el.style.display = 'none';
  }, 3000);
});

function updateHud() {
  document.getElementById('bannerZoom').textContent = `Масштаб: ${Math.round(camScale * 100)}%`;

  if (!gameState) return;
  const me = gameState.players[myId];
  const myFrontTroops = (gameState.landFronts || [])
    .filter((f) => f.attackerId === myId)
    .reduce((sum, f) => sum + Math.max(0, Math.floor(f.troops)), 0);
  const myBoatTroops = (gameState.boats || [])
    .filter((b) => b.attackerId === myId)
    .reduce((sum, b) => sum + Math.max(0, Math.floor(b.troops)), 0);

  document.getElementById('attackingTroops').textContent = (myFrontTroops + myBoatTroops).toLocaleString('ru-RU');

  if (me) {
    document.getElementById('troops').textContent = Math.floor(me.troops).toLocaleString('ru-RU');
    document.getElementById('money').textContent = Math.floor(me.money).toLocaleString('ru-RU');
    document.getElementById('goods').textContent = Math.floor(me.goods);
    document.getElementById('weapon').textContent = me.weaponLv;
    const hasPort = (gameState.buildings || []).some((b) => b.ownerId === myId && b.type === 'port');
    document.getElementById('portBadge').textContent = hasPort ? 'Порт: Есть' : 'Порт: Нет';

    const myCells = (gameState.owners || []).reduce((acc, o) => acc + (o === myId ? 1 : 0), 0);
    document.getElementById('bannerText').textContent =
      myCells === 0
        ? 'Нажмите на сушу, чтобы появиться с 1 000 войск.'
        : `Клеток: ${myCells} · Резерв: ${Math.floor(me.troops)} · В атаке: ${myFrontTroops + myBoatTroops}`;
  }

  if (gameState.logs && gameState.logs[0]) {
    document.getElementById('logLine').textContent = gameState.logs[0];
  }
}

function drawCityDotsAndLabels() {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = '600 9px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textBaseline = 'middle';

  for (const city of MAP_CITIES) {
    const worldX = ((city.lon + 180) / 360) * canvas.width;
    const worldY = ((90 - city.lat) / 180) * canvas.height;
    const sx = worldX * camScale + camX;
    const sy = worldY * camScale + camY;

    ctx.beginPath();
    ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#f8fafc';
    ctx.stroke();

    if (camScale >= 1.25) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillText(city.name, sx + 4.5, sy);
    }
  }
  ctx.restore();
}

function drawPlayerBuilding(px, py, type) {
  const r = Math.max(2.5, 4.2 / camScale);
  ctx.save();
  ctx.translate(px, py);

  ctx.fillStyle = type === 'city' ? '#fef08a' : type === 'factory' ? '#e2e8f0' : '#38bdf8';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(0.8, 1.2 / camScale);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawActiveFronts(cw, ch) {
  for (const front of gameState.landFronts || []) {
    const att = gameState.players[front.attackerId];
    const x = (front.targetGx + 0.5) * cw;
    const y = (front.targetGy + 0.5) * ch;

    ctx.save();
    ctx.strokeStyle = (att && att.color) || '#ef4444';
    ctx.lineWidth = Math.max(1, 1.5 / camScale);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(3, 5.5 / camScale), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = '700 9.5px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textAlign = 'center';
  for (const front of gameState.landFronts || []) {
    const wx = (front.targetGx + 0.5) * cw;
    const wy = (front.targetGy + 0.5) * ch;
    const sx = wx * camScale + camX;
    const sy = wy * camScale + camY - 8;
    const label = `${Math.max(0, Math.floor(front.troops))}`;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillText(label, sx, sy);
  }
  ctx.restore();
}

function renderScene() {
  if (!gameState) return;
  const { cols, rows } = gameState;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;

  ctx.fillStyle = '#47647e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(camX, camY);
  ctx.scale(camScale, camScale);

  if (terrainCanvas) {
    ctx.drawImage(terrainCanvas, 0, 0, canvas.width, canvas.height);
  }

  // Плавное сглаживание без сетки и делений между соседними клетками
  if (territoryCanvas) {
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.54;
    ctx.drawImage(territoryCanvas, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1.0;
  }

  const buildingById = {};
  for (const b of gameState.buildings || []) {
    buildingById[b.id] = b;
  }

  ctx.save();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = Math.max(0.8, 1.3 / camScale);
  ctx.setLineDash([3, 2]);
  for (const b of gameState.buildings || []) {
    if (b.linkTo && buildingById[b.linkTo]) {
      const target = buildingById[b.linkTo];
      ctx.beginPath();
      ctx.moveTo((b.gx + 0.5) * cw, (b.gy + 0.5) * ch);
      ctx.lineTo((target.gx + 0.5) * cw, (target.gy + 0.5) * ch);
      ctx.stroke();
    }
  }
  ctx.restore();

  for (const b of gameState.buildings || []) {
    drawPlayerBuilding((b.gx + 0.5) * cw, (b.gy + 0.5) * ch, b.type);
  }

  for (const boat of gameState.boats || []) {
    const bx = (boat.curGx + 0.5) * cw;
    const by = (boat.curGy + 0.5) * ch;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(0.8, 1.2 / camScale);
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(2.5, 3.8 / camScale), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawActiveFronts(cw, ch);
  ctx.restore();

  drawCityDotsAndLabels();
}

function renderDrawer() {
  if (!gameState || !openDrawer) return;
  const me = gameState.players[myId];
  if (!me) return;

  if (openDrawer === 'trade') {
    const others = Object.values(gameState.players).filter((p) => p.id !== myId);
    const hasPort = (gameState.buildings || []).some((b) => b.ownerId === myId && b.type === 'port');

    let html = `<div style="margin-bottom:6px;color:${hasPort ? '#7dd3fc' : '#fca5a5'};font-weight:700;">
      ${hasPort ? 'Порт активен: торговля доступна.' : 'Для торговли нужен Порт.'}
    </div>`;

    if (others.length > 0) {
      html += `
        <div class="drawer-row">
          <select id="tradeTarget">${others.map((o) => `<option value="${o.id}">${o.name}</option>`).join('')}</select>
          <input id="tradeGoods" type="number" value="10" min="5" style="width:52px;">
          <input id="tradePrice" type="number" value="350" min="50" style="width:62px;">
          <button onclick="sendTradeOffer()">Предложить</button>
        </div>
      `;
    }

    (gameState.trades || [])
      .filter((t) => t.toId === myId)
      .forEach((t) => {
        const sellerName = (gameState.players[t.sellerId] && gameState.players[t.sellerId].name) || 'Игрок';
        html += `<div class="drawer-row">
          <div><b>${sellerName}</b>: ${t.goods} ед. за <b>$${t.price}</b></div>
          <button onclick="acceptTradeOffer('${t.id}')">Принять</button>
        </div>`;
      });

    drawerEl.innerHTML = html;
  } else if (openDrawer === 'ally') {
    const others = Object.values(gameState.players).filter((p) => p.id !== myId);
    drawerEl.innerHTML =
      others.length > 0
        ? others
            .map((o) => {
              const isAlly = Boolean(me.allianceId && me.allianceId === o.allianceId);
              return `<div class="drawer-row">
                <div><b>${o.name}</b> ${isAlly ? '<span style="color:#4ade80;">(Союзник)</span>' : ''}</div>
                <button onclick="proposeAlliance('${o.id}')">${isAlly ? 'В союзе' : 'Союз'}</button>
              </div>`;
            })
            .join('')
        : '<div>Других игроков пока нет.</div>';
  }
}

window.sendTradeOffer = () => {
  socket.emit('makeTrade', {
    toId: document.getElementById('tradeTarget').value,
    goods: Number(document.getElementById('tradeGoods').value),
    price: Number(document.getElementById('tradePrice').value)
  });
};

window.acceptTradeOffer = (tradeId) => {
  socket.emit('acceptTrade', tradeId);
};

window.proposeAlliance = (targetId) => {
  socket.emit('allyWith', targetId);
};
