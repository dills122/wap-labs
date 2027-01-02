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
mod scenarios;

/// Everything that uses `proptest`, which is not built for WASM.
#[cfg(not(target_arch = "wasm32"))]
mod generated {
    use std::cell::RefCell;
    use std::env;

    use proptest::collection::vec;
    use proptest::prelude::{any, ProptestConfig, Strategy};
    use proptest::test_runner::{RngSeed, TestCaseError, TestRunner};

    use crate::decode::{decode, Record};
    use crate::driver::{load, run, Scenario, Seen, SITUATIONS};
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
        let seen = check(false, 256, run);
        // Another seed or number of cases gives other counts.
        let fixed = ["PROPTEST_CASES", "PROPTEST_RNG_SEED"]
            .iter()
            .all(|name| env::var_os(name).is_none());
        if fixed {
            let rare: Vec<_> = SITUATIONS
                .iter()
                .filter(|name| seen.get(*name).is_none_or(|count| *count < 5))
                .collect();
            assert!(rare.is_empty(), "{rare:?} came up too rarely: {seen:#?}");
        }
    }
}
