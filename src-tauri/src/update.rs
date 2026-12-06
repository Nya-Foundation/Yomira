//! Looks up whether a newer release has been published.
//!
//! GitHub redirects `releases/latest` to the page of the newest release, and
//! that page's address ends in its tag. Reading the redirect needs no API
//! quota and no response body. Nothing is downloaded or installed: the caller
//! is only told that a newer version exists and where to get it.

use std::time::Duration;

const LATEST: &str = "https://github.com/Nya-Foundation/Yomira/releases/latest";
/// The only place a release link may point. It is handed to the browser.
const RELEASE_PAGE: &str = "https://github.com/Nya-Foundation/Yomira/releases/tag/";

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct Release {
    pub version: String,
    pub url: String,
}

fn parse_version(text: &str) -> Option<[u64; 3]> {
    let mut parts = text.split('.').map(|part| part.parse().ok());
    let version = [parts.next()??, parts.next()??, parts.next()??];
    parts.next().is_none().then_some(version)
}

/// The release a `releases/latest` redirect points at, when it is newer than
/// `current`. Anything that is not a plain `vX.Y.Z` release page is ignored.
fn newer_release(location: &str, current: &str) -> Option<Release> {
    let version = location.strip_prefix(RELEASE_PAGE)?.strip_prefix('v')?;
    (parse_version(version)? > parse_version(current)?).then(|| Release {
        version: version.to_owned(),
        url: location.to_owned(),
    })
}

/// Ask GitHub for the newest release and return it when it is newer than
/// `current`.
pub async fn newer_than(current: &str) -> Result<Option<Release>, String> {
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("update check http client: {e}"))?;
    let response = client
        .get(LATEST)
        .send()
        .await
        .map_err(|e| format!("update check: {e}"))?;
    let location = response
        .headers()
        .get(reqwest::header::LOCATION)
        .and_then(|value| value.to_str().ok())
        .ok_or_else(|| {
            format!(
                "update check: HTTP {} without a redirect",
                response.status()
            )
        })?;
    Ok(newer_release(location, current))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn page(tag: &str) -> String {
        format!("{RELEASE_PAGE}{tag}")
    }

    #[test]
    fn only_a_newer_release_is_reported() {
        let found = newer_release(&page("v1.10.0"), "1.9.3").unwrap();
        assert_eq!(found.version, "1.10.0");
        assert_eq!(found.url, page("v1.10.0"));
        assert_eq!(newer_release(&page("v1.4.0"), "1.4.0"), None);
        assert_eq!(newer_release(&page("v1.3.9"), "1.4.0"), None);
    }

    #[test]
    fn anything_but_a_release_page_of_this_project_is_ignored() {
        for location in [
            "https://github.com/Nya-Foundation/Yomira/releases",
            "https://example.com/Nya-Foundation/Yomira/releases/tag/v9.0.0",
            &page("v9.0"),
            &page("v9.0.0-beta.1"),
            &page("9.0.0"),
            &page("v9.0.0/../../evil"),
        ] {
            assert_eq!(newer_release(location, "1.0.0"), None, "{location}");
        }
    }
}
