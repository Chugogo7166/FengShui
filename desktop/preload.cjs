const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('fengShuiDesktop',{
  info:()=>ipcRenderer.sendSync('game:info'),
  read:key=>ipcRenderer.sendSync('game:read',key),
  write:(key,value)=>ipcRenderer.sendSync('game:write',key,value),
  quit:()=>ipcRenderer.send('game:quit'),
  achievement:key=>ipcRenderer.send('game:achievement',key),
  workshop:(operation,data)=>ipcRenderer.invoke('game:workshop',operation,data),
})
