//! File access for the app.
//!
//! The web side never sends raw file paths. Paths only enter the app through
//! native dialogs run here, and the web side refers to them by numeric ids.
//! This keeps a compromised page from reading or writing arbitrary files.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

const PDF_MAGIC: &[u8] = b"%PDF-";
/// Pictures that open as one-page documents (the engine turns them into PDF).
const PICTURE_EXTENSIONS: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "bmp", "tif", "tiff", "webp", "heic", "heif", "avif",
];
/// Start bytes of those pictures: PNG, JPEG, GIF, BMP, TIFF (both byte orders).
/// WebP and HEIC/AVIF are found by `looks_like_foreign_picture`.
const PICTURE_MAGICS: &[&[u8]] = &[b"\x89PNG", b"\xff\xd8\xff", b"GIF8", b"BM", b"II*\0", b"MM\0*"];
/// Pictures written by "Export as Pictures", by extension.
const EXPORT_MAGICS: &[(&str, &[u8])] = &[("png", b"\x89PNG"), ("jpg", b"\xff\xd8\xff")];
const HEADER_SEARCH_LIMIT: usize = 1024;
const EDITED_SUFFIX: &str = "_edited";
/// For copies to send out, which cannot be edited any more.
const FINAL_SUFFIX: &str = "_final";
const MAX_FILE_NAME_CHARS: usize = 200;
const MAX_NAME_ATTEMPTS: u32 = 1000;
pub const DROPPED_EVENT: &str = "pdf-dropped";

#[derive(Default)]
pub struct FileRegistry {
    inner: Mutex<Registry>,
}

#[derive(Default)]
struct Registry {
    next_id: u32,
    opened: HashMap<u32, PathBuf>,
    save_targets: HashMap<u32, PathBuf>,
    folders: HashMap<u32, PathBuf>,
    /// Save targets already written, by target id, until the window keeps
    /// editing the new file (keep_saved) or forgets them.
    written: HashMap<u32, PathBuf>,
    /// Opened files that are fresh scans in the temporary scan folder:
    /// never overwritten, and saved to Documents by default.
    scanned: HashSet<u32>,
}

impl Registry {
    fn next(&mut self) -> u32 {
        self.next_id += 1;
        self.next_id
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct OpenedFile {
    pub id: u32,
    name: String,
    path: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SaveTarget {
    id: u32,
    path: String,
}

fn lock(registry: &FileRegistry) -> Result<std::sync::MutexGuard<'_, Registry>, String> {
    registry.inner.lock().map_err(|_| "file registry is poisoned".to_string())
}

/// `report.pdf` with `_edited` -> `report_edited.pdf`.
fn file_name_with(path: &Path, suffix: &str) -> String {
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "document".to_string());
    format!("{stem}{suffix}.pdf")
}

pub fn looks_like_pdf(bytes: &[u8]) -> bool {
    let head = &bytes[..bytes.len().min(HEADER_SEARCH_LIMIT)];
    head.windows(PDF_MAGIC.len()).any(|w| w == PDF_MAGIC)
}

pub fn looks_like_picture(bytes: &[u8]) -> bool {
    PICTURE_MAGICS.iter().any(|m| bytes.starts_with(m)) || looks_like_foreign_picture(bytes)
}

/// HEIF-family brands in an ISO media "ftyp" box: HEIC, HEIF and AVIF pictures.
const HEIF_BRANDS: &[&[u8]] = &[b"heic", b"heix", b"hevc", b"heim", b"heis", b"mif1", b"msf1", b"avif", b"avis"];

/// WebP, HEIC or AVIF: pictures the web view turns into PNG/JPEG before the PDF engine reads them.
fn looks_like_foreign_picture(bytes: &[u8]) -> bool {
    if bytes.len() < 12 {
        return false;
    }
    let webp = &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP";
    let heif = &bytes[4..8] == b"ftyp" && HEIF_BRANDS.contains(&&bytes[8..12]);
    webp || heif
}

fn display_name(path: &Path) -> String {
    path.file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default()
}

fn is_pdf_path(path: &Path) -> bool {
    path.extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("pdf"))
}

