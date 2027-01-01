# Bench display spike: a shorter, more period display

Status: decided by the owner on 2027-01-01. Waves opens on 20 columns by 6 rows; the 20 by 20
display stays as the engine's test reference and stays selectable in Preferences.
Date: 2027-01-01
Owner lane: `engine-wasm`, with host sizing in `browser`
Measured against: `feat/waves-bench-ui` at `445f73d69`

Related:

- [Bench UI design](WAVES_BENCH_UI_DESIGN.md), "Stage and handset"
- [Bench UI architecture](WAVES_BENCH_UI_ARCHITECTURE.md), "Size comes from the frame" and L7
- [Historical browser profile source baseline](HISTORICAL_BROWSER_PROFILE_SOURCE_BASELINE.md)

## Recommendation

Add a second, shorter display of **20 columns by 6 rows**, and open Waves on it. Keep today's 20
by 20 display in the engine as the test reference. Do not change the constant in place.

Before either, fix one engine gap: **the Up and Down keys cannot scroll the display.** They move
the focus and the display does not follow. At 20 rows this almost never shows. At 6 rows, one in
seven links or fields in the bundled examples would take focus while off the screen.

Three reasons for this shape:

1. Twenty rows is not a phone. WML 1.3 itself describes phone displays as two to ten lines, and
   the two keypad phones we have line counts for, the Nokia 7110 and Ericsson R320s, showed four to
   six.
2. It makes the handset text about twice as large as Bench can manage at 20 rows.
3. Keeping the old display is cheaper than replacing it. Replacing it breaks 6 engine tests and 5
   stories at 6 rows. Making rows a setting, with 20 as the default, broke none of them.

## What it looks like

Today's 20 by 20 display at 1×, in the current app at 1024×768:

