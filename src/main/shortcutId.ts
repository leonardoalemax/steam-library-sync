import zlib from 'node:zlib';

export interface ShortcutIds {
  /**
   * 32-bit legacy id: crc32(exe + appName) | 0x80000000. This is the id Steam's "New UI" (the
   * modern library) uses for custom artwork: `<legacyId>p.ext` (library cover), `<legacyId>_hero.ext`,
   * `<legacyId>_logo.ext`, `<legacyId>_icon.ext`. It's also what Steam stores as the shortcut's
   * own "appid" field.
   */
  legacyId: bigint;
  /**
   * 64-bit id: (legacyId << 32) | 0x02000000. Used ONLY for the plain, no-suffix filename —
   * Big Picture mode's grid art. Using this id for the suffixed New-UI files does not work, and
   * using the 32-bit legacyId for the plain Big Picture file doesn't work either — they're not
   * interchangeable despite being derived from the same crc32.
   */
  bigPictureId: bigint;
}

/**
 * `exe` must be exactly the string stored in the shortcut's Exe field, quotes included — this is
 * the same input Steam itself would hash.
 *
 * Source: credited in community tooling (e.g. gitlab.com/avalonparton/grid-beautification) and
 * cross-checked against this user's own pre-existing (working) custom Steam artwork, which used
 * the 32-bit id for library covers — the 64-bit-for-everything version silently produced ids Steam
 * never looked at.
 */
export function computeShortcutIds(exe: string, appName: string): ShortcutIds {
  const crc = zlib.crc32(Buffer.from(exe + appName, 'utf8'));
  const legacyId = BigInt(crc) | 0x80000000n;
  const bigPictureId = (legacyId << 32n) | 0x02000000n;
  return { legacyId, bigPictureId };
}
