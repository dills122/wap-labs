use lowband_transport_rust::{
    fetch_deck_in_process_with_profile, FetchDeckRequest, FetchDestinationPolicy,
    FetchRequestMethod, FetchRequestPolicy, FetchTransportProfile,
};
use wavenav_engine::{DrawCmd, WmlEngine};

fn request(url: &str) -> FetchDeckRequest {
    FetchDeckRequest {
        url: url.to_string(),
        method: Some("GET".to_string()),
        headers: None,
        timeout_ms: Some(15000),
        retries: Some(1),
        request_id: None,
        request_policy: Some(FetchRequestPolicy {
            destination_policy: Some(FetchDestinationPolicy::AllowPrivate),
            cache_control: None,
            referer_url: None,
            post_context: None,
            request_intent: None,
            ua_capability_profile: None,
        }),
    }
}

fn post_request(engine: &WmlEngine) -> FetchDeckRequest {
    let target = engine.external_navigation_intent().expect("POST target");
    // Cross the same JSON contract as the host. Splitting the encoded payload
    // into fields here would double-encode '+' and '&' on the wire.
    let mut policy: FetchRequestPolicy = serde_json::from_value(
        serde_json::to_value(engine.external_navigation_request_policy()).unwrap(),
    )
    .expect("engine policy must decode as a transport policy");
    let intent = policy.request_intent.as_mut().expect("form request intent");
    assert_eq!(intent.method, FetchRequestMethod::Post);
    assert!(!intent.same_deck);
    intent.source_content_type = Some(engine.content_type());
    policy.destination_policy = Some(FetchDestinationPolicy::AllowPrivate);
    FetchDeckRequest {
        method: Some("POST".into()),
        request_policy: Some(policy),
        ..request(&target)
    }
}

fn fetch_kannel_smoke_target() -> lowband_transport_rust::FetchDeckResponse {
    let target = std::env::var("WAP_SMOKE_URL").unwrap_or_else(|_| "wap://localhost/".to_string());
    let transport =
        fetch_deck_in_process_with_profile(request(&target), FetchTransportProfile::WapNetCore);
    assert!(
        transport.ok,
        "expected transport smoke fetch to succeed: {:?}",
        transport.error
    );
    transport
}

fn load_transport_response_into_engine(
    engine: &mut WmlEngine,
    transport: lowband_transport_rust::FetchDeckResponse,
) {
    let deck = transport
        .engine_deck_input
        .expect("engineDeckInput should be present");
    engine
        .load_deck_context(
            &deck.wml_xml,
            &deck.base_url,
            &deck.content_type,
            deck.raw_bytes_base64,
        )
        .expect("transport response should load into engine");
}

fn render_contains(engine: &WmlEngine, expected_text: &str) -> bool {
    let render = engine.render().expect("render should succeed");
    render.draw.iter().any(|cmd| match cmd {
        DrawCmd::Text { text, .. } => text.contains(expected_text),
        DrawCmd::Link { text, .. } => text.contains(expected_text),
    })
}

fn unique_smoke_username(prefix: &str) -> String {
    // A timestamp can contain the test PIN and trip the whole-screen masking check.
    let nonce: String = uuid::Uuid::new_v4()
        .as_bytes()
        .iter()
        .take(12)
        .map(|byte| char::from(b'a' + byte % 26))
        .collect();
    format!("{prefix}{nonce}")
}

fn edit_auth_form(url: &str, username: &str, pin: &str) -> WmlEngine {
    let transport =
        fetch_deck_in_process_with_profile(request(url), FetchTransportProfile::WapNetCore);
    assert!(
        transport.ok,
        "expected public auth form fetch to succeed: {:?}",
        transport.error
    );

    let mut engine = WmlEngine::new();
    load_transport_response_into_engine(&mut engine, transport);
    assert!(engine
        .begin_focused_input_edit()
        .expect("username edit should begin"));
    assert!(engine.set_focused_input_edit_draft(username.to_string()));
    engine
        .handle_key("down".to_string())
        .expect("username should commit and focus should move to PIN");
    assert!(engine
        .begin_focused_input_edit()
        .expect("PIN edit should begin"));
    assert!(engine.set_focused_input_edit_draft(pin.to_string()));
    assert!(
        render_contains(&engine, &"*".repeat(pin.len())),
        "password render should conceal the PIN during editing"
    );
    assert!(
        !render_contains(&engine, pin),
        "password render exposed the edited PIN"
    );
    assert!(engine
        .commit_focused_input_edit()
        .expect("PIN edit should commit"));
    assert!(
        render_contains(&engine, &"*".repeat(pin.len())),
        "password render should conceal the committed PIN"
    );
    assert!(
        !render_contains(&engine, pin),
        "password render exposed the committed PIN"
    );
    if engine.get_var("pin".to_string()).as_deref() != Some(pin) {
        panic!("engine did not preserve the actual PIN variable");
    }

    engine
        .handle_key("enter".to_string())
        .expect("accept action should submit the auth form");
    engine
}

