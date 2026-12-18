//! Fixed-origin HTTP client. Nothing in the page can supply an origin, job URL or arbitrary route.
use crate::session::Refresh;
use reqwest::{header, Client, Method, RequestBuilder, Response, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{fs, path::PathBuf, time::Duration};
use tokio::sync::Mutex;

const BASE: &str = "https://localhost/v1";

#[derive(PartialEq, Eq, Debug, Clone, Copy)]
pub enum Error {
    Offline,
    Invalid,
    Storage,
    Expired,
    Stale,
    Http(u16),
}
pub type Result<T> = std::result::Result<T, Error>;

impl Error {
    pub fn message(self) -> String {
        match self {
            Self::Offline => {
                "Kasama can't reach the local API. Check the server and its HTTPS certificate."
            }
            Self::Expired => "Your session expired. Please sign in again.",
            Self::Storage => {
                "Windows couldn't access your saved session. Check your app data folder."
            }
            Self::Invalid => "The server returned an unexpected response.",
            Self::Stale => "The active account changed.",
            Self::Http(401) => "Check your email and password.",
            Self::Http(403) => "This action requires the creator account.",
            Self::Http(404) => "This item is unavailable.",
            Self::Http(409) => "This change conflicts with the current server state.",
            Self::Http(422) => "Check the details and try again.",
            Self::Http(429) => "Too many requests. Please wait a moment.",
            Self::Http(_) => "The server couldn't complete this request.",
        }
        .into()
    }
}

#[derive(Clone, Serialize, Deserialize)]
pub struct User {
    #[serde(alias = "user_id")]
    pub id: String,
    pub username: String,
    #[serde(default)]
    pub guest: bool,
}

#[derive(Default)]
struct Credentials {
    epoch: u64,
    access: Option<String>,
    guest: bool,
}
impl Credentials {
    fn current(&self, epoch: u64) -> Result<&str> {
        if self.epoch != epoch {
            return Err(Error::Stale);
        }
        self.access.as_deref().ok_or(Error::Expired)
    }

    fn requires_rotation(&self, epoch: u64, rejected: &str) -> Result<bool> {
        // Other requests can still hold a rejected bearer after the first one
        // has completed rotation. Never redeem the same cookies twice.
        Ok(self.current(epoch)? == rejected)
    }
}

pub struct Api {
    client: Client,
    file: PathBuf,
    credentials: Mutex<Credentials>,
}

pub struct Reply {
    pub body: Value,
    pub wait: u64,
}

async fn checked(request: RequestBuilder) -> Result<Response> {
    let response = request.send().await.map_err(|_| Error::Offline)?;
    if matches!(response.status().as_u16(), 502..=504) {
        Err(Error::Offline)
    } else if response.status().is_success() {
        Ok(response)
    } else {
        Err(Error::Http(response.status().as_u16()))
    }
}

impl Api {
    pub fn new(dir: PathBuf) -> std::result::Result<Self, String> {
        let mut builder = Client::builder()
            .no_proxy()
            .https_only(true)
            .redirect(reqwest::redirect::Policy::none())
            .retry(reqwest::retry::never())
            .connect_timeout(Duration::from_secs(4))
            .timeout(Duration::from_secs(15));
        let ca = dir.join("localhost-ca.pem");
        // An unreadable optional CA must leave standard Windows trust in
        // place. The normal connection error offers a retry without a panic.
        if let Some(cert) = fs::read(ca)
            .ok()
            .and_then(|pem| reqwest::Certificate::from_pem(&pem).ok())
        {
            builder = builder.tls_certs_merge([cert]);
        }
        Ok(Self {
            client: builder.build().map_err(|e| e.to_string())?,
            file: dir.join("session.dpapi"),
            credentials: Mutex::default(),
        })
    }

    pub async fn establish(&self, epoch: u64, action: &str, fields: Value) -> Result<Option<User>> {
        let mut auth = self.credentials.lock().await;
        auth.epoch = epoch;
        match action {
            "logout" => {
                let access = auth.access.take();
                let removed = Refresh::clear(&self.file);
                if let Some(token) = access {
                    let req = self
                        .client
                        .post(format!("{BASE}/auth/logout"))
                        .bearer_auth(token);
                    tauri::async_runtime::spawn(async move {
                        let _ = req.send().await;
                    });
                }
                removed?;
                return Ok(None);
            }
            "guest" | "login" | "claim" => {
                let mut req = self.client.post(format!("{BASE}/auth/{action}"));
                if action == "claim" {
                    if !auth.guest {
                        return Err(Error::Http(403));
                    }
                    req = req.bearer_auth(auth.current(epoch)?);
                }
                if action != "guest" {
                    req = req.json(&fields);
                }
                let mut response = req.send().await.map_err(|_| Error::Offline)?;
                if action == "claim" && response.status() == StatusCode::UNAUTHORIZED {
                    self.rotate(&mut auth).await?;
                    response = checked(
                        self.client
                            .post(format!("{BASE}/auth/claim"))
                            .bearer_auth(auth.current(epoch)?)
                            .json(&fields),
                    )
                    .await?;
                }
                if matches!(response.status().as_u16(), 502..=504) {
                    return Err(Error::Offline);
                }
                if !response.status().is_success() {
                    return Err(Error::Http(response.status().as_u16()));
                }
                self.accept(&mut auth, response, action == "guest").await?;
            }
            "retry" if auth.access.is_none() => {
                if !self.file.exists() {
                    checked(self.client.get(format!("{BASE}/meta/ping"))).await?;
                    return Ok(None);
                }
                self.rotate(&mut auth).await?;
            }
            "retry" => (),
            _ => return Err(Error::Invalid),
        }
        let guest = auth.guest;
        drop(auth);
        let res = self.get(epoch, "auth/me").await?;
        let mut user: User = serde_json::from_value(res).map_err(|_| Error::Invalid)?;
        user.guest = guest;
        Ok(Some(user))
    }

    async fn accept(&self, auth: &mut Credentials, response: Response, guest: bool) -> Result<()> {
        auth.access = None;
        let cookies = Refresh::parse(response.headers(), guest)?;
        cookies.store(&self.file)?;
        #[derive(Deserialize)]
        struct Token {
            access_token: String,
        }
        let token = response.json::<Token>().await.map_err(|_| Error::Invalid)?;
        auth.guest = guest;
        auth.access = Some(token.access_token);
        Ok(())
    }

    async fn rotate(&self, auth: &mut Credentials) -> Result<()> {
        let refresh = Refresh::load(&self.file)?.ok_or(Error::Expired)?;
        // Caddy can be running before its upstream. Check readiness first to
        // avoid consuming a session when the backend is unavailable.
        checked(self.client.get(format!("{BASE}/meta/ping"))).await?;
        // The server revokes every session on replay. Consume the single-use
        // credentials before sending. Restore only after a definite non-delivery.
        Refresh::clear(&self.file)?;
        let request = refresh.apply(self.client.post(format!("{BASE}/auth/refresh")));
        let response = match request.send().await {
            Ok(res) if res.status().is_success() => res,
            Ok(res) if res.status() == StatusCode::TOO_MANY_REQUESTS => {
                refresh.store(&self.file)?;
                return Err(Error::Http(429));
            }
            Err(err) if err.is_connect() => {
                refresh.store(&self.file)?;
                return Err(Error::Offline);
            }
            _ => {
                auth.access = None;
                return Err(Error::Expired);
            }
        };
        self.accept(auth, response, refresh.guest).await
    }

    pub async fn get(&self, epoch: u64, path: &str) -> Result<Value> {
        Ok(self.request(epoch, Method::GET, path, None).await?.body)
    }

    pub async fn request(
        &self,
        epoch: u64,
        method: Method,
        path: &str,
        body: Option<Value>,
    ) -> Result<Reply> {
        let access = self.credentials.lock().await.current(epoch)?.to_owned();
        let request = |token: &str| {
            let req = self
                .client
                .request(method.clone(), format!("{BASE}/{path}"))
                .bearer_auth(token);
            if let Some(payload) = &body {
                req.json(payload)
            } else {
                req
            }
        };
        let res = match checked(request(&access)).await {
            Err(Error::Http(401)) => {
                let mut auth = self.credentials.lock().await;
                if auth.requires_rotation(epoch, &access)? {
                    self.rotate(&mut auth).await?;
                }
                let retry = request(auth.current(epoch)?);
                drop(auth);
                match checked(retry).await {
                    Err(Error::Http(401)) => return Err(Error::Expired),
                    other => other?,
                }
            }
            other => other?,
        };
        let wait = res
            .headers()
            .get(header::RETRY_AFTER)
            .and_then(|n| n.to_str().ok()?.parse::<u64>().ok())
            .unwrap_or(3)
            .clamp(1, 300);
        let body = res.json().await.map_err(|_| Error::Invalid)?;
        self.credentials.lock().await.current(epoch)?;
        Ok(Reply { body, wait })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn simultaneous_rejections_rotate_once_and_old_requests_cannot_change_accounts() {
        let auth = Mutex::new(Credentials {
            epoch: 4,
            access: Some("old".into()),
            guest: true,
        });
        let recover = || async {
            let mut state = auth.lock().await;
            let rotate = state.requires_rotation(4, "old").unwrap();
            if rotate {
                tokio::task::yield_now().await;
                state.access = Some("new".into());
            }
            rotate
        };
        let (first, second) = tokio::join!(recover(), recover());
        assert_ne!(first, second);
        assert_eq!(
            auth.lock().await.requires_rotation(3, "new"),
            Err(Error::Stale)
        );
    }
}
