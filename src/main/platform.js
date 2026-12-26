// What the cat can know about your desktop depends on the system. On Windows it sees windows
// and icons (win32.js). Elsewhere it lives on the floor, the Dock or the panel: no climbing on
// windows and no moving icons yet, everything else is the same.
if (process.platform === 'win32') module.exports = require('./win32.js');
else {
  const { powerMonitor } = require('electron');
  // Notices *that* you are typing, never what: the system was used a moment ago and the cursor didn't move.
  class Activity {
    constructor(idle = () => powerMonitor.getSystemIdleTime()) { this.idle = idle; this.n = 0; this.movedAt = 0; this.askedAt = 0; this.works = false; this.usedAt = 0; }
    sample(cursor, now = Date.now()) {
      const c = cursor(); if (c.x !== this.x || c.y !== this.y) { this.x = c.x; this.y = c.y; this.movedAt = now; }
      if (now - this.askedAt > 500) { this.askedAt = now; let s = 0; try { s = this.idle(); } catch {} if (s > 1) this.works = true; else if (this.works && s < 1 && now - this.movedAt > 1600) this.n += 2; } // a system that always says 0 is no use
      return c;
    }
    take() { const n = this.n; this.n = 0; return n; }
    expect() {}
  }
  class DesktopIcons { usable() { return false; } list() { return []; } pitch() { return 0; } hold() {} move() { return false; } }
  module.exports = { listWindows: () => [], track: () => null, holding: () => true, cursor: () => ({ x: 0, y: 0 }), pressing: () => true, moveCursor() {}, foreground: () => null, fullscreenRect: () => null, Activity, DesktopIcons };
}
