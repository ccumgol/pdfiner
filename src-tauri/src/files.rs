//! File access for the app.
//!
//! The web side never sends raw file paths. Paths only enter the app through
//! native dialogs run here, and the web side refers to them by numeric ids.
//! This keeps a compromised page from reading or writing arbitrary files.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

const PDF_MAGIC: &[u8] = b"%PDF-";
const HEADER_SEARCH_LIMIT: usize = 1024;
const EDITED_SUFFIX: &str = "_edited";

#[derive(Default)]
pub struct FileRegistry {
    inner: Mutex<Registry>,
}

#[derive(Default)]
struct Registry {
    next_id: u32,
    opened: HashMap<u32, PathBuf>,
    save_targets: HashMap<u32, PathBuf>,
}

impl Registry {
    fn next(&mut self) -> u32 {
        self.next_id += 1;
        self.next_id
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedFile {
    id: u32,
    name: String,
    path: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveTarget {
    id: u32,
    path: String,
}

fn lock(registry: &FileRegistry) -> Result<std::sync::MutexGuard<'_, Registry>, String> {
    registry.inner.lock().map_err(|_| "file registry is poisoned".to_string())
}

/// `report.pdf` -> `report_edited.pdf`, keeping the folder.
pub fn edited_file_name(path: &Path) -> String {
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "document".to_string());
    format!("{stem}{EDITED_SUFFIX}.pdf")
}

pub fn looks_like_pdf(bytes: &[u8]) -> bool {
    let head = &bytes[..bytes.len().min(HEADER_SEARCH_LIMIT)];
    head.windows(PDF_MAGIC.len()).any(|w| w == PDF_MAGIC)
}

fn display_name(path: &Path) -> String {
    path.file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// Shows the native open dialog (multiple PDFs) and registers the choices.
#[tauri::command]
pub async fn open_pdf_dialog(
    app: AppHandle,
    registry: State<'_, FileRegistry>,
) -> Result<Vec<OpenedFile>, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("PDF", &["pdf"])
        .blocking_pick_files();
    let Some(picked) = picked else {
        return Ok(Vec::new());
    };
    let mut reg = lock(&registry)?;
    let mut opened = Vec::with_capacity(picked.len());
    for file in picked {
        let path = file.into_path().map_err(|e| format!("invalid path: {e}"))?;
        let id = reg.next();
        opened.push(OpenedFile {
            id,
            name: display_name(&path),
            path: path.to_string_lossy().into_owned(),
        });
        reg.opened.insert(id, path);
    }
    Ok(opened)
}

/// Returns the bytes of a file chosen earlier, as a raw binary response.
#[tauri::command]
pub fn read_opened(id: u32, registry: State<'_, FileRegistry>) -> Result<Response, String> {
    let path = lock(&registry)?
        .opened
        .get(&id)
        .cloned()
        .ok_or_else(|| format!("unknown file id {id}"))?;
    let bytes = fs::read(&path).map_err(|e| format!("cannot read {}: {e}", display_name(&path)))?;
    if !looks_like_pdf(&bytes) {
        return Err(format!("{} is not a PDF", display_name(&path)));
    }
    Ok(Response::new(bytes))
}

/// Shows the save dialog, suggesting `<name>_edited.pdf` next to the source.
#[tauri::command]
pub async fn pick_save_target(
    source_id: u32,
    app: AppHandle,
    registry: State<'_, FileRegistry>,
) -> Result<Option<SaveTarget>, String> {
    let source = lock(&registry)?
        .opened
        .get(&source_id)
        .cloned()
        .ok_or_else(|| format!("unknown file id {source_id}"))?;
    let mut dialog = app
        .dialog()
        .file()
        .add_filter("PDF", &["pdf"])
        .set_file_name(edited_file_name(&source));
    if let Some(dir) = source.parent() {
        dialog = dialog.set_directory(dir);
    }
    let Some(chosen) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let path = chosen.into_path().map_err(|e| format!("invalid path: {e}"))?;
    let mut reg = lock(&registry)?;
    let id = reg.next();
    reg.save_targets.insert(id, path.clone());
    Ok(Some(SaveTarget {
        id,
        path: path.to_string_lossy().into_owned(),
    }))
}

/// Allows writing back to the source file. The web side must ask the user first.
#[tauri::command]
pub fn overwrite_target(source_id: u32, registry: State<'_, FileRegistry>) -> Result<SaveTarget, String> {
    let mut reg = lock(&registry)?;
    let path = reg
        .opened
        .get(&source_id)
        .cloned()
        .ok_or_else(|| format!("unknown file id {source_id}"))?;
    let id = reg.next();
    reg.save_targets.insert(id, path.clone());
    Ok(SaveTarget {
        id,
        path: path.to_string_lossy().into_owned(),
    })
}

/// Writes raw PDF bytes (request body) to a save target (header `x-target-id`).
/// A target can be used once.
#[tauri::command]
pub fn write_pdf(request: Request<'_>, registry: State<'_, FileRegistry>) -> Result<(), String> {
    let target_id: u32 = request
        .headers()
        .get("x-target-id")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse().ok())
        .ok_or("missing x-target-id header")?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw PDF bytes".into());
    };
    if !looks_like_pdf(bytes) {
        return Err("refusing to write data that is not a PDF".into());
    }
    let path = lock(&registry)?
        .save_targets
        .remove(&target_id)
        .ok_or_else(|| format!("unknown save target {target_id}"))?;
    // Write to a temp file first, then rename, so a crash never leaves half a PDF.
    let tmp = path.with_extension("pdf.tmp");
    fs::write(&tmp, bytes).map_err(|e| format!("cannot write {}: {e}", display_name(&path)))?;
    fs::rename(&tmp, &path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("cannot replace {}: {e}", display_name(&path))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edited_name_adds_suffix() {
        assert_eq!(edited_file_name(Path::new("/a/b/report.pdf")), "report_edited.pdf");
    }

    #[test]
    fn edited_name_handles_korean_and_dots() {
        assert_eq!(edited_file_name(Path::new("주보.2026.12.pdf")), "주보.2026.12_edited.pdf");
    }

    #[test]
    fn detects_pdf_header() {
        assert!(looks_like_pdf(b"%PDF-1.7\n..."));
        assert!(looks_like_pdf(b"\xEF\xBB\xBF%PDF-1.4"));
        assert!(!looks_like_pdf(b"PK\x03\x04 not a pdf"));
        assert!(!looks_like_pdf(b""));
    }
}
