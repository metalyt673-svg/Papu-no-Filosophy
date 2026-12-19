/* rangos.js — RANGOS ONLINE POR TEMPORADAS (estilo Mobile Legends)
   ---------------------------------------------------------------------------
   Al terminar una partida de MULTIJUGADOR ONLINE ganas o pierdes puntos de rango.
   Los rangos van en el mismo orden que en MLBB:
     Warrior → Elite → Master → Grandmaster → Epic → Legend → Mythic →
     Mythical Honor → Mythical Glory → Mythical Immortal

   REGLAS
     - Victoria: +WIN_PTS (más un bonus por racha a partir de la 3ª victoria seguida).
     - Derrota:  -LOSS_PTS.
     - PROTECCIÓN: cada vez que alcanzas un rango nuevo (Epic, Legend, Mythic…) ya no
       puedes bajar de él en esa temporada. Dentro del rango sí pueden subir y bajar las
       divisiones (Epic V ↔ Epic I), pero nunca por debajo de donde empieza el rango.
     - TEMPORADAS de 3 meses naturales (ene-mar, abr-jun, jul-sep, oct-dic). Al empezar una
       nueva, los puntos se reducen (SEASON_KEEP) y se recalcula la protección. Solo entonces
       se puede «bajar» de rango. Con SEASON_KEEP = 0 el reinicio es total.

   INSTALACIÓN
     1) Imágenes en  items/rangos/  (junto a juego.html), con los nombres de RANKS.file.
     2) En juego.html, DESPUÉS de multijugador.js:
            <script src="rangos.js" defer></script>
     3) multijugador.js ya llama a RANGOS.onMatchEnd() al acabar una partida y muestra el
        resultado en la pantalla final.
     Aparece también en 🪪 Mi perfil y en el lobby del Multijugador.
     Se guarda en localStorage ('batalla-rangos').

   AJUSTES: WIN_PTS, LOSS_PTS, STREAK_*, SEASON_KEEP y la tabla RANKS (divisiones y puntos
   por división).
   ------------------------------------------------------------------------- */
