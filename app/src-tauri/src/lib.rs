mod app_paths;
mod app_state;
mod commands;
mod last_state_snapshot;
mod native_window_close;
mod preset_repository;
mod session_prewarm;
mod storage_repository;

use app_state::AppState;
use std::io;
use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    configure_portable_webview_storage();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { .. } => {
                cleanup_runtime_before_close(window);
                std::process::exit(0);
            }
            WindowEvent::Destroyed => {
                cleanup_runtime_before_close(window);
                std::process::exit(0);
            }
            _ => {}
        })
        .setup(|app| {
            native_window_close::install_for_main_window(app.handle());

            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            let state = app.state::<AppState>();
            let recovery = storage_repository::recover_startup_state(&app.handle());
            state
                .set_bootstrap_warnings(recovery.warnings)
                .map_err(io::Error::other)?;

            if let Some(mut restored_state) = recovery.restored_state {
                app_paths::sanitize_session_paths_for_portable(&app.handle(), &mut restored_state)
                    .map_err(io::Error::other)?;

                state
                    .replace_session(restored_state)
                    .map_err(format_validation_io_error)?;
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::session::get_default_session,
            commands::session::load_current_session,
            commands::session::get_preset_catalog,
            commands::session::save_layer_preset,
            commands::session::apply_session_template,
            commands::session::replace_session,
            commands::export::get_export_snapshot,
            commands::export::get_default_export_directory,
            commands::export::pick_export_directory,
            commands::export::start_export_render,
            commands::export::cancel_export_render,
            commands::storage::get_last_state_snapshot,
            commands::storage::get_bootstrap_warnings,
            commands::storage::pick_subliminal_audio_file,
            commands::storage::prewarm_subliminal_audio_source,
            commands::preview::get_preview_snapshot,
            commands::preview::start_preview,
            commands::preview::pause_preview,
            commands::preview::stop_preview,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn format_validation_io_error(issues: Vec<session_schema::ValidationIssue>) -> io::Error {
    io::Error::other(
        issues
            .into_iter()
            .map(|issue| format!("{}: {}", issue.path, issue.message))
            .collect::<Vec<_>>()
            .join(" | "),
    )
}

fn cleanup_runtime_before_close(window: &tauri::Window) {
    let state = window.state::<AppState>();
    state.shutdown_runtime();
}

#[cfg(windows)]
fn configure_portable_webview_storage() {
    let Ok(webview_data_root) = app_paths::resolve_webview_data_root() else {
        return;
    };

    if let Err(error) = std::fs::create_dir_all(&webview_data_root) {
        eprintln!(
            "failed to create portable WebView2 data folder '{}': {error}",
            webview_data_root.display()
        );
        return;
    }

    unsafe {
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", &webview_data_root);
    }
}
