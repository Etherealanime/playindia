#!/usr/bin/env node
/**
 * Khelo India — combined build script.
 *
 * Builds the Rust/WASM simulation core, then the Vite frontend, in one step.
 * Use this before deploying so `public/wasm/sim_core_bg.wasm` is present.
 *
 * Usage:
 *   node scripts/build-all.mjs          # production build
 *   node scripts/build-all.mjs --dev    # dev WASM + frontend build
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DEV = process.argv.includes('--dev');

console.log('[build-all] Starting Khelo India build…\n');

// 1. Build WASM core
console.log('[build-all] Building Rust/WASM simulation core…');
try {
  execSync(`node scripts/build-wasm.mjs${DEV ? ' --dev' : ''}`, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, PATH: `${process.env.USERPROFILE}\\.cargo\\bin;${process.env.PATH}` },
  });
  console.log('[build-all] WASM build complete.\n');
} catch (err) {
  console.error('[build-all] WASM build failed:', err.message);
  process.exit(1);
}

// 2. Build frontend
console.log('[build-all] Building Vite frontend (production)…');
try {
  execSync('npx tsc --noEmit && vite build', {
    cwd: ROOT,
    stdio: 'inherit',
  });
  console.log('[build-all] Frontend build complete.\n');
} catch (err) {
  console.error('[build-all] Frontend build failed:', err.message);
  process.exit(1);
}

// 3. Verify output
const dist = path.join(ROOT, 'dist');
const wasm = fs.existsSync(path.join(ROOT, 'public', 'wasm', 'sim_core_bg.wasm'));
const index = fs.existsSync(path.join(dist, 'index.html'));
console.log('[build-all] Output verification:');
console.log(`  - public/wasm/sim_core_bg.wasm: ${wasm ? '✓ present' : '✗ missing'}`);
console.log(`  - dist/index.html:              ${index ? '✓ present' : '✗ missing'}`);

if (!wasm || !index) {
  console.error('\n[build-all] Build incomplete — some outputs missing.');
  process.exit(1);
}

console.log('\n[build-all] Build complete. `dist/` is ready for deployment.');
console.log('[build-all] To deploy: push to GitHub → Vercel auto-deploys (vercel.json configured).');
