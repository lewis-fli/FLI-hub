# Gate (plan step 10): record, 2026-12-02

**Scope:** steps 0 to 8, plus step 9 part 1, on `hub-mvp-draft`. The hub's hosting is on hold (Lewis, "Hold"),
so AC1, AC2 (live), AC4 (live) and AC8 stay open as deploy-time checks. The coordinator ruled that the gate
runs now (an engineering call).

## Round 1: plan-reviewer, gate mode

**Verdict: NOT CLEARED.** 11 CHECKs met, 0 unmet, 4 not runnable at the gate:
- the 3 browser CHECKs (they need a hardware booking);
- the PC2 release check (its inputs are outside the repo).

The reviewer re-ran every non-browser CHECK itself. It listed 6 should-fix items and 4 decisions for Lewis.

**Should-fix items, all done:**

| Commit | What |
|---|---|
| `d42a495` | Superseded notes on the stale PC1 and PC2 plan lines; the bicep runtime comment now cites Learn; step 9.7 corrected to 9.5; the W7 outcome note |
| `9bb4dcb` | The verify helper renamed `_node-test.mjs` → `_suite.mjs`, so `node --test` counts only real tests (56) |
| `d5e8418` | The recorded test counts corrected (51 and 56) |

**Lewis's decisions (2026-12-02, about 09:20; recorded word for word in the plan, `3128e1a`):**
- **D1 (a):** a reviewer re-runs the 3 browser CHECKs under a booking, and the release check becomes
  **MANUAL, with Lewis as owner**.
- **D2, D3 and D4 (a): "Keep all three".** A9, A10 and A12 stand, and spec AC9 is amended (draft 5).

## Round 2: D1 reviewer browser re-run (an independent plan-reviewer agent)

The run was booked through `hw_lock.run_booked`: queue row 109, SHARED-SENSITIVE, lock 08:26 to about 08:31,
released, 0 leftovers. The tree was `509fdfa` and clean.

| CHECK | Output (exit 0 for all) | EXPECT met |
|---|---|---|
| `ui_check.py --principal Hub.PipeLearn.User` | `pipelearn available; 9 greyed with mailto request-access; admin hidden; bar ok; bar.js served; ctrl-k opens search; announcements shown; ask maxlength 1000; ask warning shown; ask href ok; not-monitored label ok; 0 failures` | yes |
| `ui_check.py --principal Hub.Admin,Hub.RapidCGA.User,Hub.RotateCoordinates.User` | `admin visible; health and schema shown; cga v3.0.1 link ok; rotate link ok; 0 failures` | yes |
| `ui_check.py --a11y` | `8 view-widths; 0 failures` | yes |
| `ui_check.py --icons` (added 2026-12-02) | `icons: 10 marks checked; 0 failures` | yes |

**Reviewer verdict: PASS.** 4 met, 0 unmet, 0 not runnable.

## Still open

- **Release check (PC2), MANUAL, owner Lewis.** Run this, then commit its raw output here:

  ```
  node scripts/release-check.mjs --cga C:\Users\LewisCox\dev\cga\releases --rotate C:\Users\LewisCox\dev\app-amin\dist
  ```

  Its expected output is `cga: registry v3.0.1 = latest v3.0.1; rotate: registry 2026.08.18 = artifact sha256 ok`.
- **Deploy-time checks, on hold with hosting:** AC1, AC2 (live), AC4 (live), AC8, the CI half of AC3 (after
  the push) and step 9.1 `golive` (18 placeholders).
- **The merge to `main`** only happens with Lewis's approval in his own words.

## Round 3: the MANUAL release check, and the merge (2026-12-02)

**Lewis's words** (his own selection, about 09:00, relayed by claude-config-ad; Mission Control
n-20261202082743-418996): **"FLI checks, then merge"**. fli-platform-00 runs the MANUAL release check on this
laptop on his behalf, then merges `hub-mvp-draft` into local `main`. Nothing is pushed or deployed.

| CHECK | Output | EXPECT met |
|---|---|---|
| `node scripts/release-check.mjs --cga C:\Users\LewisCox\dev\cga\releases --rotate C:\Users\LewisCox\dev\app-amin\dist` (run 2026-12-02 09:03, on Lewis's behalf) | `cga: registry v3.0.1 = latest v3.0.1; rotate: registry 2026.08.18 = artifact sha256 ok`, exit 0 | yes |

**The gate passes** for steps 0 to 8 and step 9 part 1. Every in-scope CHECK is met, and the deploy-time
checks stay open with the hosting hold.

## History scan for the push (2026-12-02)

- All 23 commits on `main` and `hub-mvp-draft` were each checked out, and the current guard was run on the
  whole tree. Every one gave exit 0 with 0 findings.
- No `.env` path in any ref, and no data files or CLIENT-DATA paths.
- One token-shaped string: the deliberate fake `ghp_FAKE…1234` in `test/guard-fixtures/fixtures.json`, used by
  the guard's self-test. GitHub push protection may flag it.
