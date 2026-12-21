//! Android: the system document picker through FilesPlugin.kt
//! (gen/android/app/src/main/java/app/pdfiner/android). Opened documents are
//! copied into the app's cache folder; saved files are written there and then
//! copied to the chosen document. These calls wait for the user, so they must
//! not run on the main thread (the commands that use them are async).

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use serde::{Deserialize, Serialize};
use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
use tauri::{AppHandle, Manager, Wry};

use super::{mime_for, Picked};

const PLUGIN_PACKAGE: &str = "app.pdfiner.android";
const PLUGIN_CLASS: &str = "FilesPlugin";
/// MIME types the open picker offers: PDFs and the pictures that open as pages.
const OPEN_MIME_TYPES: &[&str] = &["application/pdf", "image/*"];

static NEXT_FOLDER: AtomicU64 = AtomicU64::new(0);

struct Files(PluginHandle<Wry>);

/// Registers the Kotlin side. Add with `.plugin(picker::init())`.
pub fn init() -> TauriPlugin<Wry> {
    Builder::new("pdfiner-files")
        .setup(|app, api| {
            app.manage(Files(api.register_android_plugin(PLUGIN_PACKAGE, PLUGIN_CLASS)?));
            Ok(())
        })
        .build()
}

fn plugin(app: &AppHandle) -> Result<&PluginHandle<Wry>, String> {
    app.try_state::<Files>()
        .map(|files| &files.inner().0)
        .ok_or_else(|| "Android file access is not set up".to_string())
}

/// A fresh folder in the app's cache, e.g. `cache/opened/3`.
fn fresh_folder(app: &AppHandle, kind: &str) -> Result<PathBuf, String> {
    let base = app.path().app_cache_dir().map_err(|e| format!("no cache folder: {e}"))?;
    let dir = base.join(kind).join(NEXT_FOLDER.fetch_add(1, Ordering::Relaxed).to_string());
    fs::create_dir_all(&dir).map_err(|e| format!("cannot make {}: {e}", dir.display()))?;
    Ok(dir)
}

fn call<T: serde::de::DeserializeOwned>(app: &AppHandle, method: &str, args: impl Serialize) -> Result<T, String> {
    plugin(app)?
        .run_mobile_plugin(method, args)
        .map_err(|e| format!("{method}: {e}"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PickFilesArgs<'a> {
    dir: String,
    mime_types: &'a [&'a str],
}

#[derive(Deserialize)]
struct PickedFile {
    path: PathBuf,
    uri: String,
}

#[derive(Deserialize)]
struct PickFilesResult {
    files: Vec<PickedFile>,
}

pub fn pick_open(app: &AppHandle) -> Result<Vec<Picked>, String> {
    let dir = fresh_folder(app, "opened")?;
    let args = PickFilesArgs { dir: dir.to_string_lossy().into_owned(), mime_types: OPEN_MIME_TYPES };
    let result: PickFilesResult = call(app, "pickFiles", args)?;
    Ok(result.files.into_iter().map(|f| Picked { path: f.path, uri: Some(f.uri) }).collect())
}

/// PDFs other apps sent with "Open with", copied into the cache (empty when none).
pub fn take_viewed(app: &AppHandle) -> Result<Vec<Picked>, String> {
    let dir = fresh_folder(app, "opened")?;
    let result: PickFilesResult = call(app, "takeViewed", serde_json::json!({ "dir": dir.to_string_lossy() }))?;
    Ok(result.files.into_iter().map(|f| Picked { path: f.path, uri: Some(f.uri) }).collect())
}

#[derive(Serialize)]
struct CreateDocumentArgs<'a> {
    name: &'a str,
    mime: &'a str,
}

#[derive(Deserialize)]
struct Chosen {
    uri: Option<String>,
    name: Option<String>,
}

/// The system's "save to" screen. The file is written to a private copy
/// named as the user named the document, then delivered.
pub fn pick_save(app: &AppHandle, name: &str, _dir: Option<PathBuf>) -> Result<Option<Picked>, String> {
    let chosen: Chosen = call(app, "createDocument", CreateDocumentArgs { name, mime: mime_for(name) })?;
    let Some(uri) = chosen.uri else {
        return Ok(None);
    };
    let file_name = chosen.name.as_deref().and_then(crate::files::plain_name).unwrap_or_else(|| name.to_string());
    let path = fresh_folder(app, "saving")?.join(file_name);
    Ok(Some(Picked { path, uri: Some(uri) }))
}

pub fn pick_folder(app: &AppHandle, _dir: Option<PathBuf>) -> Result<Option<Picked>, String> {
    let chosen: Chosen = call(app, "pickFolder", serde_json::json!({}))?;
    let Some(uri) = chosen.uri else {
        return Ok(None);
    };
    // The staging folder carries the chosen folder's name, so messages can show it.
    let name = chosen.name.as_deref().and_then(crate::files::plain_name).unwrap_or_else(|| "folder".into());
    let path = fresh_folder(app, "output")?.join(name);
    fs::create_dir_all(&path).map_err(|e| format!("cannot make a folder to write into: {e}"))?;
    Ok(Some(Picked { path, uri: Some(uri) }))
}

#[derive(Deserialize)]
struct Empty {}

/// Copies the written file into the chosen document.
pub fn deliver(app: &AppHandle, written: &Path, uri: &str) -> Result<(), String> {
    let args = serde_json::json!({ "path": written.to_string_lossy(), "uri": uri });
    call::<Empty>(app, "copyToUri", args).map(|_| ())
}

#[derive(Deserialize)]
struct Named {
    name: String,
}

/// Creates `name` in the chosen folder with the written file's content.
/// Returns the name it got there (the folder renames it when taken).
pub fn deliver_in_folder(app: &AppHandle, written: &Path, tree: &str, name: &str) -> Result<String, String> {
    let args = serde_json::json!({ "tree": tree, "path": written.to_string_lossy(), "name": name, "mime": mime_for(name) });
    let named: Named = call(app, "writeInFolder", args)?;
    // The private copy is not needed once delivered.
    let _ = fs::remove_file(written);
    Ok(named.name)
}

/// Writes the PDF into a private folder and opens the share sheet
/// (FilesPlugin copies it to the folder other apps may read).
pub fn share(app: &AppHandle, bytes: &[u8], name: &str) -> Result<(), String> {
    let path = fresh_folder(app, "sharing")?.join(name);
    fs::write(&path, bytes).map_err(|e| format!("cannot write {name}: {e}"))?;
    let args = serde_json::json!({ "path": path.to_string_lossy(), "mime": mime_for(name) });
    let shared = call::<Empty>(app, "share", args).map(|_| ());
    let _ = fs::remove_file(&path);
    shared
}

/// Closes the app (the Back button, after asking about unsaved work).
pub fn leave(app: &AppHandle) -> Result<(), String> {
    call::<Empty>(app, "leave", serde_json::json!({})).map(|_| ())
}
