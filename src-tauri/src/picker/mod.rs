//! Choosing files and folders, and handing finished files to the user.
//!
//! On the desktop the native dialogs give real paths and files are written
//! there directly. On Android the system's document picker gives content://
//! addresses instead: opened documents are copied into the app's private
//! folder, files are written there first and then copied to the document or
//! folder the user chose (`deliver`, `deliver_in_folder`). Either way the web
//! side only sees numeric ids (see `files`).

use std::path::PathBuf;

use tauri::ipc::Request;
use tauri::AppHandle;

use crate::files;

#[cfg(not(target_os = "android"))]
#[path = "desktop.rs"]
mod platform;
#[cfg(target_os = "android")]
#[path = "android.rs"]
mod platform;

#[cfg(target_os = "android")]
pub use platform::init;
pub use platform::{deliver, deliver_in_folder, pick_folder, pick_open, pick_save, take_viewed};

/// A file or folder the user chose: where the app reads and writes it, and
/// on Android the document it stands for.
#[derive(Debug, Clone, PartialEq)]
pub struct Picked {
    pub path: PathBuf,
    pub uri: Option<String>,
}

impl Picked {
    #[cfg_attr(target_os = "android", allow(dead_code))]
    pub fn at(path: PathBuf) -> Self {
        Self { path, uri: None }
    }
}

#[cfg_attr(not(target_os = "android"), allow(dead_code))]
const PDF_MIME: &str = "application/pdf";
const SHARE_FALLBACK_NAME: &str = "document.pdf";

/// The MIME type of a file PDFiner writes, from its name.
#[cfg_attr(not(target_os = "android"), allow(dead_code))]
pub fn mime_for(name: &str) -> &'static str {
    let lower = name.to_lowercase();
    if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        "image/jpeg"
    } else {
        PDF_MIME
    }
}

/// Hands a finished PDF (raw body, name in `x-file-name`) to another app
/// through the system's share sheet. Android only.
#[tauri::command]
pub async fn share_pdf(request: Request<'_>, app: AppHandle) -> Result<(), String> {
    let bytes = files::pdf_body(&request)?;
    let name = files::requested_file_name(&request, SHARE_FALLBACK_NAME);
    platform::share(&app, &bytes, &name)
}

/// Closes the app after Android's Back button and the unsaved-work question
/// (src/platform/back.ts). Android only.
#[tauri::command]
pub async fn leave_app(app: AppHandle) -> Result<(), String> {
    platform::leave(&app)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mime_follows_the_extension() {
        assert_eq!(mime_for("a.PNG"), "image/png");
        assert_eq!(mime_for("page 1.jpg"), "image/jpeg");
        assert_eq!(mime_for("계약서.pdf"), PDF_MIME);
    }
}
