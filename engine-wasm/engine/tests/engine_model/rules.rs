//! What must hold after any input, whatever the deck. Each check says what it
//! found, and the driver adds the step and the deck.

use std::collections::HashSet;
use std::fmt::Debug;

use wavenav_engine::{
    EngineAffordance, EngineAffordanceSource, EngineControlAssociation, EngineFocusTargetKind,
    EngineFrameSegment, EngineHitRegion, EngineInputEvent, EngineInputKey, EnginePresentationFrame,
    EngineSelectionState, EngineViewport, ScriptNavigationMethodLiteral,
    ScriptNavigationRequestIntentLiteral, ScriptNavigationRequestPolicyLiteral, WmlEngine,
};

use crate::deck::{option_value, select_var, var, SoftkeyKind, VARS};
use crate::driver::{dispatch, Step, AWAY, MEDIA, URL};
use crate::model::{Edit, Item, Model};

pub fn ensure(holds: bool, message: impl FnOnce() -> String) -> Result<(), String> {
    if holds {
        Ok(())
    } else {
        Err(message())
    }
}

pub fn same<T: Debug + PartialEq>(what: &str, found: T, expected: T) -> Result<(), String> {
    ensure(found == expected, || {
        format!("{what}: found {found:?}, expected {expected:?}")
    })
}

/// Like [`same`], for values too long to print. Names the first line that differs,
/// except the frame id, which differs whenever anything does.
pub fn same_lines<T: Debug + PartialEq>(what: &str, found: T, expected: T) -> Result<(), String> {
    ensure(found == expected, || {
        let (found, expected) = (format!("{found:#?}"), format!("{expected:#?}"));
        let differs = found
            .lines()
            .zip(expected.lines())
            .find(|(a, b)| a != b && !a.contains("frame_id"));
        let (found, expected) = differs.unwrap_or(("more or less", "the other"));
        format!(
            "{what}: found {}, expected {}",
            found.trim(),
            expected.trim()
        )
    })
}

/// What a host can read, apart from the trace and the failure code.
#[derive(Debug, PartialEq)]
pub struct Observed {
    frame: EnginePresentationFrame,
    vars: Vec<Option<String>>,
    draft: Option<String>,
    choice: Option<String>,
    request: Option<String>,
    pushes: u32,
    timer_ms: Option<u32>,
}

pub fn observe(engine: &WmlEngine) -> Result<Observed, String> {
    Ok(Observed {
        frame: engine.render_frame().map_err(|error| error.to_string())?,
        vars: all_vars().map(|name| engine.get_var(name)).collect(),
        draft: engine.focused_input_edit_value(),
        choice: engine.focused_select_edit_value(),
        request: engine.external_navigation_intent(),
        pushes: engine.history_push_sequence(),
        timer_ms: engine.next_timer_wakeup_ms(),
    })
}

/// Every variable that a generated deck can set. A card has at most 20 selects.
pub fn all_vars() -> impl Iterator<Item = String> {
    (0..VARS)
        .map(var)
        .chain((0..20).map(|nth| select_var(0, nth)))
}

/// One line per entry. The entries themselves cannot be compared.
pub fn trace(engine: &WmlEngine) -> Vec<String> {
    let entries = engine.trace_entries();
    entries.iter().map(|entry| format!("{entry:?}")).collect()
}

/// Whether an item has focus and none of its rows is on the display.
pub fn hidden(frame: &EnginePresentationFrame) -> bool {
    let focus = frame.focus.as_ref();
    focus.is_some_and(|focus| hidden_item(frame, &focus.focus_id))
}

pub fn hidden_item(frame: &EnginePresentationFrame, id: &str) -> bool {
    !frame
        .hit_regions
        .iter()
        .any(|region| region.action_id == id)
}

pub fn focus_index(frame: &EnginePresentationFrame) -> Option<usize> {
    frame.focus.as_ref().map(|focus| focus.index as usize)
}

