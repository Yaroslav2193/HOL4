const socket = io();

let state = null;
let myCountry = 'DEU';
let selectedDivIds = [];
let selectedRegId = null;
let activeTab = null;
let geoData = null;
let geoLayer = null;

const map = L.map('map', {
  center: [50.8, 16.5],
  zoom: 5,
  minZoom: 4,
  maxZoom: 8,
  zoomControl: false
});

L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png', {
  subdomains: 'abcd',
  maxZoom: 19
}).addTo(map);

const gameLayer = L.layerGroup().addTo(map);

fetch('https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json')
  .then(r => r.json())
  .then(data => {
    geoData = data;
    renderMap();
  })
  .catch(() => {});

const countrySelect = document.getElementById('countrySelect');
const pauseBtn = document.getElementById('pauseBtn');
const statusText = document.getElementById('statusText');
const stopOrdersBtn = document.getElementById('stopOrdersBtn');
const panel = document.getElementById('panel');

countrySelect.addEventListener('change', (e) => {
  myCountry = e.target.value;
  selectedDivIds = [];
  socket.emit('selectCountry', myCountry);
  renderAll();
});

pauseBtn.addEventListener('click', () => socket.emit('togglePause'));

document.querySelectorAll('.speed-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.speed-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    socket.emit('setSpeed', Number(btn.dataset.speed));
  });
});

stopOrdersBtn.addEventListener('click', () => {
  if (selectedDivIds.length > 0) {
    socket.emit('stopDivisions', selectedDivIds);
  }
});

document.querySelectorAll('.tab').forEach(tabBtn => {
  tabBtn.addEventListener('click', () => {
    const tab = tabBtn.dataset.tab;
    if (activeTab === tab) {
      activeTab = null;
      panel.classList.remove('open');
      tabBtn.classList.remove('active');
    } else {
      document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
      tabBtn.classList.add('active');
      activeTab = tab;
      panel.classList.add('open');
      renderPanel();
    }
  });
});

socket.on('initPlayer', ({ state: initState }) => {
  state = initState;
  renderAll();
});

socket.on('toast', (msg) => {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3500);
});

socket.on('stateUpdate', (newState) => {
  state = newState;
  // Фильтруем уничтоженные дивизии из выделения
  const validIds = new Set(state.divisions.map(d => d.id));
  selectedDivIds = selectedDivIds.filter(id => validIds.has(id));
  renderAll();
});

function renderAll() {
  if (!state) return;
  updateHud();
  renderMap();
  if (activeTab) renderPanel();
}

function updateHud() {
  const { year, month, day, hour } = state.date;
  const pad = n => String(n).padStart(2, '0');
  document.getElementById('dateText').textContent = `${year}.${pad(month)}.${pad(day)} ${pad(hour)}:00`;

  const onlineCount = Object.keys(state.players || {}).length || 1;
  document.getElementById('onlineBadge').textContent = `${onlineCount} онлайн`;

  if (state.paused) {
    pauseBtn.textContent = '▶ Пуск';
    pauseBtn.className = 'btn btn-warn';
  } else {
    pauseBtn.textContent = '⏸ Пауза';
    pauseBtn.className = 'btn btn-danger';
  }

  const c = state.countries[myCountry];
  if (c) {
    document.getElementById('res-pp').textContent = c.pp;
    document.getElementById('res-stab').textContent = c.stability + '%';
    document.getElementById('res-ws').textContent = c.warSupport + '%';
    document.getElementById('res-mp').textContent = Math.floor(c.manpower / 1000) + 'k';
    document.getElementById('res-eq-inf').textContent = c.equipment.infantry;
    document.getElementById('res-eq-arm').textContent = c.equipment.armor;
  }

  stopOrdersBtn.style.display = selectedDivIds.length > 0 ? 'inline-block' : 'none';
}

