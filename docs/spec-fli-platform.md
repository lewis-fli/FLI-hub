# Spec: FLI Hub, one front door for FLI's tools

| | |
|---|---|
| Status | Draft 6, 2026-12-04: catalogue cards, AC2, AC4 and the type line amended for the approved UI polish (Lewis's D1 answer "Yes, exactly as worded (Recommended)"; plan-ui-polish.md PC6). Draft 5, 2026-12-02: AC9 amended per PC1 (Lewis's gate answer D4). Draft 4, 2026-12-01: AC4 amended per P1. Draft 3, 2026-11-30. Plan-reviewer verdict on draft 1: APPROVED WITH CHANGES (7), all applied (see §13). Lewis answered D3, D5, D7 and D8 on 2026-11-30 (§10). D1 (the name) is still open. |
| Working name | **FLI Hub** (to be decided, see D1) |
| Evidence | [research-platform-consolidation.md](research-platform-consolidation.md) (sources S1 to S24) and the project survey in §3 |
| Mockup | [mockup/index.html](mockup/index.html) (static, sample data only) |
| Flow | This is the **spec** step. Next come a plan at `docs/plan-fli-hub-mvp.md`, a plan-reviewer review, the build, and the gate. Nothing is built until Lewis approves this spec and the decisions in §10. |

## 1. Problem

FLI has built a family of tools that each live somewhere different. Each has its own address and its own way
of signing in, and two of them are desktop exes:

- Rapid RAG is on a GPU VM.
- PipeLearn is a Static Web App.
- FLI Time is Kimai.
- Digital Twin is on App Service.
- Rapid SCC Scan is a single HTML file.
- Rapid CGA and Rotate Coordinates are desktop exes.

Staff have to know what exists, where it lives and how to get in. Each new tool adds another address and
another sign-in model to look after.

## 2. Goal and non-goals

**Goal.** Give staff one address and one sign-in, with a home page that shows:

- every tool they can use;
- what needs their attention in each tool (timesheet, training, jobs);
- a search box that also answers questions through Rapid RAG.

Adding a tool should need no hub code change. It takes three things:
- a registry entry;
- one new app role on the hub's own Entra app registration;
- a group assigned to that role.

The role and the assignment are identity changes, so Lewis approves them each time (§6).

**Non-goals (v1)**
- **No rewrite or merge of the tools.** Each tool keeps its own code, data, deployment and navigation. The
  research recommends a portal plus a registry and strangler-fig changes later, not a big-bang rewrite (S2,
  S4).
- **No shared database between tools.** The hub reads from the tools' own APIs.
- **No hosting of desktop tools.** Rapid CGA processes client ILI data on engineers' machines. Moving that into
  a web service is a client-data decision, not part of this spec. The hub only lists desktop tools, with
  their downloads and release notes.
- **No external (client or operator) users in v1.** Internal FLI staff only. External access to the hub, SCC
  Scan and the Rapid Link/Report org model is a later phase (see D6).
- **No Backstage or micro-frontend framework** (S5, S6).

## 3. What exists today (surveyed 2026-11-30)

| Tool | What it is | Stack | Hosting now | Sign-in now | Status |
|---|---|---|---|---|---|
| **Rapid RAG** | Q&A over about 2,780 pipeline conference papers, answers cite their papers | Python, NumPy hybrid retrieval, llama.cpp (Granite) | Azure GPU VM in Poland Central with set running hours; stops itself when idle | Entra through oauth2-proxy; managed identity; limited to the FLI domain | **Live** since 2026-11-06 |
| **PipeLearn** | Training and self-assessment for about 20 engineers | Vite with plain JS; Node Azure Functions; Table Storage | Azure Static Web Apps (Free), `*.azurestaticapps.net` | SWA's *pre-configured* Entra provider, with the FLI domain checked in the API (see §6.3) | **Live** |
| **FLI Time** (Rapid PM) | Kimai 2.73 with FLI job numbers, approvals, budgets and utilisation | PHP/Symfony, MariaDB | Laptop only; Azure host planned | Kimai's own login; Kimai supports SAML (S12) | Prototype, UI rework in progress |
| **Digital Twin** | 3D joints with ILI features matched across runs | Flask, Three.js | Not deployed; App Service B1 files are ready | Easy Auth, single tenant, no secrets (planned) | Prototype |
| **Rapid SCC Scan** | SCC susceptibility screening and incident explorer | Static HTML with ECharts | Single HTML file on SharePoint | None | Prototype rev 3; internal only until the technical director signs it off |
| **Rapid CGA** | Corrosion growth from 2 or 3 ILI runs | Python desktop exe (Dash, pywebview) | Engineers' laptops | None | Live internal tool, v3.0.1 |
| **Rotate Coordinates** | Rotates weld survey point pairs in a CSV | Python desktop exe | Shared as a zip | None | Delivered |
| **Rapid Link / Report / Info** | Existing Rapid portal: ILI analysis, repair plans, pipeline data, with an org selector | Unknown; no source under `~/dev` | **AWS** (Lewis, 2026-11-30) | Unknown; its own login is assumed until confirmed | Hosted; owner and auth to confirm |

