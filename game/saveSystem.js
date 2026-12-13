const fs = require('fs');
const path = require('path');

const SAVE_FILE = path.join(__dirname, '..', 'savegame.json');

function saveGame(state) {
  try {
    const serializable = { ...state, players: {} };
    fs.writeFileSync(SAVE_FILE, JSON.stringify(serializable, null, 2), 'utf8');
  } catch (err) {
    console.error('Save error:', err.message);
  }
}

function loadGame() {
  try {
    if (!fs.existsSync(SAVE_FILE)) return null;
    const raw = fs.readFileSync(SAVE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    parsed.players = {};
    return parsed;
  } catch (err) {
    console.error('Load error:', err.message);
    return null;
  }
}

function clearSave() {
  try {
    if (fs.existsSync(SAVE_FILE)) fs.unlinkSync(SAVE_FILE);
  } catch (err) {
    console.error('Clear save error:', err.message);
  }
}

module.exports = { saveGame, loadGame, clearSave };
