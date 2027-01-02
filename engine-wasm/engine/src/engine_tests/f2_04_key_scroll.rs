use super::f2_02_scroll::scroll;
use super::{break_layout_of_first_card, panic_containment::without_panic_hook_noise};
use crate::{
    EngineInputEvent, WmlEngine, DEFAULT_VIEWPORT_COLS, ENGINE_MAX_LAYOUT_ROWS,
    ENGINE_VIEWPORT_ROWS,
};

const LINK: &str = r##"<p><a href="#next">Link</a></p>"##;

fn text_rows(count: u32) -> String {
    (0..count)
        .map(|index| format!("<p>Row {index:02}</p>"))
        .collect()
}

fn loaded(content: &str) -> WmlEngine {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(&format!(
            r#"<wml><card id="home">{content}</card><card id="next"><p>Next</p></card></wml>"#
        ))
        .expect("scroll deck should load");
    engine
}

/// The content, then enough text to scroll all of it off the display.
fn loaded_above_text(content: &str) -> WmlEngine {
    loaded(&[content, &text_rows(ENGINE_VIEWPORT_ROWS + 5)].concat())
}

fn activate(engine: &mut WmlEngine, action_id: &str) -> Result<(), String> {
    let frame = engine.render_frame().expect("frame should render");
    engine.handle_input(EngineInputEvent::ActivateAction {
        frame_id: frame.frame_id,
        action_id: action_id.to_string(),
    })
}

fn press(engine: &mut WmlEngine, key: &str) {
    engine
        .handle_key(key.to_string())
        .unwrap_or_else(|error| panic!("{key} should succeed: {error}"));
}

/// Focused item and first row on the display.
fn position(engine: &WmlEngine) -> (usize, u32) {
    let frame = engine.render_frame().expect("frame should render");
    (engine.focused_link_index(), frame.viewport.offset_row)
}

fn positions_after(engine: &mut WmlEngine, key: &str, presses: usize) -> Vec<(usize, u32)> {
    (0..presses)
        .map(|_| {
            press(engine, key);
            position(engine)
        })
        .collect()
}

#[test]
fn f2_04_a_card_without_items_scrolls_and_stops_at_both_ends() {
    let mut engine = loaded(&text_rows(ENGINE_VIEWPORT_ROWS + 2));

    assert_eq!(
        positions_after(&mut engine, "down", 3),
        [(0, 1), (0, 2), (0, 2)]
    );
    assert_eq!(
        positions_after(&mut engine, "up", 3),
        [(0, 1), (0, 0), (0, 0)]
    );
}

#[test]
fn f2_04_keys_show_the_text_between_and_after_links() {
    let content = [
        LINK,
        &text_rows(ENGINE_VIEWPORT_ROWS),
        LINK,
        "<p>Last line</p>",
    ]
    .concat();
    let mut engine = loaded(&content);

    assert_eq!(
        positions_after(&mut engine, "down", 4),
        [(0, 1), (1, 2), (1, 3), (0, 0)]
    );
    assert_eq!(
        positions_after(&mut engine, "up", 4),
        [(1, 3), (1, 2), (1, 1), (0, 0)]
    );
}

#[test]
fn f2_04_a_link_of_two_rows_is_shown_whole() {
    let link = r##"<p><a href="#next">Link that needs two rows</a></p>"##;
    let mut engine = loaded(&[&text_rows(ENGINE_VIEWPORT_ROWS), link].concat());

    assert_eq!(
        positions_after(&mut engine, "down", 2),
        [(0, 2), (0, 0)],
        "one press shows both rows, and the next one wraps"
    );
}

#[test]
fn f2_04_keys_start_from_the_rows_shown_after_the_wheel() {
    let links = LINK.repeat(ENGINE_VIEWPORT_ROWS as usize + 10);
    let last_visible = 5 + ENGINE_VIEWPORT_ROWS as usize - 1;

    for (key, expected) in [("down", 5), ("up", last_visible)] {
        let mut engine = loaded(&links);
        scroll(&mut engine, 5).expect("wheel should scroll");
        assert_eq!(position(&engine), (0, 5), "the wheel leaves focus alone");

        press(&mut engine, key);
        assert_eq!(position(&engine), (expected, 5), "{key} after the wheel");
    }
}

