const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const WORLD_COUNTRIES = {
  CAN: { name: 'Канада', coastal: true, neighbors: ['USA'] },
  USA: { name: 'США', coastal: true, neighbors: ['CAN', 'MEX'] },
  MEX: { name: 'Мексика', coastal: true, neighbors: ['USA', 'COL'] },
  COL: { name: 'Колумбия', coastal: true, neighbors: ['MEX', 'BRA', 'PER'] },
  PER: { name: 'Перу', coastal: true, neighbors: ['COL', 'BRA', 'ARG'] },
  BRA: { name: 'Бразилия', coastal: true, neighbors: ['COL', 'PER', 'ARG'] },
  ARG: { name: 'Аргентина', coastal: true, neighbors: ['PER', 'BRA'] },

  GBR: { name: 'Великобритания', coastal: true, neighbors: [] },
  ISL: { name: 'Исландия', coastal: true, neighbors: [] },
  ESP: { name: 'Испания', coastal: true, neighbors: ['FRA'] },
  FRA: { name: 'Франция', coastal: true, neighbors: ['ESP', 'DEU', 'ITA', 'CHE'] },
  CHE: { name: 'Швейцария', coastal: false, neighbors: ['FRA', 'DEU', 'ITA', 'AUT'] },
  ITA: { name: 'Италия', coastal: true, neighbors: ['FRA', 'CHE', 'AUT'] },
  AUT: { name: 'Австрия', coastal: false, neighbors: ['CHE', 'ITA', 'DEU', 'CZE', 'HUN'] },
  DEU: { name: 'Германия', coastal: true, neighbors: ['FRA', 'CHE', 'AUT', 'CZE', 'POL', 'DNK'] },
  DNK: { name: 'Дания', coastal: true, neighbors: ['DEU', 'SWE'] },
  NOR: { name: 'Норвегия', coastal: true, neighbors: ['SWE', 'FIN'] },
  SWE: { name: 'Швеция', coastal: true, neighbors: ['DNK', 'NOR', 'FIN'] },
  FIN: { name: 'Финляндия', coastal: true, neighbors: ['NOR', 'SWE', 'RUS'] },
  CZE: { name: 'Чехия', coastal: false, neighbors: ['DEU', 'AUT', 'POL', 'SVK'] },
  SVK: { name: 'Словакия', coastal: false, neighbors: ['CZE', 'POL', 'UKR', 'HUN'] },
  HUN: { name: 'Венгрия', coastal: false, neighbors: ['AUT', 'SVK', 'UKR', 'ROU', 'SRB'] },
  POL: { name: 'Польша', coastal: true, neighbors: ['DEU', 'CZE', 'SVK', 'UKR', 'BLR', 'LTU'] },
  LTU: { name: 'Литва', coastal: true, neighbors: ['POL', 'BLR', 'LVA', 'RUS'] },
  LVA: { name: 'Латвия', coastal: true, neighbors: ['LTU', 'BLR', 'EST', 'RUS'] },
  EST: { name: 'Эстония', coastal: true, neighbors: ['LVA', 'RUS'] },
  BLR: { name: 'Беларусь', coastal: false, neighbors: ['POL', 'LTU', 'LVA', 'RUS', 'UKR'] },
  UKR: { name: 'Украина', coastal: true, neighbors: ['POL', 'SVK', 'HUN', 'ROU', 'BLR', 'RUS'] },
  ROU: { name: 'Румыния', coastal: true, neighbors: ['HUN', 'UKR', 'SRB', 'BGR'] },
  SRB: { name: 'Сербия', coastal: false, neighbors: ['HUN', 'ROU', 'BGR', 'GRC'] },
  BGR: { name: 'Болгария', coastal: true, neighbors: ['ROU', 'SRB', 'GRC', 'TUR'] },
  GRC: { name: 'Греция', coastal: true, neighbors: ['SRB', 'BGR', 'TUR'] },

  RUS: { name: 'Россия', coastal: true, neighbors: ['FIN', 'EST', 'LVA', 'LTU', 'BLR', 'UKR', 'GEO', 'KAZ', 'CHN', 'MNG'] },
  GEO: { name: 'Грузия', coastal: true, neighbors: ['RUS', 'TUR'] },
  TUR: { name: 'Турция', coastal: true, neighbors: ['BGR', 'GRC', 'GEO', 'IRQ', 'SYR'] },
  SYR: { name: 'Сирия', coastal: true, neighbors: ['TUR', 'IRQ', 'SAU', 'EGY'] },
  IRQ: { name: 'Ирак', coastal: true, neighbors: ['TUR', 'SYR', 'IRN', 'SAU'] },
  IRN: { name: 'Иран', coastal: true, neighbors: ['IRQ', 'AFG', 'PAK'] },
  SAU: { name: 'Саудовская Аравия', coastal: true, neighbors: ['SYR', 'IRQ', 'EGY'] },
  KAZ: { name: 'Казахстан', coastal: false, neighbors: ['RUS', 'UZB', 'CHN'] },
  UZB: { name: 'Узбекистан', coastal: false, neighbors: ['KAZ', 'AFG'] },
  AFG: { name: 'Афганистан', coastal: false, neighbors: ['IRN', 'UZB', 'PAK'] },
  PAK: { name: 'Пакистан', coastal: true, neighbors: ['IRN', 'AFG', 'IND'] },
  IND: { name: 'Индия', coastal: true, neighbors: ['PAK', 'CHN'] },
  MNG: { name: 'Монголия', coastal: false, neighbors: ['RUS', 'CHN'] },
  CHN: { name: 'Китай', coastal: true, neighbors: ['RUS', 'KAZ', 'MNG', 'IND'] },
  JPN: { name: 'Япония', coastal: true, neighbors: [] },

  EGY: { name: 'Египет', coastal: true, neighbors: ['SYR', 'SAU', 'LBY', 'SDN'] },
  LBY: { name: 'Ливия', coastal: true, neighbors: ['EGY', 'DZA', 'SDN'] },
  DZA: { name: 'Алжир', coastal: true, neighbors: ['LBY', 'MAR'] },
  MAR: { name: 'Марокко', coastal: true, neighbors: ['DZA'] },
  SDN: { name: 'Судан', coastal: true, neighbors: ['EGY', 'LBY', 'ETH'] },
  ETH: { name: 'Эфиопия', coastal: false, neighbors: ['SDN', 'KEN'] },
  KEN: { name: 'Кения', coastal: true, neighbors: ['ETH', 'ZAF'] },
  ZAF: { name: 'ЮАР', coastal: true, neighbors: ['KEN'] },
  AUS: { name: 'Австралия', coastal: true, neighbors: [] }
};

