# Bench delivery plan

Status: approved by the owner on 2027-01-01, with the short display (engine item 3) decided as 20 by 6
and the card title (item 4) cleared to build. The design lead has answered D1 to D6
in the spec under "Answers to the delivery plan": all accepted, and the line role splits in slice 2a.
Date: 2027-01-01
For: the owner, the design lead, and the engineers.

Bench is the new Waves interface. This plan says in what order it ships, how the work lands, and who
decides what. It follows the [design](WAVES_BENCH_UI_DESIGN.md) and the
[architecture](WAVES_BENCH_UI_ARCHITECTURE.md), section 10. Only slice 1 has a task plan so far:
[BENCH_SLICE_1_PLAN.md](BENCH_SLICE_1_PLAN.md). Each later slice gets its own just before it starts.

## For the design lead

Slice 1 can ship as defined. Checking it against the code turned up six points the design or the
architecture does not settle. The slice 1 plan is written as if each recommendation were accepted.
Please answer before the work starts.

**D1. Until slice 2b, a failed load would be reported twice.** The architecture shows every message in
the strip from slice 1, and removes the red failure bar in 2b. The bar
(`shell/navigation-phase-bar-template.ts`) repeats the strip's message.
_Recommend:_ while the bar shows a message, the strip shows only "Failed". Long messages wrap in the bar
and would not fit on the strip's one line. The rule goes away with the bar.

**D2. Three other places repeat the strip.** The docked tools panel has its own status line
(`shell/developer-drawer-template.ts`). The recovery banner's text is also posted as status
(`session-recovery-controller.ts:144`). "Preferences saved." appears beside the button and as status
(`library-preferences-controller.ts:575-576`).
_Recommend:_ drop the line from the docked panel and keep it in the separate Tools window, which has no
strip. The banner and the Preferences message stay where they are, and are announced to screen readers
without going to the strip.

**D3. The strip's rule can keep an error that is no longer true.** An error stays until the next
navigation. So after a failed export that then succeeds, the strip still shows the failure. After a
rejected character is corrected, it still says "Error".
_Recommend:_ running a command again clears the error that command left, and a rejected character's error
clears when the field is next edited. All other errors follow the rule.

**D4. Removing toasts loses one piece of advice.** When the gateway cannot be reached, a toast says
"Check that Kannel is running and the address is reachable." The failure message does not
(`browser-controller.ts:151-158`).
_Recommend:_ add that sentence to the failure message. You can reword it with the rest.

**D5. Slice 1 breaks the native test driver.** The architecture updates it in 2a and first runs the
native lane after 2b. But it reads the toast and the old status component
(`e2e/native/waves-driver.mjs:11`, `:52`, `:103`, `:377-404`), which slice 1 removes.
_Recommend:_ update it in slice 1, and run the native lane once before slice 1 closes.

**D6. Both line colours fail the contrast gate by a wide margin.** They measure about 1.5:1 and the gate
needs 3:1. Keeping the hue moves Night from `#333E42` to `#5D7178` and Day from `#C8C3B5` to `#90866B`.
Hairlines become clearly visible lines. Day's signal and failure colours also move, too little to notice.
_Recommend:_ accept them for slice 1. If the lines look heavy, slice 2a can split the role in two: a
quiet line for dividers, which needs no minimum, and a stronger one for the edges of fields and buttons.

One gap in the architecture needs no answer. Beyond its six idle test files, three more web test files
run nowhere, and two tests in them fail today because they expect a button to say "Go". Slice 1 fixes
them and runs every file.

## The slices

Size is relative to slice 1, judged from how much code and how many tests each one replaces.

| Slice                     | What ships                                                                                                                                                                | Needs             | Size |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ---- |
| **1. Foundations**        | Shared test driver; all web tests in CI. Night and Day on every screen, with a Theme control. Status strip with every message; no toasts. New names and status wording.   | nothing           | 1    |
| **2a. Bar**               | One store for interface state. New bar: route chip, address with suggestions, favorite toggle, More menu. Old header, mode switch, example dropdown, and Load removed.    | 1                 | 1.5  |
| **2b. Stage and rail**    | Handset sized to fit, and drawn from first paint. Trace rail with load stages, failures, card, and history. New saved-state version. Old tools panel moves to the bottom. | 2a                | 1.5  |
| **3. Handset**            | Softkeys and Options from the engine's actions; title bar; "OK".                                                                                                          | 2b, engine item 1 | 0.75 |
| **4. Library and sheets** | Library, Preferences, and Help as sheets. The coach. What loads at launch.                                                                                                | 2b                | 1.25 |
| **5. Tools panel**        | Five tabs, resizing, separate window. Old styles deleted.                                                                                                                 | 3 and 4           | 1    |

