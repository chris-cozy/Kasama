use crate::state::{self, Backend};
use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf, sync::Mutex};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, Window, WindowEvent,
};

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(default)]
pub struct Preferences {
    companion: bool,
    // Preserve the previous style choice on disk while only Starlight is offered.
    starlight: bool,
    previews: bool,
    reduce: bool,
    three: bool,
    monitor: bool,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            companion: false,
            starlight: true,
            previews: false,
            reduce: false,
            three: true,
            monitor: true,
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Patch {
    companion: Option<bool>,
    previews: Option<bool>,
    reduce: Option<bool>,
    three: Option<bool>,
    monitor: Option<bool>,
}

impl Patch {
    fn for_companion(&self) -> bool {
        // The floating window may only hide itself.
        self.companion == Some(false)
            && self.previews.is_none()
            && self.reduce.is_none()
            && self.three.is_none()
            && self.monitor.is_none()
    }
}

#[derive(Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Page {
    Chat,
    History,
    Profile,
    Settings,
    Journal,
    Library,
    Room,
}

#[derive(Clone, Copy, Serialize)]
struct Target {
    page: Page,
    seq: u64,
}

#[derive(Default, Serialize, Deserialize)]
struct Data {
    prefs: Preferences,
    position: Option<[i32; 2]>,
    // Store size in logical pixels so it follows the destination display's DPI.
    size: Option<[f64; 2]>,
    #[serde(skip)]
    resize_save: Option<tauri::async_runtime::JoinHandle<()>>,
    #[serde(skip)]
    revision: u64,
    #[serde(skip)]
    target: Option<Target>,
    #[serde(skip)]
    minimized: bool,
}

pub struct Desktop {
    path: PathBuf,
    data: Mutex<Data>,
}

impl Desktop {
    pub fn load(path: PathBuf) -> Self {
        let data = fs::read(&path)
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default();
        Self {
            path,
            data: Mutex::new(data),
        }
    }
    fn save(&self, data: &Data) -> std::io::Result<()> {
        let tmp = self.path.with_extension("tmp");
        fs::write(&tmp, serde_json::to_vec(data)?)?;
        fs::rename(tmp, &self.path)
    }
}

pub fn save(app: &AppHandle) {
    let desktop = app.state::<Desktop>();
    let data = desktop.data.lock().unwrap();
    if desktop.save(&data).is_err() {
        eprintln!("Could not save desktop preferences");
    }
}

#[derive(Serialize, Clone)]
pub struct WindowState {
    revision: u64,
    prefs: Preferences,
    visible: bool,
    target: Option<Target>,
}

fn shown(w: &WebviewWindow) -> bool {
    w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(true)
}

pub fn visible(app: &AppHandle) -> bool {
    app.webview_windows().values().any(shown)
}

#[tauri::command]
pub fn window_state(window: WebviewWindow) -> WindowState {
    let visible = shown(&window);
    let d = window.state::<Desktop>();
    let data = d.data.lock().unwrap();
    WindowState {
        revision: data.revision,
        prefs: data.prefs,
        visible,
        target: if window.label() == "main" {
            data.target
        } else {
            None
        },
    }
}

fn publish(app: &AppHandle) {
    let desktop = app.state::<Desktop>();
    desktop.data.lock().unwrap().revision += 1;
    for (label, window) in app.webview_windows() {
        let _ = app.emit_to(label, "desktop-window", window_state(window));
    }
}

pub fn restore(app: &AppHandle, page: Option<Page>) {
    if let Some(w) = app.get_webview_window("main") {
        if let Some(page) = page {
            let desktop = app.state::<Desktop>();
            let mut data = desktop.data.lock().unwrap();
            data.target = Some(Target {
                page,
                seq: data.revision + 1,
            });
        }
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        publish(app);
        state::wake(app);
    }
}

#[tauri::command]
pub fn open_main(app: AppHandle, page: Page) {
    restore(&app, Some(page))
}

const DEFAULT_SIZE: [f64; 2] = [312., 452.];

fn fit(
    saved: Option<[i32; 2]>,
    logical: [f64; 2],
    origin: [i32; 2],
    area: [u32; 2],
    scale: f64,
) -> ([i32; 2], [u32; 2]) {
    let mut pos = origin;
    let mut size = [0; 2];
    for axis in 0..2 {
        let min = ([284., 340.][axis] * scale).round() as u32;
        size[axis] = ((logical[axis] * scale).round() as u32)
            .min(area[axis])
            .max(min);
        let end = origin[axis] + area[axis].saturating_sub(size[axis]) as i32;
        let at = saved
            .map(|p| p[axis])
            .unwrap_or(end - (20. * scale).round() as i32);
        pos[axis] = at.clamp(origin[axis], end);
    }
    (pos, size)
}

