const socket = io();

let myId = null;
let state = null;
let spawnMode = false;
let activePane = null;
let sendRatio = 0.45;

const map = L.map('map', {
  center: [49, 14],
  zoom: 4,
  minZoom: 2,
  maxZoom: 7,
  zoomControl: false
});

L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png', {
  subdomains: 'abcd',
  maxZoom: 19
}).addTo(map);

const worldLayer = L.layerGroup().addTo(map);
const drawer = document.getElementById('drawer');
const spawnModeBtn = document.getElementById('spawnModeBtn');

spawnModeBtn.addEventListener('click', () => {
  spawnMode = !spawnMode;
  spawnModeBtn.classList.toggle('active', spawnMode);
});

document.getElementById('ratioSlider').addEventListener('input', (e) => {
  sendRatio = Number(e.target.value) / 100;
  document.getElementById('ratioText').textContent = e.target.value + '%';
});

document.querySelectorAll('[data-pane]').forEach(btn => {
  btn.addEventListener('click', () => {
    const p = btn.dataset.pane;
    if (activePane === p) {
      activePane = null;
      drawer.classList.remove('open');
    } else {
      activePane = p;
      drawer.classList.add('open');
      renderDrawer();
    }
  });
});

// Клик по карте: спавн на маленькой территории или отправка наступления в точку
map.on('click', (e) => {
  socket.emit('mapClick', {
    lat: e.latlng.lat,
    lng: e.latlng.lng,
    mode: spawnMode ? 'spawn' : 'attack',
    sendRatio
  });
  if (spawnMode) {
    spawnMode = false;
    spawnModeBtn.classList.remove('active');
  }
});

socket.on('init', ({ playerId, state: s }) => {
  myId = playerId;
  state = s;
  renderAll();
});

socket.on('stateUpdate', (s) => {
  state = s;
  renderAll();
});

socket.on('toast', (msg) => {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__t);
  window.__t = setTimeout(() => { el.style.display = 'none'; }, 3200);
});

function renderAll() {
  if (!state) return;
  const me = state.players[myId];
  if (me) {
    document.getElementById('dot').style.background = me.color;
    document.getElementById('troops').textContent = Math.floor(me.troops).toLocaleString();
    document.getElementById('money').textContent = Math.floor(me.money).toLocaleString();
    document.getElementById('goods').textContent = Math.floor(me.goods);
    document.getElementById('weapon').textContent = me.weaponLv;

    const portOwned = Object.values(state.sectors).some(s => s.ownerId === myId && s.port > 0);
    const portEl = document.getElementById('portStatus');
    portEl.textContent = portOwned ? '⚓ Порт: Есть' : '⚓ Порт: Нет';
    portEl.style.color = portOwned ? '#38bdf8' : '#94a3b8';
  }

  if (state.logs && state.logs[0]) {
    document.getElementById('logText').textContent = state.logs[0];
  }

  worldLayer.clearLayers();

  // Маленькие территории и строения на карте
  for (const sec of Object.values(state.sectors)) {
    const owner = sec.ownerId ? state.players[sec.ownerId] : null;
    const fillColor = owner ? owner.color : '#334155';
    const radiusMeters = (sec.radiusKm || 160) * 1000;

    const circle = L.circle([sec.lat, sec.lng], {
      radius: radiusMeters,
      color: owner ? '#ffffff' : '#64748b',
      weight: sec.ownerId === myId ? 2.5 : 1.2,
      fillColor,
      fillOpacity: owner ? 0.35 : 0.16,
      interactive: false
    }).addTo(worldLayer);

    const bIcons = `${sec.city > 0 ? '🏙️' + sec.city : ''} ${sec.port > 0 ? '⚓' + sec.port : ''} ${sec.factory > 0 ? '🏭' + sec.factory : ''}`.trim();
    const labelHtml = `
      <div style="
        background: rgba(9, 13, 22, 0.88);
        border: 1.5px solid ${fillColor};
        color: #fff; border-radius: 6px; padding: 2px 5px;
        font-size: 10px; font-weight: 800; white-space: nowrap; text-align: center;
        pointer-events: none;
      ">
        <div>${owner ? owner.name : 'Свободно'} · 🛡️${Math.floor(sec.garrison)}</div>
        ${bIcons ? `<div style="font-size:9px;">${bIcons}</div>` : ''}
      </div>
    `;

    L.marker([sec.lat, sec.lng], {
      icon: L.divIcon({ html: labelHtml, className: '', iconSize: [100, 26] }),
      interactive: false
    }).addTo(worldLayer);
  }

  // Визуализация движения войск по карте и зоны наступления/боя
  for (const cmp of state.campaigns || []) {
    const att = state.players[cmp.attackerId];
    if (!att) continue;

    // Путь от базы к текущему положению наступающих войск на карте
    L.polyline([[cmp.startLat, cmp.startLng], [cmp.curLat, cmp.curLng]], {
      color: att.color,
      weight: 4,
      opacity: 0.95,
      dashArray: cmp.isSeaCrossing ? '7, 7' : null,
      interactive: false
    }).addTo(worldLayer);

    // Пунктирный прицел до точки цели
    L.polyline([[cmp.curLat, cmp.curLng], [cmp.targetLat, cmp.targetLng]], {
      color: att.color,
      weight: 2,
      opacity: 0.4,
      dashArray: '3, 6',
      interactive: false
    }).addTo(worldLayer);

    // Зона наступления на карте
    L.circle([cmp.curLat, cmp.curLng], {
      radius: cmp.status === 'FIGHTING' ? 120000 : 85000,
      color: cmp.status === 'FIGHTING' ? '#f87171' : att.color,
      fillColor: att.color,
      fillOpacity: 0.45,
      weight: 2,
      interactive: false
    }).addTo(worldLayer);

    // Маркер наступающего отряда
    const marchHtml = `
      <div style="
        background: #090d16; border: 2px solid ${att.color}; color: #fff;
        border-radius: 6px; padding: 1px 5px; font-size: 10px; font-weight: 800;
        white-space: nowrap; pointer-events: none;
      ">
        ${cmp.status === 'FIGHTING' ? '🔥 БОЙ' : '⚔️ МАРШ'} ${Math.floor(cmp.troops)} (🔫${cmp.weaponLv})
      </div>
    `;

    L.marker([cmp.curLat, cmp.curLng], {
      icon: L.divIcon({ html: marchHtml, className: '', iconSize: [105, 20] }),
      interactive: false
    }).addTo(worldLayer);
  }

  if (activePane) renderDrawer();
}

