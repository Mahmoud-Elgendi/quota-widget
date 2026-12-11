//! Browser authentication remains in the browser. Only bounded usage JSON crosses
//! this authenticated, loopback-only companion transport; no cookie/token export.
use axum::{
    body::Body,
    extract::{DefaultBodyLimit, State},
    http::{HeaderMap, Request, StatusCode},
    middleware::{self, Next},
    response::{Html, IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, VecDeque},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tokio::sync::{oneshot, Notify};

pub const ADDRESS: &str = "127.0.0.1:47831";
#[derive(Clone, Serialize, Deserialize)]
struct Credential {
    token: String,
    client: String,
    #[serde(default)]
    profile: String,
    #[serde(default)]
    providers: Vec<String>,
}
struct Ticket {
    provider: String,
    created: Instant,
}
struct Pending {
    job: Value,
    sender: oneshot::Sender<Result<Value, String>>,
}
#[derive(Default)]
struct Inner {
    credential: Option<Credential>,
    ticket: Option<(String, Ticket)>,
    queue: VecDeque<String>,
    pending: HashMap<String, Pending>,
    seen: Option<Instant>,
    error: Option<String>,
    ready: bool,
}
#[derive(Clone, Default)]
pub struct Bridge {
    inner: Arc<Mutex<Inner>>,
    notify: Arc<Notify>,
}
struct RequestLease {
    bridge: Bridge,
    key: String,
}
impl Drop for RequestLease {
    fn drop(&mut self) {
        if let Ok(mut s) = self.bridge.inner.lock() {
            s.pending.remove(&self.key);
            s.queue.retain(|k| k != &self.key);
        }
    }
}
fn vault() -> Result<keyring::Entry, String> {
    keyring::Entry::new("app.quota.desktop", "browser-companion")
        .map_err(|_| "Browser pairing vault unavailable".into())
}
fn client_valid(s: &str) -> bool {
    s.len() == 32 && s.bytes().all(|c| (b'a'..=b'p').contains(&c))
}
fn client(headers: &HeaderMap) -> Option<&str> {
    let id = headers.get("x-quota-client")?.to_str().ok()?;
    if !client_valid(id) {
        return None;
    }
    if let Some(origin) = headers.get("origin") {
        if origin.to_str().ok()? != format!("chrome-extension://{id}") {
            return None;
        }
    }
    Some(id)
}
fn bearer(headers: &HeaderMap) -> Option<&str> {
    headers
        .get("authorization")?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
}
impl Bridge {
    pub async fn start(&self) {
        // Vault failures disable browser pairing, never the widget or in-app sync.
        let saved = tauri::async_runtime::spawn_blocking(|| match vault()?.get_password() {
            Ok(s) => serde_json::from_str::<Credential>(&s)
                .map(Some)
                .map_err(|_| "Saved browser pairing is unreadable".to_string()),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(_) => Err("Could not read browser pairing from OS vault".into()),
        })
        .await;
        match saved {
            Ok(Ok(value)) => self.inner.lock().unwrap().credential = value,
            _ => {
                self.inner.lock().unwrap().error =
                    Some("Browser pairing vault unavailable. Use in-app sign-in.".into());
                return;
            }
        }
        let listener = match tokio::net::TcpListener::bind(ADDRESS).await {
            Ok(l) => l,
            Err(_) => {
                self.inner.lock().unwrap().error = Some(
                    "Browser companion port is busy. Close other Quota instances and restart."
                        .into(),
                );
                return;
            }
        };
        self.inner.lock().unwrap().ready = true;
        let _ = axum::serve(listener, self.router()).await;
        self.inner.lock().unwrap().ready = false;
    }
    fn router(&self) -> Router {
        Router::new()
            .route("/connect", get(connect_page))
            .route("/pair", post(pair))
            .route("/jobs", get(poll))
            .route("/result", post(result))
            .layer(DefaultBodyLimit::max(262144))
            .layer(middleware::from_fn(guard))
            .with_state(self.clone())
    }
    pub fn status(&self) -> Value {
        let s = self.inner.lock().unwrap();
        json!({"ready":s.ready,"paired":s.credential.is_some(),"providers":s.credential.as_ref().map(|c|&c.providers),"online":s.seen.is_some_and(|t|t.elapsed()<Duration::from_secs(45)),"error":s.error})
    }
    pub fn pairing_url(&self, provider: &str) -> Result<String, String> {
        crate::browser_login::login_url(provider)?;
        if provider == "elevenlabs" {
            return Err("ElevenLabs uses an API key, not browser pairing".into());
        }
        let mut s = self.inner.lock().unwrap();
        if !s.ready {
            return Err(s
                .error
                .clone()
                .unwrap_or("Browser companion is starting. Retry in a moment.".into()));
        }
        let ticket = uuid::Uuid::new_v4().simple().to_string();
        s.ticket = Some((
            ticket.clone(),
            Ticket {
                provider: provider.into(),
                created: Instant::now(),
            },
        ));
        Ok(format!("http://{ADDRESS}/connect#{ticket}/{provider}"))
    }
    pub async fn disconnect(&self) -> Result<(), String> {
        tauri::async_runtime::spawn_blocking(|| match vault()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            _ => Err("Could not remove pairing from OS vault".to_string()),
        })
        .await
        .map_err(|_| "Could not disconnect browser".to_string())??;
        {
            let mut s = self.inner.lock().unwrap();
            s.credential = None;
            s.ticket = None;
            s.seen = None;
            s.pending.clear();
            s.queue.clear();
        }
        self.notify.notify_waiters();
        Ok(())
    }
    fn authenticated(&self, headers: &HeaderMap) -> bool {
        let s = self.inner.lock().unwrap();
        s.credential.as_ref().is_some_and(|c| {
            Some(c.client.as_str()) == client(headers) && Some(c.token.as_str()) == bearer(headers)
        })
    }
    pub async fn fetch(
        &self,
        id: String,
        target: String,
        endpoint: String,
    ) -> Result<Value, String> {
        let canonical = crate::browser_login::login_url(&id)?;
        let (_, target) = crate::webview_worker::validate_urls(canonical, &target)?;
        let (_, endpoint) = crate::webview_worker::validate_urls(canonical, &endpoint)?;
        let key = uuid::Uuid::new_v4().to_string();
        let (sender, receiver) = oneshot::channel();
        {
            let mut s = self.inner.lock().unwrap();
            if !s.ready || s.credential.is_none() {
                return Err("Pair the Quota browser companion in Connect providers first.".into());
            }
            if !s
                .seen
                .is_some_and(|t| t.elapsed() < Duration::from_secs(45))
            {
                return Err("Browser companion is offline. Open your paired Edge/Chrome profile, or pair it again.".into());
            }
            if s.pending.len() >= 8 {
                return Err("Browser sync is busy. Retry shortly.".into());
            }
            s.pending.insert(key.clone(), Pending { job: json!({"key":key,"id":id,"target":target.as_str(),"endpoint":endpoint.as_str()}), sender });
            s.queue.push_back(key.clone());
        }
        // Cancellation (e.g. closing Settings during verification) must release
        // the request too, rather than leaving a stale queue entry indefinitely.
        let _lease = RequestLease {
            bridge: self.clone(),
            key: key.clone(),
        };
        self.notify.notify_one();
        let answer = tokio::time::timeout(Duration::from_secs(45), receiver).await;
        match answer {
            Ok(Ok(result)) => result,
            _ => Err("Browser quota check timed out. Open the provider in your paired browser, complete sign-in, then retry.".into()),
        }
    }
}
// Reject DNS rebinding, websites, other hosts and origins. Never allow wildcard CORS.
async fn guard(request: Request<Body>, next: Next) -> Response {
    if request.headers().get("host").and_then(|v| v.to_str().ok()) != Some(ADDRESS) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let origin = request
        .headers()
        .get("origin")
        .and_then(|v| v.to_str().ok())
        .map(str::to_owned);
    if origin.as_ref().is_some_and(|o| {
        !o.strip_prefix("chrome-extension://")
            .is_some_and(client_valid)
    }) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let preflight = request.method() == axum::http::Method::OPTIONS;
    let mut response = if preflight {
        StatusCode::NO_CONTENT.into_response()
    } else {
        next.run(request).await
    };
    let h = response.headers_mut();
    h.insert("cache-control", "no-store".parse().unwrap());
    h.insert("x-content-type-options", "nosniff".parse().unwrap());
    h.insert("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'".parse().unwrap());
    if let Some(origin) = origin {
        h.insert("access-control-allow-origin", origin.parse().unwrap());
        h.insert("vary", "Origin".parse().unwrap());
        h.insert(
            "access-control-allow-methods",
            "GET, POST, OPTIONS".parse().unwrap(),
        );
        h.insert(
            "access-control-allow-headers",
            "Authorization, Content-Type, X-Quota-Client, X-Quota-Profile"
                .parse()
                .unwrap(),
        );
    }
    response
}
async fn connect_page() -> Html<&'static str> {
    Html(include_str!("browser_pair.html"))
}
fn consume_ticket(s: &mut Inner, headers: &HeaderMap) -> Result<(String, Credential), StatusCode> {
    let Some(client_id) = client(headers) else {
        return Err(StatusCode::UNAUTHORIZED);
    };
    let Some(profile) = headers
        .get("x-quota-profile")
        .and_then(|v| v.to_str().ok())
        .filter(|p| p.len() == 36 && uuid::Uuid::parse_str(p).is_ok())
    else {
        return Err(StatusCode::UNAUTHORIZED);
    };
    let (provider, credential) = {
        let Some((token, ticket)) = &s.ticket else {
            return Err(StatusCode::UNAUTHORIZED);
        };
        if Some(token.as_str()) != bearer(headers)
            || ticket.created.elapsed() > Duration::from_secs(300)
        {
            return Err(StatusCode::UNAUTHORIZED);
        }
        let provider = ticket.provider.clone();
        s.ticket = None; // Single use, including failed vault writes.
        let mut providers = s
            .credential
            .as_ref()
            .filter(|c| c.client == client_id && c.profile == profile)
            .map(|c| c.providers.clone())
            .unwrap_or_default();
        if !providers.contains(&provider) {
            providers.push(provider.clone());
        }
        (
            provider,
            Credential {
                token: format!(
                    "{}{}",
                    uuid::Uuid::new_v4().simple(),
                    uuid::Uuid::new_v4().simple()
                ),
                client: client_id.into(),
                profile: profile.into(),
                providers,
            },
        )
    };
    Ok((provider, credential))
}
async fn pair(State(bridge): State<Bridge>, headers: HeaderMap) -> Response {
    let prepared = consume_ticket(&mut bridge.inner.lock().unwrap(), &headers);
    let (provider, credential) = match prepared {
        Ok(value) => value,
        Err(status) => return status.into_response(),
    };
    let encoded = serde_json::to_string(&credential).unwrap();
    if !matches!(
        tauri::async_runtime::spawn_blocking(move || vault()?
            .set_password(&encoded)
            .map_err(|_| "Vault write failed".to_string()))
        .await,
        Ok(Ok(()))
    ) {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            "Could not save pairing in OS vault. Reopen pairing and retry.",
        )
            .into_response();
    }
    {
        let mut s = bridge.inner.lock().unwrap();
        s.credential = Some(credential.clone());
        s.seen = Some(Instant::now());
        s.pending.clear();
        s.queue.clear();
    }
    Json(json!({"token":credential.token,"provider":provider})).into_response()
}
async fn poll(State(bridge): State<Bridge>, headers: HeaderMap) -> Response {
    if !bridge.authenticated(&headers) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let until = Instant::now() + Duration::from_secs(18);
    loop {
        let notified = bridge.notify.notified();
        {
            let mut s = bridge.inner.lock().unwrap();
            s.seen = Some(Instant::now());
            while let Some(key) = s.queue.pop_front() {
                if let Some(p) = s.pending.get(&key) {
                    return Json(json!({"job":p.job})).into_response();
                }
            }
        }
        if tokio::time::timeout(until.saturating_duration_since(Instant::now()), notified)
            .await
            .is_err()
        {
            return Json(json!({"job":null})).into_response();
        }
        if !bridge.authenticated(&headers) {
            return StatusCode::UNAUTHORIZED.into_response();
        }
    }
}
#[derive(Deserialize)]
struct ResultBody {
    key: String,
    data: Option<Value>,
    error: Option<String>,
}
fn credential_shaped(value: &Value) -> bool {
    match value {
        Value::Object(o) => o.iter().any(|(k, v)| {
            let key = k.to_ascii_lowercase().replace(['_', '-'], "");
            [
                "accesstoken",
                "refreshtoken",
                "apikey",
                "authorization",
                "cookie",
                "password",
                "idtoken",
            ]
            .contains(&key.as_str())
                || credential_shaped(v)
        }),
        Value::Array(a) => a.iter().any(credential_shaped),
        _ => false,
    }
}
async fn result(
    State(bridge): State<Bridge>,
    headers: HeaderMap,
    Json(body): Json<ResultBody>,
) -> Response {
    if !bridge.authenticated(&headers) {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    if body.key.len() > 64 {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let result = if let Some(error) = body.error {
        Err(error.chars().take(300).collect())
    } else if let Some(data) = body.data {
        if credential_shaped(&data) {
            Err("Provider returned credentials instead of quota. Check the usage endpoint.".into())
        } else {
            Ok(data)
        }
    } else {
        Err("Browser returned no quota data".into())
    };
    match bridge.inner.lock().unwrap().pending.remove(&body.key) {
        Some(pending) => {
            let _ = pending.sender.send(result);
            StatusCode::NO_CONTENT.into_response()
        }
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const CLIENT: &str = "abcdefghijklmnopabcdefghijklmnop";
    fn credential() -> Credential {
        Credential {
            token: "a".repeat(64),
            client: CLIENT.into(),
            profile: uuid::Uuid::new_v4().to_string(),
            providers: vec!["claude".into()],
        }
    }
    #[test]
    fn pairing_codes_expire_cannot_be_replayed_and_do_not_transfer_other_profile_grants() {
        let mut s = Inner::default();
        let mut h = headers();
        let profile = uuid::Uuid::new_v4().to_string();
        h.insert("x-quota-profile", profile.parse().unwrap());
        let ticket = "a".repeat(64);
        s.ticket = Some((
            ticket.clone(),
            Ticket {
                provider: "claude".into(),
                created: Instant::now() - Duration::from_secs(301),
            },
        ));
        assert!(consume_ticket(&mut s, &h).is_err());
        s.ticket.as_mut().unwrap().1.created = Instant::now();
        let (_, first) = consume_ticket(&mut s, &h).unwrap();
        assert_eq!(first.providers, vec!["claude"]);
        assert_ne!(first.token, ticket);
        assert!(consume_ticket(&mut s, &h).is_err());
        s.credential = Some(first);
        s.ticket = Some((
            ticket.clone(),
            Ticket {
                provider: "chatgpt".into(),
                created: Instant::now(),
            },
        ));
        let (_, second) = consume_ticket(&mut s, &h).unwrap();
        assert_eq!(second.providers, vec!["claude", "chatgpt"]);
        s.credential = Some(second);
        h.insert(
            "x-quota-profile",
            uuid::Uuid::new_v4().to_string().parse().unwrap(),
        );
        s.ticket = Some((
            ticket,
            Ticket {
                provider: "google_flow".into(),
                created: Instant::now(),
            },
        ));
        let (_, third) = consume_ticket(&mut s, &h).unwrap();
        assert_eq!(third.providers, vec!["google_flow"]);
    }
    #[test]
    fn cancelled_verification_releases_queued_browser_jobs() {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
            .block_on(async {
                let b = Bridge::default();
                {
                    let mut s = b.inner.lock().unwrap();
                    s.ready = true;
                    s.credential = Some(credential());
                    s.seen = Some(Instant::now());
                }
                let clone = b.clone();
                let task = tokio::spawn(async move {
                    clone
                        .fetch(
                            "claude".into(),
                            "https://claude.ai".into(),
                            "/api/test".into(),
                        )
                        .await
                });
                tokio::task::yield_now().await;
                assert_eq!(b.inner.lock().unwrap().pending.len(), 1);
                task.abort();
                let _ = task.await;
                let s = b.inner.lock().unwrap();
                assert!(s.pending.is_empty());
                assert!(s.queue.is_empty());
            });
    }
    fn headers() -> HeaderMap {
        let mut h = HeaderMap::new();
        h.insert("host", ADDRESS.parse().unwrap());
        h.insert("x-quota-client", CLIENT.parse().unwrap());
        h.insert(
            "authorization",
            format!("Bearer {}", "a".repeat(64)).parse().unwrap(),
        );
        h
    }
    #[test]
    fn binds_token_to_extension_and_rejects_web_origins() {
        let b = Bridge::default();
        b.inner.lock().unwrap().credential = Some(credential());
        let mut h = headers();
        assert!(b.authenticated(&h));
        h.insert("origin", "https://claude.ai".parse().unwrap());
        assert!(!b.authenticated(&h));
        h.remove("origin");
        h.insert(
            "x-quota-client",
            "pppppppppppppppppppppppppppppppp".parse().unwrap(),
        );
        assert!(!b.authenticated(&h));
        h = headers();
        h.insert("authorization", "Bearer wrong".parse().unwrap());
        assert!(!b.authenticated(&h));
    }
    #[test]
    fn rejects_credential_payloads_at_any_depth() {
        for key in [
            "accessToken",
            "refresh_token",
            "api-key",
            "cookie",
            "authorization",
            "password",
            "id_token",
        ] {
            assert!(credential_shaped(&json!({"nested":[{key:"secret"}]})));
        }
        assert!(!credential_shaped(
            &json!({"five_hour":{"utilization":25},"remainingCredits":1050})
        ));
    }
    #[test]
    fn browser_profile_drives_desktop_sync_for_every_web_provider() {
        tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap().block_on(async {
            let b=Bridge::default(); { let mut s=b.inner.lock().unwrap(); s.ready=true; s.credential=Some(credential()); s.seen=Some(Instant::now()); }
            let listener=tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
            let base=format!("http://{}", listener.local_addr().unwrap());
            let router=b.router(); let server=tokio::spawn(async move { axum::serve(listener,router).await.unwrap(); });
            let http=reqwest::Client::builder().no_proxy().timeout(Duration::from_secs(3)).build().unwrap();
            for id in ["claude","chatgpt","cursor","magnific","midjourney","google_flow"] {
                let target=crate::browser_login::login_url(id).unwrap().to_string();
                let fetcher=b.clone(); let id=id.to_string();
                let job=tokio::spawn(async move { fetcher.fetch(id,target,"/api/test-usage".into()).await });
                let response=http.get(format!("{base}/jobs")).headers(headers()).send().await.unwrap();
                assert_eq!(response.status(),200); let work:Value=response.json().await.unwrap();
                let key=work["job"]["key"].as_str().unwrap();
                let result=json!({"key":key,"data":{"remaining":71,"source":"signed-in-browser-profile"}});
                assert_eq!(http.post(format!("{base}/result")).headers(headers()).json(&result).send().await.unwrap().status(),204);
                assert_eq!(job.await.unwrap().unwrap()["source"],"signed-in-browser-profile");
                // A stale result cannot authenticate another job or overwrite quota.
                assert_eq!(http.post(format!("{base}/result")).headers(headers()).json(&result).send().await.unwrap().status(),404);
                assert!(b.inner.lock().unwrap().pending.is_empty());
            }
            assert_eq!(http.get(format!("{base}/jobs")).header("host",ADDRESS).send().await.unwrap().status(),401);
            assert_eq!(http.get(format!("{base}/connect")).header("host","attacker.example").send().await.unwrap().status(),403);
            assert_eq!(http.get(format!("{base}/jobs")).headers(headers()).header("origin","https://attacker.example").send().await.unwrap().status(),403);
            assert_eq!(http.post(format!("{base}/pair")).headers(headers()).send().await.unwrap().status(),401);
            server.abort();
        });
    }
    #[test]
    fn offline_browser_does_not_fall_back_to_an_unrelated_webview_session() {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
            .block_on(async {
                let b = Bridge::default();
                {
                    let mut s = b.inner.lock().unwrap();
                    s.ready = true;
                    s.credential = Some(credential());
                }
                assert!(b
                    .fetch(
                        "claude".into(),
                        "https://claude.ai".into(),
                        "/api/test".into()
                    )
                    .await
                    .unwrap_err()
                    .contains("offline"));
                assert!(b.inner.lock().unwrap().pending.is_empty());
            });
    }
}
