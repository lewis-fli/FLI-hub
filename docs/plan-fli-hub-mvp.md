# Plan: FLI Hub MVP (Phase 0 and Phase 1)

Spec of record: [spec-fli-platform.md](spec-fli-platform.md), draft 4, 2026-12-01.

This is revision 3, 2026-12-01. Revision 2 was written overnight on 2026-11-30, and revision 3 applies the
round-2 review.
- Plan-reviewer verdict on revision 1: **APPROVED WITH CHANGES (10)**. All ten are applied (see the review
  record at the end).
- The reviewer's three from-memory claims were checked against Microsoft Learn before use.
- **Nothing is built until Lewis approves this plan and settles the items in "Waiting on Lewis".**

Each CHECK is a single `node` or `python` command, and its EXPECT is a regex matched against the command's
output. The EXPECT is written before the step runs. Any other result is a failure to report, not to work
around. Steps that cannot be automated are marked **MANUAL**, with an owner.

## Lewis's rulings in force (2026-11-30)

- **D3, Entra P1 is included:** groups are assigned to app roles.
- **D8:** the tenant admin makes every Entra and DNS change, from a change list Lewis approves.
- **D5:** Rapid Link, Report and Info are on AWS and appear as `web` links only.
- **D7, as cheap as possible:** one shared Linux B1 plan in UK South (about £9.86/month), and no Front Door.

## Waiting on Lewis (the build does not start until these are answered)

| # | Question | Recommendation (assumed in this plan) |
|---|---|---|
| D9 (spec) | Where do the CGA and Rotate downloads live? | **Answered by Lewis, 2026-12-01:** "its a staff only download but the goal is that it gets hosted as well when this platform is ready to go". **MVP:** a SharePoint library that only FLI staff can open, with the registry linking to it. **Later:** the hub hosts the downloads itself, behind its own sign-in (follow-up F5). |
| D1 (spec) | Product name | Still open. `HUB_HOST` is a parameter until it's chosen; the build can start without a name. A name is needed before change-list item 8 (DNS). |
| D10 | Rapid Link / Report / Info (on AWS): who owns them, their URLs, and how people sign in today | Lewis names the owner, and the owner supplies the URLs and sign-in method. Until then the registry uses `https://example.invalid/…` placeholders and the build goes ahead. Real values are needed before go-live (step 9). Moving their sign-in to Entra is an AWS-side change and out of scope (F3). |
| P1 | AC4: what should Rapid RAG's tile show while the VM is running outside its window? | **Lewis, 2026-12-01: "Live"**. Spec AC4 is amended (spec draft 4). |
| P2 | Where does AC3's CI run? | **Lewis, 2026-12-01: a private GitHub repo.** The Actions workflow is written locally. No repo is created and nothing is pushed until Lewis approves a push. |
| P3 | First-commit guard | Lewis chose "No client names to list" (2026-12-01). A denylist that has to hold at least one name can't be satisfied, so **proposed change PC1 (below) replaces it with a guard that needs no names. Awaiting Lewis's approval of PC1.** *Superseded 2026-12-02: Lewis approved PC1 on 2026-12-01, and it was built in step 0 (77b7ec0).* |
| P4 | Approve this plan: `git init` here (branch `main` holds the docs; work happens on `hub-mvp-draft`), then steps 0 to 8 | |
| P5 | Where does the Rotate Coordinates version come from for AC6? | **Lewis, 2026-12-01: "auto check"**, and he rejected the manual check. See **PC2** below. It needs no change to Rotate's repo. |

If P1 is accepted, spec AC4 is amended (spec draft 4) before the build starts. This is a reviewer ruling.

These are needed later, at step 9: the spend, the Azure CLI install (a new dependency) and the change list.

**Step 9 answers (Lewis, 2026-12-01, relayed by claude-config-ad):**
- Step 9: **"Part 1 only (Rec.)"**. Install the Azure CLI (new dependency, approved) and run `az bicep build`
  and the `what-if` dry run. Nothing is created and nothing is spent. The spend, the change list and the
  deploy come back to Lewis.
- Hub.Admin group: **"New FLI-Hub-Admins, you only (Rec.)"**. A new Entra group `FLI-Hub-Admins` with Lewis
  as the only member, added to change-list item 6. Lewis confirmed this on 2026-12-02 (about 08:20) through
  Mission Control n-20261201091103-d423f7: **"Hub.Admin group: FLI-Hub-Admins, Lewis only"**.
- Hub resource group (Lewis, 2026-12-02, about 08:20, Mission Control n-20261201234212-8e62a3): **"Hub
  resource group: (a) new rg-fli-hub-uks"**, in UK South, in subscription FLI-Staging. The group isn't created
  yet: creating it waits for the spend and deploy approval. The deploy commands use
  `--resource-group rg-fli-hub-uks`.
- B1 quota and Node 24 (n-20261201202111-2283ed): Lewis, 2026-12-02 (about 08:30), after asking what B1 is:
  **"Hold"**. **The hub's hosting is on hold.** No quota is requested, PC3 (Node 24) is not applied, and
  nothing changes in Azure. Step 9 parts 2 onward (spend, change list, deploy) wait until Lewis lifts the
  hold. Work that doesn't depend on hosting carries on.
- **Gate (step 10) answers** (Lewis, 2026-12-02, about 09:20, Mission Control n-20261202075328-84a596):
  - **D1 (a):** book a slot for a reviewer to re-run the 3 browser checks, and make the release check
    **MANUAL, with Lewis as owner** (PC2 section).
  - **D2, D3 and D4 (a): "Keep all three".** Rulings A9 (the no-admin Azure CLI ZIP), A10 and A12 (the
    overnight bicep module and deploy-zip script) stand, and spec AC9 is amended for PC1 (spec draft 5).
