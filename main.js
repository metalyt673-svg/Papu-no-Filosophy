const { app, BrowserWindow, shell, Menu, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

// Permite que la música y los efectos suenen sin necesidad de un clic previo
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Solo una instancia del juego a la vez
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win;

/* ---------- Diario: copia automática del progreso en disco ---------- */
const diarioFile = () => path.join(app.getPath('userData'), 'diario.json');

ipcMain.on('diario:read', e => {
  try { e.returnValue = fs.readFileSync(diarioFile(), 'utf8'); }
  catch (err) { e.returnValue = null; }
});

ipcMain.on('diario:write', (e, text) => {
  try {
    const file = diarioFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // conserva la copia anterior por si la nueva saliera mal
    if (fs.existsSync(file)) { try { fs.copyFileSync(file, file + '.bak'); } catch (err) { /* ignorar */ } }
    fs.writeFileSync(file + '.tmp', text, 'utf8');
    fs.renameSync(file + '.tmp', file);
  } catch (err) { console.error('[diario] no se pudo guardar:', err); }
});

ipcMain.on('diario:info', e => { e.returnValue = { file: diarioFile() }; });

ipcMain.on('diario:open-folder', () => {
  const file = diarioFile();
  if (fs.existsSync(file)) shell.showItemInFolder(file);
  else shell.openPath(path.dirname(file));
});

function createWindow() {
  win = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 1000,
    minHeight: 650,
    title: 'Papu no Filosophy the game',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#040712',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });

  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'game', 'juego.html'));
  win.once('ready-to-show', () => win.show());

  // Atajos: F11 pantalla completa, F12 consola, Ctrl+R recargar
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    } else if (input.key === 'F12') {
      win.webContents.toggleDevTools();
    } else if (input.control && input.key.toLowerCase() === 'r') {
      win.webContents.reload();
      event.preventDefault();
    }
  });

  // Los enlaces externos se abren en el navegador, no dentro del juego
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(createWindow);

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.on('window-all-closed', () => app.quit());
