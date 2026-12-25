import { build } from 'esbuild';
import { cpSync, mkdirSync, existsSync } from 'node:fs';
mkdirSync('build', { recursive: true });
await build({ entryPoints: ['src/renderer/app.js'], bundle: true, format: 'iife', target: 'chrome140', minify: false, outfile: 'build/app.js', logLevel: 'warning' });
for (const f of ['index.html', 'style.css']) cpSync('src/renderer/' + f, 'build/' + f);
cpSync('assets/sounds', 'build/sounds', { recursive: true });
for (const f of ['icon.png', 'icon.ico']) if (existsSync('assets/' + f)) cpSync('assets/' + f, 'build/' + f);
console.log('built');
