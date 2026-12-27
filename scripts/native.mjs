// The Windows app: one small native program (native/), with the same cats inside. Their brain is the
// same files as everywhere else, except for the few that touch the screen or the speakers, which have a
// namesake in native/js/.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const own = path.resolve('native/js'), swap = { name: 'swap', setup(b) { b.onResolve({ filter: /^\.\// }, (a) => { const f = path.join(own, path.basename(a.path)); if (a.resolveDir.endsWith('renderer') && existsSync(f)) return { path: f }; }); } };
export const nativeJs = () => build({ entryPoints: ['native/js/main.js'], bundle: true, format: 'iife', target: 'es2023', minify: true, legalComments: 'none', outfile: 'build/brain.js', logLevel: 'warning', plugins: [swap] });

const cargo = (args, o = {}) => { try { return execFileSync('cargo', args, { cwd: 'native', stdio: 'inherit', ...o }); } catch (e) { if (e.code === 'ENOENT') throw new Error('The Windows app needs Rust: https://rustup.rs'); throw e; } };
export async function nativeExe(version) { await nativeJs(); cargo(['build', '--release', '--locked'], { env: { ...process.env, DCAT_VERSION: version } });
  const exe = 'native/target/release/desktop-cat.exe'; if (/vcruntime|msvcp|api-ms-win-crt/i.test(readFileSync(exe, 'latin1'))) throw new Error('This program would not start on a computer without the Visual C++ runtime: see native/.cargo/config.toml'); return exe;
}

// What the program is made of, and the licences it all comes with.
export function licenses() {
  const m = JSON.parse(cargo(['metadata', '--format-version', '1', '--locked', '--filter-platform', 'x86_64-pc-windows-msvc'], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', maxBuffer: 1 << 28 })), node = new Map(m.resolve.nodes.map((n) => [n.id, n])), used = new Set();
  (function walk(id) { if (used.has(id)) return; used.add(id); for (const d of node.get(id).deps) if (d.dep_kinds.some((k) => k.kind === null)) walk(d.pkg); })(m.resolve.root);
  const texts = new Map(); for (const p of m.packages.filter((q) => used.has(q.id) && q.id !== m.resolve.root)) { const dir = path.dirname(p.manifest_path), l = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f)), f = l.find((q) => /mit/i.test(q)) || l.find((q) => !/apache/i.test(q)) || l[0], t = f ? readFileSync(path.join(dir, f), 'utf8').trim() : `Licence: ${p.license}`; texts.set(t, [...(texts.get(t) || []), `${p.name} ${p.version}`]); }
  return ['Desktop Cat is made with the following, each under its own licence.', ...[...texts].map(([t, l]) => `${l.join(', ')}\n\n${t}`), readFileSync('native/res/LICENSE.txt', 'utf8').trim()].join('\n\n' + '-'.repeat(80) + '\n\n').replace(/\r?\n/g, '\r\n') + '\r\n';
}
if (process.argv[1]?.endsWith('native.mjs')) await nativeJs();
