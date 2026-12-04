# Plan: FLI Hub UI polish (step 12, PC6)

Revision 3, 4 December 2026 (revision 2 re-reviewed: APPROVED WITH CHANGES (1), the 12.10 proof, applied here). Author: fli-platform-00 (FLI Hub lead). Branch: `hub-mvp-draft` (local only).
Revision 1 was reviewed by the plan-reviewer agent: APPROVED WITH CHANGES (13), 5 blocking. All 13 changes and the
reviewer's rulings are applied here; the review and rulings are recorded in `audit-log/2026-12-04.md`.

## Why, and what Lewis approved

Lewis watched the FLI Hub demo on 3 December and marked it "needs changes": "looks too simple at not any close to
the current UI feel i get from my favourite apps, i need something on par with all UI laws rules accpeted best
practices and that oes for sizing, colours/contrast spacing everuthing".

The audit (`docs/ui-polish/audit.json`, `summary.json`, commit `fb3cbcf`) measured 14 gaps. The proposal had two
files, both copied into the repo before 12.0 (see 12.P):
- `C:\Users\LewisCox\dev\ui-polish-2026-12-04\fli-hub.html`: gap list, before and after mockups, tokens;
- `C:\Users\LewisCox\dev\ui-polish-2026-12-04\index.html`: the H1 to H5 decisions Lewis answered.

**Lewis's approval, 4 December about 12:05, relayed by claude-config-eb, word for word:** "UI looks good forFLI
hub", then, asked to confirm all five, "Yes, all recommended (Recommended)". That is:
- **H1 (a):** all of it, as mocked.
- **H2 (a):** body text 14/20.
- **H3 (a):** access-group IDs on the admin page only.
- **H4 (a):** Ask Rapid RAG as a white card below the tools.
- **H5 (a):** system UI fonts; nothing to download.

## Precedence

