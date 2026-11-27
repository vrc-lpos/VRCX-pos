use std::collections::{BTreeMap, HashMap, HashSet};

use chrono::{DateTime, Duration, SecondsFormat, Utc};
use vrcx_0_contracts::social_extensions::{
    HotWorldFriendOutput, HotWorldOutput, ManualRelationOutput, ManualRelationRemoveInput,
    ManualRelationSuggestionOutput, ManualRelationUpsertInput, RelationshipTimelineRowOutput,
    TrackedNonFriendChangeCountOutput, TrackedNonFriendFeedRowOutput, TrackedNonFriendOutput,
    TrackedNonFriendRecordSnapshotInput, TrackedNonFriendRemoveInput, TrackedNonFriendUpsertInput,
};
use vrcx_0_core::location::parse_location;
use vrcx_0_core::OwnerId;

use crate::common::{normalize_text, now_iso, row_i64, row_string, ParamsBuilder};
use crate::database::schema::ensure_user_store_tables;
use crate::database::DatabaseService;
use crate::ownership::owner_id_for_filter;
use crate::realtime::{ensure_realtime_tables, normalize_user_table_prefix};
use crate::Error;

const VALID_VRCHAT_STATUSES: &[&str] =
    &["join me", "active", "ask me", "busy", "online", "offline"];

fn canonical_pair(a: &str, b: &str) -> (String, String) {
    if a <= b {
        (a.to_string(), b.to_string())
    } else {
        (b.to_string(), a.to_string())
    }
}

fn parse_rfc3339_ms(ts: &str) -> Option<i64> {
    DateTime::parse_from_rfc3339(ts)
        .ok()
        .map(|dt| dt.timestamp_millis())
}

fn format_utc_date(ts_ms: i64) -> String {
    DateTime::<Utc>::from_timestamp_millis(ts_ms)
        .map(|dt| dt.format("%Y-%m-%d").to_string())
        .unwrap_or_default()
}

pub fn tracked_non_friends_list(
    db: &DatabaseService,
    owner_user_id: String,
) -> Result<Vec<TrackedNonFriendOutput>, Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(owner_user_id))?;
    ensure_user_store_tables(db, &user_prefix)?;
    let rows = db.execute(
        &format!(
            "SELECT user_id, display_name, added_at, location FROM {user_prefix}_tracked_nonfriends ORDER BY added_at DESC"
        ),
        &Default::default(),
    )?;
    Ok(rows
        .into_iter()
        .filter_map(|row| {
            let user_id = row_string(&row, 0);
            if user_id.is_empty() {
                return None;
            }
            let location = row_string(&row, 3);
            let location = if location == "[object Object]" {
                String::new()
            } else {
                location
            };
            Some(TrackedNonFriendOutput {
                user_id,
                display_name: row_string(&row, 1),
                added_at: row_string(&row, 2),
                location,
            })
        })
        .collect())
}

pub fn tracked_non_friends_upsert(
    db: &DatabaseService,
    input: TrackedNonFriendUpsertInput,
) -> Result<(), Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(input.owner_user_id))?;
    let user_id = normalize_text(input.user_id);
    if user_id.is_empty() {
        return Ok(());
    }
    ensure_user_store_tables(db, &user_prefix)?;
    let display_name = normalize_text(input.display_name);
    let location = normalize_text(input.location);
    let location = if location == "[object Object]" {
        String::new()
    } else {
        location
    };
    let existing = db.execute(
        &format!("SELECT 1 FROM {user_prefix}_tracked_nonfriends WHERE user_id = @user_id LIMIT 1"),
        &ParamsBuilder::new().set("user_id", user_id.clone()).build(),
    )?;
    if existing.is_empty() {
        db.execute_non_query(
            &format!(
                "INSERT INTO {user_prefix}_tracked_nonfriends (user_id, display_name, added_at, location) VALUES (@user_id, @display_name, @added_at, @location)"
            ),
            &ParamsBuilder::new()
                .set("user_id", user_id)
                .set("display_name", display_name)
                .set("added_at", now_iso())
                .set("location", location)
                .build(),
        )?;
    } else {
        db.execute_non_query(
            &format!(
                "UPDATE {user_prefix}_tracked_nonfriends SET \
                 display_name = CASE WHEN display_name = '' OR display_name IS NULL OR @display_name != '' THEN @display_name ELSE display_name END, \
                 location = CASE WHEN location = '' OR location IS NULL OR @location != '' THEN @location ELSE location END \
                 WHERE user_id = @user_id"
            ),
            &ParamsBuilder::new()
                .set("user_id", user_id)
                .set("display_name", display_name)
                .set("location", location)
                .build(),
        )?;
    }
    Ok(())
}

