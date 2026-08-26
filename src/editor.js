import {
  EditorView,
  keymap,
  highlightActiveLine,
  drawSelection,
  highlightSpecialChars,
  lineNumbers,
  highlightActiveLineGutter,
  rectangularSelection,
  crosshairCursor,
  ViewPlugin,
  Decoration
} from '@codemirror/view'
import { EditorState, Compartment, Prec } from '@codemirror/state'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import {
  history,
  defaultKeymap,
  historyKeymap,
  indentWithTab
} from '@codemirror/commands'
import {
  syntaxHighlighting,
  bracketMatching,
  indentOnInput,
  HighlightStyle,
  syntaxTree
} from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { codeBlockUI } from './codeBlockUI.js'

// ── Custom markdown extension: ==highlight== syntax ─────────────────────────
const HighlightDelimiter = { resolve: "Highlight", mark: "HighlightMark" }

const highlightExtension = {
  defineNodes: [
    { name: "Highlight", style: { tag: tags.monospace } },
    { name: "HighlightMark" }
  ],
  parseInline: [{
    name: "Highlight",
    parse(cx, next, pos) {
      if (next !== 61 || cx.char(pos + 1) !== 61) return -1
      return cx.addDelimiter(HighlightDelimiter, pos, pos + 2, true, true)
    }
  }]
}

// ── Compartments for live reconfiguration ─────────────────────────────────────
const lineNumCompartment = new Compartment()

// ── Fenced code block: Enter on an empty last line exits the block ───────────
// Inside a ``` fence, Enter normally just adds another line inside the block,
// leaving no way to continue writing after it. Convention (Obsidian/Typora):
// pressing Enter on an empty line right before the closing fence removes that
// line and lands the cursor on a fresh line below the block.
const fencedCodeExitKeymap = Prec.high(keymap.of([{
  key: 'Enter',
  run(view) {
    const { state } = view
    const sel = state.selection.main
    if (!sel.empty) return false

    const line = state.doc.lineAt(sel.head)
    if (line.text.trim() !== '') return false

    // Find the enclosing FencedCode node
    let node = syntaxTree(state).resolveInner(sel.head, 0)
    while (node && node.name !== 'FencedCode') node = node.parent
    if (!node) return false

    const closingLine = state.doc.lineAt(node.to)
    // Only when the empty line is the last content line before the closing fence
    // (also guarantees the fence is closed and line.from > 0)
    if (line.number !== closingLine.number - 1) return false

    // Delete the empty line (including its preceding newline)
    const delFrom = line.from - 1
    const shift = line.to - delFrom

    // If a blank line already follows the block, reuse it instead of adding one
    const nextLine = closingLine.number < state.doc.lines
      ? state.doc.line(closingLine.number + 1)
      : null

    if (nextLine && nextLine.text.trim() === '') {
      view.dispatch({
        changes: { from: delFrom, to: line.to, insert: '' },
        selection: { anchor: nextLine.from - shift }
      })
    } else {
      const newClosingTo = closingLine.to - shift
      view.dispatch({
        changes: [
          { from: delFrom, to: line.to, insert: '' },
          { from: closingLine.to, insert: '\n' }
        ],
        selection: { anchor: newClosingTo + 1 }
      })
    }
    return true
  }
}]))

// ── Markdown-aware syntax highlighting ────────────────────────────────────────
const markdownHighlight = HighlightStyle.define([
  { tag: tags.strong,   fontWeight: 'bold',   color: 'var(--syntax-strong)' },
  { tag: tags.emphasis, fontStyle: 'italic',  color: 'var(--syntax-em)' },
  { tag: tags.strikethrough, textDecoration: 'line-through', opacity: '0.7' },
  { tag: tags.link,     color: 'var(--syntax-link)',    textDecoration: 'underline' },
  { tag: tags.url,      color: 'var(--syntax-link)',    opacity: '0.75' },
  { tag: tags.monospace, fontFamily: 'var(--font-mono)', color: 'var(--syntax-code)' },
  { tag: tags.processingInstruction, color: 'var(--syntax-code)' },
  { tag: tags.contentSeparator, color: 'var(--syntax-meta)', opacity: '0.5' },
  { tag: tags.keyword,  color: 'var(--syntax-keyword)' },
  { tag: tags.comment,  color: 'var(--syntax-comment)', fontStyle: 'italic' },
  { tag: tags.meta,     color: 'var(--syntax-meta)', opacity: '0.7' },
  { tag: tags.string,   color: 'var(--syntax-string)' },
  { tag: tags.punctuation, color: 'var(--syntax-punctuation)', opacity: '0.6' },
])

// ── Editor theme (structural, not colours) ────────────────────────────────────
const editorBaseTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontFamily: 'var(--font-mono)',
    fontSize: 'var(--editor-font-size, 15px)',
    backgroundColor: 'transparent'
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'var(--font-mono)',
    lineHeight: 'var(--editor-line-height, 1.75)'
  },
  '.cm-content': {
    caretColor: 'var(--accent)',
    padding: '24px 0',
    maxWidth: 'var(--editor-max-width, 900px)',
    margin: '0 auto'
  },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '.cm-selectionBackground, ::selection': { backgroundColor: 'var(--selection-bg)' },
  '.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--selection-bg)' },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    color: 'var(--gutter-fg)',
    border: 'none',
    minWidth: '48px'
  },
  '.cm-activeLineGutter': { backgroundColor: 'var(--active-line-bg)' },
  '.cm-activeLine':       { backgroundColor: 'var(--active-line-bg)' },
  '.cm-line': { padding: '0 48px 0 0' },
  '.cm-matchingBracket': { color: 'var(--accent)', fontWeight: 'bold' },
})


