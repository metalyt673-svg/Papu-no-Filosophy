/* medallas.js — Medallas de logro (colección permanente)
   Condiciones (una sola vez cada una):
     adventurer   → 3+ capítulos de Historia
     arena        → 10 victorias en Multijugador online
     clover       → 1 % al abrir cada caja (o garantizado tras 40 cajas abiertas)
     investigator → 5 misiones reclamadas
     protector    → ganar 1 combate libre sin que caiga ningún aliado
     squad        → ganar 1 partida en modo 4v4
     underwater   → piso 10+ del Infierno
     veteran      → 25 victorias en batalla libre (suma de modos)
     witches      → 10+ personajes desbloqueados (colección)
     world_tree   → 12+ medallas del Desafío

   Imágenes: items/medals/<id>.png
   Al desbloquear: popup + SFX.play('gain') (efectos de sonido/gain.mp3)
*/
(function () {
  'use strict';
  const KEY = 'batalla-medallas';
  const FOLDER = 'items/medals/';
  const byId = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  const MEDALS = [
    { id: 'adventurer',   name: "Adventurer's Medal",   file: 'adventurer_medal.png',   desc: 'Completa 3 capítulos de Historia.' },
    { id: 'arena',        name: 'Arena Medal',          file: 'arena_medal.png',        desc: 'Gana 10 partidas en Multijugador online.' },
    { id: 'clover',       name: 'Clover Medal',         file: 'clover_medal.png',       desc: 'Suerte al abrir cajas (1 %, o garantizada a las 40).' },
    { id: 'investigator', name: "Investigator's Medal", file: 'investigator_medal.png', desc: 'Reclama 5 misiones.' },
    { id: 'protector',    name: "Protector's Medal",    file: 'protector_medal.png',    desc: 'Gana un combate libre sin perder ningún aliado.' },
    { id: 'squad',        name: 'Squad Medal',          file: 'squad_medal.png',        desc: 'Gana una partida en modo 4v4.' },
    { id: 'underwater',   name: 'Underwater Medal',     file: 'underwater_medal.png',   desc: 'Alcanza el piso 10 del Infierno.' },
    { id: 'veteran',      name: "Veteran's Medal",      file: 'veteran_medal.png',      desc: 'Consigue 25 victorias en batalla libre.' },
    { id: 'witches',      name: "Witches' Medal",       file: 'witches_medal.png',      desc: 'Desbloquea 10 personajes en la colección.' },
    { id: 'world_tree',   name: 'World Tree Medal',     file: 'world_tree_medal.png',   desc: 'Obtén 12 medallas del Desafío.' }
  ];

  function emptyState() {
    return { owned: {}, claims: 0, chestsOpened: 0, perfectWins: 0, squadWins: 0 };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const d = raw ? JSON.parse(raw) : null;
      const out = emptyState();
      if (!d || typeof d !== 'object') return out;
      if (d.owned && typeof d.owned === 'object') {
        Object.keys(d.owned).forEach(id => { if (d.owned[id]) out.owned[id] = true; });
      }
      out.claims = Math.max(0, Number(d.claims) || 0);
      out.chestsOpened = Math.max(0, Number(d.chestsOpened) || 0);
      out.perfectWins = Math.max(0, Number(d.perfectWins) || 0);
      out.squadWins = Math.max(0, Number(d.squadWins) || 0);
      return out;
    } catch (e) { return emptyState(); }
  }

  function save(S) {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* privado */ }
  }

  function medalById(id) { return MEDALS.find(m => m.id === id) || null; }
  function owns(id) { return !!load().owned[id]; }
  function list() { return MEDALS.map(m => Object.assign({}, m, { owned: owns(m.id) })); }
  function srcOf(m) { return FOLDER + (m.file || (m.id + '.png')); }

  function playGain() {
    try {
      if (window.SFX && typeof window.SFX.play === 'function') {
        window.SFX.play('gain');
        return;
      }
    } catch (e) { /* ok */ }
    try {
      const a = new Audio(encodeURI('efectos de sonido/gain.mp3'));
      a.volume = 0.85;
      a.play().catch(() => {});
    } catch (e) { /* ok */ }
  }

  function injectStyles() {
    if (byId('medallas-styles')) return;
    const st = document.createElement('style');
    st.id = 'medallas-styles';
    st.textContent = `
    .md-modal{position:fixed;inset:0;z-index:180;display:flex;align-items:center;justify-content:center;padding:16px;
      background:rgba(1,5,15,.82);backdrop-filter:blur(10px);animation:md-fade .2s}
    .md-card{width:min(360px,100%);padding:28px 22px 22px;border-radius:22px;text-align:center;
      border:1px solid rgba(251,191,36,.55);background:radial-gradient(circle at 50% 0%,rgba(251,191,36,.22),transparent 55%),#0d0f1f;
      box-shadow:0 30px 80px rgba(0,0,0,.65),0 0 50px rgba(251,191,36,.18);animation:md-pop .35s cubic-bezier(.2,1.3,.4,1)}
    .md-card img{width:120px;height:120px;object-fit:contain;filter:drop-shadow(0 8px 20px rgba(251,191,36,.35));animation:md-float 2.4s ease-in-out infinite}
    .md-card h3{margin:14px 0 4px;font-size:20px;font-weight:900;color:#fde68a}
    .md-card p{margin:0 0 16px;font-size:13px;color:#cbd5e1;line-height:1.4}
    .md-card .md-tag{display:inline-block;margin-bottom:10px;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:800;
      color:#1a1204;background:linear-gradient(180deg,#fde047,#f59e0b)}
    .md-card button{margin-top:4px}
    .md-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;width:100%}
    .md-item{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border-radius:14px;text-align:center;
      background:rgba(15,23,42,.7);border:1px solid rgba(148,163,184,.18)}
    .md-item.owned{border-color:rgba(251,191,36,.5);box-shadow:0 0 18px rgba(251,191,36,.12)}
    .md-item.locked{opacity:.4;filter:grayscale(.5)}
    .md-item img{width:64px;height:64px;object-fit:contain}
    .md-item b{font-size:11px;color:#e2e8f0;line-height:1.25}
    .md-item small{font-size:10px;color:#94a3b8}
    @keyframes md-fade{from{opacity:0}to{opacity:1}}
    @keyframes md-pop{from{opacity:0;transform:scale(.7)}to{opacity:1;transform:none}}
    @keyframes md-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
    @media (prefers-reduced-motion:reduce){.md-modal,.md-card,.md-card img{animation:none!important}}
    `;
    document.head.appendChild(st);
  }

  function showUnlock(medal) {
    injectStyles();
    const old = byId('md-modal');
    if (old) old.remove();
    const m = document.createElement('div');
    m.id = 'md-modal';
    m.className = 'md-modal';
    m.innerHTML = `
      <div class="md-card" role="dialog" aria-modal="true">
        <span class="md-tag">🏅 ¡Medalla obtenida!</span>
        <img src="${esc(srcOf(medal))}" alt="" onerror="this.style.opacity=.35">
        <h3>${esc(medal.name)}</h3>
        <p>${esc(medal.desc)}</p>
        <button type="button" class="inv-primary class-btn" data-md-close>Cerrar</button>
      </div>`;
    document.body.appendChild(m);
    playGain();
    const close = () => { const x = byId('md-modal'); if (x) x.remove(); };
    m.addEventListener('click', ev => { if (ev.target === m || ev.target.closest('[data-md-close]')) close(); });
    document.addEventListener('keydown', function escKey(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', escKey); }
    });
  }

  function unlock(id, silent) {
    const medal = medalById(id);
    if (!medal) return false;
    const S = load();
    if (S.owned[id]) return false;
    S.owned[id] = true;
    save(S);
    if (!silent) showUnlock(medal);
    try {
      if (window.INVENTARIO && typeof window.INVENTARIO.refresh === 'function') window.INVENTARIO.refresh();
    } catch (e) { /* ok */ }
    return true;
  }

  /* ---------- Lectura de progreso de otros sistemas ---------- */
  function storyReached() {
    try {
      if (window.PERFIL && typeof window.PERFIL.snapshot === 'function') {
        const s = window.PERFIL.snapshot();
        return (s && s.story && s.story.reached) || 0;
      }
    } catch (e) { /* ok */ }
    try {
      const p = JSON.parse(localStorage.getItem('batalla-perfil') || '{}');
      return Number(p.storyBest) || 0;
    } catch (e) { return 0; }
  }

  function mpWins() {
    try {
      if (window.PERFIL && typeof window.PERFIL.snapshot === 'function') {
        const s = window.PERFIL.snapshot();
        return (s && s.mp && s.mp.w) || 0;
      }
    } catch (e) { /* ok */ }
    try {
      const p = JSON.parse(localStorage.getItem('batalla-perfil') || '{}');
      return (p.mp && Number(p.mp.w)) || 0;
    } catch (e) { return 0; }
  }

  function freeWins() {
    try {
      if (window.PERFIL && typeof window.PERFIL.snapshot === 'function') {
        const s = window.PERFIL.snapshot();
        return (s && s.freeWins) || 0;
      }
    } catch (e) { /* ok */ }
    try {
      const p = JSON.parse(localStorage.getItem('batalla-perfil') || '{}');
      const free = p.free || {};
      return Object.keys(free).reduce((a, k) => a + (Number(free[k].w) || 0), 0);
    } catch (e) { return 0; }
  }

  function hellHighest() {
    try {
      if (window.INFIERNO && typeof window.INFIERNO.progress === 'function') {
        const p = window.INFIERNO.progress();
        return (p && p.highest) || 0;
      }
    } catch (e) { /* ok */ }
    try {
      const keys = Object.keys(localStorage).filter(k => /infierno|hell/i.test(k));
      for (const k of keys) {
        const p = JSON.parse(localStorage.getItem(k) || '{}');
        if (p && typeof p.highest === 'number') return p.highest;
      }
    } catch (e) { /* ok */ }
    try {
      if (window.PERFIL && typeof window.PERFIL.snapshot === 'function') {
        const s = window.PERFIL.snapshot();
        return (s && s.hell && s.hell.highest) || 0;
      }
    } catch (e) { /* ok */ }
    return 0;
  }

  function desafioMedals() {
    try {
      if (window.PERFIL && typeof window.PERFIL.snapshot === 'function') {
        const s = window.PERFIL.snapshot();
        if (s && s.medals) return Number(s.medals.n) || 0;
        if (s && s.desafio) return Number(s.desafio.medals) || 0;
      }
    } catch (e) { /* ok */ }
    return 0;
  }

  function collectionUnlocked() {
    try {
      if (window.Coleccion && typeof window.Coleccion.info === 'function') {
        const info = window.Coleccion.info() || {};
        if (info.desbloqueados != null) return Number(info.desbloqueados) || 0;
        if (info.unlocked != null) return Number(info.unlocked) || 0;
      }
      if (window.Coleccion && typeof window.Coleccion.estaDesbloqueado === 'function' && typeof CHARACTERS !== 'undefined') {
        return CHARACTERS.filter(c => window.Coleccion.estaDesbloqueado(c.id)).length;
      }
    } catch (e) { /* ok */ }
    return 0;
  }

  function checkAll() {
    const S = load();
    const unlocked = [];
    const tryUnlock = id => {
      if (S.owned[id]) return;
      if (unlock(id)) unlocked.push(id);
    };

    if (storyReached() >= 3) tryUnlock('adventurer');
    if (S.claims >= 5) tryUnlock('investigator');
    if (S.perfectWins >= 1) tryUnlock('protector');
    if (freeWins() >= 25) tryUnlock('veteran');
    if (hellHighest() >= 10) tryUnlock('underwater');
    if (desafioMedals() >= 12) tryUnlock('world_tree');
    if (collectionUnlocked() >= 10) tryUnlock('witches');
    if (mpWins() >= 10) tryUnlock('arena');
    if ((S.squadWins || 0) >= 1) tryUnlock('squad');
    if (S.owned.clover) { /* already */ }
    else if (S.chestsOpened >= 40) tryUnlock('clover');

    return unlocked;
  }

  /* Eventos desde otros sistemas */
  function onMissionClaim() {
    const S = load();
    S.claims = (S.claims || 0) + 1;
    save(S);
    checkAll();
  }

  function onChestOpened(n) {
    n = Math.max(1, Math.floor(Number(n) || 1));
    const S = load();
    S.chestsOpened = (S.chestsOpened || 0) + n;
    let cloverHit = false;
    if (!S.owned.clover) {
      for (let i = 0; i < n; i++) {
        if (Math.random() < 0.01) { cloverHit = true; break; }
      }
      if (S.chestsOpened >= 40) cloverHit = true;
    }
    save(S);
    if (cloverHit) unlock('clover');
    checkAll();
  }

  function onPerfectWin() {
    const S = load();
    S.perfectWins = (S.perfectWins || 0) + 1;
    save(S);
    checkAll();
  }

  function onBattleEndMaybePerfect() {
    try {
      if (typeof state === 'undefined' || state.phase !== 'ended') return;
      if (state.storyMode) return;
      if (state.mode !== 'pve' && state.mode !== 'pvp') return;
      const team = state.teams && state.teams.p1;
      if (!team || !team.length) return;
      const p1Lost = team.every(c => c.hp <= 0);
      if (p1Lost) return;
      // Victoria perfecta: nadie del equipo a 0 HP
      if (team.every(c => c && c.hp > 0)) onPerfectWin();
      else checkAll();
    } catch (e) { checkAll(); }
  }

  function onGachaPull() {
    checkAll(); // witches por colección
  }

  function onSquadWin() {
    const S = load();
    S.squadWins = (S.squadWins || 0) + 1;
    save(S);
    checkAll();
  }

  function onOnlineWin() {
    checkAll(); // arena por victorias online del perfil
  }

  function gridHTML() {
    injectStyles();
    const items = list();
    const have = items.filter(m => m.owned).length;
    return `
      <div class="inv-h">🏅 Medallas <small>${have}/${items.length}</small></div>
      <div class="md-grid">${items.map(m => `
        <div class="md-item ${m.owned ? 'owned' : 'locked'}" title="${esc(m.desc)}">
          <img src="${esc(srcOf(m))}" alt="" loading="lazy" onerror="this.style.opacity=.3">
          <b>${esc(m.name)}</b>
          <small>${m.owned ? 'Conseguida' : 'Bloqueada'}</small>
        </div>`).join('')}</div>`;
  }

  /* Hooks automáticos */
  function installHooks() {
    // checkKO → victoria perfecta / progreso
    try {
      const _ko = window.checkKO;
      if (typeof _ko === 'function' && !_ko.__medallas) {
        const wrapped = function () {
          const before = typeof state !== 'undefined' ? state.phase : null;
          const res = _ko.apply(this, arguments);
          try {
            if (res && before !== 'ended' && typeof state !== 'undefined' && state.phase === 'ended') {
              onBattleEndMaybePerfect();
            }
          } catch (e) { /* ok */ }
          return res;
        };
        wrapped.__medallas = true;
        window.checkKO = wrapped;
      }
    } catch (e) { /* ok */ }

    // Al volver al menú, reevaluar
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(checkAll, 200); });
  }

  function init() {
    injectStyles();
    installHooks();
    setTimeout(checkAll, 800);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.MEDALLAS = {
    list, owns, unlock, checkAll, gridHTML, srcOf, MEDALS,
    onMissionClaim, onChestOpened, onPerfectWin, onGachaPull, onBattleEndMaybePerfect, onSquadWin, onOnlineWin
  };
})();