pub fn tracked_non_friends_remove(
    db: &DatabaseService,
    input: TrackedNonFriendRemoveInput,
) -> Result<(), Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(input.owner_user_id))?;
    let user_id = normalize_text(input.user_id);
    if user_id.is_empty() {
        return Ok(());
    }
    ensure_user_store_tables(db, &user_prefix)?;
    db.execute_non_query(
        &format!("DELETE FROM {user_prefix}_tracked_nonfriends WHERE user_id = @user_id"),
        &ParamsBuilder::new().set("user_id", user_id).build(),
    )?;
    Ok(())
}

pub fn tracked_non_friends_change_counts(
    db: &DatabaseService,
    owner_user_id: String,
    user_ids: Vec<String>,
) -> Result<Vec<TrackedNonFriendChangeCountOutput>, Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(owner_user_id))?;
    ensure_user_store_tables(db, &user_prefix)?;
    ensure_realtime_tables(db, &user_prefix)?;

    let cleaned: Vec<String> = user_ids
        .into_iter()
        .map(normalize_text)
        .filter(|id| !id.is_empty())
        .collect();
    if cleaned.is_empty() {
        return Ok(Vec::new());
    }

    let mut counts: HashMap<String, (u32, u32)> = HashMap::new();
    for chunk in cleaned.chunks(500) {
        let mut params = ParamsBuilder::new();
        let mut placeholders = Vec::with_capacity(chunk.len());
        for (idx, uid) in chunk.iter().enumerate() {
            let key = format!("uid_{idx}");
            placeholders.push(format!("@{key}"));
            params = params.set(&key, uid.clone());
        }
        let built = params.build();
        let in_clause = placeholders.join(", ");

        let name_rows = db.execute(
            &format!(
                "SELECT user_id, COUNT(*) FROM {user_prefix}_friend_log_history WHERE type = 'DisplayName' AND user_id IN ({in_clause}) GROUP BY user_id"
            ),
            &built,
        )?;
        for row in name_rows {
            let uid = row_string(&row, 0);
            let count = u32::try_from(row_i64(&row, 1).max(0)).unwrap_or(u32::MAX);
            counts.entry(uid).or_insert((0, 0)).0 = count;
        }

        let bio_rows = db.execute(
            &format!(
                "SELECT user_id, COUNT(*) FROM {user_prefix}_feed_bio WHERE user_id IN ({in_clause}) GROUP BY user_id"
            ),
            &built,
        )?;
        for row in bio_rows {
            let uid = row_string(&row, 0);
            let count = u32::try_from(row_i64(&row, 1).max(0)).unwrap_or(u32::MAX);
            counts.entry(uid).or_insert((0, 0)).1 = count;
        }
    }

    Ok(counts
        .into_iter()
        .map(
            |(user_id, (name_changes, bio_changes))| TrackedNonFriendChangeCountOutput {
                user_id,
                name_changes,
                bio_changes,
            },
        )
        .collect())
}

pub fn tracked_non_friends_feed_list(
    db: &DatabaseService,
    owner_user_id: String,
    user_ids: Vec<String>,
    limit: u32,
) -> Result<Vec<TrackedNonFriendFeedRowOutput>, Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(owner_user_id))?;
    ensure_user_store_tables(db, &user_prefix)?;
    ensure_realtime_tables(db, &user_prefix)?;

    let cleaned: Vec<String> = user_ids
        .into_iter()
        .map(normalize_text)
        .filter(|id| !id.is_empty())
        .collect();
    if cleaned.is_empty() {
        return Ok(Vec::new());
    }
    let effective_limit = i64::from(limit.clamp(1, 2000));
    let mut rows_out = Vec::new();

    for chunk in cleaned.chunks(500) {
        let mut params = ParamsBuilder::new().set("limit", effective_limit);
        let mut placeholders = Vec::with_capacity(chunk.len());
        for (idx, uid) in chunk.iter().enumerate() {
            let key = format!("uid_{idx}");
            placeholders.push(format!("@{key}"));
            params = params.set(&key, uid.clone());
        }
        let built = params.build();
        let in_clause = placeholders.join(", ");

        let status_rows = db.execute(
            &format!(
                "SELECT id, created_at, user_id, display_name, status, status_description, previous_status, previous_status_description \
                 FROM {user_prefix}_feed_status WHERE user_id IN ({in_clause}) ORDER BY created_at DESC, id DESC LIMIT @limit"
            ),
            &built,
        )?;
        for row in status_rows {
            rows_out.push(TrackedNonFriendFeedRowOutput {
                id: row_i64(&row, 0),
                created_at: row_string(&row, 1),
                kind: "Status".to_string(),
                user_id: row_string(&row, 2),
                display_name: row_string(&row, 3),
                status: row_string(&row, 4),
                status_description: row_string(&row, 5),
                previous_status: row_string(&row, 6),
                previous_status_description: row_string(&row, 7),
                bio: String::new(),
                previous_bio: String::new(),
            });
        }

        let bio_rows = db.execute(
            &format!(
                "SELECT id, created_at, user_id, display_name, bio, previous_bio \
                 FROM {user_prefix}_feed_bio WHERE user_id IN ({in_clause}) ORDER BY created_at DESC, id DESC LIMIT @limit"
            ),
            &built,
        )?;
        for row in bio_rows {
            rows_out.push(TrackedNonFriendFeedRowOutput {
                id: row_i64(&row, 0),
                created_at: row_string(&row, 1),
                kind: "Bio".to_string(),
                user_id: row_string(&row, 2),
                display_name: row_string(&row, 3),
                status: String::new(),
                status_description: String::new(),
                previous_status: String::new(),
                previous_status_description: String::new(),
                bio: row_string(&row, 4),
                previous_bio: row_string(&row, 5),
            });
        }
    }

    rows_out.sort_by(|a, b| {
        b.created_at
            .cmp(&a.created_at)
            .then_with(|| b.id.cmp(&a.id))
    });
    rows_out.truncate(effective_limit as usize);
    Ok(rows_out)
}

