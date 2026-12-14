'use strict';

const socket = io();

let myId = null;
let gameState = null;
let activeTool = 'attack';
let forceRatio = 0.45;
let openDrawer = null;

// Камера: pinch-to-zoom двумя пальцами и панорамирование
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
  city: 'Стройка: Город ($750)',
  factory: 'Стройка: Завод ($650)',
  port: 'Стройка: Порт ($850)',
  infra: 'Инфраструктура ($300)'
};

// Регионы мира с природной палитрой и ледяными шапками (без кислотных цветов и полосок)
const WORLD_REGIONS = [
  {
    biome: 'temperate',
    pts: [
      [-168, 71], [-155, 71], [-140, 70], [-125, 69], [-110, 68], [-95, 70],
      [-82, 66], [-78, 60], [-78, 54], [-68, 50], [-60, 47], [-66, 43],
      [-70, 41], [-75, 35], [-80, 31], [-81, 25], [-83, 29], [-90, 29],
      [-97, 26], [-96, 19], [-88, 21], [-87, 17], [-83, 10], [-78, 8],
      [-85, 11], [-92, 14], [-98, 17], [-105, 20], [-110, 24], [-115, 31],
      [-122, 37], [-124, 42], [-125, 49], [-134, 57], [-145, 60], [-152, 59],
      [-162, 55], [-166, 61]
    ]
  },
  {
    biome: 'arid',
    pts: [
      [-115, 34], [-102, 33], [-97, 26], [-105, 22], [-112, 26]
    ]
  },
  {
    biome: 'ice',
    pts: [
      [-73, 77], [-62, 81], [-45, 83], [-25, 82], [-18, 75], [-22, 70],
      [-38, 65], [-44, 60], [-52, 66], [-58, 73], [-68, 75]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [-78, 10], [-72, 12], [-62, 10], [-52, 4], [-48, -1], [-35, -6],
      [-37, -11], [-39, -15], [-41, -21], [-48, -27], [-53, -34], [-58, -38],
      [-64, -43], [-66, -49], [-68, -55], [-74, -52], [-73, -42], [-71, -30],
      [-70, -18], [-77, -12], [-81, -5]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [-10, 36], [-9, 43], [-4, 43], [1, 43], [3, 43], [1, 47], [-4, 48],
      [2, 51], [6, 53], [9, 55], [10, 58], [6, 60], [11, 64], [18, 69],
      [28, 71], [38, 68], [42, 62], [44, 54], [39, 46], [30, 46], [28, 41],
      [24, 38], [22, 36], [18, 40], [15, 38], [13, 43], [12, 45], [8, 44],
      [3, 42], [-2, 37], [-6, 36]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [-17, 15], [-16, 21], [-13, 28], [-6, 36], [3, 37], [10, 37], [12, 33],
      [20, 32], [26, 31], [32, 31], [35, 27], [38, 20], [43, 12], [51, 12],
      [49, 6], [42, -2], [40, -11], [39, -17], [35, -24], [30, -31], [26, -34],
      [18, -35], [15, -27], [12, -16], [13, -6], [9, 1], [9, 6], [3, 6],
      [-4, 5], [-8, 5], [-13, 9]
    ]
  },
  {
    biome: 'arid',
    pts: [
      [-16, 27], [10, 31], [32, 29], [36, 17], [14, 15], [-14, 17]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [44, -25], [47, -25], [50, -16], [49, -12], [46, -16], [44, -21]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [40, 68], [56, 70], [72, 72], [95, 76], [115, 74], [140, 73], [160, 69],
      [172, 65], [162, 55], [144, 54], [140, 48], [135, 43], [130, 42], [127, 35],
      [129, 38], [122, 40], [118, 39], [122, 35], [121, 30], [117, 23], [110, 21],
      [108, 16], [106, 10], [101, 13], [103, 2], [99, 7], [97, 16], [92, 21],
      [88, 22], [84, 18], [80, 13], [77, 8], [73, 15], [70, 22], [66, 25],
      [59, 25], [56, 27], [50, 29], [48, 30], [38, 36], [35, 32], [33, 36],
      [27, 37], [35, 41], [41, 42], [48, 46], [54, 42], [58, 52], [62, 60],
      [52, 65]
    ]
  },
  {
    biome: 'arid',
    pts: [
      [38, 31], [56, 28], [66, 25], [60, 20], [42, 22]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [130, 31], [134, 33], [137, 35], [141, 37], [142, 41], [145, 44],
      [140, 42], [136, 37], [131, 33]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [95, 5], [100, 0], [105, -6], [114, -8], [106, -6], [101, -1], [97, 4]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [109, -2], [114, -4], [118, 1], [117, 6], [113, 4], [110, 1]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [131, -1], [136, -3], [141, -3], [146, -8], [149, -10], [143, -9],
      [137, -5], [132, -3]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [114, -22], [122, -17], [130, -12], [136, -15], [142, -11], [145, -16],
      [149, -22], [153, -28], [151, -34], [146, -39], [138, -35], [131, -32],
      [122, -34], [115, -34], [113, -26]
    ]
  },
  {
    biome: 'temperate',
    pts: [
      [167, -46], [172, -41], [178, -37], [174, -41], [169, -46]
    ]
  },
  {
    biome: 'ice',
    pts: [
      [-180, -72], [-140, -74], [-100, -73], [-65, -66], [-45, -72], [-15, -70],
      [15, -70], [45, -68], [80, -67], [115, -66], [150, -68], [180, -72],
      [180, -90], [-180, -90]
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
  { name: 'Дубай', lon: 55.3, lat: 25.2 },
  { name: 'Дели', lon: 77.2, lat: 28.6 },
  { name: 'Пекин', lon: 116.4, lat: 39.9 },
  { name: 'Токио', lon: 139.7, lat: 35.7 },
  { name: 'Бангкок', lon: 100.5, lat: 13.7 },
  { name: 'Сидней', lon: 151.2, lat: -33.9 },
  { name: 'Нью-Йорк', lon: -74.0, lat: 40.7 },
  { name: 'Мехико', lon: -99.1, lat: 19.4 },
  { name: 'Сан-Паулу', lon: -46.6, lat: -23.5 },
  { name: 'Буэнос-Айрес', lon: -58.4, lat: -34.6 }
];

function buildStyledTerrain() {
  const width = 1920;
  const height = 960;
  terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = width;
  terrainCanvas.height = height;
  const tctx = terrainCanvas.getContext('2d');

  tctx.lineJoin = 'round';
  tctx.lineCap = 'round';

  // Спокойный сине-сероватый океан в духе референса
  const oceanGrad = tctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#5f7f9b');
  oceanGrad.addColorStop(0.5, '#54738f');
  oceanGrad.addColorStop(1, '#47647e');
  tctx.fillStyle = oceanGrad;
  tctx.fillRect(0, 0, width, height);

  // Мягкая береговая подсветка и заливка биомов
  for (const region of WORLD_REGIONS) {
    tctx.beginPath();
    region.pts.forEach(([lon, lat], idx) => {
      const x = ((lon + 180) / 360) * width;
      const y = ((90 - lat) / 180) * height;
      if (idx === 0) tctx.moveTo(x, y);
      else tctx.lineTo(x, y);
    });
    tctx.closePath();

    if (region.biome === 'ice') {
      tctx.lineWidth = 5;
      tctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
      tctx.stroke();
      tctx.fillStyle = '#eef4f8';
      tctx.fill();
    } else if (region.biome === 'arid') {
      tctx.fillStyle = '#d8c59e';
      tctx.fill();
    } else {
      tctx.lineWidth = 5;
      tctx.strokeStyle = 'rgba(187, 222, 186, 0.65)';
      tctx.stroke();
      tctx.fillStyle = '#9ec496';
      tctx.fill();
      tctx.lineWidth = 1.4;
      tctx.strokeStyle = 'rgba(71, 105, 76, 0.45)';
      tctx.stroke();
    }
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

function rebuildTerritoryBuffer() {
  if (!gameState || !territoryCanvas) return;
  territoryCtx.clearRect(0, 0, territoryCanvas.width, territoryCanvas.height);
  const { cols, rows, owners, players } = gameState;

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const ownerId = owners[gy * cols + gx];
      if (ownerId && players[ownerId]) {
        territoryCtx.fillStyle = players[ownerId].color;
        territoryCtx.fillRect(gx, gy, 1, 1);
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
      territoryCtx.fillStyle = players[ownerId].color;
      territoryCtx.fillRect(gx, gy, 1, 1);
    } else {
      territoryCtx.clearRect(gx, gy, 1, 1);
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
        const nextScale = Math.max(1.0, Math.min(7.0, pinchStartScale * (dist / pinchStartDistance)));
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
  }, 3200);
});

function updateHud() {
  document.getElementById('bannerZoom').textContent = `Масштаб: ${Math.round(camScale * 100)}%`;

  if (!gameState) return;
  const me = gameState.players[myId];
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
        ? 'Нажмите на любой участок суши, чтобы разместить стартовый участок.'
        : `Территория: ${myCells} кл. · Выберите цель для атаки или объект для стройки.`;
  }

  if (gameState.logs && gameState.logs[0]) {
    document.getElementById('logLine').textContent = gameState.logs[0];
  }
}

function drawCityDotsAndLabels() {
  ctx.save();
  const dotRadius = Math.max(1.6, 2.5 / Math.sqrt(camScale));
  const fontSize = Math.max(8, 10 / Math.sqrt(camScale));

  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
  ctx.textBaseline = 'middle';

  for (const city of MAP_CITIES) {
    const x = ((city.lon + 180) / 360) * canvas.width;
    const y = ((90 - city.lat) / 180) * canvas.height;

    ctx.beginPath();
    ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.lineWidth = 0.8 / camScale;
    ctx.strokeStyle = '#f8fafc';
    ctx.stroke();

    if (camScale >= 1.15) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillText(city.name, x + dotRadius + 3 / camScale, y);
    }
  }
  ctx.restore();
}