function getIsoOwnerColor(isoCode) {
  const capitalRegion = {
    DEU: 'berlin', POL: 'warsaw', RUS: 'moscow',
    FRA: 'paris', ITA: 'rome', GBR: 'london', CZE: 'prague'
  }[isoCode];
  if (!capitalRegion || !state.regions[capitalRegion]) return '#1f2630';
  const ownerCode = state.regions[capitalRegion].owner;
  return state.countries[ownerCode]?.color || '#1f2630';
}

function renderMap() {
  if (!state) return;

  if (geoData) {
    if (geoLayer) map.removeLayer(geoLayer);
    const codes = ['DEU', 'POL', 'RUS', 'FRA', 'ITA', 'GBR', 'CZE'];
    geoLayer = L.geoJSON(geoData, {
      filter: f => codes.includes(f.id),
      style: f => ({
        fillColor: getIsoOwnerColor(f.id),
        color: '#0d1117',
        weight: 2,
        opacity: 0.95,
        fillOpacity: 0.42
      })
    }).addTo(map);
    geoLayer.bringToBack();
  }

  gameLayer.clearLayers();

  // Связи между регионами
  Object.values(state.regions).forEach(reg => {
    reg.neighbors.forEach(nId => {
      const n = state.regions[nId];
      if (!n) return;
      const isFront = reg.owner !== n.owner;
      L.polyline([[reg.lat, reg.lng], [n.lat, n.lng]], {
        color: isFront ? '#f85149' : '#6e7781',
        weight: isFront ? 2.2 : 1.3,
        opacity: isFront ? 0.65 : 0.3,
        dashArray: isFront ? null : '4, 5'
      }).addTo(gameLayer);
    });
  });

  // Стрелки движения дивизий
  state.divisions.forEach(div => {
    if (!div.movingTo) return;
    const from = state.regions[div.region];
    const to = state.regions[div.movingTo];
    if (!from || !to) return;

    const isEnemyTarget = state.wars.some(
      w => (w.attacker === div.owner && w.defender === to.owner) ||
           (w.attacker === to.owner && w.defender === div.owner)
    );

    L.polyline([[from.lat, from.lng], [to.lat, to.lng]], {
      color: isEnemyTarget ? '#ff4d4f' : '#58a6ff',
      weight: 4,
      opacity: 0.95
    }).addTo(gameLayer);
  });

  // Узлы регионов
  Object.values(state.regions).forEach(reg => {
    const ownerColor = state.countries[reg.owner]?.color || '#8b949e';
    const isSel = selectedRegId === reg.id;

    const marker = L.circleMarker([reg.lat, reg.lng], {
      radius: isSel ? 10 : 7,
      fillColor: ownerColor,
      color: isSel ? '#f7d774' : '#ffffff',
      weight: isSel ? 3 : 1.5,
      fillOpacity: 0.95
    }).addTo(gameLayer);

    const fortTag = reg.forts > 0 ? ` 🏰${reg.forts}` : '';
    marker.bindTooltip(`${reg.name}${fortTag}`, {
      permanent: true,
      direction: 'bottom',
      offset: [0, 6]
    });

    marker.on('click', () => onRegionSelect(reg));
  });

  // Фишки дивизий
  state.divisions.forEach(div => {
    const reg = state.regions[div.region];
    if (!reg) return;

    const sameRegionDivs = state.divisions.filter(d => d.region === div.region);
    const idx = sameRegionDivs.indexOf(div);
    const latOff = 0.5 + idx * 0.48;
    const lngOff = -0.35 + idx * 0.32;

    const tpl = state.templates[div.templateKey];
    const icon = tpl ? tpl.icon : '🪖';
    const bg = state.countries[div.owner]?.color || '#30363d';
    const isSel = selectedDivIds.includes(div.id);
    const orgPct = Math.max(0, Math.min(100, Math.round((div.org / (div.maxOrg || 100)) * 100)));

    const html = `
      <div class="div-chip ${isSel ? 'selected' : ''}" style="background:${bg};">
        <div>${icon} ${div.atk}/${div.def}</div>
        <div class="bar-wrap"><div class="bar-org" style="width:${orgPct}%"></div></div>
      </div>
    `;

    const chipMarker = L.marker([reg.lat + latOff, reg.lng + lngOff], {
      icon: L.divIcon({ html, className: '', iconSize: [58, 26] })
    }).addTo(gameLayer);

    chipMarker.on('click', () => {
      if (div.owner === myCountry) {
        selectedRegId = reg.id;
        if (selectedDivIds.includes(div.id)) {
          selectedDivIds = selectedDivIds.filter(id => id !== div.id);
        } else {
          selectedDivIds.push(div.id);
        }
        statusText.textContent = `Выбрано дивизий: ${selectedDivIds.length} (${reg.name}). Нажмите на соседний регион.`;
        renderAll();
      } else {
        onRegionSelect(reg);
      }
    });
  });
}

