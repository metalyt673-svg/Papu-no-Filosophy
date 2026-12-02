/* desafio.js — Modo DESAFÍO
   ---------------------------------------------------------------------------
   Enfréntate a bosses con tu equipo de 3 personajes. Cada boss tiene 3 niveles
   de dificultad (Normal, Difícil, Pesadilla) que se pueden rejugar siempre.

   Se carga en juego.html DESPUÉS de game.js:
       <script src="desafio.js" defer></script>

   No modifica game.js, personajes.js ni historia.js. Solo necesita que existan
   las funciones de game.js (cloneCharacter, startBattle, findBaseById, …).

   CARPETA DE MÚSICA:  desafio/   (junto a juego.html)
       desafio/menu.mp3      → suena mientras eliges boss/equipo (opcional)
       desafio/combate.mp3   → música de combate por defecto (opcional)
       desafio/<id>.mp3      → música propia de cada boss (opcional), por ejemplo:
                               mckraken.mp3, lilhunter.mp3,
                               castelo-vandana.mp3
       (Friend usa "music": desafio/20th century boys.mp3)
       (Musashi usa "music": desafio/musashi miyamoto.mp3)
       (Korosensei usa "music": desafio/Bye_bye_YESTERDAY.mp3)
   Si falta el archivo de un boss se usa combate.mp3; si tampoco está, no suena
   nada. Volumen y "música activada" se toman de la Configuración del juego.

   Un boss con segunda fase (campo "phase2" en CHALLENGE_META) reutiliza por
   defecto la música de la primera fase: la canción no se corta ni se reinicia.
   Si una fase necesita otra canción, ponle "music: '<archivo sin .mp3>'".

   IMÁGENES:
       personajes/desafio.jpg   → portada del panel del menú (opcional)
       personajes/<id>.jpg      → retrato de cada boss (mismo id que arriba)
       personajes/mckraken2.jpg → retrato de la segunda fase de McKraken
       personajes/friend_20thcenturyboys.jpg → retrato de Friend
       personajes/musashi miyamoto.jpg → retrato de Musashi Miyamoto
       personajes/korosensei.jpg → retrato de Korosensei

   Además de los 3 niveles de dificultad (Normal/Difícil/Pesadilla), cada boss
   puede tener un 4º modo opcional: "Equipo temático". Usa SIEMPRE los mismos
   multiplicadores que el nivel Difícil, pero solo deja elegir personajes de
   una lista fija (el "roster temático" de ese boss). Se desbloquea al superar
   el Nivel 1 (Normal) de ese boss, y al vencerlo concede una marca de ⭐
   (tanto en este menú como en el perfil).

   DÓNDE AJUSTAR COSAS:
     - Bosses (stats y habilidades):  CHALLENGE_ONLY_CHARACTERS
     - Textos / música / orden:       CHALLENGE_META
     - Dificultad de cada nivel:      LEVELS
     - Equipo temático de cada boss:  campo "themeTeam" dentro de CHALLENGE_META
       (lista de ids de personajes; déjalo como [] para desactivar ese modo
       en ese boss en concreto — necesita al menos TEAM_SIZE ids para activarse)
   Para añadir un boss: añade su personaje en CHALLENGE_ONLY_CHARACTERS y su
   entrada en CHALLENGE_META (con el mismo id). Nada más.
   ------------------------------------------------------------------------- */
