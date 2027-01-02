use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WindowEvent,
};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_notification::NotificationExt;
use url::Url;

const QUICK_SAVE_EVENT: &str = "cuedeck://quick-save";
const NAVIGATE_EVENT: &str = "cuedeck://navigate";
const DEFAULT_API_BASE_URL: &str = "http://localhost:4000/api/v1";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiConfig {
    pub api_base_url: String,
    pub auth_token: Option<String>,
}

impl Default for ApiConfig {
    fn default() -> Self {
        Self {
            api_base_url: std::env::var("CUEDECK_API_URL")
                .unwrap_or_else(|_| DEFAULT_API_BASE_URL.to_string()),
            auth_token: std::env::var("CUEDECK_DEVICE_TOKEN").ok(),
        }
    }
}

pub struct DesktopState {
    pub api_config: Mutex<ApiConfig>,
    pub last_saved_url: Mutex<Option<String>>,
    pub http_client: reqwest::Client,
}

impl Default for DesktopState {
    fn default() -> Self {
        Self {
            api_config: Mutex::new(ApiConfig::default()),
            last_saved_url: Mutex::new(None),
            http_client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(10))
                .build()
                .unwrap_or_default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopStatus {
    pub platform: String,
    pub version: String,
    pub shortcut: String,
    pub api_base_url: String,
    pub has_auth_token: bool,
    pub last_saved_url: Option<String>,
    pub window_visible: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickSaveResult {
    pub ok: bool,
    pub url: String,
    pub source_type: String,
    pub is_idea: bool,
    pub dispatched_to_webview: bool,
    pub saved_via_api: bool,
    pub item_id: Option<String>,
    pub message: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CreateItemRequest<'a> {
    url: &'a str,
    source_type: &'a str,
    is_idea: bool,
}

#[derive(Debug, Deserialize)]
struct CreateItemResponse {
    id: Option<String>,
}

/// Validates and normalizes an http/https URL from clipboard text.
fn extract_valid_url(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(parsed) = Url::parse(trimmed) {
        if parsed.scheme() == "http" || parsed.scheme() == "https" {
            return Some(parsed.to_string());
        }
    }
    for token in trimmed.split_whitespace() {
        let candidate =
            token.trim_matches(|c: char| matches!(c, '<' | '>' | '(' | ')' | '"' | '\''));
        if let Ok(parsed) = Url::parse(candidate) {
            if parsed.scheme() == "http" || parsed.scheme() == "https" {
                return Some(parsed.to_string());
            }
        }
    }
    None
}

/// Detects canonical CueDeck v2 SourceType matching @cuedeck/types:
/// 'youtube' | 'youtube_short' | 'blog' | 'linkedin' | 'x' | 'other'.
fn detect_source_type(raw_url: &str) -> &'static str {
    const KNOWN_BLOG_HOSTS: &[&str] = &[
        "medium.com",
        "dev.to",
        "substack.com",
        "hashnode.dev",
        "martinfowler.com",
        "overreacted.io",
        "jvns.ca",
        "kentcdodds.com",
        "joshwcomeau.com",
        "paulgraham.com",
        "netflixtechblog.com",
        "engineering.fb.com",
        "stripe.com",
        "blog.cloudflare.com",
        "vercel.com",
        "emilkowal.ski",
    ];
    const KNOWN_OTHER_HOSTS: &[&str] = &[
        "github.com",
        "gitlab.com",
        "npmjs.com",
        "crates.io",
        "figma.com",
        "linear.app",
        "notion.so",
        "producthunt.com",
        "news.ycombinator.com",
        "reddit.com",
        "arxiv.org",
    ];

    let Ok(parsed) = Url::parse(raw_url) else {
        return "other";
    };
    let host = parsed.host_str().unwrap_or_default().to_ascii_lowercase();
    let host = host.strip_prefix("www.").unwrap_or(&host);
    let path = parsed.path().to_ascii_lowercase();

    if host == "youtube.com" || host == "m.youtube.com" || host == "youtu.be" {
        if path.starts_with("/shorts/") {
            return "youtube_short";
        }
        return "youtube";
    }
    if host == "linkedin.com" || host.ends_with(".linkedin.com") {
        return "linkedin";
    }
    if host == "x.com" || host == "twitter.com" || host == "mobile.twitter.com" {
        return "x";
    }
    if KNOWN_OTHER_HOSTS.contains(&host) {
        return "other";
    }
    if KNOWN_BLOG_HOSTS.contains(&host)
        || host.starts_with("blog.")
        || host.ends_with(".substack.com")
        || host.ends_with(".medium.com")
        || host.ends_with(".hashnode.dev")
        || host.ends_with(".github.io")
        || path.contains("/blog")
        || path.contains("/post")
        || path.contains("/article")
        || path.contains("/engineering")
        || path.contains("/essay")
        || path.contains("/writing")
        || path.contains("/notes")
    {
        return "blog";
    }
    "other"
}

fn send_native_notification(app: &AppHandle, title: &str, body: &str) {
    let _ = app.notification().builder().title(title).body(body).show();
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn toggle_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let visible = window.is_visible().unwrap_or(false);
        if visible {
            let _ = window.hide();
        } else {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

fn navigate_webview(app: &AppHandle, route: &str) {
    show_main_window(app);
    let _ = app.emit(NAVIGATE_EVENT, serde_json::json!({ "route": route }));
}

async fn perform_quick_save(
    app: &AppHandle,
    state: &DesktopState,
    url: String,
    is_idea: bool,
) -> QuickSaveResult {
    let source_type = detect_source_type(&url).to_string();

    let dispatched = app
        .emit(
            QUICK_SAVE_EVENT,
            serde_json::json!({
                "url": url,
                "sourceType": source_type,
                "isIdea": is_idea,
                "origin": "desktop"
            }),
        )
        .is_ok();

    let (api_base_url, auth_token) = {
        let cfg = state.api_config.lock().expect("api_config mutex poisoned");
        (
            cfg.api_base_url.trim_end_matches('/').to_string(),
            cfg.auth_token.clone(),
        )
    };

    let mut saved_via_api = false;
    let mut item_id: Option<String> = None;
    let mut message = if is_idea {
        format!("Sent {source_type} Idea to CueDeck")
    } else {
        format!("Sent {source_type} link to CueDeck")
    };

    if let Some(token) = auth_token.filter(|t| !t.trim().is_empty()) {
        let endpoint = format!("{api_base_url}/items");
        let payload = CreateItemRequest {
            url: &url,
            source_type: &source_type,
            is_idea,
        };
        match state
            .http_client
            .post(&endpoint)
            .bearer_auth(token)
            .json(&payload)
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => {
                saved_via_api = true;
                if let Ok(body) = resp.json::<CreateItemResponse>().await {
                    item_id = body.id;
                }
                message = if is_idea {
                    format!("Saved {source_type} Idea to CueDeck")
                } else {
                    format!("Saved {source_type} link to CueDeck")
                };
                send_native_notification(
                    app,
                    if is_idea { "Saved Idea to CueDeck" } else { "Saved to CueDeck" },
                    &url,
                );
            }
            Ok(resp) => {
                message = format!("API returned {} — forwarded to CueDeck window", resp.status());
                send_native_notification(app, "CueDeck Quick Save", &message);
            }
            Err(_) => {
                message = "API offline — forwarded URL to CueDeck window".to_string();
                send_native_notification(app, "CueDeck Quick Save", &message);
            }
        }
    } else {
        send_native_notification(
            app,
            if is_idea { "CueDeck Idea Capture" } else { "CueDeck Quick Save" },
            &url,
        );
    }

    if let Ok(mut last) = state.last_saved_url.lock() {
        *last = Some(url.clone());
    }

    QuickSaveResult {
        ok: true,
        url,
        source_type,
        is_idea,
        dispatched_to_webview: dispatched,
        saved_via_api,
        item_id,
        message,
    }
}

fn trigger_clipboard_quick_save(app: &AppHandle, is_idea: bool) {
    let clipboard_text = app.clipboard().read_text().unwrap_or_default();
    let Some(url) = extract_valid_url(&clipboard_text) else {
        send_native_notification(
            app,
            "CueDeck Quick Save",
            "No valid http/https URL found on your clipboard.",
        );
        return;
    };

    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let state = handle.state::<DesktopState>();
        let _ = perform_quick_save(&handle, &state, url, is_idea).await;
    });
}

// -------------------------------------------------------------------------- //
// Tauri IPC Commands (exposed to apps/web via invoke())                      //
// -------------------------------------------------------------------------- //

#[tauri::command]
fn get_clipboard_url(app: AppHandle) -> Result<Option<String>, String> {
    let text = app
        .clipboard()
        .read_text()
        .map_err(|e| format!("Failed to read clipboard: {e}"))?;
    Ok(extract_valid_url(&text))
}

#[tauri::command]
async fn quick_save_url(
    app: AppHandle,
    state: State<'_, DesktopState>,
    url: String,
    is_idea: Option<bool>,
) -> Result<QuickSaveResult, String> {
    let normalized = extract_valid_url(&url)
        .ok_or_else(|| "URL must be a valid http or https address.".to_string())?;
    Ok(perform_quick_save(&app, &state, normalized, is_idea.unwrap_or(false)).await)
}

#[tauri::command]
fn notify_user(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(&title)
        .body(&body)
        .show()
        .map_err(|e| format!("Notification failed: {e}"))
}

#[tauri::command]
fn set_api_config(
    state: State<'_, DesktopState>,
    api_base_url: String,
    auth_token: Option<String>,
) -> Result<(), String> {
    let mut cfg = state
        .api_config
        .lock()
        .map_err(|_| "Failed to lock API config".to_string())?;
    cfg.api_base_url = api_base_url.trim_end_matches('/').to_string();
    cfg.auth_token = auth_token.filter(|t| !t.trim().is_empty());
    Ok(())
}

#[tauri::command]
fn get_desktop_status(
    app: AppHandle,
    state: State<'_, DesktopState>,
) -> Result<DesktopStatus, String> {
    let cfg = state
        .api_config
        .lock()
        .map_err(|_| "Failed to lock API config".to_string())?;
    let last_saved_url = state
        .last_saved_url
        .lock()
        .map_err(|_| "Failed to lock state".to_string())?
        .clone();
    let window_visible = app
        .get_webview_window("main")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);