#[test]
fn f2_04_keys_still_leave_a_card_that_cannot_be_laid_out() {
    let content = [LINK, LINK, &"<p>a</p>".repeat(ENGINE_MAX_LAYOUT_ROWS)].concat();
    let mut engine = loaded(&content);
    engine
        .render_frame()
        .expect_err("the card exceeds the layout limit");

    for expected in [1, 0, 1] {
        press(&mut engine, "down");
        assert_eq!(engine.focused_link_index(), expected);
    }
    press(&mut engine, "up");
    assert_eq!(engine.focused_link_index(), 0);

    press(&mut engine, "enter");
    assert_eq!(engine.active_card_id().as_deref(), Ok("next"));
}

#[test]
fn f2_04_a_link_that_paints_nothing_stays_with_the_item_before_it() {
    let content = [
        &text_rows(3),
        LINK,
        r##"<p><a href="#next">&#xAD;</a></p>"##,
        &text_rows(ENGINE_VIEWPORT_ROWS),
    ]
    .concat();
    let mut engine = loaded(&content);
    let frame = engine.render_frame().expect("frame should render");
    assert_eq!(frame.hit_regions.len(), 1, "the second link has no rows");

    scroll(&mut engine, 3).expect("wheel should scroll");
    assert_eq!(
        positions_after(&mut engine, "down", 1),
        [(1, 3)],
        "the unpainted link is reached where the first one is shown"
    );
}

