const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    getState: () => ipcRenderer.invoke('get-state'),
    setState: (patch) => ipcRenderer.send('set-state', patch),
    setCity: (name) => ipcRenderer.send('set-city', name),
    onState: (callback) => ipcRenderer.on('state', (event, state) => callback(state))
});
