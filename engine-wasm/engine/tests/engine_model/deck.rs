//! A small description of a WML deck, and the WML it stands for.
//!
//! Every value of these types is a deck that the strict loader accepts, so no
//! generated input is wasted on decks that do not load.

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Deck {
    pub cards: Vec<Card>,
    pub template: Vec<Softkey>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Card {
    pub title: Option<Title>,
    pub paras: Vec<Vec<Inline>>,
    pub dos: Vec<Softkey>,
    /// Tenths of a second, and what happens then. Zero is a timer that never runs.
    pub timer: Option<(u8, Task)>,
    /// The next three are for wild decks only. The model does not describe them.
    pub new_context: bool,
    pub on_forward: Option<Task>,
    pub on_backward: Option<Task>,
}

/// The title of a card or the label of a softkey.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Title {
    /// This many words.
    Plain(u8),
    /// `T ` and a variable.
    Var(u8),
    OnlyVar(u8),
    Empty,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Inline {
    /// This many words.
    Text(u8),
    /// This many lines of one short word each.
    Lines(u8),
    Var(u8),
    /// An even number of words gives an `<anchor>`, an odd one an `<a>`, if the
    /// task allows it. The engine has a path for each.
    Link {
        words: u8,
        task: Task,
    },
    Input(Input),
    Select {
        var: u8,
        options: u8,
    },
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Input {
    pub var: u8,
    pub mask: Mask,
    pub empty_ok: bool,
    /// An index into [`VALUES`].
    pub default: Option<u8>,
    pub max_len: Option<u8>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mask {
    /// `*M`
    Any,
    /// `NNNN`
    Pin,
    /// `*N`
    Digits,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Softkey {
    pub kind: SoftkeyKind,
    /// Whether it has a name of its own. Otherwise it goes by its type.
    pub named: bool,
    pub label: Option<Title>,
    pub task: Task,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SoftkeyKind {
    Accept,
    Prev,
    Options,
    Help,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Task {
    /// Taken modulo the number of cards.
    Card(u8),
    /// A card that does not exist.
    Missing,
    /// Another document.
    External,
    Prev,
    Refresh,
    Noop,
}

pub const PROLOGUE: &str = concat!(
    "<?xml version=\"1.0\"?>\n",
    r#"<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">"#,
    "\n",
);

const MAX_CARDS: usize = 5;
const MAX_SOFTKEYS: usize = 3;

/// How many variables the inputs, titles, and text share.
pub const VARS: u8 = 4;

/// Everything that can be typed, and every default. Between them they satisfy
/// and break each mask, and the last needs several rows on any display.
pub const VALUES: [&str; 8] = [
    "",
    "1234",
    "12",
    "ab",
    "x y",
    "99999",
    "0000",
    "a long answer that needs several rows even on the widest of displays",
];

pub fn value(index: u8) -> &'static str {
    VALUES[usize::from(index) % VALUES.len()]
}

pub fn var(index: u8) -> String {
    format!("v{}", index % VARS)
}

/// The variable of a card's nth select.
///
/// `C5-12`: a link whose navigation fails sets the variable of every select on
/// its card and does not put it back. A variable of its own for each select keeps
/// the generator out of that case, because then there is nothing to set. Use
/// `var(var)` once the ticket is done. `failed_link_changes_no_variable` records
/// the defect.
pub fn select_var(_var: u8, ordinal: usize) -> String {
    format!("s{ordinal}")
}

/// The value of a select's nth option.
pub fn option_value(option: u8) -> String {
    char::from(b'a' + option).to_string()
}

pub fn option_label(option: u8) -> String {
    format!("Option {}", option_value(option))
}

/// A link cannot hold `<noop/>`.
pub fn link_task(task: Task) -> Task {
    match task {
        Task::Noop => Task::Refresh,
        task => task,
    }
}

/// A list's softkeys under the names that the engine sees, which must be unique.
/// A card's softkey replaces the template's softkey of the same name.
pub fn named_softkeys(list: &[Softkey]) -> Vec<(String, &Softkey)> {
    let mut named: Vec<(String, &Softkey)> = Vec::new();
    for (index, softkey) in list.iter().take(MAX_SOFTKEYS).enumerate() {
        let type_name = softkey.kind.type_name();
        let taken = named.iter().any(|(name, _)| name == type_name);
        let name = if softkey.named || taken {
            format!("key{index}")
        } else {
            type_name.to_string()
        };
        named.push((name, softkey));
    }
    named
}

/// Words of different lengths, one of them wider than the narrowest display.
pub fn words(count: u8) -> String {
    let words = ["some", "words", "of", "different", "widths"];
    let words: Vec<_> = words.into_iter().cycle().take(count.into()).collect();
    words.join(" ")
}

impl Deck {
    /// The cards that exist. Any more than the limit are ignored.
    pub fn cards(&self) -> &[Card] {
        &self.cards[..self.cards.len().min(MAX_CARDS)]
    }

    pub fn to_wml(&self) -> String {
        let total = self.cards().len();
        let cards: String = (0..).zip(self.cards()).map(card_wml(total)).collect();
        let template = if self.template.is_empty() {
            String::new()
        } else {
            format!("<template>{}</template>\n", dos_wml(&self.template, total))
        };
        format!("{PROLOGUE}<wml>\n{template}{cards}</wml>")
    }
}

fn card_wml(total: usize) -> impl Fn((usize, &Card)) -> String {
    move |(index, card)| {
        let title = title_wml("title", card.title.as_ref());
        let new_context = if card.new_context {
            r#" newcontext="true""#
        } else {
            ""
        };
        let events: String = [
            ("onenterforward", card.on_forward),
            ("onenterbackward", card.on_backward),
            ("ontimer", card.timer.map(|(_, task)| task)),
        ]
        .into_iter()
        .filter_map(|(event, task)| {
            let task = task?.to_wml(total);
            Some(format!(r#"<onevent type="{event}">{task}</onevent>"#))
        })
        .collect();
        let timer = card.timer.map_or(String::new(), |(value, _)| {
            format!(r#"<timer value="{value}"/>"#)
        });
        let dos = dos_wml(&card.dos, total);
        let mut selects = 0;
        let paras: String = card
            .paras
            .iter()
            .map(|para| {
                let inlines: Vec<_> = para
                    .iter()
                    .map(|inline| inline.to_wml(total, &mut selects))
                    .collect();
                format!("<p>{}</p>\n", inlines.join(" "))
            })
            .collect();
        format!(
            "<card id=\"c{index}\"{title}{new_context}>\n{events}{timer}{dos}\n{paras}</card>\n"
        )
    }
}

fn title_wml(attribute: &str, title: Option<&Title>) -> String {
    title.map_or(String::new(), |title| {
        let text = title.text(|variable| format!("$({variable})"));
        format!(r#" {attribute}="{text}""#)
    })
}

fn dos_wml(list: &[Softkey], cards: usize) -> String {
    named_softkeys(list)
        .into_iter()
        .map(|(name, softkey)| {
            let type_name = softkey.kind.type_name();
            let name = if name == type_name {
                String::new()
            } else {
                format!(r#" name="{name}""#)
            };
            let label = title_wml("label", softkey.label.as_ref());
            let task = softkey.task.to_wml(cards);
            format!(r#"<do type="{type_name}"{name}{label}>{task}</do>"#)
        })
        .collect()
}

impl Inline {
    fn to_wml(&self, cards: usize, selects: &mut usize) -> String {
        match self {
            Self::Text(count) => words(*count),
            Self::Lines(count) => "line<br/>".repeat((*count).into()),
            Self::Var(index) => format!("$({})", var(*index)),
            Self::Link { words: count, task } => {
                let label = words(*count);
                let task = link_task(*task);
                match task.href(cards) {
                    Some(href) if count % 2 == 1 => format!(r#"<a href="{href}">{label}</a>"#),
                    _ => format!("<anchor>{label}{}</anchor>", task.to_wml(cards)),
                }
            }
            Self::Input(input) => input.to_wml(),
            Self::Select { var, options } => {
                let name = select_var(*var, *selects);
                *selects += 1;
                let options: String = (0..*options)
                    .map(|option| (option_value(option), option_label(option)))
                    .map(|(value, label)| format!(r#"<option value="{value}">{label}</option>"#))
                    .collect();
                format!(r#"<select name="{name}">{options}</select>"#)
            }
        }
    }
}

impl Title {
    /// With this in place of its variable.
    pub fn text(&self, variable: impl FnOnce(String) -> String) -> String {
        match self {
            Self::Plain(count) => words(*count),
            Self::Var(index) => format!("T {}", variable(var(*index))),
            Self::OnlyVar(index) => variable(var(*index)),
            Self::Empty => String::new(),
        }
    }
}

impl Input {
    /// Whether the field may hold this. Only `emptyok` allows an empty value, whatever
    /// the mask.
    pub fn allows(&self, value: &str) -> bool {
        let digits = value.chars().all(|digit| digit.is_ascii_digit());
        match self.mask {
            _ if value.is_empty() => self.empty_ok,
            Mask::Any => true,
            Mask::Pin => digits && value.len() == 4,
            Mask::Digits => digits,
        }
    }

    /// As much of it as can be typed.
    pub fn clip(&self, value: &str) -> String {
        let limit = self.max_len.map_or(usize::MAX, usize::from);
        value.chars().take(limit).collect()
    }

    fn to_wml(&self) -> String {
        let name = var(self.var);
        let format = match self.mask {
            Mask::Any => "*M",
            Mask::Pin => "NNNN",
            Mask::Digits => "*N",
        };
        let empty_ok = self.empty_ok;
        let default = self.default.map_or(String::new(), |index| {
            format!(r#" value="{}""#, value(index))
        });
        let max_len = self.max_len.map_or(String::new(), |max_len| {
            format!(r#" maxlength="{max_len}""#)
        });
        format!(
            r#"<input name="{name}" format="{format}" emptyok="{empty_ok}"{default}{max_len}/>"#
        )
    }
}

impl SoftkeyKind {
    pub fn type_name(self) -> &'static str {
        match self {
            Self::Accept => "accept",
            Self::Prev => "prev",
            Self::Options => "options",
            Self::Help => "help",
        }
    }
}

impl Task {
    fn href(self, cards: usize) -> Option<String> {
        match self {
            Self::Card(index) => Some(format!("#c{}", usize::from(index) % cards)),
            Self::Missing => Some("#missing".to_string()),
            Self::External => Some("/away".to_string()),
            Self::Prev | Self::Refresh | Self::Noop => None,
        }
    }

    fn to_wml(self, cards: usize) -> String {
        match self {
            Self::Prev => "<prev/>".to_string(),
            Self::Refresh => "<refresh/>".to_string(),
            Self::Noop => "<noop/>".to_string(),
            task => {
                let href = task.href(cards).expect("a task that goes somewhere");
                format!(r#"<go href="{href}"/>"#)
            }
        }
    }
}
