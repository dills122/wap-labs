# WaveNav Engine (engine-wasm)

Rust WML runtime engine with dual targets (native + WebAssembly) (MVP).

## Objective

Run the WaveNav WML deck/card runtime in Waves host environments (WASM browser harness and native/Tauri host path) and emit host-consumable structured render output.

## Full Environment Setup

This section is the expected setup for a clean machine.

### 1) System prerequisites

- `git`
- `node` 20.19+ (or 22.12+) and `npm`
- Rust toolchain (`rustup`, `rustc`, `cargo`)
- `wasm-pack`

### 2) Install prerequisites

macOS (Homebrew):

```bash
brew install node rustup-init wasm-pack
rustup-init -y
source "$HOME/.cargo/env"
```

Ubuntu/Debian:

```bash
sudo apt-get update
sudo apt-get install -y curl build-essential pkg-config libssl-dev nodejs npm
curl https://sh.rustup.rs -sSf | sh -s -- -y
source "$HOME/.cargo/env"
cargo install wasm-pack
```

### 3) Verify toolchain

```bash
node --version
npm --version
rustc --version
cargo --version
wasm-pack --version
```

### 4) Build native Rust library

From repo root:

```bash
cd engine-wasm/engine
cargo build
```

### 5) Build WASM package

From repo root:

```bash
cd engine-wasm/engine
wasm-pack build --target web --out-dir ../pkg
```

Expected output directory:

- `engine-wasm/pkg/`

### 6) Run Rust tests

```bash
cd engine-wasm/engine
cargo test
```

### 7) Consume from host app

- Import generated package from `engine-wasm/pkg`
- Use the handwritten method facade in `engine-wasm/contracts/wml-engine.ts`; its serialized DTOs
  are generated from engine-owned Rust serde metadata as documented in
  `engine-wasm/contracts/README.md`
- See the canonical presentation-frame canvas renderer in `engine-wasm/host-sample/renderer.ts`.
  The sample viewport consumes `renderFrame()` rows and segments directly; it does not use the
  legacy `RenderList` compatibility path. Pointer activation sends only the current `frameId` and
  logical column/row coordinates back through `handleInput()`; wheel input sends a signed row
  delta, and the Up and Down keys scroll too when no link or field is in reach. Target lookup,
  viewport offset, and scroll clamping stay in the engine.

### 8) Quick local harness (no Electron)

```bash
cd engine-wasm/host-sample
npm install
npm run dev
```

Then open the printed local URL and use the in-browser tester.

## Rust source layout

Engine entry and bindings:
- `engine/src/lib.rs` (crate root and `WmlEngine` state)
- `engine/src/engine_public_api.rs` (public Rust API surface)
- `engine/src/engine_runtime_internal.rs` (internal runtime transitions and navigation/timer behavior)
- `engine/src/engine_script_types.rs` (script outcomes, literals, and classification helpers)
- `engine/src/engine_wasm_bindings.rs` (wasm-bindgen JS boundary wrappers)
- `engine/src/engine_tests.rs` (engine integration-style unit tests)

Parser:
- `engine/src/parser/wml_parser/mod.rs` (public parser entrypoint `parse_wml`)
- `engine/src/parser/wml_parser/actions.rs` (`<do>`, `<onevent>`, task/timer action parsing)
- `engine/src/parser/wml_parser/nodes.rs` (card and inline node parsing)
- `engine/src/parser/wml_parser/xml.rs` (XML tokenization via `quick-xml`, XML 1.0 character validation for literals and numeric references, and normalized element/text tree)
- `engine/src/parser/wml_parser/tests.rs` (parser tests)

Core runtime/rendering support:
- `engine/src/runtime/deck.rs`
- `engine/src/runtime/card.rs`
- `engine/src/runtime/node.rs`
- `engine/src/layout/flow_layout.rs`
- `engine/src/nav/focus.rs`
- `engine/src/render/frame.rs` (canonical versioned presentation-frame and typed-input DTOs)
- `engine/src/render/render_list.rs`

Wavescript runtime:
- `engine/src/wavescript/vm.rs` + `engine/src/wavescript/vm_tests.rs`
- `engine/src/wavescript/stdlib/wmlbrowser.rs` + `engine/src/wavescript/stdlib/wmlbrowser_tests.rs`
- `engine/src/wavescript/decoder.rs`, `engine/src/wavescript/value.rs`

Placement guidance:
- Keep parser changes inside `parser/wml_parser/*` by concern (`actions`, `nodes`, `xml`) instead of growing `mod.rs`.
- Keep wasm-only boundary code in `engine_wasm_bindings.rs`; runtime semantics stay in engine/runtime/parser modules.

## MVP support

Supported elements:

- `<wml>`
- `<card id="...">`
- `<p>`
- `<br/>`
- `<a href="...">`
- `#cardId` navigation
- text-style `<input>` edit/commit/cancel baseline
- single-select `<select>/<option>` interaction baseline
- deterministic timer simulation through `advanceTimeMs(...)`

Still out of scope or partial:

- multi-select behavior
- advanced input-mask validation semantics
- images, tables, and broader markup breadth
- strict Dialogs identifiers and interactive result round-trips tracked by
  `WMLS-504`/`WMLS-505`

Partially supported (phase W0 baseline and active follow-ons):