function onRegionSelect(reg) {
  selectedRegId = reg.id;

  if (selectedDivIds.length > 0) {
    const firstDiv = state.divisions.find(d => d.id === selectedDivIds[0]);
    if (firstDiv && firstDiv.region !== reg.id) {
      socket.emit('orderDivisions', { divIds: selectedDivIds, targetRegId: reg.id });
      statusText.textContent = `Приказ отправлен (${selectedDivIds.length} див.) -> ${reg.name}`;
      selectedDivIds = [];
      renderAll();
      return;
    }
  }

  const friendlyHere = state.divisions.filter(d => d.region === reg.id && d.owner === myCountry);
  if (friendlyHere.length > 0) {
    selectedDivIds = friendlyHere.map(d => d.id);
    statusText.textContent = `Выбраны все ваши дивизии в ${reg.name} (${friendlyHere.length} шт.). Выберите цель.`;
  } else {
    selectedDivIds = [];
    const ownerName = state.countries[reg.owner]?.name || reg.owner;
    statusText.textContent = `${reg.name} | Владелец: ${ownerName} | 🏭${reg.milFactories} 🏢${reg.civFactories} 🏰${reg.forts}`;
  }
  renderAll();
}

function renderPanel() {
  if (!state || !activeTab) return;
  const c = state.countries[myCountry];
  const targetReg = (selectedRegId && state.regions[selectedRegId]?.owner === myCountry)
    ? state.regions[selectedRegId]
    : Object.values(state.regions).find(r => r.owner === myCountry);

  if (activeTab === 'army') {
    const myDivs = state.divisions.filter(d => d.owner === myCountry);
    let html = `<div class="card"><div><b>Развёртывание в: ${targetReg ? targetReg.name : 'нет регионов'}</b><small>Выберите свой регион на карте для призыва</small></div></div>`;

    Object.values(state.templates).forEach(tpl => {
      html += `
        <div class="card">
          <div>
            <b>${tpl.icon} ${tpl.name}</b>
            <small>Атк ${tpl.atk} / Защ ${tpl.def} / Прорыв ${tpl.breakthrough} | 👥${tpl.manpower / 1000}k | 🪖${tpl.eqInf} 🛡️${tpl.eqArmor}</small>
          </div>
          <button class="btn btn-warn" onclick="recruitDiv('${tpl.key}', '${targetReg?.id || ''}')">Создать</button>
        </div>
      `;
    });

    html += `<div style="margin:8px 0 4px;font-size:12px;font-weight:700;color:#f7d774;">Ваши дивизии (${myDivs.length}):</div>`;
    myDivs.forEach(d => {
      const rName = state.regions[d.region]?.name || d.region;
      const moveTxt = d.movingTo ? ` -> ${state.regions[d.movingTo]?.name} (${Math.round(d.progress)}%)` : '';
      html += `<div class="card"><div><b>${d.name}</b><small>${rName}${moveTxt} | Орг: ${Math.round(d.org)}/${d.maxOrg} | Прочн: ${Math.round(d.str)}%</small></div></div>`;
    });
    panel.innerHTML = html;
  } else if (activeTab === 'build') {
    if (!targetReg) {
      panel.innerHTML = `<div class="card">У вас нет подконтрольных регионов для строительства.</div>`;
      return;
    }
    panel.innerHTML = `
      <div class="card">
        <div><b>🏭 Военный завод (${targetReg.name})</b><small>Производит пехотное снаряжение и бронетехнику (35 ПВ)</small></div>
        <button class="btn btn-warn" onclick="buildItem('${targetReg.id}', 'milFactory')">Строить</button>
      </div>
      <div class="card">
        <div><b>🏢 Гражданская фабрика (${targetReg.name})</b><small>Увеличивает ежедневный прирост людских ресурсов (30 ПВ)</small></div>
        <button class="btn btn-warn" onclick="buildItem('${targetReg.id}', 'civFactory')">Строить</button>
      </div>
      <div class="card">
        <div><b>🏰 Укрепления (${targetReg.name}: ур. ${targetReg.forts}/5)</b><small>Снижает урон атакующих в регионе (20 ПВ)</small></div>
        <button class="btn btn-warn" onclick="buildItem('${targetReg.id}', 'fort')">Укрепить</button>
      </div>
    `;
  } else if (activeTab === 'focus') {
    const activeTxt = c.activeFocus
      ? `<div class="card"><div><b>Изучается фокус</b><small>Осталось дней: ${c.activeFocus.daysLeft} из ${c.activeFocus.totalDays}</small></div></div>`
      : '';
    const done = c.completedFocuses || [];

    const listHtml = state.focuses.map(f => {
      const isDone = done.includes(f.id);
      const isRunning = c.activeFocus?.id === f.id;
      const actionBtn = isDone
        ? `<span style="color:#3fb950;font-weight:700;">✔ Готово</span>`
        : isRunning
          ? `<span style="color:#f7d774;font-weight:700;">⏳ В работе</span>`
          : `<button class="btn btn-warn" onclick="startFocus('${f.id}')">Начать (${f.ppCost} ПВ)</button>`;
      return `
        <div class="card">
          <div><b>${f.title}</b><small>${f.desc} | ${f.days} дн.</small></div>
          ${actionBtn}
        </div>
      `;
    }).join('');

    panel.innerHTML = activeTxt + listHtml;
  } else if (activeTab === 'diplo') {
    panel.innerHTML = Object.values(state.countries)
      .filter(cnt => cnt.code !== myCountry)
      .map(cnt => {
        const atWar = state.wars.some(
          w => (w.attacker === myCountry && w.defender === cnt.code) ||
               (w.attacker === cnt.code && w.defender === myCountry)
        );
        const btn = atWar
          ? `<button class="btn" onclick="makePeace('${cnt.code}')">Мир</button>`
          : `<button class="btn btn-danger" onclick="declareWar('${cnt.code}')">Война (25 ПВ)</button>`;
        return `
          <div class="card">
            <div><b>${cnt.flag} ${cnt.name}</b><small>${cnt.leader} · ${cnt.ideology} · ${atWar ? '🔥 В войне' : '🕊 Мир'}</small></div>
            ${btn}
          </div>
        `;
      }).join('');
  } else if (activeTab === 'logs') {
    const controls = `
      <div class="card">
        <button class="btn" onclick="socket.emit('saveGameManual')">💾 Сохранить</button>
        <button class="btn btn-danger" onclick="socket.emit('resetWorld')">🔄 Сброс 1936</button>
      </div>
    `;
    const items = state.logs.map(line => `<div class="card"><div>${line}</div></div>`).join('');
    panel.innerHTML = controls + items;
  }
}

window.recruitDiv = (templateKey, regId) => socket.emit('recruitDivision', { templateKey, regId });
window.buildItem = (regId, itemType) => socket.emit('buildItem', { regId, itemType });
window.startFocus = (focusId) => socket.emit('startFocus', focusId);
window.declareWar = (targetCode) => socket.emit('declareWar', targetCode);
window.makePeace = (targetCode) => socket.emit('makePeace', targetCode);