/// The item that `focus:1` and the like stand for.
pub fn item_of(id: &str) -> Result<usize, String> {
    let item = id.strip_prefix("focus:");
    item.and_then(|item| item.parse().ok())
        .ok_or_else(|| format!("{id} is not the id of an item"))
}

/// How far the card can be scrolled. Zero if it fits.
pub fn max_offset(viewport: &EngineViewport) -> u32 {
    viewport.content_rows.saturating_sub(viewport.rows)
}

/// Invariants 3 to 6, and the second half of 1: any state can be drawn.
pub fn check_frame(engine: &WmlEngine) -> Result<EnginePresentationFrame, String> {
    let frame = engine.render_frame().map_err(|error| error.to_string())?;
    #[cfg(target_arch = "wasm32")]
    check_frame_for_js(engine, &frame)?;
    let view = &frame.viewport;

    ensure(
        frame
            .rows
            .windows(2)
            .all(|pair| pair[0].index < pair[1].index)
            && frame.rows.iter().all(|row| row.index < view.rows),
        || {
            let rows: Vec<_> = frame.rows.iter().map(|row| row.index).collect();
            format!("rows {rows:?} on a display of {}", view.rows)
        },
    )?;
    for region in &frame.hit_regions {
        ensure(
            region.y + region.height <= view.rows && region.x + region.width <= view.cols,
            || format!("{region:?} is outside {view:?}"),
        )?;
    }
    ensure(view.offset_row <= max_offset(view), || {
        format!("{view:?} is past the end of the card")
    })?;

    let focus_id = frame.focus.as_ref().map(|focus| focus.focus_id.as_str());
    let mut regions = Vec::new();
    for row in &frame.rows {
        for segment in &row.segments {
            if let EngineFrameSegment::Focusable {
                x,
                text,
                focus_id: id,
                target_kind,
                focused,
            } = segment
            {
                ensure(*focused == (Some(id.as_str()) == focus_id), || {
                    format!("focus is {focus_id:?}, but {segment:?}")
                })?;
                regions.push(EngineHitRegion {
                    x: *x,
                    y: row.index,
                    width: text.chars().count() as u32,
                    height: 1,
                    action_id: id.clone(),
                    target_kind: *target_kind,
                });
            }
        }
    }
    same_lines("where items can be clicked", &frame.hit_regions, &regions)?;
    let item_actions: Vec<_> = frame
        .affordances
        .iter()
        .map(|action| action.action_id.as_str())
        .filter(|id| id.starts_with("focus:"))
        .collect();
    same(
        "actions of the focused item",
        item_actions,
        Vec::from_iter(focus_id),
    )?;
    ensure(focus_id.is_some() || frame.hit_regions.is_empty(), || {
        "the card has an item, and none has focus".to_string()
    })?;

    let mut ids = HashSet::new();
    for action in &frame.affordances {
        ensure(ids.insert(&action.action_id), || {
            format!("two actions are called {}", action.action_id)
        })?;
    }
    Ok(frame)
}

/// Invariant 31: JavaScript receives the frame that Rust drew.
#[cfg(target_arch = "wasm32")]
fn check_frame_for_js(engine: &WmlEngine, frame: &EnginePresentationFrame) -> Result<(), String> {
    let received = engine
        .render_frame_wasm()
        .map_err(|error| format!("{error:?}"))?;
    let received: serde_json::Value =
        serde_wasm_bindgen::from_value(received).map_err(|error| error.to_string())?;
    same_lines("frame in JavaScript", received, serde_json::json!(frame))
}

/// The id of a frame changes exactly when the frame does. It is how the engine tells an
/// old click or softkey from a new one.
pub fn check_identity(
    was: &EnginePresentationFrame,
    now: &EnginePresentationFrame,
) -> Result<(), String> {
    let same_id = EnginePresentationFrame {
        frame_id: now.frame_id.clone(),
        ..was.clone()
    };
    ensure((was.frame_id == now.frame_id) == (same_id == *now), || {
        format!("frame ids {} and {}", was.frame_id, now.frame_id)
    })
}

