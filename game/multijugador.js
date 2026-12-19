/* multijugador.js — Modo Multijugador online (1 contra 1)
   ---------------------------------------------------------------------------
   Partida por internet entre dos jugadores, cada uno desde su dispositivo.
   Usa PeerJS (WebRTC): NO necesita servidor propio. Funciona en cualquier
   hosting estático. Los dos jugadores se conectan con un código de sala.

   INSTALACIÓN (juego.html), DESPUÉS de perfil.js:
       <script src="multijugador.js" defer></script>
   Además game.js debe ser la versión que trae  gameRandom()  (viene incluida).

   CÓMO FUNCIONA
     - Los dos navegadores ejecutan el MISMO motor de combate (game.js) con la
       misma semilla aleatoria. Solo se envían las ACCIONES (baneo, equipo,
       habilidad, cambio, rendición), no el estado completo.
     - El anfitrión es Jugador 1 y el invitado es Jugador 2.
     - Tras cada acción ambos comparan una huella (hash) del estado. Si no
       coinciden, el anfitrión envía una copia del estado y se resincroniza.
     - Las estadísticas del perfil NO cuentan estas partidas.

   MODO ESPECTADOR
     - Cualquiera puede entrar a una sala con su código pulsando «👁 Ver como
       espectador». El anfitrión (J1) reenvía a los espectadores cada acción y
       ellos la reproducen con el mismo motor y la misma semilla, así que ven
       animaciones y registro de combate igual que los jugadores.
     - Quien entra con la partida ya empezada recibe una copia del estado.
     - Si un espectador se desincroniza, pide una copia nueva al anfitrión.
     - Los espectadores no pueden actuar, ni cuentan en estadísticas.

   NOTAS
     - Necesita conexión a internet para cargar PeerJS y para que los dos
       jugadores se encuentren (servidor de señalización público de PeerJS).
     - Con algunas redes (CGNAT, firewalls estrictos) WebRTC puede no conectar.
   ------------------------------------------------------------------------- */
