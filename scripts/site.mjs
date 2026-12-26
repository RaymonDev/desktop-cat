// The website: site/ in, docs/ out. `node scripts/site.mjs` is all there is to it.
// GitHub Pages serves docs/ as it is, next to the pictures of the README, which this never touches.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';

const at = (p) => new URL('../' + p, import.meta.url), out = {};
const res = await build({
  absWorkingDir: decodeURIComponent(at('').pathname).replace(/^\/(\w:)/, '$1'), entryPoints: { site: 'site/main.js', 'site.css': 'site/style.css' }, outdir: 'docs', entryNames: '[name]',
  bundle: true, minify: true, format: 'iife', target: 'es2022', loader: { '.woff2': 'dataurl' }, legalComments: 'none', logLevel: 'warning', write: false,
});
for (const f of res.outputFiles) { const name = f.path.endsWith('.js') ? 'site.js' : 'site.css'; writeFileSync(at('docs/' + name), f.contents); out[name] = createHash('sha256').update(f.contents).digest('hex').slice(0, 8); }

let html = readFileSync(at('site/index.html'), 'utf8');
for (const name in out) html = html.replace(`"${name}"`, `"${name}?v=${out[name]}"`); // a new version is a new address, so nobody is left with the old one
// The screenshots say how big they are, so nothing jumps when they arrive.
html = html.replace(/src="(\w+\.png)" width="\{w\}" height="\{h\}"/g, (_m, f) => { const png = readFileSync(at('docs/' + f)); return `src="${f}" width="${png.readUInt32BE(16)}" height="${png.readUInt32BE(20)}"`; });
writeFileSync(at('docs/index.html'), html);
writeFileSync(at('docs/.nojekyll'), '');
copyFileSync(at('assets/icon.png'), at('docs/icon.png'));
copyFileSync(at('site/fonts/LICENSE.txt'), at('docs/fonts-license.txt'));
console.log('site built', Object.fromEntries(['index.html', 'site.css', 'site.js'].map((f) => [f, (readFileSync(at('docs/' + f)).length / 1024).toFixed(1) + ' KB'])));