fn place(w: &WebviewWindow) -> tauri::Result<()> {
    let (pos, size) = {
        let desktop = w.state::<Desktop>();
        let data = desktop.data.lock().unwrap();
        (data.position, data.size.unwrap_or(DEFAULT_SIZE))
    };
    let screens = w.available_monitors()?;
    let matching = pos.and_then(|[x, y]| {
        screens.iter().find(|m| {
            let o = m.position();
            x >= o.x
                && y >= o.y
                && x < o.x + m.size().width as i32
                && y < o.y + m.size().height as i32
        })
    });
    if let Some(screen) = matching
        .cloned()
        .or(w.primary_monitor()?)
        .or_else(|| screens.first().cloned())
    {
        let area = screen.work_area();
        let ([x, y], [width, height]) = fit(
            matching.and(pos),
            size,
            [area.position.x, area.position.y],
            [area.size.width, area.size.height],
            screen.scale_factor(),
        );
        w.set_position(PhysicalPosition::new(x, y))?;
        let target = PhysicalSize::new(width, height);
        if w.inner_size()? != target {
            w.set_size(target)?;
        }
        // Hidden windows skip resize events, including work-area corrections.
        let logical = target.to_logical::<f64>(screen.scale_factor());
        let desktop = w.state::<Desktop>();
        let mut data = desktop.data.lock().unwrap();
        data.position = Some([x, y]);
        data.size = Some([logical.width, logical.height]);
    }
    Ok(())
}

// Use the physical cursor and the destination display's scale. The webview
// only supplies its local grip point and cannot position another window.
#[tauri::command]
pub fn move_companion(
    window: WebviewWindow,
    anchor: [f64; 2],
    finished: bool,
) -> tauri::Result<()> {
    let d = window.state::<Desktop>();
    let size = d.data.lock().unwrap().size.unwrap_or(DEFAULT_SIZE);
    if window.label() != "companion"
        || !(0.0..=size[0]).contains(&anchor[0])
        || !(0.0..=size[1]).contains(&anchor[1])
    {
        return Ok(());
    }
    let cursor = window.cursor_position()?;
    let Some(monitor) = window.monitor_from_point(cursor.x, cursor.y)? else {
        return Ok(());
    };
    let scale = monitor.scale_factor();
    let mut xy = [
        (cursor.x - anchor[0] * scale).round() as i32,
        (cursor.y - anchor[1] * scale).round() as i32,
    ];
    if finished {
        let area = monitor.work_area();
        let (pos, [width, height]) = fit(
            Some(xy),
            size,
            [area.position.x, area.position.y],
            [area.size.width, area.size.height],
            scale,
        );
        xy = pos;
        let target = PhysicalSize::new(width, height);
        if window.inner_size()? != target {
            window.set_size(target)?;
        }
    }
    window.set_position(PhysicalPosition::new(xy[0], xy[1]))?;
    if finished {
        let mut data = d.data.lock().unwrap();
        data.position = Some(xy);
        d.save(&data)?;
    }
    Ok(())
}

fn apply(app: &AppHandle, enabled: bool) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window("companion") {
        if enabled && !w.is_visible()? {
            place(&w)?;
            w.show()?;
        } else if !enabled && w.is_visible()? {
            w.hide()?;
        }
    }
    publish(app);
    Ok(())
}

pub fn sync_companion(app: &AppHandle) {
    let signed = app.state::<Backend>().signed_in();
    let desktop = app.state::<Desktop>();
    let enabled = desktop.data.lock().unwrap().prefs.companion;
    if !signed {
        desktop.data.lock().unwrap().target = None;
    }
    let _ = apply(app, signed && enabled);
    if !signed && !visible(app) {
        restore(app, None);
    }
}

fn change(app: &AppHandle, patch: Patch) -> Result<(), String> {
    let desktop = app.state::<Desktop>();
    let enabled = {
        let mut data = desktop.data.lock().unwrap();
        let before = data.prefs;
        let p = &mut data.prefs;
        if let Some(v) = patch.companion {
            p.companion = v;
        }
        if let Some(v) = patch.previews {
            p.previews = v;
        }
        if let Some(v) = patch.reduce {
            p.reduce = v;
        }
        if let Some(v) = patch.three {
            p.three = v;
        }
        if let Some(v) = patch.monitor {
            p.monitor = v;
        }
        if desktop.save(&data).is_err() {
            data.prefs = before;
            return Err("Could not save desktop preferences.".into());
        }
        data.prefs.companion
    };
    apply(app, enabled && app.state::<Backend>().signed_in()).map_err(|e| e.to_string())?;
    if patch.companion == Some(true) {
        state::wake(app);
    }
    Ok(())
}

#[tauri::command]
pub fn update_prefs(window: WebviewWindow, patch: Patch) -> Result<(), String> {
    if window.label() != "main" && (window.label() != "companion" || !patch.for_companion()) {
        return Err("Change preferences in the main window.".into());
    }
    change(window.app_handle(), patch)
}

fn set_companion(app: &AppHandle, show: bool) {
    let _ = change(
        app,
        Patch {
            companion: Some(show),
            previews: None,
            reduce: None,
            three: None,
            monitor: None,
        },
    );
}