![Today's display: 20 columns by 20 rows at 1×](bench-spike/display-20x20-today.png)

A trial render of a 20 by 6 display at 3×, showing the tutorial deck. It is the display area
only, from a throwaway build, with no title bar or softkey row:

![Trial: 20 columns by 6 rows at 3×](bench-spike/display-20x6-at-3x.png)

## What the owner has to decide

| #   | Question                                             | Recommendation                                               |
| --- | ---------------------------------------------------- | ------------------------------------------------------------ |
| 1   | Does Waves open on a short display?                  | Yes.                                                         |
| 2   | How many rows: 4, 6, or 10?                          | 6. See the comparison below.                                 |
| 3   | Can a user still pick the 20-row display in the app? | Yes, as a diagnostic choice in Preferences, next to Columns. |

| Rows | What it means                                                                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4    | Closest to a Nokia 7110 or a typical Phone.com handset. No larger than 6 at the default window. In 14 example cards the first link starts off the screen.                 |
| 6    | Inside almost every period range found. Gets nearly all the size gain. 13 of 66 example decks need scrolling.                                                             |
| 10   | The top of the range WML describes. Least disruption: 5 of 66 example decks need scrolling. Looks closer to a small PDA than a phone, and gives up part of the size gain. |

The number is a product choice. No specification sets it, and the evidence supports a range, not a
single value. Everything else in this document can be decided by engineers.

## Evidence

### What period devices showed

Confidence uses the project's own scale. "Web" means found during this spike and **not verified
against project sources**.

| Source                                                      | Lines                                                   | Characters per line             | Font                  | Confidence                                        |
| ----------------------------------------------------------- | ------------------------------------------------------- | ------------------------------- | --------------------- | ------------------------------------------------- |
| WML 1.3, `WAP-191_104-WML` §4.3, "Phone"                    | "the typical display size ranges from two to ten lines" | 8 to 12                         | —                     | High; normative document, descriptive text        |
| Nokia 7110, two Nokia guides (`NK-7110`, `NK-2000`)         | 4 content lines; 96×65 pixels in all, 96×44 content     | not stated                      | Proportional, 8 pixel | High                                              |
| Phone.com style guide, August 2000 (`OW-2000`)              | Typically 4; deployed phones 2 to 8                     | 12 to 15                        | Mostly proportional   | Medium; describes a browser family, not one phone |
| Openwave 5.0 style guide, 2001 (`OW-2001`)                  | 3 to 8                                                  | not stated                      | Mostly proportional   | Medium; a successor product                       |
| Ericsson R320s white paper (`ER-R320-WP`)                   | 5 including the header; 101×65 pixels                   | not stated                      | Proportional          | Medium; transcription only                        |
| Motorola A008, in `docs/wml-engine/historical-quirks.json`  | 8; a 240×320 touch device                               | not stated                      | Monospace             | High in that file; not re-checked here            |
| Wiley Tech Brief, in the local corpus                       | 4 as the general case; R320 shows 5                     | 15                              | —                     | Low; the policy classes it as heuristic           |
| Nielsen Norman Group, WAP Usability, December 2000 (web)    | 7110: up to 6. R320s: up to 5                           | 7110: up to 23. R320s: up to 15 | —                     | Medium; matches the Nokia and Ericsson rows       |
| O'Reilly, Web Design in a Nutshell, 2nd edition, 2002 (web) | 3 to 6                                                  | 12 to 20                        | Either                | Low; a tertiary book                              |

Two things follow.

- **Rows are the outlier, not columns.** Twenty columns sits between the R320s and the 7110. Twenty
  rows is twice the top of the widest range in the table.
- **Both keypad phones had screens wider than they were tall.** The 7110 is about 1.5 to 1. The R320s is about 1.55
  to 1 in pixels, and those pixels were taller than they were wide. Today's Waves display is 0.8
  to 1.

**Title and softkey lines.** The 7110 and R320s both had a header line, and the 7110 had a softkey
line with Options on the left and Back on the right. The totals of 5 and 6 lines include these.
Bench draws both outside the engine's rows, so 6 engine rows make a display of up to 8 lines. That
is at the top of the evidence, not the middle.

### What period emulators showed

This evidence is thin. No source found gives the row and column count of any emulator's own
default display. What can be said:

- The Nokia WAP Toolkit, Ericsson WapIDE, and Phone.com UP.SDK drew a picture of a handset and ran
  the browser inside it. The WAP Forum's authoring guide (`WAP-218-GCAG`, February 2001) used those
  three as test subjects alongside real phones.
- WapIDE 3.1 loaded named devices: R320s, R380s, and R520m. For the R520 the user could choose a
  small, medium, or large font, and the guide says this changed the number of lines shown
  (`ER-WAPIDE`, transcription, medium). So a period emulator with an adjustable line count has a
  precedent.
- The same guide advises titles that survive being cut to 12 characters and a pair of softkey
  labels totalling no more than 15. That points to a width of about 15 characters. It says nothing
  about height.

### Where twenty came from

Columns have been 20 since the first engine commit. Rows became 20 in the scrolling change (`#542`,
August 2026). No work item, commit message, or document gives a reason. The product design said a
fixed row count would wait for the frame contract "rather than being inferred by the browser". The
contract arrived with 20 and nobody has revisited it.

### What the specification requires

Nothing. There is no display size for a WAP 1.2.1 Class C client to meet.

- The WML text above describes phones. It is not a requirement.
- The Class C conformance manifest and the selected normative clauses contain no mention of a
  screen or a display size.
- Context packs for WML-2, WML-3, WML-204, and WML-309 list no display-size obligation. The nearest
  clause is `WML-CL-PARAGRAPH-WRAP-MODE`, which needs a way to see all of an unwrapped line. That is
  about width.
- REN-401, still `todo`, will need layout that works "under constrained viewports" and keeps focus
  order. Today's 20 rows barely tests that.

Waves does not send a display size to servers, so changing the display does not change any request.

## How the engine decides the display today

| Concern               | Where                                                                                                      | Count                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Row constant          | `render/frame.rs:9`, re-exported in `lib.rs`                                                               | 1                                                               |
| Row constant, read    | `engine_public_api.rs:434`, building the frame                                                             | **1 production use**                                            |
| Layout                | `layout/flow_layout.rs`                                                                                    | 0. Layout knows columns only and always lays out the whole card |
| Scroll position       | Set by wheel input; reset by a new deck, a new card, Back, or a column change; restored on rollback        | 0 writes from Up, Down, or a focus change                       |
| Columns               | `set_viewport_cols`, from the engine through WASM, Tauri, and the generated contract                       | 11 hand-written code files outside tests                        |
| Engine tests, rows    | `f2_02_scroll.rs`, `render_limits.rs`, `flow_layout.rs`, `serialized_contracts.rs`                         | 19 lines use the constant; 3 literals                           |
| Story flows and decks | `f2-02-deterministic-scroll` only                                                                          | 3 literals, 1 sentence, and the generated copy                  |
| Host test fixtures    | `navigation-state.test-helpers.ts`, `browser-controller.horizontal-pan.test.ts`, `runtime-dto-fixtures.ts` | 3 literals                                                      |
| Host production code  | `browser-controller.ts:751`, to ignore clicks below the last row                                           | 1, already read from the frame                                  |
| Host sizing           | `styles.css:769-771`, `:808`; fallbacks in `canvas-viewport-renderer.ts`                                   | 320, 400, and 396 px, tied to neither rows nor columns          |
| Visual baselines      | `browser/frontend/visual-baselines`                                                                        | 51 images, 9 of them crops of the display                       |
| Active documents      | `engine-wasm/contracts/README.md`, `ENGINE_HOST_FRAME_WORK_ITEMS.md`, the Bench documents                  | 4                                                               |

Rows are a window over a finished layout. They never affect wrapping, focus order, or which task
runs. That is why changing them is cheap, and why the real cost is in scrolling.

## The gap: keys do not scroll

Up and Down change the focused item and nothing else. Only the mouse wheel scrolls. The on-screen
keys use the same path as the keyboard, so they cannot scroll either. Three things go wrong on a
short display:

- Focus moves to a link that is not shown.
- OK activates a link the user cannot see.
- A card with no links cannot be read past its first screen without a mouse wheel.

Measured on all 66 example decks (158 cards, 152 links and fields, 20 columns):

| Rows | Cards that need scrolling | Links and fields never visible using keys | Rows never visible using keys | Cards whose first link starts off screen |
| ---- | ------------------------- | ----------------------------------------- | ----------------------------- | ---------------------------------------- |
| 4    | 32                        | 50                                        | 121                           | 14                                       |
| 6    | 15                        | 22                                        | 65                            | 1                                        |
| 8    | 9                         | 12                                        | 39                            | 0                                        |
| 10   | 5                         | 6                                         | 23                            | 0                                        |
| 20   | 1                         | 0                                         | 5                             | 0                                        |

The last row is a defect that exists now: the scrolling example has five rows no key can reach.

A throwaway fix, about 90 lines in one engine file, made Up and Down step the display one row when
the next item was further away than that, and kept the focused item visible. With it, every link,
field, and row was reachable at every height tested. At 20 rows, all 532 engine tests and all 81
stories still passed.

The example decks are conformance demonstrations. Decks written for four-line phones would
probably scroll less.

## Options

### A. Keep 20 by 20

| Area     | What changes                                                                        |
| -------- | ----------------------------------------------------------------------------------- |
| Engine   | Nothing. The key-scrolling defect still deserves a fix.                             |
| Contract | Nothing.                                                                            |
| Host     | Bench as planned.                                                                   |
| Tests    | Nothing.                                                                            |
| Claims   | "Neutral Class C reference" stays, with a height no period source supports.         |
| Result   | About 1.45× at 1024×768, with 20 px text. The display stays taller than it is wide. |

### B. Change the reference to a shorter display

| Area     | What changes                                                                                                                                   |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine   | One constant, plus key scrolling.                                                                                                              |
| Contract | Same shape, different values, so the profile id `class-c-reference` would mean two different displays over time. It needs a new id or version. |
| Host     | Size the display from the frame.                                                                                                               |
| Tests    | See the measured cost. Several compliance fixtures check every link of a table in one frame; those would need scrolling or splitting.          |
| Claims   | The reference becomes phone-like. Existing conformance evidence was recorded on the old one.                                                   |
| Result   | The size and look we want, and the test reference gets worse at its job.                                                                       |

### C. A second, selectable display, keeping the current one (recommended)

| Area     | What changes                                                                                                                                                                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine   | Rows become engine state beside columns, with a default of 20. Key scrolling. A short, closed list of displays, each with its own id, rather than a free number.                                                                                                    |
| Contract | One new call, following the path `set_viewport_cols` takes through WASM, Tauri, and the generated client: about 11 hand-written files and 8 generated ones. The frame already carries `profileId` and `rows`. Diagnostics report columns today and would gain rows. |
| Host     | Size from the frame, select the display at launch, and offer the choice in Preferences.                                                                                                                                                                             |
| Tests    | None break while the engine default stays 20. New ones cover the second display. Waves stories either name the 20-row display or are updated.                                                                                                                       |
| Claims   | 20 by 20 stays the test reference. The new one is "phone-height", neutral, and names no vendor.                                                                                                                                                                     |
| Result   | The size and look we want, with the evidence base untouched.                                                                                                                                                                                                        |

This does not bring forward the Nokia 7110 profile (`WBP-15`). That needs pixel metrics, a
proportional font, and its own rules, and stays behind its existing gates.

## Measured cost

Run in a scratch worktree, now deleted. The baseline had no failures: 532 engine tests, 116 WASM,
585 frontend, 126 Tauri host, and 81 stories.

**Changing only the row constant:**

| Rows | Engine failures (of 532) | Story failures (of 81) | WASM failures | Frontend | Tauri host |
| ---- | ------------------------ | ---------------------- | ------------- | -------- | ---------- |
| 4    | 10                       | 12                     | 5             | 0        | 0          |
| 5    | 7                        | not run                | not run       | not run  | not run    |
| 6    | 6                        | 5                      | 3             | 0        | 0          |
| 8    | 4                        | not run                | not run       | not run  | not run    |
| 10   | 2                        | 2                      | not run       | not run  | not run    |
| 12   | 2                        | not run                | not run       | not run  | not run    |

What the failures are:

- **Engine, 10 at 4 rows.** Two are literals that say 20 or 19. The other eight expect a whole
  card on screen and now get only the visible part. Five of those are layout tests, four of them
  for WML-201 tables. No failure was about parsing, wrapping, navigation, or scripts.
- **Stories, 12 at 4 rows.** One states the 20-row viewport. Eleven expect text that is now below
  the visible part.
- **WASM.** The same layout tests, compiled to WASM.

**Adding rows as a setting with the default left at 20, plus key scrolling:** 0 of 532 engine tests
and 0 of 81 stories failed. This is the basis for saying option C is cheaper than option B. It did
not include the WASM, Tauri, and contract wiring.

**Key scrolling with the constant at 6:** 7 engine tests and 7 stories failed, one and two more
than the constant alone. The new ones count key presses. One press now sometimes scrolls instead of
moving focus.

**Fewer columns cost more than fewer rows.** Going from 20 to 16 columns failed 11 engine tests,
because it changes wrapping. This is another reason to leave columns alone.

Limits of these numbers:

- A story stops at its first failure, so later steps in failed stories were not tested.
- Stories check which item has focus, not whether it is on screen. A passing story at 6 rows can
  still have its focus off screen.
- The WASM runner stops after the first failing group, so five WASM tests did not run at 4 and 6.
- All 585 frontend tests pass at any height because their fixtures say 20. They prove nothing about
  a short display.
- Visual baselines, rendered accessibility checks, and native end-to-end tests were not run.

## What the Bench host needs

The architecture document already derives size from `viewport.rows` and `viewport.cols`. That is
right, and it is enough for every option here. I rendered a 6-row display at 3× with only CSS
sizing changed; it drew correctly and the keys scrolled it. Without that sizing, a 6-row engine in
today's host leaves about two-thirds of the display blank, which looks worse than now. The engine
and host changes have to reach users together.

**The 320 px minimum width has to go for a short display.** This answers the question left open in
L7. Twenty columns need 174 px. With a 320 px floor, width becomes the limit below about 12 rows and
the whole gain is lost:

| Window, rail       | Rows | Fit with the 320 px floor | Fit with a floor near 220 px | Text size at the second |
| ------------------ | ---- | ------------------------- | ---------------------------- | ----------------------- |
| 1024×768, open     | 20   | 1.45×                     | 1.45×                        | 20 px                   |
| 1024×768, open     | 10   | 2.10×                     | 2.40×                        | 34 px                   |
| 1024×768, open     | 6    | 2.10×                     | 2.90×                        | 41 px                   |
| 1024×768, open     | 4    | 2.10×                     | 2.90×                        | 41 px                   |
| 880×640, collapsed | 20   | 1.20×                     | 1.20×                        | 17 px                   |
| 880×640, collapsed | 6    | 2.45×                     | 2.55×                        | 36 px                   |

These are worked out from the chrome sizes in the architecture document, not rendered. My formula
matches that document's figures at 20 rows. About 220 px also gives the whole display, with title
and softkey lines, a shape of about 1.5 to 1, which is the 7110's. Four rows gains nothing over six
at the default window because width and the 3× limit take over.

The rest of the list:

1. **The key row sets a width too.** Five keys side by side may need more than 220 px. Check this
   before fixing the floor.
2. **Show that there is more to read.** The frame has `offsetRow` and `contentRows`. The Nielsen
   Norman study saw users miss items further down the page; the Ericsson phone drew an arrow. Where
   it goes is the design lead's call, outside the content area.
3. **Leave scrolling to the engine.** The host must not add its own key scrolling.
4. **Use the chosen display at first paint.** The planned `ENGINE_VIEWPORT_DEFAULT` would say 20
   rows. If Waves opens on the short display, the empty handset has to start at that size.
5. **Take the readout from the frame**, including rows and the display's name.
6. **Check the screen-reader text.** It holds only the visible rows, so on a short display each
   scroll has to be announced usefully.
7. **Test at two heights.** Frontend fixtures need a short-display case, and each slice's visual
   baselines should be recorded on the display users will see.

## Smallest first step

One engine change, useful whatever the owner decides: **Up and Down scroll the display, and the
focused item stays visible.** It is a follow-up to F2-02, which is `done` and should not be
reopened. It changes no contract shape. It needs native and WASM tests and one new story.

Engineers need to settle one rule in it: what OK does when the focused item is off screen. I
recommend that it scrolls to the item and does not activate it. The throwaway fix did not cover
this.

Then, in order:

1. Rows as engine state, with the 20-row default and the second display.
2. Bench slice 2b sizes the handset from the frame, with the lower width floor.
3. Waves selects the short display at launch, once the owner has seen it running.

None of this has to hold up Bench. Slice 2b works with the 20-row display and improves when the
short one arrives.

## What may be claimed

- **May say:** a neutral, phone-height display, within the range WML 1.3 describes for phones.
- **May not say:** that it reproduces a Nokia, Ericsson, Phone.com, or any other device or emulator;
  that Class C requires it; or that the text is period-accurate. Most period phones used
  proportional type. Waves lays out text in fixed-width cells, and changing that would be a much
  larger job.

## Not verified

- The row and column count of any period emulator's default display.
- Characters per line on the 7110 from a Nokia source. The figure of 23 comes from one usability
  report.
- The recovered Nokia, Phone.com, and Ericsson documents themselves. They are outside Git, so this
  relies on the project's record of them.
- Any Siemens, Alcatel, or Mitsubishi display.
- How a short display feels in the real app over a full session.

## Web sources

- [WAP Usability, Ramsay and Nielsen, December 2000](https://cin.ufpe.br/~mlearning/intranet/chi_usabilidade/ramsay00wap.pdf)
  (university copy)
- [Generic Content Authoring Guide for WML 1.1, WAP-218-GCAG, February 2001](https://www.openmobilealliance.org/tech/affiliates/wap/WAP-218-GCAG-20010208-d.pdf)
- [Ericsson WapIDE 3.1 User's Guide](https://manualzilla.com/doc/6879776/user-s-guide)
  (transcription)
- Web Design in a Nutshell, 2nd edition, O'Reilly, 2002, section 32.2 (read from an unofficial copy)
