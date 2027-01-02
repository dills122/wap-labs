//! Scenarios worth keeping, whatever the generator does. Every failure that the tests
//! or the fuzzer ever find is added here, under a name that says what it was.

use wavenav_engine::{EngineInputEvent, EngineInputKey, WmlEngine};

use crate::deck::{self, Card, Deck, Inline, Input, Mask, SoftkeyKind, Task, Title, PROLOGUE};
use crate::driver::{dispatch, load, load_wml, Scenario, Step};
use crate::scroll::draw;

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
        (
            "an_item_taller_than_the_display",
            an_item_taller_than_the_display(),
        ),
        (
            "a_refused_field_is_shown_on_every_route",
            a_refused_field_is_shown_on_every_route(),
        ),
        (
            "any_other_failure_leaves_the_display_alone",
            any_other_failure_leaves_the_display_alone(),
        ),
        (
            "a_commit_pushes_its_own_field_off_the_display",
            a_commit_pushes_its_own_field_off_the_display(),
        ),
        (
            "a_commit_pushes_the_clicked_link_off_the_display",
            a_commit_pushes_the_clicked_link_off_the_display(),
        ),
        (
            "a_title_follows_its_variable",
            a_title_follows_its_variable(),
        ),
    ]
}

// Indexes into `VALUES`.
const EMPTY: u8 = 0;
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

fn softkey(kind: SoftkeyKind, task: Task) -> deck::Softkey {
    deck::Softkey {
        kind,
        named: false,
        label: None,
        task,
    }
}

