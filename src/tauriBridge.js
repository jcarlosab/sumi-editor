// The same interface is supplied by preload.js when Sumi runs in Electron.
const tauri = window.__TAURI__

if (tauri) {
  const { invoke } = tauri.core
  const { listen } = tauri.event
  const frontendWindow = tauri.window.getCurrentWindow()
  const withError = (promise) => promise.catch((error) => ({ error: String(error) }))

  window.sumiAPI = {
    openFile: () => withError(invoke('open_file')),
    readFile: (filePath) => withError(invoke('read_file', { filePath })),
    saveFile: (filePath, content) => withError(invoke('save_file', { filePath, content })),
    saveFileAs: (content, defaultName) => withError(invoke('save_file_as', { content, defaultName })),
    openFolder: () => withError(invoke('open_folder')),
    readTree: (rootPath) => withError(invoke('read_tree', { rootPath })),
    confirm: (message) => invoke('confirm_close', { message }).catch(() => false),
    toggleDevTools: () => invoke('toggle_dev_tools').catch(console.error),
    setTitle: (title) => frontendWindow.setTitle(title).catch(console.error),
    onMenuAction: async (callback) => {
      try {
        await listen('sumi:action', ({ payload }) => callback(payload))
        for (const action of await invoke('startup_actions')) callback(action)
      } catch (error) {
        console.error('Sumi could not initialize its desktop bridge', error)
      }
    },
  }
}
