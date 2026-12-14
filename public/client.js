const socket = io();

let myId = null;
let serverState = null;
let geoData = null;
let countriesLayer = null;
let battleOverlaysLayer = null;
let spawnMode = false;
let activePane = null;
let sendRatio = 0.45;

// Локально сглаженные значения для плавной анимации (60 FPS)
const smoothProgress = {}; // battleId -> visual captureProgress (0..100)

const map = L.map('map', {
  center: [48, 15],
  zoom: 4,
  minZoom: 2,
  maxZoom: 7,
  zoomControl: false
});

// Чистый мультяшный океан без мелких надписей городов
L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager_nolabels/{z}/{x}/{y}{r}.png', {
  subdomains: 'abcd',
  maxZoom: 19
}).addTo(map);

battleOverlaysLayer = L.layerGroup().addTo(map);

fetch('https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json')
  .then(r => r.json())
  .then(d => {
    geoData = d;
    rebuildCountriesLayer();
  })
  .catch(() => {});

const spawnBtn = document.getElementById('spawnBtn');
const drawer = document.getElementById('drawer');

spawnBtn.addEventListener('click', () => {
  spawnMode = !spawnMode;
  spawnBtn.classList.toggle('active', spawnMode);
});

document.getElementById('ratioSlider').addEventListener('input', (e) => {
  sendRatio = Number(e.target.value) / 100;
  document.getElementById('ratioVal').textContent = e.target.value + '%';
});

document.querySelectorAll('[data-pane]').forEach(btn => {
  btn.addEventListener('click', () => {
    const p = btn.dataset.pane;
    if (activePane === p) {
      activePane = null;
      drawer.classList.remove('open');
    } else {
      document.querySelectorAll('[data-pane]').forEach(b => b.style.borderColor = '#90e0ef');
      btn.style.borderColor = '#ffbe0b';
      activePane = p;
      drawer.classList.add('open');
      renderDrawer();
    }
  });
});

socket.on('init', ({ playerId, state }) => {
  myId = playerId;
  serverState = state;
  updateHud();
  rebuildCountriesLayer();
  if (activePane) renderDrawer();
});

socket.on('stateUpdate', (state) => {
  serverState = state;
  updateHud();
  rebuildCountriesLayer();
  if (activePane) renderDrawer();
});

socket.on('toast', (msg) => {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__toastT);
  window.__toastT = setTimeout(() => { el.style.display = 'none'; }, 3200);
});

function updateHud() {
  if (!serverState) return;
  const me = serverState.players[myId];
  if (me) {
    document.getElementById('dot').style.background = me.color;
    document.getElementById('troops').textContent = Math.floor(me.troops).toLocaleString();
    document.getElementById('money').textContent = Math.floor(me.money).toLocaleString();
    document.getElementById('goods').textContent = Math.floor(me.goods);
    document.getElementById('weapon').textContent = me.weaponLv;

    const hasPort = (serverState.structures[myId]?.ports || 0) > 0;
    document.getElementById('portTag').textContent = hasPort ? '⚓ Порт: Есть' : '⚓ Порт: Нет';
  }
  if (serverState.logs && serverState.logs[0]) {
    document.getElementById('logLine').textContent = serverState.logs[0];
  }
}

function rebuildCountriesLayer() {
  if (!geoData || !serverState) return;
  if (countriesLayer) map.removeLayer(countriesLayer);

  countriesLayer = L.geoJSON(geoData, {
    style: (feature) => {
      const iso = feature.id;
      const ownerId = serverState.countryOwners?.[iso];
      const owner = ownerId ? serverState.players[ownerId] : null;
      return {
        // Нейтральные страны — светло-кремовые/мятные в мультяшном стиле, занятые — цвет игрока/бота
        fillColor: owner ? owner.color : '#e9d8a6',
        fillOpacity: owner ? 0.72 : 0.45,
        color: '#14213d',
        weight: 2.2,
        opacity: 0.95
      };
    },
    onEachFeature: (feature, layer) => {
      const iso = feature.id;
      layer.on('click', () => {
        socket.emit('countryClick', {
          iso,
          spawnMode,
          sendRatio
        });
        if (spawnMode) {
          spawnMode = false;
          spawnBtn.classList.remove('active');
        }
      });
    }
  }).addTo(map);
}

