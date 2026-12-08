import zlib from 'node:zlib';

export interface ShortcutIds {
  /**
   * 32-bit legacy id. This is the id Steam's "New UI" (the modern library) uses for custom
   * artwork: `<legacyId>p.ext` (library cover), `<legacyId>_hero.ext`, `<legacyId>_logo.ext`,
   * `<legacyId>_icon.ext`. It's also what Steam itself stores as the shortcut's "appid" field,
   * and what Collections membership (localconfig.vdf's user-collections) references games by.
   */
  legacyId: bigint;
  /**
   * 64-bit id: (legacyId << 32) | 0x02000000. Used ONLY for the plain, no-suffix filename —
   * Big Picture mode's grid art. Using this id for the suffixed New-UI files does not work, and
   * using the 32-bit legacyId for the plain Big Picture file doesn't work either.
   */
  bigPictureId: bigint;
}

/**
 * Derives both art ids from a known, already-assigned appid (read from shortcuts.vdf via
 * getShortcutAppId). This is the ONLY reliable source — see the long comment below for why.
 */
export function shortcutIdsFromAppId(appId: number): ShortcutIds {
  const legacyId = BigInt(appId >>> 0);
  const bigPictureId = (legacyId << 32n) | 0x02000000n;
  return { legacyId, bigPictureId };
}

/**
 * The widely-documented formula Steam itself uses: `crc32(exe + appName) | 0x80000000`, where
 * `exe` is the literal (quoted) string stored in the shortcut's "exe" field. The top bit marks it
 * as a shortcut id so it can never collide with a real Steam catalog appid.
 *
 * History: we used to leave the appid field unset on new shortcuts and try to read back
 * whatever Steam assigned on its own. That doesn't work — Steam's own log
 * (~/.local/share/Steam/logs/console_log.txt) shows it re-sanitizing any shortcut with appid 0
 * to a *different random value* roughly every 20-30s while running (reason: k_unAppIdInvalid),
 * and only persists whichever value it happens to be holding at shutdown. The fix (same approach
 * Steam ROM Manager and other third-party tools use) is to never leave it at 0 in the first
 * place: compute and write this id ourselves at creation time. Steam's sanitize pass only
 * triggers on appid == 0, so a shortcut that already has a nonzero id here is left alone.
 */
export function computeShortcutIds(exe: string, appName: string): ShortcutIds {
  const crc = zlib.crc32(Buffer.from(exe + appName, 'utf8'));
  const legacyId = BigInt(crc) | 0x80000000n;
  const bigPictureId = (legacyId << 32n) | 0x02000000n;
  return { legacyId, bigPictureId };
}

/** Signed 32-bit form for the shortcut's "appid" field (steam-shortcut-editor stores it signed). */
export function computeAppId(exe: string, appName: string): number {
  const { legacyId } = computeShortcutIds(exe, appName);
  return Number(BigInt.asIntN(32, legacyId));
}
