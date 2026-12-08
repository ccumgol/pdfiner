//! macOS scanning through ImageCaptureCore.
//!
//! ImageCaptureCore objects are not thread-safe and report back through
//! delegate calls on the main run loop, so all of them live in a
//! thread-local on the main thread. Commands hop onto the main thread with
//! `run_on_main_thread` and wait for the delegate on a oneshot channel.

use std::cell::RefCell;
use std::path::PathBuf;
use std::time::Duration;

use objc2::rc::Retained;
use objc2::runtime::{NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{AllocAnyThread, define_class, msg_send};
use objc2_foundation::{NSError, NSIndexSet, NSPoint, NSRect, NSString, NSURL, NSUInteger};
use objc2_image_capture_core::{
    ICDevice, ICDeviceBrowser, ICDeviceBrowserDelegate, ICDeviceDelegate, ICDeviceLocationTypeMask, ICDeviceTypeMask,
    ICScannerBitDepth, ICScannerDevice, ICScannerDeviceDelegate, ICScannerFunctionalUnit,
    ICScannerFunctionalUnitDocumentFeeder, ICScannerFunctionalUnitType, ICScannerMeasurementUnit,
    ICScannerPixelDataType, ICScannerTransferMode,
};
use tauri::{AppHandle, Emitter};
use tokio::sync::oneshot;

use super::{ColorMode, SCAN_PAGE_EVENT, ScanOptions, ScanSource, ScannerInfo};

/// While no scanner is known, how long to keep looking and how often to check.
const SEARCH_WAIT: Duration = Duration::from_secs(8);
const SEARCH_POLL: Duration = Duration::from_millis(500);
/// A feeder full of pages at 600 dpi can take a while; past this we give up.
const SCAN_TIMEOUT: Duration = Duration::from_secs(15 * 60);
const DOCUMENT_NAME: &str = "page";
const JPEG_UTI: &str = "public.jpeg";
const PNG_UTI: &str = "public.png";

/// The scanned page files and the resolution the scanner actually used.
pub struct ScanOutput {
    pub pages: Vec<PathBuf>,
    pub dpi: u32,
}

type ScanReply = Result<ScanOutput, String>;

struct Job {
    device_id: String,
    options: ScanOptions,
    dir: PathBuf,
    pages: Vec<PathBuf>,
    /// The resolution set on the scanner (the nearest one it supports).
    dpi: u32,
    /// Set once we asked for a unit, so the unsolicited first
    /// `didSelectFunctionalUnit` after opening a session is ignored.
    unit_requested: bool,
    cancelled: bool,
    reply: oneshot::Sender<ScanReply>,
}

struct MacState {
    app: AppHandle,
    browser: Retained<ICDeviceBrowser>,
    // Kept alive: the browser and devices hold their delegate weakly.
    delegate: Retained<Delegate>,
    devices: Vec<Retained<ICScannerDevice>>,
    job: Option<Job>,
}

thread_local! {
    static STATE: RefCell<Option<MacState>> = const { RefCell::new(None) };
}

fn device_id(device: &ICDevice) -> String {
    unsafe { device.UUIDString() }.map(|s| s.to_string()).unwrap_or_default()
}

/// Runs `f` on the main thread and waits for its result.
async fn on_main<T: Send + 'static>(app: &AppHandle, f: impl FnOnce(&AppHandle) -> T + Send + 'static) -> Result<T, String> {
    let (tx, rx) = oneshot::channel();
    let handle = app.clone();
    app.run_on_main_thread(move || {
        let _ = tx.send(f(&handle));
    })
    .map_err(|e| format!("cannot reach the main thread: {e}"))?;
    rx.await.map_err(|_| "main thread task was dropped".to_string())
}

/// Starts looking for scanners if not done yet. Returns true when it just started.
fn ensure_browser(app: &AppHandle) -> bool {
    STATE.with(|cell| {
        if cell.borrow().is_some() {
            return false;
        }
        let delegate: Retained<Delegate> = unsafe { msg_send![Delegate::alloc(), init] };
        let browser = unsafe { ICDeviceBrowser::new() };
        let mask = ICDeviceTypeMask::Scanner.0
            | ICDeviceLocationTypeMask::Local.0
            | ICDeviceLocationTypeMask::Shared.0
            | ICDeviceLocationTypeMask::Bonjour.0
            | ICDeviceLocationTypeMask::Remote.0;
        unsafe {
            browser.setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
            browser.setBrowsedDeviceTypeMask(ICDeviceTypeMask(mask));
            browser.start();
        }
        *cell.borrow_mut() = Some(MacState { app: app.clone(), browser, delegate, devices: Vec::new(), job: None });
        true
    })
}

