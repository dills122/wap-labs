//! Checks the engine against a simple model of its own rules, on generated decks
//! and input sequences. Like every integration test, it loads decks through the
//! strict public loader.
//!
//! A failure prints the smallest scenario that still fails, and its WML. The seed
//! is fixed, so the same failure comes back on the next run. Add the scenario to
//! `scenarios.rs` once its cause is known.
// Nothing runs on WASM yet.
#![cfg(not(target_arch = "wasm32"))]

mod deck;
mod decode;
mod driver;
mod model;
mod rules;

/// Everything that uses `proptest`, which is not built for WASM.
#[cfg(not(target_arch = "wasm32"))]
mod generated {
    use std::cell::RefCell;
    use std::env;

    use proptest::collection::vec;
    use proptest::prelude::{any, ProptestConfig, Strategy};
    use proptest::test_runner::{RngSeed, TestCaseError, TestRunner};

    use crate::deck::Inline;
    use crate::decode::{decode, Record};
    use crate::driver::{load, run, Scenario, Seen};
    use crate::rules::same;

    /// `PROPTEST_RNG_SEED` and `PROPTEST_CASES`, when set, win. There is no file of
    /// failing seeds: a seed means something else as soon as the generator changes.
    fn config(cases: u32) -> ProptestConfig {
        let from_env = ProptestConfig::default();
        ProptestConfig {
            cases: match env::var_os("PROPTEST_CASES") {
                Some(_) => from_env.cases,
                None => cases,
            },
            rng_seed: match from_env.rng_seed {
                RngSeed::Random => RngSeed::Fixed(1),
                seed => seed,
            },
            failure_persistence: None,
            max_shrink_iters: 20_000,
            ..from_env
        }
    }

    /// Check a rule on generated scenarios, and say how often each situation came up.
    fn check(wild: bool, cases: u32, rule: fn(&Scenario, &mut Seen) -> Result<(), String>) -> Seen {
        let seen = RefCell::new(Seen::new());
        let scenarios = vec(any::<Record>(), 0..80).prop_map(move |records| decode(&records, wild));
        let result = TestRunner::new(config(cases)).run(&scenarios, |scenario| {
            rule(&scenario, &mut seen.borrow_mut()).map_err(TestCaseError::fail)
        });
        if let Err(error) = result {
            panic!("{error}");
        }
        seen.into_inner()
    }

    #[test]
    fn every_generated_deck_loads() {
        fn loads(scenario: &Scenario, _: &mut Seen) -> Result<(), String> {
            let diagnostics = load(scenario).map(|engine| engine.last_wml_load_diagnostics());
            same("diagnostics", diagnostics, Ok(Vec::new()))
                .map_err(|error| format!("{error}\n{}", scenario.deck.to_wml()))
        }
        check(false, 256, loads);
        check(true, 256, loads);
    }

    #[test]
    fn engine_keeps_the_frame_rules() {
        check(true, 128, run);
    }

    #[test]
    fn engine_follows_the_model() {
        check(false, 256, |scenario, seen| {
            run(&without_fields(scenario), seen)
        });
    }

    /// Task 4 models fields and removes this.
    fn without_fields(scenario: &Scenario) -> Scenario {
        let mut scenario = scenario.clone();
        let paras = scenario
            .deck
            .cards
            .iter_mut()
            .flat_map(|card| &mut card.paras);
        for inline in paras.flatten() {
            if matches!(inline, Inline::Input(_) | Inline::Select { .. }) {
                *inline = Inline::Text(1);
            }
        }
        scenario
    }
}
