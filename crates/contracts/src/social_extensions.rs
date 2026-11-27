use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TrackedNonFriendOutput {
    pub user_id: String,
    pub display_name: String,
    pub added_at: String,
    pub location: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TrackedNonFriendUpsertInput {
    pub owner_user_id: String,
    pub user_id: String,
    pub display_name: String,
    pub location: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TrackedNonFriendRemoveInput {
    pub owner_user_id: String,
    pub user_id: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TrackedNonFriendChangeCountOutput {
    pub user_id: String,
    pub name_changes: u32,
    pub bio_changes: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TrackedNonFriendFeedRowOutput {
    pub id: i64,
    pub created_at: String,
    pub kind: String,
    pub user_id: String,
    pub display_name: String,
    pub status: String,
    pub status_description: String,
    pub previous_status: String,
    pub previous_status_description: String,
    pub bio: String,
    pub previous_bio: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TrackedNonFriendRecordSnapshotInput {
    pub owner_user_id: String,
    pub user_id: String,
    pub display_name: String,
    pub status: String,
    pub status_description: String,
    pub bio: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ManualRelationOutput {
    pub user_id_a: String,
    pub user_id_b: String,
    pub relation_type: String,
    pub added_at: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ManualRelationUpsertInput {
    pub owner_user_id: String,
    pub user_id_a: String,
    pub user_id_b: String,
    pub relation_type: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ManualRelationRemoveInput {
    pub owner_user_id: String,
    pub user_id_a: String,
    pub user_id_b: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct ManualRelationSuggestionOutput {
    pub user_id_a: String,
    pub user_id_b: String,
    pub score: i64,
    pub key: String,
    pub is_added: bool,
    pub hard_match: bool,
    pub count: u32,
    pub weighted_count: f64,
    pub density_bonus: f64,
    pub multiplier_pct: i64,
    pub count_me_absent: u32,
    pub count_unknown: u32,
    pub independent_pct: i64,
    pub cross_host_match: bool,
    pub days_observed_span: u32,
    pub start_date: String,
    pub end_date: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct RelationshipTimelineRowOutput {
    pub user_id: String,
    pub display_name: String,
    pub day: String,
    pub total_time: i64,
    pub join_count: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct HotWorldOutput {
    pub world_id: String,
    pub world_name: String,
    pub unique_friends: u32,
    pub visit_count: u32,
    pub prev_unique_friends: u32,
    pub trend: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct HotWorldFriendOutput {
    pub user_id: String,
    pub display_name: String,
    pub visit_count: u32,
}
