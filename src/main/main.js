const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, powerMonitor, globalShortcut, shell, dialog, clipboard, ClipboardItem } = require('electron');
const fs = require('fs'), path = require('path'), { load } = require('./settings.js'), startup = require('./startup.js'), { system, langOf, article } = require('./lang.js');
const win32 = require('./platform.js'), WIN = process.platform === 'win32', MAC = process.platform === 'darwin', LINUX = !WIN && !MAC;

// For tests: run the real app with nothing visible or audible, in a throwaway profile.
const STEALTH = process.env.DCAT_STEALTH; if (STEALTH) app.setPath('userData', path.resolve(STEALTH));

// A cat should not weigh half a gigabyte. Everything drawn is a few tiny canvases, so
// plain CPU drawing is smoother *and* lighter than keeping a GPU process around.
// (Measured: 541 MB and growing -> 95 MB flat, at a locked 144 fps.)
const sw = (k, v) => app.commandLine.appendSwitch(k, v);
if (!MAC) app.disableHardwareAcceleration(); if (WIN) { sw('in-process-gpu'); sw('disable-accelerated-2d-canvas'); } sw('renderer-process-limit', '1');
sw('js-flags', '--max-old-space-size=64 --max-semi-space-size=1 --expose-gc'); // the page collects its own canvas garbage, see app.js
sw('disable-features', 'SpareRendererForSitePerProcess,AudioServiceOutOfProcess,CalculateNativeWinOcclusion,MediaRouter,Translate'); sw('enable-features', 'NetworkServiceInProcess2'); sw('autoplay-policy', 'no-user-gesture-required');

// Wayland lets no app place its own windows, XWayland does. Electron picks one before this file runs, so start over if needed.
if (LINUX && process.env.WAYLAND_DISPLAY && process.env.DISPLAY && !app.commandLine.hasSwitch('ozone-platform')) { app.relaunch({ args: [...process.argv.slice(1), '--ozone-platform=x11'], execPath: process.env.APPIMAGE || process.execPath }); app.exit(0); }
else if (!app.requestSingleInstanceLock()) app.quit(); else main();

