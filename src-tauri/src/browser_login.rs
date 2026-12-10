/// Canonical provider destinations only. The frontend cannot turn this command
/// into an arbitrary URL, local-file, or application launcher.
pub fn login_url(id: &str) -> Result<&'static str, String> {
    match id {
        "claude" => Ok("https://claude.ai"),
        "chatgpt" => Ok("https://chatgpt.com"),
        "cursor" => Ok("https://cursor.com/dashboard"),
        "magnific" => Ok("https://magnific.ai"),
        "midjourney" => Ok("https://www.midjourney.com"),
        "google_flow" => Ok("https://flow.google.com/"),
        "elevenlabs" => Ok("https://elevenlabs.io/app/settings/api-keys"),
        _ => Err("Unknown provider".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_only_registered_https_provider_pages() {
        for id in [
            "claude",
            "chatgpt",
            "cursor",
            "magnific",
            "midjourney",
            "google_flow",
            "elevenlabs",
        ] {
            let url = tauri::Url::parse(login_url(id).unwrap()).unwrap();
            assert_eq!(url.scheme(), "https");
            assert!(url.username().is_empty());
            assert!(url.password().is_none());
        }
    }

    #[test]
    fn rejects_urls_paths_and_unknown_providers_as_ids() {
        for id in [
            "",
            "https://other.example",
            "file:///secret",
            "../../file",
            "unknown",
        ] {
            assert!(login_url(id).is_err());
        }
    }
}
