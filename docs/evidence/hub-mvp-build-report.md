# FLI Hub MVP: build report (plan step 8)

This covers steps 0 to 7 of [plan-fli-hub-mvp.md](../plan-fli-hub-mvp.md), revision 3 with changes PC1 and PC2.
It is on branch `hub-mvp-draft`, in a local repo with no remote. Nothing has been pushed or deployed, no
Azure, Entra or DNS settings have changed, and nothing has been spent.

**The build stops here.** Step 9 (deploy and the manual checks) and step 10 (the gate) are Lewis's.

Builders:
- **A:** fli-platform-00 (`src/`, `test/`, `registry/`, and the CI and verify subcommands).
- **B:** fli-platform-36 (`public/`, `content/`, `scripts/ui_check.py`).
- **C:** a subagent (`infra/`, the change list, and the verify subcommands for those).

All commits were made by fli-platform-00 after reviewing each builder's files.

## Every CHECK and its output

**Non-browser checks:** re-run on 2026-12-01 after the final commit.

| Step | CHECK | Output | EXPECT met |
|---|---|---|---|
| 0 | `node scripts/check-commit-guard.mjs --self-test` | `self-test: 6/6 rules caught` | yes |
| 0, 5 | `node scripts/check-commit-guard.mjs --all` | `guard: 64 files scanned; denylist: none; 0 findings` | yes |
| 0 | `node scripts/verify.mjs step0` | `step0: hooksPath ok; deny-test refused; tree clean` | yes (see ruling A4) |
| 1 | `node scripts/verify.mjs registry-tests` | `registry-tests: pass 19, fail 0` | yes (10 or more) |
| 1 | `node scripts/verify.mjs ci` | `ci: workflow runs npm test` | yes |
| 2 | `node scripts/verify.mjs auth-tests` | `auth-tests: pass 10, fail 0` | yes (7 or more) |
| 3 | `node scripts/verify.mjs health-tests` | `health-tests: pass 13, fail 0` | yes (10 or more) |
| 4 | `node scripts/verify.mjs server-tests` | `server-tests: pass 9, fail 0` | yes (3 or more) |
| 4 (PC2) | `node scripts/release-check.mjs --cga …\cga\releases --rotate …\app-amin\dist` | `cga: registry v3.0.1 = latest v3.0.1; rotate: registry 2026.08.18 = artifact sha256 ok` | yes |
| 6 | `node scripts/verify.mjs changelist` | `changelist: 9 items; fic issuer/subject/audience present; secret mentions are negations only` | yes |
| 7 | `node scripts/verify.mjs bicep-secrets` | `bicep-secrets: 0 secret params; 0 *_SECRET settings; override setting present` | yes |
| none | `npm test` | `# tests 52 / # pass 52 / # fail 0` | yes. **Corrected 2026-12-02 (gate finding 5):** 51 real tests. `node --test` also counted the helper `scripts/verify/_node-test.mjs` as a passing test. The helper was renamed to `_suite.mjs` (9bb4dcb), and the suite now reports real tests only. |
| 9 (early look) | `node scripts/verify.mjs golive` | `golive: 18 placeholders` | **Not met, as expected before go-live:** 8 `example.invalid` URLs (D10 and the download and tool URLs) and 10 `owner-tbc` contacts |

**Browser checks:** re-run 2026-12-01 at 09:09, under `.hw-lock`, class SHARED-SENSITIVE. This re-run was
approved by Lewis at 09:06, after the W7 miss. The lock was released at 09:09:45, with 0 leftover test
browsers and 0 leftover hub servers.

| Step | CHECK | Output | EXPECT met |
|---|---|---|---|
| 4 | `python -I scripts/ui_check.py --principal Hub.PipeLearn.User` | `pipelearn available; 9 greyed with mailto request-access; admin hidden; bar ok; bar.js served; ctrl-k opens search; announcements shown; ask maxlength 1000; ask warning shown; ask href ok; not-monitored label ok; 0 failures` | yes |
| 4 | `python -I scripts/ui_check.py --principal Hub.Admin,Hub.RapidCGA.User,Hub.RotateCoordinates.User` | `admin visible; health and schema shown; cga v3.0.1 link ok; rotate link ok; 0 failures` | yes |
| 5 | `python -I scripts/ui_check.py --a11y` | `8 view-widths; 0 failures` | yes |

**Checks shown to fail on bad input:**
- the guard self-test (6 rules);
- the step-0 hook deny test;
- `ci` given a workflow with an extra run step;
- a test-count minimum of 999;
- `changelist` against `test/verify-fixtures/changelist-bad.md`;
- `bicep-secrets` against `test/verify-fixtures/bicep-secrets-bad.bicep`;
- `golive` against `golive-bad.json`, with `golive-good.json` as a passing control;
- release-check against a zip with one byte changed.

## Misses and stops

1. **W7 run 1** (`--principal Hub.PipeLearn.User`) missed its EXPECT.
   - The cause was a bug in the test harness: a bare `h1` locator matched 4 headings, and Playwright's strict
     mode refused it.
   - The run stopped at the first miss, as house rule 3 requires, and went to Lewis through Mission Control.
   - Lewis approved a re-run with the 2-line fix (`75c24e2`), which changed no proof or EXPECT.
   - All three runs then passed (above).
   - Record: [w7-ui-check-miss.md](w7-ui-check-miss.md).

