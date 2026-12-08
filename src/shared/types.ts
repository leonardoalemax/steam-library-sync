export type GameSource = 'recomp' | 'hydra-pc' | 'hydra-console' | 'nexus';

export type LaunchSpec =
  | { kind: 'script'; scriptPath: string; args?: string[] }
  | { kind: 'direct'; exePath: string; startDir: string };

export interface DetectedGame {
  id: string;
  source: GameSource;
  title: string;
  coverUrl?: string | null;
  platform?: string;
  launch: LaunchSpec;
  alreadyInSteam: boolean;
  matchedExistingAppName?: string;
}

export interface AppSettings {
  enableRecompSync: boolean;
  enableHydraPcSync: boolean;
  enableHydraConsoleSync: boolean;
  enableNexusSync: boolean;
  startWithSystem: boolean;
  steamUserId: string | null;
  steamGridDbApiKey: string | null;
}

export interface ScanWarning {
  source: GameSource | 'steam';
  message: string;
}

export interface ScanResult {
  games: DetectedGame[];
  warnings: ScanWarning[];
  steamUserId: string | null;
  steamUserOptions: string[];
}

export interface ArtworkResult {
  gameId: string;
  ok: boolean;
  message?: string;
  /** True if `ok` is false specifically because the choice was saved to apply automatically later (appid not assigned yet), not a real failure. */
  pending?: boolean;
  /** Local path of the downloaded icon file, if any — used to also set the shortcut's own "icon" field (the small icon Steam shows in its games list), separate from the grid/hero/logo files. */
  iconPath?: string;
}

export interface AddGamesResult {
  added: number;
  backupPath: string;
  artwork: ArtworkResult[];
  collections: CollectionSyncOutcome[];
}

export interface ResyncGamesResult {
  updated: number;
  backupPath: string;
  artwork: ArtworkResult[];
  collections: CollectionSyncOutcome[];
}

export interface RemoveGamesResult {
  removed: number;
  backupPath: string;
}

export interface CollectionSyncOutcome {
  source: GameSource;
  name: string;
  added: number;
  skipped: number;
}

export interface CollectionSyncResult {
  collections: CollectionSyncOutcome[];
  warnings: string[];
}

export interface SgdbMatch {
  id: number;
  name: string;
}

export interface GridOption {
  id: number;
  url: string;
  thumb: string;
  width: number;
  height: number;
  style: string;
}

export interface ArtworkPreview {
  gameId: string;
  sgdbId: number | null;
  matches: SgdbMatch[];
  grids: GridOption[];
}

export interface SteamLibrarySyncApi {
  getSettings: () => Promise<AppSettings>;
  setSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  scan: () => Promise<ScanResult>;
  addGames: (gameIds: string[]) => Promise<AddGamesResult>;
  resyncGames: (gameIds: string[]) => Promise<ResyncGamesResult>;
  removeGames: (gameIds: string[]) => Promise<RemoveGamesResult>;
  previewArtwork: (gameId: string) => Promise<ArtworkPreview>;
  searchArtwork: (term: string) => Promise<ArtworkPreview>;
  listGridsForMatch: (gameId: string, sgdbId: number) => Promise<GridOption[]>;
  applyArtwork: (
    gameId: string,
    sgdbId: number,
    gridUrl: string,
  ) => Promise<ArtworkResult>;
  openExternal: (url: string) => Promise<void>;
  onTraySyncRequested: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    api: SteamLibrarySyncApi;
  }
}
