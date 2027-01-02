import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { WAVES_BASELINE_MIN_RUNS } from '../../engine-wasm/host-sample/scripts/waves-baseline-run-policy.mjs';
import { hasDeclaredJavaScriptTest } from '../lib/test-evidence.mjs';
import { buildPlan, executePlan, OUTCOMES } from '../verify-lib.mjs';

function byId(plan, id) {
  return plan.find((lane) => lane.id === id);
}

test('marketing lockfile failure stops verification before cached dependencies can build', () => {
  const lane = byId(buildPlan('change', ['marketing-site/package.json']), 'marketing-site');
  const attempted = [];
  const execution = executePlan([lane], {
    checkPrerequisite: () => true,
    runCommand: (step) => {
      attempted.push(step);
      return { status: 1 };
    },
    write: () => {}
  });
  assert.equal(execution.exitCode, 1);
  assert.equal(attempted.length, 1);
  assert.ok(attempted[0].args.includes('--frozen-lockfile'));
  assert.deepEqual(attempted[0].args.slice(0, 2), ['--dir', 'marketing-site']);
  assert.equal(execution.results[0].outcome, OUTCOMES.failure);
});

test('JavaScript evidence requires the exact declared test name', () => {
  const source = `
    describe('EngineTimerRuntime', () => {
      it('schedules only the exact native timer wakeup and stops it cleanly', () => {});
    });
  `;

  assert.equal(
    hasDeclaredJavaScriptTest(
      source,
      'schedules only the exact native timer wakeup and stops it cleanly'
    ),
    true
  );
  assert.equal(
    hasDeclaredJavaScriptTest(source, 'EngineTimerRuntime exact wakeup scheduling'),
    false
  );
});

test('fast selects only strict portable smoke lanes', () => {
  const plan = buildPlan('fast', []);
  assert.equal(byId(plan, 'orchestration').selected, true);
  assert.equal(byId(plan, 'repo-hygiene').selected, true);
  assert.equal(byId(plan, 'compliance').selected, false);
  assert.equal(byId(plan, 'live-kannel').selected, false);
});

test('change selects compliance and Atlas for canonical compliance inputs', () => {
  const plan = buildPlan('change', ['spec-processing/source-manifests/wap-1.2.1-wml-scr.json']);
  assert.equal(byId(plan, 'compliance').selected, true);
  assert.equal(byId(plan, 'atlas').selected, true);
  assert.equal(byId(plan, 'transport').selected, false);
});

test('change selects browser, engine stories, and transport for contract changes', () => {
  const plan = buildPlan('change', ['browser/contracts/transport.ts']);
  assert.equal(byId(plan, 'browser').selected, true);
  assert.equal(byId(plan, 'engine-wasm-stories').selected, true);
  assert.equal(byId(plan, 'transport').selected, true);
});

test('browser frontend changes always select the real Chromium Waves story gate', () => {
  const plan = buildPlan('change', ['browser/frontend/src/app/browser-controller.ts']);
  const stories = byId(plan, 'engine-wasm-stories');

  assert.equal(stories.selected, true);
  assert.deepEqual(
    stories.commands.find((command) => command.label === 'all executable stories')?.args,
    ['run', 'test:story', 'all']
  );
});

// A unit test of the frontend holds the message catalog to this table.
test('a change to the status copy table selects the browser lane, and other documents do not', () => {
  const selects = (path) => byId(buildPlan('change', [path]), 'browser').selected;
  assert.equal(selects('docs/waves/BENCH_STATUS_COPY.md'), true);
  assert.equal(selects('docs/waves/BENCH_DELIVERY_PLAN.md'), false);
});

test('browser changes run every Waves web test', () => {
  const plan = buildPlan('change', ['browser/frontend/src/app/browser-controller.ts']);
  const web = byId(plan, 'browser').commands.find((command) => command.label === 'web tests');
  assert.deepEqual(web?.args, ['--dir', 'browser/frontend', 'run', 'test:web']);
});

test('browser changes run the Waves Bombadil suites', () => {
  const plan = buildPlan('change', ['browser/frontend/src/app/browser-controller.ts']);
  const bombadil = byId(plan, 'browser').commands.find((command) => command.label === 'bombadil');
  assert.deepEqual(bombadil?.args, [
    '--dir',
    'browser/frontend',
    'run',
    'test:bombadil',
    '--suite',
    'all'
  ]);
});

