const { contextBridge, ipcRenderer } = require('electron');
const IN = ['tick', 'world', 'geometry', 'settings', 'pause', 'do', 'work', 'drop'], OUT = ['carry', 'hot', 'focus', 'track', 'set', 'bye'], ASK = ['init', 'idle', 'icons', 'icon-move', 'icons-restore', 'go'];
contextBridge.exposeInMainWorld('desk', {
  on: (ch, fn) => { if (IN.includes(ch)) ipcRenderer.on(ch, (_e, d) => fn(d)); },
  send: (ch, d) => { if (OUT.includes(ch)) ipcRenderer.send(ch, d); },
  ask: (ch, d) => (ASK.includes(ch) ? ipcRenderer.invoke(ch, d) : Promise.reject(new Error(ch))),
});
