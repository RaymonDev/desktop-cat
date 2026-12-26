// The few Win32 calls the cat needs to understand your desktop: which windows are
// where, where the desktop icons are, and *when* there was input. No titles, contents or
// keys are ever read.
const koffi = require('koffi');
const user32 = koffi.load('user32.dll'), dwm = koffi.load('dwmapi.dll'), kernel32 = koffi.load('kernel32.dll');
koffi.struct('RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
koffi.struct('POINT', { x: 'int32', y: 'int32' });
koffi.struct('LASTINPUTINFO', { cbSize: 'uint32', dwTime: 'uint32' });
const f = (lib, sig) => lib.func(sig);
const GetTopWindow = f(user32, 'intptr __stdcall GetTopWindow(intptr h)');
const GetWindow = f(user32, 'intptr __stdcall GetWindow(intptr h, uint32 c)');
const IsWindowVisible = f(user32, 'int __stdcall IsWindowVisible(intptr h)');
const IsWindow = f(user32, 'int __stdcall IsWindow(intptr h)');
const IsIconic = f(user32, 'int __stdcall IsIconic(intptr h)');
const GetWindowLong = f(user32, 'int32 __stdcall GetWindowLongW(intptr h, int i)');
const GetWindowRect = f(user32, 'int __stdcall GetWindowRect(intptr h, _Out_ RECT *r)');
const GetClassName = f(user32, 'int __stdcall GetClassNameW(intptr h, _Out_ uint16_t *b, int n)');
const GetCursorPos = f(user32, 'int __stdcall GetCursorPos(_Out_ POINT *p)');
const SetCursorPos = f(user32, 'int __stdcall SetCursorPos(int x, int y)');
const GetForegroundWindow = f(user32, 'intptr __stdcall GetForegroundWindow()');
const GetAsyncKeyState = f(user32, 'int16 __stdcall GetAsyncKeyState(int k)');
const GetSystemMetrics = f(user32, 'int __stdcall GetSystemMetrics(int i)');
const GetLastInputInfo = f(user32, 'int __stdcall GetLastInputInfo(_Inout_ LASTINPUTINFO *p)');
const GetWindowThreadProcessId = f(user32, 'uint32 __stdcall GetWindowThreadProcessId(intptr h, _Out_ uint32 *pid)');
const FindWindowEx = f(user32, 'intptr __stdcall FindWindowExW(intptr p, intptr a, str16 c, str16 t)');
const SendMessageTimeout = f(user32, 'intptr __stdcall SendMessageTimeoutW(intptr h, uint32 m, uintptr w, intptr l, uint32 fl, uint32 ms, _Out_ uintptr *res)');
const DwmGetRect = f(dwm, 'int32 __stdcall DwmGetWindowAttribute(intptr h, uint32 a, _Out_ RECT *r, uint32 n)');
const DwmGetInt = dwm.func('DwmGetWindowAttribute', 'int32', ['intptr', 'uint32', koffi.out('uint32 *'), 'uint32']);
const OpenProcess = f(kernel32, 'intptr __stdcall OpenProcess(uint32 a, int i, uint32 pid)');
const CloseHandle = f(kernel32, 'int __stdcall CloseHandle(intptr h)');
const VirtualAllocEx = f(kernel32, 'intptr __stdcall VirtualAllocEx(intptr p, intptr a, uintptr n, uint32 t, uint32 pr)');
const VirtualFreeEx = f(kernel32, 'int __stdcall VirtualFreeEx(intptr p, intptr a, uintptr n, uint32 t)');
const ReadProcessMemory = f(kernel32, 'int __stdcall ReadProcessMemory(intptr p, intptr a, _Out_ uint8_t *b, uintptr n, void *r)');

const N = Number;
const className = (h) => { const b = Buffer.alloc(256), n = GetClassName(h, b, 127); return b.toString('utf16le', 0, n * 2); };
function frame(h) { const r = {}; if (DwmGetRect(h, 9, r, 16) !== 0 && !GetWindowRect(h, r)) return null; return { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top }; }
const cloaked = (h) => { const v = [0]; return DwmGetInt(h, 14, v, 4) === 0 && v[0] !== 0; };
const SHELL = new Set(['Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'Progman', 'WorkerW', 'Windows.UI.Core.CoreWindow', 'XamlExplorerHostIslandWindow', 'TopLevelWindowForOverflowXamlIsland']);

// Real application windows, topmost first, in physical pixels.
// ours: a window of this app that counts as one of yours, to sit on.
function listWindows(ownPid, ours) {
  const out = []; let h = N(GetTopWindow(0));
  for (let i = 0; h && i < 2000; i++, h = N(GetWindow(h, 2))) {
    if (!IsWindowVisible(h) || IsIconic(h)) continue;
    const ex = GetWindowLong(h, -20); if ((ex & 0x80 && !(ex & 0x40000)) || ex & 0x20) continue; // tool / click-through windows
    const r = frame(h); if (!r || r.w < 140 || r.h < 70 || cloaked(h)) continue;
    const pid = [0]; GetWindowThreadProcessId(h, pid); if ((pid[0] === ownPid && h !== ours) || SHELL.has(className(h))) continue;
    out.push({ id: h, ...r });
  }
  return out;
}
const track = (h) => (IsWindow(h) && IsWindowVisible(h) && !IsIconic(h) && !cloaked(h) ? frame(h) : null);

// Is the (primary) mouse button still down? Only asked while you are carrying something.
const holding = () => (GetAsyncKeyState(GetSystemMetrics(23) ? 2 : 1) & 0x8000) !== 0;

// The cursor in physical pixels, whether any mouse button is down, and a paw on it.
const cursor = () => { const p = {}; return GetCursorPos(p) ? p : { x: 0, y: 0 }; };
const pressing = () => [1, 2, 4].some((k) => GetAsyncKeyState(k) & 0x8000);
const moveCursor = (x, y) => SetCursorPos(x, y);

// The window you are working in (null while it is the cat's own menu).
function foreground(ownPid) { const h = N(GetForegroundWindow()), pid = [0]; if (h) GetWindowThreadProcessId(h, pid); return pid[0] === ownPid ? null : h; }

// Notices *that* you are typing, never what: Windows only tells us the time of the last
// input, and input that doesn't move the cursor is a key, a click or the wheel.
class Activity {
  constructor(clock = () => { const o = { cbSize: 8, dwTime: 0 }; return GetLastInputInfo(o) ? o.dwTime : 0; }) { this.clock = clock; this.n = 0; this.movedAt = 0; this.usedAt = 0; }
  sample(cursor, now = Date.now()) { // the clock is read before the cursor, so a move can't pass for a key
    const t = this.clock(), c = cursor(); if (t === this.t) return c; const first = this.t === undefined; this.t = t;
    if (c.x !== this.x || c.y !== this.y) { this.x = c.x; this.y = c.y; this.movedAt = now; } else if (!first && now - this.movedAt > 150) { this.n++; this.usedAt = now; }
    return c;
  }
  take() { const n = this.n; this.n = 0; return n; }
  expect(c) { this.x = c.x; this.y = c.y; } // the cat moved the cursor, not you
}

// A borderless window covering a whole monitor: a game, a video, a presentation.
function fullscreenRect(ownPid) {
  const h = N(GetForegroundWindow()); if (!h) return null; const pid = [0]; GetWindowThreadProcessId(h, pid);
  if (pid[0] === ownPid || SHELL.has(className(h)) || (GetWindowLong(h, -16) & 0xc00000) === 0xc00000) return null;
  return frame(h);
}

// ---- desktop icons (an ordinary list view that belongs to Explorer) ---------
const LVM = { COUNT: 0x1004, SETPOS: 0x100f, GETPOS: 0x1010, SPACING: 0x1033, SETSTYLE: 0x1036, STYLE: 0x1037 }, SNAP = 0x80000;
class DesktopIcons {
  find() {
    if (this.lv && IsWindow(this.lv)) return this.lv; this.lv = 0;
    let def = N(FindWindowEx(N(FindWindowEx(0, 0, 'Progman', null)), 0, 'SHELLDLL_DefView', null));
    for (let w = 0, i = 0; !def && i < 64; i++) { w = N(FindWindowEx(0, w, 'WorkerW', null)); if (!w) break; def = N(FindWindowEx(w, 0, 'SHELLDLL_DefView', null)); }
    if (def) this.lv = N(FindWindowEx(def, 0, 'SysListView32', null)); return this.lv;
  }
  send(m, w, l) { const r = [0]; return N(SendMessageTimeout(this.lv, m, w, l, 2, 400, r)) ? N(r[0]) : null; }
  usable() { return !!this.find() && !!IsWindowVisible(this.lv) && !(GetWindowLong(this.lv, -16) & 0x100); } // LVS_AUTOARRANGE pins them
  // Item positions in physical screen pixels. Read-only.
  list() {
    if (!this.find()) return []; const n = this.send(LVM.COUNT, 0, 0); if (!n || n > 400) return [];
    const pid = [0]; GetWindowThreadProcessId(this.lv, pid); const p = N(OpenProcess(0x18, 0, pid[0])); if (!p) return [];
    const o = {}; GetWindowRect(this.lv, o); const mem = N(VirtualAllocEx(p, 0, 16, 0x3000, 4)), out = [];
    try { if (mem) for (let i = 0; i < n; i++) { const b = Buffer.alloc(8); if (this.send(LVM.GETPOS, i, mem) && ReadProcessMemory(p, mem, b, 8, null)) out.push({ i, x: b.readInt32LE(0) + o.left, y: b.readInt32LE(4) + o.top }); } }
    finally { if (mem) VirtualFreeEx(p, mem, 0, 0x8000); CloseHandle(p); }
    return out;
  }
  // Width of one grid cell, so a ride can end exactly on your grid.
  pitch() { return this.find() ? (this.send(LVM.SPACING, 0, 0) || 0) & 0xffff : 0; }
  // "Align icons to grid" would yank a sliding icon back to its cell, so it is lifted for
  // the length of a ride. It always comes back: at the end, after 1.5 s of silence, or on exit.
  hold(on) {
    clearTimeout(this.holdT); if (!this.find()) return;
    if (on) { if (!this.held && (this.send(LVM.STYLE, 0, 0) || 0) & SNAP) { this.held = true; this.send(LVM.SETSTYLE, SNAP, 0); } if (this.held) this.holdT = setTimeout(() => this.hold(false), 1500); }
    else if (this.held) { this.held = false; this.send(LVM.SETSTYLE, SNAP, SNAP); }
  }
  move(i, x, y) { if (!this.find()) return false; const o = {}; GetWindowRect(this.lv, o); x = Math.round(x - o.left); y = Math.round(y - o.top); if (x < 0 || y < 0 || x > 32767 || y > 32767) return false; return !!this.send(LVM.SETPOS, i, (y << 16) | (x & 0xffff)); }
}
module.exports = { listWindows, track, holding, cursor, pressing, moveCursor, foreground, fullscreenRect, Activity, DesktopIcons };