- Script href execution for registered `.wmlsc` units
- `WMLBrowser` subset: `getVar`, `setVar`, `go`, `prev`
- Deferred post-invocation navigation application (`go`/`prev`)
- Card-entry events: `<onevent type="onenterforward">` and `<onevent type="onenterbackward">` with `<go href>`
- Task-model `prev`/`refresh` support in `<do type="accept">` and `<onevent type="onenterforward|onenterbackward">`
- Immediate timer dispatch for `<timer value="0"/>` with `<onevent type="ontimer">`

## WASM API

- `loadDeck(xml: string)`
- `loadDeckContext(wmlXml: string, baseUrl: string, contentType: string, rawBytesBase64?: string, referringUrl?: string)`
- `renderFrame(): EnginePresentationFrame` (canonical host presentation path)
- `render(): RenderList` (legacy compatibility path during the remaining F1/F4 cutover)
- `handleKey(key: 'up' | 'down' | 'enter')`
- `handleInput(event: EngineInputEvent)`
- `advanceTimeMs(deltaMs: number)` (deterministic timer simulation)
- `navigateToCard(id: string)`

Additional helpers:

- `setViewportCols(cols: number)`
- `activeCardId()`
- `focusedLinkIndex()`
- `baseUrl()`
- `contentType()`
- `deckLanguage()`
- `activeCardLanguage()`
- `externalNavigationIntent()`
- `clearExternalNavigationIntent()`
- `getVar(name: string)`
- `setVar(name: string, value: string)`
- `invokeScriptRef(src: string)` (runtime invocation + post-invocation effect application)
- `invokeScriptRefFunction(src: string, functionName: string)`
- `invokeScriptRefCall(src: string, functionName: string, args: ScriptCallArgLiteral[])`
- `executeScriptRef(...)` / `executeScriptRefFunction(...)` / `executeScriptRefCall(...)` (raw execution outcome only)

## Native API

Native hosts (including future Tauri backend integration) call `WmlEngine` directly from Rust.
Behavior must stay aligned with the WASM API for:

- deck loading and metadata handling
- navigation and focus transitions
- canonical `EnginePresentationFrame` ordering and shape, with equivalent legacy `RenderList`
  compatibility output during the remaining cutover
- input row text with evaluated WML 1.3 titles, the variable-name fallback for empty
  or absent titles, and masked password values. Input selection identifies the variable by name
- evaluated `card.title` in the presentation frame; when absent, `undefined` in WASM and `null` in
  native JSON
- typed key/action/click input behavior and trace semantics
- script execution/invocation outcomes
- trace entry semantics

Type contract:

- `engine-wasm/contracts/wml-engine.ts`
- `engine-wasm/contracts/generated/runtime-dtos.ts` (generated; Rust serde types are authoritative)
- `docs/wml-engine/requirements-matrix.md`
- `docs/wml-engine/ticket-plan.md`
- `docs/waves/RUNTIME_MARKUP_SPEC_TRACEABILITY.md`
- `docs/waves/CONTRACT_REQUIREMENTS_MAPPING.md`
- `docs/waves/SPEC_TEST_COVERAGE.md`

## Next implementation slice

1. Preserve the completed `WML-2` parser/validation baseline: `WML-201`
   (175/175 mapped WML clauses), `WML-202` (30/30), `WML-203` (68/68),
   `WML-204` (23/23), and `WML-205` (3/3).
2. Preserve completed `WML-302` variable/setvar evidence (20/20 directly
   mapped clauses) and `WML-303` task/event/BACK/softkey precedence evidence
   (27/27 directly mapped clauses), plus completed `WML-305` native timer
   lifecycle and target-parity evidence (10/10) and `WML-309` frame-affordance
   presentation evidence (3/3).
3. Keep the remaining `WML-3` work additive without reopening those completed slices.
4. Keep host fetching at the browser boundary and WBXML decoding in transport;
   preserve the completed `D0-01` and WBP-06/F0 contract namespaces and the `W1-06`
   boundary. Continue the `M1-09` frame renderer/input migration through F1/F2 without removing
   the legacy compatibility methods until their declared cutover gate, and keep `M1-03` queued
   unless generator expansion directly unblocks an active compliance baton.

## Current checklist (planning/execution)

- [x] Complete Phase A todos in `docs/wml-engine/work-items.md` (`A2-03`, `A3-01`, `A3-02`, `A4-01`, `A4-02`)
- [ ] Keep engine contract and transport/browser mapping synced
- [ ] Expand fixture corpus to cover pending `RQ-RMK-*` and `RQ-WAE-*` groups
- [x] Add parity-critical native/wasm regression coverage (`M1-02`)
- [x] Harden parser robustness for malformed/edge markup fixtures (`M1-07`)
- [x] Decompose high-churn engine file boundaries without behavior changes (`M1-08`, engine scope)
- [x] Implement history fidelity follow-up (`A5-01`)
- [x] Implement minimal text-input interaction baseline (`A5-04`)
- [x] Implement select/option interaction baseline (`A5-05`)
- [x] Implement active MVP form-submit hardening slice (`A5-06`)
- [x] Implement inter-card task pipeline conformance follow-up (`A5-02`)
- [x] Implement WML timer lifecycle follow-up (`A5-03`)
- [x] Implement input-mask/commit semantics follow-up (`B5-01`)

## Troubleshooting

- Compile error around `href="#..."` in Rust tests: use raw string delimiters `r##"..."##` in fixtures that contain `"#`.
- `wasm-pack: command not found`: install with `cargo install wasm-pack` and reopen shell.
- `No such file or directory: ../pkg`: ensure command is run from `engine-wasm/engine`.
