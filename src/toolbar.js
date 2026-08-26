import { EditorSelection } from '@codemirror/state'
import { icon } from './icons.js'

// ── Core text manipulation helpers ────────────────────────────────────────────

function insertOrWrap(view, prefix, suffix, placeholder = 'text') {
  const { from, to } = view.state.selection.main
  const selected = view.state.sliceDoc(from, to)
  if (selected.length > 0) {
    if (selected.startsWith(prefix) && selected.endsWith(suffix)) {
      const inner = selected.slice(prefix.length, selected.length - suffix.length)
      const end = from + inner.length
      view.dispatch({
        changes: { from, to, insert: inner },
        selection: EditorSelection.cursor(end)
      })
    } else {
      const insert = `${prefix}${selected}${suffix}`
      const end = from + insert.length
      view.dispatch({
        changes: { from, to, insert },
        selection: EditorSelection.cursor(end)
      })
    }
  } else {
    const insert = `${prefix}${placeholder}${suffix}`
    const cursorPos = from + prefix.length
    view.dispatch({
      changes: { from, insert },
      selection: EditorSelection.cursor(cursorPos)
    })
  }
  view.focus()
}

function toggleLinePrefix(view, prefix) {
  const { from, to } = view.state.selection.main
  const fromLine = view.state.doc.lineAt(from)
  const toLine   = view.state.doc.lineAt(to)
  const changes  = []
  for (let n = fromLine.number; n <= toLine.number; n++) {
    const line = view.state.doc.line(n)
    if (line.text.startsWith(prefix)) {
      changes.push({ from: line.from, to: line.from + prefix.length, insert: '' })
    } else {
      changes.push({ from: line.from, insert: prefix })
    }
  }
  // Check if toLine is removing or adding the prefix
  const toLineText = view.state.doc.lineAt(to).text
  const removing = toLineText.startsWith(prefix)
  // Net shift from changes before toLine
  let shift = 0
  for (const c of changes) {
    if (c.from < toLine.from) {
      shift += (c.insert?.length || 0) - ((c.to ?? c.from) - c.from)
    }
  }
  // Cursor at end of modified line content
  const lineDelta = removing ? -prefix.length : prefix.length
  const cursor = toLine.to + shift + lineDelta
  view.dispatch({
    changes,
    selection: EditorSelection.cursor(cursor)
  })
  view.focus()
}