const BOT_PALETTE = [
  '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981',
  '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef',
  '#ec4899', '#f43f5e', '#14b8a6', '#eab308', '#22c55e'
];
const PLAYER_COLORS = ['#00f5d4', '#ffbe0b', '#ff006e', '#8338ec', '#3a86ff', '#fb5607'];

let state = null;

function createNewMatch() {
  const territories = {};
  for (const [iso, meta] of Object.entries(WORLD_COUNTRIES)) {
    territories[iso] = {
      iso,
      name: meta.name,
      coastal: meta.coastal,
      neighbors: meta.neighbors,
      ownerId: null,
      garrison: 250
    };
  }

  return {
    phase: 'SPAWN',
    spawnTimer: 15,
    winner: null,
    factions: {},
    territories,
    // Каждый активный захват идёт понемногу (capturePct от 0 до 100) с реальным расчётом сил обеих сторон
    activeAttacks: [],
    logs: ['15 сек на выбор страны: нажми на любую страну на карте!']
  };
}

state = createNewMatch();

function addLog(text) {
  state.logs.unshift(text);
  if (state.logs.length > 20) state.logs.length = 20;
}

function factionHasSeaAccess(factionId) {
  return Object.values(state.territories).some(t => t.ownerId === factionId && t.coastal);
}

function factionBordersByLand(factionId, targetIso) {
  const target = state.territories[targetIso];
  if (!target) return false;
  return target.neighbors.some(nIso => state.territories[nIso]?.ownerId === factionId);
}

function spawnBotsOnRemainingLand() {
  const freeIsos = Object.keys(state.territories).filter(iso => !state.territories[iso].ownerId);
  for (let i = freeIsos.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [freeIsos[i], freeIsos[j]] = [freeIsos[j], freeIsos[i]];
  }

  const botsCount = Math.min(24, Math.floor(freeIsos.length * 0.7));
  for (let i = 0; i < botsCount; i++) {
    const iso = freeIsos[i];
    const botId = 'bot_' + (i + 1);
    state.factions[botId] = {
      id: botId,
      name: `Бот (${state.territories[iso].name})`,
      color: BOT_PALETTE[i % BOT_PALETTE.length],
      isBot: true,
      troops: 1200
    };
    state.territories[iso].ownerId = botId;
    state.territories[iso].garrison = 600;
  }
}

