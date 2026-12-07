import path from 'node:path';
import { app } from 'electron';
import type { ClassicLevel as ClassicLevelType } from 'classic-level';

/**
 * classic-level loads a native .node binary relative to its own package directory at runtime
 * (via node-gyp-build). Rollup/Vite can't bundle that safely (see vite.main.config.mts and
 * forge.config.mts), so this package is shipped unbundled as an extraResource instead. We resolve
 * it with a runtime-computed path specifically so bundlers never see a static "classic-level"
 * specifier to try to inline.
 */
export function loadClassicLevel(): typeof ClassicLevelType {
  const specifier = app.isPackaged
    ? path.join(process.resourcesPath, 'node_modules', 'classic-level')
    : 'classic-level';
  const mod: typeof import('classic-level') = require(specifier);
  return mod.ClassicLevel;
}