function drawPlayerBuilding(px, py, type) {
  const r = 4.2 / camScale;
  ctx.save();
  ctx.translate(px, py);

  if (type === 'city') {
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.1 / camScale;
    ctx.fillRect(-r, -r * 0.6, r * 2, r * 1.6);
    ctx.strokeRect(-r, -r * 0.6, r * 2, r * 1.6);

    ctx.beginPath();
    ctx.moveTo(-r * 1.2, -r * 0.6);
    ctx.lineTo(0, -r * 1.45);
    ctx.lineTo(r * 1.2, -r * 0.6);
    ctx.closePath();
    ctx.fillStyle = '#f97316';
    ctx.fill();
    ctx.stroke();
  } else if (type === 'factory') {
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.1 / camScale;
    ctx.fillRect(-r, -r * 0.5, r * 2, r * 1.5);
    ctx.strokeRect(-r, -r * 0.5, r * 2, r * 1.5);

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(r * 0.2, -r * 1.4, r * 0.65, r * 0.95);
    ctx.strokeRect(r * 0.2, -r * 1.4, r * 0.65, r * 0.95);
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.1 / camScale;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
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

  if (territoryCanvas) {
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.48;
    ctx.drawImage(territoryCanvas, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1.0;
  }

  drawCityDotsAndLabels();

  // Линии инфраструктуры между строениями
  const buildingById = {};
  for (const b of gameState.buildings || []) {
    buildingById[b.id] = b;
  }

  ctx.save();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.35 / camScale;
  ctx.setLineDash([4, 3]);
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

  // Строения игроков
  for (const b of gameState.buildings || []) {
    drawPlayerBuilding((b.gx + 0.5) * cw, (b.gy + 0.5) * ch, b.type);
  }

  // Морские отряды / лодки
  for (const boat of gameState.boats || []) {
    const bx = (boat.curGx + 0.5) * cw;
    const by = (boat.curGy + 0.5) * ch;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2 / camScale;
    ctx.beginPath();
    ctx.arc(bx, by, 3.8 / camScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function renderDrawer() {
  if (!gameState || !openDrawer) return;
  const me = gameState.players[myId];
  if (!me) return;

  if (openDrawer === 'trade') {
    const others = Object.values(gameState.players).filter((p) => p.id !== myId);
    const hasPort = (gameState.buildings || []).some((b) => b.ownerId === myId && b.type === 'port');

    let html = `<div style="margin-bottom:6px;color:${hasPort ? '#7dd3fc' : '#fca5a5'};font-weight:700;">
      ${hasPort ? 'Порт активен: морская торговля доступна.' : 'Для торговли требуется построенный Порт.'}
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
        : '<div>Других участников пока нет в сессии.</div>';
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
