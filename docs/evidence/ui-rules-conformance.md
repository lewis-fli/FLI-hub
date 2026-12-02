# UI rules conformance (plan step 11, PC4): evidence

**Rules:** [docs/ui-rules.md](../ui-rules.md), R1 to R12.

**Approval:** Lewis, 2026-12-02: "Approve, new neutral grey", then "PC4 rev 3: build".

Every browser run was booked through `hw_lock.run_booked` (SHARED-SENSITIVE). The lock was released each time,
with 0 leftovers. Em-dash findings are recorded as file:line only, never as the character.

## 11.1 Harness, red on the unchanged UI (UI as at 01c8240)

### Static: `node scripts/verify.mjs ui-rules` (exit 1)

```
ui-rules: FAIL spacing; FAIL nesting; FAIL motion; FAIL em dashes; FAIL dash placeholders; us spellings 0
```

| Token | Finding |
|---|---|
| spacing | **68** off-scale declarations: 52 in `public/styles.css`, 12 in the `public/bar.js` CSS, 4 in `public/bar-demo.html` (counted from the output; matches the reviewer's hand count). The full list is in the command output, as file:line, selector and declaration. |
| nesting | 2 broken pairs: `.tile` gap 12 is not below `.tiles` gap 12, and `.tc` padding 16 is not below `.cat-grid` gap 14. The other 5 pairs pass. |
| motion | `public/styles.css:164` `.nav` animates `visibility`; the drawer base has no ease-in; the drawer open rule `body.nav-open .nav` has no ease-out. |
| em dashes | 3: `docs/change-list-entra-dns.md:109`, `docs/evidence/hub-mvp-build-report.md:33`, `docs/evidence/step9-part1.md:55`. |
| dash placeholders | 6: `public/app.js:23, 182, 186`; `public/index.html:124, 125, 126`. |
| us spellings | **Green** on the unchanged UI. The fault-injection proof is the negative fixture below, which fails on its two planted US spellings (`color`, `gray`). |

### Static negative fixture (exit 1, EXPECT met)

`node scripts/verify.mjs ui-rules test/verify-fixtures/ui-rules-bad.css scripts/verify/fixtures/ui-rules-bad.mjs`

```
ui-rules: FAIL spacing; FAIL nesting; FAIL motion; FAIL em dashes; FAIL dash placeholders; FAIL us spellings
```

The fixture module is at `scripts/verify/fixtures/`, not `test/verify-fixtures/`. Builder ruling: `node --test`
treats every `.mjs` under `test/` as a test file, and would count the fixture as a passing test, inflating the
suite to 57.

### Browser: `python -I scripts/ui_check.py --rules` (booked row 118, 09:30; exit 1)

```
rules: 14 view-widths; targets FAIL; one primary FAIL; boundaries FAIL; states FAIL; arrows FAIL; escape FAIL; no reflow FAIL; times FAIL; skeleton empty error FAIL; 9 failures
```

Detail is in the log (`test-output/ui_check.log`). In summary:

| Token | Red on the unchanged UI |
|---|---|
| targets | `#catMine` is 13 × 13 on All tools (both principals, both widths). The Home "Request access (email owner)" link is 168 × 17. |
| one primary | Home: 0 `.btn-primary`, with the Ask button and 3 chips filled. All tools: the PipeLearn "Open" is primary, and the ghost "Request access" links read as filled. |
| boundaries | Field and select borders `#8A99A8`: 2.74:1 (lower side, against `#F6F8FA`). `.btn-ghost` `#B9C6D3`: 1.56:1. Also the `.chip` and bar-search borders, the `.tile` edge, and the ring on the navy card. |
| states | Missing `:active` on all 22 classes; missing hover or disabled on many (for example `.btn`, `.seg button`, `.field input`, `#catMine`). |
| arrows | ArrowRight leaves focus at index 0 in all 4 lists. |
| escape | Both popovers close, but focus doesn't return to their button. |
| no reflow | `#toolGroups`, `#catGrid` and `#searchResults` are rebuilt when health arrives, and the focused tile is lost. |
| times | Every `<time>` is absolute ("1 Dec 2026", "30 Sep 2026") with no `title`. |
| skeleton empty error | No `aria-busy` or skeletons while `/api/tools` loads. Errors say "Something went wrong loading the Hub" without naming what to check. Empty states don't say why. |

### Existing CHECKs on the unchanged UI, with the harness in place (booked row 121, 09:31)

| CHECK | Output | EXPECT met |
|---|---|---|
| `--principal Hub.PipeLearn.User` | `pipelearn available; 9 greyed with mailto request-access; admin hidden; bar ok; bar.js served; ctrl-k opens search; announcements shown; ask maxlength 1000; ask warning shown; ask href ok; not-monitored label ok; 0 failures` | yes |
| `--principal Hub.Admin,Hub.RapidCGA.User,Hub.RotateCoordinates.User` | `admin visible; health and schema shown; cga v3.0.1 link ok; rotate link ok; 0 failures` | yes |
| `--a11y` | `8 view-widths; 0 failures` | yes |
| `--icons` | `icons: 10 marks checked; 0 failures` | yes |
| `node --test` | `tests 56, pass 56, fail 0` (after the fixture move) | yes |

## 11.2 R10 harness assertion: the named exemption (booked row 122, 09:41)

`scripts/ui_check.py` admin check: the "published" text must be `v… · published ` followed by a
`<time datetime="YYYY-MM-DD">` with relative text and the absolute date in `title`. The EXPECT string is
unchanged. On the unchanged UI:

```
admin visible; health and schema shown; cga v3.0.1 link ok FAIL; rotate link ok FAIL; 2 failures
```

These are exactly the two failures the plan names, which proves the new assertion catches the old absolute
format. The window closes with the R10 UI commit, the first commit of 11.3.

## 11.3 UI commits

| # | Rule(s) | Change | Proof (booked) |
|---|---|---|---|
| 1 | R10 (closes the 11.2 exemption) | `relDate` and `relTime` in `app.js`: "published" dates, announcement dates and admin health times show relative text in `<time datetime>` with the absolute value in `title`. The admin "Health checked" placeholder reads "Not checked yet". | Row 124: both `--principal` CHECKs, `--a11y` and `--icons` meet their EXPECTs (the admin one is green again). `--rules`: `times ok (46 times)`, and the other tokens are still red, as expected. |
| 2 | R8, R11, R12 (placeholders) | **R8:** health updates only the `[data-status]` nodes in place (`updateStatuses`). **R11:** skeletons with `aria-busy` for tiles, cards, announcements, admin stats and the admin table. Every error names its endpoint and what to check (sign-in, network, `/healthz`). A failed announcements request shows an error, not an empty list. Every empty state says what would appear and why. Non-admins get no registry rows, not even skeletons. **R12:** the 6 dash placeholders become words or skeletons. | Row 126 found a regression: the PipeLearn-only `--principal` CHECK failed "admin hidden" (`rows 3`, the skeleton rows). It was fixed in the same commit and re-run at row 127: both `--principal` CHECKs, `--a11y` and `--icons` meet their EXPECTs; `--rules` gives `no reflow (3 lists)`, `times ok (46 times)` and `skeleton empty error ok (7 cases)`; static `dash placeholders 0`; `node --test` 56/56. |
| 3 | R12 (em dashes) | The 3 em-dash table cells become "none", a typographic change with no other edits to those records. | Static `em dashes 0`; `verify changelist` still meets its EXPECT. |
| 4 | R1, R2, R3, R4, R5, R6, R7 | **R1:** every spacing value snapped to the 4/8 scale (`styles.css`, `bar.js` CSS, `bar-demo.html`) with nesting held. **R2:** the new neutral grey `--edge` `#6B7B8C` for field, select, toggle, ghost and tile borders; `#8DA0B5` for chip and bar-search borders on navy; a light focus ring inside the navy Ask card. **R3:** `#catMine` 24 × 24 and links at least 24 px. **R4:** hover, active and disabled rules on all 22 classes. **R5:** arrow keys in 4 lists; Escape returns focus to its popover button. **R6:** the Ask button is `.btn-primary` (kept blue); card actions are outline buttons; ghost buttons and chips are transparent at rest. **R7:** the drawer animates transform only, 200 ms ease-in closing and 250 ms ease-out opening, and `visibility` switches through `.nav-closing` (hidden at once under reduced motion). | Static: `ui-rules: spacing 0 off-scale (123 declarations); nesting ok (7 pairs); motion ok (2 transitions); em dashes 0; dash placeholders 0; us spellings 0`. Row 132: both `--principal` CHECKs, `--a11y` and `--icons` meet their EXPECTs. Row 134 (after the harness fix below): `--rules` all green (next section). |

**Harness fix (`d2dc312`, before the R1 to R7 commit).** The `--rules` arrows token treated "Enter opens" as a
network request, popup or URL change. A `mailto:` request-access link does none of these, so Enter on it looked
like a failure even though the link was activated. The check now records the link's activation (the click that
Enter fires) and prevents the hand-off to the mail client. This is a ruling (11-5).

