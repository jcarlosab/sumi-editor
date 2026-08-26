import { ViewPlugin, Decoration, WidgetType } from "@codemirror/view"
import { syntaxTree } from "@codemirror/language"
import { icon } from "./icons.js"

const codeLineDeco = Decoration.line({ class: "cm-code-line" })

const LANGUAGES = [
  { value: "", label: "Plain Text" },
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "json", label: "JSON" },
  { value: "markdown", label: "Markdown" },
  { value: "rust", label: "Rust" },
  { value: "go", label: "Go" },
  { value: "c", label: "C" },
  { value: "cpp", label: "C++" },
  { value: "java", label: "Java" },
  { value: "sql", label: "SQL" },
  { value: "bash", label: "Bash" },
]

class CodeBlockToolbarWidget extends WidgetType {
  constructor(currentLang, infoStart, infoEnd, codeFrom, codeTo) {
    super()
    this.currentLang = currentLang
    this.infoStart = infoStart
    this.infoEnd = infoEnd
    this.codeFrom = codeFrom
    this.codeTo = codeTo
  }

  eq(other) {
    return this.currentLang === other.currentLang
      && this.infoStart === other.infoStart
      && this.infoEnd === other.infoEnd
      && this.codeFrom === other.codeFrom
      && this.codeTo === other.codeTo
  }

  toDOM(view) {
    const wrap = document.createElement("span")
    wrap.className = "cm-codeblock-toolbar"

    const select = document.createElement("select")
    select.className = "cm-lang-select"
    select.title = "Code language"

    let found = false
    LANGUAGES.forEach(lang => {
      const option = document.createElement("option")
      option.value = lang.value
      option.textContent = lang.label
      if (lang.value === this.currentLang) {
        option.selected = true
        found = true
      }
      select.appendChild(option)
    })

    if (!found && this.currentLang) {
      const option = document.createElement("option")
      option.value = this.currentLang
      option.textContent = this.currentLang
      option.selected = true
      select.prepend(option)
    }

    select.addEventListener("mousedown", e => e.stopPropagation())
    select.addEventListener("change", (e) => {
      const newLang = e.target.value
      if (this.infoStart !== -1) {
        view.dispatch({
          changes: { from: this.infoStart, to: this.infoEnd, insert: newLang }
        })
      } else if (newLang) {
        view.dispatch({
          changes: { from: this.codeFrom, insert: newLang }
        })
      }
    })

    const copyBtn = document.createElement("button")
    copyBtn.className = "cm-codeblock-copy"
    copyBtn.title = "Copy code"
    copyBtn.appendChild(icon("copy", 11, 11))
    copyBtn.addEventListener("mousedown", e => e.stopPropagation())
    copyBtn.addEventListener("click", async (e) => {
      e.preventDefault()
      e.stopPropagation()
      const text = view.state.doc.sliceString(this.codeFrom, this.codeTo)
      try {
        await navigator.clipboard.writeText(text)
        copyBtn.classList.add("copied")
        copyBtn.textContent = ''
        copyBtn.appendChild(icon("checkbox", 11, 11))
        setTimeout(() => {
          copyBtn.classList.remove("copied")
          copyBtn.textContent = ''
          copyBtn.appendChild(icon("copy", 11, 11))
        }, 1500)
      } catch {}
    })

    wrap.appendChild(select)
    wrap.appendChild(copyBtn)
    return wrap
  }
}

export const codeBlockUI = ViewPlugin.fromClass(class {
  constructor(view) {
    this.widgetCache = new Map()
    this.decorations = this.buildDecorations(view)
  }

  update(update) {
    if (update.docChanged || update.viewportChanged) {
      this.decorations = this.buildDecorations(update.view)
    }
  }

  buildDecorations(view) {
    const ranges = []
    const tree = syntaxTree(view.state)
    const decoratedLines = new Set()
    const usedKeys = new Set()

    for (let {from, to} of view.visibleRanges) {
      tree.iterate({
        from, to,
        enter: (node) => {
          if (node.name !== "FencedCode") return

          const startLine = view.state.doc.lineAt(node.from).number
          const endLine = view.state.doc.lineAt(node.to).number
          for (let i = startLine; i <= endLine; i++) {
            if (!decoratedLines.has(i)) {
              ranges.push(codeLineDeco.range(view.state.doc.line(i).from))
              decoratedLines.add(i)
            }
          }

          let codeMarkEnd = -1
          let closingCodeMarkFrom = -1
          let infoStart = -1
          let infoEnd = -1
          let currentLang = ""
          let child = node.node.firstChild
          while (child) {
            if (child.name === "CodeMark") {
              if (codeMarkEnd === -1) {
                codeMarkEnd = child.to
              }
              closingCodeMarkFrom = child.from
            } else if (child.name === "CodeInfo") {
              infoStart = child.from
              infoEnd = child.to
              currentLang = view.state.doc.sliceString(infoStart, infoEnd)
            }
            child = child.nextSibling
          }

          if (codeMarkEnd === -1) return

          const codeFrom = infoEnd !== -1
            ? view.state.doc.lineAt(infoEnd).to + 1
            : view.state.doc.lineAt(codeMarkEnd).to + 1
          const codeTo = closingCodeMarkFrom !== -1 ? closingCodeMarkFrom : node.to
          const pos = infoStart !== -1 ? infoStart : codeMarkEnd
          const replaceTo = infoEnd !== -1 ? infoEnd : codeMarkEnd

          const cacheKey = `${currentLang}:${infoStart}:${infoEnd}:${codeFrom}:${codeTo}`
          usedKeys.add(cacheKey)
          let widget = this.widgetCache.get(cacheKey)
          if (!widget) {
            widget = new CodeBlockToolbarWidget(currentLang, infoStart !== -1 ? infoStart : -1, infoEnd, codeFrom, codeTo)
            this.widgetCache.set(cacheKey, widget)
          }

          ranges.push(Decoration.widget({
            widget,
            side: 1,
            ignoreEvents: false
          }).range(replaceTo))
        }
      })
    }

    for (const key of this.widgetCache.keys()) {
      if (!usedKeys.has(key)) this.widgetCache.delete(key)
    }

    ranges.sort((a, b) => a.from - b.from)
    return Decoration.set(ranges)
  }
}, {
  decorations: v => v.decorations
})
