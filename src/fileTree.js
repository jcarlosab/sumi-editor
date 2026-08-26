// ── File tree / folder explorer ───────────────────────────────────────────────
//
// Renders the folder opened via "Open Folder…" (or drag & drop) in the sidebar.
// Purely presentational: all disk access happens in the main process and is
// reached through window.sumiAPI (see preload.js).

import { icon } from './icons.js'

const LS_VISIBLE = 'ink-sidebar-visible'
const LS_WIDTH   = 'ink-sidebar-width'
const MIN_WIDTH  = 160
const MAX_WIDTH  = 480

const MARKDOWN_RE = /\.(md|markdown|txt)$/i

let tabsRef        = null
let rootPath       = null
let treeData       = null
let expandedPaths  = new Set()
let activeFilePath = null

// ── DOM helpers ───────────────────────────────────────────────────────────────

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function fileIcon(name) {
  return MARKDOWN_RE.test(name) ? icon('file', 14, 14) : icon('file', 14, 14)
}

// ── Tree rendering ────────────────────────────────────────────────────────────

function renderNode(node, container, depth) {
  const item = el('div', `tree-item tree-${node.type}`)
  item.style.setProperty('--depth', depth)
  item.dataset.path = node.path
  item.setAttribute('role', 'treeitem')
  item.title = node.path

  if (node.type === 'dir') {
    const expanded = expandedPaths.has(node.path)
    item.setAttribute('aria-expanded', String(expanded))

    const caret = el('span', 'tree-caret-wrap')
    caret.appendChild(icon('chevron', 10, 10))
    const iconEl = el('span', 'tree-icon')
    iconEl.appendChild(icon('folder', 14, 14))
    const name = el('span', 'tree-name', node.name)
    item.append(caret, iconEl, name)

    const children = el('div', 'tree-children')
    children.setAttribute('role', 'group')
    if (!expanded) children.classList.add('collapsed')

    item.addEventListener('click', () => {
      const isExpanded = expandedPaths.has(node.path)
      if (isExpanded) {
        expandedPaths.delete(node.path)
      } else {
        expandedPaths.add(node.path)
      }
      item.setAttribute('aria-expanded', String(!isExpanded))
      children.classList.toggle('collapsed', isExpanded)
    })

    container.append(item, children)
    for (const child of node.children || []) {
      renderNode(child, children, depth + 1)
    }
  } else {
    if (node.path === activeFilePath) item.classList.add('active')

    const spacer = el('span', 'tree-caret-wrap')
    const iconWrap = el('span', 'tree-icon')
    iconWrap.appendChild(fileIcon(node.name))
    const name = el('span', 'tree-name', node.name)
    item.append(spacer, iconWrap, name)

    item.addEventListener('click', () => openTreeFile(node))
    container.append(item)
  }
}

function render() {
  const tree     = document.getElementById('file-tree')
  const empty    = document.getElementById('sidebar-empty')
  const title    = document.getElementById('sidebar-title')
  const actions  = document.getElementById('sidebar-actions')
  if (!tree || !empty || !title) return

  tree.innerHTML = ''

  if (!treeData) {
    empty.classList.remove('hidden')
    tree.classList.add('hidden')
    actions?.classList.add('hidden')
    title.textContent = 'Explorer'
    title.title = ''
    return
  }

  empty.classList.add('hidden')
  tree.classList.remove('hidden')
  actions?.classList.remove('hidden')
  title.textContent = treeData.name
  title.title = rootPath

  const root = el('div', 'tree-root')
  root.setAttribute('role', 'tree')
  for (const child of treeData.children || []) {
    renderNode(child, root, 0)
  }
  tree.appendChild(root)
}

// ── File / folder actions ─────────────────────────────────────────────────────

async function openTreeFile(node) {
  if (!MARKDOWN_RE.test(node.name)) {
    flashStatus(`${node.name} is not a Markdown/Text file`)
    return
  }
  const result = await window.sumiAPI.readFile(node.path)
  if (!result || result.error) {
    flashStatus(`Could not open ${node.name}: ${result?.error || 'unknown error'}`)
    return
  }
  activeFilePath = node.path
  tabsRef.openFileInTab(result.filePath, result.content)
  markActiveItem()
}

