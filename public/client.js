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

// Чистый тёмный фон океанов без лишних надписей и городов
L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png', {
  subdomains: 'abcd',
  maxZoom: 19
}).addTo(map);

attacksLayer = L.layerGroup().addTo(map);

// Загружаем контуры стран мира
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
  const bounds = L.geoJSON(feat).getBounds();
  return bounds.getCenter();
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

  // Верхний баннер фазы спавна или победы
  if (state.phase === 'SPAWN') {
    spawnBanner.style.display = 'block';
    const picked = myTerrs[0];
    spawnBanner.textContent = picked
      ? `⏳ Старт через ${Math.ceil(state.spawnTimer)}с · Выбрана: ${picked.name} (можно сменить кликом)`
      : `⏳ Нажми на любую страну на карте, чтобы появиться (${Math.ceil(state.spawnTimer)}с)`;
  } else if (state.phase === 'ENDED' && state.winner) {
    spawnBanner.style.display = 'block';
    spawnBanner.textContent = `🏆 Победитель: ${state.winner.name} (${state.winner.pct}% мира)! Нажми «Новый раунд»`;
  } else {
    spawnBanner.style.display = 'none';
  }

  if (state.logs && state.logs[0]) {
    document.getElementById('logLine').textContent = state.logs[0];
  }

  // Отрисовка контуров стран (без городов и лишних меток)
  if (geoData) {
    if (countriesLayer) map.removeLayer(countriesLayer);

    countriesLayer = L.geoJSON(geoData, {
      filter: (feature) => Boolean(state.territories[feature.id]),
      style: (feature) => {
        const terr = state.territories[feature.id];
        const owner = terr.ownerId ? state.factions[terr.ownerId] : null;
        return {
          // Нейтральные страны — единый тёмно-серый тон, занятые — цвет игрока или бота
          fillColor: owner ? owner.color : '#1e293b',
          fillOpacity: owner ? 0.65 : 0.35,
          // Единый строгий контур границ стран (не разноцветный)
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

  // Линии активных наступлений (сухопутные — сплошные, морские высадки — пунктир)
  attacksLayer.clearLayers();
  if (geoData && Array.isArray(state.activeAttacks)) {
    state.activeAttacks.forEach(atk => {
      if (!atk.fromIso || !atk.toIso) return;
      const fromPt = getCountryCenter(atk.fromIso);
      const toPt = getCountryCenter(atk.toIso);
      const attacker = state.factions[atk.attackerId];
      if (!fromPt || !toPt || !attacker) return;

      L.polyline([fromPt, toPt], {
        color: attacker.color,
        weight: 3,
        opacity: 0.9,
        dashArray: atk.isNaval ? '6, 6' : null
      }).addTo(attacksLayer);
    });
  }
}
