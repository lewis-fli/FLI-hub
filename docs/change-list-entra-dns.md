# Change list: Entra and DNS for the FLI Hub (D8)

For: the tenant admin, who carries out every item (D8). **Nothing here is done until Lewis approves this list
in his own words** (plan step 9.3). Plan: [plan-fli-hub-mvp.md](plan-fli-hub-mvp.md), step 6.

**No client secret is created anywhere in this list.** The FLI tenant blocks them, and the hub does not need one:
Easy Auth signs in with a federated identity credential (FIC) on a managed identity, which is not a secret.

Values in `<angle brackets>` are filled in at the time; none of them is a credential:

| Placeholder | Where it comes from |
|---|---|
| `<tenantID>` | The FLI tenant ID (Entra admin center > Overview). |
| `<appName>` | The web app name chosen for `infra/main.bicep`. |
| `<HUB_HOST>` | The hub's host name. **Pending D1 (the product name).** |
| `<identityClientId>`, `<identityObjectId>` | Item 1, recorded after it is created. |
| `<RAG_VM_RESOURCE_ID>` | The Rapid RAG VM's resource ID (`/subscriptions/<subscriptionId>/resourceGroups/<rg>/providers/Microsoft.Compute/virtualMachines/<vmName>`). |

Sources checked on 2026-12-01:
[Configure Microsoft Entra authentication, section on using a managed identity](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-provider-aad)
(updated 2026-11-25);
[Trust a managed identity (FIC values)](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-config-app-trust-managed-identity)
(ms.date 2025-06-06, checked 2026-11-30);
[Set up an existing custom domain](https://learn.microsoft.com/en-us/azure/app-service/app-service-web-tutorial-custom-domain)
(updated 2026-11-25);
[az role assignment](https://learn.microsoft.com/en-us/cli/azure/role/assignment?view=azure-cli-latest).

Recommended order: 2, then the first deploy (which creates item 1 and sets item 4), then 3, 5, 6, 7, 9, then 8
before the second deploy. See `infra/README.md`.

## 1. User-assigned managed identity `id-fli-hub`

**What.** A user-assigned managed identity in the hub's resource group.

**Exact value.** Name `id-fli-hub`, region UK South. It is created by `infra/main.bicep` on the first deploy (or
by the admin beforehand with the same name and resource group, which the template then reuses). Record both IDs
from the deployment outputs:
- client ID → `<identityClientId>` (output `identityClientId`);
- object (principal) ID → `<identityObjectId>` (output `identityPrincipalId`).

**Why.** It is the hub's only identity. Entra trusts it as a federated credential for sign-in (item 3), and the
hub uses it to read the Rapid RAG VM's power state (item 7). Learn says it should be assigned only to this app.

**Undo.** Delete the identity. Sign-in then fails until item 3 points at a replacement identity.

## 2. App registration `FLI Hub` (single tenant)

**What.** A new app registration.

**Exact value.**
- Name: `FLI Hub`.
- Supported account types: **Accounts in this organizational directory only** (single tenant).
- Redirect URIs, platform **Web**:
  - `https://<appName>.azurewebsites.net/.auth/login/aad/callback`
  - `https://<HUB_HOST>/.auth/login/aad/callback` (added once D1 is settled)
- Certificates & secrets: **none. Do not add a client secret** or a certificate.
- Record the Application (client) ID; it is `entraClientId` in `infra/main.bicep`.

**Why.** Easy Auth needs a registration to sign users in, and the hub's app roles (item 5) live on it. Single
tenant enforces AC1: accounts outside FLI cannot sign in.

**Undo.** Delete the app registration (Entra keeps it under "Deleted applications" for a period, so it can be
restored).

## 3. Federated identity credential on `FLI Hub`

**What.** A federated credential on the `FLI Hub` registration. It is not a secret and stores no secret value.
Portal path: Certificates & secrets (no secret is added there) > Federated credentials > Add credential >
scenario **Managed identity** (or "Other issuer" with the values below).

**Exact value.**
- Issuer: `https://login.microsoftonline.com/<tenantID>/v2.0`
- Subject identifier: the identity's **object (principal) ID**, `<identityObjectId>` from item 1. It is
  case-sensitive. Do **not** use the client ID here.
- Audience: `api://AzureADTokenExchange`
- Name: `fli-hub-easyauth`

**Why.** It lets App Service sign the token request with the managed identity instead of a stored credential.
Entra accepts wrong values here silently, and they only fail at sign-in, so check each value twice.

**Undo.** Delete the federated credential. Sign-in to the hub stops working.

## 4. App setting `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID`

**What.** An app setting on the hub web app, marked slot-sticky, with Easy Auth's Microsoft provider pointed at
it. The setting holds an identifier, not a secret (the portal field is named "client secret setting name").

**Exact value.**
- Setting `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID` = the identity's **client ID**, `<identityClientId>` from
  item 1. Do **not** use the app registration's client ID or the identity's object ID.
- Easy Auth > Microsoft provider > setting name = `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID` (no secret value is entered).

Both are set by `infra/main.bicep`. The admin's task is to **confirm** them after the first deploy (plan step
9.6, AC8), and that the registration lists 0 client secrets.

**Why.** This is how App Service knows which managed identity to use for the client assertion.

**Undo.** Redeploy without the setting, or delete it in the portal (app > Environment variables). Sign-in then
stops working; there is no fallback because no client secret exists.

## 5. App roles on `FLI Hub`

**What.** App roles on the `FLI Hub` registration (App roles > Create app role), one per line below.

**Exact value.** Allowed member types **Users/Groups**, enabled. Display name = value.

| Value | Description | Registry id |
|---|---|---|
| `Hub.Admin` | Hub admin view (registry, health, schema) | none |
| `Hub.RapidLink.User` | Rapid Link tile | `rapid-link` |
| `Hub.RapidReport.User` | Rapid Report tile | `rapid-report` |
| `Hub.RapidInfo.User` | Rapid Info tile | `rapid-info` |
| `Hub.RapidCGA.User` | Rapid CGA tile | `rapid-cga` |
| `Hub.RapidSCCScan.User` | Rapid SCC Scan tile | `rapid-scc-scan` |
| `Hub.DigitalTwin.User` | Digital Twin tile | `digital-twin` |
| `Hub.RapidRAG.User` | Rapid RAG tile | `rapid-rag` |
| `Hub.PipeLearn.User` | PipeLearn tile | `pipelearn` |
| `Hub.FLITime.User` | FLI Time tile | `fli-time` |
| `Hub.RotateCoordinates.User` | Rotate Coordinates tile | `rotate-coordinates` |

That is 11 roles: `Hub.Admin` plus one per registry entry (10).

**Why.** The hub can only see roles on its own registration (spec §6.4). Each role decides whether a tile shows
as available. The hub never grants access; each tool still enforces its own.

**Undo.** Disable the role (set "enabled" off), then delete it. Remove its assignments first.

## 6. Security groups `FLI-Tool-<Tool>-Users`

**What.** One Entra security group per tool, assigned to its hub role (Enterprise applications > `FLI Hub` >
Users and groups > Add assignment) and, where the tool has its own Entra registration, to that tool's own
registration too.

**Exact value.**

| Group | Hub role | Also assign on the tool's own registration |
|---|---|---|
| `FLI-Tool-RapidLink-Users` | `Hub.RapidLink.User` | No Entra registration (AWS, D10/F3) |
| `FLI-Tool-RapidReport-Users` | `Hub.RapidReport.User` | No Entra registration (AWS, D10/F3) |
| `FLI-Tool-RapidInfo-Users` | `Hub.RapidInfo.User` | No Entra registration (AWS, D10/F3) |
| `FLI-Tool-RapidCGA-Users` | `Hub.RapidCGA.User` | No (desktop tool) |
| `FLI-Tool-RapidSCCScan-Users` | `Hub.RapidSCCScan.User` | Not deployed yet |
| `FLI-Tool-DigitalTwin-Users` | `Hub.DigitalTwin.User` | Yes, once Digital Twin's registration exists |
| `FLI-Tool-RapidRAG-Users` | `Hub.RapidRAG.User` | If Rapid RAG's registration uses assignments (owner confirms) |
| `FLI-Tool-PipeLearn-Users` | `Hub.PipeLearn.User` | No (SWA pre-configured provider, spec §6.3) |
| `FLI-Tool-FLITime-Users` | `Hub.FLITime.User` | Yes, the FLI Time enterprise app (SAML), once it exists |
| `FLI-Tool-RotateCoordinates-Users` | `Hub.RotateCoordinates.User` | No (desktop tool) |

Also create the admin group (Lewis, 2026-12-01: "New FLI-Hub-Admins, you only (Rec.)"):

| Group | Hub role | Members |
|---|---|---|
| `FLI-Hub-Admins` | `Hub.Admin` | Lewis only |
Group-to-role assignment needs Entra ID P1, which Lewis confirmed (D3).

**Why.** One group keeps the hub tile and the tool's own access in step (spec §6.4).

**Undo.** Remove the group's app-role assignments, then delete the group.

## 7. Reader for `id-fli-hub` on the Rapid RAG VM only

**What.** An Azure RBAC role assignment.

**Exact value.**
- Role: **Reader** (built-in).
- Assignee: `id-fli-hub`, object ID `<identityObjectId>`, principal type ServicePrincipal.
- Scope: `<RAG_VM_RESOURCE_ID>` only. Not the resource group, not the subscription.

```
az role assignment create --assignee-object-id <identityObjectId> --assignee-principal-type ServicePrincipal --role Reader --scope <RAG_VM_RESOURCE_ID>
```

**Why.** The hub reads the VM's power state from ARM `instanceView` to show Live, Asleep or Down (AC4), because
Rapid RAG's `/health` is reachable on 127.0.0.1 only. Reader cannot start, stop or change the VM.

**Undo.**

```
az role assignment delete --assignee-object-id <identityObjectId> --role Reader --scope <RAG_VM_RESOURCE_ID>
```

The tile then shows Down.

## 8. DNS records for `<HUB_HOST>`

**What.** Two records in the company's public DNS zone. **Pending D1**: the host name is not chosen yet.

**Exact value.** For a subdomain `<HUB_HOST>` = `<subdomain>.<company-domain>`:

| Type | Host | Value |
|---|---|---|
| CNAME | `<subdomain>` | `<appName>.azurewebsites.net` (directly; no intermediate CNAME, or the free certificate is not issued) |
| TXT | `asuid.<subdomain>` | The app's domain verification ID (deployment output `customDomainVerificationId`) |

Both must resolve before the second deploy (`hubHost` set). If the domain has a CAA record, it must allow
`digicert.com`, which issues the free managed certificate.

**Why.** The CNAME points the hub's name at the app; the TXT record proves ownership and prevents subdomain
takeover. No Front Door is used (D7).

**Undo.** Remove the custom domain from the app first, then delete both DNS records.

## 9. SharePoint library for the desktop downloads (D9)

**What.** A SharePoint document library holding the Rapid CGA and Rotate Coordinates installers, readable by
FLI staff only.

**Exact value.**
- Permissions: FLI staff (an FLI staff group Lewis names, or the tenant's all-internal-users group) can
  **read**; edit for the release owner only. Guests and external users: no access.
- External sharing for the library: **off**; no anonymous "anyone" links.
- Give the library URL to the hub build; the registry's `launch.url` for `rapid-cga` and `rotate-coordinates`
  links to it.

**Why.** D9 (Lewis, 2026-12-01): the downloads are staff-only. The hub hosts them itself later (F5).

**Undo.** Delete the library (it goes to the site recycle bin), and repoint the registry entries.
