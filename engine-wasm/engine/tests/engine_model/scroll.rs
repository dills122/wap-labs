//! What Up, Down, and OK do on a card that is taller than the display. Written from
//! the rule in section A2 of `docs/waves/BENCH_ENGINE_DISPLAY_PLAN.md` and the notes
//! of `F2-04`, and not from the engine's own arithmetic. Everything here is read
//! through the public API, so no row is ever calculated from the WML.

use std::collections::{BTreeMap, BTreeSet};

use wavenav_engine::{
    EngineFrameSegment, EngineInputEvent, EngineInputKey, EnginePresentationFrame, WmlEngine,
    ENGINE_MAX_LAYOUT_ROWS,
};

use crate::driver::dispatch;
use crate::rules::{ensure, focus_index, item_of, same};

/// What a card says: its text without the spaces, and the item that each part belongs
/// to. Where the lines end is for the engine to decide.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Page {
    pub text: Vec<(Option<usize>, String)>,
    /// Rows with nothing on them, above the last one that has something.
    pub empty_rows: usize,
}

impl Page {
    pub fn say(&mut self, item: Option<usize>, text: &str) {
        let text = text.split_whitespace();
        match self.text.last_mut() {
            Some((last, said)) if *last == item => said.extend(text),
            _ => {
                let text: String = text.collect();
                if !text.is_empty() {
                    self.text.push((item, text));
                }
            }
        }
    }
}

/// Something drawn on a row: its column, the item that it belongs to, and the text.
type Piece = (u32, Option<usize>, String);

/// Where the rows of a card are, and what is drawn on them.
#[derive(Debug)]
pub struct Map {
    pub content: u32,
    /// Rows of the display.
    pub rows: u32,
    /// The first and last row of each item.
    pub items: BTreeMap<usize, (u32, u32)>,
    drawn: BTreeMap<u32, Vec<Piece>>,
}

/// The focused item and the first row on the display.
pub type At = (Option<usize>, u32);

pub fn position(frame: &EnginePresentationFrame) -> At {
    (focus_index(frame), frame.viewport.offset_row)
}

/// The rows that a frame draws, counted from the top of the card.
fn drawn_rows(
    frame: &EnginePresentationFrame,
) -> impl Iterator<Item = Result<(u32, Vec<Piece>), String>> + '_ {
    frame.rows.iter().map(|row| {
        let piece = |segment: &EngineFrameSegment| match segment {
            EngineFrameSegment::Text { x, text } => Ok((*x, None, text.clone())),
            EngineFrameSegment::Focusable {
                x, text, focus_id, ..
            } => Ok((*x, Some(item_of(focus_id)?), text.clone())),
        };
        let pieces: Result<Vec<_>, String> = row.segments.iter().map(piece).collect();
        Ok((frame.viewport.offset_row + row.index, pieces?))
    })
}

/// Everything on the card, from the current frame if that shows all of it. If not, wheel
/// a copy from top to bottom.
pub fn map(engine: &WmlEngine, now: &EnginePresentationFrame) -> Result<Map, String> {
    let mut map = Map {
        content: now.viewport.content_rows,
        rows: now.viewport.rows,
        items: BTreeMap::new(),
        drawn: BTreeMap::new(),
    };
    // This and the sweep go through every row, and would not end on an endless card.
    let limit = ENGINE_MAX_LAYOUT_ROWS as u32;
    ensure(map.content <= limit, || {
        format!("a card of {} rows, and the limit is {limit}", map.content)
    })?;
    if map.end() == 0 {
        map.add(now)?;
        return Ok(map);
    }
    let mut copy = engine.clone();
    let mut frame = wheel(&mut copy, now, i32::MIN)?;
    loop {
        map.add(&frame)?;
        let offset = frame.viewport.offset_row;
        if offset >= map.end() {
            return Ok(map);
        }
        frame = wheel(&mut copy, &frame, map.rows as i32)?;
        // Otherwise this would never end.
        ensure(frame.viewport.offset_row > offset, || {
            format!("the wheel stops at row {offset} of {}", map.content)
        })?;
    }
}

fn wheel(
    engine: &mut WmlEngine,
    frame: &EnginePresentationFrame,
    delta_rows: i32,
) -> Result<EnginePresentationFrame, String> {
    let scroll = EngineInputEvent::Scroll {
        frame_id: frame.frame_id.clone(),
        delta_rows,
    };
    dispatch(engine, scroll)?;
    draw(engine)
}

