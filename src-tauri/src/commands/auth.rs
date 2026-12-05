//! Auth commands: cookie-paste sign-in, native webview sign-in and sign-out.

use std::collections::HashMap;
use std::future::Future;
use std::sync::Arc;
use std::time::Duration;

use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, State};

use crate::app_state::{AppState, NetworkConfig};
use crate::cookies::{self, SessionKeys};
use crate::core::error::EhError;
use crate::core::{EhClient, EhCookieStore, InMemoryCookieStore};

pub const SIGNIN_WINDOW_LABEL: &str = "signin";
/// The forums set the session cookies for the whole domain. They are read for
/// the domain itself, as the original does: WKWebView returns a cookie only
/// for a URL whose host equals the cookie's domain exactly.
const SIGNIN_COOKIE_URL: &str = "https://e-hentai.org/";

/// Report whether the app holds a session the site still accepts.
///
/// Cookie presence alone lies once the session expires server-side (rotated
/// `igneous`, password change), so a present session is validated live
/// against `favorites.php` and the result cached for
/// [`SESSION_CHECK_TTL`]. Network errors fall back to presence so a flaky
/// connection never signs the user out of the UI.
#[tauri::command]
pub async fn check_sign_in(state: State<'_, AppState>) -> Result<bool, EhError> {
    if !state.cookie_store.has_signed_in() {
        return Ok(false);
    }
    let now = std::time::Instant::now();
    if let Some((valid, at)) = *state
        .session_check
        .lock()
        .unwrap_or_else(|p| p.into_inner())
    {
        if now.duration_since(at) < crate::app_state::SESSION_CHECK_TTL {
            return Ok(valid);
        }
    }
    let valid = match cookies::verify_sign_in(&state.client).await {
        Ok(()) => true,
        // Rejected by the site: the stored session is dead.
        Err(EhError::NotSignedIn) | Err(EhError::Eh(_)) => false,
        // Network-level failure: keep the presence-based state.
        Err(_) => true,
    };
    *state
        .session_check
        .lock()
        .unwrap_or_else(|p| p.into_inner()) = Some((valid, now));
    Ok(valid)
}

#[tauri::command]
pub async fn sign_in_with_cookies(
    state: State<'_, AppState>,
    cookies: String,
) -> Result<(), EhError> {
    let keys = cookies::session_keys(&cookies::parse_cookie_paste(&cookies)?)?;
    let session = verified_session(&state, &keys).await?;
    adopt_session(&state, session)
}

/// Verify `keys` against the live site in a jar of their own and return that
/// jar's cookies. The session in use is not touched, so a rejected, failed or
/// abandoned attempt leaves it as it was.
async fn verified_session(
    state: &AppState,
    keys: &SessionKeys,
) -> Result<HashMap<String, String>, EhError> {
    let config = NetworkConfig::load(&state.db)?.to_client_config()?;
    let candidate = Arc::new(InMemoryCookieStore::new());
    cookies::apply_session(&candidate, keys)?;
    let client = EhClient::new(config, candidate.clone(), state.hosts.clone())?;
    cookies::verify_sign_in(&client).await?;
    candidate.dump()
}

/// Make a verified session the one in use.
fn adopt_session(state: &AppState, session: HashMap<String, String>) -> Result<(), EhError> {
    cookies::replace_session(&state.cookie_store, session)?;
    *state
        .session_check
        .lock()
        .unwrap_or_else(|p| p.into_inner()) = Some((true, std::time::Instant::now()));
    let _ = cookies::persist(&state.cookie_store, &state.cookies_path);
    Ok(())
}

#[tauri::command]
pub async fn sign_out(state: State<'_, AppState>) -> Result<(), EhError> {
    state.cookie_store.clear()?;
    *state
        .session_check
        .lock()
        .unwrap_or_else(|p| p.into_inner()) = None;
    let _ = cookies::persist(&state.cookie_store, &state.cookies_path);
    Ok(())
}

/// Select only session credentials from the URL-scoped native cookie result.
/// Missing/empty credentials mean the user is still completing the login.
fn webview_session(cookies: Vec<tauri::webview::Cookie<'static>>) -> Option<SessionKeys> {
    let values = cookies
        .into_iter()
        .filter(|cookie| {
            matches!(
                cookie.name(),
                cookies::KEY_MEMBER_ID | cookies::KEY_PASS_HASH | cookies::KEY_IGNEOUS
            )
        })
        .map(|cookie| (cookie.name().to_owned(), cookie.value().to_owned()))
        .collect();
    cookies::session_keys(&values).ok()
}

