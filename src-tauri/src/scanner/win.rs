//! Windows scanning through Windows.Devices.Scanners (the WinRT
//! `ImageScanner`, which drives the scanner's WIA driver).
//!
//! WinRT objects here are agile, so the whole scan runs on a blocking worker
//! thread and waits on each async operation with `join`. The running scan
//! operation is kept in `CURRENT` so `cancel` can stop it from any thread.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::{AppHandle, Emitter};
use windows::Devices::Enumeration::DeviceInformation;
use windows::Devices::Scanners::{
    IImageScannerSourceConfiguration, ImageScanner, ImageScannerColorMode, ImageScannerFormat,
    ImageScannerResolution, ImageScannerScanResult, ImageScannerScanSource,
};
use windows::Storage::StorageFolder;
use windows::core::{HRESULT, HSTRING, Interface};
use windows_future::{AsyncOperationProgressHandler, AsyncStatus, IAsyncOperationWithProgress};

use super::{ColorMode, SCAN_PAGE_EVENT, ScanOptions, ScanSource, ScannerInfo};

/// The scanned page files and the resolution the scanner actually used.
pub struct ScanOutput {
    pub pages: Vec<PathBuf>,
    pub dpi: u32,
}

type ScanOperation = IAsyncOperationWithProgress<ImageScannerScanResult, u32>;

/// The scan in progress, if any (also the "busy" flag).
static CURRENT: Mutex<Option<ScanOperation>> = Mutex::new(None);

// WIA error codes the wizard explains in its own words.
const WIA_ERROR_PAPER_EMPTY: HRESULT = HRESULT(0x8021_0003_u32 as i32);
const WIA_ERROR_OFFLINE: HRESULT = HRESULT(0x8021_0005_u32 as i32);
const WIA_ERROR_BUSY: HRESULT = HRESULT(0x8021_0006_u32 as i32);
const WIA_ERROR_DEVICE_COMMUNICATION: HRESULT = HRESULT(0x8021_000A_u32 as i32);
const E_ABORT: HRESULT = HRESULT(0x8000_4004_u32 as i32);

/// Scanners Windows knows about (USB and network ones it has installed).
pub async fn list(_app: &AppHandle) -> Result<Vec<ScannerInfo>, String> {
    blocking(list_now).await
}

pub async fn scan(app: &AppHandle, options: ScanOptions, dir: PathBuf) -> Result<ScanOutput, String> {
    let app = app.clone();
    blocking(move || scan_now(&app, &options, &dir)).await
}

/// Stops the scan in progress; `scan` then answers "cancelled".
pub fn cancel(_app: &AppHandle) {
    let Ok(current) = CURRENT.lock() else { return };
    if let Some(op) = current.as_ref()
        && let Err(e) = op.Cancel()
    {
        eprintln!("cannot cancel the scan: {e}");
    }
}

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| format!("scanner worker failed: {e}"))?
}

fn list_now() -> Result<Vec<ScannerInfo>, String> {
    let selector = ImageScanner::GetDeviceSelector().map_err(text)?;
    let found = DeviceInformation::FindAllAsyncAqsFilter(&selector).and_then(|op| op.join()).map_err(text)?;
    let mut scanners = Vec::new();
    for i in 0..found.Size().map_err(text)? {
        let info = found.GetAt(i).map_err(text)?;
        scanners.push(ScannerInfo { id: info.Id().map_err(text)?.to_string(), name: info.Name().map_err(text)?.to_string() });
    }
    Ok(scanners)
}

fn scan_now(app: &AppHandle, options: &ScanOptions, dir: &Path) -> Result<ScanOutput, String> {
    let scanner = ImageScanner::FromIdAsync(&HSTRING::from(options.scanner_id.as_str()))
        .and_then(|op| op.join())
        .map_err(|_| "notFound".to_string())?;
    let source = match options.source {
        ScanSource::Flatbed => ImageScannerScanSource::Flatbed,
        ScanSource::Feeder => ImageScannerScanSource::Feeder,
    };
    if !scanner.IsScanSourceSupported(source).unwrap_or(false) {
        return Err("noSource".into());
    }
    let config = configure(&scanner, options)?;
    let folder = StorageFolder::GetFolderFromPathAsync(&HSTRING::from(dir.as_os_str()))
        .and_then(|op| op.join())
        .map_err(text)?;
    let op = start(&scanner, source, &folder, app)?;
    let outcome = op.join();
    let cancelled = op.Status().is_ok_and(|s| s == AsyncStatus::Canceled);
    clear_current();
    let result = match outcome {
        Ok(result) => result,
        Err(_) if cancelled => return Err("cancelled".into()),
        Err(e) => return Err(scan_error(&e)),
    };
    let pages = scanned_paths(&result)?;
    if pages.is_empty() {
        return Err("noPages".into());
    }
    Ok(ScanOutput { pages, dpi: actual_dpi(&config, options.dpi) })
}

