#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { walkMarkdownFiles } from './check-active-doc-links.mjs';

// Completed Files lists are immutable (Backlog Lifecycle Policy). Each exception
// identifies one historical citation and the repository path that now provides it.
const integration = 'docs/waves/WORK_ITEMS.md';
const maintenance = 'docs/waves/MAINTENANCE_WORK_ITEMS.md';
const app = 'browser/frontend/src/app/navigation-state';
const successors = [
  ['docs/waves/ENGINE_HOST_FRAME_WORK_ITEMS.md', 'F1-03', `${app}.test.ts`, `${app}.frame.test.ts`],
  [integration, 'R0-02', `${app}.test.ts`, `${app}.history.test.ts`],
  [
    integration,
    'T0-18',
    'transport-rust/src/network/wtp/state_machine.rs',
    'transport-rust/src/network/wtp/retransmission.rs'
  ],
  [
    integration,
    'T0-27',
    'transport-rust/src/network/native_fetch.rs',
    'transport-rust/src/native_fetch.rs'
  ],
  // M1-24 records the M1-15 test module split.
  [
    maintenance,
    'M1-15',
    'engine-wasm/engine/src/engine_tests.rs',
    'engine-wasm/engine/src/engine_tests/navigation_metadata.rs'
  ],
  // M1-08 uses sibling-relative shorthand on a multi-path bullet.
  [
    maintenance,
    'M1-08',
    'engine_runtime_internal/*',
    'engine-wasm/engine/src/engine_runtime_internal/*'
  ],
  // Not literal successors. Bench slice 1 Task 13 deleted both web components. The status strip took over
  // what the status panel showed, and nothing used the surface panel.
  ...['U1', 'U4'].map((ticket) => [
    'docs/waves/USABILITY_RESILIENCE_BACKLOG.md',
    ticket,
    'browser/frontend/src/components/status-panel.ts',
    'browser/frontend/src/app/strip/status-strip-view.ts'
  ]),
  [
    'docs/waves/USABILITY_RESILIENCE_BACKLOG.md',
    'U4',
    'browser/frontend/src/components/surface-panel.ts',
    'browser/frontend/src/app/strip/status-strip-view.ts'
  ],
  // Not a literal successor. Bench slice 1 Task 8 deleted vendor/win95/ because nothing imported it.
  // The palette file is where host colours now live.
  [
    'docs/waves/USABILITY_RESILIENCE_BACKLOG.md',
    'U4',
    'browser/frontend/src/vendor/win95/win95.css',
    'browser/frontend/src/styles/waves-palette.css'
  ]
];

function resolves(root, reference) {
  if (path.isAbsolute(reference) || reference.split('/').includes('..')) return false;
  if (reference.includes('*')) return fs.globSync(reference, { cwd: root }).length > 0;
  return fs.existsSync(path.join(root, reference));
}

export function checkTicketFileReferences(root) {
  const failures = [];
  let checked = 0;
  for (const board of walkMarkdownFiles(root, 'docs')) {
    let ticket;
    let inFiles = false;
    let done = false;
    const lines = fs.readFileSync(path.join(root, board), 'utf8').split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      if (/^#{1,6}\s/.test(line)) {
        ticket = line.match(/^#{1,6}\s+([A-Z][A-Z\d-]*\d[A-Z]?)\b/)?.[1];
        done = false;
      }
      if (!ticket || !line.trim()) continue;
      if (/^\s*\d+\.\s+`Status`:\s*`done`\s*$/.test(line)) done = true;
      if (/^\s*\d+\.\s+`Files`:\s*$/.test(line)) {
        inFiles = true;
        continue;
      }
      if (!/^\s*-\s/.test(line)) inFiles = false;
      if (!inFiles) continue;
      // Parenthesized annotations name symbols or ticket IDs, not file entries.
      const entries = line.split(/\s+\(/, 1)[0];
      for (const [, reference] of entries.matchAll(/`([^`]+)`/g)) {
        checked++;
        if (resolves(root, reference)) continue;
        const successor =
          done &&
          successors.find(
            ([file, id, old]) => file === board && id === ticket && old === reference
          )?.[3];
        if (successor && resolves(root, successor)) continue;
        const detail = successor ? ` (missing successor: ${successor})` : '';
        failures.push(`${board}:${index + 1}: ${ticket}: missing ${reference}${detail}`);
      }
    }
  }
  if (!checked) failures.push('No ticket Files references found under docs/');
  return { checked, failures };
}

if (import.meta.main) {
  const { checked, failures } = checkTicketFileReferences(process.cwd());
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`Ticket file references OK (${checked} paths checked)`);
  }
}
