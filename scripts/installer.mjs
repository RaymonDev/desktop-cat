// File names carry no version, so github.com/…/releases/latest/download/<file> always works.
import { build, Platform, Arch } from 'electron-builder';
import { mkdtempSync, readdirSync, copyFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Wraps an already packaged folder in a Windows installer (NSIS): for the current user
// only, no admin rights, a Start menu entry, and an uninstaller in Windows Settings.
export async function makeInstaller({ from, name, id, version, to }) {
  const tmp = mkdtempSync(path.join(tmpdir(), 'desktop-cat-')), file = `${name.replace(/ /g, '-')}-Setup.exe`;
  try {
    await build({ prepackaged: path.resolve(from), targets: Platform.WINDOWS.createTarget('nsis'), publish: 'never', config: {
      appId: id, productName: name, directories: { output: tmp, buildResources: 'assets' }, extraMetadata: { version }, npmRebuild: false, compression: 'maximum',
      win: { icon: 'assets/icon.ico', signAndEditExecutable: false },
      nsis: { oneClick: false, perMachine: false, allowElevation: false, packElevateHelper: false, allowToChangeInstallationDirectory: true, createStartMenuShortcut: true, createDesktopShortcut: false, shortcutName: name, runAfterFinish: true, deleteAppDataOnUninstall: false, differentialPackage: false, include: 'assets/installer.nsh', installerLanguages: ['en_US', 'es_ES'], artifactName: file },
    } });
    if (!readdirSync(tmp).includes(file)) throw new Error('no installer was produced'); copyFileSync(path.join(tmp, file), path.join(to, file)); return path.join(to, file);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// macOS and Linux: electron-builder does the whole thing. The Mac app is signed ad hoc (enough
// to run, not enough for Gatekeeper to stay quiet). koffi is only needed on Windows.
export const portable = ({ name, id, out }) => ({
  appId: id, productName: name, directories: { output: out, buildResources: 'assets' }, npmRebuild: false, publish: null, electronLanguages: ['en', 'en-US', 'es', 'es-419', 'es_419'],
  files: ['build/**/*', 'src/main/**/*', '!src/main/win32.js', 'package.json', 'CREDITS.md', '!**/node_modules/**'],
  mac: { icon: 'assets/icon-1024.png', category: 'public.app-category.entertainment', identity: '-', hardenedRuntime: false, gatekeeperAssess: false, extendInfo: { LSUIElement: true }, artifactName: 'Desktop-Cat-mac-${arch}.${ext}' },
  linux: { icon: 'assets/icon-1024.png', category: 'Amusement;Game', synopsis: 'A cozy cat for your desktop', executableName: 'desktop-cat', executableArgs: ['--ozone-platform=x11'], artifactName: 'Desktop-Cat-linux.${ext}' },
});
export async function makeForThisSystem({ name, id, to, installer }) {
  const mac = process.platform === 'darwin', out = path.join(to, '.stage'), P = mac ? Platform.MAC : Platform.LINUX; rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  await build({ targets: installer ? P.createTarget(mac ? ['dmg'] : ['AppImage', 'deb'], ...(mac ? [Arch.arm64, Arch.x64] : [Arch.x64])) : P.createTarget('dir'), publish: 'never', config: portable({ name, id, out }) });
  for (const f of readdirSync(out)) if (/\.(dmg|AppImage|deb)$/.test(f)) { copyFileSync(path.join(out, f), path.join(to, f)); console.log('installer:', path.join(to, f)); }
}
