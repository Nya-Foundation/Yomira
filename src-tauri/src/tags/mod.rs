//! Tag dictionary: shared state, maintenance and lookup API.
//!
//! See `db.rs` for parsing and matching and `download.rs` for the fetch
//! logic. The [`TagDb`] handle lives in `AppState`; commands read it through
//! it, and startup kicks a fire-and-forget weekly maintenance task that never
//! propagates errors.

mod db;
mod download;

pub use db::{Suggestion, TagDatabase};

use std::path::PathBuf;
use std::sync::Arc;

use tokio::sync::RwLock;

/// Handle to the tag dictionary shared through `AppState`.
pub struct TagDb {
    dir: PathBuf,
    db: Arc<RwLock<Option<TagDatabase>>>,
}

impl TagDb {
    /// The dictionary starts unavailable; [`maintain`] reads the on-disk copy.
    pub fn new(dir: PathBuf) -> TagDb {
        TagDb {
            dir,
            db: Arc::default(),
        }
    }

    /// Cloneable inner handle so command handlers can move the dictionary
    /// into `spawn_blocking`: `suggest` scans every entry and must not occupy
    /// an async runtime worker.
    pub fn inner(&self) -> Arc<RwLock<Option<TagDatabase>>> {
        self.db.clone()
    }

    /// Translate `(namespace, name)` pairs under a single read guard: one lock
    /// acquisition for a detail page's 50-150 tags instead of one per tag.
    pub async fn translate_many<'a>(
        &self,
        tags: impl Iterator<Item = (&'a str, &'a str)>,
    ) -> Vec<Option<String>> {
        let guard = self.db.read().await;
        tags.map(|(namespace, name)| {
            let db = guard.as_ref()?;
            db.translate(namespace, name).map(str::to_owned)
        })
        .collect()
    }

    /// `(available, version, entry_count)` for `tag_db_status`.
    pub async fn status(&self) -> (bool, String, usize) {
        match self.db.read().await.as_ref() {
            Some(db) => (true, db.version().to_owned(), db.entry_count()),
            None => (false, String::new(), 0),
        }
    }

    /// Fetch what is published and swap it in if it is newer.
    pub async fn update(&self, proxy: Option<&str>) -> Result<(), String> {
        let current = self
            .db
            .read()
            .await
            .as_ref()
            .map(|db| db.version().to_owned());
        if let Some(db) = download::refresh(&self.dir, current.as_deref(), proxy).await? {
            *self.db.write().await = Some(db);
        }
        Ok(())
    }
}

/// Startup maintenance: read the on-disk copy, then refresh when there is none
/// or the last check is older than a week. Parsing a few megabytes is kept off
/// the startup path by doing it here. Never panics and never surfaces errors;
/// the feature is simply unavailable while offline.
pub async fn maintain(handle: Arc<TagDb>, proxy: Option<String>) {
    let dir = handle.dir.clone();
    let on_disk = tokio::task::spawn_blocking(move || download::load_from_disk(&dir)).await;
    if let Ok(Some(db)) = on_disk {
        *handle.db.write().await = Some(db);
        if !download::needs_recheck(&handle.dir) {
            return;
        }
    }
    if let Err(e) = handle.update(proxy.as_deref()).await {
        eprintln!("[tags] background refresh failed: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::db::tests::release;
    use super::*;

    fn test_db(db: Option<TagDatabase>) -> TagDb {
        TagDb {
            dir: PathBuf::new(),
            db: Arc::new(RwLock::new(db)),
        }
    }

    #[tokio::test]
    async fn translate_many_answers_in_order_and_skips_unknown_tags() {
        let json = release(&[("female", "big breasts", "巨乳")]);
        let db = test_db(Some(TagDatabase::from_json(&json).unwrap()));
        let out = db
            .translate_many([("female", "big breasts"), ("female", "missing")].into_iter())
            .await;
        assert_eq!(out, [Some("巨乳".to_string()), None]);
    }

    #[tokio::test]
    async fn translate_many_with_unavailable_db_is_all_none() {
        let out = test_db(None)
            .translate_many([("female", "x"), ("male", "y")].into_iter())
            .await;
        assert_eq!(out, [None, None]);
    }
}