pub fn toggle(app: &AppHandle) {
    if !app.state::<Backend>().signed_in() {
        return restore(app, None);
    }
    let enabled = app.state::<Desktop>().data.lock().unwrap().prefs.companion;
    set_companion(app, !enabled);
}

pub fn on_event(window: &Window, event: &WindowEvent) {
    let app = window.app_handle();
    let Some(desktop) = app.try_state::<Desktop>() else {
        return;
    };
    let companion = window.label() == "companion";
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            if companion {
                set_companion(app, false);
            } else {
                let _ = window.hide();
                publish(app);
                save(app);
            }
        }
        WindowEvent::Moved(pos) if companion && window.is_visible().unwrap_or(false) => {
            desktop.data.lock().unwrap().position = Some([pos.x, pos.y]);
        }
        WindowEvent::Resized(size) if companion => {
            if size.width == 0 || size.height == 0 || !window.is_visible().unwrap_or(false) {
                return;
            }
            let Ok(scale) = window.scale_factor() else {
                return;
            };
            let logical = size.to_logical::<f64>(scale);
            let mut data = desktop.data.lock().unwrap();
            data.size = Some([logical.width, logical.height]);
            // North/west resizes move the origin too. Save once when events settle.
            if let Some(task) = data.resize_save.take() {
                task.abort();
            }
            let app = app.clone();
            data.resize_save = Some(tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_millis(300)).await;
                save(&app);
            }));
        }
        WindowEvent::ScaleFactorChanged { .. }
            if companion && window.is_visible().unwrap_or(false) =>
        {
            if let Some(w) = app.get_webview_window("companion") {
                let _ = place(&w);
            }
        }
        WindowEvent::Resized(_) if !companion => {
            let minimized = window.is_minimized().unwrap_or(false);
            let changed = {
                let mut data = desktop.data.lock().unwrap();
                std::mem::replace(&mut data.minimized, minimized) != minimized
            };
            if changed {
                publish(app);
                if !minimized {
                    state::wake(app);
                }
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn starlight_is_default_and_saved_moonrise_is_preserved() {
        assert!(Data::default().prefs.starlight);
        let legacy: Data = serde_json::from_str(r#"{"prefs":{"companion":true}}"#).unwrap();
        assert!(legacy.prefs.companion && legacy.prefs.starlight);
        let saved: Data = serde_json::from_str(r#"{"prefs":{"starlight":false}}"#).unwrap();
        let restored: Data = serde_json::from_slice(&serde_json::to_vec(&saved).unwrap()).unwrap();
        assert!(!restored.prefs.starlight);
    }

    #[test]
    fn companion_can_only_hide_itself() {
        let allowed = |json| serde_json::from_str::<Patch>(json).unwrap().for_companion();
        assert!(serde_json::from_str::<Patch>(r#"{"starlight":false}"#).is_err());
        assert!(allowed(r#"{"companion":false}"#));
        assert!(!allowed(r#"{"companion":false,"previews":true}"#));
        assert!(!allowed(r#"{"companion":true}"#));
    }

    #[test]
    fn new_rooms_default_to_monitor_without_overriding_saved_preferences() {
        let fresh = Data::default().prefs;
        assert!(fresh.three && fresh.monitor);
        let saved: Data =
            serde_json::from_str(r#"{"prefs":{"three":false,"monitor":false}}"#).unwrap();
        assert!(!saved.prefs.three && !saved.prefs.monitor);
    }

    #[test]
    fn companion_geometry_survives_reloading_preferences() {
        let path =
            std::env::temp_dir().join(format!("moonrise-geometry-{}.json", std::process::id()));
        let desktop = Desktop::load(path.clone());
        let data = Data {
            position: Some([-780, 41]),
            size: Some([516., 650.]),
            ..Data::default()
        };
        desktop.save(&data).unwrap();
        let restored = Desktop::load(path.clone()).data.into_inner().unwrap();
        fs::remove_file(path).unwrap();
        assert_eq!(restored.position, data.position);
        assert_eq!(restored.size, data.size);
        assert_eq!(
            fit(
                restored.position,
                restored.size.unwrap(),
                [-1920, 0],
                [1920, 1040],
                1.25
            ),
            ([-780, 41], [645, 813])
        );
    }

    #[test]
    fn companion_fits_scaled_negative_origin_and_small_work_areas() {
        assert_eq!(
            fit(
                Some([-100, 970]),
                DEFAULT_SIZE,
                [-1920, 0],
                [1920, 1040],
                1.5
            ),
            ([-468, 362], [468, 678])
        );
        assert_eq!(fit(None, DEFAULT_SIZE, [0, 0], [200, 350], 1.).0, [0, 0]);
        let saved: Data =
            serde_json::from_str(r#"{"prefs":{},"position":[-410,50],"size":[480,700]}"#).unwrap();
        assert_eq!(
            fit(
                saved.position,
                saved.size.unwrap(),
                [-1280, 0],
                [1280, 800],
                1.25
            ),
            ([-600, 0], [600, 800])
        );
    }
}
