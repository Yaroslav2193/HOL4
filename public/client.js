const socket = io();

let myId = null;
let state = null;
let tool = 'attack';
let ratio = 0.45;
let panel = null;

// Масштаб и смещение карты
let camScale = 1.0;
let camX = 0;
let camY = 0;

// Для одного пальца и двух пальцев (pinch-to-zoom)
let dragging = false;
let dragMoved = false;
let lastSingleX = 0;
let lastSingleY = 0;
let pinchStartDist = 0;
let pinchStartScale = 1;

const canvas = document.getElementById('mapCanvas');
const ctx = canvas.getContext('2d');
const panelEl = document.getElementById('panel');

let mapArtCanvas = null;
let overlayCanvas = null;
let overlayCtx = null;

// Геометрия материков для отрисовки чистой мультяшной карты без полосок и шума
const CONTINENTS = [
  // Северная Америка
  { ice: false, pts: [[-168, 71], [-140, 70], [-125, 69], [-95, 70], [-82, 66], [-78, 54], [-60, 47], [-66, 43], [-75, 35], [-81, 25], [-83, 29], [-90, 29], [-97, 26], [-96, 19], [-87, 21], [-83, 10], [-78, 8], [-86, 12], [-95, 16], [-105, 20], [-110, 24], [-115, 31], [-124, 40], [-125, 49], [-135, 58], [-150, 61], [-162, 55], [-166, 61]] },
  // Гренландия (белый лёд)
  { ice: true, pts: [[-73, 77], [-55, 82], [-20, 82], [-18, 70], [-42, 60], [-52, 68], [-68, 75]] },
  // Южная Америка
  { ice: false, pts: [[-78, 10], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-39, -14], [-42, -23], [-49, -28], [-53, -34], [-62, -40], [-66, -47], [-68, -55], [-74, -52], [-73, -42], [-71, -30], [-70, -18], [-77, -12], [-81, -5]] },
  // Европа
  { ice: false, pts: [[-10, 36], [-9, 43], [-2, 43], [3, 43], [1, 47], [-4, 48], [2, 51], [8, 54], [10, 57], [5, 59], [11, 63], [20, 69], [28, 71], [40, 68], [42, 55], [38, 46], [30, 46], [28, 41], [23, 37], [18, 40], [15, 38], [12, 44], [8, 44], [3, 42], [-5, 36]] },
  // Африка
  { ice: false, pts: [[-17, 15], [-16, 21], [-13, 28], [-6, 36], [10, 37], [12, 33], [25, 32], [32, 31], [35, 22], [43, 12], [51, 12], [49, 5], [41, -3], [40, -15], [35, -24], [28, -33], [18, -34], [15, -26], [12, -16], [13, -6], [9, 1], [9, 6], [2, 6], [-8, 5], [-13, 9]] },
  // Азия / Россия
  { ice: false, pts: [[40, 68], [58, 70], [72, 72], [105, 77], [140, 73], [170, 66], [162, 55], [142, 53], [136, 44], [130, 43], [127, 35], [129, 38], [122, 40], [118, 39], [122, 31], [117, 23], [109, 21], [106, 10], [100, 13], [103, 2], [98, 6], [96, 16], [88, 22], [80, 13], [77, 8], [72, 20], [66, 25], [57, 25], [51, 29], [48, 30], [36, 36], [35, 32], [33, 36], [27, 37], [40, 42], [48, 46], [54, 38], [62, 55], [60, 65]] },
  // Япония
  { ice: false, pts: [[130, 31], [136, 34], [141, 36], [145, 43], [140, 42], [136, 37], [131, 33]] },
  // Острова
  { ice: false, pts: [[95, 5], [105, -6], [114, -8], [106, -6], [109, -2], [118, 1], [117, 6], [110, 2]] },
  { ice: false, pts: [[131, -1], [141, -3], [148, -9], [141, -8], [134, -4]] },
  // Австралия
  { ice: false, pts: [[114, -22], [122, -17], [131, -12], [136, -15], [142, -11], [146, -19], [153, -28], [150, -37], [138, -35], [131, -32], [115, -34], [113, -26]] },
  // Антарктида (белый лёд)
  { ice: true, pts: [[-180, -72], [-120, -74], [-60, -66], [-20, -70], [30, -69], [90, -67], [150, -68], [180, -72], [180, -90], [-180, -90]] }
];

