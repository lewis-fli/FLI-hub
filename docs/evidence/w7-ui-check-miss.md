# W7: ui_check run 1 missed its EXPECT (2026-12-01)

**Slot:** HW-BOOKING W7, SHARED-SENSITIVE. Builder B (fli-platform-36) held the lock from 09:05 to 09:05:30.
Afterwards there were 0 leftover browsers or servers.

**CHECK:** `python -I scripts/ui_check.py --principal Hub.PipeLearn.User`

**EXPECT:** `(?m)^pipelearn available; 9 greyed with mailto request-access; admin hidden; bar ok; bar.js served; ctrl-k opens search; announcements shown; ask maxlength 1000; ask warning shown; ask href ok; not-monitored label ok; 0 failures$`

**Got:** `error: Error (see test-output/ui_check.log); 1 failures`

**Log:** `Locator.click: strict mode violation: locator("h1") resolved to 4 elements` (`#h-home`, `#h-tools`,
`#h-search`, `#h-admin`).

**Cause:**
- The bug is in the test harness, not the UI.
- Check 6 (Ctrl+K) clicked a bare `h1` to focus the page, but each of the four views has its own `h1`.
  Playwright's strict mode refused the ambiguous locator, and the exception ended the run.
- Checks 1 to 5 had decided their results in memory but never printed them, so they are **unproven**, not
  passed.
- The page did render, and the server log has no errors.

**Stop:**
- The run stopped at the first miss, as house rule 3 requires.
- Run 2 (the admin principal) and `--a11y` were not run.

**Fix (prepared, not run; committed with this note):**
- Target `#h-home`.
- Log the results as they are decided, so a later crash shows which checks had passed.
- No proof, EXPECT or threshold changed.

**Next:** a re-run in slot W10 (Wed 2 Dec, 09:00), once Lewis clears it.

**Outcome (note added 2026-12-02):**
- Lewis approved an earlier re-run on 2026-12-01 at 09:06, so slot W10 was cancelled.
- All three browser CHECKs ran on 2026-12-01 at 09:09 under `.hw-lock` and printed their EXPECT lines exactly.
- See [hub-mvp-build-report.md](hub-mvp-build-report.md), "Browser checks".
