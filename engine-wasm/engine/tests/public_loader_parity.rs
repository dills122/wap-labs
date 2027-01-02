//! Integration tests link the engine without its unit-test fixture rewrite.
#![cfg(any(not(target_arch = "wasm32"), feature = "wasm-bindings"))]

use serde_json::{json, Value};
use wavenav_engine::{EngineInputEvent, WmlEngine};

const URL: &str = "https://example.test/deck.wml";
const MEDIA: &str = "text/vnd.wap.wml";
const PROLOGUE: &str = concat!(
    "<?xml version=\"1.0\"?>\n",
    r#"<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">"#,
    "\n",
);
const POST: &str = include_str!("fixtures/public_loader/post.wml");
const PIN: &str = include_str!("fixtures/public_loader/pin.wml");
const PASSWORD: &str = include_str!("fixtures/public_loader/password.wml");
const SELECT: &str = include_str!("fixtures/public_loader/select.wml");
const UNSELECTED: &str = include_str!("fixtures/public_loader/unselected.wml");

#[cfg(not(target_arch = "wasm32"))]
fn load(engine: &mut WmlEngine, xml: &str) -> Result<(), String> {
    engine.load_deck_context(xml, URL, MEDIA, None)
}

#[cfg(target_arch = "wasm32")]
fn load(engine: &mut WmlEngine, xml: &str) -> Result<(), String> {
    engine
        .load_deck_context_wasm(xml, URL, MEDIA, None, None)
        .map_err(|error| error.as_string().expect("JS diagnostic"))
}

#[cfg(not(target_arch = "wasm32"))]
fn observe(engine: &WmlEngine) -> (Value, Value, Value) {
    (
        json!(engine.render().unwrap()),
        json!(engine.render_frame().unwrap()),
        json!(engine.external_navigation_request_policy()),
    )
}

