const { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const { join, resolve } = require('node:path')

const root = resolve(__dirname, '..')
const destination = join(root, 'dist', 'tauri')
for (const directory of ['src', 'dist', 'assets']) {
  mkdirSync(join(destination, directory), { recursive: true })
}

for (const relativePath of ['src/base.css', 'src/backgrounds.css', 'dist/bundle.js']) {
  copyFileSync(join(root, relativePath), join(destination, relativePath))
}
cpSync(join(root, 'assets', 'icons'), join(destination, 'assets', 'icons'), { recursive: true })
cpSync(join(root, 'themes'), join(destination, 'themes'), { recursive: true })

// Tauri supplies the policy header for its assets, including permission to use IPC.
const index = readFileSync(join(root, 'src/index.html'), 'utf8')
writeFileSync(join(destination, 'src/index.html'), index.replace(/^\s*<meta http-equiv="Content-Security-Policy"[^>]+>\r?\n/m, '\n'))
