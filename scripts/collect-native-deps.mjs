#!/usr/bin/env node
// Copies classic-level + its production dependency closure into
// build-resources/node_modules, so forge.config.mts can ship it as an
// extraResource (plugin-vite's packagerConfig.ignore skips node_modules
// entirely, and classic-level's native .node binary can't be bundled by Rollup).
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const projectRoot = path.join(__dirname, '..');
const nodeModules = path.join(projectRoot, 'node_modules');
const outDir = path.join(projectRoot, 'build-resources', 'node_modules');

function readPkgJson(pkgDir) {
  return JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
}

function resolvePkgDir(name) {
  return path.join(nodeModules, name);
}

const visited = new Set();
const queue = ['classic-level'];

while (queue.length > 0) {
  const name = queue.shift();
  if (visited.has(name)) continue;
  visited.add(name);

  const pkgDir = resolvePkgDir(name);
  if (!fs.existsSync(pkgDir)) {
    console.warn(`[collect-native-deps] skipping missing dependency: ${name}`);
    continue;
  }
  const pkg = readPkgJson(pkgDir);
  for (const dep of Object.keys(pkg.dependencies ?? {})) {
    queue.push(dep);
  }
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const name of visited) {
  const src = resolvePkgDir(name);
  if (!fs.existsSync(src)) continue;
  const dest = path.join(outDir, name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

console.log(
  `[collect-native-deps] copied ${visited.size} package(s) into ${outDir}`,
);