/// PDFs and the pictures that open as pages.
fn is_openable_path(path: &Path) -> bool {
    is_pdf_path(path)
        || path
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| PICTURE_EXTENSIONS.iter().any(|p| e.eq_ignore_ascii_case(p)))
}

fn register_opened(reg: &mut Registry, paths: impl IntoIterator<Item = PathBuf>) -> Vec<OpenedFile> {
    paths
        .into_iter()
        .map(|path| {
            let id = reg.next();
            let file = OpenedFile {
                id,
                name: display_name(&path),
                path: path.to_string_lossy().into_owned(),
            };
            reg.opened.insert(id, path);
            file
        })
        .collect()
}

/// The paths of opened files that stay where they are (not fresh scans), unknown ids skipped.
pub fn kept_paths(registry: &FileRegistry, ids: &[u32]) -> Result<Vec<PathBuf>, String> {
    let reg = lock(registry)?;
    Ok(ids
        .iter()
        .filter(|id| !reg.scanned.contains(id))
        .filter_map(|id| reg.opened.get(id).cloned())
        .collect())
}

/// Registers files the system asked the app to open: double-clicked, "Open
/// with", or dropped on its icon. Others than PDFs and pictures are left out.
pub fn register_from_system(registry: &FileRegistry, paths: impl IntoIterator<Item = PathBuf>) -> Result<Vec<OpenedFile>, String> {
    let wanted: Vec<PathBuf> = paths.into_iter().filter(|p| is_openable_path(p) && p.is_file()).collect();
    Ok(register_opened(&mut *lock(registry)?, wanted))
}

/// Files already opened (registered) under `ids`, unknown ids skipped.
pub fn opened_files(registry: &FileRegistry, ids: &[u32]) -> Result<Vec<OpenedFile>, String> {
    let reg = lock(registry)?;
    Ok(ids
        .iter()
        .filter_map(|id| {
            reg.opened.get(id).map(|path| OpenedFile {
                id: *id,
                name: display_name(path),
                path: path.to_string_lossy().into_owned(),
            })
        })
        .collect())
}

/// Registers a PDF made from a scan (kept in the temporary scan folder).
pub fn register_scanned(registry: &FileRegistry, path: PathBuf) -> Result<OpenedFile, String> {
    let mut reg = lock(registry)?;
    let file = register_opened(&mut reg, [path])
        .pop()
        .ok_or("cannot register the scan")?;
    reg.scanned.insert(file.id);
    Ok(file)
}

/// Registers a PDF an AI assistant asked to open (the path was checked by `mcp::paths`).
pub fn register_checked_open(registry: &FileRegistry, path: PathBuf) -> Result<OpenedFile, String> {
    let mut reg = lock(registry)?;
    register_opened(&mut reg, [path]).pop().ok_or_else(|| "cannot register the file".to_string())
}

/// Registers a new file an AI assistant may write, after the user approved it
/// in the app (the path was checked by `mcp::paths`).
pub fn register_checked_target(registry: &FileRegistry, path: PathBuf) -> Result<SaveTarget, String> {
    let mut reg = lock(registry)?;
    let id = reg.next();
    reg.save_targets.insert(id, path.clone());
    Ok(SaveTarget {
        id,
        path: path.to_string_lossy().into_owned(),
    })
}

const SCAN_FALLBACK_NAME: &str = "scan.pdf";

/// The file name the web side suggests (header `x-file-name`, URI-encoded),
/// or `fallback` when it is missing or unsafe.
pub fn requested_file_name(request: &Request<'_>, fallback: &str) -> String {
    header(request, "x-file-name")
        .ok()
        .and_then(percent_decode)
        .and_then(|n| sanitize_file_name(&n))
        .unwrap_or_else(|| fallback.to_string())
}

