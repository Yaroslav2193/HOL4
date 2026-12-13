const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const { createInitialState } = require('./game/worldData');
const { processDivisionsAndCombat } = require('./game/combatEngine');
const { processDailyEconomy, processFocuses, runBotAI } = require('./game/economyAndFocus');
const { saveGame, loadGame, clearSave } = require('./game/saveSystem');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

let gameState = loadGame() || createInitialState();

function areAtWar(state, c1, c2) {
  if (!c1 || !c2 || c1 === c2) return false;
  return state.wars.some(
    w => (w.attacker === c1 && w.defender === c2) || (w.attacker === c2 && w.defender === c1)
  );
}

function addLog(state, text) {
  const d = state.date;
  const pad = n => String(n).padStart(2, '0');
  state.logs.unshift(`[${d.year}.${pad(d.month)}.${pad(d.day)} ${pad(d.hour)}:00] ${text}`);
  if (state.logs.length > 40) state.logs.length = 40;
}

// Главный игровой тик (каждые 450 мс в реальном времени)
setInterval(() => {
  if (gameState.paused) return;

  const hoursStep = gameState.speed; // 1x = 1ч/тик, 2x = 2ч/тик, 3x = 3ч/тик, 4x = 4ч/тик
  for (let i = 0; i < hoursStep; i++) {
    gameState.date.hour += 1;

    // Боевые и маршевые расчёты каждый час
    processDivisionsAndCombat(gameState, areAtWar, (msg) => addLog(gameState, msg));

    if (gameState.date.hour >= 24) {
      gameState.date.hour = 0;
      gameState.date.day += 1;

      // Суточная экономика, производство, снабжение и фокусы
      processDailyEconomy(gameState, (msg) => addLog(gameState, msg));
      processFocuses(gameState, (msg) => addLog(gameState, msg));

      // Ход ИИ для стран, которыми не управляют подключённые игроки
      const occupiedCountries = new Set(Object.values(gameState.players).map(p => p.country));
      runBotAI(gameState, occupiedCountries, areAtWar, (msg) => addLog(gameState, msg));

      if (gameState.date.day > 30) {
        gameState.date.day = 1;
        gameState.date.month += 1;
        if (gameState.date.month > 12) {
          gameState.date.month = 1;
          gameState.date.year += 1;
        }
      }

      // Автосохранение раз в 5 игровых дней
      if (gameState.date.day % 5 === 0) {
        saveGame(gameState);
      }
    }
  }

  io.emit('stateUpdate', gameState);
}, 450);

