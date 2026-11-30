import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const mobileDistDir = path.join(root, 'mobile-dist');
const indexPath = path.join(mobileDistDir, 'index.html');

// Папки и файлы, которые нужны только вебу/расширениям, но не Android-приложению
const EXCLUDE_NAMES = new Set([
  'downloads',
  'extension',
  'word-addin',
  'office-addins',
  '_headers',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
]);

console.log('1. Running standard web build...');
execSync('npm run build', { stdio: 'inherit' });

console.log('2. Copying filtered assets dist/ -> mobile-dist/...');
fs.rmSync(mobileDistDir, { recursive: true, force: true });
fs.cpSync(distDir, mobileDistDir, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(distDir, src);
    if (!rel) return true;
    const top = rel.split(path.sep)[0];
    if (EXCLUDE_NAMES.has(top)) return false;
    if (src.endsWith('.zip') || src.endsWith('.map')) return false;
    return true;
  },
});

console.log('3. Bundling mobile/bridge.mjs -> mobile-dist/mobile-bridge.js...');
await esbuild.build({
  entryPoints: [path.join(root, 'mobile', 'bridge.mjs')],
  bundle: true,
  format: 'iife',
  target: ['chrome100'],
  minify: true,
  outfile: path.join(mobileDistDir, 'mobile-bridge.js'),
});

console.log('4. Injecting mobile-bridge.js into mobile-dist/index.html...');
let html = fs.readFileSync(indexPath, 'utf8');
const tag = '<script defer src="./mobile-bridge.js"></script>';
if (!html.includes('mobile-bridge.js')) {
  html = html.replace('</body>', `${tag}\n</body>`);
  fs.writeFileSync(indexPath, html, 'utf8');
}

console.log('5. Syncing Capacitor Android project...');
execSync('npx cap sync android', { stdio: 'inherit' });
console.log('Done! Android web assets synced.');
