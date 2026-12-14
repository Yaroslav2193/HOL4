const socket = io();

let myId = null;
let state = null;
let tool = 'attack';
let ratio = 0.45;
let panel = null;
let maskSent = false;

const canvas = document.getElementById('mapCanvas');
const ctx = canvas.getContext('2d');
const panelEl = document.getElementById('panel');

// Строим точную маску суши/океана по реальной карте мира (GeoJSON)
function buildRealWorldMask(cols, rows, callback) {
  fetch('https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json')
    .then(r => r.json())
    .then(geo => {
      const off = document.createElement('canvas');
      off.width = cols;
      off.height = rows;
      const octx = off.getContext('2d');
      octx.fillStyle = '#000000';
      octx.fillRect(0, 0, cols, rows);

      octx.fillStyle = '#ffffff';
      const drawRing = (ring) => {
        if (!Array.isArray(ring) || ring.length === 0) return;
        octx.beginPath();
        ring.forEach(([lon, lat], idx) => {
          const x = ((lon + 180) / 360) * cols;
          const y = ((90 - lat) / 180) * rows;
          if (idx === 0) octx.moveTo(x, y);
          else octx.lineTo(x, y);
        });
        octx.closePath();
        octx.fill();
      };

      for (const feat of geo.features || []) {
        const g = feat.geometry;
        if (!g) continue;
        if (g.type === 'Polygon') {
          (g.coordinates || []).forEach(drawRing);
        } else if (g.type === 'MultiPolygon') {
          (g.coordinates || []).forEach(poly => (poly || []).forEach(drawRing));
        }
      }

      const img = octx.getImageData(0, 0, cols, rows).data;
      const arr = new Array(cols * rows).fill(0);
      for (let i = 0; i < cols * rows; i++) {
        arr[i] = img[i * 4] > 128 ? 1 : 0;
      }
      callback(arr);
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

canvas.addEventListener('pointerdown', (e) => {
  if (!state) return;
  const r = canvas.getBoundingClientRect();
  const cw = canvas.width / state.cols;
  const ch = canvas.height / state.rows;
  const gx = Math.floor((e.clientX - r.left) / cw);
  const gy = Math.floor((e.clientY - r.top) / ch);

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
  if (!maskSent) {
    buildRealWorldMask(s.cols, s.rows, (maskArr) => {
      maskSent = true;
      socket.emit('syncLandMask', maskArr);
    });
  }
  updateHud();
  render();
  if (panel) renderPanel();
});

socket.on('state', (s) => {
  state = s;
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
  const { cols, rows, land, owners } = state;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;

  // Синий океан
  ctx.fillStyle = '#125b8a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Реальная зелёная суша со спутника + захваченные пиксели
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const i = gy * cols + gx;
      const isL = land && land[i] === 1;
      const ownerId = owners[i];

      if (ownerId && state.players[ownerId]) {
        ctx.fillStyle = state.players[ownerId].color;
        ctx.fillRect(gx * cw, gy * ch, Math.ceil(cw), Math.ceil(ch));

        // Пиксельная граница вокруг занятых территорий (как на твоих скриншотах)
        const nSame = (dx, dy) => {
          const nx = gx + dx, ny = gy + dy;
          if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) return true;
          return owners[ny * cols + nx] === ownerId;
        };
        ctx.fillStyle = '#111827';
        if (!nSame(0, -1)) ctx.fillRect(gx * cw, gy * ch, Math.ceil(cw), Math.max(1.5, ch * 0.25));
        if (!nSame(0, 1))  ctx.fillRect(gx * cw, (gy + 1) * ch - Math.max(1.5, ch * 0.25), Math.ceil(cw), Math.max(1.5, ch * 0.25));
        if (!nSame(-1, 0)) ctx.fillRect(gx * cw, gy * ch, Math.max(1.5, cw * 0.25), Math.ceil(ch));
        if (!nSame(1, 0))  ctx.fillRect((gx + 1) * cw - Math.max(1.5, cw * 0.25), gy * ch, Math.max(1.5, cw * 0.25), Math.ceil(ch));
      } else if (isL) {
        const tone = (gx * 3 + gy * 5) % 3;
        ctx.fillStyle = tone === 0 ? '#3f8f4e' : (tone === 1 ? '#4ea358' : '#5bb362');
        ctx.fillRect(gx * cw, gy * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
  }

  // Связи инфраструктуры между строениями
  const bMap = {};
  for (const b of state.buildings || []) bMap[b.id] = b;

  ctx.save();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2;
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

  // Строения игрока (город, завод, порт)
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const b of state.buildings || []) {
    const icon = b.type === 'city' ? '🏙️' : (b.type === 'factory' ? '🏭' : '⚓');
    ctx.fillText(icon, (b.gx + 0.5) * cw, (b.gy + 0.5) * ch);
  }

  // Активные попиксельные атаки
  for (const a of state.attacks || []) {
    const x = (a.gx + 0.5) * cw;
    const y = (a.gy + 0.5) * ch;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(5, cw * 1.3), 0, Math.PI * 2);
    ctx.stroke();
  }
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
