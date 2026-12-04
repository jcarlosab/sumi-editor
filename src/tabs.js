// ── Tab state ─────────────────────────────────────────────────────────────────
let tabs = []
let activeTabId = null
let tabCounter  = 0
let editorRef   = null

function getFileName(filePath) {
  if (!filePath) return 'Untitled'
  try {
    return decodeURIComponent(filePath.replace(/\\/g, '/').split('/').pop())
  } catch {
    return filePath.replace(/\\/g, '/').split('/').pop()
  }
}

// ── Tab operations ────────────────────────────────────────────────────────────

function focusEditor() {
  requestAnimationFrame(() => {
    setTimeout(() => {
      if (editorRef?.view) editorRef.view.focus()
    }, 50)
  })
}

function saveCurrentTabContent() {
  if (activeTabId === null) return
  const tab = tabs.find(t => t.id === activeTabId)
  if (tab) {
    tab.content   = editorRef.getContent()
    tab.scrollTop = editorRef.getScrollTop()
  }
}

export function openNewTab(title = 'Untitled', content = '') {
  saveCurrentTabContent()

  const id = ++tabCounter
  const tab = { id, title, filePath: null, content, dirty: false, scrollTop: 0 }
  tabs.push(tab)
  activateTab(id)

  editorRef.loadState(editorRef.createState(content))
  tab.dirty = false // Reset dirty because createState might trigger onChange

  requestAnimationFrame(() => editorRef.setScrollTop(0))
  focusEditor()
  renderTabBar()
  return tab
}

export function openFileInTab(filePath, content, forceTitle = null) {
  // Already open? just switch (ignore null paths for matching)
  const existing = tabs.find(t => t.filePath === filePath && filePath !== null)
  if (existing) { switchTab(existing.id); return existing }

  // Reuse a pristine untitled tab if possible (empty or untouched welcome tab)
  const currentTab = tabs.find(t => t.id === activeTabId)
  if (currentTab && !currentTab.filePath && !currentTab.dirty) {
    currentTab.filePath = filePath
    currentTab.title    = forceTitle || getFileName(filePath)
    currentTab.content  = content
    currentTab.dirty    = false

    editorRef.loadState(editorRef.createState(content))
    currentTab.dirty = false

    requestAnimationFrame(() => editorRef.setScrollTop(0))
    focusEditor()
    updateStatusFile(filePath)
    renderTabBar()
    return currentTab
  }

  saveCurrentTabContent()

  const id  = ++tabCounter
  const tab = { id, title: forceTitle || getFileName(filePath), filePath, content, dirty: false, scrollTop: 0 }
  tabs.push(tab)
  activateTab(id)
  
  editorRef.loadState(editorRef.createState(content))
  tab.dirty = false
  
  requestAnimationFrame(() => editorRef.setScrollTop(0))
  focusEditor()
  renderTabBar()
  return tab
}

function switchTab(id) {
  if (id === activeTabId) return
  saveCurrentTabContent()
  const tab = tabs.find(t => t.id === id)
  if (!tab) return
  activateTab(id)
  
  const wasDirty = tab.dirty
  editorRef.loadState(editorRef.createState(tab.content))
  tab.dirty = wasDirty
  
  requestAnimationFrame(() => editorRef.setScrollTop(tab.scrollTop))
  focusEditor()
  renderTabBar()
}

function activateTab(id) {
  activeTabId = id
  const tab = tabs.find(t => t.id === id)
  updateStatusFile(tab?.filePath || null)
  updateWindowTitle()
  document.dispatchEvent(new CustomEvent('active-tab-changed', {
    detail: { filePath: tab?.filePath || null }
  }))
}

async function closeTab(id) {
  const tab = tabs.find(t => t.id === id)
  if (!tab) return

  if (tab.dirty) {
    const ok = await window.sumiAPI.confirm(`"${tab.title}" has unsaved changes. Close anyway?`)
    if (!ok) return
  }

  const index = tabs.findIndex(t => t.id === id)
  tabs.splice(index, 1)

  if (tabs.length === 0) { openNewTab(); return }

  if (activeTabId === id) {
    activeTabId = null
    const next = tabs[Math.min(index, tabs.length - 1)]
    switchTab(next.id)
  } else {
    renderTabBar()
  }
}

export function markDirty(id) {
  const tab = tabs.find(t => t.id === id)
  if (tab && !tab.dirty) { tab.dirty = true; renderTabBar() }
}

export function clearDirty(id) {
  const tab = tabs.find(t => t.id === id)
  if (tab) { tab.dirty = false; renderTabBar() }
}

export function getActiveTab() {
  return tabs.find(t => t.id === activeTabId) || null
}

// ── Render ────────────────────────────────────────────────────────────────────

function updateStatusFile(filePath) {
  const el = document.getElementById('status-file')
  if (el) el.textContent = filePath || ''
}

function updateWindowTitle() {
  const tab = getActiveTab()
  document.title = tab
    ? `${tab.dirty ? '● ' : ''}${tab.title} — Sumi`
    : 'Sumi — Markdown Editor'
  window.sumiAPI.setTitle?.(document.title)
}

// fileManager's "✓ Saved" flash temporarily replaces the path; restore it after
document.addEventListener('status-file-refresh', () => {
  updateStatusFile(getActiveTab()?.filePath || null)
})

function renderTabBar() {
  const bar = document.getElementById('tab-bar')
  if (!bar) return

  // Remove old tab elements, keep the + button
  bar.querySelectorAll('.tab-item').forEach(el => el.remove())
  const newBtn = document.getElementById('btn-new-tab')

  tabs.forEach(tab => {
    const el = document.createElement('div')
    el.className  = `tab-item${tab.id === activeTabId ? ' active' : ''}`
    el.dataset.id = tab.id
    el.title = tab.filePath || tab.title

    const dirty = document.createElement('span')
    dirty.className   = `tab-dirty${tab.dirty ? ' visible' : ''}`
    dirty.textContent = '●'

    const title = document.createElement('span')
    title.className   = 'tab-title'
    title.textContent = tab.title

    const close = document.createElement('button')
    close.className   = 'tab-close'
    close.innerHTML   = '×'
    close.title       = 'Close tab'
    close.addEventListener('click', (e) => { e.stopPropagation(); closeTab(tab.id) })

    el.append(dirty, title, close)
    el.addEventListener('click', () => switchTab(tab.id))

    // Middle-click to close
    el.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); closeTab(tab.id) } })

    if (newBtn) bar.insertBefore(el, newBtn)
    else bar.appendChild(el)
  })

  updateWindowTitle()
}

// ── Init ──────────────────────────────────────────────────────────────────────

export function initTabs(editor) {
  editorRef = editor

  // Track dirty state via editor onChange
  editor.onChange(() => { if (activeTabId !== null) markDirty(activeTabId) })

  // New-tab button
  document.getElementById('btn-new-tab')?.addEventListener('click', () => openNewTab())

  // Open initial tab, adopting the editor's welcome content instead of wiping it
  openNewTab('Untitled', editorRef.getContent())

  return { openNewTab, openFileInTab, clearDirty, getActiveTab }
}
