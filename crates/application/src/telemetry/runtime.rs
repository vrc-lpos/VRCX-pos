use futures_util::future::BoxFuture;
use std::sync::Arc;
use vrcx_0_application_core::{ConfigStore, HostSessionRuntime, RuntimeAuthScope, TaskSupervisor};

use super::event::TelemetryClientEvent;
use super::scale::TelemetryDatabaseScale;

#[derive(Debug, Clone, Copy, thiserror::Error)]
pub enum FeedbackSubmitError {
    #[error("feedback content is empty")]
    EmptyContent,
    #[error("feedback content is too long")]
    ContentTooLong,
    #[error("telemetry is disabled")]
    Disabled,
    #[error("feedback request failed")]
    RequestFailed,
}

pub type TelemetryPostFuture<'a> = BoxFuture<'a, std::result::Result<(), String>>;

pub trait TelemetryTransport: Send + Sync {
    fn is_enabled(&self) -> bool;
    fn post<'a>(&'a self, path: &'a str, payload: serde_json::Value) -> TelemetryPostFuture<'a>;
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TelemetryClientErrorInput {
    pub ts_iso: String,
    pub app_version: Option<String>,
    pub source: String,
    pub fingerprint_message: String,
    pub telemetry_message: String,
}

pub trait TelemetryEnvironment: Send + Sync {
    fn drain_client_errors(
        &self,
        since: Option<&str>,
        limit: usize,
    ) -> Vec<TelemetryClientErrorInput>;
    fn platform(&self) -> String;
    fn arch(&self) -> String;
    fn system_locale(&self) -> Option<String>;
    fn system_theme_category(&self) -> String;
    fn database_scale(&self) -> TelemetryDatabaseScale;
    fn legacy_vrcx_detected(&self) -> bool;
}

pub struct TelemetryRuntimeDeps {
    pub config: Arc<dyn ConfigStore>,
    pub environment: Arc<dyn TelemetryEnvironment>,
    pub transport: Arc<dyn TelemetryTransport>,
    pub tasks: TaskSupervisor,
    pub auth_scope: RuntimeAuthScope,
    pub session: HostSessionRuntime,
    pub app_version: String,
}

#[derive(Clone)]
pub struct TelemetryRuntime;

impl TelemetryRuntime {
    pub fn new(_deps: TelemetryRuntimeDeps) -> Self {
        Self
    }

    pub fn start(&self) {}

    pub fn record_event(&self, _event: TelemetryClientEvent) {}

    pub fn record_events(&self, _events: Vec<TelemetryClientEvent>) {}

    pub fn current_page(&self) -> Option<String> {
        None
    }

    pub fn record_avatar_search_failure(&self, _provider_url: &str, _status: i32) {}

    pub async fn shutdown_flush(&self) {}

    pub async fn flush_pending_rust_errors(&self) {}

    pub async fn submit_feedback(&self, _content: &str) -> Result<(), FeedbackSubmitError> {
        Err(FeedbackSubmitError::Disabled)
    }
}
