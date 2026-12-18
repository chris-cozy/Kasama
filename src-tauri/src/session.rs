//! Only the rotating cookie set is persisted. Never serialize the bearer, passwords or conversations.
use cookie::Cookie;
use reqwest::header::{self, HeaderMap};
use serde::{Deserialize, Serialize};
use std::{fs, io::ErrorKind, path::Path, ptr};
use windows_sys::Win32::{
    Foundation::LocalFree,
    Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    },
};

use crate::api::{Error, Result};

#[derive(Serialize, Deserialize)]
pub struct Refresh {
    sid: String,
    rtoken: String,
    csrf: String,
    pub guest: bool,
}

impl Refresh {
    pub fn parse(headers: &HeaderMap, guest: bool) -> Result<Self> {
        let value = |name: &str| {
            headers
                .get_all(header::SET_COOKIE)
                .iter()
                .filter_map(|v| Cookie::parse(v.to_str().ok()?).ok())
                .find(|v| {
                    v.name() == name
                        && v.secure() == Some(true)
                        && v.path() == Some("/v1/auth/refresh")
                })
                .map(|v| v.value().to_owned())
                .filter(|v| {
                    !v.is_empty()
                        && v.bytes()
                            .all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
                })
                .ok_or(Error::Invalid)
        };
        Ok(Self {
            sid: value("sid")?,
            rtoken: value("rtoken")?,
            csrf: value("refresh_csrf")?,
            guest,
        })
    }

    pub fn apply(&self, request: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        request
            .header(
                header::COOKIE,
                format!(
                    "sid={}; rtoken={}; refresh_csrf={}",
                    self.sid, self.rtoken, self.csrf
                ),
            )
            .header("X-CSRF-Token", &self.csrf)
    }

    pub fn store(&self, path: &Path) -> Result<()> {
        let encoded = serde_json::to_vec(self).map_err(|_| Error::Storage)?;
        let protected = dpapi(&encoded, true)?;
        let staging = path.with_extension("next");
        fs::write(&staging, protected)
            .and_then(|_| fs::rename(staging, path))
            .map_err(|_| Error::Storage)
    }

    pub fn load(path: &Path) -> Result<Option<Self>> {
        let bytes = match fs::read(path) {
            Ok(data) => data,
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
            Err(_) => return Err(Error::Storage),
        };
        let data = dpapi(&bytes, false).map_err(|_| Error::Expired)?;
        serde_json::from_slice(&data)
            .map(Some)
            .map_err(|_| Error::Expired)
    }

    pub fn clear(path: &Path) -> Result<()> {
        match fs::remove_file(path) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
            Err(_) => Err(Error::Storage),
        }
    }
}

fn dpapi(data: &[u8], protect: bool) -> Result<Vec<u8>> {
    let input = CRYPT_INTEGER_BLOB {
        cbData: data.len().try_into().map_err(|_| Error::Storage)?,
        pbData: data.as_ptr().cast_mut(),
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    // SAFETY: DPAPI only reads the input during this call. The allocated output
    // must be released using LocalFree after copying its reported byte count.
    unsafe {
        let ok = if protect {
            CryptProtectData(
                &input,
                ptr::null(),
                ptr::null(),
                ptr::null(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        } else {
            CryptUnprotectData(
                &input,
                ptr::null_mut(),
                ptr::null(),
                ptr::null(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        };
        if ok == 0 || output.pbData.is_null() {
            return Err(Error::Storage);
        }
        let result = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        ptr::write_bytes(output.pbData, 0, output.cbData as usize);
        LocalFree(output.pbData.cast());
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn protected_refresh_reconstructs_only_the_required_headers() {
        let mut headers = HeaderMap::new();
        for pair in ["sid=a", "rtoken=b", "refresh_csrf=c", "unrelated=x"] {
            headers.append(
                header::SET_COOKIE,
                format!("{pair}; Secure; Path=/v1/auth/refresh")
                    .parse()
                    .unwrap(),
            );
        }
        let jar = Refresh::parse(&headers, true).unwrap();
        let bytes = serde_json::to_vec(&jar).unwrap();
        let protected = dpapi(&bytes, true).unwrap();
        assert_ne!(bytes, protected);
        assert_eq!(bytes, dpapi(&protected, false).unwrap());
        let request = jar
            .apply(reqwest::Client::new().post("https://localhost/v1/auth/refresh"))
            .build()
            .unwrap();
        assert_eq!(request.headers()["X-CSRF-Token"], "c");
        assert_eq!(
            request.headers()[header::COOKIE],
            "sid=a; rtoken=b; refresh_csrf=c"
        );
    }
}
