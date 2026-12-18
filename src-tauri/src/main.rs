#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod api;
mod session;
mod state;
mod tray;
mod windows;

use tauri::Manager;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            windows::restore(app, None)
        }))
        .setup(|app| {
            let dir = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            app.manage(windows::Desktop::load(dir.join("preferences.json")));
            app.manage(state::Backend::new(dir).map_err(std::io::Error::other)?);
            // The first webview can invoke snapshot/window_state while the second
            // is still being constructed. Register both services before either page.
            for config in &app.config().app.windows {
                tauri::WebviewWindowBuilder::from_config(app.handle(), config)?.build()?;
            }
            tray::install(app.handle())?;
            state::start(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            state::snapshot,
            state::authenticate,
            state::send_message,
            state::room_control,
            state::library,
            windows::window_state,
            windows::open_main,
            windows::move_companion,
            windows::update_prefs
        ])
        .on_window_event(windows::on_event)
        .run(tauri::generate_context!())
        .expect("Could not start Kasama");
}