These are research and one-off work, not tools, and are out of scope:
- satellite-leak-detection;
- the ML modelling notebooks (which hold client data);
- the API 1176 comparison (which holds copyrighted standard text);
- the public website.

## 4. Approach: a portal with a registry, behind one domain and one sign-in

The research compares four patterns (S1 to S6). For a small team the clear fit is **(a) a thin portal shell
with SSO and a tool registry**. We borrow one idea from micro-frontends: a shared platform-bar script that
web tools can include.

```
                      hub.<domain>   (DNS CNAMEs on the company domain; no Front Door, see §8)
                              │
        ┌─────────────────────┼──────────────────────────────────────────────┐
        │                     │                                              │
   FLI Hub shell        tool subdomains (each tool keeps its own app & data)   downloads
   App Service B1       rag.<domain> → Rapid RAG VM                            SharePoint (D9)
   (shared w/ Twin) +   Rapid Link/Report/Info → existing AWS URLs (links)
   Easy Auth (no        learn.<domain> → PipeLearn SWA                         (CGA, Rotate)
   secrets) + small     time.<domain> → FLI Time (Kimai)
   API                  twin.<domain> → Digital Twin
        │               scc.<domain>  → SCC Scan (static, once hosted)
        │
        ├── registry (tools.json in the repo; admin view reads it)
        ├── health poller (each tool's /health)
        └── home-widget adapters → each tool's own API, called as the signed-in user
```

We use subdomains rather than paths. This is a design judgement, not something the docs state. Application
Gateway passes the full path through to the app (S15), so a tool that expects to sit at `/` would need its
URLs rewritten. Kimai is the main case. SSO still works across subdomains because every app trusts the same
Entra tenant.

## 5. Features (v1 = MVP; later phases in §9)

### 5.1 Platform bar (every hub page; optional in each tool)
A slim navy bar, like the M365 waffle bar, holding:
- an app switcher;
- the FLI wordmark and "Hub", linking home;
- global search (Ctrl+K);
- notifications;
- the user menu.

Web tools can opt in by adding one `<script src="https://hub.<domain>/bar.js">`. The bar sits above the tool's
own navigation and does not replace it. That is the lesson of Atlassian's 2018 navigation (S17).

### 5.2 Home
- Greeting and an **Ask Rapid RAG** box.
  - **v1:** submitting it opens Rapid RAG at `?q=…`, which **asks the question straight away**
    (`rapid-rag-github/src/ui/js/app.js`, the `?q=` handler) and uses GPU time. The box says so: "Opens
    Rapid RAG and asks".
  - A pre-fill-only mode would be a change to Rapid RAG, which needs its owner's agreement.
  - **Phase 3:** an inline answer on the home page.
- **Your tools:** tiles from the registry, filtered by the user's Entra app roles and grouped by category, each
  with a live status:
  - Live
  - Pilot
  - Asleep (Rapid RAG outside its hours, or idle)
  - Desktop download
- **Widgets** (Phase 2; empty placeholders in v1):
  - My week (FLI Time)
  - My training (PipeLearn)
  - Recent questions (Rapid RAG)
  - Jobs I'm on (FLI Time)
  - Announcements (hub-owned)

