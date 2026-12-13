function processDivisionsAndCombat(state, areAtWar, logFn) {
  for (const div of state.divisions) {
    if (!div.movingTo) {
      // Восстановление организации на месте
      if (div.org < div.maxOrg) {
        div.org = Math.min(div.maxOrg, div.org + 0.35);
      }
      if (div.str < 100) {
        div.str = Math.min(100, div.str + 0.15);
      }
      continue;
    }

    const targetReg = state.regions[div.movingTo];
    if (!targetReg) {
      div.movingTo = null;
      div.progress = 0;
      continue;
    }

    const isFriendly = targetReg.owner === div.owner;
    const isEnemy = areAtWar(state, div.owner, targetReg.owner);

    if (!isFriendly && !isEnemy) {
      div.movingTo = null;
      div.progress = 0;
      continue;
    }

    const defenders = state.divisions.filter(
      d => d.region === div.movingTo && areAtWar(state, div.owner, d.owner)
    );

    if (defenders.length > 0) {
      // Активный бой: атакующий бьёт по защитникам
      const fortMult = 1 + (targetReg.forts || 0) * 0.14;
      const focusBonus = state.countries[div.owner]?.completedFocuses?.includes('f_armor_doct') ? 1.05 : 1.0;

      for (const def of defenders) {
        const effectiveDef = def.def * fortMult;
        const atkAdvantage = Math.max(0.25, (div.atk * focusBonus) / Math.max(1, effectiveDef * 0.85));

        def.org -= 1.45 * atkAdvantage;
        def.str -= 0.28 * atkAdvantage;

        const counterDmg = Math.max(0.2, effectiveDef / Math.max(1, (div.breakthrough || 10) * 1.1));
        div.org -= 0.95 * counterDmg;
        div.str -= 0.18 * counterDmg;

        if (def.org <= 0) {
          // Ищем соседний дружественный регион для отступления
          const retreatReg = targetReg.neighbors.find(nId => {
            const nr = state.regions[nId];
            return nr && nr.owner === def.owner && !state.divisions.some(ed => ed.region === nId && areAtWar(state, def.owner, ed.owner));
          });

          if (retreatReg) {
            def.region = retreatReg;
            def.org = Math.round(def.maxOrg * 0.25);
            def.movingTo = null;
            def.progress = 0;
            logFn(`${def.name} отступает в регион ${state.regions[retreatReg].name}.`);
          } else {
            def.str = 0;
            logFn(`КОТЁЛ! Дивизия «${def.name}» окружена и уничтожена в регионе ${targetReg.name}!`);
          }
        }
      }
    } else {
      // Свободное продвижение в регион
      div.progress += 2.1 * (div.speed || 1.0);
      if (div.progress >= 100) {
        const prevRegionId = div.region;
        div.region = div.movingTo;
        div.movingTo = null;
        div.progress = 0;

        if (isEnemy) {
          const prevOwner = targetReg.owner;
          targetReg.owner = div.owner;
          logFn(`${state.countries[div.owner].name} занимает регион ${targetReg.name} (бывший владелец: ${state.countries[prevOwner]?.name || prevOwner}).`);

          // Если в регионе остались вражеские дивизии без путей отхода — добиваем
          state.divisions.forEach(d => {
            if (d.region === targetReg.id && areAtWar(state, div.owner, d.owner)) {
              const escapeReg = targetReg.neighbors.find(nId => state.regions[nId]?.owner === d.owner);
              if (escapeReg) {
                d.region = escapeReg;
                d.org = Math.round(d.maxOrg * 0.2);
                d.movingTo = null;
              } else {
                d.str = 0;
              }
            }
          });
        } else if (prevRegionId !== div.region) {
          // Небольшой штраф организации при передислокации
          div.org = Math.max(20, div.org - 4);
        }
      }
    }
  }

  state.divisions = state.divisions.filter(d => d.str > 0);
}

module.exports = { processDivisionsAndCombat };