pub fn tracked_non_friends_record_snapshot(
    db: &DatabaseService,
    input: TrackedNonFriendRecordSnapshotInput,
) -> Result<bool, Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(input.owner_user_id))?;
    let user_id = normalize_text(input.user_id);
    if user_id.is_empty() {
        return Ok(false);
    }
    ensure_user_store_tables(db, &user_prefix)?;
    ensure_realtime_tables(db, &user_prefix)?;

    let display_name = normalize_text(input.display_name);
    let now = now_iso();
    let mut changed = false;

    if !display_name.is_empty() {
        let existing_name = db
            .execute(
                &format!(
                    "SELECT display_name FROM {user_prefix}_tracked_nonfriends WHERE user_id = @user_id LIMIT 1"
                ),
                &ParamsBuilder::new().set("user_id", user_id.clone()).build(),
            )?
            .into_iter()
            .next()
            .map(|row| row_string(&row, 0));
        if let Some(prev_name) = existing_name {
            if prev_name != display_name {
                db.execute_non_query(
                    &format!(
                        "UPDATE {user_prefix}_tracked_nonfriends SET display_name = @display_name WHERE user_id = @user_id"
                    ),
                    &ParamsBuilder::new()
                        .set("user_id", user_id.clone())
                        .set("display_name", display_name.clone())
                        .build(),
                )?;
                if !prev_name.is_empty() {
                    db.execute_non_query(
                        &format!(
                            "INSERT OR IGNORE INTO {user_prefix}_friend_log_history (created_at, type, user_id, display_name, previous_display_name) \
                             VALUES (@created_at, 'DisplayName', @user_id, @display_name, @previous_display_name)"
                        ),
                        &ParamsBuilder::new()
                            .set("created_at", now.clone())
                            .set("user_id", user_id.clone())
                            .set("display_name", display_name.clone())
                            .set("previous_display_name", prev_name)
                            .build(),
                    )?;
                }
                changed = true;
            }
        }
    }

    let current_bio = input.bio;
    let last_bio = db
        .execute(
            &format!(
                "SELECT bio FROM {user_prefix}_feed_bio WHERE user_id = @user_id ORDER BY id DESC LIMIT 1"
            ),
            &ParamsBuilder::new().set("user_id", user_id.clone()).build(),
        )?
        .into_iter()
        .next()
        .map(|row| row_string(&row, 0));
    if last_bio.as_deref() != Some(current_bio.as_str()) {
        db.execute_non_query(
            &format!(
                "INSERT OR IGNORE INTO {user_prefix}_feed_bio (created_at, user_id, display_name, bio, previous_bio) \
                 VALUES (@created_at, @user_id, @display_name, @bio, @previous_bio)"
            ),
            &ParamsBuilder::new()
                .set("created_at", now.clone())
                .set("user_id", user_id.clone())
                .set("display_name", display_name.clone())
                .set("bio", current_bio)
                .set("previous_bio", last_bio.unwrap_or_default())
                .build(),
        )?;
        changed = true;
    }

    let current_status = normalize_text(input.status);
    let current_status_desc = input.status_description;
    if VALID_VRCHAT_STATUSES.contains(&current_status.as_str()) {
        let last_status = db
            .execute(
                &format!(
                    "SELECT status, status_description FROM {user_prefix}_feed_status WHERE user_id = @user_id ORDER BY id DESC LIMIT 1"
                ),
                &ParamsBuilder::new().set("user_id", user_id.clone()).build(),
            )?
            .into_iter()
            .next()
            .map(|row| (row_string(&row, 0), row_string(&row, 1)));
        let is_same = last_status
            .as_ref()
            .is_some_and(|(s, d)| s == &current_status && d == &current_status_desc);
        if !is_same {
            let (prev_status, prev_desc) = last_status.unwrap_or_default();
            db.execute_non_query(
                &format!(
                    "INSERT OR IGNORE INTO {user_prefix}_feed_status (created_at, user_id, display_name, status, status_description, previous_status, previous_status_description) \
                     VALUES (@created_at, @user_id, @display_name, @status, @status_description, @previous_status, @previous_status_description)"
                ),
                &ParamsBuilder::new()
                    .set("created_at", now)
                    .set("user_id", user_id)
                    .set("display_name", display_name)
                    .set("status", current_status)
                    .set("status_description", current_status_desc)
                    .set("previous_status", prev_status)
                    .set("previous_status_description", prev_desc)
                    .build(),
            )?;
            changed = true;
        }
    }

    Ok(changed)
}