function launchAttack(attackerId, targetIso, sendRatio = 0.4) {
  const attacker = state.factions[attackerId];
  const target = state.territories[targetIso];
  if (!attacker || !target || target.ownerId === attackerId) {
    return { ok: false, msg: 'Нельзя атаковать свою территорию' };
  }

  // Не дублируем атаку той же фракции на тот же регион — усиливаем текущий штурм
  const existing = state.activeAttacks.find(a => a.attackerId === attackerId && a.toIso === targetIso);
  const ratio = Math.max(0.1, Math.min(0.9, Number(sendRatio) || 0.4));
  const sentTroops = Math.floor(attacker.troops * ratio);
  if (sentTroops < 50) {
    return { ok: false, msg: 'Недостаточно бойцов для атаки!' };
  }

  const byLand = factionBordersByLand(attackerId, targetIso);
  let isNaval = false;

  if (!byLand) {
    if (!factionHasSeaAccess(attackerId)) {
      return { ok: false, msg: 'Нет сухопутной границы и нет выхода к морю!' };
    }
    if (!target.coastal) {
      return { ok: false, msg: 'Внутренняя страна без выхода к морю — морской десант невозможен!' };
    }
    isNaval = true;
  }

  attacker.troops -= sentTroops;

  if (existing) {
    existing.attackingTroops += sentTroops;
    return { ok: true };
  }

  const fromTerr = Object.values(state.territories).find(
    t => t.ownerId === attackerId && (byLand ? target.neighbors.includes(t.iso) : t.coastal)
  );

  state.activeAttacks.push({
    id: 'atk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    fromIso: fromTerr ? fromTerr.iso : null,
    toIso: targetIso,
    attackerId,
    attackingTroops: sentTroops,
    capturePct: 0, // Постепенный захват от 0 до 100%
    isNaval
  });

  return { ok: true };
}

// Тик каждые 250 мс для плавной визуализации наступления и боя
setInterval(() => {
  if (state.phase === 'SPAWN') {
    state.spawnTimer -= 0.25;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = 0;
      state.phase = 'PLAYING';
      spawnBotsOnRemainingLand();
      addLog('Время вышло! Разноцветные боты заняли страны — начинаем захват!');
    }
    io.emit('stateUpdate', state);
    return;
  }

  if (state.phase !== 'PLAYING') return;

  // 1. Прирост войск каждые 4 тика (~1 сек)
  if (!state._tickCounter) state._tickCounter = 0;
  state._tickCounter += 1;

  const ownedCounts = {};
  Object.values(state.territories).forEach(t => {
    if (t.ownerId) {
      ownedCounts[t.ownerId] = (ownedCounts[t.ownerId] || 0) + 1;
      if (state._tickCounter % 4 === 0 && t.garrison < 1500) {
        t.garrison += 15;
      }
    }
  });

  if (state._tickCounter % 4 === 0) {
    Object.values(state.factions).forEach(f => {
      const lands = ownedCounts[f.id] || 0;
      if (lands > 0) {
        const interest = Math.floor(f.troops * 0.015);
        f.troops += 60 + lands * 45 + interest;
      }
    });
  }

  // 2. Постепенное наступление и бой по численности бойцов
  for (let i = state.activeAttacks.length - 1; i >= 0; i--) {
    const atk = state.activeAttacks[i];
    const attacker = state.factions[atk.attackerId];
    const target = state.territories[atk.toIso];

    if (!attacker || !target || target.ownerId === atk.attackerId) {
      state.activeAttacks.splice(i, 1);
      continue;
    }

    // Если бойцов в атакующем отряде больше, чем гарнизон — фронт движется вперёд (capturePct растёт)
    // Если бойцов меньше — атакующий несёт потери, а прогресс захвата падает (атака может проиграть!)
    const defPower = Math.max(1, target.garrison);
    const ratioPower = atk.attackingTroops / defPower;

    if (atk.attackingTroops > target.garrison) {
      // Наступаем: часть атакующих бойцов тратится на продавливание обороны
      const stepPct = Math.min(8, Math.max(1.2, (ratioPower - 0.85) * 3.2)) * (atk.isNaval ? 0.75 : 1);
      atk.capturePct = Math.min(100, atk.capturePct + stepPct);

      const defLoss = Math.max(10, Math.floor(atk.attackingTroops * 0.08));
      const atkLoss = Math.max(8, Math.floor(target.garrison * 0.06));
      target.garrison = Math.max(0, target.garrison - defLoss);
      atk.attackingTroops = Math.max(0, atk.attackingTroops - atkLoss);

      if (atk.capturePct >= 100) {
        const prevOwner = target.ownerId ? state.factions[target.ownerId]?.name : 'Нейтралы';
        target.ownerId = atk.attackerId;
        target.garrison = Math.max(100, Math.floor(atk.attackingTroops * 0.5));
        attacker.troops += Math.floor(atk.attackingTroops * 0.5);

        if (!attacker.isBot) {
          addLog(`⚔️ ${attacker.name} захватил ${target.name} (у ${prevOwner})!`);
        }
        state.activeAttacks.splice(i, 1);
      }
    } else {
      // Бойцов меньше или оборона сильнее: теряем бойцов и откатываем прогресс захвата
      const atkLoss = Math.max(15, Math.floor(target.garrison * 0.1));
      const defLoss = Math.max(5, Math.floor(atk.attackingTroops * 0.05));
      atk.attackingTroops -= atkLoss;
      target.garrison = Math.max(50, target.garrison - defLoss);
      atk.capturePct = Math.max(0, atk.capturePct - 4.5);

      // Поражение в сражении: все бойцы наступления полегли или прогресс обнулился при нехватке сил
      if (atk.attackingTroops <= 0 || (atk.capturePct <= 0 && atk.attackingTroops < target.garrison * 0.5)) {
        if (!attacker.isBot) {
          addLog(`💀 Поражение в бою за ${target.name}: не хватило бойцов против обороны (${target.garrison})!`);
        }
        state.activeAttacks.splice(i, 1);
      }
    }
  }

  // 3. Действия ботов
  if (state._tickCounter % 4 === 0 && Math.random() < 0.65) {
    const bots = Object.values(state.factions).filter(f => f.isBot && (ownedCounts[f.id] || 0) > 0);
    if (bots.length > 0) {
      const bot = bots[Math.floor(Math.random() * bots.length)];
      if (bot.troops > 500) {
        const botLands = Object.values(state.territories).filter(t => t.ownerId === bot.id);
        const candidates = new Set();
        botLands.forEach(t => {
          t.neighbors.forEach(nIso => {
            if (state.territories[nIso]?.ownerId !== bot.id) candidates.add(nIso);
          });
        });
        if (candidates.size === 0 && factionHasSeaAccess(bot.id)) {
          Object.values(state.territories).forEach(t => {
            if (t.coastal && t.ownerId !== bot.id) candidates.add(t.iso);
          });
        }
        const list = Array.from(candidates);
        if (list.length > 0) {
          launchAttack(bot.id, list[Math.floor(Math.random() * list.length)], 0.35);
        }
      }
    }
  }

  // 4. Победа при захвате 80% стран
  const totalCountries = Object.keys(state.territories).length;
  for (const [fId, cnt] of Object.entries(ownedCounts)) {
    if (cnt / totalCountries >= 0.8) {
      const winFaction = state.factions[fId];
      state.phase = 'ENDED';
      state.winner = { name: winFaction.name, pct: Math.round((cnt / totalCountries) * 100) };
      addLog(`🏆 ПОБЕДА! ${winFaction.name} захватил ${state.winner.pct}% карты!`);
      break;
    }
  }

  io.emit('stateUpdate', state);
}, 250);

