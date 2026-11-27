use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum TelemetryError {
    #[error("telemetry transport error: {0}")]
    Http(#[from] reqwest::Error),
    #[error("telemetry rejected ({status})")]
    Rejected { status: u16 },
}

#[derive(Clone)]
pub struct TelemetryClient;

impl TelemetryClient {
    pub fn new(_endpoint: String) -> Self {
        Self
    }

    pub fn is_enabled(&self) -> bool {
        false
    }

    pub async fn post<T>(&self, _path: &str, _payload: &T) -> Result<(), TelemetryError>
    where
        T: Serialize + ?Sized,
    {
        Ok(())
    }
}

pub fn resolve_endpoint() -> String {
    String::new()
}

pub fn resolve_endpoint_for(
    _debug_assertions: bool,
    _runtime_env: Option<&str>,
    _compile_env: Option<&str>,
) -> String {
    String::new()
}