#[cfg(target_arch = "wasm32")]
fn observe(engine: &WmlEngine) -> (Value, Value, Value) {
    (
        serde_wasm_bindgen::from_value(engine.render_wasm().unwrap()).unwrap(),
        serde_wasm_bindgen::from_value(engine.render_frame_wasm().unwrap()).unwrap(),
        serde_wasm_bindgen::from_value(engine.external_navigation_request_policy_wasm().unwrap())
            .unwrap(),
    )
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn public_loader_semantic_snapshots() {
    let cases = [
        (PIN, None, vec!["[Pin: 1234]"], json!([0, "input"])),
        (
            PASSWORD,
            Some("down"),
            vec!["[DefaultPin:", "12345-123]", "[Pin: *****-***]"],
            json!([1, "input"]),
        ),
        (
            SELECT,
            None,
            vec!["[Choices: Beta;", "Alpha]"],
            json!([0, "select"]),
        ),
        (UNSELECTED, None, vec!["[Choices: ]"], json!([0, "select"])),
        (POST, Some("enter"), vec![], json!([null, null])),
    ];
    for (xml, key, expected_text, expected_focus) in cases {
        let mut engine = WmlEngine::new();
        let body = xml
            .strip_prefix(PROLOGUE)
            .expect("canonical WML 1.3 prologue");
        let error = load(&mut engine, body).expect_err("text WML requires a prologue");
        assert!(error.contains("XML declaration"), "{error}");
        load(&mut engine, xml).expect("same deck with canonical prologue");
        if let Some(key) = key {
            #[cfg(not(target_arch = "wasm32"))]
            engine.handle_key(key.into()).unwrap();
            #[cfg(target_arch = "wasm32")]
            engine.handle_key_wasm(key.into()).unwrap();
        }
        let (render, frame, policy) = observe(&engine);
        assert_eq!(frame["deck"]["baseUrl"], URL);
        assert_eq!(frame["card"]["id"], "home");
        let focus = &frame["focus"];
        assert_eq!(json!([focus["index"], focus["targetKind"]]), expected_focus);
        let text: Vec<_> = render["draw"]
            .as_array()
            .unwrap()
            .iter()
            .map(|cmd| cmd["text"].as_str().unwrap())
            .collect();
        assert_eq!(text, expected_text);
        if xml == POST {
            assert_eq!(
                policy,
                json!({
                    "cacheControl": "no-cache",
                    "refererUrl": URL,
                    "postContext": {
                        "sameDeck": false, "contentType": "application/x-www-form-urlencoded",
                        "payload": "first=1&second=2"
                    },
                    "requestIntent": {
                        "method": "post", "enctype": "application/x-www-form-urlencoded",
                        "sendReferer": true, "acceptCharset": "utf-8", "sameDeck": false,
                        "postFields": [{"name": "first", "value": "1"}, {"name": "second", "value": "2"}]
                    }
                })
            );
        } else {
            assert_eq!(policy, Value::Null);
        }
    }
}

fn enter(engine: &mut WmlEngine) -> Result<(), String> {
    #[cfg(not(target_arch = "wasm32"))]
    return engine.handle_key("enter".into());
    #[cfg(target_arch = "wasm32")]
    return engine
        .handle_key_wasm("enter".into())
        .map_err(|error| error.as_string().unwrap());
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn focused_required_input_rejects_empty_accept_regardless_of_edit_history() {
    for (required, edited) in [(true, false), (true, true), (false, false)] {
        let mut engine = WmlEngine::new();
        let xml = format!(
            r#"{PROLOGUE}<wml><card id="register"><p><input name="username" format="*M" emptyok="{}"/></p>
            <do type="accept"><go method="post" href="/register"><postfield name="username" value="$(username)"/></go></do>
            </card></wml>"#,
            !required
        );
        load(&mut engine, &xml).unwrap();
        if edited {
            assert!(engine.begin_focused_input_edit().unwrap());
            assert!(engine.set_focused_input_edit_draft("x".into()));
            assert!(engine.set_focused_input_edit_draft(String::new()));
        }
        if required {
            assert_eq!(
                enter(&mut engine).unwrap_err(),
                "Input 'username' rejected: empty value is not allowed"
            );
            assert_eq!(engine.external_navigation_intent(), None);
            assert_eq!(observe(&engine).2, Value::Null);
            assert!(engine.set_focused_input_edit_draft("alice".into()));
        }
        enter(&mut engine).unwrap();
        assert_eq!(
            observe(&engine).2["postContext"]["payload"],
            if required {
                "username=alice"
            } else {
                "username="
            }
        );
    }
}

fn activate(engine: &mut WmlEngine, name: &str) -> Result<(), String> {
    let event = EngineInputEvent::ActivateAction {
        frame_id: engine.render_frame().unwrap().frame_id,
        action_id: format!("do:{name}"),
    };
    #[cfg(not(target_arch = "wasm32"))]
    return engine.handle_input(event);
    #[cfg(target_arch = "wasm32")]
    return engine
        .handle_input_wasm(serde_wasm_bindgen::to_value(&event).unwrap())
        .map_err(|error| error.as_string().unwrap());
}

/// Load a form with its only field focused, plus an accept and a help action.
fn focused_form(input: &str, accept_name: Option<&str>) -> WmlEngine {
    let name = accept_name.map_or(String::new(), |name| format!(r#"name="{name}""#));
    let xml = format!(
        r##"{PROLOGUE}<wml><card id="form">
      <do type="accept" {name}>
        <go method="post" href="/submit"><postfield name="field" value="$(field)"/></go>
      </do>
      <do type="help"><go href="#help"/></do>
      <p><input name="field" {input}/></p>
    </card><card id="help"><p>Help</p></card></wml>"##
    );
    let mut engine = WmlEngine::new();
    load(&mut engine, &xml).unwrap();
    engine
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn wml_303_accept_softkey_refuses_what_ok_refuses() {
    const EMPTY: &str = "Input 'field' rejected: empty value is not allowed";
    const FORMAT: &str = "Input 'field' rejected: value does not conform to format mask";
    let required = r#"format="*M" emptyok="false""#;
    for (input, draft, expected, failure_code) in [
        (required, None, Err(EMPTY), None),
        (required, Some(""), Err(EMPTY), None),
        (
            r#"format="NN""#,
            Some("x"),
            Err(FORMAT),
            Some("WML_INPUT_FORMAT_REJECTED"),
        ),
        (r#"format="*M" emptyok="true""#, None, Ok("field="), None),
        (r#"format="*M" value="Ada""#, None, Ok("field=Ada"), None),
    ] {
        for accept_name in [None, Some("send")] {
            let case = format!("{input}, draft {draft:?}, name {accept_name:?}");
            let mut ok = focused_form(input, accept_name);
            if let Some(draft) = draft {
                assert!(ok.begin_focused_input_edit().unwrap());
                assert!(ok.set_focused_input_edit_draft(draft.into()));
            }
            ok.clear_trace_entries();
            let mut softkey = ok.clone();

            let ok_result = enter(&mut ok);
            let softkey_result = activate(&mut softkey, accept_name.unwrap_or("accept"));
            assert_eq!(
                ok_result.as_ref().err().map(String::as_str),
                expected.err(),
                "{case}"
            );
            assert_eq!(softkey_result, ok_result, "{case}");
            assert_eq!(observe(&softkey), observe(&ok), "{case}");
            assert_eq!(
                softkey.get_var("field".into()),
                ok.get_var("field".into()),
                "{case}"
            );

            for engine in [&ok, &softkey] {
                assert_eq!(
                    engine.last_runtime_failure_code().as_deref(),
                    failure_code,
                    "{case}"
                );
                let accepted = engine
                    .trace_entries()
                    .iter()
                    .any(|entry| entry.kind == "ACTION_ACCEPT");
                assert_eq!(accepted, expected.is_ok(), "{case}");
                let intent = engine.external_navigation_intent();
                if let Ok(payload) = expected {
                    assert_eq!(intent.as_deref(), Some("https://example.test/submit"));
                    assert_eq!(observe(engine).2["postContext"]["payload"], payload);
                } else {
                    assert_eq!(intent, None, "{case}");
                    assert_eq!(
                        engine.focused_input_edit_name().as_deref(),
                        Some("field"),
                        "{case}"
                    );
                }
            }
        }
    }
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn wml_303_other_do_types_ignore_an_invalid_field() {
    let mut engine = focused_form(r#"format="*M" emptyok="false""#, None);
    activate(&mut engine, "help").unwrap();
    assert_eq!(engine.active_card_id().unwrap(), "help");
}

#[derive(Clone, Copy, Debug)]
enum Draft {
    Text(&'static str),
    Selection(i32),
}

// A failed task prepares the draft before resolving its destination. Both
// cancelling and retrying must behave as if the failed attempts never happened.
fn check_form_rollback(control: &str, edit: Draft, original_payload: &str, retry_payload: &str) {
    let xml = format!(
        r##"{PROLOGUE}<wml><card id="form">
      <do name="broken" type="accept">
        <go href="#missing"><setvar name="attempted" value="yes"/></go>
      </do>
      <do name="submit" type="options">
        <go method="post" href="/submit">
          <postfield name="field" value="$(field)"/>
          <postfield name="index" value="$(index)"/>
        </go>
      </do>
      <p>{control}</p>
    </card></wml>"##
    );
    let mut engine = WmlEngine::new();
    load(&mut engine, &xml).unwrap();
    let original = observe(&engine);
    let values = |e: &WmlEngine| [e.get_var("field".into()), e.get_var("index".into())];
    let committed = values(&engine);
    match edit {
        Draft::Text(text) => {
            assert!(engine.begin_focused_input_edit().unwrap());
            assert!(engine.set_focused_input_edit_draft(text.into()));
        }
        Draft::Selection(delta) => {
            assert!(engine.begin_focused_select_edit().unwrap());
            assert!(engine.move_focused_select_edit(delta));
        }
    }
    let draft = observe(&engine);
    for attempt in 0..2 {
        engine.clear_trace_entries();
        let result = match (attempt, edit) {
            // Enter submits an input, but toggles the editor on a select.
            (1, Draft::Text(_)) => enter(&mut engine),
            _ => activate(&mut engine, "broken"),
        };
        assert_eq!(result.unwrap_err(), "Card id not found");
        assert_eq!(
            engine.last_runtime_failure_code().as_deref(),
            Some("WML_TASK_FAILED")
        );
        assert_eq!(engine.get_var("attempted".into()), None);
        assert_eq!(values(&engine), committed);
        assert_eq!(engine.external_navigation_intent(), None);
        assert_eq!(observe(&engine), draft, "{control}");
        if matches!((attempt, edit), (1, Draft::Text(_))) {
            let trace = engine.trace_entries();
            let kinds: Vec<_> = trace.iter().map(|entry| entry.kind.as_str()).collect();
            assert!(
                kinds
                    .windows(2)
                    .any(|pair| pair == ["INPUT_EDIT_COMMIT", "ACTION_ACCEPT"]),
                "{kinds:?}"
            );
        }

        let mut cancelled = engine.clone();
        assert!(match edit {
            Draft::Text(_) => cancelled.cancel_focused_input_edit(),
            Draft::Selection(_) => cancelled.cancel_focused_select_edit(),
        });
        assert_eq!(observe(&cancelled), original, "{control}");
        for (mut form, expected) in [
            (cancelled, original_payload),
            (engine.clone(), retry_payload),
        ] {
            activate(&mut form, "submit").unwrap();
            assert_eq!(
                form.external_navigation_intent().as_deref(),
                Some("https://example.test/submit")
            );
            assert_eq!(
                observe(&form).2["postContext"]["payload"],
                expected,
                "{control}, {edit:?}"
            );
            assert_eq!(form.last_runtime_failure_code(), None);
        }
    }
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn failed_task_restores_input_before_cancel_or_retry() {
    check_form_rollback(
        r#"<input name="field" value="old"/>"#,
        Draft::Text("A + B"),
        "field=old&index=",
        "field=A+%2B+B&index=",
    );
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn failed_task_restores_select_before_cancel_or_retry() {
    let alpha = "field=alpha&index=1";
    let beta = "field=beta&index=2";
    let both = "field=alpha%3Bbeta&index=1%3B2";
    let empty = "field=&index=0";
    for (multiple, initial, delta, original, retry) in [
        (false, "1", 1, alpha, beta),
        (true, "1", 1, alpha, both),
        (true, "1", 0, alpha, empty),
        (true, "1;2", 0, both, beta),
        (true, "0", 1, empty, beta),
    ] {
        let control = format!(
            r#"<select name="field" iname="index" ivalue="{initial}" multiple="{multiple}">
            <option value="alpha">Alpha</option><option value="beta">Beta</option>
        </select>"#
        );
        check_form_rollback(&control, Draft::Selection(delta), original, retry);
    }
}
