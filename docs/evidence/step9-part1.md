# Step 9, part 1: Azure CLI and Bicep compile (2026-12-01)

**Approval** (Lewis, 2026-12-01, relayed by claude-config-ad): Step 9 "Part 1 only (Rec.)". Install the Azure
CLI and run the `what-if` dry run. Nothing is created and nothing is spent.
Hub.Admin: "New FLI-Hub-Admins, you only (Rec.)", now in change-list item 6.

## Done

| What | Command | Result |
|---|---|---|
| Azure CLI install (MSI) | `winget install --exact --id Microsoft.AzureCLI` ([Learn](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli-windows?pivots=winget)) | **Failed:** exit 1602 "User cancelled installation". The machine-wide MSI needs an admin (UAC) prompt, which was not accepted. Nothing was installed. |
| Azure CLI install (ZIP, no admin) | ZIP package `azure-cli-2.94.0-x64.zip` from `azcliprod.blob.core.windows.net`, unpacked to `%LOCALAPPDATA%\Programs\azure-cli`, with `bin` added to the user `Path` ([Learn, ZIP pivot](https://learn.microsoft.com/en-us/cli/azure/install-azure-cli-windows?pivots=zip): "useful when you don't have administrative privilege"; preview, 64-bit only) | `az version`: azure-cli 2.94.0. The zip's sha256 is `3FE6B1FC68C0C6B6BC1CD7AC34E24221F4D2CBF7D90D80C9D875CEA362FDD988`. Its bundled `python.exe` has a valid Python Software Foundation signature. Telemetry is off (`core.collect_telemetry=false`). |
| Bicep CLI | `az bicep install` | Bicep CLI 0.49.2, in `%USERPROFILE%\.azure\bin` |
| Compile | `az bicep build --file infra/main.bicep --stdout` | **exit 0.** 12,874 bytes of ARM JSON, with no errors. |
| Lint | `az bicep lint --file infra/main.bicep` | exit 0, with 2 warnings (below). |
| Re-checks | `verify changelist`, `verify bicep-secrets`, `check-commit-guard --all` | All three printed their EXPECT lines (9 items; 0 secret params; 0 findings). |

**Lint warnings.** Both are in the optional custom-domain path, which only runs when `hubHost` is set (the second
deploy). Builder C had already flagged this path as unverified (ruling C1).
1. `main.bicep(252)` `no-deployments-resources`: the inline SNI re-bind should be a Bicep module. This is
   style, not an error.
2. `main.bicep(267)` `BCP318`: `managedCert.properties.thumbprint` "may be null". The expression is already
   guarded by `hasHost ? … : ''`, so with `hubHost` empty it is never evaluated.

I left both unchanged. They need the second deploy, after D1 and DNS, to prove either way.

## Was blocked (resolved 20:25): the `what-if` needed Lewis's sign-in

`az account show` gives "Please run 'az login' to setup account". Signing in needs Lewis's Entra account and
MFA, through Windows' sign-in broker (WAM, the default since CLI 2.61;
[Learn](https://learn.microsoft.com/en-us/cli/azure/authenticate-azure-cli-interactively), updated
2026-10-09). The steps went to Mission Control.

**Planned dry run, once signed in** (my ruling, A11 below):
- Run `az deployment group what-if` against an **existing** resource group, so nothing is created. I believe,
  from memory and not verified, that a group-scoped what-if needs the group to exist.
- Placeholders: `appName` is `fli-hub-whatif` (D1 is open); `entraClientId` is the all-zero GUID, because the
  app registration doesn't exist yet and what-if doesn't call Entra; `hubHost` is empty.
- After it: `az webapp list-runtimes --os linux`, to confirm the `NODE|22-lts` string.
- Where the hub finally lives (its own new group or a shared one) is part of the deploy approval, and that
  approval stays with Lewis.

## What-if results (2026-12-01, about 20:30, after Lewis signed in)

**Sign-in.** `az account show` gives subscription **FLI-Staging** (Enabled), the only one listed. The plan and
spec name no subscription, so nothing conflicts. Resource groups: `Internal_Onboarding_Tool_Resource_Group`
(uksouth, PipeLearn's) and `rg-rapidrag-prod-uks`. The dry run targeted the PipeLearn group so it stayed clear
of Rapid RAG's production group. Parameters: placeholders, kept outside the repo.

| # | Command | Result |
|---|---|---|
| W1 | `az deployment group what-if -g Internal_Onboarding_Tool_Resource_Group --template-file infra/main.bicep` (plan created by the template, as designed) | **Failed preflight:** `SubscriptionIsOverQuotaForSku`, "Current Limit (B1 App Service instances): 0 … Amount required … 1". **FLI-Staging cannot create a B1 plan until its quota is raised.** Azure's suggested fix: request quota at https://aka.ms/azure-quota (Provider: App Service), or use another region or SKU. |
| W2 | The same, with `existingPlanId` set to a plan ID that doesn't exist, to skip the plan and check the rest | **Succeeded.** It would **Create** 6 resources: `userAssignedIdentities/id-fli-hub`, `sites/fli-hub-whatif`, `basicPublishingCredentialsPolicies/ftp` and `/scm`, `config/authsettingsV2`, `config/slotConfigNames`. The group's 8 existing PipeLearn resources show as **Ignore**. Nothing would be modified or deleted. |
| R1 | `az webapp list-runtimes --os linux` | 40 runtimes. Node: `NODE:26` (Active, EOL 2029-04-30), `NODE:24-lts` (Active, EOL 2028-04-30), `NODE:22-lts` (**support "Near"**, EOL 2027-04-30). |
| none | `az webapp list`, `az appservice plan list` | Both empty: FLI-Staging has no App Service apps or plans. |

**Runtime string.** The CLI lists runtimes with a colon (`NODE:22-lts`), and Learn's Node page (updated
2026-11-25) shows only the CLI form `--runtime "NODE:26"`. The template sets the ARM property `linuxFxVersion`
to `NODE|22-lts`. The pipe form is that property's usual format, but this is **from memory and not verified**.
The subscription has no live app to compare against, and W2 passing doesn't prove the value (preflight may not
check it). Node 22 reaches end of support on 2027-04-30, and the build machine runs Node 24. Whether to move
to `NODE|24-lts` is a plan change, so it goes back to Lewis.

## Stop

The plan assumes a new B1 plan in UK South (D7). W1 shows FLI-Staging's B1 quota is 0, so that result missed
the plan's expectation. Raising the quota is a live setting, and choosing another region, SKU or subscription
changes D7, so the decision goes back to Lewis. Nothing was created and nothing was spent.

## Overnight follow-ups (2026-12-01, after the stop; nothing deployed or created)

| What | CHECK | Result |
|---|---|---|
| Runtime string format | Learn, [Create an App Service app by using Bicep](https://learn.microsoft.com/en-us/azure/app-service/provision-resource-bicep) | **Verified:** the ARM property takes the pipe form (`linuxFxVersion="NODE|20-lts"`). The earlier "from memory" note is resolved. |
| Lint warnings cleared | `az bicep build`; `az bicep lint` on `main.bicep` and `modules/sni-binding.bicep` | build exit 0; **0 lint findings** in both files. The inline SNI deployment is now the module `infra/modules/sni-binding.bicep`, and the certificate access uses the `!` non-null assertion inside the `if (hasHost)` module. |
| Still secretless | `node scripts/verify.mjs bicep-secrets`; `check()` run on the module | `0 secret params; 0 *_SECRET settings; override setting present`; module: `0 secret params; 0 *_SECRET settings; 0 kv refs` |
| W2 unchanged | the same W2 what-if | `Succeeded`; Create 6, Ignore 8 (no Modify or Delete) |
| Deploy package | `node scripts/build-deploy-zip.mjs` (run twice) | `deploy-zip: 13 files; 27841 bytes; sha256 d8253c1f…63c4` both times (reproducible). `tar -tf` lists the 13 forward-slash paths, and `tar -xf` extracts all 13. |
| Tests | `npm test` | `tests 57, pass 57, fail 0` (52 before, plus 5 in `test/deploy-zip.test.mjs`, including an invalid-registry refusal and a CRC-corruption negative). **Corrected 2026-12-02:** 56 real tests (51 + 5). The extra one was the helper file. After the rename (9bb4dcb), `node --test` gives `tests 56, pass 56, fail 0`. |
| Node 24 | Plan **PC3**, proposed only | Not applied. It waits on Lewis (n-20261201202111-2283ed). |

## Rulings I made

- **A9.** The MSI was refused at the admin prompt, so I used Microsoft's documented no-admin ZIP package of the
  same version (2.94.0). It is the same dependency Lewis approved, installed differently, and it is in preview.
  To undo it, delete `%LOCALAPPDATA%\Programs\azure-cli` and `%USERPROFILE%\.azure`, then remove the `Path`
  entry.
- **A10.** At first I left the two lint warnings unchanged. Overnight I cleared them: the SNI re-bind is now
  a module, and the certificate access uses the `!` non-null assertion. Build, lint, bicep-secrets and W2
  are all re-proven. The re-bind's runtime behaviour is still unproven until the second deploy.
- **A12.** I added `scripts/build-deploy-zip.mjs` with 5 tests, so the deploy package for step 9.5 (the deploy) is one command. (This said "9.7" until a gate fix on 2026-12-02.)
  It uses Node built-ins only (`zlib.crc32` needs Node 22.2 or later, which the CI's Node 22 has), and it
  changes no proof or EXPECT.
- **A11.** The what-if will target an existing resource group, with placeholder IDs, so that part 1 creates
  nothing.