function buildStylisedMap() {
  const w = 1600;
  const h = 800;
  mapArtCanvas = document.createElement('canvas');
  mapArtCanvas.width = w;
  mapArtCanvas.height = h;
  const mctx = mapArtCanvas.getContext('2d');

  // Яркий мультяшно-игровой океан (в духе Roblox-стратегий)
  const sea = mctx.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, '#2589d8');
  sea.addColorStop(0.5, '#1d70b8');
  sea.addColorStop(1, '#155691');
  mctx.fillStyle = sea;
  mctx.fillRect(0, 0, w, h);

  // Мягкая береговая обводка суши
  for (const c of CONTINENTS) {
    mctx.beginPath();
    c.pts.forEach(([lon, lat], i) => {
      const x = ((lon + 180) / 360) * w;
      const y = ((90 - lat) / 180) * h;
      if (i === 0) mctx.moveTo(x, y);
      else mctx.lineTo(x, y);
    });
    mctx.closePath();

    mctx.lineWidth = 7;
    mctx.strokeStyle = c.ice ? '#bae6fd' : '#86efac';
    mctx.stroke();

    mctx.fillStyle = c.ice ? '#f1f5f9' : '#4ade80';
    mctx.fill();

    mctx.lineWidth = 2.5;
    mctx.strokeStyle = c.ice ? '#cbd5e1' : '#166534';
    mctx.stroke();
  }
}
buildStylisedMap();

function ensureOverlayBuffer(cols, rows) {
  if (!overlayCanvas || overlayCanvas.width !== cols || overlayCanvas.height !== rows) {
    overlayCanvas = document.createElement('canvas');
    overlayCanvas.width = cols;
    overlayCanvas.height = rows;
    overlayCtx = overlayCanvas.getContext('2d');
  }
}

function redrawAllOverlay() {
  if (!state || !overlayCanvas) return;
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
  const { cols, rows, owners, players } = state;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const ownerId = owners[gy * cols + gx];
      if (ownerId && players[ownerId]) {
        overlayCtx.fillStyle = players[ownerId].color;
        overlayCtx.fillRect(gx, gy, 1, 1);
      }
    }
  }
}

function applyChangesToOverlay(changes) {
  if (!state || !overlayCanvas || !Array.isArray(changes)) return;
  const { cols, owners, players } = state;
  for (const [i, ownerId] of changes) {
    owners[i] = ownerId;
    const gx = i % cols;
    const gy = Math.floor(i / cols);
    if (ownerId && players[ownerId]) {
      overlayCtx.fillStyle = players[ownerId].color;
      overlayCtx.fillRect(gx, gy, 1, 1);
    } else {
      overlayCtx.clearRect(gx, gy, 1, 1);
    }
  }
}

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = Math.max(320, Math.floor(rect.width));
  canvas.height = Math.max(200, Math.floor(rect.height));
  render();
}
window.addEventListener('resize', resize);
resize();

document.querySelectorAll('[data-tool]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-tool]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    tool = btn.dataset.tool;
  });
});

document.getElementById('ratioBar').addEventListener('input', (e) => {
  ratio = Number(e.target.value) / 100;
  document.getElementById('ratioTxt').textContent = e.target.value + '%';
});

document.getElementById('weapUp').addEventListener('click', () => socket.emit('upgradeWeapon'));
document.getElementById('openTrade').addEventListener('click', () => togglePanel('trade'));
document.getElementById('openAlly').addEventListener('click', () => togglePanel('ally'));

function togglePanel(name) {
  if (panel === name) {
    panel = null;
    panelEl.classList.remove('open');
  } else {
    panel = name;
    panelEl.classList.add('open');
    renderPanel();
  }
}

function screenToWorld(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const sx = clientX - r.left;
  const sy = clientY - r.top;
  return {
    wx: (sx - camX) / camScale,
    wy: (sy - camY) / camScale
  };
}

function touchDist(t1, t2) {
  return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
}

