// node scripts/smoke.mjs <program> [args]: opens an installed cat, unseen and in a throwaway
// profile, and checks that it gets up, draws, and stays up.
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [exe, ...args] = process.argv.slice(2), dir = mkdtempSync(path.join(tmpdir(), 'cat-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let code = null; const cat = spawn(exe, args, { env: { ...process.env, DCAT_STEALTH: dir }, stdio: 'inherit' }); cat.on('exit', (c, s) => { code = c ?? s; }); cat.on('error', (e) => { code = String(e); });
const until = async (f, s) => { for (let i = 0; i < s * 4 && !existsSync(path.join(dir, f)) && code === null; i++) await wait(250); return existsSync(path.join(dir, f)) ? readFileSync(path.join(dir, f), 'utf8') : null; };
const ready = await until('ready', 60), frames = ready && await until('frames', 20); await wait(500);
const ok = ready && code === null && +frames > 0; console.log(ok ? `ok: up after ${(+ready).toFixed(1)} s, ${frames} frames drawn` : `FAILED: ready ${ready}, frames ${frames}, exit ${code}`);
cat.kill(); await wait(800); try { rmSync(dir, { recursive: true, force: true }); } catch {} process.exit(ok ? 0 : 1);
