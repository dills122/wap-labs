# Waves Spec Coverage Dashboard

Version: v0.2
Status: Active

## Coverage status

### Corpus ledger

- Doc: `docs/waves/SOURCE_MATERIAL_REVIEW_LEDGER.md`
- Scope: all canonical root-level source PDFs under `spec-processing/source-material` (98 files)
- Status: all 98 canonical PDFs are `deep-extracted`
- Primary target: WAP 1.2.1 with WML 1.3
- Target-source status: 21/97 byte-exact, 4/97 same-name/content-different,
  72/97 missing from the canonical PDF corpus
- Private target-source status: all 97 release members plus WAP-215 are
  byte/hash verified outside Git; public promotion remains permission-gated
- Selected profile: exact WAP-215 Class C client `CCR-CLASSC-C-001`
- Selected-profile SCR accounting:
  - nine mandatory feature families
  - 712 effective source rows
  - 198 selected strict rows
  - implementation audit: 49 implemented, 71 partial, 78 missing
  - all 198 selected rows have owner/work-item mappings
- Important: `deep-extracted` describes review of the current WAP 2.0-heavy
  local corpus. It is not evidence that the WAP 1.2.1 target source set or
  implementation is complete.
- Target source baseline:
  `docs/waves/WAP_1_2_1_SOURCE_BASELINE.md`
- Planning closure checkpoint:
  `docs/waves/WAP_1_2_1_PLANNING_BASELINE.md`
- Parsing validation: the canonical Docling-cleaned corpus contains `52` uniquely mapped sources:
  `48` prior/remaining rerun-wave files plus the WAP 2.0 WSP source, WTLS base source, `WAP.pdf`,
  and the Wiley technical brief

### Completed traceability domains

1. Runtime-markup (WML/WBXML)
- Doc: `docs/waves/RUNTIME_MARKUP_SPEC_TRACEABILITY.md`
- Sources:
  - `WAP-191*` (WML + SIN lineage)
  - `WAP-192*` (WBXML + SIN lineage)
- WML ledger and WML-201 projection:
  - `spec-processing/source-manifests/wap-1.2.1-wml-scr.json`
  - exact 76-row actor sequence: 39 required Class C client rows, 27 optional
    client rows, and 10 server/encoder rows outside the client profile
  - direct evidence states: 34 code/test-linked, 14 mapped gaps,
    and 28 optional rows not assessed
  - WML-201 directly maps all 76 SCR rows and all 176 selected WML clauses;
    its declared WML-family graph gap is closed without changing row status
- WBXML ledger:
  - `spec-processing/source-manifests/wap-1.2.1-wbxml-scr.json`
  - 15 active rows and 3 selected Class C client rows
  - selected audit: 0 implemented, 3 partial, 0 missing
  - direct normative baseline tests: 3/3 selected parent rows
- Selected normative-clause ledger:
  - `spec-processing/source-manifests/wap-1.2.1-selected-normative-clauses.json`
  - WML: 39 selected parents / 176 clauses
  - WAE: 11 selected parents / 39 clauses
  - WBXML: 3 selected parents / 47 clauses
  - caching: 5 selected parents / 68 clauses
  - WCMP: 2 selected parents / 9 clauses
  - WSP: 8 selected parents / 57 clauses
  - WDP: 9 selected parents / 49 clauses
  - WMLScript: 41 selected parents / 107 clauses
  - WMLScript Libraries: 80 selected parents / 211 clauses
  - 391 fixture-backed clauses assessed; 372 fixture plans remain unassessed
- Selected-profile successor delta register:
  - `spec-processing/source-manifests/wap-1.2.1-successor-delta.json`
  - all 198 selected rows classified
  - 17 successor-derived foundations: 2 compatible / 15 strict correction
  - 181 selected rows have no identified successor-derived implementation basis

2. WMLScript runtime/VM
- Doc: `docs/waves/WMLSCRIPT_SPEC_TRACEABILITY.md`
- Sources:
  - `WAP-193-WMLScript-20001025-a`
  - `WAP-193_101-WMLScript-20010928-a`
  - `WAP-194-WMLScriptLibraries-20000925-a`
  - `WAP-194_103-WMLScriptLibraries-20020318-a`
- Ledgers:
  - `spec-processing/source-manifests/wap-1.2.1-wmlscript-scr.json`
  - 112 rows and 41 selected Class C interpreter rows
  - selected audit: 0 implemented, 32 partial, 9 missing
  - `spec-processing/source-manifests/wap-1.2.1-wmlscript-libraries-scr.json`
  - 95 rows and 80 selected Class C interpreter rows
  - selected audit: 0 implemented, 21 partial, 59 missing
  - direct structural test evidence: 29/121 selected rows, including 7 library
    identifier/verifier rows; this does not establish standard-library execution.
    Separate execution evidence covers six Lang signature/behavior clauses.

