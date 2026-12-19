/* game.js
   Versión mejorada con:
   - Sistema de buffs corregido (múltiples buffs sin duplicación)
   - Buffs y debuffs temporales con duración real
   - Modo muerte súbita tras 70 turnos
   - Sistema de estados: stun, congelar, embelesar, miedo y ralentizar
   - Daño continuo: quemadura, veneno, sangrado y electrizado (⚡ daña a TODO el equipo enemigo)
   - Nuevos efectos: robo de vida, reflejo de daño, crítico y reducción de curación
   - IA táctica con decisiones por vida, daño, estados, buffs, debuffs y cambios gratuitos
*/

console.log('[game.js] habilidades de area corregidas (v3)');

/* Aleatoriedad del combate. En el modo Multijugador (multijugador.js) los dos
   navegadores comparten una semilla (window.__mpRng) para que todas las tiradas
   (precisión, críticos, estados...) salgan iguales en ambos. Fuera de ese modo
   usa Math.random() como siempre. */
function gameRandom(){
  return (typeof window !== 'undefined' && typeof window.__mpRng === 'function') ? window.__mpRng() : Math.random();
}
const DAMAGE_MULT = 0.7;
const BASE_CRIT_CHANCE = 0.08;
const SUDDEN_DEATH_TURN = 70;

/* Iconos de stats / buffs (carpeta items/) */
const STAT_ICON = {
  hp: 'items/stat-Max_Hp.png',
  atk: 'items/stat-Pattack.png',
  def: 'items/stat-Defense.png',
  spd: 'items/stat-Haste.png',
  shield: 'items/stat-Critresist.png',
  accuracy: 'items/stat-Accuracy.png',
  crit: 'items/stat-Critrating.png',
  critDmg: 'items/stat-Critdamage.png',
  critResist: 'items/stat-Critresist.png',
  dmgReduction: 'items/stat-Damage_Reduction_Rating.png',
  penetration: 'items/stat-Penetration.png',
  insight: 'items/stat-Insight.png',
  matk: 'items/stat-Mattack.png',
  // aliases de efectos
  tempAtk: 'items/stat-Pattack.png',
  tempDef: 'items/stat-Defense.png',
  tempSpd: 'items/stat-Haste.png',
  accuracyUp: 'items/stat-Accuracy.png',
  accuracyDown: 'items/stat-Accuracy.png',
  healReduction: 'items/stat-Max_Hp.png',
  reflectDamage: 'items/stat-Critresist.png',
  lifesteal: 'items/stat-Max_Hp.png',
  critChance: 'items/stat-Critrating.png'
};
function statIconSrc(key){
  if(key == null) return null;
  const k = String(key);
  if(STAT_ICON[k]) return STAT_ICON[k];
  const low = k.toLowerCase();
  if(STAT_ICON[low]) return STAT_ICON[low];
  // debuffs usan stat: 'atk'|'def'|'spd'
  if(low === 'attack') return STAT_ICON.atk;
  if(low === 'defense') return STAT_ICON.def;
  if(low === 'speed') return STAT_ICON.spd;
  return null;
}
function statIconHtml(key, px){
  const src = statIconSrc(key);
  if(!src) return '';
  const s = px || 14;
  return `<img class="stat-ico" src="${src}" alt="" width="${s}" height="${s}" style="width:${s}px;height:${s}px;object-fit:contain;vertical-align:-3px;margin-right:3px;display:inline-block">`;
}

const SUDDEN_DEATH_TURN_CHALLENGE = 100; // Modo Desafío (desafio.js): muerte súbita más tardía

const CLASSES = [
  { key: 'atacante', label: '🗡️ Atacante' },
  { key: 'defensor', label: '🛡️ Defensor' },
  { key: 'sanador',  label: '💊 Sanador' },
  { key: 'soporte',  label: '⚙️ Soporte' },
  { key: 'debilitador', label: '☠️ Debilitador' },
  { key: 'mago', label: '🧙‍♀️ Mago' },
  { key: 'control', label: '🤖 Control' }
];

/* ---------- Filtro de clases múltiple ----------
   Cada filtro (state.filter[p], banFilter, glossaryFilter) es null (sin filtro)
   o un array de claves de clase. Un personaje se muestra si tiene AL MENOS UNA
   de las clases elegidas. También acepta un string suelto por compatibilidad. */
function classFilterList(f){ return Array.isArray(f) ? f : (f ? [f] : []); }
function matchesClassFilter(ch, f){
  const list = classFilterList(f);
  if(!list.length) return true;
  return (ch.classes || []).some(k => list.includes(k));
}
function toggleClassInFilter(f, key){
  const list = classFilterList(f).slice();
  const i = list.indexOf(key);
  if(i === -1) list.push(key); else list.splice(i, 1);
  return list.length ? list : null;
}
function isClassActive(f, key){ return classFilterList(f).includes(key); }
function classFilterLabel(f){
  return classFilterList(f).map(k => { const c = CLASSES.find(x => x.key === k); return c ? c.label : k; }).join(', ');
}

/* CHARACTERS ahora vive en personajes/personajes.js (variable global CHARACTERS,
   cargado antes que este archivo en juego.html). */

const state = {
  teams: { p1: [], p2: [] },
  activeIndex: { p1: 0, p2: 0 },
  phase: 'select',
  turnOwner: null,
  filter: { p1: null, p2: null },
  search: { p1: '', p2: '' },   // texto del buscador por nombre
  mode: null,  // 'pvp' o 'pve'
  bansEnabled: false,          // modos con fase de baneos
  bansPerPlayer: 4,             // nº de baneos por jugador (4v4 ban = 5)
  competitive: false,          // Modo Competitivo vs IA (competitivo.js): solo con IA + baneos
  mode4v4: false,              // Modo 4v4 (modo4v4.js): 4 titulares, orden por SPD
  pvpColeccion: false,         // PvP local / Cooperativo: cada jugador solo puede usar personajes de su colección
  coleccionRegla: 'pvp_local', // regla de coleccion.js que aplica cuando pvpColeccion está activo
  bans: { p1: [], p2: [] },    // id del personaje baneado o null = baneo en blanco
  banPending: null,            // personaje marcado antes de confirmar el baneo
  banSearch: '',
  banFilter: null,
  turnCount: 0,
  suddenDeath: false,
  aiLastSwapTurn: -999,
  roundActed: { p1: false, p2: false },  // qué jugadores ya actuaron en la ronda actual
  storyMode: false,   // true durante una batalla scriptada del Modo Historia
  challengeMode: false, // true durante un combate del Modo Desafío (lo activa desafio.js)
  storyIndex: 0,       // capítulo actual del Modo Historia
  moveLock: false      // true mientras se resuelve una habilidad (evita clics repetidos)
};

/* DOM helpers */
const $ = id => document.getElementById(id);
const log = txt => { const el = $('log'); el.innerHTML = `<div>${txt}</div>` + el.innerHTML; };

function cloneCharacter(base){
  const c = JSON.parse(JSON.stringify(base));
  c.maxHp = c.hp;
  c.shield = 0;
  c.tempAtk = 0;
  c.tempDef = 0;
  c.tempSpd = 0;
  c.moves = c.moves.map(m => ({ ...m, cd: 0 }));

  // Buffs/debuffs y estados persistentes de combate.
  c.tempEffects = [];
  c.debuffEffects = [];
  c.statusEffects = [];  // burn, poison, bleed, etc.
  c.controlEffects = [];  // freeze, charm, fear, slow, etc.
  c.specialEffects = [];  // lifesteal, reflectDamage, critChance, healReduction

  // Compatibilidad con habilidades existentes que usan stun.
  c.stunned = 0;

  // Nº de veces que ha revivido en ESTA batalla (pasiva "revivir"; ver más abajo).
  c.reviveCount = 0;

  return c;
}

/* ---------------------------------------------------------------------
   PASIVA: "Revivir". Se activa sola, sin gastar turno ni botón: cualquier
   personaje puede tener en su ficha de personajes.js un campo opcional

     passive: {
       type: 'revive',
       name: 'Segunda Oportunidad',   // nombre que se muestra en el glosario
       desc: 'Texto libre para el glosario (opcional; si se omite se genera uno).',
       chance: 0.5,        // probabilidad de revivir la 1ª vez que cae a 0 HP (50%)
       decay: 0.2,         // cuánto baja esa probabilidad CADA VEZ QUE REVIVE,
                            // en puntos porcentuales (0.2 = 50%→30%→10%→0%)
       healPercent: 0.5    // % de la vida máxima con la que vuelve (por defecto 50%)
     }

   Los personajes sin este campo no se ven afectados en nada. No hace falta
   tocar personajes.js para que el motor funcione: solo hay que añadirle este
   campo a los personajes que quieras que lo tengan.
   --------------------------------------------------------------------- */
function getRevivePassive(ch){
  return (ch && ch.passive && ch.passive.type === 'revive') ? ch.passive : null;
}

// Probabilidad ACTUAL de revivir de un personaje en esta batalla, ya con el
// descuento por cada vez que ha revivido antes. Nunca baja de 0.
function currentReviveChance(ch){
  const passive = getRevivePassive(ch);
  if(!passive) return 0;
  const base = Math.max(0, Math.min(1, Number(passive.chance) != null ? Number(passive.chance) : 0.5));
  const decay = Math.max(0, Number(passive.decay) || 0);
  const used = ch.reviveCount || 0;
  return Math.max(0, base - decay * used);
}

// Se llama justo cuando la vida de un personaje acaba de llegar a 0. Si tiene
// la pasiva de revivir, tira el dado con la probabilidad actual; si sale bien,
// vuelve con parte de su vida máxima y la probabilidad baja para la próxima
// vez (si sale mal, NO cuenta como "uso": puede volver a intentarlo igual de
// fuerte la próxima vez que caiga).
function tryPassiveRevive(target){
  if(!target || target.hp > 0) return false;
  const passive = getRevivePassive(target);
  if(!passive) return false;

  const chance = currentReviveChance(target);
  if(chance <= 0) return false;

  if(gameRandom() >= chance){
    log(`💔 ${target.name} intenta activar su pasiva «${passive.name || 'Segunda Oportunidad'}», pero no revive.`);
    return false;
  }

  target.reviveCount = (target.reviveCount || 0) + 1;
  const healPercent = passive.healPercent != null ? Math.max(0, Math.min(1, Number(passive.healPercent))) : 0.5;
  target.hp = Math.max(1, Math.round(target.maxHp * healPercent));
  target.shield = 0;     // vuelve sin el escudo que tuviera antes de caer

  const nextChance = Math.round(currentReviveChance(target) * 100);
  const nextTxt = nextChance > 0 ? ` (próxima vez: ${nextChance}%)` : ' (ya no podrá volver a revivir)';
  log(`✨ ¡${target.name} activa su pasiva «${passive.name || 'Segunda Oportunidad'}» y revive con ${target.hp} HP!${nextTxt}`);
  updateArena();
  return true;
}
/* Busca un personaje por id. Además de CHARACTERS (batalla libre) también mira
   en STORY_ONLY_CHARACTERS (personajes exclusivos del Modo Historia), para que
   historia.js pueda usarlos aunque no aparezcan en los demás modos. */
function findBaseById(id){
  return CHARACTERS.find(c=>c.id===id)
      || (typeof STORY_ONLY_CHARACTERS !== 'undefined' ? STORY_ONLY_CHARACTERS.find(c=>c.id===id) : undefined);
}

function isCharInTeam(player, id){ 
  return state.teams[player].some(c=>c && c.id===id); 
}

/* =========================================================
   FASE DE BANEOS (modos "con baneos")
   4 baneos por jugador (8 en total), por turnos alternos.
   Se puede gastar un turno sin banear a nadie: "baneo en blanco".
   ========================================================= */
const BANS_PER_PLAYER_DEFAULT = 4;
function bansPerPlayer(){
  return (typeof state !== 'undefined' && state.bansPerPlayer > 0) ? state.bansPerPlayer : BANS_PER_PLAYER_DEFAULT;
}

function totalBans(){ return state.bans.p1.length + state.bans.p2.length; }
function banTurnPlayer(){ return totalBans() % 2 === 0 ? 'p1' : 'p2'; }
function bansFinished(){ return totalBans() >= bansPerPlayer() * 2; }
function isBanned(id){ return state.bans.p1.includes(id) || state.bans.p2.includes(id); }
function isAiBanner(player){ return state.mode === 'pve' && player === 'p2'; }
function bannedIds(){ return state.bans.p1.concat(state.bans.p2).filter(Boolean); }
function playerLabel(player){
  return player === 'p1' ? 'Jugador 1' : (state.mode === 'pve' ? 'IA' : 'Jugador 2');
}

/* Personajes mostrados en la rejilla de baneos (filtro de clase + búsqueda). */
function getBanCandidates(){
  let chars = banPool();
  if(state.banFilter) chars = chars.filter(c => matchesClassFilter(c, state.banFilter));
  const q = normalizeText(state.banSearch);
  if(q){
    chars = chars.filter(c => {
      const name = normalizeText(c.name);
      const classes = normalizeText((c.classes || []).join(' '));
      return name.includes(q) || classes.includes(q);
    });
  }
  return chars;
}

function startBanPhase(){
  state.bans = { p1: [], p2: [] };
  state.banPending = null;
  state.banSearch = '';
  state.banFilter = null;
  const searchInput = $('ban-search');
  if(searchInput) searchInput.value = '';
  $('ban-log').innerHTML = '';
  $('ban-phase').style.display = 'flex';
  renderBanFilters();
  renderBanPhase();
  maybeAiBan();
}

function renderBanFilters(){
  const cont = $('ban-filters');
  if(!cont) return;
  cont.innerHTML = '';
  const all = document.createElement('button');
  all.className = 'class-btn' + (state.banFilter === null ? ' active' : '');
  all.textContent = 'Ver todos';
  all.onclick = () => { state.banFilter = null; renderBanFilters(); renderBanGrid(); };
  cont.appendChild(all);
  CLASSES.forEach(c => {
    const b = document.createElement('button');
    b.className = 'class-btn' + (isClassActive(state.banFilter, c.key) ? ' active' : '');
    b.textContent = c.label;
    b.onclick = () => { state.banFilter = toggleClassInFilter(state.banFilter, c.key); renderBanFilters(); renderBanGrid(); };
    cont.appendChild(b);
  });
}

function renderBanPhase(){
  const player = banTurnPlayer();
  const done = bansFinished();
  const turnNumber = state.bans[player].length + 1;

  $('ban-turn-title').innerHTML = done
    ? '✅ Baneos completados'
    : `🚫 Turno de <span class="${player==='p1'?'ban-p1':'ban-p2'}">${playerLabel(player)}</span>`;

  const restantes = banPool().length - bannedIds().length;
  $('ban-turn-sub').innerText = done
    ? 'Pasando a la selección de personajes…'
    : `Baneo ${turnNumber} de ${bansPerPlayer()} · ${totalBans()}/${bansPerPlayer()*2} baneos usados · ${restantes} personajes disponibles`;

  renderBanSlots('p1');
  renderBanSlots('p2');
  renderBanGrid();

  const waitingAi = !done && isAiBanner(player);
  const confirmBtn = $('ban-confirm');
  const blankBtn = $('ban-blank');
  confirmBtn.disabled = done || waitingAi || !state.banPending;
  blankBtn.disabled = done || waitingAi;
  confirmBtn.innerText = state.banPending
    ? `Confirmar baneo: ${findBaseById(state.banPending).name}`
    : 'Confirmar baneo';
  $('ban-wait').innerText = waitingAi ? '🤖 La IA está eligiendo su baneo…' : '';
}

function renderBanSlots(player){
  const cont = $(`ban-${player}-slots`);
  if(!cont) return;
  cont.innerHTML = '';
  for(let i = 0; i < bansPerPlayer(); i++){
    const slot = document.createElement('div');
    slot.className = 'ban-slot';
    const entry = state.bans[player][i];
    if(entry === undefined){
      slot.classList.add('empty');
      slot.innerHTML = '<div class="small muted">—</div>';
    } else if(entry === null){
      slot.classList.add('blank');
      slot.innerHTML = '<div class="small">⬜<br>En blanco</div>';
      slot.title = 'Baneo en blanco (no se baneó a nadie)';
    } else {
      const base = findBaseById(entry);
      slot.classList.add('used');
      slot.innerHTML = `<img src="${base.img}" alt=""><span class="ban-cross">✖</span>`;
      slot.title = base.name;
    }
    cont.appendChild(slot);
  }
}

function renderBanGrid(){
  const wrap = $('ban-grid');
  if(!wrap) return;
  wrap.innerHTML = '';
  const chars = getBanCandidates();
  const done = bansFinished();
  const waitingAi = isAiBanner(banTurnPlayer());

  const counter = $('ban-count');
  if(counter){
    counter.innerText = (state.banSearch || state.banFilter)
      ? `Mostrando ${chars.length} de ${banPool().length} personajes`
      : `${banPool().length} personajes en total`;
  }

  if(chars.length === 0){
    const empty = document.createElement('div');
    empty.className = 'no-results small';
    empty.innerHTML = 'Sin resultados. Prueba con otro nombre o pulsa “Ver todos”.';
    wrap.appendChild(empty);
    return;
  }

  chars.forEach(ch => {
    const el = document.createElement('div');
    el.className = 'char';
    el.innerHTML = `<img src="${ch.img}" alt=""><strong style="display:block;margin-top:6px">${ch.name}</strong>
                    <div class="classes">${ch.classes.join(', ')}</div>`;
    if(isBanned(ch.id)){
      el.classList.add('banned');
      const badge = document.createElement('div');
      badge.className = 'ban-badge';
      badge.innerText = '🚫 Baneado';
      el.appendChild(badge);
    } else if(!done && !waitingAi){
      if(state.banPending === ch.id) el.classList.add('pending-ban');
      el.onclick = () => {
        state.banPending = (state.banPending === ch.id) ? null : ch.id;
        renderBanPhase();
      };
    } else {
      el.classList.add('locked');
    }
    wrap.appendChild(el);
  });
}

/* Registra un baneo. id = null -> baneo en blanco (gasta el turno sin banear). */
function commitBan(id){
  if(bansFinished()) return;
  const player = banTurnPlayer();
  if(id !== null && isBanned(id)) return;
  // PvP con colección: los baneos no pueden dejar menos de 3 personajes usables (nadie podría formar equipo)
  if(id !== null && state.pvpColeccion){
    const quedan = CHARACTERS.filter(c => !isBanned(c.id) && c.id !== id && canPlayerPick('p1', c.id)).length;
    if(quedan < 3){
      const w = $('ban-wait');
      if(w) w.innerText = `⚠️ No puedes banear a ${findBaseById(id).name}: quedarían menos de 3 personajes de tu colección para formar equipo.`;
      return;
    }
  }
  state.bans[player].push(id);
  state.banPending = null;

  const name = id === null ? 'baneo en blanco (no baneó a nadie)' : findBaseById(id).name;
  const line = document.createElement('div');
  line.className = 'ban-log-line';
  line.innerHTML = `<strong class="${player==='p1'?'ban-p1':'ban-p2'}">${playerLabel(player)}</strong> → ${id === null ? '⬜ ' : '🚫 '}${name}`;
  $('ban-log').prepend(line);

  renderBanPhase();

  if(bansFinished()){
    setTimeout(finishBanPhase, 900);
  } else {
    maybeAiBan();
  }
}

/* Si le toca a la IA, elige su baneo sola. */
function maybeAiBan(){
  if(bansFinished()) return;
  const player = banTurnPlayer();
  if(!isAiBanner(player)) return;
  renderBanPhase();
  setTimeout(() => {
    const pool = CHARACTERS.filter(c => !isBanned(c.id));
    if(pool.length === 0){ commitBan(null); return; }
    // La IA prioriza personajes con estadísticas altas, con algo de azar.
    const scored = pool.map(c => ({
      c,
      score: (c.atk||0) + (c.def||0) + (c.spd||0) + (c.hp||0)/10 + Math.random()*25
    })).sort((a,b) => b.score - a.score);
    const pick = scored[Math.floor(Math.random() * Math.min(6, scored.length))].c;
    commitBan(pick.id);
  }, 1000);
}

function finishBanPhase(){
  $('ban-phase').style.display = 'none';
  $('game-root').style.display = 'block';
  renderBannedBanner();
  initAll();
  log(`Baneos: ${bannedIds().map(id => findBaseById(id).name).join(', ') || 'ninguno'}.`);
}

/* Franja informativa con los personajes baneados durante la partida. */
function renderBannedBanner(){
  const banner = $('banned-banner');
  if(!banner) return;
  if(!state.bansEnabled){ banner.style.display = 'none'; return; }
  const ids = bannedIds();
  const blanks = state.bans.p1.filter(b => b === null).length + state.bans.p2.filter(b => b === null).length;
  banner.style.display = 'block';
  banner.innerHTML = `<strong>🚫 Baneados (${ids.length}):</strong> ` +
    (ids.length ? ids.map(id => findBaseById(id).name).join(' · ') : 'ninguno') +
    (blanks ? ` <span class="muted">· ${blanks} baneo(s) en blanco</span>` : '');
}

/* =========================================================
   GLOSARIO DE PERSONAJES
   Pantalla de consulta: buscador + filtro por clase + ficha
   grande con stats y las 4 habilidades de cada personaje.
   No modifica state.teams ni nada relacionado con partidas.
   ========================================================= */
state.glossarySearch = '';
state.glossaryFilter = null;

