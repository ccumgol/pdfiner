//! Document windows (M10-1): each document gets its own PDFiner window.
//! New windows are opened from the web side, optionally with files the
//! user already chose (registered ids, see `files`); the new window asks
//! for them once it is ready. The last focused window is remembered so
//! app-wide requests (AI assistant calls) go to one window only.

use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};

use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::files::{self, FileRegistry, OpenedFile};

const LABEL_PREFIX: &str = "doc-";
const MAIN_LABEL: &str = "main";
const WIDTH: f64 = 1200.0;
const HEIGHT: f64 = 800.0;
const MIN_WIDTH: f64 = 640.0;
const MIN_HEIGHT: f64 = 480.0;

#[derive(Default)]
pub struct DocWindows {
    next: AtomicU32,
    focused: Mutex<Option<String>>,
    /// Files each new window opens at start, by window label.
    pending: Mutex<HashMap<String, Vec<u32>>>,
}

/// Opens a new document window, empty or with already chosen files.
/// Async: building a window from a sync command can deadlock on Windows.
#[tauri::command]
pub async fn new_window(app: AppHandle, windows: State<'_, DocWindows>, files: Vec<u32>) -> Result<(), String> {
    let n = windows.next.fetch_add(1, Ordering::SeqCst) + 1;
    let label = format!("{LABEL_PREFIX}{n}");
    if !files.is_empty() {
        windows.pending.lock().map_err(|_| "window state is poisoned")?.insert(label.clone(), files);
    }
    WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
        .title("PDFiner")
        .inner_size(WIDTH, HEIGHT)
        .min_inner_size(MIN_WIDTH, MIN_HEIGHT)
        .build()
        .map_err(|e| format!("cannot open a new window: {e}"))?;
    Ok(())
}

/// The files this window was opened with (given once; later calls get none).
#[tauri::command]
pub fn start_files(
    window: WebviewWindow,
    windows: State<'_, DocWindows>,
    registry: State<'_, FileRegistry>,
) -> Result<Vec<OpenedFile>, String> {
    let ids = windows
        .pending
        .lock()
        .map_err(|_| "window state is poisoned")?
        .remove(window.label())
        .unwrap_or_default();
    files::opened_files(&registry, &ids)
}

/// Remembers the window that got focus.
pub fn focused(windows: &DocWindows, label: &str) {
    if let Ok(mut f) = windows.focused.lock() {
        *f = Some(label.to_string());
    }
}

/// Forgets a closed window, falling back to any window still open.
pub fn closed(app: &AppHandle, label: &str) {
    let windows = app.state::<DocWindows>();
    if let Ok(mut pending) = windows.pending.lock() {
        pending.remove(label);
    }
    let Ok(mut f) = windows.focused.lock() else { return };
    if f.as_deref() == Some(label) {
        *f = app.webview_windows().into_keys().find(|l| l != label);
    }
}

/// The window app-wide requests go to: the last focused one, else `main`.
pub fn target(app: &AppHandle) -> String {
    let windows = app.state::<DocWindows>();
    let remembered = windows.focused.lock().ok().and_then(|f| f.clone());
    remembered.unwrap_or_else(|| MAIN_LABEL.to_string())
}
