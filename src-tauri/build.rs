fn main() {
    let commands = tauri_build::AppManifest::new().commands(&[
        "snapshot",
        "authenticate",
        "send_message",
        "room_control",
        "library",
        "window_state",
        "update_prefs",
        "open_main",
        "move_companion",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands)).unwrap();
}