io.on('connection', (socket) => {
  gameState.players[socket.id] = { country: 'DEU', connectedAt: Date.now() };
  socket.emit('initPlayer', { socketId: socket.id, state: gameState });
  io.emit('stateUpdate', gameState);

  socket.on('selectCountry', (countryCode) => {
    if (!gameState.countries[countryCode]) return;
    gameState.players[socket.id] = { country: countryCode, connectedAt: Date.now() };
    socket.emit('playerCountryChanged', countryCode);
    io.emit('stateUpdate', gameState);
  });

  socket.on('togglePause', () => {
    gameState.paused = !gameState.paused;
    io.emit('stateUpdate', gameState);
  });

  socket.on('setSpeed', (speed) => {
    const valid = [1, 2, 3, 4];
    if (valid.includes(Number(speed))) {
      gameState.speed = Number(speed);
      io.emit('stateUpdate', gameState);
    }
  });

  // Приказ одной или нескольким выбранным дивизиям
  socket.on('orderDivisions', ({ divIds, targetRegId }) => {
    const player = gameState.players[socket.id];
    if (!player || !Array.isArray(divIds) || !gameState.regions[targetRegId]) return;

    const targetReg = gameState.regions[targetRegId];
    let movedCount = 0;

    for (const divId of divIds) {
      const div = gameState.divisions.find(d => d.id === divId && d.owner === player.country);
      if (!div) continue;

      const curReg = gameState.regions[div.region];
      if (!curReg || !curReg.neighbors.includes(targetRegId)) continue;

      if (targetReg.owner !== player.country && !areAtWar(gameState, player.country, targetReg.owner)) {
        socket.emit('toast', `Нет войны с ${gameState.countries[targetReg.owner]?.name || targetReg.owner}! Откройте «Дипломатия».`);
        continue;
      }

      div.movingTo = targetRegId;
      div.progress = 0;
      movedCount += 1;
    }

    if (movedCount > 0) {
      io.emit('stateUpdate', gameState);
    }
  });

  // Отмена приказа дивизиям
  socket.on('stopDivisions', (divIds) => {
    const player = gameState.players[socket.id];
    if (!player || !Array.isArray(divIds)) return;
    gameState.divisions.forEach(div => {
      if (divIds.includes(div.id) && div.owner === player.country) {
        div.movingTo = null;
        div.progress = 0;
      }
    });
    io.emit('stateUpdate', gameState);
  });

  // Формирование дивизии с учётом склада снаряжения и людских ресурсов
  socket.on('recruitDivision', ({ regId, templateKey }) => {
    const player = gameState.players[socket.id];
    if (!player) return;
    const c = gameState.countries[player.country];
    const reg = gameState.regions[regId];
    const tpl = gameState.templates[templateKey];
    if (!c || !reg || !tpl || reg.owner !== player.country) return;

    if (c.manpower < tpl.manpower) {
      socket.emit('toast', `Не хватает людских ресурсов (нужно ${tpl.manpower.toLocaleString()}).`);
      return;
    }
    if (c.equipment.infantry < tpl.eqInf || c.equipment.armor < tpl.eqArmor) {
      socket.emit('toast', `Не хватает снаряжения на складе (пех. снаряд.: ${tpl.eqInf}, бронетехн.: ${tpl.eqArmor}).`);
      return;
    }

    c.manpower -= tpl.manpower;
    c.equipment.infantry -= tpl.eqInf;
    c.equipment.armor -= tpl.eqArmor;

    const countSame = gameState.divisions.filter(d => d.owner === player.country && d.templateKey === templateKey).length + 1;
    gameState.divisions.push({
      id: 'div_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      owner: player.country,
      templateKey,
      name: `${countSame}. ${tpl.name}`,
      region: regId,
      org: 65,
      maxOrg: tpl.maxOrg,
      str: 100,
      atk: tpl.atk,
      def: tpl.def,
      breakthrough: tpl.breakthrough,
      width: tpl.width,
      speed: tpl.speed,
      movingTo: null,
      progress: 0
    });

    addLog(gameState, `${c.name}: развёрнута «${countSame}. ${tpl.name}» в регионе ${reg.name}.`);
    io.emit('stateUpdate', gameState);
  });

  // Строительство военных заводов, фабрик и укреплений
  socket.on('buildItem', ({ regId, itemType }) => {
    const player = gameState.players[socket.id];
    if (!player) return;
    const c = gameState.countries[player.country];
    const reg = gameState.regions[regId];
    if (!c || !reg || reg.owner !== player.country) return;

    if (itemType === 'milFactory') {
      if (c.pp < 35) return socket.emit('toast', 'Нужно 35 Политвласти для военного завода.');
      c.pp -= 35;
      c.milFactories += 1;
      reg.milFactories += 1;
      addLog(gameState, `${c.name} построила военный завод в регионе ${reg.name}.`);
    } else if (itemType === 'civFactory') {
      if (c.pp < 30) return socket.emit('toast', 'Нужно 30 Политвласти для фабрики.');
      c.pp -= 30;
      c.civFactories += 1;
      reg.civFactories += 1;
      addLog(gameState, `${c.name} построила гражданскую фабрику в регионе ${reg.name}.`);
    } else if (itemType === 'fort') {
      if (reg.forts >= 5) return socket.emit('toast', 'Достигнут максимум укреплений (5/5).');
      if (c.pp < 20) return socket.emit('toast', 'Нужно 20 Политвласти для укреплений.');
      c.pp -= 20;
      reg.forts += 1;
      addLog(gameState, `Укрепления в регионе ${reg.name} усилены до уровня ${reg.forts}.`);
    }

    io.emit('stateUpdate', gameState);
  });

  // Выбор национального фокуса
  socket.on('startFocus', (focusId) => {
    const player = gameState.players[socket.id];
    if (!player) return;
    const c = gameState.countries[player.country];
    const focus = gameState.focuses.find(f => f.id === focusId);
    if (!c || !focus) return;
    if (c.completedFocuses.includes(focusId)) return socket.emit('toast', 'Этот фокус уже изучен.');
    if (c.activeFocus) return socket.emit('toast', 'Уже выполняется другой фокус.');
    if (c.pp < focus.ppCost) return socket.emit('toast', `Нужно ${focus.ppCost} Политвласти.`);

    c.pp -= focus.ppCost;
    c.activeFocus = { id: focus.id, daysLeft: focus.days, totalDays: focus.days };
    addLog(gameState, `${c.name} приступила к фокусу «${focus.title}».`);
    io.emit('stateUpdate', gameState);
  });

  // Дипломатия: объявление войны или заключение мира
  socket.on('declareWar', (targetCode) => {
    const player = gameState.players[socket.id];
    if (!player || player.country === targetCode) return;
    const att = gameState.countries[player.country];
    const def = gameState.countries[targetCode];
    if (!att || !def || areAtWar(gameState, player.country, targetCode)) return;
    if (att.pp < 25) return socket.emit('toast', 'Для объявления войны нужно 25 Политвласти.');

    att.pp -= 25;
    gameState.wars.push({ attacker: player.country, defender: targetCode });
    addLog(gameState, `ВОЙНА! ${att.name} объявила войну стране ${def.name}!`);
    io.emit('stateUpdate', gameState);
  });

  socket.on('makePeace', (targetCode) => {
    const player = gameState.players[socket.id];
    if (!player || player.country === targetCode) return;
    const idx = gameState.wars.findIndex(
      w => (w.attacker === player.country && w.defender === targetCode) ||
           (w.attacker === targetCode && w.defender === player.country)
    );
    if (idx !== -1) {
      gameState.wars.splice(idx, 1);
      addLog(gameState, `Заключено перемирие между ${gameState.countries[player.country].name} и ${gameState.countries[targetCode].name}.`);
      io.emit('stateUpdate', gameState);
    }
  });

  // Ручное сохранение или полный сброс партии
  socket.on('saveGameManual', () => {
    saveGame(gameState);
    socket.emit('toast', 'Партия сохранена на сервере.');
  });

  socket.on('resetWorld', () => {
    clearSave();
    gameState = createInitialState();
    Object.keys(gameState.players).forEach(k => delete gameState.players[k]);
    gameState.players[socket.id] = { country: 'DEU', connectedAt: Date.now() };
    addLog(gameState, 'Мир сброшен к сценарию 1 января 1936 года.');
    io.emit('stateUpdate', gameState);
  });

  socket.on('disconnect', () => {
    delete gameState.players[socket.id];
    io.emit('stateUpdate', gameState);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`HoI4 Pro Engine listening on ${PORT}`));
