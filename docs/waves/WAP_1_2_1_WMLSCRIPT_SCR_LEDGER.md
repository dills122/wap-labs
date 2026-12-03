# WAP 1.2.1 WMLScript SCR Ledger

Version: v0.3
Status: effective SCR extracted; Class C applied; 107 nested clauses planned

## Purpose

Define the exact WMLScript interpreter obligations selected by the WAP 1.2.1
Class C data-client profile and prevent the current WaveScript skeleton from
being mistaken for WAP-193 bytecode compliance.

The machine-readable authority is:

- `spec-processing/source-manifests/wap-1.2.1-wmlscript-scr.json`

Validate it with:

```sh
node scripts/check-wap-wmlscript-conformance-ledger.mjs
node scripts/check-wap-conformance-ledger.mjs
```

## Effective authority

The normative sequence is:

1. `WAP-193-WMLScript-20001025-a`
2. `WAP-193_101-WMLScript-20010928-a`, applied afterward

WAP-193_101 is a consolidated effective specification. Its section 15 adds
explicit `-S-` and `-C-` actor delimiters and separates floating-point SCRs.
It supplies the effective 112-row table used by the ledger.

The selected profile is:

- WAP-215 target: `CCR-CLASSC-C-001`
- selected feature group: `WMLScript:MCF`
- WAP-221 meaning: every mandatory client/interpreter feature in the SCR

## Effective totals

| Scope | Count |
|---|---:|
| All WMLScript SCR rows | 112 |
| Mandatory rows, all actors | 108 |
| Optional rows, all actors | 4 |
| Encoder rows | 68 |
| Interpreter rows | 44 |
| Class C-required interpreter rows | 41 |
| Optional interpreter rows | 3 |

The optional interpreter rows are `WMLS-C-071` (floating-point size),
`WMLS-C-074` (conversion to floating point), and `WMLS-C-112`
(floating-point operations). The earlier active-doc claim that
`WMLS-C-069..111` are all mandatory is incorrect.

## Selected implementation audit

| Result | Rows |
|---|---:|
| Implemented | 0 |
| Partial | 32 |
| Missing | 9 |
| Direct normative test links | 22 |
| Provisional local-test links | 10 |

These counts describe exact selected SCR rows, not a compliance percentage.
“Partial” means related behavior exists but the repository has not proved the
complete WAP-193 requirement. No selected row is marked implemented. All 41
selected rows now map to 107 deduplicated normative clauses: 105 required and
two recommended.

### Partial foundations

- a bounded strict decoder parses the WAP-193 header, multibyte fields, constant,
  pragma, and function pools, and every effective instruction encoding;
- structural verification rejects malformed/truncated/reserved encodings and invalid
  local, constant, local-function, standard-library/function, function-boundary, and jump
  references;
- reachable whole-function stack dataflow validates instruction effects, merge consistency,
  balanced loops, terminal and implicit returns, underflow, and the bounded overflow limit;
- source-pinned byte-exact fixtures have native/WASM parity coverage, including recovery and
  serialized error/trace stability;
- registration without manual entry-point PCs selects the strict path. It verifies the unit
  before resolving an external function name. The WMLS-502 executor runs control flow,
  constant and variable access, local calls with ordered arguments and empty-initialized
  locals, explicit value and empty-string returns, and implicit empty-string returns;
- arithmetic, bitwise, comparison, logical, type and conversion operations have direct runtime
  tests, including non-fatal invalid results and step, stack, call-depth and allocation bounds;
- library dispatch executes the WMLS-504 numeric subset (`Lang.abs`, `Lang.min`, `Lang.max`).
  Other valid library calls and external URL-call instructions yield unsupported-execution errors.

The bytecode tests in `engine-wasm/engine/src/wavescript/wap_runtime.rs` exercise these
operations. Registered-unit and WASM parity tests cover the operator/conversion and Lang
numeric fixtures. Manual entry-point PCs select a separate nine-opcode fixture VM.

URL-call resolution, pragma/access enforcement, optional integer-only behavior and the
remaining chapter 12 error cases still need direct evidence. Structural acceptance of a
library ID and arity proves only that reference check.

## Work closure

The ledger maps every row to existing requirement and sprint lanes:

- `WMLS-501` / `W1-02`: real compilation-unit decoder, pools, instruction
  set, integrity checks, and runtime validity;
- `WMLS-502` / `W1-04`: types, conversions, calls, locals, returns, and
  operation semantics;
- `WMLS-503` / `W1-03` / `W0-08`: extern functions, URL invocation, pragmas,
  and access control;
- `WMLS-505` / `W1-06` / `W1-07`: exact fatal/non-fatal behavior;
- `WMLS-506` / `W1-01`: WMLScript media types and cross-layer handoff;
- `W1-05`: machine-ledger and CI closure.

The additive B1 closure adds direct evidence to `WMLS-C-107`, `WMLS-C-108`, and `WMLS-C-110`
and source-linked partial evidence across the instruction-family rows without promoting a broad
execution row to implemented. The exact machine-ledger assessments remain authoritative.

The WMLS-502 clause ledger records 47 of 59 mapped clauses as implemented, including three
covered by WMLS-501 verification. The library ledger separately records six WMLS-504
signature and behavior clauses. Parent assessments remain open.

## Enhancement policy

Modern resource bounds, safer parsing, richer diagnostics, caching, debugging,
and JIT/AOT internals may improve the runtime. They cannot change strict
WAP-visible types, bytecode acceptance, instruction outcomes, URL/access
rules, or error behavior. Project extensions require an explicit capability
mode and must not replace the strict interpreter path.

## Source handling

The WAP-193 PDFs and private text extractions remain outside Git pending
redistribution approval. The repository stores source identities, hashes,
normalized requirements, and implementation/test mappings only.
