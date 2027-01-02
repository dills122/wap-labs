//! Loads a scenario, sends its steps to the engine, and checks every state that
//! they lead to.

use std::collections::BTreeMap;

use wavenav_engine::{EngineInputEvent, EngineInputKey, EnginePresentationFrame, WmlEngine};

use crate::deck::{value, Deck};
use crate::rules::{
    check_arrival, check_frame, check_stale, check_step, ensure, hidden, same_lines, trace,
};

const URL: &str = "https://example.test/deck.wml";
const MEDIA: &str = "text/vnd.wap.wml";

/// A deck, a display width, and what the user and the clock do.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Scenario {
    pub deck: Deck,
    /// 0 to 23 stand for 8 to 31 columns.
    pub cols: u8,
    pub steps: Vec<Step>,
}

/// Each step is a call that a host can make. All are possible in any state: a
/// number is taken modulo what the current frame offers, and a step with nothing to
/// act on does nothing.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Step {
    Up,
    Down,
    Ok,
    Back,
    /// The nth action of the frame, not counting its focused item.
    Softkey(u8),
    /// The nth hit region of the frame.
    Click(u8),
    /// Rows, down if positive.
    Wheel(i8),
    /// Edit the focused field or select.
    Open,
    /// Replace the draft with a value.
    Type(u8),
    Close,
    Cancel,
    /// Move the choice of the open select.
    Pick(i8),
    /// Milliseconds.
    Tick(u16),
}

/// How often each situation came up.
pub type Seen = BTreeMap<&'static str, u32>;

pub fn load(scenario: &Scenario) -> Result<WmlEngine, String> {
    let mut engine = WmlEngine::new();
    engine
        .set_viewport_cols(u64::from(scenario.cols % 24) + 8)
        .map_err(|error| error.to_string())?;
    engine.load_deck_context(&scenario.deck.to_wml(), URL, MEDIA, None)?;
    Ok(engine)
}

/// Check everything that is known about a scenario. The error holds the WML.
pub fn run(scenario: &Scenario, seen: &mut Seen) -> Result<(), String> {
    run_twice(scenario, seen).map_err(|error| format!("{error}\n{}", scenario.deck.to_wml()))
}

fn run_twice(scenario: &Scenario, seen: &mut Seen) -> Result<(), String> {
    let (engine, frame_ids) = run_checked(scenario, seen)?;

    let mut replay = load(scenario)?;
    let mut replayed_ids = Vec::new();
    for step in &scenario.steps {
        let frame = replay.render_frame().map_err(|error| error.to_string())?;
        send(*step, &mut replay, &frame)?;
        replayed_ids.push(frame.frame_id);
    }
    same_lines("frames of a second run", replayed_ids, frame_ids)?;
    same_lines("trace of a second run", trace(&replay), trace(&engine))
}

/// The engine after the last step, and the frame that each step started from.
fn run_checked(scenario: &Scenario, _seen: &mut Seen) -> Result<(WmlEngine, Vec<String>), String> {
    let mut engine = load(scenario)?;
    let mut frame = check_frame(&engine)?;
    check_arrival(&frame)?;

    let mut frame_ids = Vec::new();
    for (index, step) in scenario.steps.iter().enumerate() {
        let before = engine.clone();
        let mut check = || {
            send(*step, &mut engine, &frame)?;
            let now = check_frame(&engine)?;
            check_step(*step, &before, &frame, &engine, &now)?;
            Ok(now)
        };
        let now = check().map_err(|error: String| format!("step {index}, {step:?}: {error}"))?;
        frame_ids.push(frame.frame_id);
        frame = now;
    }
    check_stale(&engine, &frame)?;
    Ok((engine, frame_ids))
}

/// Send one step, and return the engine's own error if it refused it. Any other
/// error is a broken rule.
fn send(
    step: Step,
    engine: &mut WmlEngine,
    frame: &EnginePresentationFrame,
) -> Result<Option<String>, String> {
    // Task 8 removes this. Key scrolling changes what these do.
    if matches!(step, Step::Ok | Step::Open) && hidden(frame) {
        return Ok(None);
    }
    let result = match step {
        Step::Up => press(engine, EngineInputKey::Up),
        Step::Down => press(engine, EngineInputKey::Down),
        Step::Ok => press(engine, EngineInputKey::Enter),
        Step::Back => {
            engine.navigate_back();
            Ok(())
        }
        Step::Softkey(nth) => {
            let softkeys: Vec<_> = frame
                .affordances
                .iter()
                .filter(|action| !action.action_id.starts_with("focus:"))
                .collect();
            let Some(action) = pick(&softkeys, nth) else {
                return Ok(None);
            };
            let event = EngineInputEvent::ActivateAction {
                frame_id: frame.frame_id.clone(),
                action_id: action.action_id.clone(),
            };
            dispatch(engine, event)
        }
        Step::Click(nth) => {
            let Some(region) = pick(&frame.hit_regions, nth) else {
                return Ok(None);
            };
            let event = EngineInputEvent::Click {
                frame_id: frame.frame_id.clone(),
                x: region.x,
                y: region.y,
            };
            dispatch(engine, event)
        }
        Step::Wheel(delta) => {
            let event = EngineInputEvent::Scroll {
                frame_id: frame.frame_id.clone(),
                delta_rows: delta.into(),
            };
            dispatch(engine, event)
        }
        Step::Open => engine
            .begin_focused_input_edit()
            .and_then(|_| engine.begin_focused_select_edit())
            .map(drop),
        Step::Type(index) => {
            engine.set_focused_input_edit_draft(value(index).to_string());
            Ok(())
        }
        Step::Close => engine
            .commit_focused_input_edit()
            .and_then(|_| engine.commit_focused_select_edit())
            .map(drop),
        Step::Cancel => {
            engine.cancel_focused_input_edit();
            engine.cancel_focused_select_edit();
            Ok(())
        }
        Step::Pick(delta) => {
            engine.move_focused_select_edit(delta.into());
            Ok(())
        }
        Step::Tick(ms) => engine.advance_time_ms(ms.into()),
    };
    // The engine catches its own panics, and reports them in one of these two ways.
    let error = result.err();
    let panicked = error.as_ref().is_some_and(|error| error.contains("panic"))
        || engine
            .trace_entries()
            .iter()
            .any(|entry| entry.kind == "ENGINE_PANIC_CONTAINED");
    ensure(!panicked, || "the engine panicked".to_string())?;
    Ok(error)
}

fn pick<T>(list: &[T], nth: u8) -> Option<&T> {
    list.get(usize::from(nth).checked_rem(list.len())?)
}

fn press(engine: &mut WmlEngine, key: EngineInputKey) -> Result<(), String> {
    dispatch(engine, EngineInputEvent::Key { key })
}

/// The one place where input enters the engine.
pub fn dispatch(engine: &mut WmlEngine, event: EngineInputEvent) -> Result<(), String> {
    engine.handle_input(event)
}
