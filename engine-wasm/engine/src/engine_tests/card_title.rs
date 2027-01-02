use super::*;
use crate::{EngineInputEvent, EnginePresentationFrame};

pub(crate) const TITLE_DECK: &str = r##"
<wml>
  <card id="inbox" title="Inbox ($(who))">
    <do name="sign-in" type="accept" label="Sign in">
      <refresh><setvar name="who" value="Ada"/></refresh>
    </do>
    <p><a href="#untitled">Read mail</a></p>
  </card>
  <card id="untitled"><p>No mail</p></card>
</wml>
"##;

const WML_1_3_PROLOGUE: &str = concat!(
    "<?xml version=\"1.0\"?>",
    "<!DOCTYPE wml PUBLIC \"-//WAPFORUM//DTD WML 1.3//EN\" ",
    "\"http://www.wapforum.org/DTD/wml13.dtd\">"
);
const WML_1_1_PROLOGUE: &str = concat!(
    "<?xml version=\"1.0\"?>",
    "<!DOCTYPE wml PUBLIC \"-//WAPFORUM//DTD WML 1.1//EN\" ",
    "\"http://www.wapforum.org/DTD/wml_1.1.xml\">"
);

fn loaded_engine(wml: &str) -> WmlEngine {
    let mut engine = WmlEngine::new();
    engine.load_deck(wml).expect("card title deck should load");
    engine
}

fn frame(engine: &WmlEngine) -> EnginePresentationFrame {
    engine.render_frame().expect("card frame should render")
}

fn title_for(title_attribute: &str, vars: &[(&str, &str)]) -> Option<String> {
    let mut engine = loaded_engine(&format!(
        "<wml><card id=\"home\"{title_attribute}><p>Home</p></card></wml>"
    ));
    for (name, value) in vars {
        assert!(engine.set_var(name.to_string(), value.to_string()));
    }
    frame(&engine).card.title
}

#[test]
fn wml_fx_card_title_presentation_follows_refresh_navigation_and_back() {
    let mut engine = loaded_engine(TITLE_DECK);

    let unset = frame(&engine);
    assert_eq!(unset.card.title.as_deref(), Some("Inbox ()"));
    assert_eq!(
        unset,
        frame(&engine),
        "rendering the same state twice must give the same frame"
    );

    engine
        .handle_input(EngineInputEvent::ActivateAction {
            frame_id: unset.frame_id.clone(),
            action_id: "do:sign-in".to_string(),
        })
        .expect("refresh should run");
    let refreshed = frame(&engine);
    assert_eq!(refreshed.card.title.as_deref(), Some("Inbox (Ada)"));
    assert_eq!(refreshed.rows, unset.rows, "the title is not laid out");
    assert_ne!(refreshed.frame_id, unset.frame_id);

    engine
        .handle_key("enter".to_string())
        .expect("link should open the untitled card");
    let untitled = frame(&engine);
    assert_eq!(untitled.card.id, "untitled");
    assert_eq!(untitled.card.title, None);

    assert!(engine.navigate_back());
    let returned = frame(&engine);
    assert_eq!(returned.card.id, "inbox");
    assert_eq!(returned.card.title.as_deref(), Some("Inbox (Ada)"));
}

#[test]
fn wml_fx_card_title_presentation_follows_committed_input_but_not_drafts() {
    let mut engine = loaded_engine(
        r#"<wml><card id="home" title="Mail for $(who)"><p><input name="who"/></p></card></wml>"#,
    );
    assert!(engine.set_var("who".to_string(), "Ada".to_string()));

    assert!(engine.begin_focused_input_edit().expect("edit input"));
    assert!(engine.set_focused_input_edit_draft("Grace".to_string()));
    let draft = frame(&engine);
    assert_eq!(draft.card.title.as_deref(), Some("Mail for Ada"));

    assert!(engine.commit_focused_input_edit().expect("commit input"));
    let committed = frame(&engine);
    assert_eq!(committed.card.title.as_deref(), Some("Mail for Grace"));
}

#[test]
fn wml_fx_card_title_presentation_omits_blank_titles_and_resolves_escapes() {
    for blank in [
        "",
        r#" title="""#,
        r#" title="   ""#,
        r#" title="&#160;""#,
        r#" title="&nbsp;""#,
        r#" title="$(nobody)""#,
    ] {
        assert_eq!(title_for(blank, &[]), None, "{blank}");
    }

    for (authored, expected) in [
        (r#" title="Win $$100""#, "Win $100"),
        (r#" title="Win &#36;&#36;100""#, "Win $100"),
        (r#" title="Hi &#36;(who)""#, "Hi A&B 1"),
        (r#" title="Q&amp;A &lt;$who&gt;""#, "Q&A <A&B 1>"),
        (r#" title="$(who:escape)""#, "A%26B%201"),
        (r#" title="  $(who)  ""#, "  A&B 1  "),
    ] {
        assert_eq!(
            title_for(authored, &[("who", "A&B 1")]).as_deref(),
            Some(expected),
            "{authored}"
        );
    }
}

#[test]
fn wml_fx_card_title_presentation_keeps_invalid_reference_policy_per_dtd() {
    let body = r#"<wml><card id="home" title="Win $100"><p>Home</p></card></wml>"#;

    let error = WmlEngine::new()
        .load_deck(&format!("{WML_1_3_PROLOGUE}{body}"))
        .expect_err("WML 1.3 DTD must reject an invalid title reference");
    assert!(
        error.contains("Invalid <card>: attribute 'title' contains an invalid variable reference"),
        "{error}"
    );

    let tolerated = frame(&loaded_engine(&format!("{WML_1_1_PROLOGUE}{body}")));
    assert_eq!(tolerated.card.id, "home");
    assert_eq!(tolerated.card.title, None);
    assert_eq!(tolerated.rows.len(), 1, "the card must still render");
}

#[test]
fn wml_fx_card_title_presentation_omits_titles_over_the_substitution_limit() {
    let mut engine =
        loaded_engine(r#"<wml><card id="home" title="$(big)$(big)"><p>Home</p></card></wml>"#);

    assert!(engine.set_var("big".to_string(), "x".repeat(30_000)));
    assert_eq!(
        frame(&engine).card.title.map(|title| title.len()),
        Some(60_000)
    );

    assert!(engine.set_var("big".to_string(), "x".repeat(40_000)));
    let over_limit = frame(&engine);
    assert_eq!(over_limit.card.title, None);
    assert_eq!(over_limit.rows.len(), 1, "the card must still render");
}
