// Opening with the computer: off unless somebody turns it on. The system keeps the answer, not us,
// so switching it off in Task Manager or in the system's settings counts too.
const { app } = require('electron'), fs = require('fs'), path = require('path');

const NAME = app.isPackaged ? 'Desktop Cat' : 'Desktop Cat (source)', exe = process.env.APPIMAGE || process.execPath, args = app.isPackaged ? [] : [app.getAppPath()], LINUX = process.platform === 'linux', WIN = process.platform === 'win32';
const file = () => path.join(process.env.XDG_CONFIG_HOME || path.join(app.getPath('home'), '.config'), 'autostart', 'desktop-cat.desktop'), quote = (s) => '"' + s.replace(/(["\\`$])/g, '\\$1') + '"';

function get() {
  try {
    if (LINUX) return !/^Hidden=true/m.test(fs.readFileSync(file(), 'utf8'));
    if (!WIN) return app.getLoginItemSettings().openAtLogin;
    return app.getLoginItemSettings({ path: exe, args }).launchItems.some((o) => o.name === NAME && o.enabled);
  } catch { return false; }
}
function set(on) {
  try {
    if (LINUX) { if (on) { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), ['[Desktop Entry]', 'Type=Application', 'Name=Desktop Cat', 'Exec=' + [exe, ...args].map(quote).join(' '), 'Terminal=false', ''].join('\n')); } else fs.rmSync(file(), { force: true }); }
    else app.setLoginItemSettings(WIN ? { openAtLogin: on, enabled: true, path: exe, args, name: NAME } : { openAtLogin: on });
  } catch (e) { console.error(e); }
  return get();
}
// The app may have been moved since: point to where it is now.
const refresh = () => { if (app.isPackaged && process.platform !== 'darwin' && get()) set(true); };
module.exports = { get, set, refresh };
