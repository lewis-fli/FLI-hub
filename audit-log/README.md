# Audit log

FLI organisation rule (relayed by the coordinator on 4 December 2026): "Always create an audit log folder for the
projects and capture the changes in each iteration of work that claude does for audit purposes."

- One file per day: `YYYY-MM-DD.md`, newest entries at the bottom.
- One entry per iteration of work. Each entry records: what changed; files and commits; evidence (checks run and
  their results, screenshots, queue rows); and who decided (Lewis's own words where he decided, the coordinator's
  ruling, or "ruling by Claude" for a non-governed engineering call).
- Entries are added as the work happens, not reconstructed later, except where an entry says it was backfilled.
- No client names, secrets or personal data in this folder.
- Earlier history (1 to 3 December 2026) is in `docs/evidence/` and the plan files; it was not backfilled here.