// Поддержка двух пальцев (pinch-to-zoom) и одного пальца
canvas.addEventListener('touchstart', (e) => {
  if (e.touches.length === 2) {
    dragging = false;
    pinchStartDist = touchDist(e.touches[0], e.touches[1]);
    pinchStartScale = camScale;
  } else if (e.touches.length === 1) {
    dragging = true;
    dragMoved = false;
    lastSingleX = e.touches[0].clientX;
    lastSingleY = e.touches[0].clientY;
  }
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  if (e.touches.length === 2) {
    const d = touchDist(e.touches[0], e.touches[1]);
    if (pinchStartDist > 0) {
      const nextScale = Math.max(1, Math.min(6, pinchStartScale * (d / pinchStartDist)));
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const factor = nextScale / camScale;
      camX = midX - (midX - camX) * factor;
      camY = midY - (midY - camY) * factor;
      camScale = nextScale;
      if (camScale <= 1.01) {
        camScale = 1;
        camX = 0;
        camY = 0;
      }
      render();
    }
  } else if (e.touches.length === 1 && dragging) {
    const t = e.touches[0];
    const dx = t.clientX - lastSingleX;
    const dy = t.clientY - lastSingleY;
    lastSingleX = t.clientX;
    lastSingleY = t.clientY;
    if (Math.hypot(dx, dy) > 5) dragMoved = true;

    if (tool === 'pan' || camScale > 1.02) {
      camX += dx;
      camY += dy;
      render();
    }
  }
}, { passive: false });

canvas.addEventListener('touchend', (e) => {
  if (e.touches.length < 2) pinchStartDist = 0;
  if (e.touches.length === 0) {
    const wasDrag = dragging && dragMoved && (tool === 'pan' || camScale > 1.02);
    dragging = false;
    if (!wasDrag && e.changedTouches.length > 0 && state) {
      const ct = e.changedTouches[0];
      handleMapClick(ct.clientX, ct.clientY);
    }
  }
});

// Поддержка клика мышью / трекпадом
let mouseDown = false;
let mouseMoved = false;
let lastMouseX = 0;
let lastMouseY = 0;

canvas.addEventListener('mousedown', (e) => {
  mouseDown = true;
  mouseMoved = false;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});
canvas.addEventListener('mousemove', (e) => {
  if (!mouseDown) return;
  const dx = e.clientX - lastMouseX;
  const dy = e.clientY - lastMouseY;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  if (Math.hypot(dx, dy) > 4) mouseMoved = true;
  if (tool === 'pan' || camScale > 1.02) {
    camX += dx;
    camY += dy;
    render();
  }
});
canvas.addEventListener('mouseup', (e) => {
  const wasDrag = mouseDown && mouseMoved && (tool === 'pan' || camScale > 1.02);
  mouseDown = false;
  if (!wasDrag && state) {
    handleMapClick(e.clientX, e.clientY);
  }
});

function handleMapClick(clientX, clientY) {
  if (!state) return;
  const { wx, wy } = screenToWorld(clientX, clientY);
  const cw = canvas.width / state.cols;
  const ch = canvas.height / state.rows;
  const gx = Math.floor(wx / cw);
  const gy = Math.floor(wy / ch);

  if (gx >= 0 && gx < state.cols && gy >= 0 && gy < state.rows) {
    socket.emit('clickCell', { gx, gy, tool, ratio });
    if (tool === 'spawn') {
      tool = 'attack';
      document.querySelectorAll('[data-tool]').forEach(b => {
        b.classList.toggle('active', b.dataset.tool === 'attack');
      });
    }
  }
}

socket.on('init', ({ id, state: s }) => {
  myId = id;
  state = s;
  ensureOverlayBuffer(s.cols, s.rows);
  redrawAllOverlay();
  updateHud();
  render();
  if (panel) renderPanel();
});

socket.on('delta', (patch) => {
  if (!state) return;
  ensureOverlayBuffer(state.cols, state.rows);
  applyChangesToOverlay(patch.changes);
  state.players = patch.players;
  state.buildings = patch.buildings;
  state.landFronts = patch.landFronts;
  state.boats = patch.boats;
  state.trades = patch.trades;
  state.logs = patch.logs;
  updateHud();
  render();
  if (panel) renderPanel();
});

socket.on('toast', (msg) => {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__tt);
  window.__tt = setTimeout(() => { el.style.display = 'none'; }, 3200);
});