    #[cfg(target_os = "macos")]
    let shortcut_label = "Cmd+Shift+S";
    #[cfg(not(target_os = "macos"))]
    let shortcut_label = "Ctrl+Shift+S";

    Ok(DesktopStatus {
        platform: std::env::consts::OS.to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        shortcut: shortcut_label.to_string(),
        api_base_url: cfg.api_base_url.clone(),
        has_auth_token: cfg.auth_token.is_some(),
        last_saved_url,
        window_visible,
    })
}

fn setup_tray_icon(app: &AppHandle) -> tauri::Result<()> {
    let quick_save = MenuItem::with_id(
        app,
        "quick_save",
        "Quick Save Clipboard URL",
        true,
        Some("CmdOrCtrl+Shift+S"),
    )?;
    let save_as_idea = MenuItem::with_id(
        app,
        "save_as_idea",
        "Quick Save as Idea to Build",
        true,
        None::<&str>,
    )?;
    let open_app = MenuItem::with_id(app, "open_app", "Open CueDeck", true, None::<&str>)?;
    let ideas_view =
        MenuItem::with_id(app, "ideas", "Ideas to Build", true, None::<&str>)?;
    let toggle_window =
        MenuItem::with_id(app, "toggle_window", "Show / Hide Window", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit CueDeck", true, Some("CmdOrCtrl+Q"))?;

    let menu = Menu::with_items(
        app,
        &[
            &quick_save,
            &save_as_idea,
            &sep,
            &open_app,
            &ideas_view,
            &toggle_window,
            &sep,
            &quit,
        ],
    )?;

    let icon = Image::from_bytes(include_bytes!("../icons/32x32.png"))?;

    TrayIconBuilder::with_id("cuedeck-tray")
        .icon(icon)
        .menu(&menu)
        .tooltip("CueDeck — Quick Save (CmdOrCtrl+Shift+S)")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "quick_save" => trigger_clipboard_quick_save(app, false),
            "save_as_idea" => trigger_clipboard_quick_save(app, true),
            "open_app" => navigate_webview(app, "/"),
            "ideas" => navigate_webview(app, "/?section=ideas"),
            "toggle_window" => toggle_main_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "macos")]
    let quick_save_shortcut = Shortcut::new(Some(Modifiers::SUPER | Modifiers::SHIFT), Code::KeyS);
    #[cfg(not(target_os = "macos"))]
    let quick_save_shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyS);

    tauri::Builder::default()
        .manage(DesktopState::default())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &quick_save_shortcut && event.state() == ShortcutState::Pressed {
                        trigger_clipboard_quick_save(app, false);
                    }
                })
                .build(),
        )
        .setup(move |app| {
            let _ = app.global_shortcut().register(quick_save_shortcut);
            setup_tray_icon(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_clipboard_url,
            quick_save_url,
            notify_user,
            set_api_config,
            get_desktop_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running CueDeck desktop application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_valid_urls_from_clipboard_text() {
        assert_eq!(
            extract_valid_url("  https://www.youtube.com/watch?v=abc123  "),
            Some("https://www.youtube.com/watch?v=abc123".to_string())
        );
        assert_eq!(
            extract_valid_url("Check this out: (https://x.com/user/status/1)"),
            Some("https://x.com/user/status/1".to_string())
        );
        assert_eq!(extract_valid_url("not a url at all"), None);
        assert_eq!(extract_valid_url("file:///etc/passwd"), None);
    }

    #[test]
    fn detects_all_six_cuedeck_v2_source_types() {
        assert_eq!(detect_source_type("https://www.youtube.com/watch?v=123"), "youtube");
        assert_eq!(detect_source_type("https://youtu.be/abc123"), "youtube");
        assert_eq!(detect_source_type("https://www.youtube.com/shorts/xyz"), "youtube_short");
        assert_eq!(detect_source_type("https://www.linkedin.com/posts/demo"), "linkedin");
        assert_eq!(detect_source_type("https://x.com/dev/status/99"), "x");
        assert_eq!(detect_source_type("https://twitter.com/dev/status/99"), "x");
        assert_eq!(detect_source_type("https://martinfowler.com/articles/demo.html"), "blog");
        assert_eq!(detect_source_type("https://blog.cloudflare.com/durable-objects"), "blog");
        assert_eq!(detect_source_type("https://github.com/vercel/turbo"), "other");
        assert_eq!(detect_source_type("https://linear.app/features"), "other");
    }
}
