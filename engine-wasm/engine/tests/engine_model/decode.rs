//! Turns records into a scenario. Every list of records is a valid scenario, and
//! removing one removes one thing, so that failures shrink well. Zeros decode to
//! the simplest choice, because shrinking tends towards them.

use crate::deck::{
    Card, Deck, Inline, Input, Mask, Softkey, SoftkeyKind, Task, Title, VALUES, VARS,
};
use crate::driver::{Scenario, Step};

/// What to add, and three bytes that say which.
pub type Record = [u8; 4];

const MAX_PARAS: usize = 4;
const MAX_ITEMS: usize = 5;
const MAX_STEPS: usize = 40;
const MAX_RECORDS: usize = 120;

/// Enough words for more rows than the display has, at any width.
const TALL_LINK: u8 = 130;

/// Plain decks use only what the model describes. Wild ones add `newcontext` and
/// tasks that run on entering a card, which only the frame rules check.
pub fn decode(records: &[Record], wild: bool) -> Scenario {
    let mut scenario = Scenario {
        deck: Deck {
            cards: vec![Card::default()],
            template: Vec::new(),
        },
        cols: 12,
        steps: Vec::new(),
    };
    for record in records {
        add(&mut scenario, *record, wild);
    }
    scenario
}

/// One settings byte, then records. Bytes that do not fill a record are ignored.
pub fn from_bytes(bytes: &[u8]) -> Scenario {
    let (settings, records) = bytes.split_first().unwrap_or((&1, &[]));
    let (records, _) = records.as_chunks();
    decode(
        &records[..records.len().min(MAX_RECORDS)],
        settings % 4 == 0,
    )
}

/// The weights: half of the kinds describe the deck, and half are steps.
fn add(scenario: &mut Scenario, record: Record, wild: bool) {
    let Scenario { deck, cols, steps } = scenario;
    let card = deck.cards.last_mut().expect("a deck starts with a card");
    let [kind, a, b, c] = record;
    match kind % 64 {
        0..=2 => add_inline(card, Inline::Text(a % 40 + 1)),
        3 => add_inline(card, Inline::Lines(a % 32)),
        4 => add_inline(card, Inline::Var(a % VARS)),
        5..=8 => {
            let words = if a % 8 == 7 { TALL_LINK } else { a % 4 + 1 };
            let task = task(b, c);
            add_inline(card, Inline::Link { words, task });
        }
        9..=13 => add_inline(card, Inline::Input(input(a, b, c))),
        14 | 15 => {
            let (var, options) = (a % VARS, b % 4 + 1);
            add_inline(card, Inline::Select { var, options });
        }
        16..=18 if card.paras.len() < MAX_PARAS => card.paras.push(Vec::new()),
        16..=18 => {}
        19..=21 => deck.cards.push(Card::default()),
        22..=25 => card.dos.push(softkey(a, b, c)),
        26 => deck.template.push(softkey(a, b, c)),
        27 => card.timer = Some((a % 32, task(b, c))),
        28 => card.title = Some(title(a, b)),
        29 => *cols = a % 24,
        30 => card.new_context |= wild,
        31 if wild && a % 2 == 0 => card.on_forward = Some(task(b, c)),
        31 if wild => card.on_backward = Some(task(b, c)),
        31 => {}
        _ if steps.len() < MAX_STEPS => steps.push(step(record)),
        _ => {}
    }
}

fn step([kind, a, b, _]: Record) -> Step {
    match kind % 64 {
        ..=34 => Step::Up,
        35..=40 => Step::Down,
        41..=45 => Step::Ok,
        46 | 47 => Step::Back,
        48..=51 => Step::Softkey(a),
        52 | 53 => Step::Click(a),
        54 | 55 => Step::Wheel(signed(a, 12)),
        56 => Step::Open,
        57..=59 => Step::Type(index(a)),
        60 => Step::Close,
        61 => Step::Cancel,
        62 => Step::Pick(signed(a, 4)),
        _ => Step::Tick(u16::from_be_bytes([a, b]) % 6_001),
    }
}

fn add_inline(card: &mut Card, inline: Inline) {
    if card.paras.is_empty() {
        card.paras.push(Vec::new());
    }
    let para = card.paras.last_mut().expect("just added");
    if para.len() < MAX_ITEMS {
        para.push(inline);
    }
}

fn input(a: u8, b: u8, c: u8) -> Input {
    Input {
        var: a % VARS,
        mask: [Mask::Any, Mask::Pin, Mask::Digits][usize::from(a / 4 % 3)],
        empty_ok: a / 16 % 2 == 1,
        default: (!b.is_multiple_of(3)).then(|| index(b / 3)),
        max_len: (c % 3 > 1).then_some(c / 3 % 6 + 1),
    }
}

fn softkey(a: u8, b: u8, c: u8) -> Softkey {
    Softkey {
        kind: match a % 8 {
            0..=3 => SoftkeyKind::Accept,
            4 | 5 => SoftkeyKind::Prev,
            6 => SoftkeyKind::Options,
            _ => SoftkeyKind::Help,
        },
        named: a / 8 % 2 == 1,
        label: (a / 16 % 2 == 1).then(|| title(c / 5, b / 10)),
        task: task(b, c),
    }
}

/// Half of all tasks go to a card.
fn task(a: u8, b: u8) -> Task {
    match a % 10 {
        0..=4 => Task::Card(b % 5),
        5 => Task::Missing,
        6 => Task::External,
        7 => Task::Prev,
        8 => Task::Refresh,
        _ => Task::Noop,
    }
}

fn title(a: u8, b: u8) -> Title {
    match a % 4 {
        0 => Title::Plain(b % 6 + 1),
        1 => Title::Var(b % VARS),
        2 => Title::OnlyVar(b % VARS),
        _ => Title::Empty,
    }
}

fn index(byte: u8) -> u8 {
    byte % VALUES.len() as u8
}

/// 0, 1, -1, 2, -2, and so on up to the limit.
fn signed(byte: u8, limit: u8) -> i8 {
    let byte = byte % (2 * limit + 1);
    let size = byte.div_ceil(2) as i8;
    if byte % 2 == 1 {
        size
    } else {
        -size
    }
}
