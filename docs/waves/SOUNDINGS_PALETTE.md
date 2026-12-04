# Soundings host palette and visual baselines

The [palette module](../../browser/frontend/src/styles/waves-palette.css) supplies opaque sRGB primitives, the Class C case gradient and semantic host roles. The existing tokens sheet imports it. The toolbar, active deck heading and navigation feedback consume these roles. The default and explicit light palette use the Soundings study's colors. Dark uses a deep teal canvas and mint accent. On the document root, an absent or system `data-host-theme` follows OS light/dark preference. Explicit light/dark overrides the OS. Independent `data-high-contrast="true"` uses black and white in the selected polarity. Forced colors take precedence and use system color keywords. Other host surfaces can opt in separately.

## Compare captures

Build the current WaveNav WASM package as described in the [browser README](../../browser/README.md) and install the locked workspace dependencies. With Docker running, use `pnpm --dir browser/frontend test:accessibility:rendered` for the combined gate, or `node browser/frontend/scripts/run-soundings-visual.mjs` for just contrast and pixels.

The visual runner builds the production browser story with Vite, then mounts that build into the digest-pinned Linux x86-64 Playwright 1.65.1 Noble image. Chromium 159.0.8154.6, the image's fonts, sRGB, software rendering, en-US, UTC, a fixed clock, OS light, the default app preference, reduced motion and DPR 1 define the capture environment. CSS and physical dimensions coincide at 1024×768, 880×640 and 375×780. The capture container runs offline. Chromium repaints full raster tiles so rounded host controls and shadows render identically across scroll and focus changes. Playwright serves the mounted story assets to the fixture origin and waits for loaded navigation, deck-ready, fonts and animation frames.

Expectations live in [visual-baselines](../../browser/frontend/visual-baselines/). The bright rectangle in a handset host image marks the separately captured LCD. The comparison requires equal dimensions and identical decoded RGBA bytes in both regions. Unmasked drawer and recovery views include all visible chrome. Contrast checks resolve the actual CSS cascade across system and explicit choices, high contrast and forced colors, then compare unrounded WCAG ratios with the text and UI thresholds.

## Review a change

Compare the expected, actual and highlighted diff PNGs. The combined gate writes failures to its normal accessibility output directory. The visual-only command uses `browser/frontend/test-results/soundings/`. Verify the fixture, selected link or field, and viewport before accepting an intentional change. The story Inspector runs with capture disabled by fixture policy.

After visual review, run `node browser/frontend/scripts/run-soundings-visual.mjs --update-visual` in the same pinned environment. Stage only reviewed expectations. Keep the existing LCD expectation for a host-only change. Run comparison mode five times to check stability. Include the changed host regions and reason in the PR.

For a design review, set `WAVES_VISUAL_OUTPUT_DIR` to an absolute working directory and run `node browser/frontend/scripts/run-soundings-visual.mjs --progress` on each revision. This exports full, unmasked PNGs in OS light and dark, including a deliberately pending network deck and the frame after Stop. Use the same capture script and image digest for both revisions. Compare matching filenames, inspect changed regions, and keep review images separate from regression expectations.
