import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import { HOME } from './paths';

const AUTOSTART_DIR = path.join(HOME, '.config/autostart');
const DESKTOP_FILE = path.join(AUTOSTART_DIR, 'steam-library-sync.desktop');

function buildExecLine(): string {
  if (app.isPackaged) {
    return `"${process.execPath}" --hidden`;
  }
  return `"${process.execPath}" "${app.getAppPath()}" --hidden`;
}

function desktopEntryContents(): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Steam Library Sync',
    'Comment=Sincroniza jogos do Recomp Launcher e Hydra Launcher com a biblioteca da Steam',
    `Exec=${buildExecLine()}`,
    'Terminal=false',
    'X-GNOME-Autostart-enabled=true',
    'Hidden=false',
    '',
  ].join('\n');
}

export function isAutostartEnabled(): boolean {
  return fs.existsSync(DESKTOP_FILE);
}

export function setAutostartEnabled(enabled: boolean): void {
  if (enabled) {
    fs.mkdirSync(AUTOSTART_DIR, { recursive: true });
    fs.writeFileSync(DESKTOP_FILE, desktopEntryContents(), { mode: 0o644 });
  } else if (fs.existsSync(DESKTOP_FILE)) {
    fs.unlinkSync(DESKTOP_FILE);
  }
}
