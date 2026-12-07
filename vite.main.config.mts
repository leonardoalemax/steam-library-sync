import { defineConfig } from 'vite';

// https://vitejs.dev/config
//
// classic-level is intentionally NOT bundled: it loads a native .node binary relative to its own
// package directory at runtime, which breaks if Rollup inlines it. src/main/classicLevelLoader.ts
// resolves it with a runtime-computed path instead, so there's no static "classic-level" specifier
// here for Rollup to try to bundle in the first place (see forge.config.mts for how it ships).
export default defineConfig({});
