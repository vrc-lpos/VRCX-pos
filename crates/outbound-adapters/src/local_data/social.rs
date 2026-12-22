use chrono::{Duration, SecondsFormat, Utc};
use vrcx_0_contracts::feed::{WorldFriendVisitsOutput, WorldRecentFriendCountRow};
use vrcx_0_contracts::friend_log::{
    FriendLogCurrentOutput, FriendLogHistoryEntryInput, FriendLogHistoryOutput,
    FriendLogHistoryQueryInput,
};
use vrcx_0_contracts::local_moderation::LocalModerationOutput;
use vrcx_0_contracts::mutual_graph::MutualGraphSnapshotOutput;
use vrcx_0_contracts::profile_bio::ProfileBioOutput;
use vrcx_0_contracts::social_aggregates::{ResolveUserInput, ResolvedUserRow};
use vrcx_0_contracts::social_extensions::{
    HotWorldFriendOutput, HotWorldOutput, ManualRelationOutput, ManualRelationRemoveInput,
    ManualRelationSuggestionOutput, ManualRelationUpsertInput, RelationshipTimelineRowOutput,
    TrackedNonFriendChangeCountOutput, TrackedNonFriendFeedRowOutput, TrackedNonFriendOutput,
    TrackedNonFriendRecordSnapshotInput, TrackedNonFriendRemoveInput, TrackedNonFriendUpsertInput,
};
use vrcx_0_core::OwnerId;

use super::LocalDataStore;
use crate::Result;

impl LocalDataStore {
    pub fn friend_log_current_list(&self, user_id: String) -> Result<Vec<FriendLogCurrentOutput>> {
        Ok(vrcx_0_persistence::friends::friend_log_current_list(
            self.db.as_ref(),
            user_id,
        )?)
    }

    pub fn friend_log_history_delete(
        &self,
        user_id: String,
        entry: FriendLogHistoryEntryInput,
    ) -> Result<i64> {
        Ok(vrcx_0_persistence::friends::friend_log_history_delete(
            self.db.as_ref(),
            user_id,
            entry,
        )?)
    }

    pub fn friend_log_history_query(
        &self,
        query: FriendLogHistoryQueryInput,
    ) -> Result<Vec<FriendLogHistoryOutput>> {
        Ok(vrcx_0_persistence::friends::friend_log_history_query(
            self.db.as_ref(),
            query,
        )?)
    }

    pub fn world_friend_visits(
        &self,
        owner: &OwnerId,
        world_id: String,
    ) -> Result<WorldFriendVisitsOutput> {
        Ok(
            vrcx_0_persistence::social_aggregates::get_world_friend_visits(
                self.db.as_ref(),
                owner,
                &world_id,
            )?,
        )
    }

    pub fn seen_players_search(
        &self,
        owner: &OwnerId,
        name_query: String,
        limit: i64,
    ) -> Result<Vec<ResolvedUserRow>> {
        Ok(vrcx_0_persistence::social_aggregates::resolve_user_by_name(
            self.db.as_ref(),
            ResolveUserInput {
                owner_user_id: owner.clone(),
                name_query,
                limit: Some(limit),
                exclude_friends: true,
            },
        )?
        .rows)
    }

    pub fn world_recent_friend_counts(
        &self,
        owner: &OwnerId,
        world_ids: Vec<String>,
    ) -> Result<Vec<WorldRecentFriendCountRow>> {
        let since = (Utc::now() - Duration::days(7)).to_rfc3339_opts(SecondsFormat::Millis, true);
        Ok(
            vrcx_0_persistence::social_aggregates::get_world_recent_friend_counts(
                self.db.as_ref(),
                owner,
                &world_ids,
                &since,
            )?,
        )
    }

    pub fn local_moderation_get(
        &self,
        owner_user_id: OwnerId,
        user_id: String,
    ) -> Result<Option<LocalModerationOutput>> {
        Ok(vrcx_0_persistence::local_moderation::local_moderation_get(
            self.db.as_ref(),
            owner_user_id,
            user_id,
        )?)
    }

    pub fn mutual_graph_snapshot_get(&self, user_id: String) -> Result<MutualGraphSnapshotOutput> {
        Ok(vrcx_0_persistence::mutual_graph::mutual_graph_snapshot_get(
            self.db.as_ref(),
            user_id,
        )?)
    }

    pub fn local_moderation_list(
        &self,
        owner_user_id: OwnerId,
    ) -> Result<Vec<LocalModerationOutput>> {
        Ok(vrcx_0_persistence::local_moderation::local_moderation_list(
            self.db.as_ref(),
            owner_user_id,
        )?)
    }