function passiveBadgeHTML(ch){
  const revive = getRevivePassive(ch);
  if(revive){
    const title = `${revive.name || 'Pasiva'}: revive con ${Math.round((revive.healPercent != null ? revive.healPercent : 0.5) * 100)}% de vida (empieza al ${Math.round((revive.chance != null ? revive.chance : 0.5) * 100)}%)`;
    return `<div class="passive-badge" title="${title.replace(/"/g,'&quot;')}">✨</div>`;
  }
  if(ch && ch.passive && ch.passive.type === 'abyssalMark'){
    const title = `${ch.passive.name || 'Marca Abisal'}: ${ch.passive.desc || 'Marca a los enemigos y detona con daño extra.'}`;
    return `<div class="passive-badge" title="${title.replace(/"/g,'&quot;')}">💜</div>`;
  }
  if(ch && ch.passive && ch.passive.type === 'dualFanMarks'){
    const title = `${ch.passive.name || 'Abanicos Gemelos'}: ${ch.passive.desc || 'Marcas Carmesí y de Muerte.'}`;
    return `<div class="passive-badge" title="${title.replace(/"/g,'&quot;')}">💮</div>`;
  }
  return '';
}

function getGlossaryCandidates(){
  let chars = CHARACTERS;
  if(state.glossaryFilter) chars = chars.filter(c => matchesClassFilter(c, state.glossaryFilter));
  const q = normalizeText(state.glossarySearch);
  if(q){
    chars = chars.filter(c => {
      const name = normalizeText(c.name);
      const classes = normalizeText((c.classes || []).join(' '));
      return name.includes(q) || classes.includes(q);
    });
  }
  return chars;
}

function openGlossary(){
  $('main-menu').style.display = 'none';
  $('glossary-screen').style.display = 'flex';
  state.glossarySearch = '';
  state.glossaryFilter = null;
  const input = $('glossary-search');
  if(input) input.value = '';
  renderGlossaryFilters();
  renderGlossaryGrid();
}

function closeGlossary(){
  $('glossary-screen').style.display = 'none';
  $('main-menu').style.display = 'flex';
}

function renderGlossaryFilters(){
  const cont = $('glossary-filters');
  if(!cont) return;
  cont.innerHTML = '';
  const all = document.createElement('button');
  all.className = 'class-btn' + (state.glossaryFilter === null ? ' active' : '');
  all.textContent = 'Ver todos';
  all.onclick = () => { state.glossaryFilter = null; renderGlossaryFilters(); renderGlossaryGrid(); };
  cont.appendChild(all);
  CLASSES.forEach(c => {
    const b = document.createElement('button');
    b.className = 'class-btn' + (isClassActive(state.glossaryFilter, c.key) ? ' active' : '');
    b.textContent = c.label;
    b.onclick = () => { state.glossaryFilter = toggleClassInFilter(state.glossaryFilter, c.key); renderGlossaryFilters(); renderGlossaryGrid(); };
    cont.appendChild(b);
  });
}

function renderGlossaryGrid(){
  const wrap = $('glossary-grid');
  if(!wrap) return;
  wrap.innerHTML = '';
  const chars = getGlossaryCandidates();

  const counter = $('glossary-count');
  if(counter){
    counter.innerText = (state.glossarySearch || state.glossaryFilter)
      ? `Mostrando ${chars.length} de ${CHARACTERS.length} personajes`
      : `${CHARACTERS.length} personajes disponibles`;
  }

  if(chars.length === 0){
    const empty = document.createElement('div');
    empty.className = 'no-results small';
    empty.innerHTML = 'Sin resultados. Prueba con otro nombre o pulsa “Ver todos”.';
    wrap.appendChild(empty);
    return;
  }

  chars.forEach(ch => {
    const el = document.createElement('div');
    const _locked = window.Coleccion && !window.Coleccion.estaDesbloqueado(ch.id);
    el.className = 'char' + (_locked ? ' col-locked' : '');
    if(_locked) el.title = window.Coleccion.motivoBloqueo(ch.id) === 'sin_banner' ? 'Bloqueado: aún no está disponible en ningún banner' : 'Bloqueado: consíguelo en los banners';
    el.innerHTML = `${_locked ? '<div class="col-lock">🔒</div>' : ''}${passiveBadgeHTML(ch)}<img src="${ch.img}" alt=""><strong style="display:block;margin-top:6px">${ch.name}</strong>
                    <div class="classes">${ch.classes.join(', ')}</div>`;
    el.onclick = () => openCharacterDetail(ch.id);
    wrap.appendChild(el);
  });
}

/* Traduce el "type" de una habilidad en una etiqueta legible y su clase de color. */
function glossaryMoveTypeLabel(move){
  const isSupportLike = move.type === 'support' ||
    (move.effect && (move.effect.type === 'heal' || move.effect.type === 'shield' || String(move.effect.type).startsWith('temp')));
  return isSupportLike ? { text: 'Apoyo', cls: 'support' } : { text: 'Ataque', cls: 'attack' };
}

function openCharacterDetail(id){
  const ch = findBaseById(id);
  if(!ch) return;

  const body = $('glossary-detail-body');

  const statsHtml = ['hp','atk','def','spd'].map(stat => `
    <div class="glossary-stat">
      <span class="stat-label">${statIconHtml(stat, 20)}${stat.toUpperCase()}</span>
      <span class="stat-value">${ch[stat]}</span>
    </div>`).join('');

  const movesHtml = (ch.moves || []).map(m => {
    const typeInfo = glossaryMoveTypeLabel(m);
    const cdText = m.baseCooldown > 0 ? `CD: ${m.baseCooldown}` : 'Sin cooldown';
    const powerText = m.power > 0 ? `Poder: ${m.power}` : 'Sin daño directo';
    const accText = `Precisión: ${Math.round((m.acc ?? 1) * 100)}%`;
    return `
      <div class="glossary-move">
        <div class="glossary-move-top">
          <span class="move-name ${typeInfo.cls}">${m.name}</span>
          <span class="small">${typeInfo.text}</span>
        </div>
        <div class="glossary-move-meta">${powerText} · ${accText} · ${cdText}</div>
        <div class="glossary-move-desc">${m.desc || ''}</div>
      </div>`;
  }).join('');

  const revivePassive = getRevivePassive(ch);
  const abyssPassive = (ch.passive && ch.passive.type === 'abyssalMark') ? ch.passive : null;
  let passiveHtml = '';
  if(revivePassive){
    passiveHtml = `
    <div class="glossary-passive">
      <h4>Pasiva</h4>
      <div class="glossary-passive-card">
        <div class="glossary-passive-top">
          <span class="passive-name">✨ ${revivePassive.name || 'Segunda Oportunidad'}</span>
        </div>
        <div class="glossary-passive-desc">${revivePassive.desc || 'Si la vida del personaje llega a 0, tiene un chance de revivir.'}</div>
        <div class="glossary-passive-meta">
          Probabilidad inicial: ${Math.round((revivePassive.chance != null ? revivePassive.chance : 0.5) * 100)}%
          · Baja ${Math.round((revivePassive.decay != null ? revivePassive.decay : 0) * 100)}% de probabilidad cada vez que revive.
          · Vuelve con ${Math.round((revivePassive.healPercent != null ? revivePassive.healPercent : 0.5) * 100)}% de su vida máxima.
        </div>
      </div>
    </div>`;
  }else if(abyssPassive){
    const bonus = Math.max(0, Number(abyssPassive.markBonus) || 0);
    passiveHtml = `
    <div class="glossary-passive">
      <h4>Pasiva</h4>
      <div class="glossary-passive-card">
        <div class="glossary-passive-top">
          <span class="passive-name">💜 ${abyssPassive.name || 'Marca Abisal'}</span>
        </div>
        <div class="glossary-passive-desc">${abyssPassive.desc || ''}</div>
        <div class="glossary-passive-meta">
          Cómo funciona:
          1) Algunas habilidades <b>aplican Marca Abisal</b> al enemigo (se ve como 💜 marca).
          2) Si atacas a un enemigo marcado, infliges <b>+${bonus} de daño extra</b> automáticamente.
          3) Habilidades como «Devoradora de Almas» suman aún más daño si hay marca <b>sin consumirla</b>.
          4) El ulti «Oscuridad Primigenia» hace un gran bonus y <b>consume</b> la marca.
          5) La marca dura varios turnos y caduca sola si no se consume.
          · Válido en 3v3 y 4v4.
        </div>
      </div>
    </div>`;
  }else if(ch.passive && ch.passive.type === 'dualFanMarks'){
    const p = ch.passive;
    passiveHtml = `
    <div class="glossary-passive">
      <h4>Pasiva</h4>
      <div class="glossary-passive-card">
        <div class="glossary-passive-top">
          <span class="passive-name">💮 ${p.name || 'Abanicos Gemelos'}</span>
        </div>
        <div class="glossary-passive-desc">${p.desc || ''}</div>
        <div class="glossary-passive-meta">
          Cómo funciona:
          1) <b>Kaerazu</b> aplica Marca Carmesí (🔴). <b>Meisen-e</b> aplica Marca de Muerte (⚫).
          2) Al atacar con una marca: +${Math.max(0, Number(p.singleBonus)||0)} daño. Con <b>ambas</b>: +${Math.max(0, Number(p.bothBonus)||0)}.
          3) <b>Infernal Torrent</b> aturde si hay Carmesí. <b>Momijigari</b> hace daño extra con ambas y las consume.
          4) <b>Twin Fans: Ukifune</b> te da velocidad e <b>invulnerabilidad</b> breve (1 turno) para entrar y salir del combo.
          · Válido en 3v3 y 4v4.
        </div>
      </div>
    </div>`;
  }

  body.innerHTML = `
    <div class="glossary-detail-header">
      <img src="${ch.img}" alt="">
      <div>
        <h3>${ch.name}</h3>
        <div class="glossary-detail-classes">${ch.classes.join(' · ')}</div>
      </div>
    </div>
    <div class="glossary-stats">${statsHtml}</div>
    ${passiveHtml}
    <div class="glossary-moves">
      <h4>Habilidades</h4>
      ${movesHtml}
    </div>`;

  $('glossary-detail').style.display = 'flex';
}

function closeCharacterDetail(){
  $('glossary-detail').style.display = 'none';
}

/* =========================================================
   MODO HISTORIA — "Papu no Filosophy"
   Encadena capítulos narrativos y batallas scriptadas (equipos
   fijos definidos en historia.js) reutilizando el motor de combate
   ya existente. El progreso (capítulo más lejano alcanzado) se
   guarda en localStorage, igual que la configuración de música.
   ========================================================= */
const STORY_PROGRESS_KEY = 'batalla-story-progress';

function loadStoryProgress(){
  try{
    const raw = localStorage.getItem(STORY_PROGRESS_KEY);
    const n = raw == null ? 0 : parseInt(raw, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }catch(e){ return 0; }
}

function saveStoryProgress(index){
  try{ localStorage.setItem(STORY_PROGRESS_KEY, String(index)); }catch(e){ /* sin permiso: se ignora */ }
}

/* --- Utilidades visuales del Modo Historia --- */

/* Detecta líneas con formato "Personaje: texto" (como las de Nicktula,
   Papudo, etc.) y las separa en nombre + texto para darles aspecto de
   guion de diálogo. El resto de líneas se tratan como narración normal. */
function formatStoryLines(lines){
  return (lines || []).map(line => {
    const match = /^([A-ZÀ-Ý0-9][\wÀ-ÿ'’.-]*(?:\s[A-ZÀ-Ý0-9][\wÀ-ÿ'’.-]*){0,3}):\s+(.+)$/.exec(line);
    if(match){
      const speaker = match[1];
      const text = match[2];
      return `<div class="story-line story-line--speech">
                <span class="story-line-speaker">${speaker}</span>
                <p class="story-line-text">${text}</p>
              </div>`;
    }
    return `<p class="story-line story-line--narration">${line}</p>`;
  }).join('');
}

/* Insignia + barra de progreso visual del capítulo actual. */
function storyProgressHTML(index, badge){
  const total = STORY_CHAPTERS.length;
  const pct = total > 0 ? Math.round(((index + 1) / total) * 100) : 0;
  return `
    <div class="story-progress">
      <div class="story-progress-top">
        ${badge ? `<span class="story-type-badge">${badge}</span>` : '<span></span>'}
        <span class="story-progress-label">Capítulo ${index + 1} / ${total}</span>
      </div>
      <div class="story-progress-bar"><i style="width:${pct}%"></i></div>
    </div>`;
}

/* Fichas con retrato de un equipo, para la vista previa de combate. */
function storyTeamChipsHTML(ids){
  return (ids || []).map(id => {
    const base = findBaseById(id) || { name: id, img: '' };
    return `<div class="story-chip">
              ${base.img ? `<img src="${base.img}" alt="">` : ''}
              <span>${base.name}</span>
            </div>`;
  }).join('');
}

function openStoryMode(){
  if(typeof STORY_CHAPTERS === 'undefined'){
    alert('No se encontró historia.js. Comprueba que el archivo esté junto a game.js y personajes.js.');
    return;
  }
  $('main-menu').style.display = 'none';
  $('story-screen').style.display = 'flex';
  if(window.playStoryDialogueMusic) window.playStoryDialogueMusic();

  const furthest = loadStoryProgress();
  if(furthest > 0 && furthest < STORY_CHAPTERS.length){
    renderStoryChoice(furthest);
  } else {
    state.storyIndex = 0;
    renderStoryStage();
  }
}

/* Pantalla intermedia: continuar desde donde lo dejó, o empezar de nuevo. */
function renderStoryChoice(furthest){
  const body = $('story-body');
  body.innerHTML = `
    <div class="story-narrative story-fade">
      <span class="story-type-badge">📖 Progreso guardado</span>
      <h3>${STORY_TITLE}</h3>
      <p class="story-line story-line--narration">Tienes progreso guardado en el capítulo ${furthest + 1} de ${STORY_CHAPTERS.length}.</p>
      <div class="story-actions">
        <button id="story-continue" class="class-btn story-btn-primary">▶ Continuar</button>
        <button id="story-restart" class="class-btn">⟲ Empezar de nuevo</button>
      </div>
    </div>`;
  $('story-continue').addEventListener('click', () => { state.storyIndex = furthest; renderStoryStage(); });
  $('story-restart').addEventListener('click', () => { state.storyIndex = 0; saveStoryProgress(0); renderStoryStage(); });
}

function closeStoryMode(){
  $('story-screen').style.display = 'none';
  $('main-menu').style.display = 'flex';
  if(window.stopAllStoryMusic) window.stopAllStoryMusic();
}

function renderStoryStage(){
  const chapter = STORY_CHAPTERS[state.storyIndex];
  const body = $('story-body');
  if(!chapter){
    body.innerHTML = `
      <div class="story-narrative story-fade">
        <span class="story-type-badge">📖 Fin de la historia</span>
        <h3>${STORY_TITLE}</h3>
        <p class="story-line story-line--narration">¡Historia completada! Gracias por jugar.</p>
        <div class="story-actions">
          <button id="story-restart-end" class="class-btn story-btn-primary">⟲ Volver a jugar</button>
        </div>
      </div>`;
    $('story-restart-end').addEventListener('click', () => { state.storyIndex = 0; saveStoryProgress(0); renderStoryStage(); });
    return;
  }

  saveStoryProgress(state.storyIndex);

  if(chapter.type === 'narrative'){
    body.innerHTML = `
      <div class="story-narrative story-fade">
        ${storyProgressHTML(state.storyIndex, '📖 Narración')}
        <h3>${chapter.title}</h3>
        ${chapter.speaker ? `<div class="story-speaker">${chapter.speaker}</div>` : ''}
        ${formatStoryLines(chapter.lines)}
        <div class="story-actions">
          <button id="story-next" class="class-btn story-btn-primary">Continuar ▶</button>
        </div>
      </div>`;
    $('story-next').addEventListener('click', () => {
      state.storyIndex += 1;
      renderStoryStage();
    });
    return;
  }

  if(chapter.type === 'battle'){
    body.innerHTML = `
      <div class="story-narrative story-fade">
        ${storyProgressHTML(state.storyIndex, '⚔ Combate')}
        <h3>${chapter.title}</h3>
        ${formatStoryLines(chapter.intro)}
        <div class="story-vs">
          <div class="story-vs-side">
            <div class="story-vs-label">Tu equipo</div>
            <div class="story-vs-chips">${storyTeamChipsHTML(chapter.heroIds)}</div>
          </div>
          <div class="story-vs-versus">VS</div>
          <div class="story-vs-side">
            <div class="story-vs-label">Rivales</div>
            <div class="story-vs-chips">${storyTeamChipsHTML(chapter.villainIds)}</div>
          </div>
        </div>
        <div class="story-actions">
          <button id="story-fight" class="class-btn story-btn-primary">Empezar combate ⚔</button>
        </div>
      </div>`;
    $('story-fight').addEventListener('click', () => startStoryBattle(chapter));
    return;
  }
}

/* Prepara y lanza una batalla scriptada del Modo Historia. */
function startStoryBattle(chapter){
  const heroes = chapter.heroIds.map(id => {
    const base = findBaseById(id);
    if(!base) console.warn('Personaje de historia no encontrado:', id);
    return base ? cloneCharacter(base) : null;
  }).filter(Boolean);

  const villains = chapter.villainIds.map(id => {
    const base = findBaseById(id);
    if(!base) console.warn('Personaje de historia no encontrado:', id);
    return base ? cloneCharacter(base) : null;
  }).filter(Boolean);

  if(heroes.length === 0 || villains.length === 0){
    alert('No se pudo preparar este combate: revisa los ids en historia.js.');
    return;
  }

  state.mode = 'pve';
  window.GAME_MODE = 'pve';
  state.bansEnabled = false;
  state.storyMode = true;
  state.teams.p1 = heroes;
  state.teams.p2 = villains;
  state.activeIndex.p1 = 0;
  state.activeIndex.p2 = 0;

  $('story-screen').style.display = 'none';
  $('game-root').style.display = 'block';
  $('p2-title').innerText = chapter.villainIds.length > 1 ? 'Rivales de la historia' : 'Rival de la historia';
  $('enemy-label').innerText = 'Rival';
  const banner = $('banned-banner');
  if(banner) banner.style.display = 'none';

  const surrenderBtn = $('story-surrender-btn');
  if(surrenderBtn) surrenderBtn.style.display = 'inline-block';
  const homeBtnStory = $('home-back');
  if(homeBtnStory) homeBtnStory.style.display = 'none';

  if(window.playStoryBattleMusic) window.playStoryBattleMusic();

  state.phase = 'battle';
  startBattle();
}

/* Permite rendirse durante una batalla del Modo Historia.
   Cuenta como una derrota: en los capítulos marcados con
   loseToProgress:true esto también hace avanzar la historia,
   ya que esas peleas están pensadas para perderse a propósito. */
function surrenderStoryBattle(){
  if(!state.storyMode || state.phase !== 'battle') return;
  if(!confirm('¿Seguro que quieres rendirte en este combate?')) return;

  state.phase = 'ended';
  $('moves-area').innerHTML = '<div class="small">🏳️ Te has rendido.</div>';
  updateTurnInfo();
  setTimeout(() => onStoryBattleEnd('lose'), 500);
}

/* Se llama cuando una batalla scriptada termina. result: 'win' | 'lose'
   (una rendición cuenta como 'lose').

   Algunos capítulos (marcados con loseToProgress:true en historia.js)
   están pensados para perderse a propósito: en esos, SOLO perder o
   rendirse hace avanzar la historia; ganar cuenta como fallo y obliga
   a reintentar. En el resto de capítulos es al revés: solo ganar
   avanza la historia, y perder (o rendirse) obliga a reintentar. */
function onStoryBattleEnd(result){
  state.storyMode = false;
  $('game-root').style.display = 'none';
  $('story-screen').style.display = 'flex';

  const surrenderBtn = $('story-surrender-btn');
  if(surrenderBtn) surrenderBtn.style.display = 'none';

  if(window.playStoryDialogueMusic) window.playStoryDialogueMusic();

  const chapter = STORY_CHAPTERS[state.storyIndex];
  const isLoseToProgress = !!chapter.loseToProgress;
  const success = isLoseToProgress ? (result === 'lose') : (result === 'win');
  const wonWhenShouldLose = isLoseToProgress && result === 'win';

  let heading, text, extraNote = '';

  if(wonWhenShouldLose){
    heading = '⚠️ Este combate hay que perderlo';
    text = [];
    extraNote = '<div class="story-note">Esta pelea está pensada para perderse a propósito. Vuelve a intentarlo y piérdela (o usa el botón 🏳️ Rendirse durante el combate) para que la historia continúe.</div>';
  } else if(success){
    heading = result === 'win' ? '✅ Victoria' : '📜 Derrota (tal y como debía pasar)';
    text = (result === 'win' ? chapter.victory : chapter.defeat) || [];
  } else {
    heading = '💀 Derrota';
    text = chapter.defeat || [];
  }

  const badge = wonWhenShouldLose ? '⚠️ Fallo' : (success ? '✅ Progreso' : '💀 Derrota');

  const body = $('story-body');
  body.innerHTML = `
    <div class="story-narrative story-fade">
      ${storyProgressHTML(state.storyIndex, badge)}
      <h3>${heading}</h3>
      ${formatStoryLines(text)}
      ${extraNote}
      <div class="story-actions">
        ${success
          ? '<button id="story-next" class="class-btn story-btn-primary">Continuar ▶</button>'
          : '<button id="story-retry" class="class-btn story-btn-primary">Reintentar combate ⚔</button>'}
      </div>
    </div>`;

  if(success){
    $('story-next').addEventListener('click', () => {
      state.storyIndex += 1;
      renderStoryStage();
    });
  } else {
    $('story-retry').addEventListener('click', () => startStoryBattle(chapter));
  }
}