/// Invariants 8 and 9.
pub fn check_step(
    step: Step,
    before: &WmlEngine,
    was: &EnginePresentationFrame,
    after: &WmlEngine,
    now: &EnginePresentationFrame,
) -> Result<(), String> {
    if let Step::Wheel(delta) = step {
        let offset = i64::from(was.viewport.offset_row) + i64::from(delta);
        let expected = offset.clamp(0, max_offset(&was.viewport).into());
        same("offset", i64::from(now.viewport.offset_row), expected)?;
        same("focus", &now.focus, &was.focus)?;
    }
    let entered_card = after.history_push_sequence() > before.history_push_sequence()
        || after.browser_context_epoch() > before.browser_context_epoch();
    if entered_card {
        check_arrival(now)?;
    }
    Ok(())
}

/// A card that was just entered shows its first row and focuses its first item.
pub fn check_arrival(frame: &EnginePresentationFrame) -> Result<(), String> {
    same("offset on arrival", frame.viewport.offset_row, 0)?;
    same("focus on arrival", focus_index(frame).unwrap_or(0), 0)
}

/// Invariant 7, with the id of an earlier frame. The failure code is not compared,
/// because it belongs to the last input, and every input clears it.
pub fn check_stale(
    engine: &WmlEngine,
    now: &EnginePresentationFrame,
    old_id: &str,
) -> Result<(), String> {
    let frame_id = old_id.to_string();
    let scroll = EngineInputEvent::Scroll {
        frame_id: frame_id.clone(),
        delta_rows: if now.viewport.offset_row == 0 { 1 } else { -1 },
    };
    let click = now
        .hit_regions
        .last()
        .map(|region| EngineInputEvent::Click {
            frame_id: frame_id.clone(),
            x: region.x,
            y: region.y,
        });
    let activate = now
        .affordances
        .last()
        .map(|action| EngineInputEvent::ActivateAction {
            frame_id,
            action_id: action.action_id.clone(),
        });
    for event in [Some(scroll), click, activate].into_iter().flatten() {
        let mut copy = engine.clone();
        let result = dispatch(&mut copy, event.clone());
        ensure(result.is_err(), || format!("{event:?} was not refused"))?;
        same_lines("after an old frame", observe(&copy)?, observe(engine)?)?;
        same_lines("after an old frame", trace(&copy), trace(engine))?;
    }
    Ok(())
}

/// Invariants 10 to 20, as far as they can be seen in one state, and 30.
pub fn check_model(
    model: &Model,
    engine: &WmlEngine,
    frame: &EnginePresentationFrame,
) -> Result<(), String> {
    same("card", &frame.card.id, &card_id(model.card))?;
    same("title", &frame.card.title, &model.title())?;
    let deck = (&*frame.deck.base_url, &*frame.deck.content_type);
    same("deck", deck, (URL, MEDIA))?;
    let focus = (!model.items().is_empty()).then_some(model.focus);
    same("focus", focus_index(frame), focus)?;
    same("pushes", engine.history_push_sequence(), model.pushes)?;
    same("timer", engine.next_timer_wakeup_ms(), model.timer_ms)?;

    let request = model.external.then(|| AWAY.to_string());
    same("request", engine.external_navigation_intent(), request)?;
    let policy = model.external.then(plain_request);
    let found = engine.external_navigation_request_policy();
    same_lines("request policy", found, policy)?;

    let failure = engine.last_runtime_failure_code();
    same("failure code", failure.as_deref(), model.failure)?;
    let message = engine.last_runtime_failure_message();
    same(
        "failure message",
        message.is_some(),
        model.failure.is_some(),
    )?;
    let back = engine.last_back_navigation_handled();
    same(
        "whether the last Back did anything",
        back,
        model.back_handled,
    )?;

    for name in all_vars() {
        let expected = model.vars.get(&name).cloned();
        same(&format!("variable {name}"), engine.get_var(name), expected)?;
    }
    check_fields(model, engine, frame)?;

    let actions: Vec<_> = frame
        .affordances
        .iter()
        .cloned()
        .map(|action| match action.do_name {
            Some(_) => action,
            // Where the text of an item wraps does not matter.
            None => EngineAffordance {
                label: action.label.split_whitespace().collect(),
                ..action
            },
        })
        .collect();
    same_lines("actions", actions, actions_of(model))?;
    let back = !model.history.is_empty() || has_prev_softkey(model);
    same("whether Back is offered", frame.back_available, back)
}

