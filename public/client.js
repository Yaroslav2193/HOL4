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

let mapImage = null;
let mapImageLoaded = false;
let textureLandMask = null;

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

function buildTextureLandMask(img) {
  if (!gameState) return;
  const { cols, rows } = gameState;
  const probe = document.createElement('canvas');
  probe.width = cols;
  probe.height = rows;
  const pctx = probe.getContext('2d');
  pctx.drawImage(img, 0, 0, cols, rows);

  const data = pctx.getImageData(0, 0, cols, rows).data;
  const mask = new Uint8Array(cols * rows);

  for (let i = 0; i < cols * rows; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const lum = (r + g + b) / 3;
    if (lum > 205 && r >= b - 12) {
      mask[i] = 1;
    }
  }

  textureLandMask = mask;
}

function hasNearbyTextureLand(gx, gy, radius = 2) {
  if (!gameState || !textureLandMask) return true;
  const { cols, rows } = gameState;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = gx + dx;
      const ny = gy + dy;
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
        if (textureLandMask[ny * cols + nx] === 1) return true;
      }
    }
  }
  return false;
}

function initMapTexture() {
  const img = new Image();
  img.onload = () => {
    mapImage = img;
    mapImageLoaded = true;
    buildTextureLandMask(img);
    renderScene();
  };
  img.onerror = () => {
    mapImageLoaded = false;
    showToast('Не удалось загрузить /IMG_9222.webp из папки public.');
    renderScene();
  };
  img.src = '/IMG_9222.webp?v=' + Date.now();
}
initMapTexture();

function ensureTerritoryBuffer(cols, rows) {
  if (!territoryCanvas || territoryCanvas.width !== cols || territoryCanvas.height !== rows) {
    territoryCanvas = document.createElement('canvas');
    territoryCanvas.width = cols;
    territoryCanvas.height = rows;
    territoryCtx = territoryCanvas.getContext('2d');
  }
}

// Рисуем внахлёст, чтобы соседние клетки одного цвета сливались без делений и щелей
function paintSeamlessCell(gx, gy, color) {
  if (!territoryCtx) return;
  if (color) {
    territoryCtx.fillStyle = color;
    territoryCtx.fillRect(gx - 0.22, gy - 0.22, 1.44, 1.44);
  } else {
    territoryCtx.clearRect(gx - 0.25, gy - 0.25, 1.5, 1.5);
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
    if (textureLandMask && !hasNearbyTextureLand(gx, gy, 2) && activeTool !== 'pan') {
      showToast('На карте здесь вода — нажми на сушу.');
      return;
    }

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

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    el.style.display = 'none';
  }, 3000);
}

socket.on('init', ({ id, state }) => {
  myId = id;
  gameState = state;
  ensureTerritoryBuffer(state.cols, state.rows);
  if (mapImageLoaded && mapImage) {
    buildTextureLandMask(mapImage);
  }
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
  showToast(msg);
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
        ? 'Нажмите на сушу на карте, чтобы разместить стартовый район.'
        : `Клеток: ${myCells} · Резерв: ${Math.floor(me.troops)} · В атаке: ${myFrontTroops + myBoatTroops}`;
  }

  if (gameState.logs && gameState.logs[0]) {
    document.getElementById('logLine').textContent = gameState.logs[0];
  }
}

function drawPlayerBuilding(px, py, type) {
  const r = Math.max(2.6, 4.2 / camScale);
  ctx.save();
  ctx.translate(px, py);

  ctx.fillStyle = type === 'city' ? '#f59e0b' : type === 'factory' ? '#64748b' : '#0284c7';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(0.9, 1.3 / camScale);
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
    ctx.lineWidth = Math.max(1.1, 1.6 / camScale);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(3.2, 5.5 / camScale), 0, Math.PI * 2);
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
    ctx.fillStyle = '#0f172a';
    ctx.fillText(label, sx, sy);
  }
  ctx.restore();
}

function renderScene() {
  if (!gameState) return;
  const { cols, rows } = gameState;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;

  ctx.fillStyle = '#c8e3f5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(camX, camY);
  ctx.scale(camScale, camScale);

  if (mapImageLoaded && mapImage) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mapImage, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (territoryCanvas) {
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.52;
    ctx.drawImage(territoryCanvas, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1.0;
  }

  const buildingById = {};
  for (const b of gameState.buildings || []) {
    buildingById[b.id] = b;
  }

  ctx.save();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = Math.max(0.9, 1.4 / camScale);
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
    ctx.lineWidth = Math.max(0.9, 1.2 / camScale);
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(2.6, 3.8 / camScale), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawActiveFronts(cw, ch);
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