**Gate round 1 fix (narrowed).** The gate review found that d2dc312 accepted a recorded activation for every
link, which is looser than the plan's proof for launch links. The fix:
- Activation now counts only for `mailto:` links.
- Launch links must show a popup, an external request or a URL change.
- The red proof used a temporary worktree (never committed) whose `app.js` cancelled Enter on the home tiles.
  Booked row 138, exit 1:

  ```
  rules: 14 view-widths; targets ok (238 elements); one primary (14 views); boundaries ok (11 pairs); states ok (22 classes); arrows FAIL; escape ok (2 popovers); no reflow (3 lists); times ok (46 times); skeleton empty error ok (7 cases); 1 failures
  FAIL [arrows] home tiles: Enter did not open 'https://example.invalid/downloads/rapid-cga'
  ```

- The worktree was then removed, and the real repo was re-run green at booked row 139, exit 0:

  ```
  rules: 14 view-widths; targets ok (238 elements); one primary (14 views); boundaries ok (11 pairs); states ok (22 classes); arrows ok (4 lists); escape ok (2 popovers); no reflow (3 lists); times ok (46 times); skeleton empty error ok (7 cases); 0 failures
  ```

## Final results, step 11 (UI at `85f34c9`)

| CHECK | Output | EXPECT met |
|---|---|---|
| `node scripts/verify.mjs ui-rules` | `ui-rules: spacing 0 off-scale (123 declarations); nesting ok (7 pairs); motion ok (2 transitions); em dashes 0; dash placeholders 0; us spellings 0` | yes |
| `node scripts/verify.mjs ui-rules test/verify-fixtures/ui-rules-bad.css scripts/verify/fixtures/ui-rules-bad.mjs` | `ui-rules: FAIL spacing; FAIL nesting; FAIL motion; FAIL em dashes; FAIL dash placeholders; FAIL us spellings` | yes |
| `python -I scripts/ui_check.py --rules` (row 134) | `rules: 14 view-widths; targets ok (238 elements); one primary (14 views); boundaries ok (11 pairs); states ok (22 classes); arrows ok (4 lists); escape ok (2 popovers); no reflow (3 lists); times ok (46 times); skeleton empty error ok (7 cases); 0 failures` | yes |
| `--principal Hub.PipeLearn.User` (row 132) | `pipelearn available; 9 greyed with mailto request-access; admin hidden; bar ok; bar.js served; ctrl-k opens search; announcements shown; ask maxlength 1000; ask warning shown; ask href ok; not-monitored label ok; 0 failures` | yes |
| `--principal Hub.Admin,Hub.RapidCGA.User,Hub.RotateCoordinates.User` (row 132) | `admin visible; health and schema shown; cga v3.0.1 link ok; rotate link ok; 0 failures` | yes |
| `--a11y` (row 132) | `8 view-widths; 0 failures` | yes |
| `--icons` (row 132) | `icons: 10 marks checked; 0 failures` | yes |
| `node --test` | `tests 56, pass 56, fail 0` | yes |
| `check-commit-guard.mjs --self-test` / `--all` | `self-test: 6/6 rules caught` / `guard: 83 files scanned; denylist: none; 0 findings` | yes |
| `verify changelist` / `verify bicep-secrets` | unchanged EXPECT lines | yes |

