# WBP-14 Desktop-Path Evidence Audit

Status: `in-progress` — inventory and drift gate established; release gate not closed

Audit date: 2026-08-02

Audit base: `origin/main` at `6e30f89f`

Machine-readable inventory: [`wbp-14-desktop-evidence.json`](wbp-14-desktop-evidence.json)

## Outcome

Waves has a credible native success lane today. The automated pilot drives a production-built Tauri
window through the generated invoke client, Rust host, `transport-rust`, and a controlled Kannel
stack. It proves startup, successful WML rendering/navigation, a bounded repeat request, visible
invalid-address and invalid-deck failures, a gateway timeout, cancellation and navigation recovery.

That is not yet the complete WBP-14 release gate. Of 19 required evidence scenarios, 5 are complete,
9 are partial, 2 are missing, and 3 are blocked by unfinished product slices. In particular, unit or
story evidence for script traps must not be presented as proof that the native desktop path
handles those cases.

## Evidence classes

| Class             | Meaning                                                                                                          | Current use                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `fixture`         | Deterministic story, unit, component, or production-browser evidence without the native desktop/gateway boundary | frame/input parity, history, concurrency, zoom/reflow |
| `native-gateway`  | Real Tauri window through Rust host, transport, and controlled Kannel                                            | startup, successful loads, basic failure/recovery     |
| `packaged-manual` | Packaged application behavior that depends on operating-system integration or assistive technology               | crash recovery and screen-reader smoke                |

Local fixtures and native real-gateway runs remain separate in the inventory. Neither class is used
as a silent substitute for the other.

## Current release-gate view

| Area                                      | State           | What is established                                                                             | Closure needed                                                                                           |
| ----------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Startup and successful gateway navigation | complete        | Native production frontend reaches engine-ready and renders/navigates controlled WML 1.3 decks  | Add a startup budget before calling startup performance complete                                         |
| Softkeys, keyboard, pointer, scrolling    | partial         | Unified input routing, engine frame/affordance, and deterministic scrolling fixture paths exist | Add native pointer/keyboard equivalence and text-entry/modifier coverage                                 |
| Loading phases and ordinary recovery      | partial         | WBP-11 phases, stale-result tests, and basic native failure/recovery exist                       | Measure 100/200 ms budgets and exercise categorized failures natively                                   |
| History                                   | partial         | Typed replayable POST history and request-shaped engine/browser evidence exist                  | Extend native history beyond the explicit Kannel POST/Back replay in `NAV-NATIVE-004`                                                              |
| Timeout and cancellation                  | complete/partial | `ERR-NATIVE-004` passed native timeout recovery; Kannel and direct HTTP cancellation scenarios passed in Linux CI | Extend cancellation coverage beyond the recorded Stop, Back, replacement and stalled-body cases |
| Invalid deck                              | complete        | `ERR-NATIVE-003` passed through native Tauri and Kannel, retaining the viewport and recovering to a valid deck | Keep the native gateway scenario in the smoke suite |
| Script trap                               | missing         | `ERR-NATIVE-005` covers a missing-unit host-binding failure                                                     | Demonstrate network unit loading and recovery from a trap in executing bytecode           |
| Crash recovery and safe session           | partial         | Fixture tests and an isolated packaged macOS relaunch cover marker, local/GET policy, POST exclusion, clean exit, and corrupt state | Measure packaged offer timing and validate remaining platforms                                               |
| Diagnostics and bounded replay            | blocked         | Bounded sanitized Inspector projection exists                                                   | Implement `WBP-13` `.waves-session.json` import/replay and the 1,000-step memory gate                    |
| Zoom/reflow                               | complete        | Production-built Chromium is green at both windows and effective 200 percent zoom               | Retain as fixture evidence; packaged platform checks remain separate                                     |
| Screen reader                             | blocked         | Manual VoiceOver procedure is documented                                                        | Enable packaging and record the packaged macOS smoke result                                              |
| Interaction latency and memory            | missing/blocked | No release-budget artifact yet                                                                  | Add repeatable native timings and memory observations after the WBP-13 replay path exists                |

## Historical implementation checkpoint

PRs `#541` through `#545` are included in the refreshed audit base. Their typed POST-history,
deterministic scrolling, unified input, phase-aware recovery, and application-shell behavior
strengthen fixture and manual-test coverage, but native desktop-path evidence is still required.
In particular, merged PR `#544` supplies WBP-11 presentation/recovery behavior and timing targets;
it does not supply the native timing and categorized-failure artifacts needed for closure. PR
`#549` adds WBP-12 fixture evidence, moving crash recovery from blocked to partial; at that checkpoint the packaged
launch-after-crash observation was still open. The inventory therefore records 5 complete, 9
partial, 2 missing, and 3 blocked scenarios.

Update, 2026-12-03. The crash-recovery row now credits an isolated macOS release bundle.
Packaged offer timing and other supported platforms remain outstanding.

## Compliance mapping posture

The inventory maps scenarios only to requirements supported by the narrow context packs retrieved
for this slice:

