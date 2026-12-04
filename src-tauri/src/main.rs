#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;

use files::{OpenFile, PathAccess, TreeNode};
use serde::Serialize;
use std::{
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
};
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    DragDropEvent, Emitter, Manager, State, WebviewWindow, WindowEvent,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

struct Desktop {
    paths: Mutex<PathAccess>,
    startup: Mutex<Vec<PathBuf>>,
}

impl Desktop {
    fn paths(&self) -> Result<MutexGuard<'_, PathAccess>, String> {
        self.paths.lock().map_err(|error| error.to_string())
    }

    fn opened_file(&self, path: PathBuf) -> Result<OpenFile, String> {
        let content = files::read_text(&path).map_err(|error| error.to_string())?;
        self.paths()?.allow_file(path.clone());
        Ok(OpenFile {
            file_path: path,
            content,
        })
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenFolder {
    root_path: PathBuf,
    tree: TreeNode,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SavedFile {
    file_path: PathBuf,
}

#[derive(Serialize)]
struct SaveResult {
    success: bool,
}

#[derive(Clone, Serialize)]
#[serde(
    tag = "action",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
enum OpenAction {
    OpenFolderData { folder_path: PathBuf },
    OpenFilePath { file_path: PathBuf },
}

#[derive(Clone, Serialize)]
struct MenuAction<'a> {
    action: &'a str,
}

fn canonical(path: &Path) -> Result<PathBuf, String> {
    dunce::canonicalize(path).map_err(|error| error.to_string())
}

fn folder_tree(path: PathBuf) -> Result<OpenFolder, String> {
    let tree = files::read_tree(&path).map_err(|error| error.to_string())?;
    Ok(OpenFolder {
        root_path: path,
        tree,
    })
}

fn open_action(state: &Desktop, path: &Path) -> Option<OpenAction> {
    let path = canonical(path).ok()?;
    if path.is_dir() {
        state.paths().ok()?.allow_folder(path.clone());
        return Some(OpenAction::OpenFolderData { folder_path: path });
    }
    let extension = path.extension()?.to_str()?.to_ascii_lowercase();
    if !path.is_file() || !["md", "markdown", "txt"].contains(&extension.as_str()) {
        return None;
    }
    state.paths().ok()?.allow_file(path.clone());
    Some(OpenAction::OpenFilePath { file_path: path })
}

#[tauri::command]
fn startup_actions(state: State<'_, Desktop>) -> Result<Vec<OpenAction>, String> {
    let paths = std::mem::take(&mut *state.startup.lock().map_err(|error| error.to_string())?);
    Ok(paths
        .iter()
        .filter_map(|path| open_action(&state, path))
        .collect())
}

#[tauri::command]
async fn open_file(
    window: WebviewWindow,
    state: State<'_, Desktop>,
) -> Result<Option<OpenFile>, String> {
    let selected = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Open Markdown File")
        .add_filter("Markdown and text", &["md", "markdown", "txt"])
        .add_filter("All files", &["*"])
        .blocking_pick_file();
    let Some(path) = selected else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|error| error.to_string())?;
    state.opened_file(canonical(&path)?).map(Some)
}

#[tauri::command]
async fn read_file(file_path: PathBuf, state: State<'_, Desktop>) -> Result<OpenFile, String> {
    let path = canonical(&file_path)?;
    if !state.paths()?.can_read(&path) {
        return Err("Open the file or its folder first".into());
    }
    state.opened_file(path)
}

#[tauri::command]
async fn open_folder(
    window: WebviewWindow,
    state: State<'_, Desktop>,
) -> Result<Option<OpenFolder>, String> {
    let selected = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Open Folder")
        .blocking_pick_folder();
    let Some(path) = selected else {
        return Ok(None);
    };
    let path = canonical(&path.into_path().map_err(|error| error.to_string())?)?;
    let response = folder_tree(path.clone())?;
    state.paths()?.allow_folder(path);
    Ok(Some(response))
}

#[tauri::command]
async fn read_tree(root_path: PathBuf, state: State<'_, Desktop>) -> Result<OpenFolder, String> {
    let path = canonical(&root_path)?;
    if !state.paths()?.can_list(&path) {
        return Err("Open the folder first".into());
    }
    folder_tree(path)
}

