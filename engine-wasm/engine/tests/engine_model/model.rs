//! What the engine should do, as simply as it can be said. Written from
//! `engine-wasm/contracts/wml-engine.ts` and the tickets, not from the engine's
//! code. When the two disagree, one of them is wrong: find out which, and do not
//! copy the engine here to make a test pass.

use std::collections::{BTreeSet, HashMap};

use crate::deck::{
    link_task, named_softkeys, option_label, option_value, select_var, value, var, words, Card,
    Deck, Inline, Input, Mask, Softkey, SoftkeyKind, Task, Title,
};
use crate::scroll::{Edge, Page};

/// Why the engine reports an error.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Refused {
    /// The field of this name may not be empty.
    Empty(String),
    /// The draft in the field of this name does not match its mask.
    Format(String),
    /// A task goes to a card that does not exist.
    NoSuchCard,
}

impl Refused {
    /// The error that the host receives.
    pub fn message(&self) -> String {
        match self {
            Self::Empty(name) => format!("Input '{name}' rejected: empty value is not allowed"),
            Self::Format(name) => {
                format!("Input '{name}' rejected: value does not conform to format mask")
            }
            Self::NoSuchCard => "Card id not found".to_string(),
        }
    }
}

pub type Outcome = Result<(), Refused>;

/// The codes of `lastRuntimeFailureCode`.
const FORMAT_REJECTED: &str = "WML_INPUT_FORMAT_REJECTED";
const TASK_FAILED: &str = "WML_TASK_FAILED";

/// What can take focus.
pub enum Item {
    Link { words: u8, task: Task },
    Input(Input),
    Select { var: String, options: u8 },
}

/// An open field. It always belongs to the focused item.
#[derive(Clone, Debug)]
pub enum Edit {
    /// The draft.
    Input(String),
    /// The option shown.
    Select(u8),
}

/// A softkey that the frame offers.
pub struct Offered<'d> {
    pub name: String,
    pub softkey: &'d Softkey,
    /// Whether the template has it, and not the card.
    pub from_template: bool,
}

#[derive(Clone)]
pub struct Model<'d> {
    pub deck: &'d Deck,
    pub card: usize,
    pub history: Vec<usize>,
    /// How often a card was added to the history. Going back does not change it.
    pub pushes: u32,
    pub focus: usize,
    /// Whether the host has been asked to load another document.
    pub external: bool,
    pub timer_ms: Option<u32>,
    pub edit: Option<Edit>,
    /// Whether the last step brought the focused item onto the display, and which end
    /// of it if it does not fit. Opening a field, typing into it, changing a choice, and
    /// refusing a value do, whatever the step was. Nothing else may move the display,
    /// except the wheel, Up, Down, and arriving at a card.
    pub shows: Option<Edge>,
    /// The code that the host reads after a failure, until the next input clears it.
    pub failure: Option<&'static str>,
    /// Whether the last Back did anything. Other input leaves it alone.
    pub back_handled: bool,
    pub vars: HashMap<String, String>,
    /// What each input and select holds, by card and item. Two inputs can share a
    /// variable, and only one of them may allow its value.
    inputs: HashMap<(usize, usize), String>,
    picks: HashMap<(usize, usize), u8>,
}

impl<'d> Model<'d> {
    /// `None` for a wild deck.
    pub fn new(deck: &'d Deck) -> Option<Self> {
        let wild = |card: &Card| {
            card.new_context || card.on_forward.is_some() || card.on_backward.is_some()
        };
        if deck.cards().iter().any(wild) {
            return None;
        }
        let mut model = Self {
            deck,
            card: 0,
            history: Vec::new(),
            pushes: 0,
            focus: 0,
            external: false,
            timer_ms: None,
            edit: None,
            shows: None,
            failure: None,
            back_handled: false,
            vars: HashMap::new(),
            inputs: HashMap::new(),
            picks: HashMap::new(),
        };
        model.arrive(0);
        Some(model)
    }