fn scanner_list() -> Vec<ScannerInfo> {
    STATE.with(|cell| {
        cell.borrow()
            .as_ref()
            .map(|state| {
                state
                    .devices
                    .iter()
                    .map(|d| ScannerInfo {
                        id: device_id(d),
                        name: unsafe { d.name() }.map(|n| n.to_string()).unwrap_or_default(),
                    })
                    .collect()
            })
            .unwrap_or_default()
    })
}

/// Scanners found so far. Network scanners can take a few seconds to show
/// up, so while none is known this keeps looking for up to `SEARCH_WAIT`.
pub async fn list(app: &AppHandle) -> Result<Vec<ScannerInfo>, String> {
    on_main(app, ensure_browser).await?;
    let deadline = tokio::time::Instant::now() + SEARCH_WAIT;
    loop {
        let found = on_main(app, |_| scanner_list()).await?;
        if !found.is_empty() || tokio::time::Instant::now() >= deadline {
            return Ok(found);
        }
        tokio::time::sleep(SEARCH_POLL).await;
    }
}

pub async fn scan(app: &AppHandle, options: ScanOptions, dir: PathBuf) -> ScanReply {
    let (tx, rx) = oneshot::channel();
    on_main(app, move |app| start_job(app, options, dir, tx)).await??;
    match tokio::time::timeout(SCAN_TIMEOUT, rx).await {
        Ok(Ok(reply)) => reply,
        Ok(Err(_)) => Err("cancelled".into()),
        Err(_) => {
            cancel(app);
            Err("timeout".into())
        }
    }
}

pub fn cancel(app: &AppHandle) {
    let result = app.run_on_main_thread(|| {
        let Some((device, scanning)) = with_job(|state, job| {
            job.cancelled = true;
            find_device(state, &job.device_id).map(|d| (d, job.unit_requested))
        })
        .flatten() else {
            return;
        };
        if scanning {
            unsafe { device.cancelScan() };
        } else {
            finish(&device, Err("cancelled".into()));
        }
    });
    if let Err(e) = result {
        eprintln!("cannot cancel the scan: {e}");
    }
}

fn find_device(state: &MacState, id: &str) -> Option<Retained<ICScannerDevice>> {
    state.devices.iter().find(|d| device_id(d) == id).cloned()
}

/// Runs `f` with the state and the current job, if any. The borrow ends
/// before the caller talks to ImageCaptureCore again.
fn with_job<T>(f: impl FnOnce(&MacState, &mut Job) -> T) -> Option<T> {
    STATE.with(|cell| {
        let mut guard = cell.borrow_mut();
        let state = guard.as_mut()?;
        let mut job = state.job.take()?;
        let out = f(state, &mut job);
        state.job = Some(job);
        Some(out)
    })
}

fn start_job(app: &AppHandle, options: ScanOptions, dir: PathBuf, reply: oneshot::Sender<ScanReply>) -> Result<(), String> {
    ensure_browser(app);
    let device = STATE.with(|cell| {
        let mut guard = cell.borrow_mut();
        let state = guard.as_mut().ok_or("scanner search did not start")?;
        if state.job.is_some() {
            return Err("busy".to_string());
        }
        let device = find_device(state, &options.scanner_id).ok_or("notFound")?;
        let device_id = options.scanner_id.clone();
        let dpi = options.dpi;
        state.job = Some(Job { device_id, options, dir, pages: Vec::new(), dpi, unit_requested: false, cancelled: false, reply });
        unsafe { device.setDelegate(Some(ProtocolObject::from_ref(&*state.delegate))) };
        Ok(device)
    })?;
    if unsafe { device.hasOpenSession() } {
        select_unit(&device);
    } else {
        unsafe { device.requestOpenSession() };
    }
    Ok(())
}

fn wanted_unit(source: ScanSource) -> ICScannerFunctionalUnitType {
    match source {
        ScanSource::Flatbed => ICScannerFunctionalUnitType::Flatbed,
        ScanSource::Feeder => ICScannerFunctionalUnitType::DocumentFeeder,
    }
}

