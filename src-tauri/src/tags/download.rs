//! Download and on-disk upkeep of the tag dictionary.
//!
//! The dictionary is `db.text.json` from EhTagTranslation/Database, which
//! publishes it with every translation change together with a `sha` file
//! naming the commit it was built from. jsDelivr serves both compressed and is
//! reachable where GitHub is not, so it is tried first and the GitHub release
//! last. The file lives under `{app_data}/tag_db/`; an `updated_at` marker
//! records the last successful check so the network is asked at most once a
//! week. Every failure is non-fatal: the feature stays as it was.

use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use super::db::TagDatabase;

const DATA_NAME: &str = "db.text.json";
const MARKER_NAME: &str = "updated_at";
/// The packed dictionary earlier versions downloaded from another source.
const RETIRED_FILES: &[&str] = &["tag-translations-zh-rCN", "tag-translations-zh-rCN.sha1"];

/// Mirrors tried in order; the first success wins.
const SOURCES: &[&str] = &[
    "https://cdn.jsdelivr.net/gh/EhTagTranslation/DatabaseReleases/",
    "https://fastly.jsdelivr.net/gh/EhTagTranslation/DatabaseReleases/",
    "https://github.com/EhTagTranslation/Database/releases/latest/download/",
];

const RECHECK_AGE: Duration = Duration::from_secs(7 * 24 * 60 * 60);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(60);

/// Load the on-disk copy without touching the network.
pub fn load_from_disk(dir: &Path) -> Option<TagDatabase> {
    let json = std::fs::read(dir.join(DATA_NAME)).ok()?;
    TagDatabase::from_json(&json).ok()
}

/// True when the last successful check is older than [`RECHECK_AGE`] or was
/// never recorded.
pub fn needs_recheck(dir: &Path) -> bool {
    let checked_at = std::fs::read_to_string(dir.join(MARKER_NAME))
        .ok()
        .and_then(|raw| raw.trim().parse::<u64>().ok());
    match checked_at {
        Some(at) => now().saturating_sub(at) > RECHECK_AGE.as_secs(),
        None => true,
    }
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn write_marker(dir: &Path) {
    let _ = std::fs::write(dir.join(MARKER_NAME), now().to_string());
}

async fn download(client: &reqwest::Client, url: &str) -> Result<Vec<u8>, String> {
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("tag db fetch {url}: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("tag db fetch {url}: HTTP {}", resp.status()));
    }
    resp.bytes()
        .await
        .map(|b| b.to_vec())
        .map_err(|e| format!("tag db read {url}: {e}"))
}

/// Fetch `file` from the first source that serves it. When every source fails
/// the last error is returned, the most representative of the network state.
async fn download_first(client: &reqwest::Client, file: &str) -> Result<Vec<u8>, String> {
    let mut last_err = String::from("tag db: no sources configured");
    for source in SOURCES {
        match download(client, &format!("{source}{file}")).await {
            Ok(bytes) => return Ok(bytes),
            Err(e) => last_err = e,
        }
    }
    Err(last_err)
}

/// Ask what is published and download it unless `current` already is that
/// version. Returns `None` when there was nothing newer; an error leaves the
/// copy on disk untouched.
pub async fn refresh(dir: &Path, current: Option<&str>) -> Result<Option<TagDatabase>, String> {
    let client = reqwest::Client::builder()
        .connect_timeout(CONNECT_TIMEOUT)
        .timeout(REQUEST_TIMEOUT)
        .build()
        .map_err(|e| format!("tag db http client: {e}"))?;

    let published = download_first(&client, "sha").await?;
    if current.is_some_and(|version| version.as_bytes() == published.trim_ascii()) {
        write_marker(dir);
        return Ok(None);
    }

    let json = download_first(&client, DATA_NAME).await?;
    let db = TagDatabase::from_json(&json)?;

    std::fs::create_dir_all(dir).map_err(|e| format!("tag db dir: {e}"))?;
    // Written beside the target and renamed, so a crash cannot leave a
    // truncated dictionary behind.
    let tmp = dir.join(format!("{DATA_NAME}.tmp"));
    std::fs::write(&tmp, &json).map_err(|e| format!("tag db write: {e}"))?;
    std::fs::rename(&tmp, dir.join(DATA_NAME)).map_err(|e| format!("tag db swap: {e}"))?;
    write_marker(dir);
    for retired in RETIRED_FILES {
        let _ = std::fs::remove_file(dir.join(retired));
    }

    Ok(Some(db))
}

#[cfg(test)]
mod tests {
    use super::super::db::tests::release;
    use super::*;

    fn tempdir() -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "exviewer-tags-test-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn load_from_disk_needs_a_readable_dictionary() {
        let dir = tempdir();
        assert!(load_from_disk(&dir).is_none());
        std::fs::write(dir.join(DATA_NAME), b"junk").unwrap();
        assert!(load_from_disk(&dir).is_none());
        std::fs::write(dir.join(DATA_NAME), release(&[("female", "yuri", "百合")])).unwrap();
        assert_eq!(load_from_disk(&dir).unwrap().entry_count(), 1);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn recheck_is_due_without_a_recent_marker() {
        let dir = tempdir();
        assert!(needs_recheck(&dir));
        write_marker(&dir);
        assert!(!needs_recheck(&dir));
        let ancient = now() - RECHECK_AGE.as_secs() - 60;
        std::fs::write(dir.join(MARKER_NAME), ancient.to_string()).unwrap();
        assert!(needs_recheck(&dir));
        std::fs::remove_dir_all(&dir).ok();
    }
}