    pub fn profile_bio_list(&self, owner_user_id: OwnerId) -> Result<Vec<ProfileBioOutput>> {
        Ok(vrcx_0_persistence::profile_bio::profile_bio_list(
            self.db.as_ref(),
            &owner_user_id,
        )?)
    }

    pub fn tracked_non_friends_list(
        &self,
        owner_user_id: String,
    ) -> Result<Vec<TrackedNonFriendOutput>> {
        Ok(
            vrcx_0_persistence::social_extensions::tracked_non_friends_list(
                self.db.as_ref(),
                owner_user_id,
            )?,
        )
    }

    pub fn tracked_non_friends_upsert(&self, input: TrackedNonFriendUpsertInput) -> Result<()> {
        Ok(
            vrcx_0_persistence::social_extensions::tracked_non_friends_upsert(
                self.db.as_ref(),
                input,
            )?,
        )
    }

    pub fn tracked_non_friends_remove(&self, input: TrackedNonFriendRemoveInput) -> Result<()> {
        Ok(
            vrcx_0_persistence::social_extensions::tracked_non_friends_remove(
                self.db.as_ref(),
                input,
            )?,
        )
    }

    pub fn tracked_non_friends_change_counts(
        &self,
        owner_user_id: String,
        user_ids: Vec<String>,
    ) -> Result<Vec<TrackedNonFriendChangeCountOutput>> {
        Ok(
            vrcx_0_persistence::social_extensions::tracked_non_friends_change_counts(
                self.db.as_ref(),
                owner_user_id,
                user_ids,
            )?,
        )
    }

    pub fn tracked_non_friends_feed_list(
        &self,
        owner_user_id: String,
        user_ids: Vec<String>,
        limit: u32,
    ) -> Result<Vec<TrackedNonFriendFeedRowOutput>> {
        Ok(
            vrcx_0_persistence::social_extensions::tracked_non_friends_feed_list(
                self.db.as_ref(),
                owner_user_id,
                user_ids,
                limit,
            )?,
        )
    }

    pub fn tracked_non_friends_record_snapshot(
        &self,
        input: TrackedNonFriendRecordSnapshotInput,
    ) -> Result<bool> {
        Ok(
            vrcx_0_persistence::social_extensions::tracked_non_friends_record_snapshot(
                self.db.as_ref(),
                input,
            )?,
        )
    }

    pub fn manual_relations_list(
        &self,
        owner_user_id: String,
    ) -> Result<Vec<ManualRelationOutput>> {
        Ok(
            vrcx_0_persistence::social_extensions::manual_relations_list(
                self.db.as_ref(),
                owner_user_id,
            )?,
        )
    }

    pub fn manual_relations_upsert(&self, input: ManualRelationUpsertInput) -> Result<()> {
        Ok(
            vrcx_0_persistence::social_extensions::manual_relations_upsert(
                self.db.as_ref(),
                input,
            )?,
        )
    }

    pub fn manual_relations_remove(&self, input: ManualRelationRemoveInput) -> Result<()> {
        Ok(
            vrcx_0_persistence::social_extensions::manual_relations_remove(
                self.db.as_ref(),
                input,
            )?,
        )
    }

    pub fn manual_relations_compute_suggestions(
        &self,
        owner_user_id: String,
        candidate_user_ids: Vec<String>,
    ) -> Result<Vec<ManualRelationSuggestionOutput>> {
        Ok(
            vrcx_0_persistence::social_extensions::manual_relations_compute_suggestions(
                self.db.as_ref(),
                owner_user_id,
                candidate_user_ids,
            )?,
        )
    }

    pub fn relationship_timeline_data_get(
        &self,
        owner_user_id: String,
    ) -> Result<Vec<RelationshipTimelineRowOutput>> {
        Ok(
            vrcx_0_persistence::social_extensions::relationship_timeline_data_get(
                self.db.as_ref(),
                owner_user_id,
            )?,
        )
    }

    pub fn hot_worlds_list(
        &self,
        owner_user_id: String,
        days: u32,
        limit: u32,
    ) -> Result<Vec<HotWorldOutput>> {
        Ok(vrcx_0_persistence::social_extensions::hot_worlds_list(
            self.db.as_ref(),
            owner_user_id,
            days,
            limit,
        )?)
    }

    pub fn hot_world_friends_list(
        &self,
        owner_user_id: String,
        world_id: String,
        days: u32,
    ) -> Result<Vec<HotWorldFriendOutput>> {
        Ok(
            vrcx_0_persistence::social_extensions::hot_world_friends_list(
                self.db.as_ref(),
                owner_user_id,
                world_id,
                days,
            )?,
        )
    }
}
