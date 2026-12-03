/* codes.js — CÓDIGOS DE CANJE
   ---------------------------------------------------------------------------
   Aquí se escriben los códigos que los jugadores pueden introducir en
   Perfil > «🎟️ Código de canje». Cada código solo se puede canjear UNA vez
   por jugador (el juego lo apunta en localStorage, 'batalla-codigos').

   FORMATO:
       'CODIGO': { coins: 100, chests: 2, frames: ['casino', 'wolf'] },

     · coins   → monedas de la tienda.
     · chests  → cofres sin abrir que van al Inventario (los mismos que se
                 consiguen al terminar una partida contra la IA).
     · tickets → tickets «Tabula Rasa» (se gastan en 🎴 Invocar personajes; 1 ticket = 1 tirada).
     · frames  → lista de marcos de perfil (el «id» de cada uno está en FRAMES,
                 dentro de marcos.js). Si el jugador ya tiene ese marco, se
                 cambia por monedas según su rareza (igual que en las cajas).

   Las tres recompensas son opcionales: pon solo las que quieras.
   El código no distingue mayúsculas de minúsculas, tildes ni espacios
   («papu 2026» = «PAPU2026»).

   CÓMO AÑADIR UN CÓDIGO NUEVO: copia una línea, cambia el nombre y las
   recompensas, y no olvides la coma al final de cada línea (menos la última).

   Este archivo debe cargarse en juego.html ANTES de perfil.js:
       <script src="codes.js" defer></script>
   ------------------------------------------------------------------------- */
window.REDEEM_CODES = {

  /* ----- EJEMPLOS: cámbialos o bórralos ----- */
  'WELCOMEPAPUDO':   { coins: 100 },
  'PAPU2026':     { coins: 250, chests: 2 },
  'SERVERLAUNCH': { frames: ['pnp_welcome'] },
  'THX450MEMBERS':    { coins: 500, chests: 5 },
  'TABULARASA':       { tickets: 100 },
  'hiacks':       { tickets: 999 },
  'timeforit':       { tickets: 999999 }

};