pub fn manual_relations_list(
    db: &DatabaseService,
    owner_user_id: String,
) -> Result<Vec<ManualRelationOutput>, Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(owner_user_id))?;
    ensure_user_store_tables(db, &user_prefix)?;
    let rows = db.execute(
        &format!(
            "SELECT user_id_a, user_id_b, relation_type, added_at FROM {user_prefix}_manual_relations ORDER BY added_at DESC"
        ),
        &Default::default(),
    )?;
    Ok(rows
        .into_iter()
        .filter_map(|row| {
            let user_id_a = row_string(&row, 0);
            let user_id_b = row_string(&row, 1);
            if user_id_a.is_empty() || user_id_b.is_empty() {
                return None;
            }
            Some(ManualRelationOutput {
                user_id_a,
                user_id_b,
                relation_type: row_string(&row, 2),
                added_at: row_string(&row, 3),
            })
        })
        .collect())
}

pub fn manual_relations_upsert(
    db: &DatabaseService,
    input: ManualRelationUpsertInput,
) -> Result<(), Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(input.owner_user_id))?;
    let a = normalize_text(input.user_id_a);
    let b = normalize_text(input.user_id_b);
    if a.is_empty() || b.is_empty() || a == b {
        return Ok(());
    }
    ensure_user_store_tables(db, &user_prefix)?;
    let (id1, id2) = canonical_pair(&a, &b);
    let relation_type = {
        let t = normalize_text(input.relation_type);
        if t.is_empty() {
            "friend".to_string()
        } else {
            t
        }
    };
    db.execute_non_query(
        &format!(
            "INSERT OR IGNORE INTO {user_prefix}_manual_relations (user_id_a, user_id_b, relation_type, added_at) VALUES (@id_a, @id_b, @relation_type, @added_at)"
        ),
        &ParamsBuilder::new()
            .set("id_a", id1)
            .set("id_b", id2)
            .set("relation_type", relation_type)
            .set("added_at", now_iso())
            .build(),
    )?;
    Ok(())
}

pub fn manual_relations_remove(
    db: &DatabaseService,
    input: ManualRelationRemoveInput,
) -> Result<(), Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(input.owner_user_id))?;
    let a = normalize_text(input.user_id_a);
    let b = normalize_text(input.user_id_b);
    if a.is_empty() || b.is_empty() {
        return Ok(());
    }
    ensure_user_store_tables(db, &user_prefix)?;
    let (id1, id2) = canonical_pair(&a, &b);
    db.execute_non_query(
        &format!(
            "DELETE FROM {user_prefix}_manual_relations WHERE user_id_a = @id_a AND user_id_b = @id_b"
        ),
        &ParamsBuilder::new()
            .set("id_a", id1)
            .set("id_b", id2)
            .build(),
    )?;
    Ok(())
}

struct PlayerSession {
    user_id: String,
    start: i64,
    end: i64,
    me_present: bool,
}

struct LocPairState {
    hard_match: bool,
    me_present: bool,
    access_type: String,
    creator_id: String,
    overlap_start: i64,
    overlap_end: i64,
    a_join: i64,
    b_join: i64,
}

struct PairStats {
    count: u32,
    weighted_count: f64,
    count_me_absent: u32,
    count_unknown: u32,
    hard_match: bool,
    hosted_by_a: bool,
    hosted_by_b: bool,
    first_meeting: i64,
    last_meeting: i64,
}

fn instance_weight(access_type: &str) -> f64 {
    match access_type {
        "invite" | "invite+" | "private" | "group" | "groupPublic" | "groupPlus" => 1.0,
        "friends" => 1.8,
        "friends+" | "hidden" => 1.2,
        "public" => 0.5,
        _ => 0.5,
    }
}

