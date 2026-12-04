import { initEditor } from './editor.js'
import { initTabs } from './tabs.js'
import { initToolbar } from './toolbar.js'
import { initFileManager } from './fileManager.js'
import { initSettings } from './settings.js'
import { initFileTree } from './fileTree.js'
import { hydrateIcons } from './icons.js'
import './tauriBridge.js'

// ── Bootstrap ────────────────────────────────────────────────────────────────
hydrateIcons()
const editor = initEditor(document.getElementById('editor-mount'))
const tabs = initTabs(editor)
const fileManager = initFileManager(editor, tabs)
const settings = initSettings(editor)
const fileTree = initFileTree(tabs)
initToolbar(editor)

// Debug/testing handle to the live CodeMirror view
window.__sumiView = editor.view

// ── Menu action bridge ────────────────────────────────────────────────────────
window.sumiAPI.onMenuAction(({ action, filePath, content, folderPath }) => {
  switch (action) {
    case 'new-file':         tabs.openNewTab(); break
    case 'open-file':        fileManager.openFile(); break
    case 'open-file-path':   fileManager.openFilePath(filePath); break
    case 'open-file-data':   tabs.openFileInTab(filePath, content); break
    case 'open-folder':      fileTree.openFolder(); break
    case 'open-folder-data': fileTree.openFolderPath(folderPath); break
    case 'save-file':        fileManager.saveCurrentFile(); break
    case 'save-file-as':     fileManager.saveCurrentFileAs(); break
    case 'toggle-theme':     settings.toggleTheme(); break
    case 'toggle-sidebar':   fileTree.toggleSidebar(); break
    case 'reload':           window.location.reload(); break
  }
})

// ── Debug status indicator ──────────────────────────────────────────────────
const debugIndicator = document.getElementById('status-debug')

function updateDebugIndicator() {
  if (!debugIndicator) return
  if (window.__sumiDebugEnabled) {
    debugIndicator.textContent = '🐞 DEBUG'
    debugIndicator.style.display = ''
  } else {
    debugIndicator.style.display = 'none'
  }
}

// Watch for debug toggle changes via custom event
document.addEventListener('debug-toggle', updateDebugIndicator)
updateDebugIndicator()

// ── Keyboard shortcuts that have no menu accelerator ──────────────────────────
document.addEventListener('keydown', (e) => {
  if (!e.ctrlKey && !e.metaKey) return
  if (e.key === 'D' && e.shiftKey) {
    e.preventDefault()
    window.sumiAPI.toggleDevTools()
  }
})

// ── Drag & drop files and folders ─────────────────────────────────────────────
document.addEventListener('dragover', (e) => {
  e.preventDefault()
  e.stopPropagation()
}, true)

document.addEventListener('drop', async (e) => {
  e.preventDefault()
  e.stopPropagation()
  if (!window.sumiAPI.getPathForFile) return
  for (const file of e.dataTransfer.files) {
    const filePath = window.sumiAPI.getPathForFile(file)
    const stat = filePath ? await window.sumiAPI.statPath(filePath) : null

    if (stat?.isDirectory) {
      await fileTree.openFolderPath(filePath)
      continue
    }
    if (!/\.(md|markdown|txt)$/i.test(file.name)) continue

    const content = await file.text()
    tabs.openFileInTab(filePath || null, content, file.name)
  }
}, true)