// ── Heading line decorations ──────────────────────────────────────────────────
const HEADING_LINE_DECOS = {
  ATXHeading1: Decoration.line({ class: "cm-heading-1" }),
  ATXHeading2: Decoration.line({ class: "cm-heading-2" }),
  ATXHeading3: Decoration.line({ class: "cm-heading-3" }),
  ATXHeading4: Decoration.line({ class: "cm-heading-4" }),
  ATXHeading5: Decoration.line({ class: "cm-heading-5" }),
  ATXHeading6: Decoration.line({ class: "cm-heading-6" }),
  SetextHeading1: Decoration.line({ class: "cm-heading-1" }),
  SetextHeading2: Decoration.line({ class: "cm-heading-2" }),
}

const headingLinePlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.decorations = this.buildDecorations(view)
  }
  update(update) {
    if (update.docChanged) {
      this.decorations = this.buildDecorations(update.view)
    }
  }
  buildDecorations(view) {
    const ranges = []
    const tree = syntaxTree(view.state)
    const doc = view.state.doc
    const decoratedLines = new Set()
    for (const { from, to } of view.visibleRanges) {
      tree.iterate({
        from, to,
        enter: (node) => {
          const deco = HEADING_LINE_DECOS[node.name]
          if (deco) {
            const line = doc.lineAt(node.from)
            if (!decoratedLines.has(line.number)) {
              ranges.push(deco.range(line.from))
              decoratedLines.add(line.number)
            }
          }
        }
      })
    }
    return Decoration.set(ranges, true)
  }
}, {
  decorations: v => v.decorations
})

// ── Build base extensions (shared across all states) ─────────────────────────
function buildExtensions(onChangeCb) {
  return [
    lineNumCompartment.of(lineNumbers()),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    drawSelection(),
    rectangularSelection(),
    crosshairCursor(),
    indentOnInput(),
    bracketMatching(),
    highlightActiveLine(),
    syntaxHighlighting(markdownHighlight),
    markdown({ base: markdownLanguage, codeLanguages: languages, addKeymap: true, extensions: [highlightExtension] }),
    EditorView.lineWrapping,
    keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
    fencedCodeExitKeymap,
    editorBaseTheme,
    codeBlockUI,
    headingLinePlugin,
    EditorView.updateListener.of((update) => {
      // Dirty tracking
      if (update.docChanged && onChangeCb) onChangeCb()
      // Word/line count
      if (update.docChanged || update.selectionSet) updateStatusBar(update.state)
      // Floating toolbar
      if (update.selectionSet) handleSelectionChange(update.view, update.state)
    })
  ]
}

function updateStatusBar(state) {
  const text = state.doc.toString()
  const words = text.trim() === '' ? 0 : text.trim().split(/\s+/).length
  const lines = state.doc.lines
  const wordsEl = document.getElementById('status-words')
  const linesEl = document.getElementById('status-lines')
  if (wordsEl) wordsEl.textContent = `${words} word${words !== 1 ? 's' : ''}`
  if (linesEl) linesEl.textContent = `${lines} line${lines !== 1 ? 's' : ''}`
}

function handleSelectionChange(view, state) {
  const { from, to } = state.selection.main
  const toolbar = document.getElementById('floating-toolbar')
  if (!toolbar) return
  toolbar.classList.remove('visible')
  if (from === to) return
  try {
    const coords = view.coordsAtPos(from)
    if (!coords) return
    const editorRect = view.dom.getBoundingClientRect()
    const left = Math.max(0, coords.left - editorRect.left)
    const top = coords.top - editorRect.top - 52
    toolbar.style.left = left + 'px'
    toolbar.style.top = Math.max(4, top) + 'px'
    toolbar.classList.add('visible')
  } catch (_) { /* coords not available */ }
}

// ── Public API ────────────────────────────────────────────────────────────────
export function initEditor(mountEl) {
  let onChangeCb = null

  const extensions = buildExtensions(() => { if (onChangeCb) onChangeCb() })

  const startContent = '# Welcome to Sumi 🦑\n\nStart writing your **Markdown** here.\n\n- Open a file with `Ctrl+O`\n- Open a folder with `Ctrl+Shift+O`\n- Save with `Ctrl+S`\n- New tab with `Ctrl+N`\n'

  const view = new EditorView({
    state: EditorState.create({ doc: startContent, extensions }),
    parent: mountEl
  })

  // Initial word/line count for the welcome document
  updateStatusBar(view.state)

  function createState(content = '') {
    return EditorState.create({ doc: content, extensions: buildExtensions(() => { if (onChangeCb) onChangeCb() }) })
  }

  function getContent() { return view.state.doc.toString() }

  function loadState(state) {
    view.setState(state)
    updateStatusBar(view.state)
  }

  function getScrollTop()      { return view.scrollDOM.scrollTop }
  function setScrollTop(val)   { view.scrollDOM.scrollTop = val }
  function onChange(cb)        { onChangeCb = cb }

  function setLineNumbers(visible) {
    view.dispatch({
      effects: lineNumCompartment.reconfigure(visible ? lineNumbers() : [])
    })
  }

  return { view, createState, getContent, loadState, getScrollTop, setScrollTop, onChange, setLineNumbers }
}