pub fn manual_relations_compute_suggestions(
    db: &DatabaseService,
    owner_user_id: String,
    candidate_user_ids: Vec<String>,
) -> Result<Vec<ManualRelationSuggestionOutput>, Error> {
    let owner_id_str = normalize_text(owner_user_id);
    let user_prefix = normalize_user_table_prefix(&owner_id_str)?;
    ensure_user_store_tables(db, &user_prefix)?;

    let candidates: HashSet<String> = candidate_user_ids
        .into_iter()
        .map(normalize_text)
        .filter(|id| !id.is_empty() && id != &owner_id_str)
        .collect();
    if candidates.len() < 2 {
        return Ok(Vec::new());
    }

    let owner = OwnerId::new(owner_id_str.clone());
    let owner_db_id = owner_id_for_filter(db, &owner)?.value();
    if owner_db_id == 0 {
        return Ok(Vec::new());
    }

    let mut my_sessions: HashMap<String, Vec<(i64, i64)>> = HashMap::new();
    let loc_rows = db.execute(
        "SELECT location, created_at, time FROM gamelog_location WHERE owner_id = @owner_id AND location != '' AND time > 0",
        &ParamsBuilder::new().set("owner_id", owner_db_id).build(),
    )?;
    for row in loc_rows {
        let location = row_string(&row, 0);
        let Some(start) = parse_rfc3339_ms(&row_string(&row, 1)) else {
            continue;
        };
        let duration = row_i64(&row, 2).max(0);
        my_sessions
            .entry(location)
            .or_default()
            .push((start, start + duration));
    }

    let mut events_by_location: HashMap<String, Vec<(String, i64, i64)>> = HashMap::new();
    let join_rows = db.execute(
        "SELECT location, user_id, created_at, time FROM gamelog_join_leave WHERE owner_id = @owner_id AND type = 'OnPlayerLeft' AND location != '' AND user_id != '' AND time > 0",
        &ParamsBuilder::new().set("owner_id", owner_db_id).build(),
    )?;
    for row in join_rows {
        let user_id = row_string(&row, 1);
        if !candidates.contains(&user_id) {
            continue;
        }
        let location = row_string(&row, 0);
        let Some(leave_at) = parse_rfc3339_ms(&row_string(&row, 2)) else {
            continue;
        };
        let duration = row_i64(&row, 3).max(0);
        let start = leave_at - duration;
        events_by_location
            .entry(location)
            .or_default()
            .push((user_id, start, leave_at));
    }

    let mut mutual_map: HashMap<String, HashSet<String>> = HashMap::new();
    let mut known_friends_set: HashSet<String> = HashSet::new();
    let link_rows = db.execute(
        &format!("SELECT friend_id, mutual_id FROM {user_prefix}_mutual_graph_links"),
        &Default::default(),
    )?;
    for row in link_rows {
        let friend_id = row_string(&row, 0);
        let mutual_id = row_string(&row, 1);
        if friend_id.is_empty() || mutual_id.is_empty() {
            continue;
        }
        mutual_map
            .entry(friend_id.clone())
            .or_default()
            .insert(mutual_id.clone());
        if candidates.contains(&friend_id) && candidates.contains(&mutual_id) {
            let (id1, id2) = canonical_pair(&friend_id, &mutual_id);
            known_friends_set.insert(format!("{id1}|{id2}"));
        }
    }

    let manual_rows = manual_relations_list(db, owner_id_str)?;
    let manual_set: HashSet<String> = manual_rows
        .into_iter()
        .map(|r| {
            let (a, b) = canonical_pair(&r.user_id_a, &r.user_id_b);
            format!("{a}|{b}")
        })
        .collect();

    let mut pair_stats: HashMap<String, PairStats> = HashMap::new();

    for (location, raw_sessions) in events_by_location {
        if raw_sessions.len() < 2 {
            continue;
        }
        let parsed = parse_location(&location);
        let creator_id = parsed.user_id.clone().unwrap_or_default();
        let access_type = if parsed.access_type.is_empty() {
            "public".to_string()
        } else {
            parsed.access_type.clone()
        };
        let my_sess = my_sessions.get(&location);

        let sessions: Vec<PlayerSession> = raw_sessions
            .into_iter()
            .map(|(user_id, start, end)| {
                let me_present = my_sess.is_some_and(|list| {
                    list.iter()
                        .any(|&(my_start, my_end)| my_end.min(end) - my_start.max(start) > 0)
                });
                PlayerSession {
                    user_id,
                    start,
                    end,
                    me_present,
                }
            })
            .collect();

        let mut loc_pairs: HashMap<String, LocPairState> = HashMap::new();
        for i in 0..sessions.len() {
            let sess_a = &sessions[i];
            for sess_b in &sessions[(i + 1)..] {
                if sess_a.user_id == sess_b.user_id {
                    continue;
                }
                let overlap_start = sess_a.start.max(sess_b.start);
                let overlap_end = sess_a.end.min(sess_b.end);
                if overlap_end - overlap_start < 60_000 {
                    continue;
                }
                let (id1, id2) = canonical_pair(&sess_a.user_id, &sess_b.user_id);
                let key = format!("{id1}|{id2}");
                let is_strict_private = (access_type == "invite" || access_type == "private")
                    && !parsed.can_request_invite;
                let hard_match = is_strict_private
                    && !creator_id.is_empty()
                    && (creator_id == id1 || creator_id == id2);
                let me_present = sess_a.me_present && sess_b.me_present;

                loc_pairs
                    .entry(key)
                    .and_modify(|state| {
                        state.hard_match = state.hard_match || hard_match;
                        state.me_present = state.me_present || me_present;
                        state.overlap_start = state.overlap_start.min(overlap_start);
                        state.overlap_end = state.overlap_end.max(overlap_end);
                    })
                    .or_insert(LocPairState {
                        hard_match,
                        me_present,
                        access_type: access_type.clone(),
                        creator_id: creator_id.clone(),
                        overlap_start,
                        overlap_end,
                        a_join: sess_a.start,
                        b_join: sess_b.start,
                    });
            }
        }

        for (key, state) in loc_pairs {
            let stats = pair_stats.entry(key.clone()).or_insert(PairStats {
                count: 0,
                weighted_count: 0.0,
                count_me_absent: 0,
                count_unknown: 0,
                hard_match: false,
                hosted_by_a: false,
                hosted_by_b: false,
                first_meeting: i64::MAX,
                last_meeting: 0,
            });
            stats.count += 1;
            stats.weighted_count += instance_weight(&state.access_type);
            if !state.me_present {
                stats.count_me_absent += 1;
            } else if (state.a_join - state.b_join).abs() <= 180_000 {
                let is_snapshot = my_sess.is_some_and(|list| {
                    list.iter().any(|&(my_start, _)| {
                        (state.a_join - my_start).abs() <= 180_000
                            && (state.b_join - my_start).abs() <= 180_000
                    })
                });
                if is_snapshot {
                    stats.count_unknown += 1;
                }
            }
            if state.hard_match {
                stats.hard_match = true;
            }
            stats.first_meeting = stats.first_meeting.min(state.overlap_start);
            stats.last_meeting = stats.last_meeting.max(state.overlap_end);

            if let Some((id_a, id_b)) = key.split_once('|') {
                let is_friend_instance = matches!(
                    state.access_type.as_str(),
                    "friends" | "friends+" | "hidden"
                );
                if is_friend_instance && state.creator_id == id_a {
                    stats.hosted_by_a = true;
                }
                if is_friend_instance && state.creator_id == id_b {
                    stats.hosted_by_b = true;
                }
            }
        }
    }

    let mut results = Vec::new();
    for (key, stats) in pair_stats {
        if known_friends_set.contains(&key) {
            continue;
        }
        let Some((id_a, id_b)) = key.split_once('|') else {
            continue;
        };
        let has_mutuals_a = mutual_map.get(id_a).is_some_and(|s| !s.is_empty());
        let has_mutuals_b = mutual_map.get(id_b).is_some_and(|s| !s.is_empty());
        if has_mutuals_a && has_mutuals_b {
            continue;
        }

        let is_added = manual_set.contains(&key);
        let cross_host_match = stats.hosted_by_a && stats.hosted_by_b;
        let span_days = if stats.last_meeting > stats.first_meeting {
            (stats.last_meeting - stats.first_meeting) as f64 / 86_400_000.0
        } else {
            0.0
        };
        let days_observed = span_days.max(14.0);
        let start_date = format_utc_date(stats.first_meeting);
        let end_date = format_utc_date(stats.last_meeting);

        let (final_score, density_bonus, multiplier_pct, independent_pct) = if stats.hard_match {
            (9999_i64, 0.0, 100_i64, 0_i64)
        } else {
            let density_bonus = (stats.weighted_count / days_observed) * 50.0;
            let base_score = stats.weighted_count + density_bonus;
            let indep_ratio = if stats.count > 0 {
                (stats.count_me_absent + stats.count_unknown) as f64 / stats.count as f64
            } else {
                0.0
            };
            let independent_pct = (indep_ratio * 100.0).round() as i64;
            let mut multiplier = if indep_ratio <= 0.08 {
                0.55 + (indep_ratio / 0.08) * (1.08 - 0.55)
            } else {
                1.0 + indep_ratio
            };
            if cross_host_match {
                multiplier *= 1.2;
            }
            let score = (base_score * multiplier).round() as i64;
            if score < 1 {
                continue;
            }
            (
                score,
                density_bonus,
                (multiplier * 100.0).round() as i64,
                independent_pct,
            )
        };

        results.push(ManualRelationSuggestionOutput {
            user_id_a: id_a.to_string(),
            user_id_b: id_b.to_string(),
            score: final_score,
            key,
            is_added,
            hard_match: stats.hard_match,
            count: stats.count,
            weighted_count: stats.weighted_count,
            density_bonus,
            multiplier_pct,
            count_me_absent: stats.count_me_absent,
            count_unknown: stats.count_unknown,
            independent_pct,
            cross_host_match,
            days_observed_span: span_days.round().max(0.0) as u32,
            start_date,
            end_date,
        });
    }

    results.sort_by(|a, b| b.score.cmp(&a.score).then_with(|| a.key.cmp(&b.key)));
    Ok(results)
}

