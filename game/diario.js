/* diario.js — DIARIO DE PROGRESO
   ---------------------------------------------------------------------------
   - Aparece como una tarjeta dentro de «🎮 Más modos».
   - Resume tu partida: perfil, partidas jugadas, skins, marcos, cajas, amigos…
   - «Guardar copia»: descarga todo tu progreso en un archivo .json.
   - «Cargar copia»: restaura ese archivo (sirve para pasar tu progreso del
     navegador a la app .exe, o entre ordenadores).
   - En la app .exe además se guarda una copia automática en disco
     (carpeta de datos de la app) y se restaura sola si el progreso se borra.

   INSTALACIÓN (un solo archivo): en juego.html, al final de los scripts:
       <script src="diario.js" defer></script>

   Funciona leyendo directamente lo que ya guardan los demás módulos en
   localStorage, así que no hay que tocar ningún otro archivo.
   ------------------------------------------------------------------------- */
(function () {
  'use strict';

  /* Claves que forman tu progreso (mismo criterio que preload.js) */
  const GAME_KEY = /^(batalla-|rejilla-|sfx_|tierlist-)/;
  const UNDO_KEY = 'diario-previo';
  const FORMAT = 'papu-diario';
  const AUTOSAVE_MS = 4000;

  const API = window.diarioAPI || null; // solo existe dentro de la app .exe

  /* =========================================================
     UTILIDADES
     ========================================================= */
  const byId = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const fmt = n => Number(n || 0).toLocaleString('es-ES');
  const num = v => Number(v) || 0;

  function gameKeys() {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && GAME_KEY.test(k)) out.push(k);
      }
    } catch (e) { /* sin acceso */ }
    return out.sort();
  }

  function readJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }

  /* =========================================================
     COPIA DEL PROGRESO
     ========================================================= */
  function collect() {
    const data = {};
    gameKeys().forEach(k => { try { data[k] = localStorage.getItem(k); } catch (e) { /* ignorar */ } });
    return data;
  }

  function buildBackup() {
    return { app: FORMAT, version: 1, exportedAt: new Date().toISOString(), data: collect() };
  }

  /* Acepta nuestro formato y también un volcado simple de localStorage
     (por ejemplo el que se saca con la consola del navegador). */
  function parseBackup(text) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return { error: 'El archivo no es un JSON válido.' }; }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { error: 'El archivo no tiene el formato esperado.' };
    const src = (obj.app === FORMAT && obj.data && typeof obj.data === 'object') ? obj.data : obj;
    const data = {};
    Object.keys(src).forEach(k => {
      if (!GAME_KEY.test(k)) return;
      const v = src[k];
      if (typeof v === 'string') data[k] = v;
      else if (v != null) data[k] = JSON.stringify(v);
    });
    if (!Object.keys(data).length) return { error: 'No se encontró progreso del juego en ese archivo.' };
    return { data, exportedAt: obj.exportedAt || '' };
  }

  function applyBackup(data) {
    // guarda lo que había por si te arrepientes (Deshacer)
    try { localStorage.setItem(UNDO_KEY, JSON.stringify({ at: Date.now(), data: collect() })); } catch (e) { /* ignorar */ }
    gameKeys().forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* ignorar */ } });
    Object.keys(data).forEach(k => { try { localStorage.setItem(k, data[k]); } catch (e) { /* ignorar */ } });
  }

  function undoImport() {
    const u = readJSON(UNDO_KEY, null);
    if (!u || !u.data) return false;
    gameKeys().forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* ignorar */ } });
    Object.keys(u.data).forEach(k => { try { localStorage.setItem(k, u.data[k]); } catch (e) { /* ignorar */ } });
    try { localStorage.removeItem(UNDO_KEY); } catch (e) { /* ignorar */ }
    return true;
  }

  function download(name, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /* =========================================================
     RESUMEN (lee lo que guardan los otros módulos)
     ========================================================= */
  function summary() {
    const perfil = readJSON('batalla-perfil', {}) || {};
    const free = perfil.free && typeof perfil.free === 'object' ? perfil.free : {};
    let played = 0, wins = 0, losses = 0, bestStreak = 0;
    Object.keys(free).forEach(k => {
      const s = free[k] || {};
      played += num(s.played); wins += num(s.w); losses += num(s.l);
      bestStreak = Math.max(bestStreak, num(s.best));
    });
    const mp = perfil.mp && typeof perfil.mp === 'object' ? perfil.mp : {};
    const skins = readJSON('batalla-skins', {}) || {};
    const marcos = readJSON('batalla-marcos', {}) || {};
    const inv = readJSON('batalla-inventario', {}) || {};
    const amigos = readJSON('batalla-amigos', {}) || {};
    const equipos = readJSON('batalla-equipos', []);

    return {
      nombre: typeof perfil.name === 'string' ? perfil.name : '',
      partidas: played, victorias: wins, derrotas: losses, racha: bestStreak,
      onlinePartidas: num(mp.played), onlineVictorias: num(mp.w), onlineRacha: num(mp.best),
      historia: num(perfil.storyBest),
      monedas: num(skins.coins), skins: Array.isArray(skins.owned) ? skins.owned.length : 0,
      marcos: marcos.owned && typeof marcos.owned === 'object' ? Object.keys(marcos.owned).length : 0,
      marcoActual: marcos.equipped || '',
      cajasAbiertas: num(inv.opened), cajasSinAbrir: num(inv.boxes), glorias: num(inv.total),
      amigos: Array.isArray(amigos.friends) ? amigos.friends.length : 0,
      equipos: Array.isArray(equipos) ? equipos.filter(Boolean).length : 0
    };
  }

  /* =========================================================
     CSS
     ========================================================= */
  function addCSS() {
    if (byId('dia-style')) return;
    const st = document.createElement('style');
    st.id = 'dia-style';
    st.textContent = `
    .dia-overlay{position:fixed; inset:0; z-index:9998; display:none; align-items:center; justify-content:center;
      padding:18px; background:rgba(2,6,16,.78); backdrop-filter:blur(6px)}
    .dia-overlay.open{display:flex}
    .dia-card{width:min(680px,100%); max-height:calc(100vh - 36px); overflow:auto; border-radius:20px; padding:22px 24px 20px;
      background:linear-gradient(180deg,var(--panel-2,#101c33),var(--panel,#0b1427)); color:var(--text,#eef4ff);
      border:1px solid var(--line-strong,rgba(167,139,250,.32)); box-shadow:0 24px 70px rgba(0,0,0,.55)}
    .dia-card h3{margin:0 0 2px; font-size:24px}
    .dia-sub{margin:0 0 16px; color:var(--muted,#94a3b8); font-size:13px}
    .dia-sec{padding:12px 0; border-top:1px solid var(--line,rgba(148,163,184,.16))}
    .dia-sec h4{margin:0 0 8px; font-size:14px; color:var(--accent-2,#a78bfa)}
    .dia-grid{display:grid; grid-template-columns:repeat(auto-fill,minmax(180px,1fr)); gap:8px 18px; margin:0}
    .dia-grid div{display:flex; justify-content:space-between; gap:10px; font-size:13px}
    .dia-grid dt{color:var(--muted,#94a3b8)}
    .dia-grid dd{margin:0; font-weight:700; text-align:right}
    .dia-actions{display:flex; flex-wrap:wrap; gap:8px; margin-top:4px}
    .dia-actions .class-btn{margin:0}
    .dia-note{margin:8px 0 0; font-size:12px; line-height:1.55; color:var(--muted,#94a3b8)}
    .dia-note code{padding:1px 5px; border-radius:5px; background:rgba(148,163,184,.14); font-size:11.5px}
    .dia-status{min-height:18px; margin:10px 0 0; font-size:13px; font-weight:600}
    .dia-status.ok{color:#4ade80}.dia-status.err{color:#f87171}
    .dia-close{display:flex; justify-content:flex-end; margin-top:12px}
    .dia-poster-icon{display:flex; align-items:center; justify-content:center; width:100%; min-height:130px; font-size:64px}
    @media (max-width:520px){.dia-card{padding:16px}}`;
    document.head.appendChild(st);
  }

  /* =========================================================
     PANTALLA
     ========================================================= */
  function buildUI() {
    if (byId('dia-overlay')) return;
    const ov = document.createElement('div');
    ov.id = 'dia-overlay';
    ov.className = 'dia-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'dia-title');
    ov.innerHTML = `
      <div class="dia-card">
        <h3 id="dia-title">📔 Diario</h3>
        <p class="dia-sub">El resumen de tu partida y la forma de llevártela a otro lugar.</p>
        <div id="dia-body"></div>

        <div class="dia-sec">
          <h4>💾 Copia de seguridad</h4>
          <div class="dia-actions">
            <button id="dia-export" class="class-btn">⬇️ Guardar copia</button>
            <button id="dia-import" class="class-btn">⬆️ Cargar copia</button>
            <button id="dia-undo" class="class-btn" style="display:none">↩️ Deshacer última carga</button>
            <button id="dia-folder" class="class-btn" style="display:none">📁 Abrir carpeta del guardado</button>
          </div>
          <input id="dia-file" type="file" accept=".json,application/json" style="display:none">
          <p id="dia-note" class="dia-note"></p>
          <p id="dia-status" class="dia-status" role="status" aria-live="polite"></p>
        </div>

        <div class="dia-close"><button id="dia-close" class="class-btn">Cerrar</button></div>
      </div>`;
    document.body.appendChild(ov);

    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    byId('dia-close').addEventListener('click', close);
    byId('dia-export').addEventListener('click', doExport);
    byId('dia-import').addEventListener('click', () => { byId('dia-file').value = ''; byId('dia-file').click(); });
    byId('dia-file').addEventListener('change', doImport);
    byId('dia-undo').addEventListener('click', doUndo);
    byId('dia-folder').addEventListener('click', () => { if (API) API.openFolder(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov.classList.contains('open')) close(); });
  }

  function status(msg, kind) {
    const el = byId('dia-status');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'dia-status' + (kind ? ' ' + kind : '');
  }

  function renderBody() {
    const s = summary();
    const row = (k, v) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`;
    byId('dia-body').innerHTML = `
      <div class="dia-sec">
        <h4>🧑 Jugador</h4>
        <dl class="dia-grid">
          ${row('Nombre', s.nombre || 'Sin nombre')}
          ${row('Capítulo más lejano', s.historia ? fmt(s.historia) : '—')}
          ${row('Amigos', fmt(s.amigos))}
          ${row('Equipos guardados', fmt(s.equipos))}
        </dl>
      </div>
      <div class="dia-sec">
        <h4>⚔️ Partidas</h4>
        <dl class="dia-grid">
          ${row('Batalla libre jugadas', fmt(s.partidas))}
          ${row('Victorias', fmt(s.victorias))}
          ${row('Derrotas', fmt(s.derrotas))}
          ${row('Mejor racha', fmt(s.racha))}
          ${row('Online jugadas', fmt(s.onlinePartidas))}
          ${row('Online victorias', fmt(s.onlineVictorias))}
        </dl>
      </div>
      <div class="dia-sec">
        <h4>🎨 Colección</h4>
        <dl class="dia-grid">
          ${row('Skins', fmt(s.skins))}
          ${row('Monedas', fmt(s.monedas))}
          ${row('Marcos', fmt(s.marcos))}
          ${row('Cajas abiertas', fmt(s.cajasAbiertas))}
          ${row('Cajas sin abrir', fmt(s.cajasSinAbrir))}
          ${row('Gloria de cajas', fmt(s.glorias))}
        </dl>
      </div>`;

    const note = byId('dia-note');
    if (API) {
      let file = '';
      try { const i = API.info(); file = i && i.file ? i.file : ''; } catch (e) { /* ignorar */ }
      note.innerHTML = 'En esta app tu progreso también se guarda solo en el disco y se restaura si se borra.' +
        (file ? '<br>Ubicación: <code>' + esc(file) + '</code>' : '');
    } else {
      note.innerHTML = 'Guarda una copia y cárgala en la app del juego (.exe) para llevarte tu progreso. ' +
        'Después de cargar, la página se recarga sola.';
    }
    byId('dia-folder').style.display = API ? '' : 'none';
    byId('dia-undo').style.display = readJSON(UNDO_KEY, null) ? '' : 'none';
  }

  function open() {
    addCSS(); buildUI();
    renderBody(); status('');
    byId('dia-overlay').classList.add('open');
    const b = byId('dia-export'); if (b && b.focus) b.focus();
  }
  function close() {
    const ov = byId('dia-overlay');
    if (ov) ov.classList.remove('open');
  }

  /* =========================================================
     ACCIONES
     ========================================================= */
  function doExport() {
    const b = buildBackup();
    if (!Object.keys(b.data).length) { status('Todavía no hay progreso que guardar.', 'err'); return; }
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    const name = `diario-papu-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
    download(name, JSON.stringify(b, null, 1));
    status(`Copia guardada (${Object.keys(b.data).length} apartados): ${name}`, 'ok');
  }

  function doImport(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onerror = () => status('No se pudo leer el archivo.', 'err');
    r.onload = () => {
      const res = parseBackup(String(r.result || ''));
      if (res.error) { status(res.error, 'err'); return; }
      const when = res.exportedAt ? ' (copia del ' + new Date(res.exportedAt).toLocaleString('es-ES') + ')' : '';
      const ok = confirm('Se va a reemplazar tu progreso actual con el de la copia' + when + '.\n' +
        'Podrás deshacerlo después desde el Diario.\n\n¿Continuar?');
      if (!ok) { status('Carga cancelada.'); return; }
      applyBackup(res.data);
      status('Progreso cargado. Recargando…', 'ok');
      setTimeout(() => location.reload(), 700);
    };
    r.readAsText(f);
  }

  function doUndo() {
    if (!confirm('Se volverá al progreso que tenías antes de la última carga.\n\n¿Continuar?')) return;
    if (undoImport()) { status('Listo. Recargando…', 'ok'); setTimeout(() => location.reload(), 700); }
    else status('No hay nada que deshacer.', 'err');
  }

  /* =========================================================
     COPIA AUTOMÁTICA (solo en la app .exe)
     ========================================================= */
  let lastSaved = '';
  function autosave() {
    if (!API) return;
    try {
      const data = collect();
      if (!Object.keys(data).length) return; // nunca pisar la copia con un estado vacío
      const text = JSON.stringify({ app: FORMAT, version: 1, savedAt: new Date().toISOString(), data });
      const sig = JSON.stringify(data);
      if (sig === lastSaved) return;
      lastSaved = sig;
      API.write(text);
    } catch (e) { /* ignorar */ }
  }

  /* =========================================================
     PANEL EN EL MENÚ
     Es un panel con portada como los demás modos (Desafío, Torneo, Amigos…).
     «Más modos» (interfaz.js) lo recoge solo y lo muestra como una tarjeta;
     si «Más modos» está desactivado, aparece directamente en el menú.
     ========================================================= */
  const COVERS = ['personajes/diario.JPG', 'personajes/diario.jpg', 'personajes/diario.png'];   // se prueba en orden; si ninguna existe sale el icono 📔
  function addMenuButton() {
    if (byId('menu-diario')) return true;
    const layout = document.querySelector('#main-menu .menu-layout');
    if (!layout) return false;
    const btn = document.createElement('button');
    btn.id = 'menu-diario';
    btn.className = 'story-poster-panel dia-poster-panel';
    btn.innerHTML =
      '<div class="story-poster-frame"><img src="' + COVERS[0] + '" alt="Diario"></div>' +
      '<span class="story-poster-title">📔 Diario</span>' +
      '<span class="story-poster-subtitle">Tu progreso y copia de seguridad</span>' +
      '<span class="story-poster-cta">▶ Abrir</span>';
    const im = btn.querySelector('img');
    let ci = 0;
    im.addEventListener('error', () => {
      if (++ci < COVERS.length) { im.src = COVERS[ci]; return; }
      const fb = document.createElement('div');
      fb.className = 'dia-poster-icon';
      fb.textContent = '📔';
      im.replaceWith(fb);
    });
    btn.addEventListener('click', open);
    layout.appendChild(btn);
    return true;
  }

  function init() {
    addCSS();
    if (!addMenuButton()) {
      let tries = 0;
      const t = setInterval(() => { if (addMenuButton() || ++tries > 20) clearInterval(t); }, 300);
    }
    if (API) {
      autosave();
      setInterval(autosave, AUTOSAVE_MS);
      window.addEventListener('beforeunload', autosave);
      document.addEventListener('visibilitychange', () => { if (document.hidden) autosave(); });
    }
  }

  window.Diario = { open, close, exportar: buildBackup, resumen: summary, _parse: parseBackup, _apply: applyBackup, _undo: undoImport };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
