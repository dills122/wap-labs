# WaveNav Engine Contracts

`wml-engine.ts` is the handwritten, target-aware engine method facade. The serialized payload
types it imports from `generated/runtime-dtos.ts` are generated from the serde-visible Rust types
in `engine-wasm/engine`; do not hand-edit the generated file or duplicate those shapes in the
facade.

This is the additive serialized-DTO projection used by the legacy runtime methods, the D0-01
`EngineDebug*` namespace, and the WBP-06/F0 frame-and-input boundary. It does not activate the
broader M1-03 proposal to generate the complete native/WASM method API.

The committed projection carries its generator, schema version, and canonical source paths in its
header. Regenerate or verify it from the repository root with:

```sh
pnpm --dir engine-wasm/host-sample run contracts:generate
pnpm --dir engine-wasm/host-sample run contracts:check
```

`contracts:check` regenerates from Rust and fails on tracked drift. Native serde fixtures and WASM
boundary tests separately pin representative render, error, navigation-effect, and exact-key
serialization. Optional Rust values use the existing `serde_wasm_bindgen` boundary convention
(`undefined` for missing values), represented as optional TypeScript properties. Trace sequence
numbers stay JavaScript `number` values because the boundary uses the default safe-integer
serializer rather than BigInt mode.

`EnginePresentationFrame` is the authoritative engine-to-host display contract. Version 3 carries
a content-derived `frameId`, profile and viewport-window identity, deck/card display metadata, ordered
rows and segments, engine-owned focus hit regions, focus and non-secret selection state, ordered
actionable affordances, and Back availability. Hit rectangles use unsigned logical
column/row coordinates with half-open bounds: left/top are included and right/bottom are excluded.
The input selection includes a `privateInput` boolean on native and WASM frames. Hosts use it
to suppress keystroke details in announcements and diagnostics.
The optional `card.title` is the active card's advisory WML title with its variables resolved for
that frame, and is absent (`undefined` in WASM, `null` in native JSON) when the title is missing,
blank, or cannot be evaluated; it may contain user-entered values, and the engine does not shorten it.
Wrapped focusables expose one ordered rectangle per visible row chunk with the same action ID.
`EngineInputEvent` accepts key input, frame-bound logical clicks, frame-bound action activation,
and frame-bound signed row scrolling. Hosts return the current `frameId` with click coordinates,
an advertised `actionId`, or a row delta;
stale input and unavailable actions are rejected before runtime mutation, while empty-space clicks
are deterministic no-ops. `primary`, `task`, and `back` are logical control associations, not
vendor-specific physical key claims.

The legacy `render()`/`RenderList` and `handleKey()` methods remain additive compatibility paths.
Primary browser keyboard and Up/Select/Down controls construct `EngineInputEvent::Key` and use
`handleInput()` alongside frame-bound pointer/action input. `renderFrame()` and `handleInput()` use
the same runtime/layout/action implementation, and the native/WASM parity suites pin their output,
trace, serialization, and stale-frame behavior.
`EngineDebug*` remains a separate diagnostics namespace and is not a render or input API. The
neutral Class C reference window exposes 20 rows plus `offsetRow` and `contentRows`. Scroll clamps
to `0..contentRows-rows`, and visible frame rows and hit regions are viewport-relative. Editor
event expansion, renderer cutover, and physical softkey placement remain later frame-migration
work.

Up and Down scroll that window too. They focus the next link or field when it is on the display or
one row beyond it, and otherwise scroll one row, so every row of a card can be read with the keys.
OK on an item that is not on the display scrolls to it, and a second OK acts on it; a select that is
not on the display does not open. One press can change `offsetRow` without changing
`focusedLinkIndex`. Hosts must not add key scrolling of their own.

`ENGINE_RENDER_LIMITS` is generated from the Rust-owned render contract: 4,096 layout rows,
segments, and legacy draw commands, plus 2 MiB for the combined legacy/presentation JSON
projection. Native and WASM builds return the generated `EngineRenderError` resource-limit
variant without committing partial state or presentation. During migration, the Tauri adapter
derives both output forms from one layout pass; hosts still reject malformed output beyond these
generated limits before presentation work.

`ENGINE_VIEWPORT_RANGE` is generated from the Rust-owned frame contract and is shared by native,
WASM, Tauri, and frontend validation. `setViewportCols()` accepts integer columns from `1` through
`u32::MAX`; an out-of-range value rejects with the serialized `EngineViewportError` before state
mutation. Tauri frame-producing mutation adapters operate on a complete candidate engine state
and commit it only after legacy render and presentation-frame construction both succeed, so a
frame error preserves the prior deck, card, history, variables, focus, timers, and navigation
intent.

`WmlGoRequestPolicy.requestIntent` is the WML-304 engine handoff for method, ordered resolved
postfields, `sendreferer`, `cache-control`, `enctype`, `accept-charset`, and same-deck
classification. The native Rust and WASM serializers expose the same shape. This contract does
not perform a fetch, merge GET fields into a query, construct multipart content, choose a wire
charset, or replay POST history; those remain host/transport follow-ups.
