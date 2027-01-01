#!/usr/bin/env node

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const manifestDirectory = path.join(root, 'spec-processing/source-manifests');
const ledgerPath = path.join(manifestDirectory, 'wap-1.2.1-selected-normative-clauses.json');
const ledger = readJson(ledgerPath);
const release = readJson(path.join(manifestDirectory, 'wap-1.2.1-release.json'));
const ingestion = readJson(path.join(manifestDirectory, 'wap-1.2.1-ingestion-status.json'));
const externalIngestion = readJson(
  path.join(manifestDirectory, 'wap-1.2.1-external-ingestion-status.json')
);
const effectiveSpec = readJson(path.join(manifestDirectory, 'wap-1.2.1-effective-spec.json'));
const classConformance = readJson(path.join(manifestDirectory, 'wap-1.2.1-class-conformance.json'));
const wsp801FixturePath =
  'transport-rust/tests/fixtures/transport/wsp_connectionless_matrix/matrix_fixture.json';
const wsp801TestPath = 'transport-rust/tests/wsp_connectionless_matrix.rs';
const wsp801Fixture = readJson(path.join(root, wsp801FixturePath));
const implementedWsp801ClauseIds = new Set(wsp801Fixture.clauseIds ?? []);
const implementedWsp802ClauseIds = new Set(
  ledger.families
    .flatMap((family) => family.clauses ?? [])
    .filter((clause) => clause.mapping?.workItems?.includes('WSP-802'))
    .map((clause) => clause.id)
);
const wsp802FixturePath =
  'transport-rust/tests/fixtures/transport/wsp_header_grammar_mapped/header_fixture.json';
const wsp802TestPath = 'transport-rust/tests/wsp_header_grammar.rs';

