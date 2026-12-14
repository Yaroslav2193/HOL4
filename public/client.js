const socket = io();

let myId = null;
let state = null;
let tool = 'attack';
let ratio = 0.45;
let panel = null;
let maskSent = false;

let camScale = 1.0;
let camX = 0;
let camY = 0;
let dragging = false;
let dragStartX = 0;
let dragStartY = 0;
let dragMoved = false;

const canvas = document.getElementById('mapCanvas');
const ctx = canvas.getContext('2d');
const panelEl = document.getElementById('panel');

let satCanvas = null;
let overlayCanvas = null;
let overlayCtx = null;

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

function buildSatelliteTextureAndMask(cols, rows, callback) {
  fetch('https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json')
    .then(r => r.json())
    .then(geo => {
      const maskOff = document.createElement('canvas');
      maskOff.width = cols;
      maskOff.height = rows;
      const mctx = maskOff.getContext('2d');
      mctx.fillStyle = '#000';
      mctx.fillRect(0, 0, cols, rows);
      mctx.fillStyle = '#fff';

      const traceRing = (ctxTarget, ring, w, h) => {
        if (!Array.isArray(ring) || ring.length === 0) return;
        ctxTarget.beginPath();
        ring.forEach(([lon, lat], idx) => {
          const x = ((lon + 180) / 360) * w;
          const y = ((90 - lat) / 180) * h;
          if (idx === 0) ctxTarget.moveTo(x, y);
          else ctxTarget.lineTo(x, y);
        });
        ctxTarget.closePath();
        ctxTarget.fill();
      };

      for (const feat of geo.features || []) {
        const g = feat.geometry;
        if (!g) continue;
        if (g.type === 'Polygon') {
          (g.coordinates || []).forEach(ring => traceRing(mctx, ring, cols, rows));
        } else if (g.type === 'MultiPolygon') {
          (g.coordinates || []).forEach(poly => (poly || []).forEach(ring => traceRing(mctx, ring, cols, rows)));
        }
      }

      const mData = mctx.getImageData(0, 0, cols, rows).data;
      const maskArr = new Array(cols * rows).fill(0);
      for (let i = 0; i < cols * rows; i++) {
        maskArr[i] = mData[i * 4] > 128 ? 1 : 0;
      }

      const tw = 1920;
      const th = 960;
      satCanvas = document.createElement('canvas');
      satCanvas.width = tw;
      satCanvas.height = th;
      const sctx = satCanvas.getContext('2d');

      const seaGrad = sctx.createLinearGradient(0, 0, 0, th);
      seaGrad.addColorStop(0, '#0c4a6e');
      seaGrad.addColorStop(0.5, '#0369a1');
      seaGrad.addColorStop(1, '#082f49');
      sctx.fillStyle = seaGrad;
      sctx.fillRect(0, 0, tw, th);

      sctx.fillStyle = '#2d6a4f';
      for (const feat of geo.features || []) {
        const g = feat.geometry;
        if (!g) continue;
        if (g.type === 'Polygon') {
          (g.coordinates || []).forEach(ring => traceRing(sctx, ring, tw, th));
        } else if (g.type === 'MultiPolygon') {
          (g.coordinates || []).forEach(poly => (poly || []).forEach(ring => traceRing(sctx, ring, tw, th)));
        }
      }

      const imgData = sctx.getImageData(0, 0, tw, th);
      const px = imgData.data;
      for (let y = 0; y < th; y++) {
        const lat = 90 - (y / th) * 180;
        for (let x = 0; x < tw; x++) {
          const idx4 = (y * tw + x) * 4;
          if (px[idx4 + 1] > px[idx4 + 2] + 15) {
            const noise = Math.sin(x * 0.08) * Math.cos(y * 0.08) + Math.sin(x * 0.23 + y * 0.17) * 0.5;
            const isArid = Math.abs(lat) > 15 && Math.abs(lat) < 33 && noise > 0.25;
            if (isArid) {
              px[idx4] = Math.min(255, 168 + noise * 25);
              px[idx4 + 1] = Math.min(255, 146 + noise * 20);
              px[idx4 + 2] = Math.min(255, 92 + noise * 15);
            } else {
              px[idx4] = Math.max(20, Math.min(120, 42 + noise * 16));
              px[idx4 + 1] = Math.max(60, Math.min(185, 118 + noise * 28));
              px[idx4 + 2] = Math.max(30, Math.min(120, 68 + noise * 16));
            }
          }
        }
      }
      sctx.putImageData(imgData, 0, 0);

      callback(maskArr);
    })
    .catch(() => {});
}

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = Math.max(320, Math.floor(rect.width));
  canvas.height = Math.max(200, Math.floor(rect.height));
  render();
}
window.addEventListener('resize', resize);
resize();

document.getElementById('zIn').addEventListener('click', () => {
  camScale = Math.min(6, camScale * 1.35);
  render();
});
document.getElementById('zOut').addEventListener('click', () => {
  camScale = Math.max(1, camScale / 1.35);
  if (camScale === 1) { camX = 0; camY = 0; }
  render();
});
document.getElementById('zReset').addEventListener('click', () => {
  camScale = 1; camX = 0; camY = 0;
  render();
});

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

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  dragMoved = false;
  dragStartX = e.clientX - camX;
  dragStartY = e.clientY - camY;
});

canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const nx = e.clientX - dragStartX;
  const ny = e.clientY - dragStartY;
  if (Math.hypot(nx - camX, ny - camY) > 6) dragMoved = true;
  if (tool === 'pan' || camScale > 1.05) {
    camX = nx;
    camY = ny;
    render();
  }
});

canvas.addEventListener('pointerup', (e) => {
  const wasPan = dragging && dragMoved && (tool === 'pan' || camScale > 1.05);
  dragging = false;
  if (wasPan || !state) return;

  const { wx, wy } = screenToWorld(e.clientX, e.clientY);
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
});

socket.on('init', ({ id, state: s }) => {
  myId = id;
  state = s;
  ensureOverlayBuffer(s.cols, s.rows);
  redrawAllOverlay();
  if (!maskSent) {
    buildSatelliteTextureAndMask(s.cols, s.rows, (maskArr) => {
      maskSent = true;
      socket.emit('syncLandMask', maskArr);
      render();
    });
  }
  updateHud();
  render();
  if (panel) renderPanel();
});

socket.on('fullSync', (s) => {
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

  ctx.fillStyle = '#082f49';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(camX, camY);
  ctx.scale(camScale, camScale);

  if (satCanvas) {
    ctx.drawImage(satCanvas, 0, 0, canvas.width, canvas.height);
  }

  if (overlayCanvas) {
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.62;
    ctx.drawImage(overlayCanvas, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
  }

  const bMap = {};
  for (const b of state.buildings || []) bMap[b.id] = b;

  ctx.save();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.5 / camScale;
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

  ctx.font = `${Math.max(10, 13 / Math.sqrt(camScale))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of state.buildings || []) {
    const icon = b.type === 'city' ? '🏙️' : (b.type === 'factory' ? '🏭' : '⚓');
    ctx.fillText(icon, (b.gx + 0.5) * cw, (b.gy + 0.5) * ch);
  }

  for (const boat of state.boats || []) {
    const x = (boat.curGx + 0.5) * cw;
    const y = (boat.curGy + 0.5) * ch;
    ctx.fillText('⛵', x, y);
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
