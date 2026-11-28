/* teambuilder.js
   TEAM BUILDER: elige 3 personajes, mira las estadísticas del equipo, su «poder medio»,
   sus puntos fuertes y débiles, los efectos/estatus que puede aplicar, y exporta una
   imagen bonita del equipo con el icono de tu perfil y tu nombre.

   Cómo se usa
     - Menú principal (o «Más modos») → panel «🧩 Team Builder».
     - Toca un hueco y elige personaje (o toca los personajes de la lista). Puedes buscar,
       filtrar por clase y ordenar por poder o por estadística.
     - «🖼️ Exportar imagen» genera un PNG 1600×900 con tu icono (y marco) de perfil,
       tu nombre, el nombre del equipo, las fichas, el poder medio y el análisis.
       En el .apk se abre el menú de compartir de Android (guardar en galería, WhatsApp…).
     - «📂 Mis equipos» importa los equipos guardados en la pantalla de selección
       (equipos.js). El equipo que estás montando se guarda solo.

   Cómo se calcula el poder (no hace falta tocarlo)
     Cada personaje recibe 6 notas de 0 a 100 comparado con todo el plantel (percentil):
     Ataque, Resistencia, Velocidad, Control, Apoyo y Debilitación. El poder de un personaje
     es una media ponderada (ver WEIGHTS) y el del equipo es la media de sus tres miembros.

   No modifica ningún otro archivo del juego. Solo lee: CHARACTERS (personajes.js),
   PERFIL (perfil.js, nombre e icono), MARCOS (marcos.js, marco del icono) y las claves
   de localStorage 'batalla-equipos' (equipos.js).
   Debe cargarse DESPUÉS de personajes.js y ANTES de interfaz.js (junto a tierlist.js).
   Imagen opcional del panel del menú:  personajes/teambuilder.jpg
*/
(function () {
  'use strict';

  if (typeof CHARACTERS === 'undefined') {
    console.warn('[teambuilder.js] Debe cargarse DESPUÉS de personajes.js.');
    return;
  }

  const KEY = 'teambuilder-v1';
  const COVERS = ['personajes/teambuilder.PNG', 'personajes/teambuilder.png', 'personajes/teambuilder.jpg'];   // se prueba en orden; si ninguna existe sale el icono 🧩
  const SIZE = 3;
  const NAME_MAX = 22;
  const POWER_CAP = 60;            // las habilidades con poder absurdo (bromas) no distorsionan la nota
  const WEIGHTS = { atk: 0.30, dur: 0.25, spd: 0.15, ctl: 0.10, sup: 0.10, deb: 0.10 };
  const AX = ['atk', 'spd', 'ctl', 'deb', 'sup', 'dur'];           // orden del radar
  const STRONG = 60, WEAK = 36;                                     // umbrales de punto fuerte / débil

  const AXIS = {
    atk: { icon: '⚔️', label: 'Ataque',
      hi: 'Mucho daño: derriba rivales rápido.', lo: 'Poco daño directo: los combates se alargan.',
      shi: 'Mucho daño directo', slo: 'Poco daño directo' },
    dur: { icon: '🛡️', label: 'Resistencia',
      hi: 'Aguanta mucho: vida, defensa y escudos.', lo: 'Frágil: cae rápido si le atacan primero.',
      shi: 'Aguanta mucho castigo', slo: 'Frágil, cae rápido' },
    spd: { icon: '⚡', label: 'Velocidad',
      hi: 'Suele mover primero y marca el ritmo.', lo: 'Lento: el rival actuará antes.',
      shi: 'Mueve primero', slo: 'Lento: el rival mueve antes' },
    ctl: { icon: '🧊', label: 'Control',
      hi: 'Aturde, congela o asusta al rival.', lo: 'Casi sin control: no frena los turnos enemigos.',
      shi: 'Aturde, congela o asusta', slo: 'No frena turnos enemigos' },
    sup: { icon: '💚', label: 'Apoyo',
      hi: 'Curas, escudos y mejoras constantes.', lo: 'Poco apoyo: sin curas ni mejoras fiables.',
      shi: 'Curas, escudos y mejoras', slo: 'Sin curas ni mejoras fiables' },
    deb: { icon: '☠️', label: 'Debilitación',
      hi: 'Reduce ATK, DEF, SPD y precisión del rival.', lo: 'Apenas debilita al rival.',
      shi: 'Debilita stats del rival', slo: 'Apenas debilita al rival' }
  };

  const STATS = [
    { k: 'hp', label: 'HP', color: '#4ade80' },
    { k: 'atk', label: 'ATK', color: '#fb7185' },
    { k: 'def', label: 'DEF', color: '#38bdf8' },
    { k: 'spd', label: 'SPD', color: '#fbbf24' }
  ];

  const CLASS_COLORS = {
    atacante: '#fb7185', soporte: '#60a5fa', control: '#2dd4bf', debilitador: '#c084fc',
    mago: '#a78bfa', defensor: '#38bdf8', sanador: '#4ade80', tanque: '#38bdf8',
    luchador: '#fb923c', contraataque: '#fbbf24', asesino: '#f87171', antimagia: '#e879f9'
  };
  const GRADES = [
    { min: 66, g: 'S', color: '#fbbf24', name: 'Élite' },
    { min: 58, g: 'A', color: '#4ade80', name: 'Muy fuerte' },
    { min: 50, g: 'B', color: '#38bdf8', name: 'Sólido' },
    { min: 42, g: 'C', color: '#a78bfa', name: 'Mejorable' },
    { min: 0,  g: 'D', color: '#94a3b8', name: 'Débil' }
  ];

  /* efectos y estatus: clave → [icono, nombre, grupo] */
  const TAGS = {
    stun: ['💫', 'Aturdir', 'rival'], freeze: ['🧊', 'Congelar', 'rival'], fear: ['😱', 'Miedo', 'rival'],
    charm: ['💘', 'Encantar', 'rival'], slow: ['🐌', 'Ralentizar', 'rival'],
    burn: ['🔥', 'Quemadura', 'rival'], poison: ['☠️', 'Veneno', 'rival'], bleed: ['🩸', 'Sangrado', 'rival'],
    electrified: ['⚡', 'Electrificar', 'rival'], dot: ['🌀', 'Daño continuo', 'rival'],
    debAtk: ['🗡️', 'ATK↓', 'rival'], debDef: ['🧱', 'DEF↓', 'rival'], debSpd: ['👟', 'SPD↓', 'rival'],
    accDown: ['🎯', 'Precisión↓', 'rival'], healRed: ['🚫', 'Anticura', 'rival'],
    purge: ['🧹', 'Quitar mejoras', 'rival'], ignSh: ['🔓', 'Ignora escudo', 'rival'], aoe: ['💥', 'Daño en área', 'rival'],
    buffAtk: ['💪', 'ATK↑', 'team'], buffDef: ['🛡️', 'DEF↑', 'team'], buffSpd: ['💨', 'SPD↑', 'team'],
    crit: ['🎲', 'Crítico↑', 'team'], accUp: ['🎯', 'Precisión↑', 'team'],
    heal: ['💚', 'Curación', 'surv'], selfHeal: ['🌿', 'Autocuración', 'surv'], shield: ['🔰', 'Escudo', 'surv'],
    lifesteal: ['🩸', 'Robo de vida', 'surv'], reflect: ['↩️', 'Reflejo', 'surv'], invul: ['✨', 'Invulnerable', 'surv'],
    cleanse: ['🧼', 'Limpieza', 'surv'], revive: ['🔁', 'Plan B (revivir)', 'surv'], dodge: ['💨', 'Esquiva', 'surv']
  };
  const GROUPS = [['rival', '🎯 Contra el rival'], ['team', '⬆️ Potenciadores'], ['surv', '💚 Supervivencia']];
  const COVERAGE = [
    ['💚', 'Curación', ['heal', 'selfHeal', 'lifesteal']],
    ['🔰', 'Escudos', ['shield']],
    ['💫', 'Control duro', ['stun', 'freeze', 'fear', 'charm']],
    ['🐌', 'Ralentizar', ['slow']],
    ['🔥', 'Daño continuo', ['burn', 'poison', 'bleed', 'electrified', 'dot']],
    ['💥', 'Daño en área', ['aoe']],
    ['☠️', 'Debilitar stats', ['debAtk', 'debDef', 'debSpd', 'accDown']],
    ['🧼', 'Limpieza', ['cleanse']]
  ];

  /* ---------- utilidades ---------- */
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const classColor = k => CLASS_COLORS[k] || '#94a3b8';
  const tr = s => (window.I18N && typeof window.I18N.t === 'function') ? window.I18N.t(s) : s;
  const gradeOf = p => GRADES.find(g => p >= g.min) || GRADES[GRADES.length - 1];
  const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'equipo';

  /* ---------- traducción al inglés (se registra antes de i18n.js) ---------- */
  (window.I18N_DICTS = window.I18N_DICTS || []).push({
    lang: 'en',
    entries: {
      'Team Builder': 'Team Builder', '🧩 Team Builder': '🧩 Team Builder',
      'Monta tu equipo de 3 y exporta la imagen': 'Build your team of 3 and export the image',
      '▶ Abrir': '▶ Open', '← Volver': '← Back',
      '🎲 Completar al azar': '🎲 Fill randomly', '🧹 Limpiar': '🧹 Clear', '📂 Mis equipos': '📂 My teams',
      '🖼️ Exportar imagen': '🖼️ Export image',
      'Nombre del equipo': 'Team name', 'Elegir personaje': 'Choose character', 'Hueco': 'Slot',
      'Buscar personaje o clase…': 'Search character or class…',
      'Todas': 'All', 'Nombre (A-Z)': 'Name (A-Z)', 'Poder': 'Power',
      'Listo': 'Done', 'Cerrar': 'Close', 'Quitar': 'Remove',
      'PODER MEDIO': 'AVERAGE POWER', 'Poder medio': 'Average power',
      'Equipo incompleto: elige 3 personajes para un análisis completo.': 'Incomplete team: pick 3 characters for a full analysis.',
      'Estadísticas del equipo': 'Team stats', 'HP total': 'Total HP', 'ATK medio': 'Avg ATK', 'DEF media': 'Avg DEF', 'SPD media': 'Avg SPD',
      'Puntos fuertes': 'Strengths', 'Puntos débiles': 'Weaknesses',
      'Sin puntos fuertes destacados: equipo equilibrado.': 'No standout strengths: balanced team.',
      'Sin puntos débiles claros 👌': 'No clear weaknesses 👌',
      'Cobertura': 'Coverage', 'Efectos y estatus': 'Effects & status', 'Pasivas': 'Passives', 'Clases': 'Classes',
      'Ataque': 'Attack', 'Resistencia': 'Durability', 'Velocidad': 'Speed', 'Control': 'Control', 'Apoyo': 'Support', 'Debilitación': 'Debuffing',
      'Mucho daño: derriba rivales rápido.': 'Lots of damage: takes down foes fast.',
      'Poco daño directo: los combates se alargan.': 'Low direct damage: fights drag on.',
      'Aguanta mucho: vida, defensa y escudos.': 'Very tanky: HP, defense and shields.',
      'Frágil: cae rápido si le atacan primero.': 'Fragile: goes down fast if hit first.',
      'Suele mover primero y marca el ritmo.': 'Usually moves first and sets the pace.',
      'Lento: el rival actuará antes.': 'Slow: the opponent will act first.',
      'Aturde, congela o asusta al rival.': 'Stuns, freezes or scares the opponent.',
      'Casi sin control: no frena los turnos enemigos.': 'Almost no control: cannot stop enemy turns.',
      'Curas, escudos y mejoras constantes.': 'Steady heals, shields and buffs.',
      'Poco apoyo: sin curas ni mejoras fiables.': 'Little support: no reliable heals or buffs.',
      'Reduce ATK, DEF, SPD y precisión del rival.': 'Lowers the foe\'s ATK, DEF, SPD and accuracy.',
      'Apenas debilita al rival.': 'Barely weakens the opponent.',
      'Mucho daño directo': 'High direct damage', 'Poco daño directo': 'Low direct damage',
      'Aguanta mucho castigo': 'Takes a lot of punishment', 'Frágil, cae rápido': 'Fragile, falls fast',
      'Mueve primero': 'Moves first', 'Lento: el rival mueve antes': 'Slow: foe moves first',
      'Aturde, congela o asusta': 'Stuns, freezes or scares', 'No frena turnos enemigos': 'Cannot stop enemy turns',
      'Curas, escudos y mejoras': 'Heals, shields and buffs', 'Sin curas ni mejoras fiables': 'No reliable heals or buffs',
      'Debilita stats del rival': 'Weakens foe stats', 'Apenas debilita al rival': 'Barely weakens the foe',
      '💔 Sin forma de recuperar vida': '💔 No way to recover HP',
      '🔁 Clases repetidas': '🔁 Repeated classes',
      'Élite': 'Elite', 'Muy fuerte': 'Very strong', 'Sólido': 'Solid', 'Mejorable': 'Needs work', 'Débil': 'Weak',
      '🎯 Contra el rival': '🎯 Against the foe', '⬆️ Potenciadores': '⬆️ Boosters', '💚 Supervivencia': '💚 Survival',
      'Curación': 'Healing', 'Escudos': 'Shields', 'Control duro': 'Hard control', 'Ralentizar': 'Slow', 'Daño continuo': 'Damage over time',
      'Daño en área': 'Area damage', 'Debilitar stats': 'Stat debuffs', 'Limpieza': 'Cleanse',
      'Aturdir': 'Stun', 'Congelar': 'Freeze', 'Miedo': 'Fear', 'Encantar': 'Charm', 'Quemadura': 'Burn', 'Veneno': 'Poison',
      'Sangrado': 'Bleed', 'Electrificar': 'Electrify', 'Precisión↓': 'Accuracy↓', 'Anticura': 'Anti-heal', 'Quitar mejoras': 'Strip buffs',
      'Ignora escudo': 'Ignores shield', 'Crítico↑': 'Crit↑', 'Precisión↑': 'Accuracy↑', 'Autocuración': 'Self-heal', 'Escudo': 'Shield',
      'Robo de vida': 'Lifesteal', 'Reflejo': 'Reflect', 'Invulnerable': 'Invulnerable', 'Plan B (revivir)': 'Plan B (revive)', 'Esquiva': 'Dodge',
      'Mis equipos guardados': 'My saved teams', 'Aún no tienes equipos guardados. Se guardan en la pantalla de selección de personajes.':
        'You have no saved teams yet. They are saved in the character selection screen.',
      'Tu equipo': 'Your team', 'Entrenador': 'Trainer', 'Jugador': 'Player', 'Mi equipo': 'My team',
      'Tu imagen está lista': 'Your image is ready', '⬇️ Descargar': '⬇️ Download', '📤 Compartir': '📤 Share',
      '📤 Guardar o compartir': '📤 Save or share',
      'Elige 3 personajes para exportar.': 'Pick 3 characters to export.',
      'No se pudo generar la imagen': 'Could not generate the image',
      'Haz clic en un personaje para añadirlo, otra vez para quitarlo.': 'Click a character to add it, again to remove it.'
    }
  });

  /* =========================================================
     PUNTUACIÓN
     ========================================================= */
  const effectsOf = m => (m.effect ? [m.effect] : (m.effects || []));

  function rawScores(c) {
    const moves = c.moves || [];
    const top = moves.filter(m => m.power > 0)
      .map(m => Math.min(POWER_CAP, m.power) * (m.acc == null ? 1 : m.acc) * (m.aoe ? 1.35 : 1))
      .sort((a, b) => b - a).slice(0, 3);
    const avgP = top.length ? top.reduce((a, b) => a + b, 0) / top.length : 0;
    let dot = 0, crit = 0, steal = 0, shield = 0, heal = 0, selfHeal = 0, reflect = 0, inv = 0, buffs = 0, cleanse = 0, ctl = 0, deb = 0;
    moves.forEach(m => {
      const cd = Math.max(0, m.baseCooldown || 0);
      const w = 1 / (1 + cd * 0.25);                           // lo que se repite a menudo pesa más
      effectsOf(m).forEach(e => {
        const p = e.prob == null ? 1 : e.prob, d = e.duration || 1, v = e.value || 0;
        switch (e.type) {
          case 'damageOverTime': dot += v * d * p * w; break;
          case 'critChance': crit += v * Math.min(d, 3) / 10 * w; break;
          case 'lifesteal': steal += v * Math.min(d, 3) / 10 * w; break;
          case 'shield': shield += v * w; break;
          case 'heal': heal += v * w; break;
          case 'healPct': heal += v * 100 * 1.2 * w; break;
          case 'healTeam': heal += v * 3 * w; break;
          case 'selfHealPct': selfHeal += v * 100 * w; break;
          case 'reflectDamage': reflect += v * d / 10 * w; break;
          case 'invulnerable': inv += d * 25 * w; break;
          case 'tempAtk': case 'tempDef': case 'tempSpd': case 'accuracyUp': buffs += v * d * 0.3 * w; break;
          case 'cleanse': cleanse += 18 * (e.count || 1) * w; break;
          case 'stun': case 'freeze': ctl += 40 * p * d * w; break;
          case 'fear': ctl += 30 * p * d * w; break;
          case 'charm': ctl += 38 * p * d * w; break;
          case 'slow': ctl += v * 0.3 * p * d * w; break;
          case 'debuff': deb += v * d * p * 0.55 * w; break;
          case 'accuracyDown': deb += v * d * 0.45 * w; break;
          case 'healReduction': deb += v * d * 0.2 * w; break;
          case 'purgeBuffs': case 'removeBuffs': deb += 18 * w; break;
          case 'ignoreShield': dot += 4; break;
          default: break;
        }
      });
    });
    const ps = c.passive;
    if (ps) {
      if (ps.type === 'revive') heal += 45;
      if (ps.type === 'lastStand') heal += 25;
      if (ps.type === 'turnShield' || ps.type === 'openingShield') shield += 15;
      if (ps.type === 'turnRegen' || ps.type === 'endTurnRecover') selfHeal += 25;
      if (ps.type === 'unpredictable') crit += 3;
      if (ps.type === 'executeDamage' || ps.type === 'onKill' || ps.type === 'tripleBasic') dot += 8;
      if (ps.type === 'dodge') inv += 20;
      if (ps.type === 'onHitDebuff') deb += 8;
      if (ps.type === 'onHitBurnAll') dot += 15;
    }
    return {
      atk: (c.atk || 0) * (avgP / 10) + dot * 0.9 + crit * 3 + steal * 2,
      dur: (c.hp || 0) * (1 + (c.def || 0) / 22) + shield * 0.8 + heal * 0.35 + selfHeal * 0.8 + reflect * 3 + inv * 1.2 + steal * 2,
      spd: c.spd || 0,
      ctl: ctl,
      sup: heal + shield * 0.6 + buffs + cleanse + selfHeal * 0.2,
      deb: deb
    };
  }

  function pctRank(vals, v) {
    if (!(v > 0)) return 0;
    let lo = 0, eq = 0;
    for (const x of vals) { if (x < v) lo++; else if (x === v) eq++; }
    return Math.round(100 * (lo + eq / 2) / vals.length);
  }

  let RO = null;
  function roster() {
    if (RO) return RO;
    const list = CHARACTERS.filter(c => c && c.id).map(c => ({ c, raw: rawScores(c) }));
    const dist = {};
    Object.keys(WEIGHTS).forEach(a => { dist[a] = list.map(o => o.raw[a]); });
    list.forEach(o => {
      o.pct = {};
      Object.keys(WEIGHTS).forEach(a => { o.pct[a] = pctRank(dist[a], o.raw[a]); });
      o.power = Object.keys(WEIGHTS).reduce((s, a) => s + WEIGHTS[a] * o.pct[a], 0);
    });
    const max = { hp: 1, atk: 1, def: 1, spd: 1 };
    list.forEach(o => Object.keys(max).forEach(k => { if (Number(o.c[k]) > max[k]) max[k] = Number(o.c[k]); }));
    RO = { list, byId: new Map(list.map(o => [o.c.id, o])), max };
    return RO;
  }

  function tagsOfMove(m) {
    const s = new Set();
    if (m.aoe) s.add('aoe');
    effectsOf(m).forEach(e => {
      switch (e.type) {
        case 'stun': case 'freeze': case 'fear': case 'charm': case 'slow': s.add(e.type); break;
        case 'damageOverTime': s.add(TAGS[e.status] ? e.status : 'dot'); break;
        case 'debuff': s.add(e.stat === 'atk' ? 'debAtk' : e.stat === 'def' ? 'debDef' : e.stat === 'spd' ? 'debSpd' : 'accDown'); break;
        case 'accuracyDown': s.add('accDown'); break;
        case 'healReduction': s.add('healRed'); break;
        case 'purgeBuffs': case 'removeBuffs': s.add('purge'); break;
        case 'ignoreShield': s.add('ignSh'); break;
        case 'tempAtk': s.add('buffAtk'); break;
        case 'tempDef': s.add('buffDef'); break;
        case 'tempSpd': s.add('buffSpd'); break;
        case 'critChance': s.add('crit'); break;
        case 'accuracyUp': s.add('accUp'); break;
        case 'heal': case 'healPct': case 'healTeam': s.add('heal'); break;
        case 'selfHealPct': s.add('selfHeal'); break;
        case 'shield': s.add('shield'); break;
        case 'lifesteal': s.add('lifesteal'); break;
        case 'reflectDamage': s.add('reflect'); break;
        case 'invulnerable': s.add('invul'); break;
        case 'cleanse': s.add('cleanse'); break;
        default: break;
      }
    });
    return s;
  }
  function tagsOfPassive(p) {
    const s = new Set();
    if (!p) return s;
    if (p.type === 'revive' || p.type === 'lastStand') s.add('revive');
    if (p.type === 'dodge') s.add('dodge');
    if (p.type === 'turnShield' || p.type === 'openingShield') s.add('shield');
    if (p.type === 'turnRegen' || p.type === 'endTurnRecover') s.add('selfHeal');
    if (p.type === 'unpredictable') s.add('crit');
    if (p.type === 'onHitBurnAll') s.add('burn');
    return s;
  }

  function analyze(ids) {
    const R = roster();
    const members = (ids || []).filter(Boolean).map(id => R.byId.get(id)).filter(Boolean);
    const n = members.length;
    const A = { n, members, axes: {}, power: 0, grade: GRADES[GRADES.length - 1], stats: {}, strengths: [], weaknesses: [],
      cov: [], groups: [], passives: [], classes: [], notes: [] };
    if (!n) return A;
    AX.forEach(a => { A.axes[a] = Math.round(members.reduce((s, m) => s + m.pct[a], 0) / n); });
    A.power = Math.round(members.reduce((s, m) => s + m.power, 0) / n);
    A.grade = gradeOf(A.power);
    A.stats = {
      hp: members.reduce((s, m) => s + (m.c.hp || 0), 0),
      atk: Math.round(members.reduce((s, m) => s + (m.c.atk || 0), 0) / n),
      def: Math.round(members.reduce((s, m) => s + (m.c.def || 0), 0) / n),
      spd: Math.round(members.reduce((s, m) => s + (m.c.spd || 0), 0) / n)
    };

    // efectos y estatus (cuántas habilidades los dan y quién)
    const counts = {};
    const bump = (k, name) => { const o = counts[k] || (counts[k] = { n: 0, by: new Set() }); o.n++; o.by.add(name); };
    members.forEach(o => {
      (o.c.moves || []).forEach(m => tagsOfMove(m).forEach(k => bump(k, o.c.name)));
      tagsOfPassive(o.c.passive).forEach(k => bump(k, o.c.name));
      if (o.c.passive && o.c.passive.name) A.passives.push({ who: o.c.name, name: o.c.passive.name, desc: o.c.passive.desc || '' });
    });
    A.counts = counts;
    A.groups = GROUPS.map(([gid, gl]) => ({
      id: gid, label: gl,
      items: Object.keys(counts).filter(k => TAGS[k] && TAGS[k][2] === gid)
        .map(k => ({ key: k, icon: TAGS[k][0], label: TAGS[k][1], n: counts[k].n, by: Array.from(counts[k].by) }))
        .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'es'))
    }));
    A.cov = COVERAGE.map(([icon, label, keys]) => {
      const nn = keys.reduce((s, k) => s + (counts[k] ? counts[k].n : 0), 0);
      return { icon, label, n: nn, ok: nn > 0 };
    });

    // puntos fuertes y débiles
    A.strengths = AX.filter(a => A.axes[a] >= STRONG).sort((x, y) => A.axes[y] - A.axes[x]).slice(0, 3);
    A.weaknesses = AX.filter(a => A.axes[a] <= WEAK).sort((x, y) => A.axes[x] - A.axes[y]).slice(0, 3);

    // clases
    const cc = {};
    members.forEach(o => (o.c.classes || []).forEach(k => { cc[k] = (cc[k] || 0) + 1; }));
    A.classes = Object.keys(cc).map(k => ({ k, n: cc[k] })).sort((a, b) => b.n - a.n);
    if (n === SIZE) {
      const hasRecover = ['heal', 'selfHeal', 'lifesteal', 'shield'].some(k => counts[k]);
      if (!hasRecover) A.notes.push('💔 Sin forma de recuperar vida');
      const mains = members.map(o => (o.c.classes || [])[0]);
      if (mains[0] && mains.every(k => k === mains[0])) A.notes.push('🔁 Clases repetidas|' + cap(mains[0]));
    }
    return A;
  }

  /* =========================================================
     ESTADO
     ========================================================= */
  let S = { ids: Array(SIZE).fill(null), name: '' };
  let active = 0;                 // hueco que se está rellenando
  let screen = null, built = false;
  let pk = { q: '', cls: '', sort: 'az' };
  let toastTimer = null, previewUrl = null, previewBlob = null, previewName = '';

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && typeof raw === 'object') {
        const R = roster();
        if (Array.isArray(raw.ids)) S.ids = Array.from({ length: SIZE }, (_, i) => (R.byId.has(raw.ids[i]) ? raw.ids[i] : null));
        if (typeof raw.name === 'string') S.name = raw.name.slice(0, NAME_MAX);
      }
    } catch (e) { /* datos corruptos: se ignoran */ }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* modo privado */ }
  }

  /* =========================================================
     ESTILOS
     ========================================================= */
  function injectCSS() {
    if ($('tb-css')) return;
    const st = document.createElement('style');
    st.id = 'tb-css';
    st.textContent = `
      .co-poster-panel.tb-poster .story-poster-subtitle{color:#7dd3fc!important}
      #tb-screen{position:fixed; inset:0; z-index:93; display:none; overflow-y:auto; -webkit-overflow-scrolling:touch; color:#eef4ff;
        padding:max(18px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(40px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));
        background:radial-gradient(circle at 12% 0%,rgba(56,189,248,.13),transparent 32%),radial-gradient(circle at 90% 10%,rgba(139,92,246,.16),transparent 34%),
          linear-gradient(180deg,rgba(2,6,23,.985),rgba(3,7,18,.998))}
      #tb-screen.open{display:block}
      #tb-screen *{box-sizing:border-box}
      #tb-screen button{font:inherit; color:inherit}
      .tb-wrap{max-width:1240px; margin:0 auto}
      .tb-top{display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:14px}
      .tb-top h2{margin:0; font-size:clamp(22px,3.4vw,32px); letter-spacing:-.03em;
        background:linear-gradient(90deg,#fff,#bae6fd,#c4b5fd); -webkit-background-clip:text; background-clip:text; color:transparent}
      .tb-sp{flex:1}
      .tb-btn{padding:8px 14px; min-height:38px; border-radius:12px; cursor:pointer; font-weight:700; font-size:13px; color:#e5edf8;
        border:1px solid rgba(148,163,184,.3); background:rgba(255,255,255,.05)}
      .tb-btn:hover:not(:disabled){border-color:rgba(125,211,252,.7); background:rgba(56,189,248,.16)}
      .tb-btn:disabled{opacity:.4; cursor:not-allowed}
      .tb-btn.prim{border-color:rgba(56,189,248,.7); background:linear-gradient(180deg,rgba(14,165,233,.9),rgba(3,105,161,.88)); color:#fff}
      .tb-grid{display:grid; grid-template-columns:minmax(0,1fr) 400px; gap:18px; align-items:start}
      .tb-main{min-width:0; display:flex; flex-direction:column; gap:14px}
      .tb-name{width:100%; padding:11px 14px; border-radius:14px; border:1px solid rgba(148,163,184,.28); background:rgba(255,255,255,.045);
        color:#fff; font-size:18px; font-weight:800; font-family:inherit; outline:none}
      .tb-name:focus{border-color:rgba(125,211,252,.8); box-shadow:0 0 0 3px rgba(56,189,248,.2)}
      .tb-slots{display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px}
      .tb-slot{position:relative; border-radius:18px; border:1px solid rgba(148,163,184,.22); background:linear-gradient(180deg,rgba(20,30,56,.92),rgba(10,16,34,.94));
        overflow:hidden; cursor:pointer; text-align:left; padding:0; display:flex; flex-direction:column}
      .tb-slot.active{box-shadow:0 0 0 2px rgba(56,189,248,.65)}
      .tb-slot.empty{align-items:center; justify-content:center; gap:4px; min-height:260px; border-style:dashed; color:#aab8cc; font-size:13px}
      .tb-slot.empty b{font-size:34px; font-weight:300; color:#7dd3fc; line-height:1}
      .tb-slot.empty small{color:#7d8ca4}
      .tb-slot.filled{border-color:color-mix(in srgb,var(--k) 55%,transparent)}
      .tb-portrait{position:relative; aspect-ratio:1/.82; background:radial-gradient(circle at 50% 0%,color-mix(in srgb,var(--k) 30%,transparent),transparent 70%),#0b1226; overflow:hidden}
      .tb-portrait img{width:100%; height:100%; object-fit:cover; object-position:center 18%; display:block}
      .tb-portrait::after{content:''; position:absolute; inset:auto 0 0 0; height:40%; background:linear-gradient(180deg,transparent,rgba(10,16,34,.96))}
      .tb-fb{width:100%; height:100%; display:flex; align-items:center; justify-content:center; font-size:48px; font-weight:800; color:#64748b}
      .tb-pow{position:absolute; right:8px; top:8px; z-index:2; width:46px; height:46px; border-radius:50%; display:flex; flex-direction:column; align-items:center; justify-content:center;
        background:rgba(6,10,22,.82); border:2px solid var(--k); font-weight:900; font-size:16px; line-height:1}
      .tb-pow small{font-size:8px; letter-spacing:.06em; color:#9fb0c9; font-weight:700; margin-top:1px}
      .tb-x{position:absolute; left:8px; top:8px; z-index:3; width:30px; height:30px; min-height:0; border-radius:50%; border:1px solid rgba(148,163,184,.4); background:rgba(6,10,22,.78);
        cursor:pointer; font-size:13px; line-height:1; padding:0}
      .tb-x:hover{background:rgba(239,68,68,.55)}
      .tb-sbody{padding:2px 12px 12px; display:flex; flex-direction:column; gap:7px}
      .tb-sname{font-weight:900; font-size:17px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
      .tb-cls{display:flex; flex-wrap:wrap; gap:4px}
      .tb-cls i{font-style:normal; font-size:10px; font-weight:800; letter-spacing:.04em; text-transform:uppercase; padding:2px 7px; border-radius:999px;
        color:var(--c); background:color-mix(in srgb,var(--c) 16%,transparent); border:1px solid color-mix(in srgb,var(--c) 45%,transparent)}
      .tb-bar{display:grid; grid-template-columns:34px 1fr 30px; align-items:center; gap:6px; font-size:11px; color:#9fb0c9}
      .tb-bar b{color:#eef4ff; text-align:right; font-size:12px}
      .tb-track{height:7px; border-radius:99px; background:rgba(255,255,255,.08); overflow:hidden}
      .tb-fill{height:100%; border-radius:99px}
      .tb-card{border-radius:18px; border:1px solid rgba(148,163,184,.2); background:rgba(255,255,255,.03); padding:14px 16px}
      .tb-card h3{margin:0 0 10px; font-size:12px; letter-spacing:.08em; text-transform:uppercase; color:#9db0cc; font-weight:800}
      .tb-hero{display:grid; grid-template-columns:minmax(0,1fr) 300px; gap:10px; align-items:center}
      .tb-bigrow{display:flex; align-items:center; gap:14px}
      .tb-big{font-size:clamp(54px,9vw,84px); font-weight:900; line-height:.95; letter-spacing:-.04em}
      .tb-big small{font-size:16px; color:#7d8ca4; font-weight:700; letter-spacing:0; margin-left:4px}
      .tb-grade{width:68px; height:68px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:36px; font-weight:900;
        color:var(--g); border:3px solid var(--g); background:color-mix(in srgb,var(--g) 14%,transparent); flex:none}
      .tb-gname{font-size:13px; color:#9fb0c9; margin-top:4px}
      .tb-axes{display:flex; flex-direction:column; gap:6px; margin-top:12px}
      .tb-ax{display:grid; grid-template-columns:104px 1fr 28px; align-items:center; gap:8px; font-size:12px; color:#c3d0e4}
      .tb-ax b{text-align:right; color:#fff}
      .tb-radar{width:100%; height:auto; max-width:320px; justify-self:center}
      .tb-tiles{display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px}
      .tb-tile4{padding:10px; border-radius:14px; background:rgba(255,255,255,.04); border:1px solid rgba(148,163,184,.16); text-align:center}
      .tb-tile4 b{display:block; font-size:22px; line-height:1.1}
      .tb-tile4 span{font-size:11px; color:#9fb0c9}
      .tb-two{display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px}
      .tb-sw li{list-style:none; display:flex; gap:9px; align-items:flex-start; padding:7px 0; font-size:13px; line-height:1.35; color:#cdd9ec}
      .tb-sw ul{margin:0; padding:0}
      .tb-sw li + li{border-top:1px solid rgba(148,163,184,.1)}
      .tb-sw li b{color:#fff; display:block}
      .tb-sw li > span:first-child{font-size:18px; width:24px; text-align:center}
      .tb-sw.good h3{color:#86efac}.tb-sw.bad h3{color:#fca5a5}
      .tb-empty{color:#8998ae; font-size:13px; padding:6px 0}
      .tb-cov{display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px}
      .tb-cv{display:flex; align-items:center; gap:7px; padding:8px 10px; border-radius:12px; font-size:12px; font-weight:700; border:1px solid rgba(148,163,184,.16); background:rgba(255,255,255,.03)}
      .tb-cv.ok{border-color:rgba(74,222,128,.45); background:rgba(34,197,94,.09); color:#bbf7d0}
      .tb-cv.no{color:#8998ae}
      .tb-cv em{margin-left:auto; font-style:normal; font-size:11px; opacity:.85}
      .tb-grp{margin-top:10px}
      .tb-grp:first-of-type{margin-top:0}
      .tb-grp > span{display:block; font-size:12px; color:#9fb0c9; margin-bottom:6px; font-weight:700}
      .tb-chips{display:flex; flex-wrap:wrap; gap:6px}
      .tb-chip{padding:4px 10px; border-radius:999px; font-size:12px; font-weight:700; border:1px solid rgba(148,163,184,.28); background:rgba(255,255,255,.05); color:#e5edf8}
      .tb-chip em{font-style:normal; color:#7dd3fc; margin-left:4px}
      .tb-pass{font-size:13px; color:#cdd9ec; line-height:1.4; padding:6px 0}
      .tb-pass + .tb-pass{border-top:1px solid rgba(148,163,184,.1)}
      .tb-pass b{color:#fff}
      .tb-warn{font-size:13px; color:#fcd34d; margin:0 0 10px}
      /* lista de personajes */
      .tb-picker{position:sticky; top:8px; border-radius:18px; border:1px solid rgba(148,163,184,.2); background:rgba(9,14,30,.92); padding:12px; display:flex; flex-direction:column;
        gap:10px; max-height:calc(100vh - 16px); min-width:0}
      .tb-ph{display:none; align-items:center; gap:8px}
      .tb-ph b{flex:1; font-size:16px}
      .tb-in{width:100%; padding:9px 12px; border-radius:12px; border:1px solid rgba(148,163,184,.28); background:rgba(255,255,255,.05); color:#fff; font-family:inherit; outline:none}
      .tb-in:focus{border-color:rgba(125,211,252,.8)}
      .tb-row{display:flex; gap:8px}
      .tb-sel{flex:1; padding:8px 10px; border-radius:12px; border:1px solid rgba(148,163,184,.28); background:#0d1628; color:#fff; font-family:inherit}
      .tb-fl{display:flex; gap:6px; overflow-x:auto; padding-bottom:2px; -webkit-overflow-scrolling:touch}
      .tb-fc{flex:none; padding:5px 11px; min-height:0; border-radius:999px; cursor:pointer; font-size:12px; font-weight:700; border:1px solid rgba(148,163,184,.28); background:rgba(255,255,255,.04); color:#cdd9ec}
      .tb-fc.on{border-color:var(--c,#7dd3fc); background:color-mix(in srgb,var(--c,#38bdf8) 22%,transparent); color:#fff}
      .tb-hint{font-size:11px; color:#7d8ca4; margin:0}
      .tb-gridc{display:grid; grid-template-columns:repeat(auto-fill,minmax(82px,1fr)); gap:8px; overflow-y:auto; -webkit-overflow-scrolling:touch; padding:2px 2px 6px; min-height:120px}
      .tb-t{position:relative; padding:0; min-height:0; border-radius:12px; cursor:pointer; overflow:hidden; border:1px solid rgba(148,163,184,.2); background:#0b1226; display:flex; flex-direction:column}
      .tb-t:hover{border-color:rgba(125,211,252,.7)}
      .tb-t.sel{border-color:#38bdf8; box-shadow:0 0 0 2px rgba(56,189,248,.5)}
      .tb-t .im{aspect-ratio:1; display:block; overflow:hidden}
      .tb-t img{width:100%; height:100%; object-fit:cover; object-position:center 18%; display:block}
      .tb-t .nm{font-size:10.5px; font-weight:700; padding:4px 3px 5px; text-align:center; white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
      .tb-t .pw{position:absolute; right:3px; top:3px; font-size:10px; font-weight:900; padding:1px 5px; border-radius:99px; background:rgba(6,10,22,.82); color:#fde68a}
      .tb-t .nn{position:absolute; left:3px; top:3px; width:20px; height:20px; border-radius:50%; background:#0ea5e9; color:#fff; font-size:12px; font-weight:900; display:none; align-items:center; justify-content:center}
      .tb-t.sel .nn{display:flex}
      .tb-none{grid-column:1/-1; text-align:center; color:#8998ae; padding:18px 0; font-size:13px}
      .tb-minis{display:none; gap:6px}
      .tb-mini{width:38px; height:38px; border-radius:10px; overflow:hidden; border:1px dashed rgba(148,163,184,.4); background:rgba(255,255,255,.04)}
      .tb-mini.f{border-style:solid; border-color:#38bdf8}
      .tb-mini.a{box-shadow:0 0 0 2px rgba(56,189,248,.6)}
      .tb-mini img{width:100%; height:100%; object-fit:cover; object-position:center 18%}
      .tb-toast{position:fixed; left:50%; bottom:22px; transform:translateX(-50%); z-index:10050; padding:10px 16px; border-radius:12px; background:rgba(8,14,28,.97);
        border:1px solid rgba(56,189,248,.5); color:#bae6fd; font-size:13px; max-width:min(92vw,520px); box-shadow:0 14px 34px rgba(0,0,0,.5); text-align:center}
      .tb-modal{position:fixed; inset:0; z-index:10040; display:flex; align-items:center; justify-content:center; padding:16px; background:rgba(2,6,16,.78)}
      .tb-mcard{width:min(900px,100%); max-height:92vh; overflow:auto; padding:16px; border-radius:18px; background:#0d1628; color:#e5edf8; border:1px solid rgba(56,189,248,.4);
        box-shadow:0 24px 60px rgba(0,0,0,.6); display:flex; flex-direction:column; gap:12px}
      .tb-mcard h3{margin:0; font-size:18px}
      .tb-mcard img.tb-prev{width:100%; height:auto; border-radius:12px; display:block; background:#050914}
      .tb-mbtns{display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end}
      .tb-mlist{display:flex; flex-direction:column; gap:8px}
      .tb-mt{display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:12px; cursor:pointer; text-align:left; border:1px solid rgba(148,163,184,.22); background:rgba(255,255,255,.04)}
      .tb-mt:hover{border-color:rgba(125,211,252,.7); background:rgba(56,189,248,.12)}
      .tb-mt b{flex:1; font-size:14px}
      .tb-mt .fs{display:flex; gap:3px}
      .tb-mt .fs span{width:34px; height:34px; border-radius:9px; overflow:hidden; background:#0b1226}
      .tb-mt img{width:100%; height:100%; object-fit:cover; object-position:center 18%}
      @media (max-width:980px){
        .tb-grid{grid-template-columns:minmax(0,1fr)}
        .tb-picker{position:fixed; inset:0; z-index:20; max-height:none; border-radius:0; display:none;
          padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left)); background:rgba(3,7,18,.985)}
        .tb-picker.open{display:flex}
        .tb-ph{display:flex}
        .tb-minis{display:flex}
        .tb-gridc{flex:1}
        .tb-hero{grid-template-columns:minmax(0,1fr)}
      }
      @media (max-width:640px){
        .tb-slots{gap:8px}
        .tb-sbody{padding:2px 8px 10px}
        .tb-sname{font-size:13px}
        .tb-bar{grid-template-columns:28px 1fr 24px; gap:4px; font-size:10px}
        .tb-tiles,.tb-cov{grid-template-columns:repeat(2,minmax(0,1fr))}
        .tb-two{grid-template-columns:minmax(0,1fr)}
        .tb-pow{width:38px; height:38px; font-size:13px}
        .tb-pow small{display:none}
        .tb-cls i{font-size:9px; padding:1px 5px}
        .tb-slot.empty{min-height:180px}
        .tb-ax{grid-template-columns:92px 1fr 26px}
      }
    `;
    document.head.appendChild(st);
  }

  /* =========================================================
     PANTALLA
     ========================================================= */
  const imgTag = (src, name) =>
    `<img src="${esc(src)}" alt="${esc(name)}" loading="lazy" decoding="async" data-fb="${esc((name || '?').slice(0, 2).toUpperCase())}">`;

  function ensureScreen() {
    if (screen) return screen;
    screen = document.createElement('div');
    screen.id = 'tb-screen';
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-label', 'Team Builder');
    document.body.appendChild(screen);
    screen.addEventListener('error', ev => {
      const im = ev.target;
      if (im && im.tagName === 'IMG' && im.dataset.fb != null) {
        const fb = document.createElement('div');
        fb.className = 'tb-fb'; fb.textContent = im.dataset.fb;
        im.replaceWith(fb);
      }
    }, true);
    screen.addEventListener('click', onClick);
    screen.addEventListener('input', onInput);
    screen.addEventListener('change', onInput);
    return screen;
  }

  function buildShell() {
    const R = roster();
    const classes = Array.from(new Set(R.list.flatMap(o => o.c.classes || [])));
    const cnt = k => R.list.filter(o => (o.c.classes || []).includes(k)).length;
    classes.sort((a, b) => cnt(b) - cnt(a));
    screen.innerHTML = `
      <div class="tb-wrap">
        <div class="tb-top">
          <button class="tb-btn" data-act="back">← Volver</button>
          <h2>🧩 Team Builder</h2>
          <span class="tb-sp"></span>
          <button class="tb-btn" data-act="random">🎲 Completar al azar</button>
          <button class="tb-btn" data-act="clear">🧹 Limpiar</button>
          <button class="tb-btn" data-act="teams">📂 Mis equipos</button>
          <button class="tb-btn prim" data-act="export" id="tb-export">🖼️ Exportar imagen</button>
        </div>
        <div class="tb-grid">
          <div class="tb-main">
            <input id="tb-name" class="tb-name" type="text" maxlength="${NAME_MAX}" placeholder="Nombre del equipo" autocomplete="off">
            <div class="tb-slots" id="tb-slots"></div>
            <div id="tb-analysis" style="display:flex;flex-direction:column;gap:14px"></div>
          </div>
          <aside class="tb-picker" id="tb-picker">
            <div class="tb-ph"><b>Elegir personaje</b><div class="tb-minis" id="tb-minis"></div><button class="tb-btn prim" data-act="done">Listo</button></div>
            <input id="tb-q" class="tb-in" type="search" placeholder="Buscar personaje o clase…" autocomplete="off">
            <div class="tb-row">
              <select id="tb-sort" class="tb-sel" aria-label="Ordenar">
                <option value="az">Nombre (A-Z)</option><option value="pow">Poder</option>
                <option value="hp">HP</option><option value="atk">ATK</option><option value="def">DEF</option><option value="spd">SPD</option>
              </select>
            </div>
            <div class="tb-fl" id="tb-fl">
              <button class="tb-fc on" data-act="cls" data-k="">Todas</button>
              ${classes.map(k => `<button class="tb-fc" data-act="cls" data-k="${esc(k)}" style="--c:${classColor(k)}">${esc(cap(k))}</button>`).join('')}
            </div>
            <p class="tb-hint">Haz clic en un personaje para añadirlo, otra vez para quitarlo.</p>
            <div class="tb-gridc" id="tb-gridc"></div>
          </aside>
        </div>
      </div>`;
    built = true;
  }

  function pickerList() {
    const R = roster();
    const q = norm(pk.q);
    let L = R.list.filter(o => {
      if (pk.cls && !(o.c.classes || []).includes(pk.cls)) return false;
      if (!q) return true;
      return norm(o.c.name).includes(q) || norm((o.c.classes || []).join(' ')).includes(q);
    });
    const by = pk.sort;
    if (by === 'az') L.sort((a, b) => String(a.c.name).localeCompare(String(b.c.name), 'es'));
    else if (by === 'pow') L.sort((a, b) => b.power - a.power);
    else L.sort((a, b) => (b.c[by] || 0) - (a.c[by] || 0) || String(a.c.name).localeCompare(String(b.c.name), 'es'));
    return L;
  }

  function renderPicker() {
    const grid = $('tb-gridc');
    if (!grid) return;
    const L = pickerList();
    grid.innerHTML = L.length ? L.map(o => `
      <button class="tb-t" data-act="pick" data-id="${esc(o.c.id)}" title="${esc(o.c.name)}">
        <span class="im">${imgTag(o.c.img, o.c.name)}</span>
        <span class="nm">${esc(o.c.name)}</span>
        <span class="pw">${Math.round(o.power)}</span><span class="nn"></span>
      </button>`).join('') : '<div class="tb-none">Sin resultados</div>';
    refreshPickerState();
  }

  function refreshPickerState() {
    const grid = $('tb-gridc');
    if (!grid) return;
    grid.querySelectorAll('.tb-t').forEach(b => {
      const i = S.ids.indexOf(b.dataset.id);
      b.classList.toggle('sel', i >= 0);
      const nn = b.querySelector('.nn');
      if (nn) nn.textContent = i >= 0 ? String(i + 1) : '';
    });
    const minis = $('tb-minis');
    if (minis) {
      const R = roster();
      minis.innerHTML = S.ids.map((id, i) => {
        const o = id && R.byId.get(id);
        return `<span class="tb-mini${o ? ' f' : ''}${i === active ? ' a' : ''}">${o ? imgTag(o.c.img, o.c.name) : ''}</span>`;
      }).join('');
    }
  }

  function slotHTML(i, R) {
    const o = S.ids[i] && R.byId.get(S.ids[i]);
    if (!o) {
      return `<button class="tb-slot empty${i === active ? ' active' : ''}" data-act="slot" data-i="${i}"><b>＋</b>Elegir personaje<small>Hueco ${i + 1}</small></button>`;
    }
    const c = o.c, k = classColor((c.classes || [])[0]);
    return `
      <div class="tb-slot filled${i === active ? ' active' : ''}" data-act="slot" data-i="${i}" style="--k:${k}">
        <div class="tb-portrait">
          <button class="tb-x" data-act="remove" data-i="${i}" aria-label="Quitar" title="Quitar">✕</button>
          <span class="tb-pow">${Math.round(o.power)}<small>PWR</small></span>
          ${imgTag(c.img, c.name)}
        </div>
        <div class="tb-sbody">
          <div class="tb-sname">${esc(c.name)}</div>
          <div class="tb-cls">${(c.classes || []).map(x => `<i style="--c:${classColor(x)}">${esc(x)}</i>`).join('')}</div>
          ${STATS.map(s => `<div class="tb-bar"><span>${s.label}</span><div class="tb-track"><div class="tb-fill" style="width:${Math.min(100, Math.round(100 * (c[s.k] || 0) / R.max[s.k]))}%;background:${s.color}"></div></div><b>${c[s.k] || 0}</b></div>`).join('')}
        </div>
      </div>`;
  }

  function radarSVG(vals, color) {
    const w = 300, h = 240, cx = w / 2, cy = h / 2, Rr = 72;
    const ang = i => -Math.PI / 2 + i * Math.PI * 2 / AX.length;
    const pt = (i, f) => [cx + Math.cos(ang(i)) * Rr * f, cy + Math.sin(ang(i)) * Rr * f];
    const fmt = p => p.map(n => n.toFixed(1)).join(',');
    const poly = f => AX.map((_, i) => fmt(pt(i, f))).join(' ');
    const shape = AX.map((a, i) => fmt(pt(i, (vals[a] || 0) / 100))).join(' ');
    const labels = AX.map((a, i) => {
      const x = cx + Math.cos(ang(i)) * (Rr + 14), y = cy + Math.sin(ang(i)) * (Rr + 14);
      const anchor = Math.abs(Math.cos(ang(i))) < 0.2 ? 'middle' : (Math.cos(ang(i)) > 0 ? 'start' : 'end');
      return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}" font-size="11" font-weight="700" fill="#b8c7de">${esc(tr(AXIS[a].label))} ${vals[a] || 0}</text>`;
    }).join('');
    return `<svg class="tb-radar" viewBox="0 0 ${w} ${h}" role="img" aria-label="Radar">
      ${[0.25, 0.5, 0.75, 1].map(f => `<polygon points="${poly(f)}" fill="none" stroke="rgba(148,163,184,.22)" stroke-width="1"/>`).join('')}
      ${AX.map((_, i) => { const p = pt(i, 1); return `<line x1="${cx}" y1="${cy}" x2="${p[0].toFixed(1)}" y2="${p[1].toFixed(1)}" stroke="rgba(148,163,184,.18)"/>`; }).join('')}
      <polygon points="${shape}" fill="${color}" fill-opacity=".28" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/>
      ${AX.map((a, i) => { const p = pt(i, (vals[a] || 0) / 100); return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.2" fill="${color}"/>`; }).join('')}
      ${labels}</svg>`;
  }

  function accentOf(A) {
    if (A.classes && A.classes.length) return classColor(A.classes[0].k);
    return '#38bdf8';
  }

  function renderAnalysis(A, R) {
    const box = $('tb-analysis');
    if (!box) return;
    if (!A.n) {
      box.innerHTML = '<div class="tb-card"><p class="tb-empty" style="margin:0">Elige personajes para ver el análisis del equipo.</p></div>';
      return;
    }
    const g = A.grade, accent = accentOf(A);
    const sw = (list, kind) => list.length
      ? `<ul>${list.map(a => `<li><span>${AXIS[a].icon}</span><div><b>${esc(tr(AXIS[a].label))} · ${A.axes[a]}</b>${esc(tr(kind === 'good' ? AXIS[a].hi : AXIS[a].lo))}</div></li>`).join('')}</ul>`
      : `<p class="tb-empty">${kind === 'good' ? 'Sin puntos fuertes destacados: equipo equilibrado.' : 'Sin puntos débiles claros 👌'}</p>`;
    const notes = A.notes.map(nn => { const [t, extra] = nn.split('|'); return `<li><span>${esc(t.slice(0, 2))}</span><div><b>${esc(tr(t) === t ? t.slice(2).trim() : tr(t).replace(/^\S+\s*/, ''))}${extra ? ' · ' + esc(extra) : ''}</b></div></li>`; }).join('');
    box.innerHTML = `
      ${A.n < SIZE ? '<p class="tb-warn">Equipo incompleto: elige 3 personajes para un análisis completo.</p>' : ''}
      <div class="tb-card">
        <h3>Poder medio</h3>
        <div class="tb-hero">
          <div>
            <div class="tb-bigrow">
              <div class="tb-big">${A.power}<small>/100</small></div>
              <div><div class="tb-grade" style="--g:${g.color}">${g.g}</div></div>
            </div>
            <div class="tb-gname">${esc(tr(g.name))}</div>
            <div class="tb-axes">
              ${AX.map(a => `<div class="tb-ax"><span>${AXIS[a].icon} ${esc(tr(AXIS[a].label))}</span><div class="tb-track"><div class="tb-fill" style="width:${A.axes[a]}%;background:${accent}"></div></div><b>${A.axes[a]}</b></div>`).join('')}
            </div>
          </div>
          ${radarSVG(A.axes, accent)}
        </div>
      </div>
      <div class="tb-card">
        <h3>Estadísticas del equipo</h3>
        <div class="tb-tiles">
          <div class="tb-tile4"><b style="color:#4ade80">${A.stats.hp}</b><span>HP total</span></div>
          <div class="tb-tile4"><b style="color:#fb7185">${A.stats.atk}</b><span>ATK medio</span></div>
          <div class="tb-tile4"><b style="color:#38bdf8">${A.stats.def}</b><span>DEF media</span></div>
          <div class="tb-tile4"><b style="color:#fbbf24">${A.stats.spd}</b><span>SPD media</span></div>
        </div>
      </div>
      <div class="tb-two">
        <div class="tb-card tb-sw good"><h3>Puntos fuertes</h3>${sw(A.strengths, 'good')}</div>
        <div class="tb-card tb-sw bad"><h3>Puntos débiles</h3>${sw(A.weaknesses, 'bad')}${notes ? `<ul>${notes}</ul>` : ''}</div>
      </div>
      <div class="tb-card">
        <h3>Cobertura</h3>
        <div class="tb-cov">${A.cov.map(v => `<div class="tb-cv ${v.ok ? 'ok' : 'no'}"><span>${v.ok ? v.icon : '✖'}</span><span>${esc(tr(v.label))}</span>${v.ok ? `<em>×${v.n}</em>` : ''}</div>`).join('')}</div>
      </div>
      <div class="tb-card">
        <h3>Efectos y estatus</h3>
        ${A.groups.filter(gr => gr.items.length).map(gr => `
          <div class="tb-grp"><span>${esc(tr(gr.label))}</span><div class="tb-chips">
            ${gr.items.map(it => `<span class="tb-chip" title="${esc(it.by.join(', '))}">${it.icon} ${esc(tr(it.label))}<em>×${it.n}</em></span>`).join('')}
          </div></div>`).join('') || '<p class="tb-empty">Sin efectos especiales.</p>'}
      </div>
      ${A.classes.length || A.passives.length ? `<div class="tb-card">
        ${A.classes.length ? `<h3>Clases</h3><div class="tb-chips" style="margin-bottom:${A.passives.length ? 12 : 0}px">${A.classes.map(x => `<span class="tb-chip" style="border-color:${classColor(x.k)}88;color:${classColor(x.k)}">${esc(cap(x.k))}<em>×${x.n}</em></span>`).join('')}</div>` : ''}
        ${A.passives.length ? `<h3>Pasivas</h3>${A.passives.map(p => `<div class="tb-pass"><b>${esc(p.who)} · ${esc(p.name)}</b><br>${esc(p.desc)}</div>`).join('')}` : ''}
      </div>` : ''}`;
  }

  function render() {
    if (!built) return;
    const R = roster();
    const A = analyze(S.ids);
    $('tb-slots').innerHTML = [0, 1, 2].map(i => slotHTML(i, R)).join('');
    renderAnalysis(A, R);
    const nm = $('tb-name');
    if (nm && document.activeElement !== nm) nm.value = S.name;
    const ex = $('tb-export');
    if (ex) { ex.disabled = A.n < SIZE; ex.title = A.n < SIZE ? tr('Elige 3 personajes para exportar.') : ''; }
    refreshPickerState();
  }

  /* =========================================================
     ACCIONES
     ========================================================= */
  const pickerOpen = () => { const p = $('tb-picker'); return !!(p && p.classList.contains('open')); };
  const narrow = () => window.matchMedia && window.matchMedia('(max-width:980px)').matches;
  function openPicker(i) {
    if (Number.isInteger(i)) active = i;
    const p = $('tb-picker');
    if (narrow() && p) p.classList.add('open');
    render();
  }
  function closePicker() { const p = $('tb-picker'); if (p) p.classList.remove('open'); }

  function firstEmpty() { return S.ids.findIndex(x => !x); }

  function pickChar(id) {
    const at = S.ids.indexOf(id);
    if (at >= 0) { S.ids[at] = null; active = at; }
    else {
      let t = (S.ids[active] == null) ? active : firstEmpty();
      if (t < 0) t = active;
      S.ids[t] = id;
      const nx = firstEmpty();
      active = nx >= 0 ? nx : t;
    }
    persist(); render();
  }

  function randomFill() {
    const R = roster();
    const free = R.list.map(o => o.c.id).filter(id => !S.ids.includes(id));
    for (let i = 0; i < SIZE; i++) {
      if (!S.ids[i] && free.length) S.ids[i] = free.splice(Math.floor(Math.random() * free.length), 1)[0];
    }
    persist(); render();
  }

  function onClick(ev) {
    const el = ev.target.closest && ev.target.closest('[data-act]');
    if (!el || !screen.contains(el)) return;
    const act = el.dataset.act;
    if (act === 'back') closeScreen();
    else if (act === 'random') randomFill();
    else if (act === 'clear') { S.ids = Array(SIZE).fill(null); active = 0; persist(); render(); }
    else if (act === 'teams') openTeamsModal();
    else if (act === 'export') exportImage();
    else if (act === 'slot') openPicker(Number(el.dataset.i));
    else if (act === 'remove') { ev.stopPropagation(); const i = Number(el.dataset.i); S.ids[i] = null; active = i; persist(); render(); }
    else if (act === 'pick') pickChar(el.dataset.id);
    else if (act === 'done') closePicker();
    else if (act === 'cls') {
      pk.cls = el.dataset.k || '';
      screen.querySelectorAll('.tb-fc').forEach(b => b.classList.toggle('on', b === el));
      renderPicker();
    }
  }

  let qTimer = null;
  function onInput(ev) {
    const t = ev.target;
    if (t.id === 'tb-name') { S.name = t.value.slice(0, NAME_MAX); persist(); }
    else if (t.id === 'tb-q') { pk.q = t.value; clearTimeout(qTimer); qTimer = setTimeout(renderPicker, 120); }
    else if (t.id === 'tb-sort') { pk.sort = t.value; renderPicker(); }
  }

  function toast(msg, ms) {
    let t = $('tb-toast');
    if (!t) { t = document.createElement('div'); t.id = 'tb-toast'; t.className = 'tb-toast'; document.body.appendChild(t); }
    t.textContent = tr(msg);
    t.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.style.display = 'none'; }, ms || 4200);
  }

  /* ---------- Mis equipos (los de equipos.js) ---------- */
  function savedTeams() {
    const out = [];
    try {
      const raw = JSON.parse(localStorage.getItem('batalla-equipos'));
      if (Array.isArray(raw)) raw.forEach(t => { if (t && Array.isArray(t.ids) && t.ids.length === SIZE) out.push({ name: String(t.name || ''), ids: t.ids.slice() }); });
    } catch (e) { /* sin equipos */ }
    return out;
  }
  function closeModal() {
    const m = $('tb-modal');
    if (m) m.remove();
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
    previewBlob = null;
  }
  function openTeamsModal() {
    closeModal();
    const R = roster();
    const list = savedTeams().filter(t => t.ids.some(id => R.byId.has(id)));
    const m = document.createElement('div');
    m.id = 'tb-modal'; m.className = 'tb-modal';
    m.innerHTML = `<div class="tb-mcard"><h3>📂 ${esc(tr('Mis equipos guardados'))}</h3>
      ${list.length ? `<div class="tb-mlist">${list.map((t, i) => `
        <button class="tb-mt" data-m="load" data-i="${i}"><b>${esc(t.name || ('Equipo ' + (i + 1)))}</b>
          <span class="fs">${t.ids.map(id => { const o = R.byId.get(id); return `<span>${o ? imgTag(o.c.img, o.c.name) : ''}</span>`; }).join('')}</span></button>`).join('')}</div>`
        : `<p class="tb-empty">${esc(tr('Aún no tienes equipos guardados. Se guardan en la pantalla de selección de personajes.'))}</p>`}
      <div class="tb-mbtns"><button class="tb-btn" data-m="close">Cerrar</button></div></div>`;
    document.body.appendChild(m);
    m.addEventListener('error', ev => {
      const im = ev.target;
      if (im && im.tagName === 'IMG' && im.dataset.fb != null) im.replaceWith(Object.assign(document.createElement('span'), { textContent: im.dataset.fb }));
    }, true);
    m.addEventListener('click', ev => {
      const b = ev.target.closest('[data-m]');
      if (ev.target === m || (b && b.dataset.m === 'close')) { closeModal(); return; }
      if (b && b.dataset.m === 'load') {
        const t = list[Number(b.dataset.i)];
        if (t) {
          S.ids = Array.from({ length: SIZE }, (_, k) => (R.byId.has(t.ids[k]) ? t.ids[k] : null));
          if (t.name) S.name = t.name.slice(0, NAME_MAX);
          active = Math.max(0, firstEmpty());
          persist(); render(); closeModal();
        }
      }
    });
  }

  /* =========================================================
     EXPORTAR IMAGEN (lienzo 1600×900)
     ========================================================= */
  const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  const font = (w, s) => `${w} ${s}px ${FONT}`;

  function loadImg(src, ms) {
    return new Promise(res => {
      if (!src) { res(null); return; }
      const im = new Image();
      let done = false;
      const fin = v => { if (!done) { done = true; clearTimeout(tm); res(v); } };
      const tm = setTimeout(() => fin(null), ms || 9000);
      im.onload = () => fin(im.naturalWidth > 0 ? im : null);
      im.onerror = () => fin(null);
      im.src = src;
    });
  }

  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function cover(g, im, x, y, w, h, fy) {
    const s = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
    g.drawImage(im, x + (w - dw) / 2, y + (h - dh) * (fy == null ? 0.18 : fy), dw, dh);
  }
  function fit(g, text, maxW, size, weight, min) {
    let s = size;
    g.font = font(weight, s);
    while (s > (min || 14) && g.measureText(text).width > maxW) { s -= 2; g.font = font(weight, s); }
    if (g.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }
  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function spaced(g, px) { if ('letterSpacing' in g) g.letterSpacing = px + 'px'; }

  /* datos del perfil para la cabecera: nombre, icono y marco */
  function profileInfo() {
    const info = { name: '', avatarSrc: null, frameSrc: null, pad: 9 };
    try {
      const snap = window.PERFIL && typeof window.PERFIL.snapshot === 'function' ? window.PERFIL.snapshot() : null;
      if (snap) {
        info.name = String(snap.name || '').trim();
        const av = snap.avatar && window.PERFIL.charById ? window.PERFIL.charById(snap.avatar) : null;
        if (av) info.avatarSrc = av.img;
      }
      const fid = window.MARCOS && typeof window.MARCOS.equipped === 'function' ? window.MARCOS.equipped() : null;
      if (fid) {
        const fr = document.querySelector('#pf-chip .mk-fr');
        if (fr && (fr.currentSrc || fr.src)) info.frameSrc = fr.currentSrc || fr.src;
        const def = window.MARCOS.list ? window.MARCOS.list().find(f => f.id === fid) : null;
        if (def) {
          if (!info.frameSrc) info.frameSrc = 'marcos/' + encodeURI(def.file || (def.id + '.PNG'));
          if (Number.isFinite(def.pad)) info.pad = def.pad;
        }
      }
    } catch (e) { /* sin perfil */ }
    return info;
  }

  async function renderCard(A, withImages) {
    const W = 1600, H = 900;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const accent = accentOf(A), accent2 = '#38bdf8';
    const prof = profileInfo();
    const playerName = prof.name || tr('Jugador');
    const teamName = (S.name || '').trim() || tr('Mi equipo');
    const lang = window.I18N && window.I18N.lang === 'en' ? 'en-GB' : 'es-ES';
    const dateStr = new Date().toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });

    // imágenes
    const imgs = {};
    let avatarImg = null, frameImg = null;
    if (withImages) {
      const jobs = A.members.map(o => loadImg(o.c.img).then(im => { imgs[o.c.id] = im; }));
      jobs.push(loadImg(prof.avatarSrc).then(im => { avatarImg = im; }));
      jobs.push(loadImg(prof.frameSrc).then(im => { frameImg = im; }));
      await Promise.all(jobs);
    }

    /* ----- fondo ----- */
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#050914'); bg.addColorStop(0.55, '#0b1226'); bg.addColorStop(1, '#130b2b');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    let rg = g.createRadialGradient(W * 0.12, -40, 20, W * 0.12, -40, 760);
    rg.addColorStop(0, hexA(accent, 0.30)); rg.addColorStop(1, hexA(accent, 0));
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    rg = g.createRadialGradient(W * 0.95, H * 1.02, 20, W * 0.95, H * 1.02, 700);
    rg.addColorStop(0, 'rgba(139,92,246,.26)'); rg.addColorStop(1, 'rgba(139,92,246,0)');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    g.save();
    g.strokeStyle = 'rgba(255,255,255,.028)'; g.lineWidth = 1;
    for (let x = -H; x < W; x += 30) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
    g.restore();
    const fr = g.createLinearGradient(0, 0, W, H);
    fr.addColorStop(0, hexA(accent, 0.8)); fr.addColorStop(0.5, 'rgba(148,163,184,.18)'); fr.addColorStop(1, 'rgba(139,92,246,.8)');
    g.strokeStyle = fr; g.lineWidth = 2.5; rr(g, 22, 22, W - 44, H - 44, 30); g.stroke();

    /* ----- cabecera: icono + nombre ----- */
    const S0 = 104, ax = 66, ay = 50;                 // caja del icono
    g.save();
    g.shadowColor = hexA(accent, 0.6); g.shadowBlur = 24;
    g.beginPath(); g.arc(ax + S0 / 2, ay + S0 / 2, S0 / 2 + 3, 0, Math.PI * 2); g.fillStyle = '#0b1226'; g.fill();
    g.restore();
    const inner = S0 * (1 - 2 * prof.pad / 100), ix = ax + S0 * prof.pad / 100, iy = ay + S0 * prof.pad / 100;
    g.save();
    g.beginPath(); g.arc(ix + inner / 2, iy + inner / 2, inner / 2, 0, Math.PI * 2); g.closePath(); g.clip();
    if (avatarImg) cover(g, avatarImg, ix, iy, inner, inner, 0.18);
    else {
      g.fillStyle = '#16203d'; g.fillRect(ix, iy, inner, inner);
      g.fillStyle = '#7dd3fc'; g.font = font('700', 46); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('🎮', ix + inner / 2, iy + inner / 2 + 2);
    }
    g.restore();
    if (frameImg) g.drawImage(frameImg, ax - S0 * 0.06, ay - S0 * 0.06, S0 * 1.12, S0 * 1.12);
    else { g.strokeStyle = hexA(accent, 0.9); g.lineWidth = 4; g.beginPath(); g.arc(ax + S0 / 2, ay + S0 / 2, S0 / 2 + 1, 0, Math.PI * 2); g.stroke(); }

    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#7dd3fc'; g.font = font('800', 15); spaced(g, 3);
    g.fillText(tr('Entrenador').toUpperCase(), 196, 82); spaced(g, 0);
    g.fillStyle = '#ffffff';
    g.fillText(fit(g, playerName, 560, 46, '900', 22), 196, 128);
    g.fillStyle = '#8fa1bd'; g.font = font('600', 17);
    g.fillText('Papu no Filosophy', 196, 156);

    g.textAlign = 'right';
    g.fillStyle = hexA(accent, 1); g.font = font('800', 15); spaced(g, 4);
    g.fillText('TEAM BUILDER', W - 66, 78); spaced(g, 0);
    const tg = g.createLinearGradient(W - 700, 0, W - 66, 0);
    tg.addColorStop(0, '#ffffff'); tg.addColorStop(1, '#bae6fd');
    g.fillStyle = tg;
    g.fillText(fit(g, teamName, 640, 54, '900', 26), W - 66, 128);
    g.fillStyle = '#8fa1bd'; g.font = font('600', 17);
    g.fillText(dateStr, W - 66, 156);
    g.textAlign = 'left';
    const dv = g.createLinearGradient(66, 0, W - 66, 0);
    dv.addColorStop(0, hexA(accent, 0.7)); dv.addColorStop(1, 'rgba(139,92,246,.35)');
    g.fillStyle = dv; g.fillRect(66, 176, W - 132, 2);

    /* ----- tarjetas de personajes ----- */
    const R = roster();
    const cx0 = 66, cy0 = 198, cw = 338, ch = 440, gap = 18;
    A.members.forEach((o, i) => {
      const c = o.c, k = classColor((c.classes || [])[0]);
      const x = cx0 + i * (cw + gap), y = cy0;
      g.save();
      g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 28; g.shadowOffsetY = 10;
      rr(g, x, y, cw, ch, 24);
      const cg = g.createLinearGradient(0, y, 0, y + ch);
      cg.addColorStop(0, 'rgba(24,34,62,.97)'); cg.addColorStop(1, 'rgba(10,15,32,.98)');
      g.fillStyle = cg; g.fill();
      g.restore();
      // retrato
      const ph = 236;
      g.save();
      rr(g, x, y, cw, ch, 24); g.clip();
      const pg = g.createRadialGradient(x + cw / 2, y, 10, x + cw / 2, y, 260);
      pg.addColorStop(0, hexA(k, 0.38)); pg.addColorStop(1, hexA(k, 0));
      g.fillStyle = '#0b1226'; g.fillRect(x, y, cw, ph);
      g.fillStyle = pg; g.fillRect(x, y, cw, ph);
      const im = imgs[c.id];
      g.save(); g.beginPath(); g.rect(x, y, cw, ph); g.clip();
      if (im) cover(g, im, x, y, cw, ph, 0.18);
      else {
        g.fillStyle = '#64748b'; g.font = font('800', 70); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(c.name).slice(0, 2).toUpperCase(), x + cw / 2, y + ph / 2); g.textBaseline = 'alphabetic';
      }
      g.restore();
      const fade = g.createLinearGradient(0, y + ph - 110, 0, y + ph);
      fade.addColorStop(0, 'rgba(10,15,32,0)'); fade.addColorStop(1, 'rgba(14,20,40,.98)');
      g.fillStyle = fade; g.fillRect(x, y + ph - 110, cw, 110);
      g.restore();
      // borde
      g.strokeStyle = hexA(k, 0.7); g.lineWidth = 2.5; rr(g, x, y, cw, ch, 24); g.stroke();
      // insignia de poder
      const bx = x + cw - 44, by = y + 44;
      g.beginPath(); g.arc(bx, by, 29, 0, Math.PI * 2); g.fillStyle = 'rgba(6,10,22,.88)'; g.fill();
      g.lineWidth = 3; g.strokeStyle = k; g.stroke();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = font('900', 24); g.fillText(String(Math.round(o.power)), bx, by + 5);
      g.fillStyle = '#9fb0c9'; g.font = font('800', 9); spaced(g, 1); g.fillText('PWR', bx, by + 19); spaced(g, 0);
      // número
      g.beginPath(); g.arc(x + 34, y + 34, 18, 0, Math.PI * 2); g.fillStyle = 'rgba(6,10,22,.82)'; g.fill();
      g.fillStyle = k; g.font = font('900', 20); g.fillText(String(i + 1), x + 34, y + 41);
      // nombre y clases
      g.textAlign = 'left';
      g.fillStyle = '#ffffff';
      g.fillText(fit(g, c.name, cw - 44, 32, '900', 18), x + 22, y + 270);
      let px = x + 22;
      (c.classes || []).slice(0, 3).forEach(cl => {
        const label = cl.toUpperCase();
        g.font = font('800', 12); spaced(g, 1);
        const tw = g.measureText(label).width + 18;
        if (px + tw > x + cw - 14) { spaced(g, 0); return; }
        const col = classColor(cl);
        rr(g, px, y + 282, tw, 24, 12); g.fillStyle = hexA(col, 0.16); g.fill();
        g.strokeStyle = hexA(col, 0.6); g.lineWidth = 1.5; g.stroke();
        g.fillStyle = col; g.fillText(label, px + 9, y + 299); spaced(g, 0);
        px += tw + 6;
      });
      // barras
      STATS.forEach((s, j) => {
        const ry = y + 334 + j * 26;
        g.fillStyle = '#9fb0c9'; g.font = font('800', 14); g.fillText(s.label, x + 22, ry + 4);
        const bx0 = x + 70, bw = cw - 70 - 66;
        rr(g, bx0, ry - 8, bw, 12, 6); g.fillStyle = 'rgba(255,255,255,.09)'; g.fill();
        const f = Math.max(0.03, Math.min(1, (c[s.k] || 0) / R.max[s.k]));
        rr(g, bx0, ry - 8, bw * f, 12, 6); g.fillStyle = s.color; g.fill();
        g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.font = font('800', 16); g.fillText(String(c[s.k] || 0), x + cw - 22, ry + 5); g.textAlign = 'left';
      });
    });

    /* ----- panel de poder medio + radar ----- */
    const px0 = cx0 + 3 * cw + 3 * gap, pw = W - 66 - px0, py0 = cy0;
    g.save();
    rr(g, px0, py0, pw, ch, 24);
    g.fillStyle = 'rgba(16,24,46,.9)'; g.fill();
    g.strokeStyle = hexA(A.grade.color, 0.55); g.lineWidth = 2.5; g.stroke();
    g.restore();
    g.fillStyle = '#9db0cc'; g.font = font('800', 14); spaced(g, 3);
    g.fillText(tr('PODER MEDIO'), px0 + 26, py0 + 40); spaced(g, 0);
    g.fillStyle = '#ffffff'; g.font = font('900', 96);
    g.fillText(String(A.power), px0 + 24, py0 + 130);
    const nw = g.measureText(String(A.power)).width;
    g.fillStyle = '#6b7a93'; g.font = font('700', 20); g.fillText('/100', px0 + 30 + nw, py0 + 130);
    const gx = px0 + pw - 62, gy = py0 + 92;
    g.beginPath(); g.arc(gx, gy, 40, 0, Math.PI * 2); g.fillStyle = hexA(A.grade.color, 0.16); g.fill();
    g.lineWidth = 4; g.strokeStyle = A.grade.color; g.stroke();
    g.fillStyle = A.grade.color; g.font = font('900', 48); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(A.grade.g, gx, gy + 3); g.textBaseline = 'alphabetic';
    g.font = font('700', 14); g.fillStyle = '#9fb0c9'; g.fillText(tr(A.grade.name), gx, gy + 62); g.textAlign = 'left';
    // radar
    const rcx = px0 + pw / 2, rcy = py0 + 304, rad = 82;
    const ptr = (i, f) => { const a = -Math.PI / 2 + i * Math.PI * 2 / AX.length; return [rcx + Math.cos(a) * rad * f, rcy + Math.sin(a) * rad * f]; };
    [0.25, 0.5, 0.75, 1].forEach(f => {
      g.beginPath(); AX.forEach((_, i) => { const p = ptr(i, f); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.closePath();
      g.strokeStyle = 'rgba(148,163,184,.25)'; g.lineWidth = 1; g.stroke();
    });
    AX.forEach((_, i) => { const p = ptr(i, 1); g.beginPath(); g.moveTo(rcx, rcy); g.lineTo(p[0], p[1]); g.strokeStyle = 'rgba(148,163,184,.18)'; g.stroke(); });
    g.beginPath(); AX.forEach((a, i) => { const p = ptr(i, (A.axes[a] || 0) / 100); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.closePath();
    g.fillStyle = hexA(accent, 0.3); g.fill(); g.strokeStyle = accent; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
    AX.forEach((a, i) => { const p = ptr(i, (A.axes[a] || 0) / 100); g.beginPath(); g.arc(p[0], p[1], 4, 0, Math.PI * 2); g.fillStyle = accent; g.fill(); });
    g.font = font('700', 13);
    AX.forEach((a, i) => {
      const ang = -Math.PI / 2 + i * Math.PI * 2 / AX.length;
      const lx = rcx + Math.cos(ang) * (rad + 12), ly = rcy + Math.sin(ang) * (rad + 16);
      g.textAlign = Math.abs(Math.cos(ang)) < 0.2 ? 'center' : (Math.cos(ang) > 0 ? 'left' : 'right');
      g.fillStyle = '#c3d0e4';
      g.fillText(`${tr(AXIS[a].label)} ${A.axes[a]}`, lx, ly + 5);
    });
    g.textAlign = 'left';

    /* ----- fila inferior: fuertes, débiles, efectos ----- */
    const by0 = cy0 + ch + 18, bh = 842 - by0;
    const bw3 = (W - 132 - 2 * gap) / 3;
    const panel = (i, title, color) => {
      const x = 66 + i * (bw3 + gap);
      rr(g, x, by0, bw3, bh, 22); g.fillStyle = 'rgba(16,24,46,.82)'; g.fill();
      g.strokeStyle = hexA(color, 0.45); g.lineWidth = 2; g.stroke();
      g.fillStyle = color; g.font = font('800', 14); spaced(g, 3);
      g.fillText(title.toUpperCase(), x + 22, by0 + 32); spaced(g, 0);
      return x;
    };
    const lines = (x, list, kind) => {
      if (!list.length) {
        g.fillStyle = '#8998ae'; g.font = font('600', 16);
        g.fillText(tr(kind === 'good' ? 'Sin puntos fuertes destacados: equipo equilibrado.' : 'Sin puntos débiles claros 👌'), x + 22, by0 + 70);
        return;
      }
      list.slice(0, 3).forEach((a, j) => {
        const yy = by0 + 66 + j * 44;
        g.font = font('400', 26); g.fillStyle = '#fff'; g.fillText(AXIS[a].icon, x + 20, yy + 6);
        g.fillStyle = '#ffffff'; g.font = font('800', 18); g.fillText(`${tr(AXIS[a].label)} · ${A.axes[a]}`, x + 62, yy - 4);
        g.fillStyle = '#9fb0c9'; g.font = font('600', 15);
        g.fillText(fit(g, tr(kind === 'good' ? AXIS[a].shi : AXIS[a].slo), bw3 - 84, 15, '600', 12), x + 62, yy + 16);
      });
    };
    let bx = panel(0, tr('Puntos fuertes'), '#4ade80'); lines(bx, A.strengths, 'good');
    bx = panel(1, tr('Puntos débiles'), '#f87171');
    const weakLines = A.weaknesses.slice();
    if (!weakLines.length && A.notes.length) {
      A.notes.slice(0, 2).forEach((nn, j) => {
        const [t, extra] = nn.split('|');
        g.fillStyle = '#fca5a5'; g.font = font('700', 17);
        g.fillText(fit(g, tr(t) + (extra ? ' · ' + extra : ''), bw3 - 44, 17, '700', 12), bx + 22, by0 + 72 + j * 32);
      });
    } else {
      lines(bx, weakLines, 'bad');
      if (A.notes.length && weakLines.length < 3) {
        const [t, extra] = A.notes[0].split('|');
        g.fillStyle = '#fca5a5'; g.font = font('700', 15);
        g.fillText(fit(g, tr(t) + (extra ? ' · ' + extra : ''), bw3 - 44, 15, '700', 12), bx + 22, by0 + 66 + weakLines.length * 44 + 8);
      }
    }
    bx = panel(2, tr('Efectos y estatus'), accent2);
    {
      const chips = [];
      ['rival', 'team', 'surv'].forEach(gid => {
        const gr = A.groups.find(z => z.id === gid);
        if (gr) gr.items.slice(0, 5).forEach(it => chips.push(it));
      });
      chips.sort((a, b) => b.n - a.n);
      let cx = bx + 20, cy = by0 + 52;
      const maxX = bx + bw3 - 18;
      g.font = font('700', 14);
      for (const it of chips) {
        const label = `${it.icon} ${tr(it.label)}${it.n > 1 ? ' ×' + it.n : ''}`;
        g.font = font('700', 14);
        const tw = g.measureText(label).width + 22;
        if (cx + tw > maxX) { cx = bx + 20; cy += 36; }
        if (cy + 28 > by0 + bh - 8) break;
        rr(g, cx, cy, tw, 28, 14); g.fillStyle = 'rgba(255,255,255,.07)'; g.fill();
        g.strokeStyle = 'rgba(148,163,184,.35)'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = '#e5edf8'; g.fillText(label, cx + 11, cy + 19);
        cx += tw + 8;
      }
      if (!chips.length) { g.fillStyle = '#8998ae'; g.font = font('600', 16); g.fillText('—', bx + 22, by0 + 70); }
    }

    /* ----- pie ----- */
    g.fillStyle = '#6b7a93'; g.font = font('600', 15);
    g.fillText('Papu no Filosophy · Team Builder', 66, H - 38);
    g.textAlign = 'right';
    const clsTxt = A.classes.slice(0, 4).map(x => cap(x.k) + (x.n > 1 ? ' ×' + x.n : '')).join('  ·  ');
    g.fillText(clsTxt, W - 66, H - 38);
    g.textAlign = 'left';

    const blob = await new Promise((res, rej) => {
      const tm = setTimeout(() => rej(new Error('tiempo agotado')), 15000);
      try { cv.toBlob(b => { clearTimeout(tm); b ? res(b) : rej(new Error('imagen vacía')); }, 'image/png'); }
      catch (e) { clearTimeout(tm); rej(e); }
    });
    return blob;
  }

  let exporting = false;
  async function exportImage() {
    if (exporting) return;
    const A = analyze(S.ids);
    if (A.n < SIZE) { toast('Elige 3 personajes para exportar.'); return; }
    exporting = true;
    const btn = $('tb-export');
    const old = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '⏳ …'; }
    try {
      let blob, noImgs = false;
      try { blob = await renderCard(A, true); }
      catch (e) {
        const tainted = e && (e.name === 'SecurityError' || /tainted|protegid|insecure/i.test(String(e.message)));
        if (!tainted) throw e;
        blob = await renderCard(A, false); noImgs = true;
      }
      openPreview(blob, `equipo-${slug(S.name || 'mi-equipo')}.png`);
      if (noImgs) toast('El navegador bloquea las imágenes locales: abre el juego con Start.bat (servidor local) o desde la app para que salgan los retratos.', 8000);
    } catch (e) {
      console.error('[teambuilder.js] exportar:', e);
      toast(tr('No se pudo generar la imagen') + ': ' + ((e && e.message) || e));
    } finally {
      exporting = false;
      if (btn) { btn.textContent = old; btn.disabled = analyze(S.ids).n < SIZE; }
    }
  }

  const isNative = () => !!(window.Capacitor && (typeof window.Capacitor.isNativePlatform === 'function'
    ? window.Capacitor.isNativePlatform() : (typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() !== 'web')));

  function blobToBase64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error || new Error('lectura'));
      r.readAsDataURL(blob);
    });
  }

  /* En el .apk: guarda el PNG en la caché y abre el menú de compartir de Android. */
  async function nativeShare(blob, name) {
    if (!isNative()) return false;
    const P = window.Capacitor && window.Capacitor.Plugins;
    if (!P || !P.Filesystem || !P.Share) {
      toast('Esta versión de la app no incluye «compartir»: vuelve a compilar el .apk con el package.json actualizado.', 8000);
      return true;
    }
    try {
      const data = await blobToBase64(blob);
      const r = await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
      await P.Share.share({ title: 'Team Builder', text: S.name || 'Mi equipo', url: r.uri, dialogTitle: 'Team Builder' });
    } catch (e) {
      if (!/cancel/i.test(String((e && e.message) || e))) { console.error('[teambuilder.js] compartir:', e); toast('No se pudo compartir la imagen: ' + ((e && e.message) || e)); }
    }
    return true;
  }
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function doDownload() {
    if (!previewBlob) return;
    if (await nativeShare(previewBlob, previewName)) return;
    downloadBlob(previewBlob, previewName);
    toast('✅ Imagen guardada: ' + previewName);
  }
  async function doShare() {
    if (!previewBlob) return;
    if (await nativeShare(previewBlob, previewName)) return;
    const file = new File([previewBlob], previewName, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Team Builder' }); }
      catch (e) { if (!e || e.name !== 'AbortError') toast('No se pudo compartir la imagen.'); }
    } else toast('Tu navegador no permite compartir archivos: usa «Descargar».');
  }

  function openPreview(blob, name) {
    closeModal();
    previewBlob = blob; previewName = name;
    previewUrl = URL.createObjectURL(blob);
    const native = isNative();
    const canShare = native || (typeof navigator.share === 'function');
    const m = document.createElement('div');
    m.id = 'tb-modal'; m.className = 'tb-modal';
    m.innerHTML = `<div class="tb-mcard"><h3>🖼️ ${esc(tr('Tu imagen está lista'))}</h3>
      <img class="tb-prev" src="${previewUrl}" alt="Team Builder">
      <div class="tb-mbtns">
        <button class="tb-btn" data-m="close">Cerrar</button>
        ${native ? `<button class="tb-btn prim" data-m="dl">📤 Guardar o compartir</button>`
          : `${canShare ? '<button class="tb-btn" data-m="share">📤 Compartir</button>' : ''}<button class="tb-btn prim" data-m="dl">⬇️ Descargar</button>`}
      </div></div>`;
    document.body.appendChild(m);
    m.addEventListener('click', ev => {
      const b = ev.target.closest('[data-m]');
      if (ev.target === m || (b && b.dataset.m === 'close')) { closeModal(); return; }
      if (b && b.dataset.m === 'dl') doDownload();
      else if (b && b.dataset.m === 'share') doShare();
    });
  }

  /* =========================================================
     ABRIR / CERRAR
     ========================================================= */
  function isOpen() { return !!(screen && screen.classList.contains('open')); }

  function closeScreen() {
    closeModal(); closePicker();
    if (screen) screen.classList.remove('open');
    document.removeEventListener('keydown', onKey);
    const mm = $('main-menu');
    if (mm) mm.style.display = 'flex';
    if (window.INTERFAZ && window.INTERFAZ.isOn && window.INTERFAZ.isOn()) window.INTERFAZ.open();   // vuelve a «Más modos»
  }

  function openScreen() {
    ensureScreen();
    if (!built) { buildShell(); renderPicker(); }
    if (window.INTERFAZ && window.INTERFAZ.close) window.INTERFAZ.close();
    const mm = $('main-menu');
    if (mm) mm.style.display = 'none';
    screen.classList.add('open');
    active = Math.max(0, firstEmpty());
    render();
    screen.scrollTop = 0;
    document.addEventListener('keydown', onKey);
  }

  /* Botón «atrás» (Android) y tecla Esc: devuelve true si se ha gastado */
  function handleBack() {
    if (!isOpen()) return false;
    if ($('tb-modal')) { closeModal(); return true; }
    if (pickerOpen()) { closePicker(); return true; }
    closeScreen();
    return true;
  }
  function onKey(ev) {
    if (ev.key === 'Escape' && isOpen()) { ev.preventDefault(); handleBack(); }
  }

  /* ---------- panel con portada en el menú (igual que Tier list, Desafío, Torneo…) ---------- */
  function injectMenuPanel() {
    if ($('menu-teambuilder')) return;
    const layout = document.querySelector('#main-menu .menu-layout');
    if (!layout) return;
    const story = $('menu-story');
    let col = story && story.parentElement && story.parentElement.classList.contains('menu-col') ? story.parentElement : null;
    if (!col && story) {
      col = document.createElement('div');
      col.className = 'menu-col';
      story.parentNode.insertBefore(col, story);
      col.appendChild(story);
    }
    const btn = document.createElement('button');
    btn.id = 'menu-teambuilder';
    btn.className = 'story-poster-panel co-poster-panel tb-poster';
    btn.innerHTML = `
      <div class="story-poster-frame"><img src="${esc(COVERS[0])}" alt="Team Builder"></div>
      <span class="story-poster-title">🧩 Team Builder</span>
      <span class="story-poster-subtitle">Monta tu equipo de 3 y exporta la imagen</span>
      <span class="story-poster-cta">▶ Abrir</span>`;
    const im = btn.querySelector('img');
    let ci = 0;
    im.addEventListener('error', () => {
      if (++ci < COVERS.length) { im.src = COVERS[ci]; return; }
      const fb = document.createElement('div');
      fb.style.cssText = 'font-size:64px;display:flex;align-items:center;justify-content:center;height:100%';
      fb.textContent = '🧩';
      im.replaceWith(fb);
    });
    (col || layout).appendChild(btn);
    btn.addEventListener('click', openScreen);
  }

  /* ---------- arranque ---------- */
  function init() {
    roster();
    load();
    injectCSS();
    injectMenuPanel();
    let tries = 0;
    const t = setInterval(() => { injectMenuPanel(); if ($('menu-teambuilder') || ++tries > 20) clearInterval(t); }, 250);
    window.TEAMBUILDER = {
      open: openScreen, close: closeScreen, handleBack, isOpen,
      analyze: ids => analyze(ids || S.ids), exportImage,
      setTeam: ids => { S.ids = Array.from({ length: SIZE }, (_, i) => ((ids || [])[i] && roster().byId.has(ids[i]) ? ids[i] : null)); persist(); render(); }
    };
    console.log('[teambuilder.js] Team Builder listo');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
