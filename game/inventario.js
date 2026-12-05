/* inventario.js — INVENTARIO DE CAJAS
   ---------------------------------------------------------------------------
   - Al TERMINAR una partida de batalla libre contra la IA (con o sin baneos)
     consigues una 📦 caja (imagen: personajes/caja.jpg).
   - Las cajas se guardan en el INVENTARIO (chip arriba a la derecha del menú).
   - Al abrir una caja desde el inventario te da entre 1 y 50 puntos de gloria
     (al azar) que se suman a tu perfil y te ayudan a subir de rango.
     Puedes abrirlas de una en una o todas de golpe.

   EMOTES: cada caja abierta tiene un 30% de dar además un emote nuevo
   (lo gestiona emotes.js con Emotes.rollChest). Se ven y equipan en
   Glosario > Emotes.

   MARCOS: cada caja abierta tiene además un 20 % de dar un marco de perfil
   (lo gestiona marcos.js con MARCOS.rollChest; se equipan desde el Perfil).

   TICKETS Tabula Rasa: cada caja tiene un 10 % de dar entre 5 y 10 tickets
   (Coleccion.agregarTickets, fuente 'cofre').
   Requiere marcos.js cargado ANTES de perfil.js en juego.html. Si falta,
   el inventario funciona igual, solo que sin marcos.

   NO dan caja: Historia, Desafío, Infierno, Torneo, PvP local ni Multijugador
   (solo cuenta la batalla libre "Jugador vs IA" y "Jugador vs IA con baneos").

   INSTALACIÓN (juego.html), justo DESPUÉS de perfil.js:
       <script src="inventario.js" defer></script>
   Además perfil.js debe ser la versión que suma la gloria de las cajas
   (función bonusGlory dentro de computePoints; viene incluida).

   Todo se guarda en localStorage ('batalla-inventario').

   CONVERTIR GLORIA EN MONEDAS (💱):
     - Solo se puede convertir la gloria SOBRANTE: la que ganaste con cajas y que
       está por encima del mínimo de tu rango actual. Nunca bajas de rango.
     - Tipo de cambio desfavorable a propósito (CONVERT_RATE gloria = 1 moneda),
       y en bloques (CONVERT_STEP). Sin tope diario. Los ajustes están abajo.

   DÓNDE AJUSTAR COSAS:
     - Imagen de la caja:           BOX_IMG
     - Mínimo / máximo de gloria:   GLORY_MIN / GLORY_MAX
     - Dar caja solo si ganas:      REQUIRE_WIN = true
   ------------------------------------------------------------------------- */
