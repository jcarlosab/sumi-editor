const THEMES     = ['dark', 'light', 'github', 'dracula', 'nord', 'edo']
const THEME_HREFS = {
  dark:   '../themes/dark.css',
  light:  '../themes/light.css',
  github: '../themes/github.css',
  dracula: '../themes/dracula.css',
  nord:   '../themes/nord.css',
  edo:    '../themes/edo.css'
}

export function initSettings(editor) {
  // ── Restore persisted prefs ──────────────────────────────────────────────
  const savedTheme      = localStorage.getItem('ink-theme')       || 'edo'
  const savedFontSize   = localStorage.getItem('ink-font-size')   || '15'
  const savedWidth      = localStorage.getItem('ink-width')       || '900'
  const savedFontFamily = localStorage.getItem('ink-font-family') || 'Consolas'
  const savedLineHeight = localStorage.getItem('ink-line-height') || '1.75'
  const savedBg         = localStorage.getItem('ink-background')  || 'dots'
  const savedLineNums   = localStorage.getItem('ink-line-numbers') !== 'false'
  const savedDebug      = localStorage.getItem('ink-debug') === 'true'

  applyTheme(savedTheme)
  applyFontSize(savedFontSize)
  applyWidth(savedWidth)
  applyFontFamily(savedFontFamily)
  applyLineHeight(savedLineHeight)
  applyBackground(savedBg)
  editor?.setLineNumbers(savedLineNums)

  // ── Font size slider ────────────────────────────────────────────────────
  const slider  = document.getElementById('font-size-slider')
  const sizeVal = document.getElementById('font-size-value')
  if (slider) {
    slider.value = savedFontSize
    if (sizeVal) sizeVal.textContent = savedFontSize + 'px'
    slider.addEventListener('input', () => {
      applyFontSize(slider.value)
      localStorage.setItem('ink-font-size', slider.value)
      if (sizeVal) sizeVal.textContent = slider.value + 'px'
    })
  }

  // ── Editor width radio ──────────────────────────────────────────────────
  document.querySelectorAll('input[name="editor-width"]').forEach(radio => {
    if (radio.value === savedWidth) radio.checked = true
    radio.addEventListener('change', () => {
      applyWidth(radio.value)
      localStorage.setItem('ink-width', radio.value)
    })
  })

  // ── Theme cards ──────────────────────────────────────────────────────────
  document.querySelectorAll('[data-theme]').forEach(btn => {
    if (btn.dataset.theme === savedTheme) btn.classList.add('active')
    btn.addEventListener('click', () => setTheme(btn.dataset.theme))
  })

  // ── Typography & layout controls ───────────────────────────────────────
  const fontSelect = document.getElementById('font-family-select')
  if (fontSelect) {
    fontSelect.value = savedFontFamily
    fontSelect.addEventListener('change', () => {
      applyFontFamily(fontSelect.value)
      localStorage.setItem('ink-font-family', fontSelect.value)
    })
  }

  const lineHeightSelect = document.getElementById('line-height-select')
  if (lineHeightSelect) {
    lineHeightSelect.value = savedLineHeight
    lineHeightSelect.addEventListener('change', () => {
      applyLineHeight(lineHeightSelect.value)
      localStorage.setItem('ink-line-height', lineHeightSelect.value)
    })
  }

  const bgSelect = document.getElementById('bg-select')
  if (bgSelect) {
    bgSelect.value = savedBg
    bgSelect.addEventListener('change', () => {
      applyBackground(bgSelect.value)
      localStorage.setItem('ink-background', bgSelect.value)
    })
  }

  const toggleLineNums = document.getElementById('toggle-line-numbers')
  if (toggleLineNums) {
    toggleLineNums.checked = savedLineNums
    toggleLineNums.addEventListener('change', () => {
      editor?.setLineNumbers(toggleLineNums.checked)
      localStorage.setItem('ink-line-numbers', toggleLineNums.checked)
    })
  }

  // ── Settings panel open/close ─────────────────────────────────────────
  const panel   = document.getElementById('settings-panel')
  const overlay = document.getElementById('settings-overlay')
  const closeBtn = document.getElementById('btn-close-settings')

  document.getElementById('btn-settings')?.addEventListener('click', () => {
    panel?.classList.toggle('open')
    overlay?.classList.toggle('hidden')
  })
  closeBtn?.addEventListener('click', closePanel)
  overlay?.addEventListener('click', closePanel)

  function closePanel() {
    panel?.classList.remove('open')
    overlay?.classList.add('hidden')
  }

  // ── Public API ────────────────────────────────────────────────────────────
  function setTheme(name) {
    applyTheme(name)
    localStorage.setItem('ink-theme', name)
    document.querySelectorAll('[data-theme]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.theme === name)
    })
  }

  function toggleTheme() {
    const current = localStorage.getItem('ink-theme') || 'edo'
    const next    = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length]
    setTheme(next)
  }

  return { setTheme, toggleTheme }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function applyTheme(name) {
  const link = document.getElementById('theme-link')
  if (link) link.href = THEME_HREFS[name] || THEME_HREFS.dark
  document.documentElement.dataset.theme = name
}

function applyFontSize(size) {
  document.documentElement.style.setProperty('--editor-font-size', size + 'px')
}

function applyWidth(width) {
  const val = width === 'none' ? '100%' : width + 'px'
  document.documentElement.style.setProperty('--editor-max-width', val)
}

function applyFontFamily(font) {
  const systemFonts = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
  const val = font === 'system' ? systemFonts : font
  document.documentElement.style.setProperty('--font-mono', val)
}

function applyLineHeight(height) {
  document.documentElement.style.setProperty('--editor-line-height', height)
}

function applyBackground(bg) {
  const mount = document.getElementById('editor-mount')
  if (mount) mount.dataset.bg = bg
}
