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
    check_step, ensure, focus_index, has_prev_softkey, hidden, item_of, max_offset, observe, same,
    same_lines, trace,
};
use crate::scroll::{check_press, check_shown, check_sweep, map, position, Press};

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

/// Hold Up and Down on arrival, and again after a few steps.
pub fn sweep(scenario: &Scenario) -> Result<(), String> {
    let mut engine = load(scenario)?;
    let sweep = |engine: &WmlEngine, fresh: bool| {
        check_sweep(engine, false, fresh)?;
        check_sweep(engine, true, false)
    };
    let mut check = || {
        sweep(&engine, true)?;
        for step in scenario.steps.iter().take(6) {
            let frame = check_frame(&engine)?;
            send(*step, &mut engine, &frame, None)?;
        }
        // Keys do something else in an open field.
        engine.cancel_focused_input_edit();
        engine.cancel_focused_select_edit();
        sweep(&engine, false)
    };
    check().map_err(|error: String| format!("{error}\n{}", scenario.deck.to_wml()))
}

/// What every run of a scenario must repeat: the frame before each step and the trace of
/// the step.
#[derive(Debug, Default, PartialEq)]
struct Log(Vec<(String, Vec<String>)>);

impl Log {
    fn add(&mut self, before: EnginePresentationFrame, engine: &WmlEngine) {
        self.0.push((before.frame_id, trace(engine)));
    }
}

fn run_twice(scenario: &Scenario, seen: &mut Seen) -> Result<(), String> {
    let (engine, log) = run_checked(scenario, seen)?;

    let mut replay = load(scenario)?;
    let mut replay_log = Log::default();
    for step in &scenario.steps {
        let frame = replay.render_frame().map_err(|error| error.to_string())?;
        send(*step, &mut replay, &frame, None)?;
        replay_log.add(frame, &replay);
    }
    same_lines("second run", replay_log, log)?;
    same_lines("end of a second run", observe(&replay)?, observe(&engine)?)
}

fn run_checked(scenario: &Scenario, seen: &mut Seen) -> Result<(WmlEngine, Log), String> {
    let mut engine = load(scenario)?;
    let mut frame = check_frame(&engine)?;
    check_arrival(&frame)?;
    let mut model = Model::new(&scenario.deck);
    if let Some(model) = &model {
        check_model(model, &engine, &frame)?;
    }

    let mut log = Log::default();
    for (index, step) in scenario.steps.iter().enumerate() {
        let now = check_one(*step, &mut engine, &frame, model.as_mut(), seen)
            .map_err(|error| format!("step {index}, {step:?}: {error}"))?;
        log.add(frame, &engine);
        frame = now;
    }
    check_stale(&engine, &frame)?;
    if let Some(model) = &model {
        check_history(model, &engine)?;
    }
    Ok((engine, log))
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
        let press = check_display(step, error.as_deref(), &before, was, model, engine, &now)?;
        check_model(model, engine, &now)?;
        let situation = situation(step, &before, was, error.as_deref());
        for name in press.into_iter().chain(situation) {
            *seen.entry(name).or_default() += 1;
        }
    }
    Ok(now)
}