(function () {
  'use strict';

  const KEY = 'batalla-rangos';
  const FOLDER = 'items/rangos/';

  const WIN_PTS = 25;          // puntos por victoria
  const LOSS_PTS = 15;         // puntos que se pierden por derrota
  const STREAK_FROM = 3;       // a partir de la victoria nº 3 seguida hay bonus
  const STREAK_BONUS = 5;      // +5 por cada victoria seguida extra...
  const STREAK_MAX = 10;       // ...hasta un máximo de +10
  const SEASON_KEEP = 0.5;     // fracción de puntos que se conserva al cambiar de temporada

  /* divs: nº de divisiones · per: puntos por división (los rangos «Mythic» no tienen divisiones) */
  const RANKS = [
    { id: 'warrior',     name: 'Warrior',          file: '117344-warrior.png',        divs: 3, per: 50,  rgb: '180,130,90',  emoji: '🥉' },
    { id: 'elite',       name: 'Elite',            file: '134947-elite.png',          divs: 4, per: 60,  rgb: '148,163,184', emoji: '🥈' },
    { id: 'master',      name: 'Master',           file: '768957-master.png',         divs: 4, per: 70,  rgb: '234,179,8',   emoji: '🥇' },
    { id: 'grandmaster', name: 'Grandmaster',      file: '446486-grandmaster.png',    divs: 5, per: 80,  rgb: '96,165,250',  emoji: '💠' },
    { id: 'epic',        name: 'Epic',             file: '894554-epic.png',           divs: 5, per: 90,  rgb: '45,212,191',  emoji: '💎' },
    { id: 'legend',      name: 'Legend',           file: '108409-legend.png',         divs: 5, per: 100, rgb: '245,158,11',  emoji: '🏆' },
    { id: 'mythic',      name: 'Mythic',           file: '630034-mythic.png',         divs: 1, per: 300, rgb: '167,139,250', emoji: '🔮' },
    { id: 'honor',       name: 'Mythical Honor',   file: '151462-mythichonorary.png', divs: 1, per: 400, rgb: '56,189,248',  emoji: '🌟' },
    { id: 'glory',       name: 'Mythical Glory',   file: '121494-mythicglory.png',    divs: 1, per: 500, rgb: '251,146,60',  emoji: '👑' },
    { id: 'immortal',    name: 'Mythical Immortal', file: '113262-immortalmythic.png', divs: 1, per: 0,  rgb: '244,114,182', emoji: '🔥' }
  ];

  /* Se calculan el inicio de cada rango y su tamaño en puntos */
  (function prepare() {
    let acc = 0, step = 0;
    RANKS.forEach((r, i) => {
      r.last = i === RANKS.length - 1;
      r.start = acc;
      r.size = r.last ? Infinity : r.divs * r.per;
      r.stepBase = step;
      acc += r.last ? 0 : r.size;
      step += r.divs;
    });
  })();

  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
  const byId = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* =========================================================
     RANGO A PARTIR DE LOS PUNTOS
     ========================================================= */
  function locate(points) {
    const pts = Math.max(0, Math.floor(Number(points) || 0));
    let idx = 0;
    RANKS.forEach((r, i) => { if (pts >= r.start) idx = i; });
    const r = RANKS[idx];
    const into = pts - r.start;
    let div = null, di = 0, cur = into, per = 0, pct = 100, toNext = 0;
    if (r.last) {
      cur = into; per = 0; pct = 100; toNext = 0;
    } else if (r.divs > 1) {
      di = Math.min(r.divs - 1, Math.floor(into / r.per));
      div = r.divs - di;
      cur = into - di * r.per; per = r.per;
      pct = Math.round(cur / per * 100); toNext = per - cur;
    } else {
      per = r.size; cur = into;
      pct = Math.round(cur / per * 100); toNext = per - cur;
    }
    return {
      pts, idx, rank: r, div, step: r.stepBase + di, cur, per, pct, toNext,
      label: r.name + (div ? ' ' + ROMAN[div] : ''),
      next: r.last ? null : (di < r.divs - 1 ? r.name + ' ' + ROMAN[div - 1] : RANKS[idx + 1].name)
    };
  }

  /* =========================================================
     TEMPORADAS
     ========================================================= */
  function quarterOf(d) { return Math.floor(d.getMonth() / 3) + 1; }
  function seasonKey(d) { d = d || new Date(); return d.getFullYear() + '-T' + quarterOf(d); }
  function seasonIndex(d) { d = d || new Date(); return d.getFullYear() * 4 + quarterOf(d) - 1; }
  function seasonEnd(d) {
    d = d || new Date();
    return new Date(d.getFullYear(), quarterOf(d) * 3, 1);      // primer día de la siguiente temporada
  }
  function daysLeft() { return Math.max(0, Math.ceil((seasonEnd() - new Date()) / 86400000)); }
  const fmtDate = d => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

  /* =========================================================
     DATOS
     ========================================================= */
  function defaults() {
    const now = new Date();
    return { season: seasonKey(now), sIdx: seasonIndex(now), pts: 0, peakIdx: 0, bestIdx: 0, bestPts: 0,
      sw: 0, sl: 0, streak: 0, bestStreak: 0, history: [] };
  }

  function readRaw() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }

  function load() {
    const d = defaults();
    const p = readRaw();
    if (p && typeof p === 'object') {
      ['pts', 'peakIdx', 'bestIdx', 'bestPts', 'sw', 'sl', 'streak', 'bestStreak', 'sIdx'].forEach(k => {
        if (Number.isFinite(Number(p[k]))) d[k] = Number(p[k]);
      });
      if (typeof p.season === 'string') d.season = p.season;
      if (Array.isArray(p.history)) d.history = p.history.slice(0, 8).filter(h => h && typeof h === 'object');
    }
    d.pts = Math.max(0, Math.floor(d.pts));
    d.peakIdx = Math.max(0, Math.min(RANKS.length - 1, Math.floor(d.peakIdx)));
    // El rango protegido nunca puede estar por encima del que dan los puntos ni por debajo del que ya tenías
    d.peakIdx = Math.max(d.peakIdx, locate(d.pts).idx);
    d.bestIdx = Math.max(d.bestIdx, d.peakIdx);
    d.bestPts = Math.max(d.bestPts, d.pts);
    rollSeason(d);
    return d;
  }

  function save(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* modo privado */ }
  }

  /* Si ha empezado una temporada nueva: se guarda la anterior y se reducen los puntos. */
  function rollSeason(d) {
    const now = new Date(), idxNow = seasonIndex(now);
    if (d.sIdx === idxNow) return false;
    const missed = Math.max(1, idxNow - (Number(d.sIdx) || idxNow - 1));
    const final = locate(d.pts);
    d.history.unshift({ season: d.season, rank: final.label, peak: RANKS[d.peakIdx].name, pts: d.pts, w: d.sw, l: d.sl });
    d.history = d.history.slice(0, 8);
    d.pts = Math.floor(d.pts * Math.pow(SEASON_KEEP, Math.min(missed, 8)));
    d.peakIdx = locate(d.pts).idx;                 // la protección se recalcula con el rango nuevo
    d.season = seasonKey(now); d.sIdx = idxNow;
    d.sw = 0; d.sl = 0; d.streak = 0;
    save(d);
    return true;
  }

  const floorPts = d => RANKS[d.peakIdx].start;   // por debajo de esto no se puede bajar en la temporada

  /* =========================================================
     FIN DE PARTIDA (lo llama multijugador.js)
     ========================================================= */
  function onMatchEnd(won) {
    const d = load();
    const before = locate(d.pts);
    let delta = 0, bonus = 0, protectedHit = false;

    if (won) {
      d.streak++;
      d.bestStreak = Math.max(d.bestStreak, d.streak);
      if (d.streak >= STREAK_FROM) bonus = Math.min(STREAK_MAX, (d.streak - STREAK_FROM + 1) * STREAK_BONUS);
      delta = WIN_PTS + bonus;
      d.sw++;
    } else {
      d.streak = 0;
      d.sl++;
      const floor = floorPts(d);
      const target = Math.max(floor, d.pts - LOSS_PTS);
      delta = target - d.pts;                      // 0 o negativo
      protectedHit = delta > -LOSS_PTS;            // la protección del rango evitó parte (o toda) la pérdida
    }

    d.pts = Math.max(0, d.pts + delta);
    const after = locate(d.pts);
    const rankUp = after.idx > d.peakIdx;          // rango nuevo que no habías alcanzado esta temporada
    if (rankUp) d.peakIdx = after.idx;
    d.bestIdx = Math.max(d.bestIdx, d.peakIdx);
    d.bestPts = Math.max(d.bestPts, d.pts);
    save(d);

    const divUp = after.step > before.step;
    const divDown = after.step < before.step;
    let text = delta >= 0
      ? `+${delta} pts de rango${bonus ? ' (racha +' + bonus + ')' : ''}`
      : `${delta} pts de rango`;
    if (!won && delta === 0) text = 'Rango protegido: 0 pts perdidos';
    else if (protectedHit) text += ' (protegido)';
    text += ` · ${after.label}`;
    if (rankUp) text += ` · ¡Nuevo rango: ${after.rank.name}!`;
    else if (divUp) text += ' · ¡Subes de división!';
    else if (divDown) text += ' · Bajas de división';

    const res = { won: !!won, delta, bonus, before, after, rankUp, divUp, divDown, protectedHit,
      streak: d.streak, floor: RANKS[d.peakIdx], text };
    window.RANGOS.last = res;
    refreshAll();
    return res;
  }

  /* =========================================================
     ESTILOS
     ========================================================= */
  function injectStyles() {
    if (byId('rk-styles')) return;
    const st = document.createElement('style');
    st.id = 'rk-styles';
    st.textContent = `
    .rk-ico{display:block;object-fit:contain;flex:0 0 auto;filter:drop-shadow(0 4px 10px rgba(0,0,0,.55))}
    .rk-emoji{display:flex;align-items:center;justify-content:center}
    .rk-card{position:relative;padding:20px;border-radius:22px;overflow:hidden;border:1px solid rgba(var(--rk),.45);color:#e5edf9;
      background:linear-gradient(135deg,rgba(var(--rk),.13),rgba(255,255,255,.015) 60%),#0a1226;box-shadow:0 18px 44px rgba(0,0,0,.4),0 0 40px rgba(var(--rk),.12)}
    .rk-top{display:flex;align-items:center;gap:20px;flex-wrap:wrap}
    .rk-info{flex:1 1 240px;min-width:0}
    .rk-kicker{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#94a3b8}
    .rk-name{margin:2px 0 4px;font-size:clamp(22px,3vw,30px);font-weight:800;letter-spacing:-.02em;color:rgb(var(--rk));text-shadow:0 0 24px rgba(var(--rk),.45)}
    .rk-pts{font-size:13px;color:#b9c6da}
    .rk-bar{position:relative;height:11px;margin:12px 0 6px;border-radius:99px;overflow:hidden;background:rgba(255,255,255,.09);box-shadow:inset 0 1px 3px rgba(0,0,0,.5)}
    .rk-bar i{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,rgba(var(--rk),.65),rgb(var(--rk)));box-shadow:0 0 12px rgba(var(--rk),.6)}
    .rk-sub{font-size:12px;color:#9fb0c9;line-height:1.5}
    .rk-guard{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:4px 10px;border-radius:99px;font-size:11.5px;font-weight:700;
      color:#86efac;background:rgba(74,222,128,.1);border:1px solid rgba(74,222,128,.35)}
    .rk-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin-top:16px}
    .rk-stat{padding:10px 8px;border-radius:12px;text-align:center;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}
    .rk-stat b{display:block;font-size:19px;line-height:1.15}
    .rk-stat span{font-size:10.5px;color:#8fa0bb}
    .rk-ladder{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:8px;margin-top:16px}
    .rk-step{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:12px;text-align:center;
      background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);font-size:10.5px;font-weight:700;color:#8fa0bb}
    .rk-step.lock .rk-ico{filter:grayscale(1) brightness(.55)}
    .rk-step.got{color:#e2e8f0;border-color:rgba(var(--c),.45);background:rgba(var(--c),.08)}
    .rk-step.now{box-shadow:0 0 0 2px rgb(var(--c)),0 0 18px rgba(var(--c),.45)}
    .rk-hist{margin-top:14px;font-size:12px;color:#9fb0c9}
    .rk-hist b{color:#cbd5e1}
    .rk-hist span{display:inline-block;margin:4px 6px 0 0;padding:2px 9px;border-radius:99px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09)}
    .rk-lobby{margin:2px 0 4px}
    .rk-mini{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:14px;border:1px solid rgba(var(--rk),.45);
      background:linear-gradient(135deg,rgba(var(--rk),.14),rgba(255,255,255,.02)),#0a1226}
    .rk-mini-t{flex:1;min-width:0;line-height:1.25}
    .rk-mini-t b{display:block;font-size:15px;color:rgb(var(--rk))}
    .rk-mini-t small{color:#9fb0c9;font-size:11px}
    .rk-mini .rk-bar{height:7px;margin:6px 0 0}
    .rk-res{display:flex;align-items:center;justify-content:center;gap:14px;margin:12px auto 4px;padding:12px 16px;border-radius:16px;text-align:left;
      border:1px solid rgba(var(--rk),.5);background:linear-gradient(135deg,rgba(var(--rk),.16),rgba(255,255,255,.02)),#0a1226;animation:rk-pop .35s both}
    .rk-res-t{line-height:1.3;min-width:150px}
    .rk-res-t b{display:block;font-size:16px;color:rgb(var(--rk))}
    .rk-delta{font-size:20px;font-weight:900;letter-spacing:-.02em}
    .rk-delta.up{color:#86efac}.rk-delta.down{color:#fca5a5}.rk-delta.zero{color:#93c5fd}
    .rk-res .rk-bar{height:7px;margin:7px 0 0}
    .rk-res small{color:#9fb0c9;font-size:11px}
    .rk-res.rankup{box-shadow:0 0 0 2px rgb(var(--rk)),0 0 34px rgba(var(--rk),.55)}
    @keyframes rk-pop{from{opacity:0;transform:scale(.92) translateY(8px)}to{opacity:1;transform:none}}
    @media (prefers-reduced-motion:reduce){.rk-res{animation:none}}
    `;
    document.head.appendChild(st);
  }

  /* =========================================================
     MARCADO
     ========================================================= */
  function iconHTML(idx, size) {
    const r = RANKS[Math.max(0, Math.min(RANKS.length - 1, idx))];
    const sz = Number(size) || 48;
    return `<img class="rk-ico" src="${FOLDER + esc(r.file)}" alt="${esc(r.name)}" width="${sz}" height="${sz}" style="width:${sz}px;height:${sz}px"` +
      ` data-fb="${esc(r.emoji)}" data-sz="${sz}" onerror="var s=document.createElement('span');s.className='rk-emoji';s.style.cssText='width:'+this.dataset.sz+'px;height:'+this.dataset.sz+'px;font-size:'+Math.round(this.dataset.sz*.6)+'px';s.textContent=this.dataset.fb;this.replaceWith(s)">`;
  }

  function barHTML(L) {
    return L.rank.last ? '' : `<div class="rk-bar"><i style="width:${L.pct}%"></i></div>`;
  }

  function progressText(L) {
    if (L.rank.last) return `${L.pts} pts · rango máximo`;
    return `${L.cur} / ${L.per} pts · faltan ${L.toNext} para ${L.next}`;
  }

  /* Panel completo (perfil) */
  function panelHTML() {
    const d = load(), L = locate(d.pts), guard = RANKS[d.peakIdx];
    const total = d.sw + d.sl;
    const wr = total ? Math.round(d.sw / total * 100) : 0;
    const steps = RANKS.map((r, i) => {
      const cls = i <= d.peakIdx ? 'got' : 'lock';
      return `<div class="rk-step ${cls}${i === L.idx ? ' now' : ''}" style="--c:${r.rgb}" title="${esc(r.name)}">${iconHTML(i, 44)}<span>${esc(r.name)}</span></div>`;
    }).join('');
    const hist = d.history.length
      ? `<div class="rk-hist"><b>Temporadas anteriores:</b> ${d.history.map(h => `<span>${esc(h.season)} · ${esc(h.rank)} (${Number(h.pts) || 0} pts)</span>`).join('')}</div>` : '';
    return `
    <section class="rk-card" id="rk-profile" style="--rk:${L.rank.rgb}">
      <div class="rk-top">
        ${iconHTML(L.idx, 112)}
        <div class="rk-info">
          <div class="rk-kicker">🌐 Rango online · Temporada ${esc(d.season)}</div>
          <div class="rk-name">${esc(L.label)}</div>
          <div class="rk-pts"><b>${L.pts}</b> puntos de rango</div>
          ${barHTML(L)}
          <div class="rk-sub">${esc(progressText(L))}</div>
          <div class="rk-guard">🛡️ Protegido en ${esc(guard.name)}: no puedes bajar de ahí esta temporada</div>
        </div>
      </div>
      <div class="rk-stats">
        <div class="rk-stat"><b>${d.sw}</b><span>Victorias temporada</span></div>
        <div class="rk-stat"><b>${d.sl}</b><span>Derrotas temporada</span></div>
        <div class="rk-stat"><b>${wr}%</b><span>Winrate</span></div>
        <div class="rk-stat"><b>${d.streak}</b><span>Racha actual (mejor ${d.bestStreak})</span></div>
        <div class="rk-stat"><b>${esc(RANKS[d.bestIdx].name)}</b><span>Mejor rango histórico</span></div>
      </div>
      <div class="rk-ladder">${steps}</div>
      <div class="rk-sub" style="margin-top:12px">
        La temporada termina el <b>${esc(fmtDate(seasonEnd()))}</b> (${daysLeft()} días).
        Entonces tus puntos se reducen a ${Math.round(SEASON_KEEP * 100)}% y se recalcula tu protección.
        Victoria +${WIN_PTS} · derrota −${LOSS_PTS} · bonus de racha desde la victoria nº ${STREAK_FROM}.
      </div>
      ${hist}
    </section>`;
  }

  /* Tarjeta pequeña (lobby) */
  function miniHTML() {
    const d = load(), L = locate(d.pts);
    return `<div class="rk-mini" style="--rk:${L.rank.rgb}">${iconHTML(L.idx, 52)}
      <div class="rk-mini-t"><b>${esc(L.label)}</b><small>${L.pts} pts · Temporada ${esc(d.season)} · ${daysLeft()} días restantes</small>
      ${barHTML(L)}</div></div>`;
  }

  /* Resultado al terminar la partida (lo pinta multijugador.js dentro de la tarjeta final) */
  function resultHTML(res) {
    if (!res) return '';
    const L = res.after;
    const cls = res.delta > 0 ? 'up' : (res.delta < 0 ? 'down' : 'zero');
    const sign = res.delta > 0 ? '+' : (res.delta < 0 ? '−' : '±');
    let note = '';
    if (res.rankUp) note = `🎉 ¡Nuevo rango: ${esc(L.rank.name)}!`;
    else if (res.divUp) note = '⬆️ ¡Subes de división!';
    else if (res.divDown) note = '⬇️ Bajas de división';
    else if (!res.won && res.protectedHit) note = `🛡️ Protegido en ${esc(res.floor.name)}`;
    else if (res.won && res.bonus) note = `🔥 Bonus de racha +${res.bonus}`;
    return `<div class="rk-res${res.rankUp ? ' rankup' : ''}" style="--rk:${L.rank.rgb}">
      ${iconHTML(L.idx, 64)}
      <div class="rk-res-t"><span class="rk-delta ${cls}">${sign}${Math.abs(res.delta)} pts</span>
        <b>${esc(L.label)}</b>${barHTML(L)}<small>${esc(note || progressText(L))}</small></div>
    </div>`;
  }

  /* =========================================================
     ENGANCHES EN LA INTERFAZ
     ========================================================= */
  function refreshProfile() {
    const wrap = byId('pf-wrap');
    if (!wrap) return;
    const hero = wrap.querySelector('.pf-hero');
    const old = byId('rk-profile');
    if (!hero) { if (old) old.remove(); return; }
    if (old) { old.outerHTML = panelHTML(); return; }
    hero.insertAdjacentHTML('afterend', panelHTML());
  }

  function refreshLobby() {
    const screen = byId('mp-screen');
    if (!screen) return;
    let box = byId('rk-lobby');
    if (!box) {
      const nick = byId('mp-nick');
      if (!nick || !nick.parentNode) return;
      box = document.createElement('div');
      box.id = 'rk-lobby';
      box.className = 'rk-lobby';
      nick.parentNode.insertBefore(box, nick.nextSibling);
    }
    box.innerHTML = miniHTML();
  }

  function refreshAll() { try { refreshProfile(); refreshLobby(); } catch (e) { console.warn('[rangos.js]', e); } }

  function init() {
    injectStyles();

    // Perfil: perfil.js repinta #pf-wrap entero cada vez, así que se vuelve a insertar el panel.
    const watchProfile = () => {
      const wrap = byId('pf-wrap');
      if (!wrap || wrap.__rk) return !!wrap;
      wrap.__rk = true;
      new MutationObserver(() => {
        if (wrap.querySelector('.pf-hero') && !byId('rk-profile')) refreshProfile();
      }).observe(wrap, { childList: true });
      refreshProfile();
      return true;
    };

    // Lobby del Multijugador: se refresca cada vez que se abre.
    const watchLobby = () => {
      const screen = byId('mp-screen');
      if (!screen || screen.__rk) return !!screen;
      screen.__rk = true;
      new MutationObserver(() => { if (screen.style.display !== 'none') refreshLobby(); })
        .observe(screen, { attributes: true, attributeFilter: ['style'] });
      refreshLobby();
      return true;
    };

    let tries = 0;
    const t = setInterval(() => {
      const a = watchProfile(), b = watchLobby();
      if ((a && b) || ++tries > 30) clearInterval(t);
    }, 300);
    watchProfile(); watchLobby();
  }

  window.RANGOS = { RANKS, locate, load, onMatchEnd, resultHTML, panelHTML, iconHTML,
    season: () => ({ key: seasonKey(), endsAt: seasonEnd(), daysLeft: daysLeft() }), last: null };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
