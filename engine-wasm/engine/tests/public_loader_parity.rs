//! Integration tests link the engine without its unit-test fixture rewrite.
#![cfg(any(not(target_arch = "wasm32"), feature = "wasm-bindings"))]

use serde_json::{json, Value};
use wavenav_engine::WmlEngine;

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

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn focused_required_input_rejects_empty_accept_regardless_of_edit_history() {
    fn enter(engine: &mut WmlEngine) -> Result<(), String> {
        #[cfg(not(target_arch = "wasm32"))]
        return engine.handle_key("enter".into());
        #[cfg(target_arch = "wasm32")]
        return engine
            .handle_key_wasm("enter".into())
            .map_err(|error| error.as_string().unwrap());
    }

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

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn accessible_targets_use_resolved_names_before_wrapping() {
    let mut engine = WmlEngine::new();
    let deck = format!(
        r##"{PROLOGUE}<wml><card id="menu"><p>
      <a href="#login">Example Directory</a><br/>
      <anchor>ExampleDirectory<go href="#register"/></anchor><br/>
      <input name="password" type="password" title="Access code" value="secret"/>
      <select name="choice" title="Language"><option>English</option></select></p>
      </card><card id="login"/><card id="register"/></wml>"##
    );
    load(&mut engine, &deck).unwrap();
    engine.set_viewport_cols(7).unwrap();
    let (_, frame, _) = observe(&engine);
    let targets = frame["focusTargets"].as_array().unwrap();
    assert_eq!(targets.len(), 4);
    for (index, (name, kind)) in [
        ("Example Directory", "link"),
        ("ExampleDirectory", "link"),
        ("Access code", "input"),
        ("Language", "select"),
    ]
    .into_iter()
    .enumerate()
    {
        assert_eq!(
            targets[index],
            json!({
                "index": index, "focusId": format!("focus:{index}"),
                "accessibleName": name, "targetKind": kind,
            })
        );
    }
    assert_eq!(frame["focus"], targets[0]);
    let frame_id = frame["frameId"].as_str().unwrap();
    let activate = |id: &str| wavenav_engine::EngineInputEvent::ActivateAction {
        frame_id: frame_id.to_owned(),
        action_id: id.to_owned(),
    };
    assert!(engine.handle_input(activate("focus:4")).is_err());
    assert_eq!(observe(&engine).1, frame);
    engine.handle_input(activate("focus:1")).unwrap();
    assert_eq!(observe(&engine).1["card"]["id"], "register");
    assert!(engine.handle_input(activate("focus:0")).is_err());
}
