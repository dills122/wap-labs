# Soundings host palette and visual baselines

The [palette module](../../browser/frontend/src/styles/waves-palette.css) holds the Night and Day colors, the handset case colors and the semantic host roles. Every host surface takes its colors from the roles. The older `--color-*`, `--host-*`, `--status-*` and `--panel-*` tokens in [tokens.css](../../browser/frontend/src/tokens.css) are aliases of them. Only the palette module, and the LCD, device, bezel and shadow constants in `tokens.css`, may name a raw color; `e2e/web/raw-colours.test.mjs` enforces this.

On the document root, an absent or system `data-host-theme` follows the OS light or dark preference. An explicit light (Day) or dark (Night) choice overrides the OS. Each theme also sets `color-scheme`, so that selects and scroll bars match it. Independent `data-high-contrast="true"` uses black and white in the selected polarity. Forced colors take precedence and use system color keywords. The LCD and the handset's pan control keep their colors in Night, Day and high contrast. The handset case and its softkeys keep theirs in Night and Day; high contrast draws the case's edges and the keys in black and white. `e2e/web/theme-coverage.test.mjs` checks each surface in every theme: the views, the offer, the confirmation and the dialog that come with them, and the separate Tools window.

In forced colors, do not put text on the signal role. Chromium paints a `Canvas` plate behind text, which hides a `HighlightText` label. Use `ButtonText` on `ButtonFace`. The contrast check below cannot see this fault, so `e2e/web/toolbar-button-affordance.test.mjs` measures rendered buttons.

## Colors and measured contrast

The ratios are from the contrast table that the visual runner prints. Text needs 4.5:1. Lines and the focus ring need 3:1. A role that is used on several surfaces shows its ratio against each. The Day line on the stage is given to four places because it only just passes.

| Role            | Night     | Night ratios                                      | Day       | Day ratios                                        |
| --------------- | --------- | ------------------------------------------------- | --------- | ------------------------------------------------- |
| Stage           | `#14191B` |                                                   | `#ECEAE3` |                                                   |
| Surface         | `#1E2528` |                                                   | `#F7F5EE` |                                                   |
| Failure surface | `#3A2420` |                                                   | `#F8E1DC` |                                                   |
| Text            | `#E2E8E6` | stage 14.28, surface 12.53, failure surface 11.64 | `#1B2524` | stage 13.05, surface 14.40, failure surface 12.56 |
| Muted text      | `#8C9C99` | stage 6.19, surface 5.43                          | `#5D6B68` | stage 4.63, surface 5.11                          |
| Signal          | `#5FD4C4` | stage 9.88, surface 8.66                          | `#0D766D` | stage 4.56, surface 5.03                          |
| Text on signal  | `#0B1213` | signal 10.54                                      | `#FBFAF6` | signal 5.25                                       |
| Failure         | `#FF9B85` | stage 8.68, surface 7.61, failure surface 7.07    | `#B4402F` | stage 4.70, surface 5.18, failure surface 4.52    |
| Warning         | `#F2C265` | stage 10.70, surface 9.39                         | `#8A5A1E` | stage 4.90, surface 5.40                          |
| Line            | `#5D7178` | stage 3.46, surface 3.04                          | `#90866B` | stage 3.0035, surface 3.31                        |
| Focus ring      | `#5FD4C4` | stage 9.88, surface 8.66, failure surface 8.05    | `#0D766D` | stage 4.56, surface 5.03, failure surface 4.39    |

In high contrast every pair measures 21:1.