3. WAE user-agent behavior and media framework
- Doc: `docs/waves/WAE_SPEC_TRACEABILITY.md`
- Strict-target sources:
  - `WAP-190-WAESpec-20000329-a`
  - `WAP-190_101`, `_102`, `_103`, and `_104` approved SINs
  - WAP-215 `WAESpec:MCF` Class C selection
- Ledger:
  - `spec-processing/source-manifests/wap-1.2.1-wae-scr.json`
  - 86 active rows, 22 SIN-removed rows, and 11 selected Class C client rows
  - selected audit: 5 implemented, 4 partial, 2 missing
- Caching ledger:
  - `spec-processing/source-manifests/wap-1.2.1-caching-scr.json`
  - 11 WAP-120 rows and 5 selected Class C user-agent rows
  - selected audit: 0 implemented, 3 partial, 2 missing
  - direct normative test evidence: 0/5
- Successor delta sources:
  - `WAP-236-WAESpec-20020207-a`
  - `WAP-237-WAEMT-20010515-a` (optional-media delta still pending)

4. Transport rewrite stack
- Doc: `docs/waves/TRANSPORT_SPEC_TRACEABILITY.md`
- Strict-target sources:
  - `WAP-200-WDP` plus approved SINs `001` through `005`
  - `WAP-202-WCMP`
  - `WAP-203-WSP` plus approved SINs `001`, `003`, and `005`
- Ledgers:
  - `spec-processing/source-manifests/wap-1.2.1-wdp-scr.json`
  - `spec-processing/source-manifests/wap-1.2.1-wcmp-scr.json`
  - `spec-processing/source-manifests/wap-1.2.1-wsp-scr.json`
  - 317 source rows and 19 selected connectionless Class C rows
  - selected audit: 19 implemented, 0 partial, 0 missing
  - direct normative evidence: 19/19 across the selected WAP-200 WDP,
    WAP-202 WCMP, and WAP-203 WSP paths
  - direct normative test evidence: 19/19
- Conditional target source:
  - `WAP-201-WTP` plus approved SINs, only when connection-oriented WSP is
    claimed
- Successor delta/context sources:
  - `WAP-259-WDP-20010614-a`
  - `WAP-224-WTP-20010710-a` plus `OMA-WAP-224_002`
  - `WAP-230-WSP-20010705-a` plus `OMA-WAP-TS-WSP-V1_0`

5. Transport-adjacent interoperability and adaptation boundaries
- Doc: `docs/waves/TRANSPORT_ADJACENT_SPEC_TRACEABILITY.md`
- Sources:
  - `WAP-229*` (Wireless Profiled HTTP + SIN)
  - `WAP-223*` (HTTP state management + SIN)
  - `WAP-225` (Wireless Profiled TCP)
  - `WAP-202` (WCMP)
  - `WAP-159` (WDP/WCMP adaptation over SMPP)

6. Security boundary mapping
- Doc: `docs/waves/SECURITY_BOUNDARY_TRACEABILITY.md`
- Sources:
  - `WAP-261*` (WTLS + SIN)
  - `WAP-199-WTLS-20000218-a.pdf` (legacy WTLS lineage)
  - `WAP-219*` (TLS profile + SIN)
  - `WAP-187*` (Transport E2E security + SIN)

7. Security PKI/WIM profile boundary
- Doc: `docs/waves/SECURITY_PKI_SPEC_TRACEABILITY.md`
- Sources:
  - `WAP-211*`, `OMA-WAP-211_105` (certificate profile)
  - `WAP-217*`, `OMA-WAP-217_105` (WPKI/trusted CA info)
  - `WAP-260*`, `OMA-WAP-260_100`, `OMA-WAP-260_101` (WIM profile)

8. Architecture-context review
- Doc: `docs/waves/ARCHITECTURE_CONTEXT_SPEC_REVIEW.md`
- Sources:
  - `WAP-210` (WAP architecture)
  - `WAP-196` (Client ID)
  - `WAP-188` (general formats context)

9. Deferred capability traceability
- Doc: `docs/waves/DEFERRED_CAPABILITY_SPEC_TRACEABILITY.md`
- Sources:
  - `WAP-161*` (WMLScript crypto library)
  - `WAP-248` (UAProf)

