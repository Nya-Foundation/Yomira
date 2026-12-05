use super::*;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

fn member() -> tauri::webview::Cookie<'static> {
    tauri::webview::Cookie::new(cookies::KEY_MEMBER_ID, "synthetic-member")
}

fn password() -> tauri::webview::Cookie<'static> {
    tauri::webview::Cookie::build((cookies::KEY_PASS_HASH, "synthetic-pass"))
        .http_only(true)
        .build()
}

#[test]
fn native_cookie_selection_accepts_http_only_and_ignores_unrelated_fields() {
    let keys = webview_session(vec![
        member(),
        password(),
        tauri::webview::Cookie::new("unrelated", "not-imported"),
    ])
    .unwrap();
    assert_eq!(keys.member_id, "synthetic-member");
    assert_eq!(keys.pass_hash, "synthetic-pass");
    assert_eq!(keys.igneous, None);
}

#[test]
fn partial_or_empty_credentials_keep_waiting() {
    assert!(webview_session(vec![member()]).is_none());
    assert!(webview_session(vec![password()]).is_none());
    assert!(webview_session(vec![
        member(),
        tauri::webview::Cookie::new(cookies::KEY_PASS_HASH, ""),
    ])
    .is_none());
}

#[tokio::test]
async fn incomplete_cookie_does_not_validate_then_complete_session_succeeds() {
    let (_tx, rx) = tokio::sync::watch::channel(false);
    let reads = AtomicUsize::new(0);
    let validations = AtomicUsize::new(0);
    let result = await_webview_session(
        || {
            let found = if reads.fetch_add(1, Ordering::SeqCst) == 0 {
                vec![member()]
            } else {
                vec![member(), password()]
            };
            std::future::ready(Ok(webview_session(found)))
        },
        |keys| {
            validations.fetch_add(1, Ordering::SeqCst);
            std::future::ready(Ok(keys))
        },
        rx,
    )
    .await
    .unwrap();
    assert_eq!(reads.load(Ordering::SeqCst), 2);
    assert_eq!(validations.load(Ordering::SeqCst), 1);
    assert_eq!(result.pass_hash, "synthetic-pass");
}

#[tokio::test]
async fn slow_validation_is_single_and_is_dropped_on_native_close() {
    let (tx, rx) = tokio::sync::watch::channel(false);
    let reads = AtomicUsize::new(0);
    let validations = AtomicUsize::new(0);
    let finished = AtomicBool::new(false);
    let started = tokio::sync::Notify::new();
    let login = await_webview_session(
        || {
            reads.fetch_add(1, Ordering::SeqCst);
            std::future::ready(Ok(webview_session(vec![member(), password()])))
        },
        |_| async {
            validations.fetch_add(1, Ordering::SeqCst);
            started.notify_one();
            tokio::time::sleep(Duration::from_secs(60)).await;
            finished.store(true, Ordering::SeqCst);
            Ok(())
        },
        rx,
    );
    let close = async {
        started.notified().await;
        // Longer than a poll interval: no second probe may start while verifying.
        tokio::time::sleep(Duration::from_millis(2100)).await;
        tx.send(true).unwrap();
    };
    let (result, ()) = tokio::join!(login, close);
    assert!(matches!(result, Err(EhError::Cancelled)));
    assert_eq!(reads.load(Ordering::SeqCst), 1);
    assert_eq!(validations.load(Ordering::SeqCst), 1);
    assert!(!finished.load(Ordering::SeqCst));
}

#[tokio::test]
async fn close_during_cookie_read_prevents_late_validation() {
    let (tx, rx) = tokio::sync::watch::channel(false);
    let started = tokio::sync::Notify::new();
    let validated = AtomicBool::new(false);
    let login = await_webview_session(
        || async {
            started.notify_one();
            tokio::time::sleep(Duration::from_secs(60)).await;
            Ok(webview_session(vec![member(), password()]))
        },
        |_| {
            validated.store(true, Ordering::SeqCst);
            std::future::ready(Ok(()))
        },
        rx,
    );
    let close = async {
        started.notified().await;
        tx.send(true).unwrap();
    };
    let (result, ()) = tokio::join!(login, close);
    assert!(matches!(result, Err(EhError::Cancelled)));
    assert!(!validated.load(Ordering::SeqCst));
}

#[tokio::test]
async fn validation_that_cannot_reach_the_site_is_tried_again() {
    let (_tx, rx) = tokio::sync::watch::channel(false);
    let unreachable = reqwest::get("not a url").await.unwrap_err();
    let mut failures = vec![EhError::from(unreachable)];
    let validations = AtomicUsize::new(0);
    let result = await_webview_session(
        || std::future::ready(Ok(webview_session(vec![member(), password()]))),
        |keys| {
            validations.fetch_add(1, Ordering::SeqCst);
            std::future::ready(failures.pop().map_or(Ok(keys), Err))
        },
        rx,
    )
    .await
    .unwrap();
    assert_eq!(validations.load(Ordering::SeqCst), 2);
    assert_eq!(result.member_id, "synthetic-member");
}

#[tokio::test]
async fn rejected_candidate_is_returned_as_error_without_success() {
    let (_tx, rx) = tokio::sync::watch::channel(false);
    let result = await_webview_session(
        || std::future::ready(Ok(webview_session(vec![member(), password()]))),
        |_| std::future::ready(Err::<(), _>(EhError::NotSignedIn)),
        rx,
    )
    .await;
    assert!(matches!(result, Err(EhError::NotSignedIn)));
}

#[tokio::test]
async fn already_closed_attempt_never_collects_and_fresh_attempt_can_succeed() {
    let (_tx, rx) = tokio::sync::watch::channel(true);
    let result = await_webview_session(
        || async { panic!("closed attempt must never collect") },
        |_| std::future::ready(Ok(())),
        rx,
    )
    .await;
    assert!(matches!(result, Err(EhError::Cancelled)));
    let (_tx, rx) = tokio::sync::watch::channel(false);
    assert!(await_webview_session(
        || std::future::ready(Ok(webview_session(vec![member(), password()]))),
        |_| std::future::ready(Ok(())),
        rx,
    )
    .await
    .is_ok());
}