- `WML-205` supports invalid-deck/error atomicity mapping to `RQ-RMK-002`, `RQ-RMK-003`, and
  `RQ-RMK-012`. The native invalid-deck scenario passed in [GitHub Actions run 43549936475](https://github.com/dills122/wap-labs/actions/runs/43549936475).
- `WML-309` supports engine-owned frame/affordance mapping to `RQ-RMK-002`. Pending F2 work must
  still join the native/WASM parity gate.
- `WMLS-501` supplies decoder/verifier evidence, but its selected family still contains partial and
  missing SCR evidence and does not close WMLScript execution.
- `TRN-704` and `TRN-705` have no direct clause mappings. `TRN-706` and `TRN-707` declare WTP scope
  without direct WTP mappings. The native success path does not erase those explicit gaps.

The native timeout scenario passed in [GitHub Actions run 43558915186, attempt 2](https://github.com/dills122/wap-labs/actions/runs/43558915186/attempts/2).
The Kannel cancellation scenarios passed in [GitHub Actions run 43612801014](https://github.com/dills122/wap-labs/actions/runs/43612801014).
The direct HTTP Stop, Back, replacement, and stalled-body scenarios passed in [GitHub Actions run 43629220429](https://github.com/dills122/wap-labs/actions/runs/43629220429).

## Reproduce the current evidence

Use the Node.js version in `.nvmrc`, the pnpm version in the root `package.json`, and the repository dependencies:

```bash
pnpm evidence:desktop:check
pnpm docs:check
pnpm verify:test
```

On Linux with the pinned Tauri/WebDriver tools, Docker, and X11:

```bash
xvfb-run -a make smoke-native-tauri-kannel-ui
```

For rendered accessibility, build the web engine package first:

```bash
(cd engine-wasm/engine && wasm-pack build --target web --out-dir ../pkg)
pnpm --dir browser/frontend test:accessibility:rendered
```

The native workflow uploads screenshots, page source, environment, service logs, cleanup state, and
`evidence.json`. A green pilot means only the assertions declared by that artifact passed.

## Closure order

1. Preserve the merged phase-recovery slice and rerun stories, parity, rendered accessibility,
   and native success evidence for the combined browser before crediting new release evidence.
2. Extend native input, scrolling, parity, loading-phase timing, cancellation, history and
   categorized recovery coverage. Preserve the passing invalid-deck, timeout, cancellation and
   explicit POST replay cases. Exercise recovery from a trap in executing bytecode.
3. Extend the recorded macOS `WBP-12` packaged recovery observation with an offer-timing
   measurement and other supported platforms; fixture evidence does not substitute for those checks.
4. Complete `WBP-13`, then record sanitized replay determinism and bounded 1,000-step memory
   behavior.
5. Add repeatable startup/interaction budgets and record the packaged VoiceOver smoke.
6. Set `releaseComplete` only after every required inventory row is complete. The validator rejects
   an optimistic closure while any required row remains partial, missing, or blocked.

### Interrupted and oversized response recovery

The native pilot includes direct HTTP and connectionless Kannel scenarios for interrupted and
oversized origin responses. The controlled origin serves a truncated response and a 524,289-byte
response only in fixture mode. Each scenario checks the correlated error, prior frame, bounded
origin attempts, recovery, and Back navigation. All four scenarios passed in [GitHub Actions run
43639535120, attempt 2](https://github.com/dills122/wap-labs/actions/runs/43639535120/attempts/2).

The expected errors differ by transport: direct HTTP reports `TRANSPORT_UNAVAILABLE` for the
interrupted body and `PAYLOAD_TOO_LARGE` for the oversized body. Kannel turns the interrupted
upstream response into either a 502 `PROTOCOL_ERROR` or `TRANSPORT_UNAVAILABLE`, both observed in
the controlled pilot environments; an oversized response exceeds connectionless WDP
capacity and currently results in `GATEWAY_TIMEOUT`. The latter is a gateway delivery timeout, not
proof that Lowband's HTTP response-size limit was applied to WSP.

### Native POST history recovery

`NAV-NATIVE-004` exercises a controlled form POST, an in-context navigation, an invalid-deck
failure, and Back through the POST result to the form. The fixture validates two fixed, harmless
fields without exposing them in its action oracle. The scenario requires one original POST and one
explicit Back replay, then proves no further POST during the retry horizon. The scenario passed in [GitHub Actions run
43668792899](https://github.com/dills122/wap-labs/actions/runs/43668792899).

### Native WMLScript failure recovery

`ERR-NATIVE-005` loads a controlled WML deck through Kannel and activates an unregistered
WMLScript unit. The current desktop runtime does not fetch script units from the network, so this
is a deterministic fatal host-binding failure rather than evidence of WAP-193 bytecode loading or
execution through Kannel. The scenario checks the visible error, retained deck, bounded origin
request, notification dismissal, and subsequent gateway navigation. Host regression coverage
checks that 50 idle timer ticks do not reinvoke the script. The native scenario passed in [GitHub Actions run
43740920082](https://github.com/dills122/wap-labs/actions/runs/43740920082). Native recovery from
an executing bytecode trap remains unproved.