10. Out-of-scope domain review
- Doc: `docs/waves/OUT_OF_SCOPE_DOMAIN_SPEC_REVIEW.md`
- Sources:
  - push/provisioning/messaging-sync/wtai/presentation/xhtmlmp/misc families

11. Contract + test governance artifacts
- Docs:
  - `docs/waves/CONTRACT_REQUIREMENTS_MAPPING.md`
  - `docs/waves/SPEC_TEST_COVERAGE.md`

12. Supplemental context-source governance
- Doc: `docs/waves/ARCHITECTURE_CONTEXT_SPEC_REVIEW.md`
- Sources:
  - `WAP.pdf`
  - `vdoc.pub_the-wireless-application-protocol-wap-a-wiley-tech-brief.pdf`
- Scope:
  - context reinforcement only; no new normative requirement authority without canonical WAP/OMA source anchoring

## Open coverage gaps

0. Effective WAP-191 full-stack conformance closure (76 actor-specific SCR IDs)
- Status: in progress (source and nested-clause ledgers plus mandatory code
  audit complete; WML-201 row/clause projection complete; remaining direct
  fixtures, optional-capability, and release evidence pending)
- Selected-profile scope: 39 required Class C client rows, 27 optional client
  rows, and 10 server/encoder rows not applicable to the client
- Deliverables:
  - `spec-processing/source-manifests/wap-1.2.1-wml-scr.json`
  - `docs/waves/WAP_1_2_1_WML_SCR_LEDGER.md`
  - `docs/waves/WML_191_FULL_STACK_COMPLIANCE_AUDIT.md`
  - Phase R tickets in `docs/waves/WORK_ITEMS.md` (`R0-01`..`R0-08`)

0a. Effective WAP-192 WBXML conformance closure (15 actor-specific SCR IDs)
- Status: in progress (source ledger and selected-client code audit complete;
  all 47 selected client clauses have direct normative fixtures; broader
  feature-row limitations remain)
- Selected-profile scope: 3 required Class C client rows and 12
  server/document/encoder rows outside the client profile
- Deliverables:
  - `spec-processing/source-manifests/wap-1.2.1-wbxml-scr.json`
  - `docs/waves/WAP_1_2_1_WBXML_SCR_LEDGER.md`
  - `RQ-RMK-010` in `docs/waves/RUNTIME_MARKUP_SPEC_TRACEABILITY.md`
  - corrective fixture/tooling closure in `R0-08` and `WML-203`

0b. WAP-120 caching conformance closure (11 actor-specific SCR IDs)
- Status: in progress (source ledger and selected-client audit complete;
  explicit zero-byte-cache policy, normative fixtures, and implementation
  closure pending)
- Selected-profile scope: 5 required Class C user-agent rows; one optional
  user-agent row and all five gateway rows remain outside the selected client
  profile
- Deliverables:
  - `spec-processing/source-manifests/wap-1.2.1-caching-scr.json`
  - `docs/waves/WAP_1_2_1_CACHING_SCR_LEDGER.md`
  - `RQ-WAE-008` in `docs/waves/WAE_SPEC_TRACEABILITY.md`
  - corrective closure in `WAE-603`

1. WMLScript bedrock conformance closure (`WAP-193_101` + `WAP-194/194_103`)
- Status: in progress (exact source ledgers and implementation audit complete;
  318 nested clauses mapped, with direct fixtures for the verifier, bounded executor and three Lang functions)
- Deliverables:
  - `docs/waves/WMLSCRIPT_SPEC_TRACEABILITY.md` (active baseline + bedrock priority groups)
  - `docs/waves/WAP_1_2_1_WMLSCRIPT_SCR_LEDGER.md`
  - `docs/waves/WAP_1_2_1_WMLSCRIPT_LIBRARIES_SCR_LEDGER.md`
  - `spec-processing/source-manifests/wap-1.2.1-wmlscript-scr.json`
  - `spec-processing/source-manifests/wap-1.2.1-wmlscript-libraries-scr.json`
  - Phase W/W1 tickets in `docs/waves/WORK_ITEMS.md` (`W0-05`..`W0-08`, `W1-01`..`W1-07`)
- Priority closure focus:
  - preserve verified-unit routing, local calls/returns, operations and conversions
  - external-call/pragma/access-control conformance
  - content-type routing for WMLScript payloads
  - core function/local/conversion/error semantics
  - remaining Lang behavior beyond abs/min/max and execution of Float, String, URL, WMLBrowser and Dialogs functions

