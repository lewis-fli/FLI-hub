# FLI Hub UI rules

**Source:** `C:\Users\LewisCox\dev\claude-config\docs\UI_HANDOFF-session-monitor.md`, section "UI rules
(acceptance criteria for every stage)", lines 54 to 66. Lewis uploaded it on 2026-12-02 at about 09:1x.

**Lewis's ruling** (2026-12-02, about 09:1x, his own selection, relayed by claude-config-ad):
- The FLI Hub follows that section's UI rules.
- It **keeps the FLI brand palette** (spec §7).
- The handoff's "No branding" line and its dark token table apply to the session monitor only.

The handoff's general requirements also apply to the hub, and these two are checked here: British English in
all UI copy, comments and docs, and no em dashes anywhere (handoff line 28).

**Every UI change from 2026-12-02 onward cites the rule it serves** (for example "UI rule R5"), in its commit
message or plan step.

## The rules, verbatim

Copied from the source, lines 56 to 66:

> - Spacing on a 4/8 scale only: 4, 8, 12, 16, 24, 32, 48. Spacing inside a group is always less than spacing between groups.
> - Contrast: 4.5:1 for normal text, 3:1 for large text, component boundaries and focus indicators.
> - Click targets at least 24 by 24 CSS px.
> - Every interactive element has default, hover, visible focus, active, disabled and loading states.
> - Full keyboard use: tab through every control, arrow keys within lists, Enter to open a session, Escape to close panels.
> - At most one primary (accent) action per view.
> - Motion: 100 to 200ms for micro-interactions, 200 to 300ms for panels, ease-out on enter, ease-in on exit, transform and opacity only. Respect `prefers-reduced-motion`.
> - Live updates must not move what the user is reading: no reordering a list under the cursor, no scroll jumps. New items are announced (for example a "3 new events" pill) and applied on request or when the user is at the top.
> - A session that has been waiting on Lewis is the most visually prominent thing on the screen.
> - Timestamps show relative time ("4 min ago") with the absolute time on hover.
> - Loading uses skeletons, empty states say what will appear and why it is empty, errors say what failed and what to check.

## How each rule reads for the hub

Numbered for citing. **Where this table and plan step 11 (PC4) differ, the plan wins.** The plan holds the
reviewed definitions: the R4 class list (no loading state on the Ask button; `aria-busy` on data regions), the
R5 lists, and the R6 meaning of "primary" and "filled". Where a rule talks about "sessions", the hub reading is given.

| # | Rule | Hub reading |
|---|---|---|
| R1 | Spacing: 4/8 scale (4, 8, 12, 16, 24, 32, 48); inside a group < between groups | Every margin, padding and gap in `public/styles.css` and the bar's CSS uses one of these values (0 is allowed). |
| R2 | Contrast: 4.5:1 normal text, 3:1 large text, component boundaries and focus indicators | Text is already checked (`--a11y`). Boundaries (input and card borders against their background) and the focus ring are added. |
| R3 | Targets at least 24 × 24 CSS px | Every link, button, input and chip. |
| R4 | Default, hover, visible focus, active, disabled and loading states | Every interactive class has hover, focus-visible and active rules. Disabled and loading apply where an element can be disabled or wait (the Ask button, the tool list while loading). |
| R5 | Full keyboard use: Tab, arrow keys within lists, Enter opens, Escape closes panels | Tab is already checked. Arrow keys move between tiles and search results, Enter opens the tool, and Escape closes the bar's menus and the mobile nav. |
| R6 | At most one primary (accent) action per view | One filled primary button per view. |
| R7 | Motion: 100 to 200 ms micro, 200 to 300 ms panels, ease-out enter, ease-in exit, transform and opacity only; respect `prefers-reduced-motion` | Every `transition` is in range and animates only transform and opacity, and a reduced-motion block turns them off. |
| R8 | Live updates don't move what the user is reading | Health refreshes update a status in place, without reordering or re-rendering lists under the user. |
| R9 | The item waiting on the user is the most prominent thing | **Not applicable** today: the hub has no "waiting on you" items. It applies when Phase 2 widgets (for example approvals in FLI Time) arrive. |
| R10 | Relative timestamps, with the absolute time on hover | Announcement dates, "health checked" and "published" dates. |
| R11 | Skeletons for loading; empty states say what will appear and why; errors say what failed and what to check | Tools, health, announcements, search and admin. |
| R12 | British English, and no em dashes anywhere (handoff line 28) | All UI copy, comments and docs in the repo. |
