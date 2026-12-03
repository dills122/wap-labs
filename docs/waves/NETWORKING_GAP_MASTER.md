# Networking Gap Master (Consolidated)

Status: active

This document consolidates prior networking gap docs into one execution-oriented reference.

Supersedes:

- `docs/waves/archive/networking/networking-gap-analysis.md`
- `docs/waves/archive/networking/networking-strict-gap-audit.md`
- `docs/waves/archive/networking/networking-gap-to-source-map.md`

## Scope

The active `wap-net-core` profile selects WDP over UDP/IPv4, ICMP for WCMP,
and connectionless WSP. For native desktop fetches, GET and POST use the
connectionless executor. See the [layer definition](networking-layer-definition.md),
[selected Class C obligations](WAP_1_2_1_TRANSPORT_SCR_LEDGERS.md#selected-class-c-transport-path),
and [native fetch implementation](../../transport-rust/src/native_fetch.rs).

## P0 blockers for the active profile

The [profile decision record](NETWORK_PROFILE_DECISION_RECORD.md#rollback-criteria)
defines when to roll back to `gateway-bridged`. Treat these regressions as blockers:

- The selected GET/POST/REPLY replay fails.
- A browser or engine boundary contract check fails.
- A cross-layer transport/runtime host-flow fixture regresses.

The completed [T0-19 WDP datagram and UDP mapping slice](WORK_ITEMS.md)
([port-mapping tests](../../transport-rust/src/network/wdp/tests.rs))
and [WSP registry and unknown-token slice](WORK_ITEMS.md#t0-20-wsp-header-registry-completion-and-unknown-token-policy)
provide baseline evidence for the active profile.

The [WTP reliability slice](WORK_ITEMS.md#t0-18-wtp-retransmissionnack-hold-off-policy-extraction-and-implementation)
covers retransmission and NACK hold-off in [module tests](../../transport-rust/src/network/wtp/retransmission.rs).
Connection-oriented WSP/WTP is dormant on the desktop fetch path. Activating
that service requires a separate extension-profile decision.

## Completed promotion gates

See the [WTLS phase boundary](WORK_ITEMS.md#t0-21-wtls-phase-boundary-and-minimal-handshake-reliability-lane)
and [interop replay harness](WORK_ITEMS.md#t0-22-networking-interop-replay-harness-and-golden-event-corpus)
for the security posture and replay evidence used for core promotion.

## P2 Hardening

1. Adjacent-profile source classification and scope lock (`RQ-TRX-*`)
- Ticket lanes: `T0-12`, `T0-13`, `T0-23`
- Current index/evidence source:
  - `docs/waves/NETWORKING_EXTERNAL_SOURCE_INDEX.md`
  - `spec-processing/external-source-index.json`
  - `spec-processing/new-source-material/external-networking/README.md`

2. Canonical source-pipeline quality controls
- Keep parse/promote governance aligned with spec-processing flow and drift checks.

3. External vector adoption ranking (`RQ-TRN-*`, `RQ-SEC-*`)
- Ticket lane: `T0-25`
- Current adoption register:
  - `docs/waves/NETWORKING_VECTOR_ADOPTION_SWEEP.md`
  - `docs/waves/networking-vector-adoption.json`

## Source anchors

Primary requirement sources:

- `docs/waves/TRANSPORT_SPEC_TRACEABILITY.md`
- `docs/waves/TRANSPORT_ADJACENT_SPEC_TRACEABILITY.md`
- `docs/waves/SECURITY_BOUNDARY_TRACEABILITY.md`

Execution sources:

- `docs/waves/WORK_ITEMS.md`
- `docs/waves/networking-implementation-checklist.md`
- `docs/waves/networking-migration-readiness-checklist.md`
- `docs/waves/networking-layer-definition.md`

## Promotion gate rule

The [promotion gates](NETWORK_PROFILE_DECISION_RECORD.md#promotion-gates)
record the satisfied core promotion and the evidence required to maintain it.
Broader `wap-net-ext` capabilities require a separate promotion decision.
