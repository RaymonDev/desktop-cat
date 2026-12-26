// npm run package    → dist/Desktop Cat/            a plain folder, nothing to install (Windows)
// npm run installer  → dist/Desktop-Cat-Setup.exe   the same folder as a normal Windows installer
//                      on macOS, two .dmg; on Linux, an .AppImage and a .deb
// None of them makes the cat start with the computer: that is a switch in the app, off until you turn it on.
import { packager } from '@electron/packager';
import { readdirSync, readFileSync, rmSync, renameSync, existsSync, openSync, closeSync } from 'node:fs';
import { makeInstaller, makeForThisSystem } from './installer.mjs';

if (process.platform !== 'win32') { await makeForThisSystem({ name: 'Desktop Cat', id: 'desktop.cat', to: 'dist', installer: process.argv.includes('--installer') }); process.exit(0); }

const { version } = JSON.parse(readFileSync('package.json', 'utf8')), HOME = 'dist/Desktop Cat', EXE = 'Desktop Cat.exe', STAGE = 'dist/.stage';
const keep = [/^\/package\.json$/, /^\/build(\/|$)/, /^\/src$/, /^\/src\/main(\/|$)/, /^\/node_modules$/, /^\/node_modules\/koffi(?!\/(doc|vendor)(\/|$))(\/|$)/, /^\/node_modules\/@koromix(\/|$)/, /^\/CREDITS\.md$/];
const [out] = await packager({ dir: '.', out: STAGE, overwrite: true, platform: 'win32', arch: 'x64', icon: 'assets/icon.ico', prune: false, asar: { unpack: '**/*.node' }, ignore: (p) => p !== '' && !keep.some((r) => r.test(p)), win32metadata: { FileDescription: 'Desktop Cat', ProductName: 'Desktop Cat' } });
for (const f of readdirSync(out + '/locales')) if (!/^(en-US|ca)\.pak$/.test(f)) rmSync(`${out}/locales/${f}`);
for (const f of ['vk_swiftshader.dll', 'vk_swiftshader_icd.json', 'vulkan-1.dll', 'dxcompiler.dll', 'dxil.dll']) rmSync(`${out}/${f}`, { force: true });

if (process.argv.includes('--installer')) console.log('installer:', await makeInstaller({ from: out, name: 'Desktop Cat', id: 'desktop.cat', version, to: 'dist' }));

// Windows won't open a running .exe for writing, so this never pulls the floor from under an open cat.
const open = () => { if (!existsSync(`${HOME}/${EXE}`)) return false; try { closeSync(openSync(`${HOME}/${EXE}`, 'r+')); return false; } catch { return true; } };
if (open()) console.log(`The cat is open, so "${HOME}" was left as it was. The new build is in "${out}": say goodbye to the cat and run this again.`);
else { rmSync(HOME, { recursive: true, force: true }); renameSync(out, HOME); rmSync(STAGE, { recursive: true, force: true }); console.log(`packaged: ${HOME}/${EXE}`); }
