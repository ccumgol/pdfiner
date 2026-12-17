//! Which windows have unsaved work, as the web side reports it, and holding
//! back quitting while there is any. Closing a window asks there (see
//! `useCloseGuard.ts`); quitting from the menu, the Dock or by logging out
//! does not close windows first on macOS, so it is caught here.

use std::collections::HashSet;
use std::sync::Mutex;

use tauri::{AppHandle, Manager, State, WebviewWindow};

#[derive(Default)]
pub struct Unsaved(Mutex<HashSet<String>>);

impl Unsaved {
    fn set(&self, label: &str, unsaved: bool) {
        // A poisoned lock still holds valid labels.
        let mut labels = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if unsaved {
            labels.insert(label.to_string());
        } else {
            labels.remove(label);
        }
    }

    fn any(&self) -> bool {
        !self.0.lock().unwrap_or_else(|e| e.into_inner()).is_empty()
    }
}

#[tauri::command]
pub fn set_unsaved(window: WebviewWindow, state: State<'_, Unsaved>, unsaved: bool) {
    state.set(window.label(), unsaved);
}

#[tauri::command]
pub fn any_unsaved(state: State<'_, Unsaved>) -> bool {
    state.any()
}

/// Forgets a window that closed.
pub fn closed(app: &AppHandle, label: &str) {
    app.state::<Unsaved>().set(label, false);
}

#[cfg(target_os = "macos")]
pub use mac::guard_quit;

#[cfg(target_os = "macos")]
mod mac {
    use std::sync::OnceLock;

    use objc2::ffi::class_addMethod;
    use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
    use objc2::{class, msg_send, sel};
    use tauri::{AppHandle, Manager};

    use super::Unsaved;

    /// `NSApplicationTerminateReply`.
    const TERMINATE_CANCEL: usize = 0;
    const TERMINATE_NOW: usize = 1;
    /// Objective-C type of `applicationShouldTerminate:` (unsigned long; self, selector, object).
    const SIGNATURE: &std::ffi::CStr = c"Q@:@";

    static APP: OnceLock<AppHandle> = OnceLock::new();

    /// Quitting with unsaved work closes the windows instead: each asks about
    /// its own, and the app ends by itself once the last one is closed.
    extern "C-unwind" fn should_terminate(_this: *mut AnyObject, _cmd: Sel, _sender: *mut AnyObject) -> usize {
        let Some(app) = APP.get() else { return TERMINATE_NOW };
        if !app.state::<Unsaved>().any() {
            return TERMINATE_NOW;
        }
        for (label, window) in app.webview_windows() {
            if let Err(e) = window.close() {
                eprintln!("cannot close window {label}: {e}");
            }
        }
        TERMINATE_CANCEL
    }

    /// Adds `applicationShouldTerminate:` to the app delegate, which Tauri
    /// leaves out. Call once, on the main thread.
    pub fn guard_quit(app: &AppHandle) {
        if APP.set(app.clone()).is_err() {
            return;
        }
        // SAFETY: on the main thread, after the app has its delegate. The added
        // function has the signature AppKit calls this method with, and the
        // method does not exist yet (class_addMethod never replaces one).
        unsafe {
            let ns_app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
            let delegate: *mut AnyObject = msg_send![ns_app, delegate];
            let Some(object) = delegate.as_ref() else { return };
            let class: *const AnyClass = object.class();
            let imp: Imp = std::mem::transmute(should_terminate as extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> usize);
            let added = class_addMethod(class.cast_mut(), sel!(applicationShouldTerminate:), imp, SIGNATURE.as_ptr());
            if !added.as_bool() {
                eprintln!("cannot ask about unsaved work when quitting");
                return;
            }
            // Set again: AppKit may remember which methods the delegate has.
            let _: () = msg_send![ns_app, setDelegate: delegate];
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_whether_any_window_has_unsaved_work() {
        let unsaved = Unsaved::default();
        assert!(!unsaved.any());
        unsaved.set("main", true);
        unsaved.set("doc-1", true);
        unsaved.set("main", false);
        assert!(unsaved.any());
        unsaved.set("doc-1", false);
        assert!(!unsaved.any());
    }
}