io.on('connection', (socket) => {
  const playerIdx = Object.values(state.factions).filter(f => !f.isBot).length;
  const pColor = PLAYER_COLORS[playerIdx % PLAYER_COLORS.length];

  state.factions[socket.id] = {
    id: socket.id,
    name: `Игрок ${playerIdx + 1}`,
    color: pColor,
    isBot: false,
    troops: 1500
  };

  socket.emit('playerInit', { playerId: socket.id, state });
  io.emit('stateUpdate', state);

  socket.on('chooseSpawn', (iso) => {
    const terr = state.territories[iso];
    const me = state.factions[socket.id];
    if (!terr || !me) return;

    if (state.phase !== 'SPAWN') {
      socket.emit('toast', 'Время выбора страны (15с) уже вышло!');
      return;
    }
    if (terr.ownerId && terr.ownerId !== socket.id) {
      socket.emit('toast', 'Эта страна уже занята!');
      return;
    }

    Object.values(state.territories).forEach(t => {
      if (t.ownerId === socket.id) {
        t.ownerId = null;
        t.garrison = 250;
      }
    });

    terr.ownerId = socket.id;
    terr.garrison = 800;
    socket.emit('toast', `Точка появления: ${terr.name}`);
    io.emit('stateUpdate', state);
  });

  socket.on('attackCountry', ({ targetIso, ratio }) => {
    if (state.phase !== 'PLAYING') {
      socket.emit('toast', 'Дождитесь окончания 15-секундного отсчёта!');
      return;
    }
    const res = launchAttack(socket.id, targetIso, ratio);
    if (!res.ok) socket.emit('toast', res.msg);
    io.emit('stateUpdate', state);
  });

  socket.on('newRound', () => {
    const oldPlayers = Object.values(state.factions).filter(f => !f.isBot);
    state = createNewMatch();
    oldPlayers.forEach(p => {
      state.factions[p.id] = { ...p, troops: 1500 };
    });
    io.emit('stateUpdate', state);
  });

  socket.on('disconnect', () => {
    delete state.factions[socket.id];
    io.emit('stateUpdate', state);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on ${PORT}`));
