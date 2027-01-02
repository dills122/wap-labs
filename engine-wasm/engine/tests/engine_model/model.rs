//! What the engine should do, as simply as it can be said. Written from
//! `engine-wasm/contracts/wml-engine.ts` and the tickets, not from the engine's
//! code. When the two disagree, one of them is wrong: find out which, and do not
//! copy the engine here to make a test pass.

use crate::deck::{link_task, named_softkeys, Card, Deck, Inline, SoftkeyKind, Task};

/// The engine reports an error, for a reason that the model does not give.
#[derive(Debug)]
pub struct Refused;

pub type Outcome = Result<(), Refused>;

/// What can take focus.
pub enum Item {
    Link(Task),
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
}

impl<'d> Model<'d> {
    /// `None` for a wild deck.
    pub fn new(deck: &'d Deck) -> Option<Self> {
        let wild = |card: &Card| {
            card.new_context || card.on_forward.is_some() || card.on_backward.is_some()
        };
        // Task 4 models fields.
        let field = |inline: &Inline| matches!(inline, Inline::Input(_) | Inline::Select { .. });
        let fields = |card: &Card| card.paras.iter().flatten().any(field);
        if deck.cards().iter().any(|card| wild(card) || fields(card)) {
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
        };
        model.arrive(0);
        Some(model)
    }

    fn card(&self) -> &'d Card {
        &self.deck.cards()[self.card]
    }

    /// In the order of the text, which is the order of focus.
    pub fn items(&self) -> Vec<Item> {
        let inlines = self.card().paras.iter().flatten();
        let item = |inline: &Inline| match inline {
            Inline::Link { task, .. } => Some(Item::Link(link_task(*task))),
            _ => None,
        };
        inlines.filter_map(item).collect()
    }

    pub fn focused(&self) -> Option<Item> {
        self.items().into_iter().nth(self.focus)
    }

    /// The card's softkeys, then those of the template that no softkey of the card
    /// replaces by name. One that does nothing is not offered, but still replaces.
    pub fn softkeys(&self) -> Vec<(String, SoftkeyKind, Task)> {
        let own = named_softkeys(&self.card().dos);
        let mut added = named_softkeys(&self.deck.template);
        added.retain(|(name, _)| !own.iter().any(|(own, _)| own == name));
        own.into_iter()
            .chain(added)
            .filter(|(_, softkey)| softkey.task != Task::Noop)
            .map(|(name, softkey)| (name, softkey.kind, softkey.task))
            .collect()
    }

    /// The task of the first softkey of this type.
    fn task_of(&self, kind: SoftkeyKind) -> Option<Task> {
        let softkeys = self.softkeys();
        let mut tasks = softkeys.into_iter().filter(|(_, k, _)| *k == kind);
        tasks.next().map(|(_, _, task)| task)
    }

    /// On a card that fits the display. Elsewhere this does not say where focus goes.
    pub fn up_or_down(&mut self, delta: i32) -> Outcome {
        self.focus = wrap(self.focus, delta, self.items().len());
        Ok(())
    }

    pub fn ok(&mut self) -> Outcome {
        match self.focused() {
            Some(Item::Link(task)) => self.run(task),
            None => match self.task_of(SoftkeyKind::Accept) {
                Some(task) => self.run(task),
                None => Ok(()),
            },
        }
    }

    pub fn softkey(&mut self, _kind: SoftkeyKind, task: Task) -> Outcome {
        self.run(task)
    }

    pub fn click(&mut self, item: usize) -> Outcome {
        self.focus = item;
        self.ok()
    }

    /// Whether there was anything to do. A `prev` softkey counts even if its task
    /// fails, unless the task is to go back.
    pub fn back(&mut self) -> bool {
        let anywhere = !self.history.is_empty();
        let task = self.task_of(SoftkeyKind::Prev);
        let outcome = self.run(task.unwrap_or(Task::Prev));
        anywhere || outcome.is_err() || task.is_some_and(|task| task != Task::Prev)
    }

    pub fn tick(&mut self, ms: u32) -> Outcome {
        let Some(left) = self.timer_ms else {
            return Ok(());
        };
        let left = left.saturating_sub(ms);
        self.timer_ms = (left > 0).then_some(left);
        match self.card().timer {
            Some((_, task)) if left == 0 && task != Task::Noop => self.run(task),
            _ => Ok(()),
        }
    }

    /// Do all of a task, or nothing.
    fn run(&mut self, task: Task) -> Outcome {
        let before = self.clone();
        let outcome = self.act(task);
        if outcome.is_err() {
            *self = before;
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
            Task::Missing => return Err(Refused),
            Task::External => self.external = true,
            Task::Prev => {
                if let Some(card) = self.history.pop() {
                    self.arrive(card);
                }
            }
            Task::Refresh => self.start_timer(),
            Task::Noop => {}
        }
        Ok(())
    }

    fn arrive(&mut self, card: usize) {
        self.card = card;
        self.focus = 0;
        self.start_timer();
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
