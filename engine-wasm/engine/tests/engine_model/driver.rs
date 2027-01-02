//! Loads a scenario and sends its steps to the engine.

use std::collections::BTreeMap;

use wavenav_engine::WmlEngine;

use crate::deck::Deck;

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

/// Each step is one call that a host can make. A step always means something,
/// because numbers are resolved against the current frame, modulo what it offers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Step {
    Up,
    Down,
    Ok,
    Back,
    /// The nth action of the frame that is not its focused item.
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
