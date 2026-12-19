/* notas-parche.js — NOTAS DE PARCHE (datos + pantalla)
   Se carga desde juego.html con <script src="notas-parche.js" defer></script>.
   La pantalla (HTML) sigue en juego.html (#patchnotes-screen) y los estilos en notas-parche.css.
   Para publicar un parche solo tienes que añadir una entrada AL PRINCIPIO de PATCH_NOTES. */

/* ============================================================
   NOTAS DE PARCHE
   Añade aquí una entrada nueva cada vez que hagas un parche.
   Pon las entradas más recientes AL PRINCIPIO del array.
   type puede ser: 'buff' | 'nerf' | 'ajuste' | 'nuevo' | 'bug'
   ============================================================ */
const PATCH_NOTES = [

{
  version: 'v1.21',
  date: '19/12/26',
  summary: 'NUEVO: nivel de coleccionista. Tus skins dan puntos y subes de Junior a Renowned Collector.',
  changes: [
    { type: 'nuevo', target: 'Coleccionista', desc: 'Cada skin suma puntos según su rareza (Común 1, Rara 2, Épica 4, Legendaria 8, Evento 10). Niveles: Junior, Amateur, Expert, Exalted, Mega, World y Renowned Collector.' },
    { type: 'nuevo', target: 'Colección por rareza', desc: 'Mi perfil y la Tienda de skins muestran cuántas skins tienes del total de cada rareza, tus puntos y lo que falta para el siguiente nivel.' },
    { type: 'nuevo', target: 'Nivel permanente', desc: 'El nivel de coleccionista no tiene temporadas y nunca baja. Al subir de nivel sale un aviso en pantalla.' }
  ]
},

{
  version: 'v1.20',
  date: '18/12/26',
  summary: 'NUEVO: rangos online por temporadas. Ganas puntos jugando al Multijugador y subes de Warrior a Mythical Immortal.',
  changes: [
    { type: 'nuevo', target: 'Rangos online', desc: 'Al terminar una partida multijugador ganas (+25) o pierdes (-15) puntos de rango. Rangos: Warrior, Elite, Master, Grandmaster, Epic, Legend, Mythic, Mythical Honor, Mythical Glory y Mythical Immortal.' },
    { type: 'nuevo', target: 'Rango protegido', desc: 'Cada rango nuevo que alcanzas queda protegido: no puedes bajar de él durante la temporada. Solo cambian las divisiones dentro del rango.' },
    { type: 'nuevo', target: 'Temporadas', desc: 'Cada temporada dura 3 meses. Al empezar una nueva, los puntos se reducen a la mitad y se recalcula tu protección.' },
    { type: 'nuevo', target: 'Racha de victorias', desc: 'Desde la 3ª victoria seguida ganas hasta +10 puntos extra por partida.' },
    { type: 'nuevo', target: 'Perfil y lobby', desc: 'Tu rango, tu progreso y el historial de temporadas aparecen en Mi perfil, y tu rango actual en el lobby del Multijugador.' }
  ]
},

{
  version: 'v1.19',
  date: '06/12/26',
  summary: 'REVAMP de Retsu Unohana: sanadora ofensiva al estilo Bleach (Kaidō real para aliados + espadachina del Primer Kenpachi).',
  changes: [
    { type: 'ajuste', target: 'Retsu Unohana - Estadísticas', desc: 'VIDA de 120 a 136, ATQ de 24 a 29, DEF sin cambios (22), VEL de 17 a 19. Mantiene Sanador / Atacante.' },
    { type: 'buff', target: 'Retsu Unohana - Corte de Minazuki', desc: 'Antes: «Corte Preciso» poder 24, CD 2 y chance de -4 ATQ. Ahora: poder 20, CD 0 y cura 10 HP a TODO el equipo.' },
    { type: 'ajuste', target: 'Retsu Unohana - Kaidō', desc: 'Antes: «Kidō Curativo» solo se curaba a sí misma un 30% de vida máxima. Ahora: cura 34 HP a un aliado y limpia 1 debufo (CD 3).' },
    { type: 'buff', target: 'Retsu Unohana - Presencia del Primer Kenpachi', desc: 'Antes: solo +9 ATQ durante 3 turnos (CD 4). Ahora: ataque de poder 26 con 20% de robo de vida y +8 ATQ durante 3 turnos (CD 3).' },
    { type: 'buff', target: 'Retsu Unohana - ULTI: Bankai - Minazuki', desc: 'Antes: poder 30 y se curaba un 20% de vida máxima (CD 6). Ahora: poder 34, cura 14 HP a todo el equipo y recupera un 12% de su vida máxima (CD 5).' }
  ]
},

{
  version: 'v1.18',
  date: '06/12/26',
  summary: 'REVAMP de Nelliel: de atacante con autocura a atacante-sanadora real (básica sin CD que cura al equipo, cura de aliado, lifesteal y ulti con cura de grupo).',
  changes: [
    { type: 'ajuste', target: 'Nelliel - Estadísticas', desc: 'VIDA de 138 a 142, ATQ de 30 a 31, DEF de 24 a 22, VEL de 17 a 20. Mantiene Atacante / Sanador.' },
    { type: 'buff', target: 'Nelliel - Lanza Relámpago', desc: 'Antes: poder 22, CD 2 y chance de -4 DEF. Ahora: poder 20, CD 0 y cura 10 HP a TODO el equipo.' },
    { type: 'buff', target: 'Nelliel - Cero Doble', desc: 'Antes: poder 25 sin efectos. Ahora: poder 28 y roba un 22% del daño infligido como vida.' },
    { type: 'ajuste', target: 'Nelliel - Instinto Protector', desc: 'Antes: solo se curaba a sí misma un 25% de vida máxima (CD 4). Ahora: cura 32 HP a un aliado y limpia 1 debufo (CD 3).' },
    { type: 'buff', target: 'Nelliel - ULTI: Resurrección - Gamuza', desc: 'Antes: poder 30 y +10 ATQ 3 turnos (CD 6). Ahora: poder 32, +8 ATQ 3 turnos y cura 16 HP a todo el equipo (CD 5).' }
  ]
},

{
  version: 'v1.17',
  date: '06/12/26',
  summary: 'REVAMP de Atlantis (Kinnikuman): defensor/sanador con Burla, cura y reflejo de daño. Habilidades renombradas a las técnicas del anime.',
  changes: [
    { type: 'ajuste', target: 'Atlantis - Rol y estadísticas', desc: 'Pasa de Atacante / Sanador a Defensor / Sanador. VIDA de 118 a 158, ATQ de 34 a 22, DEF de 12 a 30. VEL sin cambios (15).' },
    { type: 'ajuste', target: 'Atlantis - Water Magnum (básico)', desc: 'Antes: «Tridente» poder 22 y chance de -3 DEF. Ahora: poder 16 y gana 14 de escudo al impactar.' },
    { type: 'nuevo', target: 'Atlantis - Atlantis Mist', desc: 'NUEVA (sustituye a Abrasamiento Marino). Aplica Burla (rage): el enemigo solo puede atacarte a ti durante 2 turnos, también si estás en reserva o en 4v4. Poder 10, CD 3.' },
    { type: 'buff', target: 'Atlantis - Water Ball', desc: 'Antes: «Abrazo del Océano» cura 26 HP y +10 DEF 2 turnos. Ahora: cura 30 HP y +8 DEF durante 2 turnos (CD 3).' },
    { type: 'ajuste', target: 'Atlantis - ULTI: Atlantis Driver', desc: 'Antes: «Tsunami Ancestral» AoE poder 36 y -8 DEF (CD 7). Ahora: refleja el 40% del daño recibido durante 3 turnos, +12 DEF y recupera un 15% de su vida máxima (CD 6).' },
    { type: 'ajuste', target: 'Atlantis - Nombres', desc: 'Las habilidades usan los nombres del anime/manga: Water Magnum, Atlantis Mist, Water Ball y Atlantis Driver.' }
  ]
},

{
  version: 'v1.16',
  date: '05/12/26',
  summary: 'REVAMPS de Hatsune Miku (sanadora de concierto), Orochimaru Girl (debilitadora pura) y Goku (DPS más fiable y legible).',
  changes: [
    { type: 'ajuste', target: 'Hatsune Miku - Rol y estadísticas', desc: 'Sanadora / Soporte centrada en curar de verdad. VIDA de 98 a 122, ATQ de 22 a 20, DEF de 17 a 20, VEL de 15 a 22.' },
    { type: 'buff', target: 'Hatsune Miku - Ritmo sanador', desc: 'Antes: solo curaba 20 HP (sin daño). Ahora: ataque de poder 15 que además cura 10 HP a TODO el equipo.' },
    { type: 'buff', target: 'Hatsune Miku - Nota brillante', desc: 'Antes: +6 ATQ durante 2 turnos. Ahora: cura 30 HP a un aliado y limpia 1 debufo (CD 3).' },
    { type: 'buff', target: 'Hatsune Miku - Coro hipnótico', desc: 'Antes: 30 de escudo. Ahora: 36 de escudo y +6 DEF durante 2 turnos (CD 3).' },
    { type: 'ajuste', target: 'Hatsune Miku - ULTI: Sinfonía estelar', desc: 'Antes: ataque de poder 35 (CD 6). Ahora: cura 26 HP a todo el equipo y +5 ATQ al equipo durante 2 turnos (CD 5).' },

    { type: 'ajuste', target: 'Orochimaru (Girl) - Rol', desc: 'Pasa a ser SOLO Debilitadora (antes Control / Debilitador / Soporte). Sin curas ni buffs propios.' },
    { type: 'ajuste', target: 'Orochimaru (Girl) - Estadísticas', desc: 'VIDA 118 (antes 125), ATQ 21 (antes 25), DEF 15 (antes 16), VEL 23 (antes 20).' },
    { type: 'ajuste', target: 'Orochimaru (Girl) - Manos de Serpientes Ocultas', desc: 'Antes: poder 22 y ralentizar. Ahora: poder 14 y -6 ATQ durante 2 turnos.' },
    { type: 'ajuste', target: 'Orochimaru (Girl) - Espada Kusanagi', desc: 'Antes: poder 24 y -7 DEF. Ahora: poder 16, -8 DEF durante 3 turnos y veneno 4 de daño × 2 turnos.' },
    { type: 'ajuste', target: 'Orochimaru (Girl) - Miasma de la Serpiente Blanca', desc: 'Sustituye a «Poder de la Serpiente Blanca» (cura 40% y +10 DEF). Ahora: poder 12, -7 ATQ y -7 VEL durante 3 turnos, y -25% curación recibida durante 2 turnos.' },
    { type: 'ajuste', target: 'Orochimaru (Girl) - ULTI: Técnica de Ocho Ramificaciones', desc: 'Antes: poder 30, -9 DEF, -8 ATQ, ralentizar y robo de vida. Ahora: poder 18, -9 ATQ, -9 DEF y ralentizar 20% durante 3 turnos. Sin lifesteal.' },

    { type: 'buff', target: 'Goku - Rol y estadísticas', desc: 'DPS puro más legible. VIDA de 100 a 112, ATQ de 30 a 27, DEF de 9 a 12, VEL de 12 a 24.' },
    { type: 'buff', target: 'Goku - Pasiva Zenkai', desc: 'Al bajar del 35% de vida (1 vez): cura del 15% al 18% de vida máxima y el buff de ATQ de +8 a +10 durante 3 turnos.' },
    { type: 'buff', target: 'Goku - Puño Saiyan', desc: 'Antes: «Puños poderosos» poder 23 y 70% de precisión. Ahora: poder 26 y 95% de precisión.' },
    { type: 'buff', target: 'Goku - Super Saiyan', desc: 'Antes: +5 ATQ y +4 VEL durante 2 turnos (CD 2). Ahora: +10 ATQ y +8 VEL durante 3 turnos (CD 3).' },
    { type: 'ajuste', target: 'Goku - Kamehameha', desc: 'Sustituye a «Poder del guión» (poder 25). Ahora: poder 26, 95% precisión y +15% probabilidad de crítico durante 2 turnos (CD 2).' },
    { type: 'ajuste', target: 'Goku - ULTI: Super Kamehameha', desc: 'Antes: «HAMEAMEHA» poder 30, 80% precisión, CD 6. Ahora: poder 30, 90% precisión, CD 5.' }
  ]
},

{
  version: 'v1.15',
  date: '05/12/26',
  summary: 'REVAMP de Naruto Uzumaki: de atacante genérico a carry de media partida con buffer ofensivo de equipo (clones), modo Kurama y ulti con sangrado.',
  changes: [
    { type: 'ajuste', target: 'Naruto - Rol', desc: 'Sigue siendo Atacante / Soporte, pero ahora el soporte es real: los clones bufan a todo el equipo y Kurama lo prepara para el asalto.' },
    { type: 'ajuste', target: 'Naruto - Estadísticas base', desc: 'VIDA 142 (antes 135). ATQ 28 (antes 30). DEF 19 (antes 20). VEL 29 (antes 30). Más vida a costa de un perfil algo menos agresivo en bruto.' },
    { type: 'buff', target: 'Naruto - Rasengan', desc: 'Poder subido de 20 a 23. Sigue siendo su ataque básico fiable para mantener presión tras el setup.' },
    { type: 'buff', target: 'Naruto - Kage Bunshin no Jutsu', desc: 'Antes: +8 ATQ solo a sí mismo durante 3 turnos. Ahora: +6 ATQ a TODO el equipo durante 2 turnos (CD 3).' },
    { type: 'ajuste', target: 'Naruto - Chakra de Kurama', desc: 'Antes: solo curaba un 25% de su vida máxima (CD 4). Ahora: cura un 18%, gana +8 ATQ y +5 DEF durante 3 turnos (CD 5). Menos cura pura, más modo combate.' },
    { type: 'buff', target: 'Naruto - ULTI: Fūton Rasenshuriken', desc: 'Poder 27 (antes 30, compensado con más utilidades). -8 DEF durante 3 turnos (antes -6). Nuevo sangrado de chakra: 5 de daño durante 2 turnos. CD bajado de 6 a 5.' }
  ]
},

{
  version: 'v1.14',
  date: '29/11/26',
  summary: 'REVAMP de Secre: pasa de atacante a soporte-debilitadora (Secre Swallowtail), con barreras para el equipo, silencio total y tres mecánicas nuevas en el juego.',
  changes: [
{ type: 'nuevo', target: 'Sistema - Barrera', desc: 'NUEVO. La [Barrera] es un escudo con duración: se suma al escudo normal y, pasados sus turnos, desaparece lo que no se haya gastado.' },
{ type: 'nuevo', target: 'Sistema - Silencio total', desc: 'NUEVO. Un personaje en silencio total solo puede usar su ataque básico (la IA también lo respeta).' },
{ type: 'nuevo', target: 'Sistema - Inmunidad a Barrera', desc: 'NUEVO. El personaje afectado no puede ganar escudo ni [Barrera] mientras dure el efecto.' },
{ type: 'ajuste', target: 'Secre - Rol y estadísticas', desc: 'Ahora es Secre Swallowtail, soporte y debilitadora (antes atacante). VIDA de 108 a 124, ATQ de 36 a 24, DEF de 11 a 15. VEL sin cambios (24).' },
{ type: 'nuevo', target: 'Secre - Pasiva: Polvo de Mariposa', desc: 'NUEVA. Al comenzar un turno de su equipo con ella como titular en batalla, otorga a todos los aliados una [Barrera] equivalente al 20 % de sus PS máximos durante 2 turnos.' },
{ type: 'ajuste', target: 'Secre - Polvo de Escamas (básico)', desc: 'Sustituye a Aguijón. Antes: poder 18 y 40 % de provocar sangrado. Ahora: poder 17 y 40 % de reducir 4 VEL al enemigo durante 2 turnos.' },
{ type: 'ajuste', target: 'Secre - Sealing Magic', desc: 'Sustituye a Sombras Cortantes. Otorga a todos los aliados «Sealing Magic» durante 2 turnos: al recibir daño, ganan una [Barrera] equivalente al 100 % del daño recibido durante 2 turnos. Al terminar el efecto, recuperan HP equivalentes al 50 % de sus HP máximos. Cooldown 4.' },
{ type: 'ajuste', target: 'Secre - Sello de Alas', desc: 'Sustituye a Velo Sutil. Poder 24: el enemigo no puede recibir [Barrera] durante 2 turnos y un aliado aleatorio recupera 1 turno de enfriamiento. Cooldown 3.' },
{ type: 'ajuste', target: 'Secre - ULTI: Mariposa del Silencio', desc: 'Sustituye a Niebla Asesina. Ya no inflige daño: deja al enemigo en silencio total 2 turnos y otorga Contraataque durante 2 turnos al aliado con mayor ATK. Cooldown 7.' }
  ]
},

{
  version: 'v1.13',
  date: '20/11/26',
  summary: 'Revamp de healers: curaciones en área para el equipo, más variedad (limpiar debufos, escudos) y arreglo de varias curas que no funcionaban. Las cantidades de curación se mantienen: la cura en área es menor por aliado.',
  changes: [
{ type: 'nuevo',  target: 'Sistema - Ataques que curan al equipo', desc: 'Los ataques pueden curar ahora a todo el equipo (antes solo al lanzador).' },
{ type: 'ajuste', target: 'Estes - Moonlight Revelation', desc: 'Ahora cura 24 HP a TODO el equipo y elimina 1 debufo de cada aliado (antes solo se curaba a sí mismo un 15%).' },
{ type: 'bug',    target: 'Floryn - Jardín de la Esperanza / Luz de la Esperanza', desc: 'Ahora afectan de verdad a todo el equipo. Jardín: +5 DEF y 8 HP. Luz: 24 HP (antes 35 a un aliado) y +6 ATQ.' },
{ type: 'bug',    target: 'Floryn - Semilla de Vida', desc: 'Corregido: se curaba a sí misma. Ahora cura 28 HP al aliado elegido.' },
{ type: 'bug',    target: 'Pancha Peluda - Tsunami Peludo', desc: 'Corregido: la curación no se aplicaba. Ahora, además de debilitar al enemigo, cura 18 HP a todo el equipo.' },
{ type: 'ajuste', target: 'Hibiscus - Healing Field', desc: 'Ahora cura 14 HP a todo el equipo (antes 26 a un aliado) y da +5 DEF (antes +8). Cooldown de 3 a 4 turnos.' },
{ type: 'buff',   target: 'Hibiscus - ULTI: Advanced Treatment', desc: 'Además de sus 48 HP, elimina 2 debufos del aliado.' },
{ type: 'ajuste', target: 'Mimosa - Sanación Real (ULT)', desc: 'Ahora cura 24 HP y da +4 VEL a todo el equipo (antes 45 HP a un aliado).' },
{ type: 'ajuste', target: 'Aqua - Curación Divina', desc: 'Además de curar 28 HP al aliado, purifica 1 debufo. Cooldown de 3 a 4 turnos.' },
{ type: 'ajuste', target: 'Spanish Miku - Espíritu de la Fiesta', desc: 'Ahora afecta a todo el equipo: +7 DEF (antes +10) y 8 HP. Cooldown de 3 a 4 turnos.' }
  ]
},


{
  version: 'v1.12',
  date: '05/11/26',
  summary: 'REVAMP de Shiori Novella: pasa a ser una soporte-debilitadora mucho más sólida, con pasiva propia, habilidades más fiables y dos efectos que no funcionaban arreglados.',
  changes: [
{ type: 'nuevo',  target: 'Shiori - Pasiva: Nota al Margen', desc: 'NUEVA. Al recibir un ataque, tiene un 50% de probabilidad de reducir el ATK del atacante en 4 durante 2 turnos.' },
{ type: 'buff',   target: 'Shiori - Estadísticas base', desc: 'VIDA aumentada de 100 a 112, DEF de 14 a 16 y VEL de 15 a 17. ATQ sin cambios (22).' },
{ type: 'buff',   target: 'Shiori - Maldición del Relato', desc: 'Poder aumentado de 18 a 20, reducción de ATQ de 5 a 6 y cooldown reducido de 2 a 1 turno.' },
{ type: 'buff',   target: 'Shiori - Libro del Destino', desc: 'Antes: +7 ATQ durante 2 turnos. Ahora: +8 ATQ durante 3 turnos y además otorga 12 de escudo al aliado.' },
{ type: 'buff',   target: 'Shiori - Historia Prohibida', desc: 'Poder aumentado de 24 a 26 y ahora además reduce la precisión del enemigo un 10% durante 2 turnos.' },
{ type: 'buff',   target: 'Shiori - Control Narrativo', desc: 'Reducción de VEL aumentada de 6 a 8 y su duración de 2 a 3 turnos. Precisión de 90% a 95% y cooldown de 4 a 3 turnos.' },
{ type: 'bug',    target: 'Shiori - Perspicacia de la Bibliotecaria', desc: 'Corregido: el efecto no se aplicaba correctamente. Ahora funciona y además mejora: +8 DEF y +5 VEL durante 3 turnos (antes +6 DEF y +4 VEL durante 2).' },
{ type: 'bug',    target: 'Shiori - ULTI: Capítulo Final', desc: 'Corregido: el daño extra contra enemigos con debuffs no se aplicaba. Ahora tiene 32 de poder (antes 40) y siempre reduce la DEF (-8) y el ATQ (-6) del enemigo durante 3 turnos.' }
  ]
},


{
  version: 'v1.11',
  date: '03/11/26',
  summary: 'REVAMP de Mereoleona: deja de ser una atacante frágil y pasa a ser una tanque versátil que castiga a quien la golpea.',
  changes: [
{ type: 'nuevo',  target: 'Mereoleona - Pasiva: Sangre de León Ardiente', desc: 'NUEVA. Cada vez que recibe daño, quema a todos los enemigos: -5 de vida por turno durante 2 turnos.' },
{ type: 'ajuste', target: 'Mereoleona - Rol', desc: 'Clases de Atacante / Mago a Tanque / Atacante / Mago.' },
{ type: 'ajuste', target: 'Mereoleona - Estadísticas base', desc: 'VIDA aumentada de 142 a 168, DEF de 23 a 30. ATQ reducido de 27 a 24 y VEL de 24 a 22.' },
{ type: 'nerf',   target: 'Mereoleona - Calidos Brachium', desc: 'Poder reducido de 20 a 18, pero su cooldown baja de 2 a 1 turno.' },
{ type: 'ajuste', target: 'Mereoleona - Mana Zone', desc: 'Antes: +11 ATQ durante 3 turnos. Ahora: +8 ATQ durante 3 turnos y además gana 18 de escudo.' },
{ type: 'buff',   target: 'Mereoleona - Encarnación del Infierno', desc: 'Antes: +10 DEF durante 3 turnos. Ahora: +12 DEF y refleja un 20% del daño recibido durante 3 turnos.' },
{ type: 'ajuste', target: 'Mereoleona - ULTI: Purgatory Abyss', desc: 'Antes: 24 de poder a un solo enemigo y -8 ATQ. Ahora: 20 de poder en área (todos los enemigos), -6 ATQ y 20 de escudo para Mereoleona.' }
  ]
},
 

{
  version: 'v1.10',
  date: '06/10/26',
  summary: 'REWORK a varios personajes "magos" que hacían daño excesivo y nerf directo a otros personajes. NUEVOS PERSONAJES Y NUEVAS MECÁNICAS.',
  changes: [
{
  type: 'ajuste',
  target: 'Implacable',
  desc: 'Daño reducido y buffs aumentados para encajar más en el rol de soporte.'
},
{
  type: 'ajuste',
  target: 'Dizzy',
  desc: 'Ahora sus habilidades pueden congelar al coste de menos daño.'
},
{
  type: 'ajuste',
  target: 'Hsin',
  desc: 'Más habilidades con quemadura al coste de menos daño.'
},
{
  type: 'ajuste',
  target: 'Ellie',
  desc: 'La habilidad "Miedo Despertado" ya no hace daño, ahora aplica el estado de miedo al oponente.'
},
{
  type: 'ajuste',
  target: 'Isaac',
  desc: 'Ataque reducido y más cooldown en su habilidad "Urano", al coste de poder usar su habilidad "Tecla R" más de una vez por partida.'
},
{
  type: 'nuevo',
  target: 'Nuevos personajes',
  desc: 'Nueva tanda de personajes: Y.V, Doblilete, Blizzaria, Ryuk, Pifiasus, Cantonio, Tyrat, Buhu, Horror, entre otros.'
},
{
  type: 'nuevo',
  target: 'Desafío: Equipo Temático',
  desc: 'Nuevo modo de juego en el modo desafío: equipo temático. Solo puedes escoger tu equipo de un grupo determinado de personajes.'
},
{
  type: 'nuevo',
  target: 'Nuevo modo de juego: Torneo',
  desc: 'En el torneo, podrás enfrentarte continuamente a varios bots que aprenden de tu forma de jugar e incrementar en dificultad entre más lejos llegues.'
},
{
  type: 'nuevo',
  target: 'Registro mejorado',
  desc: 'Ahora el registro de batalla es mucho más claro. Puedes filtrar por tus acciones, las acciones del enemigo, los momentos clave, y hasta compartir tu registro con quien quieras.'
},
{
  type: 'nuevo',
  target: 'Previsualización de daño',
  desc: 'Ahora, todas las habilidades que hagan daño al oponente te enseñarán el daño estimado que harán, la precisión de estos, y si este ataque matará al enemigo.'
},
{
  type: 'nuevo',
  target: 'Comparar personajes',
  desc: 'Hay una nueva opción en el glosario para comparar dos personajes de tu elección, ves sus stats lado a lado y decides cuál te gusta más.'
},
{
  type: 'nuevo',
  target: 'Equipos',
  desc: 'Puedes guardar tus equipos favoritos para las batallas y ponertelos rápidamente cuando quieras.'
}
  ]
},

{
  version: 'v1.9',
  date: '04/10/26',
  summary: 'Aizen recibe daño AoE, balance general y nuevas funciones multijugador',
  changes: [
{
  type: 'Factos',
  target: 'Para el Presi',
  desc: 'Modo historia 2 es zzz.'
},
{
  type: 'ajuste',
  target: 'Aizen',
  desc: 'Aizen ahora cuenta con daño AoE (área de efecto), permitiéndole golpear a varios enemigos con sus habilidades.'
},
{
  type: 'ajuste',
  target: 'Balance general',
  desc: 'Se han balanceado varios personajes de forma general, ajustando estadísticas, daño, defensas, cooldowns y efectos de diferentes habilidades.'
},
{
  type: 'nuevo',
  target: 'Perfil de jugador',
  desc: 'Ahora cada jugador cuenta con su propio perfil, preparado para mostrar información y estadísticas del jugador.'
},
{
  type: 'nuevo',
  target: 'Modo Multijugador',
  desc: 'Se ha añadido un nuevo modo Multijugador que permite enfrentarse a otros jugadores en combates PvP.'
},
{
  type: 'ajuste',
  target: 'Sistema de combate',
  desc: 'Se han realizado mejoras generales en el sistema de combate y en la sincronización de las partidas multijugador.'
}
  ]
},

{
  version: 'v1.8',
  date: '27/09/26',
  summary: 'nerf a Fern, Zagred y Albedo',
  changes: [
{ type: 'nerf', target: 'Fern - Estadísticas base', desc: 'ATQ reducido de 36 a 28.' },
{ type: 'nerf', target: 'Fern - Zoltraak', desc: 'Poder reducido de 31 a 20.' },
{ type: 'nerf', target: 'Fern - Niebla Venenosa', desc: 'Duración del veneno de 4 a 3 turnos.' },
{ type: 'nerf', target: 'Fern - Supresión Mágica', desc: 'Poder reducido de 34 a 24.' },
{ type: 'nerf', target: 'Fern - ULTI: Zoltraak de Alta Velocidad', desc: 'Poder reducido de 78 a 30, efecto de veneno reducido de 14 a 5.' },
{ type: 'nerf', target: 'Zagred - Estadísticas base', desc: 'ATQ reducido de 37 a 26.' },
{ type: 'nerf', target: 'Albedo - Pilar de Muspelheim', desc: 'poder reducido de 30 a 20.' },
{ type: 'nerf', target: 'Albedo - Odio Verdadero', desc: 'poder reducido de 36 a 26.' },
{ type: 'ajuste', target: 'Albedo - Habilidades', desc: 'número de habilidades reducidas de 7 a 5.' },
{ type: 'nerf', target: 'Liebe - Estadísticas base', desc: 'ATQ reducido de 41 a 27.' },
{ type: 'nerf', target: 'Liebe - Corte Antimagia', desc: 'poder reducido de 30 a 20.' },
{ type: 'nerf', target: 'Liebe - ULTI: Liberación de la Antimagia', desc: 'poder reducido de 56 a 30.' },
{ type: 'nerf', target: 'Zagred - ULTI: Decreto del Inframundo', desc: 'Poder reducido de 52 a 30.' }
  ]
},

{
	version: 'v1.7',
	date: '26/09/26',
	summary: `NUEVO PERSONAJE: ANKHA, la famosa gata de Animal Crossing, se une al plantel como un personaje especializado en control y debilitamiento. ⚔️ Habilidades:

Maldición Egipcia — Ataca al enemigo y reduce su ATK.
Mirada de Faraona — Ralentiza al enemigo y reduce temporalmente su DEF.
Bendición del Nilo — Aumenta temporalmente el ATK y DEF de Ankha.
ULTI: Juicio de Anubis — Un poderoso ataque que reduce la DEF, ralentiza al enemigo y permite a Ankha recuperar parte de su vida.

Rol

Mago / Control / Debilitador`
},

{
    version: 'v1.6',
    date: '24/09/2026',
    summary: 'Nicktula golpeaba con su ULTI en vez de curar y obtener ventajas sobre un aliado. Nerf a Stocking por su gran daño exagerado.',
    changes: [
      { type:'ajuste', target:'Nicktula — TÉCNICA DEFINITIVA: Y ENTONCES... ¡¡OCURRIÓ!!', desc:'Poder reducido de 30 a 0, para que se puedan aplicar estos cambios.' },
      { type:'nerf', target:'Stocking Anarchy — Stripe I', desc:'Poder reducido de 32 a 20.' },
      { type:'nerf', target:'Stocking Anarchy — Estadísticas base', desc:'ATQ reducido de 40 a 28.' },
      { type:'nerf', target:'Stocking Anarchy — Dark Slash', desc:'Poder reducido de 30 a 25, efecto de sangrado reducido de 8 a 6.' },
      { type:'nerf', target:'Stocking Anarchy — Sweet Temptation', desc:'Poder reducido de 26 a 22, slow reducido de 25 a 10.' },
      { type:'nerf', target:'Stocking Anarchy — ULTI: Double Trouble', desc:'Poder reducido de 82 a 30, efecto de Def de 13 a 7, efecto sangrado de 12 a 6.' }
    ]
  },


{
    version: 'v1.5',
    date: '24/09/2026',
    summary: 'Griffith dominaba demasiado el ritmo inicial de las partidas gracias a su alta velocidad y daño consistente. Se reduce su capacidad de actuar primero, a cambio de un uso más frecuente de su golpe básico.',
    changes: [
      { type:'nerf', target:'Griffith — Estadísticas base', desc:'ATQ reducido de 30 a 27.' },
      { type:'nerf', target:'Griffith — Estadísticas base', desc:'VEL reducida drásticamente de 34 a 19.' },
      { type:'nerf', target:'Griffith — Estocada Relámpago', desc:'Poder reducido de 22 a 20.' },
      { type:'ajuste', target:'Griffith — Estocada Relámpago', desc:'Cooldown base reducido de 2 a 0 turnos, permitiendo usarla en cada turno.' },
      { type:'nerf', target:'Griffith — Presencia de Femto', desc:'Poder reducido de 22 a 20.' },
      { type:'nerf', target:'Griffith — ULTI: Eclipse', desc:'La reducción de VEL aplicada al enemigo baja de 8 a 6.' }
    ]
  },

  

  // Ejemplo — puedes borrar o editar esta entrada de muestra:
  // {
  //   version: 'v1.4',
  //   date: '24/09/2026',
  //   summary: 'Ajustes de equilibrio tras la primera ronda de partidas.',
  //   changes: [
  //     { type:'buff',  target:'Nombre del personaje', desc:'Su ataque X ahora hace un 15% más de daño.' },
  //     { type:'nerf',  target:'Otro personaje',       desc:'Se ha reducido la duración del stun de 2 a 1 turno.' },
  //     { type:'ajuste',target:'Otro más',             desc:'Su curación ahora también quita "sangrado".' },
  //     { type:'nuevo', target:'Personaje nuevo',      desc:'Se ha añadido al roster.' }
  //   ]
  // },
];