pub fn relationship_timeline_data_get(
    db: &DatabaseService,
    owner_user_id: String,
) -> Result<Vec<RelationshipTimelineRowOutput>, Error> {
    let owner_id_str = normalize_text(owner_user_id);
    let owner = OwnerId::new(owner_id_str.clone());
    let owner_db_id = owner_id_for_filter(db, &owner)?.value();
    if owner_db_id == 0 {
        return Ok(Vec::new());
    }
    let rows = db.execute(
        "SELECT user_id, MAX(display_name) AS display_name, substr(created_at, 1, 10) AS day, \
         SUM(time) AS total_time, COUNT(*) AS join_count \
         FROM gamelog_join_leave \
         WHERE owner_id = @owner_id AND type = 'OnPlayerLeft' AND user_id != '' AND user_id != @self_id AND time > 0 \
         GROUP BY user_id, substr(created_at, 1, 10) \
         ORDER BY day ASC",
        &ParamsBuilder::new()
            .set("owner_id", owner_db_id)
            .set("self_id", owner_id_str)
            .build(),
    )?;
    Ok(rows
        .into_iter()
        .filter_map(|row| {
            let user_id = row_string(&row, 0);
            let day = row_string(&row, 2);
            if user_id.is_empty() || day.len() < 10 {
                return None;
            }
            Some(RelationshipTimelineRowOutput {
                user_id,
                display_name: row_string(&row, 1),
                day,
                total_time: row_i64(&row, 3).max(0),
                join_count: u32::try_from(row_i64(&row, 4).max(0)).unwrap_or(u32::MAX),
            })
        })
        .collect())
}

