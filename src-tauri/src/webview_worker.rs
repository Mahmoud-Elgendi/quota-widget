use serde_json::{json, Value};
use std::{
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tokio::sync::oneshot;

// Main-frame only; every navigation is origin checked before any authenticated fetch.
const SCRIPT: &str = include_str!("worker.js");
const FLOW_SCRIPT: &str = include_str!("flow_worker.js");
const USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

pub fn validate_id(id: &str) -> Result<(), String> {
    if id.is_empty() || id.len() > 48 || !id.bytes().all(|c| c.is_ascii_lowercase() || c == b'_') {
        return Err("Invalid provider ID".into());
    }
    Ok(())
}
pub fn validate_urls(target: &str, endpoint: &str) -> Result<(Url, Url), String> {
    let target = Url::parse(target).map_err(|_| "Invalid provider URL".to_string())?;
    if target.scheme() != "https"
        || target.host_str().is_none()
        || !target.username().is_empty()
        || target.password().is_some()
    {
        return Err("Provider URL must use HTTPS without embedded credentials".into());
    }
    let endpoint = target
        .join(endpoint)
        .map_err(|_| "Invalid endpoint URL".to_string())?;
    if endpoint.origin() != target.origin()
        || !endpoint.username().is_empty()
        || endpoint.password().is_some()
    {
        return Err("Endpoint must use the provider's exact HTTPS origin".into());
    }
    Ok((target, endpoint))
}
fn profile(id: &str) -> [u8; 16] {
    // Stable profile identifier shared by login and worker, with a distinct namespace.
    let mut bytes = *b"quota-profile-v1";
    for (i, b) in id.bytes().enumerate() {
        bytes[i % 16] = bytes[i % 16].wrapping_mul(31).wrapping_add(b);
    }
    bytes
}
fn builder<'a>(
    app: &'a AppHandle,
    id: &str,
    label: &str,
    target: Url,
) -> Result<WebviewWindowBuilder<'a, tauri::Wry, AppHandle>, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("sessions")
        .join(id);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let build = WebviewWindowBuilder::new(app, label, WebviewUrl::External(target))
        .profile_identifier(profile(id))
        .user_agent(USER_AGENT)
        .devtools(false)
        .disable_drag_drop_handler();
    // WKWebView has no data_directory; profile_identifier provides a persistent macOS 14+ store.
    #[cfg(not(target_os = "macos"))]
    let build = build.data_directory(dir);
    Ok(build)
}
pub async fn connect(app: AppHandle, id: String, target: String) -> Result<(), String> {
    validate_id(&id)?;
    let (url, _) = validate_urls(&target, &target)?;
    if app.get_webview_window(&format!("sync-{id}")).is_some() {
        return Err("Sync in progress. Try connecting again after it finishes.".into());
    }
    let label = format!("login-{id}");
    if let Some(w) = app.get_webview_window(&label) {
        w.show().map_err(|e| e.to_string())?;
        return w.set_focus().map_err(|e| e.to_string());
    }
    builder(&app, &id, &label, url)?
        .title(format!("Connect {id} — close when signed in"))
        .inner_size(1040.0, 760.0)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}
pub async fn fetch(
    app: AppHandle,
    id: String,
    target: String,
    endpoint: String,
) -> Result<Value, String> {
    validate_id(&id)?;
    let (url, endpoint) = validate_urls(&target, &endpoint)?;
    if app.get_webview_window(&format!("login-{id}")).is_some() {
        return Err("Close the sign-in window before syncing.".into());
    }
    let label = format!("sync-{id}");
    if app.get_webview_window(&label).is_some() {
        return Err("Provider is already syncing".into());
    }
    let nonce = uuid::Uuid::new_v4().to_string();
    let configuration = json!({ "provider": id, "origin": url.origin().ascii_serialization(), "endpoint": endpoint.as_str(), "nonce": nonce });
    let script = format!("const __quota_config = {configuration};\n{FLOW_SCRIPT}\n{SCRIPT}");
    let flow_balance = id == "google_flow" && endpoint.path() == "/__quota/flow-credits";
    let (tx, rx) = oneshot::channel::<Result<Value, String>>();
    let sender = Arc::new(Mutex::new(Some(tx)));
    let window = builder(&app, &id, &label, url)?
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .initialization_script(script)
        .on_navigation(move |url| {
            if flow_balance && (url.host_str() == Some("accounts.google.com") || (url.host_str() == Some("flow.google.com") && url.path().starts_with("/about"))) {
                let message = if url.host_str() == Some("accounts.google.com") {
                    "401: Google Flow app sync session is signed out. Use in-app sign-in for quota sync, then retry."
                } else {
                    "Google Flow opened its public page. Complete Flow account setup in the app sync window, then retry."
                };
                if let Ok(mut guard) = sender.lock() {
                    if let Some(tx) = guard.take() { let _ = tx.send(Err(message.into())); }
                }
                return false;
            }
            if url.host_str() != Some("quota.local") {
                return url.scheme() == "https";
            }
            if url.path() != "/sync" {
                return false;
            }
            let query: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
            if query.get("nonce") != Some(&nonce) {
                return false;
            }
            let result = if let Some(error) = query.get("error") {
                Err(error.chars().take(300).collect())
            } else if let Some(raw) = query.get("data").filter(|s| s.len() <= 262_144) {
                serde_json::from_str(raw).map_err(|_| "Provider returned invalid JSON".into())
            } else {
                Err("Provider response is missing or too large".into())
            };
            if let Ok(mut guard) = sender.lock() {
                if let Some(tx) = guard.take() {
                    let _ = tx.send(result);
                }
            }
            // Never destroy synchronously inside WebView2's navigation callback (deadlock).
            // Queue destruction immediately after returning false to the navigation event.
            // The receiver resumes on the async runtime and immediately destroys its
            // own window handle. This avoids a delayed label lookup destroying a new worker.
            false
        })
        .build()
        .map_err(|e| e.to_string())?;
    let result = match tokio::time::timeout(Duration::from_secs(20), rx).await {
        Ok(Ok(value)) => value,
        Ok(Err(_)) => Err("Sync worker closed without a response".into()),
        Err(_) => Err("Sync timed out after 20 seconds. Reconnect if a sign-in or browser challenge is required.".into()),
    };
    let cleanup = window
        .destroy()
        .map_err(|e| format!("Could not destroy sync worker: {e}"));
    let result = match cleanup {
        Ok(()) => result,
        Err(error) => Err(error),
    };
    let event = if result.is_ok() {
        "quota-updated"
    } else {
        "quota-error"
    };
    for label in ["main", "settings"] {
        let _ = app.emit_to(
            label,
            event,
            json!({ "id": id, "error": result.as_ref().err() }),
        );
    }
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_cross_origin_and_unsafe_urls() {
        assert!(validate_urls("https://claude.ai", "https://evil.example/api").is_err());
        assert!(validate_urls("https://claude.ai", "//evil.example/api").is_err());
        assert!(validate_urls("http://claude.ai", "/api").is_err());
        assert!(validate_urls("https://claude.ai", "/api/usage").is_ok());
        assert!(validate_id("../../escape").is_err());
    }
    #[test]
    fn profile_is_stable_and_isolated() {
        assert_eq!(profile("claude"), profile("claude"));
        assert_ne!(profile("claude"), profile("cursor"));
    }
}
