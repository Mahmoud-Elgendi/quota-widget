use serde_json::Value;
use std::time::Duration;
pub fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new("app.quota.desktop", "elevenlabs-api-key")
        .map_err(|_| "Could not access the OS credential vault".into())
}
pub async fn fetch() -> Result<Value, String> {
    let key = tauri::async_runtime::spawn_blocking(|| {
        entry()?
            .get_password()
            .map_err(|_| "No saved API key. Add your ElevenLabs key in Settings.".to_string())
    })
    .await
    .map_err(|_| "Credential vault task failed".to_string())??;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "Could not initialize HTTP client".to_string())?;
    let mut response = client
        .get("https://api.elevenlabs.io/v1/user/subscription")
        .header("xi-api-key", key)
        .send()
        .await
        .map_err(|_| "Network request failed or timed out".to_string())?;
    let code = response.status();
    if code.as_u16() == 401 || code.as_u16() == 403 {
        return Err(format!(
            "{}: API key expired or lacks permission",
            code.as_u16()
        ));
    }
    if !code.is_success() {
        return Err(format!("ElevenLabs returned HTTP {}", code.as_u16()));
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| "Could not read response".to_string())?
    {
        if bytes.len() + chunk.len() > 262_144 {
            return Err("Response exceeded size limit".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&bytes).map_err(|_| "ElevenLabs returned an unexpected response".into())
}