fn refused_accept_keeps_the_field_open() -> Scenario {
    use Step::{Ok, Softkey, Type};
    let form = Card {
        dos: vec![softkey(SoftkeyKind::Accept, Task::Card(1))],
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

/// The long link has more rows than the display. `sweep` also reads it both ways.
fn an_item_taller_than_the_display() -> Scenario {
    use Step::{Down, Ok, Up, Wheel};
    let tall = Inline::Link {
        words: 130,
        task: Task::Card(0),
    };
    let short = || link(Task::Card(0));
    scenario(
        20,
        [card([short(), tall, short()])],
        [
            Down,
            Down,
            Wheel(12),
            Down,
            Wheel(100),
            Down,
            Up,
            Up,
            Wheel(-100),
            Ok,
        ],
    )
}

/// A four-digit field above more text than fits, a link below that, and every kind of
/// task that can find the field open. The softkeys are numbered in this order.
fn form_above_text(task: Task) -> Card {
    Card {
        dos: vec![
            softkey(SoftkeyKind::Accept, task),
            softkey(SoftkeyKind::Help, task),
            softkey(SoftkeyKind::Prev, task),
        ],
        timer: Some((50, task)),
        ..card([field(Mask::Pin), Inline::Lines(12), link(task)])
    }
}

/// The first route finds the field closed, and opens it. OK only shows it at first, and
/// refuses it when it is pressed again.
fn a_refused_field_is_shown_on_every_route() -> Scenario {
    use Step::{Back, Click, Close, Down, Ok, Softkey, Tick, Type, Up, Wheel};
    let routes = [
        Softkey(0),
        Type(LETTERS),
        Softkey(0),
        Softkey(1),
        Softkey(2),
        Back,
        Up,
        Down,
        Click(0),
        Close,
        Tick(5_000),
        Ok,
    ];
    let hide = Wheel(100);
    let mut steps: Vec<_> = routes.into_iter().flat_map(|route| [hide, route]).collect();
    steps.push(Ok);
    scenario(20, [form_above_text(Task::Card(1)), Card::default()], steps)
}

/// Cancelling then clears the failure code.
fn any_other_failure_leaves_the_display_alone() -> Scenario {
    use Step::{Back, Cancel, Open, Softkey, Tick, Type, Wheel};
    scenario(
        20,
        [form_above_text(Task::Missing)],
        [
            Open,
            Type(PIN),
            Wheel(3),
            Softkey(0),
            Softkey(1),
            Softkey(2),
            Back,
            Tick(5_000),
            Cancel,
        ],
    )
}

/// The text above the field shows its variable. The click finds the field on the display
/// and closes it, which is all that OK would do.
fn a_commit_pushes_its_own_field_off_the_display() -> Scenario {
    use Step::{Click, Ok, Type, Up};
    scenario(
        10,
        [card([Inline::Lines(12), Inline::Var(0), field(Mask::Any)])],
        [Up, Ok, Type(PIN), Click(0), Ok],
    )
}

/// The same, with a link. It is not on the display any more when its turn comes, so the
/// click only shows it, and a second one follows it. The design lead decided this on
/// 2027-01-02: nothing acts on an item that is not on the display.
fn a_commit_pushes_the_clicked_link_off_the_display() -> Scenario {
    use Step::{Click, Open, Type, Wheel};
    let form = card([
        field(Mask::Any),
        Inline::Var(0),
        Inline::Lines(9),
        link(Task::Card(1)),
    ]);
    scenario(
        8,
        [form, Card::default()],
        [Open, Type(LONG), Wheel(100), Click(1), Click(0)],
    )
}

/// The title changes while the card stays open, when the field is closed and not while
/// it is typed into. An empty value leaves the first card without a title, and the
/// second with its first word. Generated scenarios rarely do this.
fn a_title_follows_its_variable() -> Scenario {
    use Step::{Cancel, Close, Down, Ok, Open, Type};
    let optional = Inline::Input(Input {
        var: 0,
        mask: Mask::Any,
        empty_ok: true,
        default: None,
        max_len: None,
    });
    let form = Card {
        title: Some(Title::OnlyVar(0)),
        ..card([optional, link(Task::Card(1))])
    };
    let next = Card {
        title: Some(Title::Var(0)),
        ..Card::default()
    };
    let steps = [
        [Open, Type(LETTERS), Close],
        [Open, Type(EMPTY), Cancel],
        [Open, Type(EMPTY), Close],
        [Down, Ok, Ok],
    ];
    scenario(20, [form, next], steps.concat())
}

/// Something that the engine does today and that a ticket may change. The model imitates
/// it, so that the other tests can pass until then.
pub struct Imitated {
    pub ticket: &'static str,
    /// Passes only while the engine does it.
    pub scenario: Scenario,
    /// What to change in the tests when the engine has changed.
    pub then: &'static str,
}

/// Everything that the model imitates. Without this, a fix would pass the quick tests,
/// and the weekly run would fail on a correct engine. Only one of them uses `<br/>`, so
/// that each stays apart from the others.
pub fn imitated() -> [Imitated; 7] {
    [
        Imitated {
            ticket: "C5-09",
            scenario: accept_with_another_field_empty(),
            then: "`Model::accept` in model.rs checks every field of the card. \
                   Enable `accept_checks_every_field`.",
        },
        Imitated {
            ticket: "C5-10",
            scenario: commit_what_is_off_the_display(),
            then: "`Step::Close` and `Step::Click` in driver.rs show an open field that is off \
                   the display, and commit nothing. \
                   Enable `a_hidden_edit_is_shown_before_it_is_committed`.",
        },
        Imitated {
            ticket: "C5-12",
            scenario: follow_a_link_to_nowhere(),
            then: "`Model::ok` in model.rs keeps the failure code of a link, and `select_var` in \
                   deck.rs returns `var(var)`. Enable `failed_link_changes_no_variable`.",
        },
        Imitated {
            ticket: "C5-13",
            scenario: refuse_an_empty_field(),
            then: "`Model::accept`, `Model::commit`, and `Model::run` in model.rs give this \
                   refusal its own code.",
        },
        Imitated {
            ticket: "C5-15",
            scenario: refresh_a_card_that_became_shorter(),
            then: "Remove `scrolled_to` in driver.rs, and use the offset of the last frame. \
                   Enable `refresh_leaves_the_display_where_it_is`.",
        },
        Imitated {
            ticket: "C5-16",
            scenario: edit_a_select_after_a_failure(),
            then: "Remove `edits_select` in driver.rs. \
                   Enable `editing_a_select_clears_the_failure`.",
        },
        Imitated {
            ticket: "B5-04",
            scenario: scenario(20, [card([Inline::Lines(2)])], []),
            then: "`Model::page` in model.rs counts the rows that `<br/>` takes as the ticket \
                   decides.",
        },
    ]
}

/// The first field is in focus and may be sent. The second may not be empty, and is.
fn accept_with_another_field_empty() -> Scenario {
    use Step::{Ok, Softkey};
    let input = |var, default| {
        Inline::Input(Input {
            var,
            mask: Mask::Any,
            empty_ok: false,
            default,
            max_len: None,
        })
    };
    let form = Card {
        dos: vec![softkey(SoftkeyKind::Accept, Task::External)],
        ..card([input(0, Some(PIN)), input(1, None)])
    };
    scenario(20, [form], [Ok, Softkey(0)])
}

/// Closes a select, then a field, and then clicks a link while the field is open. Each
/// time, what is open has been scrolled off the display.
fn commit_what_is_off_the_display() -> Scenario {
    use Step::{Click, Close, Down, Open, Pick, Type, Wheel};
    let select = Inline::Select { var: 0, options: 2 };
    let form = card([
        select,
        field(Mask::Any),
        Inline::Text(100),
        link(Task::Card(1)),
    ]);
    let steps = [
        &[Open, Pick(1), Wheel(100), Close][..],
        &[Wheel(-100), Down, Open, Type(PIN), Wheel(100), Close],
        &[Open, Type(LETTERS), Wheel(100), Click(0)],
    ];
    scenario(20, [form, Card::default()], steps.concat())
}

fn follow_a_link_to_nowhere() -> Scenario {
    scenario(20, [card([link(Task::Missing)])], [Step::Ok])
}

/// By an accept softkey, which opens the field, and then by a key, by another softkey, and
/// by closing it. Only the other softkey gives a code, and that is the general one.
fn refuse_an_empty_field() -> Scenario {
    use Step::{Close, Softkey, Up};
    let form = Card {
        dos: vec![
            softkey(SoftkeyKind::Accept, Task::Card(0)),
            softkey(SoftkeyKind::Help, Task::Card(0)),
        ],
        ..card([field(Mask::Pin)])
    };
    scenario(20, [form], [Softkey(0), Up, Softkey(1), Close])
}

/// A failed task leaves the select open. Then the choice changes, and after another
/// failure the select is cancelled. The failure code stays both times.
fn edit_a_select_after_a_failure() -> Scenario {
    use Step::{Cancel, Ok, Pick, Softkey};
    let form = Card {
        dos: vec![softkey(SoftkeyKind::Accept, Task::Missing)],
        ..card([Inline::Select { var: 0, options: 2 }])
    };
    scenario(20, [form], [Ok, Softkey(0), Pick(1), Softkey(0), Cancel])
}

/// Three fields share a variable. Closing the second one unchanged makes the variable
/// empty. The first `refresh` empties the first field, which had a long default, and the
/// third clears the variable. So the second `refresh` brings the default back, and the
/// display jumps to where it was before the first.
fn refresh_a_card_that_became_shorter() -> Scenario {
    use Step::{Close, Down, Open, Softkey, Wheel};
    let shared = |mask, empty_ok, default| {
        Inline::Input(Input {
            var: 0,
            mask,
            empty_ok,
            default,
            max_len: None,
        })
    };
    let form = Card {
        dos: vec![softkey(SoftkeyKind::Help, Task::Refresh)],
        ..card([
            shared(Mask::Any, true, Some(LONG)),
            shared(Mask::Pin, true, None),
            shared(Mask::Pin, false, None),
            Inline::Text(20),
        ])
    };
    scenario(
        8,
        [form],
        [Down, Open, Close, Wheel(100), Softkey(0), Softkey(0)],
    )
}

// What should happen instead, for each defect in `imitated`. The fix enables these.
//
// `C5-11` is not here: it needs `onpick`, which the generator does not know.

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

fn activate(engine: &mut WmlEngine, action_id: &str) -> Result<(), String> {
    let event = EngineInputEvent::ActivateAction {
        frame_id: draw(engine)?.frame_id,
        action_id: action_id.to_string(),
    };
    dispatch(engine, event)
}

fn wheel_to_the_end(engine: &mut WmlEngine) {
    let scroll = EngineInputEvent::Scroll {
        frame_id: draw(engine).expect("a frame").frame_id,
        delta_rows: i32::MAX,
    };
    dispatch(engine, scroll).expect("the wheel");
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
    wheel_to_the_end(&mut engine);

    let frame = draw(&engine).expect("a frame");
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
        let frame = draw(&engine).expect("a frame");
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

/// A select that a task found open stays open when the task fails. Changing the choice or
/// cancelling leaves the failure code, which the contract says they clear. In a field they
/// do clear it.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
#[ignore = "C5-16"]
fn editing_a_select_clears_the_failure() {
    let mut engine = engine_on(
        r##"<do type="accept"><go href="#missing"/></do>
            <select name="x"><option value="a">A</option><option value="b">B</option></select>"##,
    );
    assert_eq!(engine.begin_focused_select_edit(), Ok(true));
    activate(&mut engine, "do:accept").expect_err("the card does not exist");
    let code = engine.last_runtime_failure_code();
    assert_eq!(code.as_deref(), Some("WML_TASK_FAILED"));

    let mut cancelled = engine.clone();
    assert!(engine.move_focused_select_edit(1));
    assert!(cancelled.cancel_focused_select_edit());
    let codes = [engine, cancelled].map(|engine| engine.last_runtime_failure_code());
    assert_eq!(codes, [None, None]);
}

/// `refresh_a_card_that_became_shorter`, as it should be: the first `refresh` shortens the
/// card, and the second leaves the display where the first one left it.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
#[ignore = "C5-15"]
fn refresh_leaves_the_display_where_it_is() {
    let mut engine = load(&refresh_a_card_that_became_shorter()).expect("the deck should load");
    let down = EngineInputEvent::Key {
        key: EngineInputKey::Down,
    };
    dispatch(&mut engine, down).expect("the second field");
    assert_eq!(engine.begin_focused_input_edit(), Ok(true));
    assert_eq!(engine.commit_focused_input_edit(), Ok(true));
    wheel_to_the_end(&mut engine);

    let mut refresh = || {
        activate(&mut engine, "do:help").expect("refresh");
        draw(&engine).expect("a frame").viewport.offset_row
    };
    let after_the_first = refresh();
    assert_eq!(refresh(), after_the_first);
}
