//! Document windows (M10-1): each document gets its own PDFiner window.
//! New windows are opened from the web side, optionally with files the
//! user already chose (registered ids, see `files`); the new window asks
//! for them once it is ready. The last focused window is remembered so
//! app-wide requests (AI assistant calls) go to one window only.

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};

use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::files::{self, FileRegistry, OpenedFile};

/// Files the system asked to open while a window was already running.
#[cfg_attr(mobile, allow(dead_code))]
const OPEN_EVENT: &str = "open-files";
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
    /// Windows that asked for their files: they listen for more (OPEN_EVENT).
    started: Mutex<HashSet<String>>,
}

/// Opens a new document window, empty or with already chosen files.
/// Async: building a window from a sync command can deadlock on Windows.
#[tauri::command]
pub async fn new_window(app: AppHandle, files: Vec<u32>) -> Result<(), String> {
    open_window(&app, files)
}

fn open_window(app: &AppHandle, files: Vec<u32>) -> Result<(), String> {
    let windows = app.state::<DocWindows>();
    let n = windows.next.fetch_add(1, Ordering::SeqCst) + 1;
    let label = format!("{LABEL_PREFIX}{n}");
    if !files.is_empty() {
        windows.pending.lock().map_err(|_| "window state is poisoned")?.insert(label.clone(), files);
    }
    WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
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
    windows.started.lock().map_err(|_| "window state is poisoned")?.insert(window.label().to_string());
    let ids = windows
        .pending
        .lock()
        .map_err(|_| "window state is poisoned")?
        .remove(window.label())
        .unwrap_or_default();
    files::opened_files(&registry, &ids)
}

/// Opens files the system handed over (double-click, "Open with"): each is a
/// document of its own. A running window decides where they go; before the
/// first window is ready, it starts with the first file and the rest get
/// windows of their own.
#[cfg_attr(mobile, allow(dead_code))]
pub fn open_from_system(app: &AppHandle, paths: impl IntoIterator<Item = PathBuf>) -> Result<(), String> {
    let opened = files::register_from_system(&app.state::<FileRegistry>(), paths)?;
    let Some(first) = opened.first() else { return Ok(()) };
    let label = target(app);
    let windows = app.state::<DocWindows>();
    if windows.started.lock().map_err(|_| "window state is poisoned")?.contains(&label) {
        return app.emit_to(label, OPEN_EVENT, opened).map_err(|e| format!("cannot open the files: {e}"));
    }
    let taken = {
        let mut pending = windows.pending.lock().map_err(|_| "window state is poisoned")?;
        let free = !pending.contains_key(&label);
        if free {
            pending.insert(label, vec![first.id]);
        }
        free
    };
    let rest: Vec<u32> = opened.iter().skip(usize::from(taken)).map(|f| f.id).collect();
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        for id in rest {
            if let Err(e) = open_window(&app, vec![id]) {
                eprintln!("{e}");
            }
        }
    });
    Ok(())
}

/// Shows the last used window in front, also when it was minimized.
#[cfg(target_os = "windows")]
pub fn bring_forward(app: &AppHandle) {
    let Some(window) = app.get_webview_window(&target(app)) else { return };
    if let Err(e) = window.unminimize().and_then(|()| window.set_focus()) {
        eprintln!("cannot bring PDFiner forward: {e}");
    }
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
    if let Ok(mut started) = windows.started.lock() {
        started.remove(label);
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
