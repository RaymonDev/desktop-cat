const { contextBridge, ipcRenderer } = require('electron');
const IN = ['tick', 'world', 'geometry', 'settings', 'pause', 'do', 'work', 'drop', 'paw', 'act', 'panel', 'status', 'page'], OUT = ['carry', 'hot', 'focus', 'track', 'set', 'bye', 'paw', 'act', 'panel', 'status', 'site'], ASK = ['init', 'idle', 'icons', 'icon-move', 'icons-restore', 'go', 'photo', 'startup'];
contextBridge.exposeInMainWorld('desk', {
  on: (ch, fn) => { if (IN.includes(ch)) ipcRenderer.on(ch, (_e, d) => fn(d)); },
  send: (ch, d) => { if (OUT.includes(ch)) ipcRenderer.send(ch, d); },
  ask: (ch, d) => (ASK.includes(ch) ? ipcRenderer.invoke(ch, d) : Promise.reject(new Error(ch))),
});
