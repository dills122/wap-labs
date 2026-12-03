import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkTicketFileReferences } from '../check-ticket-file-references.mjs';

function fixture(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-files-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  return root;
}

const m0 = '### M0-01 Check references\n1. `Status`: `done`\n2. `Files`:\n\n';
const missing = m0 + '- `missing.ts`';

test('discovers structured lists across boards and skips archives, snapshots and annotations', (t) => {
  const root = fixture(t, {
    'docs/new/queue.md': m0 + '- `src/*.ts` + `LICENSE` (`SomeSymbol`)\n3. `Build`:\n- `absent.ts`',
    'docs/other/plan.md': '### U4 Another ticket\n2. `Files`:\n- `src/app.ts`',
    'docs/archive/board.md': missing,
    'docs/queue-2026-03-09.md': missing,
    'src/app.ts': '',
    LICENSE: ''
  });
  assert.deepEqual(checkTicketFileReferences(root), { checked: 3, failures: [] });
});

test('reports missing paths even on M0 tickets named by unrelated dependents', (t) => {
  const root = fixture(t, {
    'docs/board.md': missing + '\n### M1-02 Other\n1. `Depends On`: `M0-01`',
    'docs/other/backlog.md': m0 + '- `present.ts` + `src/*.rs`',
    'present.ts': ''
  });
  assert.deepEqual(checkTicketFileReferences(root).failures, [
    'docs/board.md:5: M0-01: missing missing.ts',
    'docs/other/backlog.md:5: M0-01: missing src/*.rs'
  ]);
});

test('a historical citation requires the matching board, ticket, path and live successor', (t) => {
  const board = 'docs/waves/WORK_ITEMS.md';
  const old = 'transport-rust/src/network/native_fetch.rs';
  const current = 'transport-rust/src/native_fetch.rs';
  const body = m0.replace('M0-01', 'T0-27') + `- \`${old}\``;
  const root = fixture(t, { [board]: body, [current]: '' });
  assert.deepEqual(checkTicketFileReferences(root).failures, []);
  fs.unlinkSync(path.join(root, current));
  assert.deepEqual(checkTicketFileReferences(root).failures, [
    `${board}:5: T0-27: missing ${old} (missing successor: ${current})`
  ]);
  fs.writeFileSync(path.join(root, current), '');
  fs.writeFileSync(path.join(root, 'docs/another.md'), body);
  fs.appendFileSync(path.join(root, board), '\n- `other.rs`\n' + body.replace('T0-27', 'T0-28'));
  assert.equal(checkTicketFileReferences(root).failures.length, 3);
});
