const socket = io();

let myId = null;
let state = null;
let currentTool = 'attack';
let sendRatio = 0.45;
let activePanel = null;

const canvas = document.getElementById('worldCanvas');
const ctx = canvas.getContext('2d');
const drawer = document.getElementById('drawer');

// Предвычисляем маску суши (зелёная как со спутника) и океана (синий)
let landMask = null;

function buildLandMask(cols, rows) {
  const mask = new Uint8Array(cols * rows);
  for (let gy = 0; gy < rows; gy++) {
    const lat = 80 - (gy / rows) * 160;
    for (let gx = 0; gx < cols; gx++) {
      const lon = (gx / cols) * 360 - 180;
      let land = false;

      if (lat > 15 && lat < 70 && lon > -165 && lon < -55) {
        if (!(lat < 25 && lon > -82)) land = true;
      } else if (lat >= -55 && lat <= 12 && lon > -80 && lon < -35) {
        land = true;
      } else if (lat >= 36 && lat <= 71 && lon >= -10 && lon <= 40) {
        if (!(lat < 41 && lon < -2)) land = true;
      } else if (lat >= -35 && lat < 36 && lon >= -17 && lon <= 51) {
        if (!(lat > 20 && lon > 36)) land = true;
      } else if (lat >= 5 && lat <= 74 && lon > 40 && lon <= 175) {
        if (!(lat < 20 && lon > 105 && lon < 130)) land = true;
      } else if (lat >= -39 && lat <= -11 && lon >= 113 && lon <= 154) {
        land = true;
      }

      mask[gy * cols + gx] = land ? 1 : 0;
    }
  }
  return mask;
}

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = Math.max(300, Math.floor(rect.width));
  canvas.height = Math.max(180, Math.floor(rect.height));
  drawWorld();
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Выбор инструмента
document.querySelectorAll('[data-tool]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-tool]').forEach(b => b.classList.remove('activeTool'));
    btn.classList.add('activeTool');
    currentTool = btn.dataset.tool;
  });
});

document.getElementById('ratioSlider').addEventListener('input', (e) => {
  sendRatio = Number(e.target.value) / 100;
  document.getElementById('ratioLabel').textContent = e.target.value + '%';
});

document.getElementById('weapBtn').addEventListener('click', () => socket.emit('upgradeWeapon'));

document.getElementById('tradeToggle').addEventListener('click', () => {
  toggleDrawer('trade');
});

document.getElementById('allyToggle').addEventListener('click', () => {
  toggleDrawer('ally');
});

function toggleDrawer(name) {
  if (activePanel === name) {
    activePanel = null;
    drawer.classList.remove('open');
  } else {
    activePanel = name;
    drawer.classList.add('open');
    renderDrawer();
  }
}

// Перевод касания на экране в координаты пикселя сетки (gx, gy)
canvas.addEventListener('pointerdown', (e) => {
  if (!state) return;
  const rect = canvas.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;

  const cellW = canvas.width / state.cols;
  const cellH = canvas.height / state.rows;
  const gx = Math.floor(px / cellW);
  const gy = Math.floor(py / cellH);

  if (gx >= 0 && gx < state.cols && gy >= 0 && gy < state.rows) {
    socket.emit('cellClick', {
      gx,
      gy,
      tool: currentTool,
      sendRatio
    });
    // После спавна автоматически переключаем на инструмент атаки
    if (currentTool === 'spawn') {
      currentTool = 'attack';
      document.querySelectorAll('[data-tool]').forEach(b => {
        b.classList.toggle('activeTool', b.dataset.tool === 'attack');
      });
    }
  }
});

socket.on('init', ({ playerId, state: s }) => {
  myId = playerId;
  state = s;
  landMask = buildLandMask(state.cols, state.rows);
  updateTopHud();
  drawWorld();
  if (activePanel) renderDrawer();
});

socket.on('stateUpdate', (s) => {
  state = s;
  if (!landMask) landMask = buildLandMask(state.cols, state.rows);
  updateTopHud();
  drawWorld();
  if (activePanel) renderDrawer();
});

socket.on('toast', (msg) => {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3200);
});

function updateTopHud() {
  if (!state) return;
  const me = state.players[myId];
  if (me) {
    document.getElementById('troopsVal').textContent = Math.floor(me.troops).toLocaleString();
    document.getElementById('moneyVal').textContent = Math.floor(me.money).toLocaleString();
    document.getElementById('goodsVal').textContent = Math.floor(me.goods);
    document.getElementById('weaponVal').textContent = me.weaponLv;

    const myB = (state.buildings || []).filter(b => b.ownerId === myId);
    const links = myB.filter(b => b.linkedTo).length;
    document.getElementById('infraBadge').textContent = `🛤️ Связей: ${links}`;
  }
  if (state.logs && state.logs[0]) {
    document.getElementById('logBar').textContent = state.logs[0];
  }
}

