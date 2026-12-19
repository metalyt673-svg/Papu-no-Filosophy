/* collector.js — NIVEL DE COLECCIONISTA (sin temporadas)
   ---------------------------------------------------------------------------
   Cada skin que consigues da puntos según su rareza. Con los puntos subes de nivel
   de coleccionista y se muestran cuántas skins tienes del total de cada rareza.

     Junior → Amateur → Expert → Exalted → Mega → World → Renowned

   - No hay temporadas: el nivel es permanente. Además se guarda tu mejor nivel, así que
     nunca baja aunque algún día se retire o cambie una skin del catálogo.
   - Se ve en 🪪 Mi perfil y en la cabecera de 🛒 la Tienda de skins.
   - Al subir de nivel (por cofre, compra, código...) sale un aviso en pantalla.

   INSTALACIÓN
     1) Imágenes en  items/collector/  (junto a juego.html), con los nombres de LEVELS.file.
        (48750-seasoncollector.png no se usa: no hay temporadas.)
     2) En juego.html, DESPUÉS de skins.js:
            <script src="collector.js" defer></script>
     3) skins.js debe exponer SKINS.collectionStats() (ya incluido en la versión nueva).
        Si no existe, se calcula igualmente con el catálogo y lo guardado en localStorage.

   AJUSTES: POINTS (puntos por skin de cada rareza) y LEVELS[].min (puntos para cada nivel).
   Máximo posible con las 809 skins actuales: 4561 pts (sin las de evento: 2791).
   ------------------------------------------------------------------------- */