/// What the host reads about the focused item and the open field.
fn check_fields(
    model: &Model,
    engine: &WmlEngine,
    frame: &EnginePresentationFrame,
) -> Result<(), String> {
    let (draft, option) = match &model.edit {
        Some(Edit::Input(draft)) => (Some(draft.clone()), None),
        Some(Edit::Select(option)) => (None, Some(option_value(*option))),
        None => (None, None),
    };
    let items = model.items();
    let kind = |index: usize| match &items[index] {
        Item::Link { .. } => EngineFocusTargetKind::Link,
        Item::Input(_) => EngineFocusTargetKind::Input,
        Item::Select { .. } => EngineFocusTargetKind::Select,
    };
    for region in &frame.hit_regions {
        let expected = kind(item_of(&region.action_id)?);
        same("kind of a region", region.target_kind, expected)?;
    }
    if let Some(focus) = &frame.focus {
        same("kind of the focus", focus.target_kind, kind(model.focus))?;
    }

    // The engine numbers the inputs of a card that share a name, and its selects.
    let numbered = |name: String, earlier: usize| match earlier {
        0 => name,
        _ => format!("{name}#{}", earlier + 1),
    };
    let earlier = &items[..model.focus.min(items.len())];
    let selection = match items.get(model.focus) {
        None | Some(Item::Link { .. }) => EngineSelectionState::None,
        Some(Item::Input(input)) => {
            let shares =
                |item: &&Item| matches!(item, Item::Input(other) if other.var == input.var);
            EngineSelectionState::Input {
                control_id: numbered(var(input.var), earlier.iter().filter(shares).count()),
                name: var(input.var),
                private_input: false,
                editing: draft.is_some(),
            }
        }
        Some(Item::Select { var, .. }) => {
            let shares =
                |item: &&Item| matches!(item, Item::Select { var: other, .. } if other == var);
            EngineSelectionState::Select {
                control_id: numbered(var.clone(), earlier.iter().filter(shares).count()),
                editing: option.is_some(),
                value: option.clone(),
            }
        }
    };
    same("selection", &frame.selection, &selection)?;

    let (input, select) = match selection {
        EngineSelectionState::Input { name, .. } => (Some(name), None),
        EngineSelectionState::Select { control_id, .. } => (None, Some(control_id)),
        EngineSelectionState::None => (None, None),
    };
    let input = input.filter(|_| draft.is_some());
    let select = select.filter(|_| option.is_some());
    same(
        "name of the open input",
        engine.focused_input_edit_name(),
        input,
    )?;
    same(
        "name of the open select",
        engine.focused_select_edit_name(),
        select,
    )?;
    same("draft", engine.focused_input_edit_value(), draft)?;
    same("choice", engine.focused_select_edit_value(), option)
}