### 5.3 Tool catalogue
- Every tool in the registry, with filters for category and status.
- Each card shows the name, purpose, owner, status, how it opens (web / desktop download with version /
  opens Rapid RAG). The access role it needs is shown on the admin page (Tool registry), not on cards.
- Tools the user can't access are marked **No access**, with a **Request access** link to the owner.
  - **v1:** this is a `mailto:` link or a Teams deep link to the tool's owner role.
  - There is no Graph call. That would need admin-consented Mail.Send, and the hub calls no downstream API
    on the user's behalf.
  - It never grants access automatically.

### 5.4 Search
v1 searches registry entries and links (by name, tags, description). There is also an "Ask Rapid RAG about
'…'" action. Phase 3 groups results from the tools' own search APIs: papers (RAG), jobs (FLI Time) and
training (PipeLearn).

### 5.5 Tool registry
- `tools.json` lives in the hub repo, so a change to it goes through review like code.
- The admin view shows the registry and each tool's health, and checks entries against a schema.
- One entry:

```json
{
  "id": "pipelearn",
  "name": "PipeLearn",
  "category": "learning",
  "summary": "Pipeline-integrity training and self-assessment",
  "launch": { "type": "web", "url": "https://learn.<domain>" },
  "role": "Hub.PipeLearn.User",
  "health": { "source": "none" },
  "status": "live",
  "owner": "Training lead",
  "icon": { "letter": "P", "colour": "#00B0BE" }
}
```

`owner` is a role, not a person's name, so the registry holds no staff names. A desktop entry adds `version`
and `published`, which the release step fills in. AC6 reads them from there.

**Health sources in v1.** These are checked against the tools as they are today:

| Tool | Health source | Why |
|---|---|---|
| Rapid RAG | `"source": "azure-vm"`: the VM's power state from Azure Resource Manager, plus the running window in `hosting.yaml`. The hub shows Live, Asleep or Down. | `/health` listens only on 127.0.0.1, and every public request goes through oauth2-proxy, which has no skip route (`deploy/Caddyfile`, `deploy/oauth2-proxy.cfg`). A deallocated VM answers nothing. This needs the hub's managed identity to have **Reader** on the VM, which is an identity change for Lewis to approve. |
| PipeLearn | `"source": "none"`. The registry status is shown as is. | It has no health endpoint (`api/src`). Adding an anonymous `/api/health` is a PipeLearn change that needs its owner's agreement, so it is Phase 2. |
| FLI Time, Digital Twin, SCC Scan | `"source": "none"` until they are hosted. Then an `http` source, if each tool adds an unauthenticated health route. | Not deployed yet. |
| Desktop tools | Not applicable | |

The schema allows `source` to be `http` (with `url` and `expect`), `azure-vm` (with `resourceId` and
`window`) or `none`.

- `launch.type` is one of three values:
  - `web`, which opens in a new tab;
  - `desktop`, which links to the download plus the version and release notes;
  - `rag-ask`.
- Iframe embedding is **not** a launch type in v1, because of the routing, deep-link and sign-in problems
  described in S2.

### 5.6 Announcements and notifications
- **v1:** announcements come from a hub-owned markdown file.
- **Phase 2:** Teams activity-feed notifications through Graph (S20), not a separate hub inbox.

## 6. Identity and access

