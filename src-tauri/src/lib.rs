mod browser_bridge;
mod browser_login;
mod desktop_pin;
mod elevenlabs;
mod store;
mod webview_worker;

use serde_json::{json, Value};
use std::sync::Mutex;
use store::Store;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

fn authorize(window: &WebviewWindow) -> Result<(), String> {
    if matches!(window.label(), "main" | "settings") {
        Ok(())
    } else {
        Err("This window has no access to application commands".into())
    }
}
fn changed(app: &AppHandle) {
    for label in ["main", "settings"] {
        let _ = app.emit_to(label, "state-changed", ());
    }
}
#[tauri::command]
fn load_state(window: WebviewWindow, state: State<Store>) -> Result<Value, String> {
    authorize(&window)?;
    let data = state.read()?;
    Ok(json!({ "preferences": data.preferences, "quotas": data.quotas }))
}
#[tauri::command]
fn save_preferences(
    app: AppHandle,
    window: WebviewWindow,
    state: State<Store>,
    preferences: Value,
) -> Result<(), String> {
    authorize(&window)?;
    let minutes = preferences["syncMinutes"]
        .as_u64()
        .ok_or("Invalid sync interval")?;
    let threshold = preferences["alerts"]["threshold"]
        .as_f64()
        .ok_or("Invalid alert threshold")?;
    if !(1..=1440).contains(&minutes) || !(0.0..=100.0).contains(&threshold) {
        return Err("Settings are outside valid bounds".into());
    }
    if serde_json::to_vec(&preferences)
        .map_err(|e| e.to_string())?
        .len()
        > 100_000
    {
        return Err("Settings too large".into());
    }
    state.update(|d| d.preferences = preferences)?;
    changed(&app);
    Ok(())
}
#[tauri::command]
fn save_quota(
    app: AppHandle,
    window: WebviewWindow,
    state: State<Store>,
    quota: Value,
) -> Result<(), String> {
    authorize(&window)?;
    let id = quota["id"]
        .as_str()
        .ok_or("Missing provider ID")?
        .to_string();
    webview_worker::validate_id(&id)?;
    if serde_json::to_vec(&quota).map_err(|e| e.to_string())?.len() > 100_000 {
        return Err("Quota too large".into());
    }
    state.update(|d| {
        d.quotas.insert(id, quota);
    })?;
    changed(&app);
    Ok(())
}
#[tauri::command]
async fn set_api_key(window: WebviewWindow, key: String) -> Result<(), String> {
    authorize(&window)?;
    if key.is_empty() || key.len() > 4096 {
        return Err("Invalid API key length".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        elevenlabs::entry()?
            .set_password(&key)
            .map_err(|_| "Could not save API key in OS vault".to_string())
    })
    .await
    .map_err(|_| "Credential vault task failed".to_string())?
}
#[tauri::command]
async fn delete_api_key(window: WebviewWindow) -> Result<(), String> {
    authorize(&window)?;
    tauri::async_runtime::spawn_blocking(|| match elevenlabs::entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err("Could not delete API key from OS vault".to_string()),
    })
    .await
    .map_err(|_| "Credential vault task failed".to_string())?
}
#[tauri::command]
async fn sync_provider(
    app: AppHandle,
    window: WebviewWindow,
    id: String,
    target: String,
    endpoint: String,
) -> Result<Value, String> {
    authorize(&window)?;
    if id == "elevenlabs" {
        elevenlabs::fetch().await
    } else if app.state::<Store>().read()?.preferences["providers"][&id]["sessionSource"]
        == "browser"
    {
        app.state::<browser_bridge::Bridge>()
            .fetch(id, target, endpoint)
            .await
    } else {
        webview_worker::fetch(app, id, target, endpoint).await
    }
}
#[tauri::command]
async fn connect_provider(app: AppHandle, window: WebviewWindow, id: String) -> Result<(), String> {
    authorize(&window)?;
    browser_login::login_url(&id)?;
    if id != "elevenlabs" {
        let status = app.state::<browser_bridge::Bridge>().status();
        if status["paired"] != true
            || !status["providers"]
                .as_array()
                .is_some_and(|providers| providers.contains(&json!(id)))
        {
            return Err("Connect this provider through the Quota browser companion first, or use in-app sign-in.".into());
        }
    }
    // None delegates HTTPS handling to the OS default browser (Edge, Chrome, etc.).
    app.opener()
        .open_url(browser_login::login_url(&id)?, None::<&str>)
        .map_err(|_| {
            "Could not open the default browser. Check your OS browser settings.".to_string()
        })?;
    if id != "elevenlabs" {
        app.state::<Store>()
            .update(|d| d.preferences["providers"][&id]["sessionSource"] = json!("browser"))?;
        changed(&app);
    }
    Ok(())
}
#[tauri::command]
fn browser_connection(
    window: WebviewWindow,
    bridge: State<browser_bridge::Bridge>,
) -> Result<Value, String> {
    authorize(&window)?;
    Ok(bridge.status())
}
#[tauri::command]
fn pair_browser(app: AppHandle, window: WebviewWindow, id: String) -> Result<(), String> {
    authorize(&window)?;
    let url = app.state::<browser_bridge::Bridge>().pairing_url(&id)?;
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|_| "Could not open browser pairing".into())
}
#[tauri::command]
async fn disconnect_browser(
    window: WebviewWindow,
    bridge: State<'_, browser_bridge::Bridge>,
) -> Result<(), String> {
    authorize(&window)?;
    bridge.disconnect().await
}
#[tauri::command]
async fn connect_provider_in_app(
    app: AppHandle,
    window: WebviewWindow,
    id: String,
    target: String,
) -> Result<(), String> {
    authorize(&window)?;
    let canonical = browser_login::login_url(&id)?;
    let (_, target) = webview_worker::validate_urls(canonical, &target)?;
    webview_worker::connect(app.clone(), id.clone(), target.to_string()).await?;
    app.state::<Store>()
        .update(|d| d.preferences["providers"][&id]["sessionSource"] = json!("app"))?;
    changed(&app);
    Ok(())
}
#[tauri::command]
async fn finish_provider_login(
    app: AppHandle,
    window: WebviewWindow,
    id: String,
) -> Result<(), String> {
    authorize(&window)?;
    webview_worker::validate_id(&id)?;
    // Closing the sign-in WebView releases RAM; its persistent profile remains.
    // This confirms only the user's completion of sign-in, never quota availability.
    if let Some(login) = app.get_webview_window(&format!("login-{id}")) {
        login.destroy().map_err(|e| e.to_string())?;
    }
    Ok(())
}
async fn settings(app: &AppHandle, provider: Option<String>) -> Result<(), String> {
    // One settings window, destroyed on close to release its WebView.
    if let Some(window) = app.get_webview_window("settings") {
        window
            .emit(
                "settings-navigate",
                provider.as_deref().unwrap_or("general"),
            )
            .map_err(|e| e.to_string())?;
        window.show().map_err(|e| e.to_string())?;
        return window.set_focus().map_err(|e| e.to_string());
    }
    let query = provider
        .filter(|p| webview_worker::validate_id(p).is_ok())
        .map(|p| format!("&provider={p}"))
        .unwrap_or_default();
    WebviewWindowBuilder::new(
        app,
        "settings",
        WebviewUrl::App(format!("index.html?settings{query}").into()),
    )
    .title("Quota — Settings")
    .inner_size(880.0, 780.0)
    .min_inner_size(640.0, 480.0)
    .center()
    .build()
    .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
async fn open_settings(
    app: AppHandle,
    window: WebviewWindow,
    provider: Option<String>,
) -> Result<(), String> {
    authorize(&window)?;
    settings(&app, provider).await
}
#[tauri::command]
fn autostart_enabled(app: AppHandle, window: WebviewWindow) -> Result<bool, String> {
    authorize(&window)?;
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}
#[tauri::command]
fn set_autostart(app: AppHandle, window: WebviewWindow, enabled: bool) -> Result<(), String> {
    authorize(&window)?;
    if enabled {
        app.autolaunch().enable()
    } else {
        app.autolaunch().disable()
    }
    .map_err(|e| e.to_string())
}
#[tauri::command]
fn reset_position(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    authorize(&window)?;
    app.get_webview_window("main")
        .ok_or("Widget not found")?
        .center()
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn test_notification(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    authorize(&window)?;
    app.notification()
        .builder()
        .title("Quota")
        .body("A little more headroom. Your notifications are ready.")
        .show()
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn send_alert(
    app: AppHandle,
    window: WebviewWindow,
    state: State<Store>,
    key: String,
    title: String,
    body: String,
) -> Result<(), String> {
    authorize(&window)?;
    if window.label() != "main" || key.len() > 512 || title.len() > 100 || body.len() > 500 {
        return Err("Invalid notification".into());
    }
    if state.read()?.alerts.contains(&key) {
        return Ok(());
    }
    // Only the widget runs this engine; lock serializes claim/send even across IPC tasks.
    let gate = app.state::<AlertGate>();
    let _guard = gate
        .0
        .lock()
        .map_err(|_| "Notification engine busy".to_string())?;
    if state.read()?.alerts.contains(&key) {
        return Ok(());
    }
    // Persist the claim first: a process interruption must never resend the same cycle.
    state.update(|d| {
        d.alerts.insert(key.clone());
    })?;
    if let Err(error) = app.notification().builder().title(title).body(body).show() {
        state.update(|d| {
            d.alerts.remove(&key);
        })?;
        return Err(error.to_string());
    }
    Ok(())
}
struct AlertGate(Mutex<()>);

fn tray(app: &AppHandle) -> tauri::Result<()> {
    let sync = MenuItem::with_id(app, "sync", "Sync All Now", true, None::<&str>)?;
    let lock = MenuItem::with_id(app, "lock", "Lock / Unlock Position", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Settings", true, None::<&str>)?;
    let show = MenuItem::with_id(app, "show", "Show / Hide Widget", true, None::<&str>)?;
    let startup = MenuItem::with_id(
        app,
        "startup",
        "Toggle Launch at Startup",
        true,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "Quit Quota", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&sync, &lock, &settings, &show, &startup, &quit])?;
    let mut pixels = vec![0_u8; 32 * 32 * 4];
    for y in 5..27 {
        for x in 5..27 {
            if ((10..22).contains(&x) && !(9..=22).contains(&y))
                || (!(9..=22).contains(&x) && (9..23).contains(&y))
                || (x > 20 && y > 20)
            {
                let i = (y * 32 + x) * 4;
                pixels[i..i + 4].copy_from_slice(&[222, 232, 211, 255]);
            }
        }
    }
    TrayIconBuilder::new()
        .icon(tauri::image::Image::new_owned(pixels, 32, 32))
        .tooltip("Quota — your AI, at a glance")
        .menu(&menu)
        .on_menu_event(|app, event| {
            let result: Result<(), String> = match event.id().as_ref() {
                "sync" => app
                    .emit_to("main", "sync-requested", ())
                    .map_err(|e| e.to_string()),
                "settings" => {
                    let a = app.clone();
                    tauri::async_runtime::spawn(async move {
                        if let Err(e) = self::settings(&a, None).await {
                            let _ = a.emit_to("main", "native-error", e);
                        }
                    });
                    Ok(())
                }
                "lock" => app
                    .state::<Store>()
                    .update(|d| {
                        let locked = d.preferences["locked"].as_bool().unwrap_or(false);
                        d.preferences["locked"] = json!(!locked);
                    })
                    .map(|_| changed(app)),
                "show" => {
                    if let Some(w) = app.get_webview_window("main") {
                        if w.is_visible().unwrap_or(true) {
                            w.hide().map_err(|e| e.to_string())
                        } else {
                            w.show().map_err(|e| e.to_string())
                        }
                    } else {
                        Ok(())
                    }
                }
                "startup" => {
                    let launch = app.autolaunch();
                    if launch.is_enabled().unwrap_or(false) {
                        launch.disable()
                    } else {
                        launch.enable()
                    }
                    .map_err(|e| e.to_string())
                }
                "quit" => {
                    app.exit(0);
                    Ok(())
                }
                _ => Ok(()),
            };
            if let Err(e) = result {
                let _ = app.emit_to("main", "native-error", e);
            }
        })
        .build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let result = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .manage(AlertGate(Mutex::new(())))
        .manage(browser_bridge::Bridge::default())
        .setup(|app| {
            let store = Store::open(app.path().app_data_dir()?.join("state.json"))
                .map_err(std::io::Error::other)?;
            let saved = store.read().map_err(std::io::Error::other)?;
            let position = saved.position;
            let needs_setup = saved.preferences.get("providers").is_none();
            app.manage(store);
            let bridge = app.state::<browser_bridge::Bridge>().inner().clone();
            tauri::async_runtime::spawn(async move {
                bridge.start().await;
            });
            if let Some(window) = app.get_webview_window("main") {
                if let Some((x, y)) = position {
                    // Disconnected monitors must not leave the widget unreachable.
                    let in_bounds = window.available_monitors()?.iter().any(|m| {
                        let p = m.position();
                        let s = m.size();
                        x >= p.x
                            && y >= p.y
                            && x + 100 < p.x + s.width as i32
                            && y + 100 < p.y + s.height as i32
                    });
                    if in_bounds {
                        window.set_position(tauri::PhysicalPosition::new(x, y))?;
                    }
                }
                if let Err(e) = desktop_pin::apply(&window) {
                    eprintln!("Desktop placement: {e}");
                }
                let handle = app.handle().clone();
                window.on_window_event(move |event| match event {
                    tauri::WindowEvent::Moved(position) => {
                        let _ = handle
                            .state::<Store>()
                            .update(|d| d.position = Some((position.x, position.y)));
                    }
                    tauri::WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        if let Some(w) = handle.get_webview_window("main") {
                            let _ = w.hide();
                        }
                    }
                    tauri::WindowEvent::Focused(false) => {
                        if let Some(w) = handle.get_webview_window("main") {
                            let _ = desktop_pin::apply(&w);
                        }
                    }
                    _ => {}
                });
            }
            tray(app.handle())?;
            if needs_setup {
                let handle = app.handle().clone();
                // A regular settings window makes first-run sign-in reachable even
                // while the frameless widget sits behind other applications.
                tauri::async_runtime::spawn(async move {
                    if let Err(error) = settings(&handle, Some("wizard".into())).await {
                        let _ = handle.emit_to("main", "native-error", error);
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_state,
            save_preferences,
            save_quota,
            set_api_key,
            delete_api_key,
            sync_provider,
            connect_provider,
            browser_connection,
            pair_browser,
            disconnect_browser,
            connect_provider_in_app,
            finish_provider_login,
            open_settings,
            autostart_enabled,
            set_autostart,
            reset_position,
            test_notification,
            send_alert
        ])
        .run(tauri::generate_context!());
    if let Err(error) = result {
        eprintln!("Quota could not start: {error}");
    }
}