/// Whether the display is where the model and the scrolling rules put it. The model
/// does not know where the rows of a card are, so on a card that scrolls it learns from
/// the engine where Up and Down went, once the press has been checked.
fn check_display(
    step: Step,
    error: Option<&str>,
    before: &Model,
    was: &EnginePresentationFrame,
    model: &mut Model,
    engine: &WmlEngine,
    now: &EnginePresentationFrame,
) -> Result<Option<&'static str>, String> {
    if model.pushes != before.pushes || model.history.len() != before.history.len() {
        check_arrival(now)?;
        return Ok(None);
    }
    let end = max_offset(&now.viewport);
    if end == 0 || matches!(step, Step::Wheel(_)) {
        return Ok(None);
    }
    // A commit or a shorter draft can leave less of the card to scroll.
    let from = (focus_index(was), was.viewport.offset_row.min(end));
    let to = position(now);
    let in_select = matches!(before.edit, Some(Edit::Select(_)));
    if matches!(step, Step::Up | Step::Down) && error.is_none() && !in_select {
        let press = check_press(step == Step::Up, &map(engine)?, from, to)?;
        model.focus = to.0.unwrap_or(0);
        return Ok(match press {
            Press::Focus => Some("key moved focus"),
            Press::Scroll => Some("key scrolled"),
            Press::Wrap => Some("key wrapped"),
            Press::Stop => None,
        });
    }
    if let (Some(item), Some(edge)) = (to.0, model.shows) {
        let map = map(engine)?;
        if check_shown(&map, item, edge, from.1).is_err() {
            check_shown(&map, item, edge, to.1)?;
            return Ok(Some("item shown"));
        }
    }
    same("offset", to.1, from.1).map(|()| None)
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
        Step::Ok => before.task_of_ok().is_some(),
        Step::Softkey(nth) => softkey(was, nth)?.do_type.as_deref() == Some("accept"),
        _ => false,
    };
    Some(match step {
        Step::Ok if hidden(was) => "OK on a hidden item",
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
    model: Option<&mut Model>,
) -> Result<Option<String>, String> {
    // The host has taken the last request and read the trace. What is there afterwards
    // is new.
    engine.clear_external_navigation_intent();
    engine.clear_trace_entries();
    let expected = match model {
        Some(model) => {
            model.external = false;
            model.shows = None;
            Some(predict(step, model, engine, frame)?)
        }
        None => None,
    };
    let result = call(step, engine, frame);
    // The engine catches its own panics, and reports them in one of these two ways.
    let panicked = matches!(&result, Err(error) if error.contains("panic"))
        || engine
            .trace_entries()
            .iter()
            .any(|entry| entry.kind == "ENGINE_PANIC_CONTAINED");
    ensure(!panicked, || "the engine panicked".to_string())?;
    if let Some(expected) = expected {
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

/// What [`call`] should answer. The engine is only asked where things are.
fn predict(
    step: Step,
    model: &mut Model,
    engine: &WmlEngine,
    frame: &EnginePresentationFrame,
) -> Result<Result<bool, Refused>, String> {
    let on_display = !hidden(frame);
    let outcome = match step {
        Step::Up => model.up_or_down(-1),
        Step::Down => model.up_or_down(1),
        Step::Ok => model.ok(on_display),
        Step::Softkey(nth) => match softkey(frame, nth) {
            Some(action) => match &action.do_name {
                Some(name) => {
                    let mut softkeys = model.softkeys().into_iter();
                    let (_, kind, task) = softkeys
                        .find(|(offered, ..)| offered == name)
                        .ok_or("the model does not have this softkey")?;
                    model.softkey(kind, task)
                }
                // The only action without a name is the engine's own Back.
                None => {
                    model.back();
                    Ok(())
                }
            },
            None => return Ok(Ok(false)),
        },
        Step::Click(nth) => match region(frame, nth) {
            Some(region) => {
                let item = item_of(region)?;
                // A click on the focused item closes nothing first.
                let on_display = item == model.focus || item_is_shown_after_commit(engine, item)?;
                model.click(item, on_display)
            }
            None => return Ok(Ok(false)),
        },
        Step::Back => return Ok(Ok(model.back())),
        Step::Tick(ms) => model.tick(ms.into()),
        Step::Wheel(_) => Ok(()),
        Step::Open => return Ok(Ok(model.open(on_display))),
        Step::Type(index) => return Ok(Ok(model.type_text(value(index)))),
        // `C5-10`: this commits a select or field that is off the display, and so does a
        // click on another item. `a_hidden_edit_is_shown_before_it_is_committed` records
        // that.
        Step::Close => {
            let open = model.edit.is_some();
            return Ok(model.commit().map(|()| open));
        }
        Step::Cancel => return Ok(Ok(model.edit.take().is_some())),
        Step::Pick(delta) => return Ok(Ok(model.pick(delta.into()))),
    };
    Ok(outcome.map(|()| true))
}

/// Closing the open field can change the text above an item, and push it off the
/// display.
fn item_is_shown_after_commit(engine: &WmlEngine, item: usize) -> Result<bool, String> {
    let mut copy = engine.clone();
    // Whether it works is for the model to say.
    let _ = copy.commit_focused_input_edit();
    let _ = copy.commit_focused_select_edit();
    let frame = copy.render_frame().map_err(|error| error.to_string())?;
    let items: Result<Vec<_>, _> = frame.hit_regions.iter().map(item_of).collect();
    Ok(items?.contains(&item))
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
