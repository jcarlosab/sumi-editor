export function initFileManager(editor, tabs) {

  async function openFile() {
    openResult(await window.sumiAPI.openFile())
  }

  async function openFilePath(filePath) {
    openResult(await window.sumiAPI.readFile(filePath))
  }

  function openResult(result) {
    if (!result) return
    if (result.error) {
      alert('Could not open file: ' + result.error)
      return
    }
    tabs.openFileInTab(result.filePath, result.content)
  }

  async function saveCurrentFile() {
    const tab = tabs.getActiveTab()
    if (!tab) return

    const content = editor.getContent()

    if (tab.filePath) {
      const res = await window.sumiAPI.saveFile(tab.filePath, content)
      if (res?.success) {
        tabs.clearDirty(tab.id)
        flashSaved()
      } else {
        alert('Save failed: ' + (res?.error || 'unknown error'))
      }
    } else {
      await saveCurrentFileAs()
    }
  }

  async function saveCurrentFileAs() {
    const tab = tabs.getActiveTab()
    if (!tab) return

    const content = editor.getContent()
    // Prefer the existing path as the dialog default; otherwise derive a clean
    // name from the tab title without duplicating the extension.
    const defaultName = tab.filePath || `${tab.title.replace(/\.(md|markdown|txt)$/i, '')}.md`
    const result  = await window.sumiAPI.saveFileAs(content, defaultName)
    if (!result) return
    if (result.error) {
      alert('Save failed: ' + result.error)
      return
    }

    tab.filePath = result.filePath
    try {
      tab.title = decodeURIComponent(result.filePath.replace(/\\/g, '/').split('/').pop())
    } catch {
      tab.title = result.filePath.replace(/\\/g, '/').split('/').pop()
    }
    tabs.clearDirty(tab.id)
    flashSaved()
  }

  let flashSavedTimer = null
  let savedFilePath = null
  function flashSaved() {
    const el = document.getElementById('status-file')
    if (!el) return
    const tab = tabs.getActiveTab()
    savedFilePath = tab?.filePath || null
    el.textContent = savedFilePath ? `${savedFilePath}  ✓ Saved` : '✓ Saved'
    el.style.color = 'var(--accent-success, #3fb950)'
    if (flashSavedTimer) clearTimeout(flashSavedTimer)
    flashSavedTimer = setTimeout(() => {
      el.textContent = savedFilePath || ''
      el.style.color = ''
      flashSavedTimer = null
      savedFilePath = null
    }, 1800)
  }

  return { openFile, openFilePath, saveCurrentFile, saveCurrentFileAs }
}