function setHeading(view, level) {
  const prefix = '#'.repeat(level) + ' '
  const { from } = view.state.selection.main
  const line = view.state.doc.lineAt(from)
  const clean = line.text.replace(/^#{1,6}\s*/, '')
  const insert = line.text.startsWith(prefix) ? clean : prefix + clean
  view.dispatch({
    changes: { from: line.from, to: line.to, insert },
    selection: EditorSelection.cursor(line.from + insert.length)
  })
  view.focus()
}

function insertLink(view) {
  const { from, to } = view.state.selection.main
  const selected = view.state.sliceDoc(from, to)
  const insert = selected.length > 0 ? `[${selected}](url)` : '[link text](url)'
  view.dispatch({
    changes: { from, to, insert },
    selection: EditorSelection.cursor(from + insert.length)
  })
  view.focus()
}

function insertCodeBlock(view) {
  const { from, to } = view.state.selection.main
  const selected = view.state.sliceDoc(from, to)
  const code = selected.length > 0 ? selected : '// your code here'
  // Ensure there is always a line after the closing fence to escape to
  const atDocEnd = to === view.state.doc.length
  const insert = `\`\`\`\n${code}\n\`\`\`${atDocEnd ? '\n' : ''}`
  const cursorPos = from + 4 // just after ```\n
  view.dispatch({
    changes: { from, to, insert },
    selection: EditorSelection.cursor(cursorPos)
  })
  view.focus()
}

function insertTable(view) {
  const sel = view.state.selection.main
  const line = view.state.doc.lineAt(sel.from)
  const nl = line.text.length > 0 ? '\n' : ''
  const col = '          '.slice(0, 12)
  const sep = '----------'
  const table = `${nl}| ${col} | ${col} | ${col} |\n| ${sep} | ${sep} | ${sep} |\n| ${col} | ${col} | ${col} |\n`
  view.dispatch({
    changes: { from: line.to, insert: table },
    selection: EditorSelection.cursor(line.to + table.length)
  })
  view.focus()
}

function insertHR(view) {
  const { from } = view.state.selection.main
  const line = view.state.doc.lineAt(from)
  const insert = '\n\n---\n'
  view.dispatch({
    changes: { from: line.to, insert },
    selection: EditorSelection.cursor(line.to + insert.length)
  })
  view.focus()
}

function insertTaskList(view) {
  const { from, to } = view.state.selection.main
  const fromLine = view.state.doc.lineAt(from)
  const toLine = view.state.doc.lineAt(to)
  const changes = []
  for (let n = fromLine.number; n <= toLine.number; n++) {
    const line = view.state.doc.line(n)
    if (line.text.startsWith('- [ ] ') || line.text.startsWith('- [x] ')) {
      changes.push({ from: line.from, to: line.from + 6, insert: '' })
    } else if (line.text.startsWith('- ')) {
      changes.push({ from: line.from + 2, insert: '[ ] ' })
    } else {
      changes.push({ from: line.from, insert: '- [ ] ' })
    }
  }
  const toLineText = view.state.doc.lineAt(to).text
  const removing = toLineText.startsWith('- [ ] ') || toLineText.startsWith('- [x] ')
  let shift = 0
  for (const c of changes) {
    if (c.from < toLine.from) {
      shift += (c.insert?.length || 0) - ((c.to ?? c.from) - c.from)
    }
  }
  let lineDelta
  if (removing) {
    lineDelta = -6
  } else if (toLineText.startsWith('- ')) {
    lineDelta = 4  // inserting '[ ] ' (4 chars) after '- '
  } else {
    lineDelta = 6  // inserting '- [ ] ' (6 chars)
  }
  view.dispatch({
    changes,
    selection: EditorSelection.cursor(toLine.to + shift + lineDelta)
  })
  view.focus()
}

// ── SVG Icons ─────────────────────────────────────────────────────────────────

function makeBtn(iconNode, title, action) {
  const btn = document.createElement('button')
  btn.className = 'toolbar-btn'
  btn.title = title
  if (iconNode) btn.appendChild(iconNode)
  btn.addEventListener('mousedown', (e) => {
    e.preventDefault()
    action()
  })
  return btn
}

function makeSep() {
  const s = document.createElement('span')
  s.className = 'toolbar-sep'
  return s
}

function makeHeadingSelect(view) {
  const select = document.createElement('select')
  select.className = 'toolbar-heading-select'
  select.title = 'Heading level'
  const opts = [['—', 0], ['H1', 1], ['H2', 2], ['H3', 3], ['H4', 4], ['H5', 5], ['H6', 6]]
  opts.forEach(([label, level]) => {
    const o = document.createElement('option')
    o.value = level
    o.textContent = label
    select.appendChild(o)
  })
  select.addEventListener('change', () => {
    const level = parseInt(select.value)
    if (level > 0) setHeading(view, level)
    select.value = 0
    view.focus()
  })
  return select
}

// ── Floating toolbar (appears on text selection) ──────────────────────────────
function setupFloatingToolbar(view) {
  const toolbar = document.getElementById('floating-toolbar')
  if (!toolbar) return

  const items = [
    makeBtn(icon('bold', 14, 14),       'Bold (Ctrl+B)',     () => insertOrWrap(view, '**', '**', 'bold text')),
    makeBtn(icon('italic', 14, 14),     'Italic (Ctrl+I)',   () => insertOrWrap(view, '*', '*', 'italic text')),
    makeBtn(icon('strikethrough', 14, 14), 'Strikethrough',   () => insertOrWrap(view, '~~', '~~', 'text')),
    makeBtn(icon('code', 14, 14),       'Inline code (Ctrl+`)', () => insertOrWrap(view, '`', '`', 'code')),
    makeBtn(icon('highlight', 14, 14),  'Highlight',         () => insertOrWrap(view, '==', '==', 'highlighted')),
    makeSep(),
    makeHeadingSelect(view),
    makeSep(),
    makeBtn(icon('link', 14, 14),       'Link (Ctrl+K)',     () => insertLink(view)),
  ]
  items.forEach(el => toolbar.appendChild(el))
}

// ── Block toolbar (always visible) ───────────────────────────────────────────
function setupBlockToolbar(view) {
  const toolbar = document.getElementById('block-toolbar')
  if (!toolbar) return

  const items = [
    makeBtn(icon('bold', 14, 14),        'Bold (Ctrl+B)',       () => insertOrWrap(view, '**', '**', 'bold text')),
    makeBtn(icon('italic', 14, 14),      'Italic (Ctrl+I)',     () => insertOrWrap(view, '*', '*', 'italic text')),
    makeBtn(icon('strikethrough', 14, 14), 'Strikethrough',     () => insertOrWrap(view, '~~', '~~', 'text')),
    makeBtn(icon('code', 14, 14),        'Inline code',         () => insertOrWrap(view, '`', '`', 'code')),
    makeSep(),
    makeBtn(icon('list-bulleted', 14, 14), 'Unordered list',    () => toggleLinePrefix(view, '- ')),
    makeBtn(icon('list-numbered', 14, 14), 'Ordered list',      () => toggleLinePrefix(view, '1. ')),
    makeBtn(icon('checkbox', 14, 14),    'Task list',           () => insertTaskList(view)),
    makeBtn(icon('quote', 14, 14),       'Blockquote',          () => toggleLinePrefix(view, '> ')),
    makeSep(),
    makeBtn(icon('code', 14, 14),        'Code block',          () => insertCodeBlock(view)),
    makeBtn(icon('table', 14, 14),       'Insert table',        () => insertTable(view)),
    makeSep(),
    makeBtn(icon('link', 14, 14),        'Insert link',         () => insertLink(view)),
  ]
  items.forEach(el => toolbar.appendChild(el))
}

// ── Keyboard shortcut wiring ──────────────────────────────────────────────────
function wireKeyboardShortcuts(view) {
  document.addEventListener('keydown', (e) => {
    if (!e.ctrlKey && !e.metaKey) return
    // These only fire when the editor is focused
    if (!view.hasFocus) return
    switch (e.key) {
      case 'b': e.preventDefault(); insertOrWrap(view, '**', '**', 'bold text'); break
      case 'i': e.preventDefault(); insertOrWrap(view, '*', '*', 'italic text'); break
      case 'k': e.preventDefault(); insertLink(view); break
      case '`': e.preventDefault(); insertOrWrap(view, '`', '`', 'code'); break
      case 'K': if (e.shiftKey) { e.preventDefault(); insertCodeBlock(view) } break
    }
  })
}

// ── Entry point ───────────────────────────────────────────────────────────────
export function initToolbar(editor) {
  setupFloatingToolbar(editor.view)
  setupBlockToolbar(editor.view)
  wireKeyboardShortcuts(editor.view)
}