/// The file name the web side suggests for a scan, or a plain default.
pub fn scan_file_name(request: &Request<'_>) -> String {
    requested_file_name(request, SCAN_FALLBACK_NAME)
}

/// Dropped PDFs and where they landed (CSS pixels in the window).
#[derive(Serialize, Clone)]
pub struct Dropped {
    files: Vec<OpenedFile>,
    x: f64,
    y: f64,
}

/// Called from a window's drag-and-drop event: registers dropped PDFs
/// (files the user chose by dropping them) and tells that window.
pub fn handle_drop(app: &AppHandle, label: &str, paths: &[PathBuf], at: (f64, f64)) {
    let pdfs: Vec<PathBuf> = paths.iter().filter(|p| is_openable_path(p)).cloned().collect();
    if pdfs.is_empty() {
        return;
    }
    let registry = app.state::<FileRegistry>();
    let opened = match lock(&registry) {
        Ok(mut reg) => register_opened(&mut reg, pdfs),
        Err(e) => {
            eprintln!("drop ignored: {e}");
            return;
        }
    };
    let dropped = Dropped { files: opened, x: at.0, y: at.1 };
    if let Err(e) = app.emit_to(label, DROPPED_EVENT, dropped) {
        eprintln!("cannot send drop event: {e}");
    }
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
        .add_filter("PDF, PNG, JPEG…", &[&["pdf"], PICTURE_EXTENSIONS].concat())
        .blocking_pick_files();
    let Some(picked) = picked else {
        return Ok(Vec::new());
    };
    let paths = picked
        .into_iter()
        .map(|f| f.into_path().map_err(|e| format!("invalid path: {e}")))
        .collect::<Result<Vec<_>, _>>()?;
    let mut reg = lock(&registry)?;
    Ok(register_opened(&mut reg, paths))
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
    if !looks_like_pdf(&bytes) && !looks_like_picture(&bytes) {
        return Err(format!("{} is not a PDF or a picture", display_name(&path)));
    }
    Ok(Response::new(bytes))
}

