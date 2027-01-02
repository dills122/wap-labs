// Chromium's sandbox stays on unless WAVES_BOMBADIL_NO_SANDBOX=1. The CI step points Chromium at the
// runner's setuid sandbox helper. Whether that works on GitHub's runners is not yet observed.
export function sandboxArgs(env) {
  return env.WAVES_BOMBADIL_NO_SANDBOX === '1' ? ['--no-sandbox'] : [];
}