pub fn hot_worlds_list(
    db: &DatabaseService,
    owner_user_id: String,
    days: u32,
    limit: u32,
) -> Result<Vec<HotWorldOutput>, Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(owner_user_id))?;
    ensure_realtime_tables(db, &user_prefix)?;

    let days = i64::from(days.clamp(1, 365));
    let limit = limit.clamp(1, 100) as usize;
    let now = Utc::now();
    let current_since = (now - Duration::days(days)).to_rfc3339_opts(SecondsFormat::Millis, true);
    let prev_since = (now - Duration::days(days * 2)).to_rfc3339_opts(SecondsFormat::Millis, true);

    let rows = db.execute(
        &format!(
            "SELECT created_at, user_id, location, world_name FROM {user_prefix}_feed_gps \
             WHERE created_at >= @prev_since AND location LIKE 'wrld_%'"
        ),
        &ParamsBuilder::new().set("prev_since", prev_since).build(),
    )?;

    struct WorldAgg {
        world_name: String,
        current_friends: HashSet<String>,
        current_visits: u32,
        prev_friends: HashSet<String>,
    }

    let mut map: BTreeMap<String, WorldAgg> = BTreeMap::new();
    for row in rows {
        let created_at = row_string(&row, 0);
        let user_id = row_string(&row, 1);
        let location = row_string(&row, 2);
        let world_name = row_string(&row, 3);
        let world_id = location.split(':').next().unwrap_or("").to_string();
        if world_id.is_empty() || user_id.is_empty() {
            continue;
        }
        let agg = map.entry(world_id).or_insert_with(|| WorldAgg {
            world_name: String::new(),
            current_friends: HashSet::new(),
            current_visits: 0,
            prev_friends: HashSet::new(),
        });
        if !world_name.is_empty() {
            agg.world_name = world_name;
        }
        if created_at >= current_since {
            agg.current_friends.insert(user_id);
            agg.current_visits += 1;
        } else {
            agg.prev_friends.insert(user_id);
        }
    }

    let mut out: Vec<HotWorldOutput> = map
        .into_iter()
        .filter(|(_, agg)| agg.current_visits > 0)
        .map(|(world_id, agg)| {
            let unique_friends = agg.current_friends.len() as u32;
            let prev_unique_friends = agg.prev_friends.len() as u32;
            let trend = if unique_friends >= prev_unique_friends.saturating_add(2)
                && (unique_friends as f64) > (prev_unique_friends as f64) * 1.2
            {
                "rising"
            } else if prev_unique_friends >= unique_friends.saturating_add(2)
                && (unique_friends as f64) < (prev_unique_friends as f64) * 0.8
            {
                "cooling"
            } else {
                "stable"
            };
            let world_name = if agg.world_name.is_empty() {
                world_id.clone()
            } else {
                agg.world_name
            };
            HotWorldOutput {
                world_id,
                world_name,
                unique_friends,
                visit_count: agg.current_visits,
                prev_unique_friends,
                trend: trend.to_string(),
            }
        })
        .collect();

    out.sort_by(|a, b| {
        b.unique_friends
            .cmp(&a.unique_friends)
            .then_with(|| b.visit_count.cmp(&a.visit_count))
            .then_with(|| a.world_id.cmp(&b.world_id))
    });
    out.truncate(limit);
    Ok(out)
}

