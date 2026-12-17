//! Files opened lately, for the File menu. Kept in the app's data folder on
//! this computer only. The web side may reopen a file only when it is on this
//! list, so it still cannot name files of its own choosing (see `files`).

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::files::{self, FileRegistry, OpenedFile};

const FILE_NAME: &str = "recent.json";
const MAX_RECENT: usize = 10;
/// Tells every window that the list changed.
const CHANGED_EVENT: &str = "recent-changed";

/// Held while the list is read and written back.
#[derive(Default)]
pub struct RecentLock(Mutex<()>);

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct RecentFile {
    path: String,
    name: String,
    /// The name of the folder it is in, to tell files of the same name apart.
    folder: String,
}

/// `new` first, then the others, each once, at most `MAX_RECENT`.
fn with_recent(list: &[PathBuf], new: &[PathBuf]) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    for path in new.iter().chain(list) {
        if !out.contains(path) {
            out.push(path.clone());
        }
    }
    out.truncate(MAX_RECENT);
    out
}

fn last_part(path: &Path) -> String {
    path.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()
}

fn describe(path: &Path) -> RecentFile {
    RecentFile {
        path: path.to_string_lossy().into_owned(),
        name: last_part(path),
        folder: path.parent().map(last_part).unwrap_or_default(),
    }
}

fn store_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| format!("no app data folder: {e}"))?;
    Ok(dir.join(FILE_NAME))
}

/// The kept list; a missing or unreadable file counts as empty.
fn load(store: &Path) -> Vec<PathBuf> {
    let Ok(text) = fs::read_to_string(store) else { return Vec::new() };
    serde_json::from_str(&text).unwrap_or_else(|e| {
        eprintln!("the list of recent files is unreadable: {e}");
        Vec::new()
    })
}

fn save(app: &AppHandle, store: &Path, list: &[PathBuf]) -> Result<(), String> {
    if let Some(dir) = store.parent() {
        fs::create_dir_all(dir).map_err(|e| format!("cannot make the app data folder: {e}"))?;
    }
    let text = serde_json::to_string(list).map_err(|e| format!("cannot keep the recent files: {e}"))?;
    fs::write(store, text).map_err(|e| format!("cannot keep the recent files: {e}"))?;
    app.emit(CHANGED_EVENT, ()).map_err(|e| format!("cannot tell the windows: {e}"))
}

#[tauri::command]
pub fn recent_files(app: AppHandle) -> Result<Vec<RecentFile>, String> {
    Ok(load(&store_path(&app)?).iter().map(|p| describe(p)).collect())
}

/// Puts opened files (by id) at the top of the list; scans not saved yet are left out.
#[tauri::command]
pub fn note_recent(app: AppHandle, lock: State<'_, RecentLock>, registry: State<'_, FileRegistry>, ids: Vec<u32>) -> Result<(), String> {
    let new = files::kept_paths(&registry, &ids)?;
    if new.is_empty() {
        return Ok(());
    }
    let _held = lock.0.lock().unwrap_or_else(|e| e.into_inner());
    let store = store_path(&app)?;
    save(&app, &store, &with_recent(&load(&store), &new))
}

/// Opens a file of the list again. One that is gone is taken off the list.
#[tauri::command]
pub fn open_recent(app: AppHandle, lock: State<'_, RecentLock>, registry: State<'_, FileRegistry>, path: PathBuf) -> Result<OpenedFile, String> {
    let _held = lock.0.lock().unwrap_or_else(|e| e.into_inner());
    let store = store_path(&app)?;
    let list = load(&store);
    if !list.contains(&path) {
        return Err("that file is not in the recent files".into());
    }
    if !path.is_file() {
        let rest: Vec<PathBuf> = list.into_iter().filter(|p| *p != path).collect();
        save(&app, &store, &rest)?;
        return Err(format!("{} was moved or deleted", last_part(&path)));
    }
    files::register_checked_open(&registry, path)
}

#[tauri::command]
pub fn clear_recent(app: AppHandle, lock: State<'_, RecentLock>) -> Result<(), String> {
    let _held = lock.0.lock().unwrap_or_else(|e| e.into_inner());
    save(&app, &store_path(&app)?, &[])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn paths(names: &[&str]) -> Vec<PathBuf> {
        names.iter().map(PathBuf::from).collect()
    }

    #[test]
    fn newest_comes_first_and_only_once() {
        assert_eq!(with_recent(&paths(&["/a", "/b", "/c"]), &paths(&["/c"])), paths(&["/c", "/a", "/b"]));
    }

    #[test]
    fn keeps_a_limited_number() {
        let many: Vec<PathBuf> = (0..20).map(|i| PathBuf::from(format!("/{i}"))).collect();
        assert_eq!(with_recent(&many, &paths(&["/new"])).len(), MAX_RECENT);
    }

    #[test]
    fn names_the_file_and_its_folder() {
        let r = describe(Path::new("/Users/me/주보/a.pdf"));
        assert_eq!((r.name.as_str(), r.folder.as_str()), ("a.pdf", "주보"));
    }

    #[test]
    fn an_unreadable_list_is_empty() {
        assert!(load(Path::new("/no/such/recent.json")).is_empty());
    }
}