function drawWorld() {
  if (!state || !landMask) return;
  const { cols, rows, owners } = state;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;

  // 1. Синий океан
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 2. Зелёная суша как со спутника + захваченные пиксели игроков/ботов
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const i = gy * cols + gx;
      const isLand = landMask[i] === 1;
      const ownerId = owners[i];

      if (ownerId && state.players[ownerId]) {
        ctx.fillStyle = state.players[ownerId].color;
        ctx.fillRect(gx * cw, gy * ch, Math.ceil(cw), Math.ceil(ch));
      } else if (isLand) {
        // Естественные оттенки зелёной суши
        const shade = ((gx * 7 + gy * 13) % 3);
        ctx.fillStyle = shade === 0 ? '#2f855a' : (shade === 1 ? '#38a169' : '#48bb78');
        ctx.fillRect(gx * cw, gy * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
  }

  // 3. Инфраструктура (линии связей между городами, заводами и портами)
  const buildingMap = {};
  for (const b of state.buildings || []) {
    buildingMap[b.id] = b;
  }

  ctx.save();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  for (const b of state.buildings || []) {
    if (b.linkedTo && buildingMap[b.linkedTo]) {
      const target = buildingMap[b.linkedTo];
      ctx.beginPath();
      ctx.moveTo((b.gx + 0.5) * cw, (b.gy + 0.5) * ch);
      ctx.lineTo((target.gx + 0.5) * cw, (target.gy + 0.5) * ch);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 4. Поставленные пользователем города, заводы и порты
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of state.buildings || []) {
    const icon = b.type === 'city' ? '🏙️' : (b.type === 'factory' ? '🏭' : '⚓');
    const x = (b.gx + 0.5) * cw;
    const y = (b.gy + 0.5) * ch;
    ctx.fillText(icon, x, y);
  }

  // 5. Активные попиксельные атаки на карте
  for (const atk of state.pixelAttacks || []) {
    const x = (atk.targetGx + 0.5) * cw;
    const y = (atk.targetGy + 0.5) * ch;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(6, cw * 1.4), 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x - 24, y - 18, 48, 13);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText(`⚔️${Math.floor(atk.troops)}`, x, y - 11);
  }
}

function renderDrawer() {
  if (!state || !activePanel) return;
  const me = state.players[myId];
  if (!me) return;

  if (activePanel === 'trade') {
    const others = Object.values(state.players).filter(p => p.id !== myId);
    const myPorts = (state.buildings || []).filter(b => b.ownerId === myId && b.type === 'port').length;

    let html = `<div style="margin-bottom:6px;color:${myPorts > 0 ? '#38bdf8' : '#f87171'};">
      ${myPorts > 0 ? `⚓ Портов: ${myPorts} — можно торговать с игроками` : '⚠️ Построй Порт (⚓) на берегу для торговли!'}
    </div>`;

    if (others.length > 0) {
      html += `
        <div class="rowLine">
          <select id="trWho">${others.map(o => `<option value="${o.id}">${o.name}</option>`).join('')}</select>
          <input id="trGoods" type="number" value="10" min="5" style="width:52px;">
          <input id="trPrice" type="number" value="350" min="50" style="width:62px;">
          <button onclick="postTrade()">Продать</button>
        </div>
      `;
    }

    (state.tradeOffers || [])
      .filter(o => o.targetId === myId)
      .forEach(o => {
        const sName = state.players[o.sellerId]?.name || 'Игрок';
        html += `
          <div class="rowLine">
            <div><b>${sName}</b>: ${o.goods} тв. за <b>$${o.price}</b></div>
            <button onclick="takeTrade('${o.id}')">Купить</button>
          </div>
        `;
      });

    drawer.innerHTML = html;
  } else if (activePanel === 'ally') {
    const others = Object.values(state.players).filter(p => p.id !== myId);
    if (others.length === 0) {
      drawer.innerHTML = '<div>Других игроков пока нет в сети.</div>';
      return;
    }
    drawer.innerHTML = others.map(o => {
      const same = me.allianceId && me.allianceId === o.allianceId;
      return `
        <div class="rowLine">
          <div><b>${o.name}</b> ${same ? '<span style="color:#4ade80;">(В альянсе)</span>' : ''}</div>
          <button onclick="makeAlly('${o.id}')">${same ? 'Союзник' : 'В альянс'}</button>
        </div>
      `;
    }).join('');
  }
}

window.postTrade = () => {
  socket.emit('sendTrade', {
    targetId: document.getElementById('trWho').value,
    goods: Number(document.getElementById('trGoods').value),
    price: Number(document.getElementById('trPrice').value)
  });
};
window.takeTrade = (id) => socket.emit('buyTrade', id);
window.makeAlly = (targetId) => socket.emit('joinAllianceWith', targetId);