// Плавная отрисовка захвата внутри территории и живых счётчиков атакующих vs защитников
function animateBattles() {
  battleOverlaysLayer.clearLayers();

  if (serverState && geoData && Array.isArray(serverState.battles)) {
    for (const b of serverState.battles) {
      const att = serverState.players[b.attackerId];
      if (!att) continue;

      const feat = geoData.features.find(f => f.id === b.targetIso);
      if (!feat) continue;

      const prevSmooth = smoothProgress[b.id] ?? b.captureProgress ?? 0;
      const targetProg = b.captureProgress ?? 0;
      const nextSmooth = prevSmooth + (targetProg - prevSmooth) * 0.18;
      smoothProgress[b.id] = nextSmooth;

      const bounds = L.geoJSON(feat).getBounds();
      const center = bounds.getCenter();

      // Зона захвата растёт прямо внутри страны по мере captureProgress
      const spanLat = Math.max(0.4, (bounds.getNorth() - bounds.getSouth()) * 0.45);
      const zoneRadiusMeters = (60000 + (nextSmooth / 100) * 320000) * Math.max(0.6, Math.min(1.5, spanLat / 5));

      L.circle(center, {
        radius: zoneRadiusMeters,
        color: '#ffffff',
        weight: 2,
        fillColor: att.color,
        fillOpacity: 0.35 + (nextSmooth / 100) * 0.4,
        interactive: false
      }).addTo(battleOverlaysLayer);

      // Счётчик боя: сколько нападает (⚔️) и сколько отражает атаку (🛡️), постепенно уменьшаются
      const cardHtml = `
        <div style="
          background: #14213d;
          border: 2.5px solid ${att.color};
          border-radius: 10px;
          padding: 3px 7px;
          color: #fff;
          font-size: 10px;
          font-weight: 800;
          white-space: nowrap;
          text-align: center;
          box-shadow: 0 3px 0 rgba(0,0,0,0.5);
          pointer-events: none;
        ">
          <div>⚔️ ${Math.floor(b.attackingTroops)} vs 🛡️ ${Math.floor(b.defendingTroops)}</div>
          <div style="width:100%;height:5px;background:#2b3a55;border-radius:3px;margin-top:2px;overflow:hidden;">
            <div style="width:${Math.round(nextSmooth)}%;height:100%;background:${att.color};transition:width 0.08s linear;"></div>
          </div>
        </div>
      `;

      L.marker(center, {
        icon: L.divIcon({ html: cardHtml, className: '', iconSize: [122, 28] }),
        interactive: false
      }).addTo(battleOverlaysLayer);
    }
  }

  requestAnimationFrame(animateBattles);
}

requestAnimationFrame(animateBattles);

