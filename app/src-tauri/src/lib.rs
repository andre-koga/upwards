mod native_updates;
mod reel;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(reel::Reel::default())
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            reel::start_reel,
            reel::append_reel,
            reel::finish_reel,
            reel::discard_reel,
            native_updates::native_update_enabled,
            native_updates::check_native_update,
            native_updates::install_native_update,
            native_updates::restart_native_app,
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            if native_updates::native_update_enabled() {
                app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
