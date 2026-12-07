import zlib from 'node:zlib';

/**
 * Steam's non-Steam-shortcut "grid asset id" (used for filenames under userdata/<id>/config/grid/
 * and for steam://rungameid/ links). Widely reverse-engineered algorithm, consistent with
 * community tools (SARA, Steam ROM Manager, boilr, etc):
 *
 *   top32   = (crc32(exe + appName) | 0x80000000) — same value Steam itself stores as the
 *             shortcut's "appid" field when present
 *   gridId  = (top32 << 32) | 0x02000000
 *
 * `exe` must be exactly the string stored in the shortcut's Exe field, quotes included.
 */
export function computeShortcutGridId(exe: string, appName: string): bigint {
  const crc = zlib.crc32(Buffer.from(exe + appName, 'utf8'));
  const top32 = BigInt(crc) | 0x80000000n;
  return (top32 << 32n) | 0x02000000n;
}
