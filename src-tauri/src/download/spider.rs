//! Per-gallery page pipeline — the download-mode half of `SpiderQueen.java`,
//! restructured from a lock-based state machine into one async function per
//! gallery (`run_gallery`).
//!
//! Per page `n` (0-based): resolve the page token through the `gtoken` API,
//! fetch the `s/{ptoken}/{gid}-{n}` page, parse the image URL / showkey,
//! follow a H@H JS redirect once when no `<img>` is present, then download
//! the image bytes. Pages start in gallery order. Up to `concurrency` images
//! download at once (SpiderQueen's worker threads), and one further page is
//! resolved ahead of them (like the original's request-ahead). Resolution
//! goes through the client's site request pacing whatever the concurrency.
//!
//! Network access is isolated behind [`PageSource`] so the whole pipeline
//! is unit-testable without a network (the mock lives in `manager::tests`).

use std::collections::HashSet;
use std::future::Future;
use std::path::Path;
use std::pin::Pin;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use tokio::task::JoinSet;

use crate::core::client::url as eh_url;
use crate::core::error::EhError;
use crate::core::parser;
use crate::core::EhClient;

use super::den::{GalleryDen, SpiderInfo};

/// One resolved page: the image URL plus everything needed to fetch it.
/// Port of the REQUEST stage of SpiderQueen's per-page state machine.
#[derive(Debug, Clone)]
pub struct ResolvedPage {
    pub image_url: String,
    /// Referer for the image request (the page URL itself).
    pub referer: String,
    /// Page token used to resolve this page; recorded into `.ehviewer`.
    pub ptoken: Option<String>,
}

/// One downloaded page image, ready to be written to disk (the DOWNLOADING
/// stage's result).
pub struct FetchedImage {
    pub bytes: Vec<u8>,
    /// File extension without dot, derived from the content type.
    pub extension: String,
}

pub type Pending<'a, T> = Pin<Box<dyn Future<Output = Result<T, EhError>> + Send + 'a>>;

/// The network seam of the download pipeline. Implemented by
/// [`EhPageSource`] in production and by a mock in tests.
pub trait PageSource: Send + Sync {
    /// Resolve page `index` to its image URL (gtoken API → gallery page →
    /// redirect follow). Runs ahead of the image download (limited
    /// lookahead), exactly like SpiderQueen's REQUEST stage.
    fn resolve_page<'a>(
        &'a self,
        gid: u64,
        gtoken: &'a str,
        index: i32,
    ) -> Pending<'a, ResolvedPage>;

    /// Download the image bytes for a resolved page.
    fn fetch_image<'a>(&'a self, image_url: &'a str, referer: &'a str)
        -> Pending<'a, FetchedImage>;

    /// Unlock the gallery's archive at `resolution` ("org" or "res") and
    /// return its download link. The first unlock spends GP or credits.
    fn resolve_archive<'a>(
        &'a self,
        _gid: u64,
        _gtoken: &'a str,
        _resolution: &'a str,
    ) -> Pending<'a, String> {
        Box::pin(async { Err(EhError::Eh("archives are not available".into())) })
    }

    /// Download an archive into `part`, continuing after the bytes it holds.
    fn fetch_archive<'a>(
        &'a self,
        _url: &'a str,
        _part: &'a Path,
        _cancel: &'a AtomicBool,
        _on_progress: &'a (dyn Fn(u64, u64) + Send + Sync),
    ) -> Pending<'a, ()> {
        Box::pin(async { Err(EhError::Eh("archives are not available".into())) })
    }
}

/// Production [`PageSource`] driving the shared [`EhClient`] (port of the
/// SpiderQueen → EhEngine call chain).
///
/// This is the same client instance `AppState` holds, so `update_config` on it
/// reaches the worker pool too, and downloads share the reader's request
/// throttle instead of doubling the app's request rate against one IP.
pub struct EhPageSource {
    client: Arc<EhClient>,
}

