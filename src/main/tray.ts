import path from 'node:path';
import { app, BrowserWindow, Menu, Tray, nativeImage } from 'electron';

const ICONS_DIR = app.isPackaged
  ? path.join(process.resourcesPath, 'assets')
  : path.join(app.getAppPath(), 'assets');

export function createTray(
  getWindow: () => BrowserWindow | null,
  triggerSync: () => void,
): Tray {
  const icon = nativeImage.createFromPath(path.join(ICONS_DIR, 'icon-32.png'));
  const tray = new Tray(icon);
  tray.setToolTip('Steam Library Sync');

  const showWindow = () => {
    const win = getWindow();
    if (!win) return;
    win.show();
    win.focus();
  };

  const menu = Menu.buildFromTemplate([
    { label: 'Abrir', click: showWindow },
    { label: 'Sincronizar agora', click: triggerSync },
    { type: 'separator' },
    {
      label: 'Sair',
      click: () => {
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('click', showWindow);

  return tray;
}
