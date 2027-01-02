import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

function runGate(t, target, { cargo, ci = '' } = {}) {
  const bin = mkdtempSync(join(tmpdir(), 'rust-gate-'));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  if (cargo) writeFileSync(join(bin, 'cargo'), '#!/bin/sh\n' + cargo, { mode: 0o755 });
  const result = spawnSync('make', [target, 'SHELL=/bin/sh', 'PATH=' + bin, 'CI=' + ci], {
    cwd: new URL('../../', import.meta.url),
    encoding: 'utf8'
  });
  if (result.error) throw result.error;
  return result;
}

for (const [target, first, second] of [
  ['lint-rust-transport', 'fmt', 'clippy'],
  ['test-transport-fixtures', 'test --test fixture_harness', 'test transport_fixture_mapped_']
]) {
  test(target + ' stops on the first failed check', (t) => {
    const result = runGate(t, target, {
      cargo: `echo "called $*"\ncase "$*" in "${first}"*) exit 1;; esac\n`
    });
    assert.match(result.stdout, new RegExp('called ' + first));
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout, new RegExp('called ' + second));
  });
}

for (const target of [
  'lint-rust-engine',
  'lint-rust-transport',
  'test-rust-engine',
  'test-rust-engine-deep',
  'test-rust-transport',
  'test-transport-fixtures'
]) {
  test(target + ' allows missing cargo only locally', (t) => {
    const local = runGate(t, target);
    assert.equal(local.status, 0);
    assert.match(local.stdout, /skip: cargo/);
    const ci = runGate(t, target, { ci: 'true' });
    assert.notEqual(ci.status, 0);
    assert.match(ci.stderr, /cargo required/);
  });
}

for (const target of ['coverage-rust-engine', 'coverage-rust-transport']) {
  test(target + ' requires the coverage tool locally and in CI', (t) => {
    for (const ci of ['', 'true']) {
      const result = runGate(t, target, { ci, cargo: 'echo "called $*"\nexit 1\n' });
      assert.notEqual(result.status, 0);
      assert.match(result.stdout, /called llvm-cov --all-features/);
      assert.doesNotMatch(result.stdout + result.stderr, /skip:/);
    }
  });
}
