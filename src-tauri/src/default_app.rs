//! PDFiner as the app that opens PDFs: whether it is, and making it so.
//! macOS lets an app set itself when the person asks; Windows only lets the
//! person choose in Settings, so that page is opened there.

#[cfg(target_os = "macos")]
mod mac {
    use std::ffi::c_void;

    use objc2::rc::Retained;
    use objc2_foundation::NSString;

    const PDF_TYPE: &str = "com.adobe.pdf";
    /// `kLSRolesAll`.
    const ALL_ROLES: u32 = 0xFFFF_FFFF;

    // NSString and CFString are the same object ("toll-free bridged").
    #[link(name = "CoreServices", kind = "framework")]
    unsafe extern "C" {
        fn LSCopyDefaultRoleHandlerForContentType(content_type: *const c_void, role: u32) -> *mut NSString;
        fn LSSetDefaultRoleHandlerForContentType(content_type: *const c_void, role: u32, bundle_id: *const c_void) -> i32;
    }

    fn pointer(s: &NSString) -> *const c_void {
        std::ptr::from_ref(s).cast()
    }

    pub fn is_default(bundle_id: &str) -> bool {
        let pdf = NSString::from_str(PDF_TYPE);
        // SAFETY: takes a valid string and gives a string to release, or null.
        let found = unsafe { Retained::from_raw(LSCopyDefaultRoleHandlerForContentType(pointer(&pdf), ALL_ROLES)) };
        found.is_some_and(|id| id.to_string().eq_ignore_ascii_case(bundle_id))
    }

    pub fn make_default(bundle_id: &str) -> Result<(), String> {
        let (pdf, id) = (NSString::from_str(PDF_TYPE), NSString::from_str(bundle_id));
        // SAFETY: both are valid strings for the length of the call.
        match unsafe { LSSetDefaultRoleHandlerForContentType(pointer(&pdf), ALL_ROLES, pointer(&id)) } {
            0 => Ok(()),
            code => Err(format!("macOS did not change the default app (error {code})")),
        }
    }
}

/// True when PDFiner opens PDFs; None where that cannot be told.
#[tauri::command]
pub fn is_default_pdf_app(app: tauri::AppHandle) -> Option<bool> {
    #[cfg(target_os = "macos")]
    return Some(mac::is_default(&app.config().identifier));
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        None
    }
}

/// Makes PDFiner the app for PDFs, or opens the Windows page to choose it.
#[tauri::command]
pub async fn make_default_pdf_app(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return mac::make_default(&app.config().identifier);
    #[cfg(target_os = "windows")]
    {
        let _ = app;
        std::process::Command::new("explorer.exe")
            .arg("ms-settings:defaultapps")
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("could not open Windows Settings: {e}"))
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = app;
        Err("not available here".to_string())
    }
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    #[test]
    fn an_unknown_app_is_not_the_default() {
        assert!(!super::mac::is_default("org.example.no-such-app"));
    }
}
