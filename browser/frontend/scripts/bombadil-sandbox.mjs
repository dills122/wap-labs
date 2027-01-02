// Chromium's sandbox stays on unless WAVES_BOMBADIL_NO_SANDBOX=1. Only the CI workflow sets it,
// because on GitHub's runners Chromium cannot start sandboxed: the helper at
// /opt/google/chrome/chrome-sandbox has no setuid bit.
export function sandboxArgs(env) {
  return env.WAVES_BOMBADIL_NO_SANDBOX === '1' ? ['--no-sandbox'] : [];
}
