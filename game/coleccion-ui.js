/* coleccion-ui.js — pantalla de invocación (gacha): lista de banners + detalle de banner.
 * Se carga al final; usa Coleccion (coleccion.js) y los datos de coleccion-datos.js.
 * No toca ningún modo de juego.
 *
 * Pantalla principal: una tarjeta por banner con imagen, nombre, personajes destacados,
 * tiempo restante (solo temporales) y botón «Acceder». Al entrar a un banner se ve el
 * detalle (tiradas ×1 / ×10, pity, resultados y canje de Face Icons). */
(function () {
  'use strict';
  const C = window.Coleccion;
  if (!C) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>\"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const TK = () => { try { return C.ticketImg(); } catch (e) { return '🎟️'; } };
  const charById = id => (typeof CHARACTERS !== 'undefined' ? CHARACTERS : []).find(c => c.id === id);
  // Identidad visual de las rarezas: R verde · SR azul · SSR dorado (el más llamativo)
  const COLOR = { SSR: '#fbbf24', SR: '#3b82f6', R: '#22c55e' };
  // Imágenes de Face Icons (carpeta «face icon/»). R y SR tienen icono propio.
  const FACE_ICON = {
    R:  'items/rill.png',   // Face Icon R = Rill
    SR: 'items/bolilete.png'   // Face Icon SR = Bolilete
  };
  function faceIconImg(r, cls) {
    const src = FACE_ICON[r];
    if (!src) return '🖼️';
    return `<img class="${cls || ''}" src="${esc(src)}" alt="Face Icon ${esc(r)}" loading="lazy" onerror="this.style.display='none';this.insertAdjacentText('afterend','🖼️')">`;
  }
  let bannerId = null;       // banner abierto en el detalle
  let vista = 'home';        // 'home' | 'detalle'
  let timer = null;

  // ───────────── Estilos ─────────────
  const st = document.createElement('style');
  st.textContent = `
    .char.col-locked, .hell-char.col-locked, .ch-hero.locked{position:relative}
    .char.col-locked img, .ch-hero.locked img{filter:grayscale(1) brightness(.5)}
    .col-lock{position:absolute;top:6px;right:6px;font-size:16px;z-index:2;pointer-events:none}
    .ch-hero.locked{opacity:.4;cursor:not-allowed}
    #coleccion-screen{position:fixed;inset:0;display:none;align-items:flex-start;justify-content:center;padding:24px 16px 40px;overflow:auto;z-index:120;background:radial-gradient(ellipse at 50% -10%,rgba(139,92,246,.25),transparent 60%),linear-gradient(180deg,var(--bg-0,#0b1220) 0%,var(--bg-1,#0f172a) 55%,#050a16 100%);color:#e5e7eb}
    .col-card{width:100%;max-width:1000px}
    .col-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}
    .col-top{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between}
    .col-top h2{margin:0;font-size:26px;letter-spacing:.02em}
    .col-chips{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 18px}
    .col-chip{padding:6px 12px;border-radius:99px;font-size:13px;font-weight:600;background:rgba(255,255,255,.06);border:1px solid rgba(148,163,184,.25)}
    .col-chip b{color:#fff}

    /* ── Lista de banners ── */
    .bnr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:18px}
    .bnr-card{position:relative;overflow:hidden;border-radius:18px;min-height:220px;display:flex;flex-direction:column;justify-content:flex-end;
      border:2px solid color-mix(in srgb,var(--c) 55%,transparent);box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 28px color-mix(in srgb,var(--c) 22%,transparent);
      background:linear-gradient(135deg,color-mix(in srgb,var(--c) 40%,#0b1220),#0b1220 70%);cursor:pointer;
      transition:transform .18s ease,box-shadow .18s ease;isolation:isolate;text-align:left;color:inherit;padding:0;font:inherit}
    .bnr-card:hover{transform:translateY(-3px);box-shadow:0 14px 36px rgba(0,0,0,.55),0 0 38px color-mix(in srgb,var(--c) 40%,transparent)}
    .bnr-card:focus-visible{outline:2px solid #c4b5fd;outline-offset:3px}
    .bnr-card.perm{grid-column:1/-1;min-height:260px}
    .bnr-art{position:absolute;inset:0;z-index:-2;width:100%;height:100%;object-fit:cover}
    .bnr-fallback{position:absolute;inset:0;z-index:-2;display:none;justify-content:flex-end;align-items:stretch;overflow:hidden}
    .bnr-card.noimg .bnr-fallback{display:flex}
    .bnr-card.noimg .bnr-art{display:none}
    .bnr-fallback img{height:100%;width:55%;object-fit:cover;object-position:center 20%;opacity:.85;-webkit-mask-image:linear-gradient(90deg,transparent,#000 45%);mask-image:linear-gradient(90deg,transparent,#000 45%)}
    .bnr-shade{position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(0,0,0,.05) 25%,rgba(3,7,18,.92) 100%),linear-gradient(90deg,rgba(3,7,18,.55),transparent 60%)}
    .bnr-badges{position:absolute;top:12px;left:12px;right:12px;display:flex;justify-content:space-between;gap:8px;align-items:flex-start}
    .bnr-tipo{padding:4px 10px;border-radius:99px;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;background:var(--c);color:#111827}
    .bnr-timer{padding:4px 10px;border-radius:99px;font-size:12px;font-weight:700;background:rgba(3,7,18,.78);border:1px solid rgba(255,255,255,.25);font-variant-numeric:tabular-nums}
    .bnr-timer.urgente{border-color:#f87171;color:#fecaca;animation:bnrPulse 1.6s ease-in-out infinite}
    @keyframes bnrPulse{50%{box-shadow:0 0 12px rgba(248,113,113,.7)}}
    .bnr-body{padding:16px 16px 14px;display:flex;flex-direction:column;gap:10px}
    .bnr-name{margin:0;font-size:24px;line-height:1.1;text-shadow:0 2px 8px rgba(0,0,0,.7)}
    .bnr-lema{font-size:12.5px;opacity:.85;margin-top:-4px}
    .bnr-feat{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
    .bnr-ch{display:flex;align-items:center;gap:8px;padding:4px 12px 4px 4px;border-radius:99px;background:rgba(3,7,18,.7);border:1px solid color-mix(in srgb,var(--c) 60%,transparent)}
    .bnr-ch img{width:38px;height:38px;border-radius:50%;object-fit:cover;border:2px solid #fbbf24;background:#111827}
    .bnr-ch span{font-size:13px;font-weight:700;line-height:1.1}
    .bnr-ch small{display:block;font-size:10px;color:#fbbf24;letter-spacing:.06em}
    .bnr-cta{align-self:flex-start;border:0;cursor:pointer;padding:10px 22px;border-radius:12px;font-weight:800;font-size:15px;color:#111827;background:linear-gradient(180deg,#fff,var(--c));box-shadow:0 4px 14px color-mix(in srgb,var(--c) 45%,transparent);transition:transform .12s}
    .bnr-cta:hover{transform:scale(1.04)}
    .bnr-vacio{padding:24px;text-align:center;opacity:.8;border:1px dashed rgba(148,163,184,.4);border-radius:14px}

    /* ── Detalle del banner ── */
    .bnr-head{position:relative;overflow:hidden;border-radius:16px;min-height:210px;display:flex;flex-direction:column;justify-content:flex-end;isolation:isolate;
      border:2px solid color-mix(in srgb,var(--c) 55%,transparent);background:linear-gradient(135deg,color-mix(in srgb,var(--c) 40%,#0b1220),#0b1220 70%);margin-bottom:12px}
    .bnr-head.noimg .bnr-art{display:none}
    .bnr-head.noimg .bnr-fallback{display:flex}
    .col-res{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;margin-top:12px}
    .col-item{border:2px solid var(--c);border-radius:12px;padding:6px;text-align:center;font-size:12px;background:rgba(255,255,255,.04)}
    .col-item img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}
    .col-item em{display:block;font-style:normal;color:var(--c);font-weight:700}
    .col-icons{margin-top:16px;padding:12px;border:1px solid rgba(148,163,184,.3);border-radius:14px;background:rgba(255,255,255,.04)}
    .col-icons h3{margin:0 0 4px;font-size:16px}
    .col-ic-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:10px;padding:8px 10px;border-left:4px solid var(--c);border-radius:8px;background:rgba(255,255,255,.04)}
    .col-ic-row .info{flex:1 1 220px;font-size:13px;line-height:1.45}
    .col-ic-row .info b{color:var(--c)}
    .col-ic-bar{height:6px;border-radius:99px;background:rgba(148,163,184,.25);margin-top:5px;overflow:hidden}
    .col-ic-bar i{display:block;height:100%;background:var(--c)}
    .col-pity{height:8px;border-radius:99px;background:rgba(148,163,184,.25);overflow:hidden;margin:6px 0 2px}
    .col-pity i{display:block;height:100%;background:linear-gradient(90deg,#a78bfa,#fbbf24)}
    /* ── Interior del banner ── */
    .bnr-sec{margin:18px 0 8px;font-size:14px;letter-spacing:.05em;text-transform:uppercase;opacity:.9}
    .bnr-stars{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px}
    .bnr-star{display:flex;gap:12px;align-items:center;padding:10px;border-radius:14px;background:linear-gradient(135deg,color-mix(in srgb,var(--c) 22%,#0b1220),#0b1220);border:1px solid color-mix(in srgb,var(--c) 55%,transparent)}
    .bnr-star img{width:76px;height:76px;border-radius:12px;object-fit:cover;border:2px solid #fbbf24;background:#111827;flex:none}
    .bnr-star b{display:block;font-size:15px;line-height:1.15}
    .bnr-star small{display:block;font-size:11px;color:#fbbf24;letter-spacing:.05em;margin-top:3px}
    .bnr-star em{display:block;font-style:normal;font-size:12px;opacity:.85;margin-top:2px;font-variant-numeric:tabular-nums}
    .bnr-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px;margin-top:16px}
    .bnr-stat{padding:14px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(148,163,184,.3)}
    .bnr-stat h3{margin:0 0 8px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;opacity:.85}
    .bnr-big{font-size:34px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
    .bnr-big small{font-size:16px;opacity:.65;font-weight:600}
    .bnr-stat p{margin:8px 0 0;font-size:12.5px;opacity:.85;line-height:1.45}
    .bnr-pulls{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px}
    .bnr-pull{display:flex;flex-direction:column;align-items:center;gap:2px;padding:14px 10px;border:0;border-radius:14px;cursor:pointer;font:inherit;color:#111827;background:linear-gradient(180deg,#fff,var(--c));box-shadow:0 6px 18px color-mix(in srgb,var(--c) 40%,transparent);transition:transform .12s,filter .12s}
    .bnr-pull.x10{background:linear-gradient(180deg,#fef3c7,#fbbf24)}
    .bnr-pull:hover:not(:disabled){transform:translateY(-2px)}
    .bnr-pull:focus-visible{outline:3px solid #c4b5fd;outline-offset:3px}
    .bnr-pull:disabled{cursor:not-allowed;filter:grayscale(.85) brightness(.55)}
    .bnr-pull .t{font-size:20px;font-weight:800}
    .bnr-pull .c{font-size:12px;font-weight:700;opacity:.8}
    .bnr-probs-btn{margin-top:12px}
    .prb-back{position:fixed;inset:0;z-index:140;background:rgba(3,7,18,.78);display:flex;align-items:center;justify-content:center;padding:16px}
    .prb-modal{width:100%;max-width:640px;max-height:88vh;overflow:auto;border-radius:18px;padding:18px;background:#0f172a;border:2px solid color-mix(in srgb,var(--c) 55%,transparent);color:#e5e7eb;box-shadow:0 20px 60px rgba(0,0,0,.6)}
    .prb-top{display:flex;justify-content:space-between;gap:10px;align-items:center}
    .prb-top h3{margin:0;font-size:19px}
    .prb-tab{width:100%;border-collapse:collapse;margin:8px 0;font-size:13.5px}
    .prb-tab td{padding:6px 8px;border-bottom:1px solid rgba(148,163,184,.2)}
    .prb-tab td:last-child{text-align:right;font-variant-numeric:tabular-nums;font-weight:700}
    .prb-modal details{margin-top:8px;border:1px solid rgba(148,163,184,.25);border-radius:10px;padding:6px 10px}
    .prb-modal summary{cursor:pointer;font-weight:700;padding:4px 0}
    .prb-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 2px}
    .prb-tabbtn{cursor:pointer;font:inherit;font-size:13px;font-weight:700;padding:6px 12px;border-radius:99px;color:#e5e7eb;background:rgba(255,255,255,.06);border:1px solid color-mix(in srgb,var(--c) 55%,transparent)}
    .prb-tabbtn[aria-selected=true]{background:var(--c);color:#111827}
    .prb-tabbtn:focus-visible{outline:2px solid #c4b5fd;outline-offset:2px}
    .prb-feat{display:flex;gap:12px;align-items:center;margin:8px 0;padding:10px;border-radius:14px;background:linear-gradient(135deg,color-mix(in srgb,var(--c) 22%,#0b1220),#0b1220);border:1px solid color-mix(in srgb,var(--c) 55%,transparent)}
    .prb-feat img{width:64px;height:64px;border-radius:12px;object-fit:cover;border:2px solid #fbbf24;background:#111827;flex:none}
    .prb-big{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums}
    .prb-big small{font-size:12px;opacity:.7;font-weight:600}
    .prb-sub{display:block;font-size:11.5px;opacity:.7;font-weight:400}
    .prb-note{font-size:12.5px;opacity:.85;line-height:1.5;margin:8px 0}
    /* ── Identidad visual de rarezas ── */
    .col-item{position:relative}
    .col-item.r-R{box-shadow:0 0 6px rgba(34,197,94,.35)}
    .col-item.r-SR{box-shadow:0 0 10px rgba(59,130,246,.55)}
    .col-item.r-SSR{border:3px solid #fde68a;overflow:hidden;background:linear-gradient(160deg,rgba(251,191,36,.30),rgba(120,53,15,.40));box-shadow:0 0 20px rgba(251,191,36,.75),inset 0 0 14px rgba(253,230,138,.30);animation:ssrGlow 2s ease-in-out infinite}
    .col-item.r-SSR::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.45) 50%,transparent 65%);transform:translateX(-120%);animation:ssrShine 2.8s ease-in-out infinite}
    .col-item.r-SSR em{font-size:13px;letter-spacing:.12em;background:linear-gradient(90deg,#fde68a,#fbbf24,#f59e0b);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none}
    @keyframes ssrGlow{0%,100%{box-shadow:0 0 14px rgba(251,191,36,.55),inset 0 0 12px rgba(253,230,138,.25)}50%{box-shadow:0 0 28px rgba(251,191,36,.95),inset 0 0 18px rgba(253,230,138,.40)}}
    @keyframes ssrShine{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
    @media (prefers-reduced-motion:reduce){.col-item.r-SSR,.col-item.r-SSR::after{animation:none}}
    /* Face Icons: ficha circular punteada, distinta de la carta rectangular de los SSR */
    .col-fi{display:inline-flex;align-items:center;gap:5px;margin-top:5px;padding:2px 9px 2px 2px;border-radius:99px;border:2px dashed var(--c);background:#0b1220;color:var(--c);font-size:11px;font-weight:800;line-height:1}
    .col-fi i, .col-fi img.fi-sm{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;object-fit:cover;background:var(--c);font-style:normal;font-size:11px;flex:none}
    .col-fi-big, .col-fi-big img{flex:none;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;border:3px dashed var(--c);background:color-mix(in srgb,var(--c) 18%,#0b1220);font-size:20px;object-fit:cover}
    .col-fi-big img{border:none;background:transparent}

    /* ── Animación de tirada (gacha) ── */
    .gacha-overlay{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;
      background:radial-gradient(ellipse at 50% 40%,rgba(30,20,60,.92),#050814 78%);opacity:0;pointer-events:none;
      transition:opacity .45s ease;overflow:hidden}
    .gacha-overlay.on{opacity:1;pointer-events:auto}
    .gacha-overlay .gacha-stage{position:relative;width:min(92vw,720px);aspect-ratio:16/9;border-radius:18px;
      overflow:hidden;box-shadow:0 0 0 2px rgba(255,255,255,.08),0 24px 80px rgba(0,0,0,.7);background:#0a0a12}
    .gacha-overlay video,.gacha-overlay .gacha-reveal{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .gacha-overlay video{opacity:1;transition:opacity .5s ease}
    .gacha-overlay video.hide{opacity:0}
    .gacha-overlay .gacha-reveal{opacity:0;transform:scale(.55) rotate(-4deg);filter:blur(12px) brightness(1.4);
      transition:opacity .55s cubic-bezier(.2,.8,.2,1),transform .7s cubic-bezier(.2,.9,.2,1.1),filter .7s ease}
    .gacha-overlay .gacha-reveal.show{opacity:1;transform:scale(1) rotate(0);filter:blur(0) brightness(1)}
    .gacha-overlay .gacha-reveal.premio{box-shadow:inset 0 0 60px rgba(251,191,36,.35)}
    .gacha-overlay .gacha-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:3}
    .gacha-overlay .gacha-flash.boom{animation:gachaFlash .55s ease-out forwards}
    @keyframes gachaFlash{0%{opacity:0}12%{opacity:.95}100%{opacity:0}}
    .gacha-overlay .gacha-rays{position:absolute;inset:-20%;pointer-events:none;opacity:0;z-index:2;
      background:conic-gradient(from 0deg,transparent 0 8%,rgba(251,191,36,.35) 10% 14%,transparent 16% 33%,
        rgba(255,255,255,.2) 35% 38%,transparent 40% 58%,rgba(251,191,36,.25) 60% 64%,transparent 66% 83%,
        rgba(255,255,255,.15) 85% 88%,transparent 90% 100%);
      animation:none}
    .gacha-overlay.win .gacha-rays{opacity:1;animation:gachaSpin 8s linear infinite}
    @keyframes gachaSpin{to{transform:rotate(360deg)}}
    .gacha-overlay .gacha-skip{position:absolute;bottom:18px;right:18px;z-index:5;padding:8px 16px;border-radius:99px;
      border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.55);color:#e5e7eb;font:600 13px/1 system-ui,sans-serif;
      cursor:pointer;backdrop-filter:blur(6px);opacity:.7;transition:opacity .15s}
    .gacha-overlay .gacha-skip:hover{opacity:1}
    .gacha-overlay .gacha-hint{position:absolute;bottom:22px;left:0;right:0;text-align:center;z-index:4;
      color:rgba(255,255,255,.75);font:600 13px/1.3 system-ui,sans-serif;letter-spacing:.04em;opacity:0;
      transition:opacity .4s ease;pointer-events:none}
    .gacha-overlay .gacha-hint.show{opacity:1}
    /* Fases extra SSR: icono de franquicia + personaje */
    .gacha-overlay .gacha-icon,.gacha-overlay .gacha-char{
      position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
      opacity:0;transform:scale(.4);filter:blur(10px) brightness(1.5);
      transition:opacity .5s cubic-bezier(.2,.8,.2,1),transform .65s cubic-bezier(.2,.9,.2,1.05),filter .65s ease;
      z-index:2;pointer-events:none}
    .gacha-overlay .gacha-icon.show,.gacha-overlay .gacha-char.show{
      opacity:1;transform:scale(1);filter:blur(0) brightness(1)}
    .gacha-overlay .gacha-icon img{
      width:min(42vw,260px);height:min(42vw,260px);object-fit:contain;
      border-radius:24px;box-shadow:0 0 40px rgba(251,191,36,.55),0 12px 40px rgba(0,0,0,.5);
      background:rgba(0,0,0,.25)}
    .gacha-overlay .gacha-char img{
      width:min(55vw,340px);height:min(70vw,420px);object-fit:contain;object-position:center bottom;
      filter:drop-shadow(0 0 28px rgba(251,191,36,.65)) drop-shadow(0 16px 36px rgba(0,0,0,.6))}
    .gacha-overlay .gacha-char .gacha-char-name{
      position:absolute;bottom:14%;left:0;right:0;text-align:center;
      font:800 22px/1.2 system-ui,sans-serif;letter-spacing:.06em;
      color:#fde68a;text-shadow:0 0 18px rgba(251,191,36,.8),0 2px 8px #000}
    .gacha-overlay .gacha-reveal.hide{opacity:0;transform:scale(1.08);filter:blur(6px);pointer-events:none}
    @media (prefers-reduced-motion:reduce){
      .gacha-overlay .gacha-reveal,.gacha-overlay .gacha-icon,.gacha-overlay .gacha-char{transition:opacity .3s ease;transform:none;filter:none}
      .gacha-overlay.win .gacha-rays{animation:none}
    }
    @media (max-width:560px){.bnr-big{font-size:28px}.bnr-pull .t{font-size:17px}}
    @media (max-width:560px){.bnr-name{font-size:20px}.bnr-card{min-height:240px}.col-top h2{font-size:21px}}`;
  document.head.appendChild(st);

  // ───────────── Utilidades ─────────────
  function bannersList() { return window.COLECCION_BANNERS || []; }
  // Banners temporales: duración fija de 14 días desde «inicio» (si no hay inicio, se usa «fin»).
  const DURACION_TEMPORAL_MS = (window.COLECCION_DURACION_TEMPORAL_DIAS || 14) * 24 * 60 * 60 * 1000;
  const finMs = b => {
    if (b.tipo !== 'temporal') return null;
    if (b.inicio) {
      const start = new Date(b.inicio).getTime();
      if (!isNaN(start)) return start + DURACION_TEMPORAL_MS;
    }
    if (b.fin) return new Date(b.fin).getTime();
    return null;
  };
  const inicioMs = b => (b.tipo === 'temporal' && b.inicio) ? new Date(b.inicio).getTime() : null;
  const activo = b => {
    if (b.tipo !== 'temporal') return true;
    const f = finMs(b);
    if (f == null || isNaN(f)) return true;
    const ini = inicioMs(b);
    if (ini != null && !isNaN(ini) && Date.now() < ini) return false; // aún no ha empezado
    return f > Date.now();
  };
  const activos = () => bannersList().filter(activo);

  function tiempoRestante(b) {
    const f = finMs(b);
    if (f == null || isNaN(f)) return null;
    let s = Math.max(0, Math.floor((f - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    const p = n => String(n).padStart(2, '0');
    const texto = d > 0 ? `${d}d ${p(h)}h ${p(m)}m` : `${p(h)}h ${p(m)}m ${p(s)}s`;
    return { texto, urgente: (f - Date.now()) < 48 * 3600 * 1000 };
  }

  function destacadosDe(b) {
    const ids = (b.destacados && b.destacados.length) ? b.destacados : (b.destacado ? [b.destacado] : []);
    return ids.map(charById).filter(Boolean);
  }

  // Arte del banner: imagen + respaldo con el personaje destacado si la imagen no existe aún
  function arteHTML(b) {
    const d = destacadosDe(b)[0];
    return `${b.imagen ? `<img class="bnr-art" src="${esc(b.imagen)}" alt="" loading="lazy" data-bnr-img>` : ''}
      <div class="bnr-fallback">${d && d.img ? `<img src="${esc(d.img)}" alt="">` : ''}</div>`;
  }
  function vigilarImagenes(root) {
    root.querySelectorAll('img[data-bnr-img]').forEach(img => {
      const fallo = () => img.closest('.bnr-card,.bnr-head').classList.add('noimg');
      img.addEventListener('error', fallo);
      if (img.complete && img.naturalWidth === 0) fallo();
    });
    if (!root.querySelector('img[data-bnr-img]'))
      root.querySelectorAll('.bnr-card,.bnr-head').forEach(el => el.classList.add('noimg'));
  }

  // ───────────── Construcción ─────────────
  function build() {
    if ($('coleccion-screen')) return;
    const s = document.createElement('div');
    s.id = 'coleccion-screen';
    s.innerHTML = `<div class="col-card">
      <div class="col-top"><h2 id="col-title">🎴 Invocación</h2>
        <button id="col-back" class="class-btn">⬅ Volver al menú</button></div>
      <div id="col-info" class="col-chips"></div>

      <div id="col-home"><div id="col-banners" class="bnr-grid"></div>
        <div class="small" style="opacity:.8;margin:14px 0">${TK()} Consigue tickets Tabula Rasa con <b>misiones</b>, <b>jefes del Desafío</b>, <b>códigos</b> y cambiando <b>SSR repetidos</b>. 1 ticket = 1 tirada.</div>
        <button id="col-probs-home" class="class-btn bnr-probs-btn" type="button" aria-haspopup="dialog">📊 Probabilidades</button>
        <div id="col-icons-home" class="col-icons"></div></div>

      <div id="col-detail" style="display:none">
        <div id="col-head"></div>
        <div id="col-stars"></div>
        <div id="col-panel"></div>
        <div id="col-msg" class="small" role="status" aria-live="polite" style="margin-top:10px"></div>
        <div id="col-res" class="col-res"></div>
        <div id="col-icons" class="col-icons"></div>
      </div></div>`;
    document.body.appendChild(s);
    $('col-back').onclick = () => (vista === 'detalle' ? irHome() : close());
    $('col-probs-home').onclick = () => abrirProbabilidades('perm', $('col-probs-home'));
  }

  // ───────────── Pantalla principal (lista de banners) ─────────────
  function cardHTML(b) {
    const temporal = b.tipo === 'temporal';
    const t = temporal ? tiempoRestante(b) : null;
    const feats = destacadosDe(b).slice(0, 4).map(c => `
      <div class="bnr-ch"><img src="${esc(c.img || '')}" alt=""><span>${esc(c.name)}<small>★ SSR DESTACADO</small></span></div>`).join('');
    return `<article class="bnr-card ${temporal ? 'temporal' : 'perm'}" style="--c:${b.color || '#a78bfa'}" data-id="${esc(b.id)}" tabindex="0" role="button" aria-label="Acceder a ${esc(b.nombre || b.id)}">
      ${arteHTML(b)}<div class="bnr-shade"></div>
      <div class="bnr-badges">
        <span class="bnr-tipo">${temporal ? '⏳ Temporal' : '⭐ Permanente'}</span>
        ${t ? `<span class="bnr-timer ${t.urgente ? 'urgente' : ''}" data-fin="${esc(b.id)}">⏱ ${t.texto}</span>` : '<span class="bnr-timer">♾ Sin límite</span>'}
      </div>
      <div class="bnr-body">
        <h3 class="bnr-name">${esc(b.nombre || b.id)}</h3>
        ${b.lema ? `<div class="bnr-lema">${esc(b.lema)}</div>` : ''}
        <div class="bnr-feat">${feats}</div>
        <button class="bnr-cta" type="button">Acceder al banner ➜</button>
      </div></article>`;
  }

  function renderHome() {
    vista = 'home';
    $('col-title').textContent = '🎴 Invocación';
    $('col-back').textContent = '⬅ Volver al menú';
    $('col-home').style.display = '';
    $('col-detail').style.display = 'none';
    const lista = activos();
    // Permanente primero, temporales después por fecha de fin (los que acaban antes, antes)
    lista.sort((a, b) => (a.tipo === 'temporal') - (b.tipo === 'temporal') || (finMs(a) || 0) - (finMs(b) || 0));
    const wrap = $('col-banners');
    wrap.innerHTML = lista.length ? lista.map(cardHTML).join('') : '<div class="bnr-vacio">No hay banners disponibles ahora mismo.</div>';
    wrap.querySelectorAll('.bnr-card').forEach(el => {
      const abrir = () => abrirBanner(el.dataset.id);
      el.onclick = abrir;
      el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); } };
    });
    vigilarImagenes(wrap);
    renderInfo();
    renderIcons($('col-icons-home'));
  }

  function renderInfo() {
    const inf = C.info();
    const total = (typeof CHARACTERS !== 'undefined' ? CHARACTERS.length : 0);
    $('col-info').innerHTML = `
      <span class="col-chip">🎁 Tiradas gratis: <b>${inf.tiradasGratis}</b></span>
      <span class="col-chip">${TK()} Tabula Rasa: <b>${inf.ticketsTabulaRasa}</b></span>
      <span class="col-chip">🎲 Tiradas posibles: <b>${inf.tiradasDisponibles}</b></span>
      <span class="col-chip">🔓 Desbloqueados: <b>${inf.desbloqueados.length}/${total}</b></span>`;
  }

  // Cuenta atrás en vivo; si un banner caduca con la pantalla abierta, se retira
  function tick() {
    const scr = $('coleccion-screen');
    if (!scr || scr.style.display === 'none') return;
    let caducado = false;
    bannersList().forEach(b => { if (b.tipo === 'temporal' && !activo(b)) caducado = true; });
    if (caducado) {
      if (vista === 'detalle' && !activo(bannersList().find(x => x.id === bannerId) || {})) irHome();
      else if (vista === 'home') renderHome();
      return;
    }
    document.querySelectorAll('#coleccion-screen [data-fin]').forEach(el => {
      const b = bannersList().find(x => x.id === el.dataset.fin);
      const t = b && tiempoRestante(b);
      if (t) { el.textContent = '⏱ ' + t.texto; el.classList.toggle('urgente', t.urgente); }
    });
  }

  // ───────────── Detalle de un banner ─────────────
  function abrirBanner(id) {
    const b = bannersList().find(x => x.id === id);
    if (!b || !activo(b)) { renderHome(); return; }
    bannerId = id;
    vista = 'detalle';
    $('col-res').innerHTML = '';
    $('col-msg').textContent = '';
    $('col-home').style.display = 'none';
    $('col-detail').style.display = '';
    $('col-back').textContent = '⬅ Banners';
    renderDetail(true);
  }
  function irHome() { cerrarProbabilidades(); renderHome(); }

  // Porcentaje legible y exacto (hasta 4 decimales, sin ceros sobrantes): 0.03 → «3 %», 0.015 → «1,5 %»
  const pct = p => {
    let t = (p * 100).toFixed(4).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
    return t.replace('.', ',') + ' %';
  };

  // Coste de una tirada de n: primero se gastan las gratis, luego tickets
  function costeTexto(n, inf) {
    const gratis = Math.min(inf.tiradasGratis, n);
    const tk = (n - gratis) * C.CONFIG.costeTirada;
    return [gratis ? `${gratis} gratis` : '', tk ? `${tk} ${TK()}` : ''].filter(Boolean).join(' + ');
  }

  // Arriba del todo: ilustración principal + nombre, tipo y cuenta atrás
  function renderHead(b) {
    const temporal = b.tipo === 'temporal';
    const t = temporal ? tiempoRestante(b) : null;
    $('col-title').textContent = '🎴 ' + (b.nombre || b.id);
    $('col-head').innerHTML = `<div class="bnr-head" style="--c:${b.color || '#a78bfa'};min-height:260px">
      ${arteHTML(b)}<div class="bnr-shade"></div>
      <div class="bnr-badges"><span class="bnr-tipo">${temporal ? '⏳ Temporal' : '⭐ Permanente'}</span>
        ${t ? `<span class="bnr-timer ${t.urgente ? 'urgente' : ''}" data-fin="${esc(b.id)}">⏱ ${t.texto}</span>` : '<span class="bnr-timer">♾ Sin límite</span>'}</div>
      <div class="bnr-body"><h3 class="bnr-name">${esc(b.nombre || b.id)}</h3>
        ${b.lema ? `<div class="bnr-lema">${esc(b.lema)}</div>` : ''}</div></div>`;
    vigilarImagenes($('col-head'));
  }

  // Personajes destacados, con su probabilidad por tirada
  function renderStars(b) {
    const temporal = b.tipo === 'temporal';
    const pr = C.probabilidades(b.id);
    const cards = destacadosDe(b).slice(0, 4).map(c => {
      const x = pr && pr.ssr.find(s => s.id === c.id);
      return `<div class="bnr-star"><img src="${esc(c.img || '')}" alt="">
        <div><b>${esc(c.name)}</b><small>★ SSR ${temporal ? 'DESTACADO' : 'DEL BANNER'}</small>
        ${x ? `<em>${pct(x.prob)} por tirada</em>` : ''}</div></div>`;
    }).join('');
    $('col-stars').innerHTML = cards
      ? `<div style="--c:${b.color || '#a78bfa'}"><h3 class="bnr-sec">★ Personajes destacados</h3><div class="bnr-stars">${cards}</div></div>` : '';
  }

  // Tickets, pity, botones de tirada y acceso a probabilidades
  function renderPanel(b) {
    const temporal = b.tipo === 'temporal';
    const inf = C.info();
    const pity = C.pityDe(b.id), duro = C.CONFIG.pity.duro;
    const faltan = Math.max(0, duro - pity);
    const proxima = pity + 1 >= duro;
    const falta = n => Math.max(0, n - inf.tiradasDisponibles);
    const btn = (n, cls) => {
      const ok = inf.tiradasDisponibles >= n;
      return `<button id="col-x${n}" class="bnr-pull ${cls}" type="button" ${ok ? '' : 'disabled'}>
        <span class="t">Invocar ×${n}</span>
        <span class="c">${ok ? 'Coste: ' + costeTexto(n, inf) : `Te faltan ${falta(n)} tirada${falta(n) === 1 ? '' : 's'}`}</span></button>`;
    };
    $('col-panel').innerHTML = `<div style="--c:${b.color || '#a78bfa'}">
      <div class="bnr-stats">
        <div class="bnr-stat">
          <h3>${TK()} Tickets Tabula Rasa</h3>
          <div class="bnr-big">${inf.ticketsTabulaRasa}</div>
          <p>🎁 Tiradas gratis: <b>${inf.tiradasGratis}</b> · 🎲 Tiradas posibles: <b>${inf.tiradasDisponibles}</b><br>
            1 ticket = 1 tirada. Se gastan primero las gratis.</p>
        </div>
        <div class="bnr-stat">
          <h3>✨ Pity${temporal ? ' (compartido entre temporales)' : ''}</h3>
          <div class="bnr-big">${pity}<small> / ${duro}</small></div>
          <div class="col-pity" role="progressbar" aria-label="Pity" aria-valuemin="0" aria-valuemax="${duro}" aria-valuenow="${pity}"><i style="width:${Math.min(100, 100 * pity / duro)}%"></i></div>
          <p>${proxima ? '<b>¡La próxima tirada es un SSR garantizado!</b>' : `Faltan <b>${faltan}</b> tiradas para el SSR garantizado.`}${temporal ? ' Garantiza el personaje destacado.' : ''}</p>
        </div>
      </div>
      <div class="bnr-pulls">${btn(1, 'x1')}${btn(10, 'x10')}</div>
      <button id="col-probs" class="class-btn bnr-probs-btn" type="button" aria-haspopup="dialog">📊 Probabilidades</button></div>`;
    $('col-x1').onclick = () => pull(1);
    $('col-x10').onclick = () => pull(10);
    $('col-probs').onclick = () => abrirProbabilidades(b.id, $('col-probs'));
  }

  function renderDetail(completo) {
    const b = bannersList().find(x => x.id === bannerId);
    if (!b) return irHome();
    if (completo) { renderHead(b); renderStars(b); }
    renderPanel(b);
    renderInfo();
    renderIcons($('col-icons'));
  }

  // ───────────── Ventana de probabilidades ─────────────
  let prbKeyHandler = null, prbOpener = null;
  function cerrarProbabilidades() {
    const m = $('prb-back');
    if (m) m.remove();
    if (prbKeyHandler) { document.removeEventListener('keydown', prbKeyHandler, true); prbKeyHandler = null; }
    if (prbOpener && prbOpener.isConnected) prbOpener.focus();
    prbOpener = null;
  }
  function abrirProbabilidades(id, opener) {
    if (!activos().length) return;
    cerrarProbabilidades();
    prbOpener = opener || null;
    const back = document.createElement('div');
    back.id = 'prb-back';
    back.className = 'prb-back';
    back.innerHTML = `<div class="prb-modal" role="dialog" aria-modal="true" aria-labelledby="prb-title">
      <div class="prb-top"><h3 id="prb-title">📊 Probabilidades</h3>
        <button id="prb-close" class="class-btn" type="button" aria-label="Cerrar">✕</button></div>
      <div id="prb-tabs" class="prb-tabs" role="tablist"></div>
      <div id="prb-body"></div></div>`;
    document.body.appendChild(back);
    back.addEventListener('click', e => { if (e.target === back) cerrarProbabilidades(); });
    $('prb-close').onclick = cerrarProbabilidades;
    pintarProbabilidades(id);
    $('prb-close').focus();
    prbKeyHandler = e => { if (e.key === 'Escape') { e.stopPropagation(); cerrarProbabilidades(); } };
    document.addEventListener('keydown', prbKeyHandler, true);
  }

  // Todo sale de C.probabilidades(): mismas reglas y mismos números que usa la tirada
  function pintarProbabilidades(id) {
    const lista = activos().sort((a, b) => (a.tipo === 'temporal') - (b.tipo === 'temporal') || (finMs(a) || 0) - (finMs(b) || 0));
    const b = lista.find(x => x.id === id) || lista[0];
    const pr = b && C.probabilidades(b.id);
    if (!pr) return;
    const temporal = b.tipo === 'temporal';
    const duro = pr.pity.duro, blando = pr.pity.blando;
    const an = pr.analisisPity, ac = pr.analisisPityActual;
    const c = `style="--c:${b.color || '#a78bfa'}"`;

    $('prb-tabs').innerHTML = lista.map(x => `<button type="button" role="tab" class="prb-tabbtn" data-id="${esc(x.id)}" aria-selected="${x.id === b.id}"
      style="--c:${x.color || '#a78bfa'}">${esc(x.nombre || x.id)}</button>`).join('');
    $('prb-tabs').querySelectorAll('button').forEach(t => { t.onclick = () => pintarProbabilidades(t.dataset.id); });

    const fila = (etq, val, extra) => `<tr><td>${etq}${extra ? `<small class="prb-sub">${extra}</small>` : ''}</td><td>${val}</td></tr>`;
    const filas = arr => arr.map(x => {
      const ch = charById(x.id) || {};
      return fila(esc(ch.name || x.id) + (x.destacado ? ' ★' : ''), pct(x.prob));
    }).join('');
    const tabla = arr => `<table class="prb-tab"><tbody>${filas(arr)}</tbody></table>`;
    const rar = (r, n) => {
      if (r === 'R' || r === 'SR') return fila(`<b style="color:${COLOR[r]}">${r}</b>`, pct(pr.rarezas[r]), 'Face Icon (sin personaje)');
      return fila(`<b style="color:${COLOR[r]}">${r}</b>`, pct(pr.rarezas[r]), `${n} personaje${n === 1 ? '' : 's'} en este banner`);
    };

    // Personajes destacados: probabilidad por tirada (la misma que usa tirarUna)
    const destacados = destacadosDe(b).map(ch => {
      const x = pr.ssr.find(s => s.id === ch.id);
      if (!x) return '';
      let extra = '';
      if (temporal && x.destacado) {
        extra = `Cuando sale un SSR: ${pct(pr.probSSRDestacado)} es este personaje, y con el pity de ${duro} tiradas es siempre él.`;
        if (an.mediaDestacado) extra += ` Tasa media real incluyendo el pity: <b>${pct(1 / an.mediaDestacado)}</b> por tirada.`;
      } else {
        extra = `Cuando sale un SSR: ${pct(x.prob / pr.rarezas.SSR)} es este personaje.`;
      }
      return `<div class="prb-feat"><img src="${esc(ch.img || '')}" alt="">
        <div><b>${esc(ch.name)}</b><div class="prb-big">${pct(x.prob)}<small> por tirada</small></div><div class="prb-note">${extra}</div></div></div>`;
    }).join('');

    // Pity de N tiradas
    const marcas = [10, 30, 50, duro].filter((n, i, a) => n <= duro && a.indexOf(n) === i);
    const filasPity = marcas.map(n => fila(`Al menos 1 SSR en ${n} tirada${n === 1 ? '' : 's'}`, pct(an.probEn(n)),
      pr.pityActual > 0 ? `Con tu pity actual (${pr.pityActual}): ${pct(ac.probEn(n))}` : '')).join('');
    const filasDest = (temporal && an.destacado) ? [duro, 2 * duro].map(n =>
      fila(`${esc((charById(b.destacado) || {}).name || b.destacado)} en ${n} tiradas`, pct(an.probDestacadoEn(n)),
        pr.pityActual > 0 ? `Con tu pity actual (${pr.pityActual}): ${pct(ac.probDestacadoEn(n))}` : '')).join('') : '';
    const faltan = Math.max(0, duro - pr.pityActual);

    $('prb-body').innerHTML = `<div class="prb-sec-wrap" ${c}>
      <h4 class="bnr-sec">Por rareza (cada tirada)</h4>
      <table class="prb-tab"><tbody>${rar('R', pr.r.length)}${rar('SR', pr.sr.length)}${rar('SSR', pr.ssr.length)}</tbody></table>

      <h4 class="bnr-sec">★ Personajes destacados</h4>
      ${destacados || '<div class="prb-note">Este banner no tiene personajes destacados.</div>'}
      ${temporal ? '' : '<div class="prb-note">El banner permanente no tiene aumento de probabilidad: todos sus SSR se reparten el mismo porcentaje.</div>'}

      <h4 class="bnr-sec">✨ Pity de ${duro} tiradas</h4>
      <div class="prb-note">Si pasas ${duro - 1} tiradas seguidas sin SSR, la tirada nº ${duro} es un <b>SSR garantizado</b>${temporal ? ' y siempre es el personaje destacado de este banner' : ' del catálogo permanente'}.
        El contador solo sube con resultados R y SR, y vuelve a 0 al salir cualquier SSR${temporal ? ' (aunque no sea el destacado)' : ''}.
        ${temporal ? 'El contador se comparte entre todos los banners temporales; el permanente tiene el suyo.' : ''}
        ${blando != null ? `Desde la tirada ${blando} la probabilidad de SSR sube progresivamente hasta el 100 %.` : 'No hay pity blando: la probabilidad de SSR se mantiene en ' + pct(pr.rarezas.SSR) + ' hasta la tirada garantizada.'}</div>
      <div class="prb-note"><b>Tu contador:</b> ${pr.pityActual} / ${duro} · ${pr.pityActual + 1 >= duro ? '¡la próxima tirada es SSR garantizado!' : `faltan ${faltan} tiradas para el SSR garantizado.`}</div>
      <table class="prb-tab"><tbody>
        ${filasPity}${filasDest}
        ${fila('Media de tiradas por SSR', an.mediaSSR.toFixed(2).replace('.', ','), 'partiendo de pity 0')}
        ${fila('Tasa real de SSR contando el pity', pct(an.tasaEfectivaSSR), `frente al ${pct(pr.rarezas.SSR)} base por tirada`)}
        ${fila(`Probabilidad de llegar al pity (${duro} sin SSR)`, pct(an.probLlegarAlPity))}
      </tbody></table>
      ${temporal && an.destacado ? `<div class="prb-note">⚠️ El destacado <b>no</b> está garantizado en ${duro} tiradas: si antes sale otro SSR, el contador vuelve a 0. El pity solo asegura el destacado si completas ${duro} tiradas seguidas sin SSR.</div>` : ''}

      <details><summary>Lista completa de SSR (${pr.ssr.length})</summary>${tabla(pr.ssr)}</details>
      <div class="prb-note"><b>R y SR</b> no dan personajes: otorgan Face Icons de esa rareza, que se canjean por ${TK()} Tabula Rasa.
        Un personaje repetido nunca añade otra copia${pr.ticketsDuplicadoSSR ? `: un SSR repetido se convierte en +${pr.ticketsDuplicadoSSR} ${TK()} Tabula Rasa` : ''}.</div></div>`;
  }

  // Panel de Face Icons: cuántos tiene el jugador y cuántos necesita para cada canje
  function renderIcons(box) {
    box = box || $('col-icons-home'); if (!box) return;
    const inf = C.info().canjeFaceIcons;
    const nombre = { R: 'Face Icons R', SR: 'Face Icons SR' };
    box.innerHTML = `<h3>Face Icons → ${TK()} Tabula Rasa</h3>
      <div class="small" style="opacity:.8">Los resultados R y SR de los banners te dan Face Icons. Acumúlalos y cámbialos por tickets (no se pueden comprar con monedas).</div>` +
      ['R', 'SR'].filter(r => inf[r]).map(r => {
        const i = inf[r], pct = Math.min(100, Math.round(100 * i.progreso / i.necesita));
        return `<div class="col-ic-row" style="--c:${COLOR[r]}">
          <span class="col-fi-big">${faceIconImg(r)}</span>
          <div class="info"><b>${nombre[r]}</b>: ${i.tiene} · necesitas <b>${i.necesita}</b> por canje → <b>+${i.tickets} ${TK()}</b><br>
            ${i.canjesPosibles > 0 ? `Puedes hacer ${i.canjesPosibles} canje${i.canjesPosibles > 1 ? 's' : ''} (+${i.canjesPosibles * i.tickets} ${TK()})` : `Te faltan ${i.faltan} para el primer canje`}
            <div class="col-ic-bar"><i style="width:${pct}%"></i></div></div>
          <button class="class-btn" data-ic="${r}" data-n="1" ${i.canjesPosibles < 1 ? 'disabled' : ''}>Canjear ×1</button>
          <button class="class-btn" data-ic="${r}" data-n="max" ${i.canjesPosibles < 2 ? 'disabled' : ''}>Canjear todo</button></div>`;
      }).join('');
    box.querySelectorAll('button[data-ic]').forEach(b => {
      b.onclick = () => {
        const r = C.canjearFaceIcons(b.dataset.ic, b.dataset.n === 'max' ? 'max' : 1);
        if (vista === 'detalle') {
          $('col-msg').innerHTML = r.ok ? `Has canjeado ${r.iconosGastados} Face Icons ${esc(b.dataset.ic)} por +${r.tickets} ${TK()} Tabula Rasa.` : 'No tienes Face Icons suficientes para ese canje.';
          renderDetail();
        } else {
          renderInfo(); renderIcons(box);
        }
      };
    });
  }

  // Rutas de la secuencia de animación de tirada
  const GACHA_VIDEO = 'items/gerardo.mp4';
  const GACHA_PREMIO = 'items/premio.jpg';
  const GACHA_VACIO = 'items/vacio.jpg';
  const GACHA_ICON_PNP = 'items/pnp.jpeg';       // SSR del banner permanente (Papu no Philosophy)
  const GACHA_ICON_ANIME = 'items/anime.png';    // SSR exclusivo de banner temporal
  const GACHA_GAIN_SFX = 'efectos de sonido/gain.mp3';

  function isPapuNoPhilosophy(id) {
    const perm = bannersList().find(b => b.tipo === 'permanente');
    return !!(perm && Array.isArray(perm.pool) && perm.pool.includes(id));
  }

  function playGainSfx() {
    try {
      if (window.SFX && typeof window.SFX.play === 'function') {
        window.SFX.play('gain');
        return;
      }
    } catch (_) { /* fallback abajo */ }
    try {
      const a = new Audio(encodeURI(GACHA_GAIN_SFX));
      a.volume = 0.85;
      a.play().catch(() => {});
    } catch (_) { /* sin sonido */ }
  }

  function mostrarResultados(r) {
    const devueltos = r.resultados.reduce((a, x) => a + (x.tickets || 0), 0);
    const icons = r.resultados.filter(x => x.faceIcon).length;
    $('col-msg').innerHTML = [
      r.ticketsGastados ? `Has gastado ${r.ticketsGastados} ${TK()} Tabula Rasa.` : '',
      devueltos ? `Los personajes repetidos se han convertido en +${devueltos} ${TK()} Tabula Rasa.` : '',
      icons ? `Has obtenido ${icons} Face Icon${icons > 1 ? 's' : ''}.` : ''
    ].filter(Boolean).join(' ');
    $('col-res').innerHTML = r.resultados.map(x => {
      // R / SR: solo Face Icon (no hay personaje)
      if (x.soloFaceIcon || !x.id) {
        const fi = x.faceIcon || x.rareza;
        return `<div class="col-item r-${esc(x.rareza)}" style="--c:${COLOR[x.rareza] || COLOR.R}">
          ${faceIconImg(fi)}
          <em>${esc(x.rareza)}</em>Face Icon ${esc(fi)}
          <br><span class="col-fi">${faceIconImg(fi, 'fi-sm')}+1 Face Icon</span></div>`;
      }
      const c = charById(x.id) || {};
      return `<div class="col-item r-${esc(x.rareza)}" style="--c:${COLOR[x.rareza] || COLOR.R}">
        ${c.img ? `<img src="${esc(c.img)}" alt="">` : ''}
        <em>★ SSR ★</em>${esc(c.name || x.id)}${x.convertido ? `<br>Repetido → <b>+${x.tickets} ${TK()}</b>` : x.duplicado ? '<br>(repetido)' : '<br>¡NUEVO!'}</div>`;
    }).join('');
    renderDetail();
  }

  function playGachaAnim(r, onDone) {
    const ssrs = r.resultados.filter(x => x.rareza === 'SSR' && x.id && !x.soloFaceIcon);
    const haySSR = ssrs.length > 0;
    const imgSrc = haySSR ? GACHA_PREMIO : GACHA_VACIO;

    let ov = document.getElementById('gacha-overlay');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.id = 'gacha-overlay';
    ov.className = 'gacha-overlay' + (haySSR ? ' win' : '');
    ov.innerHTML = `
      <div class="gacha-stage">
        <div class="gacha-rays" aria-hidden="true"></div>
        <video src="${esc(GACHA_VIDEO)}" playsinline preload="auto"></video>
        <img class="gacha-reveal" src="${esc(imgSrc)}" alt="${haySSR ? '¡Premio!' : 'Sin SSR'}">
        <div class="gacha-icon" aria-hidden="true"><img alt=""></div>
        <div class="gacha-char" aria-hidden="true"><img alt=""><div class="gacha-char-name"></div></div>
        <div class="gacha-flash" aria-hidden="true"></div>
      </div>
      <button type="button" class="gacha-skip">Saltar</button>
      <div class="gacha-hint">Toca para continuar</div>`;
    document.body.appendChild(ov);

    const video = ov.querySelector('video');
    const reveal = ov.querySelector('.gacha-reveal');
    const iconBox = ov.querySelector('.gacha-icon');
    const iconImg = iconBox.querySelector('img');
    const charBox = ov.querySelector('.gacha-char');
    const charImg = charBox.querySelector('img');
    const charName = charBox.querySelector('.gacha-char-name');
    const flash = ov.querySelector('.gacha-flash');
    const skipBtn = ov.querySelector('.gacha-skip');
    const hint = ov.querySelector('.gacha-hint');

    // Fases: video → premio/vacio → (si SSR) icono → personaje → done
    let fase = 'video';
    let ssrIndex = 0;
    let cerrado = false;
    let autoTimer = null;

    const clearAuto = () => { if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; } };
    const auto = (ms, fn) => { clearAuto(); autoTimer = setTimeout(fn, ms); };

    const flashBoom = () => {
      flash.classList.remove('boom');
      void flash.offsetWidth;
      flash.classList.add('boom');
    };

    const cerrar = () => {
      if (cerrado) return;
      cerrado = true;
      clearAuto();
      ov.classList.remove('on');
      try { video.pause(); } catch (_) {}
      setTimeout(() => {
        ov.remove();
        if (typeof onDone === 'function') onDone();
      }, 480);
    };

    const mostrarPersonaje = (ssr) => {
      fase = 'char';
      iconBox.classList.remove('show');
      const c = charById(ssr.id) || {};
      charImg.src = c.img || '';
      charImg.alt = c.name || ssr.id;
      charName.textContent = c.name || ssr.id;
      flashBoom();
      setTimeout(() => {
        charBox.classList.add('show');
        hint.classList.add('show');
        skipBtn.textContent = ssrIndex < ssrs.length - 1 ? 'Siguiente' : 'Continuar';
      }, 60);
      auto(3800, avanzar);
    };

    const mostrarIcono = (ssr) => {
      fase = 'icon';
      reveal.classList.add('hide');
      charBox.classList.remove('show');
      const pnp = isPapuNoPhilosophy(ssr.id);
      iconImg.src = pnp ? GACHA_ICON_PNP : GACHA_ICON_ANIME;
      iconImg.alt = pnp ? 'Papu no Philosophy' : 'Banner temporal';
      if (ssrIndex === 0) playGainSfx();
      flashBoom();
      setTimeout(() => {
        iconBox.classList.add('show');
        hint.classList.add('show');
        skipBtn.textContent = 'Continuar';
      }, 60);
      auto(2200, () => mostrarPersonaje(ssr));
    };

    const irAPremio = () => {
      if (fase !== 'video') return;
      fase = 'premio';
      video.classList.add('hide');
      flashBoom();
      setTimeout(() => {
        reveal.classList.add('show');
        hint.classList.add('show');
        skipBtn.textContent = 'Continuar';
      }, 80);
      if (haySSR) {
        auto(2800, () => {
          if (fase === 'premio') mostrarIcono(ssrs[0]);
        });
      } else {
        auto(3000, cerrar);
      }
    };

    const avanzar = () => {
      if (cerrado) return;
      if (fase === 'video') { irAPremio(); return; }
      if (fase === 'premio') {
        if (haySSR) mostrarIcono(ssrs[ssrIndex]);
        else cerrar();
        return;
      }
      if (fase === 'icon') {
        mostrarPersonaje(ssrs[ssrIndex]);
        return;
      }
      if (fase === 'char') {
        ssrIndex++;
        if (ssrIndex < ssrs.length) {
          charBox.classList.remove('show');
          setTimeout(() => mostrarIcono(ssrs[ssrIndex]), 200);
        } else {
          cerrar();
        }
      }
    };

    skipBtn.onclick = (e) => { e.stopPropagation(); avanzar(); };
    ov.onclick = (e) => {
      if (e.target === skipBtn) return;
      if (fase === 'premio' || fase === 'icon' || fase === 'char') avanzar();
    };

    requestAnimationFrame(() => ov.classList.add('on'));

    video.onended = () => irAPremio();
    video.onerror = () => irAPremio();
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        skipBtn.textContent = 'Reproducir';
        skipBtn.onclick = (e) => {
          e.stopPropagation();
          video.muted = false;
          video.play().then(() => {
            skipBtn.textContent = 'Saltar';
            skipBtn.onclick = (ev) => { ev.stopPropagation(); avanzar(); };
          }).catch(() => irAPremio());
        };
      });
    }
  }

  function pull(n) {
    const b = bannersList().find(x => x.id === bannerId);
    if (!b || !activo(b)) { $('col-msg').textContent = 'Este banner ya ha terminado.'; irHome(); return; }
    const r = C.tirar(bannerId, n);
    if (!r.ok) { $('col-msg').textContent = 'No tienes tiradas ni tickets Tabula Rasa suficientes.'; return; }

    playGachaAnim(r, () => mostrarResultados(r));
  }

  function open() {
    build();
    $('main-menu').style.display = 'none';
    $('coleccion-screen').style.display = 'flex';
    renderHome();
    if (!timer) timer = setInterval(tick, 1000);
  }
  function close() {
    cerrarProbabilidades();
    $('coleccion-screen').style.display = 'none';
    $('main-menu').style.display = 'flex';
    if (timer) { clearInterval(timer); timer = null; }
  }

  const gl = $('menu-glossary');
  if (gl && !$('menu-coleccion')) {
    const b = document.createElement('button');
    b.id = 'menu-coleccion';
    b.className = 'menu-btn glossary-btn';
    b.textContent = '🎴 Invocar personajes';
    b.onclick = open;
    gl.parentNode.insertBefore(b, gl);
  }
})();
