//! Dragging pages out of a window (M10-2, M10-3). The web side sends the
//! chosen pages as a finished PDF; it is written to a temporary folder and
//! handed to the system as a file drag. Dropped in Finder or Explorer it is
//! copied there; dropped on another PDFiner window it arrives like any
//! dropped PDF. Dropping back on the same window is ignored.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::ipc::Request;
use tauri::{State, WebviewWindow};

use crate::files;

const FALLBACK_NAME: &str = "pages.pdf";
static DRAG_ICON: &[u8] = include_bytes!("../icons/128x128.png");

#[derive(Default)]
pub struct DragOut {
    /// The window and file of the latest drag, to ignore drops on itself.
    last: Mutex<Option<(String, PathBuf)>>,
}

fn drag_root() -> PathBuf {
    std::env::temp_dir().join("pdfiner-drag")
}

/// Removes files of earlier drags (the drop targets have copied them by now).
pub fn clean_old_drags() {
    let root = drag_root();
    if root.exists()
        && let Err(e) = fs::remove_dir_all(&root)
    {
        eprintln!("cannot remove old drag files: {e}");
    }
}

fn new_drag_dir() -> Result<PathBuf, String> {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    let dir = drag_root().join(stamp.to_string());
    fs::create_dir_all(&dir).map_err(|e| format!("cannot create a drag folder: {e}"))?;
    Ok(dir)
}

/// True when `paths` is just the file this window itself is dragging.
pub fn is_own_drop(state: &DragOut, label: &str, paths: &[PathBuf]) -> bool {
    let Ok(last) = state.last.lock() else { return false };
    matches!(last.as_ref(), Some((source, path)) if source == label && paths.len() == 1 && same_file(&paths[0], path))
}

fn same_file(a: &Path, b: &Path) -> bool {
    match (fs::canonicalize(a), fs::canonicalize(b)) {
        (Ok(a), Ok(b)) => a == b,
        _ => a == b,
    }
}

/// Starts a system file drag of the PDF in the body (name in `x-file-name`).
/// Must be called while the mouse button is still down.
#[tauri::command]
pub fn drag_out(window: WebviewWindow, request: Request<'_>, state: State<'_, DragOut>) -> Result<(), String> {
    let bytes = files::pdf_body(&request)?;
    let name = files::requested_file_name(&request, FALLBACK_NAME);
    let path = new_drag_dir()?.join(name);
    fs::write(&path, bytes).map_err(|e| format!("cannot write the dragged pages: {e}"))?;
    *state.last.lock().map_err(|_| "drag state is poisoned")? = Some((window.label().to_string(), path.clone()));
    let source = window.clone();
    window
        .run_on_main_thread(move || {
            let item = drag::DragItem::Files(vec![path]);
            let icon = drag::Image::Raw(DRAG_ICON.to_vec());
            if let Err(e) = drag::start_drag(&source, item, icon, |_, _| {}, drag::Options::default()) {
                eprintln!("cannot start dragging pages: {e}");
            }
        })
        .map_err(|e| format!("cannot start dragging pages: {e}"))
}
