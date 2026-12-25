#!/usr/bin/env node
/**
 * Builds crates/sim-core → WebAssembly with wasm-pack and mirrors the
 * generated .wasm into public/wasm for runtime loading.
 *
 * Usage: npm run wasm        (release, opt-level=z, lto, strip)
 *        npm run wasm:dev    (faster profile, still optimized "s")
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CRATE = path.join(ROOT, 'crates', 'sim-core');
const PKG = path.join(ROOT, 'src', 'wasm', 'pkg');
const PUBLIC_WASM = path.join(ROOT, 'public', 'wasm');

const dev = process.argv.includes('--dev');

function findBinary(name) {
  const home = process.env.USERPROFILE || process.env.HOME || '';
  const candidates = [
    path.join(home, '.cargo', 'bin', `${name}.exe`),
    path.join(home, '.cargo', 'bin', name),
    path.join(home, '.rustup', 'toolchains'),
  ];
  for (const c of candidates.slice(0, 2)) if (fs.existsSync(c)) return c;
  const probe = spawnSync(name, ['--version'], { shell: true, encoding: 'utf8' });
  return probe.status === 0 ? name : null;
}

const wasmPack = findBinary('wasm-pack');
if (!wasmPack) {
  console.error('✗ wasm-pack was not found. Install it with `cargo install wasm-pack` (or download a release binary), then run `npm run wasm`.');
  console.error('  The frontend includes a TypeScript fallback shim, so `npm run dev` still works without rebuilding WASM.');
  process.exit(1);
}

// Make cargo/rustc visible to wasm-pack even when ~/.cargo/bin is not on PATH.
const env = { ...process.env };
const cargoBin = path.join(process.env.USERPROFILE || process.env.HOME || '', '.cargo', 'bin');
env.PATH = `${cargoBin}${path.delimiter}${env.PATH || ''}`;

const packArgs = [
  'build', CRATE,
  '--target', 'web',
  '--out-dir', PKG,
  '--out-name', 'sim_core',
  '--release',
  '--no-opt',
];
if (dev) packArgs.push('--dev');

console.log(`Building sim-core with ${wasmPack}${dev ? ' (dev)' : ' (release)'}…`);
const directExe = fs.existsSync(wasmPack);
const result = spawnSync(wasmPack, packArgs, { stdio: 'inherit', cwd: ROOT, env, shell: !directExe });
if (result.status !== 0) process.exit(result.status ?? 1);

const wasmSrc = path.join(PKG, 'sim_core_bg.wasm');
if (fs.existsSync(wasmSrc)) {
  fs.mkdirSync(PUBLIC_WASM, { recursive: true });
  fs.copyFileSync(wasmSrc, path.join(PUBLIC_WASM, 'sim_core_bg.wasm'));
  const kb = (fs.statSync(wasmSrc).size / 1024).toFixed(1);
  console.log(`✓ WASM ready: src/wasm/pkg/sim_core_bg.wasm + public/wasm/sim_core_bg.wasm (${kb} KB)`);
}
