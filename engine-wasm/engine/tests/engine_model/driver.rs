//! Loads a scenario, sends its steps to the engine, and checks every state that
//! they lead to.

use std::collections::BTreeMap;

use wavenav_engine::{
    EngineAffordance, EngineHitRegion, EngineInputEvent, EngineInputKey, EnginePresentationFrame,
    WmlEngine,
};

use crate::deck::{value, Deck};
use crate::model::{Edit, Model, Refused};
use crate::rules::{
    check_accept_matches_ok, check_arrival, check_frame, check_history, check_model, check_stale,
    check_step, ensure, focus_index, has_prev_softkey, hidden, max_offset, observe, same_lines,
    trace,
};

const URL: &str = "https://example.test/deck.wml";
/// Where `Task::External` leads from there.
pub const AWAY: &str = "https://example.test/away";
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
    load_wml(&scenario.deck.to_wml(), scenario.cols)
}

pub fn load_wml(wml: &str, cols: u8) -> Result<WmlEngine, String> {
    let mut engine = WmlEngine::new();
    engine
        .set_viewport_cols(u64::from(cols % 24) + 8)
        .map_err(|error| error.to_string())?;
    #[cfg(not(target_arch = "wasm32"))]
    engine.load_deck_context(wml, URL, MEDIA, None)?;
    #[cfg(target_arch = "wasm32")]
    engine
        .load_deck_context_wasm(wml, URL, MEDIA, None, None)
        .map_err(js_error)?;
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
        send(*step, &mut replay, &frame, None)?;
        replayed_ids.push(frame.frame_id);
    }
    same_lines("frames of a second run", replayed_ids, frame_ids)?;
    same_lines("end of a second run", observe(&replay)?, observe(&engine)?)?;
    same_lines("trace of a second run", trace(&replay), trace(&engine))
}

/// The engine after the last step, and the frame that each step started from.
fn run_checked(scenario: &Scenario, seen: &mut Seen) -> Result<(WmlEngine, Vec<String>), String> {
    let mut engine = load(scenario)?;
    let mut frame = check_frame(&engine)?;
    check_arrival(&frame)?;
    let mut model = Model::new(&scenario.deck);
    if let Some(model) = &model {
        check_model(model, &engine, &frame)?;
    }

    let mut frame_ids = Vec::new();
    for (index, step) in scenario.steps.iter().enumerate() {
        let now = check_one(*step, &mut engine, &frame, model.as_mut(), seen)
            .map_err(|error| format!("step {index}, {step:?}: {error}"))?;
        frame_ids.push(frame.frame_id);
        frame = now;
    }
    check_stale(&engine, &frame)?;
    if let Some(model) = &model {
        check_history(model, &engine)?;
    }
    Ok((engine, frame_ids))
}

/// Send one step, and return the frame after it.
fn check_one(
    step: Step,
    engine: &mut WmlEngine,
    was: &EnginePresentationFrame,
    mut model: Option<&mut Model>,
    seen: &mut Seen,
) -> Result<EnginePresentationFrame, String> {
    let engine_before = engine.clone();
    let model_before = model.as_deref().cloned();
    if let Some(model) = &model_before {
        check_accept_matches_ok(engine, was, model)?;
    }

    let error = send(step, engine, was, model.as_deref_mut())?;
    let now = check_frame(engine)?;
    check_step(step, &engine_before, was, engine, &now)?;

    if let (Some(model), Some(before)) = (model, model_before) {
        let moved_focus = matches!(step, Step::Up | Step::Down)
            && error.is_none()
            && !matches!(before.edit, Some(Edit::Select(_)));
        if moved_focus && max_offset(&now.viewport) > 0 {
            model.focus = focus_index(&now).unwrap_or(0);
        }
        check_model(model, engine, &now)?;
        if let Some(situation) = situation(step, &before, was, error.as_deref()) {
            *seen.entry(situation).or_default() += 1;
        }
    }
    Ok(now)
}