test('change selects Go origin checks for WML server changes', () => {
  const lane = byId(buildPlan('change', ['wml-server/internal/origin/app.go']), 'wml-server');
  assert.equal(lane.selected, true);
  assert.deepEqual(
    lane.commands.map((command) => command.label),
    ['Go format check', 'Go vet', 'Go tests']
  );
});

test('Kannel supervisor and fixture changes exercise both lifecycle suites without Docker', () => {
  for (const path of [
    'docker/kannel/start.sh',
    'docker/kannel/production/entrypoint.sh',
    'docker/kannel/production/healthcheck.sh',
    'docker/kannel/tests/fake-curl.sh',
    'docker/kannel/tests/production.test.mjs'
  ]) {
    const plan = buildPlan('change', [path]);
    const lane = byId(plan, 'kannel-supervisor');
    assert.equal(lane.selected, true);
    assert.deepEqual(
      lane.commands.map(({ executable, args }) => [executable, ...args]),
      [
        ['sh', 'docker/kannel/tests/start.test.sh'],
        ['node', '--test', 'docker/kannel/tests/production.test.mjs']
      ]
    );
    assert.equal(byId(plan, 'live-kannel').selected, false);
  }
});

test('change selects the local Compose security contract for local gateway configuration', () => {
  for (const path of ['docker-compose.yml', 'docker/kannel/kannel.conf']) {
    const lane = byId(buildPlan('change', [path]), 'local-compose-security');
    assert.equal(lane.selected, true);
    assert.deepEqual(
      lane.commands.map((command) => command.label),
      ['Kannel loopback publication check']
    );
  }
});

test('change selects backend-disabled OpenTofu checks for network preview infrastructure', () => {
  const lane = byId(
    buildPlan('change', ['infra/network-preview/environments/preview/backend.tf']),
    'opentofu-static'
  );
  assert.equal(lane.selected, true);
  assert.deepEqual(
    lane.commands.map((command) => command.label),
    [
      'OpenTofu formatting',
      'GitHub Actions semantic validation',
      'backend-disabled initialization',
      'OpenTofu validation',
      'network-preview script POSIX syntax',
      'network-preview local plan helper syntax',
      'encrypted offline plan check',
      'protected workflow contract tests',
      'production deployment contracts'
    ]
  );
  assert.equal(
    lane.commands.find((command) => command.label === 'backend-disabled initialization').env
      .TF_VAR_state_encryption_passphrase,
    'offline-validation-only-not-for-state'
  );
});

test('change selects production deployment checks for network preview service files', () => {
  const lane = byId(
    buildPlan('change', ['deploy/network-preview/compose.yaml']),
    'opentofu-static'
  );
  assert.equal(lane.selected, true);
  assert.equal(
    lane.commands.some((command) => command.label === 'production deployment contracts'),
    true
  );
});

test('change selects production deployment checks for production image definitions', () => {
  for (const path of ['docker/kannel/Dockerfile', 'wml-server/Dockerfile']) {
    assert.equal(byId(buildPlan('change', [path]), 'opentofu-static').selected, true);
  }
});

test('root verification surfaces select every ordinary change lane', () => {
  const plan = buildPlan('change', ['package.json']);
  for (const lane of plan.filter((item) => !item.extendedOnly)) {
    assert.equal(lane.selected, true, lane.id);
  }
  assert.equal(byId(plan, 'live-kannel').selected, false);
});

test('full intentionally excludes live external gates', () => {
  const plan = buildPlan('full', []);
  assert.equal(byId(plan, 'compliance').selected, true);
  assert.equal(byId(plan, 'browser').selected, true);
  assert.equal(byId(plan, 'live-kannel').selected, false);
  assert.match(byId(plan, 'live-kannel').selectionReason, /explicit extended profile/);
});

test('full builds the WASM package before workspace typecheck', () => {
  const workspace = byId(buildPlan('full', []), 'workspace-quality');
  const labels = workspace.commands.map((command) => command.label);
  assert.ok(
    labels.indexOf('WaveNav WASM package prerequisite') < labels.indexOf('workspace typecheck')
  );
});

