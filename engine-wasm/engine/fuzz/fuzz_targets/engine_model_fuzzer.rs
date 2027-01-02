#![no_main]
//! Turns bytes into a deck and an input sequence, and checks the engine against the
//! same model and rules as `cargo test --test engine_model`. That test and this target
//! share every file but their own.

use libfuzzer_sys::fuzz_target;

#[path = "../../tests/engine_model/deck.rs"]
mod deck;
#[path = "../../tests/engine_model/decode.rs"]
mod decode;
// `cargo test` also holds Up and Down, which would take too long here.
#[allow(dead_code)]
#[path = "../../tests/engine_model/driver.rs"]
mod driver;
#[path = "../../tests/engine_model/model.rs"]
mod model;
#[path = "../../tests/engine_model/rules.rs"]
mod rules;
#[allow(dead_code)]
#[path = "../../tests/engine_model/scroll.rs"]
mod scroll;

fuzz_target!(|data: &[u8]| {
    let scenario = decode::from_bytes(data);
    if let Err(error) = driver::run(&scenario, &mut driver::Seen::new()) {
        panic!("{error}\n{scenario:#?}");
    }
});
