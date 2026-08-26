// ── Shared icon loader ─────────────────────────────────────────────────────────
// Imports SVG icon files from assets/icons/ via esbuild --loader:.svg=text.
// Each SVG is pre-injected into the DOM at load time so the path references
// (viewBox, fill, stroke) work correctly and inherit CSS currentColor.

import boldSvg          from '../assets/icons/bold.svg'
import italicSvg        from '../assets/icons/italic.svg'
import strikethroughSvg from '../assets/icons/strikethrough.svg'
import codeSvg          from '../assets/icons/code.svg'
import highlightSvg     from '../assets/icons/highlight.svg'
import listBulletedSvg  from '../assets/icons/list-bulleted.svg'
import listNumberedSvg  from '../assets/icons/list-numbered.svg'
import quoteSvg         from '../assets/icons/quote.svg'
import linkSvg          from '../assets/icons/link.svg'
import tableSvg         from '../assets/icons/table.svg'
import imageSvg         from '../assets/icons/image.svg'
import copySvg          from '../assets/icons/copy.svg'
import checkboxSvg      from '../assets/icons/checkbox.svg'
import chevronSvg       from '../assets/icons/chevron.svg'
import folderSvg        from '../assets/icons/folder.svg'
import folderOpenSvg    from '../assets/icons/folder-open.svg'
import fileSvg          from '../assets/icons/file.svg'
import closeSvg         from '../assets/icons/close.svg'
import refreshSvg       from '../assets/icons/refresh.svg'
import settingsSvg      from '../assets/icons/settings.svg'
import searchSvg        from '../assets/icons/search.svg'
import downloadSvg      from '../assets/icons/download.svg'
import uploadSvg        from '../assets/icons/upload.svg'
import syncSvg          from '../assets/icons/sync.svg'
import sidebarSvg       from '../assets/icons/sidebar.svg'

// Inject all SVGs into the document once at load time.
// Using display:none on the container so they render but don't affect layout.
const _hidden = document.createElement('div')
_hidden.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'
_hidden.setAttribute('aria-hidden', 'true')
document.body.appendChild(_hidden)

const _cache = {}

function inject(name, raw) {
  const wrapper = document.createElement('span')
  wrapper.innerHTML = raw
  const svg = wrapper.firstElementChild
  if (svg) {
    // Source SVGs have no fill on their paths (SVG default = black); force
    // inheritance from CSS currentColor so icons adapt to light/dark themes.
    if (!svg.hasAttribute('fill')) svg.setAttribute('fill', 'currentColor')
    svg.style.display = 'none'
    svg.setAttribute('data-icon', name)
    _hidden.appendChild(svg)
    _cache[name] = svg
  }
}

inject('bold',           boldSvg)
inject('italic',         italicSvg)
inject('strikethrough',  strikethroughSvg)
inject('code',           codeSvg)
inject('highlight',      highlightSvg)
inject('list-bulleted',  listBulletedSvg)
inject('list-numbered',  listNumberedSvg)
inject('quote',          quoteSvg)
inject('link',           linkSvg)
inject('table',          tableSvg)
inject('image',          imageSvg)
inject('copy',           copySvg)
inject('checkbox',       checkboxSvg)
inject('chevron',        chevronSvg)
inject('folder',         folderSvg)
inject('folder-open',    folderOpenSvg)
inject('file',           fileSvg)
inject('close',          closeSvg)
inject('refresh',        refreshSvg)
inject('settings',       settingsSvg)
inject('search',         searchSvg)
inject('download',       downloadSvg)
inject('upload',         uploadSvg)
inject('sync',          syncSvg)
inject('sidebar',       sidebarSvg)

// Create a clone of an icon suitable for use inside a button / element.
// The clone inherits currentColor from its parent.
export function icon(name, w, h) {
  const svg = _cache[name]
  if (!svg) return document.createTextNode('')
  const clone = svg.cloneNode(true)
  clone.style.display = ''
  if (w) clone.setAttribute('width', w)
  if (h) clone.setAttribute('height', h)
  return clone
}

// Replace all <span data-icon="…"> elements in the document with icon clones.
export function hydrateIcons() {
  document.querySelectorAll('[data-icon]').forEach(el => {
    const name = el.getAttribute('data-icon')
    const size = el.getAttribute('data-icon-size')
    const w = size || undefined
    const h = size || undefined
    el.appendChild(icon(name, w, h))
  })
}
