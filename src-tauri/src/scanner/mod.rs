//! Scanning from the scan clean-up wizard.
//!
//! The platform part (`mac` or `win`) talks to the scanner and
//! writes one image file per page into a fresh folder under the app's
//! temporary scan folder. The web side reads the pages back by index (never
//! by path), turns them into a PDF with the PDF engine, and hands the PDF to
//! `register_scan`, which keeps it as the opened "original" of a new
//! document.

#[cfg(target_os = "macos")]
mod mac;
#[cfg(target_os = "macos")]
use mac as platform;
#[cfg(target_os = "windows")]
mod win;
#[cfg(target_os = "windows")]
use win as platform;

use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::ipc::{Request, Response};
use tauri::{AppHandle, State};

use crate::files::{self, FileRegistry, OpenedFile};

/// Sent to the web side after each page arrives.
pub const SCAN_PAGE_EVENT: &str = "scan-page";
const SCAN_ROOT_DIR: &str = "pdfiner-scans";
const MIN_DPI: u32 = 75;
const MAX_DPI: u32 = 1200;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ScannerInfo {
    pub id: String,
    pub name: String,
}

#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum ScanSource {
    Flatbed,
    Feeder,
}

#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum ColorMode {
    Color,
    Gray,
    BlackWhite,
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ScanOptions {
    pub scanner_id: String,
    pub source: ScanSource,
    pub dpi: u32,
    pub color: ColorMode,
    pub duplex: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanResult {
    pub pages: usize,
    pub dpi: u32,
}

/// The pages of the last scan, which the web side reads back by index.
#[derive(Default)]
pub struct ScanStore {
    inner: Mutex<Option<ScanSession>>,
}

struct ScanSession {
    dir: PathBuf,
    pages: Vec<PathBuf>,
}

fn scan_root() -> PathBuf {
    std::env::temp_dir().join(SCAN_ROOT_DIR)
}

/// Removes scans left over from earlier runs. Saved documents live elsewhere.
pub fn clean_old_scans() {
    let root = scan_root();
    if root.exists()
        && let Err(e) = fs::remove_dir_all(&root) {
            eprintln!("cannot remove old scans: {e}");
        }
}

fn new_session_dir() -> Result<PathBuf, String> {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    let dir = scan_root().join(stamp.to_string());
    fs::create_dir_all(&dir).map_err(|e| format!("cannot create scan folder: {e}"))?;
    Ok(dir)
}

fn lock(store: &ScanStore) -> Result<std::sync::MutexGuard<'_, Option<ScanSession>>, String> {
    store.inner.lock().map_err(|_| "scan store is poisoned".to_string())
}

/// Scanners the system can reach (USB and network).
#[tauri::command]
pub async fn list_scanners(app: AppHandle) -> Result<Vec<ScannerInfo>, String> {
    #[cfg(any(target_os = "macos", target_os = "windows"))]
    return platform::list(&app).await;
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = app;
        Err("unsupported".into())
    }
}

/// Scans with `options`; resolves when the scanner has finished, with the
/// resolution actually used (the nearest one the scanner supports).
#[tauri::command]
pub async fn scan(app: AppHandle, options: ScanOptions, store: State<'_, ScanStore>) -> Result<ScanResult, String> {
    let dpi = options.dpi.clamp(MIN_DPI, MAX_DPI);
    let options = ScanOptions { dpi, ..options };
    let dir = new_session_dir()?;
    #[cfg(any(target_os = "macos", target_os = "windows"))]
    let platform::ScanOutput { pages, dpi } = platform::scan(&app, options, dir.clone()).await?;
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let (pages, dpi): (Vec<PathBuf>, u32) = {
        let _ = (&app, options, dpi);
        return Err("unsupported".into());
    };
    let count = pages.len();
    *lock(&store)? = Some(ScanSession { dir, pages });
    Ok(ScanResult { pages: count, dpi })
}

#[tauri::command]
pub fn cancel_scan(app: AppHandle) {
    #[cfg(any(target_os = "macos", target_os = "windows"))]
    platform::cancel(&app);
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let _ = app;
}

/// The image of page `index` of the last scan, as raw bytes.
#[tauri::command]
pub fn read_scan_page(index: usize, store: State<'_, ScanStore>) -> Result<Response, String> {
    let path = lock(&store)?
        .as_ref()
        .and_then(|s| s.pages.get(index).cloned())
        .ok_or_else(|| format!("no scanned page {index}"))?;
    fs::read(&path).map(Response::new).map_err(|e| format!("cannot read scanned page: {e}"))
}

/// Keeps the PDF made from the last scan and opens it as a document.
#[tauri::command]
pub fn register_scan(
    request: Request<'_>,
    store: State<'_, ScanStore>,
    registry: State<'_, FileRegistry>,
) -> Result<OpenedFile, String> {
    let bytes = files::pdf_body(&request)?;
    let dir = lock(&store)?
        .as_ref()
        .map(|s| s.dir.clone())
        .ok_or("no scan to keep")?;
    let path = dir.join(files::scan_file_name(&request));
    fs::write(&path, bytes).map_err(|e| format!("cannot keep the scan: {e}"))?;
    files::register_scanned(&registry, path)
}

/// Keeps a PDF the app made itself (pages copied from one side of split
/// view to the other) and opens it as a document. Each call gets a new
/// temporary folder, so a later copy never replaces an earlier one. Like a
/// scan, it is saved as a new file rather than overwritten.
#[tauri::command]
pub fn keep_pdf(request: Request<'_>, registry: State<'_, FileRegistry>) -> Result<OpenedFile, String> {
    let bytes = files::pdf_body(&request)?;
    let path = new_session_dir()?.join(files::scan_file_name(&request));
    fs::write(&path, bytes).map_err(|e| format!("cannot keep the copied pages: {e}"))?;
    files::register_scanned(&registry, path)
}