/// The first link of each card is below its first screen, so arriving must show
/// the top of the card with that link focused and not yet on the display.
#[test]
fn f2_04_arriving_by_link_or_back_shows_the_start_of_the_card() {
    let card = |id: &str, next: &str| {
        let rows = text_rows(ENGINE_VIEWPORT_ROWS + 5);
        let link = format!(r##"<p><a href="#{next}">Link</a></p>"##);
        format!(r#"<card id="{id}">{rows}{link}{link}</card>"#)
    };
    let mut engine = WmlEngine::new();
    engine
        .load_deck(&format!(
            "<wml>{}{}{}</wml>",
            card("one", "two"),
            card("two", "three"),
            card("three", "one")
        ))
        .expect("deck should load");
    let assert_arrived = |engine: &WmlEngine, card: &str| {
        assert_eq!(engine.active_card_id().as_deref(), Ok(card));
        assert_eq!(position(engine), (0, 0), "{card}");
        let frame = engine.render_frame().expect("frame should render");
        assert!(frame.hit_regions.is_empty(), "{card}: no link is shown yet");
    };
    // Leave every card with its last rows shown and its second link focused, so
    // that neither the offset nor the focus can be carried over unnoticed.
    let focus_second_link = |engine: &mut WmlEngine| {
        scroll(engine, i32::MAX).expect("wheel should scroll");
        press(engine, "down");
        assert_eq!(position(engine), (1, 7), "the second link of 27 rows");
    };

    for card in ["two", "three"] {
        focus_second_link(&mut engine);
        press(&mut engine, "enter");
        assert_arrived(&engine, card);
    }
    focus_second_link(&mut engine);
    assert!(engine.navigate_back());
    assert_arrived(&engine, "two");
}

#[test]
fn f2_04_ok_shows_a_hidden_link_before_following_it() {
    for action_id in [None, Some("focus:0")] {
        let mut engine = loaded_above_text(LINK);
        let ok = |engine: &mut WmlEngine| match action_id {
            Some(action_id) => activate(engine, action_id).expect("activation should succeed"),
            None => press(engine, "enter"),
        };
        positions_after(&mut engine, "down", 3);
        assert_eq!(position(&engine), (0, 3), "the link is off the display");

        ok(&mut engine);
        assert_eq!(engine.active_card_id().as_deref(), Ok("home"));
        assert_eq!(position(&engine), (0, 0));

        ok(&mut engine);
        assert_eq!(engine.active_card_id().as_deref(), Ok("next"));
    }
}

#[test]
fn f2_04_ok_does_not_submit_from_a_hidden_field() {
    let mut engine = loaded_above_text(
        r##"<do type="accept"><go href="#next"/></do>
            <p><input name="user" emptyok="true"/></p>"##,
    );
    scroll(&mut engine, 2).expect("wheel should scroll");

    press(&mut engine, "enter");
    assert_eq!(engine.active_card_id().as_deref(), Ok("home"));
    assert_eq!(position(&engine), (0, 0));
    assert_eq!(engine.focused_input_edit_name(), None);

    press(&mut engine, "enter");
    assert_eq!(engine.active_card_id().as_deref(), Ok("next"));
}

#[test]
fn f2_04_opening_and_typing_into_a_hidden_field_show_it() {
    let mut engine = loaded_above_text(r#"<p><input name="user"/></p>"#);
    scroll(&mut engine, 2).expect("wheel should scroll");
    assert_eq!(engine.begin_focused_input_edit(), Ok(true));
    assert_eq!(position(&engine), (0, 0), "opened");

    scroll(&mut engine, 3).expect("wheel should scroll");
    assert!(engine.set_focused_input_edit_draft("Sam".to_string()));
    assert_eq!(position(&engine), (0, 0), "typed into");
    assert_eq!(engine.focused_input_edit_value().as_deref(), Some("Sam"));
}

#[test]
fn f2_04_a_field_taller_than_the_display_shows_where_the_text_ends() {
    fn field_rows(engine: &WmlEngine) -> Vec<u32> {
        let frame = engine.render_frame().expect("frame should render");
        frame.hit_regions.iter().map(|region| region.y).collect()
    }

    let mut engine = loaded_above_text(r#"<p><input name="user"/></p>"#);
    assert_eq!(engine.begin_focused_input_edit(), Ok(true));
    let draft = "a".repeat(DEFAULT_VIEWPORT_COLS * (ENGINE_VIEWPORT_ROWS as usize + 2));
    assert!(engine.set_focused_input_edit_draft(draft));
    assert_eq!(
        field_rows(&engine),
        Vec::from_iter(0..ENGINE_VIEWPORT_ROWS),
        "the field fills the display"
    );
    scroll(&mut engine, 1).expect("wheel should scroll");
    assert_eq!(
        field_rows(&engine),
        Vec::from_iter(0..ENGINE_VIEWPORT_ROWS - 1),
        "no row of the field was left below the display"
    );

    // OK shows a hidden item from its first row.
    scroll(&mut engine, i32::MAX).expect("wheel should scroll");
    assert!(field_rows(&engine).is_empty());
    press(&mut engine, "enter");
    assert_eq!(position(&engine), (0, 0));
}

/// A `NN` field under every kind of authored task, each going to `target`.
fn form_with_tasks_to(target: &str) -> String {
    format!(
        r##"<onevent type="ontimer"><go href="{target}"/></onevent><timer value="10"/>
        <do type="accept"><go href="{target}"/></do>
        <do type="help"><go href="{target}"/></do>
        <do type="prev"><go href="{target}"/></do>
        <p><input name="pin" format="NN"/></p>"##
    )
}

/// The form with an open draft, scrolled three rows so that the field is hidden.
pub(crate) fn hidden_draft(target: &str, draft: &str) -> WmlEngine {
    let mut engine = loaded_above_text(&form_with_tasks_to(target));
    assert_eq!(engine.begin_focused_input_edit(), Ok(true));
    assert!(engine.set_focused_input_edit_draft(draft.to_string()));
    scroll(&mut engine, 3).expect("wheel should scroll");
    assert_eq!(position(&engine), (0, 3));
    engine
}

/// Try to leave the card, and fail. Back reports that it was handled, not why
/// it failed.
fn fail_by(engine: &mut WmlEngine, route: &str) {
    let result = match route {
        "back" => {
            assert!(engine.navigate_back());
            return;
        }
        "timer" => engine.advance_time_ms(1_000),
        "up" | "down" | "enter" => engine.handle_key(route.to_string()),
        "commit" => engine.commit_focused_input_edit().map(|_| ()),
        softkey => activate(engine, softkey),
    };
    result.expect_err(route);
}

#[test]
fn f2_04_refusing_a_hidden_field_shows_it() {
    // An empty value and one that breaks the mask are refused alike.
    for draft in ["", "x"] {
        for route in [
            "do:accept",
            "do:help",
            "do:prev",
            "back",
            "timer",
            "up",
            "down",
            "commit",
        ] {
            let mut engine = hidden_draft("#next", draft);
            fail_by(&mut engine, route);
            assert_eq!(position(&engine), (0, 0), "{draft:?} by {route}");
            assert_eq!(engine.active_card_id().as_deref(), Ok("home"));
            assert_eq!(engine.focused_input_edit_value().as_deref(), Some(draft));
        }

        // OK shows the field before it can refuse the value.
        let mut engine = hidden_draft("#next", draft);
        press(&mut engine, "enter");
        assert_eq!(position(&engine), (0, 0), "{draft:?} by the first OK");
        fail_by(&mut engine, "enter");
        assert_eq!(position(&engine), (0, 0), "{draft:?} by the second OK");
    }
}

#[test]
fn f2_04_a_click_refused_by_a_hidden_draft_shows_it() {
    let field = r#"<p><input name="pin" format="NN"/></p>"#;
    let mut engine = loaded_above_text(&[field, LINK].concat());
    assert_eq!(engine.begin_focused_input_edit(), Ok(true));
    assert!(engine.set_focused_input_edit_draft("x".to_string()));
    scroll(&mut engine, 1).expect("wheel should scroll");

    let frame_id = engine.render_frame().expect("frame").frame_id;
    engine
        .handle_input(EngineInputEvent::Click {
            frame_id,
            x: 0,
            y: 0,
        })
        .expect_err("the link is not followed while the draft is refused");
    assert_eq!(position(&engine), (0, 0));
    assert_eq!(engine.active_card_id().as_deref(), Ok("home"));
}

#[test]
fn f2_04_an_unrelated_failure_leaves_the_display_alone() {
    for route in ["do:accept", "do:help", "do:prev", "back", "timer"] {
        let mut engine = hidden_draft("#missing", "12");
        fail_by(&mut engine, route);
        assert_eq!(position(&engine), (0, 3), "{route}");
        assert_eq!(engine.active_card_id().as_deref(), Ok("home"));
        assert_eq!(engine.focused_input_edit_value().as_deref(), Some("12"));
    }
}

#[test]
fn f2_04_a_refused_field_that_was_never_opened_is_opened_and_shown() {
    let mut engine = loaded_above_text(&form_with_tasks_to("#next"));
    scroll(&mut engine, 3).expect("wheel should scroll");
    fail_by(&mut engine, "do:accept");
    assert_eq!(position(&engine), (0, 0));
    assert_eq!(engine.focused_input_edit_name().as_deref(), Some("pin"));
}

const SELECT: &str = r#"<p><select name="choice">
    <option value="a">Alpha</option><option value="b">Beta</option><option value="c">Gamma</option>
</select></p>"#;

#[test]
fn f2_04_a_hidden_select_does_not_open_until_it_is_shown() {
    let mut engine = loaded_above_text(SELECT);
    scroll(&mut engine, 2).expect("wheel should scroll");
    let before = (engine.render_frame(), engine.trace_entries().len());

    assert_eq!(engine.begin_focused_select_edit(), Ok(false));
    assert_eq!(
        (engine.render_frame(), engine.trace_entries().len()),
        before,
        "nothing changes"
    );

    press(&mut engine, "enter");
    assert_eq!(engine.focused_select_edit_name(), None);
    assert_eq!(position(&engine), (0, 0));
    assert_eq!(engine.begin_focused_select_edit(), Ok(true));
}

/// `C5-10` gives the commit calls this behaviour, which the OK key already has.
#[test]
fn f2_04_ok_shows_a_hidden_open_select_before_committing_it() {
    let mut engine = loaded_above_text(SELECT);
    assert_eq!(engine.begin_focused_select_edit(), Ok(true));
    assert!(engine.move_focused_select_edit(1));
    scroll(&mut engine, 2).expect("wheel should scroll");

    press(&mut engine, "enter");
    assert_eq!(position(&engine), (0, 0));
    assert_eq!(engine.focused_select_edit_value().as_deref(), Some("b"));
    assert_eq!(engine.get_var("choice".to_string()).as_deref(), Some("a"));

    press(&mut engine, "enter");
    assert_eq!(engine.focused_select_edit_name(), None);
    assert_eq!(engine.get_var("choice".to_string()).as_deref(), Some("b"));
}

#[test]
fn f2_04_changing_the_choice_of_a_hidden_select_shows_it() {
    for by_key in [true, false] {
        let mut engine = loaded_above_text(SELECT);
        assert_eq!(engine.begin_focused_select_edit(), Ok(true));
        scroll(&mut engine, 2).expect("wheel should scroll");

        if by_key {
            press(&mut engine, "down");
        } else {
            assert!(engine.move_focused_select_edit(1));
        }
        assert_eq!(engine.focused_select_edit_value().as_deref(), Some("b"));
        assert_eq!(position(&engine), (0, 0), "by key: {by_key}");
    }
}

#[test]
fn f2_04_typing_survives_a_panic_while_the_field_is_shown() {
    let mut engine = loaded(r#"<p><input name="user"/></p>"#);
    assert_eq!(engine.begin_focused_input_edit(), Ok(true));
    break_layout_of_first_card(&mut engine);

    let typed = without_panic_hook_noise(|| engine.set_focused_input_edit_draft("Sam".to_string()));
    assert!(typed);
    assert_eq!(engine.focused_input_edit_value().as_deref(), Some("Sam"));
    assert_eq!(
        engine
            .trace_entries()
            .last()
            .map(|entry| entry.kind.clone()),
        Some("ENGINE_PANIC_CONTAINED".to_string())
    );
}

/// A card whose layout panics, with "next" behind it in the history.
fn undrawable(content: &str) -> WmlEngine {
    let mut engine = loaded(content);
    for card in ["next", "home"] {
        engine.navigate_to_card(card.to_string()).expect(card);
    }
    break_layout_of_first_card(&mut engine);
    without_panic_hook_noise(|| engine.render_frame()).expect_err("the card cannot be drawn");
    engine
}

#[test]
fn f2_04_keys_still_leave_a_card_whose_layout_panics() {
    let links = r##"<p><a href="#home">Here</a> <a href="#next">Next</a></p>"##;
    let mut engine = undrawable(links);
    for (key, focused) in [("down", 1), ("down", 0), ("up", 1)] {
        let pressed = without_panic_hook_noise(|| engine.handle_key(key.to_string()));
        assert_eq!(pressed, Ok(()), "{key}");
        assert_eq!(engine.focused_link_index(), focused, "{key}");
    }
    let pressed = without_panic_hook_noise(|| engine.handle_key("enter".to_string()));
    assert_eq!(pressed, Ok(()));
    assert_eq!(
        engine.active_card_id().as_deref(),
        Ok("next"),
        "the first OK follows the focused link"
    );

    let mut engine = undrawable(links);
    assert!(engine.navigate_back());
    assert_eq!(engine.active_card_id().as_deref(), Ok("next"));
}

#[test]
fn f2_04_fields_still_open_on_a_card_whose_layout_panics() {
    let mut engine = undrawable(r#"<p><input name="user"/></p>"#);
    let pressed = without_panic_hook_noise(|| engine.handle_key("enter".to_string()));
    assert_eq!(pressed, Ok(()));
    assert_eq!(engine.focused_input_edit_name().as_deref(), Some("user"));

    let mut engine = undrawable(SELECT);
    let pressed = without_panic_hook_noise(|| engine.handle_key("enter".to_string()));
    assert_eq!(pressed, Ok(()));
    assert_eq!(engine.focused_select_edit_name().as_deref(), Some("choice"));
}