/// What a step was an example of, if anything in particular. `engine_follows_the_model`
/// checks that each of these comes up.
fn situation(
    step: Step,
    before: &Model,
    was: &EnginePresentationFrame,
    error: Option<&str>,
) -> Option<&'static str> {
    let refused = error.is_some_and(|error| error.contains("rejected"));
    let done = error.is_none();
    let accept = match step {
        Step::Ok => !hidden(was) && before.task_of_ok().is_some(),
        Step::Softkey(nth) => softkey(was, nth)?.do_type.as_deref() == Some("accept"),
        _ => false,
    };
    Some(match step {
        Step::Ok if accept && done => "OK accept done",
        Step::Ok if accept && refused => "OK accept refused",
        Step::Softkey(_) if accept && done => "softkey accept done",
        Step::Softkey(_) if accept && refused => "softkey accept refused",
        Step::Up | Step::Down | Step::Click(_) | Step::Softkey(_) | Step::Tick(_) if refused => {
            "leaving a field refused"
        }
        Step::Type(_) if matches!(before.edit, Some(Edit::Input(_))) => "typed",
        Step::Pick(_) if matches!(before.edit, Some(Edit::Select(_))) => "picked",
        Step::Tick(ms) if before.timer_ms.is_some_and(|left| left <= ms.into()) => "timer fired",
        Step::Back if has_prev_softkey(before) => return None,
        Step::Back if before.history.is_empty() => "Back with no history",
        Step::Back => "Back",
        _ => return None,
    })
}

/// Send one step to both sides, and return the engine's own error if it refused the
/// step. Any other error is a broken rule.
fn send(
    step: Step,
    engine: &mut WmlEngine,
    frame: &EnginePresentationFrame,
    mut model: Option<&mut Model>,
) -> Result<Option<String>, String> {
    // The host has taken the last request. What is there afterwards is new.
    engine.clear_external_navigation_intent();
    if let Some(model) = &mut model {
        model.external = false;
    }
    // Task 8 removes this. Key scrolling changes what these do.
    if matches!(step, Step::Ok | Step::Open) && hidden(frame) {
        return Ok(None);
    }
    let result = call(step, engine, frame);
    // The engine catches its own panics, and reports them in one of these two ways.
    let panicked = matches!(&result, Err(error) if error.contains("panic"))
        || engine
            .trace_entries()
            .iter()
            .any(|entry| entry.kind == "ENGINE_PANIC_CONTAINED");
    ensure(!panicked, || "the engine panicked".to_string())?;
    if let Some(model) = model {
        let expected = predict(step, model, frame);
        ensure(result.as_ref().ok() == expected.as_ref().ok(), || {
            format!("the engine said {result:?}, and the model {expected:?}")
        })?;
    }
    Ok(result.err())
}

/// What the engine answers. `true` where the call has no answer but success, and
/// `false` if there was nothing to send.
fn call(
    step: Step,
    engine: &mut WmlEngine,
    frame: &EnginePresentationFrame,
) -> Result<bool, String> {
    let frame_id = frame.frame_id.clone();
    let event = match step {
        Step::Up => EngineInputEvent::Key {
            key: EngineInputKey::Up,
        },
        Step::Down => EngineInputEvent::Key {
            key: EngineInputKey::Down,
        },
        Step::Ok => EngineInputEvent::Key {
            key: EngineInputKey::Enter,
        },
        Step::Softkey(nth) => match softkey(frame, nth) {
            Some(action) => EngineInputEvent::ActivateAction {
                frame_id,
                action_id: action.action_id.clone(),
            },
            None => return Ok(false),
        },
        Step::Click(nth) => match region(frame, nth) {
            Some(&EngineHitRegion { x, y, .. }) => EngineInputEvent::Click { frame_id, x, y },
            None => return Ok(false),
        },
        Step::Wheel(delta) => EngineInputEvent::Scroll {
            frame_id,
            delta_rows: delta.into(),
        },
        Step::Back => return Ok(engine.navigate_back()),
        Step::Open => {
            return Ok(engine.begin_focused_input_edit()? || engine.begin_focused_select_edit()?)
        }
        Step::Type(index) => {
            return Ok(engine.set_focused_input_edit_draft(value(index).to_string()))
        }
        Step::Close => {
            return Ok(engine.commit_focused_input_edit()? || engine.commit_focused_select_edit()?)
        }
        Step::Cancel => {
            return Ok(engine.cancel_focused_input_edit() || engine.cancel_focused_select_edit())
        }
        Step::Pick(delta) => return Ok(engine.move_focused_select_edit(delta.into())),
        Step::Tick(ms) => return engine.advance_time_ms(ms.into()).map(|()| true),
    };
    dispatch(engine, event).map(|()| true)
}

