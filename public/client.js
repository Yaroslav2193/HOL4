const socket = io();

let gameData = null;
let worldStats = null;
let myCountry = 'RUS';
let selectedTerritoryId = null;
let activePane = null;
let geoJson = null;
let countryLayer = null;

const map = L.map('map', {
  center: [38, 18],
  zoom: 3,
  minZoom: 2,
  maxZoom: 6,
  zoomControl: false
});

L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png', {
  subdomains: 'abcd',
  maxZoom: 19
}).addTo(map);

const markersLayer = L.layerGroup().addTo(map);

fetch('https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json')
  .then(r => r.json())
  .then(d => {
    geoJson = d;
    render();
  })
  .catch(() => {});

const countrySelect = document.getElementById('countrySelect');
const drawer = document.getElementById('drawer');
const infoLine = document.getElementById('infoLine');

countrySelect.addEventListener('change', (e) => {
  myCountry = e.target.value;
  selectedTerritoryId = null;
  socket.emit('chooseCountry', myCountry);
  render();
});

document.getElementById('pauseBtn').addEventListener('click', () => socket.emit('togglePause'));

document.getElementById('speedBtn').addEventListener('click', () => {
  if (!gameData) return;
  const next = gameData.speed >= 3 ? 1 : gameData.speed + 1;
  socket.emit('setSpeed', next);
});

document.getElementById('deployBtn').addEventListener('click', () => {
  if (!selectedTerritoryId) return showNotice('Сначала выберите свою территорию');
  socket.emit('deploy', { territoryId: selectedTerritoryId, amount: 10000 });
});

document.getElementById('buildCityBtn').addEventListener('click', () => {
  if (!selectedTerritoryId) return showNotice('Выберите свою территорию');
  socket.emit('build', { territoryId: selectedTerritoryId, buildingType: 'city' });
});

document.getElementById('buildPortBtn').addEventListener('click', () => {
  if (!selectedTerritoryId) return showNotice('Выберите свою территорию');
  socket.emit('build', { territoryId: selectedTerritoryId, buildingType: 'port' });
});

document.getElementById('buildFacBtn').addEventListener('click', () => {
  if (!selectedTerritoryId) return showNotice('Выберите свою территорию');
  socket.emit('build', { territoryId: selectedTerritoryId, buildingType: 'factory' });
});