(function () {
  'use strict';

  const VERSION = 2;
  const PEER_SOURCES = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'
  ];
  const ID_PREFIX = 'batallamejorada-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const NICK_KEY = 'batalla-mp-nick';
  const PING_MS = 4000;
  const PEER_TIMEOUT_MS = 45000;

  const byId = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const cleanNick = s => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
  const safeLog = m => { try { if (typeof log === 'function') log(m); } catch (e) { /* ignorar */ } };

  /* ---------------- Estado del multijugador ---------------- */
  const MP = {
    active: false, role: null, isHost: false,
    peer: null, conn: null, code: '',
    bans: false, seed: 0, teamSize: 3, bansPerPlayer: 4,
    nick: { me: 'Jugador', opp: 'Rival' },
    ready: { me: false, opp: false },
    started: false, oppTeamIds: null, oppSkins: {},
    queue: [], draining: false,
    applied: 0, hashes: { me: {}, opp: {} },
    applyingRemote: false, presetTarget: null, busy: false, frozen: false,
    rematch: { me: false, opp: false },
    lastSeen: 0, leaving: false, ended: false, installed: false, pingTimer: null,
    desyncs: 0,
    avatar: { me: null, opp: null },
    timer: { key: null, deadline: 0, firedKey: null, int: null },
    // --- espectadores ---
    spectator: false,                    // true si ESTE navegador es espectador
    specs: [],                           // (anfitrión) conexiones de espectadores ya sincronizados
    specLog: [],                         // (anfitrión) historial reenviable de la partida actual
    specNames: [],                       // (anfitrión) nombres de espectadores
    specCount: 0,
    mySkins: {},
    pn: { p1: 'Jugador 1', p2: 'Jugador 2' }, pa: { p1: null, p2: null },   // (espectador) nombres y avatares
    specDone: false, specResync: false
  };
  const MAX_SPECTATORS = 8;

  function teamSize() {
    return (MP.teamSize === 4) ? 4 : 3;
  }
  function applyFormatToState() {
    const n = teamSize();
    const withBans = !!MP.bans;
    const bansN = withBans ? (n === 4 ? 5 : (MP.bansPerPlayer > 0 ? MP.bansPerPlayer : 4)) : 4;
    state.bansPerPlayer = bansN;
    state.mode4v4 = (n === 4);
    if (n === 4) {
      try {
        if (window.Modo4v4 && window.Modo4v4.V4) {
          window.Modo4v4.V4.active = true;
          window.Modo4v4.V4.onlyUnlocked = true; // colección multijugador
          window.Modo4v4.V4.withBans = withBans;
        }
      } catch (e) { /* ok */ }
    } else {
      try {
        if (window.Modo4v4 && window.Modo4v4.V4) window.Modo4v4.V4.active = false;
      } catch (e) { /* ok */ }
    }
    // Forzar reglas de selección 4v4
    if (typeof window.renderSlots === 'function') {
      try { window.renderSlots('p1'); window.renderSlots('p2'); } catch (e) { /* ok */ }
    }
    if (typeof window.updateInfoText === 'function') {
      try { window.updateInfoText(); } catch (e) { /* ok */ }
    }
    if (typeof window.updateStartBtn === 'function') {
      try { window.updateStartBtn(); } catch (e) { /* ok */ }
    }
  }

  /* 4v4: objetivo enemigo elegido por cada jugador (V4.targetIdx = p1, V4.aiTargetIdx = p2).
     Se envía con cada acción y se guarda en la copia de resincronización para que ambos lados coincidan. */
  function v4Obj() { try { return (state.mode4v4 && window.Modo4v4 && window.Modo4v4.V4) || null; } catch (e) { return null; } }
  function getV4Tidx(role) { const V = v4Obj(); return V ? (role === 'p1' ? V.targetIdx : V.aiTargetIdx) : undefined; }
  function setV4Tidx(role, i) {
    const V = v4Obj();
    if (!V || !Number.isInteger(i) || i < 0 || i > 3) return;
    if (role === 'p1') V.targetIdx = i; else V.aiTargetIdx = i;
  }

  const oppRole = () => (MP.role === 'p1' ? 'p2' : 'p1');
  const nickOf = p => (MP.spectator ? MP.pn[p] : (p === MP.role ? MP.nick.me : MP.nick.opp));
  const avatarOf = p => (MP.spectator ? MP.pa[p] : (p === MP.role ? MP.avatar.me : MP.avatar.opp));

  /* ---------------- Perfil (icono y nombre) ---------------- */
  function myProfile() {
    try { return (window.PERFIL && window.PERFIL.load && window.PERFIL.load()) || {}; }
    catch (e) { return {}; }
  }
  function avatarImg(id) {
    if (!id || typeof id !== 'string') return null;
    try { const b = typeof findBaseById === 'function' ? findBaseById(id) : null; return b ? b.img : null; }
    catch (e) { return null; }
  }

  /* ---------------- Límite de tiempo por turno ---------------- */
  const TURN_MS = 3 * 60 * 1000;   // 3 minutos

  function ensureTimerEl() {
    let el = byId('mp-timer');
    if (!el) {
      const anchor = byId('turnInfo');
      if (!anchor || !anchor.parentNode) return null;
      el = document.createElement('span');
      el.id = 'mp-timer';
      el.className = 'mp-timer';
      el.style.display = 'none';
      anchor.parentNode.insertBefore(el, anchor.nextSibling);
    }
    return el;
  }

  function fmtTime(ms) {
    const s = Math.ceil(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function tickTurnTimer() {
    const el = ensureTimerEl();
    if (!el) return;
    if (!MP.active || state.phase !== 'battle' || MP.ended) {
      el.style.display = 'none';
      MP.timer.key = null;
      return;
    }
    const key = state.turnCount + '|' + state.turnOwner;
    if (key !== MP.timer.key) { MP.timer.key = key; MP.timer.deadline = Date.now() + TURN_MS; }
    const left = Math.max(0, MP.timer.deadline - Date.now());
    const mine = state.turnOwner === MP.role;
    el.style.display = 'inline-flex';
    el.className = 'mp-timer' + (mine ? ' mine' : '') + (left <= 30000 ? ' low' : '');
    el.textContent = `⏱ ${fmtTime(left)}${mine ? '' : ' · ' + nickOf(state.turnOwner)}`;
    if (left <= 0 && mine) handleTurnTimeout(key);
  }

  /* Solo el jugador al que le toca decide el salto de turno; el rival lo recibe como acción. */
  function handleTurnTimeout(key) {
    if (MP.timer.firedKey === key || MP.ended || MP.frozen) return;
    if (MP.busy || state.moveLock || MP.draining) {
      // Hay una acción a medias: si es el selector de objetivo, se cancela (se aplica a sí mismo).
      if (MP.busy && !state.moveLock) {
        const m = byId('modal');
        if (m && m.style.display !== 'none') {
          const btns = m.querySelectorAll('.class-btn');
          if (btns.length) btns[btns.length - 1].click();
        }
      }
      MP.timer.deadline = Date.now() + 1500;
      return;
    }
    MP.timer.firedKey = key;
    try { if (typeof closeModal === 'function') closeModal(); } catch (e) { /* ignorar */ }
    safeLog(`⏱ ${esc(MP.nick.me)} se quedó sin tiempo y pierde el turno.`);
    send({ t: 'skip' });
    window.endTurn(getActive(MP.role));
    afterAction();
  }

  function startTurnTimerLoop() {
    if (MP.timer.int) return;
    MP.timer.int = setInterval(tickTurnTimer, 500);
  }

  /* ---------------- Cartel de emparejamiento (icono + nombre) ---------------- */
  function renderVsBanner() {
    const root = byId('game-root');
    if (!root) return;
    let el = byId('mp-vs');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mp-vs';
      el.className = 'mp-vs';
      root.insertBefore(el, root.firstChild);
    }
    const side = p => {
      const img = avatarImg(avatarOf(p));
      const av = img
        ? `<img src="${esc(img)}" alt="" onerror="this.replaceWith(document.createTextNode('🎮'))">`
        : '🎮';
      const me = p === MP.role ? ' <small>(tú)</small>' : '';
      return `<div class="mp-vs-side ${p}"><span class="mp-vs-av">${av}</span>
        <span class="mp-vs-name">${esc(nickOf(p))}${me}</span></div>`;
    }
    el.innerHTML = `${side('p1')}<span class="mp-vs-vs">VS</span>${side('p2')}`;
    el.style.display = 'flex';
    updateSpecBadge();
  }

  /* Contador de espectadores («👁 3») dentro del cartel de la partida. */
  function updateSpecBadge() {
    const el = byId('mp-vs');
    if (!el) return;
    let b = byId('mp-spec-badge');
    if (!MP.specCount) { if (b) b.style.display = 'none'; return; }
    if (!b) {
      b = document.createElement('span');
      b.id = 'mp-spec-badge';
      b.className = 'mp-spec-badge';
      el.appendChild(b);
    }
    b.style.display = '';
    b.textContent = '👁 ' + MP.specCount;
    b.title = MP.specCount === 1 ? '1 espectador' : MP.specCount + ' espectadores';
  }

  /* ---------------- Aleatoriedad compartida (mulberry32) ----------------
     game.js llama a gameRandom(), que usa window.__mpRng si existe. */
  let rngS = 0;
  function seedRng(seed) {
    rngS = seed >>> 0;
    window.__mpRng = function () {
      rngS = (rngS + 0x6D2B79F5) >>> 0;
      let t = rngS;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randomSeed() {
    try {
      const a = new Uint32Array(1);
      (window.crypto || crypto).getRandomValues(a);
      return a[0] >>> 0;
    } catch (e) { return (Math.random() * 4294967296) >>> 0; }
  }

  /* ---------------- Utilidades ---------------- */
  function waitFor(cond, ms) {
    return new Promise(res => {
      const t0 = Date.now();
      (function tick() {
        if (cond()) return res(true);
        if (Date.now() - t0 > ms) return res(false);
        setTimeout(tick, 40);
      })();
    });
  }

  function hashState() {
    const parts = [state.turnOwner, state.turnCount, state.phase, state.activeIndex.p1, state.activeIndex.p2,
      state.suddenDeath ? 1 : 0, JSON.stringify(state.roundActed || {}), rngS];
    ['p1', 'p2'].forEach(p => state.teams[p].forEach(c => {
      parts.push(c.id, c.hp, c.shield, c.stunned, c.tempAtk, c.tempDef, c.tempSpd,
        c.moves.map(m => m.cd).join(','),
        (c.statusEffects || []).length, (c.controlEffects || []).length,
        (c.debuffEffects || []).length, (c.tempEffects || []).length, (c.specialEffects || []).length);
    }));
    const s = parts.join('|');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }

  function send(msg) {
    try { if (MP.conn && MP.conn.open) MP.conn.send(msg); } catch (e) { /* conexión cerrada */ }
    // Las acciones del anfitrión también se reenvían a los espectadores.
    if (MP.isHost && !MP.spectator && SPEC_ACTIONS[msg.t]) relaySpec({ t: msg.t, by: 'p1', id: msg.id, moveId: msg.moveId, target: msg.target, idx: msg.idx, tidx: msg.tidx });
  }

  /* ---------------- Espectadores: lado anfitrión ---------------- */
  const SPEC_ACTIONS = { ban: 1, move: 1, swap: 1, surrender: 1, skip: 1 };
  const sendTo = (conn, msg) => { try { if (conn && conn.open) conn.send(msg); } catch (e) { /* ignorar */ } };

  /* Añade un elemento al historial y lo envía a todos los espectadores. */
  function relaySpec(item) {
    item.i = MP.specLog.length;
    MP.specLog.push(item);
    MP.specs.forEach(c => sendTo(c, item));
  }
  function broadcastSpecCount() {
    MP.specCount = MP.specs.length;
    const m = { t: 'scount', n: MP.specCount };
    MP.specs.forEach(c => sendTo(c, m));
    send(m);
    updateSpecBadge();
  }
  function sendConfigToSpec(conn) {
    sendTo(conn, { t: 'sconfig', bans: MP.bans, seed: MP.seed, teamSize: teamSize(), bansPerPlayer: MP.bansPerPlayer || (teamSize()===4?5:4),
      pn: { p1: MP.nick.me, p2: MP.nick.opp }, pa: { p1: MP.avatar.me, p2: MP.avatar.opp } });
  }

  function onSpecConnection(conn) {
    const md = conn.metadata || {};
    const nick = cleanNick(md.nick) || 'Espectador';
    const finish = () => {
      if (MP.specs.length >= MAX_SPECTATORS) { sendTo(conn, { t: 'sfull' }); setTimeout(() => { try { conn.close(); } catch (e) { /* ignorar */ } }, 300); return; }
      conn._nick = nick;
      conn.on('data', msg => onSpecData(conn, msg));
      const gone = () => {
        const k = MP.specs.indexOf(conn);
        if (k >= 0) { MP.specs.splice(k, 1); broadcastSpecCount(); safeLog(`👁 ${esc(nick)} ha dejado de ver la partida.`); }
      };
      conn.on('close', gone);
      conn.on('error', gone);
      joinSpec(conn);
    };
    if (conn.open) finish(); else conn.on('open', finish);
  }

  /* Pone al espectador al día: configuración, baneos, equipos y, si ya hay batalla, una copia del estado. */
  async function joinSpec(conn) {
    if (!MP.active || !MP.seed) {
      // Aún no hay partida: se queda esperando y se le avisará con 'sconfig' cuando empiece.
      MP.specWaiting = (MP.specWaiting || []).concat(conn);
      sendTo(conn, { t: 'shello', active: false });
      return;
    }
    sendTo(conn, { t: 'shello', active: true });
    const battle = state.phase === 'battle' || state.phase === 'ended';
    if (battle) await waitFor(() => !state.moveLock && !MP.busy && !MP.draining, 8000);
    if (!conn.open) return;
    sendConfigToSpec(conn);
    // Todo lo siguiente es síncrono: ningún elemento nuevo del historial se cuela entre medias.
    const hist = MP.specLog.filter(m => m.t === 'ban' || m.t === 'steams' || m.t === 'sdone');
    hist.forEach(m => sendTo(conn, m));
    if (battle) sendTo(conn, { t: 'ssnap', init: true, data: buildSnap() });
    MP.specs.push(conn);
    safeLog(`👁 ${esc(conn._nick)} ve la partida como espectador.`);
    broadcastSpecCount();
  }

  function onSpecData(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'resync_req') sendSpecResync(conn);
  }
  async function sendSpecResync(conn) {
    await waitFor(() => !state.moveLock && !MP.busy && !MP.draining, 8000);
    if (conn.open && state.phase !== 'select') sendTo(conn, { t: 'ssnap', init: false, data: buildSnap() });
  }

  function buildSnap() {
    return JSON.parse(JSON.stringify({
      teams: state.teams, activeIndex: state.activeIndex, turnOwner: state.turnOwner,
      turnCount: state.turnCount, suddenDeath: state.suddenDeath, roundActed: state.roundActed,
      phase: state.phase, rng: rngS, applied: MP.applied, logLen: MP.specLog.length,
      v4: v4Obj() ? { order: v4Obj().order, pos: v4Obj().orderPos, t: v4Obj().targetIdx, a: v4Obj().aiTargetIdx } : null
    }));
  }

  /* ---------------- PeerJS ---------------- */
  function loadPeerLib() {
    if (window.Peer) return Promise.resolve();
    return new Promise((res, rej) => {
      let i = 0;
      const next = () => {
        if (i >= PEER_SOURCES.length) return rej(new Error('No se pudo cargar PeerJS. Comprueba tu conexión.'));
        const s = document.createElement('script');
        s.src = PEER_SOURCES[i++];
        s.onload = () => (window.Peer ? res() : next());
        s.onerror = next;
        document.head.appendChild(s);
      };
      next();
    });
  }

  const randomCode = () => {
    let c = '';
    for (let i = 0; i < 5; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return c;
  };

  function setStatus(msg, isError) {
    const el = byId('mp-status');
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = isError ? '#fca5a5' : '';
  }


  /* Mensajes de error de red comprensibles (y el error real en la consola del navegador, F12). */
  function netErrorText(err) {
    const t = (err && (err.type || err.message)) || 'desconocido';
    try { console.error('[multijugador] error de red:', err); } catch (e) { /* ignorar */ }
    const hints = {
      'network': 'No se pudo contactar con el servidor de salas. Revisa tu conexión a internet, la VPN o el antivirus/firewall.',
      'server-error': 'El servidor de salas no responde ahora mismo. Inténtalo de nuevo en unos minutos.',
      'socket-error': 'Se cortó la conexión con el servidor de salas. Inténtalo de nuevo.',
      'socket-closed': 'Se cerró la conexión con el servidor de salas. Inténtalo de nuevo.',
      'webrtc': 'No se pudo abrir la conexión directa con el otro jugador (red o firewall).',
      'negotiation-failed': 'No se pudo abrir la conexión directa con el otro jugador (red o firewall).',
      'browser-incompatible': 'Este navegador no admite WebRTC. Prueba con Chrome, Edge o Firefox actualizados.',
      'unavailable-id': 'Ese código de sala ya está en uso. Inténtalo de nuevo.'
    };
    return (hints[t] || 'Error de conexión') + ' (' + t + ')';
  }

  function resetNetwork() {
    MP.leaving = true;
    if (MP.pingTimer) { clearInterval(MP.pingTimer); MP.pingTimer = null; }
    try { if (MP.conn) MP.conn.close(); } catch (e) { /* ignorar */ }
    try { if (MP.peer) MP.peer.destroy(); } catch (e) { /* ignorar */ }
    MP.conn = null; MP.peer = null; MP.code = '';
    MP.leaving = false;
  }

  function hideAllSteps() {
    ['mp-step-format','mp-step-bans','mp-step-choose','mp-step-wait'].forEach(id => {
      const el = byId(id); if (el) el.style.display = 'none';
    });
  }
  function showFormat() {
    hideAllSteps();
    byId('mp-step-format').style.display = '';
  }
  function showBansStep() {
    hideAllSteps();
    byId('mp-step-bans').style.display = '';
    const n = teamSize();
    byId('mp-fmt-label').textContent = `(${n}v${n})`;
    byId('mp-ban-hint').textContent = n === 4
      ? 'En 4v4 con bans: 5 baneos por jugador.'
      : 'En 3v3 con bans: 4 baneos por jugador.';
  }
  function showRoomStep() {
    hideAllSteps();
    byId('mp-step-choose').style.display = '';
    const n = teamSize();
    const bansTxt = MP.bans ? (` · ${n === 4 ? 5 : 4} bans`) : ' · sin bans';
    byId('mp-summary').textContent = `(${n}v${n}${bansTxt})`;
    if (byId('mp-bans')) byId('mp-bans').checked = !!MP.bans;
  }
  function showChoose() {
    // compat: volver al paso de sala si ya hay formato, si no al formato
    byId('mp-step-wait').style.display = 'none';
    if (MP.teamSize === 3 || MP.teamSize === 4) showRoomStep();
    else showFormat();
  }
  function pickFormat(n) {
    MP.teamSize = (n === 4) ? 4 : 3;
    showBansStep();
  }
  function pickBans(withBans) {
    MP.bans = !!withBans;
    MP.bansPerPlayer = MP.bans ? (teamSize() === 4 ? 5 : 4) : 4;
    showRoomStep();
  }

  function failLobby(msg) {
    resetNetwork();
    if (!MP.active) { MP.spectator = false; MP.role = null; }
    showChoose();
    setStatus(msg, true);
  }

  async function createRoom() {
    const nick = cleanNick(byId('mp-nick').value) || 'Jugador';
    saveNick(nick);
    MP.nick.me = nick;
    // MP.teamSize / MP.bans ya elegidos en el asistente
    if (byId('mp-bans')) MP.bans = !!byId('mp-bans').checked;
    MP.bansPerPlayer = MP.bans ? (teamSize() === 4 ? 5 : 4) : 4;
    MP.isHost = true; MP.role = 'p1';
    setStatus('Conectando con el servidor de salas…');
    try { await loadPeerLib(); } catch (e) { return failLobby(e.message); }

    const tryCreate = attempt => {
      const code = randomCode();
      let peer;
      try { peer = new window.Peer(ID_PREFIX + code, { debug: 0 }); }
      catch (e) { return failLobby('No se pudo crear la sala: ' + e.message); }
      MP.peer = peer;
      let roomOpened = false;
      const openTimer = setTimeout(() => {
        if (!roomOpened && MP.peer === peer && !MP.active) failLobby('No se pudo contactar con el servidor de salas (tiempo agotado). Revisa tu conexión a internet, la VPN o el firewall.');
      }, 15000);
      // Si el servidor de salas corta la conexión con el anfitrión, se vuelve a registrar la sala.
      peer.on('disconnected', () => { if (roomOpened && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* ignorar */ } } });
      peer.on('open', () => {
        roomOpened = true; clearTimeout(openTimer);
        MP.code = code;
        byId('mp-step-choose').style.display = 'none';
        byId('mp-step-wait').style.display = '';
        byId('mp-code-show').textContent = code;
        byId('mp-wait-msg').textContent = 'Comparte este código con tu rival y espera a que se conecte…';
        setStatus('');
      });
      peer.on('connection', conn => {
        if (conn.metadata && conn.metadata.spectator) return onSpecConnection(conn);
        if (MP.conn) { try { conn.close(); } catch (e) { /* ignorar */ } return; }
        MP.conn = conn;
        attachConn(conn);
      });
      peer.on('error', err => {
        clearTimeout(openTimer);
        if (err && err.type === 'unavailable-id' && attempt < 5) {
          try { peer.destroy(); } catch (e) { /* ignorar */ }
          return tryCreate(attempt + 1);
        }
        if (MP.active) return;   // errores tardíos durante la partida los gestiona onClose
        failLobby(netErrorText(err));
      });
    };
    tryCreate(0);
  }

  async function joinRoom() {
    const nick = cleanNick(byId('mp-nick').value) || 'Jugador';
    saveNick(nick);
    MP.nick.me = nick;
    const code = String(byId('mp-code').value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) return setStatus('Escribe el código de 5 caracteres de la sala.', true);
    MP.isHost = false; MP.role = 'p2';
    setStatus('Conectando…');
    try { await loadPeerLib(); } catch (e) { return failLobby(e.message); }

    let peer;
    try { peer = new window.Peer({ debug: 0 }); }
    catch (e) { return failLobby('No se pudo iniciar la conexión: ' + e.message); }
    MP.peer = peer;
    let connected = false;
    const timer = setTimeout(() => { if (!connected) failLobby('No se pudo conectar con la sala (tiempo agotado).'); }, 15000);
    peer.on('open', () => {
      const conn = peer.connect(ID_PREFIX + code, { reliable: true, serialization: 'json' });
      MP.conn = conn;
      attachConn(conn, () => { connected = true; clearTimeout(timer); });
    });
    peer.on('error', err => {
      clearTimeout(timer);
      if (MP.active) return;
      const t = err && err.type;
      failLobby(t === 'peer-unavailable' ? 'No existe ninguna sala con ese código.' : netErrorText(err));
    });
  }

  function attachConn(conn, onOpen) {
    const opened = () => {
      MP.lastSeen = Date.now();
      if (onOpen) onOpen();
      MP.avatar.me = myProfile().avatar || null;
      send({ t: 'hello', v: VERSION, nick: MP.nick.me, avatar: MP.avatar.me });
      if (!MP.pingTimer) {
        MP.pingTimer = setInterval(() => {
          send({ t: 'p' });
          MP.specs.forEach(c => sendTo(c, { t: 'p' }));
          if (MP.active && Date.now() - MP.lastSeen > PEER_TIMEOUT_MS) onClose('timeout');
        }, PING_MS);
      }
    };
    conn.on('open', opened);
    if (conn.open) opened();
    conn.on('data', onMessage);
    conn.on('close', () => onClose('close'));
    conn.on('error', () => onClose('error'));
  }

  /* ---------------- Mensajes ---------------- */
  function onMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    MP.lastSeen = Date.now();
    switch (msg.t) {
      case 'p': return;
      case 'hello':
        if (msg.v !== VERSION) return failLobby('Versiones distintas del juego. Actualiza la página en los dos dispositivos.');
        MP.nick.opp = cleanNick(msg.nick) || 'Rival';
        MP.avatar.opp = typeof msg.avatar === 'string' ? msg.avatar.slice(0, 80) : null;
        if (MP.isHost && !MP.active) {
          MP.seed = randomSeed();
          send({ t: 'config', bans: MP.bans, seed: MP.seed, teamSize: teamSize(), bansPerPlayer: MP.bansPerPlayer || (teamSize()===4?5:4) });
          beginSetup();
        }
        return;
      case 'config':
        if (MP.isHost) return;
        MP.bans = !!msg.bans;
        MP.seed = msg.seed >>> 0;
        MP.teamSize = (msg.teamSize === 4) ? 4 : 3;
        MP.bansPerPlayer = (msg.bansPerPlayer > 0) ? msg.bansPerPlayer : (MP.teamSize === 4 && MP.bans ? 5 : 4);
        beginSetup();
        return;
      case 'team':
        if (!Array.isArray(msg.ids)) return;
        MP.oppTeamIds = msg.ids.slice(0, teamSize()).map(String);
        MP.oppSkins = {};
        if (msg.skins && typeof msg.skins === 'object') {
          MP.oppTeamIds.forEach(id => { if (typeof msg.skins[id] === 'string') MP.oppSkins[id] = msg.skins[id].slice(0, 80); });
        }
        MP.ready.opp = true;
        if (MP.active && state.phase === 'select') { updateTurnInfo(); tryStartBattle(); }
        return;
      case 'ban': case 'move': case 'swap': case 'surrender': case 'skip':
        if (MP.isHost && MP.active) relaySpec({ t: msg.t, by: 'p2', id: msg.id, moveId: msg.moveId, target: msg.target, idx: msg.idx, tidx: msg.tidx });
        MP.queue.push(msg);
        drain();
        return;
      case 'scount':
        MP.specCount = Math.max(0, Number(msg.n) | 0);
        updateSpecBadge();
        return;
      case 'h':
        MP.hashes.opp[msg.n] = msg.h;
        compareHash(msg.n);
        return;
      case 'resync_req':
        if (MP.isHost) sendSnapshot();
        return;
      case 'snap':
        if (!MP.isHost) applySnapshot(msg.data);
        return;
      case 'rematch':
        MP.rematch.opp = true;
        refreshEndButtons();
        maybeRematch();
        return;
      case 'bye':
        return onClose('bye');
    }
  }

  function onClose(why) {
    if (MP.leaving || MP.ended) return;
    if (!MP.active) {
      if (byId('mp-screen') && byId('mp-screen').style.display !== 'none') failLobby('Se perdió la conexión con el rival.');
      return;
    }
    MP.ended = true;
    if (MP.pingTimer) { clearInterval(MP.pingTimer); MP.pingTimer = null; }
    if (state.phase === 'battle') {
      state.phase = 'ended';
      safeLog(`🔌 ${esc(MP.nick.opp)} se ha desconectado.`);
      finishMatch(MP.role, 'disconnect');
    } else if (state.phase !== 'ended') {
      showInfoBanner(`🔌 ${esc(MP.nick.opp)} se ha desconectado.`);
      state.phase = 'ended';
      finishMatch(null, 'disconnect');
    } else {
      refreshEndButtons();
    }
  }

  /* ---------------- Inicio de partida ---------------- */
  function beginSetup() {
    MP.active = true;
    installPatches();
    MP.ready = { me: false, opp: false };
    MP.started = false; MP.oppTeamIds = null; MP.oppSkins = {};
    MP.queue = []; MP.draining = false;
    MP.applied = 0; MP.hashes = { me: {}, opp: {} };
    MP.applyingRemote = false; MP.presetTarget = null; MP.busy = false; MP.frozen = false;
    MP.rematch = { me: false, opp: false };
    MP.ended = false;
    MP.recorded = false;
    MP.rankResult = null;
    seedRng(MP.seed);
    if (MP.isHost) {
      // Partida (o revancha) nueva: se reinicia el historial y se avisa a todos los espectadores.
      MP.specLog = [];
      const all = MP.specs.concat(MP.specWaiting || []);
      MP.specWaiting = [];
      MP.specs = all.filter((c, k) => c && c.open && all.indexOf(c) === k);
      MP.specs.forEach(sendConfigToSpec);
      broadcastSpecCount();
    }

    byId('mp-screen').style.display = 'none';
    const logEl = byId('log'); if (logEl) logEl.innerHTML = '';
    hideEndUi();
    state.moveLock = false;
    window.GAME_MODE = 'pvp';
    const bansN = MP.bans ? (teamSize() === 4 ? 5 : (MP.bansPerPlayer > 0 ? MP.bansPerPlayer : 4)) : 4;
    MP.bansPerPlayer = bansN;
    window.startMode('pvp', MP.bans, { coleccion: 'multijugador', bansPerPlayer: bansN });
    applyFormatToState();
    renderVsBanner();
    startTurnTimerLoop();
    MP.timer.key = null; MP.timer.firedKey = null;
    safeLog(`🌐 Online ${teamSize()}v${teamSize()}${MP.bans ? ' · bans ' + bansN : ''}: ${esc(nickOf('p1'))} (J1) contra ${esc(nickOf('p2'))} (J2).`);
  }

  function applySelectionUI() {
    if (!MP.active || state.phase !== 'select') return;
    if (MP.spectator) {
      ['p1', 'p2'].forEach(p => { const l = byId(p + '-list'); if (l && l.parentElement) l.parentElement.style.display = 'none'; });
      const sb0 = byId('startBtn'); if (sb0) sb0.style.display = 'none';
      const sb1 = byId('story-surrender-btn'); if (sb1) sb1.style.display = 'none';
      const sb2 = byId('mp-surrender-btn'); if (sb2) sb2.style.display = 'none';
      updateTurnInfo();
      return;
    }
    const own = MP.role, opp = oppRole();
    const ownList = byId(own + '-list'), oppList = byId(opp + '-list');
    if (ownList && ownList.parentElement) ownList.parentElement.style.display = '';
    if (oppList && oppList.parentElement) oppList.parentElement.style.display = 'none';
    const ownTitle = own === 'p1'
      ? (ownList && ownList.parentElement && ownList.parentElement.querySelector && ownList.parentElement.querySelector('h3'))
      : byId('p2-title');
    if (ownTitle) ownTitle.textContent = `${MP.nick.me} — elige tu equipo`;
    const startBtn = byId('startBtn');
    if (startBtn) startBtn.style.display = '';
    const sb = byId('story-surrender-btn'); if (sb) sb.style.display = 'none';
    const mine = byId('mp-surrender-btn'); if (mine) mine.style.display = 'none';
    window.updateStartBtn();
    updateTurnInfo();
  }

  function tryStartBattle() {
    if (MP.started || !MP.ready.me || !MP.ready.opp || !MP.oppTeamIds) return;
    const ids = MP.oppTeamIds;
    const valid = ids.length === teamSize() && new Set(ids).size === teamSize() &&
      ids.every(id => findBaseById(id) && (!MP.bans || !isBanned(id)));
    if (!valid) { showInfoBanner('⚠️ El rival envió un equipo no válido. Se cancela la partida.'); return leaveMatch(); }
    state.teams[oppRole()] = ids.map(id => {
      const c = cloneCharacter(findBaseById(id));
      // La skin del rival: la imagen de SU skin equipada, no la que yo tenga puesta en ese personaje.
      try {
        const skinId = MP.oppSkins && MP.oppSkins[id];
        const img = skinId && window.SKINS && window.SKINS.skinImg ? window.SKINS.skinImg(skinId, id) : null;
        if (img) c.img = img;
        else if (findBaseById(id).__img0) c.img = findBaseById(id).__img0;   // sin skin: imagen original, no la mía
      } catch (e) { /* ignorar */ }
      return c;
    });
    MP.started = true;
    if (MP.isHost) {
      relaySpec({ t: 'steams',
        ids: { p1: state.teams.p1.map(c => c.id), p2: state.teams.p2.map(c => c.id) },
        skins: { p1: MP.role === 'p1' ? MP.mySkins : MP.oppSkins, p2: MP.role === 'p2' ? MP.mySkins : MP.oppSkins } });
    }
    MP.origStartBattle();
    applyBattleUI();
    reportHash();   // huella del estado inicial (n = 0)
  }

  function applyBattleUI() {
    const arena = document.querySelectorAll ? document.querySelectorAll('.battle-arena .team-panel') : [];
    const panels = Array.prototype.slice.call(arena);
    ['p1', 'p2'].forEach((p, i) => {
      const lbl = p === 'p2' ? byId('enemy-label') : (panels[i] && panels[i].querySelector('.small'));
      if (lbl) lbl.textContent = `${nickOf(p)}${p === MP.role ? ' (tú)' : ''}`;
    });
    const sb = byId('story-surrender-btn'); if (sb) sb.style.display = 'none';
    const mine = byId('mp-surrender-btn'); if (mine) mine.style.display = MP.spectator ? 'none' : 'inline-block';
    updateTurnInfo();
    window.renderMovesArea();
  }

  /* ---------------- Acciones locales y remotas ---------------- */
  function afterAction() {
    MP.applied++;
    reportHash();
  }

  function reportHash() {
    if (MP.spectator) return;   // el espectador solo compara con la huella del anfitrión ('sh')
    const n = MP.applied, h = hashState();
    if (MP.isHost) relaySpec({ t: 'sh', n, h });
    MP.hashes.me[n] = h;
    send({ t: 'h', n, h });
    compareHash(n);
  }

  function compareHash(n) {
    const a = MP.hashes.me[n], b = MP.hashes.opp[n];
    if (a === undefined || b === undefined) return;
    delete MP.hashes.me[n]; delete MP.hashes.opp[n];
    if (a !== b) desync(n);
  }

  function desync(n) {
    if (MP.spectator) return specRequestResync();
    MP.desyncs++;
    console.warn('[multijugador] desincronización en la acción', n);
    safeLog('⚠️ Se detectó una desincronización. Resincronizando…');
    MP.frozen = true;
    MP.hashes = { me: {}, opp: {} };
    if (MP.isHost) sendSnapshot();
    else send({ t: 'resync_req' });
  }

  async function sendSnapshot() {
    MP.frozen = true;
    await waitFor(() => !state.moveLock && !MP.busy && !MP.draining, 8000);
    MP.queue = [];
    const data = buildSnap();
    send({ t: 'snap', data });
    MP.frozen = false;
    if (state.phase === 'battle') window.renderMovesArea();
  }

  function applySnapshot(d, silent) {
    if (!d || !d.teams) return;
    if (!MP.spectator) MP.queue = [];   // el espectador conserva su cola (lleva acciones posteriores a la copia)
    state.teams.p1 = d.teams.p1; state.teams.p2 = d.teams.p2;
    state.activeIndex = d.activeIndex; state.turnOwner = d.turnOwner;
    state.turnCount = d.turnCount; state.suddenDeath = d.suddenDeath;
    state.roundActed = d.roundActed; state.phase = d.phase;
    rngS = d.rng >>> 0; MP.applied = d.applied;
    if (d.v4 && v4Obj()) { const V = v4Obj(); V.order = d.v4.order || V.order; V.orderPos = d.v4.pos | 0; V.targetIdx = d.v4.t | 0; V.aiTargetIdx = d.v4.a | 0; }
    state.moveLock = false; MP.busy = false; MP.frozen = false; MP.specResync = false;
    MP.hashes = { me: {}, opp: {} };
    updateArena(); updateTurnInfo();
    if (!silent) safeLog('✅ Partida resincronizada con el anfitrión.');
  }

  async function drain() {
    if (MP.draining) return;
    MP.draining = true;
    try {
      while (MP.queue.length) {
        const ok = await waitFor(() => !state.moveLock && !MP.busy, 8000);
        if (!ok) { MP.queue = []; desync(MP.applied); break; }
        const msg = MP.queue.shift();
        await applyRemote(msg);
      }
    } finally { MP.draining = false; }
  }

  async function applyRemote(msg, who) {
    const opp = who || oppRole();   // quien hizo la acción (el rival; o cualquiera de los dos si eres espectador)
    if (msg.t === 'ban') {
      if (typeof banTurnPlayer !== 'function' || banTurnPlayer() !== opp || bansFinished()) return;
      if (msg.id !== null && (typeof msg.id !== 'string' || !findBaseById(msg.id) || isBanned(msg.id))) return;
      MP.applyingRemote = true;
      try { window.commitBan(msg.id); } finally { MP.applyingRemote = false; }
      return;
    }
    if (msg.t === 'surrender') { return endBySurrender(opp); }
    if (state.phase !== 'battle') return;

    if (msg.t === 'skip') {
      if (state.turnOwner !== opp) return desync(MP.applied);
      safeLog(`⏱ ${esc(nickOf(opp))} se quedó sin tiempo y pierde el turno.`);
      window.endTurn(getActive(opp));
      afterAction();
      return;
    }

    if (msg.t === 'swap') {
      const team = state.teams[opp];
      const idx = Number(msg.idx);
      if (state.turnOwner !== opp || !team[idx] || team[idx].hp <= 0 || idx === state.activeIndex[opp]) { return desync(MP.applied); }
      MP.applyingRemote = true;
      try { MP.origPerformSwap(opp, idx, false); } finally { MP.applyingRemote = false; }
      afterAction();
      return;
    }

    if (msg.t === 'move') {
      const actor = getActive(opp);
      const move = actor && actor.moves.find(m => m.id === msg.moveId);
      if (state.turnOwner !== opp || !actor || !move || move.cd > 0) { return desync(MP.applied); }
      setV4Tidx(opp, msg.tidx);
      MP.applyingRemote = true;
      MP.presetTarget = { value: (msg.target === undefined ? null : msg.target) };
      try { await MP.origOnUseMove(opp, msg.moveId); }
      finally { MP.applyingRemote = false; MP.presetTarget = null; }
      afterAction();
    }
  }

  /* ---------------- Fin de partida ---------------- */
  function endBySurrender(loser) {
    if (state.phase !== 'battle') return;
    state.phase = 'ended';
    MP.ended = true;
    safeLog(`🏳️ ${esc(nickOf(loser))} se ha rendido.`);
    const area = byId('moves-area'); if (area) area.innerHTML = '<div class="small">Batalla finalizada.</div>';
    updateTurnInfo();
    const winner = loser === 'p1' ? 'p2' : 'p1';
    setTimeout(() => finishMatch(winner, 'surrender'), 500);
  }

  function onBattleEnd(result) {
    // result es relativo a p1: 'win' = ha ganado p1.
    MP.ended = true;
    finishMatch(result === 'win' ? 'p1' : 'p2', 'ko');
  }

  function finishMatch(winner, reason) {
    MP.ended = true;
    if (MP.spectator) return specFinish(winner, reason);
    if (MP.isHost) relaySpec({ t: 'sdone', winner, reason });
    if (winner && !MP.recorded) {
      MP.recorded = true;
      try { if (window.PERFIL && window.PERFIL.recordMultiplayer) window.PERFIL.recordMultiplayer(winner === MP.role); }
      catch (e) { /* el perfil nunca debe romper la partida */ }
      // Puntos de rango online (rangos.js): solo partidas con batalla real
      try { if (MP.started && window.RANGOS && typeof window.RANGOS.onMatchEnd === 'function') MP.rankResult = window.RANGOS.onMatchEnd(winner === MP.role); }
      catch (e) { MP.rankResult = null; }
    }
    const mine = byId('mp-surrender-btn'); if (mine) mine.style.display = 'none';
    let title;
    if (winner === null) title = 'Partida terminada';
    else title = winner === MP.role ? '🏆 ¡Has ganado!' : '💀 Has perdido';
    let sub = '';
    if (reason === 'surrender') sub = winner === MP.role ? `${MP.nick.opp} se ha rendido.` : 'Te has rendido.';
    if (reason === 'disconnect') sub = `${MP.nick.opp} se ha desconectado.`;

    // Recompensa Arena: ganes o pierdas (más si ganas). No aplica a espectadores.
    let arenaGain = 0;
    try {
      if (winner != null && window.SKINS && typeof window.SKINS.addArena === 'function') {
        const won = winner === MP.role;
        arenaGain = won ? 30 : 12;
        window.SKINS.addArena(arenaGain);
        const ico = (typeof window.SKINS.arenaImg === 'function') ? window.SKINS.arenaImg() : '🛡️';
        sub = (sub ? sub + ' · ' : '') + `${ico} +${arenaGain} Arena`;
      }
    } catch (e) { arenaGain = 0; }
    if (MP.rankResult && MP.rankResult.text) sub = (sub ? sub + ' · ' : '') + MP.rankResult.text;

    MP.result = { title, sub, arenaGain };
    const t = byId('turnInfo'); if (t) t.innerText = title;
    showEndUi();
  }

  function showInfoBanner(html) {
    const area = byId('moves-area');
    if (area) area.innerHTML = `<div class="small">${html}</div>`;
  }

  function endButtonsHTML() {
    if (MP.spectator) return `<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button id="mp-exit" class="class-btn">🚪 Salir al menú</button></div>`;
    const connected = !!(MP.conn && MP.conn.open) && !MP.leavingMatch;
    const rematchLabel = MP.rematch.me ? '⏳ Esperando al rival…' : (MP.rematch.opp ? '🔁 Aceptar revancha' : '🔁 Revancha');
    return `<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
      <button id="mp-rematch" class="class-btn" ${connected && !MP.rematch.me ? '' : 'disabled'}>${rematchLabel}</button>
      <button id="mp-exit" class="class-btn">🚪 Salir al menú</button></div>`;
  }

  /* Bloque de rango (icono, puntos y progreso) de la tarjeta final: lo genera rangos.js */
  function rankBlock() {
    try { return (MP.rankResult && window.RANGOS && window.RANGOS.resultHTML) ? window.RANGOS.resultHTML(MP.rankResult) : ''; }
    catch (e) { return ''; }
  }

  function showEndUi() {
    const r = MP.result || { title: '', sub: '' };
    const area = byId('moves-area');
    if (area) {
      area.innerHTML = `<div><strong>${esc(r.title)}</strong></div><div class="small">${esc(r.sub)}</div>${endButtonsHTML()}`;
      bindEndButtons(area);
    }
    let ov = byId('mp-result');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'mp-result';
      document.body.appendChild(ov);
    }
    ov.style.display = 'flex';
    ov.innerHTML = `<div class="mp-result-card"><h2>${esc(r.title)}</h2><p class="small">${esc(r.sub)}</p>${rankBlock()}${endButtonsHTML()}
      <button id="mp-result-close" class="class-btn" style="margin-top:8px">Ver el combate</button></div>`;
    bindEndButtons(ov);
    const close = byId('mp-result-close');
    if (close) close.onclick = () => { ov.style.display = 'none'; };
  }

  function bindEndButtons(root) {
    const rb = root.querySelector ? root.querySelector('#mp-rematch') : null;
    const eb = root.querySelector ? root.querySelector('#mp-exit') : null;
    if (rb) rb.onclick = () => { if (MP.rematch.me) return; MP.rematch.me = true; send({ t: 'rematch' }); refreshEndButtons(); maybeRematch(); };
    if (eb) eb.onclick = () => leaveMatch();
  }

  function refreshEndButtons() {
    if (state.phase !== 'ended' || !MP.result) return;
    showEndUi();
  }

  function hideEndUi() {
    const ov = byId('mp-result'); if (ov) ov.style.display = 'none';
  }

  function maybeRematch() {
    if (!MP.isHost || !MP.rematch.me || !MP.rematch.opp) return;
    MP.seed = randomSeed();
    send({ t: 'config', bans: MP.bans, seed: MP.seed, teamSize: teamSize(), bansPerPlayer: MP.bansPerPlayer || (teamSize()===4?5:4) });
    beginSetup();
  }

  function leaveMatch() {
    send({ t: 'bye' });
    MP.specs.forEach(c => sendTo(c, { t: 'bye' }));
    MP.leavingMatch = true;
    setTimeout(() => { try { location.reload(); } catch (e) { /* ignorar */ } }, 120);
  }

  /* ---------------- Parches sobre game.js (solo actúan si MP.active) ---------------- */
  function installPatches() {
    if (MP.installed) return;
    MP.installed = true;
    const W = window;
    const orig = {};
    ['isAiBanner', 'maybeAiBan', 'renderBanPhase', 'commitBan', 'playerLabel', 'toggleSelectChar',
      'updateStartBtn', 'startBattle', 'initAll', 'renderMovesArea', 'onUseMove', 'performSwap',
      'openTargetModal', 'updateTurnInfo', 'checkKO', 'onStoryBattleEnd'].forEach(n => { orig[n] = W[n]; });
    MP.origStartBattle = orig.startBattle;
    MP.origPerformSwap = orig.performSwap;
    MP.origOnUseMove = orig.onUseMove;

    W.isAiBanner = function (player) {
      return MP.active ? player !== MP.role : orig.isAiBanner.apply(this, arguments);
    };
    W.maybeAiBan = function () {
      if (!MP.active) return orig.maybeAiBan.apply(this, arguments);
      W.renderBanPhase();
    };
    W.renderBanPhase = function () {
      const r = orig.renderBanPhase.apply(this, arguments);
      if (MP.active) {
        const wait = byId('ban-wait');
        if (wait) wait.innerText = (!bansFinished() && banTurnPlayer() !== MP.role) ? `⏳ Esperando el baneo de ${nickOf(banTurnPlayer())}…` : '';
      }
      return r;
    };
    W.commitBan = function (id) {
      if (!MP.active || MP.applyingRemote) return orig.commitBan.apply(this, arguments);
      if (banTurnPlayer() !== MP.role || bansFinished() || MP.frozen) return;
      if (id !== null && isBanned(id)) return;
      send({ t: 'ban', id });
      return orig.commitBan.apply(this, arguments);
    };
    W.playerLabel = function (player) {
      if (!MP.active) return orig.playerLabel.apply(this, arguments);
      return esc(nickOf(player)) + (player === MP.role ? ' (tú)' : '');
    };
    W.toggleSelectChar = function (player, id) {
      if (MP.active && (player !== MP.role || MP.ready.me)) return;
      return orig.toggleSelectChar.apply(this, arguments);
    };
    W.updateStartBtn = function () {
      if (!MP.active) return orig.updateStartBtn.apply(this, arguments);
      const b = byId('startBtn');
      if (!b) return;
      if (MP.spectator) { b.style.display = 'none'; return; }
      b.disabled = !(state.teams[MP.role].length === teamSize()) || MP.ready.me || state.phase !== 'select';
      b.innerText = MP.ready.me ? 'Esperando al rival…' : 'Estoy listo ✔';
    };
    W.startBattle = function () {
      if (!MP.active) return orig.startBattle.apply(this, arguments);
      if (MP.spectator) return;
      if (MP.started || state.phase !== 'select') return;
      const mine = state.teams[MP.role];
      if (mine.length !== teamSize() || MP.ready.me) return;
      // Solo personajes desbloqueados de TU colección
      if (window.Coleccion && typeof window.Coleccion.estaDesbloqueado === 'function') {
        const locked = mine.filter(c => !window.Coleccion.estaDesbloqueado(c.id));
        if (locked.length) {
          showInfoBanner('⚠️ Solo puedes usar personajes desbloqueados de tu colección.');
          return;
        }
      }
      MP.ready.me = true;
      const skins = {};
      mine.forEach(c => {
        try { const sid = window.SKINS && window.SKINS.selectedSkinId ? window.SKINS.selectedSkinId(c.id) : null; if (sid) skins[c.id] = sid; }
        catch (e) { /* ignorar */ }
      });
      MP.mySkins = skins;
      send({ t: 'team', ids: mine.map(c => c.id), skins });
      W.updateStartBtn();
      updateTurnInfo();
      tryStartBattle();
    };
    W.initAll = function () {
      const r = orig.initAll.apply(this, arguments);
      if (MP.active) applySelectionUI();
      return r;
    };
    W.renderMovesArea = function () {
      if (!MP.active || state.phase !== 'battle') return orig.renderMovesArea.apply(this, arguments);
      if (state.turnOwner !== MP.role || MP.frozen) {
        const area = byId('moves-area');
        const a = getActive(state.turnOwner);
        area.innerHTML = `<div class="small">⏳ Turno de ${esc(nickOf(state.turnOwner))}${a ? ' — ' + esc(a.name) + ' (activo)' : ''}…</div>`;
        return;
      }
      return orig.renderMovesArea.apply(this, arguments);
    };
    W.onUseMove = async function (playerKey, moveId) {
      if (!MP.active || MP.applyingRemote) return orig.onUseMove.apply(this, arguments);
      if (playerKey !== MP.role || state.turnOwner !== MP.role || state.phase !== 'battle' ||
          state.moveLock || MP.busy || MP.frozen) return;
      const actor = getActive(playerKey);
      const move = actor && actor.moves.find(m => m.id === moveId);
      if (!move || move.cd > 0 || actor.hp <= 0 || actor.stunned > 0) return;
      MP.busy = true;
      try {
        let target = null;
        if (isSupportMove(move)) {
          const chosen = await orig.openTargetModal(playerKey, getAliveTeam(playerKey));
          target = chosen == null ? null : chosen;
        }
        if (state.phase !== 'battle' || state.turnOwner !== MP.role) return;
        send({ t: 'move', moveId, target, tidx: getV4Tidx(MP.role) });
        MP.presetTarget = { value: target };
        lockButtons();
        await orig.onUseMove(playerKey, moveId);
      } finally {
        MP.presetTarget = null;
        MP.busy = false;
      }
      afterAction();
    };
    W.performSwap = function (player, newIndex, consumeTurn) {
      if (!MP.active || MP.applyingRemote) return orig.performSwap.apply(this, arguments);
      if (player !== MP.role || state.turnOwner !== MP.role || state.phase !== 'battle' ||
          state.moveLock || MP.busy || MP.frozen) return;
      const t = state.teams[player][newIndex];
      if (!t || t.hp <= 0 || newIndex === state.activeIndex[player]) return;
      send({ t: 'swap', idx: newIndex });
      const r = orig.performSwap.apply(this, arguments);
      afterAction();
      return r;
    };
    W.openTargetModal = function (player, targets) {
      if (MP.active && MP.presetTarget) {
        const v = MP.presetTarget.value;
        MP.presetTarget = null;
        return Promise.resolve(v);
      }
      return orig.openTargetModal.apply(this, arguments);
    };
    W.updateTurnInfo = function () {
      const r = orig.updateTurnInfo.apply(this, arguments);
      if (!MP.active) return r;
      const el = byId('turnInfo');
      if (!el) return r;
      if (MP.spectator) {
        if (state.phase === 'select') el.innerText = '👁 Espectador — los jugadores están eligiendo equipo…';
        else if (state.phase === 'battle') el.innerText = `👁 Turno ${state.turnCount}: ${nickOf(state.turnOwner)}${state.suddenDeath ? ' ⚠️ MUERTE SÚBITA' : ''}`;
      } else if (state.phase === 'select') {
        el.innerText = MP.ready.me
          ? `Esperando a ${MP.nick.opp}…${MP.ready.opp ? ' (ya está listo)' : ''}`
          : `Elige ${teamSize()} personajes y pulsa «Estoy listo»${MP.ready.opp ? ` — ${MP.nick.opp} ya está listo` : ''}`;
      } else if (state.phase === 'battle') {
        el.innerText = `Turno ${state.turnCount}: ${nickOf(state.turnOwner)}${state.turnOwner === MP.role ? ' (tú)' : ''}${state.suddenDeath ? ' ⚠️ MUERTE SÚBITA' : ''}`;
      }
      return r;
    };
    // Estos dos se envuelven aquí (no al cargar) para quedar por fuera del hook de perfil.js:
    // durante la comprobación de KO se marca storyMode para que el perfil no cuente la partida
    // y para que el fin de combate llegue a onStoryBattleEnd, que aquí lo recoge.
    W.checkKO = function () {
      if (!MP.active) return orig.checkKO.apply(this, arguments);
      const prev = state.storyMode;
      state.storyMode = true;
      try { return orig.checkKO.apply(this, arguments); }
      finally { state.storyMode = prev; }
    };
    W.onStoryBattleEnd = function (result) {
      if (MP.active) return onBattleEnd(result);
      return orig.onStoryBattleEnd.apply(this, arguments);
    };
  }

  function lockButtons() {
    const area = byId('moves-area');
    if (area && area.querySelectorAll) area.querySelectorAll('button').forEach(b => { b.disabled = true; });
  }

  /* ---------------- Espectador: lado cliente ---------------- */
  function showSpecWait(msg) {
    byId('mp-step-choose').style.display = 'none';
    byId('mp-step-wait').style.display = '';
    byId('mp-code-show').textContent = MP.code || '';
    byId('mp-wait-msg').textContent = msg;
    setStatus('');
  }

  async function spectateRoom() {
    const nick = cleanNick(byId('mp-nick').value) || 'Espectador';
    saveNick(nick);
    MP.nick.me = nick;
    const code = String(byId('mp-code').value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 5) return setStatus('Escribe el código de 5 caracteres de la sala que quieres ver.', true);
    MP.isHost = false; MP.role = 'spec'; MP.spectator = true;
    setStatus('Conectando…');
    try { await loadPeerLib(); } catch (e) { return failLobby(e.message); }

    let peer;
    try { peer = new window.Peer({ debug: 0 }); }
    catch (e) { return failLobby('No se pudo iniciar la conexión: ' + e.message); }
    MP.peer = peer;
    let connected = false;
    const timer = setTimeout(() => { if (!connected) failLobby('No se pudo conectar con la sala (tiempo agotado).'); }, 15000);
    peer.on('open', () => {
      const conn = peer.connect(ID_PREFIX + code, { reliable: true, serialization: 'json',
        metadata: { spectator: true, nick, avatar: myProfile().avatar || null } });
      MP.conn = conn;
      conn.on('open', () => {
        connected = true; clearTimeout(timer);
        MP.code = code; MP.lastSeen = Date.now();
        showSpecWait('Conectado como espectador. Esperando a la partida…');
        if (!MP.pingTimer) {
          MP.pingTimer = setInterval(() => {
            send({ t: 'p' });
            if (MP.active && !MP.specDone && Date.now() - MP.lastSeen > PEER_TIMEOUT_MS) specConnClosed();
          }, PING_MS);
        }
      });
      conn.on('data', specOnMessage);
      conn.on('close', specConnClosed);
      conn.on('error', specConnClosed);
    });
    peer.on('error', err => {
      clearTimeout(timer);
      if (MP.active) return;
      const t = err && err.type;
      failLobby(t === 'peer-unavailable' ? 'No existe ninguna sala con ese código.' : netErrorText(err));
    });
  }

  function specOnMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    MP.lastSeen = Date.now();
    switch (msg.t) {
      case 'p': return;
      case 'shello':
        showSpecWait(msg.active ? 'Sincronizando con la partida…' : 'Conectado como espectador. La partida empezará cuando los dos jugadores estén dentro…');
        return;
      case 'sfull': return failLobby('La sala ya tiene el máximo de espectadores.');
      case 'sconfig': return beginSpectate(msg);
      case 'scount': MP.specCount = Math.max(0, Number(msg.n) | 0); updateSpecBadge(); return;
      case 'bye': return specConnClosed();
      case 'ssnap':
        if (!msg.init) {
          // Copia pedida por desincronización: se descarta lo ya obsoleto y la copia pasa la primera.
          const L = Number(msg.data && msg.data.logLen) || 0;
          MP.queue = MP.queue.filter(m => m.i >= L);
          MP.queue.unshift(msg);
        } else MP.queue.push(msg);
        specDrain();
        return;
      case 'ban': case 'move': case 'swap': case 'skip': case 'surrender':
      case 'steams': case 'sh': case 'sdone':
        MP.queue.push(msg);
        specDrain();
        return;
    }
  }

  function beginSpectate(cfg) {
    MP.active = true; MP.spectator = true; MP.role = 'spec';
    installPatches();
    MP.bans = !!cfg.bans; MP.seed = cfg.seed >>> 0;
    MP.teamSize = (cfg.teamSize === 4) ? 4 : 3;
    MP.bansPerPlayer = (cfg.bansPerPlayer > 0) ? cfg.bansPerPlayer : (MP.teamSize === 4 && MP.bans ? 5 : 4);
    MP.pn = { p1: cleanNick(cfg.pn && cfg.pn.p1) || 'Jugador 1', p2: cleanNick(cfg.pn && cfg.pn.p2) || 'Jugador 2' };
    MP.pa = { p1: cfg.pa && typeof cfg.pa.p1 === 'string' ? cfg.pa.p1.slice(0, 80) : null,
              p2: cfg.pa && typeof cfg.pa.p2 === 'string' ? cfg.pa.p2.slice(0, 80) : null };
    MP.started = false; MP.queue = []; MP.draining = false;
    MP.applied = 0; MP.hashes = { me: {}, opp: {} };
    MP.applyingRemote = false; MP.presetTarget = null; MP.busy = false; MP.frozen = false;
    MP.ended = false; MP.recorded = true; MP.specDone = false; MP.specResync = false; MP.result = null;
    seedRng(MP.seed);

    byId('mp-screen').style.display = 'none';
    const logEl = byId('log'); if (logEl) logEl.innerHTML = '';
    hideEndUi();
    state.moveLock = false;
    window.GAME_MODE = 'pvp';
    const bansN = MP.bans ? (teamSize() === 4 ? 5 : (MP.bansPerPlayer > 0 ? MP.bansPerPlayer : 4)) : 4;
    window.startMode('pvp', MP.bans, { coleccion: 'multijugador', bansPerPlayer: bansN });
    applyFormatToState();
    renderVsBanner();
    startTurnTimerLoop();
    MP.timer.key = null; MP.timer.firedKey = null;
    safeLog(`👁 Espectador ${teamSize()}v${teamSize()}: ${esc(nickOf('p1'))} (J1) contra ${esc(nickOf('p2'))} (J2).`);
  }

  async function specDrain() {
    if (MP.draining) return;
    MP.draining = true;
    try {
      while (MP.queue.length && !MP.leaving) {
        const head = MP.queue[0];
        const idle = () => !state.moveLock && !MP.busy && (head.t === 'ssnap' || !MP.frozen);
        const ok = await waitFor(idle, 15000);
        if (!ok) { specRequestResync(); continue; }
        const msg = MP.queue.shift();
        try { await specProcess(msg); } catch (e) { console.warn('[multijugador] espectador:', e); specRequestResync(); }
      }
    } finally { MP.draining = false; }
  }

  async function specProcess(msg) {
    if (msg.t === 'ssnap') {
      if (state.phase === 'select' && !MP.started) return;
      applySnapshot(msg.data, true);
      return;
    }
    if (msg.t === 'sdone') return specFinish(msg.winner, msg.reason);
    if (msg.t === 'sh') {
      if (MP.started && !MP.frozen && MP.applied === msg.n && hashState() !== msg.h) specRequestResync();
      return;
    }
    if (msg.t === 'steams') return startSpecBattle(msg);
    if (msg.by !== 'p1' && msg.by !== 'p2') return;
    await applyRemote(msg, msg.by);
  }

  async function startSpecBattle(msg) {
    if (MP.started) return;
    await waitFor(() => state.phase === 'select' && byId('game-root') && byId('game-root').style.display !== 'none', 8000);
    const build = p => {
      const ids = msg.ids && Array.isArray(msg.ids[p]) ? msg.ids[p].slice(0, teamSize()).map(String) : [];
      const skins = msg.skins && msg.skins[p] && typeof msg.skins[p] === 'object' ? msg.skins[p] : {};
      return ids.map(id => {
        const base = findBaseById(id);
        if (!base) return null;
        const c = cloneCharacter(base);
        try {
          const skinId = typeof skins[id] === 'string' ? skins[id] : null;
          const img = skinId && window.SKINS && window.SKINS.skinImg ? window.SKINS.skinImg(skinId, id) : null;
          if (img) c.img = img; else if (base.__img0) c.img = base.__img0;
        } catch (e) { /* ignorar */ }
        return c;
      }).filter(Boolean);
    };
    const t1 = build('p1'), t2 = build('p2');
    if (t1.length !== teamSize() || t2.length !== teamSize()) return showInfoBanner('⚠️ No se pudieron cargar los equipos de la partida.');
    state.teams.p1 = t1; state.teams.p2 = t2;
    MP.started = true;
    MP.origStartBattle();
    applyBattleUI();
  }

  function specRequestResync() {
    if (MP.specResync || MP.ended) return;
    MP.specResync = true; MP.frozen = true;
    safeLog('⚠️ Resincronizando con el anfitrión…');
    send({ t: 'resync_req' });
    setTimeout(() => { if (MP.specResync && !MP.ended) { MP.specResync = false; specRequestResync(); } }, 10000);
  }

  function specFinish(winner, reason) {
    if (MP.specDone) return;
    MP.specDone = true; MP.ended = true;
    const loser = winner === 'p1' ? 'p2' : 'p1';
    const title = winner ? `🏆 Gana ${nickOf(winner)}` : 'Partida terminada';
    let sub = '';
    if (winner && reason === 'surrender') sub = `${nickOf(loser)} se ha rendido.`;
    if (winner && reason === 'disconnect') sub = `${nickOf(loser)} se ha desconectado.`;
    MP.result = { title, sub };
    const t = byId('turnInfo'); if (t) t.innerText = title;
    const mine = byId('mp-surrender-btn'); if (mine) mine.style.display = 'none';
    if (state.phase === 'battle') state.phase = 'ended';
    showEndUi();
  }

  function specConnClosed() {
    if (MP.leaving || !MP.spectator) return;
    if (!MP.active) return failLobby('Se perdió la conexión con la sala.');
    if (MP.pingTimer) { clearInterval(MP.pingTimer); MP.pingTimer = null; }
    if (MP.specDone) { MP.ended = true; return; }
    MP.specDone = true; MP.ended = true;
    state.phase = 'ended';
    MP.result = { title: 'Partida terminada', sub: 'El anfitrión se ha desconectado.' };
    const t = byId('turnInfo'); if (t) t.innerText = MP.result.title;
    showEndUi();
  }

  /* ---------------- Interfaz: menú y sala ---------------- */
  function loadNick() { try { return cleanNick(localStorage.getItem(NICK_KEY)) || ''; } catch (e) { return ''; } }
  function saveNick(n) { try { localStorage.setItem(NICK_KEY, n); } catch (e) { /* ignorar */ } }

  function injectStyles() {
    if (byId('mp-styles')) return;
    const st = document.createElement('style');
    st.id = 'mp-styles';
    st.textContent = `
    #mp-screen{position:fixed;inset:0;display:none;align-items:center;justify-content:center;padding:20px;overflow:auto;z-index:123;
      background:radial-gradient(circle at 20% 0%,rgba(34,197,94,.14),transparent 36%),radial-gradient(circle at 85% 10%,rgba(56,189,248,.16),transparent 38%),linear-gradient(180deg,#040712 0%,#071124 60%,#050a16 100%)}
    #mp-screen .mp-card{width:min(440px,100%);display:flex;flex-direction:column;gap:10px}
    #mp-screen input[type=text]{padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.25);background:rgba(255,255,255,.04);color:inherit;font-size:15px;width:100%;box-sizing:border-box}
    #mp-screen .mp-row{display:flex;gap:8px;align-items:center}
    #mp-screen .mp-code{font-size:38px;font-weight:900;letter-spacing:.18em;text-align:center;padding:10px;border-radius:12px;background:rgba(255,255,255,.05);border:1px dashed rgba(125,211,252,.5)}
    .mp-timer{display:inline-flex;align-items:center;margin-left:8px;padding:7px 11px;border-radius:999px;font-size:12px;font-weight:800;
      color:#cbd5e1;background:rgba(148,163,184,.10);border:1px solid rgba(148,163,184,.25)}
    .mp-timer.mine{color:#bae6fd;background:rgba(56,189,248,.12);border-color:rgba(56,189,248,.45)}
    .mp-timer.low{color:#fecaca;background:rgba(248,113,113,.16);border-color:rgba(248,113,113,.55)}
    .mp-vs{display:flex;align-items:center;justify-content:center;gap:18px;margin:0 0 12px;padding:12px 16px;border-radius:18px;
      border:1px solid rgba(167,139,250,.28);background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,.01)),#0b1427}
    .mp-vs-side{display:flex;align-items:center;gap:12px;flex:1;min-width:0}
    .mp-vs-side.p2{flex-direction:row-reverse;text-align:right}
    .mp-vs-av{display:flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:50%;overflow:hidden;flex:0 0 auto;font-size:26px;background:#0d1730}
    .mp-vs-side.p1 .mp-vs-av{box-shadow:0 0 0 3px rgba(56,189,248,.85),0 0 16px rgba(56,189,248,.35)}
    .mp-vs-side.p2 .mp-vs-av{box-shadow:0 0 0 3px rgba(244,114,182,.85),0 0 16px rgba(244,114,182,.35)}
    .mp-vs-av img{width:100%;height:100%;object-fit:cover;object-position:center 18%}
    .mp-vs-name{font-weight:800;font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .mp-vs-name small{font-weight:600;color:#94a3b8}
    .mp-vs-vs{font-weight:900;letter-spacing:.12em;color:#d8ccff;padding:6px 12px;border-radius:99px;background:rgba(139,92,246,.14);border:1px solid rgba(167,139,250,.35)}
    .mp-spec-badge{margin-left:6px;padding:5px 10px;border-radius:999px;font-size:12px;font-weight:800;color:#d8ccff;
      background:rgba(139,92,246,.14);border:1px solid rgba(167,139,250,.35);white-space:nowrap}
    #mp-result{position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(2,6,23,.72);z-index:124}
    #mp-result .mp-result-card{padding:22px 26px;border-radius:16px;background:#0b1530;border:1px solid rgba(148,163,184,.25);text-align:center;min-width:260px;max-width:90vw}`;
    document.head.appendChild(st);
  }

  function injectMarkup() {
    if (!byId('mp-screen')) {
      const s = document.createElement('div');
      s.id = 'mp-screen';
      s.innerHTML = `
        <div class="menu-card mp-card">
          <h2>🌐 Multijugador online</h2>
          <p class="small">1 contra 1 por internet. Elige formato, bans y luego crea, únete o espectea.</p>
          <label class="small" for="mp-nick">Tu nombre</label>
          <input id="mp-nick" type="text" maxlength="16" placeholder="Jugador" autocomplete="off">

          <div id="mp-step-format">
            <div class="small" style="margin:8px 0 6px;font-weight:700">1 · Formato</div>
            <button id="mp-fmt-3" class="menu-btn">⚔️ Modo 3v3</button>
            <button id="mp-fmt-4" class="menu-btn">4️⃣ Modo 4v4</button>
          </div>

          <div id="mp-step-bans" style="display:none">
            <div class="small" style="margin:8px 0 6px;font-weight:700">2 · Baneos <span id="mp-fmt-label"></span></div>
            <button id="mp-ban-no" class="menu-btn">Sin baneos</button>
            <button id="mp-ban-yes" class="menu-btn">Con baneos</button>
            <div class="small" id="mp-ban-hint" style="margin-top:6px;opacity:.8"></div>
            <button id="mp-back-format" class="class-btn" style="margin-top:8px">⬅ Cambiar formato</button>
          </div>

          <div id="mp-step-choose" style="display:none">
            <div class="small" style="margin:8px 0 6px;font-weight:700">3 · Sala <span id="mp-summary"></span></div>
            <input id="mp-bans" type="checkbox" style="display:none">
            <button id="mp-create" class="menu-btn">➕ Crear sala</button>
            <div class="mp-row" style="margin-top:8px">
              <input id="mp-code" type="text" maxlength="5" placeholder="CÓDIGO" autocomplete="off" style="text-transform:uppercase;text-align:center;letter-spacing:.2em">
              <button id="mp-join" class="menu-btn" style="margin:0;white-space:nowrap">🔗 Unirse</button>
            </div>
            <button id="mp-spectate" class="menu-btn" style="margin-top:8px">👁 Ver como espectador</button>
            <div class="small" style="margin-top:4px;opacity:.75">Para unirse o espectear solo necesitas el código (el anfitrión define formato y bans).</div>
            <button id="mp-back-bans" class="class-btn" style="margin-top:8px">⬅ Cambiar bans</button>
          </div>

          <div id="mp-step-wait" style="display:none">
            <div class="small">Código de sala</div>
            <div id="mp-code-show" class="mp-code"></div>
            <div class="mp-row" style="margin-top:8px">
              <button id="mp-copy" class="class-btn">📋 Copiar código</button>
            </div>
            <div id="mp-wait-msg" class="small" style="margin-top:8px"></div>
          </div>
          <div id="mp-status" class="small" style="min-height:18px"></div>
          <button id="mp-back" class="class-btn">⬅ Volver al menú</button>
        </div>`;
      document.body.appendChild(s);
      byId('mp-create').addEventListener('click', createRoom);
      byId('mp-join').addEventListener('click', joinRoom);
      byId('mp-spectate').addEventListener('click', spectateRoom);
      byId('mp-back').addEventListener('click', closeLobby);
      byId('mp-fmt-3').addEventListener('click', () => pickFormat(3));
      byId('mp-fmt-4').addEventListener('click', () => pickFormat(4));
      byId('mp-ban-no').addEventListener('click', () => pickBans(false));
      byId('mp-ban-yes').addEventListener('click', () => pickBans(true));
      byId('mp-back-format').addEventListener('click', showFormat);
      byId('mp-back-bans').addEventListener('click', showBansStep);
      byId('mp-copy').addEventListener('click', () => {
        const code = MP.code;
        try { navigator.clipboard.writeText(code); setStatus('Código copiado.'); }
        catch (e) { setStatus('Código: ' + code); }
      });
      byId('mp-code').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom(); });
    }

    if (!byId('menu-multijugador')) {
      const anchor = byId('menu-pve-ban') || byId('menu-pvp-ban');
      const btn = document.createElement('button');
      btn.id = 'menu-multijugador';
      btn.className = 'menu-btn';
      btn.textContent = '🌐 Multijugador online (1v1)';
      btn.addEventListener('click', openLobby);
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(btn, anchor.nextSibling);
      else { const card = document.querySelector('#main-menu .main-menu-card'); if (card) card.appendChild(btn); }
    }

    if (!byId('mp-surrender-btn')) {
      const restart = byId('restartBtn');
      if (restart && restart.parentNode) {
        const b = document.createElement('button');
        b.id = 'mp-surrender-btn';
        b.className = 'class-btn';
        b.style.cssText = 'display:none;background:rgba(239,68,68,.15);border-color:rgba(239,68,68,.4)';
        b.textContent = '🏳️ Rendirse';
        b.addEventListener('click', () => {
          if (!MP.active || state.phase !== 'battle') return;
          if (!confirm('¿Seguro que quieres rendirte?')) return;
          send({ t: 'surrender' });
          endBySurrender(MP.role);
        });
        restart.parentNode.insertBefore(b, restart);
      }
    }
  }

  function openLobby() {
    byId('main-menu').style.display = 'none';
    byId('mp-screen').style.display = 'flex';
    byId('mp-nick').value = cleanNick(myProfile().name) || loadNick() || MP.nick.me || '';
    MP.teamSize = 3;
    MP.bans = false;
    MP.bansPerPlayer = 4;
    showFormat();
    setStatus('');
  }

  function closeLobby() {
    resetNetwork();
    if (!MP.active) { MP.spectator = false; MP.role = null; }
    byId('mp-screen').style.display = 'none';
    byId('main-menu').style.display = 'flex';
  }

  function init() {
    injectStyles();
    injectMarkup();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // Para depurar desde la consola del navegador.
  window.MULTIJUGADOR = { MP, open: openLobby, createRoom, joinRoom, spectateRoom, hashState };
})();
