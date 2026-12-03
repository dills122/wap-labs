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
- `seed-deep-nesting-near-depth-limit.wml` exceeds the XML tree nesting limit during
  tree construction. The loader rejects it with an `invalid` nesting-depth diagnostic.

From `engine-wasm/engine`, run `cargo test --test fuzz_corpus` to verify these
expectations against the committed seeds. This preflight also runs with `cargo test`
and uses the normal text loader without nightly Rust or libFuzzer.

## Target behavior

- Loads fuzzed input as WML XML with `load_deck_context`.
- Performs render, navigation-key, and timer operations.
- Verifies core runtime paths remain panic-free under invalid or malformed decks.