/// What the keys and buttons of a phone would offer: the focused item, the softkeys, and
/// Back if no softkey is for that.
fn actions_of(model: &Model) -> Vec<EngineAffordance> {
    let action = |id: String, label: String, source, control| EngineAffordance {
        action_id: id,
        label,
        enabled: true,
        source,
        control,
        do_name: None,
        do_type: None,
    };
    let mut actions = Vec::new();
    if let Some(item) = model.focused() {
        let source = match item {
            Item::Link { .. } => EngineAffordanceSource::FocusedLink,
            Item::Input(_) => EngineAffordanceSource::FocusedInput,
            Item::Select { .. } => EngineAffordanceSource::FocusedSelect,
        };
        let text = model.item_text(model.focus, &item);
        let label = text.split_whitespace().collect();
        let id = format!("focus:{}", model.focus);
        actions.push(action(id, label, source, EngineControlAssociation::Primary));
    }
    for offered in model.softkeys() {
        let (softkey, name) = (offered.softkey, offered.name);
        let source = if offered.from_template {
            EngineAffordanceSource::TemplateDo
        } else {
            EngineAffordanceSource::CardDo
        };
        // OK belongs to the focused item, or else to the first accept softkey.
        let has_primary = actions
            .iter()
            .any(|action| action.control == EngineControlAssociation::Primary);
        let control = match softkey.kind {
            SoftkeyKind::Prev => EngineControlAssociation::Back,
            SoftkeyKind::Accept if !has_primary => EngineControlAssociation::Primary,
            _ => EngineControlAssociation::Task,
        };
        actions.push(EngineAffordance {
            do_name: Some(name.clone()),
            do_type: Some(softkey.kind.type_name().to_string()),
            ..action(format!("do:{name}"), model.label(softkey), source, control)
        });
    }
    if !model.history.is_empty() && !has_prev_softkey(model) {
        actions.push(action(
            "history:back".to_string(),
            "Back".to_string(),
            EngineAffordanceSource::History,
            EngineControlAssociation::Back,
        ));
    }
    actions
}

/// How the host should load what `Task::External` asks for.
fn plain_request() -> ScriptNavigationRequestPolicyLiteral {
    ScriptNavigationRequestPolicyLiteral {
        cache_control: None,
        referer_url: None,
        post_context: None,
        request_intent: Some(ScriptNavigationRequestIntentLiteral {
            method: ScriptNavigationMethodLiteral::Get,
            enctype: "application/x-www-form-urlencoded".to_string(),
            send_referer: false,
            accept_charset: None,
            same_deck: false,
            post_fields: Vec::new(),
        }),
    }
}

/// Invariant 11, on a copy: Back retraces the cards visited, and then there are no
/// more. A `prev` softkey does something else, so this ends at a card with one.
pub fn check_history(model: &Model, engine: &WmlEngine) -> Result<(), String> {
    let (mut model, mut engine) = (model.clone(), engine.clone());
    // The last press finds nothing to go back to.
    for _ in 0..=model.history.len() {
        if has_prev_softkey(&model) {
            break;
        }
        let handled = model.back();
        same("whether Back did anything", engine.navigate_back(), handled)?;
        same(
            "card after Back",
            engine.active_card_id(),
            Ok(card_id(model.card)),
        )?;
    }
    Ok(())
}

fn card_id(card: usize) -> String {
    format!("c{card}")
}

pub fn has_prev_softkey(model: &Model) -> bool {
    let mut softkeys = model.softkeys().into_iter();
    softkeys.any(|offered| offered.softkey.kind == SoftkeyKind::Prev)
}

/// Invariant 17, on two copies: OK and the card's first accept softkey do the same.
/// The traces differ, because each way in has its own first entry.
pub fn check_accept_matches_ok(
    engine: &WmlEngine,
    frame: &EnginePresentationFrame,
    model: &Model,
) -> Result<(), String> {
    if model.task_of_ok().is_none() || hidden(frame) {
        return Ok(());
    }
    let softkey = frame
        .affordances
        .iter()
        .find(|action| action.do_type.as_deref() == Some("accept"))
        .ok_or("no accept softkey is offered")?;
    let after = |event| {
        let mut copy = engine.clone();
        let result = dispatch(&mut copy, event);
        Ok((result, copy.last_runtime_failure_code(), observe(&copy)?))
    };
    let by_ok: Result<_, String> = after(EngineInputEvent::Key {
        key: EngineInputKey::Enter,
    });
    let by_softkey = after(EngineInputEvent::ActivateAction {
        frame_id: frame.frame_id.clone(),
        action_id: softkey.action_id.clone(),
    });
    same_lines("accept softkey, compared with OK", by_softkey?, by_ok?)
}
