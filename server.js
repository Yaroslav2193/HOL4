const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// Состояние игрового мира
let gameState = {
  date: { year: 1936, month: 1, day: 1, hour: 0 },
  paused: true,
  speed: 1, // 1 = медленно, 2 = средне, 3 = быстро
  countries: {
    GER: { name: 'Германия', color: '#4a5568', manpower: 500000, factories: 12 },
    SOV: { name: 'СССР', color: '#c53030', manpower: 800000, factories: 14 },
    POL: { name: 'Польша', color: '#dd6b20', manpower: 200000, factories: 5 }
  },
  // Упрощённая сетка регионов (координаты и соседи)
  provinces: {
    berlin:   { id: 'berlin',   name: 'Берлин',     owner: 'GER', x: 150, y: 220, neighbors: ['breslau', 'konigs'] },
    breslau:  { id: 'breslau',  name: 'Бреслау',    owner: 'GER', x: 230, y: 260, neighbors: ['berlin', 'warsaw'] },
    konigs:   { id: 'konigs',   name: 'Кёнигсберг', owner: 'GER', x: 310, y: 150, neighbors: ['berlin', 'warsaw', 'minsk'] },
    warsaw:   { id: 'warsaw',   name: 'Варшава',    owner: 'POL', x: 340, y: 240, neighbors: ['breslau', 'konigs', 'minsk', 'kiev'] },
    minsk:    { id: 'minsk',    name: 'Минск',      owner: 'SOV', x: 460, y: 190, neighbors: ['konigs', 'warsaw', 'smolensk', 'kiev'] },
    kiev:     { id: 'kiev',     name: 'Киев',       owner: 'SOV', x: 480, y: 310, neighbors: ['warsaw', 'minsk', 'smolensk'] },
    smolensk: { id: 'smolensk', name: 'Смоленск',   owner: 'SOV', x: 580, y: 210, neighbors: ['minsk', 'kiev'] }
  },
  // Дивизии на карте
  divisions: [
    { id: 'div_1', owner: 'GER', name: '1. Пехотная', province: 'breslau', org: 100, str: 100, attack: 15, defense: 12, movingTo: null, progress: 0 },
    { id: 'div_2', owner: 'GER', name: '2. Танковая',  province: 'konigs',  org: 100, str: 100, attack: 28, defense: 18, movingTo: null, progress: 0 },
    { id: 'div_3', owner: 'SOV', name: '1-я Стрелковая', province: 'minsk', org: 100, str: 100, attack: 14, defense: 15, movingTo: null, progress: 0 },
    { id: 'div_4', owner: 'SOV', name: '2-я Танковая',   province: 'kiev',  org: 100, str: 100, attack: 26, defense: 16, movingTo: null, progress: 0 },
    { id: 'div_5', owner: 'POL', name: 'Армия Познань',  province: 'warsaw',org: 100, str: 100, attack: 12, defense: 18, movingTo: null, progress: 0 }
  ]
};

// Игровой цикл (тик времени)
setInterval(() => {
  if (gameState.paused) return;

  // Продвигаем время
  gameState.date.hour += gameState.speed;
  if (gameState.date.hour >= 24) {
    gameState.date.hour = 0;
    gameState.date.day += 1;
    if (gameState.date.day > 30) {
      gameState.date.day = 1;
      gameState.date.month += 1;
      if (gameState.date.month > 12) {
        gameState.date.month = 1;
        gameState.date.year += 1;
      }
    }
  }

  // Обработка движения и боёв дивизий
  gameState.divisions.forEach(div => {
    if (div.movingTo) {
      const targetProv = gameState.provinces[div.movingTo];
      const defenders = gameState.divisions.filter(d => d.province === div.movingTo && d.owner !== div.owner);

      if (defenders.length > 0) {
        // Идёт бой!
        const def = defenders[0];
        def.org -= div.attack * 0.4;
        div.org -= def.defense * 0.3;

        if (def.org <= 0) {
          // Защитник отступает в соседнюю свою провинцию или расформировывается
          const retreat = targetProv.neighbors.find(nId => gameState.provinces[nId].owner === def.owner);
          if (retreat) {
            def.province = retreat;
            def.org = 20;
          } else {
            def.str = 0; // Окружён и уничтожен
          }
        }
      } else {
        // Путь свободен — продвигаемся в провинцию
        div.progress += 15 * gameState.speed;
        if (div.progress >= 100) {
          div.province = div.movingTo;
          targetProv.owner = div.owner; // Захват территории
          div.movingTo = null;
          div.progress = 0;
        }
      }
    } else {
      // Восстановление организации на месте
      if (div.org < 100) div.org = Math.min(100, div.org + 1);
    }
  });

  // Удаляем уничтоженные в котлах дивизии
  gameState.divisions = gameState.divisions.filter(d => d.str > 0);

  io.emit('stateUpdate', gameState);
}, 500);

// Подключение игроков
io.on('connection', (socket) => {
  socket.emit('stateUpdate', gameState);

  // Пауза / скорость
  socket.on('togglePause', () => {
    gameState.paused = !gameState.paused;
    io.emit('stateUpdate', gameState);
  });

  socket.on('setSpeed', (speed) => {
    gameState.speed = speed;
    io.emit('stateUpdate', gameState);
  });

  // Приказ дивизии на атаку / перемещение
  socket.on('moveDivision', ({ divId, targetProvId, playerCountry }) => {
    const div = gameState.divisions.find(d => d.id === divId);
    if (!div || div.owner !== playerCountry) return;

    const currentProv = gameState.provinces[div.province];
    if (currentProv.neighbors.includes(targetProvId)) {
      div.movingTo = targetProvId;
      div.progress = 0;
      io.emit('stateUpdate', gameState);
    }
  });

  // Наём новой дивизии
  socket.on('recruitDivision', ({ country, provId }) => {
    const c = gameState.countries[country];
    const prov = gameState.provinces[provId];
    if (c && prov && prov.owner === country && c.manpower >= 10000) {
      c.manpower -= 10000;
      gameState.divisions.push({
        id: 'div_' + Date.now(),
        owner: country,
        name: `${gameState.divisions.length + 1}. Пехотная`,
        province: provId,
        org: 50,
        str: 100,
        attack: 14,
        defense: 14,
        movingTo: null,
        progress: 0
      });
      io.emit('stateUpdate', gameState);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
