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

## Blocked: the `what-if` needs Lewis's sign-in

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

## Rulings I made

- **A9.** The MSI was refused at the admin prompt, so I used Microsoft's documented no-admin ZIP package of the
  same version (2.94.0). It is the same dependency Lewis approved, installed differently, and it is in preview.
  To undo it, delete `%LOCALAPPDATA%\Programs\azure-cli` and `%USERPROFILE%\.azure`, then remove the `Path`
  entry.
- **A10.** I left the two lint warnings unchanged (reasons above).
- **A11.** The what-if will target an existing resource group, with placeholder IDs, so that part 1 creates
  nothing.