**11.4 screenshots** were re-shot at row 135 (8 saved, 0 failures; lock released, 0 leftovers):
- The admin layout is unchanged: heading, three stat cards, and the table with columns ID, Name, Launch, Entra
  app role, Health, Status and Owner.
- The bar search's 48 px right padding clears the "Ctrl K" hint.
- "Ask in Rapid RAG" is the only filled action on Home; All tools shows outline buttons only.

## End gate (2026-12-02)

**Scope.** The gate covers the whole branch for this merge.
- `git log main..HEAD` is 18 commits, from `01c8240` (the UI rules doc and the PC4 proposal) to `e90eee8`. All
  of it is step 11 work.
- `main` (83aa05f) already holds everything up to `1d21817`, the merge-base, which the step 10 gate covered.

**Rounds.**
- **Round 1** (at 5009495; reviewer browser run at booked row 137): NOT CLEARED. 12 checks met, 0 unmet. There
  was 1 blocking change (the Enter activation test, fixed in a1f00c2) and 2 should-fix changes (plan heading
  and table row, fixed in e90eee8).
- **Round 2** (re-review of a1f00c2 and e90eee8; reviewer's own `--rules` at booked row 140, exit 0, matching
  the EXPECT field by field): **PASS**, ready for Lewis's merge approval subject only to D1.

