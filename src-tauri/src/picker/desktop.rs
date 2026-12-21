//! The native dialogs of macOS and Windows: they give real paths, and files
//! are written there directly, so nothing has to be delivered afterwards.

use std::path::{Path, PathBuf};

use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

use super::Picked;

/// Pictures that open as pages, as the open dialog's filter lists them.
const OPEN_EXTENSIONS: &[&str] = &[
    "pdf", "png", "jpg", "jpeg", "gif", "bmp", "tif", "tiff", "webp", "heic", "heif", "avif",
];

fn into_path(file: tauri_plugin_dialog::FilePath) -> Result<PathBuf, String> {
    file.into_path().map_err(|e| format!("invalid path: {e}"))
}

/// The open dialog (several files); empty when cancelled.
pub fn pick_open(app: &AppHandle) -> Result<Vec<Picked>, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("PDF, PNG, JPEG…", OPEN_EXTENSIONS)
        .blocking_pick_files();
    picked
        .unwrap_or_default()
        .into_iter()
        .map(|f| into_path(f).map(Picked::at))
        .collect()
}

/// The desktop gets "Open with" files at start and from the system (doc_window), never here.
pub fn take_viewed(_app: &AppHandle) -> Result<Vec<Picked>, String> {
    Ok(Vec::new())
}

/// The save dialog for a PDF, suggesting `name` in `dir`.
pub fn pick_save(app: &AppHandle, name: &str, dir: Option<PathBuf>) -> Result<Option<Picked>, String> {
    let mut dialog = app.dialog().file().add_filter("PDF", &["pdf"]).set_file_name(name);
    if let Some(dir) = dir {
        dialog = dialog.set_directory(dir);
    }
    dialog.blocking_save_file().map(|f| into_path(f).map(Picked::at)).transpose()
}

/// The folder picker, starting in `dir`.
pub fn pick_folder(app: &AppHandle, dir: Option<PathBuf>) -> Result<Option<Picked>, String> {
    let mut dialog = app.dialog().file();
    if let Some(dir) = dir {
        dialog = dialog.set_directory(dir);
    }
    dialog.blocking_pick_folder().map(|f| into_path(f).map(Picked::at)).transpose()
}

/// Desktop files are written in place; there is no document to copy to.
pub fn deliver(_app: &AppHandle, _written: &Path, _uri: &str) -> Result<(), String> {
    Err("no document to deliver to on this system".into())
}

/// Desktop files are written in place; there is no folder document to copy to.
pub fn deliver_in_folder(_app: &AppHandle, _written: &Path, _tree: &str, _name: &str) -> Result<String, String> {
    Err("no folder document to deliver to on this system".into())
}

/// Sharing is for Android; the desktop has Save As.
pub fn share(_app: &AppHandle, _bytes: &[u8], _name: &str) -> Result<(), String> {
    Err("sharing is not available on this system".into())
}

/// Leaving through the Back button is for Android; a desktop window closes itself.
pub fn leave(_app: &AppHandle) -> Result<(), String> {
    Err("leaving the app this way is not available on this system".into())
}
