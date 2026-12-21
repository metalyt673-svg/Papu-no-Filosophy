/* codes.js — CÓDIGOS DE CANJE
   ---------------------------------------------------------------------------
   Aquí se escriben los códigos que los jugadores pueden introducir en
   Perfil > «🎟️ Código de canje». Cada código solo se puede canjear UNA vez
   por jugador (el juego lo apunta en localStorage, 'batalla-codigos').

   FORMATO:
       'CODIGO': { coins: 100, chests: 2, frames: ['casino'], special: { coin_box: 1, costume_box: 1 } },

     · coins    → monedas de la tienda.
     · chests   → cajas de gloria normales (partida vs IA).
     · tickets  → tickets «Tabula Rasa».
     · frames   → marcos de perfil (ids de marcos.js).
     · special  → cofres especiales del inventario:
                    coin_box, blue_box, green_box, grey_box, black_gift_box,
                    white_gift_box, daily_box, novice_box, item_box,
                    sheen_item_box, costume_box, big_costume_box

   Las recompensas son opcionales: pon solo las que quieras.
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
  'TABULARASA':       { tickets: 10 },
  'WELCOMESUMMONS':       { tickets: 999 },
  'NEWBANNERS999':        { tickets: 999 },

  /* Cofres especiales */
  'COFREMONEDAS':     { special: { coin_box: 2 } },
  'DISFRACES':        { special: { costume_box: 1 } },
  'GRANTRAJE':        { special: { big_costume_box: 1 } },
  'PACKNOVICE':       { special: { novice_box: 2, daily_box: 1 }, coins: 50 },
  'REGALOOSCURO':     { special: { black_gift_box: 1 } }

};
