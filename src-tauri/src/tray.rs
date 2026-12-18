use crate::windows;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
    AppHandle,
};

pub fn install(app: &AppHandle) -> tauri::Result<()> {
    let item = |id: &str, title: &str| MenuItem::with_id(app, id, title, true, None::<&str>);
    let open = item("open", "Open Kasama")?;
    let toggle = item("toggle", "Show / hide companion")?;
    let settings = item("settings", "Settings")?;
    let quit = item("quit", "Quit")?;
    let menu = Menu::with_items(app, &[&open, &toggle, &settings, &quit])?;
    TrayIconBuilder::with_id("soul")
        .icon(app.default_window_icon().expect("bundled icon").clone())
        .tooltip("Kasama")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => windows::restore(app, None),
            "settings" => windows::restore(app, Some(windows::Page::Settings)),
            "toggle" => windows::toggle(app),
            "quit" => {
                windows::save(app);
                app.exit(0)
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::DoubleClick {
                    button: MouseButton::Left,
                    ..
                }
            ) {
                windows::restore(tray.app_handle(), None)
            }
        })
        .build(app)?;
    Ok(())
}
