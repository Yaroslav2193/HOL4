const socket = io();
const canvas = document.getElementById('mapCanvas');
const ctx = canvas.getContext('2d');

let state = null;
let myCountry = 'GER';
let selectedDivId = null;
let selectedProvId = null;

// Масштабирование под экран телефона
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Элементы интерфейса
const countrySelect = document.getElementById('countrySelect');
const dateDisplay = document.getElementById('dateDisplay');
const resourcesDisplay = document.getElementById('resources');
const pauseBtn = document.getElementById('pauseBtn');
const statusText = document.getElementById('statusText');

countrySelect.addEventListener('change', (e) => {
  myCountry = e.target.value;
  selectedDivId = null;
  updateUI();
});

pauseBtn.addEventListener('click', () => socket.emit('togglePause'));

document.querySelectorAll('.speedBtn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.speedBtn').forEach(b => b.classList.remove('active-speed'));
    btn.classList.add('active-speed');
    socket.emit('setSpeed', Number(btn.dataset.speed));
  });
});

document.getElementById('recruitBtn').addEventListener('click', () => {
  if (!state) return;
  // Находим любую свою провинцию (или выбранную)
  const targetProv = (selectedProvId && state.provinces[selectedProvId]?.owner === myCountry)
    ? selectedProvId
    : Object.values(state.provinces).find(p => p.owner === myCountry)?.id;

  if (targetProv) {
    socket.emit('recruitDivision', { country: myCountry, provId: targetProv });
  }
});

// Получение обновлений от сервера
socket.on('stateUpdate', (newState) => {
  state = newState;
  updateUI();
  draw();
});

function updateUI() {
  if (!state) return;
  const { year, month, day, hour } = state.date;
  const pad = (n) => String(n).padStart(2, '0');
  dateDisplay.textContent = `${year}.${pad(month)}.${pad(day)} ${pad(hour)}:00`;
  
  pauseBtn.textContent = state.paused ? '▶️ Пуск' : '⏸ Пауза';
  pauseBtn.style.background = state.paused ? '#c53030' : '#2f855a';

  const c = state.countries[myCountry];
  if (c) {
    resourcesDisplay.textContent = `👥 ${Math.floor(c.manpower / 1000)}k | 🏭 ${c.factories}`;
  }
}

// Обработка касаний (тапов) по карте
canvas.addEventListener('pointerdown', (e) => {
  if (!state) return;
  const rect = canvas.getBoundingClientRect();
  // Адаптивный сдвиг карты под центр экрана
  const offsetX = (canvas.width - 700) / 2;
  const offsetY = (canvas.height - 450) / 2;
  const clickX = e.clientX - rect.left - offsetX;
  const clickY = e.clientY - rect.top - offsetY;

  // 1. Проверяем, нажали ли на провинцию
  let clickedProv = null;
  for (const prov of Object.values(state.provinces)) {
    const dist = Math.hypot(prov.x - clickX, prov.y - clickY);
    if (dist < 42) {
      clickedProv = prov;
      break;
    }
  }

  if (!clickedProv) {
    selectedDivId = null;
    selectedProvId = null;
    statusText.textContent = 'Выбор снят';
    draw();
    return;
  }

  selectedProvId = clickedProv.id;

  // 2. Если уже выбрана наша дивизия — отдаём приказ двигаться/атаковать
  if (selectedDivId) {
    const div = state.divisions.find(d => d.id === selectedDivId);
    if (div && div.province !== clickedProv.id) {
      socket.emit('moveDivision', {
        divId: selectedDivId,
        targetProvId: clickedProv.id,
        playerCountry: myCountry
      });
      statusText.textContent = `${div.name} выдвигается в ${clickedProv.name}!`;
      selectedDivId = null;
      draw();
      return;
    }
  }

  // 3. Иначе выбираем нашу дивизию в этой провинции
  const myDiv = state.divisions.find(d => d.province === clickedProv.id && d.owner === myCountry);
  if (myDiv) {
    selectedDivId = myDiv.id;
    statusText.textContent = `Выбрана: ${myDiv.name} (Орг: ${Math.round(myDiv.org)}%). Нажми на соседний регион.`;
  } else {
    selectedDivId = null;
    statusText.textContent = `Регион: ${clickedProv.name} (${state.countries[clickedProv.owner].name})`;
  }

  draw();
});

// Отрисовка карты
function draw() {
  if (!state) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const offsetX = (canvas.width - 700) / 2;
  const offsetY = (canvas.height - 450) / 2;

  ctx.save();
  ctx.translate(offsetX, offsetY);

  // Линии снабжения / границ между провинциями
  ctx.strokeStyle = '#4a5568';
  ctx.lineWidth = 3;
  Object.values(state.provinces).forEach(prov => {
    prov.neighbors.forEach(nId => {
      const n = state.provinces[nId];
      ctx.beginPath();
      ctx.moveTo(prov.x, prov.y);
      ctx.lineTo(n.x, n.y);
      ctx.stroke();
    });
  });

  // Отрисовка провинций
  Object.values(state.provinces).forEach(prov => {
    const ownerColor = state.countries[prov.owner]?.color || '#718096';
    
    ctx.beginPath();
    ctx.arc(prov.x, prov.y, 36, 0, Math.PI * 2);
    ctx.fillStyle = ownerColor;
    ctx.fill();
    
    ctx.lineWidth = (selectedProvId === prov.id) ? 4 : 2;
    ctx.strokeStyle = (selectedProvId === prov.id) ? '#ecc94b' : '#cbd5e0';
    ctx.stroke();

    // Название города
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(prov.name, prov.x, prov.y + 52);
  });

  // Стрелки наступления (как в HoI4)
  state.divisions.forEach(div => {
    if (div.movingTo) {
      const from = state.provinces[div.province];
      const to = state.provinces[div.movingTo];
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.strokeStyle = '#f56565';
      ctx.lineWidth = 5;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  });

  // Фишки дивизий
  state.divisions.forEach((div, idx) => {
    const prov = state.provinces[div.province];
    // Небольшой сдвиг, если в провинции несколько дивизий
    const sameProvDivs = state.divisions.filter(d => d.province === div.province);
    const localIdx = sameProvDivs.indexOf(div);
    const dx = prov.x - 18 + (localIdx * 10);
    const dy = prov.y - 14 + (localIdx * 8);

    // Рамка фишки
    ctx.fillStyle = state.countries[div.owner].color;
    ctx.fillRect(dx, dy, 36, 22);
    ctx.lineWidth = (selectedDivId === div.id) ? 3 : 1.5;
    ctx.strokeStyle = (selectedDivId === div.id) ? '#48bb78' : '#fff';
    ctx.strokeRect(dx, dy, 36, 22);

    // Полоска организации (зелёная)
    ctx.fillStyle = '#48bb78';
    ctx.fillRect(dx + 2, dy + 17, (32 * (div.org / 100)), 3);

    // Текст атаки
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`⚔️${div.attack}`, dx + 18, dy + 13);
  });

  ctx.restore();
}
