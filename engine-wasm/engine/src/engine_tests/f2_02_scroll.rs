use crate::{EngineInputEvent, WmlEngine, ENGINE_VIEWPORT_ROWS};

fn scroll_rows(row_count: usize) -> String {
    (0..row_count)
        .map(|index| format!("<p>Row {index:02}</p>"))
        .collect()
}

fn scroll_deck(row_count: usize) -> String {
    let paragraphs = scroll_rows(row_count);
    format!(r#"<wml><card id="home">{paragraphs}</card></wml>"#)
}

pub(super) fn scroll(engine: &mut WmlEngine, delta_rows: i32) -> Result<(), String> {
    let frame = engine.render_frame().expect("frame should render");
    engine.handle_input(EngineInputEvent::Scroll {
        frame_id: frame.frame_id,
        delta_rows,
    })
}

fn visible_text(engine: &WmlEngine) -> Vec<String> {
    engine
        .render_frame()
        .expect("frame should render")
        .rows
        .iter()
        .flat_map(|row| row.segments.iter())
        .map(|segment| match segment {
            crate::EngineFrameSegment::Text { text, .. }
            | crate::EngineFrameSegment::Focusable { text, .. } => text.clone(),
        })
        .collect()
}

#[test]
fn f2_02_scroll_clamps_to_content_boundaries_and_projects_viewport_rows() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(&scroll_deck(ENGINE_VIEWPORT_ROWS as usize + 5))
        .expect("scroll deck should load");

    let initial = engine.render_frame().expect("initial frame");
    assert_eq!(initial.viewport.rows, ENGINE_VIEWPORT_ROWS);
    assert_eq!(initial.viewport.offset_row, 0);
    assert_eq!(initial.viewport.content_rows, ENGINE_VIEWPORT_ROWS + 5);
    assert_eq!(initial.rows.first().map(|row| row.index), Some(0));
    assert_eq!(initial.rows.last().map(|row| row.index), Some(19));

    scroll(&mut engine, 3).expect("forward scroll should succeed");
    let advanced = engine.render_frame().expect("advanced frame");
    assert_eq!(advanced.viewport.offset_row, 3);
    assert_eq!(advanced.rows.first().map(|row| row.index), Some(0));
    assert_eq!(advanced.rows.last().map(|row| row.index), Some(19));
    assert_eq!(
        visible_text(&engine).first().map(String::as_str),
        Some("Row 03")
    );

    scroll(&mut engine, i32::MAX).expect("bottom clamp should succeed");
    let bottom = engine.render_frame().expect("bottom frame");
    assert_eq!(bottom.viewport.offset_row, 5);
    assert_eq!(
        visible_text(&engine).first().map(String::as_str),
        Some("Row 05")
    );

    scroll(&mut engine, i32::MIN).expect("top clamp should succeed");
    assert_eq!(
        engine
            .render_frame()
            .expect("top frame")
            .viewport
            .offset_row,
        0
    );
}

#[test]
fn f2_02_identical_scroll_traces_produce_identical_visible_windows() {
    let mut first = WmlEngine::new();
    first
        .load_deck(&scroll_deck(ENGINE_VIEWPORT_ROWS as usize + 12))
        .expect("scroll deck should load");
    let mut second = first.clone();

    for delta in [1, 4, -2, 99, -3] {
        scroll(&mut first, delta).expect("first trace step");
        scroll(&mut second, delta).expect("second trace step");
        assert_eq!(
            first.render_frame().expect("first frame"),
            second.render_frame().expect("second frame")
        );
    }
}

#[test]
fn f2_02_scroll_rejects_stale_frames_without_mutation() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(&scroll_deck(ENGINE_VIEWPORT_ROWS as usize + 2))
        .expect("scroll deck should load");
    let initial = engine.render_frame().expect("initial frame");

    let error = engine
        .handle_input(EngineInputEvent::Scroll {
            frame_id: "stale-frame".to_string(),
            delta_rows: 1,
        })
        .expect_err("stale scroll must reject");

    assert_eq!(error, "Engine input references a stale frame");
    assert_eq!(engine.render_frame().expect("unchanged frame"), initial);
}

#[test]
fn f2_02_card_entry_resets_viewport_focus_and_draft_only_on_success() {
    // Both destinations must be long enough that clamping cannot hide a stale offset.
    let rows = scroll_rows(ENGINE_VIEWPORT_ROWS as usize + 2);
    for (control, is_input) in [
        (r#"<input name="field" value="original"/>"#, true),
        (
            r#"<select name="field">
              <option value="original">One</option>
              <option value="draft">Two</option>
            </select>"#,
            false,
        ),
    ] {
        let content = format!(r#"<p><a href="first.wml">First</a>{control}</p>{rows}"#);
        let deck = format!(
            r##"<wml>
                <card id="home">{content}</card>
                <card id="next">{content}</card>
                <card id="broken" onenterforward="#missing"><p>Broken</p></card>
            </wml>"##
        );
        let mut engine = WmlEngine::new();
        engine.load_deck(&deck).unwrap();
        for destination in ["next", "home"] {
            engine.handle_key("down".into()).unwrap();
            engine.handle_key("enter".into()).unwrap();
            if is_input {
                assert!(engine.set_focused_input_edit_draft("draft".into()));
            } else {
                assert!(engine.move_focused_select_edit(1));
            }
            scroll(&mut engine, 2).unwrap();
            let before = engine.render_frame().unwrap();
            assert_eq!(before.viewport.offset_row, 2);
            assert_eq!(engine.focused_link_index(), 1);

            let error = engine.navigate_to_card("broken".into()).unwrap_err();
            assert_eq!(error, "Card id not found");
            assert_eq!(engine.render_frame().unwrap(), before);
            let draft = engine
                .focused_input_edit_value()
                .or_else(|| engine.focused_select_edit_value());
            assert_eq!(draft.as_deref(), Some("draft"));

            if destination == "next" {
                engine.navigate_to_card(destination.into()).unwrap();
            } else {
                assert!(engine.navigate_back());
            }
            assert_eq!(engine.active_card_id().as_deref(), Ok(destination));
            assert_eq!(engine.render_frame().unwrap().viewport.offset_row, 0);
            assert_eq!(engine.focused_link_index(), 0);
            assert_eq!(engine.focused_input_edit_name(), None);
            assert_eq!(engine.focused_select_edit_name(), None);
            assert_eq!(engine.get_var("field".into()).as_deref(), Some("original"));
        }
        assert!(!engine.navigate_back());
    }
}

#[test]
fn f2_02_visible_hit_regions_are_viewport_relative() {
    let paragraphs = scroll_rows(ENGINE_VIEWPORT_ROWS as usize);
    let deck = format!(
        r##"<wml><card id="home">{paragraphs}<p><a href="#next">Next</a></p></card><card id="next"><p>Done</p></card></wml>"##
    );
    let mut engine = WmlEngine::new();
    engine.load_deck(&deck).expect("link deck should load");

    scroll(&mut engine, 1).expect("scroll should expose link");
    let frame = engine.render_frame().expect("scrolled frame");
    assert_eq!(frame.viewport.offset_row, 1);
    assert_eq!(frame.hit_regions.len(), 1);
    assert_eq!(frame.hit_regions[0].y, ENGINE_VIEWPORT_ROWS - 1);

    engine
        .handle_input(EngineInputEvent::Click {
            frame_id: frame.frame_id,
            x: 0,
            y: ENGINE_VIEWPORT_ROWS - 1,
        })
        .expect("viewport-relative click should activate");
    assert_eq!(engine.active_card_id().as_deref(), Ok("next"));
}
