// npm run package    → dist/Desktop Cat/            a plain folder, nothing to install (Windows)
// npm run installer  → dist/Desktop-Cat-Setup.exe   the same folder as a normal Windows installer
//                      on macOS, two .dmg; on Linux, an .AppImage and a .deb
// None of them makes the cat start with the computer: that is a switch in the app, off until you turn it on.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, rmSync, renameSync, existsSync, openSync, closeSync } from 'node:fs';
import { makeInstaller, makeForThisSystem } from './installer.mjs';
import { nativeExe, licenses } from './native.mjs';

if (process.platform !== 'win32') { await makeForThisSystem({ name: 'Desktop Cat', id: 'desktop.cat', to: 'dist', installer: process.argv.includes('--installer') }); process.exit(0); }

const { version } = JSON.parse(readFileSync('package.json', 'utf8')), HOME = 'dist/Desktop Cat', EXE = 'Desktop Cat.exe', STAGE = 'dist/.stage';
const exe = await nativeExe(version), out = `${STAGE}/Desktop Cat`; rmSync(STAGE, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
copyFileSync(exe, `${out}/${EXE}`); copyFileSync('CREDITS.md', `${out}/CREDITS.md`); writeFileSync(`${out}/LICENSES.txt`, licenses());

if (process.argv.includes('--installer')) console.log('installer:', await makeInstaller({ from: out, name: 'Desktop Cat', id: 'desktop.cat', version, to: 'dist' }));

// Windows won't open a running .exe for writing, so this never pulls the floor from under an open cat.
const open = () => { if (!existsSync(`${HOME}/${EXE}`)) return false; try { closeSync(openSync(`${HOME}/${EXE}`, 'r+')); return false; } catch { return true; } };
if (open()) console.log(`The cat is open, so "${HOME}" was left as it was. The new build is in "${out}": say goodbye to the cat and run this again.`);
else { rmSync(HOME, { recursive: true, force: true }); renameSync(out, HOME); rmSync(STAGE, { recursive: true, force: true }); console.log(`packaged: ${HOME}/${EXE}`); }