- **Tool marks** (Lewis, 2026-12-02, word for word): "theyre just not the same as the FLI logos and quite
  elemenatary, not a big issue and they can be placehgolders for the moment, also make sure that moving
  forward these changes and additions are following our UX/UI specs md file".
  - The tool marks (`bar.js` `mark()`, and `icon` in `registry/tools.json`) are **placeholders** until the real
    FLI logo artwork arrives. That artwork comes with each tool owner's details (D10, and FLI's logo files).
  - The d2acb63 fixes (centring, colour when locked) stay.
  - Lewis's "UX/UI specs md file" still has to be identified (sent to the coordinator 2026-12-02). Once he
    confirms it, every UI change cites it, and the hub is checked against it.

## Ground truth (verified 2026-11-30)

**Toolchain**
- Windows 11, node v24.18.0, npm 11.16.0, Python 3.12.10, git 2.54.0. Python Playwright and its Chromium
  build are installed.
- The Azure CLI and Bicep CLI are not installed.
- `fli-platform` is not a git repo.

**Rapid RAG (`rapid-rag-github/deploy/hosting.yaml:6-17`)**
- Mon to Fri, 10:00 to 12:00 Europe/London.
- The VM starts 15 minutes early and deallocates after 60 idle minutes.
- `/health` is only on 127.0.0.1.
- `?q=` asks the question straight away and is truncated to 1,000 characters (`src/ui/js/app.js:820-822`).

