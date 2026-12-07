import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import { registerIpcHandlers } from './main/ipcHandlers';
import { createTray } from './main/tray';

if (started) {
  app.quit();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

const startHidden = process.argv.includes('--hidden');
let isQuitting = false;
let mainWindow: BrowserWindow | null = null;

const ASSETS_DIR = app.isPackaged
  ? path.join(process.resourcesPath, 'assets')
  : path.join(app.getAppPath(), 'assets');

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 980,
    height: 680,
    show: !startHidden,
    icon: path.join(ASSETS_DIR, 'icon-256.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    win.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }

  win.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });

  return win;
}

app.on('second-instance', () => {
  if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.whenReady().then(() => {
  registerIpcHandlers();
  mainWindow = createWindow();

  createTray(
    () => mainWindow,
    () => mainWindow?.webContents.send('tray:sync-requested'),
  );

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // Keep running in the tray: do nothing here (app quits only via tray "Sair").
});