#[test]
#[ignore = "runs against external Kannel dev stack (make up)"]
fn kannel_fetch_deck_smoke_loads_into_engine() {
    let mut engine = WmlEngine::new();
    load_transport_response_into_engine(&mut engine, fetch_kannel_smoke_target());
    let active = engine.active_card_id().expect("active card should exist");
    assert!(matches!(active.as_str(), "home" | "welcome" | "login"));
    assert!(render_contains(&engine, "Open Menu"));
}

#[test]
#[ignore = "runs against external Kannel dev stack (make up)"]
fn kannel_fetch_deck_smoke_navigates_into_menu_card() {
    let mut engine = WmlEngine::new();
    load_transport_response_into_engine(&mut engine, fetch_kannel_smoke_target());
    assert_eq!(engine.active_card_id().as_deref(), Ok("home"));
    engine
        .handle_key("enter".to_string())
        .expect("enter should navigate into menu card");
    assert_eq!(engine.active_card_id().as_deref(), Ok("menu"));
    assert!(render_contains(&engine, "1. Login"));
    assert!(render_contains(&engine, "2. Register"));
    assert!(render_contains(&engine, "3. About Stack"));
}

#[test]
#[ignore = "runs against external Kannel dev stack (make up)"]
fn kannel_fetch_deck_smoke_renders_public_examples() {
    let cases = [
        (
            "WAP_SMOKE_EXAMPLE_URL",
            "wap://localhost/examples/index.wml",
            "welcome",
            "This is a static WML",
        ),
        (
            "WAP_SMOKE_PORTAL_EXAMPLE_URL",
            "wap://localhost/examples/pocket-portal.wml",
            "portal",
            "first-party",
        ),
        (
            "WAP_SMOKE_PREFERENCES_EXAMPLE_URL",
            "wap://localhost/examples/preferences.wml",
            "preferences",
            "made-up",
        ),
        (
            "WAP_SMOKE_INTEROP_EXAMPLE_URL",
            "wap://localhost/examples/interop-check.wml",
            "wire-check",
            "W13-A",
        ),
    ];

    for (environment, default_url, active_card, marker) in cases {
        let target = std::env::var(environment).unwrap_or_else(|_| default_url.to_string());
        let transport =
            fetch_deck_in_process_with_profile(request(&target), FetchTransportProfile::WapNetCore);
        assert!(
            transport.ok,
            "expected example fetch to succeed for {target}: {:?}",
            transport.error
        );
        assert_eq!(transport.content_type, "application/vnd.wap.wmlc");

        let mut engine = WmlEngine::new();
        load_transport_response_into_engine(&mut engine, transport);
        assert_eq!(engine.active_card_id().as_deref(), Ok(active_card));
        assert!(
            render_contains(&engine, marker),
            "rendered example {target} omitted {marker:?}"
        );
    }

    let preferences_url = std::env::var("WAP_SMOKE_PREFERENCES_EXAMPLE_URL")
        .unwrap_or_else(|_| "wap://localhost/examples/preferences.wml".to_string());
    let preferences = fetch_deck_in_process_with_profile(
        request(&preferences_url),
        FetchTransportProfile::WapNetCore,
    );
    let mut engine = WmlEngine::new();
    load_transport_response_into_engine(&mut engine, preferences);
    assert_eq!(
        engine.get_var("alias".to_string()).as_deref(),
        Some("GUEST")
    );
    assert_eq!(
        engine.get_var("layout".to_string()).as_deref(),
        Some("compact")
    );
    assert!(engine
        .begin_focused_input_edit()
        .expect("alias edit should begin"));
    assert!(engine.set_focused_input_edit_draft("SCOUT".to_string()));
    assert!(engine
        .commit_focused_input_edit()
        .expect("alias edit should commit"));
    engine
        .handle_key("down".to_string())
        .expect("focus should move from alias to layout");
    assert!(engine
        .begin_focused_select_edit()
        .expect("layout edit should begin"));
    assert!(engine.move_focused_select_edit(1));
    assert!(engine
        .commit_focused_select_edit()
        .expect("layout edit should commit"));
    engine
        .handle_key("down".to_string())
        .expect("focus should move from layout to review link");
    engine
        .handle_key("enter".to_string())
        .expect("review link should open the local saved card");
    assert_eq!(engine.active_card_id().as_deref(), Ok("saved"));
    assert!(render_contains(&engine, "SCOUT"));
    assert!(render_contains(&engine, "roomy"));
}

