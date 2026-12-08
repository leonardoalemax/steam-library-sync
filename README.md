# Steam Library Sync

A desktop app that finds the games you already own in **RecompLauncher**, **Hydra Launcher**, and **Nexus Launcher**, and adds them to your Steam library as non‑Steam shortcuts — complete with real cover art, hero banners, icons, and per‑source Steam Collections, so they sit alongside your native Steam games instead of hiding in a separate launcher.

![Steam Library Sync — library view](docs/screenshot.png)

## Why

If you use recompiled native ports (RecompLauncher), a multi‑source game manager (Hydra Launcher, including its emulated/"Retro" console library), or a Game Pass sideloader (Nexus Launcher), your games normally live outside Steam: no unified library, no Steam Overlay, no controller config, no artwork, no friends-can-see-what-you're-playing. This app closes that gap — it reads what each launcher already knows about your games and wires up a proper Steam shortcut for each one, launched the way that launcher actually expects.

## Features

- **Three sources, each independently toggleable in Settings:**
  - **RecompLauncher** — recompiled native PC ports, matched against RecompLauncher's own catalog for real commercial titles (not internal project codenames).
  - **Hydra Launcher — PC** — Windows games Hydra downloaded, launched through [`umu-launcher`](https://github.com/Open-Wine-Components/umu-launcher) **reusing the exact Wine prefix Hydra already set up** for that game, instead of letting Steam spin up a brand-new Proton prefix and lose every save/mod/config Hydra configured.
  - **Hydra Launcher — Retro** — Hydra's emulated console library (PS1/PS2/PS3/PSP, GameCube/Wii, NES/SNES/N64/Game Boy family via RetroArch cores), launched through whichever emulator Hydra itself already has configured per platform. Filterable by platform right in the library view.
  - **Nexus Launcher** — Xbox Game Pass titles, launched via the same wrapper script Nexus's own Steam integration generates.
- **Real cover art, hero banner, logo, and icon** fetched automatically from [SteamGridDB](https://www.steamgriddb.com/) for every game you add — including the small icon Steam's games list shows next to the title, which most shortcut tools leave blank.
- **Pick your own art**: an in-app picker lets you search SteamGridDB and choose a different image per game. If Steam hasn't assigned the shortcut an ID yet, your choice is saved and applied automatically the next time you add or resync that game — it's never silently dropped.
- **Steam Collections per source**: each launcher (and each Retro platform — "Hydra Launcher - PSP", "Hydra Launcher - PS2", etc.) gets its own Steam Collection, auto-populated with the games you've added, so they're easy to find in Steam's sidebar instead of all dumped into one flat list.
- **Resync and remove**: already-added games can be re-synced (refresh the shortcut and re-pull art) or removed (deletes the shortcut and its downloaded art) straight from the library view, with multi-select and select-all/deselect-all.
- **Closes Steam for you when it needs to.** Steam keeps `shortcuts.vdf` cached in memory and only flushes it to disk on shutdown — writing to it while Steam is running gets silently clobbered on the next flush. Every add/resync/remove closes Steam first, makes its changes, and reopens Steam automatically; you don't have to remember to quit it yourself.
- **System tray app**: runs minimized with a quick-sync menu item, and an actual working "start with system" toggle (writes a real `~/.config/autostart/*.desktop` entry — no fake checkbox).

## How it works (the interesting parts)

- **Game discovery** reads each launcher's own data directly: RecompLauncher's `library.json` + catalog cache, Hydra Launcher's `hydra-db` (a LevelDB store, via `classic-level`), and Nexus Launcher's `launcher-state.json`. Nothing is scraped or guessed — if the source launcher knows about a game, this app can see it too.
- **Non-Steam shortcut identity.** Steam expects every shortcut to have a stable 32-bit `appid` (`crc32(exe + name) | 0x80000000`), but if you leave that field unset, Steam re-randomizes it roughly every 20–30 seconds while running and only persists whatever value it happens to be holding at shutdown — so this app computes and writes the id itself, up front, exactly once. That one change is what makes art, icons, and Collections membership work reliably instead of needing you to "open Steam once and hope."
- **Identity resolution never falls back to title matching for writes.** Two different launchers can legitimately have a game with the exact same commercial title (e.g. a RecompLauncher PC port and a Hydra PS1 ROM of the same game) — matching by name alone for anything that writes to Steam would silently attribute one game's identity to the other's shortcut. Every write path (resync, remove, art, Collections) only ever acts on a shortcut it can prove it owns by exact launch command; a looser name-based check is used only for the "already in your library" badge in the UI, which has no side effects.
- **Collections** live across two separate Steam files: the collection's own id/name is stored as cloud-synced JSON, while which non-Steam games belong to it is stored separately in `localconfig.vdf` (non-Steam appids are local/per-machine, so they aren't cloud-synced). Both are edited surgically — a single targeted key is rewritten, not the whole file — so none of Steam's other settings in that file are touched.

## Requirements

- Linux (this targets Steam's native Linux client paths and `.desktop` autostart conventions)
- Steam, installed and logged in at least once
- Whichever of RecompLauncher / Hydra Launcher / Nexus Launcher you actually use
- [`umu-launcher`](https://github.com/Open-Wine-Components/umu-launcher) installed, if you want Hydra PC games to launch (reusing Hydra's Wine prefix)
- A free [SteamGridDB API key](https://www.steamgriddb.com/profile/preferences/api), if you want artwork (the app links you straight to the signup page from Settings)

## Getting started

Download the latest AppImage from [Releases](https://github.com/leonardoalemax/steam-library-sync/releases), make it executable, and run it:

```bash
chmod +x steam-library-sync-*.AppImage
./steam-library-sync-*.AppImage
```

On first launch:

1. Open **Settings** and turn on whichever sources you use.
2. Paste your SteamGridDB API key if you want artwork.
3. Pick your Steam account if more than one is detected.
4. Go to any library tab, click **Procurar jogos** (Scan), select the games you want, and click **Adicionar selecionados** (Add selected). The app closes Steam, writes the shortcuts, downloads art, syncs Collections, and reopens Steam — all in one click.

## Building from source

```bash
npm install
npm run start          # run in dev mode
npm run typecheck
npm run lint
npm run make:appimage  # build a distributable AppImage (requires squashfs-tools)
```

## Project layout

```
src/
  main/            Electron main process: launcher scanners, Steam shortcuts.vdf
                    read/write, Collections, artwork, autostart, tray
    sources/       One module per launcher (recomp, hydra, nexus)
  renderer/        React UI (library grid, settings, art picker modal)
  shared/          Types and small utilities shared between main and renderer
```

## Known limitations

- Steam's own appid assignment for any shortcut that predates this app's identity fix (or was created by another tool) can still be unstable until it stabilizes on its own.
- Hydra Launcher's own database must be closed (not actively running) for a scan to see its latest, authoritative data — if Hydra is open, the app falls back to whatever it can read and will say so in the warnings list.
- Retro games stored on a network share obviously need that share to actually be mounted and reachable to launch — this app doesn't manage your network mounts.

## License

MIT
