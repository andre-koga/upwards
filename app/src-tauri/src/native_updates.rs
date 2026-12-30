//! Only a release built with the owner's public updater key enables this
//! capability. Tauri verifies the downloaded artifact's signature.
#[tauri::command]
pub fn native_update_enabled() -> bool {
    cfg!(target_os = "macos")
        && !cfg!(debug_assertions)
        && option_env!("UPWARDS_UPDATE_PUBLIC_KEY").is_some_and(|key| !key.is_empty())
}

#[tauri::command]
#[allow(unused_variables)]
pub async fn check_native_update(app: tauri::AppHandle) -> Result<Option<String>, String> {
    #[cfg(target_os = "macos")]
    {
        use tauri_plugin_updater::UpdaterExt;
        if native_update_enabled() {
            let updater = app.updater().map_err(|_| "Updater unavailable")?;
            let update = updater.check().await.map_err(|_| "Update check failed")?;
            return Ok(update.map(|item| item.version));
        }
    }
    Ok(None)
}

#[tauri::command]
#[allow(unused_variables)]
pub async fn install_native_update(
    app: tauri::AppHandle,
    version: String,
) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        use std::sync::atomic::{AtomicBool, Ordering};
        use tauri_plugin_updater::UpdaterExt;
        static INSTALLING: AtomicBool = AtomicBool::new(false);
        struct InstallGuard;
        impl Drop for InstallGuard {
            fn drop(&mut self) {
                INSTALLING.store(false, Ordering::Release);
            }
        }
        if !native_update_enabled() {
            return Err("Updater unavailable".into());
        }
        if INSTALLING.swap(true, Ordering::AcqRel) {
            return Err("Update already installing".into());
        }
        let _guard = InstallGuard;
        // Check again at installation time, never accept a URL or key from JS.
        let updater = app.updater().map_err(|_| "Updater unavailable")?;
        let update = updater.check().await.map_err(|_| "Update check failed")?
            .ok_or("Update no longer available")?;
        if update.version != version {
            return Err("Update changed; check again".into());
        }
        update.download_and_install(|_, _| {}, || {})
            .await.map_err(|_| "Update installation failed")?;
        return Ok(());
    }
    #[cfg(not(target_os = "macos"))]
    Err("Updater unavailable".into())
}

#[tauri::command]
#[allow(unused_variables)]
pub fn restart_native_app(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    if native_update_enabled() {
        app.restart();
    }
    Err("Restart unavailable".into())
}
