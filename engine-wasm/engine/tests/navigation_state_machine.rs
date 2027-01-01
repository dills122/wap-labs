//! Check every four-command sequence through the public engine, including its
//! strict loader. A failing assertion prints the sequence needed to replay it.
use wavenav_engine::WmlEngine;

const DECK: &str = r##"<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml>
  <card id="home" ontimer="#away">
    <timer value="1"/>
    <p><a href="#away">Go</a><a href="#home">Repeat</a><a href="#broken">Fail</a></p>
  </card>
  <card id="away" ontimer="#home">
    <timer value="2"/>
    <p><a href="#home">Return</a></p>
  </card>
  <card id="broken" newcontext="true" onenterforward="#missing"><p>Unreachable</p></card>
</wml>"##;

#[derive(Clone, Copy, Debug)]
enum Command {
    Up,
    Down,
    Enter,
    Back,
    Tick(u32),
}

#[derive(Clone)]
struct Model {
    initial_epoch: u32,
    card: &'static str,
    history: Vec<&'static str>,
    pushes: u32,
    focus: u32,
    wakeup_ms: u32,
}

impl Model {
    fn enter(&mut self, card: &'static str) {
        self.card = card;
        self.focus = 0;
        self.wakeup_ms = if card == "home" { 100 } else { 200 };
    }

    fn step(&mut self, command: Command) -> Result<(), &'static str> {
        use Command::*;
        let other = if self.card == "home" { "away" } else { "home" };
        let destination = match command {
            Up | Down => {
                if self.card == "home" {
                    self.focus = match command {
                        Up => [2, 0, 1][self.focus as usize],
                        _ => [1, 2, 0][self.focus as usize],
                    };
                }
                return Ok(());
            }
            Back => {
                if let Some(card) = self.history.pop() {
                    self.enter(card);
                }
                return Ok(());
            }
            Tick(ms) if ms < self.wakeup_ms => {
                self.wakeup_ms -= ms;
                return Ok(());
            }
            // A coarse host tick fires only the timer that was already running.
            Tick(_) => other,
            Enter => match self.focus {
                0 => other,
                1 => "home",
                _ => return Err("Card id not found"),
            },
        };
        self.history.push(self.card);
        self.pushes += 1;
        self.enter(destination);
        Ok(())
    }

    fn check(&self, engine: &WmlEngine, path: &[Command]) {
        let frame = engine
            .render_frame()
            .unwrap_or_else(|err| panic!("{path:?}: {err:?}"));
        assert_eq!(frame.card.id, self.card, "{path:?}");
        assert_eq!(frame.focus.map(|f| f.index), Some(self.focus), "{path:?}");
        assert_eq!(frame.back_available, !self.history.is_empty(), "{path:?}");
        assert_eq!(engine.history_push_sequence(), self.pushes, "{path:?}");
        assert_eq!(
            engine.next_timer_wakeup_ms(),
            Some(self.wakeup_ms),
            "{path:?}"
        );
        // A failed newcontext entry must also restore the previous context.
        assert_eq!(
            engine.browser_context_epoch(),
            self.initial_epoch,
            "{path:?}"
        );
        assert_eq!(engine.external_navigation_intent(), None, "{path:?}");
        assert_eq!(
            engine.get_var("marker".into()).as_deref(),
            Some("kept"),
            "{path:?}"
        );
    }
}

fn explore(mut engine: WmlEngine, model: &Model, path: &mut Vec<Command>) {
    use Command::*;
    model.check(&engine, path);
    if path.len() == 4 {
        // Observe the actual history, including consecutive visits to the same card.
        for &card in model.history.iter().rev() {
            assert!(engine.navigate_back(), "{path:?}");
            assert_eq!(engine.active_card_id().as_deref(), Ok(card), "{path:?}");
        }
        assert!(!engine.navigate_back(), "{path:?}");
        return;
    }

    for command in [Up, Down, Enter, Back, Tick(99), Tick(1), Tick(u32::MAX)] {
        path.push(command);
        let mut next = engine.clone();
        let result = match command {
            Up => next.handle_key("up".into()),
            Down => next.handle_key("down".into()),
            Enter => next.handle_key("enter".into()),
            Back => {
                assert_eq!(next.navigate_back(), !model.history.is_empty(), "{path:?}");
                Ok(())
            }
            Tick(ms) => next.advance_time_ms(ms),
        };
        let mut expected = model.clone();
        assert_eq!(
            result,
            expected.step(command).map_err(String::from),
            "{path:?}"
        );
        explore(next, &expected, path);
        path.pop();
    }
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn navigation_matches_model_across_key_timer_and_back_sequences() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck_context(
            DECK,
            "https://example.test/nav.wml",
            "text/vnd.wap.wml",
            None,
        )
        .unwrap();
    assert!(engine.set_var("marker".into(), "kept".into()));
    let model = Model {
        initial_epoch: engine.browser_context_epoch(),
        card: "home",
        history: Vec::new(),
        pushes: 0,
        focus: 0,
        wakeup_ms: 100,
    };
    explore(engine, &model, &mut Vec::new());
}