/// Starts the scan and records it as the current one; fails with "busy"
/// when another scan is still running.
fn start(
    scanner: &ImageScanner,
    source: ImageScannerScanSource,
    folder: &StorageFolder,
    app: &AppHandle,
) -> Result<ScanOperation, String> {
    let mut current = CURRENT.lock().map_err(|_| "scan state is poisoned".to_string())?;
    if current.is_some() {
        return Err("busy".into());
    }
    let op = scanner.ScanFilesToFolderAsync(source, folder).map_err(|e| scan_error(&e))?;
    let app = app.clone();
    let progress = AsyncOperationProgressHandler::new(move |_, pages| {
        if let Err(e) = app.emit(SCAN_PAGE_EVENT, *pages as usize) {
            eprintln!("cannot send scan progress: {e}");
        }
        Ok(())
    });
    op.SetProgress(&progress).map_err(text)?;
    *current = Some(op.clone());
    Ok(op)
}

fn clear_current() {
    match CURRENT.lock() {
        Ok(mut current) => *current = None,
        Err(e) => eprintln!("cannot clear the scan state: {e}"),
    }
}

/// Sets resolution, colour, file format and duplex on the chosen source.
fn configure(scanner: &ImageScanner, options: &ScanOptions) -> Result<IImageScannerSourceConfiguration, String> {
    let config: IImageScannerSourceConfiguration = match options.source {
        ScanSource::Flatbed => scanner.FlatbedConfiguration().and_then(|c| c.cast()),
        ScanSource::Feeder => {
            let feeder = scanner.FeederConfiguration().map_err(text)?;
            if feeder.CanScanDuplex().unwrap_or(false) {
                feeder.SetDuplex(options.duplex).map_err(text)?;
            }
            feeder.cast()
        }
    }
    .map_err(text)?;
    set_resolution(&config, options.dpi)?;
    set_color(&config, options.color)?;
    set_format(&config, options.color)?;
    Ok(config)
}

/// The requested resolution, kept within what the scanner offers.
fn set_resolution(config: &IImageScannerSourceConfiguration, dpi: u32) -> Result<(), String> {
    let min = config.MinResolution().map_err(text)?.DpiX;
    let max = config.MaxResolution().map_err(text)?.DpiX;
    let want = (dpi as f32).clamp(min.min(max), max.max(min));
    config.SetDesiredResolution(ImageScannerResolution { DpiX: want, DpiY: want }).map_err(text)
}

fn actual_dpi(config: &IImageScannerSourceConfiguration, asked: u32) -> u32 {
    match config.ActualResolution() {
        Ok(r) if r.DpiX >= 1.0 => r.DpiX.round() as u32,
        _ => asked,
    }
}

fn set_color(config: &IImageScannerSourceConfiguration, color: ColorMode) -> Result<(), String> {
    let mode = match color {
        ColorMode::Color => ImageScannerColorMode::Color,
        ColorMode::Gray => ImageScannerColorMode::Grayscale,
        ColorMode::BlackWhite => ImageScannerColorMode::Monochrome,
    };
    if config.IsColorModeSupported(mode).unwrap_or(false) {
        config.SetColorMode(mode).map_err(text)?;
    }
    Ok(())
}

/// JPEG for colour and grey (small, kept as-is in the PDF), PNG for black
/// and white (JPEG has no 1-bit form). Otherwise the scanner's own format,
/// which the PDF engine can also read (BMP, TIFF).
fn set_format(config: &IImageScannerSourceConfiguration, color: ColorMode) -> Result<(), String> {
    let preferred = match color {
        ColorMode::BlackWhite => [ImageScannerFormat::Png, ImageScannerFormat::Jpeg],
        _ => [ImageScannerFormat::Jpeg, ImageScannerFormat::Png],
    };
    if let Some(format) = preferred.into_iter().find(|f| config.IsFormatSupported(*f).unwrap_or(false)) {
        config.SetFormat(format).map_err(text)?;
    }
    Ok(())
}

fn scanned_paths(result: &ImageScannerScanResult) -> Result<Vec<PathBuf>, String> {
    let files = result.ScannedFiles().map_err(text)?;
    (0..files.Size().map_err(text)?)
        .map(|i| files.GetAt(i).and_then(|f| f.Path()).map(|p| PathBuf::from(p.to_os_string())).map_err(text))
        .collect()
}

/// The wizard's error code for a failed scan, or the system's message.
fn scan_error(e: &windows::core::Error) -> String {
    match e.code() {
        WIA_ERROR_PAPER_EMPTY => "noPages".into(),
        WIA_ERROR_BUSY => "busy".into(),
        WIA_ERROR_OFFLINE | WIA_ERROR_DEVICE_COMMUNICATION => "disconnected".into(),
        E_ABORT => "cancelled".into(),
        _ => text(e.clone()),
    }
}

fn text(e: windows::core::Error) -> String {
    let message = e.message();
    if message.is_empty() { format!("scanner error {}", e.code()) } else { message }
}
