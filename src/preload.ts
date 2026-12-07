import { contextBridge, ipcRenderer } from 'electron';
import type { AppSettings, SteamLibrarySyncApi } from './shared/types';

const api: SteamLibrarySyncApi = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (partial: Partial<AppSettings>) =>
    ipcRenderer.invoke('settings:set', partial),
  scan: () => ipcRenderer.invoke('scan'),
  addGames: (gameIds: string[]) => ipcRenderer.invoke('addGames', gameIds),
  resyncGames: (gameIds: string[]) =>
    ipcRenderer.invoke('resyncGames', gameIds),
  removeGames: (gameIds: string[]) =>
    ipcRenderer.invoke('removeGames', gameIds),
  syncCollections: () => ipcRenderer.invoke('syncCollections'),
  isSteamRunning: () => ipcRenderer.invoke('isSteamRunning'),
  previewArtwork: (gameId: string) =>
    ipcRenderer.invoke('previewArtwork', gameId),
  searchArtwork: (term: string) => ipcRenderer.invoke('searchArtwork', term),
  listGridsForMatch: (gameId: string, sgdbId: number) =>
    ipcRenderer.invoke('listGridsForMatch', gameId, sgdbId),
  applyArtwork: (gameId: string, sgdbId: number, gridUrl: string) =>
    ipcRenderer.invoke('applyArtwork', gameId, sgdbId, gridUrl),
  openExternal: (url: string) => ipcRenderer.invoke('openExternal', url),
  onTraySyncRequested: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('tray:sync-requested', listener);
    return () => ipcRenderer.removeListener('tray:sync-requested', listener);
  },
};

contextBridge.exposeInMainWorld('api', api);
