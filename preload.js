/* preload.js — puente entre el juego y el guardado en disco (Diario).
   Se ejecuta ANTES que los scripts del juego: si el almacenamiento está vacío
   (primera vez, o Windows/Electron borró los datos), restaura la última copia
   automática para que no se pierda el progreso. */
const { contextBridge, ipcRenderer } = require('electron');

const GAME_KEY = /^(batalla-|rejilla-|sfx_|tierlist-)/;

function hasGameData() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      if (GAME_KEY.test(localStorage.key(i) || '')) return true;
    }
  } catch (e) { /* sin acceso */ }
  return false;
}

try {
  if (!hasGameData()) {
    const raw = ipcRenderer.sendSync('diario:read');
    const backup = raw ? JSON.parse(raw) : null;
    const data = backup && backup.data;
    if (data && typeof data === 'object') {
      Object.keys(data).forEach(k => {
        if (GAME_KEY.test(k) && typeof data[k] === 'string') localStorage.setItem(k, data[k]);
      });
    }
  }
} catch (e) { /* si algo falla, el juego arranca igualmente */ }

contextBridge.exposeInMainWorld('diarioAPI', {
  write: text => ipcRenderer.send('diario:write', String(text)),
  openFolder: () => ipcRenderer.send('diario:open-folder'),
  info: () => ipcRenderer.sendSync('diario:info')
});
