mod default_app;
mod doc_window;
#[cfg(desktop)]
mod dragout;
mod files;
mod google_fonts;
mod ipc_body;
mod mcp;
mod ocr;
mod picker;
mod recent;
mod scanner;
mod support;
mod unsaved;

use tauri::{DragDropEvent, Manager, RunEvent, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // HTTPS (Google Fonts, and Tauri's own requests to the dev server on Android) uses rustls
    // with ring. Installing it twice is harmless, so the result is not needed.
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
    let builder = tauri::Builder::default();
    // Has to be the first plugin: a second PDFiner hands over its files and ends before anything else starts.
    #[cfg(target_os = "windows")]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
        report(doc_window::open_from_system(app, argument_files(args, std::path::Path::new(&cwd))));
        doc_window::bring_forward(app);
    }));
    // Updates on macOS, where PDFiner is downloaded directly (the web side only checks there;
    // the Microsoft Store updates the Windows app). Releases list them in latest.json.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(dragout::DragOut::default());
    // Opening and saving through the system's document picker (FilesPlugin.kt).
    #[cfg(target_os = "android")]
    let builder = builder.plugin(picker::init());
    builder
        .plugin(tauri_plugin_dialog::init())
        .manage(files::FileRegistry::default())
        .manage(scanner::ScanStore::default())
        .manage(mcp::McpBridge::default())
        .manage(doc_window::DocWindows::default())
        .manage(unsaved::Unsaved::default())
        .manage(recent::RecentLock::default())
        .setup(|_app| {
            #[cfg(target_os = "macos")]
            unsaved::guard_quit(_app.handle());
            scanner::clean_old_scans();
            #[cfg(desktop)]
            dragout::clean_old_drags();
            // Windows hands over double-clicked files as arguments; macOS with RunEvent::Opened.
            #[cfg(all(desktop, not(target_os = "macos")))]
            report(std::env::current_dir().map_err(|e| format!("no current folder: {e}")).and_then(|cwd| {
                doc_window::open_from_system(_app.handle(), argument_files(std::env::args_os(), &cwd))
            }));
            Ok(())
        })
        .on_window_event(on_window_event)
        .invoke_handler(tauri::generate_handler![
            files::open_pdf_dialog,
            files::viewed_files,
            files::read_opened,
            files::pick_save_target,
            files::overwrite_target,
            files::pick_output_folder,
            files::write_pdf_in_folder,
            files::write_pdf,
            files::keep_saved,
            files::write_picture_in_folder,
            google_fonts::google_fonts_list,
            google_fonts::google_font_file,
            scanner::list_scanners,
            scanner::scan,
            scanner::cancel_scan,
            scanner::read_scan_page,
            scanner::register_scan,
            scanner::keep_pdf,
            mcp::mcp_set_enabled,
            mcp::mcp_reply,
            mcp::mcp_open_path,
            mcp::mcp_save_target,
            doc_window::new_window,
            doc_window::start_files,
            #[cfg(desktop)]
            dragout::drag_out,
            picker::share_pdf,
            picker::leave_app,
            ipc_body::upload_part,
            ocr::ocr_image,
            support::open_support_page,
            unsaved::set_unsaved,
            unsaved::any_unsaved,
            recent::recent_files,
            recent::note_recent,
            recent::open_recent,
            recent::clear_recent,
            default_app::is_default_pdf_app,
            default_app::make_default_pdf_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| match event {
            RunEvent::Exit => mcp::shutdown(&app.state::<mcp::McpBridge>()),
            #[cfg(target_os = "macos")]
            RunEvent::Opened { urls } => {
                report(doc_window::open_from_system(app, urls.iter().filter_map(|u| u.to_file_path().ok())));
            }
            _ => {}
        });
}

#[cfg_attr(mobile, allow(dead_code))]
fn report(result: Result<(), String>) {
    if let Err(e) = result {
        eprintln!("{e}");
    }
}

/// The files named on a command line (its first part is the program) that was given in folder `cwd`.
#[cfg(any(all(desktop, not(target_os = "macos")), test))]
fn argument_files<A: AsRef<std::path::Path>>(args: impl IntoIterator<Item = A>, cwd: &std::path::Path) -> Vec<std::path::PathBuf> {
    args.into_iter().skip(1).map(|a| cwd.join(a)).collect()
}

fn on_window_event(window: &tauri::Window, event: &WindowEvent) {
    let app = window.app_handle();
    let label = window.label();
    match event {
        WindowEvent::DragDrop(DragDropEvent::Drop { paths, position }) => {
            #[cfg(desktop)]
            if dragout::is_own_drop(&app.state::<dragout::DragOut>(), label, paths) {
                return;
            }
            let scale = window.scale_factor().unwrap_or(1.0);
            files::handle_drop(app, label, paths, (position.x / scale, position.y / scale));
        }
        WindowEvent::Focused(true) => doc_window::focused(&app.state::<doc_window::DocWindows>(), label),
        WindowEvent::Destroyed => {
            unsaved::closed(app, label);
            doc_window::closed(app, label);
        }
        _ => {}
    }
}

/// `PDFiner --mcp`: serves MCP on stdin/stdout for an AI assistant and
/// passes tool calls to the running app. No window is opened.
pub fn run_mcp() {
    mcp::stdio::run();
}

#[cfg(test)]
mod tests {
    use std::path::{Path, PathBuf};

    use super::argument_files;

    #[test]
    fn argument_files_leave_out_the_program_and_start_from_the_folder() {
        let files = argument_files(["pdfiner", "계약서.pdf", "/tmp/a b.pdf"], Path::new("/docs"));
        assert_eq!(files, [PathBuf::from("/docs/계약서.pdf"), PathBuf::from("/tmp/a b.pdf")]);
        assert!(argument_files(["pdfiner"], Path::new("/docs")).is_empty());
    }
}