/// What [`call`] should answer.
fn predict(
    step: Step,
    model: &mut Model,
    frame: &EnginePresentationFrame,
) -> Result<bool, Refused> {
    let outcome = match step {
        Step::Up => model.up_or_down(-1),
        Step::Down => model.up_or_down(1),
        Step::Ok => model.ok(),
        Step::Softkey(nth) => match softkey(frame, nth) {
            Some(action) => match &action.do_name {
                Some(name) => {
                    let mut softkeys = model.softkeys().into_iter();
                    let (_, kind, task) = softkeys
                        .find(|(offered, ..)| offered == name)
                        .expect("check_model compares them");
                    model.softkey(kind, task)
                }
                // The only action without a name is the engine's own Back.
                None => {
                    model.back();
                    Ok(())
                }
            },
            None => return Ok(false),
        },
        Step::Click(nth) => match region(frame, nth) {
            Some(region) => {
                let item = region.action_id.strip_prefix("focus:");
                let item = item.and_then(|item| item.parse().ok());
                model.click(item.expect("a region belongs to an item"))
            }
            None => return Ok(false),
        },
        Step::Back => return Ok(model.back()),
        Step::Tick(ms) => model.tick(ms.into()),
        Step::Wheel(_) => Ok(()),
        Step::Open => return Ok(model.open()),
        Step::Type(index) => return Ok(model.type_text(value(index))),
        // `C5-10`: this commits a select or field that is off the display, and so does a
        // click on another item. `a_hidden_edit_is_shown_before_it_is_committed` records
        // that.
        Step::Close => {
            let open = model.edit.is_some();
            return model.commit().map(|()| open);
        }
        Step::Cancel => return Ok(model.edit.take().is_some()),
        Step::Pick(delta) => return Ok(model.pick(delta.into())),
    };
    outcome.map(|()| true)
}

fn softkey(frame: &EnginePresentationFrame, nth: u8) -> Option<&EngineAffordance> {
    let softkeys: Vec<_> = frame
        .affordances
        .iter()
        .filter(|action| !action.action_id.starts_with("focus:"))
        .collect();
    pick(&softkeys, nth).copied()
}

fn region(frame: &EnginePresentationFrame, nth: u8) -> Option<&EngineHitRegion> {
    pick(&frame.hit_regions, nth)
}

fn pick<T>(list: &[T], nth: u8) -> Option<&T> {
    list.get(usize::from(nth).checked_rem(list.len())?)
}

/// The one place where input events enter the engine.
#[cfg(not(target_arch = "wasm32"))]
pub fn dispatch(engine: &mut WmlEngine, event: EngineInputEvent) -> Result<(), String> {
    engine.handle_input(event)
}

/// The same, as JavaScript sends them.
#[cfg(target_arch = "wasm32")]
pub fn dispatch(engine: &mut WmlEngine, event: EngineInputEvent) -> Result<(), String> {
    let event = serde_wasm_bindgen::to_value(&event).map_err(|error| error.to_string())?;
    engine.handle_input_wasm(event).map_err(js_error)
}

#[cfg(target_arch = "wasm32")]
fn js_error(error: wasm_bindgen::JsValue) -> String {
    error.as_string().unwrap_or_else(|| format!("{error:?}"))
}