1. **One Entra tenant (FLI's), one app registration per tool, single-tenant only.**
2. **No client secrets.** The FLI tenant's policy blocks creating them; this is recorded in PipeLearn's
   `api/src/shared/auth.js`. Every web part therefore uses a credential that needs no secret:
   - **Hub shell:** App Service Easy Auth with a user-assigned managed identity as a federated identity
     credential (`OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID`). Confirmed in
     [Microsoft Learn: Configure Microsoft Entra authentication](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-provider-aad),
     section "Use a managed identity instead of a secret", checked 2026-11-30.
   - **Rapid RAG:** already secretless (oauth2-proxy with a managed identity).
   - **Digital Twin:** already planned this way.
   - **FLI Time:** SAML through an Entra Enterprise App (S12). SAML uses the IdP's signing certificate, not a
     client secret.
3. **PipeLearn is the exception, and the spec does not change it in v1.** It uses SWA's pre-configured
   provider, which lets *any* Microsoft account sign in (S11). The tenant boundary is enforced in its API,
   which allows FLI addresses only and fails closed. A later option is to move it to App Service with Easy
   Auth and a managed identity, which would put the boundary back at the front door (D4).
4. **App roles assigned to groups decide which tiles show.**
   - A token's `roles` claim carries only the roles of the app it was issued *for* (S7). The hub can only see
     roles on **its own** app registration.
   - So the hub's registration defines one role per tool, `Hub.<Tool>.User`, and the tile for each tool
     follows that role.
   - Each tool keeps its own registration and its own roles (for example PipeLearn's learner, manager and
     admin), and goes on enforcing them.
   - The two are kept in step by assigning the **same Entra security group** to the hub role and to the tool
     (for example `FLI-Tool-PipeLearn-Users`).
   - Adding a tool therefore means a new app role on the hub registration plus a group assignment. Both are
     governed identity changes, which Lewis approves and which D8 assigns to someone to carry out.
   - Assigning groups needs Entra ID P1 (S9). **Not verified:** whether FLI's M365 plan includes it (D3). If
     it does not, users are assigned one by one, which works but costs more effort. D3 is the first question
     to settle, because this design depends on it.
5. **The hub never grants access.** Hiding a tile is cosmetic; each tool still enforces its own authorisation.

## 7. Design system

- **Colours:** the palette from the official palette PDF, which Lewis ruled authoritative on 2026-09-24:

  | Role | Hex |
  |---|---|
  | navy | #142C47 |
  | logo blue | #5EC3E7 |
  | orange | #EF7A35 |
  | teal | #00B0BE |
  | dark teal | #007C80 |
  | green | #3AAA35 |
  | yellow | #FAD108 |
  | red | #E6332A |
  | purple | #775AA2 |
  | grey | #5C5C5C |
  | light grey | #E8E8E8 |

  PipeLearn and CGA still use the older "document style" set (navy #01002C and others). Bringing tools onto
  one set happens tool by tool, when each tool is next reworked. It is not a hub task.
- **Type:** the system UI font (Segoe UI on Windows, San Francisco on Mac); nothing to download (Lewis H5, 2026-12-04).
- **Look:** a light UI like PipeLearn, under a navy platform bar. Each product gets a coloured mark in the
  same family as the existing Rapid "R" tiles.
- **Accessibility:** text contrast of at least 4.5:1, visible focus, and a layout that works at 390px.

## 8. Hosting and cost: as cheap as possible (Lewis, 2026-11-30)

Prices are retail, in GBP, pay-as-you-go, from the
[Azure Retail Prices API](https://prices.azure.com/api/retail/prices), checked 2026-11-30. Monthly figures
assume 730 hours.

| Option | Price | Custom domain + free managed cert | Secretless Entra sign-in | Verdict |
|---|---|---|---|---|
| App Service **F1** (free) | £0 | **No.** Free allows 0 custom domains ([service limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)) | Yes | Rejected: the address would be `*.azurewebsites.net` only |
| App Service **B1** Linux, UK South | £0.0135/h ≈ **£9.86/month** | Yes | Yes (Easy Auth + managed identity FIC) | **Chosen** |
| **Hub on the same B1 plan as Digital Twin** | **£0 extra.** Billing is per VM instance, and apps on one plan share it ([App Service plans](https://learn.microsoft.com/en-us/azure/app-service/overview-hosting-plans), updated 2026-11-06) | Yes | Yes | **Recommended** once Digital Twin's B1 plan exists. Until then the hub's B1 plan *becomes* the shared plan, and Digital Twin deploys onto it. |
| Static Web Apps Standard | £8.12/month | Yes | **No.** Limiting it to one tenant needs a custom provider with a secret (S11), which tenant policy blocks | Rejected |
| Functions Flex Consumption | Near £0 at portal traffic (free monthly grant) | Yes ([Flex how-to](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-how-to)) | **Not verified.** The Flex plan page (updated 2026-11-17) says nothing about built-in auth | Not chosen; it can be revisited if confirmed |
| Front Door Standard | **£26.31/month** base fee, plus requests | n/a | n/a | **Dropped.** Use DNS CNAMEs on the company domain instead. Nothing extra to pay in Azure. |

- **Decision: one Linux B1 plan in UK South, about £9.86/month, shared by the hub and Digital Twin.**
  - Shared CPU and RAM is acceptable, because the hub is light: static pages plus a small API.
  - Scaling up later is a governed spending change.
- **Domain:** a subdomain of the company domain, for example `hub.frontlineintegrity.co.uk`, plus one CNAME
  per hosted tool.
  - These DNS records are live settings. The tenant admin or whoever runs the DNS adds them, from the plan's
    change list.
  - The exact names wait on D1 (the name).
- **No new spend on the existing tools.** Rapid RAG's VM, PipeLearn's SWA and the AWS-hosted Rapid modules
  keep their current hosting and cost.

## 9. Phases

| Phase | Delivers | Depends on |
|---|---|---|
| **0, Groundwork** | Registry file and schema; Entra app registration for the hub (managed identity FIC); app roles and groups for the tools that are live; DNS plan | D1 to D3 |
| **1, Hub MVP** | Shell on App Service; platform bar; home with tiles from the registry and roles; catalogue; health status; Ask box that hands over to Rapid RAG; downloads for CGA and Rotate; admin registry view | Phase 0 |
| **2, Joined up** | `bar.js` added to PipeLearn, Rapid RAG and FLI Time; custom subdomains; widgets from the tools' own APIs; Teams notifications | Each tool owner agrees; FLI Time hosted with SAML |
| **3, Search** | Grouped search across the tools' search APIs; inline RAG answer on the home page | Search endpoints in each tool |
| **4, Later and governed** | External client and operator access (Entra External ID or B2B); SCC Scan made public; Rapid Link/Report brought in; PipeLearn moved to Easy Auth | D4 to D6 and sign-offs |

## 10. Decisions for Lewis

These must be settled before the plan is written. Each is governed or changes scope.

| # | Decision | Status |
|---|---|---|
| D1 | Product name | **Open.** Lewis has no name yet, so "FLI Hub" stays as the working name. The name sets the subdomain, so it is needed before the DNS step in Phase 0, but not before the plan. |
| D2 | Domain and DNS | **Settled by D7:** subdomains on the company domain through CNAMEs, no Front Door (§8). Adding the records is a live change, made from the approved change list. |
| D3 | Does the M365 plan include Entra ID P1? | **Yes** (Lewis, 2026-11-30). Groups can be assigned to app roles, so §6.4 stands. |
| D4 | Does PipeLearn move off SWA's pre-configured provider? | Recommendation: yes, in Phase 4, with its own plan. Open, but not needed for the MVP. |
| D5 | Rapid Link / Report / Info | **Hosted on AWS** (Lewis, 2026-11-30). In v1 they are `web` links in the registry. Their sign-in stays separate until their owner federates them with Entra (for example an OIDC identity provider on the AWS side). That would be an AWS-side change, needing the owner's agreement. Health is `http` if they have a public health route, otherwise `none`. Still to find out: the owner, the URLs and how they sign in. |
| D6 | Will clients or operators ever sign in? | Not in v1. The registry allows for it. Open, but not needed for the MVP. Note that the Rapid modules' org selector suggests client-facing use. |
| D7 | Spending | **As cheap as possible** (Lewis, 2026-11-30). One shared Linux B1 plan, about £9.86/month, and no Front Door (§8). Any spend above this comes back to Lewis. |
| D8 | Who makes the Entra changes | **The tenant admin** (Lewis, 2026-11-30), working from a change list Lewis approves. |
| D9 | Who can open the desktop downloads? | **Staff only** (Lewis, 2026-12-01: "its a staff only download but the goal is that it gets hosted as well when this platform is ready to go"). **MVP:** a SharePoint library restricted to FLI staff. **Later:** the hub hosts them behind its own sign-in (plan F5). |

## 11. Acceptance criteria for the MVP (Phase 1)

The plan turns each of these into a CHECK/EXPECT pair.

1. **AC1 (manual check by Lewis or the tenant admin).** A user from outside the FLI tenant who opens the hub
   gets an Entra error, and no hub page or API returns 200 to them. The test identity is a personal Microsoft
   account outside the FLI tenant. The result is recorded in `docs/evidence/`.
2. **AC2.** An FLI user with only `Hub.PipeLearn.User` sees the PipeLearn tile as available. Every other tool
   is marked No access, with a Request access link to the owner. The automated test uses a stubbed Easy Auth principal header, and one
   manual check uses a real account.
3. **AC3.** Adding a valid entry to `tools.json` makes the new tile appear with no other code change. An
   invalid entry fails the schema check, which runs as a local test (`npm test`) and in the hub repo's CI. The
   repo host and CI are set in the plan, and pushing needs Lewis's approval.
4. **AC4** (amended in draft 4, per Lewis's P1 answer on 2026-12-01).
   - Rapid RAG's tile shows **Live** whenever the VM is running, including the idle period after the window.
   - It shows **Asleep** when the VM is deallocated, stopped, starting, stopping or deallocating.
   - It shows **Down** when the power-state call fails or returns an unknown state. This is tested against recorded Azure
   Resource Manager responses, then checked once by hand against the live VM. Tools with `source: none`
   show their registry status only.
5. **AC5.** Ask box: submitting text opens Rapid RAG at `?q=<text>`. The box warns that this asks the question
   straight away.
6. **AC6.** Desktop tiles link to the D9 download location for Rapid CGA and Rotate Coordinates, and show the
   `version` and `published` values from the registry. A test checks they match the latest release folder.
7. **AC7.** The hub works at 390px and 1280px with no horizontal scroll, and an automated accessibility check
   reports no contrast or focus failures.
8. **AC8 (manual check by the tenant admin).** The hub uses no client secret. The App Service auth
   configuration shows `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID`, and the app registration has no secrets.
9. **AC9** (amended in draft 5, per Lewis's PC1 approval on 2026-12-01 and his gate answer D4 on 2026-12-02).
   No client names appear in the repo, the registry or the sample data.
   - The check is the names-free commit guard (`scripts/check-commit-guard.mjs`), run on every commit by the
     pre-commit hook. It needs no list of names, and its self-test must catch 6 of 6 rules.
   - A local list of names kept **outside** the repo (`%USERPROFILE%\.fli\client-denylist.txt`, never
     committed) is optional. If it exists, the guard uses it too.
   - *Before draft 5: "The check uses a list of names kept outside the repo (a local file, never committed),
     run before each commit."*
   - All sample data uses generic labels ("Client A").

## 12. Risks

| Risk | Mitigation |
|---|---|
| The hub becomes a single point of failure for reaching the tools | Tools keep their own addresses; the hub only links to them (S4 warns about façades) |
| Design drift between the hub and the tools | Shared `bar.js` and one token file; tools adopt them when next reworked |
| The PipeLearn tenant boundary sits in code, not at the edge | Keep its fail-closed tests; schedule D4 |
| Rapid RAG is asleep when users click | Asleep status shown; wake-on-request is a Phase 2 option, needs the RAG owner's agreement |
| Kimai does not like running behind a proxy or under a path | Use a subdomain, not a path |
| Scope creep into rewriting tools | Non-goals in §2; any rewrite needs its own spec |

## 13. Review record

The plan-reviewer reviewed draft 1 on 2026-11-30. Verdict: **APPROVED WITH CHANGES (7)**.

Applied in draft 2:
1. **Health sources** are now set per tool, and AC4 is rewritten to match.
2. **Tool roles** now live on the hub's registration (§2, §6.4).
3. The Kimai subdomain choice is labelled a design judgement.
4. **Easy Auth without a secret** is corrected in the research note.
5. **AC5** now says the question is asked straight away.
6. **Download access** is now D9, the source of AC6's values and the CI are specified, and the client-name
   check uses a list kept outside the repo.
7. **AC1 and AC8** are marked as manual checks, with an owner and a test identity.

Reviewer rulings adopted:
- Request access is `mailto:` or a Teams deep link in v1.
- D8 and D9 are added.
- D3 is asked first.

Open fact: PipeLearn's SWA plan tier is unclear. Its CLAUDE.md says Free in one place and "Standard plan was
purchased" in another. Check the live resource before relying on either.
