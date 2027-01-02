use std::collections::HashSet;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use serde::{Deserialize, Serialize};
use ts_rs::TS;
use url::Url;

pub const APPLICATION_STATE_SCHEMA_VERSION: u32 = 1;
pub const APPLICATION_STATE_FILE_NAME: &str = "application-state-v1.json";
pub const MAX_APPLICATION_STATE_BYTES: u64 = 1_048_576;
pub const MAX_SAFE_SESSION_URL_BYTES: usize = 4 * 1024;
pub const MAX_SAFE_SESSION_EXAMPLE_ID_BYTES: usize = 256;
pub const MAX_SAFE_SESSION_FRAGMENT_BYTES: usize = 256;
pub const APPLICATION_STATE_ALLOWED_NETWORK_SCHEMES: &[&str] = &["http", "https", "wap", "waps"];
pub const APPLICATION_STATE_SENSITIVE_QUERY_KEYS: &[&str] = &[
    "access_token",
    "apikey",
    "api_key",
    "auth",
    "key",
    "password",
    "passwd",
    "pin",
    "secret",
    "session",
    "sessionid",
    "token",
];

pub const APPLICATION_STATE_SAFE_KEYS: &[&str] = &[
    "schemaVersion",
    "settings",
    "onboarding",
    "favorites",
    "windowState",
    "safeSession",
    "diagnosticPreferences",
    "displayScalePercent",
    "theme",
    "highContrast",
    "reducedMotion",
    "defaultRunMode",
    "startBehavior",
    "developerMode",
    "timelineRetention",
    "safeSessionRestore",
    "showWelcomeOnLaunch",
    "completedFirstDeckTour",
    "entries",
    "id",
    "title",
    "target",
    "createdAt",
    "updatedAt",
    "profileId",
    "kind",
    "url",
    "canonicalUrl",
    "exampleId",
    "fragment",
    "bounds",
    "maximized",
    "monitorId",
    "x",
    "y",
    "width",
    "height",
    "timeoutMs",
    "retryLimit",
    "maxResponseBytes",
    "constrainedNetwork",
    "routeOverride",
    "recoveryPending",
    "session",
];

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum HostThemePreference {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum DefaultRunModePreference {
    #[default]
    Local,
    Network,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum StartBehaviorPreference {
    #[default]
    Home,
    SafeSession,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplicationSettingsV1 {
    pub display_scale_percent: u16,
    pub theme: HostThemePreference,
    pub high_contrast: bool,
    pub reduced_motion: bool,
    pub default_run_mode: DefaultRunModePreference,
    pub start_behavior: StartBehaviorPreference,
    pub developer_mode: bool,
    pub timeline_retention: u32,
    pub safe_session_restore: bool,
}

impl Default for ApplicationSettingsV1 {
    fn default() -> Self {
        Self {
            display_scale_percent: 100,
            theme: HostThemePreference::System,
            high_contrast: false,
            reduced_motion: false,
            default_run_mode: DefaultRunModePreference::Local,
            start_behavior: StartBehaviorPreference::Home,
            developer_mode: false,
            timeline_retention: 200,
            safe_session_restore: false,
        }
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct OnboardingStateV1 {
    pub show_welcome_on_launch: bool,
    pub completed_first_deck_tour: bool,
}

impl Default for OnboardingStateV1 {
    fn default() -> Self {
        Self {
            show_welcome_on_launch: true,
            completed_first_deck_tour: false,
        }
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum PersistedFavoriteTargetV1 {
    Network {
        url: String,
        #[serde(rename = "canonicalUrl")]
        canonical_url: String,
    },
    LocalExample {
        #[serde(rename = "exampleId")]
        example_id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        fragment: Option<String>,
    },
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PersistedFavoriteV1 {
    pub id: String,
    pub title: String,
    pub target: PersistedFavoriteTargetV1,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub profile_id: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FavoritesStateV1 {
    pub entries: Vec<PersistedFavoriteV1>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WindowBoundsV1 {
    pub monitor_id: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WindowStateV1 {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub bounds: Option<WindowBoundsV1>,
    pub maximized: bool,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum SafeSessionV1 {
    LocalExample {
        #[serde(rename = "exampleId")]
        example_id: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        fragment: Option<String>,
    },
    NetworkGet {
        url: String,
    },
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SafeSessionStateV1 {
    pub recovery_pending: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub session: Option<SafeSessionV1>,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum DiagnosticRouteOverrideV1 {
    Direct,
    Gateway,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DiagnosticPreferencesV1 {
    pub timeout_ms: u32,
    pub retry_limit: u8,
    pub max_response_bytes: u32,
    pub constrained_network: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub route_override: Option<DiagnosticRouteOverrideV1>,
}

impl Default for DiagnosticPreferencesV1 {
    fn default() -> Self {
        Self {
            timeout_ms: 10_000,
            retry_limit: 1,
            max_response_bytes: 1_048_576,
            constrained_network: false,
            route_override: None,
        }
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplicationStateV1 {
    pub schema_version: u32,
    pub settings: ApplicationSettingsV1,
    pub onboarding: OnboardingStateV1,
    pub favorites: FavoritesStateV1,
    pub window_state: WindowStateV1,
    pub safe_session: SafeSessionStateV1,
    pub diagnostic_preferences: DiagnosticPreferencesV1,
}

impl Default for ApplicationStateV1 {
    fn default() -> Self {
        Self {
            schema_version: APPLICATION_STATE_SCHEMA_VERSION,
            settings: ApplicationSettingsV1::default(),
            onboarding: OnboardingStateV1::default(),
            favorites: FavoritesStateV1::default(),
            window_state: WindowStateV1::default(),
            safe_session: SafeSessionStateV1::default(),
            diagnostic_preferences: DiagnosticPreferencesV1::default(),
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum ApplicationStateLoadStatus {
    Loaded,
    DefaultedAbsent,
    DefaultedCorrupt,
    DefaultedFutureVersion,
    DefaultedReadFailed,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApplicationStateLoadResult {
    pub state: ApplicationStateV1,
    pub status: ApplicationStateLoadStatus,
    pub write_allowed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub future_schema_version: Option<u32>,
    pub removed_monitor_window_state: bool,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveApplicationStateRequest {
    pub state: ApplicationStateV1,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum ApplicationStateComponent {
    Settings,
    Onboarding,
    Favorites,
    WindowState,
    SafeSession,
    DiagnosticPreferences,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClearApplicationStateComponentRequest {
    pub component: ApplicationStateComponent,
}

enum ReadState {
    Absent,
    Loaded(ApplicationStateV1),
    Corrupt,
    Future(u32),
}

#[derive(Clone, Debug)]
pub struct AtomicApplicationStateBackend {
    path: PathBuf,
}

impl AtomicApplicationStateBackend {
    pub fn new(app_data_dir: impl AsRef<Path>) -> Self {
        Self {
            path: app_data_dir.as_ref().join(APPLICATION_STATE_FILE_NAME),
        }
    }

    #[cfg(test)]
    fn path(&self) -> &Path {
        &self.path
    }

    pub fn load(&self, available_monitor_ids: &[String]) -> ApplicationStateLoadResult {
        match self.read_state() {
            Ok(ReadState::Loaded(mut state)) => {
                let removed_monitor_window_state =
                    normalize_state(&mut state, available_monitor_ids);
                ApplicationStateLoadResult {
                    state,
                    status: ApplicationStateLoadStatus::Loaded,
                    write_allowed: true,
                    future_schema_version: None,
                    removed_monitor_window_state,
                }
            }
            Ok(ReadState::Absent) => {
                default_load_result(ApplicationStateLoadStatus::DefaultedAbsent, true)
            }
            Ok(ReadState::Corrupt) => {
                default_load_result(ApplicationStateLoadStatus::DefaultedCorrupt, false)
            }
            Ok(ReadState::Future(version)) => ApplicationStateLoadResult {
                state: ApplicationStateV1::default(),
                status: ApplicationStateLoadStatus::DefaultedFutureVersion,
                write_allowed: false,
                future_schema_version: Some(version),
                removed_monitor_window_state: false,
            },
            Err(_) => default_load_result(ApplicationStateLoadStatus::DefaultedReadFailed, false),
        }
    }

    pub fn save(
        &self,
        mut state: ApplicationStateV1,
        available_monitor_ids: &[String],
    ) -> Result<ApplicationStateV1, String> {
        if state.schema_version != APPLICATION_STATE_SCHEMA_VERSION {
            return Err("application-state-schema-version-mismatch".to_string());
        }
        match self.read_state() {
            Ok(ReadState::Absent | ReadState::Loaded(_)) => {}
            Ok(ReadState::Corrupt) => {
                return Err("application-state-corrupt-write-blocked".to_string())
            }
            Ok(ReadState::Future(_)) => {
                return Err("application-state-future-version-write-blocked".to_string())
            }
            Err(error) => {
                return Err(format!(
                    "application-state-read-before-write-failed: {}",
                    error.kind()
                ))
            }
        }
        normalize_state(&mut state, available_monitor_ids);
        self.atomic_write(&state)
            .map_err(|error| format!("application-state-write-failed: {}", error.kind()))?;
        Ok(state)
    }

    pub fn reset(&self) -> Result<ApplicationStateV1, String> {
        let state = ApplicationStateV1::default();
        self.atomic_write(&state)
            .map_err(|error| format!("application-state-reset-failed: {}", error.kind()))?;
        Ok(state)
    }

    pub fn clear_component(
        &self,
        component: ApplicationStateComponent,
        available_monitor_ids: &[String],
    ) -> Result<ApplicationStateV1, String> {
        let mut state = match self.read_state() {
            Ok(ReadState::Absent | ReadState::Corrupt) => ApplicationStateV1::default(),
            Ok(ReadState::Loaded(state)) => state,
            Ok(ReadState::Future(_)) => {
                return Err("application-state-future-version-write-blocked".to_string())
            }
            Err(error) => {
                return Err(format!(
                    "application-state-read-before-clear-failed: {}",
                    error.kind()
                ))
            }
        };

        match component {
            ApplicationStateComponent::Settings => {
                state.settings = ApplicationSettingsV1::default()
            }
            ApplicationStateComponent::Onboarding => {
                state.onboarding = OnboardingStateV1::default()
            }
            ApplicationStateComponent::Favorites => state.favorites = FavoritesStateV1::default(),
            ApplicationStateComponent::WindowState => state.window_state = WindowStateV1::default(),
            ApplicationStateComponent::SafeSession => {
                state.safe_session = SafeSessionStateV1::default()
            }
            ApplicationStateComponent::DiagnosticPreferences => {
                state.diagnostic_preferences = DiagnosticPreferencesV1::default()
            }
        }

        normalize_state(&mut state, available_monitor_ids);
        self.atomic_write(&state)
            .map_err(|error| format!("application-state-clear-failed: {}", error.kind()))?;
        Ok(state)
    }

    /// Marks an ordinary host shutdown without replacing unreadable, corrupt, or future state.
    /// A process crash cannot reach this boundary, leaving `recovery_pending` set for next launch.
    pub fn mark_clean_exit(&self) -> Result<(), String> {
        let mut state = match self.read_state() {
            Ok(ReadState::Loaded(state)) => state,
            Ok(ReadState::Absent | ReadState::Corrupt | ReadState::Future(_)) => return Ok(()),
            Err(error) => {
                return Err(format!(
                    "application-state-read-before-clean-exit-failed: {}",
                    error.kind()
                ))
            }
        };
        if !state.safe_session.recovery_pending {
            return Ok(());
        }
        state.safe_session.recovery_pending = false;
        self.atomic_write(&state)
            .map_err(|error| format!("application-state-clean-exit-failed: {}", error.kind()))
    }

    fn read_state(&self) -> io::Result<ReadState> {
        let metadata = match fs::metadata(&self.path) {
            Ok(metadata) => metadata,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(ReadState::Absent),
            Err(error) => return Err(error),
        };
        if metadata.len() > MAX_APPLICATION_STATE_BYTES {
            return Ok(ReadState::Corrupt);
        }

        let bytes = fs::read(&self.path)?;
        let value: serde_json::Value = match serde_json::from_slice(&bytes) {
            Ok(value) => value,
            Err(_) => return Ok(ReadState::Corrupt),
        };
        let Some(version) = value
            .get("schemaVersion")
            .and_then(serde_json::Value::as_u64)
        else {
            return Ok(ReadState::Corrupt);
        };
        let Ok(version) = u32::try_from(version) else {
            return Ok(ReadState::Corrupt);
        };
        if version > APPLICATION_STATE_SCHEMA_VERSION {
            return Ok(ReadState::Future(version));
        }
        if version != APPLICATION_STATE_SCHEMA_VERSION {
            return Ok(ReadState::Corrupt);
        }

        match serde_json::from_value(value) {
            Ok(state) => Ok(ReadState::Loaded(state)),
            Err(_) => Ok(ReadState::Corrupt),
        }
    }

    fn atomic_write(&self, state: &ApplicationStateV1) -> io::Result<()> {
        self.atomic_write_before_replace(state, || Ok(()))
    }

    fn atomic_write_before_replace(
        &self,
        state: &ApplicationStateV1,
        before_replace: impl FnOnce() -> io::Result<()>,
    ) -> io::Result<()> {
        let bytes = serde_json::to_vec_pretty(state).map_err(io::Error::other)?;
        // Clearing recoveryPending changes "true" to "false". Reserve that
        // extra byte so a successful save can also be closed cleanly.
        let json_len = bytes.len() as u64;
        if json_len + u64::from(state.safe_session.recovery_pending) > MAX_APPLICATION_STATE_BYTES {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "application state exceeds the bounded file size",
            ));
        }

        let parent = self.path.parent().ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidInput,
                "application state path has no parent",
            )
        })?;
        fs::create_dir_all(parent)?;
        let temporary_path = temporary_path_for(&self.path);
        let write_result = (|| {
            let mut temporary = OpenOptions::new()
                .create_new(true)
                .write(true)
                .open(&temporary_path)?;
            temporary.write_all(&bytes)?;
            if json_len < MAX_APPLICATION_STATE_BYTES {
                temporary.write_all(b"\n")?;
            }
            temporary.sync_all()?;
            drop(temporary);
            before_replace()?;
            fs::rename(&temporary_path, &self.path)?;
            sync_directory(parent)
        })();

        if write_result.is_err() {
            let _ = fs::remove_file(&temporary_path);
        }
        write_result
    }
}

fn default_load_result(
    status: ApplicationStateLoadStatus,
    write_allowed: bool,
) -> ApplicationStateLoadResult {
    ApplicationStateLoadResult {
        state: ApplicationStateV1::default(),
        status,
        write_allowed,
        future_schema_version: None,
        removed_monitor_window_state: false,
    }
}

fn normalize_state(state: &mut ApplicationStateV1, available_monitor_ids: &[String]) -> bool {
    state.schema_version = APPLICATION_STATE_SCHEMA_VERSION;
    state.settings.display_scale_percent = state.settings.display_scale_percent.clamp(50, 200);
    state.settings.timeline_retention = state.settings.timeline_retention.min(1_000);
    state.diagnostic_preferences.timeout_ms = state
        .diagnostic_preferences
        .timeout_ms
        .clamp(1_000, 120_000);
    state.diagnostic_preferences.retry_limit = state.diagnostic_preferences.retry_limit.min(5);
    state.diagnostic_preferences.max_response_bytes = state
        .diagnostic_preferences
        .max_response_bytes
        .clamp(1_024, 5_242_880);
    state.favorites.entries.truncate(1_000);
    state
        .favorites
        .entries
        .retain_mut(sanitize_persisted_favorite);

    if state
        .safe_session
        .session
        .as_ref()
        .is_some_and(|safe_session| !safe_session_is_valid(safe_session))
    {
        state.safe_session = SafeSessionStateV1::default();
    }
    if state.safe_session.session.is_none() {
        state.safe_session.recovery_pending = false;
    }

    let available: HashSet<&str> = available_monitor_ids.iter().map(String::as_str).collect();
    let removed_monitor = state
        .window_state
        .bounds
        .as_ref()
        .is_some_and(|bounds| !available.contains(bounds.monitor_id.as_str()));
    if removed_monitor {
        state.window_state = WindowStateV1::default();
    }
    removed_monitor
}

fn safe_session_is_valid(session: &SafeSessionV1) -> bool {
    match session {
        SafeSessionV1::LocalExample {
            example_id,
            fragment,
        } => {
            let example_valid = !example_id.is_empty()
                && example_id.len() <= MAX_SAFE_SESSION_EXAMPLE_ID_BYTES
                && example_id.chars().all(|character| {
                    character.is_ascii_alphanumeric() || ".-_".contains(character)
                });
            let fragment_valid = fragment.as_ref().is_none_or(|value| {
                value.len() <= MAX_SAFE_SESSION_FRAGMENT_BYTES
                    && value.starts_with('#')
                    && !value.chars().any(|character| character.is_ascii_control())
            });
            example_valid && fragment_valid
        }
        SafeSessionV1::NetworkGet { url } => safe_network_get_url(url),
    }
}

fn safe_network_get_url(value: &str) -> bool {
    if value.len() > MAX_SAFE_SESSION_URL_BYTES {
        return false;
    }
    let Ok(url) = Url::parse(value) else {
        return false;
    };
    if !APPLICATION_STATE_ALLOWED_NETWORK_SCHEMES.contains(&url.scheme())
        || !url.username().is_empty()
        || url.password().is_some()
        || url.host_str().is_none()
    {
        return false;
    }
    !url.query_pairs()
        .any(|(key, _)| is_sensitive_query_key(&key))
}

fn sanitize_persisted_favorite(favorite: &mut PersistedFavoriteV1) -> bool {
    match &mut favorite.target {
        PersistedFavoriteTargetV1::Network { url, canonical_url } => {
            let Some(sanitized) = sanitized_network_url(url) else {
                return false;
            };
            *url = sanitized.clone();
            *canonical_url = sanitized;
            true
        }
        PersistedFavoriteTargetV1::LocalExample {
            example_id,
            fragment,
        } => safe_session_is_valid(&SafeSessionV1::LocalExample {
            example_id: example_id.clone(),
            fragment: fragment.clone(),
        }),
    }
}

fn sanitized_network_url(value: &str) -> Option<String> {
    let mut url = Url::parse(value).ok()?;
    if !APPLICATION_STATE_ALLOWED_NETWORK_SCHEMES.contains(&url.scheme())
        || url.host_str().is_none()
    {
        return None;
    }
    url.set_username("").ok()?;
    url.set_password(None).ok()?;
    let retained_query: Vec<(String, String)> = url
        .query_pairs()
        .filter(|(key, _)| !is_sensitive_query_key(key))
        .map(|(key, value)| (key.into_owned(), value.into_owned()))
        .collect();
    if url.query().is_some() {
        url.set_query(None);
        if !retained_query.is_empty() {
            url.query_pairs_mut().extend_pairs(retained_query);
        }
    }
    Some(url.to_string())
}

fn is_sensitive_query_key(key: &str) -> bool {
    let key = key.to_ascii_lowercase();
    APPLICATION_STATE_SENSITIVE_QUERY_KEYS.contains(&key.as_str())
}

fn temporary_path_for(path: &Path) -> PathBuf {
    static NEXT_TEMPORARY_ID: AtomicU64 = AtomicU64::new(1);
    let id = NEXT_TEMPORARY_ID.fetch_add(1, Ordering::Relaxed);
    let file_name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or(APPLICATION_STATE_FILE_NAME);
    path.with_file_name(format!(".{file_name}.{}.{id}.tmp", std::process::id()))
}

#[cfg(unix)]
fn sync_directory(path: &Path) -> io::Result<()> {
    File::open(path)?.sync_all()
}

#[cfg(not(unix))]
fn sync_directory(_path: &Path) -> io::Result<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    struct TestDirectory(PathBuf);

    impl TestDirectory {
        fn new(name: &str) -> Self {
            let suffix = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .expect("test clock should be after the Unix epoch")
                .as_nanos();
            let path = std::env::temp_dir().join(format!(
                "waves-app-state-{name}-{}-{suffix}",
                std::process::id()
            ));
            fs::create_dir_all(&path).expect("test app-data directory should be created");
            Self(path)
        }
    }

    impl Drop for TestDirectory {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn monitors() -> Vec<String> {
        vec!["primary".to_string(), "secondary".to_string()]
    }

    fn state_with_changes() -> ApplicationStateV1 {
        let mut state = ApplicationStateV1::default();
        state.settings.display_scale_percent = 125;
        state.onboarding.show_welcome_on_launch = false;
        state.safe_session = SafeSessionStateV1 {
            recovery_pending: true,
            session: Some(SafeSessionV1::LocalExample {
                example_id: "yourFirstDeck".to_string(),
                fragment: Some("#next".to_string()),
            }),
        };
        state.window_state.bounds = Some(WindowBoundsV1 {
            monitor_id: "secondary".to_string(),
            x: 40,
            y: 60,
            width: 900,
            height: 700,
        });
        state.favorites.entries.push(PersistedFavoriteV1 {
            id: "favorite-1".to_string(),
            title: "First deck".to_string(),
            target: PersistedFavoriteTargetV1::LocalExample {
                example_id: "yourFirstDeck".to_string(),
                fragment: Some("#next".to_string()),
            },
            created_at: "2026-07-30T00:00:00Z".to_string(),
            updated_at: "2026-07-30T00:00:00Z".to_string(),
            profile_id: None,
        });
        state.diagnostic_preferences.timeout_ms = 20_000;
        state
    }

    #[test]
    fn clean_install_defaults_without_creating_a_file() {
        let directory = TestDirectory::new("clean");
        let backend = AtomicApplicationStateBackend::new(&directory.0);

        let result = backend.load(&monitors());

        assert_eq!(result.status, ApplicationStateLoadStatus::DefaultedAbsent);
        assert_eq!(result.state, ApplicationStateV1::default());
        assert!(result.write_allowed);
        assert!(!backend.path().exists());
    }

    #[test]
    fn v1_state_survives_repeated_writes_and_restarts() {
        let directory = TestDirectory::new("restart");
        let mut expected = state_with_changes();
        for scale in [125, 150, 100] {
            expected.settings.display_scale_percent = scale;
            let backend = AtomicApplicationStateBackend::new(&directory.0);
            assert_eq!(
                backend.save(expected.clone(), &monitors()).unwrap(),
                expected
            );
            let restarted = AtomicApplicationStateBackend::new(&directory.0).load(&monitors());
            assert_eq!(restarted.status, ApplicationStateLoadStatus::Loaded);
            assert_eq!(restarted.state, expected);
        }
    }

    // Size the actual encoded JSON, including UTF-8 and escaping, independent of
    // the number of fields in the state schema.
    fn state_at_size(json_bytes: usize, pending: bool) -> ApplicationStateV1 {
        let mut state = state_with_changes();
        state.safe_session.recovery_pending = pending;
        state.favorites.entries[0].title = "Café \"Waves\"".into();
        let used = serde_json::to_vec_pretty(&state).unwrap().len();
        state.favorites.entries[0]
            .title
            .push_str(&"a".repeat(json_bytes - used));
        state
    }

    #[test]
    fn full_state_stays_readable_across_crash_and_clean_restarts() {
        let limit = MAX_APPLICATION_STATE_BYTES as usize;
        for pending in [false, true] {
            let directory = TestDirectory::new("full-restart");
            let backend = AtomicApplicationStateBackend::new(&directory.0);
            let mut expected = state_at_size(limit - usize::from(pending), pending);
            backend.save(expected.clone(), &monitors()).unwrap();
            for clean_exit in [false, true, true] {
                let restarted = AtomicApplicationStateBackend::new(&directory.0);
                if clean_exit {
                    restarted.mark_clean_exit().unwrap();
                    expected.safe_session.recovery_pending = false;
                }
                let len = fs::metadata(restarted.path()).unwrap().len();
                assert!(
                    len <= MAX_APPLICATION_STATE_BYTES,
                    "pending={pending}, clean exit={clean_exit}, file bytes={len}"
                );
                let loaded = restarted.load(&monitors());
                assert_eq!(loaded.status, ApplicationStateLoadStatus::Loaded);
                assert!(loaded.write_allowed && loaded.state == expected);
            }
        }
    }

    #[test]
    fn unsavable_state_never_replaces_the_last_readable_snapshot() {
        let directory = TestDirectory::new("full-reject");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let previous = backend.save(state_with_changes(), &monitors()).unwrap();
        let bytes = fs::read(backend.path()).unwrap();
        let incompatible = ApplicationStateV1 {
            schema_version: APPLICATION_STATE_SCHEMA_VERSION + 1,
            ..Default::default()
        };
        assert_eq!(
            backend.save(incompatible, &monitors()),
            Err("application-state-schema-version-mismatch".to_string())
        );
        assert_eq!(fs::read(backend.path()).unwrap(), bytes);

        let limit = MAX_APPLICATION_STATE_BYTES as usize;
        for (size, pending) in [(limit + 1, false), (limit, true)] {
            let result = backend.save(state_at_size(size, pending), &monitors());
            assert!(
                result.is_err(),
                "unexpected save at {size} bytes, pending={pending}"
            );
            assert_eq!(fs::read(backend.path()).unwrap(), bytes);
            assert_eq!(backend.load(&monitors()).state, previous);
        }
    }

    #[test]
    fn corrupt_and_future_versions_default_safely() {
        let directory = TestDirectory::new("versions");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        fs::write(backend.path(), b"not-json").expect("corrupt fixture should write");
        let corrupt = backend.load(&monitors());
        assert_eq!(corrupt.status, ApplicationStateLoadStatus::DefaultedCorrupt);
        assert!(!corrupt.write_allowed);
        assert_eq!(
            backend.save(ApplicationStateV1::default(), &monitors()),
            Err("application-state-corrupt-write-blocked".to_string())
        );

        let future_bytes = br#"{"schemaVersion":99,"future":true}"#;
        fs::write(backend.path(), future_bytes).expect("future fixture should write");
        let future = backend.load(&monitors());
        assert_eq!(
            future.status,
            ApplicationStateLoadStatus::DefaultedFutureVersion
        );
        assert_eq!(future.future_schema_version, Some(99));
        assert!(!future.write_allowed);
        assert_eq!(
            backend.save(ApplicationStateV1::default(), &monitors()),
            Err("application-state-future-version-write-blocked".to_string())
        );
        assert_eq!(
            backend.clear_component(ApplicationStateComponent::SafeSession, &monitors()),
            Err("application-state-future-version-write-blocked".to_string())
        );
        backend.mark_clean_exit().unwrap();
        assert_eq!(fs::read(backend.path()).unwrap(), future_bytes);
        backend
            .reset()
            .expect("explicit reset should replace future state");
        assert_eq!(stored_state(&backend), ApplicationStateV1::default());
    }

    #[test]
    fn oversized_state_file_blocks_writes_even_if_the_json_is_valid() {
        let directory = TestDirectory::new("state-limits");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let mut bytes = serde_json::to_vec(&state_with_changes()).unwrap();
        bytes.resize(MAX_APPLICATION_STATE_BYTES as usize + 1, b' ');
        fs::write(backend.path(), &bytes).unwrap();
        let result = backend.load(&monitors());
        assert_eq!(result.status, ApplicationStateLoadStatus::DefaultedCorrupt);
        assert!(!result.write_allowed);
        assert!(backend
            .save(ApplicationStateV1::default(), &monitors())
            .is_err());
        assert_eq!(fs::read(backend.path()).unwrap(), bytes);
    }

    #[test]
    fn interrupted_temporary_write_never_replaces_committed_state() {
        let directory = TestDirectory::new("interrupted");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let expected = backend
            .save(state_with_changes(), &monitors())
            .expect("state should save");
        fs::write(
            directory
                .0
                .join(".application-state-v1.json.interrupted.tmp"),
            b"partial",
        )
        .expect("interrupted fixture should write");

        assert_eq!(backend.load(&monitors()).state, expected);
    }

    #[test]
    fn failed_replace_preserves_the_last_committed_state_atomically() {
        let directory = TestDirectory::new("failed-replace");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let expected = backend
            .save(state_with_changes(), &monitors())
            .expect("initial state should save");
        let mut replacement = expected.clone();
        replacement.settings.display_scale_percent = 150;

        let error = backend
            .atomic_write_before_replace(&replacement, || {
                Err(io::Error::other("injected-before-replace-failure"))
            })
            .expect_err("injected failure should abort replacement");

        assert_eq!(error.kind(), io::ErrorKind::Other);
        assert_eq!(backend.load(&monitors()).state, expected);
        assert_eq!(
            fs::read_dir(&directory.0)
                .expect("state directory should remain readable")
                .filter_map(Result::ok)
                .filter(|entry| entry.file_name().to_string_lossy().ends_with(".tmp"))
                .count(),
            0
        );
    }

    #[test]
    fn removed_monitor_clears_only_window_state() {
        let directory = TestDirectory::new("monitor");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        backend
            .save(state_with_changes(), &monitors())
            .expect("state should save");

        let primary = ["primary".to_string()];
        let result = backend.load(&primary);

        assert!(result.removed_monitor_window_state);
        let mut expected = state_with_changes();
        expected.window_state = WindowStateV1::default();
        assert_eq!(result.state, expected);

        // A later component write must not restore stale bounds when the monitor returns.
        backend
            .clear_component(ApplicationStateComponent::SafeSession, &primary)
            .unwrap();
        expected.safe_session = SafeSessionStateV1::default();
        assert_eq!(backend.load(&monitors()).state, expected);
    }

    fn stored_state(backend: &AtomicApplicationStateBackend) -> ApplicationStateV1 {
        // A normal load would normalize the values again, masking incorrect writes.
        serde_json::from_slice(&fs::read(backend.path()).unwrap()).unwrap()
    }

    #[test]
    fn preferences_are_bounded_on_load_and_on_disk_after_save() {
        let directory = TestDirectory::new("preferences");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let preferences = |scale, retention, timeout, retries, bytes| {
            let mut state = state_with_changes();
            state.settings.display_scale_percent = scale;
            state.settings.timeline_retention = retention;
            state.diagnostic_preferences.timeout_ms = timeout;
            state.diagnostic_preferences.retry_limit = retries;
            state.diagnostic_preferences.max_response_bytes = bytes;
            state
        };
        for (raw, expected) in [
            (
                preferences(49, 1_001, 999, 6, 1_023),
                preferences(50, 1_000, 1_000, 5, 1_024),
            ),
            (
                preferences(201, 10, 120_001, 0, 5_242_881),
                preferences(200, 10, 120_000, 0, 5_242_880),
            ),
        ] {
            fs::write(backend.path(), serde_json::to_vec(&raw).unwrap()).unwrap();
            assert_eq!(backend.load(&monitors()).state, expected);
            assert_eq!(backend.save(raw, &monitors()).unwrap(), expected);
            assert_eq!(stored_state(&backend), expected);
        }
    }

    #[test]
    fn recovery_accepts_targets_at_the_byte_limits() {
        let directory = TestDirectory::new("recovery-limits");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let prefix = "wap://example.test/deck.wml?card=";
        for session in [
            SafeSessionV1::NetworkGet {
                url: format!(
                    "{prefix}{}",
                    "x".repeat(MAX_SAFE_SESSION_URL_BYTES - prefix.len())
                ),
            },
            SafeSessionV1::LocalExample {
                example_id: "a".repeat(MAX_SAFE_SESSION_EXAMPLE_ID_BYTES),
                fragment: Some(format!(
                    "#{}",
                    "b".repeat(MAX_SAFE_SESSION_FRAGMENT_BYTES - 1)
                )),
            },
        ] {
            let mut state = state_with_changes();
            state.safe_session.session = Some(session);
            backend.save(state.clone(), &monitors()).unwrap();
            assert_eq!(backend.load(&monitors()).state, state);
        }
    }

    #[test]
    fn invalid_or_missing_recovery_targets_clear_the_saved_crash_marker() {
        let directory = TestDirectory::new("safe-session-bounds");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let network = |url: &str| Some(SafeSessionV1::NetworkGet { url: url.into() });
        let local = |id: &str, fragment: &str| {
            Some(SafeSessionV1::LocalExample {
                example_id: id.into(),
                fragment: Some(fragment.into()),
            })
        };
        for target in [
            None,
            network("https://user:password@example.test/deck.wml"),
            network("https://example.test/deck.wml?view=list&ToKen=secret"),
            network("file:///tmp/deck.wml"),
            network(&format!(
                "https://example.test/{}",
                "a".repeat(MAX_SAFE_SESSION_URL_BYTES)
            )),
            local("", "#next"),
            local("a/b", "#next"),
            local("basic", "next"),
            local(&"a".repeat(MAX_SAFE_SESSION_EXAMPLE_ID_BYTES + 1), "#next"),
            local(
                "basic",
                &format!("#{}", "a".repeat(MAX_SAFE_SESSION_FRAGMENT_BYTES)),
            ),
        ] {
            let mut state = state_with_changes();
            state.safe_session.session = target.clone();
            let saved = backend.save(state, &monitors()).unwrap();
            assert_eq!(
                saved.safe_session,
                SafeSessionStateV1::default(),
                "{target:?}"
            );
            assert_eq!(
                stored_state(&backend).safe_session,
                SafeSessionStateV1::default(),
                "{target:?}"
            );
        }
    }
    #[test]
    fn clean_exit_clears_only_the_crash_marker_and_survives_restart() {
        let directory = TestDirectory::new("clean-exit");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let mut expected = state_with_changes();
        backend.save(expected.clone(), &monitors()).unwrap();
        backend.mark_clean_exit().unwrap();

        expected.safe_session.recovery_pending = false;
        assert_eq!(backend.load(&monitors()).state, expected);
    }

    #[test]
    fn favorite_urls_are_sanitized_before_persistence() {
        let directory = TestDirectory::new("favorite-sanitization");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let mut state = state_with_changes();
        state.favorites.entries[0].target = PersistedFavoriteTargetV1::Network {
            url: "https://user:password@example.test/deck.wml?view=compact&ToKen=canary#card"
                .into(),
            canonical_url: "https://stale.test/other.wml".into(),
        };

        let saved = backend.save(state.clone(), &monitors()).unwrap();
        let clean = "https://example.test/deck.wml?view=compact#card";
        state.favorites.entries[0].target = PersistedFavoriteTargetV1::Network {
            url: clean.into(),
            canonical_url: clean.into(),
        };
        assert_eq!(saved, state);
        assert_eq!(stored_state(&backend), state);
    }

    #[test]
    fn unknown_live_session_fields_make_a_state_file_corrupt() {
        let directory = TestDirectory::new("allowlist");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        let mut value = serde_json::to_value(ApplicationStateV1::default())
            .expect("default state should serialize");
        value
            .as_object_mut()
            .expect("state should be an object")
            .insert(
                "history".to_string(),
                serde_json::json!({"headers": {"Authorization": "canary"}}),
            );
        fs::write(
            backend.path(),
            serde_json::to_vec(&value).expect("fixture should serialize"),
        )
        .expect("fixture should write");

        assert_eq!(
            backend.load(&monitors()).status,
            ApplicationStateLoadStatus::DefaultedCorrupt
        );
    }

    #[test]
    fn reset_replaces_every_component_on_disk() {
        let directory = TestDirectory::new("reset");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        backend.save(state_with_changes(), &monitors()).unwrap();
        assert_eq!(backend.reset().unwrap(), ApplicationStateV1::default());
        assert_eq!(stored_state(&backend), ApplicationStateV1::default());
    }

    #[test]
    fn every_component_has_an_independent_clear_operation() {
        use ApplicationStateComponent::*;

        let directory = TestDirectory::new("component-clear-matrix");
        let backend = AtomicApplicationStateBackend::new(&directory.0);
        for component in [
            Settings,
            Onboarding,
            Favorites,
            WindowState,
            SafeSession,
            DiagnosticPreferences,
        ] {
            let mut expected = state_with_changes();
            backend.save(expected.clone(), &monitors()).unwrap();
            match component {
                Settings => expected.settings = Default::default(),
                Onboarding => expected.onboarding = Default::default(),
                Favorites => expected.favorites = Default::default(),
                WindowState => expected.window_state = Default::default(),
                SafeSession => expected.safe_session = Default::default(),
                DiagnosticPreferences => expected.diagnostic_preferences = Default::default(),
            }

            let cleared = backend.clear_component(component, &monitors()).unwrap();
            assert_eq!(cleared, expected, "{component:?}");
            assert_eq!(stored_state(&backend), expected, "{component:?}");
        }
    }
}