function updateHud() {
  if (!state) return;
  const me = state.players[myId];
  if (me) {
    document.getElementById('troops').textContent = Math.floor(me.troops).toLocaleString();
    document.getElementById('money').textContent = Math.floor(me.money).toLocaleString();
    document.getElementById('goods').textContent = Math.floor(me.goods);
    document.getElementById('weapon').textContent = me.weaponLv;
    const hasP = (state.buildings || []).some(b => b.ownerId === myId && b.type === 'port');
    document.getElementById('portInfo').textContent = hasP ? '⚓ Порт: Есть' : '⚓ Порт: Нет';
  }
  if (state.logs && state.logs[0]) {
    document.getElementById('log').textContent = state.logs[0];
  }
}

function render() {
  if (!state) return;
  const { cols, rows } = state;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;

  ctx.fillStyle = '#155691';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(camX, camY);
  ctx.scale(camScale, camScale);

  if (mapArtCanvas) {
    ctx.drawImage(mapArtCanvas, 0, 0, canvas.width, canvas.height);
  }

  if (overlayCanvas) {
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.56;
    ctx.drawImage(overlayCanvas, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
  }

  // Линии инфраструктуры
  const bMap = {};
  for (const b of state.buildings || []) bMap[b.id] = b;

  ctx.save();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.6 / camScale;
  ctx.setLineDash([4, 3]);
  for (const b of state.buildings || []) {
    if (b.linkTo && bMap[b.linkTo]) {
      const o = bMap[b.linkTo];
      ctx.beginPath();
      ctx.moveTo((b.gx + 0.5) * cw, (b.gy + 0.5) * ch);
      ctx.lineTo((o.gx + 0.5) * cw, (o.gy + 0.5) * ch);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Строения: Город, Завод, Порт
  ctx.font = `${Math.max(11, 14 / Math.sqrt(camScale))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of state.buildings || []) {
    const icon = b.type === 'city' ? '🏙️' : (b.type === 'factory' ? '🏭' : '⚓');
    ctx.fillText(icon, (b.gx + 0.5) * cw, (b.gy + 0.5) * ch);
  }

  // Лодки от порта через море
  for (const boat of state.boats || []) {
    ctx.fillText('⛵', (boat.curGx + 0.5) * cw, (boat.curGy + 0.5) * ch);
  }

  ctx.restore();
}

function renderPanel() {
  if (!state || !panel) return;
  const me = state.players[myId];
  if (!me) return;

  if (panel === 'trade') {
    const others = Object.values(state.players).filter(p => p.id !== myId);
    const hasP = (state.buildings || []).some(b => b.ownerId === myId && b.type === 'port');
    let h = `<div style="margin-bottom:6px;color:${hasP ? '#38bdf8' : '#f87171'};">
      ${hasP ? '⚓ Порт построен: доступна торговля с игроками' : '⚠️ Построй порт (⚓) на берегу для торговли'}
    </div>`;
    if (others.length > 0) {
      h += `
        <div class="line">
          <select id="tWho">${others.map(o => `<option value="${o.id}">${o.name}</option>`).join('')}</select>
          <input id="tGoods" type="number" value="10" min="5" style="width:52px;">
          <input id="tPrice" type="number" value="350" min="50" style="width:62px;">
          <button onclick="sendTrade()">Продать</button>
        </div>
      `;
    }
    (state.trades || []).filter(t => t.toId === myId).forEach(t => {
      const sn = state.players[t.sellerId]?.name || 'Игрок';
      h += `<div class="line"><div><b>${sn}</b>: ${t.goods} тв. за <b>$${t.price}</b></div><button onclick="buyTrade('${t.id}')">Купить</button></div>`;
    });
    panelEl.innerHTML = h;
  } else if (panel === 'ally') {
    const others = Object.values(state.players).filter(p => p.id !== myId);
    panelEl.innerHTML = others.length
      ? others.map(o => {
          const isA = me.allianceId && me.allianceId === o.allianceId;
          return `<div class="line"><div><b>${o.name}</b> ${isA ? '<span style="color:#4ade80;">(Союзник)</span>' : ''}</div><button onclick="makeAlly('${o.id}')">${isA ? 'Союзник' : 'Альянс'}</button></div>`;
        }).join('')
      : '<div>Других игроков пока нет в сети.</div>';
  }
}

window.sendTrade = () => socket.emit('makeTrade', {
  toId: document.getElementById('tWho').value,
  goods: Number(document.getElementById('tGoods').value),
  price: Number(document.getElementById('tPrice').value)
});
window.buyTrade = (id) => socket.emit('acceptTrade', id);
window.makeAlly = (toId) => socket.emit('allyWith', toId);