/* Restricción por colección (coleccion.js). Fuera de los modos que dependen de la colección
   siempre devuelve true (no cambia nada).
     - Competitivo vs IA: solo el jugador (p1) usa su colección; los baneos y la IA, el roster completo.
     - PvP local: AMBOS jugadores (mismo dispositivo) usan la colección del jugador.
     - Cooperativo: cada jugador elige solo de SU colección (en línea, cada uno desde su dispositivo). */
function canPlayerPick(player, id){
  // Competitivo vs IA: el jugador (p1) SOLO puede usar personajes desbloqueados.
  if(state.competitive){
    if(player !== 'p1') return true;
    if(window.Coleccion && typeof window.Coleccion.estaDesbloqueado === 'function'){
      return !!window.Coleccion.estaDesbloqueado(id);
    }
    // Si Coleccion no está cargada, no permitir elegir (mejor vacío que roster completo)
    return false;
  }
  if(state.pvpColeccion && !state.storyMode && !state.challengeMode){
    if(!window.Coleccion) return true;
    return window.Coleccion.esUsable(id, state.coleccionRegla || 'pvp_local');
  }
  return true;
}

/* Personajes sobre los que se puede banear. En PvP local con colección solo cuentan los
   que se pueden usar (banear algo que nadie puede elegir sería gastar el baneo). En el
   resto de modos (incluido Competitivo) es el roster completo. */
function banPool(){
  const soloUsables = state.pvpColeccion && !(window.Coleccion && window.Coleccion.CONFIG.pvpBaneosSoloUsables === false);
  return soloUsables ? CHARACTERS.filter(c => canPlayerPick('p1', c.id)) : CHARACTERS;
}

/* Punto de entrada desde el menú principal.
   opts.competitive = true -> Modo Competitivo (solo válido contra IA y con baneos).
   opts.coleccion   = true | 'regla' -> modo restringido a los personajes de la colección
                       (true = regla 'pvp_local'; o el nombre de otra regla de coleccion.js, p. ej. 'cooperativo'). */
function startMode(mode, withBans, opts){
  state.mode = mode;
  window.GAME_MODE = mode;
  state.bansEnabled = !!withBans;
  state.bansPerPlayer = (opts && opts.bansPerPlayer > 0) ? opts.bansPerPlayer : BANS_PER_PLAYER_DEFAULT;
  state.competitive = !!(opts && opts.competitive) && mode === 'pve' && !!withBans;
  // Colección: aplica en PvP y también en PvE si se pide explícitamente (opts.coleccion).
  // El modo Competitivo usa su propia regla (state.competitive) y no necesita pvpColeccion.
  state.pvpColeccion = !!(opts && opts.coleccion) && !state.competitive;
  state.coleccionRegla = (opts && typeof opts.coleccion === 'string')
    ? opts.coleccion
    : (mode === 'pve' ? 'vs_competitivo' : 'pvp_local');
  state.bans = { p1: [], p2: [] };
  state.banPending = null;
  state.storyMode = false;
  state.mode4v4 = false;  // se reactiva en modo4v4.js si aplica
  state.moveLock = false;
  state._aiBusy = false;
  try {
    if (window.Modo4v4 && window.Modo4v4.V4) {
      window.Modo4v4.V4.active = false;
      window.Modo4v4.V4._endingTurn = false;
    }
  } catch (e) { /* ok */ }
  state.teams.p1 = [];
  state.teams.p2 = [];
  state.phase = 'select';

  // Por si una batalla anterior (p.ej. del Modo Historia) ocultó la rejilla
  // de selección de personajes, se vuelve a mostrar al empezar una partida nueva.
  const selectorRow = document.querySelector('.selector-row');
  if(selectorRow) selectorRow.style.display = '';
  const startBtnEl = $('startBtn');
  if(startBtnEl) startBtnEl.style.display = '';

  const homeBtn = $('home-back');
  if(homeBtn) homeBtn.style.display = '';
  $('main-menu').style.display = 'none';
  $('p2-title').innerText = mode === 'pve' ? 'IA (se elegirá automáticamente)' : 'Jugador 2 — Selección';
  $('enemy-label').innerText = mode === 'pve' ? 'IA' : 'Jugador 2';

  if(state.bansEnabled){
    startBanPhase();
  } else {
    $('game-root').style.display = 'block';
    renderBannedBanner();
    initAll();
  }
}

/* ---- Selection with class filter ---- */
function initSelection(){
  state.mode = window.GAME_MODE || 'pvp';
  if(state.mode === 'pve'){
    $('p2-title').innerText = 'IA (se elegirá automáticamente)';
    $('p2-info').innerText = state.competitive ? 'La IA elegirá 3 personajes de TODO el roster' : 'IA elegirá 3 personajes';
  }
  renderPanel('p1'); renderPanel('p2'); renderSlots('p1'); renderSlots('p2');
  updateStartBtn(); updateInfoText();
}

