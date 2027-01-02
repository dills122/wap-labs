//! What Up, Down, and OK do on a card that is taller than the display. Written from
//! the rule in section A2 of `docs/waves/BENCH_ENGINE_DISPLAY_PLAN.md` and the notes
//! of `F2-04`, and not from the engine's own arithmetic. Everything here is read
//! through the public API, so no row is ever calculated from the WML.

use std::collections::{BTreeMap, BTreeSet};

use wavenav_engine::{EngineInputEvent, EngineInputKey, EnginePresentationFrame, WmlEngine};

use crate::driver::dispatch;
use crate::rules::{ensure, focus_index, item_of, same};

/// Where the rows of a card are.
#[derive(Debug)]
pub struct Map {
    pub content: u32,
    /// Rows of the display.
    pub rows: u32,
    /// The first and last row of each item.
    pub items: BTreeMap<usize, (u32, u32)>,
}

/// The focused item and the first row on the display.
pub type At = (Option<usize>, u32);

pub fn position(frame: &EnginePresentationFrame) -> At {
    (focus_index(frame), frame.viewport.offset_row)
}

/// Wheel a copy from top to bottom, and note which rows each item can be clicked on.
pub fn map(engine: &WmlEngine) -> Result<Map, String> {
    let mut copy = engine.clone();
    let mut items: BTreeMap<usize, (u32, u32)> = BTreeMap::new();
    let now = draw(&copy)?;
    let mut frame = wheel(&mut copy, now, i32::MIN)?;
    loop {
        let view = &frame.viewport;
        for region in &frame.hit_regions {
            let row = view.offset_row + region.y;
            let (first, last) = items.entry(item_of(region)?).or_insert((row, row));
            (*first, *last) = (row.min(*first), row.max(*last));
        }
        if view.offset_row + view.rows >= view.content_rows {
            return Ok(Map {
                content: view.content_rows,
                rows: view.rows,
                items,
            });
        }
        let page = view.rows as i32;
        frame = wheel(&mut copy, frame, page)?;
    }
}

fn wheel(
    engine: &mut WmlEngine,
    frame: EnginePresentationFrame,
    delta_rows: i32,
) -> Result<EnginePresentationFrame, String> {
    let scroll = EngineInputEvent::Scroll {
        frame_id: frame.frame_id,
        delta_rows,
    };
    dispatch(engine, scroll)?;
    draw(engine)
}

fn draw(engine: &WmlEngine) -> Result<EnginePresentationFrame, String> {
    engine.render_frame().map_err(|error| error.to_string())
}

impl Map {
    /// The last place the display can be scrolled to.
    fn end(&self) -> u32 {
        self.content.saturating_sub(self.rows)
    }
}

/// The item that one press may focus: the first in the direction of travel that is on
/// the display or one row past it. Items behind the focused one do not count, unless
/// the focused one is itself hidden ahead. Then it is the last that counts.
pub fn next_item(up: bool, map: &Map, (focus, offset): At) -> Option<usize> {
    let focus = focus?;
    let below = offset + map.rows;
    let (first, last) = map.items[&focus];
    let items = map.items.iter().map(|(item, span)| (*item, *span));
    if up {
        let ahead = last < offset;
        items
            .rev()
            .filter(|(item, _)| *item < focus || ahead && *item >= focus)
            .find(|(_, (first, last))| *first < below && *last + 1 >= offset)
    } else {
        let ahead = first >= below;
        items
            .filter(|(item, _)| *item > focus || ahead && *item <= focus)
            .find(|(_, (first, last))| *last >= offset && *first <= below)
    }
    .map(|(item, _)| item)
}

/// What a press did.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Press {
    Focus,
    Scroll,
    Wrap,
    Stop,
}

/// Invariants 21 to 24: a press does one thing, and the right one.
pub fn check_press(up: bool, map: &Map, was: At, now: At) -> Result<Press, String> {
    let (focus, offset) = was;
    let (press, expected) = if let Some(next) = next_item(up, map, was) {
        same("focus", now.0, Some(next))?;
        let edge = if up { Edge::Last } else { Edge::First };
        check_shown(map, next, edge, now.1)?;
        let (first, last) = map.items[&next];
        ensure(offset.abs_diff(now.1) <= last - first + 1, || {
            format!("moved from row {offset} to {} for {first} to {last}", now.1)
        })?;
        return Ok(Press::Focus);
    } else if up && offset > 0 {
        (Press::Scroll, (focus, offset - 1))
    } else if !up && offset < map.end() {
        (Press::Scroll, (focus, offset + 1))
    } else if map.items.is_empty() {
        (Press::Stop, was)
    } else if up {
        let last = map.items.last_key_value().map(|(item, _)| *item);
        (Press::Wrap, (last, map.end()))
    } else {
        (Press::Wrap, (Some(0), 0))
    };
    same(&format!("{press:?} from {was:?} in {map:?}"), now, expected)?;
    Ok(press)
}

/// Which end is shown of an item that is taller than the display.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Edge {
    First,
    Last,
}

/// The item is wholly on the display, or this end of it if it does not fit.
pub fn check_shown(map: &Map, item: usize, edge: Edge, offset: u32) -> Result<(), String> {
    let (first, last) = map.items[&item];
    let below = offset + map.rows;
    let shown = if last - first < map.rows {
        offset <= first && last < below
    } else {
        match edge {
            Edge::First => offset == first,
            Edge::Last => below == last + 1,
        }
    };
    ensure(shown, || {
        format!("item {item} at {first} to {last} is not shown from row {offset}, with {map:?}")
    })
}

/// Invariant 25: holding a key reaches the end of the card. From arrival, holding Down
/// also shows every row, and focuses every item while it is on the display.
pub fn check_sweep(engine: &WmlEngine, up: bool, fresh: bool) -> Result<(), String> {
    let map = map(engine)?;
    let mut copy = engine.clone();
    let mut at = position(&draw(&copy)?);
    let mut rows = BTreeSet::new();
    let mut items = BTreeSet::new();
    let most = map.items.len() as u32 + map.content + 1;
    for _ in 0..most {
        let below = at.1 + map.rows;
        rows.extend(at.1..below.min(map.content));
        items.extend(at.0.filter(|item| {
            let (first, last) = map.items[item];
            first < below && last >= at.1
        }));

        let key = if up {
            EngineInputKey::Up
        } else {
            EngineInputKey::Down
        };
        dispatch(&mut copy, EngineInputEvent::Key { key })?;
        let now = position(&draw(&copy)?);
        let press = check_press(up, &map, at, now)?;
        if matches!(press, Press::Wrap | Press::Stop) {
            if fresh {
                same("rows shown", rows.len(), map.content as usize)?;
                same("items focused", items.len(), map.items.len())?;
            }
            return Ok(());
        }
        at = now;
    }
    Err(format!(
        "the end was not reached in {most} presses, in {map:?}"
    ))
}
