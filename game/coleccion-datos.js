/* coleccion-datos.js — datos de la colección (rarezas y banners).
 * Se carga DESPUÉS de personajes.js y coleccion.js.
 *
 *  - TODOS los personajes son SSR (no hay personajes R ni SR).
 *  - R y SR existen solo como Face Icons (items de canje por tickets Tabula Rasa).
 *  - Banner PERMANENTE: solo su pool (Papu no Philosophy). No se modifica.
 *  - Banner TEMPORAL: catálogo completo; varios destacados a la vez con rate-up compartido.
 *  - Duración de cada temporal: SIEMPRE 14 días (desde «inicio»).
 */
(function () {
  'use strict';
  if (typeof CHARACTERS === 'undefined' || !window.Coleccion) return;

  // Pool del banner permanente: SSR de Papu no Philosophy.
  // El resto del catálogo se obtiene por el banner temporal.
  const POOL_PERMANENTE = [
    'nicktula', 'negro', 'orcasitas', 'pancha_peluda', 'minion', 'maka_monster', 'guijarro',
    'senor_holograma', 'paya', 'joan', 'abascal', 'simon', 'carlos', 'presi', 'calvencio',
    'adam', 'guti', 'papudo', 'butifarra', 'dopiko', 'santi'
  ];

  // Equipo inicial gratuito
  const STARTERS = ['insomna', 'ricksanchez', 'titoyayo', 'jeff', 'sumo'];

  // ── Duración fija de banners temporales: 14 días ──
  const DURACION_TEMPORAL_DIAS = 14;
  function isoLocal(d) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  function finDesdeInicio(inicioStr) {
    const d = new Date(inicioStr);
    d.setDate(d.getDate() + DURACION_TEMPORAL_DIAS);
    return isoLocal(d);
  }

  // Varios banners temporales activos (14 días cada uno). Ajusta INICIO_* si quieres mover el calendario.
  const INICIO_TEMPORAL = '2026-12-01T00:00:00';

  // ── Presentación visual de los banners ──
  const IMG = 'banners/';
  function tempBanner(cfg) {
    return Object.assign({
      tipo: 'temporal',
      permanenteId: 'perm',
      inicio: INICIO_TEMPORAL,
      fin: finDesdeInicio(INICIO_TEMPORAL),
      lema: '3 SSR destacados · 14 días · catálogo completo',
      destacado: cfg.destacados[0]
    }, cfg);
  }

  const BANNERS = [
    { id: 'perm', nombre: 'Banner permanente', tipo: 'permanente', pool: POOL_PERMANENTE.slice(),
      imagen: IMG + 'banner_permanent.jpg', color: '#fbbf24',
      lema: 'Siempre disponible · SSR del catálogo permanente',
      destacados: ['nicktula', 'negro', 'orcasitas', 'pancha_peluda'] },

    tempBanner({
      id: 'temp_trio', nombre: 'Banner de Punpun · Isaac · Albedo',
      imagen: IMG + 'banner_punpun.jpg', color: '#f472b6',
      destacados: ['punpun', 'isaac', 'albedo']
    }),
    tempBanner({
      id: 'temp_shonen', nombre: 'Banner Shonen · Naruto · Goku · Ichigo',
      imagen: IMG + 'banner_shonen.jpg', color: '#fb923c',
      destacados: ['naruto', 'goku', 'ichigo']
    }),
    tempBanner({
      id: 'temp_jujutsu', nombre: 'Banner Hechiceros · Gojo · Asta · Yami',
      imagen: IMG + 'banner_jujutsu.jpg', color: '#38bdf8',
      destacados: ['gojo_satoru', 'asta', 'yami']
    }),
    tempBanner({
      id: 'temp_blackbulls', nombre: 'Banner Black Bulls · Noelle · Mereoleona · Luck',
      imagen: IMG + 'banner_blackbulls.jpg', color: '#a78bfa',
      destacados: ['noelle_silva', 'mereoleona', 'luck']
    }),
    tempBanner({
      id: 'temp_speed', nombre: 'Banner Velocidad · Yoruichi · Vanessa · Charmy',
      imagen: IMG + 'banner_speed.jpg', color: '#facc15',
      destacados: ['yoruichi', 'vanessa', 'charmy']
    }),
    tempBanner({
      id: 'temp_fantasy', nombre: 'Banner Fantasía · Frieren · Aqua · Konan',
      imagen: IMG + 'banner_fantasy.jpg', color: '#34d399',
      destacados: ['fern_frieren', 'aqua', 'konan']
    }),
    tempBanner({
      id: 'temp_power', nombre: 'Banner Poder · Saitama · Rill · Gordon',
      imagen: IMG + 'banner_power.jpg', color: '#f87171',
      destacados: ['saitama', 'rill', 'gordon']
    }),
    tempBanner({
      id: 'temp_healers', nombre: 'Banner Sanadores · Unohana · Nelliel · Hatsune Miku',
      imagen: IMG + 'banner_healers.jpg', color: '#67e8f9',
      destacados: ['unohana', 'nel', 'hatsume']
    }),
    tempBanner({
      id: 'temp_tanks', nombre: 'Banner Guardianes · Atlantis · Vetto · Mereoleona',
      imagen: IMG + 'banner_tanks.jpg', color: '#94a3b8',
      destacados: ['atlantis', 'vetto', 'mereoleona']
    }),
    tempBanner({
      id: 'temp_marks', nombre: 'Banner Marcas · Selena · Hirara · Orochimaru',
      imagen: IMG + 'banner_marks.jpg', color: '#c084fc',
      destacados: ['selena', 'hirara', 'orochigirl']
    }),
    tempBanner({
      id: 'temp_bleach', nombre: 'Banner Shinigami · Aizen · Ichigo · Yoruichi',
      imagen: IMG + 'banner_bleach.jpg', color: '#e879f9',
      destacados: ['aizen', 'ichigo', 'yoruichi']
    }),
    tempBanner({
      id: 'temp_clover', nombre: 'Banner Clover · Yuno · Mimosa · Asta',
      imagen: IMG + 'banner_clover.jpg', color: '#4ade80',
      destacados: ['yuno', 'mimosa', 'asta']
    }),
    tempBanner({
      id: 'temp_dark', nombre: 'Banner Oscuridad · Shalltear · Power · Itachi',
      imagen: IMG + 'banner_dark.jpg', color: '#64748b',
      destacados: ['shalltear', 'power', 'itachi']
    }),

    // --- Nuevos: personajes que aún no habían sido destacados ---
    tempBanner({
      id: 'temp_fireforce', nombre: 'Banner Fire Force · Shinra · Hibiscus · Floryn',
      imagen: IMG + 'banner_fireforce.jpg', color: '#fb7185',
      destacados: ['shinra', 'hibiscus', 'floryn']
    }),
    tempBanner({
      id: 'temp_clover2', nombre: 'Banner Clover II · Nozel · Charlotte · Gauche',
      imagen: IMG + 'banner_clover2.jpg', color: '#60a5fa',
      destacados: ['nozel', 'charlotte', 'gauche']
    }),
    tempBanner({
      id: 'temp_clover3', nombre: 'Banner Clover III · Jack · Grey · Magna',
      imagen: IMG + 'banner_clover3.jpg', color: '#f97316',
      destacados: ['jack_ripper', 'grey', 'magna_swing']
    }),
    tempBanner({
      id: 'temp_horror', nombre: 'Banner Horror · Sadako · Horror · Ryuk',
      imagen: IMG + 'banner_horror.jpg', color: '#334155',
      destacados: ['sadako', 'horror', 'ryuk']
    }),
    tempBanner({
      id: 'temp_vtuber', nombre: 'Banner VTubers · Shylily · Okayu · Ayame',
      imagen: IMG + 'banner_vtuber.jpg', color: '#f0abfc',
      destacados: ['shylily', 'nekomata_okayu', 'nakiri_ayame']
    }),
    tempBanner({
      id: 'temp_gacha', nombre: 'Banner Gacha · Ganyu · Wakamo · Mudrock',
      imagen: IMG + 'banner_gacha.jpg', color: '#38bdf8',
      destacados: ['ganyu_genshin', 'wakamo_blue_archive', 'mudrock_arknights']
    }),
    tempBanner({
      id: 'temp_anime2', nombre: 'Banner Acción · Inosuke · Kisame · Reze',
      imagen: IMG + 'banner_accion.jpg', color: '#a3e635',
      destacados: ['inosuke_hashibira', 'kisame_hoshigaki', 'reze']
    }),
    tempBanner({
      id: 'temp_fantasy2', nombre: 'Banner Fantasía II · Harribel · Belerick · Fediel',
      imagen: IMG + 'banner_fantasy2.jpg', color: '#2dd4bf',
      destacados: ['tier_harribel', 'belerick', 'fediel_granblue_fantasy']
    }),
    tempBanner({
      id: 'temp_control2', nombre: 'Banner Control · Dizzy · Implacable · Stocking',
      imagen: IMG + 'banner_control2.jpg', color: '#e879f9',
      destacados: ['dizzy_guilty_gear', 'implacable_azur_lane', 'stocking_psg']
    }),
    tempBanner({
      id: 'temp_starters', nombre: 'Banner Clásicos · Insomna · Rick · Sumo',
      imagen: IMG + 'banner_classics.jpg', color: '#fbbf24',
      destacados: ['insomna', 'ricksanchez', 'sumo']
    })
  ];

  // Todos los personajes son SSR. R/SR solo existen como Face Icons en el gacha.
  Coleccion.init({
    personajes: CHARACTERS.map(c => ({ id: c.id, nombre: c.name, rareza: 'SSR' })),
    banners: BANNERS,
    starterIds: STARTERS
  });
  window.COLECCION_BANNERS = BANNERS;
  window.COLECCION_DURACION_TEMPORAL_DIAS = DURACION_TEMPORAL_DIAS;
})();