2. Transport bedrock conformance closure (`WAP-200`, `WAP-202`, `WAP-203`)
- Status: in progress (exact SCR extraction, selected-path resolution, and
  implementation audit plus 134 nested clauses complete; the selected WDP,
  WCMP, and connectionless WSP clause families are direct-fixture-complete,
  while the aggregate WSP sprint remains behind WAE-6)
- Deliverables:
  - `docs/waves/WAP_1_2_1_TRANSPORT_SCR_LEDGERS.md`
  - `spec-processing/source-manifests/wap-1.2.1-wdp-scr.json`
  - `spec-processing/source-manifests/wap-1.2.1-wcmp-scr.json`
  - `spec-processing/source-manifests/wap-1.2.1-wsp-scr.json`
  - `docs/waves/TRANSPORT_SPEC_TRACEABILITY.md`
  - program work items `TRN-701`, `TRN-702`, `TRN-703`, `WSP-801`,
    `WSP-802`, `WSP-804`, and `WSP-805`
- Priority closure focus:
  - preserve the completed nine-row WDP CDPD/IPv4 evidence
  - preserve the completed five-row general-WCMP evidence as an explicit
    non-IP capability and the two-row ICMP-backed selected profile
  - eight selected connectionless WSP rows and exact WAP-203 registries
  - browser GET/POST ingress through the selected connectionless path
  - retain the normalized, licensed-payload `TIAEIA-732` capability metadata
  - WTP only if connection-oriented WSP is later claimed

3. Networking target-profile decision and migration gates (`gateway bridge` -> `in-process WAP transport`)
- Status: in progress (decision ticket added; implementation unchanged)
- Deliverables:
  - `docs/waves/TECHNICAL_ARCHITECTURE.md` profile decision update
  - `docs/waves/WORK_ITEMS.md` ticket `T0-14`
- Priority closure focus:
  - explicit near-term vs target-state profile declaration
  - contract stability rules across profile transitions
  - promotion gates tied to protocol fixture coverage

4. Contract-level requirement mapping
- Status: complete
- Deliverable:
  - `docs/waves/CONTRACT_REQUIREMENTS_MAPPING.md`

5. AC-to-test inventory
- Status: complete (initial matrix)
- Deliverable:
  - `docs/waves/SPEC_TEST_COVERAGE.md`
- Remaining work:
  - promote `planned` rows into implemented tests per project backlog

6. Spec-processing quality governance
- Status: complete (manual governance lane implemented; no CI coupling)
- Deliverables:
  - Phase S1 tickets in `docs/waves/WORK_ITEMS.md` (`S1-01`..`S1-06`)
  - `docs/waves/archive/reports/DOCLING_RERUN_BASE_DELTA_REPORT_2026-03-02.md`
  - `docs/waves/archive/reports/DOCLING_RERUN_REMAINING_DELTA_REPORT_2026-03-02.md`
  - `spec-processing/README.md`
  - `docs/waves/SOURCE_CLEAN_PROVENANCE_MANIFEST.md`
  - `docs/waves/provenance/docling-provenance-current.json`
  - `docs/waves/archive/reports/DOCLING_CLEANED_QUALITY_REPORT_2026-03-02.md`
- Focus:
  - table-fidelity ambiguity resolution
  - cleaned-markdown stability and provenance tracking
  - extraction-noise regression visibility
- Current checkpoint:
  - All `S1` items (`S1-01`..`S1-06`) are closed.


## Quality gate summary

1. Every new ticket must include a `Spec` field with section refs/SCR IDs.
2. Every `M` requirement must have AC checklist items.
3. Optional (`O`) requirements must be marked as:
- feature-gated
- deferred
- intentionally out-of-scope
4. Every `RQ-*` entry must include an `Evidence` line pointing to tests/fixtures/commands.

## Navigation

1. WAP planning closure:
- `docs/waves/WAP_1_2_1_PLANNING_BASELINE.md`
2. Master audit plan:
- `docs/waves/SOURCE_MATERIAL_MASTER_AUDIT.md`
3. Work items:
- `docs/waves/WORK_ITEMS.md`
4. Contract mapping:
- `docs/waves/CONTRACT_REQUIREMENTS_MAPPING.md`
5. Test coverage matrix:
- `docs/waves/SPEC_TEST_COVERAGE.md`
6. Supplemental context audit:
- `docs/waves/archive/reports/SUPPLEMENTAL_SOURCE_CONTEXT_GAP_AUDIT_2026-03-05.md`
7. Source authority policy:
- `docs/waves/SOURCE_AUTHORITY_POLICY.md`
8. Requirement index:
- `docs/waves/REQUIREMENT_INDEX.md`
9. Open policy questions:
- `docs/waves/OPEN_SPEC_QUESTIONS.md`
