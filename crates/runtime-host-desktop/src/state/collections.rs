use vrcx_0_application::collections::{
    ShareCollectionCreateInput, ShareCollectionCreateResult, SharedCollectionImportStartInput,
    SharedCollectionImportStatus,
};
use vrcx_0_composition::Result;

use super::DesktopRuntimeHostState;

impl DesktopRuntimeHostState {
    pub async fn share_collection_create(
        &self,
        _input: ShareCollectionCreateInput,
    ) -> Result<ShareCollectionCreateResult> {
        Err(vrcx_0_application_core::Error::Custom(
            "Public world collection sharing is disabled in this local build.".into(),
        )
        .into())
    }

    pub async fn open_shared_collection_manager(&self) -> Result<()> {
        Err(vrcx_0_application_core::Error::Custom(
            "Public world collection sharing is disabled in this local build.".into(),
        )
        .into())
    }

    pub async fn register_world_open_share(&self, _world_id: String) {
        // Remote world open registration / upload is disabled in this local build.
    }

    pub async fn preview_shared_collection(
        &self,
        _id: &str,
    ) -> Result<vrcx_0_application::collections::ImportPreview> {
        Err(vrcx_0_application_core::Error::Custom(
            "Public world collection sharing is disabled in this local build.".into(),
        )
        .into())
    }

    pub fn start_shared_collection_import(
        &self,
        input: SharedCollectionImportStartInput,
    ) -> Result<SharedCollectionImportStatus> {
        Ok(self.runtime.shared_collection_import().start(input)?)
    }

    pub fn shared_collection_import_status(&self) -> SharedCollectionImportStatus {
        self.runtime.shared_collection_import().status()
    }

    pub fn start_note_export(
        &self,
        input: vrcx_0_application::social::NoteExportStartInput,
    ) -> Result<vrcx_0_application::social::NoteExportStatus> {
        Ok(self.runtime.note_export().start(input)?)
    }

    pub fn note_export_status(&self) -> vrcx_0_application::social::NoteExportStatus {
        self.runtime.note_export().status()
    }

    pub fn cancel_note_export(&self) -> vrcx_0_application::social::NoteExportStatus {
        self.runtime.note_export().cancel()
    }
}
