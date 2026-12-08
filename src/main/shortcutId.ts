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
 * Historical note — DO NOT use this to pick a filename for artwork or Collections membership.
 *
 * The widely-documented formula is `crc32(exe + appName) | 0x80000000`, and it matches Steam's
 * own appid *for shortcuts whose appid has already stabilized*. But Steam's own log
 * (~/.local/share/Steam/logs/console_log.txt) shows entries like:
 *
 *   sanitize shortcut app id "<path>.sh": replacing 0 with 2762303375, reason: k_unAppIdInvalid
 *
 * repeating with a *different* replacement value on every single launch for some shortcuts (observed
 * on three Hydra-sourced games whose titles contain an en dash "–"), while other shortcuts stabilize
 * after one or two launches and keep the same appid forever after. The stored `appid` field is 0
 * (invalid) until Steam decides to persist a sanitized value back to shortcuts.vdf — which doesn't
 * happen on a predictable schedule — so recomputing our own crc32 and assuming it matches Steam's
 * current in-memory value is unreliable: art gets saved under an id that may already be stale by
 * the next time Steam starts. getShortcutAppId() reading the real, currently-persisted field is the
 * only way to avoid orphaning the art we just downloaded.
 */
export function computeShortcutIds(exe: string, appName: string): ShortcutIds {
  const crc = zlib.crc32(Buffer.from(exe + appName, 'utf8'));
  const legacyId = BigInt(crc) | 0x80000000n;
  const bigPictureId = (legacyId << 32n) | 0x02000000n;
  return { legacyId, bigPictureId };
}
