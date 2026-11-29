/* barrera.js
   Mecánicas nuevas del motor (las usa Secre Swallowtail, pero sirven para cualquier personaje).

   ESTADOS
     [Barrera]            ES el escudo normal del juego (personaje.shield), pero con duración: cada
                          Barrera suma su cantidad al escudo y, pasados sus turnos, se quita lo que
                          quede de ella. Se apunta en personaje.shieldGrants = [{ amount, remaining }].
                          Lo que el daño se come del escudo se descuenta primero de las Barreras.
     Silencio total       El personaje solo puede usar su ataque básico (la 1ª habilidad de su lista).
     Inmunidad a Barrera  No puede ganar escudo/[Barrera] mientras dure (ni de sus propias habilidades).
     Sealing Magic        Al recibir daño, gana una [Barrera] igual al daño recibido (pct) durante
                          `barrierDuration` turnos. Al terminar el efecto recupera `heal` de su vida máxima.

   EFECTOS DE HABILIDAD (se ponen en effect / effects de la habilidad en personajes.js)
     { type:'sealingMagic', pct:1, heal:0.5, duration:2, barrierDuration:2 }
                         Apoyo. Se aplica a TODOS los aliados vivos (la habilidad lleva aoe:true).
     { type:'silence', duration:2 }
                         Apoyo. Silencio total al enemigo activo.
     { type:'counterHighestAtk', duration:2 }
                         Apoyo. Contraataque al aliado vivo con más ATK efectivo.
     { type:'barrierImmunity', duration:2 }
                         Ataque. El objetivo golpeado no puede recibir [Barrera].
     { type:'cdRestore', amount:1 }
                         Ataque. Un aliado aleatorio (distinto del lanzador) con habilidades en
                         enfriamiento recupera `amount` turno(s) en la que más le falte.

   PASIVA (campo passive de la ficha)
     { type:'teamBarrier', name:'…', desc:'…', percent:0.2, duration:2 }
                         Al empezar un turno de su equipo con ella de titular en combate, todos los
                         aliados vivos ganan una [Barrera] de `percent` de sus PS máximos.

   Cómo funciona: envuelve applyDamage, applyEffect, resolveMove, aiScoreMove, updateArena,
   renderMovesArea, startTurnActions y processEndOfTurnEffects. No toca game.js.
   Debe cargarse DESPUÉS de game.js y pasivas.js (y antes de i18n.js).
*/
(function () {
  'use strict';

  const enemyOf = key => key === 'p1' ? 'p2' : 'p1';
  const CUSTOM_SUPPORT = new Set(['sealingMagic', 'silence', 'counterHighestAtk']);
  const inBattle = () => typeof state !== 'undefined' && state && state.phase === 'battle';
  const grantsOf = ch => (ch && Array.isArray(ch.shieldGrants)) ? ch.shieldGrants : [];
  const effectsOfMove = m => (typeof getMoveEffects === 'function') ? getMoveEffects(m) : [];
  const basicOf = ch => (ch && ch.moves && ch.moves[0]) || null;
  const isSilenced = ch => !!ch && ch.silenced > 0;

  /* ---------- [Barrera] = escudo con duración ---------- */
  function addBarrier(src, ch, amount, duration, label) {
    amount = Math.round(Number(amount) || 0);
    if (!ch || ch.hp <= 0 || amount <= 0) return 0;
    if (ch.barrierImmune > 0) {
      log(`🚫 ${ch.name} es inmune a [Barrera]: no puede recibir escudo.`);
      return 0;
    }
    const dur = Math.max(1, Number(duration) || 2);
    ch.shield = (ch.shield || 0) + amount;
    if (!Array.isArray(ch.shieldGrants)) ch.shieldGrants = [];
    ch.shieldGrants.push({ amount, remaining: dur });
    log(`🔰 ${ch.name} recibe una Barrera de ${amount} de escudo (${dur} turnos)${label ? ' · ' + label : ''}.`);
    return amount;
  }

  // Lo que el daño se come del escudo se descuenta primero de las Barreras (las más antiguas antes).
  function consumeGrants(ch, absorbed) {
    let left = absorbed;
    for (const g of grantsOf(ch)) {
      if (left <= 0) break;
      const t = Math.min(g.amount, left);
      g.amount -= t;
      left -= t;
    }
    ch.shieldGrants = grantsOf(ch).filter(g => g.amount > 0);
  }

  /* ---------- Silencio / inmunidad ---------- */
  function applySilence(src, ch, duration) {
    if (!ch || ch.hp <= 0) return;
    ch.silenced = Math.max(ch.silenced || 0, Math.max(1, Number(duration) || 2));
    log(`🤐 ${ch.name} queda en silencio total ${ch.silenced} turnos: solo puede usar su ataque básico.`);
  }
  function applyBarrierImmunity(ch, duration) {
    if (!ch || ch.hp <= 0) return;
    ch.barrierImmune = Math.max(ch.barrierImmune || 0, Math.max(1, Number(duration) || 2));
    log(`🚫 ${ch.name} no puede recibir [Barrera] durante ${ch.barrierImmune} turnos.`);
  }

  /* ---------- Sealing Magic ---------- */
  function giveSealing(src, ch, e) {
    if (!ch || ch.hp <= 0) return;
    const dur = Math.max(1, Number(e.duration) || 2);
    const cur = ch.sealingMagic;
    if (cur) {
      cur.remaining = Math.max(cur.remaining, dur);
    } else {
      ch.sealingMagic = {
        pct: e.pct != null ? Number(e.pct) : 1,
        heal: e.heal != null ? Number(e.heal) : 0.5,
        barrierDuration: Math.max(1, Number(e.barrierDuration) || 2),
        remaining: dur,
        source: src
      };
    }
    log(`✨ ${ch.name} recibe «Sealing Magic» durante ${dur} turnos.`);
  }

  /* ---------- Efectos de apoyo propios (una sola vez por uso de la habilidad) ---------- */
  const lastUse = {};
  function firstTime(actor, move, e) {
    const k = `${state.turnCount}|${actor.id}|${move && move.id}|${e.type}`;
    if (lastUse[e.type] === k) return false;
    lastUse[e.type] = k;
    return true;
  }

  function handleSupport(actor, move, e) {
    if (!inBattle() || !actor || !firstTime(actor, move, e)) return;
    const own = getKeyOfTarget(actor);
    if (!own) return;

    if (e.type === 'sealingMagic') {
      getAliveChars(own).forEach(c => giveSealing(actor, c, e));
    } else if (e.type === 'silence') {
      const foe = getActive(enemyOf(own));
      if (foe && foe.hp > 0) applySilence(actor, foe, e.duration);
    } else if (e.type === 'counterHighestAtk') {
      const allies = getAliveChars(own);
      if (!allies.length) return;
      const best = allies.reduce((a, b) => getEffectiveStat(b, 'atk') > getEffectiveStat(a, 'atk') ? b : a);
      const dur = Math.max(1, Number(e.duration) || 2);
      if (!Array.isArray(best.specialEffects)) best.specialEffects = [];
      const ex = best.specialEffects.find(x => x.type === 'counter');
      if (ex) ex.remaining = Math.max(ex.remaining, dur);
      else best.specialEffects.push({ type: 'counter', value: 100, remaining: dur });
      log(`🛡️↩️ ${best.name} (mayor ATK del equipo) adopta una postura de contraataque durante ${dur} turnos.`);
    }
  }

  function restoreCooldown(actor, amount) {
    const own = getKeyOfTarget(actor);
    if (!own) return;
    const cands = getAliveChars(own).filter(c => c !== actor && (c.moves || []).some(m => m.cd > 0));
    if (!cands.length) { log(`⏳ ${actor.name}: ningún aliado tiene habilidades en enfriamiento.`); return; }
    const c = cands[Math.floor(gameRandom() * cands.length)];
    const mv = c.moves.filter(m => m.cd > 0).sort((a, b) => b.cd - a.cd)[0];
    mv.cd = Math.max(0, mv.cd - (Number(amount) || 1));
    log(`⏳ ${c.name}: ${mv.name} recupera ${Number(amount) || 1} turno de enfriamiento (CD ${mv.cd}).`);
  }

  /* ---------- Hooks ---------- */
  function hookDamage() {
    const _dmg = window.applyDamage;
    window.applyDamage = function (actor, target, move) {
      const hpBefore = target ? target.hp : 0;
      const shBefore = target ? (target.shield || 0) : 0;
      const r = _dmg.apply(this, arguments);
      try {
        if (target && hpBefore > 0 && inBattle()) {
          const lostHp = Math.max(0, hpBefore - target.hp);
          const shAbs = target.hp > 0 ? Math.max(0, shBefore - (target.shield || 0)) : 0;
          if (target.hp <= 0) target.shieldGrants = [];
          else if (shAbs > 0) consumeGrants(target, shAbs);
          // Sealing Magic: la Barrera vale el daño recibido (vida perdida + escudo absorbido).
          const received = lostHp + shAbs;
          const sm = target.sealingMagic;
          if (sm && received > 0 && target.hp > 0) {
            addBarrier(target, target, received * sm.pct, sm.barrierDuration, 'Sealing Magic');
          }
          // Efectos propios de habilidades de ataque.
          if (actor && move && !move._isCounter && target.hp > 0) {
            effectsOfMove(move).forEach(e => {
              if (!e) return;
              if (e.type === 'barrierImmunity') applyBarrierImmunity(target, e.duration);
              else if (e.type === 'cdRestore' && firstTime(actor, move, e)) restoreCooldown(actor, e.amount);
            });
          }
        }
      } catch (err) { console.warn('[barrera.js]', err); }
      return r;
    };
  }

  function hookApplyEffect() {
    const _ae = window.applyEffect;
    window.applyEffect = function (actor, target, move) {
      let blockShield = false, shBefore = 0;
      try {
        if (move) {
          const list = move.effect ? [move.effect] : (move.effects || []);
          list.forEach(e => { if (e && CUSTOM_SUPPORT.has(e.type)) handleSupport(actor, move, e); });
          // Inmunidad a Barrera: tampoco puede ganar escudo de habilidades de apoyo.
          if (target && target.barrierImmune > 0 && list.some(e => e && e.type === 'shield')) {
            blockShield = true; shBefore = target.shield || 0;
          }
        }
      } catch (err) { console.warn('[barrera.js]', err); }
      const r = _ae.apply(this, arguments);
      try {
        if (blockShield && (target.shield || 0) > shBefore) {
          target.shield = shBefore;
          log(`🚫 ${target.name} es inmune a [Barrera]: no puede recibir escudo.`);
        }
      } catch (err) { console.warn('[barrera.js]', err); }
      return r;
    };
  }

  /* Silencio: bloquea en el servidor de reglas (jugador, IA y multijugador). */
  function hookResolve() {
    const _res = window.resolveMove;
    window.resolveMove = function (playerKey, moveId) {
      try {
        if (inBattle() && state.turnOwner === playerKey) {
          const actor = getActive(playerKey);
          if (isSilenced(actor)) {
            const mv = (actor.moves || []).find(m => m.id === moveId);
            if (mv && mv !== basicOf(actor)) {
              alert('🤐 Tu personaje está en silencio total: solo puede usar su ataque básico.');
              return Promise.resolve();
            }
          }
        }
      } catch (err) { console.warn('[barrera.js]', err); }
      return _res.apply(this, arguments);
    };
  }

  function hookMovesArea() {
    const _render = window.renderMovesArea;
    if (typeof _render !== 'function') return;
    window.renderMovesArea = function () {
      const r = _render.apply(this, arguments);
      try {
        if (!inBattle()) return r;
        const actor = getActive(state.turnOwner);
        if (!isSilenced(actor)) return r;
        const area = document.getElementById('moves-area');
        const btns = area ? area.querySelectorAll('.move-btn') : [];
        btns.forEach((btn, i) => {
          if (actor.moves[i] && actor.moves[i] !== basicOf(actor)) {
            btn.disabled = true;
            btn.title = '🤐 Silencio total: solo puedes usar el ataque básico';
            btn.style.opacity = '.55';
          }
        });
      } catch (err) { console.warn('[barrera.js]', err); }
      return r;
    };
  }

  function hookAI() {
    const _score = window.aiScoreMove;
    if (typeof _score !== 'function') return;
    window.aiScoreMove = function (actor, move, enemy, team) {
      let s = _score.apply(this, arguments);
      try {
        if (s === -Infinity) return s;
        if (isSilenced(actor) && move !== basicOf(actor)) return -Infinity;
        const effs = effectsOfMove(move);
        const allies = (team || []).filter(c => c && c.hp > 0);
        effs.forEach(e => {
          if (!e) return;
          if (e.type === 'sealingMagic') s += allies.some(c => !c.sealingMagic) ? 40 + allies.length * 4 : -25;
          else if (e.type === 'silence') s += enemy && !isSilenced(enemy) ? 48 : -30;
          else if (e.type === 'counterHighestAtk') s += 14;
          else if (e.type === 'barrierImmunity') s += enemy && !(enemy.shield > 0) && !(enemy.sealingMagic) ? 4 : 16;
          else if (e.type === 'cdRestore') s += allies.some(c => c !== actor && (c.moves || []).some(m => m.cd > 0)) ? 14 : 0;
        });
      } catch (err) { console.warn('[barrera.js]', err); }
      return s;
    };
  }

  /* Indicadores en la ficha del personaje activo. */
  function hookArena() {
    const _ua = window.updateArena;
    window.updateArena = function () {
      const r = _ua.apply(this, arguments);
      try {
        if (!inBattle()) return r;
        ['p1', 'p2'].forEach(p => {
          const ch = getActive(p);
          const el = document.getElementById('stats-' + p);
          if (!ch || !el) return;
          const tags = [];
          if (ch.sealingMagic) tags.push(`✨ Sealing Magic(${ch.sealingMagic.remaining})`);
          if (ch.silenced > 0) tags.push(`🤐 SILENCIO(${ch.silenced})`);
          if (ch.barrierImmune > 0) tags.push(`🚫 INM. BARRERA(${ch.barrierImmune})`);
          const sm = el.querySelector('small');
          if (tags.length && sm) sm.insertAdjacentHTML('beforeend', ' · ' + tags.join(' · '));
        });
      } catch (err) { console.warn('[barrera.js]', err); }
      return r;
    };
  }

  /* Fin de turno: los estados de TODO el equipo avanzan una vez por turno de su equipo. */
  function tickTeam(key) {
    (state.teams[key] || []).forEach(ch => {
      if (!ch || ch.hp <= 0) return;
      const grants = grantsOf(ch);
      if (grants.length) {
        grants.forEach(g => { g.remaining -= 1; });
        let removed = 0;
        ch.shieldGrants = grants.filter(g => {
          if (g.remaining > 0 && g.amount > 0) return true;
          // La Barrera caduca: se quita del escudo lo que no se haya gastado.
          const take = Math.min(g.amount, ch.shield || 0);
          ch.shield = Math.max(0, (ch.shield || 0) - take);
          removed += take;
          return false;
        });
        if (removed > 0) log(`🔰 Una Barrera de ${ch.name} se disipa (-${removed} de escudo).`);
      }
      if (ch.silenced > 0) {
        ch.silenced -= 1;
        if (ch.silenced === 0) log(`🤐 ${ch.name} recupera la voz.`);
      }
      if (ch.barrierImmune > 0) {
        ch.barrierImmune -= 1;
        if (ch.barrierImmune === 0) log(`🔰 ${ch.name} vuelve a poder recibir [Barrera].`);
      }
      const sm = ch.sealingMagic;
      if (sm) {
        sm.remaining -= 1;
        if (sm.remaining <= 0) {
          ch.sealingMagic = null;
          const amount = Math.max(1, Math.round(ch.maxHp * sm.heal));
          log(`✨ Sealing Magic termina en ${ch.name}.`);
          applyHealing(sm.source || ch, ch, amount, 'Sealing Magic');
        }
      }
    });
  }

  function hookEndOfTurn() {
    const _end = window.processEndOfTurnEffects;
    window.processEndOfTurnEffects = function (target) {
      const r = _end.apply(this, arguments);
      try {
        const key = target ? getKeyOfTarget(target) : null;
        if (key && inBattle()) tickTeam(key);
      } catch (err) { console.warn('[barrera.js]', err); }
      return r;
    };
  }

  /* Pasiva teamBarrier: al empezar un turno de su equipo con ella de titular. */
  function hookTurnStart() {
    const _start = window.startTurnActions;
    window.startTurnActions = function () {
      try {
        if (inBattle()) {
          const a = getActive(state.turnOwner);
          const p = a && a.hp > 0 && a.passive && a.passive.type === 'teamBarrier' ? a.passive : null;
          if (p) {
            log(`✨ ${a.name} activa su pasiva «${p.name || 'Barrera de equipo'}».`);
            getAliveChars(state.turnOwner).forEach(c =>
              addBarrier(a, c, c.maxHp * (Number(p.percent) || 0.2), Number(p.duration) || 2, p.name));
          }
        }
      } catch (err) { console.warn('[barrera.js]', err); }
      return _start.apply(this, arguments);
    };
  }

  /* ---------- traducción ---------- */
  (window.I18N_DICTS = window.I18N_DICTS || []).push({ lang: 'en', entries: {
    'Secre Swallowtail': 'Secre Swallowtail',
    'Polvo de Escamas': 'Scale Dust',
    'Secre lanza un golpe veloz cubierto de polvo brillante. 40 % de probabilidad de reducir 4 SPD al enemigo durante 2 turnos.':
      'Secre throws a swift strike coated in glittering dust. 40% chance to lower the enemy\'s SPD by 4 for 2 turns.',
    'Sealing Magic': 'Sealing Magic',
    'Otorga a todos los aliados «Sealing Magic» durante 2 turnos: al recibir daño, ganan una [Barrera] equivalente al 100 % del daño recibido durante 2 turnos. Al terminar el efecto, recuperan HP equivalentes al 50 % de sus HP máximos.':
      'Grants all allies «Sealing Magic» for 2 turns: when they take damage, they gain a [Barrier] equal to 100% of the damage received for 2 turns. When the effect ends, they recover HP equal to 50% of their max HP.',
    'Sello de Alas': 'Wing Seal',
    'Daña al enemigo y le impide recibir [Barrera] durante 2 turnos. Restaura 1 turno de enfriamiento a un aliado aleatorio.':
      'Damages the enemy and prevents it from receiving [Barrier] for 2 turns. Restores 1 turn of cooldown to a random ally.',
    'ULTI: Mariposa del Silencio': 'ULT: Butterfly of Silence',
    'No inflige daño. Silencio total al enemigo durante 2 turnos (solo podrá usar su ataque básico) y otorga Contraataque durante 2 turnos al aliado con mayor ATK.':
      'Deals no damage. Total silence on the enemy for 2 turns (it can only use its basic attack) and grants Counterattack for 2 turns to the ally with the highest ATK.',
    'Polvo de Mariposa': 'Butterfly Dust',
    'Al comenzar un turno de su equipo con ella como titular en batalla, otorga a todos los aliados una [Barrera] equivalente al 20 % de sus PS máximos durante 2 turnos.':
      'At the start of a turn of her team while she is the active character, grants all allies a [Barrier] equal to 20% of their max HP for 2 turns.',
    '🔰 {0} recibe una Barrera de {1} de escudo ({2} turnos){3}.': '🔰 {0} gains a Barrier of {1} shield ({2} turns){3}.',
    '🔰 Una Barrera de {0} se disipa (-{1} de escudo).': '🔰 A Barrier on {0} fades away (-{1} shield).',
    '🚫 {0} es inmune a [Barrera]: no puede recibir escudo.': '🚫 {0} is immune to [Barrier]: it cannot receive shield.',
    '🚫 {0} no puede recibir [Barrera] durante {1} turnos.': '🚫 {0} cannot receive [Barrier] for {1} turns.',
    '🔰 {0} vuelve a poder recibir [Barrera].': '🔰 {0} can receive [Barrier] again.',
    '🤐 {0} queda en silencio total {1} turnos: solo puede usar su ataque básico.':
      '🤐 {0} is totally silenced for {1} turns: it can only use its basic attack.',
    '🤐 {0} recupera la voz.': '🤐 {0} can speak again.',
    '✨ {0} recibe «Sealing Magic» durante {1} turnos.': '✨ {0} gains «Sealing Magic» for {1} turns.',
    '✨ Sealing Magic termina en {0}.': '✨ Sealing Magic ends on {0}.',
    '🛡️↩️ {0} (mayor ATK del equipo) adopta una postura de contraataque durante {1} turnos.':
      '🛡️↩️ {0} (highest ATK on the team) takes a counterattack stance for {1} turns.',
    '⏳ {0}: ningún aliado tiene habilidades en enfriamiento.': '⏳ {0}: no ally has skills on cooldown.',
    '⏳ {0}: {1} recupera {2} turno de enfriamiento (CD {3}).': '⏳ {0}: {1} recovers {2} turn of cooldown (CD {3}).',
    '✨ {0} activa su pasiva «{1}».': '✨ {0} triggers its passive «{1}».',
    '🤐 Tu personaje está en silencio total: solo puede usar su ataque básico.':
      '🤐 Your character is totally silenced: it can only use its basic attack.',
    '🤐 Silencio total: solo puedes usar el ataque básico': '🤐 Total silence: you can only use the basic attack',
    '🤐 SILENCIO({0})': '🤐 SILENCE({0})',
    '🚫 INM. BARRERA({0})': '🚫 BARRIER IMM.({0})'
  } });

  window.BARRERA = { addBarrier, applySilence };

  function init() {
    const need = ['applyDamage', 'applyEffect', 'resolveMove', 'startTurnActions', 'processEndOfTurnEffects',
      'getKeyOfTarget', 'getAliveChars', 'getActive', 'applyHealing', 'getEffectiveStat'];
    if (need.some(n => typeof window[n] !== 'function')) {
      console.warn('[barrera.js] no se encontró el motor de combate; barrera/silencio desactivados');
      return;
    }
    hookDamage(); hookApplyEffect(); hookResolve(); hookMovesArea(); hookAI(); hookArena(); hookEndOfTurn(); hookTurnStart();
    console.log('[barrera.js] barrera, silencio y Sealing Magic activos');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
