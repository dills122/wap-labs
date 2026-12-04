# Network Profile Decision Record

Status: active  
Owner: transport-rust + browser + engine  
Ticket: `T0-14`

## Canonical decision

1. Active implementation target profile: `wap-net-core`.
2. The [desktop host](../../browser/src-tauri/src/fetch_host.rs) defaults to `Auto`. It selects `wap-net-core` for `wap:` and `waps:` URLs and passes no profile override for other schemes. Gateway fallback is disabled by default.
3. Without a caller override, [standalone transport](../../transport-rust/src/native_fetch.rs) defaults to `gateway-bridged`. Set `LOWBAND_TRANSPORT_PROFILE=wap-net-core` to select native WAP ingress.
4. Promotion beyond `wap-net-core` remains gated by future extension-lane decisions.

## Profile definitions

### `gateway-bridged` (legacy baseline)

- Transport uses configured gateway HTTP/WBXML path.
- Native WDP/connectionless-WSP protocol stack is not the active ingress path.
- Host/runtime contracts remain stable and deterministic under this mode.

Fixture lane:

- `transport-rust/tests/kannel_smoke.rs`
- `transport-rust/tests/fixture_harness.rs`
- `docs/waves/TRANSPORT_E2E_READINESS_SCORECARD.md`

### `wap-net-core` (active)

- Transport ingress is native WDP/UDP -> connectionless WSP.
- The strict WAP 1.2.1 Class C path does not activate WTP.
- Profile activation requires protocol-core fixture evidence and replay-gate evidence.
- Activation must not alter browser/engine contracts without explicit contract update tickets.

Current caveat:

- Native GET/POST ingress and smoke slices are landed, and `WSP-801` now
  directly evidences the selected WAP-203 connectionless PDU/primitive matrix.
  The [WSP-802 slice](WSP_802_HEADER_ENCODING_EVIDENCE.md) covers selected generic
  headers and Encoding-Version. The compliance program still tracks desktop GET
  under `WSP-804` and form POST under `WSP-805`, including the latter’s open
  WAE and WDP evidence mappings. The selected WAP-200 and WAP-202 rows are
  directly evidenced by `TRN-701`, the narrow constrained-payload policy by
  `TRN-702`, the non-IP general-WCMP capability by `TRN-703`, and the selected
  CDPD/IPv4 ICMP profile by `TRN-708`.

Fixture lane:

- `transport-rust/tests/fixtures/transport/wsp_connectionless_matrix/`
  (WSP-801 source-linked PDU, status, primitive, and role matrix)
- `transport-rust/src/wsp_registry.rs` (assigned-number policy fixtures)
- `transport-rust/src/wsp_capability.rs` (capability-bound fixtures)
- `transport-rust/tests/fixtures/transport/wdp_constrained_payload_mapped/`
  (bounded CDPD/IPv4 payload and lower-IP reassembly replay lane)
- `transport-rust/tests/network/interop/wdp_cdpd_ipv4_seed.json`
  (schema-v2 directly mapped TRN-706 selected-profile WDP replay lane with
  exact accepted/reassembled datagram delivery assertions)
- `transport-rust/tests/network/interop/` (promotion replay lane; tracked by `T0-22` and `T0-24`)
- `transport-rust/tests/fixtures/transport/wcmp_cdpd_icmp_profile/`
  (selected CDPD/IPv4 ICMP type 3 and echo boundary)

### `wap-net-ext` (target, gated)

- Future extension profile for additional bearers, connection-oriented
  WSP/WTP, Push, and advanced session features.
- Promotion requires explicit additional gates beyond the protocol-core baseline.
- Activation must remain contract-compatible or ship with explicit contract changes.
- "Gated" here means gated by the promotion process above (`T0-*` gates), not a
  Cargo compile-time feature flag — none exists today. The `network::wtp`,
  `network::wcmp`, `wsp_registry.rs`, `wsp_capability.rs`, and
  `network::wsp::pdu`/`session` modules that back this profile are compiled
  unconditionally into `transport-rust`; they are simply unwired from the live
  fetch path, which is the only thing keeping them out of production traffic
  today. A future change that wires any of this in must go through the
  promotion gates above rather than relying on a build flag to have kept it
  inert.

## Promotion gates

Promotion from `gateway-bridged` to `wap-net-core` required all of:

1. `T0-17` scope lock is `done`.
2. `T0-18`, `T0-19`, `T0-20`, `T0-22`, and `T0-24` are `done` with fixture evidence.
3. `T0-21` security boundary posture is explicit and default-safe.
4. Contract stability checks stay green for:
   - `browser/contracts/transport.ts`
   - `engine-wasm/contracts/wml-engine.ts`
5. Local Kannel E2E readiness remains explicit and tracked in:
   - `docs/waves/TRANSPORT_E2E_READINESS_SCORECARD.md`

This gate set and the browser/native activation slices are satisfied for
protocol-core readiness. The [transport SCR ledgers](WAP_1_2_1_TRANSPORT_SCR_LEDGERS.md)
track conformance for the 19 selected WDP, WCMP, and WSP rows.

## Rollback criteria

If profile activation introduces deterministic regressions or contract drift, rollback from `wap-net-core` to `gateway-bridged` is mandatory when any of the following occur:

1. Replay harness (`T0-22`/`T0-24`) fails for the selected `GET`/`POST`/`REPLY`
   lane or for an explicitly enabled extension lane.
2. Contract checks fail for browser/engine boundary payloads.
3. Cross-layer fixture regressions appear in transport/runtime hostflow evidence.

Rollback action:

1. Revert active profile selection to `gateway-bridged`.
2. Preserve failing fixture artifacts in the associated `T0-*` ticket notes.
3. Re-open promotion only with new explicit remediation tickets.

## Operational tracking

Use [docs/waves/TRANSPORT_E2E_READINESS_SCORECARD.md](../../docs/waves/TRANSPORT_E2E_READINESS_SCORECARD.md) to track how close Waves is to:

1. `transport-rust` -> local Kannel -> local WML server E2E smoke
2. browser/host -> transport -> local Kannel -> local WML server E2E smoke
