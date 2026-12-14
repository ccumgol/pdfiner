mod doc_window;
mod dragout;
mod files;
mod google_fonts;
mod mcp;
mod ocr;
mod scanner;

use tauri::{DragDropEvent, Manager, RunEvent, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        // Updates on macOS, where PDFiner is downloaded directly (the web side only checks there;
        // the Microsoft Store updates the Windows app). Releases list them in latest.json.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(files::FileRegistry::default())
        .manage(scanner::ScanStore::default())
        .manage(mcp::McpBridge::default())
        .manage(doc_window::DocWindows::default())
        .manage(dragout::DragOut::default())
        .setup(|_app| {
            scanner::clean_old_scans();
            dragout::clean_old_drags();
            Ok(())
        })
        .on_window_event(on_window_event)
        .invoke_handler(tauri::generate_handler![
            files::open_pdf_dialog,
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
            dragout::drag_out,
            ocr::ocr_image,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                mcp::shutdown(&app.state::<mcp::McpBridge>());
            }
        });
}

fn on_window_event(window: &tauri::Window, event: &WindowEvent) {
    let app = window.app_handle();
    let label = window.label();
    match event {
        WindowEvent::DragDrop(DragDropEvent::Drop { paths, position }) => {
            if dragout::is_own_drop(&app.state::<dragout::DragOut>(), label, paths) {
                return;
            }
            let scale = window.scale_factor().unwrap_or(1.0);
            files::handle_drop(app, label, paths, (position.x / scale, position.y / scale));
        }
        WindowEvent::Focused(true) => doc_window::focused(&app.state::<doc_window::DocWindows>(), label),
        WindowEvent::Destroyed => doc_window::closed(app, label),
        _ => {}
    }
}

/// `PDFiner --mcp`: serves MCP on stdin/stdout for an AI assistant and
/// passes tool calls to the running app. No window is opened.
pub fn run_mcp() {
    mcp::stdio::run();
}