const PATCH_BADGES = {
  buff:   { label: '⬆️ Buff',   cls: 'buff'   },
  nerf:   { label: '⬇️ Nerf',   cls: 'nerf'   },
  ajuste: { label: '⚖️ Ajuste', cls: 'ajuste' },
  nuevo:  { label: '✨ Nuevo',  cls: 'nuevo'  },
  bug:    { label: '🐞 Fix',    cls: 'bug'    }
};

function renderPatchNotes(){
  const cont = document.getElementById('patchnotes-list');
  cont.innerHTML = '';

  if(!PATCH_NOTES.length){
    const empty = document.createElement('div');
    empty.className = 'patchnotes-empty';
    empty.textContent = 'Todavía no hay notas de parche publicadas. ¡Vuelve pronto!';
    cont.appendChild(empty);
    return;
  }

  PATCH_NOTES.forEach(patch => {
    const entry = document.createElement('div');
    entry.className = 'patch-entry';

    const header = document.createElement('div');
    header.className = 'patch-entry-header';
    const version = document.createElement('span');
    version.className = 'patch-version';
    version.textContent = patch.version || '';
    header.appendChild(version);
    if(patch.date){
      const date = document.createElement('span');
      date.className = 'patch-date';
      date.textContent = patch.date;
      header.appendChild(date);
    }
    entry.appendChild(header);

    if(patch.summary){
      const summary = document.createElement('p');
      summary.className = 'patch-summary';
      summary.textContent = patch.summary;
      entry.appendChild(summary);
    }

    (patch.changes || []).forEach(change => {
      const row = document.createElement('div');
      row.className = 'patch-change';

      const badgeInfo = PATCH_BADGES[change.type] || { label: change.type, cls: 'ajuste' };
      const badge = document.createElement('span');
      badge.className = 'patch-badge ' + badgeInfo.cls;
      badge.textContent = badgeInfo.label;
      row.appendChild(badge);

      const body = document.createElement('div');
      body.className = 'patch-change-body';
      if(change.target){
        const target = document.createElement('div');
        target.className = 'patch-change-target';
        target.textContent = change.target;
        body.appendChild(target);
      }
      const desc = document.createElement('div');
      desc.className = 'patch-change-desc';
      desc.textContent = change.desc || '';
      body.appendChild(desc);
      row.appendChild(body);

      entry.appendChild(row);
    });

    cont.appendChild(entry);
  });
}

function openPatchNotes(){
  document.getElementById('main-menu').style.display = 'none';
  document.getElementById('patchnotes-screen').style.display = 'flex';
  renderPatchNotes();
}

function closePatchNotes(){
  document.getElementById('patchnotes-screen').style.display = 'none';
  document.getElementById('main-menu').style.display = 'flex';
}

document.getElementById('menu-patchnotes').addEventListener('click', openPatchNotes);
document.getElementById('patchnotes-back').addEventListener('click', closePatchNotes);
