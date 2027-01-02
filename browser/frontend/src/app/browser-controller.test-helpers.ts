import type { BrowserController, RunMode } from './browser-controller';
import type { EngineKey } from '../../../contracts/engine';
import type { EngineTimerRuntime } from './engine-timer-runtime';
import type { KeyboardIntentRouter } from './keyboard-intent-router';
import type { StripCause, UserAction } from './strip/strip-state';

/**
 * Typed access to `BrowserController`'s private test-only surface, so test
 * files reach into implementation details through one narrow, reviewable
 * cast instead of scattering `as any` at each call site.
 */
interface BrowserControllerPrivates {
  setRunMode(
    cause: StripCause,
    mode: RunMode,
    options: { loadLocalOnEnter: boolean }
  ): Promise<void>;
  setViewportCols(): Promise<void>;
  applyEngineKey(by: UserAction, key: EngineKey): Promise<void>;
  tickEngineTimerRuntime(): Promise<void>;
  readonly timerRuntime: EngineTimerRuntime;
  readonly keyboardIntentRouter: KeyboardIntentRouter;
}

export function controllerPrivates(controller: BrowserController): BrowserControllerPrivates {
  return controller as unknown as BrowserControllerPrivates;
}
