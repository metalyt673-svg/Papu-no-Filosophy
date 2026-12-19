/* modo4v4.js — Modo 4v4 (todos titulares, sin banquillo)
 *
 * Características:
 *  - Equipos de 4; los 4 combaten a la vez (no hay reserva ni cambio).
 *  - Orden de turnos individual por SPD efectiva (iconos arriba, se actualiza).
 *  - UI de combate propia: barras de vida de todos + apuntado de objetivos.
 *  - Muerte súbita, cooldowns y registro se mantienen.
 *
 * Se carga DESPUÉS de game.js. Añade un panel en «Más modos».
 */
(function () {
  'use strict';
  const W = window;
  const $ = id => document.getElementById(id);
  const TEAM_SIZE = 4;
  const V4 = {
    active: false,
    order: [],       // [{ key:'p1'|'p2', idx:number, id:string }]
    orderPos: 0,
    targetIdx: 0,    // índice del objetivo enemigo seleccionado (para p1)
    aiTargetIdx: 0
  };

  function isV4() {
    return !!(typeof state !== 'undefined' && state.mode4v4 && V4.active && state.phase === 'battle');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  /* ───────────── CSS ───────────── */
  function injectCSS() {
    if ($('v4-css')) return;
    const st = document.createElement('style');
    st.id = 'v4-css';
    st.textContent = `
      .v4-order{
        display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;
        padding:12px 14px;margin-bottom:12px;border-radius:16px;
        background:
          radial-gradient(ellipse at 20% 0%,rgba(56,189,248,.18),transparent 55%),
          radial-gradient(ellipse at 80% 100%,rgba(244,114,182,.14),transparent 50%),
          linear-gradient(180deg,rgba(15,23,42,.96),rgba(2,8,20,.92));
        border:1px solid rgba(148,163,184,.28);
        box-shadow:0 10px 28px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.04);
      }
      .v4-order .v4-chip{
        position:relative;width:56px;height:56px;border-radius:14px;overflow:hidden;
        border:2px solid rgba(148,163,184,.35);opacity:.5;transform:scale(.9);
        transition:transform .18s cubic-bezier(.2,.9,.2,1.1),opacity .18s,border-color .18s,box-shadow .18s;
        background:#0b1220; cursor:default;
      }
      .v4-order .v4-chip img{width:100%;height:100%;object-fit:cover}
      .v4-order .v4-chip.p1{border-color:rgba(56,189,248,.6)}
      .v4-order .v4-chip.p2{border-color:rgba(244,114,182,.6)}
      .v4-order .v4-chip.now{
        opacity:1;transform:scale(1.12);
        box-shadow:0 0 0 2px rgba(251,191,36,.95),0 0 22px rgba(251,191,36,.45);
        border-color:#fbbf24; z-index:2;
      }
      .v4-order .v4-chip.dead{filter:grayscale(1) brightness(.4);opacity:.3}
      .v4-order .v4-chip .n{
        position:absolute;left:4px;top:3px;font:800 10px/1 system-ui,sans-serif;
        color:#fff;text-shadow:0 1px 3px #000;
      }
      .v4-order .v4-chip .spd{
        position:absolute;right:3px;bottom:3px;font:700 9px/1 system-ui,sans-serif;
        color:#e2e8f0;background:rgba(0,0,0,.55);padding:2px 4px;border-radius:6px;
      }
      .v4-field{display:grid;grid-template-columns:1fr;gap:16px;padding:6px 2px 2px}
      .v4-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
      .v4-card{
        position:relative;border-radius:16px;padding:10px 10px 12px;
        background:
          linear-gradient(145deg,rgba(30,41,59,.92),rgba(2,8,20,.94));
        border:2px solid rgba(148,163,184,.22);
        box-shadow:0 8px 20px rgba(0,0,0,.28);
        cursor:default; user-select:none;
        transition:border-color .15s,box-shadow .15s,transform .14s cubic-bezier(.2,.9,.2,1.05);
      }
      .v4-card.ally{border-color:rgba(56,189,248,.42)}
      .v4-card.enemy{border-color:rgba(244,114,182,.42);cursor:pointer}
      .v4-card.enemy:hover{transform:translateY(-3px); box-shadow:0 12px 26px rgba(244,114,182,.18)}
      .v4-card.acting{
        box-shadow:0 0 0 2px rgba(251,191,36,.8),0 0 24px rgba(251,191,36,.28);
        border-color:#fbbf24; transform:translateY(-2px);
      }
      .v4-card.targeted{
        box-shadow:0 0 0 2px rgba(248,113,113,.95),0 0 20px rgba(239,68,68,.32);
        border-color:#f87171;
      }
      .v4-card.dead{opacity:.4;filter:grayscale(.85); transform:none !important; box-shadow:none}
      .v4-card .pic{
        width:100%;aspect-ratio:1;border-radius:12px;overflow:hidden;
        background:radial-gradient(circle at 50% 30%,rgba(148,163,184,.12),#020617 70%);
        display:flex;align-items:center;justify-content:center;
        box-shadow:inset 0 0 0 1px rgba(255,255,255,.04);
      }
      .v4-card .pic img{width:100%;height:100%;object-fit:cover}
      .v4-card .name{
        margin-top:7px;font:700 12px/1.2 system-ui,sans-serif;text-align:center;
        white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f1f5f9;
      }
      .v4-bars{margin-top:8px;display:grid;gap:4px}
      .v4-card .hp, .v4-card .sh{
        position:relative;height:11px;border-radius:99px;background:rgba(15,23,42,.95);
        overflow:hidden;border:1px solid rgba(148,163,184,.28);
      }
      .v4-card .hp > i, .v4-card .sh > i{
        display:block;height:100%;width:0%;
        transition:width .28s ease;
      }
      .v4-card .hp > i{background:linear-gradient(90deg,#16a34a,#4ade80)}
      .v4-card .hp.low > i{background:linear-gradient(90deg,#dc2626,#f97316)}
      .v4-card .hp.mid > i{background:linear-gradient(90deg,#ca8a04,#facc15)}
      .v4-card .sh > i{background:linear-gradient(90deg,#1d4ed8,#38bdf8)}
      .v4-card .sh{display:none}
      .v4-card .sh.on{display:block}
      .v4-card .hptext{
        margin-top:4px;font:600 10px/1.2 system-ui,sans-serif;text-align:center;
        color:#94a3b8;
      }
      .v4-card .fx{
        margin-top:6px;display:flex;flex-wrap:wrap;gap:3px;justify-content:center;min-height:16px;
      }
      .v4-card .fx span{
        font:700 9px/1 system-ui,sans-serif;padding:3px 5px;border-radius:999px;
        background:rgba(15,23,42,.85);border:1px solid rgba(148,163,184,.25);color:#e2e8f0;
      }
      .v4-card .fx span.buff{border-color:rgba(74,222,128,.45);color:#bbf7d0}
      .v4-card .fx span.debuff{border-color:rgba(248,113,113,.45);color:#fecaca}
      .v4-card .fx span.ctrl{border-color:rgba(167,139,250,.5);color:#ddd6fe}
      .v4-card .fx span.dot{border-color:rgba(251,191,36,.45);color:#fde68a}
      .v4-card .hint{
        margin-top:5px;font:600 9px/1 system-ui,sans-serif;text-align:center;
        color:rgba(148,163,184,.7); letter-spacing:.02em;
      }
      .v4-label{
        font:800 12px/1 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;
        color:#94a3b8;margin:0 0 8px 4px; display:flex; align-items:center; gap:8px;
      }
      .v4-label.enemy{color:#fda4af}
      .v4-label.ally{color:#7dd3fc}
      .v4-label::after{
        content:''; flex:1; height:1px;
        background:linear-gradient(90deg,rgba(148,163,184,.35),transparent);
      }
      body.v4-on .battle-arena .team-panel{display:none !important}
      body.v4-on .battle-arena{display:block !important;padding:10px 12px}
      body.v4-on .swap-btn{display:none !important}
      #v4-root{display:none}
      body.v4-on #v4-root{display:block}

      /* Layout compacto: campo izq + habilidades der */
      .v4-layout{
        display:grid;
        grid-template-columns:minmax(0,1.55fr) minmax(260px,0.85fr);
        gap:12px;
        align-items:start;
      }
      .v4-side{
        position:sticky; top:8px;
        border-radius:16px; padding:12px;
        background:linear-gradient(165deg,rgba(30,41,59,.95),rgba(2,8,20,.96));
        border:1px solid rgba(148,163,184,.28);
        box-shadow:0 10px 28px rgba(0,0,0,.35);
        max-height:min(78vh,820px); overflow:auto;
      }
      .v4-side #turnInfo{
        margin-bottom:10px !important;
      }
      .v4-side #moves-area{
        margin-top:0 !important;
      }
      .v4-side .move-btn{
        width:100%; text-align:left; margin:0 0 8px;
      }
      body.v4-on .battle-controls{
        display:block !important;
        margin-top:10px !important;
      }
      /* Oculta la columna original de controles (ya está en v4-side) */
      body.v4-on .battle-controls > div:first-child{
        display:none !important;
      }
      body.v4-on .battle-controls > aside{
        width:100% !important; max-width:none !important;
      }
      body.v4-on .battle-controls > aside .log{
        max-height:180px;
      }
      /* Cartas más compactas para caber sin zoom */
      .v4-order{padding:8px 10px;margin-bottom:8px;gap:6px}
      .v4-order .v4-chip{width:44px;height:44px;border-radius:12px}
      .v4-order .v4-chip.now{transform:scale(1.08)}
      .v4-field{gap:10px;padding:2px}
      .v4-row{gap:8px}
      .v4-card{padding:6px 6px 8px;border-radius:12px}
      .v4-card .pic{border-radius:10px}
      .v4-card .name{margin-top:4px;font-size:11px}
      .v4-bars{margin-top:5px;gap:3px}
      .v4-card .hp, .v4-card .sh{height:8px}
      .v4-card .hptext{font-size:9px;margin-top:2px}
      .v4-card .fx{margin-top:4px;min-height:14px;gap:2px}
      .v4-card .fx span{font-size:8px;padding:2px 4px}
      .v4-card .hint{margin-top:3px;font-size:8px}
      .v4-label{margin:0 0 4px 2px;font-size:11px}
      @media (max-width:980px){
        .v4-layout{grid-template-columns:1fr}
        .v4-side{position:relative;top:0;max-height:none}
      }
      @media (max-width:720px){
        .v4-row{grid-template-columns:repeat(2,minmax(0,1fr))}
      }

      /* Ficha detalle (doble clic) */
      .v4-sheet-bg{
        position:fixed; inset:0; z-index:4000;
        background:rgba(2,6,23,.72); backdrop-filter:blur(6px);
        display:flex; align-items:center; justify-content:center; padding:16px;
      }
      .v4-sheet{
        width:min(420px,100%); max-height:min(86vh,720px); overflow:auto;
        border-radius:18px; padding:16px 16px 18px;
        background:linear-gradient(165deg,rgba(30,41,59,.98),rgba(2,8,20,.98));
        border:1px solid rgba(148,163,184,.3);
        box-shadow:0 24px 60px rgba(0,0,0,.55);
        color:#e5e7eb;
      }
      .v4-sheet .head{display:flex; gap:12px; align-items:center}
      .v4-sheet .head img{
        width:72px;height:72px;border-radius:14px;object-fit:cover;
        border:2px solid rgba(148,163,184,.35); background:#020617;
      }
      .v4-sheet h3{margin:0;font:800 18px/1.2 system-ui,sans-serif}
      .v4-sheet .sub{margin-top:4px;color:#94a3b8;font:600 12px/1.3 system-ui,sans-serif}
      .v4-sheet .grid{
        margin-top:14px; display:grid; grid-template-columns:1fr 1fr; gap:8px;
      }
      .v4-sheet .stat{
        background:rgba(15,23,42,.7); border:1px solid rgba(148,163,184,.2);
        border-radius:12px; padding:8px 10px;
      }
      .v4-sheet .stat b{display:block; font:800 11px/1 system-ui,sans-serif; color:#94a3b8; letter-spacing:.04em}
      .v4-sheet .stat span{display:block; margin-top:4px; font:700 15px/1.2 system-ui,sans-serif; color:#f8fafc}
      .v4-sheet .sec{margin-top:14px}
      .v4-sheet .sec h4{
        margin:0 0 8px; font:800 12px/1 system-ui,sans-serif; letter-spacing:.06em;
        text-transform:uppercase; color:#94a3b8;
      }
      .v4-sheet .tags{display:flex; flex-wrap:wrap; gap:6px}
      .v4-sheet .tags span{
        font:700 11px/1.2 system-ui,sans-serif; padding:6px 8px; border-radius:999px;
        background:rgba(15,23,42,.85); border:1px solid rgba(148,163,184,.25);
      }
      .v4-sheet .tags span.buff{border-color:rgba(74,222,128,.45); color:#bbf7d0}
      .v4-sheet .tags span.debuff{border-color:rgba(248,113,113,.45); color:#fecaca}
      .v4-sheet .tags span.ctrl{border-color:rgba(167,139,250,.5); color:#ddd6fe}
      .v4-sheet .tags span.dot{border-color:rgba(251,191,36,.45); color:#fde68a}
      .v4-sheet .empty{color:#64748b; font:600 12px/1.4 system-ui,sans-serif}
      .v4-sheet .close{
        margin-top:14px; width:100%; padding:10px 12px; border-radius:12px; cursor:pointer;
        border:1px solid rgba(148,163,184,.3); background:rgba(51,65,85,.5); color:#e2e8f0;
        font:700 13px/1 system-ui,sans-serif;
      }
      .v4-sheet .close:hover{background:rgba(71,85,105,.65)}
      
      /* Selector roster 4v4 con bans */
      .v4-pick-bg{
        position:fixed; inset:0; z-index:5000;
        background:rgba(2,6,23,.78); backdrop-filter:blur(6px);
        display:flex; align-items:center; justify-content:center; padding:16px;
      }
      .v4-pick{
        width:min(440px,100%); border-radius:18px; padding:18px;
        background:linear-gradient(165deg,rgba(30,41,59,.98),rgba(2,8,20,.98));
        border:1px solid rgba(148,163,184,.3);
        box-shadow:0 24px 60px rgba(0,0,0,.55); color:#e5e7eb;
      }
      .v4-pick h3{margin:0 0 6px; font:800 18px/1.2 system-ui,sans-serif}
      .v4-pick p{margin:0 0 14px; color:#94a3b8; font:600 13px/1.4 system-ui,sans-serif}
      .v4-pick .opts{display:grid; gap:10px}
      .v4-pick button.opt{
        text-align:left; padding:12px 14px; border-radius:14px; cursor:pointer;
        border:1px solid rgba(148,163,184,.28); background:rgba(15,23,42,.75); color:#e2e8f0;
        font:700 14px/1.3 system-ui,sans-serif;
      }
      .v4-pick button.opt:hover{border-color:rgba(56,189,248,.55); background:rgba(30,41,59,.9)}
      .v4-pick button.opt small{display:block; margin-top:4px; font:600 12px/1.3 system-ui,sans-serif; color:#94a3b8}
      .v4-pick .cancel{
        margin-top:12px; width:100%; padding:10px; border-radius:12px; cursor:pointer;
        border:1px solid rgba(148,163,184,.25); background:transparent; color:#94a3b8;
        font:700 13px/1 system-ui,sans-serif;
      }

      .v4-poster-icon{
        display:flex;align-items:center;justify-content:center;height:100%;min-height:160px;
        font-size:64px;background:radial-gradient(circle at 50% 30%,rgba(56,189,248,.25),transparent 60%),#0b1220;
      }
      @media (max-width:720px){
        .v4-row{grid-template-columns:repeat(2,minmax(0,1fr))}
        .v4-order .v4-chip{width:44px;height:44px}
      }
    `;
    document.head.appendChild(st);
  }

  /* ───────────── Orden de turnos ───────────── */
  function buildOrder() {
    const list = [];
    ['p1', 'p2'].forEach(key => {
      (state.teams[key] || []).forEach((c, idx) => {
        if (!c || c.hp <= 0) return;
        const spd = (typeof getEffectiveStat === 'function')
          ? getEffectiveStat(c, 'spd')
          : (c.spd || 0);
        list.push({ key, idx, id: c.id, spd, name: c.name });
      });
    });
    // SPD desc; empate → p1 primero, luego índice
    list.sort((a, b) => {
      if (b.spd !== a.spd) return b.spd - a.spd;
      if (a.key !== b.key) return a.key === 'p1' ? -1 : 1;
      return a.idx - b.idx;
    });
    V4.order = list;
    V4.orderPos = 0;
  }

  function currentSlot() {
    if (!V4.order.length) return null;
    // Saltar muertos por si el orden quedó desfasado
    let guard = 0;
    while (guard < V4.order.length) {
      const slot = V4.order[V4.orderPos % V4.order.length];
      const ch = state.teams[slot.key] && state.teams[slot.key][slot.idx];
      if (ch && ch.hp > 0) return slot;
      V4.orderPos = (V4.orderPos + 1) % V4.order.length;
      guard++;
    }
    return null;
  }

  function syncActiveFromOrder() {
    const slot = currentSlot();
    if (!slot) return;
    state.turnOwner = slot.key;
    state.activeIndex[slot.key] = slot.idx;
  }

  function advanceOrder() {
    if (!V4.order.length) {
      buildOrder();
      syncActiveFromOrder();
      return;
    }
    V4.orderPos = (V4.orderPos + 1) % V4.order.length;
    // Si completamos vuelta, reconstruir por SPD actual (buffs/debuffs)
    if (V4.orderPos === 0) buildOrder();
    // Limpiar muertos del orden actual
    const alive = V4.order.filter(s => {
      const c = state.teams[s.key] && state.teams[s.key][s.idx];
      return c && c.hp > 0;
    });
    if (alive.length !== V4.order.length) {
      // Mantener posición relativa
      const prev = V4.order[V4.orderPos] || alive[0];
      V4.order = alive;
      const ni = Math.max(0, V4.order.findIndex(s => s.key === prev.key && s.idx === prev.idx));
      V4.orderPos = ni >= 0 ? ni : 0;
    }
    syncActiveFromOrder();
  }

  /* ───────────── UI de combate ───────────── */
  function ensureRoot() {
    let root = $('v4-root');
    if (root) return root;
    const arena = document.querySelector('.battle-arena');
    if (!arena) return null;
    root = document.createElement('div');
    root.id = 'v4-root';
    arena.insertBefore(root, arena.firstChild);
    return root;
  }

  function hpPct(c) {
    if (!c || !c.maxHp) return 0;
    return Math.max(0, Math.min(100, Math.round(100 * c.hp / c.maxHp)));
  }


  function ico(key) {
    try {
      if (typeof window.statIconHtml === 'function') return window.statIconHtml(key, 11);
    } catch (e) { /* ok */ }
    return '';
  }
  // html = icono (ya sanitizado), text = etiqueta escapable
  function collectEffects(c) {
    const out = [];
    if (!c) return out;
    if (c.stunned > 0) out.push({ cls: 'ctrl', html: '', text: `😵 STUN ${c.stunned}` });
    (c.tempEffects || []).forEach(e => {
      if (!e) return;
      const map = { tempAtk: 'ATK', tempDef: 'DEF', tempSpd: 'SPD' };
      const lab = map[e.type] || e.type;
      const sign = (e.value || 0) >= 0 ? '+' : '';
      out.push({ cls: 'buff', html: ico(e.type), text: `${lab}${sign}${e.value} (${e.remaining})` });
    });
    (c.debuffEffects || []).forEach(d => {
      if (!d) return;
      out.push({ cls: 'debuff', html: ico(d.stat), text: `${(d.stat || '?').toUpperCase()}-${d.value} (${d.remaining})` });
    });
    (c.statusEffects || []).forEach(s => {
      if (!s) return;
      const icon = s.status === 'burn' ? '🔥' : s.status === 'poison' ? '☠️' : s.status === 'bleed' ? '🩸' : s.status === 'electrified' ? '⚡' : '•';
      out.push({ cls: 'dot', html: '', text: `${icon} ${s.status} (${s.remaining})` });
    });
    (c.controlEffects || []).forEach(e => {
      if (!e) return;
      const icon = e.type === 'freeze' ? '❄️' : e.type === 'charm' ? '💕' : e.type === 'fear' ? '😨' : e.type === 'slow' ? '🐌' : e.type === 'confuse' ? '🌀' : e.type === 'rage' ? '🤬' : e.type === 'silence' ? '🤐' : '⚠️';
      out.push({ cls: 'ctrl', html: '', text: `${icon} ${e.type} (${e.remaining})` });
    });
    (c.specialEffects || []).forEach(e => {
      if (!e) return;
      out.push({ cls: 'buff', html: ico(e.type), text: `${e.type} (${e.remaining || '·'})` });
    });
    try {
      if (typeof isInvulnerable === 'function' && isInvulnerable(c)) {
        const inv = typeof getSpecialEffect === 'function' ? getSpecialEffect(c, 'invulnerable') : null;
        out.push({ cls: 'buff', html: '', text: `✨ INVUL${inv && inv.remaining ? ' ' + inv.remaining : ''}` });
      }
    } catch (e) { /* ok */ }
    return out;
  }
  function effectChip(f) {
    return `<span class="${f.cls}">${f.html || ''}${esc(f.text || '')}</span>`;
  }

  function openCharSheet(key, idx) {
    const c = state.teams[key] && state.teams[key][idx];
    if (!c) return;
    closeCharSheet();
    const fx = collectEffects(c);
    const bg = document.createElement('div');
    bg.className = 'v4-sheet-bg';
    bg.id = 'v4-sheet-bg';
    const atk = typeof getEffectiveStat === 'function' ? getEffectiveStat(c, 'atk') : c.atk;
    const def = typeof getEffectiveStat === 'function' ? getEffectiveStat(c, 'def') : c.def;
    const spd = typeof getEffectiveStat === 'function' ? getEffectiveStat(c, 'spd') : c.spd;
    bg.innerHTML = `<div class="v4-sheet" role="dialog">
      <div class="head">
        <img src="${esc(c.img)}" alt="">
        <div>
          <h3>${esc(c.name)}</h3>
          <div class="sub">${key === 'p1' ? 'Aliado' : 'Rival'} · slot ${idx + 1}${c.hp <= 0 ? ' · KO' : ''}</div>
        </div>
      </div>
      <div class="grid">
        <div class="stat"><b>VIDA</b><span>${Math.max(0, c.hp)} / ${c.maxHp}</span></div>
        <div class="stat"><b>ESCUDO</b><span>${c.shield || 0}</span></div>
        <div class="stat"><b>ATK</b><span>${atk}</span></div>
        <div class="stat"><b>DEF</b><span>${def}</span></div>
        <div class="stat"><b>SPD</b><span>${spd}</span></div>
        <div class="stat"><b>ESTADO</b><span>${c.hp <= 0 ? 'KO' : 'En combate'}</span></div>
      </div>
      <div class="sec">
        <h4>Buffs / Debuffs / Estados</h4>
        <div class="tags">${fx.length ? fx.map(effectChip).join('') : '<div class="empty">Sin efectos activos</div>'}</div>
      </div>
      <button type="button" class="close">Cerrar</button>
    </div>`;
    bg.addEventListener('click', e => { if (e.target === bg) closeCharSheet(); });
    bg.querySelector('.close').onclick = closeCharSheet;
    document.body.appendChild(bg);
  }

  function closeCharSheet() {
    const el = $('v4-sheet-bg');
    if (el) el.remove();
  }

  function renderOrderBar(root) {
    let bar = root.querySelector('.v4-order');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'v4-order';
      root.appendChild(bar);
    }
    const cur = currentSlot();
    bar.innerHTML = V4.order.map((s, i) => {
      const c = state.teams[s.key][s.idx];
      const dead = !c || c.hp <= 0;
      const now = cur && cur.key === s.key && cur.idx === s.idx;
      const spd = c ? (typeof getEffectiveStat === 'function' ? getEffectiveStat(c, 'spd') : (c.spd || 0)) : 0;
      return `<div class="v4-chip ${s.key}${now ? ' now' : ''}${dead ? ' dead' : ''}" title="${esc(c ? c.name : '?')} · SPD ${spd}">
        <span class="n">${i + 1}</span>
        ${c ? `<img src="${esc(c.img)}" alt="">` : ''}
        <span class="spd">${spd}</span>
      </div>`;
    }).join('') || '<span class="small muted">Sin orden de turnos</span>';
  }

  /* En una partida online cada jugador ve su equipo abajo y al rival arriba, y elige objetivo en su turno. */
  function mpView() {
    const m = W.MULTIJUGADOR && W.MULTIJUGADOR.MP;
    return (m && m.active && !m.spectator && (m.role === 'p1' || m.role === 'p2')) ? m : null;
  }
  function viewKey() { const m = mpView(); return m ? m.role : 'p1'; }

  function renderField(root) {
    let field = root.querySelector('.v4-field');
    if (!field) {
      field = document.createElement('div');
      field.className = 'v4-field';
      root.appendChild(field);
    }
    const cur = currentSlot();
    const enemyKey = state.turnOwner === 'p1' ? 'p2' : 'p1';
    const selected = state.turnOwner === 'p1' ? V4.targetIdx : V4.aiTargetIdx;

    const card = (key, idx) => {
      const c = state.teams[key] && state.teams[key][idx];
      const isEnemy = key === enemyKey;
      const dead = !c || c.hp <= 0;
      const acting = cur && cur.key === key && cur.idx === idx;
      const targeted = isEnemy && !dead && selected === idx;
      const pct = c ? hpPct(c) : 0;
      const sh = c ? (c.shield || 0) : 0;
      const shPct = c && c.maxHp ? Math.max(0, Math.min(100, Math.round(100 * sh / c.maxHp))) : 0;
      const hpClass = pct <= 30 ? 'low' : (pct <= 55 ? 'mid' : '');
      const cls = [
        'v4-card',
        isEnemy ? 'enemy' : 'ally',
        acting ? 'acting' : '',
        targeted ? 'targeted' : '',
        dead ? 'dead' : ''
      ].filter(Boolean).join(' ');
      const fx = collectEffects(c).slice(0, 4);
      return `<div class="${cls}" data-k="${key}" data-i="${idx}" title="Doble clic: ficha detallada">
        <div class="pic">${c ? `<img src="${esc(c.img)}" alt="">` : ''}</div>
        <div class="name">${c ? esc(c.name) : '—'}</div>
        <div class="v4-bars">
          <div class="hp v4-hp ${hpClass}"><i style="width:${pct}%"></i></div>
          <div class="sh ${sh > 0 ? 'on' : ''}"><i style="width:${shPct}%"></i></div>
        </div>
        <div class="hptext">${c ? `${Math.max(0, c.hp)}/${c.maxHp}${sh ? ` · 🛡${sh}` : ''}` : ''}</div>
        <div class="fx">${fx.map(effectChip).join('')}</div>
        <div class="hint">doble clic · info</div>
      </div>`;
    };

    field.innerHTML = `
      <div class="v4-label enemy">${esc(mpView() ? mpView().nick.opp : ($('enemy-label') ? $('enemy-label').innerText : 'Rival'))}</div>
      <div class="v4-row">${[0,1,2,3].map(i => card(viewKey() === 'p1' ? 'p2' : 'p1', i)).join('')}</div>
      <div class="v4-label ally">Tu equipo</div>
      <div class="v4-row">${[0,1,2,3].map(i => card(viewKey(), i)).join('')}</div>
    `;

    field.querySelectorAll('.v4-card').forEach(el => {
      const key = el.dataset.k;
      const i = Number(el.dataset.i);
      el.onclick = () => {
        if (!isV4() || state.phase !== 'battle') return;
        const meK = viewKey(), foeK = meK === 'p1' ? 'p2' : 'p1';
        if (key === foeK && state.turnOwner === meK) {
          const c = state.teams[foeK][i];
          if (!c || c.hp <= 0) return;
          if (meK === 'p1') V4.targetIdx = i; else V4.aiTargetIdx = i;
          renderV4UI();
        }
      };
      el.ondblclick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openCharSheet(key, i);
      };
    });
  }

  function ensureLayout(root) {
    let layout = root.querySelector('.v4-layout');
    if (!layout) {
      layout = document.createElement('div');
      layout.className = 'v4-layout';
      layout.innerHTML = '<div class="v4-field-host"></div><div class="v4-side" id="v4-side"><div class="v4-side-head"></div></div>';
      root.appendChild(layout);
    }
    return layout;
  }

  function parkControls() {
    // Mueve turnInfo + moves-area al panel derecho (mantiene #moves-area para prevision.js)
    const side = $('v4-side');
    if (!side) return;
    const turn = $('turnInfo');
    const moves = $('moves-area');
    const head = side.querySelector('.v4-side-head');
    if (turn && turn.parentElement !== side && turn.parentElement !== head) {
      if (head) head.appendChild(turn);
      else side.insertBefore(turn, side.firstChild);
    }
    if (moves && moves.parentElement !== side) {
      side.appendChild(moves);
    }
  }

  function restoreControls() {
    // Devuelve turnInfo y moves-area a la columna original de controles
    const controls = document.querySelector('.battle-controls > div:first-child');
    if (!controls) return;
    const turn = $('turnInfo');
    const moves = $('moves-area');
    if (turn) controls.appendChild(turn);
    if (moves) controls.appendChild(moves);
  }

  function renderV4UI() {
    if (!isV4()) return;
    const root = ensureRoot();
    if (!root) return;
    document.body.classList.add('v4-on');
    renderOrderBar(root);
    const layout = ensureLayout(root);
    const host = layout.querySelector('.v4-field-host') || layout;
    // renderField espera un contenedor donde crear/actualizar .v4-field
    renderField(host);
    parkControls();
  }

  function hideV4UI() {
    restoreControls();
    document.body.classList.remove('v4-on');
    const root = $('v4-root');
    if (root) root.innerHTML = '';
  }

  /* ───────────── Objetivo de ataques ───────────── */
  function getSelectedEnemy(playerKey) {
    const enemyKey = playerKey === 'p1' ? 'p2' : 'p1';
    let idx = playerKey === 'p1' ? V4.targetIdx : V4.aiTargetIdx;
    const team = state.teams[enemyKey] || [];
    if (!team[idx] || team[idx].hp <= 0) {
      idx = team.findIndex(c => c && c.hp > 0);
      if (playerKey === 'p1') V4.targetIdx = idx;
      else V4.aiTargetIdx = idx;
    }
    return (idx >= 0 && team[idx] && team[idx].hp > 0) ? team[idx] : null;
  }

  /* ───────────── Parches sobre game.js ───────────── */
  function install() {
    if (W.__v4Installed) return;
    W.__v4Installed = true;
    const orig = {};
    const names = [
      'toggleSelectChar', 'renderSlots', 'updateStartBtn', 'updateInfoText',
      'startBattle', 'endTurn', 'getNormalMoveTargets', 'renderMovesArea',
      'updateArena', 'checkKO', 'aiTakeTurn', 'aiChooseAction'
    ];
    names.forEach(n => { orig[n] = W[n]; });

    W.toggleSelectChar = function (player, id) {
      if (!state.mode4v4) return orig.toggleSelectChar.apply(this, arguments);
      if (state.phase !== 'select') return;
      const team = state.teams[player];
      const idx = team.findIndex(c => c && c.id === id);
      if (idx !== -1) {
        removeFromTeam(player, idx);
        return;
      }
      if (teamCount(player) >= TEAM_SIZE) return;
      if (typeof canPlayerPick === 'function' && !canPlayerPick(player, id)) return;
      const hole = team.findIndex(c => !c);
      const clone = cloneCharacter(findBaseById(id));
      if (hole !== -1 && hole < TEAM_SIZE) team[hole] = clone;
      else team.push(clone);
      renderPanel('p1'); renderPanel('p2');
      W.renderSlots('p1'); W.renderSlots('p2');
      W.updateStartBtn(); W.updateInfoText();
    };

    W.renderSlots = function (player) {
      if (!state.mode4v4) return orig.renderSlots.apply(this, arguments);
      const container = $(`${player}-slots`);
      if (!container) return;
      container.innerHTML = '';
      const team = state.teams[player];
      for (let i = 0; i < TEAM_SIZE; i++) {
        const slot = document.createElement('div');
        slot.className = 'slot';
        if (team[i]) {
          const img = document.createElement('img');
          img.src = team[i].img;
          slot.appendChild(img);
          if (team[i].hp <= 0) slot.classList.add('kod');
          if (state.phase === 'select' && !(state.mode === 'pve' && player === 'p2')) {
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
          slot.classList.add('empty');
          slot.innerHTML = '<div class="small muted">Vacío</div>';
        }
        container.appendChild(slot);
      }
    };

    W.updateStartBtn = function () {
      if (!state.mode4v4) return orig.updateStartBtn.apply(this, arguments);
      const ok = teamCount('p1') === TEAM_SIZE && (state.mode === 'pvp' ? teamCount('p2') === TEAM_SIZE : true);
      const b = $('startBtn');
      if (b) b.disabled = !ok;
    };

    W.updateInfoText = function () {
      if (!state.mode4v4) return orig.updateInfoText.apply(this, arguments);
      const p1 = $('p1-info');
      const p2 = $('p2-info');
      const only = !!(V4.onlyUnlocked || state.pvpColeccion);
      if (p1) {
        p1.innerText = only
          ? `Seleccionados: ${teamCount('p1')}/${TEAM_SIZE} · solo desbloqueados`
          : `Seleccionados: ${teamCount('p1')}/${TEAM_SIZE}`;
      }
      if (p2) {
        if (state.mode === 'pve') {
          p2.innerText = only ? 'IA elegirá 4 del roster completo' : 'IA elegirá 4 personajes';
        } else {
          p2.innerText = `Seleccionados: ${teamCount('p2')}/${TEAM_SIZE}`;
        }
      }
    };

    W.startBattle = function () {
      if (!state.mode4v4) return orig.startBattle.apply(this, arguments);

      state.mode = window.GAME_MODE || state.mode || 'pve';
      state.teams.p1 = state.teams.p1.filter(Boolean);
      state.teams.p2 = state.teams.p2.filter(Boolean);

      if (state.mode === 'pve' && state.teams.p2.length < TEAM_SIZE) {
        const pool = CHARACTERS.filter(c => !state.bansEnabled || !isBanned(c.id));
        shuffleArray(pool);
        state.teams.p2 = [];
        for (let i = 0; i < TEAM_SIZE && i < pool.length; i++) {
          state.teams.p2.push(cloneCharacter(pool[i]));
        }
        log('IA 4v4 eligió: ' + state.teams.p2.map(c => c.name).join(', '));
        try { renderPanel('p2'); W.renderSlots('p2'); } catch (e) { /* ok */ }
      }

      if (state.teams.p1.length !== TEAM_SIZE || state.teams.p2.length !== TEAM_SIZE) {
        return alert(`Ambos equipos deben tener ${TEAM_SIZE} personajes.`);
      }

      state.phase = 'battle';
      state.turnCount = 0;
      state.suddenDeath = false;
      state.roundActed = { p1: false, p2: false };
      V4.active = true;
      V4.targetIdx = 0;
      V4.aiTargetIdx = 0;

      const selectorRow = document.querySelector('.selector-row');
      if (selectorRow) selectorRow.style.display = 'none';
      const startBtnEl = $('startBtn');
      if (startBtnEl) startBtnEl.style.display = 'none';

      buildOrder();
      syncActiveFromOrder();
      const first = currentSlot();
      log(`⚔️ Modo 4v4: todos en combate. Empieza ${first ? first.name : '?'} (orden por SPD).`);

      startTurnActions();
      updateTurnInfo();
      W.updateArena(); // incluye renderV4UI + renderMovesArea
      try { W.renderMovesArea(); } catch (e) { /* ok */ }

      if (state.mode === 'pve' && state.turnOwner === 'p2') {
        setTimeout(() => aiTakeTurn(), 900);
      }
    };

    W.endTurn = function (finishedActor) {
      // Solo lógica 4v4 si el modo está realmente activo en batalla.
      if (!isV4()) {
        // Seguridad: si mode4v4 quedó a true fuera de batalla 4v4, no bloquear 3v3.
        if (state && state.mode4v4 && !V4.active) state.mode4v4 = false;
        return orig.endTurn.apply(this, arguments);
      }
      // Evita reentrada (stun/freeze en cadena) que podía colgar la batalla.
      if (V4._endingTurn) {
        // No tragar el fin de turno: liberar en el siguiente tick si se quedó pillado.
        setTimeout(() => { V4._endingTurn = false; }, 0);
        return;
      }
      V4._endingTurn = true;
      try {
        let actor = finishedActor || (state.turnOwner ? getActive(state.turnOwner) : null);
        if (actor && typeof processEndOfTurnEffects === 'function') {
          try { processEndOfTurnEffects(actor); } catch (e) { console.warn('[4v4] processEndOfTurnEffects', e); }
        }

        // Avanza el orden y salta muertos / aturdidos / congelados sin recursión profunda.
        for (let guard = 0; guard < 16; guard++) {
          advanceOrder();
          syncActiveFromOrder();
          if (state.phase === 'ended') break;

          actor = getActive(state.turnOwner);
          if (!actor || actor.hp <= 0) continue;

          // Inicio de turno del siguiente (CDs, DoTs, muerte súbita, etc.)
          try {
            // startTurnActions puede volver a llamar endTurn si hay stun:
            // con V4._endingTurn activo, esa reentrada se ignora y resolvemos aquí.
            const stunned = actor.stunned > 0;
            const frozen = typeof hasControlEffect === 'function' && hasControlEffect(actor, 'freeze');

            if (stunned || frozen) {
              log(stunned
                ? `${actor.name} está aturdido y pierde su turno.`
                : `❄️ ${actor.name} está congelado y pierde su turno.`);
              try { processEndOfTurnEffects(actor); } catch (e) { /* ok */ }
              continue; // siguiente en el orden
            }

            // Miedo: puede hacer perder el turno
            try {
              const fear = typeof getControlEffect === 'function' ? getControlEffect(actor, 'fear') : null;
              if (fear) {
                const failChance = Math.max(0, Math.min(1, Number(fear.failChance) || 0.5));
                const roll = (typeof gameRandom === 'function') ? gameRandom() : Math.random();
                if (roll < failChance) {
                  log(`😨 ${actor.name} está aterrorizado y no puede actuar este turno.`);
                  try { processEndOfTurnEffects(actor); } catch (e) { /* ok */ }
                  continue;
                }
                log(`😨 ${actor.name} supera el miedo y consigue actuar.`);
              }
            } catch (e) { /* ok */ }

            // Turno jugable: inicio de turno (CDs, DoT) sin recursión por stun.
            state.turnCount = (state.turnCount || 0) + 1;
            // Muerte súbita (misma lógica que startTurnActions)
            try {
              const SD = (typeof SUDDEN_DEATH_TURN !== 'undefined') ? SUDDEN_DEATH_TURN : 50;
              const SD_CH = (typeof SUDDEN_DEATH_TURN_CHALLENGE !== 'undefined') ? SUDDEN_DEATH_TURN_CHALLENGE : 100;
              const suddenDeathTurn = state.challengeMode ? SD_CH : SD;
              if (!(window.COOP_HOOK && window.COOP_HOOK.active) && state.turnCount >= suddenDeathTurn && !state.suddenDeath) {
                state.suddenDeath = true;
                log('⚠️ ¡MUERTE SÚBITA ACTIVADA! Todos los personajes reciben 10 de daño por turno.');
              }
              if (state.suddenDeath) {
                ['p1', 'p2'].forEach(p => {
                  (state.teams[p] || []).forEach(char => {
                    if (!char || char.hp <= 0) return;
                    if (typeof isInvulnerable === 'function' && isInvulnerable(char)) return;
                    let dmg = 10;
                    if (char.shield > 0) {
                      const abs = Math.min(char.shield, dmg);
                      char.shield -= abs;
                      dmg -= abs;
                    }
                    if (dmg > 0) char.hp = Math.max(0, char.hp - dmg);
                  });
                });
                log('💀 Muerte súbita: Todos reciben 10 de daño.');
              }
            } catch (e) { /* ok */ }
            try {
              if (typeof processDamageOverTime === 'function') processDamageOverTime(actor);
            } catch (e) { /* ok */ }
            if (actor.hp <= 0) {
              try { processEndOfTurnEffects(actor); } catch (e) { /* ok */ }
              continue;
            }
            (actor.moves || []).forEach(m => {
              if (m && m.cd > 0) m.cd = Math.max(0, m.cd - 1);
            });
            break; // este actor puede actuar
          } catch (e) {
            console.warn('[4v4] skip loop', e);
            continue;
          }
        }

        updateTurnInfo();
        W.updateArena();
        renderV4UI();
        if (state.mode === 'pve' && state.turnOwner === 'p2' && state.phase === 'battle') {
          setTimeout(() => {
            try { aiTakeTurn(); } catch (e) { console.warn('[4v4][IA]', e); }
          }, 900);
        }
      } finally {
        V4._endingTurn = false;
      }
    };

    W.getNormalMoveTargets = function (playerKey, actor, move) {
      if (!isV4()) return orig.getNormalMoveTargets.apply(this, arguments);

      const enemyKey = playerKey === 'p1' ? 'p2' : 'p1';

      if (typeof isCharmed === 'function' && isCharmed(actor) && move.type === 'attack') {
        const allies = getAliveChars(playerKey).filter(c => c !== actor);
        const target = (typeof chooseRandomAlive === 'function' ? chooseRandomAlive(allies) : allies[0]) || actor;
        log(`💕 ${actor.name} está embelesado y ${move.name} se dirige contra ${target.name}.`);
        return [target];
      }

      if (typeof hasControlEffect === 'function' && hasControlEffect(actor, 'rage')) {
        const src = typeof getRageSource === 'function' ? getRageSource(actor) : null;
        if (src && getKeyOfTarget(src) === enemyKey) {
          log(`🤬 ${actor.name} está rabioso y ${move.name} va directo contra ${src.name}.`);
          return [src];
        }
      }

      if (move.aoe) return getAliveChars(enemyKey);

      const target = getSelectedEnemy(playerKey);
      return target ? [target] : [];
    };

    W.renderMovesArea = function () {
      // Solo UI 4v4 en batalla 4v4 real (evita dejar el 3v3 sin botón de cambio / roto)
      if (!isV4()) return orig.renderMovesArea.apply(this, arguments);
      const area = $('moves-area');
      if (!area) return;
      area.innerHTML = '';
      if (state.phase !== 'battle') {
        area.innerHTML = '<div class="small">Selecciona 4 personajes por equipo.</div>';
        return;
      }
      // Asegurar activo coherente con el orden de turnos
      try { if (V4.active) syncActiveFromOrder(); } catch (e) { /* ok */ }
      const owner = state.turnOwner;
      const actor = typeof getActive === 'function' ? getActive(owner) : null;
      if (!actor) {
        area.innerHTML = '<div class="small">Sin personaje activo para actuar.</div>';
        return;
      }

      const title = document.createElement('div');
      title.innerHTML = `<strong>${owner === 'p1' ? 'Jugador 1' : (state.mode === 'pve' ? 'IA' : 'Jugador 2')} — ${esc(actor.name)}</strong>
        <div class="small" style="margin-top:4px">4v4 · sin reserva · apunta al rival tocando su carta</div>`;
      area.appendChild(title);

      actor.moves.forEach(m => {
        const btn = document.createElement('button');
        btn.className = 'move-btn';
        const nameClass = (m.type === 'support' || getMoveEffects(m).some(e => e && (e.type === 'heal' || e.type === 'shield' || (typeof e.type === 'string' && e.type.startsWith('temp')))))
          ? 'support' : 'attack';
        btn.innerHTML = `<div><span class="move-name ${nameClass}">${m.name}</span><span style="float:right" class="cooldown-badge">${m.cd > 0 ? ('CD:' + m.cd) : 'Listo'}</span></div><div class="move-desc">${m.desc}</div>`;
        const silenced = !!(actor.silenced > 0);
        const isBasic = (actor.moves && actor.moves[0] === m);
        if (m.cd > 0 || actor.hp <= 0 || actor.stunned > 0 || (state.mode === 'pve' && owner === 'p2') || (silenced && !isBasic)) {
          btn.disabled = true;
          if (silenced && !isBasic) btn.title = '🤐 Silencio total: solo puedes usar el ataque básico';
        }
        btn.onclick = () => onUseMove(owner, m.id);
        area.appendChild(btn);
      });
      // Sin botón de cambio: todos son titulares
    };

    W.updateArena = function () {
      if (!isV4()) return orig.updateArena.apply(this, arguments);
      // La UI 4v4 sustituye el arena clásico y debe repintar también las habilidades
      // (en game.js, updateArena termina llamando a renderMovesArea).
      renderV4UI();
      try { W.renderMovesArea(); } catch (e) { console.warn('[4v4] renderMovesArea', e); }
    };

    W.checkKO = function () {
      if (!isV4()) return orig.checkKO.apply(this, arguments);
      for (const p of ['p1', 'p2']) {
        const allDead = (state.teams[p] || []).every(ch => !ch || ch.hp <= 0);
        if (allDead) {
          log(`--- ${(p === 'p1' ? (state.mode === 'pve' ? 'IA' : 'Jugador 2') : 'Jugador 1')} gana la batalla 4v4! ---`);
          state.phase = 'ended';
          const area = $('moves-area');
          if (area) area.innerHTML = '<div class="small">Batalla 4v4 finalizada.</div>';
          updateTurnInfo();
          renderV4UI();
          // p2 eliminado → gana el jugador 1 (Squad Medal)
          try {
            if (p === 'p2' && window.MEDALLAS && typeof window.MEDALLAS.onSquadWin === 'function') {
              window.MEDALLAS.onSquadWin();
            }
          } catch (e) { /* ok */ }
          return true;
        }
      }
      // Sin auto-swap: solo refrescar orden si el activo murió
      const slot = currentSlot();
      if (!slot) {
        buildOrder();
        syncActiveFromOrder();
      } else {
        const ch = state.teams[slot.key][slot.idx];
        if (!ch || ch.hp <= 0) {
          advanceOrder();
        } else {
          syncActiveFromOrder();
        }
      }
      renderV4UI();
      return false;
    };

    // IA 4v4: elige libremente entre objetivos vivos (no siempre el mismo).
    // Puntúa pares (habilidad, objetivo) y elige entre los mejores con algo de azar.
    W.aiChooseAction = function (options) {
      if (!isV4()) return orig.aiChooseAction.apply(this, arguments);
      const actor = getActive('p2');
      const team = state.teams.p2 || [];
      const allies = team.map((c, i) => ({ c, i })).filter(x => x.c && x.c.hp > 0);
      const enemies = (state.teams.p1 || []).map((c, i) => ({ c, i })).filter(x => x.c && x.c.hp > 0);
      if (!actor || !enemies.length) return { type: 'none' };

      const availableMoves = (actor.moves || []).filter(m => m && m.cd === 0);
      if (!availableMoves.length) return { type: 'none' };

      const rnd = (typeof gameRandom === 'function') ? gameRandom : Math.random;
      const isSupport = (m) => {
        try {
          if (typeof aiIsSupportMove === 'function') return aiIsSupportMove(m);
          if (typeof isSupportMove === 'function') return isSupportMove(m);
        } catch (e) { /* ok */ }
        return m && m.type === 'support';
      };

      const threatOf = (c) => {
        if (!c) return 0;
        const atk = (typeof getEffectiveStat === 'function') ? getEffectiveStat(c, 'atk') : (c.atk || 0);
        const spd = (typeof getEffectiveStat === 'function') ? getEffectiveStat(c, 'spd') : (c.spd || 0);
        return atk * 1.1 + spd * 0.7 + (c.maxHp || 0) * 0.05;
      };

      const candidates = [];
      for (const move of availableMoves) {
        const support = isSupport(move);
        const pool = support ? allies : enemies;
        if (!pool.length) continue;
        for (const tgt of pool) {
          let score = 0;
          try {
            score = typeof aiScoreMove === 'function'
              ? aiScoreMove(actor, move, tgt.c, team)
              : (move.power || 0);
          } catch (e) {
            score = move.power || 0;
          }
          if (!support) {
            const hpPct = tgt.c.maxHp ? (tgt.c.hp / tgt.c.maxHp) : 1;
            // Prioriza remates, pero no en exclusiva
            score += (1 - hpPct) * 28;
            if (hpPct <= 0.35) score += 18;
            if (hpPct <= 0.2) score += 22;
            // Amenaza: a veces conviene golpear al más peligroso vivo
            score += Math.min(30, threatOf(tgt.c) * 0.08);
            // Ligera preferencia a repartir si el último objetivo fue el mismo
            if (typeof V4._lastAiTarget === 'number' && V4._lastAiTarget === tgt.i) score -= 8;
            // Azar para variedad entre objetivos parecidos
            score += rnd() * 14;
          } else {
            const hpPct = tgt.c.maxHp ? (tgt.c.hp / tgt.c.maxHp) : 1;
            score += (1 - hpPct) * 35; // curar/proteger al más herido
            if (tgt.c === actor) score += 4;
            score += rnd() * 8;
          }
          candidates.push({ move, tgt, score, support });
        }
      }

      if (!candidates.length) return { type: 'none' };
      candidates.sort((a, b) => b.score - a.score);
      // Elige entre el top 3 para no ser predecible
      const topN = Math.min(3, candidates.length);
      const pick = candidates[Math.floor(rnd() * topN)];
      if (!pick.support) {
        V4.aiTargetIdx = pick.tgt.i;
        V4._lastAiTarget = pick.tgt.i;
      } else {
        // apoyo: no cambia el objetivo ofensivo
      }
      return {
        type: 'use',
        moveId: pick.move.id,
        targetIdx: pick.support ? pick.tgt.i : V4.aiTargetIdx
      };
    };
  }

  /* ───────────── Arranque del modo ───────────── */
  function startV4(mode, opts) {
    // mode: 'pve' | 'pvp'
    // opts.coleccion = true -> solo desbloqueados (tú); IA roster completo
    // opts.bans = true -> fase de baneos (opts.bansPerPlayer, por defecto 5)
    opts = opts || {};
    const onlyUnlocked = !!opts.coleccion;
    const withBans = !!opts.bans;
    const bansN = withBans ? (opts.bansPerPlayer > 0 ? opts.bansPerPlayer : 5) : 4;
    mode = mode === 'pvp' ? 'pvp' : 'pve';
    V4.active = false;
    V4.order = [];
    V4.orderPos = 0;
    V4.targetIdx = 0;
    V4.aiTargetIdx = 0;
    V4.onlyUnlocked = onlyUnlocked;
    V4.withBans = withBans;
    hideV4UI();

    if (typeof W.startMode !== 'function') {
      alert('El motor de juego aún no está listo.');
      return;
    }
    const startOpts = { bansPerPlayer: bansN };
    if (onlyUnlocked) startOpts.coleccion = 'v4_coleccion';
    W.startMode(mode, withBans, startOpts);
    state.mode4v4 = true;
    V4.active = true;
    state.competitive = false;
    state.bansPerPlayer = bansN;
    if (onlyUnlocked) {
      state.pvpColeccion = true;
      state.coleccionRegla = 'v4_coleccion';
    } else {
      state.pvpColeccion = false;
    }

    const p2Title = $('p2-title');
    if (p2Title) {
      p2Title.innerText = mode === 'pve'
        ? (onlyUnlocked ? 'IA 4v4 (roster completo)' : 'IA 4v4 (se elegirá automáticamente)')
        : 'Jugador 2 — Selección 4v4';
    }
    const enemy = $('enemy-label');
    if (enemy) enemy.innerText = mode === 'pve' ? 'IA 4v4' : 'Jugador 2';
    const header = document.querySelector('.game-header .small');
    if (header) {
      const bits = ['Modo 4v4', 'orden por SPD', 'sin reserva'];
      if (onlyUnlocked) bits.push('solo tu colección');
      if (withBans) bits.push(bansN + ' baneos/jugador');
      header.textContent = bits.join(' · ');
    }

    // Si hay baneos, startMode ya abrió la fase de bans; no fuerces la selección aún
    if (!withBans) {
      W.renderSlots('p1'); W.renderSlots('p2');
      W.updateStartBtn(); W.updateInfoText();
      try { if (typeof renderPanel === 'function') { renderPanel('p1'); renderPanel('p2'); } } catch (e) { /* ok */ }
    }
    if (typeof log === 'function') {
      if (withBans) {
        log(`⚔️ 4v4 con baneos (${bansN} por jugador)` + (onlyUnlocked ? ' · solo desbloqueados.' : '.'));
      } else {
        log(onlyUnlocked
          ? '⚔️ 4v4 · colección: elige 4 personajes desbloqueados.'
          : '⚔️ Modo 4v4 listo. Elige 4 personajes.');
      }
    }
  }

  function openV4BanPicker() {
    injectCSS();
    const prev = $('v4-pick-bg');
    if (prev) prev.remove();
    const bg = document.createElement('div');
    bg.className = 'v4-pick-bg';
    bg.id = 'v4-pick-bg';
    bg.innerHTML = `
      <div class="v4-pick" role="dialog" aria-label="Elegir roster 4v4">
        <h3>⚔️ 4v4 con baneos</h3>
        <p>Elige el roster y luego habrá <b>5 baneos por jugador</b> antes de formar el equipo de 4.</p>
        <div class="opts">
          <button type="button" class="opt" data-col="0">
            Todos los personajes
            <small>Roster completo para ti · 5 bans cada uno · IA con todo el roster</small>
          </button>
          <button type="button" class="opt" data-col="1">
            Solo desbloqueados
            <small>Tú solo usas tu colección · 5 bans cada uno · IA con roster completo</small>
          </button>
        </div>
        <button type="button" class="cancel">Cancelar</button>
      </div>`;
    bg.addEventListener('click', e => { if (e.target === bg) bg.remove(); });
    bg.querySelector('.cancel').onclick = () => bg.remove();
    bg.querySelectorAll('button.opt').forEach(btn => {
      btn.onclick = () => {
        const col = btn.getAttribute('data-col') === '1';
        bg.remove();
        startV4('pve', { coleccion: col, bans: true, bansPerPlayer: 5 });
      };
    });
    document.body.appendChild(bg);
  }

  /* ───────────── Menú (Más modos) ───────────── */
  function addMenuButton() {
    const layout = document.querySelector('#main-menu .menu-layout');
    if (!layout) return false;
    let ok = true;

    if (!$('menu-4v4')) {
      const btn = document.createElement('button');
      btn.id = 'menu-4v4';
      btn.className = 'story-poster-panel';
      btn.innerHTML = `
        <div class="story-poster-frame"><div class="v4-poster-icon">4️⃣</div></div>
        <span class="story-poster-title">⚔️ Modo 4v4</span>
        <span class="story-poster-subtitle">Todos los personajes · orden por SPD</span>
        <span class="story-poster-cta">▶ Jugar vs IA</span>`;
      btn.addEventListener('click', () => startV4('pve', { coleccion: false }));
      layout.appendChild(btn);
    }

    if (!$('menu-4v4-col')) {
      const btn2 = document.createElement('button');
      btn2.id = 'menu-4v4-col';
      btn2.className = 'story-poster-panel';
      btn2.innerHTML = `
        <div class="story-poster-frame"><div class="v4-poster-icon">🔓</div></div>
        <span class="story-poster-title">⚔️ 4v4 · Tu colección</span>
        <span class="story-poster-subtitle">Solo desbloqueados · IA con todo el roster</span>
        <span class="story-poster-cta">▶ Jugar vs IA</span>`;
      btn2.addEventListener('click', () => startV4('pve', { coleccion: true }));
      layout.appendChild(btn2);
    }

    if (!$('menu-4v4-ban')) {
      const btn3 = document.createElement('button');
      btn3.id = 'menu-4v4-ban';
      btn3.className = 'story-poster-panel';
      btn3.innerHTML = `
        <div class="story-poster-frame"><div class="v4-poster-icon">🚫</div></div>
        <span class="story-poster-title">⚔️ 4v4 · Con baneos</span>
        <span class="story-poster-subtitle">Elige roster · 5 bans por jugador</span>
        <span class="story-poster-cta">▶ Configurar y jugar</span>`;
      btn3.addEventListener('click', () => openV4BanPicker());
      layout.appendChild(btn3);
    }

    return !!( $('menu-4v4') && $('menu-4v4-col') && $('menu-4v4-ban') );
  }

  function onHome() {
    state.mode4v4 = false;
    V4.active = false;
    hideV4UI();
  }

  function init() {
    injectCSS();
    install();
    if (!addMenuButton()) {
      let tries = 0;
      const t = setInterval(() => { if (addMenuButton() || ++tries > 25) clearInterval(t); }, 300);
    }
    const home = $('home-back');
    if (home && !home.dataset.v4Bound) {
      home.dataset.v4bound = '1';
      home.addEventListener('click', onHome);
    }
    const restart = $('restartBtn');
    if (restart && !restart.dataset.v4bound) {
      restart.dataset.v4bound = '1';
      restart.addEventListener('click', () => {
        if (state.mode4v4) {
          // Reiniciar manteniendo 4v4
          setTimeout(() => {
            if (state.mode4v4) {
              V4.active = true;
              W.renderSlots('p1'); W.renderSlots('p2');
              W.updateInfoText(); W.updateStartBtn();
            }
          }, 0);
        } else {
          onHome();
        }
      });
    }
  }

  W.Modo4v4 = { start: startV4, openBanPicker: openV4BanPicker, isActive: isV4, V4, TEAM_SIZE, onlyUnlocked: () => !!V4.onlyUnlocked };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
