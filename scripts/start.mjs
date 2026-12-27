// npm start: the app for this system, from source.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { nativeExe } from './native.mjs';

const exe = process.platform === 'win32' ? await nativeExe(JSON.parse(readFileSync('package.json', 'utf8')).version) : createRequire(import.meta.url)('electron');
spawn(exe, process.platform === 'win32' ? [] : ['.'], { stdio: 'inherit' }).on('exit', (c) => process.exit(c ?? 0));