| Slice | Done when                                                                                                                                                            |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Every surface follows Night, Day, and high contrast in both windows. No message is invisible or shown twice.                                                         |
| 2a    | Every deck can be opened from the bar.                                                                                                                               |
| 2b    | The browser-view, loading, stopped, and failed states in the inventory all appear in the new layout. The handset fits at about 1.2× at 880×640 and 1.4× at 1024×768. |
| 3     | Every example with actions shows its labels, and pointer, softkey, and keyboard activation of one action end in the same card, focus, and navigation.                |
| 4     | The Library, Preferences, and Welcome views are gone with no lost function.                                                                                          |
| 5     | The old dock is gone with no lost function.                                                                                                                          |

**Gaps that slice 1 closes with.** It is done apart from these, and each has a ticket. Users cannot reach
`M1-33` and `M1-35` before Waves fetches scripts.

| Ticket | What is left | Waits for |
| --- | --- | --- |
| `C5-13` | In the desktop app, an empty field that is refused says "Engine command failed.", and the error outlives the correction | The engine: a failure code for the refusal (engine item 5) |
| `C5-14` | A script's error or alert that comes again on the same card is not shown. `M1-37` is the host's part | The engine: a number for each script execution |
| `M1-33` | A script's alert hides the link that the same script captured | The change that fetches scripts |
| `M1-34` | The app's first picture has the system's theme and not the saved one, also in the separate Tools window | Slice 2b, which draws the handset from first paint |
| `M1-35` | Every key schedules a script's timer again, in the Timeline only | `C5-14` |

**Order.** 1, 2a, and 2b run one after another. Slices 3 and 4 can then run at the same time; whichever
merges second re-records the screenshots. Slice 5 comes last: the architecture needs only 2b for it, but
it deletes the old styles, which the Library and Preferences use until slice 4 replaces them.