The mockups are the visual target. The UI rules (R1 to R12, `docs/ui-rules.md`), WCAG 2.2 AA and the token table
below win over the mockup. These known deviations are applied without a stop (reviewer ruling):
- tile, card, filter-chip and suggestion-chip borders use `--edge` (#6B7B8C), not the mockup's #E2E6EA, for 3:1 (R2);
- the Ask focus ring on the white card uses `--link` (#006B6F), not the blue ring (R2);
- suggestion chips are 14 px, not 13 px (type ramp);
- the kbd hint and the announcement tag use an 8 px radius, not 4 px (radius scale);
- bar buttons stay 40 px at phone width (the mockup's own value), so controls are at least 40 px and buttons and
  form fields at least 44 px (reviewer ruling).
Only a newly found conflict between a mockup detail and a UI rule or WCAG 2.2 AA stops the build.

## Scope

In scope:
- `public/styles.css`, `public/index.html`, `public/app.js`, `public/bar-demo.html`;
- `public/bar.js`: type, radius, state and font tokens; the avatar becomes 40 by 40 px and the kbd hint 12/16. The bar
  height stays 52 px, and the logo and its tests stay as they are;
- `content/announcements.md` (the "greyed tools" wording);
- `scripts/ui_check.py`, `scripts/verify/ui-rules.mjs` and its two fixtures;
- `docs/ui-polish/audit.py`, `docs/ui-polish/summarise.mjs`, `docs/ui-polish/proposal/`, `docs/ui-polish/after/`;
- the spec amendment (PC6) as draft 6, after D1;
- superseded notes in `docs/plan-fli-hub-mvp.md`;
- evidence (`docs/evidence/ui-polish.md`) and `audit-log/`.

Out of scope: the server, registry, auth, health, infra, the tool marks (F7: `.mk` and the bar's app marks), Rapid
PM, any push or merge, anything live in Azure, any new dependency or font file (H5).

## PC6 and decision D1: spec wording the approved look changes

The approved look changes four places in `docs/spec-fli-platform.md`. The reviewer ruled that H1, H3 and H5 cover the
substance, but changing acceptance-criterion wording is Lewis's call, so it was decision D1.

**D1 answered by Lewis, 4 December about 12:25, relayed by claude-config-eb, word for word: "Yes, exactly as worded
(Recommended)"**, given to the four line changes below (option (a)). Recorded as spec draft 6 before 12.0.

1. Line 137, catalogue: "Each card shows ... and the access role it needs." Becomes: the access role is shown on the
   admin page (Tool registry), not on cards (H3).
2. Line 138 and AC2 (line 312): "greyed out with Request access". Becomes: "marked **No access**, with a Request
   access link to the owner". The class `locked` stays.
3. AC4 (line 323): "Tools with `source: none` show their registry status with the label 'not monitored'."
   Becomes: "show their registry status only".
4. Line 248: "Type: Inter, self-hosted, following FLI Time's decision of 2026-11-30." Becomes: "Type: the system UI
   font (Segoe UI on Windows, San Francisco on Mac); nothing to download (Lewis H5, 2026-12-04)."

Recorded as spec draft 6 in the status line (line 5), citing Lewis's D1 answer, in its own docs commit (done in 12.P).

## Target tokens

| Token | Values | Rule or source |
|---|---|---|
| Type | 12/16, 14/20, 16/24, 20/28, 24/32, 32/40 px only. Body 14/20. Page title 32/40 (24/32 at 600 px and below). Section 20/28 semibold. Card title 16/24 semibold. Labels at least 12/16. | H2; Fluent 2 type ramp; Material 3 type scale |
| Font | `"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`; no Inter anywhere | H5; gap 11 |
| Spacing | 4, 8, 12, 16, 24, 32, 48 only; 24 card padding, 32 between sections, 48 page side margin at desktop | R1; gap 7 |
| Targets | Buttons and form fields 40 px tall at desktop and 44 px at 600 px and below; Ask field and button 48 px at 600 px and below; every control at least 40 px at 390 px; phone tool rows 64 px | R3; WCAG 2.5.8; Apple HIG; Fluent; Material |
| Radii | 8 px controls, 12 px cards, 999 px chips, 50% avatar; `var(--x)` must resolve to one of these | gap 8 |
| Elevation | `--e1` rest, `--e2` hover; hover adds an 8% navy layer on tiles | gap 8; Material 3 state layers |
| Colour | FLI palette unchanged; navy filled button for the one primary action | Lewis 2026-12-02; R6 |

## Layout at 600 px and below (All tools and Search)

Each tool is one 64 px row: 40 px mark, name (16/24), one status line (12/16), and the row's action button (Open,
Download or Request access) at the right, 44 px tall. Summary and owner are hidden at this width. "Detail one tap
away" means the action button itself; there is no extra detail view. The arrow-key handlers on `#catGrid` and
`#searchResults` (R5) move between the row action buttons as they do between card actions today.

## How the CHECKs are run

- Static CHECKs run directly.
- Browser CHECKs (`ui_check.py`, the audit) are run by the builder, each under a MEDIUM queue row in
  `HW-BOOKING.md` that waits while an EXCLUSIVE lock is held (Lewis's interim rule: no `.hw-lock` for functional
  runs). At the gate an independent reviewer re-runs them under its own booking (Lewis's D1 precedent,
  `docs/evidence/gate-step10.md`).
- `ui_check.py` runs with `python -I` (system Python with Playwright, as in step 11).
- The audit runs with the narrated-demo-video venv's Python, which has Playwright:
  `C:\Users\LewisCox\AppData\Local\narrated-demo-video\venv\Scripts\python.exe -I docs/ui-polish/audit.py --label <label>`.
  It writes screenshots to `docs/ui-polish/<label>/` and data to `docs/ui-polish/audit-<label>.json`. Then
  `node docs/ui-polish/summarise.mjs docs/ui-polish/audit-<label>.json --line` prints the polish line and writes
  nothing. `summary.json`, `audit.json` and `before/` from `fb3cbcf` stay untouched.
  Note (4 December, gate 12.9 round 3; a ruling under Lewis's standing rule, `bee0f25`): at the gate the reviewer
  runs the audit with the system Python and `--booked-row <n>` inside a row the lead books, so nothing outside the
  repo is imported or written; the measurement is unchanged (round 3's `gate2` line equals the builder's `after2`).
- "Red" means run before the change and must match the red EXPECT; "green" means run after and must match.
- Every step adds an entry to `audit-log/2026-12-04.md` (or that day's file).

## The polish line (defined once, used in 12.2 and 12.7)

`summarise.mjs <file> --line` prints exactly one line:

`polish: sizes {A}; under12 B; body C; line pairs off-ramp D; h2 {E}; contrast fails F; focus problems G; under24 H; controls under40 at 390 I; buttons and fields under44 at 390 J; tiles fill K%; last tool bottom at 390 L; all tools item at 390 M; card padding N; section gap O; desktop side P; not-monitored Q; group IDs R; widgets S; radii T; under14 U%`

- `sizes`: the distinct font sizes of visible text in px, sorted, comma-separated, no spaces, no counts. SVG `text`
  glyphs, `.mk` and the bar's app marks are excluded (F7).
- `under12`: visible text elements under 12 px. `under14`: share under 14 px, for information only (reviewer ruling).
- `body`: the `body` element's computed font-size and line-height, as `14/20`.
- `line pairs off-ramp`: text elements whose size and line-height pair is not one of 12/16, 14/20, 16/24, 20/28,
  24/32, 32/40, excluding single-line controls with `line-height: normal` inherited from the UA (counted as 0 only if
  their size is on the ramp).
- `h2`: the distinct set of font sizes of visible `h2` elements inside `main`.
- `contrast fails`, `focus problems`, `under24`: as in the audit (WCAG 1.4.3, 2.4.7, 2.5.8).
- `controls under40 at 390`: visible interactive elements at 390 px under 40 px tall; for an input wrapped in a
  label the measured target is the label box (reviewer ruling); inline links in text are excluded (2.5.8 inline).
- `buttons and fields under44 at 390`: `.btn`, `input`, `select`, `textarea` and the switch label at 390 px under
  44 px tall (Ask field and button: under 48).
- `tiles fill`: the horizontal union of the home tile rects divided by the `.wrap` content width, at 1440 px.
- `last tool bottom at 390`: the bottom edge (px from the top of the page) of the last home tool at 390 px.
- `all tools item at 390`: the tallest All tools item at 390 px.
- `card padding`, `section gap`, `desktop side`: the computed padding of `.tile`, the gap between the main sections
  on Home, and the left padding of `main .wrap` at 1440 px.
- `not-monitored`: visible text matching `not monitored`. `group IDs`: visible text matching
  `\bHub\.[A-Za-z]+\.User\b` on Home, All tools and Search. `widgets`: visible "Coming in Phase 2" cards.
- `radii`: distinct non-zero `border-radius` values in use, excluding `.mk` and the bar's app marks.

## Steps

### 12.P Prepare (docs only, before 12.0)

Copy `fli-hub.html`, `fli-hub\*.png` and the H1 to H5 block of `index.html` (FLI Hub section only, as
`decisions-h1-h5.html`) into `docs/ui-polish/proposal/`. Add dated "superseded by plan-ui-polish.md step 12" notes
beside `docs/plan-fli-hub-mvp.md` lines 432, 576 and 596. Commit the plan, the proposal copy and the notes. Then, in a
separate docs commit, amend `docs/spec-fli-platform.md` as PC6 (draft 6, citing D1).
- CHECK `git grep -n "Draft 6, 2026-12-04" -- docs/spec-fli-platform.md`. EXPECT `(?m)Draft 6, 2026-12-04`.
- CHECK `git ls-files docs/plan-ui-polish.md docs/ui-polish/proposal`. EXPECT
  `(?m)^docs/ui-polish/proposal/fli-hub\.html$` and `(?m)^docs/plan-ui-polish\.md$`.

### 12.0 Baseline (no change)

- CHECK `node --test`. EXPECT `(?m)^ℹ pass 60$`.
- CHECK `node scripts/verify.mjs ui-rules`. EXPECT
  `(?m)^ui-rules: spacing 0 off-scale \((\d{2,}) declarations\); nesting ok \(([4-9]|\d{2,}) pairs\); motion ok \(([1-9]\d*) transitions\); em dashes 0; dash placeholders 0; us spellings 0$`.
- CHECK `python -I scripts/ui_check.py --principal Hub.PipeLearn.User`. EXPECT
  `(?m)^pipelearn available; 9 greyed with mailto request-access; admin hidden; bar ok; bar.js served; ctrl-k opens search; announcements shown; ask maxlength 1000; ask warning shown; ask href ok; not-monitored label ok; 0 failures$`.
- CHECK `python -I scripts/ui_check.py --principal Hub.Admin,Hub.RapidCGA.User,Hub.RotateCoordinates.User`. EXPECT
  `(?m)^admin visible; health and schema shown; cga v3\.0\.1 link ok; rotate link ok; 0 failures$`.
- CHECK `python -I scripts/ui_check.py --a11y`. EXPECT `(?m)^8 view-widths; 0 failures$`.
- CHECK `python -I scripts/ui_check.py --icons`. EXPECT `(?m)^icons: 10 marks checked; 0 failures$`.
- CHECK `python -I scripts/ui_check.py --rules`. EXPECT
  `(?m)^rules: (1[4-9]|[2-9]\d) view-widths; targets ok \((\d{2,}) elements\); one primary \((1[4-9]|[2-9]\d) views\); boundaries ok \((9|[1-9]\d+) pairs\); states ok \(22 classes\); arrows ok \(4 lists\); escape ok \(2 popovers\); no reflow \(3 lists\); times ok \(([1-9]\d*) times\); skeleton empty error ok \(([7-9]|[1-9]\d+) cases\); 0 failures$`.

### 12.1 Harness: new static tokens, red first (harness-only commit)

Add three tokens to `scripts/verify/ui-rules.mjs`, after `us spellings`, over `styles.css`, the CSS strings in
`bar.js` and the `<style>` in `bar-demo.html`. As today, each prints only its passing form, otherwise
`FAIL <name>`:
- `type ramp 0 off-ramp (N declarations)`: every `font-size`, and the size inside every `font` shorthand, is one of
  12, 14, 16, 20, 24, 32 px; `inherit` is allowed; any other non-px value fails.
- `radii 0 off-scale (N declarations)`: every `border-radius` is 8 px, 12 px, 999 px or 50%; a `var(--x)` value is
  resolved to its `:root` definition, which must itself be on the scale. Tool-mark rules (`.mk`, the bar's app
  marks) are exempt (F7).
- `font stack ok`: no `font-family` in the three sources names Inter. Exempt: the monospace `code` stack and the
  SVG attribute in the bar's tool marks (`bar.js` mark function, F7).

Add matching bad lines to `test/verify-fixtures/ui-rules-bad.css` (an off-ramp size, a `font` shorthand with an
off-ramp size, a 4 px radius, a `var()` radius resolving to 6 px, and an Inter font stack).

- Red. CHECK `node scripts/verify.mjs ui-rules`. EXPECT
  `(?m)^ui-rules: spacing 0 off-scale \(\d{2,} declarations\); nesting ok \(([4-9]|\d{2,}) pairs\); motion ok \([1-9]\d* transitions\); em dashes 0; dash placeholders 0; us spellings 0; FAIL type ramp; FAIL radii; FAIL font stack$`.
  (Baseline sources: off-ramp sizes 11, 11.5, 13, 13.5, 15, 17, 22 and 30 px; radii 4 and 6 px; Inter in
  `styles.css`, `bar.js` and `bar-demo.html`.)
- Fixture. CHECK `node scripts/verify.mjs ui-rules test/verify-fixtures/ui-rules-bad.css scripts/verify/fixtures/ui-rules-bad.mjs`.
  EXPECT `(?m)^ui-rules: FAIL spacing; FAIL nesting; FAIL motion; FAIL em dashes; FAIL dash placeholders; FAIL us spellings; FAIL type ramp; FAIL radii; FAIL font stack$`.
- CHECK `node --test`. EXPECT `(?m)^ℹ pass (6\d|[7-9]\d|\d{3,})$`.

### 12.2 Harness: audit, summarise and ui_check, red first (harness-only commit)

1. `docs/ui-polish/audit.py` takes `--label <name>` (used here: `before2` and `after`) and refuses the label `before`, so the
   committed `before/` folder cannot be overwritten. It records everything the polish line needs.
   `summarise.mjs` takes the file as its argument; `--line` prints the polish line and writes nothing.
2. `scripts/ui_check.py`:
   - `--principal` check 2: the card keeps the `locked` class and one mailto link to its owner; the link's visible
     text is exactly "Request access" (accessible name "Request access (email owner) for <tool>"); a visible "No
     access" chip is present; and the locked card's computed background equals an available card's (gap 9). Token
     `9 locked with mailto request-access`.
   - check 11 inverts: tools with no health source show their status label and no "not monitored" text. Token
     `unmonitored shows status only`.
   - new check in `user_tokens`: no `Hub.*.User` text on Home, All tools or Search. Token `group IDs admin-only`.
   - new check in `admin_tokens`: the admin table shows every tool's `Hub.*.User` role (positive control). Token
     `group IDs on admin`.
   - `--rules`: RINGS "ring on navy card" (`#askInput`) is renamed "ring on ask card"; BOUNDARIES unchanged.
     `STATE_CLASSES` stays at 22: the switch is the native `#catMine` checkbox, restyled. A new interactive class
     would mean amending this plan first.
- Red. CHECK `python -I scripts/ui_check.py --principal Hub.PipeLearn.User`. EXPECT
  `(?m)^pipelearn available; 9 locked with mailto request-access FAIL; admin hidden; bar ok; bar\.js served; ctrl-k opens search; announcements shown; ask maxlength 1000; ask warning shown; ask href ok; unmonitored shows status only FAIL; group IDs admin-only FAIL; 3 failures$`.
- Positive control already true. CHECK `python -I scripts/ui_check.py --principal Hub.Admin,Hub.RapidCGA.User,Hub.RotateCoordinates.User`.
  EXPECT `(?m)^admin visible; health and schema shown; cga v3\.0\.1 link ok; rotate link ok; group IDs on admin; 0 failures$`.
- Baseline polish line. CHECK the audit with `--label before2`, then `summarise.mjs docs/ui-polish/audit-before2.json --line`.
  EXPECT
  `(?m)^polish: sizes \{[\d.,]*(11|13|15|30)[\d.,]*\}; under12 [1-9]\d*; body 15/22\.5; line pairs off-ramp [1-9]\d*; h2 \{16\}; contrast fails 0; focus problems 0; under24 0; controls under40 at 390 [1-9]\d*; buttons and fields under44 at 390 [1-9]\d*; tiles fill ([1-6]\d)%; last tool bottom at 390 ([89]\d\d|\d{4,}); all tools item at 390 (6[5-9]|[7-9]\d|\d{3,}); card padding 16; section gap \d+; desktop side \d+; not-monitored [1-9]\d*; group IDs [1-9]\d*; widgets 4; radii ([5-9]|\d{2,}); under14 \d+%$`.
- CHECK `node --test`. EXPECT `(?m)^ℹ pass (6\d|[7-9]\d|\d{3,})$`.

### 12.3 Tokens, type and font (look-only commit)

`styles.css`, `bar.js`, `bar-demo.html`: the type ramp, radii, elevations, state layer and font stack; body 14/20;
labels at least 12/16; avatar 40 by 40; kbd 12/16. UI rules R1, R2, R4, R7; gaps 1, 2, 8, 11, 12, 14.
- CHECK `node scripts/verify.mjs ui-rules`. EXPECT
  `(?m)^ui-rules: spacing 0 off-scale \((\d{2,}) declarations\); nesting ok \(([4-9]|\d{2,}) pairs\); motion ok \(([1-9]\d*) transitions\); em dashes 0; dash placeholders 0; us spellings 0; type ramp 0 off-ramp \((\d{2,}) declarations\); radii 0 off-scale \((\d{2,}) declarations\); font stack ok$`.
- CHECK `node --test`. EXPECT `(?m)^ℹ pass (6\d|[7-9]\d|\d{3,})$` (the bar logo tests still pass).
- CHECK `python -I scripts/ui_check.py --a11y`. EXPECT `(?m)^8 view-widths; 0 failures$`.

### 12.4 and 12.5 Home, All tools and Search (behaviour and copy commit)

Home (`index.html`, `app.js`, `styles.css`): one tile grid of your tools, category as a label on each tile, 4 across
at 1440; each tile one link with a 48 px mark, 16/24 name, 14/20 summary, status chip and a visual action label
(no nested control); page header with a count line; "Ask Rapid RAG" as a white card after the tiles, beside
Announcements; the four Phase 2 widgets as one dashed line. R1, R6 (the Ask button stays the only primary), R8,
R11; H4; gaps 3, 4, 5, 7, 10.

All tools and Search (`app.js`, `styles.css`): locked cards white with a "No access" chip and a "Request access"
button; one owner meta line; no access-group ID; no "not monitored"; category chips with counts; "Only tools I can
use" as a switch drawn on the native `#catMine` checkbox (`role="switch"`, 3:1 boundary, label box at least 40 px).
`content/announcements.md` line 11: "greyed tools" becomes "tools marked No access". The `app.js` status comment is
updated. R2, R3, R4; H3; PC6 items 1 to 3; gaps 9, 10, 14.
- CHECK `node scripts/verify.mjs ui-rules`. EXPECT the 12.3 line.
- CHECK `python -I scripts/ui_check.py --principal Hub.PipeLearn.User`. EXPECT
  `(?m)^pipelearn available; 9 locked with mailto request-access; admin hidden; bar ok; bar\.js served; ctrl-k opens search; announcements shown; ask maxlength 1000; ask warning shown; ask href ok; unmonitored shows status only; group IDs admin-only; 0 failures$`.
- CHECK `python -I scripts/ui_check.py --rules`. EXPECT the 12.0 `--rules` line.

### 12.6 Phone and target sizes (phone commit)

`styles.css`: the 600 px layout above; buttons and fields 40 px at desktop and 44 px at 600 px and below; Ask field
and button 48 px at 600 px and below. R3, R5; gaps 6, 13.
- CHECK `node scripts/verify.mjs ui-rules`. EXPECT the 12.3 line.
- CHECK `python -I scripts/ui_check.py --rules`. EXPECT the 12.0 `--rules` line (arrows ok (4 lists) still holds).
- CHECK `python -I scripts/ui_check.py --a11y`. EXPECT `(?m)^8 view-widths; 0 failures$`.

### 12.7 Re-measure the 14 gaps and the minimums (browser)

- CHECK the audit with `--label after`, then `summarise.mjs docs/ui-polish/audit-after.json --line`. EXPECT
  `(?m)^polish: sizes \{(12|14|16|20|24|32)(,(12|14|16|20|24|32))*\}; under12 0; body 14/20; line pairs off-ramp 0; h2 \{20\}; contrast fails 0; focus problems 0; under24 0; controls under40 at 390 0; buttons and fields under44 at 390 0; tiles fill (9\d|100)%; last tool bottom at 390 ([1-7]\d\d|8[0-3]\d|84[0-4]); all tools item at 390 ([1-5]\d|6[0-4]); card padding 24; section gap 32; desktop side 48; not-monitored 0; group IDs 0; widgets 0; radii [1-4]; under14 \d+%$`.

| Gap | Proved by |
|---|---|
| 1 type scale | `sizes {…}` on the ramp; 12.3 `type ramp 0 off-ramp` |
| 2 reading size | `body 14/20`, `under12 0` (`under14` information only) |
| 3 hierarchy | `h2 {20}` |
| 4 layout balance | `tiles fill` at least 90% |
| 5 what leads the page | `last tool bottom at 390` at most 844 (all your tools on the first phone screen) |
| 6 target size | `controls under40 at 390 0`, `buttons and fields under44 at 390 0`, `under24 0` |
| 7 separation | `card padding 24; section gap 32; desktop side 48` |
| 8 surfaces | `radii` at most 4; 12.3 `radii 0 off-scale` |
| 9 locked look | 12.4 `9 locked with mailto request-access` (white background, No access chip, label) |
| 10 repeated detail | `not-monitored 0; group IDs 0; widgets 0`; `group IDs admin-only` and `group IDs on admin` |
| 11 typeface | 12.3 `font stack ok` |
| 12 small labels | `under12 0` |
| 13 phone density | `all tools item at 390` at most 64 |
| 14 button line height | `line pairs off-ramp 0` |

### 12.8 Full checks and evidence (evidence commit)

- CHECK `node --test`. EXPECT `(?m)^ℹ pass (6\d|[7-9]\d|\d{3,})$`.
- CHECK `node scripts/verify.mjs ui-rules`. EXPECT the 12.3 line.
- CHECK `node scripts/check-commit-guard.mjs --all`. EXPECT `(?m)^guard: \d+ files scanned; denylist: (none|\d+ names); 0 findings$`.
- CHECK `node scripts/verify.mjs step0`. EXPECT `(?m)^step0: hooksPath ok; deny-test refused; tree clean$`.
- CHECK `python -I scripts/ui_check.py --principal Hub.PipeLearn.User`. EXPECT the 12.4 line.
- CHECK `python -I scripts/ui_check.py --principal Hub.Admin,Hub.RapidCGA.User,Hub.RotateCoordinates.User`. EXPECT
  `(?m)^admin visible; health and schema shown; cga v3\.0\.1 link ok; rotate link ok; group IDs on admin; 0 failures$`.
- CHECK `python -I scripts/ui_check.py --a11y`. EXPECT `(?m)^8 view-widths; 0 failures$`.
- CHECK `python -I scripts/ui_check.py --icons`. EXPECT `(?m)^icons: 10 marks checked; 0 failures$`.
- CHECK `python -I scripts/ui_check.py --rules`. EXPECT the 12.0 `--rules` line.
- Evidence: `docs/ui-polish/after/` (from 12.7) and `docs/evidence/ui-polish.md` with every CHECK's output, the
  before and after polish lines, the deviations list from Precedence, and the rulings.

### 12.9 Gate

The plan-reviewer agent gates the branch against this plan, re-running the browser CHECKs under its own booking.
Merge to `main` only after the gate passes and Lewis approves the merge in his own words. No push.

### 12.10 Demo re-record (MANUAL, after the gate; owner: the builder)

Re-record the silent demo with `demo/record_demo.py` (unchanged shot list). Nothing is sent outside without Lewis's OK.
- CHECK `C:/Users/LewisCox/AppData/Local/narrated-demo-video/venv/Scripts/python.exe -u demo/record_demo.py` (the skill
  venv's Python, as `record_demo.py` line 7 says; it prints `VIDEO <path>` to stdout). EXPECT
  `(?m)VIDEO .*fli-hub-demo\.mp4$`.
- Evidence: `demo/` is gitignored in full, so copy the raw `VIDEO` line and the stream listing from the bundled
  imageio-ffmpeg (`<ffmpeg> -hide_banner -i demo/out/fli-hub-demo.mp4`, its Duration and Stream lines) into
  `docs/evidence/ui-polish.md` and commit it there.
- Review page: `demo/out/review.html` is a static page that loads `fli-hub-demo.mp4` by name and lists the unchanged
  shot captions, so it needs no rebuild; if any caption or timing changes, edit its caption table by hand to match
  `SHOTS` in `record_demo.py`.

## Commits

In order: 12.P (plan, proposal copy, superseded notes), then spec draft 6 (docs); 12.1 harness; 12.2 harness;
12.3 look-only; 12.4 and 12.5 behaviour and copy; 12.6 phone; 12.8 evidence. Each cites its UI rules and gaps, and
uses a scoped `git add`.

## Stop conditions

Stop and report to the coordinator (for Lewis) on any of these:
- a newly found mockup detail that would fail a UI rule or WCAG 2.2 AA (the known deviations under Precedence do not
  stop);
- any regression in text contrast, focus visibility or the 24 px minimum;
- any CHECK that misses its EXPECT, or a red step that does not fail as written;
- a change needed outside the scope list, a new interactive class, a new dependency or a font file;
- anything touching Rapid PM, a push, a merge, or anything live in Azure.

## Rulings I expect to make (non-governed), listed in the report

Selector and class names; exact chip colours within the FLI palette that meet 4.5:1; how the switch is drawn while
it stays a native checkbox.
