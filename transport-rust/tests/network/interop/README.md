# Transport Interop Replay Lane

This directory is the canonical fixture lane for protocol-profile promotion checks (`T0-22`) and the curated seed-corpus lane for `T0-24`.

## Replay scenario provenance

The [T0-23 source inventory](../../../../docs/waves/NETWORKING_EXTERNAL_SOURCE_INDEX.md)
records Kannel and Wireshark as planned intake. T0-24 delivered the following project-authored
replay fixtures. All carry `captureKind: seed-trace` and `legalReuse: synthetic-derivative`.

| Scenario | Fixture | Basis |
| --- | --- | --- |
| Connection-oriented Connect / ConnectReply | [Connect seed](connect_session_seed.json) | Local WSP session baseline on port 9201 |
| Connectionless GET / REPLY | [GET seed](get_reply_seed.json) | Local request/reply baseline on port 9200, derived from WAP-203 §§8.2.1, 8.2.3.1 and 8.2.3.3 |
| Timer expiry and ACK | [Retransmission seed](retransmission_seed.json) | Local WTP retransmission policy steps |
| Terminal replay and nonterminal duplicate drop | [Duplicate TID seed](duplicate_tid_seed.json) | Local WTP duplicate-cache policy steps |
| CDPD/IPv4 delivery, size boundary, WBXML payload, malformed packets and fragment handling | [WDP seed](wdp_cdpd_ipv4_seed.json) | Project-authored packets mapped to WAP-200, RFC 768 and RFC 791. Each case identifies its derivation in `capture.provenanceNote`. |

Run `cargo test --manifest-path transport-rust/Cargo.toml --test interop_replay` to check
the expected events and transaction outcomes. Real-wire acceptance remains open for the
T0-24 scenarios. It requires a permitted packet capture for the scenario and a replay
derivative traceable to that capture, with origin and reuse terms recorded.

Profile boundary:

1. `wdp_cdpd_ipv4_seed.json` is the directly mapped `TRN-706` evidence for
   the active `wap-net-core` selected WDP path.
2. The connection-oriented WSP and WTP seeds remain conditional scaffolding.
   They do not activate connection-oriented WSP/WTP and do not close the
   declared `TRN-706` WTP-family gap.
3. The simulated 30-tick incomplete-assembly expiry is a deterministic,
   bounded implementation policy. It is not claimed as a source-defined WAP
   timer value.

Schema contract:

1. Each fixture file carries corpus-level metadata:
   - `schemaVersion`
   - `corpus.id`
   - `corpus.sourceClass`
   - `corpus.provenance`
   - `corpus.legalReuse`
   - `corpus.derivedFrom`
2. Each case carries capture-level metadata:
   - `capture.captureId`
   - `capture.sourceFamily`
   - `capture.captureKind`
   - `capture.provenanceNote`
   - `capture.legalReuse`
3. Each case must define:
   - deterministic `expectedEvents`
   - deterministic `expectedTransactionOutcomes`
4. A directly mapped normative corpus additionally carries:
   - `corpus.profile`
   - source document section anchors
   - exact canonical `clauseIds`
5. Schema version 2 is required for directly mapped WDP replay evidence.
   `wdpAccepted` and `wdpReassembled` events carry `packet_len` plus an exact
   `datagram` object. Its `payload` is either `{ "kind": "bytes", "bytes": [...] }`
   or `{ "kind": "repeat", "byte": n, "length": n }`.
6. The payload is the opaque WDP service data unit. A downstream WSP/WBXML
   handoff must consume those reconstructed bytes and supply its own media-type
   metadata; it must not infer content type or WBXML semantics from WDP.

Legal/reuse posture:

1. Current seed files are `synthetic-derivative` artifacts derived from local baseline fixtures and protocol code paths.
2. Future PCAP-derivative cases must record provenance and reuse constraints before they are admitted to this lane.
3. External captures may inform replay realism, but they do not redefine local `RQ-*` requirements.

Planned expansion:

- richer `Connect` capability/error negotiation cases
- PCAP-derivative capture seeds once vetted local snapshots are available through `T0-23` intake rules
