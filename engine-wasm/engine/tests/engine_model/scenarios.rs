//! Scenarios worth keeping, whatever the generator does. Every failure that the tests
//! or the fuzzer ever find is added here, under a name that says what it was.

use wavenav_engine::{EngineInputEvent, EngineInputKey, WmlEngine};

use crate::deck::{self, Card, Deck, Inline, Input, Mask, SoftkeyKind, Task, PROLOGUE};
use crate::driver::{dispatch, load_wml, Scenario, Step};

pub fn all() -> Vec<(&'static str, Scenario)> {
    vec![
        (
            "content_shrinks_under_a_scrolled_display",
            content_shrinks_under_a_scrolled_display(),
        ),
        (
            "refused_accept_keeps_the_field_open",
            refused_accept_keeps_the_field_open(),
        ),
        (
            "back_retraces_repeated_cards",
            back_retraces_repeated_cards(),
        ),
        (
            "timer_fires_with_a_refused_field_open",
            timer_fires_with_a_refused_field_open(),
        ),
    ]
}

// Indexes into `VALUES`.
const PIN: u8 = 1;
const LETTERS: u8 = 3;
const LONG: u8 = 7;

/// A card of one paragraph.
fn card(inlines: impl Into<Vec<Inline>>) -> Card {
    Card {
        paras: vec![inlines.into()],
        ..Card::default()
    }
}

fn scenario(cols: u8, cards: impl Into<Vec<Card>>, steps: impl Into<Vec<Step>>) -> Scenario {
    Scenario {
        deck: Deck {
            cards: cards.into(),
            template: Vec::new(),
        },
        cols: cols - 8,
        steps: steps.into(),
    }
}

fn link(task: Task) -> Inline {
    Inline::Link { words: 1, task }
}

/// A field that starts empty and may not stay so.
fn field(mask: Mask) -> Inline {
    Inline::Input(Input {
        var: 0,
        mask,
        empty_ok: false,
        default: None,
        max_len: None,
    })
}

/// The card fits the display until something long is typed into it.
fn content_shrinks_under_a_scrolled_display() -> Scenario {
    use Step::{Cancel, Down, Open, Type, Up, Wheel};
    scenario(
        8,
        [card([Inline::Lines(9), field(Mask::Any)])],
        [Open, Type(LONG), Wheel(100), Cancel, Up, Down],
    )
}

fn refused_accept_keeps_the_field_open() -> Scenario {
    use Step::{Ok, Softkey, Type};
    let accept = deck::Softkey {
        kind: SoftkeyKind::Accept,
        named: false,
        task: Task::Card(1),
    };
    let form = Card {
        dos: vec![accept],
        ..card([field(Mask::Pin)])
    };
    scenario(
        20,
        [form, Card::default()],
        [Softkey(0), Ok, Type(LETTERS), Softkey(0), Ok, Type(PIN), Ok],
    )
}

fn back_retraces_repeated_cards() -> Scenario {
    use Step::{Back, Ok};
    let to_second = card([link(Task::Card(1))]);
    scenario(
        20,
        [to_second.clone(), to_second],
        [Ok, Ok, Back, Back, Back],
    )
}

fn timer_fires_with_a_refused_field_open() -> Scenario {
    use Step::{Close, Open, Tick, Type};
    let timed = Card {
        timer: Some((5, Task::Card(1))),
        ..card([field(Mask::Pin)])
    };
    scenario(
        20,
        [timed, Card::default()],
        [Open, Type(LETTERS), Tick(499), Tick(1), Type(PIN), Close],
    )
}

// Defects that are known and not fixed yet. The model follows what the engine does
// today, or the generator keeps out of the way, and a comment there names the ticket.
// The fix removes that comment and the `ignore` here.

const OK: EngineInputEvent = EngineInputEvent::Key {
    key: EngineInputKey::Enter,
};

/// An engine on a card with this content.
fn engine_on(content: &str) -> WmlEngine {
    let wml = format!(r#"{PROLOGUE}<wml><card id="c0"><p>{content}</p></card></wml>"#);
    load_wml(&wml, 12).expect("the deck should load")
}

fn get(engine: &WmlEngine, name: &str) -> Option<String> {
    engine.get_var(name.to_string())
}

/// Only the focused field is checked, so this form is sent without its second field.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
#[ignore = "C5-09"]
fn accept_checks_every_field() {
    let mut engine = engine_on(
        r#"<do type="accept"><go href="/away"/></do>
           <input name="a" emptyok="false" value="Ada"/> <input name="b" emptyok="false"/>"#,
    );
    dispatch(&mut engine, OK).expect_err("the second field is required");
    assert_eq!(engine.external_navigation_intent(), None);
}

/// The choice is taken while the select is off the display.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
#[ignore = "C5-10"]
fn a_hidden_edit_is_shown_before_it_is_committed() {
    let rows = "line<br/>".repeat(25);
    let select =
        r#"<select name="x"><option value="a">A</option><option value="b">B</option></select>"#;
    let mut engine = engine_on(&format!(r##"{select}{rows}<a href="#c0">Link</a>"##));
    assert_eq!(engine.begin_focused_select_edit(), Ok(true));
    assert!(engine.move_focused_select_edit(1));
    let scroll = EngineInputEvent::Scroll {
        frame_id: engine.render_frame().expect("a frame").frame_id,
        delta_rows: i32::MAX,
    };
    dispatch(&mut engine, scroll).expect("the wheel");

    let frame = engine.render_frame().expect("a frame");
    let mut clicked = engine.clone();
    let link = &frame.hit_regions[0];
    let click = EngineInputEvent::Click {
        frame_id: frame.frame_id.clone(),
        x: link.x,
        y: link.y,
    };
    dispatch(&mut clicked, click).expect("a click that only shows the select");
    assert_eq!(engine.commit_focused_select_edit(), Ok(false));

    for engine in [engine, clicked] {
        let frame = engine.render_frame().expect("a frame");
        assert_eq!(frame.viewport.offset_row, 0);
        assert_eq!(get(&engine, "x").as_deref(), Some("a"));
        assert_eq!(engine.focused_select_edit_value().as_deref(), Some("b"));
    }
}

/// Going to a card that does not exist, by a link, sets the variable of every select
/// on the card and publishes no failure code. A softkey does neither.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
#[ignore = "C5-12"]
fn failed_link_changes_no_variable() {
    let select =
        r##"<a href="#missing">Go</a> <select name="x"><option value="a">A</option></select>"##;
    // The field does not allow the select's value, and clears the variable.
    let shared = engine_on(&format!(r#"{select} <input name="x" format="NNNN"/>"#));
    // The host sets a value that no option has.
    let mut set_by_host = engine_on(select);
    assert!(set_by_host.set_var("x".into(), "script".into()));

    let engines = [shared, set_by_host];
    let before = engines.clone().map(|engine| get(&engine, "x"));
    assert_eq!(before, [None, Some("script".to_string())]);
    let after = engines.map(|mut engine| {
        dispatch(&mut engine, OK).expect_err("the card does not exist");
        (get(&engine, "x"), engine.last_runtime_failure_code())
    });
    assert_eq!(
        after,
        before.map(|value| (value, Some("WML_TASK_FAILED".to_string())))
    );
}