function main() {
  const file = path.join(app.getPath('userData'), 'settings.json');
  let settings = load(null); try { settings = load(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch {}
  const names = (plain) => { const ca = lang() === 'ca', l = settings.cats.filter((c) => c.in).map((c) => (ca && !plain ? article(c.name, c.sex) : c.name)); return l.length > 1 ? l.slice(0, -1).join(', ') + (ca ? ' i ' : ' and ') + l.at(-1) : l[0]; };
  let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(saveNow, 400); };
  const saveNow = () => { clearTimeout(saveT); try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(settings, null, 1)); } catch {} };
  const sys = system(app.getPreferredSystemLanguages()), lang = () => langOf(settings, sys); app.commandLine.appendSwitch('lang', lang() === 'ca' ? 'ca' : 'en-US');

  let win, tray, display, tracked = [0, 0, 0, 0], hidden = false, userHidden = false, quitting = false;
  const icons = new win32.DesktopIcons(), moved = new Map(); // index → where the icon was, and where the cat left it
  const send = (ch, d) => { if (win && !win.isDestroyed()) win.webContents.send(ch, d); };

  // The window: everything there is to choose, at leisure. It only exists while it is open, and shares its process with the cats.
  let panel, panelId = 0; const tell = (ch, d) => { if (panel && !panel.isDestroyed()) panel.webContents.send(ch, d); };
  function openPanel(page) {
    if (panel) { if (panel.isMinimized()) panel.restore(); if (!STEALTH) panel.focus(); if (page) tell('page', page); return; } if (userHidden) { userHidden = false; show(); trayMenu(); }
    const W = 1080, H = 720, a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, w = Math.min(W, a.width - 40), hh = Math.min(H, a.height - 40);
    panel = new BrowserWindow({ width: w, height: hh, x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - hh) / 2), minWidth: Math.min(800, w), minHeight: Math.min(540, hh), show: false, title: 'Desktop Cat', icon: path.join(__dirname, '../../build/icon.png'), backgroundColor: '#fdf6e9', autoHideMenuBar: true, fullscreenable: false,
      ...(WIN ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#f5e8d0', symbolColor: '#4a2c1e', height: 39 } } : MAC ? { titleBarStyle: 'hiddenInset' } : {}), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
    panel.setMenu?.(null); panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); panel.webContents.on('will-navigate', (e) => e.preventDefault()); if (!app.isPackaged) panel.webContents.on('console-message', (e) => console.log('[panel]', e.message));
    panel.once('ready-to-show', () => { if (!panel) return; if (STEALTH) { panel.setOpacity(0); panel.setSkipTaskbar(true); panel.showInactive(); } else panel.show(); if (WIN) panelId = Number(panel.getNativeWindowHandle().readBigUInt64LE()); send('panel', true); }); panel.on('closed', () => { panel = null; panelId = 0; send('panel', false); });
    panel.loadFile(path.join(__dirname, '../../build/panel.html'), { hash: page || 'cats' });
  }

  // physical pixels ↔ this monitor's DIPs
  const phys = () => screen.dipToScreenRect(null, display.bounds);
  const toLocal = (r) => { const p = phys(), s = display.scaleFactor; return { ...r, x: (r.x - p.x) / s, y: (r.y - p.y) / s, w: r.w / s, h: r.h / s }; };
  const geometry = () => ({ id: display.id, ox: display.bounds.x, oy: display.bounds.y, w: display.bounds.width, h: display.bounds.height, floor: display.workArea.y + display.workArea.height - display.bounds.y, left: display.workArea.x - display.bounds.x, right: display.workArea.x + display.workArea.width - display.bounds.x,
    others: screen.getAllDisplays().filter((d) => d.id !== display.id).map((d) => ({ id: d.id, x: d.bounds.x - display.bounds.x, y: d.bounds.y - display.bounds.y, w: d.bounds.width, h: d.bounds.height, floor: d.workArea.y + d.workArea.height - display.bounds.y })) });
  function place(d) { display = d; win.setBounds(d.bounds); win.setBounds(d.bounds); lastWorld = ''; send('geometry', geometry()); } // twice: crossing DPIs rescales the first one

  const covered = (d) => { const f = win32.fullscreenRect(process.pid); if (!f) return false; const p = screen.dipToScreenRect(null, d.bounds); return f.x <= p.x && f.y <= p.y && f.x + f.w >= p.x + p.width && f.y + f.h >= p.y + p.height; };
  let lastWorld = '', lastFg = 0; const activity = new win32.Activity();
  function world() {
    if (!win || win.isDestroyed()) return;
    if (settings.hideFullscreen || hidden) {
      const cover = settings.hideFullscreen && covered(display);
      if (cover !== hidden) { hidden = cover; show(); }
    }
    if (hidden || userHidden) return;
    const list = win32.listWindows(process.pid, panelId).map(toLocal).filter((r) => r.x < display.bounds.width && r.x + r.w > 0 && r.y < display.bounds.height && r.y + r.h > 0);
    const msg = JSON.stringify(list); if (msg !== lastWorld) { lastWorld = msg; send('world', list); }
    const n = activity.take(), fg = win32.foreground(process.pid) ?? lastFg; if (n || fg !== lastFg) { lastFg = fg; send('work', { n, fg }); }
  }
  function show() { if (hidden || userHidden) { win.hide(); send('pause', true); } else { win.showInactive(); win.setAlwaysOnTop(true, 'screen-saver'); send('pause', false); } }

  let lx, ly, lr = '', carrying = false;
  function tick() {
    if (!win || win.isDestroyed() || hidden || userHidden) return;
    const c = activity.sample(() => screen.getCursorScreenPoint());
    if (carrying && !win32.holding()) { carrying = false; send('drop'); } // in case the window missed the mouse-up
    const x = c.x - display.bounds.x, y = c.y - display.bounds.y; const r = tracked.map((id) => { const t = id ? win32.track(id) : null; return t ? toLocal(t) : null; });
    const k = JSON.stringify(r) ?? ''; if (x === lx && y === ly && k === lr) return; lx = x; ly = y; lr = k; send('tick', { x, y, r, id: [...tracked] });
  }

  function restoreIcons() { // only what the cat moved, and only if you haven't moved it since
    icons.hold(false); if (!moved.size) return 0; const now = new Map(icons.list().map((o) => [o.i, o])); let n = 0;
    for (const [i, m] of moved) { const o = now.get(i); if (o && Math.abs(o.x - m.x) < 12 && Math.abs(o.y - m.y) < 12 && icons.move(i, m.ox, m.oy)) n++; }
    moved.clear(); return n;
  }
  const set = (o) => { Object.assign(settings, o); save(); if ('private' in o) win.setContentProtection(!!settings.private); if ('icons' in o && !o.icons) restoreIcons(); if ('cats' in o || 'lang' in o) tray?.setToolTip(names()); send('settings', settings); tell('settings', settings); trayMenu(); };

  ipcMain.on('hot', (_e, on) => win.setIgnoreMouseEvents(!on || !!STEALTH));
  ipcMain.on('focus', (_e, on) => { if (STEALTH) return; win.setFocusable(on); win.setSkipTaskbar(true); if (on) win.focus(); else { win.blur(); win.setAlwaysOnTop(true, 'screen-saver'); } });
  ipcMain.on('carry', (_e, on) => { carrying = !!on; });
  // The cat's paw on your real cursor. A tug of war you always win: a click, a key, a firm pull or
  // three seconds, and he loses it. If you haven't touched the mouse for a while he leaves it alone.
  const mice = STEALTH ? { cursor: () => screen.dipToScreenPoint(screen.getCursorScreenPoint()), pressing: () => false, moveCursor() {} } : win32; let paw = null, pawOff = 0;
  ipcMain.on('paw', (_e, o) => {
    if (!o) { paw = null; return; } const now = Date.now(), lose = () => { paw = null; pawOff = now + 400; send('paw'); }; if (now < pawOff) return; if (!settings.paws || hidden || userHidden || carrying || mice.pressing()) return lose();
    const c = mice.cursor(), s = display.scaleFactor, p = phys(); if (!paw || now - paw.at > 200) { if (now - activity.movedAt > 20000) return lose(); paw = { x: c.x, y: c.y, ux: 0, uy: 0, at: now, from: now }; }
    const k = Math.exp((paw.at - now) / 250), ux = (paw.ux + c.x - paw.x) * k, uy = (paw.uy + c.y - paw.y) * k; if (Math.hypot(ux, uy) > 110 * s || now - paw.from > 3000 || now - activity.usedAt < 1200) return lose(); // u: how far you are pulling
    const at = (v, a, n) => Math.round(Math.max(a + 2, Math.min(a + n - 3, v))), x = at(o.x * s + p.x + ux * .35, p.x, p.width), y = at(o.y * s + p.y + uy * .35, p.y, p.height); mice.moveCursor(x, y); paw = { ...paw, x, y, ux, uy, at: now }; activity.expect(screen.getCursorScreenPoint());
  });
  ipcMain.on('track', (_e, { who, id }) => { if (who in tracked) tracked[who] = id || 0; lr = '-'; });
  ipcMain.on('panel', (_e, page) => openPanel(page)); ipcMain.on('status', (_e, d) => tell('status', d)); ipcMain.on('act', (_e, d) => { if (userHidden) { userHidden = false; show(); trayMenu(); } send('act', d); });
  ipcMain.on('site', () => shell.openExternal('https://github.com/RaymonDev/desktop-cat'));
  ipcMain.handle('photo', async (_e, { data, how, name }) => { // a picture of your cats, only where you say
    const png = Buffer.from(data); if (how === 'copy') { await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]); return true; }
    const r = await dialog.showSaveDialog(panel, { defaultPath: path.join(app.getPath('pictures'), name + '.png'), filters: [{ name: 'PNG', extensions: ['png'] }] }); if (r.canceled || !r.filePath) return false; fs.writeFileSync(r.filePath, png); return true;
  });
  ipcMain.on('set', (_e, o) => set(o));
  ipcMain.on('bye', () => { quitting = true; app.quit(); });
  ipcMain.handle('init', () => ({ settings, geometry: geometry(), lang: sys, windows: WIN, packaged: app.isPackaged, version: app.getVersion() }));
  ipcMain.handle('startup', (_e, on) => (on === undefined ? startup.get() : startup.set(!!on)));
  ipcMain.handle('idle', () => (STEALTH ? 0 : powerMonitor.getSystemIdleTime()));
  ipcMain.handle('icons', () => (settings.icons && icons.usable() ? icons.list().map((o) => ({ i: o.i, ...toLocal({ x: o.x, y: o.y, w: icons.pitch(), h: 0 }) })) : []));
  ipcMain.handle('icon-move', (_e, o) => { // o: { i, x, y } in local DIPs
    if (!settings.icons || !icons.usable()) return false; const p = phys(), s = display.scaleFactor, x = o.x * s + p.x, y = o.y * s + p.y;
    if (!moved.has(o.i)) { const cur = icons.list().find((q) => q.i === o.i); if (!cur) return false; moved.set(o.i, { ox: cur.x, oy: cur.y }); }
    icons.hold(true); const ok = icons.move(o.i, x, y); if (o.last) icons.hold(false); if (ok) Object.assign(moved.get(o.i), { x: Math.round(x), y: Math.round(y) }); return ok;
  });
  ipcMain.handle('icons-restore', () => restoreIcons());
  ipcMain.handle('go', (_e, id) => { const d = screen.getAllDisplays().find((q) => q.id === id); if (!d || d.id === display.id || (settings.hideFullscreen && covered(d))) return false; place(d); return true; });

  function trayIcon() { const src = nativeImage.createFromPath(path.join(__dirname, '../../build/icon.png')); if (!MAC) return src.resize({ width: 32, height: 32 }); const im = nativeImage.createEmpty(); for (const k of [1, 2]) im.addRepresentation({ scaleFactor: k, width: 18 * k, height: 18 * k, buffer: src.resize({ width: 18 * k, height: 18 * k, quality: 'best' }).toPNG() }); return im; }
  function trayMenu() {
    if (!tray) return; const t = (a, b) => (lang() === 'ca' ? a : b), n = names();
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: t(`Crida ${n}`, `Call ${n}`), accelerator: 'Ctrl+Alt+C', click: () => { userHidden = false; show(); send('do', 'call'); } },
      { label: userHidden ? t(`Mostra ${n}`, `Show ${n}`) : t(`Amaga ${n}`, `Hide ${n}`), click: () => { userHidden = !userHidden; show(); trayMenu(); } },
      { label: t('Obre Desktop Cat…', 'Open Desktop Cat…'), click: () => openPanel() },
      { label: t('Sons', 'Sounds'), type: 'checkbox', checked: settings.sound, click: (i) => set({ sound: i.checked }) }, { label: t('Rum-rum de fons', 'Background purr'), type: 'checkbox', checked: settings.purr, click: (i) => set({ purr: i.checked }) },
      ...(WIN ? [{ type: 'separator' }, { label: t('Torna les meves icones al seu lloc', 'Put my icons back'), click: () => restoreIcons() }] : []),
      { type: 'separator' }, { label: t('Adeu, fins després', 'Goodbye for now'), click: () => { if (hidden || userHidden) { quitting = true; app.quit(); } else send('do', 'bye'); } },
    ]));
  }

  app.on('before-quit', () => { quitting = true; try { restoreIcons(); } catch {} saveNow(); });
  app.on('window-all-closed', () => app.quit());
  app.on('second-instance', () => { userHidden = false; show(); send('do', 'call'); });

  app.whenReady().then(async () => {
    if (WIN) app.setAppUserModelId('desktop.cat'); if (MAC) app.dock?.hide(); display = screen.getPrimaryDisplay();
    win = new BrowserWindow({ ...display.bounds, show: false, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, alwaysOnTop: true, roundedCorners: false, enableLargerThanScreen: MAC, title: 'Desktop Cat',
      webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, contextIsolation: true, sandbox: true } });
    if (STEALTH) { win.setOpacity(0); win.webContents.setAudioMuted(true); }
    win.setAlwaysOnTop(true, 'screen-saver'); if (!WIN) win.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true }); win.setIgnoreMouseEvents(true); if (settings.private) win.setContentProtection(true);
    win.on('close', (e) => { if (!quitting) { e.preventDefault(); send('do', 'bye'); } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', (e) => e.preventDefault());
    if (!app.isPackaged) win.webContents.on('console-message', (e) => console.log('[cat]', e.message));
    await win.loadFile(path.join(__dirname, '../../build/index.html'));
    place(display); show(); startup.refresh(); settings.visits++; settings.met ||= new Date().toISOString(); save();
    const reg = () => place(screen.getAllDisplays().find((d) => d.id === display.id) || screen.getPrimaryDisplay());
    for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(e, () => setTimeout(reg, 300));
    if (!STEALTH) try { tray = new Tray(trayIcon()); tray.setToolTip(names()); trayMenu(); tray.on('click', () => { userHidden = false; show(); trayMenu(); send('do', 'call'); }); } catch (e) { console.error(e); }
    if (!STEALTH) globalShortcut.register('Control+Alt+C', () => { userHidden = false; show(); trayMenu(); send('do', 'call'); });
    setInterval(tick, 8); setInterval(world, 110); world(); if (STEALTH) { const note = (f, v) => fs.writeFileSync(path.join(app.getPath('userData'), f), String(v)); note('ready', process.uptime()); setTimeout(async () => { try { note('frames', await win.webContents.executeJavaScript('__frames()')); } catch (e) { note('frames', e); } }, 4000); }
    if (!app.isPackaged && process.env.DCAT_SCRIPT) require(path.resolve(process.env.DCAT_SCRIPT))({ app, win, screen, win32, icons, moved, settings, mice, activity, openPanel, get panel() { return panel; }, get display() { return display; }, quit: () => { quitting = true; app.quit(); } });
  });
}
