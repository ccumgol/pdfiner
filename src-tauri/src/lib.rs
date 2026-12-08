mod files;
mod scanner;

use tauri::{DragDropEvent, Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(files::FileRegistry::default())
        .manage(scanner::ScanStore::default())
        .setup(|_app| {
            scanner::clean_old_scans();
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                files::handle_drop(window.app_handle(), paths);
            }
        })
        .invoke_handler(tauri::generate_handler![
            files::open_pdf_dialog,
            files::read_opened,
            files::pick_save_target,
            files::overwrite_target,
            files::pick_output_folder,
            files::write_pdf_in_folder,
            files::write_pdf,
            scanner::list_scanners,
            scanner::scan,
            scanner::cancel_scan,
            scanner::read_scan_page,
            scanner::register_scan,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