/* Normaliza texto para buscar sin importar mayúsculas ni acentos (á = a). */
function normalizeText(txt){
  return String(txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/* Devuelve los personajes visibles según filtro de clase + buscador por nombre.
   En los modos con baneos, los personajes baneados quedan fuera del pool. */
function getVisibleCharacters(player){
  let chars = CHARACTERS;
  if(state.bansEnabled) chars = chars.filter(c => !isBanned(c.id));
  // Competitivo vs IA: la rejilla del jugador SOLO muestra personajes desbloqueados.
  if(state.competitive && player === 'p1'){
    if(window.Coleccion && typeof window.Coleccion.estaDesbloqueado === 'function'){
      chars = chars.filter(c => window.Coleccion.estaDesbloqueado(c.id));
    } else {
      chars = []; // sin Coleccion no se listan todos por error
    }
  } else if(state.pvpColeccion && !state.storyMode && !state.challengeMode){
    chars = chars.filter(c => canPlayerPick(player, c.id));
  }
  if(state.filter[player]) chars = chars.filter(c => matchesClassFilter(c, state.filter[player]));
  const q = normalizeText(state.search[player]);
  if(q){
    chars = chars.filter(c => {
      const name = normalizeText(c.name);
      const classes = normalizeText((c.classes || []).join(' '));
      return name.includes(q) || classes.includes(q);
    });
  }
  return chars;
}

function renderPanel(player){
  const list = $(`${player}-list`);
  const prevInput = $(`${player}-search`);
  const hadFocus = !!prevInput && document.activeElement === prevInput;
  list.innerHTML = '';
  const ctrl = document.createElement('div');
  ctrl.style.marginBottom = '8px';
  const disableP2 = (state.mode === 'pve' && player === 'p2');
  ctrl.innerHTML = `<button class="class-btn" onclick="setFilter('${player}', null)" ${disableP2?'disabled':''}>Ver todos</button>
                    <button class="class-btn" onclick="showClassMenu('${player}')" ${disableP2?'disabled':''}>Elegir por clase</button>`;
  list.appendChild(ctrl);

  /* ---- Buscador por nombre ---- */
  const searchRow = document.createElement('div');
  searchRow.className = 'search-row';

  const icon = document.createElement('span');
  icon.className = 'search-icon';
  icon.textContent = '🔎';
  searchRow.appendChild(icon);

  const input = document.createElement('input');
  input.type = 'text';
  input.id = `${player}-search`;
  input.className = 'search-input';
  input.placeholder = 'Buscar personaje por nombre…';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.value = state.search[player] || '';
  input.disabled = disableP2;
  input.addEventListener('input', () => {
    state.search[player] = input.value;
    renderCharGrid(player);
  });
  input.addEventListener('keydown', (e) => {
    if(e.key === 'Escape'){
      state.search[player] = '';
      input.value = '';
      renderCharGrid(player);
    }
  });
  searchRow.appendChild(input);

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'search-clear';
  clearBtn.title = 'Limpiar búsqueda';
  clearBtn.textContent = '✕';
  clearBtn.disabled = disableP2;
  clearBtn.onclick = () => {
    state.search[player] = '';
    input.value = '';
    renderCharGrid(player);
    input.focus();
  };
  searchRow.appendChild(clearBtn);

  list.appendChild(searchRow);

  const counter = document.createElement('div');
  counter.className = 'search-count small';
  counter.id = `${player}-search-count`;
  list.appendChild(counter);

  const wrap = document.createElement('div');
  wrap.className = 'char-list';
  wrap.id = `${player}-grid`;
  list.appendChild(wrap);

  renderCharGrid(player);
  renderSlots(player);

  if(hadFocus && !disableP2){
    input.focus();
    const end = input.value.length;
    try { input.setSelectionRange(end, end); } catch(e){}
  }
}

/* Dibuja solo la rejilla de personajes (se usa al escribir en el buscador
   para no perder el foco del input). */
function renderCharGrid(player){
  const wrap = $(`${player}-grid`);
  if(!wrap) return;
  wrap.innerHTML = '';
  const disableP2 = (state.mode === 'pve' && player === 'p2');
  const chars = getVisibleCharacters(player);

  const counter = $(`${player}-search-count`);
  if(counter){
    const collectionMode = (state.competitive && player === 'p1') || state.pvpColeccion;
    const pool = collectionMode
      ? CHARACTERS.filter(c => canPlayerPick(player, c.id))
      : CHARACTERS;
    const total = state.bansEnabled
      ? pool.filter(c => !isBanned(c.id)).length
      : pool.length;
    counter.innerText = (state.search[player] || state.filter[player])
      ? `${state.filter[player] ? 'Clases: ' + classFilterLabel(state.filter[player]) + ' · ' : ''}Mostrando ${chars.length} de ${total} personajes`
      : `${total} personajes disponibles`;
    if(collectionMode){
      counter.innerText += ` · 🔓 solo tu colección`;
    }
  }

  if(chars.length === 0){
    const empty = document.createElement('div');
    empty.className = 'no-results small';
    empty.innerHTML = `Sin resultados para “${(state.search[player]||'').replace(/</g,'&lt;')}”.<br>Prueba con otro nombre o pulsa “Ver todos”.`;
    wrap.appendChild(empty);
    return;
  }

  chars.forEach(ch => {
    const el = document.createElement('div'); el.className='char';
    el.innerHTML = `${passiveBadgeHTML(ch)}<img src="${ch.img}" alt=""><strong style="display:block;margin-top:6px">${ch.name}</strong>
                    <div class="classes">${ch.classes.join(', ')}</div>`;
    
    const inCurrentTeam = isCharInTeam(player, ch.id);
    const pickLocked = !inCurrentTeam && !canPlayerPick(player, ch.id);   // Competitivo: fuera de tu colección
    
    if(pickLocked) {
      el.classList.add('col-locked');
      el.style.cursor = 'not-allowed';
      el.title = 'Bloqueado: en el modo Competitivo solo puedes elegir personajes de tu colección';
      const lock = document.createElement('div');
      lock.className = 'col-lock';
      lock.innerText = '🔒';
      el.appendChild(lock);
    } else if(disableP2) {
      el.style.opacity = '0.4';
      const badge = document.createElement('div'); 
      badge.style.position='absolute'; 
      badge.style.left='6px'; 
      badge.style.top='6px'; 
      badge.style.fontSize='12px'; 
      badge.className='small'; 
      badge.innerText='No disponible'; 
      el.appendChild(badge);
    } else if(inCurrentTeam) {
      const badge = document.createElement('div'); 
      badge.style.position='absolute'; 
      badge.style.left='6px'; 
      badge.style.top='6px'; 
      badge.style.fontSize='12px'; 
      badge.className='small';
      badge.style.background='rgba(124,58,237,0.8)';
      badge.style.padding='2px 6px';
      badge.style.borderRadius='4px';
      badge.innerText='En tu equipo'; 
      el.appendChild(badge);
      el.classList.add('selected');
      el.onclick = () => toggleSelectChar(player, ch.id);
    } else {
      el.onclick = () => toggleSelectChar(player, ch.id);
    }
    wrap.appendChild(el);
  });
}

function showClassMenu(player){
  const list = $(`${player}-list`); list.innerHTML='';
  CLASSES.forEach(c=>{
    const b = document.createElement('button');
    b.className = 'class-btn' + (isClassActive(state.filter[player], c.key) ? ' active' : '');
    b.textContent = c.label;
    b.onclick = () => { state.filter[player] = toggleClassInFilter(state.filter[player], c.key); showClassMenu(player); };
    list.appendChild(b);
  });
  const done = document.createElement('button'); done.className='back-btn'; done.innerText='✔ Listo'; done.onclick = ()=>{ renderPanel(player); };
  list.appendChild(done);
  const clear = document.createElement('button'); clear.className='back-btn'; clear.innerText='Limpiar selección'; clear.onclick = ()=>{ state.filter[player] = null; showClassMenu(player); };
  list.appendChild(clear);
}
function setFilter(player, cls){
  state.filter[player] = cls;
  if(cls === null) state.search[player] = '';   // "Ver todos" limpia también el buscador (y las clases)
  renderPanel(player);
}

function toggleSelectChar(player, id){
  // La rejilla de selección de personajes solo debe poder usarse durante la
  // fase de selección. Antes seguía siendo clicable durante la batalla (y en
  // el Modo Historia), permitiendo modificar el equipo a mitad de combate.
  if(state.phase !== 'select') return;
  const team = state.teams[player];
  const idx = team.findIndex(c => c && c.id === id);
  const maxTeam = 3;
  
  if(idx !== -1){ 
    removeFromTeam(player, idx);
    return;
  } else {
    /* Los huecos (null) dejados al quitar personajes se rellenan primero,
       así los demás no se mueven de su posición. */
    if(teamCount(player) >= maxTeam) return;
    if(!canPlayerPick(player, id)) return;   // Competitivo: solo tu colección
    const hole = team.findIndex(c => !c);
    const clone = cloneCharacter(findBaseById(id));
    if(hole !== -1 && hole < maxTeam) team[hole] = clone; else team.push(clone);
  }
  renderPanel('p1'); renderPanel('p2'); renderSlots('p1'); renderSlots('p2'); updateStartBtn(); updateInfoText();
}

function teamCount(player){ return state.teams[player].filter(Boolean).length; }

function removeFromTeam(player, index){
  if(state.phase !== 'select') return;
  const team = state.teams[player];
  if(index < 0 || index >= team.length) return;
  /* Se deja un hueco (null) en vez de desplazar a los demás personajes. */
  team[index] = null;
  while(team.length && !team[team.length - 1]) team.pop();
  if(!team[state.activeIndex[player]]){
    const first = team.findIndex(c => c);
    state.activeIndex[player] = first === -1 ? 0 : first;
  }
  renderPanel('p1'); renderPanel('p2'); renderSlots('p1'); renderSlots('p2'); updateStartBtn(); updateInfoText();
  if(typeof updateArena === 'function') updateArena();
}

function renderSlots(player){
  const container = $(`${player}-slots`); container.innerHTML = '';
  const team = state.teams[player];
  const maxSlots = 3;
  
  for(let i=0;i<maxSlots;i++){
    const slot = document.createElement('div'); slot.className='slot';
    if(team[i]){
      const img = document.createElement('img'); img.src = team[i].img; slot.appendChild(img);
      if(i === state.activeIndex[player]) slot.classList.add('active');
      if(team[i].hp <= 0) slot.classList.add('kod');
      slot.onclick = () => {
        if(state.phase === 'select'){
          if(team[i]) state.activeIndex[player] = i; renderSlots(player); updateArena();
        } else if(state.phase === 'battle'){
          // Solo se puede cambiar el personaje activo del propio equipo, y
          // únicamente durante el turno de ese jugador. Antes se podía pulsar
          // el banquillo de CUALQUIER equipo (incluido el rival o la IA) en
          // cualquier momento, cambiando su personaje activo sin permiso.
          if(state.turnOwner !== player) return;
          if(state.mode === 'pve' && player === 'p2') return; // la IA controla su propio equipo
          if(team[i] && i !== state.activeIndex[player] && team[i].hp > 0){ performSwap(player, i, false); }
        }
      };
      /* Botón ✕ para quitar al personaje del equipo (solo en la selección) */
      if(state.phase === 'select' && !(state.mode === 'pve' && player === 'p2')){
        slot.style.position = 'relative';
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.textContent = '✕';
        rm.title = 'Quitar del equipo';
        rm.style.cssText = 'position:absolute;top:4px;right:4px;width:22px;height:22px;padding:0;border:0;border-radius:50%;background:rgba(220,38,38,.9);color:#fff;font-size:12px;line-height:22px;cursor:pointer;z-index:2';
        rm.onclick = (e) => { e.stopPropagation(); removeFromTeam(player, i); };
        slot.appendChild(rm);
      }
    } else {
      slot.classList.add('empty'); slot.innerHTML = '<div class="small muted">Vacío</div>';
    }
    container.appendChild(slot);
  }
}

function updateStartBtn(){ 
  const maxTeam = 3;
  const ok = teamCount('p1') === maxTeam && (state.mode==='pvp' ? teamCount('p2')===maxTeam : true); 
  $('startBtn').disabled = !ok; 
}

function updateInfoText(){ 
  const maxTeam = 3;
  $('p1-info').innerText = `Seleccionados: ${teamCount('p1')}/${maxTeam}`; 
  if(state.mode === 'pve'){
    $('p2-info').innerText = state.competitive ? 'La IA elegirá 3 personajes de TODO el roster' : 'IA elegirá 3 personajes';
  } else {
    $('p2-info').innerText = `Seleccionados: ${teamCount('p2')}/${maxTeam}`;
  }
}

/* arena update */
function updateArena(){
  ['p1','p2'].forEach(p=>{
    const team = state.teams[p]; const idx = state.activeIndex[p]; const active = team[idx];
    const imgEl = $(`fighter-img-${p}`);
    const hpBarEl = $(`hpbar-${p}`);
    const hpBar = hpBarEl ? hpBarEl.querySelector('i') : null;
    const shBarEl = $(`shbar-${p}`);
    const shBar = shBarEl ? shBarEl.querySelector('i') : null;
    if(!active){
      if(imgEl) imgEl.src='';
      if(hpBar) hpBar.style.width='0%';
      if(shBarEl){ shBarEl.classList.remove('on'); if(shBar) shBar.style.width='0%'; }
      $(`stats-${p}`).innerHTML = '<small>Sin personaje</small>';
      return;
    }
    imgEl.classList.toggle('inv-glow', isInvulnerable(active));
    imgEl.src = active.img;
    const percent = Math.max(0, Math.round((active.hp / active.maxHp) * 100));
    if(hpBar) hpBar.style.width = percent + '%';
    // Barra de escudo (azul) encima de la vida; proporción respecto a maxHp
    const sh = Math.max(0, Number(active.shield) || 0);
    if(shBarEl && shBar){
      if(sh > 0 && active.maxHp > 0){
        const shPct = Math.max(0, Math.min(100, Math.round(100 * sh / active.maxHp)));
        shBar.style.width = shPct + '%';
        shBarEl.classList.add('on');
        shBarEl.title = `Escudo: ${sh}`;
      }else{
        shBar.style.width = '0%';
        shBarEl.classList.remove('on');
        shBarEl.title = '';
      }
    }
    
    let stunIndicator = active.stunned > 0 ? ` 😵 STUN(${active.stunned})` : '';
    if(active.silenced > 0) stunIndicator += ` 🤐 SILENCIO(${active.silenced})`;
    if(active.barrierImmune > 0) stunIndicator += ` 🚫 INM.BARRERA(${active.barrierImmune})`;
    const counterFx = getSpecialEffect(active, 'counter');
    if(counterFx) stunIndicator += ` ↩️ CONTRA(${counterFx.remaining})`;

    let statusIndicator = Array.isArray(active.statusEffects) && active.statusEffects.length
      ? ` · ${active.statusEffects.map(s => {
          const icon =
            s.status === 'burn' ? '🔥' :
            s.status === 'poison' ? '☠️' :
            s.status === 'bleed' ? '🩸' :
            s.status === 'electrified' ? '⚡' :
            (s.type === 'abyssalMark' || s.status === 'abyssalMark') ? '💜' :
            (s.type === 'namedMark' && s.mark === 'crimson') ? '🔴' :
            (s.type === 'namedMark' && s.mark === 'death') ? '⚫' :
            (s.type === 'namedMark') ? '💮' : '☠️';
          const lab = (s.type === 'abyssalMark' || s.status === 'abyssalMark') ? 'marca'
            : (s.type === 'namedMark' && s.mark === 'crimson') ? 'carmesí'
            : (s.type === 'namedMark' && s.mark === 'death') ? 'muerte'
            : (s.type === 'namedMark') ? (s.mark || 'marca')
            : s.status;
          return `${icon} ${lab}(${s.remaining})`;
        }).join(' ')}`
      : '';

    let controlIndicator = Array.isArray(active.controlEffects) && active.controlEffects.length
      ? ` · ${active.controlEffects.map(e => {
          const icon =
            e.type === 'freeze' ? '❄️' :
            e.type === 'charm' ? '💕' :
            e.type === 'fear' ? '😨' :
            e.type === 'slow' ? '🐌' :
            e.type === 'confuse' ? '🌀' :
            e.type === 'rage' ? '🤬' :
            e.type === 'silence' ? '🤐' : '⚠️';

          const value = e.type === 'slow' ? `-${Math.round(e.value)}% `
                      : e.type === 'confuse' ? `${Math.round(getConfuseChance(e) * 100)}% ` : '';
          const lab = e.type === 'silence' ? 'silencio' : e.type;
          return `${icon} ${value}${lab}(${e.remaining})`;
        }).join(' ')}`
      : '';

    const invFx = getSpecialEffect(active, 'invulnerable');
    const invIndicator = invFx ? ` <span class="inv-tag">🛡️✨ INVULNERABLE(${invFx.remaining})</span>` : '';

    const accMod = getAccuracyModifier(active);
    const accIndicator = accMod !== 0 ? ` · ${accMod > 0 ? '🎯+' : '👁️‍🗨️'}${accMod}% PRE` : '';

    const revivePassive = getRevivePassive(active);
    const reviveChancePct = Math.round(currentReviveChance(active) * 100);
    const reviveIndicator = revivePassive
      ? (reviveChancePct > 0 ? ` · ✨ Revivir: ${reviveChancePct}%` : ' · ✨ Revivir: agotado')
      : '';

    // Stat base: valor efectivo + delta neto vs base (buffs/debuffs ya aplicados en el total)
    const fmtStat = (key, label) => {
      const base = Number(active[key]) || 0;
      const eff = getEffectiveStat(active, key);
      const delta = eff - base;
      const deltaHtml = delta === 0
        ? ''
        : ` <span class="stat-delta ${delta > 0 ? 'up' : 'down'}">(${delta > 0 ? '+' : ''}${delta})</span>`;
      return `${statIconHtml(key, 13)}<b>${label}</b>:${eff}${deltaHtml}`;
    };

    const debuffLine = Array.isArray(active.debuffEffects) && active.debuffEffects.length
      ? active.debuffEffects.map(d =>
          `${statIconHtml(d.stat, 12)}${String(d.stat || '').toUpperCase()} -${d.value} <span class="fx-turns">(${d.remaining})</span>`
        ).join(' · ')
      : '';

    const buffLine = Array.isArray(active.tempEffects) && active.tempEffects.length
      ? active.tempEffects.map(e => {
          const key = e.type || '';
          const lab = key === 'tempAtk' ? 'ATK' : key === 'tempDef' ? 'DEF' : key === 'tempSpd' ? 'SPD' : key;
          const sign = (e.value || 0) >= 0 ? '+' : '';
          return `${statIconHtml(key, 12)}${lab} ${sign}${e.value} <span class="fx-turns">(${e.remaining})</span>`;
        }).join(' · ')
      : '';

    const otherLine = [stunIndicator, invIndicator, statusIndicator, controlIndicator, accIndicator, reviveIndicator]
      .filter(Boolean).join('').replace(/^\s*·\s*/, '');

    $(`stats-${p}`).innerHTML =
      `<div class="fx-stats">
        <div class="fx-stats-base">${statIconHtml('hp',13)}HP: ${active.hp}/${active.maxHp} · ${statIconHtml('shield',13)}Escudo: ${active.shield || 0} · ${fmtStat('atk','ATK')} · ${fmtStat('def','DEF')} · ${fmtStat('spd','SPD')}</div>
        ${debuffLine ? `<div class="fx-stats-debuffs">${debuffLine}</div>` : ''}
        ${buffLine ? `<div class="fx-stats-buffs">${buffLine}</div>` : ''}
        ${otherLine ? `<div class="fx-stats-other">${otherLine}</div>` : ''}
      </div>`;
  });
  renderSlots('p1'); renderSlots('p2'); renderMovesArea();
}

/* start battle */
/* Compara la SPD efectiva (con buffs/debuffs/ralentizar) de los activos
   de cada equipo y decide quién abre la ronda. En empate, 50/50. */
function decideRoundInitiative(){
  const c1 = getActive('p1');
  const c2 = getActive('p2');
  const s1 = c1 ? getEffectiveStat(c1, 'spd') : 0;
  const s2 = c2 ? getEffectiveStat(c2, 'spd') : 0;
  return { owner: s1 > s2 ? 'p1' : (s2 > s1 ? 'p2' : (gameRandom() < 0.5 ? 'p1' : 'p2')), s1, s2 };
}

function startBattle(){
  state.mode = window.GAME_MODE || state.mode || 'pvp';
  const maxTeam = 3;

  // Quita los huecos que pudieran quedar de la fase de selección
  state.teams.p1 = state.teams.p1.filter(Boolean);
  state.teams.p2 = state.teams.p2.filter(Boolean);

  if(state.mode === 'pve' && !state.storyMode && state.teams.p2.length < 3){
    const pool = CHARACTERS.filter(c => !state.bansEnabled || !isBanned(c.id));
    shuffleArray(pool);
    state.teams.p2 = [ cloneCharacter(pool[0]), cloneCharacter(pool[1]), cloneCharacter(pool[2]) ];
    log('IA eligió: ' + state.teams.p2.map(c=>c.name).join(', '));
    renderPanel('p2'); renderSlots('p2');
  }

  if(state.storyMode){
    if(state.teams.p1.length === 0 || state.teams.p2.length === 0){
      return alert('Error al preparar el combate de la historia.');
    }
  } else if(state.teams.p1.length !== maxTeam || state.teams.p2.length !== maxTeam) {
    return alert(`Ambos jugadores deben tener ${maxTeam} personajes.`);
  }
  
  state.phase = 'battle'; 
  state.activeIndex.p1 = 0; 
  state.activeIndex.p2 = 0;
  state.turnCount = 0;
  state.suddenDeath = false;
  // Locks residuales de partidas anteriores (evitaban que la IA o el jugador actuaran).
  state.moveLock = false;
  state._aiBusy = false;
  state._aiBusySince = 0;
  // Esta startBattle es SOLO 3v3 (el 4v4 tiene su propio startBattle envuelto).
  // Forzar limpieza del modo 4v4 residual.
  state.mode4v4 = false;
  try {
    if (window.Modo4v4 && window.Modo4v4.V4) {
      window.Modo4v4.V4.active = false;
      window.Modo4v4.V4._endingTurn = false;
    }
  } catch (e) { /* ok */ }

  // Una vez empieza la batalla, la rejilla de selección de personajes (y el
  // botón "Comenzar batalla") ya no deben estar visibles ni operativos:
  // de lo contrario se podía seguir añadiendo/quitando personajes del
  // equipo a mitad de combate y luego "reiniciar" la batalla desde cero
  // pulsando de nuevo el botón, con esos cambios aplicados.
  const selectorRow = document.querySelector('.selector-row');
  if(selectorRow) selectorRow.style.display = 'none';
  const startBtnEl = $('startBtn');
  if(startBtnEl) startBtnEl.style.display = 'none';

  state.roundActed = { p1: false, p2: false };
  const initiative = decideRoundInitiative();
  state.turnOwner = initiative.owner;
  log(`Comienza la batalla. Empieza ${(state.turnOwner==='p1'?'Jugador 1': (state.mode==='pve'?'IA':'Jugador 2'))} (SPD ${initiative.s1} vs ${initiative.s2}).`);
  
  startTurnActions(); 
  updateTurnInfo(); 
  updateArena();
  
  if(state.mode === 'pve' && state.turnOwner === 'p2') setTimeout(()=> aiTakeTurn(), 900);
}

/* start turn actions */
function startTurnActions(){
  state.turnCount++;

  // Verificar muerte súbita (el Modo Desafío la retrasa hasta el turno 100)
  const suddenDeathTurn = state.challengeMode ? SUDDEN_DEATH_TURN_CHALLENGE : SUDDEN_DEATH_TURN;
  // Modo Cooperativo (cooperativo.js): no hay muerte súbita; el jefe se enfurece con la vida.
  if(!(window.COOP_HOOK && window.COOP_HOOK.active) && state.turnCount >= suddenDeathTurn && !state.suddenDeath){
    state.suddenDeath = true;
    log('⚠️ ¡MUERTE SÚBITA ACTIVADA! Todos los personajes reciben 10 de daño por turno.');
  }

  // Aplicar daño de muerte súbita
  if(state.suddenDeath){
    ['p1','p2'].forEach(p => {
      state.teams[p].forEach(char => {
        if(char.hp > 0){
          if(isInvulnerable(char)){
            log(`🛡️✨ ${char.name} es invulnerable: la muerte súbita no le afecta.`);
            return;
          }
          const suddenDeathDmg = 10;
          const hpBefore = char.hp;

          // La muerte súbita es lo único que sí respeta el escudo:
          // el escudo absorbe el daño y solo el resto pasa a la vida.
          if(char.shield > 0){
            const absorbed = Math.min(char.shield, suddenDeathDmg);
            char.shield -= absorbed;
            const remaining = suddenDeathDmg - absorbed;
            if(remaining > 0) char.hp = Math.max(0, char.hp - remaining);
          }else{
            char.hp = Math.max(0, char.hp - suddenDeathDmg);
          }

          if(hpBefore > 0 && char.hp <= 0) tryPassiveRevive(char);
        }
      });
    });

    log(`💀 Muerte súbita: Todos reciben 10 de daño.`);
  }


  const p = state.turnOwner;
  const team = state.teams[p];

  // Si un DoT mata al personaje activo al comienzo de su turno,
  // se trae inmediatamente a otro personaje y el reemplazo conserva
  // el turno para poder actuar.
  while(true){
    const actor = getActive(p);
    if(!actor) return;

    processDamageOverTime(actor);

    if(actor.hp <= 0){
      processEndOfTurnEffects(actor);

      // Modo Cooperativo: el reemplazo sale de la reserva del MISMO jugador (cooperativo.js).
      const hookIdx = (window.COOP_HOOK && window.COOP_HOOK.active && typeof window.COOP_HOOK.pick === 'function')
        ? window.COOP_HOOK.pick(p, team) : undefined;
      const aliveIdx = hookIdx !== undefined ? hookIdx : team.findIndex(c => c.hp > 0);
      if(aliveIdx !== -1){
        state.activeIndex[p] = aliveIdx;
        log(`${p==='p1'?'Jugador 1':(state.mode==='pve'?'IA':'Jugador 2')} trae a ${team[aliveIdx].name} al combate (reemplazo inmediato).`);
        updateArena();
        continue;
      }

      checkKO();
      return;
    }

    // Los cooldowns bajan al comenzar el turno del personaje que realmente actúa.
    actor.moves.forEach(m => {
      if(m.cd > 0) m.cd = Math.max(0, m.cd - 1);
    });

    // STUN / CONGELAR
    // En 4v4 el salto de aturdidos lo resuelve modo4v4.endTurn (sin recursión).
    if(typeof state !== 'undefined' && state.mode4v4 && window.Modo4v4 && window.Modo4v4.V4 && window.Modo4v4.V4._endingTurn){
      return;
    }
    if(actor.stunned > 0){
      log(`${actor.name} está aturdido y pierde su turno.`);
      endTurn(actor);
      return;
    }

    // CONGELAR
    if(hasControlEffect(actor, 'freeze')){
      log(`❄️ ${actor.name} está congelado y pierde su turno.`);
      endTurn(actor);
      return;
    }

    // MIEDO
    const fear = getControlEffect(actor, 'fear');
    if(fear){
      const failChance = Math.max(0, Math.min(1, Number(fear.failChance) || 0.5));

      if(gameRandom() < failChance){
        log(`😨 ${actor.name} está aterrorizado y no puede actuar este turno.`);
        endTurn(actor);
        return;
      }

      log(`😨 ${actor.name} supera el miedo y consigue actuar.`);
    }

    return;
  }
}
/* render moves */
function renderMovesArea(){
  const area = $('moves-area'); area.innerHTML='';
  if(state.phase !== 'battle'){ area.innerHTML = '<div class="small">Selecciona equipos para comenzar.</div>'; return; }
  
  const owner = state.turnOwner; const actor = getActive(owner); if(!actor) return;
  const title = document.createElement('div'); 
  title.innerHTML = `<strong>${owner==='p1'?'Jugador 1':(state.mode==='pve'?'IA':'Jugador 2')} — ${actor.name} (activo)</strong>`; 
  area.appendChild(title);
  
  actor.moves.forEach(m=>{
    const btn = document.createElement('button'); btn.className='move-btn';
    const nameClass = (m.type==='support' || getMoveEffects(m).some(e => e && (e.type==='heal' || e.type==='shield' || (typeof e.type==='string' && e.type.startsWith('temp'))))) ? 'support' : 'attack';
    btn.innerHTML = `<div><span class="move-name ${nameClass}">${m.name}</span><span style="float:right" class="cooldown-badge">${m.cd>0?('CD:'+m.cd):'Listo'}</span></div><div class="move-desc">${m.desc}</div>`;
    if(m.cd>0 || actor.hp<=0 || actor.stunned > 0 || (state.mode==='pve' && owner==='p2')) btn.disabled = true;
    btn.onclick = () => onUseMove(owner, m.id);
    area.appendChild(btn);
  });
  
  const swapBtn = document.createElement('button'); 
  swapBtn.className='swap-btn'; 
  swapBtn.innerText = '🔁 Cambiar personaje (no consume turno)'; 
  swapBtn.onclick = () => openSwapModal(owner); 
  area.appendChild(swapBtn);
}

function isCharmed(target){
  return hasControlEffect(target, 'charm');
}

function chooseRandomAlive(list){
  const alive = list.filter(c => c && c.hp > 0);
  if(alive.length === 0) return null;
  return alive[Math.floor(gameRandom() * alive.length)];
}

function getNormalMoveTargets(playerKey, actor, move){
  const enemyKey = playerKey === 'p1' ? 'p2' : 'p1';

  // Embelesado: los ataques se redirigen a un aliado aleatorio.
  if(isCharmed(actor) && move.type === 'attack'){
    const allies = getAliveChars(playerKey).filter(c => c !== actor);
    const target = chooseRandomAlive(allies) || actor;

    log(`💕 ${actor.name} está embelesado y ${move.name} se dirige contra ${target.name}.`);
    return [target];
  }

  // Rabioso: todo el ataque va contra quien lo enfureció (activo o no).
  if(hasControlEffect(actor, 'rage')){
    const src = getRageSource(actor);
    if(src && getKeyOfTarget(src) === enemyKey){
      log(`🤬 ${actor.name} está bajo Burla/Rabia y ${move.name} va directo contra ${src.name}.`);
      return [src];
    }
    log(`🤬 ${actor.name} está bajo Burla/Rabia, pero quien lo provocó ya no está en combate.`);
  }

  if(move.aoe){
    // Personajes REALES vivos del equipo enemigo (no copias), para que el daño y los estados se apliquen de verdad.
    return getAliveChars(enemyKey);
  }

  const target = getActive(enemyKey);
  return target && target.hp > 0 ? [target] : [];
}

/* use move
   Envoltorio anti doble clic: onUseMove es asíncrono (espera la animación y,
   en habilidades de apoyo, el selector de objetivo), y durante esa espera el
   turno y el cooldown todavía no han cambiado. Sin este bloqueo, cada clic
   extra volvía a lanzar la habilidad completa. Solo se admite UNA acción a la
   vez; los clics repetidos se ignoran hasta que termina y el turno avanza. */
function lockMoveButtons(){
  const area = $('moves-area');
  if(area) area.querySelectorAll('button').forEach(b => { b.disabled = true; });
}

async function onUseMove(playerKey, moveId){
  if(state.moveLock) return;      // ya hay una acción en curso: ignorar clic
  state.moveLock = true;
  lockMoveButtons();              // feedback visual inmediato
  try{
    await resolveMove(playerKey, moveId);
  } finally {
    state.moveLock = false;
    // Repinta los botones con el estado real (si hubo una salida temprana o
    // un error, no se quedan bloqueados; si el turno pasó, ya estaban bien).
    if(state.phase === 'battle') renderMovesArea();
  }
}

async function resolveMove(playerKey, moveId){
  if(state.phase!=='battle') return;
  if(state.turnOwner !== playerKey) { alert('No es tu turno'); return; }

  const actor = getActive(playerKey);
  if(!actor) return;

  // Estos controles ya se resuelven normalmente al iniciar el turno,
  // pero se conserva la comprobación por seguridad.
  if(actor.stunned > 0){
    alert('Tu personaje está aturdido y no puede actuar.');
    return;
  }

  if(hasControlEffect(actor, 'freeze')){
    alert('Tu personaje está congelado y no puede actuar.');
    return;
  }

  const enemyKey = playerKey==='p1' ? 'p2' : 'p1';
  const move = actor.moves.find(m=>m.id===moveId);
  if(!move) return;

  if(move.cd>0) { alert('Habilidad en cooldown'); return; }

  await animateAttack(playerKey);
  if(state.phase !== 'battle') return;   // la batalla terminó/se abandonó durante la animación

  if(gameRandom() > getEffectiveAcc(actor, move)){
    log(`${actor.name} intentó ${move.name}... ¡Falló!`);
    if(move.baseCooldown) move.cd = move.baseCooldown;
    endTurn(actor);
    return;
  }

  // El cooldown se aplica antes de resolver los efectos: así, pase lo que pase
  // al aplicarlos, la habilidad nunca queda disponible para usarse sin límite.
  if(move.baseCooldown && move.baseCooldown > 0){
    move.cd = move.baseCooldown;
  }

  const effects = getMoveEffects(move);

  // Una habilidad de ataque nunca se convierte en buff solo porque tenga
  // un efecto secundario como robo de vida, crítico o reflejo.
  const isSupport = isSupportMove(move);

  if(isSupport){
    const targets = getAliveTeam(playerKey);
    const selfOnly = (effects.length > 0 && effects.every(e => e && (e.type === 'counter' || (e.type === 'cleanse' && e.target !== 'ally'))))
      || effects.some(e => e && e.type === 'invulnerable');   // la invulnerabilidad siempre es para el lanzador
    if(move.aoe && !selfOnly){
      // Apoyo AoE: los efectos se aplican a TODO el equipo vivo, sin selector de objetivo.
      getAliveChars(playerKey).forEach(ally => {
        effects.forEach(e =>
          applyEffect(actor, ally, { ...move, effect: e })
        );
      });
    }else{
      const chosen = selfOnly ? null : await openTargetModal(playerKey, targets);
      const targetChar = chosen == null ? actor : state.teams[playerKey][chosen];

      effects.forEach(e =>
        applyEffect(actor, targetChar, { ...move, effect: e })
      );
    }
  }else{
    // Efectos ofensivos que pertenecen al propio ataque se aplican antes
    // del golpe. Así el mismo ataque puede robar vida, aumentar crítico
    // o activar reflejo sin abrir un selector de aliados.
    effects.forEach(e => {
      if(e.type === 'lifesteal' || e.type === 'critChance' || e.type === 'reflectDamage'){
        applySpecialEffect(actor, actor, e);
      }
    });

    const targets = getNormalMoveTargets(playerKey, actor, move);

    targets.forEach(target => {
      if(move.power && move.power > 0){
        applyDamage(actor, target, move);
      }

      effects.forEach(e => {
        if(
          e.type === 'lifesteal' ||
          e.type === 'critChance' ||
          e.type === 'reflectDamage'
        ){
          return;
        }

        if(e.type === 'debuff'){
          applyDebuff(actor, target, e);
        }else if(
          e.type === 'stun' ||
          e.type === 'freeze' ||
          e.type === 'charm' ||
          e.type === 'fear' ||
          e.type === 'slow' ||
          e.type === 'confuse' ||
          e.type === 'rage' ||
          e.type === 'healReduction' ||
          e.type === 'accuracyDown' ||
          e.type === 'purgeBuffs' ||
          e.type === 'damageOverTime'
        ){
          applyStatusEffect(actor, target, e);
        }else if(e.type === 'abyssalMark'){
          applyAbyssalMark(actor, target, e.duration || 2);
        }else if(e.type === 'mark'){
          const mname = e.mark || e.markName || 'crimson';
          // Compat: mark:'true' antiguo de Selena → abisal
          if(mname === true || mname === 'true' || mname === 'abyssal'){
            applyAbyssalMark(actor, target, e.duration || 2);
          }else{
            applyNamedMark(actor, target, mname, e.duration || 2);
          }
        }else if(e.mark && e.mark !== true){
          applyNamedMark(actor, target, e.mark, e.markDuration || e.duration || 2);
        }else if(e.mark){
          applyAbyssalMark(actor, target, e.markDuration || e.duration || 2);
        }else if(e.type === 'conditionalControl'){
          const cond = e.condition;
          let ok = false;
          if(cond === 'crimson' && hasNamedMark(target, 'crimson')) ok = true;
          if(cond === 'death' && hasNamedMark(target, 'death')) ok = true;
          if(cond === 'crimson_and_death' && hasNamedMark(target, 'crimson') && hasNamedMark(target, 'death')) ok = true;
          if(cond === 'marked' && hasAbyssalMark(target)) ok = true;
          if(ok){
            applyStatusEffect(actor, target, {
              type: e.control || 'stun',
              duration: e.duration || 1,
              prob: e.prob == null ? 1 : e.prob
            });
          }
        }
      });
    });

    applyAttackSelfEffects(actor, move, effects);
  }

  if(move.baseCooldown && move.baseCooldown>0){
    move.cd = move.baseCooldown;
  }

  try { updateArena(); } catch (e) { console.warn(e); }
  if(checkKO()) return;

  // Siempre cierra el turno (salvo KO de fin de batalla).
  try {
    endTurn(actor);
  } catch (e) {
    console.warn('[resolveMove] endTurn', e);
    state.turnOwner = (state.turnOwner === 'p1') ? 'p2' : 'p1';
    state.moveLock = false;
    state._aiBusy = false;
    try { updateArena(); updateTurnInfo(); } catch (e2) {}
    if (state.mode === 'pve' && state.turnOwner === 'p2') {
      setTimeout(() => { try { aiTakeTurn(); } catch (err) {} }, 500);
    }
  }
}

// Efectos que una habilidad de ataque aplica sobre el propio lanzador
// (buffs, curas, escudo, contraataque). Antes solo se aplicaban los efectos
// dirigidos al rival (debuffs/estados), por lo que un ataque que debilitaba
// al enemigo y a la vez bufaba al lanzador (p. ej. Ryuk) ignoraba el buff.
const ATTACK_SELF_EFFECT_TYPES = ['heal','shield','tempDef','tempSpd','tempAtk','selfHealPct','healTeam','counter','accuracyUp','cleanse','invulnerable'];
function applyAttackSelfEffects(actor, move, effects){
  if(!actor || actor.hp <= 0) return;
  (effects || []).forEach(e => {
    if(e && ATTACK_SELF_EFFECT_TYPES.includes(e.type)){
      applyEffect(actor, actor, { ...move, effect: e });
    }
  });
}

/* apply effects - CORREGIDO PARA EVITAR DUPLICACIÓN */
function applyEffect(actor, target, move) {
  if (!move.effect && !move.effects) return;

  // Los llamadores pasan { ...move, effect: e } para aplicar UN solo efecto.
  // Como el spread conserva también move.effects (el array completo), antes
  // se aplicaban TODOS los efectos de la habilidad una vez por cada efecto:
  // curas, escudos y buffs salían duplicados en habilidades con 2+ efectos.
  // Por eso, si viene un 'effect' suelto, manda sobre 'effects'.
  const effects = move.effect ? [move.effect] : (move.effects || []);

  for (const e of effects) {
    if (e.type === 'invulnerable') {
      applyInvulnerability(actor, e);
      continue;
    }

    if (e.type === 'heal') {
      applyHealing(actor, target, e.value, move.name);
    }

    else if (e.type === 'shield') {
      target.shield += e.value;
      log(`${actor.name} otorgó ${e.value} de escudo a ${target.name}.`);
    }

    else if (e.type === 'tempDef') {
      // CORREGIDO: Verificar si ya existe un efecto tempDef activo
      const existingEffect = target.tempEffects.find(eff => eff.type === 'tempDef');
      if(existingEffect){
        // Refrescar duración sin duplicar el valor
        existingEffect.remaining = e.duration;
        log(`${actor.name} refrescó el buff de DEF de ${target.name} (${e.value}) por ${e.duration} turnos.`);
      } else {
        // Aplicar nuevo buff
        target.tempDef = (target.tempDef||0) + e.value;
        target.tempEffects.push({ type:'tempDef', value: e.value, remaining: e.duration });
        log(`${actor.name} aumentó DEF de ${target.name} en ${e.value} por ${e.duration} turnos.`);
      }
    }

    else if (e.type === 'tempSpd') {
      const existingEffect = target.tempEffects.find(eff => eff.type === 'tempSpd');
      if(existingEffect){
        existingEffect.remaining = e.duration;
        log(`${actor.name} refrescó el buff de SPD de ${target.name} (${e.value}) por ${e.duration} turnos.`);
      } else {
        target.tempSpd = (target.tempSpd||0) + e.value;
        target.tempEffects.push({ type:'tempSpd', value: e.value, remaining: e.duration });
        log(`${actor.name} aumentó SPD de ${target.name} en ${e.value} por ${e.duration} turnos.`);
      }
    }

    else if (e.type === 'tempAtk') {
      const existingEffect = target.tempEffects.find(eff => eff.type === 'tempAtk');
      if(existingEffect){
        existingEffect.remaining = e.duration;
        log(`${actor.name} refrescó el buff de ATK de ${target.name} (${e.value}) por ${e.duration} turnos.`);
      } else {
        target.tempAtk = (target.tempAtk||0) + e.value;
        target.tempEffects.push({ type:'tempAtk', value: e.value, remaining: e.duration });
        log(`${actor.name} aumentó ATK de ${target.name} en ${e.value} por ${e.duration} turnos.`);
      }
    }

    else if (e.type === 'debuff' && e.onBuffTarget) {
      // Debuff como "coste" de una habilidad de apoyo: recae sobre quien recibe
      // los bufos de la habilidad (el propio lanzador o el aliado elegido).
      // Es opt-in: los debuffs de apoyo pensados para el enemigo no llevan
      // 'onBuffTarget' y siguen sin aplicarse al aliado.
      applyDebuff(actor, target, e);
    }

    else if (e.type === 'counter') {
      // Contraataque: siempre afecta al propio lanzador.
      const duration = Math.max(1, Number(e.duration) || 1);
      if(!Array.isArray(actor.specialEffects)) actor.specialEffects = [];
      const existing = actor.specialEffects.find(x => x.type === 'counter');
      if(existing){
        existing.remaining = Math.max(existing.remaining, duration);
      }else{
        actor.specialEffects.push({ type:'counter', value:100, remaining:duration });
      }
      log(`🛡️↩️ ${actor.name} adopta una postura de contraataque: responderá con un ataque básico cada vez que reciba daño.`);
    }

    else if (e.type === 'cleanse') {
      // target: 'self' (por defecto) · 'ally' (aliado elegido) · 'team' (todo el equipo vivo)
      const mode = e.target || 'self';
      if(mode === 'team'){
        const key = getKeyOfTarget(actor);
        (key ? getAliveChars(key) : [actor]).forEach(c => cleanseDebuffs(c, e, actor));
      }else if(mode === 'ally'){
        cleanseDebuffs(target || actor, e, actor);
      }else{
        cleanseDebuffs(actor, e, actor);
      }
    }

    else if (e.type === 'healTeam') {
      // Cura a TODO el equipo vivo del lanzador (útil en ataques que además curan al equipo).
      const key = getKeyOfTarget(actor);
      (key ? getAliveChars(key) : [actor]).forEach(c => applyHealing(actor, c, e.value, move.name));
    }

    else if (e.type === 'selfHealPct') {
      const amount = Math.round(actor.maxHp * (e.value||0));
      applyHealing(actor, actor, amount, move.name);
    }

    else if (
      e.type === 'lifesteal' ||
      e.type === 'reflectDamage' ||
      e.type === 'critChance' ||
      e.type === 'healReduction' ||
      e.type === 'accuracyUp' ||
      e.type === 'accuracyDown'
    ) {
      applySpecialEffect(actor, target, e);
    }
  }
}

function getMoveEffects(move){
  if(!move) return [];
  if(Array.isArray(move.effects)) return move.effects;
  if(move.effect) return [move.effect];
  return [];
}

function isSupportMove(move){
  if(!move) return false;

  // El tipo de la habilidad manda. Una habilidad de ataque puede llevar
  // efectos como robo de vida, crítico o reflejo y seguir atacando.
  return move.type === 'support' && !(Number(move.power) > 0);
}

function moveHasTargetableEffect(move){
  const effects = getMoveEffects(move);
  return isSupportMove(move) && effects.some(e => e && (
    e.type === 'heal' ||
    e.type === 'shield' ||
    (typeof e.type === 'string' && e.type.startsWith('temp')) ||
    e.type === 'selfHealPct' ||
    e.type === 'lifesteal' ||
    e.type === 'reflectDamage' ||
    e.type === 'critChance' ||
    e.type === 'accuracyUp'
  ));
}


function getDebuffTotal(target, stat){
  if(!target || !Array.isArray(target.debuffEffects)) return 0;
  return target.debuffEffects
    .filter(e => e.stat === stat)
    .reduce((sum, e) => sum + Math.max(0, Number(e.value) || 0), 0);
}

/* ---------- Precisión (accuracyUp / accuracyDown) y purga de bufos ---------- */
// accuracyUp  -> suma puntos porcentuales a la precisión de las habilidades del portador.
// accuracyDown-> los resta (incluso en habilidades que normalmente no fallan).
// Ambos se acumulan entre sí (neto) y la precisión final queda entre 5% y 100%.
function getAccuracyModifier(target){
  return Math.round(getSpecialEffectPercent(target, 'accuracyUp') - getSpecialEffectPercent(target, 'accuracyDown'));
}

function getEffectiveAcc(actor, move){
  const base = (move && move.acc != null) ? Number(move.acc) : 1;
  const mod = getAccuracyModifier(actor);
  if(!mod) return base >= 1 ? 1 : base;
  return Math.max(0.05, Math.min(1, base + mod / 100));
}

// Bufos purgables: stats temporales y efectos especiales positivos del propio portador.
const PURGEABLE_SPECIAL_BUFFS = ['lifesteal','reflectDamage','critChance','counter','accuracyUp','invulnerable'];

function listBuffs(target){
  if(!target) return [];
  const out = [];
  (Array.isArray(target.tempEffects) ? target.tempEffects : []).forEach(e => out.push({ kind:'temp', ref:e }));
  (Array.isArray(target.specialEffects) ? target.specialEffects : [])
    .filter(e => PURGEABLE_SPECIAL_BUFFS.includes(e.type))
    .forEach(e => out.push({ kind:'special', ref:e }));
  return out;
}

function countBuffs(target){ return listBuffs(target).length; }

function buffLabel(e){
  const labels = {
    tempAtk:'ATK', tempDef:'DEF', tempSpd:'SPD',
    lifesteal:'Robo de vida', reflectDamage:'Reflejo de daño', critChance:'Prob. crítico',
    counter:'Contraataque', accuracyUp:'Precisión', invulnerable:'Invulnerabilidad'
  };
  return labels[e.type] || e.type;
}

// Elimina hasta `count` bufos del objetivo (los más antiguos primero).
// effect: { type:'purgeBuffs', count:2, prob:1 }  (count >= 99 -> todos)
function purgeBuffs(actor, target, effect){
  if(!actor || !target || target.hp <= 0 || !effect) return 0;

  const prob = effect.prob == null ? 1 : Math.max(0, Math.min(1, Number(effect.prob) || 0));
  if(gameRandom() > prob){
    log(`${actor.name} intentó purgar los bufos de ${target.name}, pero no surtió efecto.`);
    return 0;
  }

  const count = Math.max(1, Math.round(Number(effect.count ?? effect.value) || 1));
  const buffs = listBuffs(target);
  if(!buffs.length){
    log(`${actor.name} intentó purgar bufos de ${target.name}, pero no tenía ninguno.`);
    return 0;
  }

  const removed = [];
  buffs.slice(0, count).forEach(({ kind, ref }) => {
    if(kind === 'temp'){
      // Revertir el stat temporal y quitar la entrada.
      if(ref.type === 'tempDef') target.tempDef = Math.max(0, (target.tempDef || 0) - ref.value);
      if(ref.type === 'tempSpd') target.tempSpd = Math.max(0, (target.tempSpd || 0) - ref.value);
      if(ref.type === 'tempAtk') target.tempAtk = Math.max(0, (target.tempAtk || 0) - ref.value);
      target.tempEffects = target.tempEffects.filter(x => x !== ref);
    }else{
      target.specialEffects = target.specialEffects.filter(x => x !== ref);
    }
    removed.push(buffLabel(ref));
  });

  log(`✨ ${actor.name} purgó ${removed.length} bufo(s) de ${target.name}: ${removed.join(', ')}.`);
  return removed.length;
}

/* ---------- Limpiar debufos propios (cleanse) ---------- */
// effect: { type:'cleanse', count:2 }  (count >= 99 -> todos). Siempre afecta al lanzador.
// Orden de limpieza: aturdimiento y control duro, daño continuo, debuffs de stats,
// y por último ralentización, reducción de curación y penalización de precisión.
function listDebuffs(target){
  if(!target) return [];
  const out = [];
  if(target.stunned > 0) out.push({ kind:'stun', label:'Aturdimiento' });
  if(target.silenced > 0) out.push({ kind:'silence', label:'Silencio total' });

  const control = Array.isArray(target.controlEffects) ? target.controlEffects : [];
  control.filter(e => e.type !== 'slow').forEach(e => out.push({ kind:'control', ref:e, label:getStatusLabel(e.type) }));

  (Array.isArray(target.statusEffects) ? target.statusEffects : [])
    .forEach(e => out.push({ kind:'status', ref:e, label:getStatusLabel(e.status) }));

  (Array.isArray(target.debuffEffects) ? target.debuffEffects : [])
    .forEach(e => out.push({ kind:'debuff', ref:e, label:`${String(e.stat).toUpperCase()} reducido` }));

  control.filter(e => e.type === 'slow').forEach(e => out.push({ kind:'control', ref:e, label:getStatusLabel('slow') }));

  (Array.isArray(target.specialEffects) ? target.specialEffects : [])
    .filter(e => e.type === 'healReduction' || e.type === 'accuracyDown')
    .forEach(e => out.push({
      kind:'special', ref:e,
      label: e.type === 'healReduction' ? '🚫 Curación reducida' : '👁️‍🗨️ Precisión reducida'
    }));

  return out;
}

function countDebuffs(target){ return listDebuffs(target).length; }

function cleanseDebuffs(actor, effect, source){
  source = source || actor;
  if(!actor || actor.hp <= 0 || !effect) return 0;

  const prob = effect.prob == null ? 1 : Math.max(0, Math.min(1, Number(effect.prob) || 0));
  if(gameRandom() > prob){
    log(`${source.name} intentó limpiar debufos de ${actor.name}, pero no surtió efecto.`);
    return 0;
  }

  const count = Math.max(1, Math.round(Number(effect.count ?? effect.value) || 1));
  const debuffs = listDebuffs(actor);
  if(!debuffs.length){
    log(`${actor.name} no tenía debufos que limpiar.`);
    return 0;
  }

  const removed = [];
  debuffs.slice(0, count).forEach(d => {
    if(d.kind === 'stun') actor.stunned = 0;
    else if(d.kind === 'control') actor.controlEffects = actor.controlEffects.filter(x => x !== d.ref);
    else if(d.kind === 'status') actor.statusEffects = actor.statusEffects.filter(x => x !== d.ref);
    else if(d.kind === 'debuff') actor.debuffEffects = actor.debuffEffects.filter(x => x !== d.ref);
    else if(d.kind === 'special') actor.specialEffects = actor.specialEffects.filter(x => x !== d.ref);
    removed.push(d.label);
  });

  log(source === actor
    ? `🧼 ${actor.name} se limpió ${removed.length} debufo(s): ${removed.join(', ')}.`
    : `🧼 ${source.name} limpió ${removed.length} debufo(s) de ${actor.name}: ${removed.join(', ')}.`);
  return removed.length;
}

function getEffectiveStat(target, stat){
  if(!target) return 0;

  const base = Number(target[stat]) || 0;
  const buff =
    stat === 'atk' ? (target.tempAtk || 0) :
    stat === 'def' ? (target.tempDef || 0) :
    stat === 'spd' ? (target.tempSpd || 0) : 0;

  const debuff = getDebuffTotal(target, stat);
  let value = Math.max(1, base + buff - debuff);

  // Ralentizar reduce la SPD final en porcentaje.
  if(stat === 'spd'){
    const slowPercent = getSlowPercent(target);
    if(slowPercent > 0){
      value = Math.max(1, Math.round(value * (1 - slowPercent / 100)));
    }
  }

  return value;
}

function normalizePercentValue(value){
  let n = Number(value);
  if(!Number.isFinite(n)) return 0;
  if(n > 0 && n <= 1) n *= 100;
  return Math.max(0, Math.min(100, n));
}

function getSpecialEffect(target, type){
  if(!target || !Array.isArray(target.specialEffects)) return null;
  return target.specialEffects.find(e => e.type === type) || null;
}

function getSpecialEffectPercent(target, type){
  const effect = getSpecialEffect(target, type);
  return effect ? normalizePercentValue(effect.value) : 0;
}

function getLifestealPercent(target){
  return getSpecialEffectPercent(target, 'lifesteal');
}

function getReflectDamagePercent(target){
  return getSpecialEffectPercent(target, 'reflectDamage');
}

function getCritChance(target){
  const bonus = getSpecialEffectPercent(target, 'critChance');
  return Math.max(0, Math.min(1, BASE_CRIT_CHANCE + bonus / 100));
}

function getHealReductionPercent(target){
  return getSpecialEffectPercent(target, 'healReduction');
}

/* ---------- Invulnerabilidad ---------- */
// effect: { type:'invulnerable', duration:3 }
// El portador es inmune a TODO tipo de daño (golpes, daño continuo, reflejo y muerte súbita)
// mientras dure. No bloquea control (stun, freeze…) ni debuffs. Es un bufo purgable.
// Siempre afecta al lanzador. Dura igual que el resto de bufos (baja 1 al acabar su turno).
function isInvulnerable(target){
  const fx = getSpecialEffect(target, 'invulnerable');
  return !!(fx && fx.remaining > 0);
}

function applyInvulnerability(actor, effect){
  if(!actor || actor.hp <= 0) return;
  if(!Array.isArray(actor.specialEffects)) actor.specialEffects = [];
  const duration = Math.max(1, Number(effect && effect.duration) || 1);
  const existing = getSpecialEffect(actor, 'invulnerable');
  if(existing){
    existing.remaining = Math.max(existing.remaining, duration);
  }else{
    actor.specialEffects.push({ type:'invulnerable', value:100, remaining:duration });
  }
  log(`🛡️✨ ${actor.name} se vuelve INVULNERABLE durante ${duration} turno(s): no recibirá ningún tipo de daño.`);
}

function upsertSpecialEffect(actor, target, effect){
  if(!target || !effect) return;
  if(!Array.isArray(target.specialEffects)) target.specialEffects = [];

  const duration = Math.max(1, Number(effect.duration) || 1);
  const value = normalizePercentValue(effect.value);
  if(value <= 0) return;

  const existing = target.specialEffects.find(e => e.type === effect.type);
  if(existing){
    existing.value = Math.max(normalizePercentValue(existing.value), value);
    existing.remaining = Math.max(existing.remaining, duration);
  }else{
    target.specialEffects.push({
      type: effect.type,
      value,
      remaining: duration
    });
  }

  const label =
    effect.type === 'lifesteal' ? `🩸 Robo de vida +${value}%` :
    effect.type === 'reflectDamage' ? `↩️ Reflejo de daño ${value}%` :
    effect.type === 'critChance' ? `🎯 Prob. crítico +${value}%` :
    effect.type === 'healReduction' ? `🚫 Curación recibida -${value}%` :
    effect.type === 'accuracyUp' ? `🎯 Precisión +${value}%` :
    effect.type === 'accuracyDown' ? `👁️‍🗨️ Precisión -${value}%` :
    effect.type;

  log(`${actor.name} aplicó ${label} a ${target.name} durante ${duration} turno(s).`);
}

function applySpecialEffect(actor, target, effect){
  if(!target || target.hp <= 0 || !effect) return;

  const prob = effect.prob == null
    ? 1
    : Math.max(0, Math.min(1, Number(effect.prob) || 0));

  if(gameRandom() > prob){
    log(`${actor.name} intentó aplicar ${effect.type}, pero no surtió efecto sobre ${target.name}.`);
    return;
  }

  upsertSpecialEffect(actor, target, effect);
}

function applyHealing(actor, target, amount, sourceName='curación'){
  if(!target || target.hp <= 0) return 0;

  const requested = Math.max(0, Math.round(Number(amount) || 0));
  if(requested <= 0) return 0;

  const reduction = getHealReductionPercent(target);
  const afterReduction = Math.max(0, Math.round(requested * (1 - reduction / 100)));
  const healed = Math.min(target.maxHp - target.hp, afterReduction);
  target.hp += healed;

  if(reduction > 0){
    log(`${actor.name} usó ${sourceName} sobre ${target.name}: ${healed} HP recuperados (curación reducida ${reduction}%).`);
  }else{
    log(`${actor.name} usó ${sourceName} sobre ${target.name} y curó ${healed} HP.`);
  }

  return healed;
}

function processSpecialEffects(target){
  if(!target || !Array.isArray(target.specialEffects)) return;

  target.specialEffects = target.specialEffects.filter(effect => {
    effect.remaining -= 1;
    if(effect.remaining <= 0){
      const label =
        effect.type === 'lifesteal' ? 'Robo de vida' :
        effect.type === 'reflectDamage' ? 'Reflejo de daño' :
        effect.type === 'critChance' ? 'Probabilidad de crítico' :
        effect.type === 'healReduction' ? 'Reducción de curación' :
        effect.type === 'counter' ? 'Contraataque' :
        effect.type === 'accuracyUp' ? 'Bonus de precisión' :
        effect.type === 'accuracyDown' ? 'Penalización de precisión' :
        effect.type === 'invulnerable' ? 'Invulnerabilidad' :
        effect.type;
      log(`${label} terminó en ${target.name}.`);
      return false;
    }
    return true;
  });
}

function applyReflectedDamage(source, target, amount){
  if(!source || !target || target.hp <= 0 || amount <= 0) return;

  if(isInvulnerable(target)){
    log(`🛡️✨ ${target.name} es invulnerable: ignora el daño reflejado.`);
    return;
  }

  // El reflejo no vuelve a reflejarse y tampoco activa robo de vida.
  let reflected = Math.max(0, Math.round(amount));

  if(target.shield > 0){
    const absorbed = Math.min(target.shield, reflected);
    target.shield -= absorbed;
    reflected -= absorbed;
  }

  if(reflected > 0){
    const hpBefore = target.hp;
    target.hp = Math.max(0, target.hp - reflected);
    if(hpBefore > 0 && target.hp <= 0) tryPassiveRevive(target);
  }
}


/* ---------- 💜 Marca Abisal (Selena / MLBB-like) ---------- */
function hasAbyssalMark(target){
  return !!(target && Array.isArray(target.statusEffects)
    && target.statusEffects.some(s => s && (s.type === 'abyssalMark' || s.status === 'abyssalMark')));
}

function applyAbyssalMark(actor, target, duration){
  if(!target || target.hp <= 0) return false;
  duration = Math.max(1, Math.floor(Number(duration) || 2));
  if(!Array.isArray(target.statusEffects)) target.statusEffects = [];
  const existing = target.statusEffects.find(s => s && (s.type === 'abyssalMark' || s.status === 'abyssalMark'));
  if(existing){
    existing.remaining = Math.max(existing.remaining, duration);
    existing.type = 'abyssalMark';
    existing.status = 'abyssalMark';
    log(`💜 Marca Abisal reforzada en ${target.name} (${existing.remaining} turno(s)).`);
  }else{
    target.statusEffects.push({ type: 'abyssalMark', status: 'abyssalMark', remaining: duration });
    log(`💜 ${actor ? actor.name : 'Efecto'} aplica Marca Abisal a ${target.name} durante ${duration} turno(s).`);
  }
  return true;
}

function consumeAbyssalMark(target){
  if(!target || !Array.isArray(target.statusEffects)) return false;
  const before = target.statusEffects.length;
  target.statusEffects = target.statusEffects.filter(s => !(s && (s.type === 'abyssalMark' || s.status === 'abyssalMark')));
  return target.statusEffects.length < before;
}


/* ---------- Marcas nombradas (Hirara: carmesí / muerte) ---------- */
function hasNamedMark(target, markName){
  if(!target || !Array.isArray(target.statusEffects) || !markName) return false;
  const key = String(markName);
  return target.statusEffects.some(s => s && s.type === 'namedMark' && s.mark === key);
}

function applyNamedMark(actor, target, markName, duration){
  if(!target || target.hp <= 0 || !markName) return false;
  duration = Math.max(1, Math.floor(Number(duration) || 2));
  const key = String(markName);
  if(!Array.isArray(target.statusEffects)) target.statusEffects = [];
  const existing = target.statusEffects.find(s => s && s.type === 'namedMark' && s.mark === key);
  const label = key === 'crimson' ? 'Carmesí' : key === 'death' ? 'de Muerte' : key;
  if(existing){
    existing.remaining = Math.max(existing.remaining, duration);
    log(`💮 Marca ${label} reforzada en ${target.name} (${existing.remaining} turno(s)).`);
  }else{
    target.statusEffects.push({ type: 'namedMark', mark: key, status: key, remaining: duration });
    log(`💮 ${actor ? actor.name : 'Efecto'} aplica Marca ${label} a ${target.name} durante ${duration} turno(s).`);
  }
  return true;
}

function consumeNamedMark(target, markName){
  if(!target || !Array.isArray(target.statusEffects) || !markName) return false;
  const key = String(markName);
  const before = target.statusEffects.length;
  target.statusEffects = target.statusEffects.filter(s => !(s && s.type === 'namedMark' && s.mark === key));
  return target.statusEffects.length < before;
}

function processNamedMarks(target){
  if(!target || !Array.isArray(target.statusEffects)) return;
  target.statusEffects = target.statusEffects.filter(s => {
    if(!s || s.type !== 'namedMark') return true;
    s.remaining -= 1;
    if(s.remaining <= 0){
      const label = s.mark === 'crimson' ? 'Carmesí' : s.mark === 'death' ? 'de Muerte' : s.mark;
      log(`💮 Marca ${label} terminó en ${target.name}.`);
      return false;
    }
    return true;
  });
}

function processAbyssalMarks(target){
  if(!target || !Array.isArray(target.statusEffects)) return;
  target.statusEffects = target.statusEffects.filter(s => {
    if(!s || (s.type !== 'abyssalMark' && s.status !== 'abyssalMark')) return true;
    s.remaining -= 1;
    if(s.remaining <= 0){
      log(`💜 Marca Abisal terminó en ${target.name}.`);
      return false;
    }
    return true;
  });
}

function applyDebuff(actor, target, effect){
  if(!actor || !target || target.hp <= 0 || !effect) return;

  const stat = effect.stat;
  if(!['atk', 'def', 'spd'].includes(stat)) return;

  const prob = effect.prob == null ? 1 : effect.prob;
  if(gameRandom() > prob){
    log(`${actor.name} intentó reducir ${stat.toUpperCase()} de ${target.name}, pero no surtió efecto.`);
    return;
  }

  const value = Math.max(0, Number(effect.value) || 0);
  const duration = Math.max(1, Number(effect.duration) || 1);
  if(value <= 0) return;

  if(!Array.isArray(target.debuffEffects)) target.debuffEffects = [];

  const existing = target.debuffEffects.find(e => e.stat === stat);

  if(existing){
    // El mismo debuff no se acumula indefinidamente: conserva el valor más alto
    // y refresca hasta la duración más larga.
    existing.value = Math.max(existing.value, value);
    existing.remaining = Math.max(existing.remaining, duration);
    log(`${actor.name} refrescó ${stat.toUpperCase()} -${existing.value} en ${target.name} por ${existing.remaining} turno(s).`);
  }else{
    target.debuffEffects.push({
      type: 'debuff',
      stat,
      value,
      remaining: duration
    });
    log(`${actor.name} redujo ${stat.toUpperCase()} de ${target.name} en ${value} durante ${duration} turno(s).`);
  }

  if(effect.mark) applyAbyssalMark(actor, target, effect.markDuration || effect.duration || 2);
}

function getStatusLabel(status){
  const labels = {
    burn: '🔥 quemadura',
    poison: '☠️ veneno',
    bleed: '🩸 sangrado',
    electrified: '⚡ electrizado',
    freeze: '❄️ congelado',
    charm: '💕 embelesado',
    fear: '😨 miedo',
    slow: '🐌 ralentizado',
    confuse: '🌀 confundido',
    rage: '🤬 rabioso',
    stun: '😵 aturdido',
    silence: '🤐 silencio',
    abyssalMark: '💜 marca abisal'
  };
  return labels[status] || `☠️ ${status}`;
}

function getControlEffect(target, type){
  if(!target || !Array.isArray(target.controlEffects)) return null;
  return target.controlEffects.find(e => e.type === type) || null;
}

function hasControlEffect(target, type){
  return !!getControlEffect(target, type);
}

/* ---------- 🌀 Confundido ----------
   effect: { type:'confuse', chance:0.4, convert:0.5, duration:2, prob:1 }
     chance  -> probabilidad (0–1, o 0–100) de que CADA golpe del confundido se «descontrole».
     convert -> parte del daño de ese golpe que se convierte en curación para su objetivo (0.5 = 50%).
     prob    -> probabilidad de aplicar el estado (como en el resto de controles). */
function normalizeConfuseValue(v, fallback){
  const n = Number(v);
  if(v == null || !Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n > 1 ? n / 100 : n));
}
function getConfuseChance(e){ return normalizeConfuseValue(e && e.chance, 0.5); }
function getConfuseConvert(e){ return normalizeConfuseValue(e && e.convert, 0.5); }

/* ---------- 🤬 Rabioso ----------
   effect: { type:'rage', duration:2, prob:1 }
   El afectado solo puede dirigir sus ataques contra quien le puso el estado,
   aunque ese personaje esté en el banquillo. Los ataques de área también se
   concentran en él. Si quien lo aplicó ha caído, ataca con normalidad. */
function getRageSource(actor){
  const e = getControlEffect(actor, 'rage');
  const src = e && e.source;
  return (src && src.hp > 0 && getKeyOfTarget(src)) ? src : null;
}

function getSlowPercent(target){
  const effects = Array.isArray(target?.controlEffects)
    ? target.controlEffects.filter(e => e.type === 'slow')
    : [];

  if(effects.length === 0) return 0;

  return Math.max(...effects.map(e => {
    const value = Number(e.value) || 0;
    // Acepta 30 para 30% y también 0.30 para 30%.
    return Math.max(0, Math.min(90, value <= 1 ? value * 100 : value));
  }));
}

function upsertControlEffect(actor, target, effect){
  if(!target || target.hp <= 0 || !effect) return false;

  if(!Array.isArray(target.controlEffects)) target.controlEffects = [];

  const type = effect.type;
  const duration = Math.max(1, Number(effect.duration) || 1);

  if(!['freeze', 'charm', 'fear', 'slow', 'confuse', 'rage'].includes(type)) return false;

  const existing = target.controlEffects.find(e => e.type === type);

  if(type === 'slow'){
    const rawValue = Number(effect.value);
    const value = Math.max(
      0,
      Math.min(90, Number.isFinite(rawValue) ? (rawValue <= 1 ? rawValue * 100 : rawValue) : 0)
    );

    if(value <= 0) return false;

    if(existing){
      existing.value = Math.max(Number(existing.value) || 0, value);
      existing.remaining = Math.max(existing.remaining, duration);
      log(`${actor.name} refrescó Ralentizar en ${target.name}: -${existing.value}% SPD durante ${existing.remaining} turno(s).`);
    }else{
      target.controlEffects.push({
        type: 'slow',
        value,
        remaining: duration
      });
      log(`${actor.name} ralentizó a ${target.name}: -${value}% SPD durante ${duration} turno(s).`);
    }

    return true;
  }

  if(type === 'rage'){
    // Guarda quién lo aplicó (el personaje real, esté o no activo): será el único objetivo de sus ataques.
    // duration3v3: solo en modos que no son 4v4 (3v3 normal / competitivo / online 3v3).
    let rageDur = duration;
    if(effect.duration3v3 != null && !(typeof state !== 'undefined' && state.mode4v4)){
      rageDur = Math.max(1, Math.floor(Number(effect.duration3v3) || duration));
    }
    if(existing){
      existing.source = actor;
      existing.remaining = Math.max(existing.remaining, rageDur);
      log(`🤬 ${actor.name} refresca la Burla sobre ${target.name}: solo podrá atacar a ${actor.name} durante ${existing.remaining} turno(s).`);
    }else{
      target.controlEffects.push({ type: 'rage', source: actor, remaining: rageDur });
      log(`🤬 ${actor.name} aplica Burla a ${target.name}: solo podrá atacar a ${actor.name} durante ${rageDur} turno(s).`);
    }
    return true;
  }

  if(type === 'confuse'){
    const chance = normalizeConfuseValue(effect.chance ?? effect.value, 0.5);
    const convert = normalizeConfuseValue(effect.convert, 0.5);

    if(existing){
      existing.chance = Math.max(existing.chance ?? 0.5, chance);
      existing.convert = Math.max(existing.convert ?? 0.5, convert);
      existing.remaining = Math.max(existing.remaining, duration);
      log(`${actor.name} refrescó Confusión en ${target.name} (${Math.round(existing.chance * 100)}%) durante ${existing.remaining} turno(s).`);
    }else{
      target.controlEffects.push({ type: 'confuse', chance, convert, remaining: duration });
      log(`🌀 ${actor.name} confundió a ${target.name} durante ${duration} turno(s): ${Math.round(chance * 100)}% de que parte de su daño cure al objetivo.`);
    }

    return true;
  }

  if(type === 'fear'){
    const rawChance = effect.failChance ?? effect.value ?? 0.5;
    const failChance = Math.max(
      0,
      Math.min(1, Number(rawChance) > 1 ? Number(rawChance) / 100 : Number(rawChance))
    );

    if(existing){
      existing.failChance = Math.max(existing.failChance ?? 0.5, failChance);
      existing.remaining = Math.max(existing.remaining, duration);
      log(`${actor.name} refrescó Miedo en ${target.name} durante ${existing.remaining} turno(s).`);
    }else{
      target.controlEffects.push({
        type: 'fear',
        failChance,
        remaining: duration
      });
      log(`${actor.name} provocó Miedo en ${target.name} durante ${duration} turno(s).`);
    }

    return true;
  }

  if(existing){
    existing.remaining = Math.max(existing.remaining, duration);
    log(`${actor.name} refrescó ${getStatusLabel(type)} en ${target.name} por ${existing.remaining} turno(s).`);
  }else{
    target.controlEffects.push({
      type,
      remaining: duration
    });
    log(`${actor.name} aplicó ${getStatusLabel(type)} a ${target.name} por ${duration} turno(s).`);
  }

  return true;
}

function applyControlEffect(actor, target, effect){
  if(!target || target.hp <= 0 || !effect) return;

  const prob = effect.prob == null ? 1 : Math.max(0, Math.min(1, Number(effect.prob) || 0));
  if(gameRandom() > prob){
    log(`${actor.name} intentó aplicar ${getStatusLabel(effect.type)} a ${target.name}, pero no surtió efecto.`);
    return;
  }

  upsertControlEffect(actor, target, effect);
}

function applyStatusEffect(actor, target, effect){
  if(!target || target.hp <= 0 || !effect) return;
  if(!getKeyOfTarget(target)) return;

  if(effect.type === 'healReduction' || effect.type === 'accuracyDown' || effect.type === 'accuracyUp'){
    applySpecialEffect(actor, target, effect);
    return;
  }

  if(effect.type === 'purgeBuffs'){
    purgeBuffs(actor, target, effect);
    return;
  }

  const prob = effect.prob == null ? 1 : Math.max(0, Math.min(1, Number(effect.prob) || 0));

  if(effect.type === 'stun'){
    if(gameRandom() > prob){
      log(`${actor.name} intentó aturdir a ${target.name}, pero no surtió efecto.`);
      return;
    }

    const duration = Math.max(1, Number(effect.duration) || 1);

    // El stun no se acumula infinitamente: conserva la duración mayor.
    target.stunned = Math.max(target.stunned || 0, duration);

    log(`${actor.name} aturdió a ${target.name} por ${duration} turno(s)!`);
    return;
  }

  if(['freeze', 'charm', 'fear', 'slow', 'confuse', 'rage'].includes(effect.type)){
    applyControlEffect(actor, target, effect);
    return;
  }

  if(effect.type === 'damageOverTime'){
    const status = effect.status || 'burn';
    const value = Math.max(0, Number(effect.value) || 0);
    const duration = Math.max(1, Number(effect.duration) || 1);

    if(value <= 0) return;

    if(!Array.isArray(target.statusEffects)) target.statusEffects = [];

    const existing = target.statusEffects.find(
      s => s.type === 'damageOverTime' && s.status === status
    );

    if(existing){
      // Refrescar sin permitir acumulaciones infinitas del mismo DoT.
      existing.value = Math.max(existing.value, value);
      existing.remaining = Math.max(existing.remaining, duration);
      log(`${actor.name} refrescó ${getStatusLabel(status)} en ${target.name}: ${existing.value} daño durante ${existing.remaining} turno(s).`);
    }else{
      target.statusEffects.push({
        type: 'damageOverTime',
        status,
        value,
        remaining: duration
      });
      log(`${actor.name} aplicó ${getStatusLabel(status)} a ${target.name}: ${value} daño durante ${duration} turno(s).`);
    }
  }
}

function applyStatusDamage(target, amount, status){
  if(!target || target.hp <= 0) return;

  if(isInvulnerable(target)){
    if(Math.round(amount) > 0) log(`🛡️✨ ${target.name} es invulnerable: ignora el daño por ${getStatusLabel(status)}.`);
    return;
  }

  let damage = Math.max(0, Math.round(amount));
  if(damage <= 0) return;

  const hpBefore = target.hp;

  // El daño continuo ignora el escudo: va directo a la vida.
  if(damage > 0){
    target.hp = Math.max(0, target.hp - damage);
    if(target.hp <= 0) target.shield = 0;
    log(`${target.name} recibió ${damage} de daño por ${getStatusLabel(status)} (ignora escudo).`);
  }

  if(hpBefore > 0 && target.hp <= 0) tryPassiveRevive(target);
  if(effect && effect.mark && target && target.hp > 0){
    applyAbyssalMark(actor, target, effect.markDuration || effect.duration || 2);
  }

}

/* ---------- ⚡ Electrizado (daño continuo en área) ----------
   Se aplica como cualquier otro daño continuo, a UN solo enemigo:
     { type:'damageOverTime', status:'electrified', value: 4, duration: 3 }
   pero cuando le toca hacer daño (al empezar el turno del afectado), la descarga
   golpea a TODO su equipo a la vez (el activo y el banquillo), con el mismo
   `value` para cada uno. Como es en área, conviene darle menos `value` que a
   quemadura/veneno/sangrado. Solo el afectado lo "tiene": los demás solo
   reciben el daño de cada descarga. Ignora el escudo, como el resto de DoT. */
function applyElectrifiedDamage(target, damage){
  const key = getKeyOfTarget(target);
  const team = key ? state.teams[key] : [target];
  const others = team.filter(c => c && c !== target && c.hp > 0);

  if(others.length) log(`⚡ La descarga eléctrica de ${target.name} se propaga a todo su equipo.`);

  // El afectado primero y después el resto del equipo (activo y banquillo).
  applyStatusDamage(target, damage, 'electrified');
  others.forEach(c => applyStatusDamage(c, damage, 'electrified'));
}

function processDamageOverTime(target){
  if(!target || target.hp <= 0 || !Array.isArray(target.statusEffects)) return;

  target.statusEffects = target.statusEffects.filter(status => {
    if(status.type !== 'damageOverTime') return true;

    const damage = Math.max(0, Number(status.value) || 0);
    if(status.status === 'electrified') applyElectrifiedDamage(target, damage);
    else applyStatusDamage(target, damage, status.status);

    status.remaining -= 1;

    if(status.remaining <= 0){
      log(`${getStatusLabel(status.status)} terminó en ${target.name}.`);
      return false;
    }

    return target.hp > 0;
  });
}

function processDebuffs(target){
  if(!target || !Array.isArray(target.debuffEffects)) return;

  target.debuffEffects = target.debuffEffects.filter(effect => {
    effect.remaining -= 1;

    if(effect.remaining <= 0){
      log(`Debuff de ${effect.stat.toUpperCase()} terminó en ${target.name}.`);
      return false;
    }

    return true;
  });
}

function processControlEffects(target){
  if(!target || !Array.isArray(target.controlEffects)) return;

  target.controlEffects = target.controlEffects.filter(effect => {
    // El silencio se gestiona con ch.silenced (tick del sistema de Barrera).
    if(effect && effect.type === 'silence'){
      const rem = Math.max(0, Number(target.silenced) || 0);
      effect.remaining = rem;
      return rem > 0;
    }

    effect.remaining -= 1;

    if(effect.remaining <= 0){
      log(`${getStatusLabel(effect.type)} terminó en ${target.name}.`);
      return false;
    }

    return true;
  });
}

function processTempEffects(target){
  if(!target || !Array.isArray(target.tempEffects)) return;

  target.tempEffects = target.tempEffects.filter(e => {
    e.remaining -= 1;

    if(e.remaining <= 0){
      if(e.type === 'tempDef') target.tempDef = Math.max(0, (target.tempDef || 0) - e.value);
      if(e.type === 'tempSpd') target.tempSpd = Math.max(0, (target.tempSpd || 0) - e.value);
      if(e.type === 'tempAtk') target.tempAtk = Math.max(0, (target.tempAtk || 0) - e.value);
      return false;
    }

    return true;
  });
}

function processEndOfTurnEffects(target){
  if(!target || target.hp <= 0) return;

  // Los efectos se reducen al terminar el turno del afectado.
  // Así duration: 1 significa un turno completo de efecto.
  if(target.stunned > 0){
    target.stunned = Math.max(0, target.stunned - 1);
  }

  processDebuffs(target);
  processControlEffects(target);
  processTempEffects(target);
  processSpecialEffects(target);
  processAbyssalMarks(target);
  try { processNamedMarks(target); } catch (e) { /* ok */ }
}

// ¿La habilidad ignora escudos? (effect/effects con type 'ignoreShield')
function moveIgnoresShield(move){
  return getMoveEffects(move).some(e => e && e.type === 'ignoreShield');
}

/* apply damage */
function applyDamage(actor, target, move){
  if(!target) return;
  // Solo se daña a personajes reales de un equipo (nunca a copias sueltas).
  if(!getKeyOfTarget(target)) return;

  // Invulnerable: no recibe ningún daño.
  if(isInvulnerable(target)){
    log(`🛡️✨ ${target.name} es invulnerable: ${(move && move.name) || 'el ataque'}${actor ? ' de ' + actor.name : ''} no le hace nada.`);
    return;
  }

  const effectiveAtk = getEffectiveStat(actor, 'atk');
  const effectiveDef = getEffectiveStat(target, 'def');

  let damage = Math.round(move.power * (effectiveAtk / effectiveDef));
  damage = Math.max(0, Math.round(damage * DAMAGE_MULT));

  const critChance = getCritChance(actor);
  let isCrit = false;

  if(gameRandom() < critChance){
    damage = Math.round(damage * 1.5);
    isCrit = true;
  }

  // IGNORAR ESCUDO: el daño va directo a la vida y el escudo no se toca.
  const ignoresShield = moveIgnoresShield(move);

  if(target.shield>0 && !ignoresShield){
    const prev = target.shield;
    const after = Math.max(0, prev - damage);
    const absorbed = prev - after;
    damage = Math.max(0, damage - absorbed);
    target.shield = after;
    log(`${target.name} absorbió ${absorbed} con su escudo.`);
  }

  const variance = 0.85 + gameRandom()*0.3;
  damage = Math.max(0, Math.round(damage * variance));

  // 💜 Marca Abisal: daño extra y posible consumo
  if(target.hp > 0 && !move._isCounter){
    let markBonus = 0;
    let shouldConsume = false;
    getMoveEffects(move).forEach(e => {
      if(!e) return;
      if(e.type === 'conditionalDamage'){
        const cond = e.condition;
        let ok = false;
        if(cond === 'marked' && hasAbyssalMark(target)) ok = true;
        if(cond === 'crimson' && hasNamedMark(target, 'crimson')) ok = true;
        if(cond === 'death' && hasNamedMark(target, 'death')) ok = true;
        if(cond === 'crimson_and_death' && hasNamedMark(target, 'crimson') && hasNamedMark(target, 'death')) ok = true;
        if(ok){
          markBonus += Math.max(0, Number(e.value) || 0);
          if(e.consumeMark) shouldConsume = true;
          if(e.consume === 'both' || cond === 'crimson_and_death' && e.consumeMark){
            // se consumen abajo
          }
        }
      }
      if(e.type === 'abyssalMark'){
        applyAbyssalMark(actor, target, e.duration || 2);
      }
      if(e.type === 'mark'){
        const mname = e.mark || e.markName;
        if(mname && mname !== true && mname !== 'true' && mname !== 'abyssal'){
          applyNamedMark(actor, target, mname, e.duration || 2);
        }else if(mname){
          applyAbyssalMark(actor, target, e.duration || 2);
        }
      }
    });
    if(actor && actor.passive && actor.passive.type === 'abyssalMark' && hasAbyssalMark(target)){
      markBonus += Math.max(0, Number(actor.passive.markBonus) || 0);
      if(actor.passive.consumeOnHit) shouldConsume = true;
    }
    // Pasiva dual de Hirara: bonus si hay ambas marcas
    if(actor && actor.passive && actor.passive.type === 'dualFanMarks'){
      const both = hasNamedMark(target, 'crimson') && hasNamedMark(target, 'death');
      if(both){
        markBonus += Math.max(0, Number(actor.passive.bothBonus) || 0);
      }else if(hasNamedMark(target, 'crimson') || hasNamedMark(target, 'death')){
        markBonus += Math.max(0, Number(actor.passive.singleBonus) || 0);
      }
    }
    if(markBonus > 0){
      damage += markBonus;
      log(`💮 Marcas: +${markBonus} de daño extra sobre ${target.name}.`);
    }
    if(shouldConsume){
      if(consumeAbyssalMark(target)) log(`💜 La Marca Abisal se consume en ${target.name}.`);
      // Momijigari / conditional crimson_and_death
      const consBoth = getMoveEffects(move).some(e => e && e.type === 'conditionalDamage' && (e.condition === 'crimson_and_death' || e.consume === 'both') && e.consumeMark);
      if(consBoth){
        if(consumeNamedMark(target, 'crimson')) log(`💮 Marca Carmesí consumida en ${target.name}.`);
        if(consumeNamedMark(target, 'death')) log(`💮 Marca de Muerte consumida en ${target.name}.`);
      }
    }
  }

  // 🌀 CONFUNDIDO: con cierta probabilidad, parte del daño (tras escudo y varianza)
  // no se inflige: se convierte en curación para el objetivo.
  let confuseHeal = 0;
  const confuse = getControlEffect(actor, 'confuse');
  if(confuse && damage > 0 && gameRandom() < getConfuseChance(confuse)){
    confuseHeal = Math.min(damage, Math.round(damage * getConfuseConvert(confuse)));
    damage -= confuseHeal;
  }

  const hpBefore = target.hp;
  target.hp = Math.max(0, target.hp - damage);
  const hpDamage = Math.max(0, hpBefore - target.hp);

  if(ignoresShield && target.shield > 0){
    if(target.hp <= 0){
      // Murió con escudo restante: cuenta como KO y el escudo desaparece.
      target.shield = 0;
    }else if(hpDamage > 0){
      log(`🗡️ ${move.name} ignoró el escudo de ${target.name} y dañó directamente su vida.`);
    }
  }

  if(isCrit){
    log(`⚡ ¡Golpe CRÍTICO! ${actor.name} usó ${move.name} y causó ${hpDamage} a ${target.name}.`);
  } else {
    log(`${actor.name} usó ${move.name} y causó ${hpDamage} a ${target.name}.`);
  }

  if(confuseHeal > 0){
    if(target.hp > 0){
      const reduction = getHealReductionPercent(target);
      const amount = Math.max(0, Math.round(confuseHeal * (1 - reduction / 100)));
      const healed = Math.min(target.maxHp - target.hp, amount);
      target.hp += healed;
      log(`🌀 ${actor.name} está confundido: ${confuseHeal} de su daño se convierte en curación y ${target.name} recupera ${healed} HP${reduction > 0 ? ` (curación reducida ${reduction}%)` : ''}.`);
    }else{
      log(`🌀 ${actor.name} está confundido: parte de su daño se desvaneció.`);
    }
  }

  // El robo de vida usa únicamente el daño que realmente quitó HP.
  const lifestealPercent = getLifestealPercent(actor);
  if(lifestealPercent > 0 && hpDamage > 0 && actor.hp > 0){
    const healAmount = Math.round(hpDamage * lifestealPercent / 100);
    const healed = applyHealing(actor, actor, healAmount, 'Robo de vida');
    if(healed > 0){
      log(`🩸 ${actor.name} recuperó ${healed} HP mediante robo de vida.`);
    }
  }

  // El reflejo usa el daño de HP y no vuelve a reflejarse.
  const reflectPercent = getReflectDamagePercent(target);
  if(reflectPercent > 0 && hpDamage > 0 && actor.hp > 0){
    const reflected = Math.round(hpDamage * reflectPercent / 100);
    if(reflected > 0){
      applyReflectedDamage(target, actor, reflected);
      log(`↩️ ${target.name} reflejó ${reflected} de daño a ${actor.name}.`);
    }
  }

  // CONTRAATAQUE: si el objetivo está en postura de contraataque, responde
  // con su ataque básico (primera habilidad con daño). Un contraataque no
  // provoca otro contraataque.
  if(!move._isCounter && hpDamage > 0 && target.hp > 0 && actor.hp > 0
     && actor !== target && getKeyOfTarget(actor) !== getKeyOfTarget(target)
     && getSpecialEffect(target, 'counter')){
    const basic = (target.moves || []).find(m => m && m.power > 0);
    if(basic){
      log(`↩️ ${target.name} contraataca a ${actor.name}!`);
      applyDamage(target, actor, { ...basic, _isCounter: true });
    }
  }

    if(hpBefore > 0 && target.hp <= 0){
    tryPassiveRevive(target);
  }

  flashHit(getKeyOfTarget(target));
}

/* swap */
function performSwap(player, newIndex, consumeTurn=false){
  const team = state.teams[player];
  if(!team[newIndex]) return;
  if(team[newIndex].hp <= 0) return;

  const oldIndex = state.activeIndex[player];
  if(oldIndex === newIndex) return;

  const oldActor = team[oldIndex];
  state.activeIndex[player] = newIndex;

  log(`${player==='p1'?'Jugador 1': (state.mode==='pve'?'IA':'Jugador 2')} cambió a ${team[newIndex].name}${consumeTurn ? ' (consumió turno)' : ''}.`);

  updateArena();

  if(consumeTurn){
    endTurn(oldActor);
    return true;
  }

  // Un cambio gratuito no pasa por startTurnActions(): si el personaje que
  // entra está aturdido o congelado, debe perder el turno igual que si
  // hubiera empezado su turno así. Al terminar su turno se descuenta la
  // duración del estado; sin esto el stun/congelación no bajaba nunca y
  // el jugador quedaba bloqueado indefinidamente.
  const incoming = team[newIndex];
  if(state.phase === 'battle' && state.turnOwner === player && incoming.hp > 0){
    if(incoming.stunned > 0){
      log(`${incoming.name} entra aturdido y pierde su turno.`);
      endTurn(incoming);
      return true;
    }
    if(hasControlEffect(incoming, 'freeze')){
      log(`❄️ ${incoming.name} entra congelado y pierde su turno.`);
      endTurn(incoming);
      return true;
    }
  }
  return false;
}

/* end turn */
function endTurn(finishedActor = null){
  // 3v3 / motor base. El 4v4 puede envolver esta función; aquí nunca debe "tragarse" el turno.
  try {
    if (state.phase !== 'battle') return;

    const actor = finishedActor || (state.turnOwner ? getActive(state.turnOwner) : null);

    if (actor) {
      try { processEndOfTurnEffects(actor); } catch (e) { console.warn('[endTurn] processEOT', e); }
    }

    // Marca que este jugador ya actuó en la ronda en curso.
    if (!state.roundActed) state.roundActed = { p1: false, p2: false };
    if (state.turnOwner) state.roundActed[state.turnOwner] = true;

    if (state.roundActed.p1 && state.roundActed.p2) {
      state.roundActed.p1 = false;
      state.roundActed.p2 = false;
      const prevOwner = state.turnOwner;
      try {
        const initiative = decideRoundInitiative();
        state.turnOwner = initiative.owner;
        if (state.turnOwner !== prevOwner) {
          log(`⚡ Nueva ronda: ${(state.turnOwner==='p1'?'Jugador 1':(state.mode==='pve'?'IA':'Jugador 2'))} es más rápido (SPD ${initiative.s1} vs ${initiative.s2}) y toma la iniciativa.`);
        }
      } catch (e) {
        state.turnOwner = (prevOwner === 'p1') ? 'p2' : 'p1';
        console.warn('[endTurn] initiative', e);
      }
    } else {
      state.turnOwner = (state.turnOwner === 'p1') ? 'p2' : 'p1';
    }

    try { startTurnActions(); } catch (e) { console.warn('[endTurn] startTurnActions', e); }
    try { updateTurnInfo(); } catch (e) { /* ok */ }
    try { updateArena(); } catch (e) { /* ok */ }

    if (state.mode === 'pve' && state.turnOwner === 'p2' && state.phase === 'battle') {
      setTimeout(() => {
        try { aiTakeTurn(); } catch (e) { console.warn('[IA]', e); }
      }, 900);
    }
  } catch (e) {
    console.warn('[endTurn] fatal', e);
    // Último recurso: alternar turno para no dejar la partida pillada
    try {
      state.turnOwner = (state.turnOwner === 'p1') ? 'p2' : 'p1';
      state.moveLock = false;
      state._aiBusy = false;
      updateTurnInfo();
      updateArena();
      if (state.mode === 'pve' && state.turnOwner === 'p2') {
        setTimeout(() => { try { aiTakeTurn(); } catch (err) {} }, 500);
      }
    } catch (e2) { /* ok */ }
  }
}

/* helpers */
function getActive(player){ return state.teams[player][state.activeIndex[player]]; }
function getKeyOfTarget(target){ 
  for(const p of ['p1','p2']){ 
    const team = state.teams[p]; 
    for(let i=0;i<team.length;i++) 
      if(team[i]===target) return p; 
  } 
  return null; 
}
// Devuelve los objetos de personaje reales (no copias) que siguen vivos.
function getAliveChars(player){ return state.teams[player].filter(c => c && c.hp > 0); }
function getAliveTeam(player){ return state.teams[player].map((c,idx)=>({ idx, name:c.name, hp:c.hp, alive:c.hp>0 })); }

function checkKO(){
  for(const p of ['p1','p2']){ 
    const allDead = state.teams[p].every(ch=>ch.hp<=0); 
    if(allDead){ 
      log(`--- ${(p==='p1'?(state.mode==='pve'?'IA':'Jugador 2'):'Jugador 1')} gana la batalla! ---`); 
      state.phase='ended'; 
      $('moves-area').innerHTML = '<div class="small">Batalla finalizada.</div>'; 
      updateTurnInfo(); 
      if(state.storyMode){
        setTimeout(() => onStoryBattleEnd(p === 'p2' ? 'win' : 'lose'), 1400);
      }
      return true; 
    } 
  }
  
  {
    for(const p of ['p1','p2']){ 
      const team = state.teams[p]; 
      const idx = state.activeIndex[p]; 
      if(team[idx].hp <= 0){ 
        const aliveIdx = team.findIndex(c=>c.hp>0); 
        if(aliveIdx !== -1){ 
          state.activeIndex[p] = aliveIdx; 
          log(`${p==='p1'?'Jugador 1': (state.mode==='pve'?'IA':'Jugador 2')} trae a ${team[aliveIdx].name} al combate (auto).`); 
        } 
      } 
    }
  }
  
  return false;
}

/* modals */
function openSwapModal(player){ 
  const team = state.teams[player]; 
  const modal = createModal(); 
  const card = modal.querySelector('.modal-card'); 
  card.innerHTML = `<h3>Cambiar personaje — ${player==='p1'?'Jugador 1': (state.mode==='pve'?'IA':'Jugador 2')}</h3><div class="small">Elige uno (no consume turno).</div>`; 
  const list = document.createElement('div'); 
  list.className='flex'; 
  list.style.marginTop='10px';
  
  team.forEach((ch,idx)=>{ 
    const node = document.createElement('div'); 
    node.style.marginRight='8px'; 
    node.innerHTML = `<div style="width:88px;height:88px;border-radius:8px;background:#081223;display:flex;align-items:center;justify-content:center;cursor:pointer">${ch.hp>0?`<img src="${ch.img}" style="max-width:80px;max-height:80px">`:' <div class="small muted">KO</div>'}</div><div style="text-align:center;margin-top:6px">${ch.name}</div>`; 
    node.onclick = ()=>{ 
      if(ch.hp<=0) return; 
      performSwap(player, idx, false); 
      closeModal(); 
    }; 
    list.appendChild(node); 
  }); 
  card.appendChild(list); 
  const closeBtn = document.createElement('div'); 
  closeBtn.className='class-btn'; 
  closeBtn.style.marginTop='10px'; 
  closeBtn.innerText='Cerrar'; 
  closeBtn.onclick = closeModal; 
  card.appendChild(closeBtn); 
}

function openTargetModal(player, targets){ 
  return new Promise(res=>{ 
    const modal = createModal(); 
    const card = modal.querySelector('.modal-card'); 
    card.innerHTML = `<h3>Seleccionar objetivo</h3><div class="small">Elige a quién aplicar la habilidad</div>`; 
    const list = document.createElement('div'); 
    list.className='flex'; 
    list.style.marginTop='10px'; 
    targets.forEach(t=>{ 
      const node = document.createElement('div'); 
      node.style.marginRight='8px'; 
      const ch = state.teams[player][t.idx]; 
      node.innerHTML = `<div style="width:88px;height:88px;border-radius:8px;background:#081223;display:flex;align-items:center;justify-content:center;cursor:pointer">${ch.hp>0?`<img src="${ch.img}" style="max-width:80px;max-height:80px">`:'<div class="small muted">KO</div>'}</div><div style="text-align:center;margin-top:6px">${ch.name}</div>`; 
      node.onclick = ()=>{ 
        if(!ch || ch.hp<=0) return; 
        res(t.idx); 
        closeModal(); 
      }; 
      list.appendChild(node); 
    }); 
    card.appendChild(list); 
    const cancel = document.createElement('div'); 
    cancel.className='class-btn'; 
    cancel.style.marginTop='10px'; 
    cancel.innerText='Cancelar (aplicar a sí mismo)'; 
    cancel.onclick = ()=>{ 
      res(null); 
      closeModal(); 
    }; 
    card.appendChild(cancel); 
  }); 
}

function createModal(){ 
  const container = $('modal'); 
  container.style.display='flex'; 
  container.innerHTML = `<div class="modal"><div class="modal-card"></div></div>`; 
  return container; 
}

function closeModal(){ 
  const container = $('modal'); 
  container.style.display='none'; 
  container.innerHTML=''; 
}

/* anims */
function animateAttack(player){ 
  return new Promise(res=>{ 
    const img = $(`fighter-img-${player}`); 
    if(!img){ setTimeout(res, 200); return; }
    const dir = player==='p1'?1:-1; 
    try {
      img.style.transform = `translateX(${30*dir}px)`; 
      setTimeout(()=>{ 
        try { img.style.transform = `translateX(0px)`; } catch(e) {}
        setTimeout(res,300); 
      },350); 
    } catch(e) {
      setTimeout(res, 200);
    }
  }); 
}

function flashHit(playerKey){ 
  if(!playerKey) return;
  const img = $(`fighter-img-${playerKey}`); 
  if(!img) return;
  img.style.filter = 'brightness(1.6) saturate(1.6) hue-rotate(-20deg)'; 
  setTimeout(()=>{ 
    img.style.filter = ''; 
  },300); 
}

/* ui helpers */
function updateTurnInfo(){ 
  let turnText = state.phase==='select' ? 'Turno: selección' : 
                 state.phase==='battle' ? `Turno ${state.turnCount}: ${(state.turnOwner==='p1' ? 'Jugador 1' : (state.mode==='pve'?'IA':'Jugador 2'))}` : 
                 'Batalla finalizada';
  
  if(state.suddenDeath){
    turnText += ' ⚠️ MUERTE SÚBITA';
  }
  
  $('turnInfo').innerText = turnText;
}

/* AI logic (balanced) */
/* IA táctica */
function aiGetMoveEffects(move){
  return getMoveEffects(move);
}

function aiIsSupportMove(move){
  return isSupportMove(move);
}

function aiEstimateDamage(actor, target, move){
  if(!actor || !target || !move || !move.power || move.power <= 0) return 0;
  if(isInvulnerable(target)) return 0;   // no malgasta ataques contra un invulnerable

  const atk = getEffectiveStat(actor, 'atk');
  const def = getEffectiveStat(target, 'def');
  if(def <= 0) return move.power * DAMAGE_MULT;

  return Math.max(0, move.power * (atk / def) * DAMAGE_MULT);
}

function aiEffectBonus(actor, target, move){
  const effects = aiGetMoveEffects(move);
  let score = 0;

  for(const e of effects){
    if(!e) continue;

    if(e.type === 'debuff'){
      const stat = e.stat;
      const current = stat && target ? getEffectiveStat(target, stat) : 0;
      const value = Math.max(0, Number(e.value) || 0);

      if(stat === 'atk'){
        score += current > 0 ? 12 + value * 0.7 : 5;
      }else if(stat === 'def'){
        score += current > 0 ? 15 + value * 0.8 : 5;
      }else if(stat === 'spd'){
        score += current > 0 ? 10 + value * 0.7 : 4;
      }
    }

    if(e.type === 'stun') score += 42;
    if(e.type === 'freeze') score += 48;
    if(e.type === 'charm') score += 35;
    if(e.type === 'fear') score += 27;
    if(e.type === 'confuse') score += 30;
    if(e.type === 'rage') score += 32;
    if(e.type === 'slow') score += 16;

    if(e.type === 'damageOverTime'){
      const status = e.status || 'dot';
      const already = Array.isArray(target?.statusEffects) &&
        target.statusEffects.some(s => s.status === status && s.remaining > 0);

      score += already ? 5 : 17;
      score += Math.min(18, (Number(e.value) || 0) * 0.8);

      // Electrizado: la descarga también alcanza al resto del equipo enemigo.
      if(e.status === 'electrified' && target){
        const key = getKeyOfTarget(target);
        const others = key ? getAliveChars(key).filter(c => c !== target).length : 0;
        score += others * Math.min(10, (Number(e.value) || 0) * 0.6);
      }
    }

    if(e.type === 'lifesteal') score += 18 + normalizePercentValue(e.value) * 0.25;
    if(e.type === 'reflectDamage') score += 20 + normalizePercentValue(e.value) * 0.25;
    if(e.type === 'critChance') score += 20 + normalizePercentValue(e.value) * 0.35;
    if(e.type === 'healReduction') score += 28 + normalizePercentValue(e.value) * 0.45;
    if(e.type === 'accuracyDown') score += 14 + normalizePercentValue(e.value) * 0.3;
    if(e.type === 'cleanse') score += aiCleanseValue(actor, e) * 16;
    if(e.type === 'purgeBuffs'){
      const n = Math.min(countBuffs(target), Math.max(1, Number(e.count) || 1));
      score += n * 14;
    }
  }

  return score;
}

// Debufos que realmente limpiaría un efecto 'cleanse' (según target: self / ally / team).
function aiCleanseValue(actor, e){
  const key = getKeyOfTarget(actor) || 'p2';
  const cap = Math.max(1, Number(e.count ?? e.value) || 1);
  const per = c => Math.min(countDebuffs(c), cap);
  const alive = getAliveChars(key);
  if(e.target === 'team') return alive.reduce((sum, c) => sum + per(c), 0);
  if(e.target === 'ally') return alive.reduce((best, c) => Math.max(best, per(c)), 0);
  return per(actor);
}

function aiChooseSupportTarget(team, actor, move){
  const effects = aiGetMoveEffects(move);
  const allies = team
    .map((c, idx) => ({ c, idx, pct: c.maxHp ? c.hp / c.maxHp : 0 }))
    .filter(x => x.c.hp > 0);

  if(!allies.length) return state.activeIndex.p2;

  if(effects.some(e => e.type === 'heal')){
    const target = allies.slice().sort((a,b) => a.pct - b.pct)[0];
    if(target && target.c.hp < target.c.maxHp * 0.92) return target.idx;
  }

  if(effects.some(e => e.type === 'cleanse' && e.target === 'ally')){
    const worst = allies.slice().sort((a,b) => countDebuffs(b.c) - countDebuffs(a.c))[0];
    if(worst && countDebuffs(worst.c) > 0) return worst.idx;
  }

  // Los buffs se priorizan sobre el personaje activo, salvo que exista
  // una curación urgente para otro aliado.
  const active = allies.find(x => x.c === actor);
  if(active) return active.idx;

  return allies[0].idx;
}

function aiScoreMove(actor, move, enemy, team){
  if(!actor || !move || move.cd !== 0) return -Infinity;

  const effects = aiGetMoveEffects(move);
  const support = aiIsSupportMove(move);
  let score = 0;

  if(support){
    for(const e of effects){
      if(e.type === 'selfHealPct'){
        const missing = 1 - (actor.hp / actor.maxHp);
        score += missing > 0.10 ? 55 + missing * 90 : -15;
      }else if(e.type === 'heal'){
        const injured = team
          .filter(c => c.hp > 0)
          .sort((a,b) => (a.hp/a.maxHp) - (b.hp/b.maxHp))[0];

        if(injured){
          const missing = 1 - injured.hp / injured.maxHp;
          score += missing > 0.08 ? 60 + missing * 100 : -10;
        }
      }else if(e.type === 'shield'){
        const missing = 1 - actor.hp / actor.maxHp;
        score += 24 + missing * 45;
      }else if(e.type === 'tempDef'){
        const missing = 1 - actor.hp / actor.maxHp;
        score += 17 + missing * 35;
      }else if(e.type === 'tempAtk'){
        score += enemy && enemy.hp > enemy.maxHp * 0.25 ? 25 : 8;
      }else if(e.type === 'tempSpd'){
        score += 12;
      }else if(e.type === 'lifesteal'){
        score += 18 + normalizePercentValue(e.value) * 0.25;
      }else if(e.type === 'reflectDamage'){
        score += 20 + normalizePercentValue(e.value) * 0.25;
      }else if(e.type === 'critChance'){
        score += 20 + normalizePercentValue(e.value) * 0.35;
      }else if(e.type === 'accuracyUp'){
        score += 14 + normalizePercentValue(e.value) * 0.25;
      }else if(e.type === 'cleanse'){
        const n = aiCleanseValue(actor, e);
        score += n > 0 ? 20 + n * 18 : -20;
      }else if(e.type === 'counter'){
        score += enemy ? 38 : 0;
      }else if(e.type === 'invulnerable'){
        // Más ganas cuanto más herido está; si ya la tiene, no la repite.
        score += isInvulnerable(actor) ? -60 : 28 + (1 - actor.hp / actor.maxHp) * 80;
      }
    }

    if(effects.some(e =>
      e.type === 'tempAtk' ||
      e.type === 'tempDef' ||
      e.type === 'tempSpd' ||
      e.type === 'lifesteal' ||
      e.type === 'reflectDamage' ||
      e.type === 'critChance'
    )){
      if(!Array.isArray(actor.tempEffects) || actor.tempEffects.length === 0){
        score += 8;
      }
    }

    if(effects.some(e => e.type === 'heal' || e.type === 'selfHealPct')){
      const actorPct = actor.hp / actor.maxHp;
      const allyCriticallyInjured = team.some(c => c.hp > 0 && c.hp < c.maxHp * 0.65);
      if(actorPct > 0.88 && !allyCriticallyInjured) score -= 25;
    }

    return score;
  }

  if(enemy && move.power > 0){
    const estimate = aiEstimateDamage(actor, enemy, move);
    score += estimate;

    if(moveIgnoresShield(move) && enemy.shield > 0){
      score += Math.min(enemy.shield, estimate) * 0.5;
    }

    if(estimate >= enemy.hp){
      score += 130;
    }else if(enemy.hp / enemy.maxHp < 0.25){
      score += 25;
    }
  }

  score += aiEffectBonus(actor, enemy, move);

  if(move.power >= 65 && enemy){
    if(aiEstimateDamage(actor, enemy, move) >= enemy.hp){
      score += 45;
    }else if(enemy.hp / enemy.maxHp > 0.55){
      score += 8;
    }
  }

  if(move.acc != null && move.acc < 0.9){
    score *= 0.92;
  }

  return score;
}

function aiChooseSwapIndex(){
  const actor = getActive('p2');
  const team = state.teams.p2;
  const enemy = getActive('p1');

  if(!actor || !enemy) return -1;

  const candidates = team
    .map((c,idx) => ({ c, idx }))
    .filter(x => x.c.hp > 0 && x.idx !== state.activeIndex.p2);

  if(!candidates.length) return -1;

  const actorPct = actor.hp / actor.maxHp;

  if(actorPct <= 0.28){
    candidates.sort((a,b) => (b.c.hp/b.c.maxHp) - (a.c.hp/a.c.maxHp));
    return candidates[0].idx;
  }

  const currentMoves = actor.moves.filter(m => m.cd === 0);
  const currentBest = currentMoves.length
    ? Math.max(...currentMoves.map(m => aiScoreMove(actor,m,enemy,team)))
    : -Infinity;

  let bestIdx = -1;
  let bestScore = currentBest;

  for(const item of candidates){
    const c = item.c;
    if(c.hp / c.maxHp < 0.35) continue;

    const available = c.moves.filter(m => m.cd === 0);
    if(!available.length) continue;

    const bestForCandidate = Math.max(
      ...available.map(m => aiScoreMove(c,m,enemy,team))
    );

    const threshold = actorPct < 0.50 ? 8 : 28;

    if(bestForCandidate > bestScore + threshold){
      bestScore = bestForCandidate;
      bestIdx = item.idx;
    }
  }

  return bestIdx;
}

function aiChooseAction(options = {}){
  const allowSwap = options.allowSwap !== false;
  const actor = getActive('p2');
  const team = state.teams.p2;
  const enemy = getActive('p1');

  if(!actor || !enemy) return { type:'none' };

  const actorPct = actor.hp / actor.maxHp;

  if(allowSwap){
    const swapIdx = aiChooseSwapIndex();
    const dangerousControl =
      actor.stunned > 0 ||
      hasControlEffect(actor,'freeze') ||
      hasControlEffect(actor,'charm');

    if(swapIdx !== -1){
      const turnsSinceSwap = state.turnCount - (state.aiLastSwapTurn || -999);

      if(
        turnsSinceSwap >= 2 ||
        actorPct <= 0.28 ||
        dangerousControl
      ){
        return { type:'swap', idx:swapIdx };
      }
    }
  }

  const availableMoves = actor.moves.filter(m => m.cd === 0);
  if(!availableMoves.length) return { type:'none' };

  let best = null;
  let bestScore = -Infinity;

  for(const move of availableMoves){
    const score = aiScoreMove(actor, move, enemy, team);
    if(score > bestScore){
      bestScore = score;
      best = move;
    }
  }

  if(!best) return { type:'none' };

  const targetIdx = aiIsSupportMove(best)
    ? aiChooseSupportTarget(team, actor, best)
    : state.activeIndex.p2;

  return {
    type:'use',
    moveId:best.id,
    targetIdx
  };
}

async function aiExecuteAction(action){
  if(!action || action.type !== 'use') return false;

  const actor = getActive('p2');
  if(!actor || actor.hp <= 0) return false;

  const move = actor.moves.find(m => m.id === action.moveId);
  if(!move || move.cd > 0) return false;

  // El personaje que entra mediante un cambio gratuito debe respetar
  // sus propios estados antes de actuar.
  if(actor.stunned > 0){
    log(`😵 ${actor.name} (IA) está aturdido y no puede actuar.`);
    return false;
  }

  if(hasControlEffect(actor, 'freeze')){
    log(`❄️ ${actor.name} (IA) está congelado y no puede actuar.`);
    return false;
  }

  const fear = getControlEffect(actor, 'fear');
  if(fear){
    const failChance = Math.max(0, Math.min(1, Number(fear.failChance) || 0.5));
    if(Math.random() < failChance){
      log(`😨 ${actor.name} (IA) está aterrorizado y pierde su acción.`);
      return false;
    }
  }

  await animateAttack('p2');

  if(Math.random() > getEffectiveAcc(actor, move)){
    log(`IA intentó ${move.name}... ¡Falló!`);
    if(move.baseCooldown) move.cd = move.baseCooldown;
    return true;
  }

  if(move.baseCooldown && move.baseCooldown > 0){
    move.cd = move.baseCooldown;
  }

  const effects = getMoveEffects(move);
  const isSupport = aiIsSupportMove(move);

  if(isSupport){
    const targetIdx = typeof action.targetIdx === 'number'
      ? action.targetIdx
      : state.activeIndex.p2;

    const targetChar = state.teams.p2[targetIdx] || actor;

    effects.forEach(e =>
      applyEffect(actor, targetChar, { ...move, effect:e })
    );
  }else{
    effects.forEach(e => {
      if(e.type === 'lifesteal' || e.type === 'critChance' || e.type === 'reflectDamage'){
        applySpecialEffect(actor, actor, e);
      }
    });

    const targets = getNormalMoveTargets('p2', actor, move);

    targets.forEach(target => {
      if(move.power && move.power > 0){
        applyDamage(actor, target, move);
      }

      effects.forEach(e => {
        if(!e) return;
        if(
          e.type === 'lifesteal' ||
          e.type === 'critChance' ||
          e.type === 'reflectDamage'
        ){
          return;
        }

        if(e.type === 'debuff'){
          applyDebuff(actor, target, e);
        }else if(
          e.type === 'stun' ||
          e.type === 'freeze' ||
          e.type === 'charm' ||
          e.type === 'fear' ||
          e.type === 'slow' ||
          e.type === 'confuse' ||
          e.type === 'rage' ||
          e.type === 'healReduction' ||
          e.type === 'accuracyDown' ||
          e.type === 'purgeBuffs' ||
          e.type === 'damageOverTime'
        ){
          applyStatusEffect(actor, target, e);
        }else if(e.type === 'abyssalMark'){
          applyAbyssalMark(actor, target, e.duration || 2);
        }else if(e.type === 'mark'){
          const mname = e.mark || e.markName;
          if(mname && mname !== true && mname !== 'true' && mname !== 'abyssal'){
            applyNamedMark(actor, target, mname, e.duration || 2);
          }else{
            applyAbyssalMark(actor, target, e.duration || 2);
          }
        }else if(e.type === 'conditionalControl'){
          const cond = e.condition;
          let ok = false;
          if(cond === 'crimson' && hasNamedMark(target, 'crimson')) ok = true;
          if(cond === 'death' && hasNamedMark(target, 'death')) ok = true;
          if(cond === 'crimson_and_death' && hasNamedMark(target, 'crimson') && hasNamedMark(target, 'death')) ok = true;
          if(cond === 'marked' && hasAbyssalMark(target)) ok = true;
          if(ok){
            applyStatusEffect(actor, target, {
              type: e.control || 'stun',
              duration: e.duration || 1,
              prob: e.prob == null ? 1 : e.prob
            });
          }
        }else if(e.mark){
          if(e.mark === true || e.mark === 'true') applyAbyssalMark(actor, target, e.markDuration || e.duration || 2);
          else applyNamedMark(actor, target, e.mark, e.markDuration || e.duration || 2);
        }
      });
    });

    applyAttackSelfEffects(actor, move, effects);
  }

  if(move.baseCooldown && move.baseCooldown > 0){
    move.cd = move.baseCooldown;
  }

  updateArena();
  if(checkKO()) return true;

  return true;
}

async function aiTakeTurn(){
  if(state.phase !== 'battle' || state.turnOwner !== 'p2') return;
  // Evita solapar dos turnos de IA si endTurn programa otro setTimeout.
  // Si el flag quedó pillado de una partida anterior, lo liberamos.
  if(state._aiBusy){
    const stuckSince = state._aiBusySince || 0;
    if (stuckSince && (Date.now() - stuckSince) < 8000) return;
    state._aiBusy = false;
  }
  state._aiBusy = true;
  state._aiBusySince = Date.now();

  let endedBySwap = false;
  try {
    let actor = getActive('p2');
    if(!actor){
      endTurn();
      return;
    }

    if(actor.hp <= 0){
      const aliveIdx = state.teams.p2.findIndex(c=>c.hp>0);

      if(aliveIdx !== -1){
        if(performSwap('p2', aliveIdx, false)){
          endedBySwap = true;
          return;   // el reemplazo perdió el turno (stun/congelado)
        }
        actor = getActive('p2');
      }

      if(!actor || actor.hp <= 0){
        endTurn(actor);
        return;
      }
    }

    if(actor.stunned > 0 || hasControlEffect(actor, 'freeze')){
      log(actor.stunned > 0
        ? `IA está aturdida y pierde su turno.`
        : `IA está congelada y pierde su turno.`
      );
      endTurn(actor);
      return;
    }

    const fear = getControlEffect(actor, 'fear');
    if(fear){
      const failChance = Math.max(0, Math.min(1, Number(fear.failChance) || 0.5));
      if(Math.random() < failChance){
        log(`😨 ${actor.name} (IA) está aterrorizada y pierde su turno.`);
        endTurn(actor);
        return;
      }
    }

    let action = aiChooseAction();
    await new Promise(r=>setTimeout(r, 650));
    if(state.phase !== 'battle' || state.turnOwner !== 'p2') return;

    if(action && action.type === 'swap'){
      const swapLostTurn = performSwap('p2', action.idx, false);
      state.aiLastSwapTurn = state.turnCount;
      if(swapLostTurn){
        endedBySwap = true;
        return;
      }

      actor = getActive('p2');

      if(!actor || actor.hp <= 0){
        endTurn(actor);
        return;
      }

      log(`🧠 La IA cambió de personaje y ahora actúa con ${actor.name}.`);

      action = aiChooseAction({ allowSwap:false });
      await new Promise(r=>setTimeout(r, 350));
      if(state.phase !== 'battle' || state.turnOwner !== 'p2') return;
    }

    if(action && action.type === 'use'){
      try {
        await aiExecuteAction(action);
      } catch (err) {
        console.warn('[IA] error al ejecutar acción', err);
        log('⚠️ La IA tuvo un error al actuar y pasa el turno.');
      }

      if(state.phase === 'ended') return;
      if(state.turnOwner === 'p2' && state.phase === 'battle'){
        endTurn(getActive('p2') || actor);
      }
      return;
    }

    // Sin acción usable (todos en CD, etc.): pasa turno.
    if(state.turnOwner === 'p2' && state.phase === 'battle'){
      endTurn(getActive('p2') || actor);
    }
  } catch (err) {
    console.warn('[IA] error en aiTakeTurn', err);
    log('⚠️ La IA se bloqueó y se fuerza el paso de turno.');
    try {
      if(state.phase === 'battle' && state.turnOwner === 'p2') endTurn(getActive('p2'));
    } catch (e2) { console.warn(e2); }
  } finally {
    state._aiBusy = false;
  }
}

/* utility shuffle */
function shuffleArray(a){ 
  for(let i=a.length-1;i>0;i--){ 
    const j=Math.floor(Math.random()*(i+1)); 
    [a[i],a[j]]=[a[j],a[i]]; 
  } 
  return a; 
}

/* UI init and hooks */
$('startBtn').addEventListener('click', ()=> {
  // Evita que, si el botón sigue siendo accesible, se pueda relanzar
  // startBattle() (y por tanto reiniciar la batalla desde cero con el
  // equipo modificado) mientras ya hay un combate en curso.
  if(state.phase !== 'select') return;
  startBattle();
});
$('restartBtn').addEventListener('click', ()=> location.reload());

/* Botón «🏠 Volver al inicio» (pantalla de combate y fase de baneos).
   Recarga la página, que es lo más limpio: corta los turnos de la IA y la música
   pendientes y te deja en el menú principal. Si hay un combate en curso, pide confirmación. */
function goHome(){
  if(state.phase === 'battle' && !confirm('¿Volver al inicio? Se perderá el combate en curso.')) return;
  // Suena cancel.mp3 y se espera un instante antes de recargar, o la recarga cortaría el sonido.
  if(window.SFX) SFX.play('cancel');
  setTimeout(() => location.reload(), 350);
}
['home-back', 'ban-home-back'].forEach(id => {
  const btn = $(id);
  if(btn) btn.addEventListener('click', goHome);
});

/* Hooks de la fase de baneos */
function setupBanUI(){
  const input = $('ban-search');
  if(!input) return;   // el HTML no tiene la fase de baneos
  input.addEventListener('input', () => {
    state.banSearch = input.value;
    renderBanGrid();
  });
  input.addEventListener('keydown', (e) => {
    if(e.key === 'Escape'){ state.banSearch = ''; input.value = ''; renderBanGrid(); }
  });
  $('ban-clear').addEventListener('click', () => {
    state.banSearch = '';
    input.value = '';
    renderBanGrid();
    input.focus();
  });
  $('ban-confirm').addEventListener('click', () => {
    if(state.banPending) commitBan(state.banPending);
  });
  $('ban-blank').addEventListener('click', () => commitBan(null));
}

function setupGlossaryUI(){
  const input = $('glossary-search');
  if(!input) return;   // el HTML no tiene el glosario
  input.addEventListener('input', () => {
    state.glossarySearch = input.value;
    renderGlossaryGrid();
  });
  input.addEventListener('keydown', (e) => {
    if(e.key === 'Escape'){ state.glossarySearch = ''; input.value = ''; renderGlossaryGrid(); }
  });
  $('glossary-clear').addEventListener('click', () => {
    state.glossarySearch = '';
    input.value = '';
    renderGlossaryGrid();
    input.focus();
  });
  $('glossary-back').addEventListener('click', closeGlossary);
  $('glossary-detail-close').addEventListener('click', closeCharacterDetail);
  $('glossary-detail').addEventListener('click', (e) => {
    if(e.target.id === 'glossary-detail') closeCharacterDetail();
  });
  document.addEventListener('keydown', (e) => {
    if(e.key === 'Escape' && $('glossary-detail').style.display === 'flex') closeCharacterDetail();
  });
}

function setupStoryUI(){
  const backBtn = $('story-back');
  if(!backBtn) return;   // el HTML no tiene el Modo Historia
  backBtn.addEventListener('click', closeStoryMode);
  const titleEl = $('story-head-title');
  if(titleEl && typeof STORY_TITLE !== 'undefined') titleEl.innerText = '📖 ' + STORY_TITLE;

  const surrenderBtn = $('story-surrender-btn');
  if(surrenderBtn) surrenderBtn.addEventListener('click', surrenderStoryBattle);
}

function initAll(){ 
  state.mode = window.GAME_MODE || state.mode || 'pvp'; 
  initSelection(); 
  updateArena(); 
  updateInfoText(); 
  updateTurnInfo(); 
  renderMovesArea(); 
}

window.addEventListener('load', ()=>{ setupBanUI(); setupGlossaryUI(); setupStoryUI(); initAll(); });

window._state = state;
window.startMode = startMode;
window.statIconHtml = statIconHtml;
window.statIconSrc = statIconSrc;
window.STAT_ICON = STAT_ICON;
window.commitBan = commitBan;
window.openGlossary = openGlossary;
window.openStoryMode = openStoryMode;
window.performSwap = performSwap;
window.setFilter = function(p,c){ state.filter[p]=c; renderPanel(p); };
window.showClassMenu = showClassMenu;

/* ========== Barrera / Silencio / Sealing Magic (antes barrera.js) ==========
   Integrado en game.js. Secre Swallowtail y cualquier ficha pueden usarlo.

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
   renderMovesArea, startTurnActions y processEndOfTurnEffects.
   Se instala en un setTimeout tras DOMContentLoaded para quedar por encima de pasivas.js.
*/
(function () {
  'use strict';

  const enemyOf = key => key === 'p1' ? 'p2' : 'p1';
  const CUSTOM_SUPPORT = new Set(['sealingMagic', 'silence', 'counterHighestAtk']);
  const inBattle = () => typeof state !== 'undefined' && state && state.phase === 'battle';
  const grantsOf = ch => (ch && Array.isArray(ch.shieldGrants)) ? ch.shieldGrants : [];
  const effectsOfMove = m => (typeof getMoveEffects === 'function') ? getMoveEffects(m) : [];
  const basicOf = ch => (ch && ch.moves && ch.moves[0]) || null;
  const isSilenced = ch => {
    if (!ch) return false;
    if (ch.silenced > 0) return true;
    return Array.isArray(ch.controlEffects) && ch.controlEffects.some(e => e && e.type === 'silence' && (e.remaining || 0) > 0);
  };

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
    const dur = Math.max(1, Number(duration) || 2);
    ch.silenced = Math.max(ch.silenced || 0, dur);
    // También como estado de control para que salga en la UI como el resto de debuffs.
    if (!Array.isArray(ch.controlEffects)) ch.controlEffects = [];
    const existing = ch.controlEffects.find(e => e && e.type === 'silence');
    if (existing) {
      existing.remaining = Math.max(existing.remaining || 0, ch.silenced);
    } else {
      ch.controlEffects.push({ type: 'silence', remaining: ch.silenced });
    }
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
      const ek = enemyOf(own);
      let foe = null;
      // 4v4: silenciar al objetivo seleccionado (no al “activo” de 3v3).
      try {
        if (typeof state !== 'undefined' && state.mode4v4 && window.Modo4v4 && window.Modo4v4.V4) {
          const V4 = window.Modo4v4.V4;
          const idx = (own === 'p1') ? (V4.targetIdx || 0) : (V4.aiTargetIdx || 0);
          const team = state.teams[ek] || [];
          foe = team[idx];
          if (!foe || foe.hp <= 0) {
            foe = team.find(c => c && c.hp > 0) || null;
          }
        }
      } catch (err) { /* ok */ }
      if (!foe || foe.hp <= 0) foe = getActive(ek);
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
      } catch (err) { console.warn('[barrera]', err); }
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
      } catch (err) { console.warn('[barrera]', err); }
      const r = _ae.apply(this, arguments);
      try {
        if (blockShield && (target.shield || 0) > shBefore) {
          target.shield = shBefore;
          log(`🚫 ${target.name} es inmune a [Barrera]: no puede recibir escudo.`);
        }
      } catch (err) { console.warn('[barrera]', err); }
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
      } catch (err) { console.warn('[barrera]', err); }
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
      } catch (err) { console.warn('[barrera]', err); }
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
      } catch (err) { console.warn('[barrera]', err); }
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
      } catch (err) { console.warn('[barrera]', err); }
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
        // Mantener el controlEffect 'silence' alineado con ch.silenced
        if (Array.isArray(ch.controlEffects)) {
          ch.controlEffects = ch.controlEffects.filter(e => {
            if (!e || e.type !== 'silence') return true;
            e.remaining = ch.silenced;
            return ch.silenced > 0;
          });
        }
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
      } catch (err) { console.warn('[barrera]', err); }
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
      } catch (err) { console.warn('[barrera]', err); }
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
      console.warn('[barrera] no se encontró el motor de combate; barrera/silencio desactivados');
      return;
    }
    hookDamage(); hookApplyEffect(); hookResolve(); hookMovesArea(); hookAI(); hookArena(); hookEndOfTurn(); hookTurnStart();
    console.log('[barrera] barrera, silencio y Sealing Magic activos');
  }

  // Tras pasivas.js (también en DOMContentLoaded): instalar en el siguiente tick.
  function schedule() {
    setTimeout(init, 0);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', schedule);
  else schedule();
})();