async function openFolder() {
  const result = await window.sumiAPI.openFolder()
  if (!result) return
  if (result.error) {
    flashStatus(result.error)
    return
  }
  setFolder(result.rootPath, result.tree)
}

async function openFolderPath(folderPath) {
  const result = await window.sumiAPI.readTree(folderPath)
  if (!result || result.error) {
    flashStatus(`Could not open folder: ${result?.error || 'unknown error'}`)
    return
  }
  setFolder(result.rootPath, result.tree)
}

async function refresh() {
  if (!rootPath) return
  const result = await window.sumiAPI.readTree(rootPath)
  if (!result || result.error) {
    flashStatus('Folder no longer available')
    treeData = null
    rootPath = null
    render()
    return
  }
  treeData = result.tree
  render()
}

function setFolder(path, tree) {
  rootPath = path
  treeData = tree
  expandedPaths = new Set([path])
  setSidebarVisible(true)
  render()
}

// ── Active file highlight ─────────────────────────────────────────────────────

function markActiveItem() {
  document.querySelectorAll('.tree-item.active').forEach(el => el.classList.remove('active'))
  if (!activeFilePath) return
  const item = document.querySelector(`.tree-file[data-path="${CSS.escape(activeFilePath)}"]`)
  if (item) item.classList.add('active')
}

function setActiveFile(filePath) {
  activeFilePath = filePath
  markActiveItem()
}

// ── Status flash (reuses the status bar file area) ────────────────────────────

let flashTimer = null
function flashStatus(message) {
  const el = document.getElementById('status-file')
  if (!el) return
  el.textContent = message
  el.classList.add('flash')
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => {
    el.classList.remove('flash')
    document.dispatchEvent(new Event('status-file-refresh'))
    flashTimer = null
  }, 2500)
}

// ── Sidebar visibility & resize ───────────────────────────────────────────────

function setSidebarVisible(visible) {
  const sidebar = document.getElementById('sidebar')
  const resizer = document.getElementById('sidebar-resizer')
  if (!sidebar) return
  sidebar.classList.toggle('hidden', !visible)
  resizer?.classList.toggle('hidden', !visible)
  document.getElementById('btn-toggle-sidebar')?.classList.toggle('active', visible)
  localStorage.setItem(LS_VISIBLE, String(visible))
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar')
  setSidebarVisible(sidebar?.classList.contains('hidden'))
}

function setupResizer() {
  const resizer = document.getElementById('sidebar-resizer')
  const sidebar = document.getElementById('sidebar')
  if (!resizer || !sidebar) return

  const savedWidth = parseInt(localStorage.getItem(LS_WIDTH), 10)
  if (savedWidth) sidebar.style.width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, savedWidth)) + 'px'

  resizer.addEventListener('mousedown', (e) => {
    e.preventDefault()
    document.body.classList.add('resizing-sidebar')

    const onMove = (ev) => {
      const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, ev.clientX))
      sidebar.style.width = width + 'px'
    }
    const onUp = () => {
      document.body.classList.remove('resizing-sidebar')
      localStorage.setItem(LS_WIDTH, String(sidebar.getBoundingClientRect().width))
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  })
}

// ── Init ──────────────────────────────────────────────────────────────────────

export function initFileTree(tabs) {
  tabsRef = tabs

  // Restore persisted visibility
  const visible = localStorage.getItem(LS_VISIBLE) !== 'false'
  setSidebarVisible(visible)

  setupResizer()
  render()

  document.getElementById('btn-open-folder')?.addEventListener('click', openFolder)
  document.getElementById('btn-open-folder-side')?.addEventListener('click', openFolder)
  document.getElementById('btn-refresh-tree')?.addEventListener('click', refresh)
  document.getElementById('btn-collapse-tree')?.addEventListener('click', () => {
    expandedPaths = new Set(rootPath ? [rootPath] : [])
    render()
  })
  document.getElementById('btn-close-sidebar')?.addEventListener('click', () => setSidebarVisible(false))
  document.getElementById('btn-toggle-sidebar')?.addEventListener('click', toggleSidebar)

  // Highlight the tree item of the currently active tab
  document.addEventListener('active-tab-changed', (e) => {
    setActiveFile(e.detail?.filePath || null)
  })

  return { openFolder, openFolderPath, toggleSidebar, setActiveFile, refresh }
}