(function () {
  'use strict';

  const KEY = 'batalla-collector';
  const FOLDER = 'items/collector/';

  /* Puntos por skin según su rareza */
  const POINTS = { common: 1, rare: 2, epic: 4, legend: 8, event: 10 };
  const RARITY_ORDER = ['common', 'rare', 'epic', 'legend', 'event'];
  const RARITY_FALLBACK = {
    common: { label: 'Común', color: '#94a3b8', icon: '⚪' },
    rare:   { label: 'Rara', color: '#38bdf8', icon: '🔷' },
    epic:   { label: 'Épica', color: '#c084fc', icon: '🟣' },
    legend: { label: 'Legendaria', color: '#fbbf24', icon: '🌟' },
    event:  { label: 'Evento', color: '#fb7185', icon: '🎉' }
  };

  /* min = puntos necesarios para alcanzar el nivel */
  const LEVELS = [
    { id: 'junior',   name: 'Junior',   file: '985550-juniorcollector.png',   min: 0,    rgb: '45,212,191',  emoji: '🌱' },
    { id: 'amateur',  name: 'Amateur',  file: '616764-amateurcollector.png',  min: 40,   rgb: '148,163,184', emoji: '🥈' },
    { id: 'expert',   name: 'Expert',   file: '135967-expertcollector.png',   min: 150,  rgb: '96,165,250',  emoji: '💠' },
    { id: 'exalted',  name: 'Exalted',  file: '728111-exaltedcollector.png',  min: 400,  rgb: '217,70,239',  emoji: '💎' },
    { id: 'mega',     name: 'Mega',     file: '326528-megacollector.png',     min: 900,  rgb: '251,146,60',  emoji: '🔥' },
    { id: 'world',    name: 'World',    file: '469889-worldcollector.png',    min: 1700, rgb: '239,68,68',   emoji: '🌍' },
    { id: 'renowned', name: 'Renowned', file: '1759-renownedcollector.png',   min: 3000, rgb: '167,139,250', emoji: '👑' }
  ];

  const byId = id => document.getElementById(id);
  const fmt = n => Number(n || 0).toLocaleString('es-ES');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* =========================================================
     DATOS DE LA COLECCIÓN
     ========================================================= */
  function fallbackStats() {
    // Sin SKINS.collectionStats(): catálogo completo + skins guardadas
    const by = {};
    RARITY_ORDER.forEach(k => by[k] = Object.assign({ rarity: k, have: 0, total: 0 }, RARITY_FALLBACK[k]));
    let owned = {};
    try { (JSON.parse(localStorage.getItem('batalla-skins') || '{}').owned || []).forEach(id => owned[id] = 1); } catch (e) { /* vacío */ }
    const cat = (window.SKINS && Array.isArray(window.SKINS.catalog)) ? window.SKINS.catalog : [];
    cat.forEach(s => { const r = by[s.rarity]; if (!r) return; r.total++; if (owned[s.id]) r.have++; });
    return by;
  }

  function stats() {
    let by = null;
    try { if (window.SKINS && typeof window.SKINS.collectionStats === 'function') by = window.SKINS.collectionStats(); } catch (e) { by = null; }
    if (!by) by = fallbackStats();
    const rows = RARITY_ORDER.filter(k => by[k]).map(k => {
      const r = by[k], f = RARITY_FALLBACK[k];
      return { rarity: k, label: r.label || f.label, color: r.color || f.color, icon: r.icon || f.icon,
        have: Number(r.have) || 0, total: Number(r.total) || 0, pts: POINTS[k] || 1 };
    });
    const points = rows.reduce((a, r) => a + r.have * r.pts, 0);
    const maxPoints = rows.reduce((a, r) => a + r.total * r.pts, 0);
    const have = rows.reduce((a, r) => a + r.have, 0);
    const total = rows.reduce((a, r) => a + r.total, 0);
    return { rows, points, maxPoints, have, total };
  }

  function levelOf(points) {
    let idx = 0;
    LEVELS.forEach((l, i) => { if (points >= l.min) idx = i; });
    return idx;
  }

  function readSave() {
    try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && typeof d === 'object' ? d : null; } catch (e) { return null; }
  }
  function writeSave(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* modo privado */ } }

  /* Estado completo: el nivel mostrado es el mejor que hayas tenido (nunca baja) */
  function info() {
    const st = stats();
    const cur = levelOf(st.points);
    const save = readSave();
    const best = Math.max(cur, save ? Number(save.best) || 0 : 0);
    const idx = Math.min(best, LEVELS.length - 1);
    const L = LEVELS[idx], next = LEVELS[idx + 1] || null;
    let pct = 100, cur2 = 0, need = 0;
    if (next) {
      need = next.min - L.min;
      cur2 = Math.max(0, Math.min(need, st.points - L.min));
      pct = Math.round(cur2 / need * 100);
    }
    return { st, idx, level: L, next, pct, cur: cur2, need, toNext: next ? Math.max(0, next.min - st.points) : 0, label: L.name + ' Collector' };
  }

  /* Guarda el mejor nivel y devuelve el nivel nuevo si se ha subido (null si no) */
  function syncLevel(silent) {
    const st = stats();
    const cur = levelOf(st.points);
    const save = readSave();
    if (!save) { writeSave({ best: cur }); return null; }              // primera vez: sin aviso
    const best = Number(save.best) || 0;
    if (cur > best) { writeSave({ best: cur }); return silent ? null : cur; }
    return null;
  }

  /* =========================================================
     ESTILOS
     ========================================================= */
  function injectStyles() {
    if (byId('cl-styles')) return;
    const st = document.createElement('style');
    st.id = 'cl-styles';
    st.textContent = `
    .cl-ico{display:block;object-fit:contain;flex:0 0 auto;filter:drop-shadow(0 4px 10px rgba(0,0,0,.55))}
    .cl-emoji{display:flex;align-items:center;justify-content:center}
    .cl-card{position:relative;padding:20px;border-radius:22px;overflow:hidden;border:1px solid rgba(var(--cl),.45);color:#e5edf9;
      background:linear-gradient(135deg,rgba(var(--cl),.13),rgba(255,255,255,.015) 60%),#0a1226;box-shadow:0 18px 44px rgba(0,0,0,.4),0 0 40px rgba(var(--cl),.12)}
    .cl-top{display:flex;align-items:center;gap:20px;flex-wrap:wrap}
    .cl-info{flex:1 1 240px;min-width:0}
    .cl-kicker{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#94a3b8}
    .cl-name{margin:2px 0 4px;font-size:clamp(22px,3vw,30px);font-weight:800;letter-spacing:-.02em;color:rgb(var(--cl));text-shadow:0 0 24px rgba(var(--cl),.45)}
    .cl-pts{font-size:13px;color:#b9c6da}
    .cl-bar{position:relative;height:11px;margin:12px 0 6px;border-radius:99px;overflow:hidden;background:rgba(255,255,255,.09);box-shadow:inset 0 1px 3px rgba(0,0,0,.5)}
    .cl-bar i{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,rgba(var(--cl),.65),rgb(var(--cl)));box-shadow:0 0 12px rgba(var(--cl),.6)}
    .cl-sub{font-size:12px;color:#9fb0c9;line-height:1.5}
    .cl-rar{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:16px}
    .cl-r{padding:11px 12px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-top:3px solid var(--rc)}
    .cl-r-h{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;font-weight:800;color:var(--rc)}
    .cl-r-h small{font-weight:700;color:#8fa0bb;font-size:10.5px}
    .cl-r b{display:block;margin:4px 0 2px;font-size:20px;line-height:1.1;color:#f1f5f9}
    .cl-r b span{font-size:13px;font-weight:700;color:#8fa0bb}
    .cl-r .cl-bar{height:6px;margin:7px 0 0}
    .cl-r .cl-bar i{background:var(--rc);box-shadow:none}
    .cl-total{margin-top:12px;padding:10px 14px;border-radius:12px;text-align:center;font-size:13px;color:#cbd5e1;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}
    .cl-total b{color:rgb(var(--cl))}
    .cl-ladder{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;margin-top:16px}
    .cl-step{display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px;border-radius:12px;text-align:center;
      background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);font-size:10.5px;font-weight:700;color:#8fa0bb}
    .cl-step small{font-weight:600;font-size:10px;opacity:.85}
    .cl-step.lock .cl-ico{filter:grayscale(1) brightness(.55)}
    .cl-step.got{color:#e2e8f0;border-color:rgba(var(--c),.45);background:rgba(var(--c),.08)}
    .cl-step.now{box-shadow:0 0 0 2px rgb(var(--c)),0 0 18px rgba(var(--c),.45)}
    .cl-mini{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:10px 0 14px;padding:12px 16px;border-radius:16px;border:1px solid rgba(var(--cl),.45);color:#e5edf9;
      background:linear-gradient(135deg,rgba(var(--cl),.14),rgba(255,255,255,.02)),#0a1226}
    .cl-mini-t{flex:1 1 220px;min-width:0;line-height:1.25}
    .cl-mini-t b{display:block;font-size:16px;color:rgb(var(--cl))}
    .cl-mini-t small{color:#9fb0c9;font-size:11.5px}
    .cl-mini .cl-bar{height:7px;margin:7px 0 0}
    .cl-chips{display:flex;flex-wrap:wrap;gap:6px;flex:2 1 260px;justify-content:flex-end}
    .cl-chip{padding:4px 10px;border-radius:99px;font-size:11.5px;font-weight:700;white-space:nowrap;color:var(--rc);
      background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-color:color-mix(in srgb,var(--rc) 45%,transparent)}
    .cl-chip em{font-style:normal;color:#e2e8f0}
    .cl-toast{position:fixed;left:50%;bottom:28px;transform:translate(-50%,30px);z-index:100000;display:flex;align-items:center;gap:14px;
      padding:12px 20px 12px 14px;border-radius:18px;border:1px solid rgba(var(--cl),.6);color:#e5edf9;opacity:0;pointer-events:none;
      background:linear-gradient(135deg,rgba(var(--cl),.22),rgba(255,255,255,.02)),#0a1226;box-shadow:0 18px 50px rgba(0,0,0,.6),0 0 40px rgba(var(--cl),.35);
      transition:opacity .35s,transform .35s}
    .cl-toast.show{opacity:1;transform:translate(-50%,0)}
    .cl-toast b{display:block;font-size:15px;color:rgb(var(--cl))}
    .cl-toast small{color:#9fb0c9;font-size:12px}
    @media (prefers-reduced-motion:reduce){.cl-toast{transition:none}}
    `;
    document.head.appendChild(st);
  }

  /* =========================================================
     MARCADO
     ========================================================= */
  function iconHTML(idx, size) {
    const l = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, idx))];
    const sz = Number(size) || 48;
    return `<img class="cl-ico" src="${FOLDER + esc(l.file)}" alt="${esc(l.name)}" width="${sz}" height="${sz}" style="width:${sz}px;height:${sz}px"` +
      ` data-fb="${esc(l.emoji)}" data-sz="${sz}" onerror="var s=document.createElement('span');s.className='cl-emoji';s.style.cssText='width:'+this.dataset.sz+'px;height:'+this.dataset.sz+'px;font-size:'+Math.round(this.dataset.sz*.6)+'px';s.textContent=this.dataset.fb;this.replaceWith(s)">`;
  }

  const barHTML = I => I.next ? `<div class="cl-bar"><i style="width:${I.pct}%"></i></div>` : '';
  const progressText = I => I.next
    ? `${fmt(I.st.points)} pts · faltan ${fmt(I.toNext)} para ${I.next.name} Collector`
    : `${fmt(I.st.points)} pts · nivel máximo`;

  function panelHTML() {
    const I = info(), st = I.st;
    const rar = st.rows.map(r => {
      const pct = r.total ? Math.round(r.have / r.total * 100) : 0;
      return `<div class="cl-r" style="--rc:${esc(r.color)}">
        <div class="cl-r-h"><span>${esc(r.icon)} ${esc(r.label)}</span><small>${r.pts} pt${r.pts > 1 ? 's' : ''} c/u</small></div>
        <b>${fmt(r.have)} <span>/ ${fmt(r.total)}</span></b>
        <div class="cl-bar"><i style="width:${pct}%"></i></div></div>`;
    }).join('');
    const steps = LEVELS.map((l, i) => `<div class="cl-step ${i <= I.idx ? 'got' : 'lock'}${i === I.idx ? ' now' : ''}" style="--c:${l.rgb}" title="${esc(l.name)} Collector · ${fmt(l.min)} pts">
      ${iconHTML(i, 46)}<span>${esc(l.name)}</span><small>${fmt(l.min)} pts</small></div>`).join('');
    return `
    <section class="cl-card" id="cl-profile" style="--cl:${I.level.rgb}">
      <div class="cl-top">
        ${iconHTML(I.idx, 112)}
        <div class="cl-info">
          <div class="cl-kicker">🎨 Colección de skins</div>
          <div class="cl-name">${esc(I.label)}</div>
          <div class="cl-pts"><b>${fmt(st.points)}</b> puntos de coleccionista</div>
          ${barHTML(I)}
          <div class="cl-sub">${esc(progressText(I))}</div>
        </div>
      </div>
      <div class="cl-rar">${rar}</div>
      <div class="cl-total"><b>${fmt(st.have)}</b> de <b>${fmt(st.total)}</b> skins conseguidas · ${fmt(st.points)} / ${fmt(st.maxPoints)} pts posibles</div>
      <div class="cl-ladder">${steps}</div>
      <div class="cl-sub" style="margin-top:12px">Cada skin suma puntos según su rareza (${st.rows.map(r => esc(r.label) + ' ' + r.pts).join(' · ')}). Tu nivel es permanente: nunca baja.</div>
    </section>`;
  }

  function miniHTML() {
    const I = info(), st = I.st;
    const chips = st.rows.map(r => `<span class="cl-chip" style="--rc:${esc(r.color)}" title="${esc(r.label)}: ${r.pts} pt${r.pts > 1 ? 's' : ''} por skin">${esc(r.icon)} ${esc(r.label)} <em>${fmt(r.have)}/${fmt(r.total)}</em></span>`).join('');
    return `<div class="cl-mini" id="cl-shop" style="--cl:${I.level.rgb}">${iconHTML(I.idx, 56)}
      <div class="cl-mini-t"><b>${esc(I.label)}</b><small>${esc(progressText(I))} · ${fmt(st.have)}/${fmt(st.total)} skins</small>${barHTML(I)}</div>
      <div class="cl-chips">${chips}</div></div>`;
  }

  /* =========================================================
     AVISO AL SUBIR DE NIVEL
     ========================================================= */
  let toastTimer = 0;
  function toast(idx) {
    const l = LEVELS[idx];
    if (!l) return;
    let t = byId('cl-toast');
    if (!t) { t = document.createElement('div'); t.id = 'cl-toast'; t.className = 'cl-toast'; document.body.appendChild(t); }
    t.style.setProperty('--cl', l.rgb);
    t.innerHTML = `${iconHTML(idx, 54)}<div><b>¡Nuevo nivel de coleccionista!</b><small>${esc(l.name)} Collector · ${fmt(l.min)} pts</small></div>`;
    void t.offsetWidth;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 5200);
  }

  let lastSig = '';
  function check() {
    try {
      const up = syncLevel(false);
      if (up != null) toast(up);
      const st = stats(), sig = st.points + '|' + st.have + '|' + st.total;
      if (sig !== lastSig) { lastSig = sig; refreshAll(); }       // solo se repinta si ha cambiado la colección
    } catch (e) { console.warn('[collector.js]', e); }
  }

  /* =========================================================
     ENGANCHES EN LA INTERFAZ
     ========================================================= */
  function refreshProfile() {
    const wrap = byId('pf-wrap');
    if (!wrap) return;
    const hero = wrap.querySelector('.pf-hero');
    const old = byId('cl-profile');
    if (!hero) { if (old) old.remove(); return; }
    if (old) { old.outerHTML = panelHTML(); return; }
    const rk = byId('rk-profile');                  // si existe el panel de rango online, el de colección va debajo
    (rk || hero).insertAdjacentHTML('afterend', panelHTML());
  }

  function refreshShop() {
    const wrap = byId('sk-wrap');
    if (!wrap) return;
    const top = wrap.querySelector('.sk-top');
    const old = byId('cl-shop');
    if (!top) { if (old) old.remove(); return; }
    if (old) { old.outerHTML = miniHTML(); return; }
    top.insertAdjacentHTML('afterend', miniHTML());
  }

  function refreshAll() { try { refreshProfile(); refreshShop(); } catch (e) { console.warn('[collector.js]', e); } }

  function init() {
    injectStyles();
    syncLevel(true);
    try { const s0 = stats(); lastSig = s0.points + '|' + s0.have + '|' + s0.total; } catch (e) { /* nada */ }

    const watch = (id, fn, flag) => {
      const el = byId(id);
      if (!el || el[flag]) return !!el;
      el[flag] = true;
      new MutationObserver(fn).observe(el, { childList: true });
      fn();
      return true;
    };
    const watchProfile = () => watch('pf-wrap', () => {
      const w = byId('pf-wrap');
      if (w && w.querySelector('.pf-hero') && !byId('cl-profile')) refreshProfile();
    }, '__cl');
    const watchShop = () => watch('sk-wrap', () => {
      const w = byId('sk-wrap');
      if (w && w.querySelector('.sk-top') && !byId('cl-shop')) refreshShop();
    }, '__cl');

    let tries = 0;
    const t = setInterval(() => {
      const a = watchProfile(), b = watchShop();
      if ((a && b) || ++tries > 30) clearInterval(t);
    }, 300);
    watchProfile(); watchShop();

    // Aviso de subida de nivel (cofres, compras, códigos...): se comprueba cada pocos segundos
    setInterval(check, 3000);
  }

  window.COLLECTOR = { LEVELS, POINTS, info, stats, levelOf, panelHTML, iconHTML, check };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
