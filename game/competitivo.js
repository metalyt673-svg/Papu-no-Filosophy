/* competitivo.js — Modo «Competitivo vs IA» (con baneos, 3v3).
 *
 * Reglas:
 *  - BANEOS sobre el roster COMPLETO (la rejilla y la IA pueden banear a cualquiera).
 *  - JUGADOR: solo puede elegir personajes de SU colección (Coleccion, regla 'vs_competitivo').
 *    Los demás salen con candado (lo gestiona game.js con canPlayerPick).
 *  - IA: elige entre TODOS los personajes no baneados, con una selección propia
 *    (draft por puntuación + equilibrio de roles + contra-pick), independiente de la colección
 *    del jugador y distinta del azar del VS AI normal.
 *  - DIFICULTAD superior: la IA banea con criterio, elige un equipo fuerte y en combate
 *    toma decisiones tácticas avanzadas (gestión de CDs, amenaza real, setup, remates,
 *    control prioritario y cambios de personaje inteligentes).
 *
 * No toca los demás modos: todo se activa solo si state.competitive es true
 * (lo pone startMode(..., { competitive: true })).
 * Se carga DESPUÉS de game.js y coleccion-datos.js (y de baneos.js / multijugador.js).
 */
(function () {
  'use strict';
  const W = window;

  /* ───────────── Ajustes (editables) ───────────── */
  const CONFIG = {
    minDisponiblesJugador: 3,   // la IA/jugador no pueden banear si el jugador se queda con menos de 3 propios
    banSobreColeccionJugador: 1.0,  // peso de banear algo que el jugador SÍ tiene
    banSobreResto: 0.6,             // peso de banear algo que el jugador NO tiene (sigue siendo posible)
    banTopAzar: 3,                  // la IA elige al azar entre sus N mejores baneos
    draftCandidatos: 26,            // nº de personajes mejor valorados que entran en la búsqueda del equipo
    draftRuido: 0.10,               // variación aleatoria (±10 %) para que no repita siempre el mismo equipo
    contraPick: 0.5,                // 0 = la IA no mira tu equipo al elegir; 1 = contra-pick fuerte

    // ── Dificultad / inteligencia de combate ──
    bonusRemate: 95,                // extra fuerte si el ataque mata al rival activo
    bonusPeligro: 42,               // extra para curar/escudo/invulnerable si el rival puede matarla ya
    bonusControlPeligro: 38,        // extra para aturdir/congelar/charm si el rival es muy peligroso
    bonusControlLetal: 55,          // control cuando el rival tiene un golpe letal listo
    bonusSetup: 18,                 // valor extra de buffs (atk/crit/lifesteal) cuando se puede seguir pegando
    bonusDotFresco: 16,             // priorizar DoT si el objetivo aún no lo tiene
    bonusDebuffAtk: 14,             // debuff de ataque cuando el rival pega fuerte
    bonusDebuffDef: 18,             // debuff de defensa cuando nosotros podemos explotar
    bonusPurge: 20,                 // quitar buffs del rival cuando tiene varios
    cdPenaltyPorTurno: 7,           // penalización por cada turno de CD de una habilidad no decisiva
    cdGraceKill: 0.55,              // si el movimiento mata o casi mata, se ignora gran parte de la penalización de CD
    threatHpPct: 0.38,              // umbral de amenaza relativa (daño rival / maxHp propio)
    swapMatchupBonus: 22,           // valor extra al cambiar a un personaje con mejor matchup
    swapSurvivalThreshold: 0.32     // % de HP por debajo del cual se prioriza sobrevivir
  };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));

  /* ───────────── Estado del modo ───────────── */
  function isActive() {
    return typeof state !== 'undefined' && !!state.competitive && state.mode === 'pve' &&
      !!state.bansEnabled && !state.storyMode && !state.challengeMode;
  }

  /* ───────────── Colección del jugador ───────────── */
  function playerOwns(id) {
    return !W.Coleccion || W.Coleccion.esUsable(id, 'vs_competitivo');
  }
  // Personajes propios que seguirían disponibles si se baneara `extraId`
  function ownedRemaining(extraId) {
    return CHARACTERS.filter(c => !isBanned(c.id) && c.id !== extraId && playerOwns(c.id)).length;
  }
  function banKeepsPlayerViable(id) {
    if (!playerOwns(id)) return true;
    return ownedRemaining(id) >= CONFIG.minDisponiblesJugador;
  }

  /* ───────────── Valoración de personajes ───────────── */
  const MOVE_VALUE = {   // valor aproximado de cada efecto (misma escala que la IA táctica)
    stun: 42, freeze: 48, charm: 35, fear: 27, confuse: 30, rage: 32, slow: 16, silence: 30,
    debuff: 14, accuracyDown: 12, damageOverTime: 24, healReduction: 24, purgeBuffs: 14, removeBuffs: 14,
    heal: 38, healPct: 38, healTeam: 46, selfHealPct: 30, shield: 24, invulnerable: 34, counter: 30,
    reflectDamage: 22, lifesteal: 20, critChance: 20, tempAtk: 20, tempDef: 17, tempSpd: 12, cleanse: 16,
    accuracyUp: 12, mark: 20, pierce: 18, ignoreShield: 14, cdRestore: 18
  };
  let norm = null;
  function buildNorm() {
    const range = k => {
      const a = CHARACTERS.map(c => Number(c[k]) || 0);
      return { min: Math.min(...a), max: Math.max(...a) };
    };
    norm = { hp: range('hp'), atk: range('atk'), def: range('def'), spd: range('spd') };
  }
  const n01 = (v, r) => r.max === r.min ? 0.5 : (v - r.min) / (r.max - r.min);

  function movesOf(c) { return Array.isArray(c.moves) ? c.moves : []; }
  function effectsOf(m) {
    if (Array.isArray(m.effects)) return m.effects;
    return m.effect ? [m.effect] : [];
  }

  const ratingCache = new Map();
  function rateCharacter(c) {
    if (ratingCache.has(c.id)) return ratingCache.get(c.id);
    if (!norm) buildNorm();
    // Estadísticas base (0‥100)
    const stats = 100 * (0.30 * n01(c.atk, norm.atk) + 0.25 * n01(c.def, norm.def) +
                         0.20 * n01(c.spd, norm.spd) + 0.25 * n01(c.hp, norm.hp));
    // Habilidades: daño esperado + efectos, descontando el enfriamiento
    let kit = 0;
    movesOf(c).forEach(m => {
      const cd = Number(m.baseCooldown) || 0;
      const rawPower = Number(m.power) || 0;
      // Poder desorbitado (p. ej. 6666) = habilidad con mecánica especial: valor fijo, no daño real
      const dmg = Math.min(rawPower, 60) * (m.acc != null ? Number(m.acc) : 1) * (0.5 + n01(c.atk, norm.atk));
      let fx = rawPower > 200 ? 30 : 0;
      effectsOf(m).forEach(e => {
        if (!e) return;
        const prob = e.prob != null ? Math.max(0, Math.min(1, Number(e.prob))) : 1;
        fx += (MOVE_VALUE[e.type] || 6) * prob;
      });
      kit += (dmg * 0.9 + fx) / (1 + cd * 0.35);
    });
    const r = stats + Math.min(kit, 200) * 0.45 + (c.passive ? 6 : 0);
    ratingCache.set(c.id, r);
    return r;
  }

  const SUSTAIN = ['defensor', 'sanador', 'soporte'];
  const CONTROL = ['control', 'debilitador', 'mago'];
  const hasClass = (c, list) => (c.classes || []).some(k => list.includes(k));

  /* ───────────── BANEOS de la IA (sobre el roster completo) ───────────── */
  function chooseAiBan() {
    const cands = CHARACTERS.filter(c => !isBanned(c.id) && banKeepsPlayerViable(c.id));
    if (!cands.length) return null;
    const scored = cands.map(c => ({
      c,
      score: rateCharacter(c) * (playerOwns(c.id) ? CONFIG.banSobreColeccionJugador : CONFIG.banSobreResto) *
             (0.92 + Math.random() * 0.16)
    })).sort((a, b) => b.score - a.score);
    const top = scored.slice(0, Math.max(1, CONFIG.banTopAzar));
    return top[Math.floor(Math.random() * top.length)].c.id;
  }

  /* ───────────── SELECCIÓN de equipo de la IA ───────────── */
  // Ventaja de `c` frente al equipo rival (daño que hace vs daño que recibe, y velocidad)
  function matchup(c, enemies) {
    if (!enemies.length) return 0;
    let sum = 0;
    enemies.forEach(e => {
      const dealt = (c.atk || 0) / Math.max(5, e.def || 5);
      const taken = (e.atk || 0) / Math.max(5, c.def || 5);
      sum += (dealt - taken) * 8 + ((c.spd || 0) > (e.spd || 0) ? 4 : 0);
    });
    return sum / enemies.length;
  }

  function teamBonus(team) {
    let b = 0;
    if (team.some(c => hasClass(c, SUSTAIN))) b += 14;                 // aguante / curación
    if (team.some(c => hasClass(c, CONTROL))) b += 10;                 // control o debilitación
    if (team.some(c => (c.classes || []).includes('atacante'))) b += 10;
    if (team.filter(c => hasClass(c, SUSTAIN)).length === 3) b -= 18;  // equipo sin pegada
    if (team.every(c => (c.classes || []).includes('atacante'))) b -= 12;
    const allClasses = team.map(c => (c.classes || [])[0]);
    b -= (allClasses.length - new Set(allClasses).size) * 5;           // demasiado repetido
    return b;
  }

  // Devuelve 3 personajes base (no clones) elegidos entre TODO el roster no baneado.
  function pickAiTeam(enemyTeam) {
    const pool = CHARACTERS.filter(c => !isBanned(c.id));
    if (pool.length <= 3) return pool.slice(0, 3);
    const enemies = (enemyTeam || []).filter(Boolean);
    const scored = pool.map(c => ({
      c,
      v: rateCharacter(c) * (1 + (Math.random() * 2 - 1) * CONFIG.draftRuido) +
         (CONFIG.contraPick > 0 ? matchup(c, enemies) * CONFIG.contraPick : 0)
    })).sort((a, b) => b.v - a.v).slice(0, CONFIG.draftCandidatos);

    let best = null, bestScore = -Infinity;
    for (let i = 0; i < scored.length; i++) {
      for (let j = i + 1; j < scored.length; j++) {
        for (let k = j + 1; k < scored.length; k++) {
          const team = [scored[i].c, scored[j].c, scored[k].c];
          const s = scored[i].v + scored[j].v + scored[k].v + teamBonus(team);
          if (s > bestScore) { bestScore = s; best = team; }
        }
      }
    }
    return best;
  }

  /* ───────────── Helpers de inteligencia de combate ───────────── */
  function getThreatFrom(enemy, target) {
    if (!enemy || !target || !Array.isArray(enemy.moves)) return 0;
    return Math.max(0, ...enemy.moves
      .filter(m => m.cd === 0 && m.power > 0)
      .map(m => aiEstimateDamage(enemy, target, m)));
  }

  function hasEffectType(effects, types) {
    return effects.some(e => e && types.includes(e.type));
  }

  function alreadyHasStatus(target, status) {
    return Array.isArray(target?.statusEffects) &&
      target.statusEffects.some(s => s.status === status && s.remaining > 0);
  }

  function countEnemyBuffs(enemy) {
    if (typeof countBuffs === 'function') return countBuffs(enemy);
    return Array.isArray(enemy?.tempEffects) ? enemy.tempEffects.length : 0;
  }

  /* ───────────── Parches sobre game.js (solo actúan si isActive()) ───────────── */
  function install() {
    if (W.__competitivoInstalled) return;
    W.__competitivoInstalled = true;
    const orig = {};
    ['maybeAiBan', 'commitBan', 'startBattle', 'aiScoreMove', 'aiChooseSwapIndex'].forEach(n => { orig[n] = W[n]; });

    // Baneos de la IA: roster completo, con criterio
    W.maybeAiBan = function () {
      if (!isActive()) return orig.maybeAiBan.apply(this, arguments);
      if (bansFinished()) return;
      const player = banTurnPlayer();
      if (!isAiBanner(player)) return;
      renderBanPhase();
      setTimeout(() => {
        if (!isActive() || bansFinished() || banTurnPlayer() !== player) return;
        commitBan(chooseAiBan());
      }, 1000);
    };

    // El jugador no puede banear de forma que se quede sin equipo posible
    W.commitBan = function (id) {
      if (isActive() && id !== null && !bansFinished() && banTurnPlayer() === 'p1' && !banKeepsPlayerViable(id)) {
        const w = document.getElementById('ban-wait');
        if (w) w.innerText = `⚠️ No puedes banear a ${findBaseById(id).name}: te quedarías con menos de ${CONFIG.minDisponiblesJugador} personajes de tu colección.`;
        return;
      }
      return orig.commitBan.apply(this, arguments);
    };

    // Selección de equipo de la IA (independiente de la colección y del azar del VS AI normal)
    W.startBattle = function () {
      if (isActive() && state.phase === 'select' && state.teams.p1.filter(Boolean).length === 3 &&
          state.teams.p2.filter(Boolean).length < 3) {
        const team = pickAiTeam(state.teams.p1.filter(Boolean));
        if (team && team.length === 3) {
          state.teams.p2 = team.map(cloneCharacter);
          log('🏆 La IA competitiva eligió (roster completo): ' + state.teams.p2.map(c => c.name).join(', '));
          try { renderPanel('p2'); renderSlots('p2'); } catch (e) { /* UI opcional */ }
        }
      }
      return orig.startBattle.apply(this, arguments);
    };

    // ═══════════════════════════════════════════════════════════════
    // COMBATE: IA considerablemente más inteligente
    // ═══════════════════════════════════════════════════════════════
    W.aiScoreMove = function (actor, move, enemy, team) {
      const base = orig.aiScoreMove.apply(this, arguments);
      if (!isActive() || state.phase !== 'battle' || !Number.isFinite(base) || !enemy) return base;

      let s = base;
      const effects = (typeof aiGetMoveEffects === 'function' ? aiGetMoveEffects(move) : (move.effects || []));
      const isSupport = typeof aiIsSupportMove === 'function' ? aiIsSupportMove(move) : false;
      const estimate = (!isSupport && move.power > 0) ? aiEstimateDamage(actor, enemy, move) : 0;
      const threat = getThreatFrom(enemy, actor);
      const actorHp = actor.hp + (actor.shield || 0);
      const enemyHp = enemy.hp + (enemy.shield || 0);
      const inDanger = threat >= actorHp;
      const highThreat = threat >= actor.maxHp * CONFIG.threatHpPct;
      const canKill = estimate >= enemyHp;
      const almostKill = estimate >= enemyHp * 0.85;
      const cd = Number(move.baseCooldown) || 0;

      // 1) Remate prioritario (matar al activo)
      if (canKill) {
        s += CONFIG.bonusRemate;
        // Extra si el movimiento también aplica control o debuff fuerte
        if (hasEffectType(effects, ['stun', 'freeze', 'charm', 'fear', 'damageOverTime'])) {
          s += 12;
        }
      } else if (almostKill && !isSupport) {
        s += CONFIG.bonusRemate * 0.45;
      }

      // 2) Supervivencia: protegerse cuando el rival puede matar
      if (inDanger) {
        if (hasEffectType(effects, ['heal', 'selfHealPct', 'healPct', 'shield', 'invulnerable', 'counter', 'tempDef'])) {
          s += CONFIG.bonusPeligro;
        }
        // Control duro cuando estamos a punto de morir
        if (hasEffectType(effects, ['stun', 'freeze', 'charm', 'fear'])) {
          s += CONFIG.bonusControlLetal;
        }
      } else if (highThreat) {
        if (hasEffectType(effects, ['stun', 'freeze', 'charm', 'fear', 'slow', 'accuracyDown'])) {
          s += CONFIG.bonusControlPeligro;
        }
        if (hasEffectType(effects, ['shield', 'tempDef', 'invulnerable', 'counter'])) {
          s += CONFIG.bonusPeligro * 0.55;
        }
      }

      // 3) Gestión de cooldowns: no tirar habilidades caras sin valor real
      if (cd >= 2 && !canKill && !inDanger) {
        let penalty = cd * CONFIG.cdPenaltyPorTurno;
        // Si casi mata o aporta mucho control/setup, se reduce la penalización
        if (almostKill) penalty *= (1 - CONFIG.cdGraceKill);
        else if (hasEffectType(effects, ['stun', 'freeze', 'charm', 'invulnerable'])) penalty *= 0.45;
        else if (hasEffectType(effects, ['tempAtk', 'critChance', 'lifesteal', 'damageOverTime'])) penalty *= 0.65;
        s -= penalty;
      }

      // 4) Setup ofensivo: buffs valen más si podemos seguir pegando
      if (!isSupport || hasEffectType(effects, ['tempAtk', 'critChance', 'lifesteal', 'accuracyUp', 'tempSpd'])) {
        const hasSetup = hasEffectType(effects, ['tempAtk', 'critChance', 'lifesteal', 'accuracyUp']);
        if (hasSetup && actor.hp > actor.maxHp * 0.4 && enemy.hp > enemy.maxHp * 0.25) {
          s += CONFIG.bonusSetup;
          // Aún más si el rival no tiene control listo
          if (threat < actor.maxHp * 0.25) s += 8;
        }
      }

      // 5) DoT fresco y debuffs contextuales
      effects.forEach(e => {
        if (!e) return;
        if (e.type === 'damageOverTime') {
          const st = e.status || 'dot';
          if (!alreadyHasStatus(enemy, st)) s += CONFIG.bonusDotFresco;
          else s -= 8; // ya lo tiene, menos valor
        }
        if (e.type === 'debuff') {
          if (e.stat === 'atk' && threat > actor.maxHp * 0.22) s += CONFIG.bonusDebuffAtk;
          if (e.stat === 'def' && estimate > 0) s += CONFIG.bonusDebuffDef;
        }
        if (e.type === 'purgeBuffs' || e.type === 'removeBuffs') {
          const n = countEnemyBuffs(enemy);
          if (n > 0) s += CONFIG.bonusPurge + n * 6;
        }
        if (e.type === 'healReduction' && enemy.hp < enemy.maxHp * 0.7) s += 12;
      });

      // 6) Preferir acabados limpios sobre daño innecesario cuando el rival está muy bajo
      if (!isSupport && enemy.hp / enemy.maxHp < 0.22 && estimate > 0 && !canKill) {
        // Si no mata, pero hay otra habilidad que sí, el base ya lo maneja;
        // aquí solo bajamos un poco el valor de overkill parcial
        s -= 6;
      }

      // 7) Accuracy: penalizar más los movimientos poco fiables en situaciones críticas
      if (move.acc != null && move.acc < 0.85) {
        if (inDanger || canKill) s *= 0.88;
        else s *= 0.94;
      }

      return s;
    };

    // Cambios de personaje más inteligentes
    W.aiChooseSwapIndex = function () {
      const idx = orig.aiChooseSwapIndex.apply(this, arguments);
      if (!isActive()) return idx;

      const actor = getActive('p2');
      const enemy = getActive('p1');
      const team = state.teams.p2;
      if (!actor || !enemy || !team) return idx;

      const threat = getThreatFrom(enemy, actor);
      const actorHp = actor.hp + (actor.shield || 0);
      const inLethalDanger = threat >= actorHp;
      const lowHp = actor.hp / actor.maxHp <= CONFIG.swapSurvivalThreshold;

      // Candidatos vivos
      const candidates = team
        .map((c, i) => ({ c, i }))
        .filter(x => x.c.hp > 0 && x.i !== state.activeIndex.p2);

      if (!candidates.length) return idx;

      // 1) Prioridad absoluta: escapar de golpe letal o HP crítico
      if (inLethalDanger || lowHp) {
        const safe = candidates
          .filter(x => {
            const t = getThreatFrom(enemy, x.c);
            return t < x.c.hp + (x.c.shield || 0);
          })
          .sort((a, b) => {
            // Preferir el que mejor matchup tenga + más HP relativo
            const ma = matchup(a.c, [enemy]);
            const mb = matchup(b.c, [enemy]);
            const ha = a.c.hp / a.c.maxHp;
            const hb = b.c.hp / b.c.maxHp;
            return (mb + hb * 15) - (ma + ha * 15);
          });
        if (safe.length) return safe[0].i;
      }

      // 2) Si el original ya eligió un cambio, respetarlo salvo que encontremos uno claramente mejor
      if (idx !== -1) {
        // Evaluar si hay un compañero con mucho mejor matchup y kit disponible
        const currentScore = matchup(actor, [enemy]);
        let bestAlt = null;
        let bestScore = currentScore + 8; // umbral para justificar el cambio

        for (const item of candidates) {
          if (item.c.hp / item.c.maxHp < 0.35) continue;
          const m = matchup(item.c, [enemy]);
          const available = (item.c.moves || []).filter(mv => mv.cd === 0);
          if (!available.length) continue;
          const bestMoveScore = Math.max(...available.map(mv => {
            try { return aiScoreMove(item.c, mv, enemy, team); } catch (_) { return 0; }
          }));
          const total = m * 1.2 + bestMoveScore * 0.15 + (item.c.hp / item.c.maxHp) * 10;
          if (total > bestScore) {
            bestScore = total;
            bestAlt = item.i;
          }
        }
        if (bestAlt != null) return bestAlt;
        return idx;
      }

      // 3) Cambio proactivo por ventaja de matchup / kit superior
      let bestIdx = -1;
      let bestVal = -Infinity;
      const currentBestMove = Math.max(0, ...(actor.moves || [])
        .filter(m => m.cd === 0)
        .map(m => {
          try { return aiScoreMove(actor, m, enemy, team); } catch (_) { return 0; }
        }));

      for (const item of candidates) {
        if (item.c.hp / item.c.maxHp < 0.40) continue;
        const available = (item.c.moves || []).filter(m => m.cd === 0);
        if (!available.length) continue;

        const bestForCand = Math.max(...available.map(m => {
          try { return aiScoreMove(item.c, m, enemy, team); } catch (_) { return 0; }
        }));
        const mBonus = matchup(item.c, [enemy]) * 0.8;
        const total = bestForCand + mBonus + CONFIG.swapMatchupBonus * 0.3;

        // Solo cambiar si la mejora es clara
        if (total > currentBestMove + 22 && total > bestVal) {
          bestVal = total;
          bestIdx = item.i;
        }
      }

      return bestIdx !== -1 ? bestIdx : idx;
    };
  }

  /* ───────────── Botón del menú ───────────── */
  function bindMenu() {
    const btn = document.getElementById('menu-competitivo');
    if (!btn || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => W.startMode('pve', true, { competitive: true }));
  }

  install();
  bindMenu();

  W.Competitivo = { CONFIG, isActive, rateCharacter, chooseAiBan, pickAiTeam, ownedRemaining };
})();
