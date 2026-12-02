# FLI Hub: local screenshots (2026-12-02)

These screenshots show the hub running on the build machine (`node src/server.mjs`), with a dev principal in
place of the real Entra sign-in. Nothing touched Azure. The browser run was booked through `hw_lock.run_booked`
(queue row 101, SHARED-SENSITIVE, lock 07:49 to about 07:53, released, 0 leftover browsers). Result:
`HUB-SHOTS 8 saved; 0 failures`.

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

**Read these with the following in mind:**
- **Rapid RAG shows "Down · not configured"** because the local run has no `RAG_VM_RESOURCE_ID`. Once deployed,
  it reads the VM's power state (Live, Asleep or Down; AC4).
- **Rapid Link, Report and Info, FLI Time, Digital Twin and SCC Scan** use placeholder links until D10 and
  the hosted URLs are known.
- **The greeting says "Dev"** because the dev principal has no real name. Signed in through Entra, it shows the
  user's name.
- **In the full-page captures, the left nav's background stops at the window height.** This is how a sticky
  sidebar renders in a full-page screenshot, not what a user sees while scrolling.
