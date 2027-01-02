# wavenav_engine (Rust crate)

Core Rust crate for the WaveNav runtime with native and WASM targets.

## Prerequisites

- `rustc`
- `cargo`
- `wasm-pack`

## Commands

Run from `engine-wasm/engine`.

Build wasm package:

```bash
wasm-pack build --target web --out-dir ../pkg
```

Check native + wasm targets:

```bash
cargo check
cargo check --target wasm32-unknown-unknown
```

Run tests:

```bash
cargo test
```

Compare the engine with a model of its rules, on generated decks and input sequences. This is part of
`cargo test`. The second command, from the repo root, runs many more cases with a new seed:

```bash
cargo test --test engine_model
make test-rust-engine-deep
```

A failure prints the smallest scenario that still fails. `PROPTEST_CASES` and `PROPTEST_RNG_SEED` set the number
of cases and the seed. `fuzz/README.md` describes the fuzz target that runs the same checks.

Run clippy:

```bash
cargo clippy --all-targets --all-features -- -D warnings
```

Generate rustdoc API docs:

```bash
cargo doc --no-deps --open
```

Run coverage summary (optional):

```bash
# install once:
cargo install cargo-llvm-cov

# from repo root:
make coverage-rust
```

Check compile only:

```bash
cargo check
```

## Output

`wasm-pack` writes browser-consumable artifacts to:

- `engine-wasm/pkg/`