function readJson(filename) {
  return JSON.parse(fs.readFileSync(filename, 'utf8'));
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

const failures = [];
const coveredFamilies = [
  'wml',
  'wae',
  'wbxml',
  'caching',
  'wcmp',
  'wsp',
  'wdp',
  'wmlscript',
  'wmlscript-libraries'
];
const remainingFamilies = [];
const familyDefinitions = new Map([
  [
    'wml',
    {
      ledgerFile: 'wap-1.2.1-wml-scr.json',
      selectedDisposition: 'required-by-class-c-client-mcf',
      expectedParents: 39,
      expectedClauses: 177
    }
  ],
  [
    'wae',
    {
      ledgerFile: 'wap-1.2.1-wae-scr.json',
      selectedDisposition: 'required-by-class-c-client-mcf',
      expectedParents: 11,
      expectedClauses: 39
    }
  ],
  [
    'wbxml',
    {
      ledgerFile: 'wap-1.2.1-wbxml-scr.json',
      selectedDisposition: 'required-by-class-c-client-mcf',
      expectedParents: 3,
      expectedClauses: 47
    }
  ],
  [
    'caching',
    {
      ledgerFile: 'wap-1.2.1-caching-scr.json',
      selectedDisposition: 'required-by-class-c-client-mcf',
      expectedParents: 5,
      expectedClauses: 68
    }
  ],
  [
    'wcmp',
    {
      ledgerFile: 'wap-1.2.1-wcmp-scr.json',
      selectedDisposition: 'required-by-selected-class-c-transport-path',
      expectedParents: 2,
      expectedClauses: 9
    }
  ],
  [
    'wsp',
    {
      ledgerFile: 'wap-1.2.1-wsp-scr.json',
      selectedDisposition: 'required-by-selected-class-c-transport-path',
      expectedParents: 8,
      expectedClauses: 57
    }
  ],
  [
    'wdp',
    {
      ledgerFile: 'wap-1.2.1-wdp-scr.json',
      selectedDisposition: 'required-by-selected-class-c-transport-path',
      expectedParents: 9,
      expectedClauses: 49
    }
  ],
  [
    'wmlscript',
    {
      ledgerFile: 'wap-1.2.1-wmlscript-scr.json',
      selectedDisposition: 'required-by-class-c-client-mcf',
      expectedParents: 41,
      expectedClauses: 107
    }
  ],
  [
    'wmlscript-libraries',
    {
      ledgerFile: 'wap-1.2.1-wmlscript-libraries-scr.json',
      selectedDisposition: 'required-by-class-c-client-mcf',
      expectedParents: 80,
      expectedClauses: 211
    }
  ]
]);
const allowedForces = new Set([
  'implicit-must',
  'explicit-must',
  'explicit-should',
  'explicit-may',
  'grammar',
  'table',
  'error-condition'
]);
const expectedLevelByForce = {
  'implicit-must': 'required',
  'explicit-must': 'required',
  'explicit-should': 'recommended',
  'explicit-may': 'permitted',
  grammar: 'required',
  table: 'required',
  'error-condition': 'required'
};
const generalWcmpCapabilityParentIds = [
  'WCMP-SP-C-002',
  'WCMP-GEN-C-001',
  'WCMP-GEN-C-003',
  'WCMP-GEN-C-006'
];
const generalWcmpCapabilitySectionCounts = {
  5.1: 4,
  5.2: 1,
  '5.5.1': 4,
  '5.5.2': 2,
  '5.5.3.1': 6,
  '5.5.3.3': 4,
  '5.5.3.5': 6
};
const trn702ClauseIds = new Set([
  'WDP-CL-UNITDATA-CONTENT-TRANSPARENCY',
  'WDP-CL-IP-MAPPING-FRAGMENTATION',
  'WDP-CL-UDP-LENGTH-BOUNDS',
  'WDP-CL-IPV4-TOTAL-LENGTH',
  'WDP-CL-IPV4-BASELINE-RECEIVE-SIZE',
  'WDP-CL-IPV4-LARGE-SEND-GUARD',
  'WDP-CL-IPV4-FRAGMENTATION-LOCATION',
  'WDP-CL-IPV4-FRAGMENT-REASSEMBLY-KEY',
  'WDP-CL-IPV4-DONT-FRAGMENT'
]);
const wml301ClauseIds = new Set([
  'WML-CL-HISTORY-STACK-MODEL',
  'WML-CL-HISTORY-DUPLICATE-PUSH',
  'WML-CL-HISTORY-ENTRY-FIELDS',
  'WML-CL-HISTORY-EXCLUDES-CONTENT',
  'WML-CL-CONTEXT-SINGLE-SCOPE',
  'WML-CL-CONTEXT-STATE-MEMBERS',
  'WML-CL-EXTERNAL-NAVIGATION-NEW-CONTEXT',
  'WML-CL-EXTERNAL-NAVIGATION-OLD-CONTEXT',
  'WML-CL-NAVIGATION-REFERENCE-MODEL',
  'WML-CL-GO-FRAGMENT-FALLBACK',
  'WML-CL-GO-HISTORY-PUSH',
  'WML-CL-CARD-ID-FRAGMENT',
  'WML-CL-CARD-TABLE-BOUNDARIES'
]);
const aggregateContextClauseIdsByWorkItem = new Map([
  [
    'WML-301',
    new Set([
      'WML-CL-CARD-COLLECTION',
      'WML-CL-CARD-CONTENT-ORDER',
      'WML-CL-CARD-CONTEXT-ATTRIBUTE',
      'WML-CL-CARD-STRUCTURE',
      'WML-CL-CARD-TITLE-PRESENTATION',
      'WAE-CL-WML-LANGUAGE-DELEGATE',
      'WAE-CL-WML-USER-AGENT-COMPOSITION',
      'WAE-CL-WMLSCRIPT-LANGUAGE-DELEGATE'
    ])
  ]
]);
const wml301EvidenceByClauseId = new Map([
  [
    'WML-CL-CARD-TABLE-BOUNDARIES',
    {
      path: 'engine-wasm/engine/src/engine_tests/wml_301_context_history.rs',
      command: 'cargo test --manifest-path engine-wasm/engine/Cargo.toml wml_301'
    }
  ],
  ...[
    'WML-CL-HISTORY-STACK-MODEL',
    'WML-CL-HISTORY-DUPLICATE-PUSH',
    'WML-CL-HISTORY-ENTRY-FIELDS',
    'WML-CL-HISTORY-EXCLUDES-CONTENT'
  ].map((id) => [
    id,
    {
      path: 'browser/frontend/src/session-history.test.ts',
      command: 'pnpm --dir browser/frontend test -- src/session-history.test.ts'
    }
  ]),
  ...[
    'WML-CL-CONTEXT-SINGLE-SCOPE',
    'WML-CL-CONTEXT-STATE-MEMBERS',
    'WML-CL-NAVIGATION-REFERENCE-MODEL',
    'WML-CL-GO-HISTORY-PUSH'
  ].map((id) => [
    id,
    {
      path: 'engine-wasm/examples/source/wml-301-context-history.flow.json',
      command: 'pnpm test:story WML-301'
    }
  ]),
  ...['WML-CL-EXTERNAL-NAVIGATION-NEW-CONTEXT', 'WML-CL-EXTERNAL-NAVIGATION-OLD-CONTEXT'].map(
    (id) => [
      id,
      {
        path: 'browser/frontend/src/app/navigation-state.load.test.ts',
        command: 'pnpm --dir browser/frontend test -- src/app/navigation-state.load.test.ts'
      }
    ]
  ),
  ...['WML-CL-GO-FRAGMENT-FALLBACK', 'WML-CL-CARD-ID-FRAGMENT'].map((id) => [
    id,
    {
      path: 'engine-wasm/engine/src/engine_tests/wml_301_context_history.rs',
      command: 'cargo test --manifest-path engine-wasm/engine/Cargo.toml wml_301'
    }
  ])
]);
const wml302ClauseIds = new Set([
  'WML-CL-GO-ASSIGNMENT-ORDER',
  'WML-CL-GO-SETVAR-SNAPSHOT',
  'WML-CL-GO-TARGET-RESOLUTION',
  'WML-CL-HISTORY-RESOLVES-VARIABLES',
  'WML-CL-PREV-ASSIGNMENT-ORDER',
  'WML-CL-REFRESH-ASSIGNMENTS',
  'WML-CL-SETVAR-INVALID-NAME-IGNORED',
  'WML-CL-SETVAR-STRUCTURE',
  'WML-CL-SETVAR-TASK-SIDE-EFFECT',
  'WML-CL-VARIABLE-COMMIT-BEFORE-TASK',
  'WML-CL-VARIABLE-CONVERSION-MODES',
  'WML-CL-VARIABLE-DEFAULT-CONVERSION',
  'WML-CL-VARIABLE-DOLLAR-ESCAPE',
  'WML-CL-VARIABLE-NAME-GRAMMAR',
  'WML-CL-VARIABLE-PARSE-PRECEDENCE',
  'WML-CL-VARIABLE-REFERENCE-VALIDATION',
  'WML-CL-VARIABLE-SET-DEFINITION',
  'WML-CL-VARIABLE-SUBSTITUTION-LOCATIONS',
  'WML-CL-VARIABLE-TASK-SNAPSHOT',
  'WML-CL-VARIABLE-UNDEFINED-EMPTY'
]);
const wml303ClauseIds = new Set([
  'WML-CL-DO-ACTIVATION',
  'WML-CL-DO-EFFECTIVE-NAME',
  'WML-CL-DO-INACTIVE-HIDDEN',
  'WML-CL-DO-OPTIONAL-PERMISSION',
  'WML-CL-DO-STRUCTURE',
  'WML-CL-DO-TYPE-ACCEPTANCE',
  'WML-CL-GO-ENTRY-EVENT-PRECEDENCE',
  'WML-CL-GO-STRUCTURE',
  'WML-CL-HISTORY-PREV-POP',
  'WML-CL-INTRINSIC-ATTRIBUTE-EQUIVALENCE',
  'WML-CL-INTRINSIC-CARD-OVERRIDES-TEMPLATE',
  'WML-CL-INTRINSIC-CONFLICT-ERROR',
  'WML-CL-INTRINSIC-EVENT-TYPES',
  'WML-CL-INTRINSIC-ILLEGAL-PARENT',
  'WML-CL-INTRINSIC-SCOPE',
  'WML-CL-NOOP-NO-PROCESSING',
  'WML-CL-ONEVENT-SINGLE-TASK',
  'WML-CL-PREV-EMPTY-HISTORY',
  'WML-CL-PREV-ENTRY-EVENT-PRECEDENCE',
  'WML-CL-REFRESH-REDISPLAY',
  'WML-CL-SHADOW-ACTIVE-SET',
  'WML-CL-SHADOW-CARD-PRECEDENCE',
  'WML-CL-SHADOW-MATCHING',
  'WML-CL-SHADOW-NOOP-MASK',
  'WML-CL-TASK-FAILURE-ATOMICITY',
  'WML-CL-TEMPLATE-APPLIES-ALL-CARDS',
  'WML-CL-TEMPLATE-STRUCTURE'
]);
const wml304ClauseIds = new Set([
  'WML-CL-HISTORY-POST-REPLAY',
  'WML-CL-POSTFIELD-STRUCTURE',
  'WML-CL-POSTFIELD-REQUEST-PAIR',
  'WML-CL-GO-STRUCTURE',
  'WML-CL-GO-INTERNAL-POSTFIELD-SUPPRESSION',
  'WML-CL-GO-REFERER',
  'WML-CL-GO-METHOD',
  'WML-CL-GO-NO-CACHE',
  'WML-CL-GO-ENCTYPE-SUPPORT',
  'WML-CL-GO-PART-CONTENT-TYPE',
  'WML-CL-GO-ACCEPT-CHARSET',
  'WML-CL-GO-SUBMISSION-ORDER',
  'WML-CL-GO-GET-QUERY-MERGE',
  'WML-CL-GO-POST-CONTENT-TYPE-CHARSET',
  'WML-CL-GO-FORM-URLENCODING'
]);
const wsp805WmlClauseIds = new Set([
  'WML-CL-POSTFIELD-REQUEST-PAIR',
  'WML-CL-GO-REFERER',
  'WML-CL-GO-METHOD',
  'WML-CL-GO-NO-CACHE',
  'WML-CL-GO-ENCTYPE-SUPPORT',
  'WML-CL-GO-PART-CONTENT-TYPE',
  'WML-CL-GO-ACCEPT-CHARSET',
  'WML-CL-GO-SUBMISSION-ORDER',
  'WML-CL-GO-GET-QUERY-MERGE',
  'WML-CL-GO-POST-CONTENT-TYPE-CHARSET',
  'WML-CL-GO-FORM-URLENCODING'
]);
const implementedWml304TransportClauseIds = new Set([
  'WML-CL-POSTFIELD-REQUEST-PAIR',
  'WML-CL-GO-REFERER',
  'WML-CL-GO-METHOD',
  'WML-CL-GO-NO-CACHE',
  'WML-CL-GO-ENCTYPE-SUPPORT',
  'WML-CL-GO-PART-CONTENT-TYPE',
  'WML-CL-GO-ACCEPT-CHARSET',
  'WML-CL-GO-SUBMISSION-ORDER',
  'WML-CL-GO-GET-QUERY-MERGE',
  'WML-CL-GO-POST-CONTENT-TYPE-CHARSET',
  'WML-CL-GO-FORM-URLENCODING'
]);
const wml304TransportFixturePath =
  'transport-rust/tests/fixtures/transport/wml_request_serialization_mapped/request_fixture.json';
const wml304TransportTestPath = 'transport-rust/src/request_serialization/tests.rs';
const wml304TransportTestCommand =
  'cargo test --manifest-path transport-rust/Cargo.toml request_serialization';
const wml304HistoryFixtureEvidence = {
  path: 'browser/frontend/src/app/navigation-state.history.test.ts',
  command:
    'pnpm --dir browser/frontend test -- src/app/navigation-state.history.test.ts src/session-history.test.ts'
};
const wml305ClauseIds = new Set([
  'WML-CL-GO-TIMER-THEN-DISPLAY',
  'WML-CL-REFRESH-TIMER-RESTART',
  'WML-CL-TIMER-EVENT-TRANSITION',
  'WML-CL-TIMER-INITIAL-VALUE-PRECEDENCE',
  'WML-CL-TIMER-INVALID-VALUE',
  'WML-CL-TIMER-NAME-PERSISTENCE',
  'WML-CL-TIMER-REFRESH-RESUME',
  'WML-CL-TIMER-SINGLE-PER-CARD',
  'WML-CL-TIMER-START-STOP',
  'WML-CL-TIMER-UNITS'
]);
const wml306ClauseIds = new Set([
  'WML-CL-ACCESS-ABSENT-ALLOWS',
  'WML-CL-ACCESS-COMPONENT-MATCH',
  'WML-CL-ACCESS-DEFAULTS',
  'WML-CL-ACCESS-REFERRER-MATCH',
  'WML-CL-ACCESS-RELATIVE-PATH',
  'WML-CL-ACCESS-SINGLE-ELEMENT',
  'WML-CL-ACCESS-URL-CASE-RULES',
  'WML-CL-DECK-ACCESS-REQUIRED',
  'WML-CL-ERROR-ENFORCEMENT',
  'WML-CL-ERROR-NO-INTENT-INFERENCE',
  'WML-CL-GO-ACCESS-BEFORE-TRANSITION',
  'WML-CL-LOW-MEMORY-CONTEXT-FAILURE-RESET',
  'WML-CL-LOW-MEMORY-CONTEXT-RECLAIM',
  'WML-CL-LOW-MEMORY-HISTORY-LRU',
  'WML-CL-LOW-MEMORY-HISTORY-MINIMUM',
  'WML-CL-TASK-FAILURE-ATOMICITY',
  'WML-CL-UNKNOWN-CONTENT-PRESERVED',
  'WML-CL-UNKNOWN-MARKUP-IGNORED'
]);
const wml306AccessFixtureEvidence = {
  path: 'engine-wasm/engine/tests/fixtures/wml-306/access-denied.wml',
  testPath: 'engine-wasm/engine/src/engine_tests/wml_306_policy.rs',
  command: 'cargo test --manifest-path engine-wasm/engine/Cargo.toml wml_306'
};
const wml307ClauseIds = new Set([
  'WBXML-CL-BINARY-LITERAL-EQUIVALENCE',
  'WBXML-CL-CHARSET-EXTERNAL-PRECEDENCE',
  'WBXML-CL-CHARSET-INTERNAL-DEFAULT',
  'WBXML-CL-CHARSET-MIBENUM',
  'WBXML-CL-CHARSET-STRING-TERMINATION',
  'WBXML-CL-DEFAULT-ATTRIBUTES-OMITTED',
  'WBXML-CL-DEFAULT-ATTRIBUTES-RECONSTRUCTED',
  'WBXML-CL-ENTITY-UCS4',
  'WBXML-CL-EXTERNAL-TOKEN-TYPING',
  'WBXML-CL-INLINE-STRING',
  'WBXML-CL-MIME-TOKEN-TYPING',
  'WBXML-CL-TABLE-STRING',
  'WML-CL-ENTITY-FORMS',
  'WML-CL-ENTITY-REQUIRED-NAMES',
  'WML-CL-ENTITY-UNICODE-IDENTITY',
  'WML-CL-REFERENCE-ENCODING-DETECTION',
  'WML-CL-REFERENCE-ENTITY-CHARSET',
  'WML-CL-REFERENCE-TRANSCODING-LOSS',
  'WML-CL-REFERENCE-UNICODE-MAPPING',
  'WML-CL-REFERENCE-WBXML-PRECEDENCE'
]);
const implementedWml307ClauseIds = new Set([
  'WML-CL-ENTITY-FORMS',
  'WML-CL-ENTITY-REQUIRED-NAMES',
  'WML-CL-ENTITY-UNICODE-IDENTITY'
]);
const wml307FixtureEvidence = {
  path: 'engine-wasm/examples/source/wml-307-text-entities.wml',
  testPath: 'engine-wasm/engine/src/engine_tests/wml_307_text.rs',
  command: 'cargo test --manifest-path engine-wasm/engine/Cargo.toml --lib wml_307_text'
};
const wml307EncodingFixtureEvidence = {
  path: 'transport-rust/tests/fixtures/transport/wml_307_text_encoding/cases.json',
  testPath: 'transport-rust/src/tests/fetch_mapping.rs',
  command: 'cargo test --manifest-path transport-rust/Cargo.toml --lib transport_wml_307_raw_text_encoding'
};
const wml307WbxmlCharsetFixtureEvidence = {
  path: 'transport-rust/tests/fixtures/transport/wbxml_wml13/wml-307-charsets.json',
  testPath: 'transport-rust/src/tests/wbxml_conformance.rs',
  command: 'cargo test --manifest-path transport-rust/Cargo.toml --lib transport_wbxml_wml_307_historical_charset_fixtures'
};
const genericWbxmlFixtureEvidence = {
  path: 'transport-rust/tests/fixtures/transport/wbxml_generic/cases.json',
  testPath: 'transport-rust/src/tests/wbxml_conformance.rs',
  command: 'cargo test --manifest-path transport-rust/Cargo.toml --lib transport_wml_307_generic_wbxml_fixtures'
};
const waeGenericWbxmlClauseIds = new Set([
  'WAE-CL-WBXML-MEDIA-TYPE',
  'WAE-CL-WBXML-DOCUMENT-TYPING'
]);
const wml307EvidenceByClauseId = new Map([
  ...[...implementedWml307ClauseIds].map((clause) => [clause, wml307FixtureEvidence]),
  ['WML-CL-REFERENCE-ENCODING-DETECTION', wml307EncodingFixtureEvidence],
  ['WML-CL-REFERENCE-ENTITY-CHARSET', wml307EncodingFixtureEvidence],
  ['WML-CL-REFERENCE-TRANSCODING-LOSS', wml307EncodingFixtureEvidence],
  ['WML-CL-REFERENCE-UNICODE-MAPPING', wml307EncodingFixtureEvidence],
  ['WML-CL-REFERENCE-WBXML-PRECEDENCE', wml307WbxmlCharsetFixtureEvidence]
]);
const wml308ClauseIds = new Set(['WML-CL-INPUT-TITLE-PRESENTATION']);
const wml308FixtureEvidence = {
  path: 'engine-wasm/examples/source/wml-308-input-title.wml',
  testPath: 'engine-wasm/engine/src/engine_tests/wml_308_input_title.rs',
  command: 'cargo test --manifest-path engine-wasm/engine/Cargo.toml --lib wml_308_input_title'
};
const wml309ClauseIds = new Set([
  'WML-CL-DO-ACTIVE-VISIBILITY',
  'WML-CL-DO-LABEL-BEST-EFFORT',
  'WML-CL-DO-UNIQUE-WIDGET'
]);
const wml309FixtureEvidence = {
  path: 'engine-wasm/examples/source/wml-309-frame-affordances.flow.json',
  command: 'pnpm test:story WML-309'
};
const wmls501ClauseIds = new Set([
  'WMLSCRIPT-CL-FUNCTION-CALL-INDEX-TYPES',
  'WMLSCRIPT-CL-RUNTIME-STACK-VALIDITY',
  'WMLSCRIPT-CL-STACK-UNDERFLOW-FATAL',
  'WMLSCRIPT-LIBRARIES-CL-LANG-LIBRARY-IDENTIFIER',
  'WMLSCRIPT-LIBRARIES-CL-LANG-FUNCTION-IDENTIFIERS',
  'WMLSCRIPT-LIBRARIES-CL-FLOAT-LIBRARY-IDENTIFIER',
  'WMLSCRIPT-LIBRARIES-CL-FLOAT-FUNCTION-IDENTIFIERS',
  'WMLSCRIPT-LIBRARIES-CL-STRING-LIBRARY-IDENTIFIER',
  'WMLSCRIPT-LIBRARIES-CL-STRING-FUNCTION-IDENTIFIERS',
  'WMLSCRIPT-LIBRARIES-CL-URL-LIBRARY-IDENTIFIER',
  'WMLSCRIPT-LIBRARIES-CL-URL-FUNCTION-IDENTIFIERS',
  'WMLSCRIPT-LIBRARIES-CL-WMLBROWSER-LIBRARY-IDENTIFIER',
  'WMLSCRIPT-LIBRARIES-CL-WMLBROWSER-FUNCTION-IDENTIFIERS',
  'WMLSCRIPT-LIBRARIES-CL-DIALOGS-LIBRARY-IDENTIFIER',
  'WMLSCRIPT-LIBRARIES-CL-DIALOGS-FUNCTION-IDENTIFIERS'
]);
function wmls501FixturePath(clauseId) {
  const fixtureName =
    clauseId === 'WMLSCRIPT-CL-STACK-UNDERFLOW-FATAL'
      ? 'wap-193-stack-underflow.wmlsc.hex'
      : clauseId === 'WMLSCRIPT-CL-RUNTIME-STACK-VALIDITY'
        ? 'wap-193-inconsistent-merge.wmlsc.hex'
        : 'wap-193-valid-library-refs.wmlsc.hex';
  return `engine-wasm/engine/tests/fixtures/wmlscript/${fixtureName}`;
}
const wmls501TestPath = 'engine-wasm/engine/src/wavescript/wap_decoder.rs';
const wmls501Command = 'cargo test --manifest-path engine-wasm/engine/Cargo.toml wap_decoder';
const implementedWmls502ClauseIds = new Set([
  'WMLSCRIPT-CL-CONVERSION-STRING-MATRIX',
  'WMLSCRIPT-CL-CONVERSION-STRING-NUMERIC-GRAMMAR',
  'WMLSCRIPT-CL-CONVERSION-INTEGER-MATRIX',
  'WMLSCRIPT-CL-CONVERSION-INTEGER-STRING-GRAMMAR',
  'WMLSCRIPT-CL-CONVERSION-BOOLEAN-MATRIX',
  'WMLSCRIPT-CL-CONVERSION-INVALID-PROHIBITED',
  'WMLSCRIPT-CL-CONVERSION-INVALID-PROPAGATION',
  'WMLSCRIPT-CL-CONVERSION-SUMMARY-MATRIX',
  'WMLSCRIPT-CL-OPERATOR-CONVERSION-ORDER',
  'WMLSCRIPT-CL-OPERATOR-CONVERSION-ATOMICITY',
  'WMLSCRIPT-CL-OPERATOR-NUMERIC-PRECEDENCE',
  'WMLSCRIPT-CL-OPERATOR-CONVERSION-RESULT-INVALID',
  'WMLSCRIPT-CL-ARGUMENT-STACK-ORDER',
  'WMLSCRIPT-CL-ARGUMENT-CALL-INITIALIZATION',
  'WMLSCRIPT-CL-ARGUMENT-VARIABLE-INDEXES',
  'WMLSCRIPT-CL-LOCAL-VARIABLE-INDEXES',
  'WMLSCRIPT-CL-AUTOMATIC-EMPTY-RETURN',
  'WMLSCRIPT-CL-LOCAL-EMPTY-INITIALIZATION',
  'WMLSCRIPT-CL-FUNCTION-RECORD-BOUNDARIES',
  'WMLSCRIPT-CL-CONTROL-FLOW-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-CONTROL-FLOW-TARGETS',
  'WMLSCRIPT-CL-VARIABLE-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-VARIABLE-INSTRUCTION-BOUNDS',
  'WMLSCRIPT-CL-CONSTANT-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-CONSTANT-INSTRUCTION-BOUNDS',
  'WMLSCRIPT-CL-ARITHMETIC-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-ARITHMETIC-INVALID-RESULTS',
  'WMLSCRIPT-CL-BITWISE-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-BITWISE-INTEGER-RESULTS',
  'WMLSCRIPT-CL-COMPARISON-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-COMPARISON-INVALID-RESULT',
  'WMLSCRIPT-CL-LOGICAL-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-LOGICAL-BOOLEAN-CONVERSION',
  'WMLSCRIPT-CL-STACK-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-OPERAND-TYPE-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-OPERAND-TYPE-NO-CONVERSION',
  'WMLSCRIPT-CL-RETURN-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-RETURN-TOP-LEVEL-BOUNDARY',
  'WMLSCRIPT-CL-DEBUG-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-RUNTIME-JUMP-VALIDITY',
  'WMLSCRIPT-CL-RUNTIME-VARIABLE-VALIDITY',
  'WMLSCRIPT-CL-RUNTIME-CONSTANT-VALIDITY',
  'WMLSCRIPT-CL-NONFATAL-COMPUTATION-MATRIX',
  'WMLSCRIPT-CL-NONFATAL-CONVERSION-MATRIX'
]);
const wmls502ClauseIds = new Set([
  ...implementedWmls502ClauseIds,
  'WAE-CL-WMLSCRIPT-LANGUAGE-DELEGATE',
  'WMLSCRIPT-CL-FUNCTION-CALL-INSTRUCTION-MATRIX',
  'WMLSCRIPT-CL-FUNCTION-CALL-INDEX-TYPES',
  'WMLSCRIPT-CL-STACK-UNDERFLOW-FATAL',
  'WMLSCRIPT-CL-INTEGRITY-BEFORE-EXECUTION',
  'WMLSCRIPT-CL-INTEGRITY-VERSION-CHECK',
  'WMLSCRIPT-CL-INTEGRITY-CODE-SIZE-CHECK',
  'WMLSCRIPT-CL-INTEGRITY-POOL-COUNTS',
  'WMLSCRIPT-CL-INTEGRITY-FUNCTION-SIZES',
  'WMLSCRIPT-CL-INTEGRITY-INSTRUCTION-STREAM',
  'WMLSCRIPT-CL-INTEGRITY-FAILURE-QUARANTINE',
  'WMLSCRIPT-CL-RUNTIME-FUNCTION-VALIDITY',
  'WMLSCRIPT-CL-RUNTIME-STACK-VALIDITY',
  'WMLSCRIPT-CL-FATAL-BYTECODE-ERROR-MATRIX',
  'WMLSCRIPT-CL-NONFATAL-CONSTANT-MATRIX'
]);
const wmls502FixturePath =
  'engine-wasm/engine/tests/fixtures/wmlscript/wap-193-operator-conversions.wmlsc.hex';
const wmls502TestPath =
  'engine-wasm/engine/src/wavescript/wap_runtime.rs';
const wmls502Command =
  'cargo test --manifest-path engine-wasm/engine/Cargo.toml wap_runtime';
const wmls504LangNumericClauseIds = new Set([
  'WMLSCRIPT-LIBRARIES-CL-LANG-ABS-BEHAVIOR',
  'WMLSCRIPT-LIBRARIES-CL-LANG-ABS-SIGNATURE',
  'WMLSCRIPT-LIBRARIES-CL-LANG-MAX-BEHAVIOR',
  'WMLSCRIPT-LIBRARIES-CL-LANG-MAX-SIGNATURE',
  'WMLSCRIPT-LIBRARIES-CL-LANG-MIN-BEHAVIOR',
  'WMLSCRIPT-LIBRARIES-CL-LANG-MIN-SIGNATURE'
]);
const wmls504LangNumericEvidence = {
  path: 'engine-wasm/engine/tests/fixtures/wmlscript/wap-193-lang-numeric.wmlsc.hex',
  testPath: 'engine-wasm/engine/src/wavescript/wap_runtime.rs',
  command: 'cargo test --manifest-path engine-wasm/engine/Cargo.toml wmls_504'
};
const trn706ClauseIds = new Set([
  'WDP-CL-CDPD-UDP-IP-PROFILE',
  'WDP-CL-UNITDATA-CONTENT-TRANSPARENCY',
  'WDP-CL-IP-MAPPING-FRAGMENTATION',
  'WDP-CL-UDP-HEADER-LAYOUT',
  'WDP-CL-UDP-LENGTH-BOUNDS',
  'WDP-CL-IPV4-HEADER-LAYOUT',
  'WDP-CL-IPV4-BASELINE-RECEIVE-SIZE',
  'WDP-CL-IPV4-FRAGMENTATION-LOCATION',
  'WDP-CL-IPV4-FRAGMENT-REASSEMBLY-KEY',
  'WDP-CL-IPV4-HEADER-CHECKSUM',
  'WDP-CL-IPV4-SOURCE-DESTINATION-FIELDS'
]);
const trn707ClauseIds = new Set([
  'WDP-CL-CONSISTENT-TRANSPORT-SERVICE',
  'WDP-CL-IP-BEARER-REQUIRES-UDP',
  'WDP-CL-CDPD-UDP-IP-PROFILE',
  'WDP-CL-UNITDATA-REQUEST-ANYTIME',
  'WDP-CL-UNITDATA-CONTENT-TRANSPARENCY',
  'WDP-CL-SELECTED-WSP-PORT',
  'WDP-CL-SELECTED-BEARER-ASSIGNMENT',
  'WCMP-CL-IP-NETWORKS-USE-ICMP',
  'WCMP-CL-CDPD-USES-ICMP'
]);
const trn708ClauseIds = new Set([
  'WCMP-CL-IP-NETWORKS-USE-ICMP',
  'WCMP-CL-CDPD-USES-ICMP',
  'WCMP-CL-ICMPV4-PROTOCOL',
  'WCMP-CL-ICMPV4-CHECKSUM',
  'WCMP-CL-ICMPV4-DESTINATION-UNREACHABLE-LAYOUT',
  'WCMP-CL-ICMPV4-PORT-UNREACHABLE',
  'WCMP-CL-ICMPV4-FRAGMENTATION-NEEDED',
  'WCMP-CL-ICMPV4-ERROR-QUOTE',
  'WCMP-CL-ICMPV4-ECHO-ROUNDTRIP',
  'WDP-CL-CONSISTENT-TRANSPORT-SERVICE',
  'WDP-CL-IP-BEARER-REQUIRES-UDP',
  'WDP-CL-CDPD-UDP-IP-PROFILE',
  'WDP-CL-IPV4-DONT-FRAGMENT'
]);
const allowedFixtureKinds = new Set([
  'parser',
  'transport-boundary',
  'state-machine',
  'runtime',
  'error-policy',
  'security-policy',
  'rendering',
  'binary-decoder'
]);
const wml202ClauseIds = new Set([
  'WML-CL-ACCESS-ABSENT-ALLOWS',
  'WML-CL-ACCESS-COMPONENT-MATCH',
  'WML-CL-ACCESS-DEFAULTS',
  'WML-CL-ACCESS-REFERRER-MATCH',
  'WML-CL-ACCESS-RELATIVE-PATH',
  'WML-CL-ACCESS-SINGLE-ELEMENT',
  'WML-CL-ACCESS-URL-CASE-RULES',
  'WML-CL-CARD-COLLECTION',
  'WML-CL-CARD-CONTENT-ORDER',
  'WML-CL-CARD-CONTEXT-ATTRIBUTE',
  'WML-CL-CARD-STRUCTURE',
  'WML-CL-DO-EFFECTIVE-NAME',
  'WML-CL-DO-INACTIVE-HIDDEN',
  'WML-CL-GO-ACCESS-BEFORE-TRANSITION',
  'WML-CL-HEAD-DECK-SCOPE',
  'WML-CL-HEAD-STRUCTURE',
  'WML-CL-INTRINSIC-CARD-OVERRIDES-TEMPLATE',
  'WML-CL-NEWCONTEXT-CLEAR-HISTORY',
  'WML-CL-NEWCONTEXT-GO-ONLY',
  'WML-CL-NEWCONTEXT-RESET-PRIVATE-STATE',
  'WML-CL-NEWCONTEXT-UNSET-VARIABLES',
  'WML-CL-SHADOW-ACTIVE-SET',
  'WML-CL-SHADOW-CARD-PRECEDENCE',
  'WML-CL-SHADOW-MATCHING',
  'WML-CL-SHADOW-NOOP-MASK',
  'WML-CL-TEMPLATE-APPLIES-ALL-CARDS',
  'WML-CL-TEMPLATE-STRUCTURE',
  'WML-CL-WML-ROOT-DECK-SCOPE',
  'WML-CL-WML-ROOT-LANGUAGE',
  'WML-CL-WML-ROOT-STRUCTURE'
]);
const implementedWml202ClauseIds = new Set(wml202ClauseIds);
const wml204ClauseIds = new Set([
  'WML-CL-VARIABLE-COMMIT-BEFORE-TASK',
  'WML-CL-SELECT-STRUCTURE',
  'WML-CL-SELECT-SINGLE-MULTI-MODE',
  'WML-CL-SELECT-INIT-ORDER',
  'WML-CL-SELECT-INDEX-VALIDATION',
  'WML-CL-SELECT-DEFAULT-PRECEDENCE',
  'WML-CL-SELECT-VARIABLE-INITIALIZATION',
  'WML-CL-SELECT-PRESELECTION',
  'WML-CL-SELECT-USER-UPDATE',
  'WML-CL-SELECT-NO-IMPLICIT-REFRESH',
  'WML-CL-SELECT-MULTI-SERIALIZATION',
  'WML-CL-OPTION-VALUE-EVALUATION',
  'WML-CL-OPTION-ONPICK-MULTI',
  'WML-CL-OPTION-ONPICK-SINGLE',
  'WML-CL-INPUT-STRUCTURE',
  'WML-CL-INPUT-MASK-COMMIT',
  'WML-CL-INPUT-REJECTION-ATOMICITY',
  'WML-CL-INPUT-INITIALIZATION',
  'WML-CL-INPUT-INVALID-INITIAL-VALUE',
  'WML-CL-INPUT-EMPTY-COMMIT',
  'WML-CL-INPUT-PASSWORD-DISPLAY',
  'WML-CL-INPUT-FORMAT-LITERALS',
  'WML-CL-INPUT-MAXLENGTH'
]);
const wml205ClauseIds = new Set([
  'WML-CL-ERROR-ENFORCEMENT',
  'WML-CL-ERROR-NO-INTENT-INFERENCE',
  'WML-CL-TASK-FAILURE-ATOMICITY'
]);
const wml203ClauseIds = new Set([
  'WML-CL-PROLOGUE-REQUIRED',
  'WML-CL-WML-ROOT-STRUCTURE',
  'WML-CL-HEAD-STRUCTURE',
  'WML-CL-TEMPLATE-STRUCTURE',
  'WML-CL-CARD-STRUCTURE',
  'WML-CL-CARD-CONTENT-ORDER',
  'WML-CL-DO-STRUCTURE',
  'WML-CL-ONEVENT-SINGLE-TASK',
  'WML-CL-GO-STRUCTURE',
  'WML-CL-POSTFIELD-STRUCTURE',
  'WML-CL-SETVAR-STRUCTURE',
  'WML-CL-SELECT-STRUCTURE',
  'WML-CL-INPUT-STRUCTURE',
  'WML-CL-IMAGE-STRUCTURE',
  'WML-CL-ANCHOR-STRUCTURE',
  'WML-CL-A-REQUIRED-TARGET',
  'WML-CL-TABLE-STRUCTURE',
  'WML-CL-TR-STRUCTURE',
  'WML-CL-TD-STRUCTURE'
]);
const wmlAnchorEvidenceByClauseId = new Map(
  [
    ['WML-CL-A-GO-EQUIVALENCE', 'wml_fx_a_go_equivalence']
  ].map(([id, filter]) => {
    const testPath = 'engine-wasm/engine/src/engine_tests/wml_203_validation.rs';
    return [id, {
      path: testPath,
      testPath,
      command: `cargo test --manifest-path engine-wasm/engine/Cargo.toml ${filter}`
    }];
  })
);

const implementedWmlClauseIds = new Set([
  ...wmlAnchorEvidenceByClauseId.keys(),
  'WML-CL-A-NO-NESTING',
  'WML-CL-ANCHOR-PLACEMENT',
  'WML-CL-PARAGRAPH-SIGNIFICANT-BREAK',
  'WML-CL-PARAGRAPH-ALIGNMENT-DEFAULT',
  'WML-CL-PARAGRAPH-NONBREAKING-SPACE',
  'WML-CL-PARAGRAPH-WRAP-MODE',
  'WML-CL-PARAGRAPH-MODE-INHERITANCE',
  'WML-CL-PARAGRAPH-EMPTY-IGNORED',
  'WML-CL-PARAGRAPH-SOFT-HYPHEN',
  'WML-CL-CARD-TITLE-PRESENTATION',
  'WML-CL-UNKNOWN-MARKUP-IGNORED',
  'WML-CL-UNKNOWN-CONTENT-PRESERVED',
  'WML-CL-GO-INTERNAL-POSTFIELD-SUPPRESSION',
  'WML-CL-HISTORY-POST-REPLAY',
  ...implementedWml304TransportClauseIds,
  ...wml203ClauseIds,
  ...wml204ClauseIds,
  ...wml205ClauseIds,
  ...wml301ClauseIds,
  ...wml302ClauseIds,
  ...wml303ClauseIds,
  ...wml305ClauseIds,
  ...wml307EvidenceByClauseId.keys(),
  ...wml308ClauseIds,
  ...wml309ClauseIds,
  'WML-CL-DECK-ACCESS-REQUIRED',
  'WML-CL-BR-LINE-BREAK',
  ...implementedWml202ClauseIds
]);
const deferredWbxmlClauseIds = new Set();
const hashPattern = /^[a-f0-9]{64}$/;
const releaseById = new Map(release.members.map((member) => [member.documentId, member]));
const ingestionById = new Map(ingestion.members.map((member) => [member.documentId, member]));
const externalIngestionById = new Map(
  externalIngestion.dependencies.map((dependency) => [dependency.dependencyId, dependency])
);

if (ledger.schemaVersion !== 1) {
  failures.push(`schemaVersion=${ledger.schemaVersion}; expected 1`);
}
if (ledger.releaseId !== release.release.id) {
  failures.push('selected-clause ledger release lock drift');
}
if (
  ledger.target?.classProfile !== 'WAP-215 Class C client (CCR-CLASSC-C-001)' ||
  classConformance.selectedTarget?.identifier !== 'CCR-CLASSC-C-001'
) {
  failures.push('selected-clause ledger must target the WAP-215 Class C client');
}
if (
  ledger.generatedFrom?.programWorkItem !== 'CONF-003' ||
  ledger.generatedFrom?.generator !==
    'spec-processing/scripts/generate-wap-selected-normative-clauses.mjs' ||
  !/^\d{4}-\d{2}-\d{2}$/.test(ledger.generatedFrom?.recordedOn ?? '')
) {
  failures.push('generator provenance or CONF-003 ownership is incomplete');
}
if (
  !ledger.generatedFrom?.redistributionPolicy?.includes('full text extractions remain outside Git')
) {
  failures.push('redistribution boundary is not explicit');
}
if (
  ledger.scope?.status !== 'complete' ||
  ledger.scope?.selectedProfileParentCount !== 198 ||
  JSON.stringify(ledger.scope?.coveredFamilies) !== JSON.stringify(coveredFamilies) ||
  JSON.stringify(ledger.scope?.remainingFamilies) !== JSON.stringify(remainingFamilies) ||
  ledger.scope?.coveredSelectedParentCount !== 198 ||
  ledger.scope?.remainingSelectedParentCount !== 0 ||
  !ledger.scope?.completionRule?.includes('CONF-003 is complete')
) {
  failures.push('partial nine-family scope accounting drift');
}
if (
  !ledger.interpretation?.normativeForce?.includes('implicit-MUST') ||
  !ledger.interpretation?.deduplication?.includes('multiple selected SCR') ||
  !ledger.interpretation?.implementationAssessment?.includes('not-assessed')
) {
  failures.push('clause interpretation and evidence policy drift');
}

const actualFamilies = (ledger.families ?? []).map((family) => family.family);
if (JSON.stringify(actualFamilies) !== JSON.stringify(coveredFamilies)) {
  failures.push('covered family order differs from the current CONF-003 slice');
}

const globalClauseIds = new Set();
const globalFixtureIds = new Set();
const globalClauseKeys = new Set();
let selectedParentCount = 0;
let clauseCount = 0;
let requiredClauseCount = 0;
let recommendedClauseCount = 0;
let permittedClauseCount = 0;
let multiParentClauseCount = 0;

for (const family of ledger.families ?? []) {
  const definition = familyDefinitions.get(family.family);
  if (!definition) {
    failures.push(`${family.family}: unexpected covered family`);
    continue;
  }
  const parentLedgerPath = path.join(manifestDirectory, definition.ledgerFile);
  const expectedParentLedgerPath = `spec-processing/source-manifests/${definition.ledgerFile}`;
  const parentLedgerText = fs.readFileSync(parentLedgerPath, 'utf8');
  const parentLedger = JSON.parse(parentLedgerText);
  const selectedParents = parentLedger.obligations.filter(
    (obligation) => obligation.disposition?.classCProfile === definition.selectedDisposition
  );
  const selectedById = new Map(selectedParents.map((parent) => [parent.id, parent]));
  const effectiveFamily = effectiveSpec.families.find(
    (candidate) => candidate.family === family.family
  );
  const expectedFamilyStatus = family.clauses?.every(
    (candidate) => candidate.fixturePlan?.status === 'implemented'
  )
    ? 'nested-clauses-fixture-backed'
    : family.clauses?.some((candidate) => candidate.fixturePlan?.status === 'implemented')
      ? 'nested-clauses-partially-fixture-backed'
      : 'nested-clauses-anchored-fixtures-planned';

  if (
    family.status !== expectedFamilyStatus ||
    family.parentLedger !== expectedParentLedgerPath ||
    family.parentLedgerSha256 !== sha256(parentLedgerText) ||
    family.selectedDisposition !== definition.selectedDisposition ||
    JSON.stringify(family.effectiveSequence) !== JSON.stringify(effectiveFamily?.effectiveSequence)
  ) {
    failures.push(`${family.family}: family authority or status drift`);
  }
  if (
    family.selectedParentCount !== definition.expectedParents ||
    family.clauseCount !== definition.expectedClauses ||
    family.parents?.length !== definition.expectedParents ||
    family.clauses?.length !== definition.expectedClauses
  ) {
    failures.push(
      `${family.family}: expected ${definition.expectedParents} parents / ${definition.expectedClauses} clauses`
    );
  }

  for (const source of family.clauseSources ?? []) {
    const releaseMember = releaseById.get(source.documentId);
    const ingestionMember = ingestionById.get(source.documentId);
    const externalDependency = externalIngestionById.get(source.documentId);
    const externalArtifact = externalDependency?.artifacts.find(
      (artifact) => artifact.id === source.artifactId
    );
    const releaseSourceValid =
      source.sourceKind === 'release-member' &&
      releaseMember &&
      ingestionMember &&
      source.filename === releaseMember.filename &&
      source.pdfSha256 === releaseMember.sha256 &&
      source.textExtractionSha256 === ingestionMember.parsedText?.sha256;
    const externalSourceValid =
      source.sourceKind === 'external-dependency' &&
      externalDependency &&
      externalArtifact &&
      source.authority === externalDependency.authority &&
      source.authorityRecordUrl === externalDependency.authorityRecordUrl &&
      source.artifactSha256 === externalArtifact.sha256 &&
      source.artifactBytes === externalArtifact.bytes;
    if (!releaseSourceValid && !externalSourceValid) {
      failures.push(`${family.family}/${source.documentId}: clause source lock drift`);
    }
  }
  const clauseSourceIds = new Set((family.clauseSources ?? []).map((source) => source.documentId));

  const actualParentIds = (family.parents ?? []).map((parent) => parent.id);
  const expectedParentIds = selectedParents.map((parent) => parent.id);
  if (JSON.stringify(actualParentIds) !== JSON.stringify(expectedParentIds)) {
    failures.push(`${family.family}: selected parent set/order drift`);
  }

  const clauseById = new Map((family.clauses ?? []).map((candidate) => [candidate.id, candidate]));
  if (clauseById.size !== family.clauses?.length) {
    failures.push(`${family.family}: duplicate family clause IDs`);
  }

  for (const parent of family.parents ?? []) {
    const sourceParent = selectedById.get(parent.id);
    if (!sourceParent) {
      failures.push(`${family.family}/${parent.id}: parent is not selected`);
      continue;
    }
    if (
      parent.feature !== sourceParent.feature ||
      parent.referencedSection !== sourceParent.referencedSection ||
      JSON.stringify(parent.sourceAnchor) !== JSON.stringify(sourceParent.sourceAnchor) ||
      parent.implementationStatus !== sourceParent.mapping.implementationStatus ||
      JSON.stringify(parent.ownerLayers) !== JSON.stringify(sourceParent.mapping.ownerLayers) ||
      JSON.stringify(parent.workItems) !== JSON.stringify(sourceParent.mapping.workItems) ||
      !Array.isArray(parent.clauseIds) ||
      parent.clauseIds.length === 0
    ) {
      failures.push(`${family.family}/${parent.id}: parent traceability drift`);
    }
    const expectedClauseIds = (family.clauses ?? [])
      .filter((candidate) => candidate.parentRows.includes(parent.id))
      .map((candidate) => candidate.id)
      .sort();
    if (JSON.stringify(parent.clauseIds) !== JSON.stringify(expectedClauseIds)) {
      failures.push(`${family.family}/${parent.id}: inverse clause mapping drift`);
    }
    for (const clauseId of parent.clauseIds ?? []) {
      if (!clauseById.has(clauseId)) {
        failures.push(`${family.family}/${parent.id}: unknown clause ${clauseId}`);
      }
    }
  }

  for (const candidate of family.clauses ?? []) {
    clauseCount += 1;
    if (
      globalClauseIds.has(candidate.id) ||
      !candidate.id.startsWith(`${family.family.toUpperCase()}-CL-`)
    ) {
      failures.push(`${candidate.id}: duplicate or invalid clause ID`);
    }
    globalClauseIds.add(candidate.id);
    if (
      !Array.isArray(candidate.parentRows) ||
      candidate.parentRows.length === 0 ||
      new Set(candidate.parentRows).size !== candidate.parentRows.length
    ) {
      failures.push(`${candidate.id}: invalid parent row mapping`);
    }
    if (candidate.parentRows?.length > 1) {
      multiParentClauseCount += 1;
    }
    const parents = (candidate.parentRows ?? [])
      .map((parentId) => selectedById.get(parentId))
      .filter(Boolean);
    if (parents.length !== candidate.parentRows?.length) {
      failures.push(`${candidate.id}: references a non-selected parent`);
    }

    if (
      !candidate.sourceAnchor?.section ||
      !candidate.sourceAnchor?.heading ||
      !hashPattern.test(candidate.sourceAnchor?.normalizedTextSha256 ?? '') ||
      !clauseSourceIds.has(candidate.sourceAnchor?.documentId)
    ) {
      failures.push(`${candidate.id}: incomplete or unlocked source anchor`);
    }
    if (
      !allowedForces.has(candidate.normativeForce) ||
      candidate.obligationLevel !== expectedLevelByForce[candidate.normativeForce]
    ) {
      failures.push(`${candidate.id}: normative force/level drift`);
    }
    if (
      typeof candidate.obligationSynopsis !== 'string' ||
      candidate.obligationSynopsis.length < 20 ||
      candidate.obligationSynopsis.length > 280 ||
      candidate.obligationSynopsis.includes('\n') ||
      candidate.obligationSynopsis.trim().split(/\s+/).length > 45
    ) {
      failures.push(`${candidate.id}: synopsis violates the redistribution-safe shape`);
    }
    const clauseKey = [
      candidate.family,
      candidate.sourceAnchor?.section,
      candidate.obligationSynopsis
    ].join('\u0000');
    if (globalClauseKeys.has(clauseKey)) {
      failures.push(`${candidate.id}: duplicate anchored clause synopsis`);
    }
    globalClauseKeys.add(clauseKey);

    const expectedOwners = [
      ...new Set([
        ...parents.flatMap((parent) => parent.mapping.ownerLayers),
        ...(wsp805WmlClauseIds.has(candidate.id) ? ['transport-rust'] : [])
      ])
    ].sort();
    const expectedWorkItems = [
      ...new Set([
        ...parents.flatMap((parent) => parent.mapping.workItems),
        ...(candidate.family === 'wml' ? ['WML-201'] : []),
        ...(wml202ClauseIds.has(candidate.id) ? ['WML-202'] : []),
        ...(wml203ClauseIds.has(candidate.id) ? ['WML-203'] : []),
        ...(wml204ClauseIds.has(candidate.id) ? ['WML-204'] : []),
        ...(wml205ClauseIds.has(candidate.id) ? ['WML-205'] : []),
        ...(wml301ClauseIds.has(candidate.id) ? ['WML-301'] : []),
        ...(wml302ClauseIds.has(candidate.id) ? ['WML-302'] : []),
        ...(wml303ClauseIds.has(candidate.id) ? ['WML-303'] : []),
        ...(wml304ClauseIds.has(candidate.id) ? ['WML-304'] : []),
        ...(wsp805WmlClauseIds.has(candidate.id) ? ['WSP-805'] : []),
        ...(wml305ClauseIds.has(candidate.id) ? ['WML-305'] : []),
        ...(wml306ClauseIds.has(candidate.id) ? ['WML-306'] : []),
        ...(wml307ClauseIds.has(candidate.id) ? ['WML-307'] : []),
        ...(wml308ClauseIds.has(candidate.id) ? ['WML-308'] : []),
        ...(wml309ClauseIds.has(candidate.id) ? ['WML-309'] : []),
        ...(wmls501ClauseIds.has(candidate.id) ? ['WMLS-501'] : []),
        ...(wmls502ClauseIds.has(candidate.id) ? ['WMLS-502'] : []),
        ...(trn702ClauseIds.has(candidate.id) ? ['TRN-702'] : []),
        ...(trn706ClauseIds.has(candidate.id) ? ['TRN-706'] : []),
        ...(trn707ClauseIds.has(candidate.id) ? ['TRN-707'] : []),
        ...(trn708ClauseIds.has(candidate.id) ? ['TRN-708'] : [])
      ])
    ].sort();
    const expectedDirectWorkItems = [
      ...(candidate.family === 'wml' ? ['WML-201'] : []),
      ...(wml202ClauseIds.has(candidate.id) ? ['WML-202'] : []),
      ...(wml203ClauseIds.has(candidate.id) ? ['WML-203'] : []),
      ...(wml204ClauseIds.has(candidate.id) ? ['WML-204'] : []),
      ...(wml205ClauseIds.has(candidate.id) ? ['WML-205'] : []),
      ...(wml301ClauseIds.has(candidate.id) ? ['WML-301'] : []),
      ...(wml302ClauseIds.has(candidate.id) ? ['WML-302'] : []),
      ...(wml303ClauseIds.has(candidate.id) ? ['WML-303'] : []),
      ...(wml304ClauseIds.has(candidate.id) ? ['WML-304'] : []),
      ...(wsp805WmlClauseIds.has(candidate.id) ? ['WSP-805'] : []),
      ...(wml305ClauseIds.has(candidate.id) ? ['WML-305'] : []),
      ...(wml306ClauseIds.has(candidate.id) ? ['WML-306'] : []),
      ...(wml307ClauseIds.has(candidate.id) ? ['WML-307'] : []),
      ...(wml308ClauseIds.has(candidate.id) ? ['WML-308'] : []),
      ...(wml309ClauseIds.has(candidate.id) ? ['WML-309'] : []),
      ...(wmls501ClauseIds.has(candidate.id) ? ['WMLS-501'] : []),
      ...(wmls502ClauseIds.has(candidate.id) ? ['WMLS-502'] : []),
      ...(trn702ClauseIds.has(candidate.id) ? ['TRN-702'] : []),
      ...(trn706ClauseIds.has(candidate.id) ? ['TRN-706'] : []),
      ...(trn707ClauseIds.has(candidate.id) ? ['TRN-707'] : []),
      ...(trn708ClauseIds.has(candidate.id) ? ['TRN-708'] : [])
    ].sort();
    const expectedAggregateContextWorkItems = [...aggregateContextClauseIdsByWorkItem]
      .filter(([, clauseIds]) => clauseIds.has(candidate.id))
      .map(([workItem]) => workItem)
      .sort();
    const expectedRequirements = [
      ...new Set(parents.flatMap((parent) => parent.mapping.requirementIds))
    ].sort();
    const expectedSnapshot = Object.fromEntries(
      parents.map((parent) => [parent.id, parent.mapping.implementationStatus])
    );
    const directFixtureImplemented =
      candidate.fixturePlan?.status === 'implemented' &&
      (candidate.family === 'wcmp' ||
        candidate.family === 'wdp' ||
        (candidate.family === 'wbxml' && !deferredWbxmlClauseIds.has(candidate.id)) ||
        implementedWmlClauseIds.has(candidate.id) ||
        waeGenericWbxmlClauseIds.has(candidate.id) ||
        implementedWsp801ClauseIds.has(candidate.id) ||
        implementedWsp802ClauseIds.has(candidate.id) ||
        wmls501ClauseIds.has(candidate.id) ||
        implementedWmls502ClauseIds.has(candidate.id) ||
        wmls504LangNumericClauseIds.has(candidate.id));
    const expectedClauseStatus = directFixtureImplemented ? 'implemented' : 'not-assessed';
    const expectedFixtureStatus = directFixtureImplemented ? 'implemented' : 'planned';
    if (
      JSON.stringify(candidate.mapping?.ownerLayers) !== JSON.stringify(expectedOwners) ||
      JSON.stringify(candidate.directWorkItems ?? []) !== JSON.stringify(expectedDirectWorkItems) ||
      JSON.stringify(candidate.aggregateContextWorkItems ?? []) !==
        JSON.stringify(expectedAggregateContextWorkItems) ||
      JSON.stringify(candidate.mapping?.workItems) !== JSON.stringify(expectedWorkItems) ||
      JSON.stringify(candidate.mapping?.requirementIds) !== JSON.stringify(expectedRequirements) ||
      JSON.stringify(candidate.mapping?.parentImplementationSnapshot) !==
        JSON.stringify(expectedSnapshot) ||
      candidate.mapping?.clauseImplementationStatus !== expectedClauseStatus ||
      !candidate.mapping?.evidenceGate?.includes('source-derived direct fixture')
    ) {
      failures.push(`${candidate.id}: owner/work/evidence mapping drift`);
    }

    const selectedEvidence = wml308ClauseIds.has(candidate.id)
      ? wml308FixtureEvidence
      : waeGenericWbxmlClauseIds.has(candidate.id)
        ? genericWbxmlFixtureEvidence
        : wmlAnchorEvidenceByClauseId.get(candidate.id) ?? wml307EvidenceByClauseId.get(candidate.id);
    if (
      !candidate.fixturePlan?.id ||
      globalFixtureIds.has(candidate.fixturePlan.id) ||
      candidate.fixturePlan.status !== expectedFixtureStatus ||
      !allowedFixtureKinds.has(candidate.fixturePlan.kind) ||
      candidate.fixturePlan.assertion !== candidate.obligationSynopsis ||
      (directFixtureImplemented &&
        (candidate.family === 'wcmp' || candidate.family === 'wdp') &&
        (candidate.fixturePlan.evidence?.path !==
          (trn702ClauseIds.has(candidate.id)
            ? 'transport-rust/tests/fixtures/transport/wdp_constrained_payload_mapped/reassembly_fixture.json'
            : candidate.family === 'wdp'
              ? 'transport-rust/tests/fixtures/transport/wdp_cdpd_ipv4_mapped/wdp_fixture.json'
              : 'transport-rust/tests/fixtures/transport/wcmp_cdpd_icmp_profile/icmp_fixture.json') ||
          candidate.fixturePlan.evidence?.testPath !==
            (trn702ClauseIds.has(candidate.id)
              ? 'transport-rust/tests/wdp_constrained_replay.rs'
              : candidate.family === 'wdp'
                ? 'transport-rust/src/network/wdp/tests.rs'
                : 'transport-rust/tests/wcmp_cdpd_icmp_profile.rs') ||
          !candidate.fixturePlan.evidence?.command?.includes(
            trn702ClauseIds.has(candidate.id)
              ? 'wdp_constrained_replay'
              : candidate.family === 'wdp'
                ? 'network::wdp'
                : 'wcmp_cdpd_icmp_profile'
          ))) ||
      (selectedEvidence &&
        (!directFixtureImplemented ||
          !Object.entries(selectedEvidence).every(([key, value]) => candidate.fixturePlan.evidence?.[key] === value) ||
          !fs.existsSync(path.join(root, selectedEvidence.path)) ||
          !fs.existsSync(path.join(root, selectedEvidence.testPath)))) ||
      (implementedWmlClauseIds.has(candidate.id) &&
        !selectedEvidence &&
        (candidate.id === 'WML-CL-DECK-ACCESS-REQUIRED'
          ? candidate.fixturePlan.evidence?.path !== wml306AccessFixtureEvidence.path ||
            candidate.fixturePlan.evidence?.testPath !== wml306AccessFixtureEvidence.testPath ||
            !fs.existsSync(path.join(root, wml306AccessFixtureEvidence.path)) ||
            !fs.existsSync(path.join(root, wml306AccessFixtureEvidence.testPath)) ||
            candidate.fixturePlan.evidence?.command !== wml306AccessFixtureEvidence.command
          : implementedWml304TransportClauseIds.has(candidate.id)
            ? candidate.fixturePlan.evidence?.path !== wml304TransportFixturePath ||
              candidate.fixturePlan.evidence?.testPath !== wml304TransportTestPath ||
              !fs.existsSync(path.join(root, wml304TransportFixturePath)) ||
              !fs.existsSync(path.join(root, wml304TransportTestPath)) ||
              candidate.fixturePlan.evidence?.command !== wml304TransportTestCommand
            : candidate.fixturePlan.evidence?.path !== candidate.fixturePlan.evidence?.testPath ||
              !fs.existsSync(path.join(root, candidate.fixturePlan.evidence?.testPath ?? '')) ||
              (candidate.id === 'WML-CL-HISTORY-POST-REPLAY'
                ? candidate.fixturePlan.evidence?.path !== wml304HistoryFixtureEvidence.path ||
                  candidate.fixturePlan.evidence?.command !== wml304HistoryFixtureEvidence.command
                : wml309ClauseIds.has(candidate.id)
                  ? candidate.fixturePlan.evidence?.path !== wml309FixtureEvidence.path ||
                    candidate.fixturePlan.evidence?.command !== wml309FixtureEvidence.command
                  : wml301EvidenceByClauseId.has(candidate.id)
                    ? candidate.fixturePlan.evidence?.path !==
                        wml301EvidenceByClauseId.get(candidate.id).path ||
                      candidate.fixturePlan.evidence?.command !==
                        wml301EvidenceByClauseId.get(candidate.id).command
                    : !candidate.fixturePlan.evidence?.command?.includes(
                        candidate.id === 'WML-CL-TASK-FAILURE-ATOMICITY'
                          ? 'pnpm test:story WML-205'
                          : 'cargo test --manifest-path engine-wasm/engine/Cargo.toml'
                      )))) ||
      (implementedWsp801ClauseIds.has(candidate.id) &&
        (implementedWsp801ClauseIds.size !== 35 ||
          candidate.fixturePlan.evidence?.path !== wsp801FixturePath ||
          candidate.fixturePlan.evidence?.testPath !== wsp801TestPath ||
          !fs.existsSync(path.join(root, wsp801TestPath)) ||
          candidate.fixturePlan.evidence?.command !==
            'cargo test --manifest-path transport-rust/Cargo.toml --test wsp_connectionless_matrix')) ||
      (implementedWsp802ClauseIds.has(candidate.id) &&
        !implementedWsp801ClauseIds.has(candidate.id) &&
        (implementedWsp802ClauseIds.size !== 25 ||
          candidate.fixturePlan.evidence?.path !== wsp802FixturePath ||
          candidate.fixturePlan.evidence?.testPath !== wsp802TestPath ||
          !fs.existsSync(path.join(root, wsp802TestPath)) ||
          candidate.fixturePlan.evidence?.command !==
            'cargo test --manifest-path transport-rust/Cargo.toml --test wsp_header_grammar')) ||
      (wmls501ClauseIds.has(candidate.id) &&
        (wmls501ClauseIds.size !== 15 ||
          candidate.fixturePlan.evidence?.path !== wmls501FixturePath(candidate.id) ||
          candidate.fixturePlan.evidence?.testPath !== wmls501TestPath ||
          !fs.existsSync(path.join(root, wmls501FixturePath(candidate.id))) ||
          !fs.existsSync(path.join(root, wmls501TestPath)) ||
          candidate.fixturePlan.evidence?.command !== wmls501Command)) ||
      (implementedWmls502ClauseIds.has(candidate.id) &&
        (implementedWmls502ClauseIds.size !== 44 ||
          wmls502ClauseIds.size !== 59 ||
          candidate.fixturePlan.evidence?.path !== wmls502FixturePath ||
          candidate.fixturePlan.evidence?.testPath !== wmls502TestPath ||
          !fs.existsSync(path.join(root, wmls502FixturePath)) ||
          !fs.existsSync(path.join(root, wmls502TestPath)) ||
          candidate.fixturePlan.evidence?.command !== wmls502Command)) ||
      (wmls504LangNumericClauseIds.has(candidate.id) &&
        (candidate.fixturePlan.status !== 'implemented' ||
          candidate.fixturePlan.evidence?.path !== wmls504LangNumericEvidence.path ||
          candidate.fixturePlan.evidence?.testPath !== wmls504LangNumericEvidence.testPath ||
          !fs.existsSync(path.join(root, wmls504LangNumericEvidence.path)) ||
          !fs.existsSync(path.join(root, wmls504LangNumericEvidence.testPath)) ||
          candidate.fixturePlan.evidence?.command !== wmls504LangNumericEvidence.command))
    ) {
      failures.push(`${candidate.id}: direct fixture plan is incomplete`);
    }
    globalFixtureIds.add(candidate.fixturePlan?.id);

    if (candidate.obligationLevel === 'required') requiredClauseCount += 1;
    if (candidate.obligationLevel === 'recommended') {
      recommendedClauseCount += 1;
    }
    if (candidate.obligationLevel === 'permitted') permittedClauseCount += 1;
  }

  if (family.family === 'wml') {
    const capabilityParents = family.capabilityParents ?? [];
    const capabilityClauses = family.capabilityClauses ?? [];
    const sourceParent = parentLedger.obligations.find((candidate) => candidate.id === 'WML-C-15');
    if (
      family.capabilityDisposition !== 'optional-class-c-client-capability' ||
      family.capabilityParentCount !== 1 ||
      family.capabilityClauseCount !== 4 ||
      capabilityParents.length !== 1 ||
      capabilityParents[0]?.id !== 'WML-C-15' ||
      capabilityClauses.length !== 4 ||
      sourceParent?.disposition?.classCProfile !== 'optional-not-required-by-class-c-client'
    ) {
      failures.push('wml: WML-C-15 optional low-memory capability scope drift');
    }
    const expectedIds = [...wml306ClauseIds]
      .filter((id) => id.startsWith('WML-CL-LOW-MEMORY-'))
      .sort();
    if (JSON.stringify(capabilityParents[0]?.clauseIds) !== JSON.stringify(expectedIds)) {
      failures.push('wml/WML-C-15: optional clause projection drift');
    }
    for (const candidate of capabilityClauses) {
      if (
        globalClauseIds.has(candidate.id) ||
        !expectedIds.includes(candidate.id) ||
        candidate.profileApplicability !== 'optional-class-c-client-capability' ||
        JSON.stringify(candidate.parentRows) !== JSON.stringify(['WML-C-15']) ||
        JSON.stringify(candidate.directWorkItems) !== JSON.stringify(['WML-306']) ||
        candidate.sourceAnchor?.documentId !== 'WAP-191_104-WML' ||
        !hashPattern.test(candidate.sourceAnchor?.normalizedTextSha256 ?? '') ||
        candidate.normativeForce !== 'explicit-should' ||
        candidate.obligationLevel !== 'recommended' ||
        candidate.fixturePlan?.status !== 'implemented' ||
        candidate.mapping?.clauseImplementationStatus !== 'implemented' ||
        !candidate.fixturePlan?.evidence?.path ||
        !candidate.fixturePlan?.evidence?.testPath ||
        !candidate.fixturePlan?.evidence?.command ||
        !fs.existsSync(path.join(root, candidate.fixturePlan.evidence.path)) ||
        !fs.existsSync(path.join(root, candidate.fixturePlan.evidence.testPath)) ||
        candidate.mapping?.parentImplementationSnapshot?.['WML-C-15'] !==
          sourceParent?.mapping?.implementationStatus
      ) {
        failures.push(`${candidate.id}: optional low-memory mapping drift`);
      }
      globalClauseIds.add(candidate.id);
      if (globalFixtureIds.has(candidate.fixturePlan?.id)) {
        failures.push(`${candidate.id}: duplicate optional fixture ID`);
      }
      globalFixtureIds.add(candidate.fixturePlan?.id);
    }
  }

  if (family.family === 'wbxml') {
    const directEvidence = family.directEvidence;
    const corpusPath = path.join(root, directEvidence?.corpusPath ?? '');
    const testPath = path.join(root, directEvidence?.testPath ?? '');
    const evidencePathsExist = fs.existsSync(corpusPath) && fs.existsSync(testPath);
    const corpus = evidencePathsExist ? readJson(corpusPath) : {};
    const expectedImplementedIds = (family.clauses ?? [])
      .filter((candidate) => !deferredWbxmlClauseIds.has(candidate.id))
      .map((candidate) => candidate.id)
      .sort();
    const recordedImplementedIds = [...(directEvidence?.implementedClauseIds ?? [])].sort();
    const corpusImplementedIds = [...(corpus.implementedClauses ?? [])].sort();
    const tests = evidencePathsExist ? fs.readFileSync(testPath, 'utf8') : '';
    if (
      !evidencePathsExist ||
      JSON.stringify(recordedImplementedIds) !== JSON.stringify(expectedImplementedIds) ||
      JSON.stringify(corpusImplementedIds) !== JSON.stringify(expectedImplementedIds) ||
      directEvidence?.commands?.length !== 4 ||
      !directEvidence.commands.every((command) => {
        const test = command.split(' ').at(-1);
        return test && tests.includes(`fn ${test}`);
      })
    ) {
      failures.push('wbxml: direct clause evidence registry is incomplete');
    }
  }

  if (family.family === 'wcmp') {
    const capabilityParents = family.capabilityParents ?? [];
    const capabilityClauses = family.capabilityClauses ?? [];
    const capabilityParentById = new Map(
      generalWcmpCapabilityParentIds.map((parentId) => [
        parentId,
        parentLedger.obligations.find((candidate) => candidate.id === parentId)
      ])
    );
    const actualSectionCounts = Object.fromEntries(
      Object.keys(generalWcmpCapabilitySectionCounts).map((section) => [
        section,
        capabilityClauses.filter((candidate) => candidate.sourceAnchor?.section === section).length
      ])
    );
    if (
      family.capabilityDisposition !== 'capability-gated-non-ip-bearer' ||
      family.capabilityParentCount !== 4 ||
      family.capabilityClauseCount !== 27 ||
      JSON.stringify(capabilityParents.map((parent) => parent.id)) !==
        JSON.stringify(generalWcmpCapabilityParentIds) ||
      capabilityClauses.length !== 27 ||
      JSON.stringify(actualSectionCounts) !== JSON.stringify(generalWcmpCapabilitySectionCounts)
    )
      failures.push('wcmp: general-WCMP capability scope/count drift');

    for (const parent of capabilityParents) {
      const sourceParent = capabilityParentById.get(parent.id);
      const expectedClauseIds = capabilityClauses
        .filter((candidate) => candidate.parentRows.includes(parent.id))
        .map((candidate) => candidate.id)
        .sort();
      if (
        !sourceParent ||
        sourceParent.disposition?.classCProfile !== 'capability-gated-non-ip-bearer' ||
        sourceParent.mapping?.implementationStatus !== 'implemented' ||
        parent.feature !== sourceParent.feature ||
        parent.referencedSection !== sourceParent.referencedSection ||
        JSON.stringify(parent.sourceAnchor) !== JSON.stringify(sourceParent.sourceAnchor) ||
        parent.implementationStatus !== sourceParent.mapping.implementationStatus ||
        JSON.stringify(parent.ownerLayers) !== JSON.stringify(sourceParent.mapping.ownerLayers) ||
        JSON.stringify(parent.workItems) !== JSON.stringify(sourceParent.mapping.workItems) ||
        JSON.stringify(parent.clauseIds) !== JSON.stringify(expectedClauseIds)
      )
        failures.push(`wcmp/${parent.id}: capability parent traceability drift`);
    }

    const capabilityClauseById = new Map();
    for (const candidate of capabilityClauses) {
      const parents = candidate.parentRows
        .map((parentId) => capabilityParentById.get(parentId))
        .filter(Boolean);
      const expectedOwners = [
        ...new Set(parents.flatMap((parent) => parent.mapping.ownerLayers))
      ].sort();
      const expectedWorkItems = [
        ...new Set([...parents.flatMap((parent) => parent.mapping.workItems), 'TRN-710'])
      ].sort();
      const expectedRequirements = [
        ...new Set(parents.flatMap((parent) => parent.mapping.requirementIds))
      ].sort();
      const expectedSnapshot = Object.fromEntries(
        parents.map((parent) => [parent.id, parent.mapping.implementationStatus])
      );
      const testFilter = candidate.fixturePlan?.evidence?.command?.split(' ').at(-1);
      const testName = testFilter?.split('::').at(-1);
      const testPath = path.join(root, candidate.fixturePlan?.evidence?.testPath ?? '');
      const tests = fs.existsSync(testPath) ? fs.readFileSync(testPath, 'utf8') : '';
      if (
        globalClauseIds.has(candidate.id) ||
        !candidate.id.startsWith('WCMP-CL-GENERAL-') ||
        candidate.profileApplicability !== 'capability-gated-non-ip-bearer' ||
        parents.length !== candidate.parentRows.length ||
        !candidate.sourceAnchor?.section ||
        !candidate.sourceAnchor?.heading ||
        !hashPattern.test(candidate.sourceAnchor?.normalizedTextSha256 ?? '') ||
        candidate.sourceAnchor?.documentId !== 'WAP-202-WCMP' ||
        candidate.sourceAnchor?.section === '5.4' ||
        !allowedForces.has(candidate.normativeForce) ||
        candidate.obligationLevel !== expectedLevelByForce[candidate.normativeForce] ||
        typeof candidate.obligationSynopsis !== 'string' ||
        candidate.obligationSynopsis.length < 20 ||
        candidate.obligationSynopsis.length > 280 ||
        candidate.obligationSynopsis.trim().split(/\s+/).length > 45 ||
        JSON.stringify(candidate.directWorkItems) !== JSON.stringify(['TRN-710']) ||
        JSON.stringify(candidate.mapping?.ownerLayers) !== JSON.stringify(expectedOwners) ||
        JSON.stringify(candidate.mapping?.workItems) !== JSON.stringify(expectedWorkItems) ||
        JSON.stringify(candidate.mapping?.requirementIds) !==
          JSON.stringify(expectedRequirements) ||
        JSON.stringify(candidate.mapping?.parentImplementationSnapshot) !==
          JSON.stringify(expectedSnapshot) ||
        candidate.mapping?.clauseImplementationStatus !== 'implemented' ||
        candidate.fixturePlan?.status !== 'implemented' ||
        candidate.fixturePlan?.assertion !== candidate.obligationSynopsis ||
        candidate.fixturePlan?.evidence?.path !==
          'transport-rust/tests/fixtures/transport/wcmp_core_mapped/wcmp_fixture.json' ||
        !testName ||
        !tests.includes(`fn ${testName}`)
      )
        failures.push(`${candidate.id}: general-WCMP capability mapping drift`);
      globalClauseIds.add(candidate.id);
      if (capabilityClauseById.has(candidate.id))
        failures.push(`${candidate.id}: duplicate capability clause ID`);
      capabilityClauseById.set(candidate.id, candidate);
      if (globalFixtureIds.has(candidate.fixturePlan?.id))
        failures.push(`${candidate.id}: duplicate capability fixture ID`);
      globalFixtureIds.add(candidate.fixturePlan?.id);
    }
  }

  selectedParentCount += family.parents?.length ?? 0;
}

if (multiParentClauseCount === 0) {
  failures.push('clause deduplication is not demonstrated across SCR parents');
}
const expectedSummary = {
  selectedParentCount,
  clauseCount,
  requiredClauseCount,
  recommendedClauseCount,
  permittedClauseCount,
  plannedFixtureCount: clauseCount,
  assessedClauseCount: (ledger.families ?? [])
    .flatMap((family) => family.clauses ?? [])
    .filter((candidate) => candidate.mapping?.clauseImplementationStatus === 'implemented').length
};
if (
  selectedParentCount !== 198 ||
  clauseCount !== 764 ||
  JSON.stringify(ledger.summary) !== JSON.stringify(expectedSummary)
) {
  failures.push(`summary drift: ${selectedParentCount} parents / ${clauseCount} clauses`);
}

const forbiddenKeys = new Set(['sourceText', 'sourceExcerpt', 'normativeText', 'verbatimQuote']);
function rejectProtectedPayload(value, location = 'ledger') {
  if (Array.isArray(value)) {
    value.forEach((item, index) => rejectProtectedPayload(item, `${location}[${index}]`));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (forbiddenKeys.has(key)) {
      failures.push(`${location}.${key}: protected source payload is forbidden`);
    }
    rejectProtectedPayload(child, `${location}.${key}`);
  }
}
rejectProtectedPayload(ledger);

if (failures.length > 0) {
  console.error('WAP selected normative-clause ledger check failed.');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('==> WAP 1.2.1 selected normative clauses');
console.log(
  `PASS CONF-003 complete: ${selectedParentCount}/198 selected parents across all nine mandatory Class C families`
);
console.log(
  `PASS ${clauseCount} deduplicated clauses (${requiredClauseCount} required / ${recommendedClauseCount} recommended / ${permittedClauseCount} permitted)`
);
console.log(
  `PASS ${clauseCount} source-anchored fixture plans; protected source text remains outside Git`
);