fn selected_unit(device: &ICScannerDevice) -> Option<Retained<ICScannerFunctionalUnit>> {
    // Declared non-null in the headers but nil until a unit is chosen.
    unsafe { msg_send![device, selectedFunctionalUnit] }
}

/// Picks the unit the job asks for; scans right away if it is already selected.
fn select_unit(device: &ICScannerDevice) {
    let Some(wanted) = with_job(|_, job| {
        job.unit_requested = true;
        wanted_unit(job.options.source)
    }) else {
        return;
    };
    match selected_unit(device) {
        Some(unit) if unsafe { unit.r#type() } == wanted => configure_and_scan(device, &unit),
        _ => unsafe { device.requestSelectFunctionalUnit(wanted) },
    }
}

/// The supported resolution closest to `want`.
fn nearest_resolution(set: &NSIndexSet, want: NSUInteger) -> Option<NSUInteger> {
    let mut best: Option<NSUInteger> = None;
    let mut i = set.firstIndex();
    while i != objc2_foundation::NSNotFound as NSUInteger {
        if best.is_none_or(|b| i.abs_diff(want) < b.abs_diff(want)) {
            best = Some(i);
        }
        i = set.indexGreaterThanIndex(i);
    }
    best
}

fn configure_and_scan(device: &ICScannerDevice, unit: &ICScannerFunctionalUnit) {
    let Some((options, dir)) = with_job(|_, job| (job.options.clone(), job.dir.clone())) else {
        return;
    };
    let (pixels, depth, uti) = match options.color {
        ColorMode::Color => (ICScannerPixelDataType::RGB, ICScannerBitDepth::Depth8Bits, JPEG_UTI),
        ColorMode::Gray => (ICScannerPixelDataType::Gray, ICScannerBitDepth::Depth8Bits, JPEG_UTI),
        ColorMode::BlackWhite => (ICScannerPixelDataType::BW, ICScannerBitDepth::Depth1Bit, PNG_UTI),
    };
    let dpi = nearest_resolution(&*unsafe { unit.supportedResolutions() }, options.dpi as NSUInteger);
    if let Some(dpi) = dpi {
        with_job(|_, job| job.dpi = u32::try_from(dpi).unwrap_or(job.dpi));
    }
    unsafe {
        unit.setMeasurementUnit(ICScannerMeasurementUnit::Inches);
        if let Some(dpi) = dpi {
            unit.setResolution(dpi);
        }
        unit.setPixelDataType(pixels);
        unit.setBitDepth(depth);
        match unit.downcast_ref::<ICScannerFunctionalUnitDocumentFeeder>() {
            Some(feeder) => {
                if feeder.supportsDuplexScanning() {
                    feeder.setDuplexScanningEnabled(options.duplex);
                }
            }
            None => unit.setScanArea(NSRect::new(NSPoint::new(0.0, 0.0), unit.physicalSize())),
        }
        device.setTransferMode(ICScannerTransferMode::FileBased);
        device.setDownloadsDirectory(&NSURL::fileURLWithPath(&NSString::from_str(&dir.to_string_lossy())));
        device.setDocumentName(&NSString::from_str(DOCUMENT_NAME));
        device.setDocumentUTI(&NSString::from_str(uti));
        device.requestScan();
    }
}

/// Ends the job with `reply` and closes the scanner session.
fn finish(device: &ICDevice, reply: ScanReply) {
    let job = STATE.with(|cell| cell.borrow_mut().as_mut().and_then(|s| s.job.take()));
    if let Some(job) = job {
        let reply = if job.cancelled { Err("cancelled".into()) } else { reply };
        let _ = job.reply.send(reply);
    }
    if unsafe { device.hasOpenSession() } {
        unsafe { device.requestCloseSession() };
    }
}

fn is_job_device(device: &ICDevice) -> bool {
    let id = device_id(device);
    with_job(|_, job| job.device_id == id).unwrap_or(false)
}

fn error_text(error: &NSError) -> String {
    error.localizedDescription().to_string()
}

fn add_device(device: &ICDevice) {
    let Some(scanner) = device.downcast_ref::<ICScannerDevice>() else {
        return;
    };
    let id = device_id(device);
    STATE.with(|cell| {
        if let Some(state) = cell.borrow_mut().as_mut()
            && !state.devices.iter().any(|d| device_id(d) == id) {
                state.devices.push(Retained::from(scanner));
            }
    });
}

fn remove_device(device: &ICDevice) {
    if is_job_device(device) {
        finish(device, Err("disconnected".into()));
    }
    let id = device_id(device);
    STATE.with(|cell| {
        if let Some(state) = cell.borrow_mut().as_mut() {
            state.devices.retain(|d| device_id(d) != id);
        }
    });
}

fn page_arrived(url: &NSURL) {
    let Some(path) = url.path().map(|p| PathBuf::from(p.to_string())) else {
        return;
    };
    let Some((app, count)) = STATE.with(|cell| {
        let mut guard = cell.borrow_mut();
        let state = guard.as_mut()?;
        let job = state.job.as_mut()?;
        job.pages.push(path);
        Some((state.app.clone(), job.pages.len()))
    }) else {
        return;
    };
    if let Err(e) = app.emit(SCAN_PAGE_EVENT, count) {
        eprintln!("cannot send scan progress: {e}");
    }
}

fn scan_completed(device: &ICDevice, error: Option<&NSError>) {
    let Some((pages, dpi)) = with_job(|_, job| (job.pages.clone(), job.dpi)) else {
        return;
    };
    let reply = match error {
        Some(e) if pages.is_empty() => Err(error_text(e)),
        _ if pages.is_empty() => Err("noPages".into()),
        // Some scanners report an error when the feeder runs empty.
        _ => Ok(ScanOutput { pages, dpi }),
    };
    finish(device, reply);
}

define_class!(
    #[unsafe(super(NSObject))]
    #[name = "PDFinerScannerDelegate"]
    struct Delegate;

    unsafe impl NSObjectProtocol for Delegate {}

    unsafe impl ICDeviceBrowserDelegate for Delegate {
        #[unsafe(method(deviceBrowser:didAddDevice:moreComing:))]
        fn did_add(&self, _browser: &ICDeviceBrowser, device: &ICDevice, _more: bool) {
            add_device(device);
        }

        #[unsafe(method(deviceBrowser:didRemoveDevice:moreGoing:))]
        fn did_remove(&self, _browser: &ICDeviceBrowser, device: &ICDevice, _more: bool) {
            remove_device(device);
        }
    }

    unsafe impl ICDeviceDelegate for Delegate {
        #[unsafe(method(didRemoveDevice:))]
        fn device_removed(&self, device: &ICDevice) {
            remove_device(device);
        }

        #[unsafe(method(device:didOpenSessionWithError:))]
        fn session_opened(&self, device: &ICDevice, error: Option<&NSError>) {
            if let (Some(e), true) = (error, is_job_device(device)) {
                finish(device, Err(error_text(e)));
            }
        }

        #[unsafe(method(deviceDidBecomeReady:))]
        fn ready(&self, device: &ICDevice) {
            if let (Some(scanner), true) = (device.downcast_ref::<ICScannerDevice>(), is_job_device(device)) {
                select_unit(scanner);
            }
        }

        #[unsafe(method(device:didCloseSessionWithError:))]
        fn session_closed(&self, _device: &ICDevice, _error: Option<&NSError>) {}
    }

    unsafe impl ICScannerDeviceDelegate for Delegate {
        #[unsafe(method(scannerDevice:didSelectFunctionalUnit:error:))]
        fn unit_selected(&self, scanner: &ICScannerDevice, _unit: Option<&ICScannerFunctionalUnit>, error: Option<&NSError>) {
            let Some((requested, wanted)) = with_job(|_, job| (job.unit_requested, wanted_unit(job.options.source))) else {
                return;
            };
            if !requested {
                return;
            }
            if let Some(e) = error {
                finish(scanner, Err(error_text(e)));
                return;
            }
            match selected_unit(scanner) {
                Some(unit) if unsafe { unit.r#type() } == wanted => configure_and_scan(scanner, &unit),
                Some(_) => finish(scanner, Err("noSource".into())),
                // Right after a session opens, the scanner reports a selection
                // with no unit before the one we asked for; wait for that.
                None => {}
            }
        }

        #[unsafe(method(scannerDevice:didScanToURL:))]
        fn scanned_to(&self, _scanner: &ICScannerDevice, url: &NSURL) {
            page_arrived(url);
        }

        #[unsafe(method(scannerDevice:didCompleteScanWithError:))]
        fn scan_done(&self, scanner: &ICScannerDevice, error: Option<&NSError>) {
            scan_completed(scanner, error);
        }
    }
);

impl Drop for MacState {
    fn drop(&mut self) {
        unsafe { self.browser.stop() };
    }
}
