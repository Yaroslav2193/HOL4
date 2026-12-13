function processDailyEconomy(state, logFn) {
  for (const c of Object.values(state.countries)) {
    c.pp = Math.min(999, c.pp + 2);
    c.manpower += Math.round(1200 + c.civFactories * 120);

    // Распределение военных заводов: 65% на пехотное снаряжение, 35% на бронетехнику
    const mil = Math.max(1, c.milFactories);
    const armorFactories = Math.floor(mil * 0.35);
    const infFactories = mil - armorFactories;

    c.equipment.infantry += infFactories * 6;
    c.equipment.armor += armorFactories * 2;
  }
}

function processFocuses(state, logFn) {
  for (const c of Object.values(state.countries)) {
    if (!c.activeFocus) continue;
    c.activeFocus.daysLeft -= 1;

    if (c.activeFocus.daysLeft <= 0) {
      const fid = c.activeFocus.id;
      c.completedFocuses = c.completedFocuses || [];
      c.completedFocuses.push(fid);
      c.activeFocus = null;

      if (fid === 'f_industry') {
        c.civFactories += 2;
        c.pp += 60;
        logFn(`${c.name} завершила фокус «Четырёхлетний план индустрии» (+2 фаб., +60 ПВ).`);
      } else if (fid === 'f_rearm') {
        c.milFactories += 2;
        c.equipment.infantry += 250;
        logFn(`${c.name} завершила фокус «Ускоренное перевооружение» (+2 воен. зав., +250 снаряд.).`);
      } else if (fid === 'f_armor_doct') {
        c.equipment.armor += 120;
        logFn(`${c.name} завершила фокус «Доктрина глубокого прорыва» (+120 бронетехн., +5% атаки).`);
      } else if (fid === 'f_mobilization') {
        c.manpower += 250000;
        c.warSupport = Math.min(100, c.warSupport + 10);
        logFn(`${c.name} провела фокус «Скрытая мобилизация» (+250k людей, +10% поддержки войны).`);
      }
    }
  }
}

function runBotAI(state, occupiedCountries, areAtWar, logFn) {
  // Раз в 3 игровых дня боты могут формировать дивизии и атаковать врагов на границе
  if (state.date.day % 3 !== 0) return;

  for (const c of Object.values(state.countries)) {
    if (occupiedCountries.has(c.code)) continue;

    // Бот нанимает пехоту, если хватает ресурсов и меньше 5 дивизий
    const myDivs = state.divisions.filter(d => d.owner === c.code);
    if (myDivs.length < 5 && c.manpower >= 10000 && c.equipment.infantry >= 45) {
      const ownReg = Object.values(state.regions).find(r => r.owner === c.code);
      if (ownReg) {
        const tpl = state.templates.infantry;
        c.manpower -= tpl.manpower;
        c.equipment.infantry -= tpl.eqInf;
        state.divisions.push({
          id: 'bot_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          owner: c.code,
          templateKey: 'infantry',
          name: `${myDivs.length + 1}. ${tpl.name}`,
          region: ownReg.id,
          org: 70,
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
      }
    }

    // Если бот в состоянии войны — двигает свободные дивизии к вражеским соседям
    for (const div of state.divisions.filter(d => d.owner === c.code && !d.movingTo && d.org > 55)) {
      const curReg = state.regions[div.region];
      if (!curReg) continue;
      const enemyNeighborId = curReg.neighbors.find(nId => {
        const nr = state.regions[nId];
        return nr && areAtWar(state, c.code, nr.owner);
      });
      if (enemyNeighborId) {
        div.movingTo = enemyNeighborId;
        div.progress = 0;
      }
    }
  }
}

module.exports = { processDailyEconomy, processFocuses, runBotAI };
