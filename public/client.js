const socket = io();

let myId = null;
let state = null;
let geoData = null;
let countriesLayer = null;
let attacksLayer = null;
let attackRatio = 0.4;

const map = L.map('map', {
  center: [30, 15],
  zoom: 2,
  minZoom: 2,
  maxZoom: 6,
  zoomControl: false
});

L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png', {
  subdomains: 'abcd',
  maxZoom: 19
}).addTo(map);

attacksLayer = L.layerGroup().addTo(map);

fetch('https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json')
  .then(r => r.json())
  .then(data => {
    geoData = data;
    renderAll();
  })
  .catch(() => {});

const ratioSlider = document.getElementById('ratioSlider');
const ratioLabel = document.getElementById('ratioLabel');
const spawnBanner = document.getElementById('spawnBanner');

ratioSlider.addEventListener('input', (e) => {
  attackRatio = Number(e.target.value) / 100;
  ratioLabel.textContent = e.target.value + '%';
});

document.getElementById('newRoundBtn').addEventListener('click', () => {
  socket.emit('newRound');
});

socket.on('playerInit', ({ playerId, state: initState }) => {
  myId = playerId;
  state = initState;
  renderAll();
});

socket.on('stateUpdate', (newState) => {
  state = newState;
  renderAll();
});

socket.on('toast', (msg) => {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__tTimer);
  window.__tTimer = setTimeout(() => { el.style.display = 'none'; }, 3200);
});

function getCountryCenter(iso) {
  if (!geoData) return null;
  const feat = geoData.features.find(f => f.id === iso);
  if (!feat) return null;
  return L.geoJSON(feat).getBounds().getCenter();
}

function renderAll() {
  if (!state) return;

  const me = state.factions[myId];
  if (me) {
    document.getElementById('myColorDot').style.background = me.color;
    document.getElementById('troopsVal').textContent = me.troops.toLocaleString();
  }

  const allTerrs = Object.values(state.territories);
  const myTerrs = allTerrs.filter(t => t.ownerId === myId);
  const pct = Math.round((myTerrs.length / Math.max(1, allTerrs.length)) * 100);
  document.getElementById('landPct').textContent = pct + '%';

  const hasSea = myTerrs.some(t => t.coastal);
  const seaBadge = document.getElementById('seaBadge');
  seaBadge.textContent = hasSea ? '⚓ Море: Есть' : '⚓ Море: Нет';
  seaBadge.style.borderColor = hasSea ? '#38bdf8' : '#475569';
  seaBadge.style.color = hasSea ? '#38bdf8' : '#94a3b8';

  if (state.phase === 'SPAWN') {
    spawnBanner.style.display = 'block';
    const picked = myTerrs[0];
    spawnBanner.textContent = picked
      ? `⏳ Старт через ${Math.ceil(state.spawnTimer)}с · Выбрана: ${picked.name}`
      : `⏳ Нажми на любую страну на карте, чтобы появиться (${Math.ceil(state.spawnTimer)}с)`;
  } else if (state.phase === 'ENDED' && state.winner) {
    spawnBanner.style.display = 'block';
    spawnBanner.textContent = `🏆 Победитель: ${state.winner.name} (${state.winner.pct}% мира)!`;
  } else {
    spawnBanner.style.display = 'none';
  }

  if (state.logs && state.logs[0]) {
    document.getElementById('logLine').textContent = state.logs[0];
  }

  // Контуры стран
  if (geoData) {
    if (countriesLayer) map.removeLayer(countriesLayer);

    countriesLayer = L.geoJSON(geoData, {
      filter: (feature) => Boolean(state.territories[feature.id]),
      style: (feature) => {
        const terr = state.territories[feature.id];
        const owner = terr.ownerId ? state.factions[terr.ownerId] : null;
        return {
          fillColor: owner ? owner.color : '#1e293b',
          fillOpacity: owner ? 0.62 : 0.35,
          color: '#64748b',
          weight: 1.5,
          opacity: 0.9
        };
      },
      onEachFeature: (feature, layer) => {
        const iso = feature.id;
        layer.on('click', () => {
          if (state.phase === 'SPAWN') {
            socket.emit('chooseSpawn', iso);
          } else if (state.phase === 'PLAYING') {
            socket.emit('attackCountry', { targetIso: iso, ratio: attackRatio });
          }
        });
      }
    }).addTo(map);
  }

  // Визуализация наступления: линия продвижения + шкала захвата и силы бойцов на цели
  attacksLayer.clearLayers();
  if (geoData && Array.isArray(state.activeAttacks)) {
    state.activeAttacks.forEach(atk => {
      const attacker = state.factions[atk.attackerId];
      const target = state.territories[atk.toIso];
      if (!attacker || !target) return;

      const toPt = getCountryCenter(atk.toIso);
      if (!toPt) return;

      const fromPt = atk.fromIso ? getCountryCenter(atk.fromIso) : null;
      const pctInt = Math.round(atk.capturePct || 0);

      if (fromPt) {
        // Фактическая точка продвижения наступления по траектории от базы к цели
        const t = Math.min(1, Math.max(0.05, atk.capturePct / 100));
        const frontLat = fromPt.lat + (toPt.lat - fromPt.lat) * t;
        const frontLng = fromPt.lng + (toPt.lng - fromPt.lng) * t;

        L.polyline([fromPt, [frontLat, frontLng]], {
          color: attacker.color,
          weight: 4,
          opacity: 0.95,
          dashArray: atk.isNaval ? '6, 6' : null
        }).addTo(attacksLayer);
      }

      // Кольцо-индикатор захвата на целевой стране (растёт по мере захвата)
      const radiusPx = 12 + (pctInt / 100) * 22;
      L.circleMarker(toPt, {
        radius: radiusPx,
        color: attacker.color,
        fillColor: attacker.color,
        fillOpacity: 0.28 + (pctInt / 100) * 0.45,
        weight: 2.5,
        interactive: false
      }).addTo(attacksLayer);

      // Карточка боя: ваши бойцы против обороны и % захвата
      const badgeHtml = `
        <div style="
          background: rgba(9, 13, 22, 0.92);
          border: 2px solid ${attacker.color};
          color: #fff;
          border-radius: 6px;
          padding: 2px 6px;
          font-size: 10px;
          font-weight: 800;
          white-space: nowrap;
          text-align: center;
          box-shadow: 0 2px 8px rgba(0,0,0,0.8);
          pointer-events: none;
        ">
          <div>${atk.isNaval ? '🚢' : '⚔️'} ${atk.attackingTroops} vs 🛡️ ${target.garrison}</div>
          <div style="width:100%;height:4px;background:#334155;border-radius:2px;margin-top:2px;overflow:hidden;">
            <div style="width:${pctInt}%;height:100%;background:${attacker.color};"></div>
          </div>
          <div style="font-size:9px;color:#fde047;">${pctInt}%</div>
        </div>
      `;

      L.marker(toPt, {
        icon: L.divIcon({ html: badgeHtml, className: '', iconSize: [110, 36] }),
        interactive: false
      }).addTo(attacksLayer);
    });
  }
}