(function () {
  'use strict';

  if (typeof state === 'undefined' || typeof window.checkKO !== 'function') {
    console.warn('[inventario.js] Debe cargarse DESPUÉS de game.js y perfil.js.');
    return;
  }

  const BOX_IMG     = 'personajes/caja.jpg';
  const BOXES_FOLDER = 'items/boxes/';
  const KEY         = 'batalla-inventario';
  const GLORY_MIN   = 1;
  const GLORY_MAX   = 50;
  const REQUIRE_WIN = false;   // false: una caja por cada partida terminada (gana o pierdas)
  const HISTORY_MAX = 12;

  const SPECIAL_CHESTS = {
    coin_box: { name: 'Cofre de monedas', img: 'coin_box.png', desc: 'Solo monedas de la tienda.',
      rewards: [{ type: 'coins', min: 100, max: 250 }] },
    blue_box: { name: 'Cofre azul', img: 'blue_box.png', desc: 'Tickets y monedas.',
      rewards: [{ type: 'tickets', min: 2, max: 5 }, { type: 'coins', min: 30, max: 80, chance: 0.6 }] },
    green_box: { name: 'Cofre verde', img: 'green_box.png', desc: 'Gloria y tickets.',
      rewards: [{ type: 'glory', min: 20, max: 45 }, { type: 'tickets', min: 1, max: 3, chance: 0.7 }] },
    grey_box: { name: 'Cofre gris', img: 'grey_box.png', desc: 'Recompensas básicas.',
      rewards: [{ type: 'glory', min: 5, max: 20 }, { type: 'coins', min: 10, max: 40, chance: 0.5 }] },
    black_gift_box: { name: 'Regalo oscuro', img: 'black_gift_box.png', desc: 'Arena, tickets o monedas.',
      rewards: [{ type: 'arena', min: 15, max: 40, chance: 0.45 }, { type: 'tickets', min: 3, max: 8, chance: 0.4 }, { type: 'coins', min: 80, max: 180, chance: 0.5 }] },
    white_gift_box: { name: 'Regalo blanco', img: 'white_gift_box.png', desc: 'Gloria, monedas y tickets.',
      rewards: [{ type: 'glory', min: 15, max: 35 }, { type: 'coins', min: 40, max: 100 }, { type: 'tickets', min: 1, max: 4, chance: 0.55 }] },
    daily_box: { name: 'Cofre diario', img: 'daily_box.png', desc: 'Recompensa ligera.',
      rewards: [{ type: 'coins', min: 25, max: 60 }, { type: 'tickets', min: 1, max: 2, chance: 0.5 }, { type: 'glory', min: 8, max: 18, chance: 0.4 }] },
    novice_box: { name: 'Cofre novato', img: 'novice_box.png', desc: 'Monedas y tickets para empezar.',
      rewards: [{ type: 'coins', min: 50, max: 120 }, { type: 'tickets', min: 2, max: 4 }] },
    item_box: { name: 'Cofre de objetos', img: 'item_box.png', desc: 'Marcos, emotes o monedas.',
      rewards: [{ type: 'frame', chance: 0.55 }, { type: 'emote', chance: 0.35 }, { type: 'coins', min: 20, max: 60, chance: 0.5 }] },
    sheen_item_box: { name: 'Cofre reluciente', img: 'sheen_item_box.png', desc: 'Tickets, arena y marcos.',
      rewards: [{ type: 'tickets', min: 3, max: 7 }, { type: 'arena', min: 10, max: 25, chance: 0.5 }, { type: 'frame', chance: 0.4 }] },
    costume_box: { name: 'Cofre de disfraces', img: 'costume_box.png', desc: 'Elige 1 skin entre 3.',
      mode: 'choose_skin', skinCount: 3, allow: null },
    big_costume_box: { name: 'Gran cofre de disfraces', img: 'big_costume_box.png', desc: 'Elige 1 skin épica/legendaria/evento entre 3.',
      mode: 'choose_skin', skinCount: 3, allow: ['epic', 'legend', 'event'] }
  };

  /* Conversión de gloria sobrante en monedas de la tienda */
  const CONVERT_RATE      = 2;     // gloria necesaria para 1 moneda (2 -> 10 gloria = 5 monedas)
  const CONVERT_STEP      = 10;    // se convierte en bloques de esta cantidad de gloria

  /* ---------------- utilidades ---------------- */
  const byId = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const fmt = n => Number(n || 0).toLocaleString('es-ES');
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const roll = () => GLORY_MIN + Math.floor(Math.random() * (GLORY_MAX - GLORY_MIN + 1));

  function ago(ts) {
    if (!ts) return '';
    const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (s < 60) return 'hace un momento';
    const m = Math.floor(s / 60);
    if (m < 60) return `hace ${m} min`;
    const h = Math.floor(m / 60);
    return h < 24 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} d`;
  }

  /* ---------------- datos guardados ---------------- */
  function load() {
    let d = {};
    try { d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { d = {}; }
    const n = v => Math.max(0, Math.min(1e9, Math.floor(Number(v)) || 0));
    const chests = {};
    if (d.chests && typeof d.chests === 'object') {
      Object.keys(d.chests).forEach(k => {
        const v = Math.max(0, Math.min(1e6, Math.floor(Number(d.chests[k]) || 0)));
        if (v > 0) chests[k] = v;
      });
    }
    return {
      boxes: n(d.boxes),      // cajas de gloria
      chests,                 // cofres especiales
      earned: n(d.earned),    // cajas conseguidas en total
      opened: n(d.opened),    // cajas abiertas
      total: n(d.total),      // gloria total ganada con cajas
      best: n(d.best),        // mejor caja
      spent: n(d.spent),      // gloria de cajas ya convertida en monedas
      history: (Array.isArray(d.history) ? d.history : []).slice(0, HISTORY_MAX)
        .map(h => ({ pts: n(h && h.pts), at: Number(h && h.at) || 0 }))
    };
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* modo privado */ } }

  /* Gloria extra que suma perfil.js a los puntos del jugador. */
  const bonusGlory = () => { const d = load(); return Math.max(0, d.total - d.spent); };

  /* ---------------- gloria → monedas ---------------- */
  /* Cuánta gloria se puede convertir ahora mismo (sin bajar del mínimo del rango actual) */
  function convertInfo() {
    S = load();
    const available = Math.max(0, S.total - S.spent);          // gloria de cajas aún no gastada
    const sp = snap();
    const surplus = sp && sp.rank && typeof sp.rank.min === 'number' ? Math.max(0, sp.points - sp.rank.min) : 0;
    const raw = Math.min(available, surplus);
    return { max: Math.floor(raw / CONVERT_STEP) * CONVERT_STEP, available, surplus };
  }

  function convertGlory(amount) {
    if (!window.SKINS || typeof window.SKINS.addCoins !== 'function') return { ok: false, msg: 'La tienda no está disponible.' };
    amount = Math.floor(Number(amount)) || 0;
    const info = convertInfo();
    if (amount < CONVERT_STEP || amount % CONVERT_STEP) return { ok: false, msg: `Se convierte de ${CONVERT_STEP} en ${CONVERT_STEP} puntos de gloria.` };
    if (amount > info.max) return { ok: false, msg: info.max ? `Ahora mismo solo puedes convertir ${info.max} de gloria.` : 'No tienes gloria sobrante para convertir ahora mismo.' };
    const coins = Math.floor(amount / CONVERT_RATE);
    S = load();
    S.spent += amount;
    save();
    window.SKINS.addCoins(coins);
    refreshChip();
    return { ok: true, msg: `💱 Has convertido ${fmt(amount)} de gloria en ${fmt(coins)} monedas.` };
  }

  /* ---------------- conseguir cajas (fin de partida vs IA) ---------------- */
  function award(win) {
    if (REQUIRE_WIN && !win) return;
    S = load();
    S.boxes++; S.earned++;
    save();
    refreshChip();
    showToast(win);
  }

  function installHook() {
    const _ko = window.checkKO;
    if (typeof _ko !== 'function' || _ko.__inventario) return;
    const wrapped = function () {
      const before = state.phase;
      const res = _ko.apply(this, arguments);
      try {
        // Solo batalla libre vs IA: Historia, Desafío, Infierno y Torneo activan storyMode;
        // el PvP y el Multijugador usan otro state.mode.
        if (res && before !== 'ended' && state.phase === 'ended' && !state.storyMode && state.mode === 'pve') {
          award(!state.teams.p1.every(c => c.hp <= 0));
        }
      } catch (e) { /* el inventario nunca debe romper el combate */ }
      return res;
    };
    wrapped.__inventario = true;
    window.checkKO = wrapped;
  }

  /* ---------------- estilos ---------------- */
  function injectStyles() {
    if (byId('inventario-styles')) return;
    const st = document.createElement('style');
    st.id = 'inventario-styles';
    st.textContent = `
    /* ---------- Chip del menú ---------- */
    .inv-chip{position:absolute;top:18px;right:18px;z-index:3;display:flex;align-items:center;gap:11px;padding:7px 18px 7px 7px;
      border:1px solid rgba(251,146,60,.5);border-radius:99px;cursor:pointer;color:#fff;font:inherit;text-align:left;
      background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.02)),rgba(9,18,38,.86);backdrop-filter:blur(14px);
      box-shadow:0 12px 30px rgba(0,0,0,.45),0 0 26px rgba(251,146,60,.16);transition:transform .15s,box-shadow .15s,filter .15s}
    .inv-chip:hover{transform:translateY(-2px);filter:brightness(1.1);box-shadow:0 16px 36px rgba(0,0,0,.5),0 0 34px rgba(251,146,60,.32)}
    .inv-chip-ic{position:relative;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:14px;flex:0 0 auto;font-size:22px;
      background:#1a1208;box-shadow:0 0 0 2px rgba(251,146,60,.85),0 0 14px rgba(251,146,60,.4)}
    .inv-chip-ic img{width:100%;height:100%;object-fit:cover;border-radius:14px}
    .inv-chip-txt{display:flex;flex-direction:column;line-height:1.2}
    .inv-chip-txt b{font-size:14px}
    .inv-chip-txt small{font-size:11px;color:#fdba74;font-weight:700}
    .inv-badge{position:absolute;top:-6px;right:-6px;min-width:22px;height:22px;padding:0 6px;display:flex;align-items:center;justify-content:center;border-radius:99px;
      font-size:12px;font-weight:800;color:#fff;background:linear-gradient(180deg,#f87171,#dc2626);border:2px solid #09122a;box-shadow:0 4px 12px rgba(220,38,38,.5)}
    .inv-chip.has .inv-badge{animation:inv-beat 1.6s ease-in-out infinite}
    .inv-chip:not(.has) .inv-badge{display:none}
    @media (max-width:600px){.inv-chip{top:10px;right:10px;padding:5px}.inv-chip-txt{display:none}}

    /* ---------- Pantalla ---------- */
    .inv-skin-pick{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;width:100%;margin-top:12px}
    .inv-skin-opt{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px;border-radius:14px;cursor:pointer;
      border:1px solid var(--c,#fbbf24);background:rgba(15,23,42,.85);color:#e2e8f0;font:inherit}
    .inv-skin-opt:hover{transform:translateY(-2px)}
    .inv-skin-opt img{width:72px;height:72px;object-fit:cover;border-radius:12px}
    .inv-skin-opt b{font-size:12px}
    .inv-skin-opt small{font-size:10px;color:#94a3b8}
    .inv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;width:100%}
    .inv-card{display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 12px;border-radius:16px;text-align:center;
      background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.015)),#0f1020;border:1px solid rgba(255,255,255,.1);cursor:default}
    .inv-card.clickable{cursor:pointer}
    .inv-card.clickable:hover{border-color:rgba(251,146,60,.55);box-shadow:0 0 0 1px rgba(251,146,60,.2)}
    .inv-card img,.inv-card .inv-card-ico{width:72px;height:72px;object-fit:contain;border-radius:14px;background:rgba(0,0,0,.25)}
    .inv-card .inv-card-ico{display:flex;align-items:center;justify-content:center;font-size:36px}
    .inv-card b{font-size:14px;color:#f8fafc}
    .inv-card small{font-size:11px;color:#94a3b8;line-height:1.3}
    .inv-card .qty{font-size:18px;font-weight:900;color:#fdba74}
    .inv-frames{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;width:100%}
    .inv-frame{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px;border-radius:14px;
      background:rgba(15,23,42,.7);border:1px solid rgba(148,163,184,.18);text-align:center}
    .inv-frame.owned{border-color:rgba(74,222,128,.45)}
    .inv-frame.locked{opacity:.45;filter:grayscale(.4)}
    .inv-frame img{width:64px;height:64px;object-fit:contain;border-radius:12px;background:#0b1220}
    .inv-frame b{font-size:12px;color:#e2e8f0}
    .inv-frame small{font-size:10px;color:#94a3b8}
    .inv-box-panel{margin-top:8px}
    .inv-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 14px}
    .inv-tab{flex:1 1 120px;padding:10px 12px;border-radius:14px;border:1px solid rgba(148,163,184,.22);background:rgba(15,23,42,.65);color:#e2e8f0;font:700 13px/1.2 system-ui,sans-serif;cursor:pointer}
    .inv-tab:hover{border-color:rgba(251,146,60,.45)}
    .inv-tab.on{border-color:rgba(251,146,60,.7);background:rgba(251,146,60,.12);box-shadow:0 0 0 1px rgba(251,146,60,.25)}
    .inv-tab small{display:block;margin-top:4px;font-weight:600;font-size:11px;color:#94a3b8}
    .inv-qty{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}
    .inv-qty input[type=number]{width:72px;padding:8px 10px;border-radius:10px;border:1px solid rgba(148,163,184,.3);background:rgba(2,8,20,.8);color:#f8fafc;font:700 14px/1 system-ui,sans-serif}
    .inv-qty .class-btn,.inv-qty .inv-primary{margin:0}
    .inv-shop-card{display:flex;flex-direction:column;gap:12px;align-items:flex-start;text-align:left}
    #inv-screen{position:fixed;inset:0;display:none;align-items:flex-start;justify-content:center;padding:24px 16px 40px;overflow:auto;z-index:127;color:#fff;
      background:radial-gradient(circle at 12% 0%,rgba(251,146,60,.16),transparent 34%),radial-gradient(circle at 88% 6%,rgba(251,191,36,.12),transparent 36%),
      radial-gradient(circle at 50% 100%,rgba(139,92,246,.14),transparent 40%),linear-gradient(180deg,#0d0a10,#150f14 55%,#05060a)}
    .inv-wrap{width:min(980px,100%);display:flex;flex-direction:column;gap:20px}
    .inv-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .inv-title{margin:0;font-size:clamp(22px,2.6vw,32px);font-weight:800;letter-spacing:-.02em;background:linear-gradient(90deg,#fff,#fed7aa,#fde68a);-webkit-background-clip:text;background-clip:text;color:transparent}
    .inv-h{display:flex;align-items:center;gap:10px;margin:2px 0 -6px;font-size:18px;font-weight:800}
    .inv-h::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(251,146,60,.5),transparent)}
    .inv-h small{font-weight:500;color:#a8957f;font-size:12px}
    .inv-panel{padding:18px 20px;border-radius:20px;border:1px solid rgba(255,255,255,.1);
      background:linear-gradient(135deg,rgba(255,255,255,.05),rgba(255,255,255,.012)),#0f1020;box-shadow:0 18px 44px rgba(0,0,0,.42)}
    .inv-hero{border-color:rgba(var(--rank-rgb,148,163,184),.45);box-shadow:0 18px 44px rgba(0,0,0,.42),0 0 50px rgba(var(--rank-rgb,148,163,184),.12)}
    .inv-hero .pf-rank-row{margin:0 0 10px}
    .inv-hint{margin-top:10px;color:#a8957f;font-size:12px;line-height:1.5}

    .inv-slot{display:flex;align-items:center;gap:22px;flex-wrap:wrap}
    .inv-box{position:relative;flex:0 0 auto;width:150px;height:150px;border-radius:22px;
      background:radial-gradient(circle at 50% 30%,rgba(251,146,60,.3),rgba(5,10,24,.9));border:1px solid rgba(251,146,60,.55);
      box-shadow:0 18px 40px rgba(0,0,0,.5),0 0 40px rgba(251,146,60,.2);animation:inv-float 3.4s ease-in-out infinite}
    .inv-box img{width:100%;height:100%;object-fit:cover;border-radius:21px;display:block}
    .inv-box-fb{display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:72px}
    .inv-count{position:absolute;right:-10px;bottom:-10px;padding:3px 13px;border-radius:99px;font-size:17px;font-weight:800;
      background:linear-gradient(180deg,#fdba74,#ea580c);color:#1a0d04;border:3px solid #0f1020;box-shadow:0 8px 18px rgba(0,0,0,.45)}
    .inv-slot-info{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:8px}
    .inv-slot-info b{font-size:20px}
    .inv-slot-info span{color:#c9b9a4;font-size:13px;line-height:1.5}
    .inv-btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:4px}
    .inv-primary{padding:11px 20px;border:0;border-radius:14px;cursor:pointer;font:inherit;font-weight:800;color:#1a0d04;
      background:linear-gradient(180deg,#fdba74,#f97316);box-shadow:0 8px 20px rgba(249,115,22,.35);transition:transform .15s,filter .15s}
    .inv-primary:hover{transform:translateY(-2px);filter:brightness(1.08)}
    .inv-empty{display:flex;align-items:center;gap:16px;padding:6px 2px;color:#a8957f}
    .inv-empty-ic{font-size:44px;opacity:.55}
    .inv-empty b{display:block;color:#e8dccb;margin-bottom:3px}

    .inv-conv{display:flex;flex-direction:column;gap:8px}
    .inv-conv b{font-size:18px}
    .inv-conv span{color:#c9b9a4;font-size:13px;line-height:1.5}
    .inv-conv-msg{min-height:18px;font-size:13px;color:#fcd34d}
    .inv-primary:disabled,.inv-conv .class-btn:disabled{opacity:.45;cursor:not-allowed;transform:none;filter:none}

    .inv-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px}
    .inv-tile{padding:14px 16px;border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.012)),#0f1020;border:1px solid rgba(255,255,255,.09)}
    .inv-tile b{display:block;font-size:26px;letter-spacing:-.02em;color:#fdba74}
    .inv-tile span{font-size:12px;color:#a8957f}
    .inv-hist{display:flex;flex-wrap:wrap;gap:8px}
    .inv-hist-item{display:flex;flex-direction:column;align-items:center;min-width:84px;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
    .inv-hist-item b{font-size:16px;color:#86efac}
    .inv-hist-item.top b{color:#fde047}
    .inv-hist-item small{font-size:10.5px;color:#a8957f}

    /* ---------- Ventana de apertura ---------- */
    .inv-modal{position:fixed;inset:0;z-index:150;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(1,5,15,.82);backdrop-filter:blur(10px);animation:inv-fade .18s}
    .inv-reveal{
      position:relative;width:min(440px,100%);max-height:min(92vh,720px);
      display:flex;flex-direction:column;align-items:stretch;gap:0;
      padding:0;text-align:center;border-radius:22px;overflow:hidden;
      border:1px solid rgba(251,146,60,.45);
      background:radial-gradient(circle at 50% 0%,rgba(251,146,60,.18),transparent 50%),#0d0f1f;
      box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 60px rgba(251,146,60,.14);animation:inv-pop .22s
    }
    .inv-reveal-body{overflow:auto;padding:20px 18px 12px;display:flex;flex-direction:column;align-items:center;gap:12px;flex:1;min-height:0}
    .inv-reveal-foot{flex:0 0 auto;padding:12px 16px 16px;border-top:1px solid rgba(148,163,184,.12);background:rgba(0,0,0,.25);display:flex;flex-direction:column;gap:10px;align-items:center}
    .inv-stage{position:relative;display:flex;align-items:center;justify-content:center;min-height:160px;width:100%}
    .inv-boxbtn{padding:0;border:0;background:none;cursor:pointer}
    .inv-boxbtn img,.inv-boxbtn .inv-box-fb{width:120px;height:120px;object-fit:contain;border-radius:16px}
    .inv-boxbtn.shake{animation:inv-shake .7s ease-in-out}
    .inv-prize{display:flex;flex-direction:column;align-items:center;gap:8px;width:100%;animation:inv-burst .5s cubic-bezier(.2,1.4,.4,1) both}
    .inv-plus{font-size:52px;font-weight:900;line-height:1;letter-spacing:-.03em;color:#fde047;text-shadow:0 0 28px rgba(251,191,36,.75)}
    .inv-prize > small{font-size:13px;color:#fed7aa}
    .inv-sum{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:100%;max-width:360px}
    .inv-sum > div{padding:8px 6px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(148,163,184,.15)}
    .inv-sum b{display:block;font-size:16px;font-weight:800;color:#f8fafc}
    .inv-sum span{display:block;margin-top:2px;font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#94a3b8}
    .inv-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;max-height:72px;overflow:auto;width:100%;padding:2px}
    .inv-chips i{font-style:normal;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:800;color:#86efac;background:rgba(74,222,128,.1);border:1px solid rgba(74,222,128,.35)}
    .inv-chips i.top{color:#fde047;background:rgba(251,191,36,.12);border-color:rgba(251,191,36,.5)}
    .inv-loot{width:100%;display:flex;flex-direction:column;gap:8px;margin-top:4px}
    .inv-loot-h{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8;text-align:left;width:100%;padding:0 2px}
    .inv-emotes{display:flex;flex-direction:column;gap:8px;width:100%}
    .inv-emote{display:flex;align-items:center;gap:10px;padding:8px 12px 8px 8px;border-radius:14px;text-align:left;width:100%;box-sizing:border-box;
      background:rgba(15,23,42,.7);border:1px solid rgba(148,163,184,.2)}
    .inv-emote img{width:44px;height:44px;object-fit:contain;border-radius:10px;background:rgba(255,255,255,.05);flex:0 0 auto}
    .inv-emote b{display:block;font-size:13px;color:#e2e8f0}
    .inv-emote small{display:block;font-size:11px;color:#94a3b8;margin-top:2px;line-height:1.3}
    .inv-ticket{border-color:rgba(251,191,36,.35)!important;background:rgba(251,191,36,.08)!important}
    .inv-ticket b{color:#fde68a}
    /* marcos / skins del describe() dentro del loot */
    .inv-loot .sk-bonus,.inv-loot [class*="frame"],.inv-prize .sk-bonus{width:100%!important;max-width:none!important;box-sizing:border-box}
    .inv-loot > *:not(.inv-loot-h){width:100%;box-sizing:border-box}

    .inv-msg{font-size:14px;color:#c9b9a4;min-height:20px}
    .inv-after{width:100%;max-width:400px;display:flex;flex-direction:column;gap:6px;animation:inv-fade .4s}
    .inv-after .pf-xp{max-width:none}
    .inv-up{font-weight:800;color:#fde047;font-size:15px;animation:inv-beat 1.2s ease-in-out 3}
    .inv-actions{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
    [hidden]{display:none!important}

    .inv-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:170;max-width:min(440px,92vw);display:flex;align-items:center;gap:14px;padding:12px 18px 12px 12px;cursor:pointer;
      border-radius:20px;background:rgba(9,18,38,.96);border:1px solid rgba(251,146,60,.6);box-shadow:0 14px 40px rgba(0,0,0,.55),0 0 30px rgba(251,146,60,.25);animation:inv-toast .4s cubic-bezier(.2,1.2,.4,1)}
    .inv-toast .inv-toast-box{width:54px;height:54px;border-radius:14px;overflow:hidden;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:28px;background:#1a1208}
    .inv-toast img{width:100%;height:100%;object-fit:cover}
    .inv-toast b{display:block;font-size:14px}
    .inv-toast small{display:block;margin-top:2px;font-size:12px;color:#c9b9a4;line-height:1.4}

    @keyframes inv-fade{from{opacity:0}to{opacity:1}}
    @keyframes inv-pop{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}
    @keyframes inv-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
    @keyframes inv-beat{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}
    @keyframes inv-shake{0%,100%{transform:rotate(0) scale(1)}20%{transform:rotate(-7deg) scale(1.04)}40%{transform:rotate(7deg) scale(1.07)}60%{transform:rotate(-5deg) scale(1.08)}80%{transform:rotate(5deg) scale(1.05)}}
    @keyframes inv-burst{0%{opacity:0;transform:scale(.3)}100%{opacity:1;transform:scale(1)}}
    @keyframes inv-toast{from{opacity:0;transform:translate(-50%,24px)}to{opacity:1;transform:translate(-50%,0)}}
    @media (prefers-reduced-motion:reduce){.inv-box,.inv-chip.has .inv-badge,.inv-boxbtn.shake,.inv-up,.inv-prize,.inv-emote,.inv-reveal,.inv-modal,.inv-toast{animation:none!important}}
    @media (max-width:560px){.inv-slot{justify-content:center;text-align:center}.inv-btns{justify-content:center}}
    `;
    document.head.appendChild(st);
  }

  /* ---------------- piezas ---------------- */
  function boxImg(cls) {
    return `<img src="${esc(BOX_IMG)}" alt="Caja" data-fb="📦" data-cls="inv-box-fb" class="${cls || ''}" decoding="async">`;
  }

  function wireFallbacks(root) {
    if (root.__invFb) return;
    root.__invFb = true;
    root.addEventListener('error', e => {
      const img = e.target;
      if (!img || img.tagName !== 'IMG' || !img.dataset.fb) return;
      const fb = document.createElement('div');
      fb.className = img.dataset.cls || '';
      fb.textContent = img.dataset.fb;
      img.replaceWith(fb);
    }, true);
  }

  function snap() {
    try { return window.PERFIL && typeof window.PERFIL.snapshot === 'function' ? window.PERFIL.snapshot() : null; }
    catch (e) { return null; }
  }

  /* ---------------- chip del menú ---------------- */
  function renderChip() {
    const menu = byId('main-menu');
    if (!menu) return;
    let chip = byId('inv-chip');
    if (!chip) {
      chip = document.createElement('button');
      chip.id = 'inv-chip';
      chip.className = 'inv-chip';
      chip.title = 'Abrir mi inventario';
      menu.appendChild(chip);
      chip.addEventListener('click', openInv);
      wireFallbacks(chip);
    }
    S = load();
    chip.classList.toggle('has', S.boxes > 0);
    chip.innerHTML = `
      <span class="inv-chip-ic">${boxImg()}<span class="inv-badge">${S.boxes > 99 ? '99+' : S.boxes}</span></span>
      <span class="inv-chip-txt"><b>Inventario</b><small>${S.boxes ? `${S.boxes} ${S.boxes === 1 ? 'caja' : 'cajas'} sin abrir` : 'Sin cajas'}</small></span>`;
  }
  function refreshChip() { try { renderChip(); } catch (e) { /* el menú aún no existe */ } }

  /* ---------------- aviso al conseguir una caja ---------------- */
  let toastT = null;
  function showToast(win) {
    const old = byId('inv-toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.id = 'inv-toast';
    t.className = 'inv-toast';
    t.innerHTML = `<span class="inv-toast-box">${boxImg()}</span>
      <div><b>🎁 ¡Has conseguido una caja!</b>
        <small>${win ? 'Premio por tu victoria.' : 'Premio por terminar la partida.'} Ábrela en «Inventario» (menú principal) para ganar gloria.</small></div>`;
    document.body.appendChild(t);
    wireFallbacks(t);
    t.addEventListener('click', () => t.remove());
    clearTimeout(toastT);
    toastT = setTimeout(() => { const x = byId('inv-toast'); if (x) x.remove(); }, 9000);
  }

  /* ---------------- pantalla del inventario ---------------- */
  const ui = { open: false, msg: '', tab: 'items', openQty: 1 };

  function injectMarkup() {
    if (byId('inv-screen')) return;
    const sc = document.createElement('div');
    sc.id = 'inv-screen';
    sc.innerHTML = '<div class="inv-wrap" id="inv-wrap"></div>';
    document.body.appendChild(sc);
    wireFallbacks(sc);
    sc.addEventListener('click', onClick);
    sc.addEventListener('change', ev => {
      if (ev.target && ev.target.id === 'inv-open-qty') {
        S = load();
        let n = Math.floor(Number(ev.target.value) || 1);
        n = Math.max(1, Math.min(Math.max(1, S.boxes), n));
        ui.openQty = n;
        ev.target.value = n;
        const openBtn = byId('inv-wrap') && byId('inv-wrap').querySelector('[data-act="openN"]');
        if (openBtn) openBtn.textContent = '🎁 Abrir ' + n;
      }
    });
  }

  function framesChanceHint() {
    return window.MARCOS && window.MARCOS.chance ? ` Además, cada caja tiene un ${Math.round(window.MARCOS.chance * 100)} % de dar un marco de perfil 🎖️.` : '';
  }

  function framesTile() {
    const M = window.MARCOS;
    if (!M || typeof M.list !== 'function') return '';
    try {
      const all = M.list().filter(f => f.active !== false || M.owns(f.id));
      const have = all.filter(f => M.owns(f.id)).length;
      return `<div class="inv-tile"><b>🎖️ ${have}/${all.length}</b><span>Marcos de perfil (equípalos en tu Perfil)</span></div>`;
    } catch (e) { return ''; }
  }

  function rankHTML(sp) {
    if (!sp) return '';
    const rk = sp.rank;
    return `<section class="inv-panel inv-hero" style="--rank-rgb:${esc(rk.rgb)}">
      <div class="pf-rank-row"><span class="pf-rank-badge">${esc(rk.icon)} ${esc(rk.name)}</span>
        <span class="pf-points"><b>${fmt(sp.points)}</b> puntos de gloria</span></div>
      <div class="pf-xp"><i style="width:${rk.pct}%"></i></div>
      <div class="pf-xp-label">${rk.nextMin ? `${fmt(sp.points)} / ${fmt(rk.nextMin)} para ser ${esc(rk.nextIcon)} ${esc(rk.nextName)}` : '¡Rango máximo!'}</div>
      <div class="inv-hint">Cada caja da entre ${GLORY_MIN} y ${GLORY_MAX} puntos de gloria. Además: 10 % de 5–10 tickets Tabula Rasa. Las ganas al terminar una partida contra la IA (con o sin baneos).${framesChanceHint()}</div>
    </section>`;
  }

  function claimableMisiones() {
    try {
      if (window.MISIONES && typeof window.MISIONES.claimable === 'function') return window.MISIONES.claimable() || 0;
      // fallback: contar desde DOM si no hay API pública
    } catch (e) { /* ok */ }
    return 0;
  }

  function renderScreen() {
    const wrap = byId('inv-wrap');
    if (!wrap) return;
    S = load();
    const sp = snap();
    const tab = ui.tab || 'items';
    const qty = Math.max(1, Math.min(S.boxes || 1, Math.floor(Number(ui.openQty) || 1)));
    ui.openQty = S.boxes ? qty : 1;
    const misN = claimableMisiones();

    const tabs = `
      <div class="inv-tabs" role="tablist">
        <button type="button" class="inv-tab${tab === 'items' ? ' on' : ''}" data-act="tab" data-tab="items">📦 Ítems<small>${S.boxes ? S.boxes + ' cajas' : 'Sin cajas'}</small></button>
        <button type="button" class="inv-tab${tab === 'misiones' ? ' on' : ''}" data-act="tab" data-tab="misiones">🎯 Misiones<small>${misN ? misN + ' por reclamar' : 'Progreso y premios'}</small></button>
        <button type="button" class="inv-tab${tab === 'tienda' ? ' on' : ''}" data-act="tab" data-tab="tienda">🛒 Tienda<small>${window.SKINS ? 'Skins · monedas · gloria' : 'No disponible'}</small></button>
      </div>`;

    let body = '';
    if (tab === 'items') {
      const tickets = (() => {
        try {
          if (window.Coleccion && typeof window.Coleccion.info === 'function') {
            return Number(window.Coleccion.info().ticketsTabulaRasa) || 0;
          }
        } catch (e) { /* ok */ }
        return 0;
      })();
      const coins = (() => {
        try { return window.SKINS && typeof window.SKINS.coins === 'function' ? Number(window.SKINS.coins()) || 0 : 0; }
        catch (e) { return 0; }
      })();
      const ticketIco = (() => {
        try { return window.Coleccion && typeof window.Coleccion.ticketImg === 'function' ? window.Coleccion.ticketImg() : '<img src="items/tabula_rasa.png" alt="🎟️" class="tr-ico">'; }
        catch (e) { return '<img src="items/tabula_rasa.png" alt="🎟️">'; }
      })();
      const coinIco = (() => {
        try { return window.SKINS && typeof window.SKINS.coinImg === 'function' ? window.SKINS.coinImg() : '🪙'; }
        catch (e) { return '🪙'; }
      })();

      const boxesCard = `<button type="button" class="inv-card clickable" data-act="focus-boxes" title="Abrir cajas">
          ${boxImg('inv-card-ico')}
          <b>Cajas de gloria</b>
          <div class="qty">×${S.boxes}</div>
          <small>${S.boxes ? 'Pulsa para abrir' : 'Sin cajas'}</small>
        </button>`;
      const ticketsCard = `<div class="inv-card">
          <div class="inv-card-ico">${ticketIco}</div>
          <b>Tickets Tabula Rasa</b>
          <div class="qty">${fmt(tickets)}</div>
          <small>Invocación de personajes</small>
        </div>`;
      const coinsCard = `<div class="inv-card">
          <div class="inv-card-ico">${coinIco}</div>
          <b>Monedas</b>
          <div class="qty">${fmt(coins)}</div>
          <small>Tienda de skins</small>
        </div>`;

      const arenaN = (() => {
        try { return window.SKINS && typeof window.SKINS.arena === 'function' ? Number(window.SKINS.arena()) || 0 : 0; }
        catch (e) { return 0; }
      })();
      const arenaIco = (() => {
        try { return window.SKINS && typeof window.SKINS.arenaImg === 'function' ? window.SKINS.arenaImg() : '<img src="items/arena_ticket.png" alt="🛡️">'; }
        catch (e) { return '<img src="items/arena_ticket.png" alt="🛡️">'; }
      })();
      const arenaCard = `<div class="inv-card">
          <div class="inv-card-ico">${arenaIco}</div>
          <b>Tickets de Arena</b>
          <div class="qty">${fmt(arenaN)}</div>
          <small>PvP online · canje en Tienda</small>
        </div>`;

      // Selector de apertura (solo si hay cajas)
      const openPanel = S.boxes ? `
        <div class="inv-h inv-box-panel">🎁 Abrir cajas</div>
        <section class="inv-panel">
          <div class="inv-slot">
            <div class="inv-box">${boxImg()}<span class="inv-count">×${S.boxes}</span></div>
            <div class="inv-slot-info">
              <b>¿Cuántas quieres abrir?</b>
              <span>Cada caja: ${GLORY_MIN}–${GLORY_MAX} gloria · 10% tickets${framesChanceHint()}</span>
              <div class="inv-qty">
                <label class="small" for="inv-open-qty">Cantidad</label>
                <input id="inv-open-qty" type="number" min="1" max="${S.boxes}" value="${ui.openQty}" data-act="qty">
                <button class="class-btn" data-act="qty-set" data-n="1">1</button>
                ${S.boxes >= 5 ? `<button class="class-btn" data-act="qty-set" data-n="5">5</button>` : ''}
                ${S.boxes >= 10 ? `<button class="class-btn" data-act="qty-set" data-n="10">10</button>` : ''}
                <button class="class-btn" data-act="qty-set" data-n="${S.boxes}">Todas</button>
                <button class="inv-primary" data-act="openN">🎁 Abrir ${ui.openQty}</button>
              </div>
            </div>
          </div>
        </section>` : '';

      // Marcos
      let framesGrid = '';
      try {
        const M = window.MARCOS;
        if (M && typeof M.list === 'function') {
          const all = M.list().filter(f => f.active !== false || M.owns(f.id));
          const owned = all.filter(f => M.owns(f.id));
          framesGrid = `
            <div class="inv-h">🎖️ Marcos <small>${owned.length}/${all.length}</small></div>
            <div class="inv-frames">${all.map(f => {
              const own = M.owns(f.id);
              const src = 'marcos/' + encodeURI(f.file || (f.id + '.png'));
              return `<div class="inv-frame ${own ? 'owned' : 'locked'}" title="${esc(f.name)}">
                <img src="${esc(src)}" alt="" loading="lazy" onerror="this.style.opacity=.3">
                <b>${esc(f.name)}</b>
                <small>${own ? 'Conseguido' : 'Bloqueado'} · ${esc(f.rarity || '')}</small>
              </div>`;
            }).join('')}</div>`;
        }
      } catch (e) { framesGrid = ''; }

      const hist = S.history.length
        ? `<div class="inv-h">🕘 Últimas aperturas</div>
           <div class="inv-hist">${S.history.map(h =>
             `<div class="inv-hist-item${h.pts >= 45 ? ' top' : ''}"><b>+${h.pts}</b><small>${esc(ago(h.at))}</small></div>`).join('')}</div>`
        : '';

      body = `
        <div class="inv-h">📦 Tu inventario</div>
        <div class="inv-grid">${boxesCard}${ticketsCard}${coinsCard}${arenaCard}${specialChestCardsHTML()}</div>
        ${openPanel}
        ${framesGrid}
        ${(window.MEDALLAS && typeof window.MEDALLAS.gridHTML === 'function') ? window.MEDALLAS.gridHTML() : ''}
        <div class="inv-tiles" style="margin-top:14px">
          <div class="inv-tile"><b>${fmt(S.opened)}</b><span>Cajas abiertas</span></div>
          <div class="inv-tile"><b>+${fmt(S.total)}</b><span>Gloria de cajas</span></div>
          <div class="inv-tile"><b>${S.best ? '+' + S.best : '—'}</b><span>Mejor caja</span></div>
        </div>
        ${hist}`;
        } else if (tab === 'misiones') {
      body = `
        <div class="inv-h">🎯 Misiones</div>
        <section class="inv-panel">
          <div class="inv-hint" style="margin-bottom:10px">Elige hasta 3 misiones, completa objetivos en combate y reclama aquí las recompensas.</div>
          <div id="mis-host"></div>
        </section>`;
    } else {
      const ci = convertInfo();
      body = `
        <div class="inv-h">🛒 Tienda y cambio</div>
        <section class="inv-panel inv-shop-card">
          <b>Tienda de skins y monedas</b>
          <span class="inv-hint">Compra skins y gestiona monedas. ${window.SKINS ? `Saldo: <b style="color:#fde047">${window.SKINS.coinImg()} ${fmt(window.SKINS.coins())}</b>` : 'La tienda no está cargada.'}</span>
          ${window.SKINS ? `<button class="inv-primary" data-act="shop">🛒 Abrir tienda</button>` : ''}
        </section>
        ${window.SKINS ? `
        <div class="inv-h">💱 Gloria → monedas <small>${CONVERT_RATE} gloria = 1 moneda</small></div>
        <section class="inv-panel inv-conv">
          <b>Convertir gloria sobrante</b>
          <span>Solo la gloria por encima del mínimo de tu rango. Nunca bajas de rango.</span>
          <span>Convertible: <b style="color:#fdba74">${fmt(ci.max)}</b> → ${window.SKINS.coinImg()} <b style="color:#fde047">${fmt(Math.floor(ci.max / CONVERT_RATE))}</b></span>
          <div class="inv-btns">
            <button class="class-btn" data-act="conv" data-amt="${CONVERT_STEP}" ${ci.max >= CONVERT_STEP ? '' : 'disabled'}>Convertir ${CONVERT_STEP}</button>
            <button class="inv-primary" data-act="conv" data-amt="${ci.max}" ${ci.max >= CONVERT_STEP ? '' : 'disabled'}>💱 Convertir todo</button>
          </div>
          <div class="inv-conv-msg">${esc(ui.msg)}</div>
        </section>` : ''}
        ${rankHTML(sp)}`;
    }

    wrap.innerHTML = `
      <div class="inv-top">
        <h2 class="inv-title">🎒 Inventario</h2>
        <div class="inv-btns">
          <button class="class-btn" data-act="back">⬅ Volver al menú</button>
        </div>
      </div>
      ${tabs}
      ${body}`;

    // Montar sección de misiones si aplica
    if (tab === 'misiones') {
      try {
        if (window.MISIONES && typeof window.MISIONES.renderInto === 'function') {
          window.MISIONES.renderInto(byId('mis-host'));
        } else if (window.MISIONES && typeof window.MISIONES.refresh === 'function') {
          window.MISIONES.refresh();
        }
      } catch (e) { /* ok */ }
    }
  }

  function onClick(ev) {
    const qtyInput = ev.target.closest('#inv-open-qty');
    if (qtyInput && ev.type === 'click') return;
    const b = ev.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'back') closeInv();
    else if (act === 'tab') { ui.tab = b.dataset.tab || 'items'; ui.msg = ''; renderScreen(); }
    else if (act === 'focus-boxes') { ui.tab = 'items'; renderScreen(); const panel = byId('inv-open-qty'); if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (act === 'shop') { if (window.SKINS) window.SKINS.open(); }
    else if (act === 'conv') { ui.msg = convertGlory(b.dataset.amt).msg; renderScreen(); }
    else if (act === 'open1') openBoxes(1);
    else if (act === 'openAll') openBoxes(Infinity);
    else if (act === 'open-special') { openSpecialChest(b.dataset.chest); }
    else if (act === 'pick-skin') { finishSkinPick(b.dataset.sid); }
    else if (act === 'openN') {
      const input = byId('inv-open-qty');
      let n = input ? Math.floor(Number(input.value) || 1) : ui.openQty;
      n = Math.max(1, Math.min(S.boxes, n));
      openBoxes(n);
    }
    else if (act === 'qty-set') {
      const n = Math.max(1, Math.min(S.boxes, Math.floor(Number(b.dataset.n) || 1)));
      ui.openQty = n;
      const input = byId('inv-open-qty');
      if (input) input.value = n;
      // actualizar texto del botón abrir
      const openBtn = byId('inv-wrap') && byId('inv-wrap').querySelector('[data-act="openN"]');
      if (openBtn) openBtn.textContent = '🎁 Abrir ' + n;
    }
    else if (act === 'close') closeReveal();
    else if (act === 'reveal') doReveal();
  }

  function openInv() {
    byId('main-menu').style.display = 'none';
    ui.open = true; ui.msg = '';
    if (!ui.tab) ui.tab = 'items';
    const sc = byId('inv-screen');
    sc.style.display = 'flex';
    sc.scrollTop = 0;
    renderScreen();
  }

  function closeInv() {
    closeReveal();
    ui.open = false;
    byId('inv-screen').style.display = 'none';
    byId('main-menu').style.display = 'flex';   // perfil.js refresca su chip al ver este cambio
    renderChip();
  }

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !ui.open) return;
    const shop = byId('sk-screen');
    if (shop && shop.style.display === 'flex') return;         // la Tienda (encima) gestiona su propio Escape
    if (byId('inv-modal')) closeReveal(); else closeInv();
  });

  /* ---------------- abrir cajas ---------------- */
  let revealT = null, revealData = null;


  function specialChestCount() {
    S = load();
    return Object.keys(S.chests || {}).reduce((a, k) => a + (S.chests[k] || 0), 0);
  }

  function chestImg(type) {
    const def = SPECIAL_CHESTS[type];
    const src = def ? (BOXES_FOLDER + def.img) : BOX_IMG;
    return `<img src="${esc(src)}" alt="" class="inv-card-ico" decoding="async" onerror="this.style.opacity=.3">`;
  }

  function applyRewardLine(line, bag) {
    if (!line) return;
    if (line.chance != null && Math.random() >= line.chance) return;
    const rnd = (a, b) => a + Math.floor(Math.random() * ((b || a) - a + 1));
    if (line.type === 'coins') {
      const n = rnd(line.min || 1, line.max || line.min || 1);
      if (window.SKINS && window.SKINS.addCoins) window.SKINS.addCoins(n);
      bag.coins = (bag.coins || 0) + n;
    } else if (line.type === 'tickets') {
      const n = rnd(line.min || 1, line.max || line.min || 1);
      if (window.Coleccion && window.Coleccion.agregarTickets) {
        bag.tickets = (bag.tickets || 0) + (window.Coleccion.agregarTickets(n, 'cofre') || n);
      }
    } else if (line.type === 'glory') {
      const n = rnd(line.min || 1, line.max || line.min || 1);
      S = load(); S.total += n; if (n > S.best) S.best = n; save();
      bag.glory = (bag.glory || 0) + n;
    } else if (line.type === 'arena') {
      const n = rnd(line.min || 1, line.max || line.min || 1);
      if (window.SKINS && window.SKINS.addArena) window.SKINS.addArena(n);
      bag.arena = (bag.arena || 0) + n;
    } else if (line.type === 'frame') {
      try {
        if (window.MARCOS && window.MARCOS.rollChest) {
          bag.frames = (bag.frames || []).concat(window.MARCOS.rollChest(1) || []);
        }
      } catch (e) { /* ok */ }
    } else if (line.type === 'emote') {
      try {
        if (window.Emotes && window.Emotes.rollChest) {
          bag.emotes = (bag.emotes || []).concat(window.Emotes.rollChest(1) || []);
        }
      } catch (e) { /* ok */ }
    } else if (line.type === 'skin') {
      try {
        if (window.SKINS && window.SKINS.grantSkin) {
          const sk = window.SKINS.grantSkin(line.allow || null);
          if (sk) bag.skins = (bag.skins || []).concat([sk]);
          else if (window.SKINS.addCoins) { window.SKINS.addCoins(40); bag.coins = (bag.coins || 0) + 40; }
        }
      } catch (e) { /* ok */ }
    }
  }

  function describeBag(bag) {
    const parts = [];
    if (bag.glory) parts.push('+' + bag.glory + ' gloria');
    if (bag.coins) parts.push('+' + bag.coins + ' monedas');
    if (bag.tickets) parts.push('+' + bag.tickets + ' tickets');
    if (bag.arena) parts.push('+' + bag.arena + ' Arena');
    (bag.skins || []).forEach(s => parts.push('🎨 ' + s.name));
    if ((bag.frames || []).length) parts.push('🎖️ ' + bag.frames.length + ' marco(s)');
    if ((bag.emotes || []).length) parts.push('😀 ' + bag.emotes.length + ' emote(s)');
    return parts.join(' · ') || 'Sin recompensas';
  }

  function openSpecialChest(type) {
    const def = SPECIAL_CHESTS[type];
    if (!def) return;
    S = load();
    if (!(S.chests && S.chests[type] > 0)) return;
    S.chests[type]--;
    if (S.chests[type] <= 0) delete S.chests[type];
    S.opened = (S.opened || 0) + 1;
    save();

    if (def.mode === 'choose_skin') {
      const opts = (window.SKINS && window.SKINS.peekSkins)
        ? window.SKINS.peekSkins(def.skinCount || 3, def.allow || null) : [];
      if (!opts.length) {
        if (window.SKINS && window.SKINS.addCoins) window.SKINS.addCoins(80);
        showSpecialReveal(def, { coins: 80, note: 'Sin skins nuevas disponibles · +80 monedas' });
        return;
      }
      showSkinChoice(def, type, opts);
      return;
    }
    const bag = {};
    (def.rewards || []).forEach(line => applyRewardLine(line, bag));
    showSpecialReveal(def, bag);
  }

  function showSkinChoice(def, type, opts) {
    closeReveal();
    const m = document.createElement('div');
    m.id = 'inv-modal';
    m.className = 'inv-modal';
    m.innerHTML = `
      <div class="inv-reveal" role="dialog" aria-modal="true">
        <div class="inv-reveal-body">
          <div class="inv-prize">
            <div class="inv-plus" style="font-size:28px">Elige una skin</div>
            <small>${esc(def.name)}</small>
            <div class="inv-skin-pick">${opts.map(s => `
              <button type="button" class="inv-skin-opt" data-act="pick-skin" data-sid="${esc(s.id)}" style="--c:${esc(s.rarityColor || '#fbbf24')}">
                <img src="${esc(s.img)}" alt="" onerror="this.style.opacity=.3">
                <b>${esc(s.name)}</b>
                <small>${esc(s.rarityLabel || s.rarity || '')}</small>
              </button>`).join('')}</div>
          </div>
        </div>
        <div class="inv-reveal-foot">
          <div class="inv-actions" hidden></div>
        </div>
      </div>`;
    byId('inv-screen').appendChild(m);
  }

  function finishSkinPick(skinId) {
    let sk = null;
    try { if (window.SKINS && window.SKINS.grantSkinId) sk = window.SKINS.grantSkinId(skinId); } catch (e) {}
    closeReveal();
    const bag = sk ? { skins: [sk] } : { coins: 50 };
    if (!sk && window.SKINS && window.SKINS.addCoins) window.SKINS.addCoins(50);
    showSpecialReveal({ name: 'Disfraz obtenido' }, bag);
  }

  function showSpecialReveal(def, bag) {
    closeReveal();
    const m = document.createElement('div');
    m.id = 'inv-modal';
    m.className = 'inv-modal';
    const skinsHtml = (bag.skins || []).map(s =>
      `<div class="inv-emote"><img src="${esc(s.img)}" alt=""><span><b>🎨 ${esc(s.name)}</b><small>${esc(s.rarityLabel || '')}</small></span></div>`
    ).join('');
    m.innerHTML = `
      <div class="inv-reveal" role="dialog" aria-modal="true">
        <div class="inv-reveal-body">
          <div class="inv-prize">
            <div class="inv-plus" style="font-size:30px">🎁 ${esc(def.name || 'Cofre')}</div>
            <small>${esc(describeBag(bag))}</small>
            ${bag.note ? `<small>${esc(bag.note)}</small>` : ''}
            ${skinsHtml}
            ${typeof framesHTML === 'function' ? framesHTML(bag.frames) : ''}
            ${typeof emotesHTML === 'function' ? emotesHTML(bag.emotes) : ''}
          </div>
        </div>
        <div class="inv-reveal-foot">
          <div class="inv-actions"><button class="inv-primary" data-act="close">Cerrar</button></div>
        </div>
      </div>`;
    byId('inv-screen').appendChild(m);
    try { if (window.MEDALLAS && window.MEDALLAS.onChestOpened) window.MEDALLAS.onChestOpened(1); } catch (e) {}
    renderScreen();
  }

  function specialChestCardsHTML() {
    S = load();
    const ids = Object.keys(S.chests || {}).filter(id => S.chests[id] > 0 && SPECIAL_CHESTS[id]);
    if (!ids.length) return '';
    return ids.map(id => {
      const def = SPECIAL_CHESTS[id];
      return `<button type="button" class="inv-card clickable" data-act="open-special" data-chest="${esc(id)}" title="${esc(def.desc || '')}">
        ${chestImg(id)}
        <b>${esc(def.name)}</b>
        <div class="qty">×${S.chests[id]}</div>
        <small>Pulsa para abrir</small>
      </button>`;
    }).join('');
  }

  function openBoxes(want) {
    if (byId('inv-modal')) return;
    S = load();
    const n = Math.min(S.boxes, want === Infinity ? S.boxes : want);
    if (n < 1) { renderScreen(); return; }

    const before = snap();
    const results = [];
    for (let i = 0; i < n; i++) {
      const pts = roll();
      results.push(pts);
      S.boxes--; S.opened++; S.total += pts;
      if (pts > S.best) S.best = pts;
      S.history.unshift({ pts, at: Date.now() });
    }
    S.history = S.history.slice(0, HISTORY_MAX);
    save();                      // se guarda ya: cerrar la ventana a medias no pierde nada
    const after = snap();
    const bonus = window.SKINS ? window.SKINS.rollChest(n) : null;
    let emotes = [];
    try { emotes = window.Emotes && typeof window.Emotes.rollChest === 'function' ? window.Emotes.rollChest(n) : []; }
    catch (e) { emotes = []; }
    let frames = [];
    try { frames = window.MARCOS && typeof window.MARCOS.rollChest === 'function' ? window.MARCOS.rollChest(n) : []; }
    catch (e) { frames = []; }
    // 10 % por caja → entre 5 y 10 tickets Tabula Rasa
    let tickets = 0;
    try {
      for (let i = 0; i < n; i++) {
        if (Math.random() < 0.10) tickets += 5 + Math.floor(Math.random() * 6); // 5..10
      }
      if (tickets > 0 && window.Coleccion && typeof window.Coleccion.agregarTickets === 'function') {
        tickets = window.Coleccion.agregarTickets(tickets, 'cofre') || tickets;
      } else {
        tickets = 0;
      }
    } catch (e) { tickets = 0; }
    showReveal({ results, before, after, left: S.boxes, bonus, emotes, frames, tickets });
    try { if (window.MEDALLAS && typeof window.MEDALLAS.onChestOpened === 'function') window.MEDALLAS.onChestOpened(n); } catch (e) { /* ok */ }
  }

  function showReveal(d) {
    closeReveal();
    revealData = d;
    const many = d.results.length > 1;
    const rk = (d.after || d.before || {}).rank;
    const m = document.createElement('div');
    m.id = 'inv-modal';
    m.className = 'inv-modal';
    m.innerHTML = `
      <div class="inv-reveal" role="dialog" aria-modal="true" style="--rank-rgb:${rk ? esc(rk.rgb) : '251,146,60'}">
        <div class="inv-reveal-body">
          <div class="inv-stage" id="inv-stage">
            <button class="inv-boxbtn shake" id="inv-boxbtn" data-act="reveal" title="Pulsa para abrir">${boxImg()}</button>
          </div>
          <div class="inv-msg" id="inv-msg">${many ? `Abriendo ${d.results.length} cajas…` : 'Abriendo la caja…'}</div>
        </div>
        <div class="inv-reveal-foot">
          <div class="inv-after" id="inv-after" hidden></div>
          <div class="inv-actions" id="inv-actions" hidden></div>
        </div>
      </div>`;
    byId('inv-screen').appendChild(m);
    wireFallbacks(m);
    m.addEventListener('click', ev => { if (ev.target === m && byId('inv-actions') && !byId('inv-actions').hidden) closeReveal(); });
    revealT = setTimeout(doReveal, reduceMotion() ? 0 : 1300);
  }

  function countUp(el, to) {
    if (reduceMotion() || to <= 0) { el.textContent = to; return; }
    const t0 = performance.now(), dur = 700;
    const tick = t => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && el.isConnected) requestAnimationFrame(tick); else el.textContent = to;
    };
    el.textContent = 0;
    requestAnimationFrame(tick);
  }

  function emotesHTML(list) {
    if (!list || !list.length) return '';
    const folder = (window.Emotes && window.Emotes.folder) || 'emotes/';
    return `<div class="inv-emotes">${list.map(f => `<div class="inv-emote">
        <img src="${esc(folder + f)}" alt="" decoding="async">
        <span><b>😀 ¡Emote nuevo!</b><small>Equípalo en Glosario → Emotes</small></span></div>`).join('')}</div>`;
  }

  function framesHTML(list) {
    try { return list && list.length && window.MARCOS && typeof window.MARCOS.describe === 'function' ? window.MARCOS.describe(list) : ''; }
    catch (e) { return ''; }
  }

  function doReveal() {
    const d = revealData, stage = byId('inv-stage');
    if (!d || !stage || stage.dataset.done) return;
    stage.dataset.done = '1';
    clearTimeout(revealT);
    const total = d.results.reduce((a, b) => a + b, 0);
    const many = d.results.length > 1;
    const max = Math.max.apply(null, d.results);
    const min = Math.min.apply(null, d.results);
    const avg = Math.round(total / d.results.length);

    const skinsHtml = (window.SKINS && d.bonus && typeof window.SKINS.describeBonus === 'function')
      ? window.SKINS.describeBonus(d.bonus) : '';
    const framesHtml = framesHTML(d.frames);
    const emotesHtml = emotesHTML(d.emotes);
    const ticketsHtml = d.tickets
      ? `<div class="inv-emote inv-ticket"><span><b>🎟️ +${d.tickets} tickets Tabula Rasa</b><small>Listos para Invocar personajes</small></span></div>`
      : '';
    const hasLoot = !!(skinsHtml || framesHtml || emotesHtml || ticketsHtml);

    const sumHtml = many ? `
      <div class="inv-sum">
        <div><b>${d.results.length}</b><span>Cajas</span></div>
        <div><b>${avg}</b><span>Media</span></div>
        <div><b>${max}</b><span>Mejor</span></div>
      </div>
      <div class="inv-chips">${d.results.map(p => `<i${p === max && p >= 45 ? ' class="top"' : ''}>+${p}</i>`).join('')}</div>
    ` : '';

    stage.innerHTML = `<div class="inv-prize">
      <div class="inv-plus">+<span id="inv-num">0</span></div>
      <small>puntos de gloria${many ? ` · ${d.results.length} cajas` : ''}</small>
      ${sumHtml}
      ${hasLoot ? `<div class="inv-loot">
        <div class="inv-loot-h">Recompensas extra</div>
        ${skinsHtml || ''}
        ${framesHtml || ''}
        ${emotesHtml || ''}
        ${ticketsHtml || ''}
      </div>` : ''}
    </div>`;
    countUp(byId('inv-num'), total);
    const msg = byId('inv-msg');
    if (msg) {
      msg.textContent = many
        ? (max >= 45 ? `¡Buena racha! Mejor caja +${max}` : `Media +${avg} · mejor +${max} · peor +${min}`)
        : (total >= 45 ? '¡Caja de oro! 🌟' : (total <= 5 ? 'Mala suerte… la próxima será mejor.' : ''));
    }

    const after = byId('inv-after');
    const b = d.before, a = d.after;
    if (a && after) {
      const up = b && b.rank.name !== a.rank.name;
      after.innerHTML = `
        <div class="pf-xp"><i id="inv-xp" style="width:${b ? b.rank.pct : a.rank.pct}%"></i></div>
        <div class="pf-xp-label">${a.rank.nextMin ? `${fmt(a.points)} / ${fmt(a.rank.nextMin)} para ser ${esc(a.rank.nextIcon)} ${esc(a.rank.nextName)}` : '¡Rango máximo!'}</div>
        ${up ? `<div class="inv-up">🎉 ¡Subes a ${esc(a.rank.icon)} ${esc(a.rank.name)}!</div>` : ''}`;
      after.hidden = false;
      const fill = byId('inv-xp');
      if (fill) requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = a.rank.pct + '%'; }));
    }

    const act = byId('inv-actions');
    if (act) {
      act.innerHTML = `${d.left > 0 ? `<button class="inv-primary" data-act="open1">🎁 Abrir otra (${d.left})</button>` : ''}
        <button class="class-btn" data-act="close">Cerrar</button>`;
      act.hidden = false;
    }
    renderScreen();
  }

  function closeReveal() {
    clearTimeout(revealT);
    revealData = null;
    const m = byId('inv-modal');
    if (m) m.remove();
    if (ui.open) renderScreen();
  }

  /* ---------------- arranque ---------------- */
  function init() {
    injectStyles();
    injectMarkup();
    installHook();
    renderChip();

    // El chip se refresca cada vez que se vuelve al menú
    const menu = byId('main-menu');
    if (menu && window.MutationObserver) {
      new MutationObserver(() => { if (menu.style.display !== 'none') refreshChip(); })
        .observe(menu, { attributes: true, attributeFilter: ['style'] });
    }
    if (!window.PERFIL || typeof window.PERFIL.snapshot !== 'function') {
      console.warn('[inventario.js] No se encontró perfil.js: las cajas se abrirán pero la gloria no se sumará al perfil.');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // Lo usa perfil.js (bonusGlory) y sirve para depurar desde la consola: INVENTARIO.add(3)
  window.INVENTARIO = {
    open: openInv,
    bonusGlory, convertGlory, convertInfo,
    add(n) { S = load(); S.boxes += Math.max(0, Math.floor(Number(n)) || 0); S.earned += Math.max(0, Math.floor(Number(n)) || 0); save(); refreshChip(); if (ui.open) renderScreen(); },
    addChest(type, n) {
      n = Math.max(0, Math.floor(Number(n)) || 0);
      if (!n || !SPECIAL_CHESTS[type]) return 0;
      S = load();
      if (!S.chests) S.chests = {};
      S.chests[type] = (S.chests[type] || 0) + n;
      S.earned += n;
      save(); refreshChip(); if (ui.open) renderScreen();
      return n;
    },
    chestTypes: () => Object.keys(SPECIAL_CHESTS).map(id => Object.assign({ id }, SPECIAL_CHESTS[id])),

    refresh() { S = load(); refreshChip(); if (ui.open) renderScreen(); },
    load
  };
})();
