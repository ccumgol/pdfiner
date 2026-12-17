//! Opens the page where people can support PDFiner in the web browser.
//! The address is fixed here, so the web side cannot open anything else.

/// Same address as in src/platform/support.ts.
#[cfg(target_os = "macos")]
const SUPPORT_URL: &str = "https://buymeacoffee.com/ccumgol";

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn open_support_page() -> Result<(), String> {
    let status = std::process::Command::new("/usr/bin/open")
        .arg(SUPPORT_URL)
        .status()
        .map_err(|e| format!("could not open the web browser: {e}"))?;
    if status.success() {
        Ok(())
    } else {
        Err(format!("could not open the web browser: {status}"))
    }
}

/// The link is shown only on a Mac.
#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub async fn open_support_page() -> Result<(), String> {
    Err("not available here".to_string())
}