## Rulings I made

Non-governed engineering calls. None changes a scope, criterion, proof or threshold.

**Builder A (fli-platform-00)**
- **A1.** Git had no global identity, so this repo's local config copies the name and email from
  `pipeline-integrity-test`'s repo config.
- **A2.** The guard checks binary files by path only, not by content.
- **A3.** Rapid CGA's `published` date is set to **2026-09-30**, the exe's build date and its release-notes
  date. It had been 2026-11-30, copied from the mockup's sample data.
- **A4.** After the browser runs, `step0` reported "work tree not clean" because of an untracked
  `scripts/__pycache__/`. I added `__pycache__/` to `.gitignore` (one line). `step0` then passed. No code or
  proof changed.
- **A5.** The ARM Compute API version for instanceView is `2025-04-01`, as documented on Microsoft Learn
  (checked 2026-12-01).
- **A6.** The announcements parser accepts either `|` or `·` as the separator, to match Builder B's file
  format.
- **A7.** The server refuses to start with an invalid registry, so a bad entry can never reach users. The
  admin report re-validates the file on each request.
- **A8.** `/healthz` is unauthenticated and returns only `ok`. It is for App Service's own health probe.

**Builder B (fli-platform-36), accepted by A**
- **B1.** The Ask box is shown to every user. If the user lacks `Hub.RapidRAG.User`, it adds "Rapid RAG
  checks your access when it opens" and a Request access link. Rapid RAG enforces its own access.
- **B2.** Example question chips only fill the box, never submit it, because each ask uses GPU time.
- **B3.** The contrast check skips `aria-hidden` subtrees (the wordmark logotype and decorative tool marks).
  All other text must meet 4.5:1, or 3:1 at 24px and above.
- **B4.** No licensed local copy of Inter was found, so the system font stack is used, as the plan allows.
- **B5.** The announcements contain only facts from the registry. Invented items were removed.

**Builder C (subagent), accepted by A**
- **C1.** The custom-domain certificate binding is an inline nested deployment inside `main.bicep`. **Not
  verified:** there is no Bicep CLI to compile it.
- **C2.** Reader on the Rapid RAG VM stays as change-list item 7 for the tenant admin. It is not in the
  Bicep, because it is a governed identity change and the VM is in another resource group.
- **C3.** The deploy happens twice: first without `hubHost`, then with it. The `asuid` TXT record needs the
  app's verification ID, which only exists once the app does.
- **C4.** The app settings are slot-sticky for the override setting, with `NODE_ENV=production` and
  `SCM_DO_BUILD_DURING_DEPLOYMENT=false`.
- **C5.** `Hub.Admin` is assigned to an admin group that Lewis names (see below). Where it is unknown
  whether a tool has its own Entra registration, the change list says "owner confirms".

## Not verified

- **The Bicep has never been compiled.** It needs `az bicep build` and `what-if`, which is a manual step
  for Lewis once the Azure CLI install is approved. Builder C flagged these as from memory, not docs:
  - the runtime string `NODE|22-lts`;
  - the inline nested certificate re-binding;
  - the `customDomainVerificationId` output;
  - the `az` command flags in `infra/README.md`.
- **The live Easy Auth and ARM behaviour** is tested only against fixtures taken from the documented
  shapes. It is proven live in step 9 (AC1, AC4, AC8).

## Waiting on Lewis (step 9 and beyond)

| # | Item |
|---|---|
| D1 | The product name, which sets `HUB_HOST` and the DNS record |
| D10 | The owner, URLs and sign-in method for Rapid Link, Report and Info |
| URLs | The D9 SharePoint download library URL, the hosted URLs for FLI Time, Digital Twin and SCC Scan (when hosted), and the real `ownerContact` mailboxes. Until these are in, `golive` shows 18 placeholders. |
| Admin group | The name of the Entra group that gets `Hub.Admin` |
| Step 9 approvals | The spend (one shared Linux B1, about £9.86/month), installing the Azure CLI, the change list for the tenant admin, and the deploy |
| P2 push | Creating the private GitHub repo and pushing |
| Gate | Step 10: a plan-reviewer gate review, then Lewis's approval in his own words before any merge to `main` |

## Commits on `hub-mvp-draft` (newest first)

| Commit | What |
|---|---|
| this report | Step 8 report |
| `.gitignore` | Ignore `__pycache__` |
| `75c24e2` | W7 miss record; ui_check fix |
| `a1cb195` | Step 4 and 5 UI (Builder B) |
| `5917265` | Steps 6 and 7: infra and change list (Builder C) |
| `84f55d9` | Plan: PC1 and PC2 marked approved and built |
| `92b1a72` | Steps 1 to 3, server, PC2 release check, CI workflow |
| `48055fa` | P1 and P2 recorded; PC2 proposed |
| `bf2f6d9` | API contract; verify loader |
| `77b7ec0` | Docs, spec, research, mockup, plan, commit guard (step 0) |
