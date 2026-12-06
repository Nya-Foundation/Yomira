//! HTTP for the requests that do not go to the gallery site: the tag
//! dictionary and the update check. They carry no session and use the system
//! resolver, but they honor the proxy the user configured. Someone who routes
//! the app through a proxy expects all of it to go that way.

use std::time::Duration;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

/// A client builder with the connect timeout and, when one is set, the proxy.
pub fn builder(proxy: Option<&str>) -> Result<reqwest::ClientBuilder, String> {
    let builder = reqwest::Client::builder().connect_timeout(CONNECT_TIMEOUT);
    match proxy {
        Some(proxy) => reqwest::Proxy::all(proxy)
            .map(|proxy| builder.proxy(proxy))
            .map_err(|e| format!("proxy: {e}")),
        None => Ok(builder),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_malformed_proxy_is_an_error_not_a_direct_connection() {
        assert!(builder(None).is_ok());
        assert!(builder(Some("socks5://127.0.0.1:1080")).is_ok());
        assert!(builder(Some("not a proxy")).is_err());
    }
}
