// The webview may only export to a new app-named MP4. No caller-provided paths.
use std::fs::{File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, State, ipc::{InvokeBody, Request}};

struct Pending {
    file: File,
    path: PathBuf,
    committed: bool,
}

impl Drop for Pending {
    fn drop(&mut self) {
        if !self.committed {
            let _ = std::fs::remove_file(&self.path);
        }
    }
}

#[derive(Default)]
pub struct Reel(Mutex<Option<Pending>>);

#[tauri::command]
pub fn start_reel(app: AppHandle, state: State<'_, Reel>) -> Result<(), String> {
    let mut slot = state.inner().0.lock().map_err(|_| "Busy")?;
    if slot.is_some() {
        return Err("Export already running".into());
    }
    #[cfg(target_os = "ios")]
    let directory = app.path().document_dir();
    #[cfg(not(target_os = "ios"))]
    let directory = app.path().download_dir();
    let directory = directory.map_err(|e| e.to_string())?;
    let id = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis();
    let path = directory.join(format!("Upwards-1SE-{id}.mp4"));
    let file = OpenOptions::new().write(true).create_new(true).open(&path).map_err(|e| e.to_string())?;
    *slot = Some(Pending { file, path, committed: false });
    Ok(())
}

#[tauri::command]
pub fn append_reel(request: Request<'_>, state: State<'_, Reel>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected video data".into());
    };
    let mut slot = state.inner().0.lock().map_err(|_| "Busy")?;
    let pending = slot.as_mut().ok_or("No export")?;
    pending.file.write_all(bytes).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn finish_reel(state: State<'_, Reel>) -> Result<String, String> {
    let mut export = state.inner().0.lock().map_err(|_| "Busy")?.take().ok_or("No export")?;
    export.file.sync_all().map_err(|e| e.to_string())?;
    export.committed = true;
    #[cfg(target_os = "ios")]
    return Ok(format!("Upwards/{}", export.path.file_name().unwrap().to_string_lossy()));
    #[cfg(not(target_os = "ios"))]
    Ok(export.path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn discard_reel(state: State<'_, Reel>) -> Result<(), String> {
    state.inner().0.lock().map_err(|_| "Busy")?.take();
    Ok(())
}
