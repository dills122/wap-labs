# engine-wasm fuzzing

This directory contains cargo-fuzz targets for the WML engine crate.

## Setup

```bash
rustup install nightly
cargo +nightly install cargo-fuzz
```

From `engine-wasm/engine`:

```bash
cargo +nightly fuzz init
```

The initialization step creates expected `fuzz/` scaffolding, but this repo already includes
a curated target and corpus at `engine-wasm/engine/fuzz/`.

## Run the WML deck target

```bash
cd engine-wasm/engine
cargo +nightly fuzz run engine_wml_fuzzer
```

To replay a crash:

```bash
cargo +nightly fuzz run engine_wml_fuzzer fuzz/artifacts/engine_wml_fuzzer/crash-<hash>
```

Curated regression seeds are stored under `fuzz/corpus/engine_wml_fuzzer/` with a
`seed-` prefix (see `.gitignore` at the repo root — the corpus directory is untracked
by default so ad-hoc/mutated corpus entries discovered by running the fuzzer locally
don't get committed, but the `seed-*` naming convention is carved out and tracked
deliberately):

- `seed-nav-cycle-two-card.wml` loads as WML 1.3 text on card `a`. Pressing Enter
  follows its link to card `b`. Pressing Enter again follows the return link to `a`.
- `seed-nav-recursive-card-entry.wml` loads as WML 1.3 text with two cards whose
  `onenterforward` actions target each other (and whose `onenterbackward` actions use
  `<prev/>`). Pressing Enter on the start card's link hits the bounded
  navigation-recursion guard (`MAX_NAV_DISPATCH_DEPTH`) and returns the
  `dispatch depth exceeded` error, leaving the engine on the start card.
- `seed-deep-nesting-near-depth-limit.wml` exceeds the XML tree nesting limit during
  tree construction. The loader rejects it with an `invalid` nesting-depth diagnostic.

From `engine-wasm/engine`, run `cargo test --test fuzz_corpus` to verify these
expectations against the committed seeds. This preflight also runs with `cargo test`
and uses the normal text loader without nightly Rust or libFuzzer.

## Target behavior

`engine_wml_fuzzer`:

- Loads fuzzed input as WML XML with `load_deck_context`.
- Performs render, navigation-key, and timer operations.
- Verifies core runtime paths remain panic-free under invalid or malformed decks.

`engine_model_fuzzer`:

- Turns the input into a small valid deck and a sequence of keys, softkeys, clicks, edits, and time.
- Runs the same checks as `cargo test --test engine_model`, whose files it shares: frame rules, and a model
  of the engine that is compared with it after every step.
- Finds wrong behaviour, and not only panics.

## Run the model target

```bash
cd engine-wasm/engine
cargo +nightly fuzz run engine_model_fuzzer -- -max_len=481
```

An input is one settings byte and up to 120 records of four bytes, so more than 481 bytes are never read.

A crash prints the broken rule, the deck, and the scenario. Shrink it with
`cargo +nightly fuzz tmin engine_model_fuzzer <crash file>`. Then add the scenario to
`tests/engine_model/scenarios.rs`, where it runs on every `cargo test`, and commit the file as
`seed-<ticket>-<what>`.

The 16 files `seed-mixed-00` to `seed-mixed-15` hold pseudo-random bytes, so that fuzzing starts from long
scenarios. They are never regenerated: what a record means may change, and any bytes will do.

## Runs in CI

`.github/workflows/engine-fuzz.yml` runs both targets every week, and briefly on pull requests that touch the
engine.