Four values differ from the [starting colors in the design](WAVES_BENCH_UI_DESIGN.md#starting-colours), because those failed the check. The hue is the same and the lightness moved:

| Value                     | Design    | Worst ratio of the design value | Now       | Worst ratio now |
| ------------------------- | --------- | ------------------------------- | --------- | --------------- |
| Night line                | `#333E42` | 1.41, needs 3                   | `#5D7178` | 3.04            |
| Day line                  | `#C8C3B5` | 1.46, needs 3                   | `#90866B` | 3.0035          |
| Day signal and focus ring | `#0E7C72` | 4.21, needs 4.5                 | `#0D766D` | 4.56            |
| Day failure               | `#B5402F` | 4.49, needs 4.5                 | `#B4402F` | 4.52            |

## Compare captures

Build the current WaveNav WASM package as described in the [browser README](../../browser/README.md) and install the locked workspace dependencies. With Docker running, use `pnpm --dir browser/frontend test:accessibility:rendered` for the combined gate, or `node browser/frontend/scripts/run-soundings-visual.mjs` for just contrast and pixels.

The visual runner builds the production browser story with Vite, then mounts that build into the digest-pinned Linux x86-64 Playwright 1.65.1 Noble image. Chromium 159.0.8154.6, the image's fonts, sRGB, software rendering, en-US, UTC, a fixed clock, reduced motion and DPR 1 define the capture environment. Each run adds its own viewport, OS light or dark, and high-contrast preference; every other app preference keeps its default. CSS and physical dimensions coincide at 1024×768, 880×640 and 375×780. The capture container runs offline. Chromium repaints full raster tiles so rounded host controls and shadows render identically across scroll and focus changes. Playwright serves the mounted story assets to the fixture origin and waits for loaded navigation, deck-ready, fonts and animation frames.

Expectations live in [visual-baselines](../../browser/frontend/visual-baselines/). The comparison requires equal dimensions and identical decoded RGBA bytes. It also fails if that folder holds a PNG that no run compares. Unmasked drawer and recovery views include all visible chrome. Contrast checks resolve the actual CSS cascade across system and explicit choices, high contrast and forced colors, then compare unrounded WCAG ratios with the text and UI thresholds.

## The capture set

There are 34 expectations: 28 host captures, 5 LCD captures and `deck-rows.png`. The `RUNS` table in [capture.mjs](../../browser/frontend/scripts/soundings/capture.mjs) decides which scenes each run keeps. Every run walks the same steps.

| Run                   | Viewport | OS scheme | High contrast | Host scenes                                                            | LCD scenes                            |
| --------------------- | -------- | --------- | ------------- | ---------------------------------------------------------------------- | ------------------------------------- |
| `1024`                | 1024×768 | light     | no            | all 14                                                                 | `basic`, `first-deck`, `forms-select` |
| `1024-night`          | 1024×768 | dark      | no            | `basic`, `error`, `library-populated`, `preferences`, `dock-transport` | none of its own                       |
| `1024-day-contrast`   | 1024×768 | light     | yes           | `basic`                                                                | none of its own                       |
| `1024-night-contrast` | 1024×768 | dark      | yes           | `basic`                                                                | none of its own                       |
| `880`                 | 880×640  | light     | no            | `basic`, `error`, `dock-transport`, `library-populated`                | `basic`                               |
| `375`                 | 375×780  | light     | no            | `basic`, `error`, `library-populated`                                  | `basic`                               |

- **Host captures**, `<run>-<scene>-host.png`, show the whole window. In the handset scenes `basic`, `first-deck` and `forms-select`, a bright rectangle covers the LCD, which is checked separately.
- **LCD captures**, `<width>-<scene>-lcd.png`, show the LCD inside its border, so that the host's focus ring cannot appear in them. The LCD keeps its colors in every theme, so the Night and high-contrast runs compare theirs with `1024-basic-lcd.png`, even with `--update-visual`.
- **`deck-rows.png`** is the top-left 200×350 pixels of the deck canvas at 1×, showing rows 00 to 19 of the Deterministic Viewport Scroll example. It is read from the canvas, not from a picture of the page. It proves that the font, text color, left padding and row height the renderer draws with have not changed, whatever happens to the host around it. It does not cover links or the focus highlight; the LCD captures do.

The LCD's own border is in neither kind of capture: the LCD captures start inside it, and the rectangle over the LCD in a host capture covers it. The dock and error scenes have no rectangle, so they check the border, in Day and Night. No capture checks it in high contrast.

Moving the handset by as little as one pixel can change the LCD captures by one color level, because Chromium dithers the LCD background by its position on the page; `deck-rows.png` is the check that survives a moved handset.

## Review a change

Compare the expected, actual and highlighted diff PNGs. The combined gate writes failures to its normal accessibility output directory. The visual-only command uses `browser/frontend/test-results/soundings/`. Verify the fixture, selected link or field, and viewport before accepting an intentional change. The story Inspector runs with capture disabled by fixture policy.

After visual review, run `node browser/frontend/scripts/run-soundings-visual.mjs --update-visual` in the same pinned environment. Stage only reviewed expectations. Keep the existing LCD expectation for a host-only change, with one exception: if the change moved the handset and `deck-rows.png` is unchanged, record the LCD captures again, because only the dithering can differ. Run comparison mode five times to check stability. Include the changed host regions and reason in the PR.

For a design review, set `WAVES_VISUAL_OUTPUT_DIR` to an absolute working directory and run `node browser/frontend/scripts/run-soundings-visual.mjs --progress` on each revision. This exports full, unmasked PNGs in OS light and dark, including a deliberately pending network deck and the frame after Stop. Use the same capture script and image digest for both revisions. Compare matching filenames, inspect changed regions, and keep review images separate from regression expectations.