    fn card(&self) -> &'d Card {
        &self.deck.cards()[self.card]
    }

    /// The card's title with its variables filled in, or `None` if that leaves it blank.
    /// An unset variable is empty. A draft counts only once it is committed.
    pub fn title(&self) -> Option<String> {
        let title = self.fill_in(self.card().title.as_ref()?);
        (!title.trim().is_empty()).then_some(title)
    }

    fn fill_in(&self, title: &Title) -> String {
        title.text(|name| self.variable(name))
    }

    fn variable(&self, name: String) -> String {
        self.vars.get(&name).cloned().unwrap_or_default()
    }

    /// The label of a softkey, or its type if that leaves it empty.
    pub fn label(&self, softkey: &Softkey) -> String {
        let label = softkey.label.as_ref().map(|label| self.fill_in(label));
        let label = label.filter(|label| !label.is_empty());
        label.unwrap_or_else(|| softkey.kind.type_name().to_string())
    }

    /// What the card says now, with its variables, the open draft, and the open choice.
    pub fn page(&self) -> Page {
        let mut page = Page::default();
        let mut items = self.items().into_iter().enumerate();
        // `B5-04`: today `<br/>` ends a line, and then leaves a row empty, as the older test
        // `inline_break_forces_a_hard_line_break_between_segments` in
        // `src/layout/flow_layout.rs` demands. In `nowrap` text it does not. The ticket
        // asks what the rule is.
        let mut breaks = 0;
        for inline in self.card().paras.iter().flatten() {
            let parts = match inline {
                Inline::Text(count) => vec![(None, words(*count))],
                Inline::Lines(count) => vec![(None, "line".to_string()); usize::from(*count)],
                Inline::Var(index) => vec![(None, self.variable(var(*index)))],
                Inline::Link { .. } | Inline::Input(_) | Inline::Select { .. } => {
                    let item = items.next().into_iter();
                    item.map(|(index, item)| (Some(index), self.item_text(index, &item)))
                        .collect()
                }
            };
            for (item, text) in parts {
                if !text.is_empty() {
                    page.empty_rows += std::mem::take(&mut breaks);
                    page.say(item, &text);
                }
                breaks += usize::from(matches!(inline, Inline::Lines(_)));
            }
        }
        page
    }

    /// What the card and its softkeys are made of. `engine_follows_the_model` checks that
    /// the generator still makes all of it.
    pub fn parts(&self) -> BTreeSet<&'static str> {
        let card = self.card();
        let keys = self.softkeys();
        let links = self.items().into_iter().filter_map(|item| match item {
            Item::Link { task, .. } => Some(task),
            _ => None,
        });
        let timer = card.timer.iter().map(|(_, task)| *task);
        let tasks = keys.iter().map(|key| key.softkey.task);
        let tasks: Vec<_> = tasks.chain(links).chain(timer).collect();
        let mut parts = vec![
            (self.card > 0, "another card"),
            (card.paras.len() > 1, "paragraphs"),
            (tasks.contains(&Task::Prev), "task to go back"),
            (tasks.contains(&Task::Refresh), "task to refresh"),
            (self.task_of(SoftkeyKind::Prev).is_some(), "prev softkey"),
            (keys.iter().any(|key| key.softkey.named), "named softkey"),
            (self.title().is_some(), "title"),
            (card.timer.is_some(), "timer"),
            (keys.iter().any(|key| key.softkey.label.is_some()), "label"),
            (
                card.dos.iter().any(|key| key.task == Task::Noop),
                "idle softkey",
            ),
        ];
        for inline in card.paras.iter().flatten() {
            match inline {
                Inline::Text(_) => parts.push((true, "text")),
                Inline::Var(_) => parts.push((true, "variable in text")),
                Inline::Lines(count) => parts.push((*count > 1, "line break")),
                Inline::Link { words, .. } => parts.push((*words > 100, "tall link")),
                Inline::Input(input) => parts.extend([
                    (input.mask == Mask::Digits, "digits"),
                    (input.mask == Mask::Pin, "four digits"),
                    (input.empty_ok, "optional field"),
                    (input.default.is_some(), "default value"),
                    (input.max_len.is_some(), "length limit"),
                ]),
                Inline::Select { .. } => parts.push((true, "select")),
            }
        }
        let parts = parts.into_iter().filter(|(holds, _)| *holds);
        parts.map(|(_, name)| name).collect()
    }

    /// The draft and the choice count before they are committed.
    pub fn item_text(&self, index: usize, item: &Item) -> String {
        let at = (self.card, index);
        let edit = self.edit.as_ref().filter(|_| index == self.focus);
        match (item, edit) {
            (Item::Link { words: count, .. }, _) => words(*count),
            (Item::Input(input), Some(Edit::Input(draft))) => {
                format!("[{}: {draft}]", var(input.var))
            }
            (Item::Input(input), _) => format!("[{}: {}]", var(input.var), self.inputs[&at]),
            (Item::Select { var, .. }, Some(Edit::Select(option))) => {
                format!("[{var}: {}]", option_label(*option))
            }
            (Item::Select { var, .. }, _) => format!("[{var}: {}]", option_label(self.picks[&at])),
        }
    }

    /// In the order of the text, which is the order of focus.
    pub fn items(&self) -> Vec<Item> {
        let mut selects = 0;
        let item = |inline: &Inline| match inline {
            Inline::Link { words, task } => Some(Item::Link {
                words: *words,
                task: link_task(*task),
            }),
            Inline::Input(input) => Some(Item::Input(input.clone())),
            Inline::Select { var, options } => {
                let (var, options) = (select_var(*var, selects), *options);
                selects += 1;
                Some(Item::Select { var, options })
            }
            Inline::Text(_) | Inline::Lines(_) | Inline::Var(_) => None,
        };
        let inlines = self.card().paras.iter().flatten();
        inlines.filter_map(item).collect()
    }

    pub fn focused(&self) -> Option<Item> {
        self.items().into_iter().nth(self.focus)
    }

    /// The card's softkeys, then those of the template that no softkey of the card
    /// replaces by name. One that does nothing is not offered, but still replaces.
    pub fn softkeys(&self) -> Vec<Offered<'d>> {
        let own = named_softkeys(&self.card().dos);
        let mut added = named_softkeys(&self.deck.template);
        added.retain(|(name, _)| !own.iter().any(|(own, _)| own == name));
        let offered = |from_template| {
            move |(name, softkey)| Offered {
                name,
                softkey,
                from_template,
            }
        };
        own.into_iter()
            .map(offered(false))
            .chain(added.into_iter().map(offered(true)))
            .filter(|offered| offered.softkey.task != Task::Noop)
            .collect()
    }

    /// The task of the first softkey of this type.
    fn task_of(&self, kind: SoftkeyKind) -> Option<Task> {
        let mut softkeys = self.softkeys().into_iter();
        let offered = softkeys.find(|offered| offered.softkey.kind == kind);
        offered.map(|offered| offered.softkey.task)
    }

    /// In an open select this changes the choice. Otherwise it leaves the open field
    /// and moves focus. That is where focus goes on a card that fits the display.
    pub fn up_or_down(&mut self, delta: i32) -> Outcome {
        if self.pick(delta) {
            return Ok(());
        }
        self.commit()?;
        self.focus = wrap(self.focus, delta, self.items().len());
        Ok(())
    }

    /// Follow a link, or open or close a select. For a field, and on a card without
    /// items, the accept softkey comes first. An item that is not on the display is only
    /// shown, from its first row.
    pub fn ok(&mut self, on_display: bool) -> Outcome {
        if !on_display {
            self.shows = Some(Edge::First);
            return Ok(());
        }
        match (self.focused(), self.task_of_ok()) {
            (Some(Item::Link { task, .. }), _) => {
                let outcome = self.run(task);
                // `C5-12`: a link reports no code. `failed_link_changes_no_variable` in
                // `scenarios.rs` records that.
                self.failure = None;
                outcome
            }
            (_, Some(task)) => self.accept(task),
            _ if self.edit.is_some() => self.commit(),
            _ => {
                self.open(true);
                Ok(())
            }
        }
    }

    /// The accept task that OK runs here, if it runs one.
    pub fn task_of_ok(&self) -> Option<Task> {
        match self.focused() {
            None | Some(Item::Input(_)) => self.task_of(SoftkeyKind::Accept),
            Some(Item::Link { .. } | Item::Select { .. }) => None,
        }
    }

    /// Check the focused field even if nobody opened it, and open it if its value is
    /// not allowed. The task is then refused, as it is for any open field.
    ///
    /// `C5-09`: the card's other fields are not checked. `accept_checks_every_field`
    /// records that.
    pub fn accept(&mut self, task: Task) -> Outcome {
        if let (None, Some(Item::Input(input))) = (&self.edit, self.focused()) {
            if !input.allows(&self.text()) {
                self.open(true);
            }
        }
        let outcome = self.run(task);
        if matches!(outcome, Err(Refused::Empty(_))) {
            // `C5-13`, which `docs/waves/BENCH_ENGINE_FOLLOWUPS_PLAN.md` reserves, gives this
            // refusal a code.
            self.failure = None;
        }
        outcome
    }

    pub fn softkey(&mut self, softkey: &Softkey) -> Outcome {
        if softkey.kind == SoftkeyKind::Accept {
            self.accept(softkey.task)
        } else {
            self.run(softkey.task)
        }
    }

    /// Close the open field if it is another item's, and then do what OK does. The item
    /// was on the display when it was clicked. `still_on_display` says whether it is once
    /// that field is closed, because this can move the rows below.
    pub fn click(&mut self, item: usize, still_on_display: bool) -> Outcome {
        if item != self.focus {
            self.commit()?;
            self.focus = item;
        }
        self.ok(still_on_display)
    }

    /// Whether there was anything to do. A `prev` softkey counts even if its task
    /// fails, unless the task is to go back.
    pub fn back(&mut self) -> bool {
        self.back_handled = match self.task_of(SoftkeyKind::Prev) {
            None => self.go_back(),
            Some(task) => {
                let anywhere = !self.history.is_empty();
                self.run(task).is_err() || task != Task::Prev || anywhere
            }
        };
        self.back_handled
    }

    pub fn tick(&mut self, ms: u32) -> Outcome {
        let Some(left) = self.timer_ms else {
            return Ok(());
        };
        let left = left.saturating_sub(ms);
        self.timer_ms = (left > 0).then_some(left);
        match self.card().timer {
            Some((_, task)) if left == 0 && self.timer_has_task() => self.run(task),
            _ => Ok(()),
        }
    }

    pub fn timer_has_task(&self) -> bool {
        matches!(self.card().timer, Some((_, task)) if task != Task::Noop)
    }

    /// Edit the focused field or select, from the value it holds. A select that is not
    /// on the display does not open.
    pub fn open(&mut self, on_display: bool) -> bool {
        match self.focused() {
            Some(Item::Input(_)) => {
                self.edit = Some(Edit::Input(self.text()));
                self.shows = Some(Edge::Last);
                true
            }
            // One visible row is enough, so this does not move the display.
            Some(Item::Select { .. }) if on_display => {
                self.edit = Some(Edit::Select(self.picks[&self.at()]));
                true
            }
            _ => false,
        }
    }

    pub fn type_text(&mut self, text: &str) -> bool {
        let (Some(Edit::Input(_)), Some(Item::Input(input))) = (&self.edit, self.focused()) else {
            return false;
        };
        self.edit = Some(Edit::Input(input.clip(text)));
        self.shows = Some(Edge::Last);
        true
    }

    pub fn pick(&mut self, delta: i32) -> bool {
        let (Some(Edit::Select(option)), Some(Item::Select { options, .. })) =
            (&self.edit, self.focused())
        else {
            return false;
        };
        let option = wrap((*option).into(), delta, options.into());
        self.edit = Some(Edit::Select(option as u8));
        self.shows = Some(Edge::Last);
        true
    }

    /// Forget the draft or the choice.
    pub fn cancel(&mut self) -> bool {
        self.edit.take().is_some()
    }

    /// Close the open field and keep its value, or refuse and leave it open.
    pub fn commit(&mut self) -> Outcome {
        match (self.edit.clone(), self.focused()) {
            (Some(Edit::Input(draft)), Some(Item::Input(input))) => {
                if !input.allows(&draft) {
                    self.shows = Some(Edge::Last);
                    let name = var(input.var);
                    return Err(if draft.is_empty() {
                        // No code, until the same ticket.
                        Refused::Empty(name)
                    } else {
                        self.failure = Some(FORMAT_REJECTED);
                        Refused::Format(name)
                    });
                }
                self.inputs.insert(self.at(), draft.clone());
                self.vars.insert(var(input.var), draft);
            }
            (Some(Edit::Select(option)), Some(Item::Select { var, .. })) => {
                self.picks.insert(self.at(), option);
                self.vars.insert(var, option_value(option));
            }
            _ => {}
        }
        self.edit = None;
        Ok(())
    }

    /// The focused item, as the key of `inputs` and `picks`.
    fn at(&self) -> (usize, usize) {
        (self.card, self.focus)
    }

    /// What the focused input holds.
    fn text(&self) -> String {
        self.inputs.get(&self.at()).cloned().unwrap_or_default()
    }

    /// Commit the open field and do a task. If either fails, nothing has happened, and
    /// the field is still open. A refused field is shown, but a task that fails for
    /// another reason moves nothing.
    fn run(&mut self, task: Task) -> Outcome {
        let before = self.clone();
        let outcome = self.commit().and_then(|()| {
            self.set_select_variables();
            self.act(task)
        });
        if outcome.is_err() {
            let shows = self.shows;
            let failure = Some(self.failure.unwrap_or(TASK_FAILED));
            *self = Self {
                shows,
                failure,
                ..before
            };
        }
        outcome
    }

    fn act(&mut self, task: Task) -> Outcome {
        match task {
            Task::Card(index) => {
                self.history.push(self.card);
                self.pushes += 1;
                self.arrive(usize::from(index) % self.deck.cards().len());
            }
            Task::Missing => return Err(Refused::NoSuchCard),
            Task::External => self.external = true,
            Task::Prev => {
                self.go_back();
            }
            Task::Refresh => {
                self.set_up_fields();
                self.start_timer();
            }
            Task::Noop => {}
        }
        Ok(())
    }

    fn go_back(&mut self) -> bool {
        let card = self.history.pop();
        if let Some(card) = card {
            self.arrive(card);
        }
        card.is_some()
    }

    fn arrive(&mut self, card: usize) {
        self.card = card;
        self.focus = 0;
        self.edit = None;
        self.set_up_fields();
        self.start_timer();
    }

    /// An input keeps the variable if it allows the value, or else takes its default,
    /// or else clears both. A select keeps the variable if one of its options has that
    /// value, or else takes its first. Later ones see what earlier ones did.
    fn set_up_fields(&mut self) {
        for (index, item) in self.items().into_iter().enumerate() {
            let at = (self.card, index);
            match item {
                Item::Link { .. } => {}
                Item::Input(input) => {
                    let name = var(input.var);
                    let default = input.default.map(|index| value(index).to_string());
                    let candidates = [self.vars.remove(&name), default];
                    let allowed = |text: &String| input.allows(text);
                    let text = candidates.into_iter().flatten().find(allowed);
                    self.inputs.insert(at, text.clone().unwrap_or_default());
                    self.vars.extend(text.map(|text| (name, text)));
                }
                Item::Select { var, options } => {
                    let current = self.vars.get(&var);
                    let option =
                        (0..options).find(|option| current == Some(&option_value(*option)));
                    let option = option.unwrap_or(0);
                    self.picks.insert(at, option);
                    self.vars.insert(var, option_value(option));
                }
            }
        }
    }

    fn set_select_variables(&mut self) {
        for (index, item) in self.items().into_iter().enumerate() {
            if let Item::Select { var, .. } = item {
                let option = self.picks[&(self.card, index)];
                self.vars.insert(var, option_value(option));
            }
        }
    }

    fn start_timer(&mut self) {
        self.timer_ms = match self.card().timer {
            None | Some((0, _)) => None,
            Some((tenths, _)) => Some(u32::from(tenths) * 100),
        };
    }
}

/// Move through a list that has no ends.
fn wrap(at: usize, delta: i32, total: usize) -> usize {
    (at as i32 + delta)
        .checked_rem_euclid(total as i32)
        .unwrap_or(0) as usize
}