document.querySelectorAll('.paneBtn').forEach(btn => {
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

document.getElementById('restartBtn').addEventListener('click', () => {
  selectedTerritoryId = null;
  socket.emit('restartMatch');
});

document.getElementById('playAgainBtn').addEventListener('click', () => {
  selectedTerritoryId = null;
  socket.emit('restartMatch');
});

socket.on('assignedCountry', (code) => {
  myCountry = code;
  countrySelect.value = code;
  render();
});

socket.on('notice', (msg) => showNotice(msg));

socket.on('worldState', ({ state, worldStats: stats }) => {
  gameData = state;
  worldStats = stats;
  render();
});

function showNotice(msg) {
  const el = document.getElementById('notice');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__nTimer);
  window.__nTimer = setTimeout(() => { el.style.display = 'none'; }, 3000);
}

function getCountryColor(code) {
  const c = gameData.countries[code];
  if (!c) return '#334155';
  if (c.allianceId && gameData.alliances[c.allianceId]) {
    return gameData.alliances[c.allianceId].color;
  }
  return c.color;
}

function render() {
  if (!gameData || !worldStats) return;

  const c = gameData.countries[myCountry];
  const myPct = worldStats.pctByCountry[myCountry] || 0;
  document.getElementById('worldPct').textContent = myPct + '%';
  document.getElementById('moneyVal').textContent = '$' + Math.floor(c.money / 1000) + 'k';
  document.getElementById('mpVal').textContent = Math.floor(c.manpower / 1000) + 'k';
  document.getElementById('pauseBtn').textContent = gameData.paused ? '▶' : '⏸';
  document.getElementById('speedBtn').textContent = gameData.speed + 'x';

  // Примерный доход в секунду
  let inc = 1200;
  for (const t of Object.values(gameData.territories)) {
    if (t.owner === myCountry) inc += 1800 + t.cityLv * 1400 + t.portLv * 1900 + t.factoryLv * 1200;
  }
  document.getElementById('incMoney').textContent = '+$' + Math.round(inc / 1000) + 'k';

  const al = c.allianceId ? gameData.alliances[c.allianceId] : null;
  document.getElementById('allianceVal').textContent = al ? al.name : 'Без союза';

  // Модалка победы на 80%
  const winModal = document.getElementById('winModal');
  if (gameData.winner) {
    winModal.classList.add('show');
    document.getElementById('winText').textContent =
      `Страна «${gameData.winner.name}» захватила ${gameData.winner.pct}% территорий!`;
  } else {
    winModal.classList.remove('show');
  }

  // Полигоны стран
  if (geoJson) {
    if (countryLayer) map.removeLayer(countryLayer);
    const isoToCode = {};
    for (const cnt of Object.values(gameData.countries)) {
      isoToCode[cnt.iso] = cnt.code;
    }
    countryLayer = L.geoJSON(geoJson, {
      filter: f => Boolean(isoToCode[f.id]),
      style: f => {
        const code = isoToCode[f.id];
        return {
          fillColor: getCountryColor(code),
          color: '#0f172a',
          weight: 1.5,
          opacity: 0.9,
          fillOpacity: 0.45
        };
      }
    }).addTo(map);
    countryLayer.bringToBack();
  }

  // Узлы территорий и связи
  markersLayer.clearLayers();
  const territories = Object.values(gameData.territories);

  territories.forEach(t => {
    t.neighbors.forEach(nId => {
      const nb = gameData.territories[nId];
      if (!nb || t.id > nId) return;
      const hostile = t.owner !== nb.owner;
      L.polyline([[t.lat, t.lng], [nb.lat, nb.lng]], {
        color: hostile ? '#f87171' : '#94a3b8',
        weight: hostile ? 2.5 : 1.4,
        opacity: hostile ? 0.7 : 0.35,
        dashArray: hostile ? null : '4, 4'
      }).addTo(markersLayer);
    });
  });

  territories.forEach(t => {
    const isSel = selectedTerritoryId === t.id;
    const bg = getCountryColor(t.owner);
    const kTroops = Math.round(t.troops / 1000) + 'k';
    const badges = `${t.isPort ? '⚓' + t.portLv : ''}🏙️${t.cityLv}🏭${t.factoryLv}`;

    const html = `
      <div class="nodePin ${isSel ? 'selected' : ''}" style="background:${bg};">
        <div>${t.name.split(' ')[0]} · ${kTroops}</div>
        <div style="font-size:9px;opacity:0.9;">${badges}</div>
      </div>
    `;

    const m = L.marker([t.lat, t.lng], {
      icon: L.divIcon({ html, className: '', iconSize: [86, 28] })
    }).addTo(markersLayer);

    m.on('click', () => handleTerritoryClick(t));
  });

  if (activePane) renderDrawer();
}

function handleTerritoryClick(t) {
  if (selectedTerritoryId && selectedTerritoryId !== t.id) {
    const prev = gameData.territories[selectedTerritoryId];
    if (prev && prev.owner === myCountry && prev.neighbors.includes(t.id)) {
      socket.emit('attack', { fromId: prev.id, toId: t.id });
      selectedTerritoryId = t.owner === myCountry ? t.id : null;
      render();
      return;
    }
  }

  selectedTerritoryId = t.id;
  const ownerName = gameData.countries[t.owner]?.name || t.owner;
  infoLine.textContent = `${t.name} (${ownerName}) | Войск: ${t.troops.toLocaleString()} | 🏙️${t.cityLv} ⚓${t.portLv} 🏭${t.factoryLv}`;
  render();
}

function renderDrawer() {
  if (!gameData || !activePane) return;

  if (activePane === 'alliances') {
    const c = gameData.countries[myCountry];
    const currentAl = c.allianceId ? gameData.alliances[c.allianceId] : null;
    const list = Object.values(gameData.alliances);

    let html = `
      <div style="margin-bottom:8px;">
        <input id="allianceInput" placeholder="Название нового союза" style="width:65%;" />
        <button id="createAlBtn" class="btnGreen">Создать</button>
        ${currentAl ? `<button id="leaveAlBtn" class="btnRed">Выйти</button>` : ''}
      </div>
    `;

    if (list.length === 0) {
      html += `<div style="color:#94a3b8;">Активных альянсов пока нет. Создай союз с другом!</div>`;
    } else {
      list.forEach(al => {
        const memberNames = al.members.map(code => gameData.countries[code]?.name || code).join(', ');
        const isMember = al.members.includes(myCountry);
        html += `
          <div class="rowItem">
            <div><b>${al.name}</b><br><span style="color:#94a3b8;">Участники: ${memberNames}</span></div>
            ${isMember
              ? `<span style="color:#4ade80;font-weight:700;">В союзе</span>`
              : `<button class="btnBlue" onclick="joinAlliance('${al.id}')">Вступить</button>`}
          </div>
        `;
      });
    }

    drawer.innerHTML = html;

    document.getElementById('createAlBtn').addEventListener('click', () => {
      const val = document.getElementById('allianceInput').value;
      socket.emit('allianceAction', { mode: 'createOrJoin', payload: val });
    });

    const leaveBtn = document.getElementById('leaveAlBtn');
    if (leaveBtn) {
      leaveBtn.addEventListener('click', () => {
        socket.emit('allianceAction', { mode: 'leave' });
      });
    }
  } else if (activePane === 'events') {
    drawer.innerHTML = gameData.events
      .map(ev => `<div class="rowItem"><div>${ev}</div></div>`)
      .join('');
  }
}

window.joinAlliance = (id) => {
  socket.emit('allianceAction', { mode: 'createOrJoin', payload: id });
};
