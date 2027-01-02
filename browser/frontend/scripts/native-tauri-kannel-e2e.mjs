import path from 'node:path';
import process from 'node:process';

import { By, Key } from 'selenium-webdriver';

import {
  formatNativeE2EScenarioList,
  parseNativeE2EArguments,
  selectNativeE2EScenarios
} from '../e2e/native/config.mjs';
import { createOriginObserver, deriveQuiescenceWindow } from '../e2e/native/origin-observer.mjs';
import { createGatewayInfrastructureController } from '../e2e/native/infrastructure-controller.mjs';
import { runNativeE2E } from '../e2e/native/runtime.mjs';
import { createSeleniumProvider } from '../e2e/native/selenium-provider.mjs';
import { macUiOptions } from '../e2e/native/macos/provider.mjs';

function positiveInteger(value, name, fallback) {
  const parsed = Number.parseInt(value ?? String(fallback), 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

function requiredEnvironment(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

let cliOptions;
let scenarios;
const macMode = process.platform === 'darwin' && process.argv.length === 3 &&
  ['--macos-ui', '--macos-address', '--macos-address-foreground'].includes(process.argv[2]);
try {
  cliOptions = parseNativeE2EArguments(macMode ? [] : process.argv.slice(2));
  if (cliOptions.mode === 'run') {
    scenarios = macMode && process.argv[2] !== '--macos-ui'
      ? ['RACE-NATIVE-002', 'ERR-NATIVE-005'].flatMap((scenarioId) =>
          selectNativeE2EScenarios({ mode: 'run', scenarioId }))
      : selectNativeE2EScenarios(cliOptions);
  }
} catch (error) {
  process.stderr.write(`native-tauri-kannel-e2e: CONFIG ERROR: ${error.message}\n`);
  process.exitCode = 2;
}

if (cliOptions?.mode === 'list') {
  process.stdout.write(formatNativeE2EScenarioList());
} else if (scenarios) {
  try {
    const timeoutMs = positiveInteger(
      process.env.NATIVE_E2E_TIMEOUT_MS,
      'NATIVE_E2E_TIMEOUT_MS',
      20_000
    );
    const scenarioTimeoutMs = positiveInteger(
      process.env.NATIVE_E2E_SCENARIO_TIMEOUT_MS,
      'NATIVE_E2E_SCENARIO_TIMEOUT_MS',
      90_000
    );
    const metricsUrl = requiredEnvironment('WML_METRICS_URL');
    const timing = deriveQuiescenceWindow({
      transportTimeoutMs: 5_000,
      transportRetries: 1,
      schedulingMarginMs: 500
    });
    const abortController = new AbortController();
    const origin = createOriginObserver({
      metricsUrl,
      publicBase: requiredEnvironment('WML_PUBLIC_BASE'),
      expectedOriginInstanceId: requiredEnvironment('NATIVE_E2E_RUN_ID'),
      quiescenceMs: timing.quiescenceMs,
      timeoutMs,
      signal: abortController.signal
    });
    const infrastructure = createGatewayInfrastructureController({
      rootDir: path.resolve(requiredEnvironment('NATIVE_E2E_ROOT_DIR')),
      runId: requiredEnvironment('NATIVE_E2E_RUN_ID'),
      composeProject: requiredEnvironment('NATIVE_E2E_COMPOSE_PROJECT'),
      adminBase: requiredEnvironment('KANNEL_ADMIN_BASE'),
      adminPassword: requiredEnvironment('KANNEL_ADMIN_PASSWORD')
    });
    const interrupt = () => abortController.abort();
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', interrupt);

    let results;
    try {
      results = await runNativeE2E({
        scenarios,
        application: path.resolve(requiredEnvironment('NATIVE_E2E_APP_BINARY')),
        artifactRoot: path.resolve(requiredEnvironment('NATIVE_E2E_ARTIFACT_DIR')),
        runId: requiredEnvironment('NATIVE_E2E_RUN_ID'),
        origin,
        infrastructure,
        ...(macMode ? macUiOptions(process.argv[2]) : {
          provider: createSeleniumProvider(),
          selector: By.css,
          keys: { Enter: Key.ENTER, ArrowDown: Key.ARROW_DOWN, Backspace: Key.BACK_SPACE, Escape: Key.ESCAPE }
        }),
        infrastructureSecrets: [requiredEnvironment('KANNEL_ADMIN_PASSWORD')],
        timeoutMs,
        scenarioTimeoutMs,
        signal: abortController.signal
      });
    } finally {
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', interrupt);
    }

    const failed = results.filter(({ result }) => result !== 'pass');
    if (
      abortController.signal.aborted ||
      failed.length > 0 ||
      results.length !== scenarios.length
    ) {
      process.stderr.write('native-tauri-kannel-e2e: FAIL (see safe structured evidence)\n');
      process.exitCode = 1;
    } else {
      process.stdout.write(
        `native-tauri-kannel-e2e: PASS (${results.length} independent scenarios)\n`
      );
    }
  } catch (error) {
    const name = error instanceof Error ? error.name : typeof error;
    process.stderr.write(`native-tauri-kannel-e2e: HARNESS ERROR (${name})\n`);
    process.exitCode = 1;
  }
}
