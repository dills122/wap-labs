//! Checks the engine against a simple model of its own rules, on generated decks
//! and input sequences. Like every integration test, it loads decks through the
//! strict public loader.
//!
//! A failure prints the smallest scenario that still fails, and its WML. The seed
//! is fixed, so the same failure comes back on the next run. Add the scenario to
//! `scenarios.rs` once its cause is known.
#![cfg(any(not(target_arch = "wasm32"), feature = "wasm-bindings"))]

mod deck;
mod decode;
mod driver;
mod model;
mod rules;
mod scenarios;
mod scroll;

use driver::{run, sweep, Seen};

#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn named_scenarios_follow_the_model() {
    for (name, scenario) in scenarios::all() {
        let result = run(&scenario, &mut Seen::new()).and_then(|()| sweep(&scenario));
        if let Err(error) = result {
            panic!("{name}: {error}");
        }
    }
}

/// Fails when a defect that the model imitates has been fixed, and says what to do then.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn imitated_behaviour_is_unchanged() {
    let changed: Vec<_> = scenarios::imitated()
        .into_iter()
        .filter_map(|imitated| {
            let error = run(&imitated.scenario, &mut Seen::new()).err()?;
            let (ticket, then) = (imitated.ticket, imitated.then);
            Some(format!(
                "{ticket} may be done. If other tests fail too, look at those first. \
                 If it is done: {then}\n{error}"
            ))
        })
        .collect();
    assert!(changed.is_empty(), "{}", changed.join("\n\n"));
}

/// The same 64 scenarios on native and WASM, from a fixed sequence of bytes.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen_test::wasm_bindgen_test)]
#[cfg_attr(not(target_arch = "wasm32"), test)]
fn both_targets_follow_the_model() {
    let mut state = 1_u32;
    let mut next_byte = || {
        // xorshift32
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        state.to_be_bytes()[0]
    };
    for number in 0..64 {
        let bytes: Vec<u8> = (0..241).map(|_| next_byte()).collect();
        let scenario = decode::from_bytes(&bytes);
        if let Err(error) = run(&scenario, &mut Seen::new()) {
            panic!("scenario {number}: {error}\n{scenario:#?}");
        }
    }
}

/// Everything that uses `proptest`, which is not built for WASM.
#[cfg(not(target_arch = "wasm32"))]
mod generated {
    use std::cell::RefCell;
    use std::env;

    use proptest::collection::vec;
    use proptest::prelude::{any, ProptestConfig, Strategy};
    use proptest::test_runner::{RngSeed, TestCaseError, TestRunner};

    use crate::decode::{decode, Record};
    use crate::driver::{load, run, sweep, Scenario, Seen};
    use crate::rules::same;

    /// What the fixed seed must come across, and how often, for the tests to be worth
    /// running. Each limit is about a third of what it was when the line was written.
    const SITUATIONS: [(&str, u32); 46] = [
        ("OK accept done", 40),
        ("OK accept refused", 15),
        ("OK on a hidden item", 15),
        ("softkey accept done", 50),
        ("softkey accept refused", 7),
        ("template softkey", 60),
        ("leaving a field refused", 60),
        ("Up", 160),
        ("Down", 300),
        ("click", 80),
        ("wheel", 30),
        ("opened", 25),
        ("closed", 7),
        ("cancelled", 9),
        ("typed", 15),
        ("picked", 5),
        ("timer ran its task", 5),
        ("Back", 20),
        ("Back with no history", 40),
        ("missing card", 40),
        ("external request", 40),
        ("item shown", 20),
        ("key moved focus", 50),
        ("key scrolled", 50),
        ("key wrapped", 25),
        ("another width", 800),
        ("another card", 350),
        ("paragraphs", 600),
        ("task to go back", 300),
        ("task to refresh", 550),
        ("prev softkey", 600),
        ("named softkey", 850),
        ("title", 150),
        ("timer", 300),
        ("label", 800),
        ("idle softkey", 250),
        ("text", 800),
        ("select", 700),
        ("variable in text", 350),
        ("line break", 250),
        ("tall link", 130),
        ("digits", 400),
        ("four digits", 500),
        ("optional field", 600),
        ("default value", 700),
        ("length limit", 400),
    ];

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
    fn keys_read_the_whole_card() {
        check(false, 64, |scenario, _| sweep(scenario));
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
                .filter(|(name, least)| seen.get(name).is_none_or(|count| count < least))
                .collect();
            assert!(rare.is_empty(), "{rare:?} came up too rarely: {seen:#?}");
        }
    }
}
