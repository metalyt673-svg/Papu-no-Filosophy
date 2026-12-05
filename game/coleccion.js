/* coleccion.js — colección, banners, pity y reglas por modo.
 * Módulo independiente: no toca game.js ni el VS AI con baneos.
 *
 * Uso mínimo (en juego.html, antes de game.js):
 *   <script src="coleccion.js"></script>
 *   Coleccion.init({
 *     personajes: [{ id: 'insomna', nombre: 'Insomna', rareza: 'SSR' }, ...],
 *     banners: [
 *       { id: 'perm',  tipo: 'permanente', pool: ['id1','id2', ...] },
 *       { id: 'temp1', tipo: 'temporal', destacado: 'id9', permanenteId: 'perm' }
 *     ],
 *     starterIds: ['a','b','c','d','e']   // opcional (ver abajo)
 *   });
 */
(function (global) {
  'use strict';

  // ───────────── Configuración (ajustable) ─────────────
  const CONFIG = {
    storageKey: 'coleccion_v1',
    tiradasGratisIniciales: 10,
    tamanoEquipoInicial: 5,
    probabilidades: { SSR: 0.03, SR: 0.19 },    // R = 78 % (el resto)
    // Pity: SSR garantizado en la tirada 100 (sin contar la tirada anterior al último SSR).
    // 'blando' = tirada desde la que la probabilidad sube hasta el 100 % (null = sin pity blando).
    pity: { blando: null, duro: 100 },
    costeTirada: 1,                             // tickets «Tabula Rasa» por cada tirada (tras gastar las gratis)
    /* ── TICKETS «Tabula Rasa» ──────────────────────────────────────────────
       ÚNICAS fuentes permitidas (cualquier otra se rechaza en agregarTickets):
         mision       misiones reclamadas            (misiones.js)
         desafio      jefes del modo Desafío         (desafio.js)
         codigo       códigos promocionales          (codes.js / perfil.js)
         intercambio  duplicados sacados en banners  (aquí mismo)
         cofre        cajas del inventario (10 % por caja → 5–10 tickets)
       Historia, Infierno, Torneo y las recompensas generales NO dan tickets. */
    tickets: {
      fuentesPermitidas: ['mision', 'desafio', 'codigo', 'intercambio', 'cofre', 'arena'],
      mision: { porPunto: 0.5, min: 1, max: 4 },   // puntos de la misión = dificultad × objetivo
      desafio: {
        primeraVez: { 1: 5, 2: 8, 3: 12, tema: 6 },  // 1ª victoria de cada nivel (Normal/Difícil/Pesadilla/Equipo temático)
        repeticion: 1,                               // por cada victoria repetida…
        topeRepeticionesDia: 5                       // …y como máximo estos tickets de repetición al día
      },
      /* Duplicados: un personaje repetido NUNCA añade otra copia; se convierte solo en tickets.
         Equilibrio (simulado): conseguir un SSR cuesta de media ~32 tirada(s) con pity 100.
           · 10 tickets = ~31 % de ese coste: el duplicado recompensa sin trivializar el gacha
             (completar todos los SSR de un pool cuesta ~20 % menos tiradas).
           · Con la colección SSR completa devuelve ~0,32 tickets por tirada (< 1), así que
             no se puede encadenar tiradas gratis. Con ≥ 33 tickets sí habría bucle: no pases de ahí.
         SR y R repetidos no dan nada (ponles un valor pequeño si quieres que también sirvan). */
      duplicado: { SSR: 10, SR: 0, R: 0 }
    },
    /* ── FACE ICONS ─────────────────────────────────────────────────────────
       Todos los personajes son SSR. Las tiradas R y SR NO dan personaje:
       solo otorgan 1 Face Icon de esa rareza (item de canje por tickets).
       Se acumulan y se canjean por tickets Tabula Rasa (fuente 'intercambio').
       Canje (cada «canje» gasta `icons` y da `tickets`):
         R  necesita MÁS unidades por ticket que SR; SR da más recompensa con menos unidades.
       Equilibrio: por tirada salen ~0,78 iconos R y ~0,19 SR → ~0,12 tickets devueltos por tirada
       (junto a los SSR repetidos, ~0,44 < 1: no hay bucle de tiradas gratis).
       Los tickets NUNCA se compran con monedas: no existe ninguna vía de pago en monedas. */
    faceIcons: {
      cuando: 'siempre',
      canje: {
        R:  { icons: 20, tickets: 1 },    // 20 R  → 1 ticket   (0,05 tickets por icono)
        SR: { icons: 5,  tickets: 2 }     //  5 SR → 2 tickets  (0,40 tickets por icono)
      }
    },
    probSSRDestacado: 0.5,                      // banners temporales: 50 % destacado / 50 % resto del permanente
    pvpBaneosSoloUsables: false,                // PvP local: roster completo en baneos
    // Reglas por modo: 'todos' | 'desbloqueados' | 'consulta' | 'sin_cambios'
    modos: {
      historia:        'todos',
      infierno:        'desbloqueados',
      desafio:         'desbloqueados',
      pvp_local:       'todos',           // PvP local (con y sin baneos): roster completo
      cooperativo:     'desbloqueados',   // Cooperativo (online y «probar en solitario»): cada jugador usa su colección
      multijugador:    'desbloqueados',   // Multijugador online 1v1: solo personajes desbloqueados de TU colección
      team_builder:    'consulta',        // ver todo, sin imponer restricciones de selección
      vs_ai_baneos:    'sin_cambios',     // VS AI normal / con baneos: roster completo
      vs_competitivo:  'desbloqueados',   // Competitivo vs IA: solo personajes desbloqueados
      v4_coleccion:    'desbloqueados'    // 4v4 solo colección: solo personajes desbloqueados
    }
  };

  // ───────────── Estado ─────────────
  let personajes = [];           // [{id, nombre, rareza, ...}]
  let porId = {};
  let banners = {};              // id -> banner
  let enBanner = new Set();      // ids obtenibles en algún banner
  let estado = null;             // estado persistente
  let hooks = { onDuplicado: null };

  function estadoInicial() {
    return {
      desbloqueados: [],
      tiradasGratis: CONFIG.tiradasGratisIniciales,
      pity: {},                  // clave de pity -> contador desde el último SSR (ver clavePity)
      ticketsTabulaRasa: 0,      // moneda de las tiradas (ver CONFIG.tickets)
      ticketsPorFuente: {},      // estadística: total ganado por fuente
      faceIcons: { R: 0, SR: 0 },// Face Icons acumulados (se canjean por tickets)
      diario: { dia: '', desafioRepeticiones: 0 },   // tope diario de tickets por repetir jefes
      inicializado: false
    };
  }

  function cargar() {
    try {
      const raw = global.localStorage.getItem(CONFIG.storageKey);
      return raw ? Object.assign(estadoInicial(), JSON.parse(raw)) : estadoInicial();
    } catch (e) { return estadoInicial(); }
  }

  // Pity COMPARTIDO entre todos los banners temporales (clave 'temporal');
  // el banner permanente lleva su propio contador (clave = su id).
  const CLAVE_PITY_TEMPORAL = 'temporal';
  function clavePity(banner) { return banner.tipo === 'temporal' ? CLAVE_PITY_TEMPORAL : banner.id; }

  // Partidas guardadas antes del pity compartido: cada temporal tenía su contador.
  // Se fusionan en el compartido quedándonos con el mayor (no se pierde progreso).
  function migrarPity() {
    estado.pity = estado.pity || {};
    Object.values(banners).forEach(b => {
      if (b.tipo !== 'temporal' || b.id === CLAVE_PITY_TEMPORAL || !(b.id in estado.pity)) return;
      estado.pity[CLAVE_PITY_TEMPORAL] = Math.max(estado.pity[CLAVE_PITY_TEMPORAL] || 0, estado.pity[b.id] || 0);
      delete estado.pity[b.id];
    });
  }
  function guardar() {
    try { global.localStorage.setItem(CONFIG.storageKey, JSON.stringify(estado)); } catch (e) {}
  }

  // ───────────── Inicialización ─────────────
  function init(opts) {
    personajes = (opts.personajes || []).slice();
    porId = {};
    personajes.forEach(p => { porId[p.id] = p; });

    banners = {};
    enBanner = new Set();
    (opts.banners || []).forEach(b => { banners[b.id] = b; });

    // Un personaje es obtenible si está en un permanente o en el pool de un temporal.
    // Los temporales incluyen TODO el catálogo → todos son obtenibles vía temporal.
    Object.values(banners).forEach(b => {
      if (b.tipo === 'permanente') (b.pool || []).forEach(id => enBanner.add(id));
      if (b.tipo === 'temporal') personajes.forEach(p => enBanner.add(p.id));
    });

    if (opts.hooks) Object.assign(hooks, opts.hooks);

    estado = cargar();
    migrarPity();
    estado.ticketsPorFuente = estado.ticketsPorFuente || {};
    estado.faceIcons = Object.assign({ R: 0, SR: 0 }, estado.faceIcons);
    estado.diario = estado.diario || { dia: '', desafioRepeticiones: 0 };
    if (!estado.inicializado) {
      const starters = (opts.starterIds && opts.starterIds.length)
        ? opts.starterIds
        : starterPorDefecto();
      starters.forEach(id => { if (porId[id] && !estado.desbloqueados.includes(id)) estado.desbloqueados.push(id); });
      estado.inicializado = true;
      guardar();
    }
    return api;
  }

  // Si no pasas starterIds: primeros personajes del catálogo obtenible
  function starterPorDefecto() {
    return personajes
      .filter(p => enBanner.has(p.id))
      .slice(0, CONFIG.tamanoEquipoInicial)
      .map(p => p.id);
  }

  // ───────────── Consultas ─────────────
  function estaDesbloqueado(id) { return estado.desbloqueados.includes(id); }

  // Motivo de bloqueo: null si está desbloqueado
  function motivoBloqueo(id) {
    if (estaDesbloqueado(id)) return null;
    return enBanner.has(id) ? 'sin_conseguir' : 'sin_banner';
  }

  // Glosario: TODOS los personajes, con su candado si no están desbloqueados
  function glosario() {
    return personajes.map(p => Object.assign({}, p, {
      desbloqueado: estaDesbloqueado(p.id),
      candado: !estaDesbloqueado(p.id),
      motivoBloqueo: motivoBloqueo(p.id)
    }));
  }

  function reglaDeModo(modo) { return CONFIG.modos[modo] || 'todos'; }

  // ¿Puede usarse este personaje en este modo?
  function esUsable(id, modo) {
    const regla = reglaDeModo(modo);
    if (!porId[id]) return false;
    if (regla === 'desbloqueados') return estaDesbloqueado(id);
    return true; // 'todos', 'consulta' y 'sin_cambios' no restringen
  }

  // Lista de personajes disponibles en un modo.
  // Para 'sin_cambios' (VS AI con baneos actual) devuelve null: no filtres, usa tu lógica de siempre.
  function disponiblesParaModo(modo) {
    const regla = reglaDeModo(modo);
    if (regla === 'sin_cambios') return null;
    if (regla === 'desbloqueados') return personajes.filter(p => estaDesbloqueado(p.id));
    return personajes.slice();
  }

  // ───────────── Gacha ─────────────
  function poolDe(banner) {
    // Permanente: solo su catálogo propio (no se toca).
    if (banner.tipo === 'permanente') return (banner.pool || []).slice();
    // Temporal: TODOS los personajes del catálogo.
    // El destacado sigue teniendo probabilidad elevada (ver tirarUna / probabilidades).
    return personajes.map(p => p.id);
  }

  function aleatorio(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function probSSR(contador) {
    const { blando, duro } = CONFIG.pity;
    if (contador + 1 >= duro) return 1;
    const base = CONFIG.probabilidades.SSR;
    if (blando == null || contador + 1 < blando) return base;
    // sube linealmente hasta 100 % en el pity duro
    return Math.min(1, base + (contador + 1 - blando + 1) * ((1 - base) / (duro - blando + 1)));
  }

  function elegirRareza(contador) {
    if (Math.random() < probSSR(contador)) return 'SSR';
    return Math.random() < CONFIG.probabilidades.SR / (1 - CONFIG.probabilidades.SSR) ? 'SR' : 'R';
  }

  function tirarUna(banner) {
    const clave = clavePity(banner);
    const contador = estado.pity[clave] || 0;
    const forzadoPorPity = contador + 1 >= CONFIG.pity.duro;
    const rareza = elegirRareza(contador);
    const pool = poolDe(banner);

    // R / SR → solo Face Icon (no hay personajes de esas rarezas)
    if (rareza === 'R' || rareza === 'SR') {
      estado.pity[clave] = contador + 1;
      if (CONFIG.faceIcons.canje[rareza]) {
        estado.faceIcons[rareza] = (estado.faceIcons[rareza] || 0) + 1;
      }
      return {
        id: null,
        personaje: null,
        rareza,
        duplicado: false,
        convertido: false,
        tickets: 0,
        faceIcon: rareza,
        soloFaceIcon: true,
        pityForzado: false
      };
    }

    // SSR → personaje del pool del banner
    const ssrPool = pool.filter(i => porId[i]);
    let id = null;
    // Destacados: lista (destacados[]) o uno solo (destacado). Rate-up compartido entre todos.
    const dests = (() => {
      const list = Array.isArray(banner.destacados) && banner.destacados.length
        ? banner.destacados.slice()
        : (banner.destacado ? [banner.destacado] : []);
      return list.filter(i => ssrPool.includes(i));
    })();
    if (banner.tipo === 'temporal' && dests.length) {
      const otros = ssrPool.filter(i => !dests.includes(i));
      // Pity garantiza UN destacado al azar del grupo; fuera de pity, rate-up configurado
      const pickDest = forzadoPorPity || !otros.length || Math.random() < CONFIG.probSSRDestacado;
      id = pickDest ? aleatorio(dests) : aleatorio(otros);
    } else if (ssrPool.length) {
      id = aleatorio(ssrPool);
    }
    estado.pity[clave] = 0;

    if (!id) {
      // Fallback extremo (pool vacío)
      return {
        id: null, personaje: null, rareza: 'SSR', duplicado: false,
        convertido: false, tickets: 0, faceIcon: null, soloFaceIcon: false, pityForzado: forzadoPorPity
      };
    }

    const duplicado = estaDesbloqueado(id);
    let tickets = 0;
    if (!duplicado) estado.desbloqueados.push(id);
    else {
      tickets = CONFIG.tickets.duplicado.SSR || 0;
      if (tickets) agregarTickets(tickets, 'intercambio', true);
      if (hooks.onDuplicado) hooks.onDuplicado(porId[id], tickets);
    }

    return {
      id,
      personaje: porId[id],
      rareza: 'SSR',
      duplicado,
      convertido: duplicado && tickets > 0,
      tickets,
      faceIcon: null,
      soloFaceIcon: false,
      pityForzado: forzadoPorPity
    };
  }

  // Tirada(s). Usa tiradas gratis primero; si no hay, necesita que pagues tú
  // (pasa opts.gratis = false y descuenta tu moneda antes de llamar).
  function tirar(bannerId, cantidad, opts) {
    const banner = banners[bannerId];
    if (!banner) throw new Error('Banner desconocido: ' + bannerId);
    cantidad = cantidad || 1;
    opts = opts || {};
    let ticketsGastados = 0;
    if (opts.gratis !== false) {
      if (tiradasDisponibles() < cantidad) return { ok: false, motivo: 'sin_tiradas' };
      // Primero se gastan las tiradas gratis y, cuando se acaban, tickets Tabula Rasa
      const conGratis = Math.min(estado.tiradasGratis, cantidad);
      estado.tiradasGratis -= conGratis;
      ticketsGastados = (cantidad - conGratis) * CONFIG.costeTirada;
      estado.ticketsTabulaRasa -= ticketsGastados;
    }
    const resultados = [];
    for (let i = 0; i < cantidad; i++) resultados.push(tirarUna(banner));
    guardar();
    try { if (window.MEDALLAS && typeof window.MEDALLAS.onGachaPull === 'function') window.MEDALLAS.onGachaPull(); } catch (e) { /* ok */ }
    return { ok: true, resultados, tiradasGratis: estado.tiradasGratis, ticketsTabulaRasa: estado.ticketsTabulaRasa, ticketsGastados };
  }

  /* ───────────── Face Icons ───────────── */
  // Estado de cada canje: cuántos tiene, cuántos necesita, cuántos canjes puede hacer ya.
  function infoFaceIcons() {
    const out = {};
    Object.keys(CONFIG.faceIcons.canje).forEach(r => {
      const c = CONFIG.faceIcons.canje[r], tiene = estado.faceIcons[r] || 0;
      out[r] = {
        tiene, necesita: c.icons, tickets: c.tickets,
        canjesPosibles: Math.floor(tiene / c.icons),
        faltan: tiene >= c.icons ? 0 : c.icons - tiene,   // para poder hacer el primer canje
        progreso: tiene % c.icons                          // iconos acumulados hacia el siguiente canje
      };
    });
    return out;
  }

  // Canjea Face Icons por tickets. veces = nº de canjes (por defecto 1; 'max' = todos los posibles).
  function canjearFaceIcons(rareza, veces) {
    const c = CONFIG.faceIcons.canje[rareza];
    if (!c) return { ok: false, motivo: 'rareza_invalida' };
    const posibles = Math.floor((estado.faceIcons[rareza] || 0) / c.icons);
    const n = veces === 'max' ? posibles : Math.max(1, Math.floor(Number(veces)) || 1);
    if (!posibles || n > posibles) return { ok: false, motivo: 'faltan_iconos', faltan: c.icons - ((estado.faceIcons[rareza] || 0) % c.icons) };
    estado.faceIcons[rareza] -= n * c.icons;
    const tickets = agregarTickets(n * c.tickets, 'intercambio', true);
    guardar();
    return { ok: true, canjes: n, iconosGastados: n * c.icons, tickets, ticketsTabulaRasa: estado.ticketsTabulaRasa };
  }

  // Tiradas que se pueden hacer ahora: gratis + las que cubren los tickets
  function tiradasDisponibles() {
    return estado.tiradasGratis + Math.floor(estado.ticketsTabulaRasa / CONFIG.costeTirada);
  }

  // Icono del ticket «Tabula Rasa»: imagen items/tabula_rasa.png (si no existe, vuelve al emoji 🎟️)
  const ticketImg = () => '<img class="tr-ico" src="items/tabula_rasa.png" alt="🎟️" onerror="this.replaceWith(document.createTextNode(\'🎟️\'))">';

  /* ───────────── Tickets Tabula Rasa ───────────── */
  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function diarioActual() {
    if (estado.diario.dia !== hoy()) estado.diario = { dia: hoy(), desafioRepeticiones: 0 };
    return estado.diario;
  }

  // Única puerta de entrada de tickets: solo acepta las fuentes de CONFIG.tickets.fuentesPermitidas.
  // `interno` evita guardar dos veces cuando lo llama una tirada.
  function agregarTickets(n, fuente, interno) {
    n = Math.max(0, Math.min(1e6, Math.floor(Number(n)) || 0));
    if (!n || CONFIG.tickets.fuentesPermitidas.indexOf(fuente) === -1) return 0;
    estado.ticketsTabulaRasa += n;
    estado.ticketsPorFuente[fuente] = (estado.ticketsPorFuente[fuente] || 0) + n;
    if (!interno) guardar();
    return n;
  }

  // Misiones: tickets según los puntos de la misión (dificultad × objetivo). No entrega nada.
  function ticketsMision(puntos) {
    const c = CONFIG.tickets.mision;
    return Math.max(c.min, Math.min(c.max, Math.round((Number(puntos) || 0) * c.porPunto)));
  }

  // Desafío: tickets que corresponden (sin entregar). nivel = 1|2|3|'tema'.
  function ticketsDesafioBase(nivel, primeraVez) {
    const c = CONFIG.tickets.desafio;
    return primeraVez ? (c.primeraVez[nivel] || 0) : c.repeticion;
  }
  // Desafío: entrega los tickets de una victoria. Las repeticiones comparten un tope diario.
  function ticketsDesafio(nivel, primeraVez) {
    const c = CONFIG.tickets.desafio;
    let n = ticketsDesafioBase(nivel, primeraVez);
    if (!primeraVez) {
      const d = diarioActual();
      n = Math.max(0, Math.min(n, c.topeRepeticionesDia - d.desafioRepeticiones));
      d.desafioRepeticiones += n;
    }
    return agregarTickets(n, 'desafio');
  }

  // Contador de pity que aplica a un banner (compartido si es temporal)
  function pityDe(bannerId) {
    const b = banners[bannerId];
    return b ? (estado.pity[clavePity(b)] || 0) : 0;
  }

  // Análisis exacto del pity (programación dinámica sobre el contador). Usa probSSR(), la
  // MISMA función que usa tirarUna, así que lo que se muestra no puede diverger de lo real.
  //  · desde = contador de pity de partida (0 = justo después de un SSR)
  //  · devuelve probabilidad acumulada de SSR / de destacado tras n tiradas (n = 1…max)
  function analisisPity(b, desde) {
    const duro = CONFIG.pity.duro;
    const c0 = Math.max(0, Math.min(duro - 1, desde | 0));
    const ssrIds = poolDe(b).filter(i => porId[i]);
    const destList = (Array.isArray(b.destacados) && b.destacados.length
      ? b.destacados.slice()
      : (b.destacado ? [b.destacado] : [])).filter(i => ssrIds.includes(i));
    const conDest = b.tipo === 'temporal' && destList.length > 0;
    const hayOtros = ssrIds.some(i => !destList.includes(i));
    // El SSR tiene tope (duro tiradas); el destacado NO: un SSR no destacado reinicia el contador,
    // así que se simula hasta que la probabilidad restante sea despreciable.
    const max = 4000;
    let mS = new Array(duro).fill(0), mD = new Array(duro).fill(0);
    mS[c0] = 1; mD[c0] = 1;
    const ssr = [0], dest = [0];
    for (let n = 1; n <= max; n++) {
      const nS = new Array(duro).fill(0), nD = new Array(duro).fill(0);
      let hitS = 0, hitD = 0;
      for (let c = 0; c < duro; c++) {
        const p = probSSR(c), forzado = c + 1 >= duro;
        if (mS[c]) { hitS += mS[c] * p; if (!forzado) nS[c + 1] += mS[c] * (1 - p); }
        if (mD[c]) {
          const q = conDest ? ((forzado || !hayOtros) ? 1 : CONFIG.probSSRDestacado) : 0;
          hitD += mD[c] * p * q;
          nD[0] += mD[c] * p * (1 - q);              // SSR que no es el destacado: el contador vuelve a 0
          if (!forzado) nD[c + 1] += mD[c] * (1 - p);
        }
      }
      ssr.push(ssr[n - 1] + hitS); dest.push(dest[n - 1] + hitD);
      mS = nS; mD = nD;
      if (n >= duro && 1 - ssr[n] < 1e-12 && (!conDest || 1 - dest[n] < 1e-9)) break;
    }
    const media = acum => { let e = 0; for (let n = 0; n < acum.length; n++) e += 1 - acum[n]; return e; };
    const prob = (acum, n) => acum[Math.min(n, acum.length - 1)];
    // ¿Cuántas tiradas como máximo hasta el SSR / el destacado garantizado?
    const peorSSR = duro - c0;
    // El destacado solo está garantizado si el contador llega al pity duro sin SSR; no hay tope fijo
    const peorDest = conDest && c0 + 1 >= duro ? 1 : null;
    // Probabilidad de que un ciclo llegue hasta la tirada garantizada (SSR forzado por pity)
    let llegaForzado = 1;
    for (let c = c0; c < duro - 1; c++) llegaForzado *= 1 - probSSR(c);
    const mediaSSR = media(ssr);
    return {
      desde: c0, ssr, destacado: conDest ? dest : null, probEn: n => prob(ssr, n), probDestacadoEn: n => conDest ? prob(dest, n) : null,
      mediaSSR, tasaEfectivaSSR: 1 / mediaSSR,
      mediaDestacado: conDest ? media(dest) : null,
      peorSSR, peorDestacado: peorDest, probLlegarAlPity: llegaForzado
    };
  }

  // Probabilidades reales por tirada de un banner (las mismas reglas que usa tirarUna).
  // Devuelve { rarezas, ssr, sr, r, pity, pityActual, analisisPity, analisisPityActual,
  //            probSSRDestacado, ticketsDuplicadoSSR }
  // y en cada lista [{ id, prob, destacado? }] con prob = probabilidad por tirada (0-1).
  function probabilidades(bannerId) {
    const b = banners[bannerId];
    if (!b) return null;
    const pool = poolDe(b).filter(i => porId[i]);
    const pS = CONFIG.probabilidades.SSR, pSR = CONFIG.probabilidades.SR;
    const pR = Math.max(0, 1 - pS - pSR);
    // Todos los personajes del pool son SSR; R/SR son solo Face Icons (sin personaje)
    const ssrIds = pool.slice();
    let ssr;
    const destIds = (Array.isArray(b.destacados) && b.destacados.length
      ? b.destacados.slice()
      : (b.destacado ? [b.destacado] : [])).filter(i => ssrIds.includes(i));
    if (b.tipo === 'temporal' && destIds.length) {
      const otros = ssrIds.filter(i => !destIds.includes(i));
      const pd = otros.length ? CONFIG.probSSRDestacado : 1;
      // El rate-up se reparte a partes iguales entre todos los destacados
      ssr = destIds.map(i => ({ id: i, prob: pS * pd / destIds.length, destacado: true }))
        .concat(otros.map(i => ({ id: i, prob: pS * (1 - pd) / otros.length })));
    } else {
      ssr = ssrIds.map(i => ({ id: i, prob: pS / Math.max(1, ssrIds.length) }));
    }
    return {
      rarezas: { SSR: pS, SR: pSR, R: pR },
      ssr,
      // R/SR: sin lista de personajes (solo Face Icon)
      sr: [{ id: null, prob: pSR, faceIcon: 'SR' }],
      r: [{ id: null, prob: pR, faceIcon: 'R' }],
      soloFaceIcons: true,
      pity: Object.assign({}, CONFIG.pity),
      pityActual: pityDe(bannerId),
      analisisPity: analisisPity(b, 0),
      analisisPityActual: analisisPity(b, pityDe(bannerId)),
      probSSRDestacado: CONFIG.probSSRDestacado,
      ticketsDuplicadoSSR: CONFIG.tickets.duplicado.SSR || 0
    };
  }

  function info() {
    return {
      desbloqueados: estado.desbloqueados.slice(),
      tiradasGratis: estado.tiradasGratis,
      pity: Object.assign({}, estado.pity),
      ticketsTabulaRasa: estado.ticketsTabulaRasa,
      ticketsPorFuente: Object.assign({}, estado.ticketsPorFuente),
      faceIcons: Object.assign({}, estado.faceIcons),
      canjeFaceIcons: infoFaceIcons(),
      tiradasDisponibles: tiradasDisponibles(),
      sinBanner: personajes.filter(p => !enBanner.has(p.id)).map(p => p.id)
    };
  }

  function reiniciar() { estado = estadoInicial(); guardar(); }

  const api = {
    CONFIG, init, tirar, glosario, esUsable, disponiblesParaModo,
    estaDesbloqueado, motivoBloqueo, info, reiniciar, pityDe,
    ticketImg, agregarTickets, ticketsMision, ticketsDesafio, ticketsDesafioBase, tiradasDisponibles,
    canjearFaceIcons, probabilidades
  };
  global.Coleccion = api;
})(window);
