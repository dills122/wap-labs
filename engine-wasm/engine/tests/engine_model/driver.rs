//! Loads a scenario, sends its steps to the engine, and checks every state that
//! they lead to.

use std::collections::BTreeMap;

use wavenav_engine::{
    EngineAffordance, EngineAffordanceSource, EngineHitRegion, EngineInputEvent, EngineInputKey,
    EnginePresentationFrame, WmlEngine,
};

use crate::deck::{value, Deck};
use crate::model::{Edit, Model, Refused};
use crate::rules::{
    check_accept_matches_ok, check_arrival, check_frame, check_history, check_identity,
    check_model, check_stale, check_step, ensure, focus_index, has_prev_softkey, hidden,
    hidden_item, item_of, max_offset, observe, same, same_lines, trace,
};
use crate::scroll::{check_press, check_sweep, draw, map, position, Map, Page, Press};

pub const URL: &str = "https://example.test/deck.wml";
/// Where `Task::External` leads from there.
pub const AWAY: &str = "https://example.test/away";
pub const MEDIA: &str = "text/vnd.wap.wml";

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

fn columns(cols: u8) -> u32 {
    u32::from(cols % 24) + 8
}

pub fn load_wml(wml: &str, cols: u8) -> Result<WmlEngine, String> {
    let mut engine = WmlEngine::new();
    engine
        .set_viewport_cols(columns(cols).into())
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
    sweep_twice(scenario).map_err(|error| format!("{error}\n{}", scenario.deck.to_wml()))
}

fn sweep_twice(scenario: &Scenario) -> Result<(), String> {
    let mut engine = load(scenario)?;
    let arrival = map(&engine, &draw(&engine)?)?;
    if let Some(model) = Model::new(&scenario.deck) {
        same("what the card says", arrival.page(), model.page())?;
    }
    check_sweep(&engine, &arrival, false, true)?;
    check_sweep(&engine, &arrival, true, false)?;

    for step in scenario.steps.iter().take(6) {
        let frame = check_frame(&engine)?;
        send(*step, &mut engine, &frame, None)?;
    }
    // Keys do something else in an open field.
    engine.cancel_focused_input_edit();
    engine.cancel_focused_select_edit();
    let later = map(&engine, &draw(&engine)?)?;
    check_sweep(&engine, &later, false, false)?;
    check_sweep(&engine, &later, true, false)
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
    let mut run = Run::start(scenario)?;
    let mut log = Log::default();
    for (index, step) in scenario.steps.iter().enumerate() {
        let before = run.frame.clone();
        run.check(*step, seen)
            .map_err(|error| format!("step {index}, {step:?}: {error}"))?;
        log.add(before, &run.engine);
    }
    let Run {
        engine,
        frame,
        model,
        ..
    } = run;
    // The last frame that is different now.
    let old = log.0.iter().rev().find(|(id, _)| *id != frame.frame_id);
    if let Some((old_id, _)) = old {
        check_stale(&engine, &frame, old_id)?;
    }
    if let Some(model) = &model {
        check_history(model, &engine)?;
    }
    Ok((engine, log))
}

/// A scenario on its way: both sides, and what is known about the display.
struct Run<'d> {
    engine: WmlEngine,
    frame: EnginePresentationFrame,
    /// `None` for a wild deck. Only the frame rules are checked then.
    model: Option<Model<'d>>,
    /// The rows of the card, and the card and the text that they were read for. They stay
    /// the same until one of those changes.
    map: Option<(usize, Page, Map)>,
    /// How far the engine has scrolled, which can be past the end of a card that has
    /// become shorter. The frame hides that, until the card is longer again.
    ///
    /// `C5-15`: then the display jumps. It should stay where the frame last showed it, and
    /// `refresh_leaves_the_display_where_it_is` in `scenarios.rs` records that. The fix
    /// removes this field and uses the offset of the frame.
    scrolled_to: u32,
}