**Lewis's answer** (2026-12-02, about 11:20, his own selection, relayed by claude-config-ad):
**"Accept both and merge"**.
- D1 (n-20261202103743-9a0912), "Step 11 D1: (a) accept": the fixture path move (ruling 11-1) and the
  narrowed ruling 11-5 stand.
- It is also his merge approval, in his own words, for merging `hub-mvp-draft` (step 11) into the local
  `main`. No push.

## Rulings I made (step 11)

- **11-1.** The fixture module is in `scripts/verify/fixtures/`, because `node --test` would count it as a test.
- **11-2.** The R4 class count is 22, with the `.btn` variants listed separately (`.btn`, `.btn-primary`,
  `.btn-ghost`, `.btn-teal`). 13 of them are buttons or form controls; revision 3 said "12 B". `.btn-sm` is a
  size modifier only.
- **11-3.** The US-spelling scan covers `public/`, `docs/*.md` and `docs/evidence/*.md`. "license" is flagged
  only as a noun (after "a", "the", "this", "its" or "their"), because British English uses "license" as a
  verb.
- **11-4.** An empty state passes R11's "says why" when it contains "because". The copy is written to that
  shape.
- **11-5** (narrowed after gate round 1). The `--rules` arrows token counts a link's activation on Enter as
  "opens" **only for `mailto:` links**, because they fire no request. Launch links still need a popup, an
  external request or a URL change, as the plan says.
- **11-6.** Arrow keys move linearly through each list (Left/Up previous, Right/Down next), not
  column-by-column, so focus order matches reading order across the separate category groups on Home.
- **11-7.** For non-admins, the admin skeleton rows are removed, so the "admin hidden" CHECK (0 registry rows)
  keeps its meaning.