pub fn hot_world_friends_list(
    db: &DatabaseService,
    owner_user_id: String,
    world_id: String,
    days: u32,
) -> Result<Vec<HotWorldFriendOutput>, Error> {
    let user_prefix = normalize_user_table_prefix(&normalize_text(owner_user_id))?;
    ensure_realtime_tables(db, &user_prefix)?;
    let world_id = normalize_text(world_id);
    if world_id.is_empty() {
        return Ok(Vec::new());
    }
    let days = i64::from(days.clamp(1, 365));
    let since = (Utc::now() - Duration::days(days)).to_rfc3339_opts(SecondsFormat::Millis, true);
    let prefix_pattern = format!("{world_id}:%");

    let rows = db.execute(
        &format!(
            "SELECT user_id, MAX(display_name) AS display_name, COUNT(*) AS visit_count \
             FROM {user_prefix}_feed_gps \
             WHERE created_at >= @since AND (location LIKE @prefix OR location = @world_id) AND user_id != '' \
             GROUP BY user_id \
             ORDER BY visit_count DESC, display_name ASC"
        ),
        &ParamsBuilder::new()
            .set("since", since)
            .set("prefix", prefix_pattern)
            .set("world_id", world_id)
            .build(),
    )?;

    Ok(rows
        .into_iter()
        .map(|row| {
            let user_id = row_string(&row, 0);
            let display_name = row_string(&row, 1);
            HotWorldFriendOutput {
                display_name: if display_name.is_empty() {
                    user_id.clone()
                } else {
                    display_name
                },
                user_id,
                visit_count: u32::try_from(row_i64(&row, 2).max(0)).unwrap_or(u32::MAX),
            }
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_db() -> DatabaseService {
        let unique = format!(
            "vrcx0-social-ext-test-{}-{}.sqlite3",
            std::process::id(),
            Utc::now().timestamp_nanos_opt().unwrap_or(0)
        );
        let path = std::env::temp_dir().join(unique);
        DatabaseService::new(&path).expect("temp test db")
    }

    #[test]
    fn tracked_non_friends_crud_and_snapshot_recording() {
        let db = test_db();
        let owner = "usr_self".to_string();

        tracked_non_friends_upsert(
            &db,
            TrackedNonFriendUpsertInput {
                owner_user_id: owner.clone(),
                user_id: "usr_target".into(),
                display_name: "OldName".into(),
                location: "".into(),
            },
        )
        .unwrap();

        let list = tracked_non_friends_list(&db, owner.clone()).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].display_name, "OldName");

        let changed = tracked_non_friends_record_snapshot(
            &db,
            TrackedNonFriendRecordSnapshotInput {
                owner_user_id: owner.clone(),
                user_id: "usr_target".into(),
                display_name: "NewName".into(),
                status: "active".into(),
                status_description: "Playing".into(),
                bio: "Hello bio".into(),
            },
        )
        .unwrap();
        assert!(changed);

        let counts =
            tracked_non_friends_change_counts(&db, owner.clone(), vec!["usr_target".into()])
                .unwrap();
        assert_eq!(counts.len(), 1);
        assert_eq!(counts[0].name_changes, 1);
        assert_eq!(counts[0].bio_changes, 1);

        let feed = tracked_non_friends_feed_list(&db, owner.clone(), vec!["usr_target".into()], 50)
            .unwrap();
        assert_eq!(feed.len(), 2);

        tracked_non_friends_remove(
            &db,
            TrackedNonFriendRemoveInput {
                owner_user_id: owner.clone(),
                user_id: "usr_target".into(),
            },
        )
        .unwrap();
        assert!(tracked_non_friends_list(&db, owner).unwrap().is_empty());
    }

    #[test]
    fn manual_relations_normalizes_pair_order() {
        let db = test_db();
        let owner = "usr_self".to_string();

        manual_relations_upsert(
            &db,
            ManualRelationUpsertInput {
                owner_user_id: owner.clone(),
                user_id_a: "usr_b".into(),
                user_id_b: "usr_a".into(),
                relation_type: "friend".into(),
            },
        )
        .unwrap();

        let list = manual_relations_list(&db, owner.clone()).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].user_id_a, "usr_a");
        assert_eq!(list[0].user_id_b, "usr_b");

        manual_relations_remove(
            &db,
            ManualRelationRemoveInput {
                owner_user_id: owner.clone(),
                user_id_a: "usr_b".into(),
                user_id_b: "usr_a".into(),
            },
        )
        .unwrap();
        assert!(manual_relations_list(&db, owner).unwrap().is_empty());
    }
}
