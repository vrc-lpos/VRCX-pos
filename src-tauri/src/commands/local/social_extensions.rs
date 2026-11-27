#![allow(non_snake_case)]

use tauri::State;
use vrcx_0_contracts::social_extensions::{
    HotWorldFriendOutput, HotWorldOutput, ManualRelationOutput, ManualRelationRemoveInput,
    ManualRelationSuggestionOutput, ManualRelationUpsertInput, RelationshipTimelineRowOutput,
    TrackedNonFriendChangeCountOutput, TrackedNonFriendFeedRowOutput, TrackedNonFriendOutput,
    TrackedNonFriendRecordSnapshotInput, TrackedNonFriendRemoveInput, TrackedNonFriendUpsertInput,
};

use crate::commands::blocking::run_blocking;
use crate::error::AppError;
use crate::state::AppState;

#[tauri::command]
#[specta::specta]
pub async fn app__tracked_non_friends_list(
    state: State<'_, AppState>,
    owner_user_id: String,
) -> Result<Vec<TrackedNonFriendOutput>, AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("tracked non-friends list", move || {
        local_data.tracked_non_friends_list(owner_user_id)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__tracked_non_friends_upsert(
    state: State<'_, AppState>,
    input: TrackedNonFriendUpsertInput,
) -> Result<(), AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("tracked non-friends upsert", move || {
        local_data.tracked_non_friends_upsert(input)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__tracked_non_friends_remove(
    state: State<'_, AppState>,
    input: TrackedNonFriendRemoveInput,
) -> Result<(), AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("tracked non-friends remove", move || {
        local_data.tracked_non_friends_remove(input)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__tracked_non_friends_change_counts(
    state: State<'_, AppState>,
    owner_user_id: String,
    user_ids: Vec<String>,
) -> Result<Vec<TrackedNonFriendChangeCountOutput>, AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("tracked non-friends change counts", move || {
        local_data.tracked_non_friends_change_counts(owner_user_id, user_ids)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__tracked_non_friends_feed_list(
    state: State<'_, AppState>,
    owner_user_id: String,
    user_ids: Vec<String>,
    limit: u32,
) -> Result<Vec<TrackedNonFriendFeedRowOutput>, AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("tracked non-friends feed list", move || {
        local_data.tracked_non_friends_feed_list(owner_user_id, user_ids, limit)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__tracked_non_friends_record_snapshot(
    state: State<'_, AppState>,
    input: TrackedNonFriendRecordSnapshotInput,
) -> Result<bool, AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("tracked non-friends record snapshot", move || {
        local_data.tracked_non_friends_record_snapshot(input)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__manual_relations_list(
    state: State<'_, AppState>,
    owner_user_id: String,
) -> Result<Vec<ManualRelationOutput>, AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("manual relations list", move || {
        local_data.manual_relations_list(owner_user_id)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__manual_relations_upsert(
    state: State<'_, AppState>,
    input: ManualRelationUpsertInput,
) -> Result<(), AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("manual relations upsert", move || {
        local_data.manual_relations_upsert(input)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__manual_relations_remove(
    state: State<'_, AppState>,
    input: ManualRelationRemoveInput,
) -> Result<(), AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("manual relations remove", move || {
        local_data.manual_relations_remove(input)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__manual_relations_compute_suggestions(
    state: State<'_, AppState>,
    owner_user_id: String,
    candidate_user_ids: Vec<String>,
) -> Result<Vec<ManualRelationSuggestionOutput>, AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("manual relations compute suggestions", move || {
        local_data.manual_relations_compute_suggestions(owner_user_id, candidate_user_ids)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__relationship_timeline_data_get(
    state: State<'_, AppState>,
    owner_user_id: String,
) -> Result<Vec<RelationshipTimelineRowOutput>, AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("relationship timeline data", move || {
        local_data.relationship_timeline_data_get(owner_user_id)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__hot_worlds_list(
    state: State<'_, AppState>,
    owner_user_id: String,
    days: u32,
    limit: u32,
) -> Result<Vec<HotWorldOutput>, AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("hot worlds list", move || {
        local_data.hot_worlds_list(owner_user_id, days, limit)
    })
    .await
}

#[tauri::command]
#[specta::specta]
pub async fn app__hot_world_friends_list(
    state: State<'_, AppState>,
    owner_user_id: String,
    world_id: String,
    days: u32,
) -> Result<Vec<HotWorldFriendOutput>, AppError> {
    let local_data = state.runtime_host().local_data().clone();
    run_blocking("hot world friends list", move || {
        local_data.hot_world_friends_list(owner_user_id, world_id, days)
    })
    .await
}