/// One sequential collector/validator per window. Dropping this future on
/// close/timeout drops validation too; it never writes to the application jar.
/// A validation that could not reach the site is tried again on the next poll,
/// since the cookies it was given may well be good.
async fn await_webview_session<T, Collect, Collected, Verify, Verified>(
    mut collect: Collect,
    mut verify: Verify,
    mut closed: tokio::sync::watch::Receiver<bool>,
) -> Result<T, EhError>
where
    Collect: FnMut() -> Collected,
    Collected: Future<Output = Result<Option<SessionKeys>, EhError>>,
    Verify: FnMut(SessionKeys) -> Verified,
    Verified: Future<Output = Result<T, EhError>>,
{
    if *closed.borrow() {
        return Err(EhError::Cancelled);
    }
    let polling = async {
        let mut poll = tokio::time::interval(Duration::from_secs(2));
        poll.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            poll.tick().await;
            let Some(keys) = collect().await? else {
                continue;
            };
            match verify(keys).await {
                Err(EhError::Network(_)) => continue,
                result => return result,
            }
        }
    };
    tokio::select! {
        biased;
        _ = closed.changed() => Err(EhError::Cancelled),
        result = tokio::time::timeout(Duration::from_secs(300), polling) => {
            result.unwrap_or(Err(EhError::Cancelled))
        }
    }
}

/// Open the forums login page, read its native cookie store (including
/// HttpOnly), and validate a complete session before importing it.
#[tauri::command]
pub async fn sign_in_with_webview(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), EhError> {
    // Held through cleanup: a cancelled/slow attempt cannot close or commit
    // into a newer window that happens to reuse the same label.
    let _attempt = state
        .signin_lock
        .try_lock()
        .map_err(|_| EhError::Eh("sign-in is already in progress".into()))?;
    if app.get_webview_window(SIGNIN_WINDOW_LABEL).is_some() {
        return Err(EhError::Eh("sign-in is already in progress".into()));
    }
    let cookie_url = tauri::Url::parse(SIGNIN_COOKIE_URL)
        .map_err(|_| EhError::Cookie("invalid sign-in cookie URL".into()))?;
    // Reading the native cookie store pumps GTK's main loop on Linux: wry
    // iterates it until the cookie manager answers. Doing that while the window
    // is still navigating makes WebKit cancel the page it is loading and render
    // "Operation was cancelled", so reads wait for a finished https page.
    let (loaded_tx, loaded_rx) = tokio::sync::watch::channel(false);
    let window = tauri::WebviewWindowBuilder::new(
        &app,
        SIGNIN_WINDOW_LABEL,
        tauri::WebviewUrl::External(
            tauri::Url::parse("https://forums.e-hentai.org/index.php?act=Login")
                .map_err(|e| EhError::Eh(format!("invalid sign-in URL: {e}")))?,
        ),
    )
    .title("Sign in — Yomira")
    // A store of its own, discarded with the window: signing out leaves no
    // forum session behind, and the next attempt starts at the login form.
    .incognito(true)
    .on_page_load(move |_window, payload| {
        // `Finished` for the blank document that precedes the navigation is
        // not a usable page; only an https page carries the session.
        let finished =
            matches!(payload.event(), PageLoadEvent::Finished) && payload.url().scheme() == "https";
        let _ = loaded_tx.send(finished);
    })
    .inner_size(1000.0, 800.0)
    .resizable(true)
    .build()
    .map_err(|e| EhError::Eh(format!("could not open sign-in window: {e}")))?;

    let (closed_tx, closed_rx) = tokio::sync::watch::channel(false);
    window.on_window_event(move |event| {
        if matches!(
            event,
            tauri::WindowEvent::CloseRequested { .. } | tauri::WindowEvent::Destroyed
        ) {
            let _ = closed_tx.send(true);
        }
    });
    let result = await_webview_session(
        || {
            let window = window.clone();
            let url = cookie_url.clone();
            let loaded = loaded_rx.clone();
            async move {
                // Nothing has finished loading yet, so the page is either still
                // arriving or mid-redirect; reading now would cancel it.
                if !*loaded.borrow() {
                    return Ok(None);
                }
                // Tauri dispatches this synchronous API to the native UI
                // thread; keep its wait off the async executor and event handler.
                let found =
                    tauri::async_runtime::spawn_blocking(move || window.cookies_for_url(url))
                        .await
                        .map_err(|_| {
                            EhError::Cookie("native cookie collection task failed".into())
                        })?
                        .map_err(|_| EhError::Cookie("native cookie collection failed".into()))?;
                Ok(webview_session(found))
            }
        },
        |keys| {
            let state: &AppState = &state;
            async move { verified_session(state, &keys).await }
        },
        closed_rx.clone(),
    )
    .await;

    let result = result.and_then(|session| {
        if *closed_rx.borrow() {
            return Err(EhError::Cancelled);
        }
        adopt_session(&state, session)
    });
    // Use this attempt's handle, never look up another window by label.
    let _ = window.destroy();
    result
}

#[cfg(test)]
#[path = "auth_tests.rs"]
mod tests;
