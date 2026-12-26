import { build } from 'esbuild';
import { cpSync, mkdirSync, existsSync } from 'node:fs';
mkdirSync('build', { recursive: true });
await build({ entryPoints: { app: 'src/renderer/app.js', panel: 'src/renderer/panel/index.js' }, bundle: true, format: 'iife', target: 'chrome140', minify: true, outdir: 'build', logLevel: 'warning' });
for (const f of ['index.html', 'style.css', 'panel/panel.html', 'panel/panel.css']) cpSync('src/renderer/' + f, 'build/' + f.split('/').at(-1));
cpSync('assets/sounds', 'build/sounds', { recursive: true });
for (const f of ['icon.png', 'icon.ico']) if (existsSync('assets/' + f)) cpSync('assets/' + f, 'build/' + f);
console.log('built');