impl<'d> Run<'d> {
    fn start(scenario: &'d Scenario) -> Result<Self, String> {
        let engine = load(scenario)?;
        let frame = check_frame(&engine)?;
        check_arrival(&frame)?;
        same("columns", frame.viewport.cols, columns(scenario.cols))?;
        let mut run = Self {
            engine,
            frame,
            model: Model::new(&scenario.deck),
            map: None,
            scrolled_to: 0,
        };
        run.read_card()?;
        if let Some(model) = &run.model {
            check_model(model, &run.engine, &run.frame)?;
        }
        Ok(run)
    }

    /// Compare what is drawn with what the card says now. If the card says something new,
    /// read all of it, and otherwise the part that is on the display.
    fn read_card(&mut self) -> Result<(), String> {
        let Some(model) = &self.model else {
            return Ok(());
        };
        let page = model.page();
        match &self.map {
            Some((card, known, map)) if *card == model.card && *known == page => {
                map.check_window(&self.frame)?;
            }
            _ => {
                let map = map(&self.engine, &self.frame)?;
                same("what the card says", &map.page(), &page)?;
                map.check_window(&self.frame)?;
                self.map = Some((model.card, page, map));
            }
        }
        Ok(())
    }

    /// Send one step and check everything that can be said about it.
    fn check(&mut self, step: Step, seen: &mut Seen) -> Result<(), String> {
        let engine_before = self.engine.clone();
        let model_before = self.model.clone();
        if let Some(model) = &self.model {
            check_accept_matches_ok(&self.engine, &self.frame, model)?;
        }

        let error = send(step, &mut self.engine, &self.frame, self.model.as_mut())?;
        let now = check_frame(&self.engine)?;
        let was = std::mem::replace(&mut self.frame, now);
        check_identity(&was, &self.frame)?;
        check_step(step, &engine_before, &was, &self.engine, &self.frame)?;

        let Some(before) = model_before else {
            return Ok(());
        };
        self.read_card()?;
        let press = self.check_display(step, error.as_deref(), &before, &was)?;
        if let Some(model) = &self.model {
            check_model(model, &self.engine, &self.frame)?;
            let situations = situations(step, error.as_deref(), &before, &was, model);
            for name in press.into_iter().chain(situations) {
                *seen.entry(name).or_default() += 1;
            }
        }
        Ok(())
    }

    /// Whether the display is where the model and the scrolling rules put it. The model
    /// does not know where the rows of a card are, so on a card that scrolls it learns from
    /// the engine where Up and Down went, once the press has been checked.
    fn check_display(
        &mut self,
        step: Step,
        error: Option<&str>,
        before: &Model,
        was: &EnginePresentationFrame,
    ) -> Result<Option<&'static str>, String> {
        let (Some(model), Some((_, _, map))) = (&mut self.model, &self.map) else {
            return Ok(None);
        };
        let now = position(&self.frame);
        let end = max_offset(&self.frame.viewport);
        let from = self.scrolled_to.min(end);
        let in_select = matches!(before.edit, Some(Edit::Select(_)));
        let arrived = model.pushes != before.pushes || model.history.len() != before.history.len();

        let mut situation = None;
        if arrived {
            check_arrival(&self.frame)?;
        } else if matches!(step, Step::Wheel(_)) {
            // `check_step` has compared it.
        } else if matches!(step, Step::Up | Step::Down) && error.is_none() && !in_select {
            let press = check_press(step == Step::Up, map, (focus_index(was), from), now)?;
            if end > 0 {
                model.focus = now.0.unwrap_or(0);
                situation = match press {
                    Press::Focus => Some("key moved focus"),
                    Press::Scroll => Some("key scrolled"),
                    Press::Wrap => Some("key wrapped"),
                    Press::Stop => None,
                };
            }
        } else if let (Some(item), Some(edge)) = (now.0, model.shows) {
            let expected = map.showing(item, edge, from);
            same("offset that shows the item", now.1, expected)?;
            situation = (now.1 != from).then_some("item shown");
        } else {
            // Nothing else scrolls, so the engine still remembers what it did.
            return same("offset", now.1, from).map(|()| None);
        }
        self.scrolled_to = now.1;
        Ok(situation)
    }
}