#[tauri::command]
async fn save_file(
    file_path: PathBuf,
    content: String,
    state: State<'_, Desktop>,
) -> Result<SaveResult, String> {
    let path = canonical(&file_path)?;
    if !state.paths()?.can_save(&path) {
        return Err("Open the file first or use Save As".into());
    }
    files::write_text(&path, &content).map_err(|error| error.to_string())?;
    Ok(SaveResult { success: true })
}

#[tauri::command]
async fn save_file_as(
    window: WebviewWindow,
    content: String,
    default_name: String,
    state: State<'_, Desktop>,
) -> Result<Option<SavedFile>, String> {
    let suggested = Path::new(&default_name);
    let name = suggested
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("untitled.md");
    let mut dialog = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Save Markdown File")
        .set_file_name(name)
        .add_filter("Markdown", &["md", "markdown"])
        .add_filter("Text file", &["txt"])
        .add_filter("All files", &["*"]);
    if let Some(parent) = suggested
        .parent()
        .filter(|parent| parent.is_absolute() && parent.is_dir())
    {
        dialog = dialog.set_directory(parent);
    }
    let Some(path) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|error| error.to_string())?;
    files::write_text(&path, &content).map_err(|error| error.to_string())?;
    let path = canonical(&path)?;
    state.paths()?.allow_file(path.clone());
    Ok(Some(SavedFile { file_path: path }))
}

#[tauri::command]
async fn confirm_close(window: WebviewWindow, message: String) -> bool {
    window
        .dialog()
        .message(message)
        .title("Sumi")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Close Anyway".into(),
            "Cancel".into(),
        ))
        .blocking_show()
}

#[tauri::command]
fn toggle_dev_tools(window: WebviewWindow) {
    #[cfg(debug_assertions)]
    if window.is_devtools_open() {
        window.close_devtools();
    } else {
        window.open_devtools();
    }
    #[cfg(not(debug_assertions))]
    drop(window);
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Desktop {
            paths: Mutex::default(),
            startup: Mutex::new(std::env::args_os().skip(1).map(PathBuf::from).collect()),
        })
        .menu(|app| {
            let item = |id, label, keys| {
                MenuItemBuilder::with_id(id, label)
                    .accelerator(keys)
                    .build(app)
            };
            let file = SubmenuBuilder::new(app, "File")
                .item(&item("new-file", "New Tab", "CmdOrCtrl+N")?)
                .separator()
                .item(&item("open-file", "Open File…", "CmdOrCtrl+O")?)
                .item(&item("open-folder", "Open Folder…", "CmdOrCtrl+Shift+O")?)
                .separator()
                .item(&item("save-file", "Save", "CmdOrCtrl+S")?)
                .item(&item("save-file-as", "Save As…", "CmdOrCtrl+Shift+S")?)
                .separator()
                .quit()
                .build()?;
            let edit = SubmenuBuilder::new(app, "Edit")
                .undo()
                .redo()
                .separator()
                .cut()
                .copy()
                .paste()
                .select_all()
                .build()?;
            let view = SubmenuBuilder::new(app, "View")
                .item(&item(
                    "toggle-sidebar",
                    "Toggle Sidebar",
                    "CmdOrCtrl+Shift+E",
                )?)
                .item(&item("toggle-theme", "Toggle Theme", "CmdOrCtrl+Shift+T")?)
                .separator()
                .item(&item("reload", "Reload", "CmdOrCtrl+R")?)
                .item(&item("fullscreen", "Toggle Full Screen", "F11")?)
                .build()?;
            MenuBuilder::new(app).items(&[&file, &edit, &view]).build()
        })
        .on_menu_event(|app, event| {
            let action = event.id().as_ref();
            if action == "fullscreen" {
                if let Some(window) = app.get_webview_window("main") {
                    if let Ok(fullscreen) = window.is_fullscreen() {
                        let _ = window.set_fullscreen(!fullscreen);
                    }
                }
            } else {
                let _ = app.emit("sumi:action", MenuAction { action });
            }
        })
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                let state = window.state::<Desktop>();
                for path in paths {
                    if let Some(action) = open_action(&state, path) {
                        let _ = window.emit("sumi:action", action);
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            startup_actions,
            open_file,
            read_file,
            open_folder,
            read_tree,
            save_file,
            save_file_as,
            confirm_close,
            toggle_dev_tools
        ])
        .run(tauri::generate_context!())
        .expect("could not start Sumi");
}
