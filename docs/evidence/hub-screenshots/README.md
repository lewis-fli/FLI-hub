# FLI Hub: local screenshots (2026-12-02)

These screenshots show the hub running on the build machine (`node src/server.mjs`), with a dev principal in
place of the real Entra sign-in. Nothing touched Azure. The browser run was booked through `hw_lock.run_booked`
(queue row 101, SHARED-SENSITIVE, lock 07:49 to about 07:53, released, 0 leftover browsers). Result:
`HUB-SHOTS 8 saved; 0 failures`.

**Re-shot 2026-12-02 at 10:04** (queue row 135), after plan step 11 (UI rules R1 to R12, docs/ui-rules.md):
- outline card actions, so "Ask in Rapid RAG" is the one filled action (R6);
- the neutral boundary grey (R2) and 24 px targets (R3);
- relative dates with the absolute date on hover (R10);
- the admin layout is unchanged.

Detail: docs/evidence/ui-rules-conformance.md.

**Earlier re-shoot, 2026-12-02 at 08:11** (queue row 107; lock released; 0 leftovers), after the tool-mark fix that
followed Lewis's "your icons are off":
- **Before the fix**, every mark sat about 3 to 4 units left of centre, with its speed lines nearly touching the
  tile's left edge, and locked cards turned every mark grey, so the Rapid tools became identical grey "R"s.
- **After the fix**, every mark is centred with even padding, and locked cards keep each tool's colour.
- **Proof** (each run booked):
  - `ui_check.py --icons` went from 29 failures (row 103) to `icons: 10 marks checked; 0 failures` (row 106).
  - `--principal Hub.PipeLearn.User`, the Admin principal and `--a11y` all still print their EXPECT lines
    (rows 104 and 106).

| File | Who | View |
|---|---|---|
| `01-home-admin-desktop.png` | Admin with CGA, Rotate, PipeLearn and Rapid RAG roles | Home |
| `02-tools-admin-desktop.png` | Same | All tools |
| `03-search-rapid-desktop.png` | Same | Search for "rapid" |
| `04-admin-view-desktop.png` | Same | Admin: registry, health and schema |
| `05-home-pipelearn-only-desktop.png` | PipeLearn role only | Home |
| `06-tools-pipelearn-only-desktop.png` | PipeLearn role only | All tools: 9 greyed out, each with "Request access" |
| `07-home-admin-phone.png` | Admin | Home at phone width (390 px) |
| `08-bar-demo-desktop.png` | Admin | The shared top bar, as another tool would embed it |
| `09-bar-logo-desktop.png` | Admin | The top bar with the official FLI vector logo (24bb509, 2026-12-02 15:17, HW-BOOKING row 176). Shots 01 to 08 predate it and still show the old text wordmark. The run may have overlapped an orphaned RAG test run that ran without the lock from 15:17 to 15:18; these are functional checks, not timings, all passed, and the coordinator ruled no re-run is needed. |

**Read these with the following in mind:**
- **Rapid RAG shows "Down · not configured"** because the local run has no `RAG_VM_RESOURCE_ID`. Once deployed,
  it reads the VM's power state (Live, Asleep or Down; AC4).
- **Rapid Link, Report and Info, FLI Time, Digital Twin and SCC Scan** use placeholder links until D10 and
  the hosted URLs are known.
- **The greeting says "Dev"** because the dev principal has no real name. Signed in through Entra, it shows the
  user's name.
- **In the full-page captures, the left nav's background stops at the window height.** This is how a sticky
  sidebar renders in a full-page screenshot, not what a user sees while scrolling.