function renderDrawer() {
  if (!state || !activePane) return;
  const me = state.players[myId];
  if (!me) return;

  if (activePane === 'build') {
    drawer.innerHTML = `
      <div class="itemLine">
        <div><b>🏙️ Построить город</b><br><span style="color:#94a3b8;">Ускоряет появление войск и доход</span></div>
        <button onclick="sendBuild('city')">Строить</button>
      </div>
      <div class="itemLine">
        <div><b>⚓ Построить порт</b><br><span style="color:#94a3b8;">Открывает торговлю с другими игроками</span></div>
        <button onclick="sendBuild('port')">Строить</button>
      </div>
      <div class="itemLine">
        <div><b>🏭 Построить завод</b><br><span style="color:#94a3b8;">Производит товары для торговли</span></div>
        <button onclick="sendBuild('factory')">Строить</button>
      </div>
      <div class="itemLine">
        <div><b>🔫 Улучшить оружие (сейчас ур. ${me.weaponLv})</b><br><span style="color:#94a3b8;">Повышает силу в затяжных сражениях</span></div>
        <button onclick="sendBuild('weapon')">Улучшить</button>
      </div>
    `;
  } else if (activePane === 'trade') {
    const others = Object.values(state.players).filter(p => p.id !== myId);
    const hasMyPort = Object.values(state.sectors).some(s => s.ownerId === myId && s.port > 0);
    let html = `<div style="margin-bottom:6px;color:${hasMyPort ? '#38bdf8' : '#f87171'};">
      ${hasMyPort ? '⚓ Порт построен: можно торговать с игроками' : '⚠️ Сначала построй порт (⚓), чтобы торговать!'}
    </div>`;

    if (others.length > 0) {
      html += `
        <div class="row">
          <select id="tradeTarget">${others.map(o => `<option value="${o.id}">${o.name}</option>`).join('')}</select>
          <input id="tradeQty" type="number" value="10" min="5" style="width:60px;">
          <input id="tradePrice" type="number" value="300" min="50" style="width:70px;">
          <button onclick="createTradeOffer()">Продать</button>
        </div>
      `;
    }

    const myOffers = (state.tradeOffers || []).filter(o => o.targetPlayerId === myId);
    myOffers.forEach(o => {
      const sellerName = state.players[o.sellerId]?.name || 'Игрок';
      html += `
        <div class="itemLine">
          <div><b>${sellerName}</b> предлагает ${o.goods} тв. за <b>$${o.price}</b></div>
          <button onclick="acceptTradeOffer('${o.id}')">Купить</button>
        </div>
      `;
    });

    drawer.innerHTML = html;
  } else if (activePane === 'diplo') {
    const others = Object.values(state.players).filter(p => p.id !== myId);
    let html = '';

    (state.diplomacyRequests || [])
      .filter(r => r.toId === myId)
      .forEach(r => {
        const fromName = state.players[r.fromId]?.name || 'Игрок';
        html += `
          <div class="itemLine">
            <div><b>${fromName}</b> зовёт: ${r.kind === 'alliance' ? 'в альянс' : 'перемирие'}</div>
            <div>
              <button onclick="replyDip('${r.id}', true)">Принять</button>
              <button onclick="replyDip('${r.id}', false)">Нет</button>
            </div>
          </div>
        `;
      });

    others.forEach(o => {
      const sameAlly = me.allianceId && me.allianceId === o.allianceId;
      html += `
        <div class="itemLine">
          <div><b>${o.name}</b> ${sameAlly ? '<span style="color:#4ade80;">(Союзник)</span>' : ''}</div>
          <div>
            <button onclick="sendDip('${o.id}', 'alliance')">В альянс</button>
            <button onclick="sendDip('${o.id}', 'truce')">Перемирие</button>
          </div>
        </div>
      `;
    });

    drawer.innerHTML = html || '<div>Других игроков пока нет в сети.</div>';
  }
}

window.sendBuild = (kind) => socket.emit('buildAction', { kind });
window.createTradeOffer = () => {
  socket.emit('createTrade', {
    targetPlayerId: document.getElementById('tradeTarget').value,
    goodsAmount: Number(document.getElementById('tradeQty').value),
    price: Number(document.getElementById('tradePrice').value)
  });
};
window.acceptTradeOffer = (offerId) => socket.emit('acceptTrade', offerId);
window.sendDip = (targetPlayerId, kind) => socket.emit('proposeDiplomacy', { targetPlayerId, kind });
window.replyDip = (reqId, accept) => socket.emit('replyDiplomacy', { reqId, accept });