**Easy Auth**
([user identities](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-user-identities),
ms.date 2025-07-02; [app settings](https://learn.microsoft.com/en-us/azure/app-service/reference-app-settings))
- `X-MS-CLIENT-PRINCIPAL` is Base64-encoded JSON with `auth_typ`, `name_typ`, `role_typ` and a `claims` array.
- External requests cannot set this header *when Easy Auth is enabled*.
- `WEBSITE_AUTH_ENABLED` is injected (read-only) to show whether it is enabled.

**Managed-identity token**
([managed identity](https://learn.microsoft.com/en-us/azure/app-service/overview-managed-identity),
ms.date 2026-04-14)
- A GET to `IDENTITY_ENDPOINT?resource=…&api-version=2019-08-01` with the `X-IDENTITY-HEADER` header.
- **`client_id` is required for a user-assigned identity.** If every ID parameter is omitted, the
  system-assigned identity is used.

**Federated identity credential**
([trust a managed identity](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-config-app-trust-managed-identity),
ms.date 2025-06-06)
- Issuer is `https://login.microsoftonline.com/{tenantID}/v2.0`.
- Subject is the identity's **Object (Principal) ID**, case-sensitive.
- Audience is `api://AzureADTokenExchange`.
- Wrong values are accepted silently, and fail only when the token is exchanged.

**Digital Twin (`Digital Twin/infra/main.bicep:43,45,108,158`)**
- It creates its own plan and uses the federated route. `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID` holds the
  identity's *client ID*.

**Other**
- PipeLearn has no health endpoint.
- The FLI tenant blocks client secrets (`pipeline-integrity-test/api/src/shared/auth.js:46-47`).

## Constraints

- **No new npm or pip dependencies.**
  - The server uses only Node's built-in modules (`node:http`, `node:fs`, `node:test`).
  - Validation is hand-written.
  - The UI is checked with the Python Playwright that is already installed.
  - `package.json` declares no dependencies.
- **The Inter font** is self-hosted from the copy FLI Time already vendors, if its licence file is present.
  Otherwise the system font stack is used. No CDN.
- **No push, deploy, Azure, Entra or DNS change, or spend** without Lewis's approval in his own words.
- **No client names.** No file under any `CLIENT-DATA` folder is opened.
- **The hub never grants access.**

## Stop conditions

Any one of these stops the build and goes back to Lewis:

1. A CHECK result misses its EXPECT.
2. Lewis rules D9, P1 or P2 differently from the assumption above.
3. PC1 is not approved when step 0 starts, or any PC1 negative fixture is *not* caught (see below).
4. A step would need a new dependency, a client secret, a change to a tool repo, or spend above the B1
   plan.
5. The secretless Easy Auth route fails in the tenant (step 9).
6. A client name is found in the hub repo.

## Change PC1: a first-commit guard that needs no names. Approved by Lewis, 2026-12-01; built in step 0 (commit 77b7ec0)

**Why.** Lewis has no client names to list (P3). The revision 3 scanner fails closed on an empty list, so
step 0 could never pass. Dropping the guard would remove the protection the reviewer asked for in round 1
(change 8). PC1 keeps a guard that fails closed but needs no names.

**Recommended: a names-free content guard, plus an optional denylist.** `scripts/check-commit-guard.mjs`
replaces `check-client-names.mjs`. It scans every staged file, or every tracked file with `--all`, and fails
on any of these:

1. **Paths:** any path segment matching `CLIENT-DATA`, `client-data` or `clientdata`.
2. **Data files:**
   - the extensions `.xlsx`, `.xls`, `.csv`, `.las`, `.pdf`, `.docx`, `.zip`;
   - except under `docs/mockup/shots/` (PNG only) and `test/fixtures/` (JSON only), which are allowlisted
     paths.

   The hub repo has no reason to hold client spreadsheets, ILI exports or reports.
3. **Personal email addresses:** any email address unless it is either:
   - a role mailbox (local part `team`, `lead`, `owner`, `support`, `tbc` or `noreply`), or
   - on `example.invalid` or `example.com`.
4. **Tenant, subscription and object IDs:** any GUID, except all-zero placeholders and GUIDs listed in
   `scripts/guard-allow.txt`. That list is committed and reviewed, and empty to start with.
5. **Secrets:** this rule matches *values*, not the bare keywords, so prose that names these patterns
   (including this plan) does not trip it. The patterns:
   - `client_secret\s*[:=]\s*["']?[^\s"']{8,}`
   - `AccountKey=[A-Za-z0-9+/=]{20,}`
   - `sig=[A-Za-z0-9%+/=]{20,}`
   - a literal PEM private-key header line (five dashes, then BEGIN … PRIVATE KEY)
   - `xox[bp]-[A-Za-z0-9-]{10,}`
   - `ghp_[A-Za-z0-9]{30,}`
   - `sk-ant-[A-Za-z0-9_-]{20,}`
   - `password\s*[:=]\s*["']?[^\s"'<]{6,}`

   `test/guard-fixtures/` is skipped by `--all` and scanned only by `--self-test`.
6. **Client-label hygiene:** in `registry/`, `content/` and `public/`, any word straight after "Client" must
   be a single capital letter ("Client A"). This catches a real name typed in place of a sample label.
7. **Optional denylist:** if `%USERPROFILE%\.fli\client-denylist.txt` exists, its names are checked as well.
   If it is absent, the guard prints `denylist: none` and does **not** fail. Lewis can add names at any time
   without changing the plan.

**How a vacuous pass is avoided.** This was the reviewer's round-1 concern.
- `test/guard-fixtures/` holds one *bad* sample per rule (rules 1 to 6), using made-up values only.
- `node scripts/check-commit-guard.mjs --self-test` must catch every one of them before the real scan runs.
- If any sample slips through, the guard fails. This also covers the "not yet shown to fail on bad input"
  point noted in round 2.

**Step 0 under PC1** (replaces the revision 3 scanner lines and CHECKs):
- CHECK `node scripts/check-commit-guard.mjs --self-test`. EXPECT `(?m)^self-test: 6/6 rules caught$`.
- CHECK `node scripts/check-commit-guard.mjs --all`. EXPECT
  `(?m)^guard: \d+ files scanned; denylist: (none|\d+ names); 0 findings$`.
- `verify.mjs step0` is unchanged, except that its deny test commits a rule-5 fixture (a fake `ghp_` token)
  and expects the commit to be refused.
- Step 5 uses the same `--all` CHECK in place of the names scan. AC9 is met by rules 1, 2, 6 and the optional
  denylist.

**Dry run on 2026-12-01 against `docs/` (the first commit's content):**
- Data files: 0.
- `CLIENT-DATA` paths: 0.
- GUIDs: 0.
- Emails: 1, `owner-tbc@example.invalid`, which is allowed.
- The keyword-only version of rule 5 matched 8 times, all in this plan's own description of the rule. That is
  why rule 5 now matches values only.
- Expected first-commit result under PC1: **0 findings**.

**Alternatives considered**
- **(b) A denylist holding an explicit `# no-client-names` marker.** This passes, but it proves nothing. It is
  a vacuous pass with extra steps.
- **(c) gitleaks as the secret scanner.** It is more thorough on rule 5, but it is a new dependency and a
  binary download, which needs Lewis's approval. It can be added on top of PC1 later.
- **(d) No guard.** Rejected, because it reverses review change 8.

**Note for Lewis.** "No client names to list" fits the hub repo, which will hold no client data. The project
survey did find client data in other folders: `ML modelling/data/raw` and Rapid CGA's `CLIENT-DATA` folder.
PC1's path and file-type rules are what stop those from ever being copied in here.

## Change PC2: an automated Rotate Coordinates release check (P5). Approved by Lewis, 2026-12-01 ("Approve PC2 (Recommended)")

**What we have** (checked 2026-12-01):
- `app-amin/dist/RotateCoordinates.zip` and `RotateCoordinates/RotateCoordinates.exe` were built
  2026-08-18 09:20.
- The exe's Windows version resource is empty (`FileVersion` and `ProductVersion` are both blank).
- There are no git tags and no version in any name.
- So the tool carries no version of its own to read.

**Recommended: a hash-pinned release record in the hub repo.** This needs no change to Rotate's repo.
1. `registry/releases.json` holds one record per desktop release, with these fields:
   - `id`
   - `version`, which is a hub-assigned label
   - `published` (YYYY-MM-DD)
   - `artifact`, the file name
   - `sha256` of the artifact
   - `size`

   Rotate's label is date-based, `2026.08.18`, because the tool has no version.
2. `scripts/release-check.mjs --rotate <dist dir>` hashes `RotateCoordinates.zip` and compares it with the
   record that matches the registry's `version`:
   - **Same hash:** prints `rotate: registry 2026.08.18 = artifact sha256 ok`.
   - **Different hash:** a new build exists that has not been released. It **fails** with
     `rotate: artifact changed since 2026.08.18; add a release record`.
   - **Missing artifact:** fails.
3. The same check is added for CGA, as a second guard alongside the folder-name rule. This catches a
   rebuilt `v3.0.1` folder.
4. Releasing a new Rotate build means adding a record (new label, date and hash). That is one line in the hub
   repo, and Rotate's repo is never touched.

**Alternatives considered**
- **The exe's version resource.** Empty today. Filling it would change Rotate's build, which is stop
  condition 4.
- **The file's build timestamp alone.** It changes on a copy or unzip, so it is not reliable. It is recorded
  for information only.
- **The manual check.** Rejected by Lewis.

**MANUAL (owner Lewis)**: changed on 2026-12-02 by Lewis's gate answer D1 (a). The check reads folders that
exist only on Lewis's machine, so a gate reviewer can never run it. Lewis runs it and commits the raw output to
`docs/evidence/`.

**CHECK** `node scripts/release-check.mjs --cga C:\Users\LewisCox\dev\cga\releases --rotate C:\Users\LewisCox\dev\app-amin\dist`.
EXPECT `(?m)^cga: registry v3\.0\.1 = latest v3\.0\.1; rotate: registry 2026\.08\.18 = artifact sha256 ok$`.
The check also needs a negative fixture: a modified copy of the zip in a temporary directory must fail.

PC2 is approved, so the step-9 manual P5 item is withdrawn.

**Built 2026-12-01 (commit 92b1a72).**
- The release records are in `registry/releases.json`.
- CGA's `published` date is corrected to **2026-09-30**, the exe's build date and its release-notes date. It had
  been 2026-11-30, copied from the mockup's sample data.
- The CHECK printed exactly the expected line.
- A one-byte-modified copy of the zip fails with `rotate: artifact changed since 2026.08.18; add a release record`.

## Change PC3: run the hub on Node 24 LTS instead of Node 22. PROPOSED 2026-12-01; not applied. ON HOLD with the hosting (Lewis, 2026-12-02: "Hold")

**Why** (checked 2026-12-01 with `az webapp list-runtimes --os linux`, signed in to FLI-Staging):
- `NODE:22-lts` support is "Near", with end of life on **2027-04-30**, about five months after go-live.
- `NODE:24-lts` is Active, with end of life on 2028-04-30.
- The build machine already runs Node v24.18.0. All 52 tests and every CHECK in the step 8 report ran on
  Node 24, so the code is proven on 24 and not on 22.
- The hub has no npm dependencies (Constraints), so there is no package compatibility to recheck.

**The change.** Four places pin Node 22 today:
1. `infra/main.bicep`: `linuxFxVersion: 'NODE|22-lts'` becomes `'NODE|24-lts'`, and the header comment changes
   to match. The pipe form is the ARM property's format, as Learn's
   [Create an App Service app by using Bicep](https://learn.microsoft.com/en-us/azure/app-service/provision-resource-bicep)
   shows (`linuxFxVersion="NODE|20-lts"`).
2. `.github/workflows/test.yml`: `node-version: 22` becomes `24`.
3. `infra/README.md`: the resource table and the "not verified" note.
4. This plan, step 7: "a Node 22 web app" becomes "a Node 24 web app".

**Proof**
- CHECK `node scripts/verify.mjs runtime`. This is a new subcommand that reads the major version in
  `main.bicep`'s `linuxFxVersion` and in the workflow's `node-version`. EXPECT
  `(?m)^runtime: bicep NODE\|24-lts; ci node 24; match$`. It also needs a negative fixture: a workflow with
  `node-version: 22` must fail with `runtime: FAIL; bicep 24 != ci 22`.
- CHECK `az bicep build --file infra/main.bicep` gives exit 0, and the W2 what-if (step9-part1.md) still
  shows 6 Create and 0 Modify or Delete.
- CHECK `node scripts/verify.mjs ci`. Its EXPECT is unchanged (`ci: workflow runs npm test`).

**No change** to scope, acceptance criteria, thresholds or cost. The runtime version is not a governed
value. It changes plan text, so it goes to Lewis rather than being made as a ruling.

**If declined:** stay on Node 22, and add follow-up F-runtime to move before 2027-04-30.

## Steps

### 0. Repo, hook and guard (after PC1 approved and P4)
> *Superseded 2026-12-02 by PC1 (approved 2026-12-01).* `scripts/check-client-names.mjs`, the
> denylist-must-not-be-empty rule and its CHECK below were never built. PC1's `check-commit-guard.mjs` replaces
> them. Step 0's live proofs are PC1's CHECKs (`--self-test` and `--all`) plus `verify.mjs step0`. The original
> text is kept below for history.

- Order of work:
  1. `git init`, with the branch `hub-mvp-draft`.
  2. Add `.gitignore`, which ignores `node_modules/`, `.env*`, `*.log` and `test-output/`. It does *not*
     ignore `docs/mockup/shots`.
  3. Write `scripts/check-client-names.mjs`, `.githooks/pre-commit` and `scripts/verify.mjs`. Step 0 writes
     the `step0` subcommand, and Builder C adds the others later.
     - The scanner takes `--denylist <path>`. The default is the `%USERPROFILE%` path below, and only the test
       passes another path.
     - The hook test's temporary clone sets its own `core.hooksPath`, because that setting is local and is not
       cloned.
  4. Set `git config core.hooksPath .githooks`.
  5. Run the full scan.
  6. Only then make the first commit (`docs/`, `.gitignore`, the scripts) on `main`, then branch
     `hub-mvp-draft`.
- The scanner reads `%USERPROFILE%\.fli\client-denylist.txt` and prints `loaded N names`. It **fails if N is
  0** or the file is missing.
- `scripts/verify.mjs step0` runs these internally:
  - the scan;
  - a check that `core.hooksPath` is `.githooks`;
  - a hook test in a temporary clone: a commit containing `TEST-DENY-TOKEN` (with that token in a temporary
    denylist) must be refused;
  - a check that the work tree is clean.
- ~~CHECK `node scripts/check-client-names.mjs --all`. EXPECT `(?m)^loaded [1-9]\d* names; 0 matches$`.~~
  *Superseded by PC1 (2026-12-02 note).*
- CHECK `node scripts/verify.mjs step0`. EXPECT `(?m)^step0: hooksPath ok; deny-test refused; tree clean$`.

### 1. Registry (AC3)
- `registry/tools.json` holds 10 entries: the 7 tools from spec §3, plus Rapid Link, Report and Info.
  Placeholders are used until real values arrive:
  - `https://example.invalid/…` URLs for the three AWS modules;
  - `ownerContact` set to `owner-tbc@example.invalid`.
- `src/registry.mjs` validates every field in spec §5.5, plus:
  - `ownerContact` must be an email address whose local part is a role (one of `team`, `lead`, `owner`,
    `support` or `tbc`), never a person's name;
  - `owner` must use role words;
  - roles must match `^Hub\.[A-Za-z]+\.User$`;
  - `health.source` must be `http`, `azure-vm` or `none`, and a `none` source must have no URL;
  - a `desktop` entry needs `version` and `published`;
  - ids must be unique.
- `owner` role words are: `lead`, `owner`, `team`, `manager`, `admin`.
- `package.json` sets `"test": "node --test"` and has no dependencies.
- `.github/workflows/test.yml` (Builder A) runs `npm test` only. It is written but **not pushed** (P2).
- CHECK `node scripts/verify.mjs registry-tests`. It runs `node --test test/registry.test.mjs` and prints the
  pass and fail counts. EXPECT `(?m)^registry-tests: pass (1[0-9]|[2-9]\d), fail 0$`. That means at least 10
  tests, including one rejection test per rule above.
- CHECK `node scripts/verify.mjs ci`. EXPECT `(?m)^ci: workflow runs npm test$`.

### 2. Principal, roles and fail-closed (AC2)
- `src/auth.mjs` decodes `X-MS-CLIENT-PRINCIPAL`:
  - Roles are the values of claims whose `typ` equals the principal's `role_typ`. Claims of type `roles` are
    also accepted.
  - A missing header, bad Base64 or bad JSON gives 401.
- **At startup, `src/server.mjs` refuses to run** in either case:
  - `WEBSITE_SITE_NAME` is set (so it is running in App Service) and `WEBSITE_AUTH_ENABLED` is not `True`;
  - `HUB_DEV_PRINCIPAL` and `WEBSITE_SITE_NAME` are both set.
- Fixtures copy the principal shape from the Learn page cited above, and their header comment cites the URL.
- CHECK `node scripts/verify.mjs auth-tests`. EXPECT `(?m)^auth-tests: pass ([7-9]|\d{2,}), fail 0$`. The
  7 or more tests cover:
  - `role_typ` roles;
  - `roles` claims;
  - a principal with only `Hub.PipeLearn.User` gets `available:true` for `pipelearn` alone;
  - no header → 401;
  - bad Base64 → 401;
  - startup refused when auth is disabled in App Service;
  - startup refused for a dev principal in App Service.

### 3. Health (AC4)
- `src/health.mjs` handles the three sources:
  - **`azure-vm`:**
    - Requests a token at `IDENTITY_ENDPOINT` with `resource=https://management.azure.com/`, the
      `client_id` of the user-assigned identity, and the `X-IDENTITY-HEADER` header.
    - Reads `PowerState/*` from ARM `instanceView`.
    - `running` gives **Live**, under P1.
    - `starting`, `stopping`, `deallocating`, `deallocated` and `stopped` give **Asleep**. `starting` is
      labelled "waking".
    - Any other state, an error, or a timeout over 5 s gives **Down**.
    - The window from `hosting.yaml` labels Asleep.
  - **`http`:** a 2xx within 5 s gives Live; anything else gives Down.
  - **`none`:** the registry status, with `monitored:false`.
- Results are cached for 60 s.
- Fixtures are hand-written from the documented `instanceView` shape. No live Azure call is made.
- CHECK `node scripts/verify.mjs health-tests`. EXPECT `(?m)^health-tests: pass (1[0-9]|[2-9]\d), fail 0$`.
  The 10 or more tests cover:
  - each power state above;
  - HTTP 500 → Down;
  - timeout → Down;
  - `none` → `monitored:false`;
  - the token request includes `client_id=`.

### 4. Server, platform bar and UI (AC2, AC3, AC5, AC6)
- **Server (`src/server.mjs`):**
  - Serves `public/` and `GET /api/me`, `/api/tools`, `/api/health`, `/api/announcements` and
    `/api/registry-report` (admin only).
  - The static handler resolves each path and refuses anything outside `public/`.
- **`public/`** is the mockup turned into real views:
  - **Platform bar (spec §5.1).** It is also served as a standalone `bar.js` for Phase 2. Contents: the app
    switcher, the FLI wordmark and Hub, the search box (Ctrl+K), and the user menu. The notification bell is
    shown as inactive until Phase 2.
  - **Home:** tiles, the Ask box, and announcements from `content/announcements.md`. The widget slots say
    "Coming in Phase 2".
  - **Catalogue:** tools the user can't access are greyed out, with "Request access (email owner)" as a
    `mailto:` link to the tool's `ownerContact`.
  - **Registry search.**
  - **Admin view:** for `Hub.Admin` only. It shows the registry, each tool's live health, and the schema
    result.
- **Ask box:** limited to 1,000 characters. It opens `https://<rag>/?q=<encoded>` in a new tab, with the
  warning "asks straight away".
- **Desktop tiles:** show `version · published`, and link to the D9 URL.
- **`scripts/release-check.mjs --cga <releases dir>`:**
  - Compares the registry's CGA `version` with the highest folder name in that directory matching
    `^v\d+(\.\d+)*$`. It lists names only and never opens files. It ignores `new-preview-*`.
  - CGA's `published` date is entered by hand at release, because the folder timestamps are not release
    dates.
  - The script is kept **out of** `npm test` and CI, because its paths are on Lewis's machine.
  - ~~Rotate Coordinates is handled by P5 (a manual step-9 check).~~ *Superseded 2026-12-02: PC2 (approved
    2026-12-01) automates the Rotate check, and P5's manual check is withdrawn.*
- **`scripts/ui_check.py --principal <role>`** starts the server on a free port with `HUB_DEV_PRINCIPAL`,
  runs its checks, then stops the server.
- CHECK `node scripts/verify.mjs server-tests`. EXPECT `(?m)^server-tests: pass ([3-9]|\d{2,}), fail 0$`. The
  tests cover:
  - `GET /../registry/tools.json` and `/%2e%2e/…` both give 404;
  - the admin-only route gives 403 without `Hub.Admin`;
  - adding a valid fixture entry to a temporary registry makes it appear in `/api/tools` with no code change.
- `ui_check.py` prints only its result line. Server logs go to `test-output/server.log`.
- CHECK `python -I scripts/ui_check.py --principal Hub.PipeLearn.User`. EXPECT
  `(?m)^pipelearn available; 9 greyed with mailto request-access; admin hidden; bar ok; bar.js served; ctrl-k opens search; announcements shown; ask maxlength 1000; ask warning shown; ask href ok; not-monitored label ok; 0 failures$`.
- CHECK `python -I scripts/ui_check.py --principal Hub.Admin,Hub.RapidCGA.User,Hub.RotateCoordinates.User`.
  EXPECT `(?m)^admin visible; health and schema shown; cga v3\.0\.1 link ok; rotate link ok; 0 failures$`.
- CHECK: the release check now uses PC2's two-tool CHECK and EXPECT (see PC2).

### 5. Responsive, accessibility, client names (AC7, AC9)
- `ui_check.py --a11y` visits all four views at widths 390 and 1280. It checks:
  - `scrollWidth <= innerWidth`;
  - contrast is at least 4.5:1, or 3:1 for text of 24px and above, using an in-page WCAG calculation. Text
    whose background can't be worked out (an image, a gradient or alpha) **fails**;
  - every interactive element is reachable by Tab and has a visible focus outline;
  - there are no console errors.
- CHECK `python -I scripts/ui_check.py --a11y`. EXPECT `(?m)^8 view-widths; 0 failures$`.
- CHECK (added 2026-12-02 after Lewis's feedback "your icons are off") `python -I scripts/ui_check.py --icons`.
  EXPECT `(?m)^icons: 10 marks checked; 0 failures$`. Every tool mark's artwork must be centred within 1.5
  viewBox units, keep at least 6 units of padding, and show in colour on locked cards. Red before the fix:
  `icons: 10 marks checked; 29 failures`.
- ~~CHECK `node scripts/check-client-names.mjs --all`. EXPECT `(?m)^loaded [1-9]\d* names; 0 matches$`.~~
  *Superseded 2026-12-02 by PC1. Step 5's live client-names proof is PC1's
  `node scripts/check-commit-guard.mjs --all`.*

### 6. Change list for the tenant admin (D8)
- Write `docs/change-list-entra-dns.md`. Each item gives exact values, the reason, and how to undo it.
  1. A user-assigned managed identity, `id-fli-hub`. Record its client ID and object (principal) ID.
  2. An app registration, `FLI Hub` (single tenant):
     - redirect URI `https://<HUB_HOST>/.auth/login/aad/callback`;
     - **no secret**.
  3. A federated credential on that registration:
     - issuer `https://login.microsoftonline.com/<tenantID>/v2.0`;
     - subject = the identity's **object (principal) ID**;
     - audience `api://AzureADTokenExchange`.
  4. The app setting `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID`, holding the identity's **client ID**.
  5. App roles `Hub.Admin`, plus one `Hub.<Tool>.User` for each of the 10 entries.
  6. Groups `FLI-Tool-<Tool>-Users`, each assigned to its hub role and to the tool's own registration where
     there is one.
  7. **Reader** for `id-fli-hub`, scoped to the Rapid RAG VM resource only.
  8. A DNS CNAME `<HUB_HOST>` → `<app>.azurewebsites.net`, plus the TXT `asuid` record.
  9. The D9 SharePoint library, readable by FLI staff only.
- CHECK `node scripts/verify.mjs changelist`. EXPECT
  `(?m)^changelist: 9 items; fic issuer/subject/audience present; secret mentions are negations only$`.

### 7. Infrastructure as code (no deploy)
- `infra/main.bicep` follows Twin's secretless pattern. It defines:
  - a Linux B1 plan, created only if `existingPlanId` is empty;
  - a Node 22 web app, HTTPS only;
  - the identity `id-fli-hub`;
  - Easy Auth: single tenant, sign-in required, secret setting name `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID`;
  - a custom domain with a managed certificate.
- `infra/README.md` gives the deploy steps.
- CHECK `node scripts/verify.mjs bicep-secrets`. EXPECT
  `(?m)^bicep-secrets: 0 secret params; 0 \*_SECRET settings; override setting present$`.
- **MANUAL (Lewis):** `az bicep build` and `what-if`, after he approves installing the Azure CLI.

### 8. Pre-deploy report (end of the unattended work)
- `docs/evidence/hub-mvp-build-report.md` records every CHECK with its output, plus "Rulings I made".
- **The build stops here** and goes back to Lewis.

### 9. Deploy and manual checks (Lewis-gated, in this order)
1. **D10 values are in.** CHECK `node scripts/verify.mjs golive`. EXPECT `(?m)^golive: 0 placeholders$`.
   It fails while any `example.invalid` URL or `owner-tbc` contact remains.
2. *(Withdrawn: PC2 automates the Rotate check.)*
3. Lewis approves the spend (about £9.86/month), the Azure CLI install, and the change list.
4. The tenant admin carries out the change list.
5. The resources are deployed.
6. **MANUAL (tenant admin), AC8:** the auth configuration shows the override setting, and the app
   registration has 0 secrets.
7. **MANUAL (Lewis or the tenant admin), AC1:** signing in with a personal Microsoft account outside the FLI
   tenant gives an Entra error. `curl -i https://<HUB_HOST>/api/tools` with no cookie gives 302 or 401,
   never 200.
8. **MANUAL (Lewis), AC2:** a real FLI account assigned only to `FLI-Tool-PipeLearn-Users` sees PipeLearn as
   available and the other 9 greyed out.
9. **MANUAL (Lewis), AC4:** while the RAG VM is deallocated the tile shows Asleep, and during the window it
   shows Live.

Each check is recorded in `docs/evidence/`.

### 10. Gate
The plan-reviewer reviews in gate mode. No merge to `main` until the gate passes and Lewis approves the merge
in his own words. No push until Lewis approves (P2).

### 11. UI rules conformance (PC4, added 2026-12-02; PROPOSED, for plan review before build)

**Why.** Lewis, 2026-12-02: "make sure that moving forward these changes and additions are following our UX/UI
specs md file". On the same day he ruled that the hub follows the "UI rules" section of
`claude-config/docs/UI_HANDOFF-session-monitor.md` but keeps the FLI palette. The rules, numbered R1 to R12,
are in [docs/ui-rules.md](ui-rules.md). This step closes the gaps found by the 2026-12-02 audit. Static
audit: `ui_audit.mjs`. Browser audit: booked queue row 114. Both read-only.

**Gaps found**

| Rule | Gap | Fix |
|---|---|---|
| R1 spacing | 80 off-scale spacing declarations: 60 in `styles.css`, 14 in the `bar.js` CSS, 6 in `bar-demo.html` (10, 6, 14, 18, 5, 9, 2, 3, 1, 20, 22, 28, 36, 64 and 70 px) | Snap each one to 4, 8, 12, 16, 24, 32 or 48, keeping inside-a-group spacing below between-group spacing. Input paddings that leave room for an icon (36 px, 70 px) become 32 px and 48 px. |
| R2 boundaries | The field border `#8A99A8` on white is 2.92:1 and the bar search border `#5C7590` on navy is 2.97:1 (under 3:1). The interactive tile and card edge `#E2E6EA` is 1.18:1. | Field borders become `#6B7B8C` or darker (at least 3:1, computed and listed). Clickable tiles and cards (`.tile`, `.tc`, `.ritem`) get a boundary of at least 3:1. Static cards that only group content stay as they are. Focus rings already pass: `#006B6F` on light, and `#5EC3E7` on navy at 7.05:1. |
| R3 targets | The "Only tools I can use" checkbox `#catMine` is 13 × 13 px | Make the whole label at least 24 px tall and the input itself at least 24 × 24 px. |
| R4 states | 0 `:active` rules; 0 loading or disabled styles except the bar's one `[disabled]`; focus rules partly use `:focus` | Every interactive class gets hover, `:focus-visible`, `:active` and disabled. The Ask button gets a loading state (`aria-busy`) while it opens. |
| R5 keyboard | No arrow keys within lists. Escape already closes the bar menus and the nav. | Arrow keys move focus within the home tile grid, the All tools cards and the search results, and Enter opens the focused tool. Tab order stays the same. |
| R6 one primary | All tools shows up to 4 filled buttons (navy "Open", teal "Download") per view, and Home shows the Ask button plus 3 filled example chips | One `.btn-primary` per view: the Ask button on Home, the search box's Ask on Search, none on All tools and Admin. Card actions become secondary (outline). The chips become outline style. |
| R7 motion | One transition (the drawer) animates `visibility` with the default easing | Transform and opacity only, 200 to 300 ms ease-out on enter and ease-in on exit. `visibility` switches with no animation. The existing reduced-motion block stays. |
| R8 live updates | No live refresh exists, so nothing moves under the user | No change. The CHECK asserts that no list re-renders after load. |
| R9 waiting item most prominent | Not applicable (no "waiting on you" items until Phase 2) | Follow-up F6: apply this rule when Phase 2 widgets arrive. |
| R10 timestamps | Dates and times are absolute only ("1 Dec 2026", "07:49") | Show relative text ("today", "yesterday", "3 days ago", "4 min ago") inside `<time datetime>`, with the absolute date and time in `title`. |
| R11 loading, empty, error | Loading is the text "Loading…"; the error says "Reload to try again" without saying what to check; the search empty state doesn't explain itself | Skeleton placeholders for tiles, cards, announcements and the admin table. Errors name what failed (which API) and what to check (sign-in, network, or the hub's `/healthz`). Every empty state says what would appear and why it is empty. |
| R12 copy | 3 em dashes in docs tables (`change-list-entra-dns.md:109`, `hub-mvp-build-report.md:33`, `step9-part1.md:55`), and "–" placeholders in the UI | Replace with words ("none", "not checked yet"). British English is checked by a word list over the UI copy. |

**CHECKs**
- CHECK `node scripts/verify.mjs ui-rules`. This is static and covers R1, R7 and R12. EXPECT
  `(?m)^ui-rules: spacing 0 off-scale; motion ok; em dashes 0; us spellings 0$`.
  - Spacing covers `styles.css`, the `bar.js` CSS and `bar-demo.html`.
  - Motion means `transition` uses only transform and opacity, 100 to 300 ms, with ease-out or ease-in, and a
    `prefers-reduced-motion` block exists.
  - Em dashes are counted across every tracked text file.
  - US spellings means a fixed word list in UI copy, CSS property names excluded.
  - Negative fixture: `test/verify-fixtures/ui-rules-bad.css` must fail with each fault named.
- CHECK `python -I scripts/ui_check.py --rules`, booked through `run_booked`. This is the browser check for R2,
  R3, R4, R5, R6, R8, R10 and R11, run on 4 views at 2 widths. EXPECT
  `(?m)^rules: 8 view-widths; targets ok; one primary; boundaries ok; states ok; arrows ok; no reflow; times ok; skeleton empty error ok; 0 failures$`.
  - Targets: every visible interactive element is at least 24 × 24 px.
  - One primary: at most one visible `.btn-primary` per view, and no other filled action button.
  - Boundaries: field and clickable-card borders, and the focus ring, are at least 3:1 against what is next to
    them.
  - States: every interactive class has hover, focus-visible, active and disabled rules.
  - Arrows: ArrowRight and ArrowDown move focus within the grid and the results, and Enter opens.
  - No reflow: a MutationObserver sees no list re-render in the 5 s after load.
  - Times: every `<time>` has a relative text and an absolute `title`.
  - Skeleton, empty and error: delaying `/api/tools` shows skeletons; failing it with a 500 shows an error
    naming `/api/tools` and what to check; a search with no matches shows an empty state that says why.
  - It must fail on today's code first (red), then pass (green).
- The existing EXPECTs stay as they are: `--principal` (both), `--a11y`, `--icons`, `node --test`, the guard,
  and `step0`.

**Scope and stop conditions.**
- The FLI palette is kept, and no brand colour changes (field borders use a new grey, listed in the
  evidence).
- The admin page layout is kept (Lewis, 2026-12-02).
- No new dependencies.
- If a fix would need a different brand colour or an admin layout change, stop and go back to Lewis.

**Records.** Every commit for this step names the rule(s) it serves (R1 to R12). Evidence goes in
`docs/evidence/ui-rules-conformance.md`.

## Out of scope or follow-ups

- **F1:** a Digital Twin bicep change to accept `existingPlanId`, so it can share the hub's plan. This is a
  change to Digital Twin.
- **F2:** health endpoints in PipeLearn and FLI Time (Phase 2).
- **F3:** federating Rapid Link, Report and Info with Entra (an AWS-side change). Their URLs and owner are
  decision D10.
- **F4:** PipeLearn moving to Easy Auth.
- **F5 (D9, Lewis 2026-12-01):** the hub hosts the desktop downloads itself once the platform is live. This
  means storage reachable only through the hub's sign-in, for example Blob with no public access, served by
  the hub API using its managed identity. That needs its own plan and a Storage Blob Data Reader role
  assignment on the identity (an identity change).
- **F6 (UI rule R9):** when Phase 2 adds "waiting on you" items (for example FLI Time approvals), they become
  the most visually prominent thing on the screen.
- **F7 (Lewis 2026-12-02):** replace the placeholder tool marks with the real FLI logo artwork per tool (with
  D10).
- Phase 2: widgets, Teams notifications, and adding `bar.js` to the tools.

## Builder file ownership (when parallelised)

| Builder | Owns |
|---|---|
| A | `src/`, `test/`, `registry/`, `package.json`, `.github/workflows/test.yml` (steps 1 to 3) |
| B | `public/`, `content/`, `scripts/ui_check.py`, `scripts/release-check.mjs` (steps 4 and 5; starts once the `/api/tools` shape from step 2 is fixed) |
| C | `infra/`, `docs/change-list-entra-dns.md`, and the later `scripts/verify.mjs` subcommands (`changelist`, `bicep-secrets`, `golive`), in steps 6 and 7 |

The `*-tests` and `ci` subcommands of `verify.mjs` belong to Builder A. Builders add their subcommands in
separate functions in separate files under `scripts/verify/`, so no two builders edit the same file.

Step 0 is done first, by one session.

## Review record

**Revision 1, 2026-11-30: APPROVED WITH CHANGES (10).** All ten are applied in revision 2:

1. Every CHECK is now a single `node`/`python` command with a regex EXPECT, and `ui_check.py` manages the
   server itself.
2. AC2, AC3, AC4 and AC6 proofs are added, along with `package.json`, CI (P2), the release check, and step-9
   manual checks.
3. The AC4 window is raised with Lewis as P1, not changed silently.
4. The platform bar, plus health and schema in the admin view, are added.
5. The token request passes `client_id`. Verified in the Learn managed-identity page.
6. Roles are read via `role_typ` and `roles`, and startup is refused without `WEBSITE_AUTH_ENABLED`. Both
   verified on Learn.
7. A path-traversal test is added.
8. Step 0 is reordered. The denylist comes from Lewis (P3), and an empty list fails the scan.
9. Exact federated-credential values are given, and the client ID goes in the app setting. Verified on Learn.
10. `ownerContact` is validated, with a placeholder until supplied.

Reviewer rulings adopted:
- Undetermined text backgrounds fail the contrast check.
- The Ask box is limited to 1,000 characters.
- Power-state mapping as in step 3.

**Revision 2, 2026-12-01: APPROVED WITH CHANGES (6).** All six are applied in revision 3:

1. **Release check.** CGA's "latest" is the highest `^v…$` folder, its path is passed as an argument, and
   the script is kept out of CI. Rotate becomes a manual step under P5. Checked: `app-amin/dist` holds only
   `RotateCoordinates/` and a zip, and `cga/releases` holds `new-preview-*` folders as well as `v*` ones.
2. **CHECKs.** One `(?m)` EXPECT per CHECK, on one line. The test EXPECTs assert minimum pass counts through
   `verify.mjs *-tests`, and `ui_check` logs go to a file.
3. **CI.** A CI workflow is added, owned by Builder A, with a CHECK. It is not pushed.
4. **Platform bar proof.** ui_check output tokens are added for the bar, `bar.js`, Ctrl+K, announcements, the
   Ask box's 1,000-character limit and warning, and the `mailto:` target.
5. **`verify.mjs`.** Step 0 writes it, the clone sets its own `hooksPath`, and the denylist path is an
   argument.
6. **Go-live.** A placeholder check is added at step 9.

Reviewer ruling adopted: amend spec AC4 before the build if P1 is accepted.

Noted (from both rounds):
- `.gitignore` no longer ignores `docs/mockup/shots`.
- The new check scripts are not yet shown to fail on bad input. The builder adds one negative fixture for each
  `verify.mjs` subcommand.
- One identity is used for both the federated credential and ARM Reader. This is acceptable; splitting it
  would add a second identity for the tenant admin to create.