pub fn draw(engine: &WmlEngine) -> Result<EnginePresentationFrame, String> {
    engine.render_frame().map_err(|error| error.to_string())
}

impl Map {
    /// The last place the display can be scrolled to.
    fn end(&self) -> u32 {
        self.content.saturating_sub(self.rows)
    }

    fn add(&mut self, frame: &EnginePresentationFrame) -> Result<(), String> {
        for row in drawn_rows(frame) {
            let (row, pieces) = row?;
            for item in pieces.iter().filter_map(|(_, item, _)| *item) {
                let (first, last) = self.items.entry(item).or_insert((row, row));
                (*first, *last) = (row.min(*first), row.max(*last));
            }
            self.drawn.insert(row, pieces);
        }
        Ok(())
    }

    pub fn page(&self) -> Page {
        let mut page = Page::default();
        for (_, item, text) in self.drawn.values().flatten() {
            page.say(*item, text);
        }
        // A row below the last text counts too, and no card should have one.
        page.empty_rows = self.content as usize - self.drawn.len();
        page
    }

    /// The frame draws the part of the card that is on the display, and all of it.
    /// Returns the rows that it draws.
    pub fn check_window(&self, frame: &EnginePresentationFrame) -> Result<Vec<u32>, String> {
        let drawn: Result<Vec<_>, _> = drawn_rows(frame).collect();
        let offset = frame.viewport.offset_row;
        let expected = self.drawn.range(offset..offset + self.rows);
        let expected: Vec<_> = expected.map(|(row, text)| (*row, text.clone())).collect();
        let rows = expected.iter().map(|(row, _)| *row).collect();
        same("rows on the display", drawn?, expected)?;
        Ok(rows)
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
        let edge = if up { Edge::Last } else { Edge::First };
        (Press::Focus, (Some(next), map.showing(next, edge, offset)))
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
    ensure(now == expected, || {
        let Map {
            content,
            rows,
            items,
            ..
        } = map;
        format!(
            "{press:?} from {was:?}: found {now:?}, expected {expected:?}, with items at \
             {items:?} of {content} rows, {rows} shown"
        )
    })?;
    Ok(press)
}

/// Which end is shown of an item that is taller than the display.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Edge {
    First,
    Last,
}

impl Map {
    /// Where the display goes to show an item: to the nearest place that shows all of it,
    /// or to one end of it if there is no such place.
    pub fn showing(&self, item: usize, edge: Edge, offset: u32) -> u32 {
        let (first, last) = self.items[&item];
        (0..=self.end())
            .filter(|at| *at <= first && last < at + self.rows)
            .min_by_key(|at| at.abs_diff(offset))
            .unwrap_or_else(|| match edge {
                Edge::First => first,
                Edge::Last => last + 1 - self.rows,
            })
    }
}

/// Invariant 25: holding a key reaches the end of the card. From arrival, holding Down
/// also draws every row, and focuses every item while it is on the display.
pub fn check_sweep(engine: &WmlEngine, map: &Map, up: bool, fresh: bool) -> Result<(), String> {
    let mut copy = engine.clone();
    let mut frame = draw(&copy)?;
    let mut rows = BTreeSet::new();
    let mut items = BTreeSet::new();
    let most = map.items.len() as u32 + map.content + 1;
    for _ in 0..most {
        rows.extend(map.check_window(&frame)?);
        let focused = focus_index(&frame);
        for region in &frame.hit_regions {
            items.extend(focused.filter(|item| item_of(&region.action_id) == Ok(*item)));
        }

        let key = if up {
            EngineInputKey::Up
        } else {
            EngineInputKey::Down
        };
        dispatch(&mut copy, EngineInputEvent::Key { key })?;
        let next = draw(&copy)?;
        let press = check_press(up, map, position(&frame), position(&next))?;
        if matches!(press, Press::Wrap | Press::Stop) {
            if fresh {
                same("rows drawn", rows.len(), map.drawn.len())?;
                same("items focused", items.len(), map.items.len())?;
            }
            return Ok(());
        }
        frame = next;
    }
    Err(format!("the end was not reached in {most} presses"))
}
