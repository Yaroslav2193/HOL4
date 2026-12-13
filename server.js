const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const {
  createRoWorldState,
  tickRoWorld,
  deployTroops,
  constructBuilding,
  attackTerritory,
  createOrJoinAlliance,
  leaveAlliance,
  getWorldControlStats
} = require('./game/roworldEngine');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

let state = createRoWorldState();

function broadcastState() {
  const stats = getWorldControlStats(state);
  io.emit('worldState', { state, worldStats: stats });
}

setInterval(() => {
  tickRoWorld(state);
  broadcastState();
}, 1000);

io.on('connection', (socket) => {
  state.players[socket.id] = { countryCode: 'RUS', joinedAt: Date.now() };
  socket.emit('assignedCountry', 'RUS');
  broadcastState();

  socket.on('chooseCountry', (countryCode) => {
    if (!state.countries[countryCode]) return;
    state.players[socket.id] = { countryCode, joinedAt: Date.now() };
    socket.emit('assignedCountry', countryCode);
    broadcastState();
  });

  socket.on('togglePause', () => {
    state.paused = !state.paused;
    broadcastState();
  });

  socket.on('setSpeed', (spd) => {
    if ([1, 2, 3].includes(Number(spd))) {
      state.speed = Number(spd);
      broadcastState();
    }
  });

  socket.on('deploy', ({ territoryId, amount }) => {
    const p = state.players[socket.id];
    if (!p) return;
    const res = deployTroops(state, p.countryCode, territoryId, amount);
    if (!res.ok) socket.emit('notice', res.reason);
    broadcastState();
  });

  socket.on('build', ({ territoryId, buildingType }) => {
    const p = state.players[socket.id];
    if (!p) return;
    const res = constructBuilding(state, p.countryCode, territoryId, buildingType);
    if (!res.ok) socket.emit('notice', res.reason);
    broadcastState();
  });

  socket.on('attack', ({ fromId, toId }) => {
    const p = state.players[socket.id];
    if (!p) return;
    const res = attackTerritory(state, p.countryCode, fromId, toId);
    if (!res.ok) socket.emit('notice', res.reason);
    broadcastState();
  });

  socket.on('allianceAction', ({ mode, payload }) => {
    const p = state.players[socket.id];
    if (!p) return;
    if (mode === 'createOrJoin') {
      createOrJoinAlliance(state, p.countryCode, payload);
    } else if (mode === 'leave') {
      leaveAlliance(state, p.countryCode);
    }
    broadcastState();
  });

  socket.on('restartMatch', () => {
    const savedPlayers = {};
    for (const [sid, info] of Object.entries(state.players)) {
      savedPlayers[sid] = info;
    }
    state = createRoWorldState();
    state.players = savedPlayers;
    broadcastState();
  });

  socket.on('disconnect', () => {
    delete state.players[socket.id];
    broadcastState();
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`RoWorld Exact Clone running on ${PORT}`));
