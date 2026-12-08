import { execSync, spawn } from 'node:child_process';

/**
 * shortcuts.vdf, localconfig.vdf and the cloud-storage namespace file are all live client state:
 * Steam keeps its own in-memory copy and flushes it back to disk on its own schedule while running.
 * Writing to them while Steam is up is a race we always lose eventually — Steam's next flush
 * overwrites our change with its stale in-memory copy, which is what was silently deleting
 * shortcuts and resetting appids back to unassigned. Every write path must close Steam first.
 */
export function isSteamRunning(): boolean {
  try {
    execSync('pgrep -f steamwebhelper', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Asks Steam to shut down gracefully and waits for it to fully exit before returning. */
export async function closeSteam(timeoutMs = 20000): Promise<void> {
  if (!isSteamRunning()) return;
  try {
    execSync('steam -shutdown', { stdio: 'ignore' });
  } catch {
    // best-effort; still poll below in case it shuts down anyway
  }

  const start = Date.now();
  while (isSteamRunning()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(
        'Não foi possível fechar a Steam automaticamente a tempo. Feche-a manualmente (bandeja → Sair) e tente de novo.',
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  // steamwebhelper can disappear slightly before the client releases its file locks.
  await new Promise((resolve) => setTimeout(resolve, 1500));
}

/** Fire-and-forget relaunch — we don't want the UI blocked waiting for Steam to fully boot. */
export function relaunchSteam(): void {
  try {
    spawn('steam', [], { detached: true, stdio: 'ignore' }).unref();
  } catch {
    // best-effort; user can also just open Steam themselves
  }
}

/**
 * Steam only assigns a permanent appid to a shortcut after booting with it present at least once,
 * and only persists that assignment back to shortcuts.vdf when it next shuts down — not while
 * running. So getting a usable appid for a brand new shortcut (needed for artwork + Collections)
 * means briefly reopening Steam and closing it again, instead of making the user do that dance
 * manually before hitting "Ressincronizar".
 */
export async function bounceSteam(waitMs = 15000): Promise<void> {
  relaunchSteam();
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  await closeSteam();
}