#[test]
#[ignore = "runs against external Kannel dev stack (make up)"]
fn kannel_public_auth_forms_conceal_pin_and_submit_actual_value() {
    let register_url = std::env::var("WAP_SMOKE_REGISTER_URL")
        .unwrap_or_else(|_| "wap://localhost/register".to_string());
    let login_url = std::env::var("WAP_SMOKE_LOGIN_URL")
        .unwrap_or_else(|_| "wap://localhost/login".to_string());
    let username = unique_smoke_username("enginesmoke");
    let pin = "1274";

    let submit = |url: &str| {
        let engine = edit_auth_form(url, &username, pin);
        let request = post_request(&engine);
        let payload = request
            .request_policy
            .as_ref()
            .and_then(|policy| policy.post_context.as_ref())
            .and_then(|context| context.payload.as_deref());
        if payload != Some(&format!("username={username}&pin={pin}")) {
            panic!("form POST did not retain the actual PIN");
        }
        fetch_deck_in_process_with_profile(request, FetchTransportProfile::WapNetCore)
    };
    let register = submit(&register_url);
    assert!(
        register.ok,
        "registration request failed: {:?}",
        register.error
    );
    let login = submit(&login_url);
    assert!(
        login.ok,
        "expected native login POST to succeed: {:?}",
        login.error
    );

    let mut engine = WmlEngine::new();
    let login_deck = login
        .engine_deck_input
        .as_ref()
        .expect("login engineDeckInput should be present");
    assert!(login_deck
        .wml_xml
        .contains(&format!("Authenticated as {username}.")));
    load_transport_response_into_engine(&mut engine, login);
    assert_eq!(engine.active_card_id().as_deref(), Ok("login-ok"));
    assert!(render_contains(&engine, "Portal"));
}

#[test]
#[ignore = "runs against external Kannel dev stack (make up)"]
fn kannel_public_auth_forms_retry_keeps_username_and_changes_post_target() {
    let url = std::env::var("WAP_SMOKE_REGISTER_URL")
        .unwrap_or_else(|_| "wap://localhost/register".to_string());
    let username = unique_smoke_username("A+B&C=");
    let mut engine = edit_auth_form(&url, &username, "781");
    let first = post_request(&engine);
    let original_target = first.url.clone();
    let rejected = fetch_deck_in_process_with_profile(first, FetchTransportProfile::WapNetCore);
    assert!(rejected.ok, "validation must return a readable form");
    load_transport_response_into_engine(&mut engine, rejected);
    assert_eq!(engine.active_card_id().as_deref(), Ok("register"));
    assert!(render_contains(&engine, "Registration error"));
    assert_eq!(
        engine.get_var("username".into()).as_deref(),
        Some(username.as_str())
    );
    assert!(engine.get_var("pin".into()).unwrap_or_default().is_empty());

    // Keep the prefilled username. Only correct the PIN and submit directly
    // from the active draft, including the action URL supplied by the retry deck.
    engine.handle_key("down".into()).unwrap();
    assert!(engine.begin_focused_input_edit().unwrap());
    assert!(engine.set_focused_input_edit_draft("4739".into()));
    engine.handle_key("enter".into()).unwrap();
    let second = post_request(&engine);
    assert_ne!(second.url, original_target);
    let accepted = fetch_deck_in_process_with_profile(second, FetchTransportProfile::WapNetCore);
    assert!(accepted.ok, "corrected registration failed");
    load_transport_response_into_engine(&mut engine, accepted);
    assert_eq!(engine.active_card_id().as_deref(), Ok("register-ok"));
    engine.set_viewport_cols(40).unwrap();
    assert!(render_contains(&engine, &username));
}
