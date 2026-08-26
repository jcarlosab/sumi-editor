const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron')
const path = require('path')
const fs = require('fs')

let mainWindow

// ── File system helpers ───────────────────────────────────────────────────────

const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg', 'dist', 'release', 'out', 'build', '__pycache__'
])
const MAX_TREE_DEPTH = 12

// Heuristic: text files never contain NUL bytes in their first chunk.
function isProbablyBinary(buffer) {
  const limit = Math.min(buffer.length, 8192)
  for (let i = 0; i < limit; i++) {
    if (buffer[i] === 0) return true
  }
  return false
}

function readFileUtf8(filePath) {
  const buf = fs.readFileSync(filePath)
  if (isProbablyBinary(buf)) {
    throw new Error('File appears to be binary and cannot be opened as text')
  }
  return buf.toString('utf-8')
}

function readDirTree(dirPath, depth = 0) {
  if (depth > MAX_TREE_DEPTH) return null
  let entries
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true })
  } catch {
    return null
  }
  const dirs = []
  const files = []
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const fullPath = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue
      const child = readDirTree(fullPath, depth + 1)
      if (child) dirs.push(child)
    } else if (entry.isFile()) {
      files.push({ name: entry.name, path: fullPath, type: 'file' })
    }
  }
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  dirs.sort(byName)
  files.sort(byName)
  return { name: path.basename(dirPath), path: dirPath, type: 'dir', children: [...dirs, ...files] }
}

// ── Window ────────────────────────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 700,
    minHeight: 500,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    },
    backgroundColor: '#0d1117',
    show: false
  })

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'))

  mainWindow.once('ready-to-show', () => mainWindow.show())

  // Open a file/folder passed via CLI once the renderer is fully loaded.
  mainWindow.webContents.on('did-finish-load', () => {
    const cliTarget = process.argv.find(a => a.endsWith('.md') || a.endsWith('.markdown'))
    if (!cliTarget) return
    const targetPath = path.resolve(cliTarget)
    if (!fs.existsSync(targetPath)) return
    try {
      const stat = fs.statSync(targetPath)
      if (stat.isDirectory()) {
        mainWindow.webContents.send('menu:action', { action: 'open-folder-data', folderPath: targetPath })
      } else {
        const content = readFileUtf8(targetPath)
        mainWindow.webContents.send('menu:action', { action: 'open-file-data', filePath: targetPath, content })
      }
    } catch { /* unreadable target — start empty */ }
  })
}

// ── Application menu ──────────────────────────────────────────────────────────

function createMenu() {
  const send = (action, extra = {}) => () => {
    if (mainWindow) mainWindow.webContents.send('menu:action', { action, ...extra })
  }
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'New Tab', accelerator: 'CmdOrCtrl+N', click: send('new-file') },
        { type: 'separator' },
        { label: 'Open File...', accelerator: 'CmdOrCtrl+O', click: send('open-file') },
        { label: 'Open Folder...', accelerator: 'CmdOrCtrl+Shift+O', click: send('open-folder') },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: send('save-file') },
        { label: 'Save As...', accelerator: 'CmdOrCtrl+Shift+S', click: send('save-file-as') },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { label: 'Toggle Sidebar', accelerator: 'CmdOrCtrl+Shift+E', click: send('toggle-sidebar') },
        { label: 'Toggle Theme', accelerator: 'CmdOrCtrl+Shift+T', click: send('toggle-theme') },
        { type: 'separator' },
        { role: 'reload' },
        { type: 'separator' }, { role: 'togglefullscreen' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// ── IPC ───────────────────────────────────────────────────────────────────────

function registerIPC() {
  ipcMain.handle('dialog:open-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Open Markdown File',
      filters: [
        { name: 'Markdown', extensions: ['md', 'markdown'] },
        { name: 'Text', extensions: ['txt'] },
        { name: 'All Files', extensions: ['*'] }
      ],
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths.length) return null
    const filePath = result.filePaths[0]
    try {
      return { filePath, content: readFileUtf8(filePath) }
    } catch (err) {
      return { filePath, error: err.message }
    }
  })

  ipcMain.handle('dialog:open-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Open Folder',
      properties: ['openDirectory']
    })
    if (result.canceled || !result.filePaths.length) return null
    const rootPath = result.filePaths[0]
    const tree = readDirTree(rootPath)
    if (!tree) return { rootPath, error: 'Could not read folder' }
    return { rootPath, tree }
  })

  ipcMain.handle('fs:read-file', async (_e, { filePath }) => {
    try {
      return { filePath, content: readFileUtf8(filePath) }
    } catch (err) {
      return { filePath, error: err.message }
    }
  })

  ipcMain.handle('fs:read-tree', async (_e, { rootPath }) => {
    const tree = readDirTree(rootPath)
    return tree ? { rootPath, tree } : { rootPath, error: 'Could not read folder' }
  })

  ipcMain.handle('fs:stat', async (_e, { targetPath }) => {
    try {
      const stat = fs.statSync(targetPath)
      return { isDirectory: stat.isDirectory(), isFile: stat.isFile() }
    } catch {
      return null
    }
  })

  ipcMain.handle('dialog:save-file', async (_e, { filePath, content }) => {
    try {
      fs.writeFileSync(filePath, content, 'utf-8')
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('dialog:save-file-as', async (_e, { content, defaultName }) => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Markdown File',
      defaultPath: defaultName || 'untitled.md',
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    })
    if (result.canceled) return null
    fs.writeFileSync(result.filePath, content, 'utf-8')
    return { filePath: result.filePath }
  })

  ipcMain.on('toggle-devtools', () => {
    if (!mainWindow) return
    if (mainWindow.webContents.isDevToolsOpened()) {
      mainWindow.webContents.closeDevTools()
    } else {
      mainWindow.webContents.openDevTools({ mode: 'detach' })
    }
  })

  ipcMain.handle('dialog:confirm', async (_e, { message }) => {
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['Close Anyway', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'Unsaved Changes',
      message
    })
    return response === 0
  })
}

// ── App lifecycle ────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  registerIPC()
  createWindow()
  createMenu()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