/// What a step was an example of. `engine_follows_the_model` checks that each of these
/// comes up.
fn situations(
    step: Step,
    error: Option<&str>,
    before: &Model,
    was: &EnginePresentationFrame,
    after: &Model,
) -> impl Iterator<Item = &'static str> {
    let done = error.is_none();
    let refused = error.is_some_and(|error| error.contains("rejected"));
    let hidden = hidden(was);
    let softkey = match step {
        Step::Softkey(nth) => softkey(was, nth),
        _ => None,
    };
    let by_ok = step == Step::Ok && !hidden && before.task_of_ok().is_some();
    let by_softkey = softkey.is_some_and(|action| action.do_type.as_deref() == Some("accept"));
    let leaves = !by_ok && !by_softkey && step != Step::Close;
    let timer = match (step, before.timer_ms) {
        (Step::Tick(ms), Some(left)) => left <= ms.into() && before.timer_has_task(),
        _ => false,
    };
    let back = step == Step::Back && !has_prev_softkey(before);
    [
        ("OK accept done", by_ok && done),
        ("OK accept refused", by_ok && refused),
        ("OK on a hidden item", step == Step::Ok && hidden),
        ("softkey accept done", by_softkey && done),
        ("softkey accept refused", by_softkey && refused),
        ("leaving a field refused", leaves && refused),
        (
            "template softkey",
            softkey.is_some_and(|action| action.source == EngineAffordanceSource::TemplateDo),
        ),
        ("Up", step == Step::Up),
        ("Down", step == Step::Down),
        (
            "click",
            matches!(step, Step::Click(_)) && !was.hit_regions.is_empty(),
        ),
        (
            "wheel",
            matches!(step, Step::Wheel(_)) && max_offset(&was.viewport) > 0,
        ),
        ("opened", step == Step::Open && after.edit.is_some()),
        ("closed", step == Step::Close && before.edit.is_some()),
        ("cancelled", step == Step::Cancel && before.edit.is_some()),
        (
            "typed",
            matches!(step, Step::Type(_)) && matches!(before.edit, Some(Edit::Input(_))),
        ),
        (
            "picked",
            matches!(step, Step::Pick(_)) && matches!(before.edit, Some(Edit::Select(_))),
        ),
        ("timer ran its task", timer),
        ("Back", back && !before.history.is_empty()),
        ("Back with no history", back && before.history.is_empty()),
        ("missing card", error == Some("Card id not found")),
        ("external request", after.external),
        ("another width", was.viewport.cols != 20),
    ]
    .into_iter()
    .filter(|(_, holds)| *holds)
    .map(|(name, _)| name)
    .chain(after.parts())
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
            let in_select = matches!(model.edit, Some(Edit::Select(_)));
            let failure = model.failure.take();
            let answer = predict(step, model, engine, frame)?;
            // Every input clears the last failure, unless it finds nothing to act on.
            let needs_something = matches!(
                step,
                Step::Softkey(_) | Step::Click(_) | Step::Type(_) | Step::Pick(_)
            );
            let finds_nothing = needs_something && answer == Ok(false);
            // `C5-16`: the contract says that editing or cancelling clears it too. In a
            // select that is not so today. `editing_a_select_clears_the_failure` in
            // `scenarios.rs` records that.
            let edits_select = in_select && matches!(step, Step::Pick(_) | Step::Cancel);
            if finds_nothing || edits_select {
                model.failure = failure;
            }
            Some(answer)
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
        let expected = expected.map_err(|refused| refused.message());
        ensure(result == expected, || {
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
            return Ok(if engine.focused_select_edit_value().is_some() {
                engine.cancel_focused_select_edit()
            } else {
                engine.cancel_focused_input_edit()
            })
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
                    let offered = softkeys
                        .find(|offered| offered.name == *name)
                        .ok_or("the model does not have this softkey")?;
                    model.softkey(offered.softkey)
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
                let item = item_of(&region.action_id)?;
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
        Step::Cancel => return Ok(Ok(model.cancel())),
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
    Ok(!hidden_item(&frame, &format!("focus:{item}")))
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
