# AGENTS.md

## Build & run

- **The renderer must be re-bundled before launching.** `npm start` runs `esbuild src/renderer.js --bundle --outfile=dist/bundle.js` first, then launches Electron. Editing `src/*.js` and skipping the bundle step won't show changes.
- `dist/bundle.js` and `dist/bundle.js.map` are **generated** and already in `.gitignore`. Never commit them or hand-edit.
- `npm run build:win` produces the NSIS installer in `release/`. `npm run pack` produces an unpacked dir (faster, for local testing).
- `npm run test:rust` bundles the renderer and runs the Rust file-access tests. `npm run start:rust` starts the Tauri preview and `npm run build:rust` builds its portable executable. Use `cargo fmt --manifest-path src-tauri/Cargo.toml` for Rust formatting.

## Entry points

- Electron main: `main.js`. Owns windows, menus, file I/O, folder-tree IPC (`fs:read-tree`, `fs:read-file`, `fs:stat`, `dialog:open-folder`).
- Preload bridge: `preload.js`. Exposes `window.sumiAPI` via `contextBridge`.
- Tauri preview: `src-tauri/src/main.rs`. `src/tauriBridge.js` exposes the same renderer API, and `scripts/stage-tauri.cjs` stages the shared frontend into an ignored build directory.
- Renderer entry: `src/renderer.js` (bundled to `dist/bundle.js`, loaded by `src/index.html`).
- UI shell: `src/index.html`. Settings panel, tab bar, **sidebar (file explorer)** and status bar markup all live here.
- Sidebar explorer: `src/fileTree.js`. Renders the folder tree, expand/collapse, refresh, resize, active-file highlight. Talks to `main.js` only through `sumiAPI`.

## Config conflicts to know about

- `package.json` no longer carries a `build` block. **All build/packaging config lives in `electron-builder.json`** (the file `electron-builder` actually reads). When changing brand/product metadata, edit the JSON.
- `electron-builder.json` references `assets/icon.ico` in the `win.icon` field. The icon now exists (alongside `icon.png`, `icon.svg` and `icons/`), so packaging is unblocked.

## Rebrand leftovers (`Ink` → `Sumi`)

The rebrand is mostly complete. Remaining "Ink" references are intentionally kept:

- `localStorage` keys use the `ink-` prefix (`ink-theme`, `ink-font-size`, `ink-sidebar-visible`, etc.). Documented as "backwards compat" in README — don't rename without a migration.
- `themes/dark.css`, `themes/github.css`, `themes/light.css` — file comments say `Ink · ...`. Cosmetic.
- The `ink-rich-mode` key is **dead** since Rich Mode was removed (2026-08-20). Nothing reads it anymore.

The window API exposed by preload is **`window.sumiAPI`** (was `inkAPI` →  `sokoAPI`). All consumers are updated.


## Known bugs

- **`codeBlockUI.js` recreates the `<select>` widget on every viewport change** — clicking the language selector during scroll can lose focus. A widget cache mitigates it but the rebuild still runs. Candidate fix: `EditorView.atomicRanges` or skip rebuilds when the fenced-code layout is unchanged. Tracked in `BUGS.md` (open section), which also lists the bugs fixed on 2026-08-20.

## Conventions specific to this repo

- **Windows paths:** `getFileName()` in `src/tabs.js` and `src/fileManager.js` normalises `\\` → `/` before splitting. Don't strip these on Windows-targeted code.
- **Theme CSS variables are redefined per-theme** on `:root` (light/dark/github/dracula/nord) or `body[data-theme="edo"]`. **Do not** move theme variables into `src/base.css` — that file holds structural CSS only.
- **Theme hrefs in `src/settings.js` are relative to `src/index.html`** (`../themes/...`). If you relocate `index.html`, update these.
- **CSS custom properties drive editor styling** (`--editor-font-size`, `--editor-line-height`, `--editor-max-width`, `--font-mono`). CodeMirror reads them via `var(...)` in `EditorView.theme()`; runtime changes are picked up live through `Compartment` reconfiguration in `settings.js`.
- **`#app-toolbar` is `-webkit-app-region: drag`**. Children override with `no-drag` (already set in `base.css`). New toolbar children will be draggable unless you set `no-drag` explicitly on them. *(Removed 2026-06-02 — the top app toolbar with file actions was deleted; window dragging now relies on the OS title bar / native frame.)*
- **Menu actions** flow through one channel: `main.js` sends `menu:action` and `src/renderer.js` dispatches on the `action` field (`new-file`, `open-file`, `open-file-data`, `open-folder`, `open-folder-data`, `save-file`, `save-file-as`, `toggle-theme`, `toggle-sidebar`). Add new actions there, not as one-off IPC events.
- **Tabs ↔ sidebar sync** uses DOM events, not imports: `tabs.js` dispatches `active-tab-changed` (with `detail.filePath`) and `fileTree.js` listens for it. Don't import one module into the other — it creates a cycle.
- **Drag & drop**: Electron handles DOM drop events in `src/renderer.js` using `sumiAPI.getPathForFile()`. The Tauri preview receives paths in Rust and sends the existing menu actions to open files and folders.

## Dependencies

- `marked` has been removed from `dependencies` (it was unused) and `assets/marked.min.js` deleted.
- `@lezer/highlight` is now an explicit `dependency` (was a transitive dep of `@codemirror/language`).
- `cross-env` removed from `devDependencies` (unused in scripts).

## Related docs

- `README.md` — user-facing overview, features, shortcuts, configuration keys.
- `roadmap.md` — improvement proposals (session restore, search, file watching, etc.). In Spanish, per user request.