test('full keeps the platform-sensitive frontend coverage threshold in GitHub CI', () => {
  const browser = byId(buildPlan('full', []), 'browser');
  const frontend = browser.commands.find((command) => command.label.startsWith('browser frontend'));
  assert.equal(frontend.label, 'browser frontend unit tests');
  assert.deepEqual(frontend.args, ['--dir', 'browser/frontend', 'test']);
});

test('extended selects live smoke and keeps baseline advisory', () => {
  const plan = buildPlan('extended', []);
  const liveKannel = byId(plan, 'live-kannel');
  const browserBaseline = byId(plan, 'browser-baseline');
  const baselineCommand = browserBaseline.commands[0];

  assert.equal(liveKannel.selected, true);
  assert.notEqual(liveKannel.advisory, true);
  assert.equal(browserBaseline.selected, true);
  assert.equal(browserBaseline.advisory, true);
  assert.equal(baselineCommand.label, 'minimum supported browser baseline (5 runs)');
  assert.equal(baselineCommand.executable, 'pnpm');
  assert.deepEqual(baselineCommand.args, ['run', 'test:baseline:waves']);
  assert.equal(baselineCommand.env.WAVES_BASELINE_RUNS, String(WAVES_BASELINE_MIN_RUNS));
});

test('missing required prerequisite is unavailable and fails the run', () => {
  const plan = [
    {
      id: 'required',
      label: 'required lane',
      selected: true,
      prerequisites: [{ kind: 'command', value: 'missing', remediation: 'install it' }],
      commands: []
    }
  ];
  const lines = [];
  const execution = executePlan(plan, {
    checkPrerequisite: () => false,
    write: (line) => lines.push(line)
  });
  assert.equal(execution.exitCode, 1);
  assert.equal(execution.results[0].outcome, OUTCOMES.unavailable);
  assert.match(lines[0], /UNAVAILABLE PREREQUISITE/);
});

test('required command failure propagates while advisory failure does not', () => {
  const required = {
    id: 'required',
    label: 'required lane',
    selected: true,
    commands: [{ label: 'required command' }]
  };
  const advisory = {
    id: 'advisory',
    label: 'advisory lane',
    selected: true,
    advisory: true,
    commands: [{ label: 'advisory command' }]
  };
  const failed = executePlan([required, advisory], {
    runCommand: () => ({ status: 9 }),
    write: () => {}
  });
  assert.equal(failed.exitCode, 1);
  assert.deepEqual(
    failed.results.map((result) => result.outcome),
    [OUTCOMES.failure, OUTCOMES.advisory]
  );

  const advisoryOnly = executePlan([advisory], {
    runCommand: () => ({ status: 7 }),
    write: () => {}
  });
  assert.equal(advisoryOnly.exitCode, 0);
});

test('unselected lane is reported as an intentional exclusion', () => {
  const lines = [];
  const execution = executePlan(
    [
      {
        id: 'excluded',
        label: 'external lane',
        selected: false,
        selectionReason: 'manual only'
      }
    ],
    { write: (line) => lines.push(line) }
  );
  assert.equal(execution.exitCode, 0);
  assert.equal(execution.results[0].outcome, OUTCOMES.excluded);
  assert.match(lines[0], /INTENTIONAL EXCLUSION/);
});

test('root compliance wrapper and CI enforce program and requirement status drift', () => {
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  assert.match(packageJson.scripts['wap-compliance:check'], /check-wap-compliance-program\.mjs/);
  assert.match(packageJson.scripts['wap-compliance:check'], /check-wap-conformance-ledger\.mjs/);
  assert.match(packageJson.scripts['wap-compliance:check'], /check-wap-delta-register\.mjs/);
  assert.match(packageJson.scripts['wap-compliance:check'], /check-requirement-status-drift\.mjs/);

  const workflow = fs.readFileSync('.github/workflows/ci.yml', 'utf8');
  assert.match(workflow, /compliance: \$\{\{ steps\.filter\.outputs\.compliance \}\}/);
  assert.match(workflow, /name: WAP Compliance and Status Drift/);
  assert.match(workflow, /run: pnpm run wap-compliance:check/);
  assert.match(workflow, /COMPLIANCE_RESULT: \$\{\{ needs\.compliance\.result \}\}/);
});