function renderDrawer() {
  if (!serverState || !activePane) return;
  const me = serverState.players[myId];
  if (!me) return;
  const st = serverState.structures[myId] || { cities: 0, ports: 0, factories: 0 };

  if (activePane === 'build') {
    drawer.innerHTML = `
      <div class="itemLine">
        <div><b>🏙️ Город (сейчас ${st.cities})</b><br><span style="color:#a8dadc;">Ускоряет появление войск · Цена: $${1800 + st.cities * 1200}</span></div>
        <button onclick="sendBuild('city')">Строить</button>
      </div>
      <div class="itemLine">
        <div><b>⚓ Порт (сейчас ${st.ports})</b><br><span style="color:#a8dadc;">Открывает торговлю · Цена: $${2200 + st.ports * 1400}</span></div>
        <button onclick="sendBuild('port')">Строить</button>
      </div>
      <div class="itemLine">
        <div><b>🏭 Завод (сейчас ${st.factories})</b><br><span style="color:#a8dadc;">Производит товары · Цена: $${1600 + st.factories * 1100}</span></div>
        <button onclick="sendBuild('factory')">Строить</button>
      </div>
      <div class="itemLine">
        <div><b>🔫 Оружие (ур. ${me.weaponLv})</b><br><span style="color:#a8dadc;">Сильнее в бою · Цена: $${1500 * me.weaponLv}</span></div>
        <button onclick="sendBuild('weapon')">Улучшить</button>
      </div>
    `;
  } else if (activePane === 'trade') {
    const others = Object.values(serverState.players).filter(p => p.id !== myId);
    const okPort = st.ports > 0;
    let html = `<div style="margin-bottom:6px;color:${okPort ? '#90e0ef' : '#ff595e'};">
      ${okPort ? '⚓ Порт построен: можно торговать с игроками' : '⚠️ Построй порт (⚓), чтобы торговать!'}
    </div>`;

    if (others.length > 0) {
      html += `
        <div class="row">
          <select id="trTarget">${others.map(o => `<option value="${o.id}">${o.name}</option>`).join('')}</select>
          <input id="trQty" type="number" value="10" min="5" style="width:58px;">
          <input id="trPrice" type="number" value="450" min="100" style="width:68px;">
          <button onclick="doCreateTrade()">Сделка</button>
        </div>
      `;
    }

    (serverState.tradeOffers || [])
      .filter(o => o.targetPlayerId === myId)
      .forEach(o => {
        const sName = serverState.players[o.sellerId]?.name || 'Игрок';
        html += `
          <div class="itemLine">
            <div><b>${sName}</b>: ${o.goods} тв. за <b>$${o.price}</b></div>
            <button onclick="doAcceptTrade('${o.id}')">Купить</button>
          </div>
        `;
      });

    drawer.innerHTML = html;
  } else if (activePane === 'diplo') {
    const others = Object.values(serverState.players).filter(p => p.id !== myId);
    let html = '';

    (serverState.diplomacyRequests || [])
      .filter(r => r.toId === myId)
      .forEach(r => {
        const fName = serverState.players[r.fromId]?.name || 'Игрок';
        html += `
          <div class="itemLine">
            <div><b>${fName}</b> предлагает: ${r.kind === 'alliance' ? 'альянс' : 'перемирие'}</div>
            <div>
              <button onclick="doReplyDip('${r.id}', true)">Да</button>
              <button onclick="doReplyDip('${r.id}', false)">Нет</button>
            </div>
          </div>
        `;
      });

    others.forEach(o => {
      const ally = me.allianceId && me.allianceId === o.allianceId;
      html += `
        <div class="itemLine">
          <div><b>${o.name}</b> ${ally ? '<span style="color:#8ac926;">(Союзник)</span>' : ''}</div>
          <div>
            <button onclick="doSendDip('${o.id}', 'alliance')">Альянс</button>
            <button onclick="doSendDip('${o.id}', 'truce')">Мир</button>
          </div>
        </div>
      `;
    });

    drawer.innerHTML = html || '<div>Других игроков пока нет в сети.</div>';
  }
}

window.sendBuild = (kind) => socket.emit('buildAction', { kind });
window.doCreateTrade = () => {
  socket.emit('createTrade', {
    targetPlayerId: document.getElementById('trTarget').value,
    goodsAmount: Number(document.getElementById('trQty').value),
    price: Number(document.getElementById('trPrice').value)
  });
};
window.doAcceptTrade = (id) => socket.emit('acceptTrade', id);
window.doSendDip = (targetPlayerId, kind) => socket.emit('proposeDiplomacy', { targetPlayerId, kind });
window.doReplyDip = (reqId, accept) => socket.emit('replyDiplomacy', { reqId, accept });
