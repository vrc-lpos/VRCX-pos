pub use vrcx_0_contracts::world_collections::{
    WorldCollectionCreatePayload, WorldCollectionCreateResponse, WorldCollectionPayloadWorld,
    WorldCollectionSkippedWorld, WorldCollectionSnapshotResponse, WorldCollectionSnapshotWorld,
    WorldCollectionTokenMintRequest, WorldCollectionTokenMintResponse, WorldOpenRegisterPayload,
    WorldOpenRegisterWorld,
};

const DISABLED_MESSAGE: &str =
    "Public world collections and remote sharing are disabled in this local build.";
const COLLECTION_SHORTCODE_MIN_LEN: usize = 6;
const COLLECTION_SHORTCODE_MAX_LEN: usize = 12;

#[derive(Debug, thiserror::Error)]
pub enum WorldCollectionShareError {
    #[error("{0}")]
    Custom(String),
}

pub async fn create_world_collection(
    _token: &str,
    _payload: &WorldCollectionCreatePayload,
) -> Result<WorldCollectionCreateResponse, WorldCollectionShareError> {
    Err(WorldCollectionShareError::Custom(DISABLED_MESSAGE.into()))
}

pub async fn register_world_revision(
    _token: &str,
    _payload: &WorldOpenRegisterPayload,
) -> Result<(), WorldCollectionShareError> {
    Err(WorldCollectionShareError::Custom(DISABLED_MESSAGE.into()))
}

#[cfg(test)]
fn redact_secret(value: &str, secret: &str) -> String {
    value.replace(secret, "[redacted]")
}

pub async fn mint_world_collection_token(
    _owner_hint: &str,
) -> Result<WorldCollectionTokenMintResponse, WorldCollectionShareError> {
    Err(WorldCollectionShareError::Custom(DISABLED_MESSAGE.into()))
}

pub fn validate_collection_shortcode(id: &str) -> Result<String, WorldCollectionShareError> {
    let id = id.trim();
    let valid_len =
        (COLLECTION_SHORTCODE_MIN_LEN..=COLLECTION_SHORTCODE_MAX_LEN).contains(&id.len());
    let valid_chars = !id.is_empty() && id.chars().all(|value| value.is_ascii_alphanumeric());
    if valid_len && valid_chars {
        Ok(id.to_string())
    } else {
        Err(WorldCollectionShareError::Custom(
            "Invalid share collection id.".into(),
        ))
    }
}

pub async fn fetch_world_collection(
    _id: &str,
) -> Result<WorldCollectionSnapshotResponse, WorldCollectionShareError> {
    Err(WorldCollectionShareError::Custom(DISABLED_MESSAGE.into()))
}

#[cfg(test)]
mod tests {
    use super::{
        redact_secret, WorldCollectionCreatePayload, WorldCollectionCreateResponse,
        WorldCollectionSnapshotResponse, WorldCollectionTokenMintRequest, WorldOpenRegisterPayload,
        WorldOpenRegisterWorld,
    };
    use vrcx_0_core::ReleaseStatus;

    #[test]
    fn token_and_create_payloads_match_the_bearer_contract() {
        let owner_hint = "a".repeat(64);
        assert_eq!(
            serde_json::to_value(WorldCollectionTokenMintRequest {
                owner_hint: owner_hint.clone()
            })
            .unwrap(),
            serde_json::json!({ "owner_hint": owner_hint })
        );

        let payload = WorldCollectionCreatePayload {
            schema: 1,
            owner_hint: "b".repeat(64),
            title: "Worlds".into(),
            listed: false,
            access: "open".into(),
            author_name: "Curator".into(),
            updated_at: 0,
            worlds: Vec::new(),
        };
        let value = serde_json::to_value(payload).unwrap();
        assert_eq!(value["owner_hint"], "b".repeat(64));
    }

    #[test]
    fn open_register_payload_matches_the_worlds_station_contract() {
        let payload = WorldOpenRegisterPayload {
            schema: 1,
            owner_hint: "c".repeat(64),
            world: WorldOpenRegisterWorld {
                world_id: "wrld_1".into(),
                author_id: "usr_1".into(),
                name: "World".into(),
                author_name: "Author".into(),
                created_at: "2026-01-01T00:00:00.000Z".into(),
                image_url: "https://api.vrchat.cloud/api/1/file/file_1/1/file".into(),
                thumbnail_image_url: "https://api.vrchat.cloud/api/1/file/file_1/1/file".into(),
                description: "A world".into(),
                release_status: ReleaseStatus::Private,
                updated_at: "2026-01-01T00:00:00.000Z".into(),
                version: 1,
            },
        };
        let value = serde_json::to_value(payload).unwrap();
        assert_eq!(
            value,
            serde_json::json!({
                "schema": 1,
                "owner_hint": "c".repeat(64),
                "world": {
                    "world_id": "wrld_1",
                    "author_id": "usr_1",
                    "name": "World",
                    "author_name": "Author",
                    "created_at": "2026-01-01T00:00:00.000Z",
                    "image_url": "https://api.vrchat.cloud/api/1/file/file_1/1/file",
                    "thumbnail_image_url": "https://api.vrchat.cloud/api/1/file/file_1/1/file",
                    "description": "A world",
                    "release_status": "private",
                    "updated_at": "2026-01-01T00:00:00.000Z",
                    "version": 1
                }
            })
        );
    }

    #[test]
    fn upload_error_detail_redacts_bearer_token() {
        let token = format!("w1.{}", "A".repeat(43));

        assert_eq!(
            redact_secret(&format!("invalid token {token}"), &token),
            "invalid token [redacted]"
        );
    }

    #[test]
    fn snapshot_accepts_nullable_note_from_public_api() {
        let snapshot: WorldCollectionSnapshotResponse = serde_json::from_value(serde_json::json!({
            "id": "AbC123z",
            "title": "Worlds",
            "note": null,
            "author_name": "Curator",
            "author_profile": null,
            "category": null,
            "listed": false,
            "updated_at": 0,
            "worlds": []
        }))
        .expect("nullable note should match the public API contract");

        assert_eq!(snapshot.note, None);
    }

    #[test]
    fn create_response_accepts_skipped_world_summaries() {
        let response: WorldCollectionCreateResponse = serde_json::from_value(serde_json::json!({
            "id": "AbC123z",
            "skippedWorlds": [
                { "worldId": "legacy-world-id", "name": "Incomplete world" }
            ]
        }))
        .expect("skipped world summaries should match the create API contract");

        assert_eq!(response.id, "AbC123z");
        assert_eq!(response.skipped_worlds.len(), 1);
        assert_eq!(response.skipped_worlds[0].world_id, "legacy-world-id");

        let legacy: WorldCollectionCreateResponse =
            serde_json::from_value(serde_json::json!({ "id": "AbC123z" }))
                .expect("older create responses should remain compatible");
        assert!(legacy.skipped_worlds.is_empty());
    }
}
