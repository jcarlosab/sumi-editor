# Sugerencias de mejora para Sumi

Ideas detectadas durante la revisión del código (2026-08-20), ordenadas por impacto/esfuerzo. Ninguna está implementada; son propuestas para futuras iteraciones.

1. **Autoguardado opcional** — guardar pestañas con `filePath` tras N segundos de inactividad (debounce sobre `editor.onChange`). Añadir toggle en Settings y persistir con clave `ink-autosave`.
2. **Archivos recientes** — menú *File → Recent* alimentado desde `localStorage` (últimos 10 paths). Barato de implementar y muy útil a diario.
3. **Vigilar la carpeta abierta (`fs.watch`)** — refrescar el árbol automáticamente cuando se crean/eliminan archivos, en vez del botón *Refresh* manual. En `main.js`, un `fs.watch` recursivo con debounce de ~300 ms que reenvíe `menu:action { action: 'tree-changed' }` al renderer.
4. **Crear/renombrar/eliminar archivos desde el árbol** — menú contextual (clic derecho) en el sidebar con esas tres acciones vía IPC (`fs:create-file`, `fs:rename`, `fs:delete`). El árbol ya está, solo faltan las mutaciones.
5. **Restaurar la sesión** — reabrir pestañas y carpeta de la última sesión (serializar `{ tabs: [{filePath}], activeTab, rootPath }` al cerrar y restaurarlo al arrancar).
6. **Bloqueo de instancia única** — `app.requestSingleInstanceLock()` en `main.js`; si se pasa un `.md` a una segunda instancia, reenviarlo a la ventana ya abierta (`second-instance` event) en lugar de abrir otra app.
7. **Confirmar al cerrar la ventana con cambios sin guardar** — hoy solo se confirma por pestaña al cerrarla; cerrar la app pierde todo. Interceptar `window.onbeforeunload` o el evento `close` del `BrowserWindow`.
8. **Buscar / reemplazar** — integrar `@codemirror/search` (panel nativo con `Ctrl+F`/`Ctrl+H`). Es la funcionalidad que más se echa en falta en un editor.
9. **Búsqueda en la carpeta (global find)** — una vez abierta una carpeta, un cuadro de búsqueda en el sidebar que recorra los `.md` (lectura en `main.js` con límite de resultados).
10. **Vista previa de Markdown renderizado** — panel lateral alternable (no edición visual, solo lectura) con un renderer ligero. Útil para revisar tablas y enlaces. *(El antiguo Rich Mode se eliminó a petición; esto sería solo preview de solo-lectura.)*
11. **Outline de encabezados** — panel con los `H1–H6` del documento activo para saltar entre secciones (el árbol sintáctico ya expone `ATXHeading*`; es escuchar cambios y renderizar una lista).
12. **Estado de la ventana persistente** — guardar tamaño/posición/maximizado en un JSON en `app.getPath('userData')` y restaurarlo en `createWindow()`.
13. **Nuevo archivo dentro de la carpeta** — botón "New File" en el sidebar que cree el `.md` en disco y lo abra (complementa el `Ctrl+N` actual, que crea pestañas huérfanas).
14. **Internacionalización** — la UI mezcla inglés; extraer cadenas a un módulo `i18n.js` con `en`/`es`.
15. **Menú contextual en pestañas** — clic derecho: *Close others*, *Close to the right*, *Copy path*, *Reveal in explorer*.
16. **Arrastrar pestañas para reordenar** — hoy el orden es fijo; HTML5 drag & drop sobre `.tab-item` bastaría.
17. **Paleta de comandos (`Ctrl+Shift+P`)** — con el menú ya centralizado en acciones (`menu:action`), una paleta que reutilice ese mismo registro sería casi gratis.
18. **Migrar claves `localStorage` `ink-*` → `sumi-*`** — con un pequeño script de migración que copie y borre las antiguas (hoy se conservan por compatibilidad).
