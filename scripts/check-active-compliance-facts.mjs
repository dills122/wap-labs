#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = process.cwd();
const manifestDirectory = 'spec-processing/source-manifests';

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function readJson(relativePath) {
  return JSON.parse(read(relativePath));
}

function sorted(values) {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function sameValues(left, right) {
  return JSON.stringify(sorted(left)) === JSON.stringify(sorted(right));
}

function normalizedDocument(relativePath) {
  return read(relativePath).replace(/\s+/g, ' ').trim();
}

const failures = [];
const clauses = readJson(`${manifestDirectory}/wap-1.2.1-selected-normative-clauses.json`);
const effectiveSpec = readJson(`${manifestDirectory}/wap-1.2.1-effective-spec.json`);
const releaseManifest = readJson(`${manifestDirectory}/wap-1.2.1-release.json`);
const wmlGraph = readJson(`${manifestDirectory}/wap-1.2.1-wml-2-knowledge-graph.json`);
const complianceProgram = readJson('docs/waves/wap-1.2.1-compliance-program.json');

let sourceRowCount = 0;
let selectedParentCount = 0;
let selectedClauseCount = 0;
const clauseStatusCounts = { implemented: 0, 'not-assessed': 0 };
const parentStatusCounts = { implemented: 0, partial: 0, missing: 0 };
for (const family of clauses.families ?? []) {
  const ledger = readJson(family.parentLedger);
  const selectedObligations = (ledger.obligations ?? []).filter(
    (obligation) => obligation.disposition?.classCProfile === family.selectedDisposition
  );
  const parentIds = (family.parents ?? []).map((parent) => parent.id);
  const selectedIds = selectedObligations.map((obligation) => obligation.id);

  sourceRowCount += ledger.obligations?.length ?? 0;
  selectedParentCount += parentIds.length;
  selectedClauseCount += family.clauses?.length ?? 0;
  for (const clause of family.clauses ?? []) {
    const status = clause.mapping?.clauseImplementationStatus;
    if (!(status in clauseStatusCounts)) {
      failures.push(`${clause.id}: unknown clause implementation status ${status}`);
    } else {
      clauseStatusCounts[status] += 1;
    }
  }
  for (const parent of family.parents ?? []) {
    const status = parent.implementationStatus;
    if (!(status in parentStatusCounts)) {
      failures.push(`${parent.id}: unknown parent implementation status ${status}`);
    } else {
      parentStatusCounts[status] += 1;
    }
  }

  if (!sameValues(parentIds, selectedIds)) {
    failures.push(`${family.family}: selected parent IDs drift from the canonical SCR disposition`);
  }
  if (family.selectedParentCount !== parentIds.length) {
    failures.push(`${family.family}: selectedParentCount summary drift`);
  }
  if (family.clauseCount !== family.clauses?.length) {
    failures.push(`${family.family}: clauseCount summary drift`);
  }
}

if (clauses.summary?.selectedParentCount !== selectedParentCount) {
  failures.push('selected-clause aggregate parent total drift');
}
if (clauses.summary?.clauseCount !== selectedClauseCount) {
  failures.push('selected-clause aggregate clause total drift');
}
if (clauses.summary?.assessedClauseCount !== clauseStatusCounts.implemented) {
  failures.push('selected-clause assessed total drift');
}

const wmlFamily = clauses.families?.find((family) => family.family === 'wml');
const wmlLedger = readJson(wmlFamily.parentLedger);
const wmlEvidenceStateCounts = Object.fromEntries(
  Object.entries(
    (wmlLedger.obligations ?? []).reduce((counts, obligation) => {
      const state = obligation.mapping?.evidenceState;
      counts[state] = (counts[state] ?? 0) + 1;
      return counts;
    }, {})
  ).sort(([left], [right]) => left.localeCompare(right))
);
const wmlImplementedClauseCount = (wmlFamily?.clauses ?? []).filter(
  (clause) => clause.mapping?.clauseImplementationStatus === 'implemented'
).length;
const wmlUnassessedClauseCount = (wmlFamily?.clauses ?? []).filter(
  (clause) => clause.mapping?.clauseImplementationStatus === 'not-assessed'
).length;
const wmlSelectedStatusCounts = (wmlFamily?.parents ?? []).reduce(
  (counts, parent) => {
    counts[parent.implementationStatus] = (counts[parent.implementationStatus] ?? 0) + 1;
    return counts;
  },
  { implemented: 0, partial: 0, missing: 0 }
);
const librariesFamily = clauses.families.find((family) => family.family === 'wmlscript-libraries');
const scriptFamily = clauses.families.find((family) => family.family === 'wmlscript');
function selectedLedgerRows(family) {
  return readJson(family.parentLedger).obligations.filter(
    (row) => row.disposition?.classCProfile === family.selectedDisposition
  );
}
const libraryRows = selectedLedgerRows(librariesFamily);
const libraryStatuses = libraryRows.reduce(
  (counts, row) => {
    counts[row.mapping.implementationStatus] += 1;
    return counts;
  },
  { implemented: 0, partial: 0, missing: 0 }
);
const libraryDirectTests = libraryRows.filter(
  (row) => row.mapping.evidenceState === 'direct-test-linked'
).length;
const scriptDirectTests = selectedLedgerRows(scriptFamily).filter(
  (row) => row.mapping.evidenceState === 'direct-test-linked'
).length;
const graphMappedClauseCount = wmlGraph.nodes.filter((node) => node.type === 'clause').length;
const wml201Clauses = wmlGraph.nodes.filter(
  (node) => node.type === 'clause' && node.properties.workItems?.includes('WML-201')
);
const wml201FamilyCounts = Object.fromEntries(
  [...new Set(wml201Clauses.map((node) => node.properties.family))]
    .sort((left, right) => left.localeCompare(right))
    .map((family) => [
      family,
      wml201Clauses.filter((node) => node.properties.family === family).length
    ])
);
const wml201DirectCount = wml201Clauses.length;
const wml201WmlCount = wml201FamilyCounts.wml ?? 0;
const wml201WaeCount = wml201FamilyCounts.wae ?? 0;

if (wmlGraph.summary?.directClauseCountsByWorkItem?.['WML-201'] !== wml201DirectCount) {
  failures.push('WML-201 graph summary direct-clause total drift');
}
if (
  JSON.stringify(wmlGraph.summary?.directClauseFamiliesByWorkItem?.['WML-201']) !==
  JSON.stringify(Object.keys(wml201FamilyCounts))
) {
  failures.push('WML-201 graph summary direct-clause family drift');
}
if (wml201WmlCount !== wmlFamily?.clauseCount) {
  failures.push('WML-201 direct WML clauses must match the selected WML family clause total');
}
if (wml201DirectCount !== wml201WmlCount + wml201WaeCount) {
  failures.push('WML-201 direct total must be the WML plus WAE clause totals');
}
if (wmlGraph.summary?.nodesByType?.clause !== graphMappedClauseCount) {
  failures.push('WML graph mapped-clause node summary drift');
}

const atlasSprintCount = complianceProgram.sprints?.length ?? 0;
const atlasWorkItems = (complianceProgram.sprints ?? []).flatMap(
  (sprint) => sprint.workItems ?? []
);
const atlasWorkItemCount = new Set(atlasWorkItems.map((workItem) => workItem.id)).size;
const atlasWorkItemStatusCounts = atlasWorkItems.reduce((counts, workItem) => {
  counts[workItem.status] = (counts[workItem.status] ?? 0) + 1;
  return counts;
}, {});
const atlasSourceCount = releaseManifest.members?.length ?? 0;
const atlasFamilyCount = effectiveSpec.families?.length ?? 0;
if (atlasWorkItemCount !== atlasWorkItems.length) {
  failures.push('Atlas compliance program contains duplicate work-item IDs');
}
if (releaseManifest.summary?.memberCount !== atlasSourceCount) {
  failures.push('Atlas release source summary drift');
}
if (effectiveSpec.summary?.familyCount !== atlasFamilyCount) {
  failures.push('Atlas effective-family summary drift');
}

const assessedClauseCount = clauseStatusCounts.implemented;
const unassessedClauseCount = clauseStatusCounts['not-assessed'];
const activeRollupFragments = new Map([
  [
    'docs/waves/WAP_1_2_1_PLANNING_BASELINE.md',
    [
      `${assessedClauseCount} clauses now have direct conformance assessment and ${unassessedClauseCount} remain unassessed`,
      `With ${assessedClauseCount} of ${selectedClauseCount} clauses assessed`,
      `| **Total** | **${selectedParentCount}** | **${selectedClauseCount}** | **${parentStatusCounts.implemented}** | **${parentStatusCounts.partial}** | **${parentStatusCounts.missing}** |`,
      `${parentStatusCounts.partial} partial and ${parentStatusCounts.missing} missing parent rows`,
      `remaining ${unassessedClauseCount} direct clause fixtures`,
      `${atlasWorkItemStatusCounts.done} done`,
      `${atlasWorkItemStatusCounts['in-progress']} in progress`,
      `${atlasWorkItemStatusCounts.todo} todo`
    ]
  ],
  [
    'docs/waves/SOURCE_MATERIAL_MASTER_AUDIT.md',
    [
      `${assessedClauseCount} WML, WAE, WBXML, WDP, WCMP, WSP, and WMLScript clauses are directly fixture-backed`,
      `the other ${unassessedClauseCount}`
    ]
  ],
  [
    'docs/waves/SPEC_COVERAGE_DASHBOARD.md',
    [
      `implementation audit: ${parentStatusCounts.implemented} implemented, ${parentStatusCounts.partial} partial, ${parentStatusCounts.missing} missing`,
      `selected audit: ${libraryStatuses.implemented} implemented, ${libraryStatuses.partial} partial, ${libraryStatuses.missing} missing`,
      `direct structural test evidence: ${scriptDirectTests + libraryDirectTests}/${scriptFamily.selectedParentCount + librariesFamily.selectedParentCount} selected rows, including ${libraryDirectTests} library`,
      'identifier/verifier rows; this does not establish standard-library execution',
      `${wmlEvidenceStateCounts['direct-test-linked']} code/test-linked, ${wmlEvidenceStateCounts['gap-work-item-mapped']} mapped gaps, and ${wmlEvidenceStateCounts['optional-not-assessed']} optional rows not assessed`
    ]
  ],
  [
    'docs/waves/WAP_1_2_1_NORMATIVE_CLAUSE_LEDGER.md',
    [
      `current ledger records ${assessedClauseCount} implemented clauses`,
      `keeps ${unassessedClauseCount} clauses \`not-assessed\``,
      `generated WML graph has ${graphMappedClauseCount} directly mapped clause nodes`,
      `not the ${assessedClauseCount}-clause assessed evidence count`
    ]
  ],
  [
    'docs/waves/WAP_1_2_1_WML_SCR_LEDGER.md',
    [
      `WML family now has ${wmlImplementedClauseCount} implemented clause fixtures`,
      `other ${wmlUnassessedClauseCount} clauses stay \`not-assessed\``,
      `${wmlEvidenceStateCounts['direct-test-linked']} \`direct-test-linked\``,
      `${wmlEvidenceStateCounts['gap-work-item-mapped']} \`gap-work-item-mapped\``,
      `Direct executable evidence is linked for \`${wmlEvidenceStateCounts['direct-test-linked']}/${wmlLedger.obligations.length}\` rows`
    ]
  ],
  [
    'docs/waves/WAP_1_2_1_COMPLIANCE_PROGRAM.md',
    [
      `selected implementation audit is ${parentStatusCounts.implemented} implemented, ${parentStatusCounts.partial} partial, and ${parentStatusCounts.missing} missing`,
      `selected 39-row client subset is ${wmlSelectedStatusCounts.implemented} implemented, ${wmlSelectedStatusCounts.partial} partial, and ${wmlSelectedStatusCounts.missing} missing`,
      `selected libraries audit is ${libraryStatuses.implemented} implemented, ${libraryStatuses.partial} partial, and ${libraryStatuses.missing} missing, with direct normative identifier/verifier tests linked to ${libraryDirectTests} rows`,
      'Those tests do not establish standard-library execution behavior',
      `selected connectionless transport path resolves to 19 rows`,
      `selected transport audit is 19 implemented, 0 partial, and 0 missing`
    ]
  ],
  [
    'docs/waves/WML_191_FULL_STACK_COMPLIANCE_AUDIT.md',
    [
      `assessed as ${wmlSelectedStatusCounts.implemented} implemented / ${wmlSelectedStatusCounts.partial} partial / ${wmlSelectedStatusCounts.missing} missing`,
      `${wmlEvidenceStateCounts['direct-test-linked']} direct-test-linked rows, ${wmlEvidenceStateCounts['gap-work-item-mapped']} mapped gaps, and ${wmlEvidenceStateCounts['optional-not-assessed']} optional unassessed rows`,
      `Exact direct tests are linked for ${wmlEvidenceStateCounts['direct-test-linked']} rows; ${wmlEvidenceStateCounts['gap-work-item-mapped']} rows are explicitly missing`
    ]
  ]
]);
for (const [relativePath, fragments] of activeRollupFragments) {
  const document = normalizedDocument(relativePath);
  for (const fragment of fragments) {
    if (!document.includes(fragment)) {
      failures.push(`${relativePath}: missing or stale derived rollup "${fragment}"`);
    }
  }
}

const derivedFact =
  `Machine-derived fact: WML-201 has ${wml201DirectCount} direct clauses: ` +
  `${wml201WmlCount} selected WML clauses plus ${wml201WaeCount} WAE composition clauses.`;
const derivedFactDocuments = [
  'docs/knowledge-graph/README.md',
  'docs/wml-engine/work-items.md',
  'spec-processing/source-manifests/README.md'
];
for (const relativePath of derivedFactDocuments) {
  if (!normalizedDocument(relativePath).includes(derivedFact)) {
    failures.push(`${relativePath}: missing or stale WML-201 derived fact`);
  }
}

// Check each occurrence so a correct rollup cannot mask a stale copy elsewhere.
const clauseClaims = [
  [/\b(\d+) planned clauses\b/gi, [selectedClauseCount]],
  [/\b(\d+) selected WML clauses\b/gi, [wml201WmlCount]],
  [/\b(\d+)\/(\d+) direct WML-clause mapping\b/gi, [wml201WmlCount, wml201WmlCount]],
  [
    /\bWML-201 has (\d+) direct clauses: (\d+) selected WML clauses plus (\d+) WAE composition clauses\b/gi,
    [wml201DirectCount, wml201WmlCount, wml201WaeCount]
  ]
];
for (const relativePath of [
  ...activeRollupFragments.keys(),
  ...derivedFactDocuments,
  'docs/waves/WORK_ITEMS.md'
]) {
  const document = normalizedDocument(relativePath);
  for (const [pattern, counts] of clauseClaims) {
    for (const match of document.matchAll(pattern)) {
      if (counts.some((count, index) => Number(match[index + 1]) !== count)) {
        failures.push(`${relativePath}: stale clause count in "${match[0]}"`);
      }
    }
  }
}

const sourceManifestReadme = normalizedDocument('spec-processing/source-manifests/README.md');
for (const obsoleteClaim of ['general WCMP rather than host ICMP', '9 WDP, 5 WCMP, and 8 WSP']) {
  if (sourceManifestReadme.includes(obsoleteClaim)) {
    failures.push(`spec-processing/source-manifests/README.md: obsolete claim: ${obsoleteClaim}`);
  }
}
if (
  !sourceManifestReadme.includes('RFC 792 ICMP as required by WAP-202 section 5.3') ||
  !sourceManifestReadme.includes('General WCMP is capability-gated for non-IP bearers')
) {
  failures.push(
    'spec-processing/source-manifests/README.md: strict WCMP applicability is missing or stale'
  );
}

const testCoverage = normalizedDocument('docs/waves/SPEC_TEST_COVERAGE.md');
if (
  !testCoverage.includes('node scripts/check-active-compliance-facts.mjs') ||
  testCoverage.includes('all 39 selected rows expand into 174 anchored clauses')
) {
  failures.push(
    'docs/waves/SPEC_TEST_COVERAGE.md must defer volatile WML totals to machine checks'
  );
}

const strictWcmp = effectiveSpec.strictTransportProfile?.families?.wcmp;
const wcmpFamily = clauses.families?.find((family) => family.family === 'wcmp');
if (
  strictWcmp?.selectedPath !== 'rfc-792-icmpv4' ||
  strictWcmp?.generalWcmpDisposition !== 'capability-gated-non-ip-bearer' ||
  !wcmpFamily ||
  wcmpFamily.selectedParentCount !== wcmpFamily.parents?.length
) {
  failures.push('strict WCMP applicability and selected-clause facts are inconsistent');
}

if (failures.length > 0) {
  console.error('Active compliance fact check failed.');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('==> Active WAP compliance facts');
console.log(
  `PASS ${sourceRowCount} SCR rows / ${selectedParentCount} selected parents / ${selectedClauseCount} clauses are derived and synchronized`
);
console.log(
  `PASS WML-201 direct clauses = ${wml201DirectCount} (${wml201WmlCount} WML + ${wml201WaeCount} WAE)`
);
console.log(
  `PASS evidence = ${assessedClauseCount}/${selectedClauseCount} assessed, ${unassessedClauseCount} unassessed; WML = ${wmlImplementedClauseCount}/${wmlFamily.clauseCount} implemented`
);
console.log(
  `PASS parent snapshot = ${parentStatusCounts.implemented} implemented / ${parentStatusCounts.partial} partial / ${parentStatusCounts.missing} missing; graph mappings = ${graphMappedClauseCount}`
);
console.log(
  `PASS Atlas = ${atlasSprintCount} sprints / ${atlasWorkItemCount} work items / ${atlasSourceCount} sources / ${atlasFamilyCount} families / ${selectedClauseCount} clauses`
);
console.log('PASS active docs preserve RFC 792 ICMP applicability without copied volatile totals');
