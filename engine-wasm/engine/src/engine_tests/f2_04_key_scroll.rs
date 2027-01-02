use super::f2_02_scroll::scroll;
use crate::{WmlEngine, ENGINE_MAX_LAYOUT_ROWS, ENGINE_VIEWPORT_ROWS};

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
