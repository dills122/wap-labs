import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const production = fileURLToPath(new URL('../production/', import.meta.url));
const processes = ['bearerbox', 'wapbox'];
const adminPassword = 'a'.repeat(64);
const statusPassword = 'b'.repeat(64);
const productionProbeLimit = 20;

async function waitFor(path) {
  for (let attempt = 0; attempt < 250; attempt++) {
    if (existsSync(path) && (!path.endsWith('.pid') || Number(readFileSync(path)) > 1)) return;
    await delay(20);
  }
  assert.fail(`timed out waiting for ${path}`);
}

async function startGateway(
  t,
  { status = 200, profile = 'production', failures = 0, bearerboxMode = 'run' } = {}
) {
  const supervisor = profile === 'production' ? 'entrypoint.sh' : '../start.sh';
  const password = profile === 'production' ? statusPassword : 'changeme';
  const dir = mkdtempSync(join(tmpdir(), 'kannel-production-'));
  const runtime = join(dir, 'run');
  const env = {
    ...process.env,
    PATH: `${dir}:${process.env.PATH}`,
    CURL_HOME: dir,
    FAKE_BEARERBOX_MODE: bearerboxMode,
    no_proxy: '127.0.0.1',
    KANNEL_ADMIN_PASSWORD_FILE: join(dir, 'admin'),
    KANNEL_STATUS_PASSWORD_FILE: join(dir, 'status'),
    KANNEL_TEST_STATE_DIR: dir,
    KANNEL_TEST_TEMPLATE: join(production, 'kannel.conf.tmpl')
  };
  writeFileSync(env.KANNEL_ADMIN_PASSWORD_FILE, adminPassword);
  writeFileSync(env.KANNEL_STATUS_PASSWORD_FILE, statusPassword);
  for (const name of processes) {
    copyFileSync(new URL('fake-kannel-child.sh', import.meta.url), join(dir, name));
  }
  // Only skip backoff for scripted failures. Keep real sleeps for the TERM
  // test and the process monitor after a successful probe.
  const skipBackoff = failures ? '[ -f "$KANNEL_TEST_STATE_DIR/ready" ] || exit 0\n' : '';
  writeFileSync(
    join(dir, 'sleep'),
    '#!/usr/bin/env sh\n' +
      skipBackoff +
      ': >"$KANNEL_TEST_STATE_DIR/sleeping"\nPATH=${PATH#*:}\nexec sleep "$@"\n',
    { mode: 0o755 }
  );

  const gateway = { dir, runtime, status, probes: 0 };
  const server = createServer((request, response) => {
    gateway.probes++;
    const valid = request.method === 'GET' && request.url === `/status?password=${password}`;
    const statusCode = gateway.probes <= failures ? 503 : gateway.status;
    const code = valid ? statusCode : 400;
    // Keep a valid connection open beyond both curl deadlines. Bound the
    // fixture too, so a missing deadline cannot leave a request hanging.
    if (code === 'stall') {
      response.setTimeout(5000, () => response.end());
      return;
    }
    if (code === 200) writeFileSync(join(dir, 'ready'), '');
    response.writeHead(code).end();
  });
  t.after(() => {
    server.close();
    // A failed assertion can leave a child alive even after its supervisor
    // exits. Only signal the detached process group created for this fixture.
    if (gateway.child?.pid > 1) {
      try {
        process.kill(-gateway.child.pid, 'SIGKILL');
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    }
    rmSync(dir, { force: true, recursive: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  // Keep the container's paths and port out of the host. Use the real curl
  // client, production config template and both scripts' supervisory logic.
  function run(script) {
    const source = readFileSync(join(production, script), 'utf8');
    if (profile === 'production') assert.match(source, /^runtime_dir=\/run\/kannel$/m);
    assert.ok(source.includes('127.0.0.1:13000/status'));
    const isolated = source
      .replace('runtime_dir=/run/kannel', 'runtime_dir="$KANNEL_TEST_STATE_DIR/run"')
      .replace(
        'template_file=/etc/kannel/kannel.conf.tmpl',
        'template_file="$KANNEL_TEST_TEMPLATE"'
      )
      .replace('127.0.0.1:13000/status', `127.0.0.1:${server.address().port}/status`);
    return spawn('sh', ['-c', isolated], {
      env,
      stdio: 'ignore',
      detached: script === supervisor,
      timeout: 15000,
      killSignal: 'SIGKILL'
    });
  }
  gateway.health = async () => {
    const [code, signal] = await once(run('healthcheck.sh'), 'exit');
    assert.equal(signal, null, 'healthcheck must finish on its own');
    return code;
  };
  gateway.child = run(supervisor);
  gateway.exit = once(gateway.child, 'exit');
  gateway.assertStopped = (name) => {
    const pid = Number(readFileSync(join(dir, `${name}.pid`)));
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' }, `${name} still running`);
  };
  // Do not read or signal either fake child until its PID has been published.
  await waitFor(join(dir, 'bearerbox.pid'));
  return gateway;
}

function assertProductionConfig(gateway) {
  const configPath = join(gateway.runtime, 'kannel.conf');
  const config = readFileSync(configPath, 'utf8').split('\n');
  assert.ok(
    config.includes(`admin-password = ${adminPassword}`),
    'missing rendered admin password'
  );
  assert.ok(
    config.includes(`status-password = ${statusPassword}`),
    'missing rendered status password'
  );
  for (const name of processes) {
    const args = readFileSync(join(gateway.dir, `${name}.args`), 'utf8')
      .trim()
      .split('\n');
    assert.equal(args.at(-1), configPath, `${name} must receive the rendered config`);
  }
}

for (const profile of ['production', 'development']) {
  test(`${profile} delays wapbox after a 503 until the status endpoint recovers`, async (t) => {
    const failures = profile === 'production' ? productionProbeLimit - 1 : 1;
    const gateway = await startGateway(t, { profile, failures });
    await waitFor(join(gateway.dir, 'wapbox.pid'));
    assert.equal(gateway.probes, failures + 1);
    assert.equal(existsSync(join(gateway.dir, 'early-wapbox')), false);
    if (profile === 'production') assertProductionConfig(gateway);
    gateway.child.kill('SIGTERM');
    assert.deepEqual(await gateway.exit, [143, null]);
    for (const name of processes) gateway.assertStopped(name);
  });
}

test('production exhausts its readiness retries without starting wapbox', async (t) => {
  const gateway = await startGateway(t, { failures: Infinity });
  assert.deepEqual(await gateway.exit, [1, null]);
  assert.equal(gateway.probes, productionProbeLimit);
  assert.equal(existsSync(join(gateway.dir, 'wapbox.pid')), false);
  gateway.assertStopped('bearerbox');
});

test('production abandons readiness retries when bearerbox exits', async (t) => {
  const gateway = await startGateway(t, { failures: Infinity, bearerboxMode: 'exit' });
  assert.deepEqual(await gateway.exit, [1, null]);
  assert.ok(gateway.probes < productionProbeLimit, 'exhausted retry budget for a dead bearerbox');
  assert.equal(existsSync(join(gateway.dir, 'wapbox.pid')), false);
  gateway.assertStopped('bearerbox');
});

test('production bounds stalled status probes during startup and health checks', async (t) => {
  const gateway = await startGateway(t, { status: 'stall' });
  await waitFor(join(gateway.dir, 'sleeping'));
  assert.equal(existsSync(join(gateway.runtime, 'wapbox.pid')), false);
  gateway.status = 200;
  await waitFor(join(gateway.dir, 'wapbox.pid'));
  assert.ok(gateway.probes >= 2);
  gateway.status = 'stall';
  assert.equal(await gateway.health(), 28, 'curl should report an operation timeout');
  gateway.status = 200;
  assert.equal(await gateway.health(), 0);
  gateway.child.kill('SIGTERM');
  assert.deepEqual(await gateway.exit, [143, null]);
});

for (const [signal, code] of [
  ['SIGHUP', 129],
  ['SIGINT', 130],
  ['SIGTERM', 143]
]) {
  test(`${signal} during retry ends startup without probing or starting another child`, async (t) => {
    const gateway = await startGateway(t, { status: 503 });
    await waitFor(join(gateway.dir, 'sleeping'));
    const before = gateway.probes;
    gateway.child.kill(signal);
    gateway.status = 200;
    const result = await gateway.exit;
    assert.equal(existsSync(join(gateway.runtime, 'wapbox.pid')), false);
    assert.equal(gateway.probes, before);
    assert.deepEqual(result, [code, null]);
    gateway.assertStopped('bearerbox');
  });
}

test('production health rejects HTTP errors and requires two live child PIDs', async (t) => {
  const gateway = await startGateway(t);
  await waitFor(join(gateway.dir, 'wapbox.pid'));
  assert.equal(await gateway.health(), 0);
  for (const status of [403, 503]) {
    gateway.status = status;
    assert.notEqual(await gateway.health(), 0);
  }
  gateway.status = 200;
  const stale = spawn('sh', ['-c', 'exit 0']);
  await once(stale, 'exit');
  const before = gateway.probes;
  for (const name of processes) {
    const file = join(gateway.runtime, `${name}.pid`);
    const pid = readFileSync(file);
    assert.deepEqual(pid, readFileSync(join(gateway.dir, `${name}.pid`)));
    for (const invalid of ['0', 'invalid', '', String(stale.pid)]) {
      writeFileSync(file, invalid);
      assert.notEqual(await gateway.health(), 0, `${name} accepted invalid PID ${invalid}`);
    }
    rmSync(file);
    assert.notEqual(await gateway.health(), 0);
    writeFileSync(file, pid);
  }
  assert.equal(gateway.probes, before);
  assert.equal(await gateway.health(), 0);
  gateway.child.kill('SIGTERM');
  assert.deepEqual(await gateway.exit, [143, null]);
});

for (const failed of processes) {
  test(`production stops the remaining child when ${failed} exits`, async (t) => {
    const gateway = await startGateway(t);
    await waitFor(join(gateway.dir, 'wapbox.pid'));
    process.kill(Number(readFileSync(join(gateway.dir, `${failed}.pid`))), 'SIGTERM');
    assert.deepEqual(await gateway.exit, [1, null]);
    for (const name of processes) gateway.assertStopped(name);
    assert.notEqual(await gateway.health(), 0);
  });
}