**Gates for every slice.** Frontend unit tests with coverage, typecheck, lint, and formatting; all web
tests; the rendered accessibility, contrast, and screenshot gate, which needs Docker; the Waves stories;
generated-contract checks; Tauri host tests; and the documentation check. The native Kannel lane also
runs at the end of 1 (D5), 2a (which moves the native window's actions), 2b, 3, and 5.

## The engine lane

Engine work runs beside the slices, and all of it waits for the owner's go-ahead. No slice is held up by
it except slice 3, by item 1.

| #   | Work                                                                                                                                 | When, relative to the slices                                             | State                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| 1   | **Empty-field check on softkeys.** A softkey can submit a form that OK refuses.                                                      | Before slice 3 closes; best before it starts                             | Built and merged as `C5-08` ([plan](BENCH_ENGINE_SOFTKEY_CHECK_PLAN.md)) |
| 2   | **Up and Down scroll the display**, so the focused item stays visible. A defect today, whatever the next item's answer.              | Any time; best before slice 3, which tests the keys. Must precede item 3 | Built and merged as `F2-04` ([plan](BENCH_ENGINE_DISPLAY_PLAN.md), Part A) |
| 3   | **A second, shorter display**, 20 columns by 6 rows, that Waves opens on. The 20 by 20 display stays as the engine's test reference. | After item 2 and slice 2b. Ships together with its host change           | Decided by the owner. [Planned](BENCH_ENGINE_DISPLAY_PLAN.md), Part B, as `F2-05`, eight steps |
| 4   | **Card title** (`C5-07`): one optional `title` field on the frame.                                                                   | Any time. The title bar appears once this and slice 3 are both in        | Built and merged as `C5-07` ([plan](BENCH_ENGINE_CARD_TITLE_PLAN.md)), engine only |
| 5   | **A failure code for an empty refusal**, so the native host keeps the refused field open and says why. Found while planning item 1. The ticket must also decide what Help and other authored actions that are not `accept` do while a refused draft is open, because keeping the field open in the native host brings that behaviour with it. Today on WASM the field stays open after any refusal and those actions are then refused too; on the native host they still run after an untouched empty field is refused, and are refused only while the user's own invalid draft is open. | Before item 3 ships | Needs its own small ticket and plan |

- **Why item 3 waits for 2b.** Today's handset is a fixed size, so a 6-row frame would leave most of it
  blank. Slice 2b sizes the handset from the frame. With a short display, the minimum display width also
  drops from 320 px to about 220 px, and the empty handset at startup must start at the new size. Slice
  2b keeps that width in one token, so that change is small.
- **Shared generated files.** Items 3 and 4 and slice 2b all regenerate contract files. Whoever lands
  second regenerates them. Nobody merges them by hand.
- **Screenshots.** Item 4 adds a bundled example, so Library screenshots change. Item 3 changes what a
  default capture looks like. Slice 1's check that decks never change must stay on the 20 by 20 display.

## How the work lands

**Recommendation: one branch and one pull request per slice, into `feat/waves-bench-ui`.**

CI runs on pull requests into any branch, but on pushes only to `main` (`ci.yml`,
`extended-quality.yml`). Commits made straight to the Bench branch would never be checked. A pull request
per slice also gives the design lead and the owner one thing to look at and one place to say yes.

1. Cut `feat/bench-1-foundations` from `feat/waves-bench-ui`; then `feat/bench-2a-bar`, and so on.
   Engine items use their own branches and the same target.
2. One commit per task, each leaving every gate green.
3. Open a draft pull request titled, for example, `feat(browser): Bench slice 1, foundations`. Its body
   lists what changed, which screenshots changed and why, and where the behaviour of each deleted test went.
4. Merge with a merge commit, not a squash, so each task can be found and reverted later.
5. At each slice boundary, merge `main` into `feat/waves-bench-ui` with a merge commit, before the next
   slice branch is cut. Do not rebase the Bench branch. The `test/waves-bombadil-ui` changes arrive this
   way.
6. After slice 5, one pull request takes Bench to `main`. Its last commit updates `README.md` and the
   marketing site, which still show the old interface.

**The owner takes or approves each step that leaves this machine:** pushing a branch, opening or merging
a pull request, starting the native lane, and the final merge to `main`. The Bench branch has not been
pushed yet. The native lane runs by itself only for pull requests into `main`, so on a slice it has to be
started by hand.

## What each slice needs first

| Slice | From the design lead                                                                                                                   | From the engine lane or the owner                       |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1     | Answers to D1 to D6 before the start. Final wording of status messages before its last task: task 5 produces the full list to fill in. | Approval of this plan and the slice 1 plan              |
| 2a    | Words for the route chip, both address prompts, the More menu, and "no bundled deck matches". Quiet and strong lines, if wanted (D6).  | —                                                       |
| 2b    | Words for the trace: stage states, failure reasons, captured links, and history.                                                       | The display decision, if it is ready. It does not block |
| 3     | The look of the softkey row and Options list. How a short display shows that there is more to read, if that is chosen.                 | Item 1 merged before it closes; item 2 if possible      |
| 4     | Tutorial deck text with its softkey action, the coach's three steps, Help text, and which group each example belongs to.               | —                                                       |
| 5     | Words for the panel menu and the separate window.                                                                                      | —                                                       |

## When you will see it

| When               | Who         | What                                                                                                                                                       |
| ------------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| During slice 1     | Design lead | New screenshots after tasks 4, 7, 8, 9, 13, and 14. Task 8 is the one to spend time on: every old screen at Night.                                         |
| End of each slice  | Design lead | The pull request's screenshots, checked against "done when". No screenshot is committed without approval.                                                  |
| **After slice 2b** | **Owner**   | **The first real look at Bench, running in the native app: bar, handset, and trace rail. It is also the moment to try the short display, if it is ready.** |
| After 3 and 4      | Owner       | Softkeys, Library, sheets, and the coach.                                                                                                                  |
| After slice 5      | Owner       | The whole thing, before it goes to `main`.                                                                                                                 |

Slice 1 will look half-finished on purpose: new colours and names on the old layout. Please do not judge
the design by it.

## Risks, and the step that reduces each

| Risk                                                                           | Step                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A regression hides while the tests themselves are rewritten.                   | Slice 1 starts with four tasks that change nothing in the app: the driver, the scripts, every web test in CI, and a pixel check that decks never change. Each pull request lists where deleted tests went.  |
| Moving state out of the page breaks a navigation race.                         | Slice 2a does this first, in its own commits, before the bar is redrawn. The native lane runs before it closes.                                                                                             |
| The branch drifts from `main`.                                                 | Merge `main` at every slice boundary.                                                                                                                                                                       |
| Handset sizing stutters or loops in the real app, unlike in Chromium.          | Slice 2b ends with a run on macOS and Linux before the owner sees it.                                                                                                                                       |
| A mistake in the saved-state change stops people from saving.                  | Slice 2b tests the upgrade with real old files, and tests that every setting survives a save.                                                                                                               |
| The softkey shortcuts are taken by a web view or a screen reader.              | Slice 3 starts by trying Alt+Left and Alt+Right in the native app and with VoiceOver.                                                                                                                       |
| The separate Tools window loses actions when the buttons it presses disappear. | Slice 2a gives it real actions; it does not wait for slice 5.                                                                                                                                               |
| Old screens look wrong at Night.                                               | Tried already in a throwaway copy: the deck, Library, Preferences, Welcome, failure, and tools screens pass the contrast check in both themes and in high contrast. The design lead still reviews each one. |
| The engine and the host disagree about the display.                            | Item 3 ships as one change with its host part, after 2b.                                                                                                                                                    |
