use super::{WorldCollectionRemote, WorldCollectionStore};
use vrcx_0_application_core::Error;

pub async fn register_world_open_share(
    _store: &dyn WorldCollectionStore,
    _remote: &dyn WorldCollectionRemote,
    _current_user_id: &str,
    _world_id: &str,
) -> Result<(), Error> {
    // Remote world open registration / upload is disabled in this local build.
    Ok(())
}
