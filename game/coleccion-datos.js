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

  // Un solo banner temporal activo de 14 días (ajusta INICIO si quieres mover el calendario)
  const INICIO_TEMPORAL = '2026-12-01T00:00:00';

  // ── Presentación visual de los banners ──
  const IMG = 'banners/';
  const BANNERS = [
    { id: 'perm', nombre: 'Banner permanente', tipo: 'permanente', pool: POOL_PERMANENTE.slice(),
      imagen: IMG + 'banner_permanent.jpg', color: '#fbbf24',
      lema: 'Siempre disponible · SSR del catálogo permanente',
      destacados: ['nicktula', 'negro', 'orcasitas', 'pancha_peluda'] },
    { id: 'temp_trio', nombre: 'Banner de Punpun · Isaac · Albedo', tipo: 'temporal',
      permanenteId: 'perm',
      imagen: IMG + 'banner_punpun.jpg', color: '#f472b6',
      inicio: INICIO_TEMPORAL, fin: finDesdeInicio(INICIO_TEMPORAL),
      // Los 3 destacados a la vez: rate-up compartido (50 % del SSR se reparte entre ellos)
      destacados: ['punpun', 'isaac', 'albedo'],
      destacado: 'punpun', // compatibilidad: el pity elige al azar entre el grupo
      lema: '3 SSR destacados · 14 días · catálogo completo' }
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
