#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod gpu_pipeline;

use gpu_pipeline::{probe_gpu_adapter, GpuAdapterInfo};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize, Deserialize)]
struct PluginSummary {
    file_name: String,
    payload: serde_json::Value,
}

/// Detect portable mode when `portable.flag` sits alongside the Windows executable.
fn resolve_data_dir() -> PathBuf {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            if dir.join("portable.flag").exists() {
                return dir.join("RustCutData");
            }
        }
    }
    std::env::temp_dir().join("RustCut")
}

#[tauri::command]
fn get_gpu_capabilities() -> GpuAdapterInfo {
    probe_gpu_adapter()
}

#[tauri::command]
fn is_portable_mode() -> bool {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|dir| dir.join("portable.flag").exists()))
        .unwrap_or(false)
}

#[tauri::command]
fn save_rustcut_file(file_path: String, contents: String) -> Result<(), String> {
    let path = Path::new(&file_path);
    match path.extension().and_then(|e| e.to_str()) {
        Some("rcproj") | Some("rctpl") | Some("rcplug") => {
            fs::write(path, contents).map_err(|e| format!("Failed to write file: {e}"))
        }
        _ => Err("Unsupported extension. Use .rcproj, .rctpl, or .rcplug.".into()),
    }
}

#[tauri::command]
fn load_installed_plugins() -> Result<Vec<PluginSummary>, String> {
    let plugins_dir = resolve_data_dir().join("plugins");
    fs::create_dir_all(&plugins_dir).map_err(|e| e.to_string())?;

    let mut plugins = Vec::new();
    for entry in fs::read_dir(&plugins_dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) == Some("rcplug") {
            if let Ok(raw) = fs::read_to_string(&path) {
                if let Ok(payload) = serde_json::from_str::<serde_json::Value>(&raw) {
                    plugins.push(PluginSummary {
                        file_name: entry.file_name().to_string_lossy().to_string(),
                        payload,
                    });
                }
            }
        }
    }
    Ok(plugins)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_gpu_capabilities,
            is_portable_mode,
            save_rustcut_file,
            load_installed_plugins
        ])
        .run(tauri::generate_context!())
        .expect("error while running RustCut");
}