impl EhPageSource {
    pub fn new(client: Arc<EhClient>) -> Self {
        Self { client }
    }
}

impl PageSource for EhPageSource {
    fn resolve_page<'a>(
        &'a self,
        gid: u64,
        gtoken: &'a str,
        index: i32,
    ) -> Pending<'a, ResolvedPage> {
        Box::pin(crate::core::as_background(async move {
            // The page endpoint needs the page token (ptoken). The original
            // resolved it through the gtoken API, which now answers "Invalid
            // page." to everything, so ptokens are harvested from the gallery
            // preview pages instead (API kept as fallback inside
            // resolve_ptoken).
            let site = self.client.site();
            let ptoken = self.client.resolve_ptoken(gid, gtoken, index).await?;
            let mut data = self.client.get_page_data(gid, &ptoken, index).await?;

            // H@H redirect pages carry no <img>; follow the JS redirect once
            // and re-parse (the original does this through nl(skipHathKey)).
            if data.image_url.is_none() {
                if let Some(redirect) = data.redirect_url.clone() {
                    let referer = eh_url::gallery_detail_url(site, gid, gtoken, 0, false);
                    let body = self.client.get_string(&redirect, Some(&referer)).await?;
                    data = parser::parse_gallery_page(&body, &ptoken)?;
                }
            }

            let image_url = data
                .image_url
                .ok_or_else(|| EhError::Parse("gallery page has no image URL".into()))?;
            Ok(ResolvedPage {
                image_url,
                referer: eh_url::page_url(site, gid, index, &ptoken),
                ptoken: Some(ptoken),
            })
        }))
    }

    fn fetch_image<'a>(
        &'a self,
        image_url: &'a str,
        referer: &'a str,
    ) -> Pending<'a, FetchedImage> {
        Box::pin(crate::core::as_background(async move {
            let (bytes, content_type) = self
                .client
                .get_image_bytes(image_url, Some(referer))
                .await?;
            Ok(FetchedImage {
                bytes,
                extension: extension_from_content_type(&content_type),
            })
        }))
    }

    fn resolve_archive<'a>(
        &'a self,
        gid: u64,
        gtoken: &'a str,
        resolution: &'a str,
    ) -> Pending<'a, String> {
        Box::pin(crate::core::as_background(
            self.client
                .resolve_archive_download_url(gid, gtoken, resolution),
        ))
    }

    fn fetch_archive<'a>(
        &'a self,
        url: &'a str,
        part: &'a Path,
        cancel: &'a AtomicBool,
        on_progress: &'a (dyn Fn(u64, u64) + Send + Sync),
    ) -> Pending<'a, ()> {
        Box::pin(crate::core::as_background(self.client.download_resumable(
            url,
            part,
            cancel,
            on_progress,
        )))
    }
}

/// Content type → file extension without dot (jpeg → jpg, like the original
/// `MimeTypeMap` lookups; unknown types default to jpg).
pub fn extension_from_content_type(content_type: &str) -> String {
    let mime = content_type.split(';').next().unwrap_or_default().trim();
    match mime {
        "image/png" => "png",
        "image/gif" => "gif",
        "image/webp" => "webp",
        "image/avif" => "avif",
        _ => "jpg", // image/jpeg and everything else
    }
    .to_string()
}

/// Most images one gallery downloads at once.
pub const MAX_CONCURRENCY: usize = 8;