/// Shows the save dialog, suggesting `<name>_edited.pdf` next to the source
/// (`<name>_final.pdf` for a copy to send out).
#[tauri::command]
pub async fn pick_save_target(
    source_id: u32,
    final_copy: bool,
    app: AppHandle,
    registry: State<'_, FileRegistry>,
) -> Result<Option<SaveTarget>, String> {
    let (source, scanned) = {
        let reg = lock(&registry)?;
        let source = reg
            .opened
            .get(&source_id)
            .cloned()
            .ok_or_else(|| format!("unknown file id {source_id}"))?;
        (source, reg.scanned.contains(&source_id))
    };
    let suffix = if final_copy { FINAL_SUFFIX } else { EDITED_SUFFIX };
    let (name, dir) = if scanned {
        (display_name(&source), app.path().document_dir().ok())
    } else {
        (file_name_with(&source, suffix), source.parent().map(Path::to_path_buf))
    };
    let mut dialog = app.dialog().file().add_filter("PDF", &["pdf"]).set_file_name(name);
    if let Some(dir) = dir {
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
    if reg.scanned.contains(&source_id) {
        return Err("a new scan has no file to overwrite; save it as a new file".into());
    }
    let path = reg
        .opened
        .get(&source_id)
        .cloned()
        .ok_or_else(|| format!("unknown file id {source_id}"))?;
    if !is_pdf_path(&path) {
        return Err("a picture is never overwritten with a PDF; save it as a new file".into());
    }
    let id = reg.next();
    reg.save_targets.insert(id, path.clone());
    Ok(SaveTarget {
        id,
        path: path.to_string_lossy().into_owned(),
    })
}

/// Shows a folder picker for split output, starting next to the source file.
#[tauri::command]
pub async fn pick_output_folder(
    source_id: u32,
    app: AppHandle,
    registry: State<'_, FileRegistry>,
) -> Result<Option<SaveTarget>, String> {
    let source = lock(&registry)?.opened.get(&source_id).cloned();
    let mut dialog = app.dialog().file();
    if let Some(dir) = source.as_deref().and_then(Path::parent) {
        dialog = dialog.set_directory(dir);
    }
    let Some(chosen) = dialog.blocking_pick_folder() else {
        return Ok(None);
    };
    let path = chosen.into_path().map_err(|e| format!("invalid path: {e}"))?;
    let mut reg = lock(&registry)?;
    let id = reg.next();
    reg.folders.insert(id, path.clone());
    Ok(Some(SaveTarget {
        id,
        path: path.to_string_lossy().into_owned(),
    }))
}

/// Accepts only a plain file name ending in .pdf: no folders, no "..", no control chars.
pub fn sanitize_file_name(name: &str) -> Option<String> {
    sanitize_name_with(name, "pdf")
}

/// A safe plain file name ending in `.{ext}` (any case), or None.
fn sanitize_name_with(name: &str, ext: &str) -> Option<String> {
    let name = name.trim();
    let forbidden = |c: char| c.is_control() || matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|');
    if name.is_empty()
        || name.chars().count() > MAX_FILE_NAME_CHARS
        || name.starts_with('.')
        || name.chars().any(forbidden)
        || !name.to_lowercase().ends_with(&format!(".{ext}"))
    {
        return None;
    }
    Some(name.to_string())
}

/// `dir/name.pdf`, or `dir/name (2).pdf` etc. if taken. Never overwrites.
fn free_path(dir: &Path, name: &str) -> Result<PathBuf, String> {
    let first = dir.join(name);
    if !first.exists() {
        return Ok(first);
    }
    let (stem, ext) = name.rsplit_once('.').unwrap_or((name, "pdf"));
    (2..MAX_NAME_ATTEMPTS)
        .map(|n| dir.join(format!("{stem} ({n}).{ext}")))
        .find(|p| !p.exists())
        .ok_or_else(|| format!("too many files named {name}"))
}

fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    // Write to a temp file first, then rename, so a crash never leaves half a PDF.
    let tmp = path.with_extension("part");
    fs::write(&tmp, bytes).map_err(|e| format!("cannot write {}: {e}", display_name(path)))?;
    fs::rename(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("cannot replace {}: {e}", display_name(path))
    })
}

fn header<'a>(request: &'a Request<'_>, name: &str) -> Result<&'a str, String> {
    request
        .headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| format!("missing {name} header"))
}

pub(crate) fn pdf_body<'a>(request: &'a Request<'_>) -> Result<&'a [u8], String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw PDF bytes".into());
    };
    if !looks_like_pdf(bytes) {
        return Err("refusing to write data that is not a PDF".into());
    }
    Ok(bytes)
}

/// Writes one split file into a chosen folder.
/// Headers: `x-folder-id`, `x-file-name` (URI-encoded). Returns the written path.
#[tauri::command]
pub fn write_pdf_in_folder(request: Request<'_>, registry: State<'_, FileRegistry>) -> Result<String, String> {
    let folder_id: u32 = header(&request, "x-folder-id")?
        .parse()
        .map_err(|_| "bad x-folder-id header")?;
    let raw_name = header(&request, "x-file-name")?;
    let decoded = percent_decode(raw_name).ok_or("bad x-file-name encoding")?;
    let name = sanitize_file_name(&decoded).ok_or("invalid file name")?;
    let bytes = pdf_body(&request)?;
    let dir = lock(&registry)?
        .folders
        .get(&folder_id)
        .cloned()
        .ok_or_else(|| format!("unknown folder {folder_id}"))?;
    let path = free_path(&dir, &name)?;
    write_atomic(&path, bytes)?;
    Ok(path.to_string_lossy().into_owned())
}

