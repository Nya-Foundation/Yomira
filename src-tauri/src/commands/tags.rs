//! Tag dictionary commands: autocomplete suggestions, translations and status.

use serde::Serialize;
use tauri::State;

use crate::app_state::AppState;
use crate::core::error::EhError;
use crate::tags::Suggestion;

/// `types.ts` `TagDbStatus`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TagDbStatusDto {
    pub available: bool,
    /// Commit of the translation database the in-memory copy was built from.
    pub version: String,
    pub entry_count: usize,
}

/// `types.ts` `TagSuggestion`. An empty `name` marks a namespace suggestion.
#[tauri::command]
pub async fn suggest_tags(
    state: State<'_, AppState>,
    query: String,
) -> Result<Vec<Suggestion>, EhError> {
    // `suggest` scans every entry; run it on the blocking thread pool so
    // per-keystroke calls never occupy an async runtime worker.
    let db = state.tag_db.inner();
    tauri::async_runtime::spawn_blocking(move || {
        db.blocking_read()
            .as_ref()
            .map(|d| d.suggest(&query))
            .unwrap_or_default()
    })
    .await
    .map_err(|e| EhError::Eh(format!("tag suggest task failed: {e}")))
}

#[tauri::command]
pub async fn tag_db_status(state: State<'_, AppState>) -> Result<TagDbStatusDto, EhError> {
    let (available, version, entry_count) = state.tag_db.status().await;
    Ok(TagDbStatusDto {
        available,
        version,
        entry_count,
    })
}

#[tauri::command]
pub async fn update_tag_db(state: State<'_, AppState>) -> Result<(), EhError> {
    state
        .tag_db
        .update(state.client.proxy().as_deref())
        .await
        .map_err(|e| EhError::Eh(format!("tag database update failed: {e}")))
}

/// `types.ts` `TagTranslateRequest` input.
#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TagTranslateRequest {
    pub namespace: String,
    pub name: String,
}

#[tauri::command]
pub async fn translate_tags(
    state: State<'_, AppState>,
    tags: Vec<TagTranslateRequest>,
) -> Result<Vec<Option<String>>, EhError> {
    let pairs = tags
        .iter()
        .map(|tag| (tag.namespace.as_str(), tag.name.as_str()));
    Ok(state.tag_db.translate_many(pairs).await)
}
