const { contextBridge, ipcRenderer, webUtils } = require('electron')

let menuActionCallback = null
const menuActionHandler = (_event, data) => {
  if (menuActionCallback) menuActionCallback(data)
}

contextBridge.exposeInMainWorld('sumiAPI', {
  // Files
  openFile: () => ipcRenderer.invoke('dialog:open-file'),
  readFile: (filePath) => ipcRenderer.invoke('fs:read-file', { filePath }),
  saveFile: (filePath, content) =>
    ipcRenderer.invoke('dialog:save-file', { filePath, content }),
  saveFileAs: (content, defaultName) =>
    ipcRenderer.invoke('dialog:save-file-as', { content, defaultName }),
  // Folders
  openFolder: () => ipcRenderer.invoke('dialog:open-folder'),
  readTree: (rootPath) => ipcRenderer.invoke('fs:read-tree', { rootPath }),
  statPath: (targetPath) => ipcRenderer.invoke('fs:stat', { targetPath }),
  // Misc
  confirm: (message) => ipcRenderer.invoke('dialog:confirm', { message }),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  toggleDevTools: () => ipcRenderer.send('toggle-devtools'),
  onMenuAction: (callback) => {
    if (menuActionCallback) ipcRenderer.removeListener('menu:action', menuActionHandler)
    menuActionCallback = callback
    ipcRenderer.on('menu:action', menuActionHandler)
  },
  offMenuAction: () => {
    menuActionCallback = null
    ipcRenderer.removeListener('menu:action', menuActionHandler)
  }
})