/// Download the missing pages of gallery `gid` from `start` on into `den`.
///
/// * Images start in page order, up to `concurrency` at once, with one more
///   page being resolved ahead of them.
/// * Progress (`on_progress`) fires with the number of finished pages after
///   each saved page; the `.ehviewer` file is rewritten each time so an
///   interrupted gallery resumes from durable state.
/// * Once `cancel` is set or a page fails, no further image download starts.
///   The ones under way are still saved, and the run ends with
///   [`EhError::Cancelled`] (the manager maps this to `Paused`) or the first
///   error.
///
/// The argument list is the per-gallery SpiderQueen input set; grouping it
/// into a struct would only shuffle the same state around.
#[allow(clippy::too_many_arguments)]
pub async fn run_gallery(
    source: Arc<dyn PageSource>,
    den: &GalleryDen,
    gid: u64,
    gtoken: &str,
    pages: i32,
    start: i32,
    concurrency: usize,
    spider_info: &mut SpiderInfo,
    cancel: Arc<AtomicBool>,
    on_progress: &(dyn Fn(i32) + Send + Sync),
) -> Result<(), EhError> {
    let concurrency = concurrency.clamp(1, MAX_CONCURRENCY);
    let resolve = |index: i32| {
        let source = source.clone();
        let gtoken = gtoken.to_string();
        tokio::spawn(async move { source.resolve_page(gid, &gtoken, index).await })
    };
    let fetch = |index: i32, page: ResolvedPage| {
        let source = source.clone();
        async move {
            let image = source.fetch_image(&page.image_url, &page.referer).await?;
            Ok::<_, EhError>((index, page.ptoken, image))
        }
    };

    let saved = den.available_pages(pages);
    let missing: Vec<i32> = (start..pages)
        .filter(|index| saved.binary_search(index).is_err())
        .collect();
    let mut pending = missing.iter().copied();
    // The page resolved ahead: in flight, then waiting for a free download.
    let mut resolving = None;
    let mut resolved = None;
    let mut fetching = JoinSet::new();
    let mut written = HashSet::new();
    let mut resume_at = 0;
    let mut failure = None;
    loop {
        if failure.is_none() && cancel.load(Ordering::Relaxed) {
            failure = Some(EhError::Cancelled);
        }
        if failure.is_none() {
            if fetching.len() < concurrency {
                if let Some((index, page)) = resolved.take() {
                    fetching.spawn(fetch(index, page));
                }
            }
            if resolved.is_none() && resolving.is_none() {
                resolving = pending.next().map(|index| (index, resolve(index)));
            }
        }
        // Biased so a finished page is saved, and its failure seen, before
        // the next image download starts.
        tokio::select! {
            biased;
            Some(joined) = fetching.join_next() => {
                let saved_page = joined
                    .map_err(|e| EhError::Db(format!("page download task failed: {e}")))
                    .and_then(|fetched| fetched)
                    .and_then(|(index, ptoken, image)| {
                        den.write_page(index, &image.extension, &image.bytes)?;
                        Ok((index, ptoken))
                    });
                let (index, ptoken) = match saved_page {
                    Ok(page) => page,
                    Err(error) => {
                        failure.get_or_insert(error);
                        continue;
                    }
                };
                if let Some(ptoken) = ptoken {
                    spider_info.ptoken_map.insert(index, ptoken);
                }
                written.insert(index);
                while missing.get(resume_at).is_some_and(|i| written.contains(i)) {
                    resume_at += 1;
                }
                spider_info.start_page = missing.get(resume_at).copied().unwrap_or(pages);
                spider_info.pages = pages;
                // Best effort, like the original: pages already on disk are
                // the real resume source; a metadata write failure must not
                // fail the gallery.
                let _ = spider_info.write_to_dir(den.path());
                on_progress((saved.len() + written.len()) as i32);
            }
            Some((index, joined)) = async {
                let (index, handle) = resolving.as_mut()?;
                Some((*index, handle.await))
            }, if failure.is_none() => {
                resolving = None;
                match joined
                    .map_err(|e| EhError::Db(format!("page resolution task failed: {e}")))
                    .and_then(|page| page)
                {
                    Ok(page) => resolved = Some((index, page)),
                    Err(error) => failure = Some(error),
                }
            }
            else => break,
        }
    }
    failure.map_or(Ok(()), Err)
}

#[cfg(test)]
#[path = "spider_tests.rs"]
mod tests;