(function () {
  'use strict';

  const TITLE        = 'Desafío';
  const COVER        = 'personajes/desafio.jpg';
  const MUSIC_DIR    = 'desafio';
  const MUSIC_MENU   = MUSIC_DIR + '/menu.mp3';
  const MUSIC_DEFAULT_BATTLE = MUSIC_DIR + '/combate.mp3';
  const PROGRESS_KEY = 'batalla-desafio-progress';
  const STORY_MUSIC_CFG = 'batalla-story-music-config';   // volumen / activada (Configuración)
  const TEAM_SIZE    = 3;

  /* ---------------------------------------------------------
     RECOMPENSAS (monedas de skins.js y cajas de inventario.js)
     Cada boss define "reward: { coins, boxes }" en CHALLENGE_META (valores del
     Nivel 1; si no lo define se usa REWARD_DEFAULT).
       - PRIMERA vez que superas un nivel (o el Equipo temático): todas las
         monedas del boss × el multiplicador del nivel + las cajas del boss.
       - Al REPETIR un nivel ya superado: solo REWARD_REPEAT_PCT de las monedas
         (pon 0 para que repetir no dé nada) y ninguna caja.
     --------------------------------------------------------- */
  const REWARD_DEFAULT     = { coins: 80, boxes: 1 };
  const REWARD_COINS_MULT  = { 1: 1, 2: 1.5, 3: 2.5, tema: 1.5 };
  const REWARD_REPEAT_PCT  = 0.25;

  /* ---------------------------------------------------------
     NIVELES: multiplicadores sobre las stats base del boss.
     shield = escudo inicial como fracción de su vida máxima.
     --------------------------------------------------------- */
  const LEVELS = [
    { n: 1, name: 'Normal',    icon: '🥉', hp: 1.00, atk: 1.00, def: 1.00, spd: 1.00, shield: 0    },
    { n: 2, name: 'Difícil',   icon: '🥈', hp: 1.25, atk: 1.10, def: 1.12, spd: 1.05, shield: 0    },
    { n: 3, name: 'Pesadilla', icon: '🥇', hp: 1.50, atk: 1.22, def: 1.25, spd: 1.10, shield: 0.10 }
  ];

  /* ---------------------------------------------------------
     4º MODO: "Equipo temático". No es un nivel más en la escala de
     dificultad: usa SIEMPRE los mismos multiplicadores que "Difícil"
     (LEVELS[1]) — si ajustas esos números, este modo los sigue solo.
     Lo que lo diferencia es el equipo permitido (ver themeTeam en
     CHALLENGE_META, más abajo).
     --------------------------------------------------------- */
  const THEME_LEVEL = {
    key: 'tema', name: 'Equipo Temático', icon: '⭐',
    hp: LEVELS[1].hp, atk: LEVELS[1].atk, def: LEVELS[1].def, spd: LEVELS[1].spd, shield: LEVELS[1].shield
  };
  const isThemeLevel = lvl => lvl === THEME_LEVEL.key;
  const levelInfo = lvl => isThemeLevel(lvl) ? THEME_LEVEL : LEVELS[lvl - 1];

  /* ---------------------------------------------------------
     BOSSES = PERSONAJES EXCLUSIVOS DEL DESAFÍO
     Mismo formato que personajes.js. NO están en CHARACTERS, así que no
     salen en la elección, baneos, IA aleatoria ni glosario de otros modos.
     --------------------------------------------------------- */
  const CHALLENGE_ONLY_CHARACTERS = [
    {
      id: 'mckraken',
      name: 'Squiddilius McKraken',
      img: 'personajes/mckraken.jpg',
      classes: ['mago', 'control'],
      hp: 220, atk: 20, def: 14, spd: 12,
      moves: [
        { id: 'mck1', name: 'Mano Succionadora', power: 22, acc: 0.98, baseCooldown: 0, type: 'attack',
          desc: 'Los agujeros de sus manos absorben la energía del rival y McKraken se queda con parte.',
          effects: [{ type: 'lifesteal', value: 3 }] },
        { id: 'mck2', name: 'Absorción de Energía', power: 0, acc: 1, baseCooldown: 3, type: 'support',
          desc: 'Absorbe energía espiritual del ambiente y recupera vida.',
          effects: [{ type: 'selfHealPct', value: 0.08 }] },
        { id: 'mck3', name: 'Manos Endemoniadas', power: 20, acc: 0.95, baseCooldown: 2, type: 'attack',
          desc: 'Sus manos poseen al rival: le debilitan el ataque y pueden ralentizarlo.',
          effects: [{ type: 'debuff', stat: 'atk', value: 8, duration: 2, prob: 1.0 },
                    { type: 'slow', value: 20, duration: 2, prob: 0.6 }] },
        { id: 'mck4', name: 'Descarga del Reino Yo-kai', power: 38, acc: 0.9, baseCooldown: 4, type: 'attack',
          desc: 'Tras acumular energía, la libera de golpe y quiebra la defensa del objetivo.',
          effects: [{ type: 'debuff', stat: 'def', value: 8, duration: 2, prob: 1.0 }] }
      ]
    },
    /* Segunda fase de McKraken. NO está en CHALLENGE_META (no sale en la lista):
       aparece sola al vencer a la primera fase. Comparte canción con ella. */
    {
      id: 'mckraken2',
      name: 'Squiddilius McKraken (hinchado de energía)',
      img: 'personajes/mckraken2.jpg',
      music: 'mckraken',
      classes: ['mago', 'control'],
      hp: 200, atk: 22, def: 16, spd: 14,
      moves: [
        { id: 'mk21', name: 'Zarpazo Hinchado', power: 26, acc: 0.97, baseCooldown: 0, type: 'attack',
          desc: 'Un zarpazo cargado de energía espiritual que le devuelve parte de la vida.',
          effects: [{ type: 'lifesteal', value: 3 }] },
        { id: 'mk22', name: 'Sobrecarga Espiritual', power: 0, acc: 1, baseCooldown: 4, type: 'support',
          desc: 'Se hincha aún más con la energía que ha absorbido: gana escudo y ataque.',
          effects: [{ type: 'shield', value: 15 }, { type: 'tempAtk', value: 5, duration: 3 }] },
        { id: 'mk23', name: 'Estallido de Manos', power: 24, acc: 0.95, baseCooldown: 2, type: 'attack',
          desc: 'Decenas de manos golpean a la vez: quiebran la defensa y pueden ralentizar.',
          effects: [{ type: 'debuff', stat: 'def', value: 8, duration: 2, prob: 1.0 },
                    { type: 'slow', value: 20, duration: 2, prob: 0.6 }] },
        { id: 'mk24', name: 'Cataclismo Yo-kai', power: 30, acc: 0.88, baseCooldown: 4, type: 'attack',
          desc: 'Libera toda la energía acumulada de golpe. Puede aturdir al objetivo.',
          effects: [{ type: 'stun', prob: 0.25, duration: 1 }] }
      ]
    },
    {
      id: 'lilhunter',
      name: 'Lil Hunter',
      img: 'personajes/lilhunter.jpg',
      classes: ['atacante', 'control'],
      hp: 285, atk: 34, def: 18, spd: 25,
      moves: [
        { id: 'lil1', name: 'Subfusil', power: 24, acc: 0.95, baseCooldown: 0, type: 'attack',
          desc: 'Lil Hunter dispara una ráfaga de proyectiles apuntada directamente hacia el enemigo más cercano.', effect: null },
        { id: 'lil2', name: 'Jetpack', power: 18, acc: 0.90, baseCooldown: 3, type: 'attack',
          desc: 'Lil Hunter despega con su jetpack y cae encima del enemigo, envolviéndolo en llamas.',
          effects: [{ type: 'damageOverTime', status: 'burn', value: 8, duration: 2, prob: 1.0 }] },            
        { id: 'lil3', name: 'Refuerzos', power: 0, acc: 0.90, baseCooldown: 3, type: 'support',
          desc: 'Lil Hunter alerta a unos agentes del IDPD y los sacrifica para llevarse sus provisiones.',
          effects: [{ type: 'heal', value: 12 },
                    { type: 'tempAtk', value: 6, duration: 2 }] },
        { id: 'lil4', name: 'Escopeta', power: 28, acc: 0.75, baseCooldown: 6, type: 'attack', aoe: true,
          desc: 'Lil Hunter saca su escopeta y dispara a quemarropa sin pensar, hiriendo a todo el equipo.',
          effect: null }
      ]
    },
    {
      id: 'castelo-vandana',
      name: 'Castello-Vandanna',
      img: 'personajes/castelo-vandana.png',
      classes: ['atacante', 'mago', 'debilitador'],
      hp: 300, atk: 29, def: 20, spd: 18,
      moves: [
        { id: 'cast1', name: 'Pickle Farm Whip', power: 24, acc: 0.97, baseCooldown: 0, type: 'attack',
          desc: 'Castello azota su látigo contra el oponente más cercano.', effect: null },
        { id: 'cast2', name: 'The Transformation Potion', power: 0, acc: 0.95, baseCooldown: 6, type: 'support',
          desc: 'Castello bebe su poción maldita para adquirir buffs temporales y reflejar daño por 3 turnos.',
          effects: [{ type: 'reflectDamage', value: 10, duration: 3 },
                    { type: 'tempDef', value: 6, duration: 3, prob: 0.9 },
                    { type: 'tempSpd', value: 6, duration: 3, prob: 0.95 }
                   ]
        },
        { id: 'cast3', name: 'The Hunter Of Monster', power: 28, acc: 0.9, baseCooldown: 6, type: 'attack',
          desc: 'Castello saca su vehículo favorito, una motocicleta personalizada fabricada en su Hunter Garage, y arrolla a su oponente.',
          effects: [{ type: 'debuff', stat: 'def', value: 6, duration: 3, prob: 1.0 }] },
        { id: 'cast4', name: 'Blood From The Castello Garage', power: 26, acc: 0.92, baseCooldown: 8, type: 'attack',
          desc: 'Castello apuñala a su oponente con un cuchillo oxidado, causandole sangrado y, posiblemente, veneno.',
          effects: [{ type: 'damageOverTime', status: 'bleed', value: 6, duration: 3, prob: 1 },
                    { type: 'damageOverTime', status: 'poison', value: 6, duration: 3, prob: 0.88 }
             ]
         },
        { id: 'cast5', name: 'The King Of Pickle', power: 0, acc: 0.95, baseCooldown: 20, type: 'support',
          desc: 'Castello utiliza todo el poder de los pepinillos para darse todo tipo de buffs y volverse "invencible" por 3 turnos.',
          effects: [{ type: 'reflectDamage', value: 100000, duration: 3, prob: 1.0 },
                    { type: 'tempAtk', value: 8, duration: 3, prob: 0.88 },
                    { type: 'tempDef', value: 8, duration: 3, prob: 0.9 },
                    { type: 'tempSpd', value: 8, duration: 3, prob: 0.95 }
          ] 
        },
      ]
    },
    /* Friend (20th Century Boys). La canción es
       desafio/20th century boys.mp3 (campo "music", sin .mp3). */
    {
      id: 'friend',
      name: 'Friend',
      img: 'personajes/friend_20thcenturyboys.jpg',
      music: '20th century boys',
      classes: ['mago', 'control'],
      hp: 370, atk: 26, def: 19, spd: 16,
      moves: [
        { id: 'fri1', name: 'Saludo del Amigo', power: 23, acc: 0.98, baseCooldown: 0, type: 'attack',
          desc: 'Alza la mano con el signo del ojo y lanza un golpe certero contra el objetivo.', effect: null },
        { id: 'fri2', name: 'Culto de los Amigos', power: 0, acc: 1, baseCooldown: 4, type: 'support',
          desc: 'Sus seguidores le rinden devoción: gana escudo y ataque.',
          effects: [{ type: 'shield', value: 20 }, { type: 'tempAtk', value: 4, duration: 3 }] },
        { id: 'fri3', name: 'Virus Amigo', power: 20, acc: 0.95, baseCooldown: 3, type: 'attack',
          desc: 'Libera un virus mortal que envenena al rival y le debilita el ataque.',
          effects: [{ type: 'damageOverTime', status: 'poison', value: 5, duration: 3, prob: 0.9 },
                    { type: 'debuff', stat: 'atk', value: 5, duration: 2, prob: 1.0 }] },
        { id: 'fri4', name: 'Robot Gigante', power: 33, acc: 0.9, baseCooldown: 5, type: 'attack',
          desc: 'Invoca a su robot gigante, que aplasta al objetivo y quiebra su defensa.',
          effects: [{ type: 'debuff', stat: 'def', value: 6, duration: 2, prob: 1.0 }] }
      ]
    },
    /* Musashi Miyamoto (Baki). Espadachín rápido y de poca defensa: castiga con
       sangrado y contraataques, pero se rompe si le aguantas el ritmo.
       Canción: desafio/musashi miyamoto.mp3 (campo "music", sin .mp3). */
    {
      id: 'musashi',
      name: 'Musashi Miyamoto',
      img: 'personajes/musashi miyamoto.jpg',
      music: 'musashi miyamoto',
      classes: ['atacante', 'debilitador'],
      hp: 270, atk: 26, def: 15, spd: 22,
      moves: [
        { id: 'mus1', name: 'Nito Ichi-ryu', power: 21, acc: 0.97, baseCooldown: 0, type: 'attack',
          desc: 'Dos espadas, un solo movimiento: un tajo cruzado rápido y limpio contra el objetivo.', effect: null },
        { id: 'mus2', name: 'Postura del Agua', power: 0, acc: 1, baseCooldown: 4, type: 'support',
          desc: 'Adopta la guardia del agua: se mueve más rápido y devuelve parte del daño que reciba durante 2 turnos.',
          effects: [{ type: 'reflectDamage', value: 8, duration: 2 },
                    { type: 'tempSpd', value: 5, duration: 2 }] },
        { id: 'mus3', name: 'Tajo Sin Sombra', power: 25, acc: 0.88, baseCooldown: 3, type: 'attack',
          desc: 'Un corte tan veloz que el rival no lo ve venir: puede dejarle una herida que sangra.',
          effects: [{ type: 'damageOverTime', status: 'bleed', value: 5, duration: 3, prob: 0.8 }] },
        { id: 'mus4', name: 'Libro de los Cinco Anillos', power: 0, acc: 1, baseCooldown: 6, type: 'support',
          desc: 'Medita sobre su propio camino: recupera algo de vida y afila su ataque y su defensa durante 3 turnos.',
          effects: [{ type: 'selfHealPct', value: 0.06 },
                    { type: 'tempAtk', value: 5, duration: 3 },
                    { type: 'tempDef', value: 4, duration: 3 }] },
        { id: 'mus5', name: 'Corte del Vacio', power: 32, acc: 0.85, baseCooldown: 5, type: 'attack',
          desc: 'Su técnica final: un tajo que parece cortar el aire mismo, quiebra la defensa y puede aturdir al rival.',
          effects: [{ type: 'debuff', stat: 'def', value: 5, duration: 2, prob: 1.0 },
                    { type: 'stun', prob: 0.25, duration: 1 }] }
      ]
    },
    /* Korosensei (Assassination Classroom). El profesor más rápido del mundo (Mach 20):
       muy veloz y difícil de acertar, se cura y se limpia los debuffs, pero con poca
       vida: si lo ralentizas y le aguantas el ritmo, cae.
       Canción: desafio/Bye_bye_YESTERDAY.mp3 (campo "music", sin .mp3). */
    {
      id: 'korosensei',
      name: 'Korosensei',
      img: 'personajes/korosensei.jpg',
      music: 'Bye_bye_YESTERDAY',
      classes: ['control', 'soporte'],
      hp: 330, atk: 23, def: 16, spd: 24,
      moves: [
        { id: 'kor1', name: 'Golpe de Tentáculo', power: 21, acc: 0.98, baseCooldown: 0, type: 'attack',
          desc: 'Un tentáculo veloz como el rayo golpea al objetivo antes de que pueda reaccionar.', effect: null },
        { id: 'kor2', name: 'Velocidad Mach 20', power: 0, acc: 1, baseCooldown: 4, type: 'support',
          desc: 'Acelera hasta Mach 20: gana mucha velocidad y precisión durante 3 turnos.',
          effects: [{ type: 'tempSpd', value: 6, duration: 3 },
                    { type: 'accuracyUp', value: 15, duration: 3 }] },
        { id: 'kor3', name: 'Lluvia de Golpes', power: 15, acc: 0.95, baseCooldown: 3, type: 'attack', aoe: true,
          desc: 'Golpea a todo el equipo rival a velocidad tan alta que los deja mareados y les resta precisión.',
          effects: [{ type: 'accuracyDown', value: 12, duration: 2, prob: 0.85 }] },
        { id: 'kor4', name: 'Muda de Piel', power: 0, acc: 1, baseCooldown: 5, type: 'support',
          desc: 'Se deshace de su piel vieja: se limpia los debuffs, gana escudo y recupera algo de vida.',
          effects: [{ type: 'cleanse', value: 2 },
                    { type: 'shield', value: 25 },
                    { type: 'selfHealPct', value: 0.06 }] },
        { id: 'kor5', name: 'Tentáculos de Antimateria', power: 33, acc: 0.88, baseCooldown: 5, type: 'attack',
          desc: 'Su técnica más peligrosa: tentáculos de antimateria que quiebran la defensa y pueden ralentizar al objetivo.',
          effects: [{ type: 'debuff', stat: 'def', value: 6, duration: 2, prob: 1.0 },
                    { type: 'slow', value: 20, duration: 2, prob: 0.5 }] }
      ]
    }
  ];

  /* Textos y ajustes de cada boss (mismo id que arriba). El orden de esta
     lista es el orden en que se desbloquean. */
  const CHALLENGE_META = [
    { id: 'mckraken',         emoji: '🦑', title: 'El dictador del Mundo Yo-kai.',
      reward: { coins: 80, boxes: 1 },
      phase2: 'mckraken2',
      phase2Log: '💥 ¡McKraken se hincha con la energía espiritual que ha absorbido y se transforma!',
      intro: 'Quiere someter a la humanidad y absorbe toda la energía que toca con sus manos. Este es solo su primera forma.',
      themeTeam: ['tyrat', 'pifiasus', 'cantonio', 'buhu', 'blizzaria', 'doblilete', 'chansin'] },
    { id: 'lilhunter',   emoji: '🔫🤪', title: 'El cazador de mutantes que fue abandonado por su escuadrón.',
      reward: { coins: 120, boxes: 1 },
      intro: 'Ha pasado tantos años perdido en la nieve, que se ha convertido en uno de los salvajes. Reza para que su locura sea mayor que su puntería.',
      themeTeam: ['yv', 'horror', 'chicken']  },
    { id: 'castelo-vandana', emoji: '🥒', title: 'The Only Pickle King Who Kill Maka Monsters.',
      reward: { coins: 160, boxes: 2 },
      intro: 'Era una fría y oscura noche de Halloween... El famosísimo pepinillo cazador de Maka Monsters busca venganza y piensa conseguirla aunque tenga que arrasar con todo a su camino.',
      themeTeam: ['gorilla_villaje', 'kevin', 'maka' ] },
    { id: 'friend',  emoji: '🎭', title: 'El líder de la secta de los Amigos.',
      /* Ajuste SOLO del Nivel 1 (Normal): se multiplica por encima de LEVELS[0].
         Se aplica a TODAS las fases del boss (si algún día añades "phase2"). */
      reward: { coins: 250, boxes: 2 },
      normalMod: { hp: 0.85, atk: 0.90, def: 0.92, spd: 0.95, power: 0.95 },
      intro: 'Nadie ha visto su verdadero rostro. Tras la máscara, un culto entero lo sigue mientras planea el fin del mundo desde las sombras.',
      themeTeam: [] },
    { id: 'musashi', emoji: '⚔️', title: 'El espadachín invicto que regresó de entre los muertos.',
      reward: { coins: 120, boxes: 1 },
      intro: 'Dicen que jamás perdió un duelo. Ha vuelto al mundo moderno con sus dos espadas y solo busca un rival digno. Es rápido y letal, pero apenas aguanta golpes: no le des tiempo a respirar.',
      themeTeam: [] },
    { id: 'korosensei', emoji: '🐙', title: 'El profesor más rápido del mundo.',
      reward: { coins: 200, boxes: 2 },
      intro: 'Un misterioso profesor amarillo con sonrisa permanente que se mueve a Mach 20 y amenaza con destruir el planeta. Es veloz, escurridizo y se cura solo: no lo subestimes… pero tampoco dejes de intentar eliminarlo.',
      themeTeam: [] }
  ];

  /* ---------------------------------------------------------
     Registro de los bosses como personajes (solo para este modo)
     --------------------------------------------------------- */
  window.CHALLENGE_ONLY_CHARACTERS = CHALLENGE_ONLY_CHARACTERS;

  const bossBase = id => CHALLENGE_ONLY_CHARACTERS.find(c => c.id === id);
  const bossMeta = id => CHALLENGE_META.find(m => m.id === id) || {};

  // findBaseById (game.js) solo conoce CHARACTERS y STORY_ONLY_CHARACTERS.
  // Lo ampliamos sin tocar game.js para que también encuentre a los bosses.
  (function patchFindBase() {
    const _find = window.findBaseById;
    if (typeof _find !== 'function' || _find.__desafio) return;
    const patched = function (id) { return _find.apply(this, arguments) || bossBase(id); };
    patched.__desafio = true;
    window.findBaseById = patched;
  })();

  /* =========================================================
     UTILIDADES
     ========================================================= */
  const byId = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const safeLog = m => { try { if (typeof log === 'function') log(m); } catch (e) { /* ignorar */ } };

  function loadJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* modo privado */ }
  }

  /* ---------- Progreso ---------- */
  // cleared[bossId] = nivel más alto superado (0-3) · best[bossId_nivel] = menos turnos
  function loadProgress() {
    const p = loadJSON(PROGRESS_KEY, {});
    return { cleared: p.cleared || {}, best: p.best || {}, themeCleared: p.themeCleared || {} };
  }
  function saveProgress(p) { saveJSON(PROGRESS_KEY, p); }

  const clearedLevel = (p, id) => Number(p.cleared[id]) || 0;
  const themeIsCleared = (p, id) => !!p.themeCleared[id];

  function bossUnlocked(p, index) {
    if (index === 0) return true;
    return clearedLevel(p, CHALLENGE_META[index - 1].id) >= 1;
  }
  const levelUnlocked = (p, id, lvl) => lvl <= clearedLevel(p, id) + 1;

  // Roster permitido del Equipo temático de un boss (solo ids que existen de
  // verdad); "disponible" exige tener al menos TEAM_SIZE personajes válidos.
  const themeTeamFor = id => (bossMeta(id).themeTeam || []).filter(cid => !!baseHero(cid));
  const themeAvailable = id => themeTeamFor(id).length >= TEAM_SIZE;
  // El Equipo temático se desbloquea al superar el Nivel 1 (Normal) de ese boss.
  const themeUnlocked = (p, id) => themeAvailable(id) && clearedLevel(p, id) >= 1;

  function recordWin(id, lvl, turns) {
    const p = loadProgress();
    const wasNew = lvl > clearedLevel(p, id);
    if (wasNew) p.cleared[id] = lvl;
    const k = id + '_' + lvl;
    const prev = p.best[k];
    const record = !prev || (turns > 0 && turns < prev);
    if (record && turns > 0) p.best[k] = turns;
    saveProgress(p);
    return { wasNew, record: record && turns > 0 };
  }

  // Igual que recordWin pero para el Equipo temático: no es un nivel numérico,
  // así que se guarda aparte (p.themeCleared) y el récord usa la clave "<id>_tema".
  function recordThemeWin(id, turns) {
    const p = loadProgress();
    const wasNew = !themeIsCleared(p, id);
    if (wasNew) p.themeCleared[id] = true;
    const k = id + '_tema';
    const prev = p.best[k];
    const record = !prev || (turns > 0 && turns < prev);
    if (record && turns > 0) p.best[k] = turns;
    saveProgress(p);
    return { wasNew, record: record && turns > 0 };
  }

  /* ---------- Recompensas ---------- */
  function rewardFor(bossId, lvl, first) {
    const base = Object.assign({}, REWARD_DEFAULT, bossMeta(bossId).reward || {});
    const mult = REWARD_COINS_MULT[isThemeLevel(lvl) ? THEME_LEVEL.key : lvl] || 1;
    // Tickets «Tabula Rasa» (coleccion.js): aquí es solo la previsión; la entrega real aplica el tope diario.
    const key = isThemeLevel(lvl) ? THEME_LEVEL.key : lvl;
    const tickets = (window.Coleccion && typeof window.Coleccion.ticketsDesafioBase === 'function')
      ? window.Coleccion.ticketsDesafioBase(key, first) : 0;
    return first
      ? { coins: Math.round(base.coins * mult), boxes: base.boxes, tickets }
      : { coins: Math.round(base.coins * mult * REWARD_REPEAT_PCT), boxes: 0, tickets };
  }

  // Entrega la recompensa; si skins.js / inventario.js no están cargados, esa parte queda en 0.
  function giveReward(bossId, lvl, first) {
    const r = rewardFor(bossId, lvl, first);
    try {
      if (r.coins > 0 && window.SKINS && typeof window.SKINS.addCoins === 'function') window.SKINS.addCoins(r.coins);
      else r.coins = 0;
    } catch (e) { r.coins = 0; }
    try {
      if (r.boxes > 0 && window.INVENTARIO && typeof window.INVENTARIO.add === 'function') window.INVENTARIO.add(r.boxes);
      else r.boxes = 0;
    } catch (e) { r.boxes = 0; }
    try {
      if (window.Coleccion && typeof window.Coleccion.ticketsDesafio === 'function') {
        r.tickets = window.Coleccion.ticketsDesafio(isThemeLevel(lvl) ? THEME_LEVEL.key : lvl, first);   // aplica el tope diario de repeticiones
      } else r.tickets = 0;
    } catch (e) { r.tickets = 0; }
    return r;
  }

  function coinIcon() {
    try { const c = window.SKINS && window.SKINS.coinImg && window.SKINS.coinImg(); if (typeof c === 'string' && c) return c; } catch (e) { /* ignorar */ }
    return '🪙';
  }
  const trImg = () => { try { return window.Coleccion.ticketImg(); } catch (e) { return '🎟️'; } };
  const rewardText = r => [
    r.coins > 0 ? `${coinIcon()} +${r.coins} monedas` : '',
    r.boxes > 0 ? `📦 +${r.boxes} ${r.boxes === 1 ? 'caja' : 'cajas'}` : '',
    r.tickets > 0 ? `${trImg()} +${r.tickets} ${r.tickets === 1 ? 'ticket' : 'tickets'} Tabula Rasa` : ''
  ].filter(Boolean).join(' · ');

  /* =========================================================
     MÚSICA (carpeta desafio/)
     ========================================================= */
  const chAudio = new Audio();
  chAudio.loop = true;
  let chSrc = '';
  let chFallback = '';

  function musicSettings() {
    const s = loadJSON(STORY_MUSIC_CFG, {});
    return {
      volume: typeof s.volume === 'number' ? Math.min(1, Math.max(0, s.volume)) : 0.5,
      enabled: typeof s.enabled === 'boolean' ? s.enabled : true
    };
  }

  function stopChMusic() {
    chAudio.pause();
    try { chAudio.currentTime = 0; } catch (e) { /* ignorar */ }
    chSrc = '';
  }

  /* Reproduce src; si falla y hay fallback, prueba con el fallback. */
  function playChMusic(src, fallback) {
    if (window.stopAllStoryMusic) window.stopAllStoryMusic();
    const cfg = musicSettings();
    if (!cfg.enabled || !src) { stopChMusic(); return; }
    if (chSrc === src && !chAudio.paused) return;
    chSrc = src;
    chFallback = fallback || '';
    chAudio.volume = cfg.volume;
    chAudio.setAttribute('src', src);
    chAudio.load();
    chAudio.play().catch(() => { /* falta el archivo o el navegador lo bloquea */ });
  }

  chAudio.addEventListener('error', () => {
    // El archivo del boss no existe: intentamos con la música de combate por defecto
    if (chFallback && chSrc !== chFallback) {
      const fb = chFallback;
      chFallback = '';
      chSrc = fb;
      chAudio.setAttribute('src', fb);
      chAudio.load();
      chAudio.play().catch(() => { /* sin música */ });
    }
  });

  /* =========================================================
     COMBATE
     ========================================================= */
  const C = { active: false, bossId: null, level: 1, teamIds: [], phase: 1 };

  // Canción del boss: desafio/<id>.mp3, o la de "music" si la fase la declara
  // (así la segunda fase de McKraken sigue con mckraken.mp3 sin reiniciarla).
  const bossTrack = id => `${MUSIC_DIR}/${(bossBase(id) || {}).music || id}.mp3`;

  const baseHero = id => {
    if (typeof findBaseById === 'function') return findBaseById(id);
    return CHARACTERS.find(c => c.id === id);
  };

  /* Multiplicadores reales de un boss en un nivel: los de LEVELS (o del Equipo
     temático) y, solo en el Nivel 1, el "normalMod" del boss si lo tiene.
     metaId = id del boss en CHALLENGE_META (en la fase 2 es el de la fase 1). */
  function effLevel(metaId, lvl) {
    const L = levelInfo(lvl);
    const mod = (!isThemeLevel(lvl) && lvl === 1) ? (bossMeta(metaId).normalMod || {}) : {};
    return {
      hp:  L.hp  * (mod.hp  || 1),
      atk: L.atk * (mod.atk || 1),
      def: L.def * (mod.def || 1),
      spd: L.spd * (mod.spd || 1),
      shield: L.shield,
      power: mod.power || 1
    };
  }

  function buildBoss(bossId, lvl, metaId) {
    const L = effLevel(metaId || bossId, lvl);
    const b = cloneCharacter(bossBase(bossId));
    b.maxHp = Math.round(b.maxHp * L.hp);  b.hp = b.maxHp;
    b.atk   = Math.round(b.atk * L.atk);
    b.def   = Math.round(b.def * L.def);
    b.spd   = Math.round(b.spd * L.spd);
    b.shield = L.shield ? Math.round(b.maxHp * L.shield) : 0;
    if (L.power !== 1 && Array.isArray(b.moves)) {
      // Copias nuevas de los movimientos: no tocan los datos base del boss.
      b.moves = b.moves.map(mv => (mv.power > 0 ? Object.assign({}, mv, { power: Math.max(1, Math.round(mv.power * L.power)) }) : mv));
    }
    return b;
  }

  // Colección: solo desbloqueados (el Equipo temático usa roster fijo y queda exento)
  const colLocked = (id, lvl) => !isThemeLevel(lvl) && !!window.Coleccion && !window.Coleccion.esUsable(id, 'desafio');

  function startChallenge(bossId, lvl, teamIds) {
    if (!bossBase(bossId)) { alert('Boss no encontrado: ' + bossId); return; }
    const heroBases = teamIds.map(baseHero).filter(Boolean);
    if (heroBases.length !== TEAM_SIZE) { alert(`Elige exactamente ${TEAM_SIZE} personajes.`); return; }
    const bloqueados = heroBases.filter(h => colLocked(h.id, lvl));
    if (bloqueados.length) { alert('Aún no tienes: ' + bloqueados.map(h => h.name).join(', ') + '.'); return; }
    if (isThemeLevel(lvl)) {
      const allowed = themeTeamFor(bossId);
      if (!heroBases.every(h => allowed.includes(h.id))) {
        alert('En el Equipo temático solo puedes usar los personajes de su roster.');
        return;
      }
    }

    const heroes = heroBases.map(b => cloneCharacter(b));
    const boss = buildBoss(bossId, lvl);
    const meta = bossMeta(bossId);

    C.active = true;
    C.bossId = bossId;
    C.phase = 1;
    C.phase1Turns = 0;
    C.level = lvl;
    C.teamIds = teamIds.slice();

    state.mode = 'pve';
    window.GAME_MODE = 'pve';
    state.bansEnabled = false;
    state.storyMode = true;            
    state.challengeMode = true;         
    state.moveLock = false;
    state.teams.p1 = heroes;
    state.teams.p2 = [boss];
    state.activeIndex.p1 = 0;
    state.activeIndex.p2 = 0;

    byId('desafio-screen').style.display = 'none';
    byId('game-root').style.display = 'block';
    byId('p2-title').innerText = 'Boss: ' + boss.name;
    byId('enemy-label').innerText = 'Boss';
    const banner = byId('banned-banner');
    if (banner) banner.style.display = 'none';
    const logEl = byId('log');
    if (logEl) logEl.innerHTML = '';
    const hellBanner = byId('hell-banner');       
    if (hellBanner) hellBanner.style.display = 'none';

    const surrender = byId('story-surrender-btn');
    if (surrender) surrender.style.display = 'inline-block';

    playChMusic(bossTrack(bossId), MUSIC_DEFAULT_BATTLE);

    state.phase = 'battle';
    startBattle();

    const levelLabel = isThemeLevel(lvl) ? `${THEME_LEVEL.icon} ${THEME_LEVEL.name}` : `Nivel ${lvl} (${LEVELS[lvl - 1].name})`;
    safeLog(`${meta.emoji || '⚔️'} ${TITLE}: ${boss.name} — ${levelLabel}`);
    if (boss.shield > 0) safeLog(`🛡️ ${boss.name} empieza con ${boss.shield} de escudo.`);
  }

  /* Segunda fase: si el boss tiene "phase2" y acaba de caer la primera fase,
     el combate NO termina. Se cambia al boss de la fase 2 (mismos multiplicadores
     del nivel), se mantiene el estado del equipo y se reanuda el turno. */
  function startPhase2() {
    const meta = bossMeta(C.bossId);
    const boss2 = buildBoss(meta.phase2, C.level, C.bossId);
    C.phase = 2;

    // Los turnos vuelven a 0 en la segunda fase (solo el contador: la vida, los
    // escudos y los efectos del equipo se mantienen). Al resetear también se
    // apaga la muerte súbita, que se activa por número de turnos y volverá a
    // contar desde cero. Se guardan los turnos de la fase 1 para el récord total.
    C.phase1Turns = state.turnCount || 0;
    state.turnCount = 0;
    state.suddenDeath = false;
    state.aiLastSwapTurn = undefined;

    state.teams.p2 = [boss2];
    state.activeIndex.p2 = 0;
    byId('p2-title').innerText = 'Boss: ' + boss2.name;

    // La canción no cambia si la fase 2 declara la misma (playChMusic no la reinicia).
    playChMusic(bossTrack(meta.phase2), MUSIC_DEFAULT_BATTLE);

    state.phase = 'battle';
    safeLog(meta.phase2Log || `💥 ¡${boss2.name} entra en su segunda fase!`);
    if (boss2.shield > 0) safeLog(`🛡️ ${boss2.name} empieza con ${boss2.shield} de escudo.`);

    // Reanuda el flujo de turnos como en una ronda nueva.
    state.roundActed = { p1: false, p2: false };
    const initiative = decideRoundInitiative();
    state.turnOwner = initiative.owner;
    startTurnActions();
    updateTurnInfo();
    updateArena();
    if (state.phase === 'battle' && state.turnOwner === 'p2') setTimeout(() => aiTakeTurn(), 900);
  }

  function challengeOnBattleEnd(result) {
    if (result === 'win' && C.phase === 1 && bossMeta(C.bossId).phase2 && bossBase(bossMeta(C.bossId).phase2)) {
      return startPhase2();
    }

    const bossId = C.bossId, lvl = C.level, teamIds = C.teamIds.slice();
    // Turnos totales del combate: los de la fase 1 (si hubo) + los de la fase actual.
    const turns = (C.phase1Turns || 0) + (state.turnCount || 0);

    C.active = false;
    state.storyMode = false;
    state.challengeMode = false;
    state.moveLock = false;
    byId('game-root').style.display = 'none';
    const surrender = byId('story-surrender-btn');
    if (surrender) surrender.style.display = 'none';

    byId('desafio-screen').style.display = 'flex';
    playChMusic(MUSIC_MENU, '');

    if (result === 'win') {
      const info = isThemeLevel(lvl) ? recordThemeWin(bossId, turns) : recordWin(bossId, lvl, turns);
      const reward = giveReward(bossId, lvl, info.wasNew);
      renderResult(bossId, lvl, true, { turns, teamIds, reward, ...info });
    } else {
      renderResult(bossId, lvl, false, { turns, teamIds });
    }
  }

  let hooksInstalled = false;
  function installHooks() {
    if (hooksInstalled) return;
    hooksInstalled = true;
    // Encadena con lo que hubiera antes (juego original o el Infierno Infinito)
    const _end = window.onStoryBattleEnd;
    window.onStoryBattleEnd = function (result) {
      if (C.active) return challengeOnBattleEnd(result);
      return typeof _end === 'function' ? _end.apply(this, arguments) : undefined;
    };
  }

  /* =========================================================
     INTERFAZ
     ========================================================= */
  const ui = { view: 'list', bossId: null, level: 1, selected: [], search: '', filter: null };

  function injectStyles() {
    if (byId('desafio-styles')) return;
    const st = document.createElement('style');
    st.id = 'desafio-styles';
    st.textContent = `
    /* Columna del menú: Historia arriba, Desafío debajo */
    .menu-col{display:flex;flex-direction:column;gap:22px;flex:0 1 300px;width:min(300px,100%)}
    .menu-col > .story-poster-panel{flex:0 0 auto;width:100%}
    @media (max-width:900px){.menu-col{flex:0 1 auto;width:min(420px,100%)}}
    .ch-poster-panel{border-color:rgba(168,85,247,.5)!important;
      background:radial-gradient(circle at 50% 0%,rgba(168,85,247,.20),transparent 50%),linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.014)),#100a1c!important;
      box-shadow:0 26px 64px rgba(0,0,0,.5),0 0 44px rgba(168,85,247,.16)!important}
    .ch-poster-panel:hover{box-shadow:0 30px 78px rgba(0,0,0,.58),0 0 60px rgba(168,85,247,.3)!important}
    .ch-poster-panel .story-poster-subtitle{color:#d8b4fe!important}
    .ch-poster-panel .story-poster-cta{background:linear-gradient(180deg,rgba(192,132,252,.96),rgba(126,34,206,.94))!important;color:#fff!important;box-shadow:0 10px 22px rgba(126,34,206,.36)!important}
    .ch-poster-fallback{display:flex;align-items:center;justify-content:center;width:100%;height:150px;font-size:64px;border-radius:18px;background:linear-gradient(180deg,#2e1065,#0f0a1c)}

    #desafio-screen{position:fixed;inset:0;display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;overflow:auto;z-index:121;
      background:radial-gradient(circle at 15% 0%,rgba(168,85,247,.18),transparent 34%),radial-gradient(circle at 85% 8%,rgba(251,191,36,.10),transparent 36%),linear-gradient(180deg,#0b0714 0%,#100a1d 55%,#05030a 100%)}
    .ch-card{position:relative;width:min(1000px,100%);padding:26px 24px 24px;border:1px solid rgba(168,85,247,.3);border-radius:22px;overflow:hidden;
      background:linear-gradient(180deg,rgba(255,255,255,.03),rgba(255,255,255,.01)),linear-gradient(180deg,#130c22,#0a0614);
      box-shadow:0 18px 48px rgba(0,0,0,.5),0 0 60px rgba(168,85,247,.08)}
    .ch-card::before{content:"";position:absolute;top:0;left:0;right:0;height:4px;background:linear-gradient(90deg,#a855f7,#fbbf24,#6d28d9)}
    .ch-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}
    .ch-title{font-size:clamp(20px,2.4vw,28px);font-weight:800;background:linear-gradient(90deg,#fff,#d8b4fe,#fcd34d);-webkit-background-clip:text;background-clip:text;color:transparent}
    .ch-sub{color:#c4b5d9;font-size:13px;margin:4px 0 0}
    .ch-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
    .ch-primary{background:linear-gradient(180deg,rgba(192,132,252,.96),rgba(126,34,206,.94))!important;border-color:rgba(192,132,252,.6)!important;color:#fff!important;font-weight:800}
    .ch-primary:disabled{opacity:.4;filter:grayscale(.5)}
    .ch-bosses{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;margin:12px 0}
    .ch-boss{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px;border-radius:16px;text-align:center;cursor:pointer;color:inherit;font:inherit;
      background:rgba(255,255,255,.04);border:1px solid rgba(168,85,247,.28);transition:transform .15s,box-shadow .15s}
    .ch-boss:hover:not(.locked){transform:translateY(-3px);box-shadow:0 12px 28px rgba(0,0,0,.45),0 0 26px rgba(168,85,247,.22)}
    .ch-boss.locked{opacity:.45;cursor:not-allowed;filter:grayscale(.6)}
    .ch-boss img,.ch-boss-fb{width:100%;height:150px;object-fit:cover;border-radius:12px;background:#1a1030}
    .ch-boss-fb{display:flex;align-items:center;justify-content:center;font-size:56px}
    .ch-boss-name{font-weight:800;font-size:15px}
    .ch-boss-title{font-size:12px;color:#c4b5d9}
    .ch-medals{font-size:16px;letter-spacing:2px}
    .ch-levels{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}
    .ch-level{flex:1 1 150px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);color:inherit;font:inherit;cursor:pointer;text-align:left}
    .ch-level.active{border-color:#fbbf24;box-shadow:0 0 0 1px #fbbf24 inset;background:rgba(251,191,36,.08)}
    .ch-level.locked{opacity:.4;cursor:not-allowed}
    .ch-level-theme{border-style:dashed;border-color:rgba(251,191,36,.55)}
    .ch-level-theme.active{border-style:solid}
    .ch-level small{display:block;color:#c4b5d9;margin-top:2px}
    .ch-detail{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start;margin-bottom:8px}
    .ch-detail img,.ch-detail .ch-boss-fb{width:170px;height:170px;object-fit:cover;border-radius:14px;flex:0 0 auto}
    .ch-detail-main{flex:1 1 300px}
    .ch-stats{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
    .ch-stat{padding:6px 12px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);font-size:13px}
    .ch-moves{display:grid;gap:6px;margin-top:8px;font-size:13px}
    .ch-move{padding:7px 10px;border-radius:10px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.06)}
    .ch-move b{color:#fcd34d}
    .ch-search{width:100%;padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:inherit;font:inherit;margin:6px 0}
    .ch-team{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;min-height:34px}
    .ch-chip{padding:5px 12px;border-radius:99px;background:rgba(168,85,247,.2);border:1px solid rgba(168,85,247,.5);font-size:13px;cursor:pointer}
    .ch-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px;margin:10px 0;max-height:46vh;overflow:auto;padding-right:4px}
    .ch-hero{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);cursor:pointer;color:inherit;font:inherit;font-size:12px;text-align:center}
    .ch-hero img{width:100%;height:84px;object-fit:cover;border-radius:8px;background:#1a1030}
    .ch-hero.sel{border-color:#fbbf24;box-shadow:0 0 0 1px #fbbf24 inset;background:rgba(251,191,36,.1)}
    .ch-result{text-align:center;padding:10px 0}
    .ch-result h3{font-size:24px;margin:6px 0}
    .ch-win{color:#86efac}.ch-lose{color:#fca5a5}
    .ch-note{margin:10px auto;max-width:560px;color:#d8c9ee;font-size:14px}
    @media (max-width:600px){.ch-card{padding:18px 14px}.ch-bosses{grid-template-columns:repeat(2,1fr)}}
    `;
    document.head.appendChild(st);
  }

  function imgOrFallback(src, alt, emoji, cls) {
    return `<img src="${esc(src)}" alt="${esc(alt)}" data-fb="${esc(emoji)}" data-cls="${esc(cls || 'ch-boss-fb')}">`;
  }
  function wireImageFallbacks(root) {
    root.querySelectorAll('img[data-fb]').forEach(img => {
      img.addEventListener('error', () => {
        const fb = document.createElement('div');
        fb.className = img.dataset.cls || 'ch-boss-fb';
        fb.textContent = img.dataset.fb || '⚔️';
        img.replaceWith(fb);
      }, { once: true });
    });
  }

  function injectMarkup() {
    // Pantalla del modo
    if (!byId('desafio-screen')) {
      const screen = document.createElement('div');
      screen.id = 'desafio-screen';
      screen.style.display = 'none';
      screen.innerHTML = `
        <div class="ch-card">
          <div class="ch-head">
            <div>
              <div class="ch-title">⚔️ ${TITLE}</div>
              <p class="ch-sub">Vence a los bosses con tu equipo de ${TEAM_SIZE}. Cada uno tiene 3 niveles y puedes rejugarlos cuando quieras.</p>
            </div>
            <button id="ch-back" class="class-btn">⬅ Volver al menú</button>
          </div>
          <div id="ch-body"></div>
        </div>`;
      document.body.appendChild(screen);
      byId('ch-back').addEventListener('click', closeDesafio);
    }

    // Panel en el menú principal, debajo del Modo Historia
    if (!byId('menu-desafio')) {
      const layout = document.querySelector('#main-menu .menu-layout');
      const story = byId('menu-story');
      if (!layout) return;

      let col = story && story.parentElement && story.parentElement.classList.contains('menu-col') ? story.parentElement : null;
      if (!col && story) {
        col = document.createElement('div');
        col.className = 'menu-col';
        story.parentNode.insertBefore(col, story);
        col.appendChild(story);
      }

      const btn = document.createElement('button');
      btn.id = 'menu-desafio';
      btn.className = 'story-poster-panel ch-poster-panel';
      btn.innerHTML = `
        <div class="story-poster-frame">${imgOrFallback(COVER, TITLE, '⚔️', 'ch-poster-fallback')}</div>
        <span class="story-poster-title">⚔️ ${TITLE}</span>
        <span class="story-poster-subtitle">Vence a los bosses</span>
        <span class="story-poster-cta">▶ Desafiar</span>`;
      wireImageFallbacks(btn);
      (col || layout).appendChild(btn);
      btn.addEventListener('click', openDesafio);
    }
  }

  function openDesafio() {
    byId('main-menu').style.display = 'none';
    byId('desafio-screen').style.display = 'flex';
    playChMusic(MUSIC_MENU, '');
    renderList();
  }

  function closeDesafio() {
    byId('desafio-screen').style.display = 'none';
    byId('main-menu').style.display = 'flex';
    stopChMusic();
    if (window.stopAllStoryMusic) window.stopAllStoryMusic();
  }

  const body = () => byId('ch-body');
  const medals = (p, id) => {
    const base = LEVELS.map(L => (clearedLevel(p, id) >= L.n ? L.icon : '▫️')).join('');
    if (!themeAvailable(id)) return base;                      // boss sin Equipo temático configurado
    return base + (themeIsCleared(p, id) ? ' ⭐' : ' ☆');
  };

  /* ---------- Vista 1: lista de bosses ---------- */
  function renderList() {
    ui.view = 'list';
    const p = loadProgress();
    const cards = CHALLENGE_META.map((m, i) => {
      const b = bossBase(m.id);
      if (!b) return '';
      const open = bossUnlocked(p, i);
      return `<button class="ch-boss${open ? '' : ' locked'}" data-boss="${esc(m.id)}" ${open ? '' : 'disabled'}>
        ${open ? imgOrFallback(b.img, b.name, m.emoji || '⚔️') : `<div class="ch-boss-fb">🔒</div>`}
        <span class="ch-boss-name">${open ? esc(b.name) : '???'}</span>
        <span class="ch-boss-title">${open ? esc(m.title || '') : 'Vence al boss anterior'}</span>
        <span class="ch-medals">${open ? medals(p, m.id) : ''}</span>
      </button>`;
    }).join('');
    const total = CHALLENGE_META.length * LEVELS.length;
    const done = CHALLENGE_META.reduce((a, m) => a + clearedLevel(p, m.id), 0);
    body().innerHTML = `
      <div class="ch-stat" style="display:inline-block">🏆 Progreso: <b>${done}/${total}</b> niveles superados</div>
      <div class="ch-bosses">${cards}</div>`;
    wireImageFallbacks(body());
    body().querySelectorAll('.ch-boss:not(.locked)').forEach(el =>
      el.addEventListener('click', () => { ui.bossId = el.dataset.boss; ui.selected = []; ui.search = ''; ui.filter = null;
        ui.level = Math.min(LEVELS.length, clearedLevel(loadProgress(), ui.bossId) + 1); renderSetup(); }));
  }

  /* ---------- Vista 2: boss + nivel + equipo ---------- */
  function renderSetup() {
    ui.view = 'setup';
    const p = loadProgress();
    const b = bossBase(ui.bossId), m = bossMeta(ui.bossId);
    const L = effLevel(ui.bossId, ui.level);

    const levelBtns = LEVELS.map(l => {
      const open = levelUnlocked(p, ui.bossId, l.n);
      const best = p.best[ui.bossId + '_' + l.n];
      return `<button class="ch-level${ui.level === l.n ? ' active' : ''}${open ? '' : ' locked'}" data-lvl="${l.n}" ${open ? '' : 'disabled'}>
        <b>${l.icon} Nivel ${l.n} · ${l.name}</b>
        <small>${open ? (best ? `Récord: ${best} turnos` : 'Sin superar') : '🔒 Supera el nivel anterior'}</small>
      </button>`;
    }).join('');

    // 4º modo opcional: Equipo temático (mismos multiplicadores que Difícil,
    // pero con un roster de personajes limitado). Solo aparece si el boss
    // tiene un "themeTeam" configurado con al menos TEAM_SIZE personajes.
    let themeBtn = '';
    if (themeAvailable(ui.bossId)) {
      const open = themeUnlocked(p, ui.bossId);
      const done = themeIsCleared(p, ui.bossId);
      const best = p.best[ui.bossId + '_tema'];
      themeBtn = `<button class="ch-level ch-level-theme${isThemeLevel(ui.level) ? ' active' : ''}${open ? '' : ' locked'}" data-lvl="${THEME_LEVEL.key}" ${open ? '' : 'disabled'}>
        <b>${THEME_LEVEL.icon} ${THEME_LEVEL.name}</b>
        <small>${open ? (done ? `${best ? `  Récord: ${best} turnos` : ''}` : 'Tienes un róster limitado de personajes. Dificultad media.') : '🔒 Supera el Nivel 1 primero'}</small>
      </button>`;
    }

    const first = isThemeLevel(ui.level) ? !themeIsCleared(p, ui.bossId) : ui.level > clearedLevel(p, ui.bossId);
    const rFirst = rewardFor(ui.bossId, ui.level, true), rRep = rewardFor(ui.bossId, ui.level, false);
    const rewardLine = `<div class="ch-note" style="margin:4px 0;max-width:none">🎁 ${first ? 'Primera victoria' : 'Ya superado — repetir'}: <b>${rewardText(first ? rFirst : rRep) || 'sin recompensa'}</b>${first && rRep.coins > 0 ? ` <span class="ch-sub">(al repetir: ${rewardText(rRep)})</span>` : ''}</div>`;

    const stat = (k, v) => `<span class="ch-stat">${k} <b>${v}</b></span>`;
    const moves = b.moves.map(mv => `<div class="ch-move"><b>${esc(mv.name)}</b> — ${esc(mv.desc)}</div>`).join('');

    // En Equipo temático, el buscador de personajes se filtra a este roster.
    const themeIds = isThemeLevel(ui.level) ? themeTeamFor(ui.bossId) : null;
    const themeNote = themeIds
      ? `<div class="ch-note" style="margin:6px 0 0">Solo puedes usar a ${themeIds.map(id => esc((baseHero(id) || { name: id }).name)).join(', ')}.</div>`
      : '';

    body().innerHTML = `
      <div class="ch-row" style="margin-bottom:10px"><button id="ch-tolist" class="class-btn">◀ Bosses</button></div>
      <div class="ch-detail">
        ${imgOrFallback(b.img, b.name, m.emoji || '⚔️')}
        <div class="ch-detail-main">
          <h3 style="margin:0">${m.emoji || ''} ${esc(b.name)}</h3>
          <div class="ch-sub">${esc(m.title || '')}</div>
          <p class="ch-note" style="margin:8px 0;max-width:none">${esc(m.intro || '')}</p>
          <div class="ch-stats" id="ch-stats">
            ${stat('❤️ Vida', Math.round(b.hp * L.hp))}${stat('⚔️ ATK', Math.round(b.atk * L.atk))}
            ${stat('🛡️ DEF', Math.round(b.def * L.def))}${stat('💨 VEL', Math.round(b.spd * L.spd))}
            ${L.shield ? stat('✨ Escudo inicial', Math.round(b.hp * L.hp * L.shield)) : ''}
          </div>
          <div class="ch-moves">${moves}</div>
        </div>
      </div>
      <div class="ch-levels">${levelBtns}${themeBtn}</div>
      ${rewardLine}
      <h4 style="margin:14px 0 4px">👥 Tu equipo (${TEAM_SIZE})</h4>
      ${themeNote}
      <div id="ch-team" class="ch-team"></div>
      <input id="ch-search" class="ch-search" type="text" placeholder="Buscar personaje por nombre…" autocomplete="off" spellcheck="false" value="${esc(ui.search)}">
      <div id="ch-grid" class="ch-grid"></div>
      <div class="ch-row"><button id="ch-start" class="class-btn ch-primary">⚔️ Empezar combate</button></div>`;

    wireImageFallbacks(body());
    byId('ch-tolist').addEventListener('click', renderList);
    body().querySelectorAll('.ch-level:not(.locked)').forEach(el =>
      el.addEventListener('click', () => {
        ui.level = el.dataset.lvl === THEME_LEVEL.key ? THEME_LEVEL.key : Number(el.dataset.lvl);
        // Al entrar/salir del Equipo temático, se descarta de la selección
        // actual cualquier personaje que no pertenezca al roster permitido.
        if (isThemeLevel(ui.level)) {
          const allowed = themeTeamFor(ui.bossId);
          ui.selected = ui.selected.filter(id => allowed.includes(id));
        }
        renderSetup();
      }));
    byId('ch-search').addEventListener('input', e => { ui.search = e.target.value; renderHeroGrid(); });
    byId('ch-start').addEventListener('click', () => startChallenge(ui.bossId, ui.level, ui.selected));
    renderTeamChips();
    renderHeroGrid();
  }

  function renderTeamChips() {
    const box = byId('ch-team');
    if (!box) return;
    box.innerHTML = ui.selected.length
      ? ui.selected.map(id => `<span class="ch-chip" data-id="${esc(id)}" title="Quitar">${esc((baseHero(id) || { name: id }).name)} ✕</span>`).join('')
      : `<span class="ch-sub">Elige ${TEAM_SIZE} personajes de la lista.</span>`;
    box.querySelectorAll('.ch-chip').forEach(el => el.addEventListener('click', () => toggleHero(el.dataset.id)));
    const start = byId('ch-start');
    if (start) start.disabled = ui.selected.length !== TEAM_SIZE;
  }

  function toggleHero(id) {
    const i = ui.selected.indexOf(id);
    if (i >= 0) ui.selected.splice(i, 1);
    else if (colLocked(id, ui.level)) return;
    else if (ui.selected.length < TEAM_SIZE) ui.selected.push(id);
    renderTeamChips();
    renderHeroGrid();
  }

  function renderHeroGrid() {
    const grid = byId('ch-grid');
    if (!grid) return;
    const q = norm(ui.search);
    // Equipo temático: solo se puede elegir entre el roster fijo de ese boss.
    const pool = isThemeLevel(ui.level)
      ? CHARACTERS.filter(c => themeTeamFor(ui.bossId).includes(c.id))
      : CHARACTERS;
    const list = pool.filter(c => !q || norm(c.name).includes(q));
    grid.innerHTML = list.length ? list.map(c => `
      <button class="ch-hero${ui.selected.includes(c.id) ? ' sel' : ''}${colLocked(c.id, ui.level) ? ' locked' : ''}" data-id="${esc(c.id)}"${colLocked(c.id, ui.level) ? ' title="Bloqueado: aún no lo has conseguido"' : ''}>
        ${colLocked(c.id, ui.level) ? '<span class="col-lock">🔒</span>' : ''}${imgOrFallback(c.img, c.name, '👤', 'ch-boss-fb')}
        <span>${esc(c.name)}</span>
      </button>`).join('') : '<div class="ch-sub">Sin resultados.</div>';
    wireImageFallbacks(grid);
    grid.querySelectorAll('.ch-hero').forEach(el => el.addEventListener('click', () => toggleHero(el.dataset.id)));
  }

  /* ---------- Vista 3: resultado ---------- */
  function renderResult(bossId, lvl, won, info) {
    ui.view = 'result';
    ui.bossId = bossId; ui.level = lvl; ui.selected = info.teamIds.slice();
    const b = bossBase(bossId), m = bossMeta(bossId);
    const p = loadProgress();
    const idx = CHALLENGE_META.findIndex(x => x.id === bossId);
    const nextLevel = !isThemeLevel(lvl) && lvl < LEVELS.length;
    const nextBoss = idx >= 0 && idx < CHALLENGE_META.length - 1 && bossUnlocked(p, idx + 1) ? CHALLENGE_META[idx + 1].id : null;
    const modeLabel = isThemeLevel(lvl) ? `${THEME_LEVEL.icon} ${THEME_LEVEL.name}` : `Nivel ${lvl} · ${LEVELS[lvl - 1].name}`;
    const firstClearNote = isThemeLevel(lvl)
      ? '🎉 ¡Primera vez que superas a este boss en el Equipo temático!'
      : `🎉 Nivel superado por primera vez.${nextLevel ? ' Se ha desbloqueado el siguiente nivel.' : ' ¡Has completado este boss en su máxima dificultad!'}${nextBoss && lvl === 1 ? ' Además, se ha desbloqueado un nuevo boss.' : ''}`;

    let html;
    if (won) {
      html = `<div class="ch-result">
        <div style="font-size:54px">${isThemeLevel(lvl) ? '⭐' : '🏆'}</div>
        <h3 class="ch-win">¡${esc(b.name)} derrotado!</h3>
        <div class="ch-sub">${modeLabel} — ${info.turns} turnos</div>
        ${info.wasNew ? `<div class="ch-note">${firstClearNote}</div>` : ''}
        ${info.reward && rewardText(info.reward) ? `<div class="ch-note">🎁 Recompensa${info.wasNew ? '' : ' (repetición)'}: <b>${rewardText(info.reward)}</b></div>` : ''}
        ${info.record ? `<div class="ch-note">⏱️ ¡Nuevo récord de turnos!</div>` : ''}
        <div class="ch-row" style="justify-content:center;margin-top:16px">
          ${nextLevel ? `<button id="ch-next" class="class-btn ch-primary">▶ Nivel ${lvl + 1}</button>` : ''}
          ${nextBoss ? `<button id="ch-nextboss" class="class-btn">➡ Siguiente boss</button>` : ''}
          <button id="ch-again" class="class-btn">↻ Repetir</button>
          <button id="ch-list" class="class-btn">◀ Bosses</button>
        </div></div>`;
    } else {
      html = `<div class="ch-result">
        <div style="font-size:54px">💀</div>
        <h3 class="ch-lose">Has caído ante ${esc(b.name)}</h3>
        <div class="ch-sub">${modeLabel} — ${info.turns} turnos</div>
        <div class="ch-note">Prueba otro equipo o cambia de estrategia: puedes intentarlo las veces que quieras.</div>
        <div class="ch-row" style="justify-content:center;margin-top:16px">
          <button id="ch-again" class="class-btn ch-primary">↻ Reintentar con el mismo equipo</button>
          <button id="ch-newteam" class="class-btn">👥 Cambiar equipo</button>
          <button id="ch-list" class="class-btn">◀ Bosses</button>
        </div></div>`;
    }
    body().innerHTML = html;

    const on = (id, fn) => { const el = byId(id); if (el) el.addEventListener('click', fn); };
    on('ch-again', () => startChallenge(bossId, lvl, info.teamIds));
    on('ch-next', () => startChallenge(bossId, lvl + 1, info.teamIds));
    on('ch-nextboss', () => { ui.bossId = nextBoss; ui.level = 1; renderSetup(); });
    on('ch-newteam', () => { ui.search = ''; renderSetup(); });
    on('ch-list', renderList);
  }

  /* =========================================================
     ARRANQUE
     ========================================================= */
  function init() {
    injectStyles();
    injectMarkup();
    installHooks();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // API mínima para depurar desde la consola
  window.DESAFIO = {
    open: openDesafio, bosses: CHALLENGE_ONLY_CHARACTERS, meta: CHALLENGE_META,
    levels: LEVELS, themeLevel: THEME_LEVEL, teamSize: TEAM_SIZE, loadProgress
  };
})();