/// Writes one exported page picture into a chosen folder; never overwrites.
/// Headers: `x-folder-id`, `x-file-name` (URI-encoded, ending in .png or .jpg). Returns the written path.
#[tauri::command]
pub fn write_picture_in_folder(request: Request<'_>, registry: State<'_, FileRegistry>) -> Result<String, String> {
    let folder_id: u32 = header(&request, "x-folder-id")?
        .parse()
        .map_err(|_| "bad x-folder-id header")?;
    let decoded = percent_decode(header(&request, "x-file-name")?).ok_or("bad x-file-name encoding")?;
    let (name, magic) = EXPORT_MAGICS
        .iter()
        .find_map(|(ext, magic)| sanitize_name_with(&decoded, ext).map(|n| (n, *magic)))
        .ok_or("invalid picture file name")?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected raw picture bytes".into());
    };
    if !bytes.starts_with(magic) {
        return Err("the data does not match the picture type of its name".into());
    }
    let dir = lock(&registry)?
        .folders
        .get(&folder_id)
        .cloned()
        .ok_or_else(|| format!("unknown folder {folder_id}"))?;
    let path = free_path(&dir, &name)?;
    write_atomic(&path, bytes)?;
    Ok(path.to_string_lossy().into_owned())
}

/// Minimal %XX decoder for the file-name header (headers must be ASCII).
fn percent_decode(s: &str) -> Option<String> {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = s.get(i + 1..i + 3)?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// Writes raw PDF bytes (request body) to a save target (header `x-target-id`).
/// A target can be used once.
#[tauri::command]
pub fn write_pdf(request: Request<'_>, registry: State<'_, FileRegistry>) -> Result<(), String> {
    let target_id: u32 = header(&request, "x-target-id")?
        .parse()
        .map_err(|_| "bad x-target-id header")?;
    let bytes = pdf_body(&request)?;
    let path = lock(&registry)?
        .save_targets
        .remove(&target_id)
        .ok_or_else(|| format!("unknown save target {target_id}"))?;
    write_atomic(&path, bytes)?;
    let mut reg = lock(&registry)?;
    reg.written.clear();
    reg.written.insert(target_id, path);
    Ok(())
}

/// Makes the file just written to save target `target_id` an opened file,
/// so the window can go on editing it (Save As, "continue with the new file").
#[tauri::command]
pub fn keep_saved(target_id: u32, registry: State<'_, FileRegistry>) -> Result<OpenedFile, String> {
    let mut reg = lock(&registry)?;
    let path = reg
        .written
        .remove(&target_id)
        .ok_or_else(|| format!("nothing was saved to target {target_id}"))?;
    register_opened(&mut reg, [path])
        .pop()
        .ok_or_else(|| "could not register the saved file".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn webp_heic_and_avif_are_pictures() {
        assert!(looks_like_picture(b"RIFF\0\0\0\0WEBPVP8 "));
        assert!(looks_like_picture(b"\0\0\0\x18ftypheic\0\0\0\0"));
        assert!(looks_like_picture(b"\0\0\0\x1cftypavif\0\0\0\0"));
        assert!(!looks_like_picture(b"\0\0\0\x18ftypmp42\0\0\0\0"));
        assert!(!looks_like_picture(b"RIFF"));
    }

    #[test]
    fn system_files_must_exist_and_be_openable() {
        let pdf = std::env::temp_dir().join(format!("pdfiner-open-{}.pdf", std::process::id()));
        fs::write(&pdf, b"%PDF-").unwrap();
        let registry = FileRegistry::default();
        let gone = PathBuf::from("/no/such/file.pdf");
        let opened = register_from_system(&registry, [pdf.clone(), gone, PathBuf::from("--flag")]).unwrap();
        assert_eq!(opened.len(), 1);
        assert_eq!(kept_paths(&registry, &[opened[0].id, 99]).unwrap(), vec![pdf.clone()]);
        fs::remove_file(&pdf).unwrap();
    }

    #[test]
    fn scans_are_not_kept_paths() {
        let registry = FileRegistry::default();
        let scan = register_scanned(&registry, PathBuf::from("/tmp/scan.pdf")).unwrap();
        assert!(kept_paths(&registry, &[scan.id]).unwrap().is_empty());
    }

    #[test]
    fn final_name_adds_its_own_suffix() {
        assert_eq!(file_name_with(Path::new("/a/계약서.pdf"), FINAL_SUFFIX), "계약서_final.pdf");
    }

    #[test]
    fn edited_name_adds_suffix() {
        assert_eq!(file_name_with(Path::new("/a/b/report.pdf"), EDITED_SUFFIX), "report_edited.pdf");
    }

    #[test]
    fn edited_name_handles_korean_and_dots() {
        assert_eq!(file_name_with(Path::new("주보.2026.12.pdf"), EDITED_SUFFIX), "주보.2026.12_edited.pdf");
    }

    #[test]
    fn sanitizes_file_names() {
        assert_eq!(sanitize_file_name("주보_1-3.pdf").as_deref(), Some("주보_1-3.pdf"));
        assert_eq!(sanitize_file_name(" a.PDF ").as_deref(), Some("a.PDF"));
        for bad in ["../x.pdf", "a/b.pdf", "a\\b.pdf", ".hidden.pdf", "x.txt", "", "a:b.pdf", "a\nb.pdf"] {
            assert_eq!(sanitize_file_name(bad), None, "{bad:?} should be rejected");
        }
        assert_eq!(sanitize_file_name(&format!("{}.pdf", "a".repeat(300))), None);
    }

    #[test]
    fn decodes_percent_encoding() {
        assert_eq!(percent_decode("%EC%A3%BC%EB%B3%B4.pdf").as_deref(), Some("주보.pdf"));
        assert_eq!(percent_decode("a%2"), None);
        assert_eq!(percent_decode("%ZZ"), None);
    }

    #[test]
    fn free_path_never_overwrites() {
        let dir = std::env::temp_dir().join(format!("pdfiner-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("a.pdf"), b"%PDF-").unwrap();
        fs::write(dir.join("a (2).pdf"), b"%PDF-").unwrap();
        assert_eq!(free_path(&dir, "a.pdf").unwrap(), dir.join("a (3).pdf"));
        assert_eq!(free_path(&dir, "b.pdf").unwrap(), dir.join("b.pdf"));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn recognizes_pdf_paths() {
        assert!(is_pdf_path(Path::new("/x/Scan.PDF")));
        assert!(!is_pdf_path(Path::new("/x/scan.png")));
        assert!(is_openable_path(Path::new("/x/scan.PNG")));
        assert!(is_openable_path(Path::new("/x/photo.jpeg")));
        assert!(!is_openable_path(Path::new("/x/notes.txt")));
    }

    #[test]
    fn recognizes_pictures_and_their_names() {
        assert!(looks_like_picture(b"\x89PNG\r\n"));
        assert!(looks_like_picture(b"\xff\xd8\xff\xe0"));
        assert!(!looks_like_picture(b"%PDF-1.7"));
        assert_eq!(sanitize_name_with("doc_p001.png", "png").as_deref(), Some("doc_p001.png"));
        assert_eq!(sanitize_name_with("doc_p001.png", "jpg"), None);
        assert_eq!(sanitize_name_with("../x.png", "png"), None);
    }

    #[test]
    fn detects_pdf_header() {
        assert!(looks_like_pdf(b"%PDF-1.7\n..."));
        assert!(looks_like_pdf(b"\xEF\xBB\xBF%PDF-1.4"));
        assert!(!looks_like_pdf(b"PK\x03\x04 not a pdf"));
        assert!(!looks_like_pdf(b""));
    }
}
