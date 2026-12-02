# FLI Hub infrastructure

`main.bicep` describes the hub's Azure hosting (plan step 7). **It compiles and lints clean, and has been
dry-run (what-if), but it has not been deployed.** See
[`docs/evidence/step9-part1.md`](../docs/evidence/step9-part1.md).

> **Lewis-gated. The deploy commands below need Lewis's approval, in his own words, of:**
> 1. ~~installing the Azure CLI~~: done 2026-12-01 (step 9 part 1, approved);
> 2. the spend (one Linux B1 plan in UK South, about £9.86/month, or £0 extra on an existing shared plan);
> 3. the change list, [`docs/change-list-entra-dns.md`](../docs/change-list-entra-dns.md), which the tenant
>    admin carries out (D8);
> 4. **the B1 quota.** Subscription FLI-Staging has a B1 App Service quota of **0**, so the first deploy fails
>    until it is raised to 1 in UK South. Requests are free: [Azure portal Quotas](https://aka.ms/azure-quota),
>    with Provider set to App Service.
>
> This page is the hand-over for plan step 9.

**Running `az` on the build machine.** The CLI is the no-admin ZIP install at
`%LOCALAPPDATA%\Programs\azure-cli`. A terminal opened before the install can't find `az`, so call it by its
full path:

```
& "C:\Users\LewisCox\AppData\Local\Programs\azure-cli\bin\az.cmd" account show
```

## What the template creates

| Resource | Notes |
|---|---|
| App Service plan, Linux **B1**, 1 instance | Only when `existingPlanId` is empty. Pass the shared plan's resource ID to reuse it (D7). |
| User-assigned managed identity `id-fli-hub` | The **only** identity. Used for the Easy Auth federated credential and for reading the Rapid RAG VM's power state. |
| Web app, Node 22 (`NODE\|22-lts`; PC3 proposes Node 24), HTTPS only, startup `node src/server.mjs` | App settings: `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID` and `AZURE_CLIENT_ID` (both the identity's client ID), `RAG_VM_RESOURCE_ID`, `NODE_ENV`, `SCM_DO_BUILD_DURING_DEPLOYMENT=false`. Basic-auth publishing is off. |
| Easy Auth v2 | Entra, single tenant, sign-in required, unauthenticated requests redirected to login. Client assertion comes from the managed identity's federated credential. |
| Custom domain + free managed certificate | Only when `hubHost` is non-empty. |

It does **not** create the app registration, the federated credential, app roles, groups, the Reader role
assignment or DNS records. Those are tenant changes in the change list.

No credential is stored anywhere: no secure parameter, no `*_SECRET` app setting, no Key Vault reference.
`node scripts/verify.mjs bicep-secrets` checks this.

## Parameters

Copy `params.example.json` to a file **outside the repo** (it will hold real IDs) and fill in:

| Parameter | Value |
|---|---|
| `appName` | Globally unique web app name. |
| `location` | `uksouth` (D7). |
| `existingPlanId` | Empty, or the resource ID of the shared B1 plan. |
| `identityName` | `id-fli-hub`. |
| `tenantId` | The FLI tenant ID. |
| `entraClientId` | Application (client) ID of the `FLI Hub` app registration (change list item 2). |
| `ragVmResourceId` | Resource ID of the Rapid RAG VM. |
| `hubHost` | Empty on the first deploy. The chosen host name (D1) on the second deploy, once DNS exists. |

## Deploy order (plan step 9, Lewis-gated)

The custom domain needs the app's domain verification ID for the `asuid` TXT record, and that ID exists only
once the app exists. So the template is deployed twice.

1. **Tenant admin:** change list item 2 (app registration). Note its client ID for `entraClientId`.
2. **Lewis:** check the template and preview the changes (the MANUAL step in plan step 7):

   ```
   az bicep build --file infra/main.bicep
   ```

   ```
   az deployment group what-if --resource-group rg-fli-hub-uks --template-file infra/main.bicep --parameters @<path-to-your-params.json>
   ```

   Done on 2026-12-01. The build passed, and the what-if (run without the plan, because of the quota) would
   create 6 resources and change or delete nothing. `az webapp list-runtimes --os linux` lists
   `NODE:22-lts` (end of life 2027-04-30) and `NODE:24-lts`. The template's pipe form `NODE|22-lts` is the ARM
   property's format, as
   [Learn's Bicep quickstart](https://learn.microsoft.com/en-us/azure/app-service/provision-resource-bicep)
   shows.

3. **Lewis:** create the resource group Lewis chose (2026-12-02), once the spend and deploy are approved.
   Groups are free. These flags are from memory and not verified; check the `az group` reference first:

   ```
   az group create --name rg-fli-hub-uks --location uksouth
   ```

   Then the first deploy, with `hubHost` empty:

   ```
   az deployment group create --resource-group rg-fli-hub-uks --name fli-hub --template-file infra/main.bicep --parameters @<path-to-your-params.json>
   ```

4. Read the outputs. The tenant admin needs `identityPrincipalId` (FIC subject, Reader assignee),
   `identityClientId` (to confirm the app setting), `redirectUriDefault`, `defaultHostName` and
   `customDomainVerificationId`:

   ```
   az deployment group show --resource-group rg-fli-hub-uks --name fli-hub --query properties.outputs
   ```

5. **Tenant admin:** change list items 3 to 9. Sign-in fails until item 3 (the federated credential) exists.
6. **Lewis:** second deploy with `hubHost` set. **The DNS CNAME `<HUB_HOST>` → `<appName>.azurewebsites.net`
   and the TXT record `asuid.<subdomain>` must already resolve**, or the host-name binding fails. The CNAME
   must point *directly* at `azurewebsites.net` (no intermediate CNAME), or the free certificate is not
   issued.

   ```
   az deployment group create --resource-group rg-fli-hub-uks --name fli-hub --template-file infra/main.bicep --parameters @<path-to-your-params.json> hubHost=<HUB_HOST>
   ```

7. Build the deploy package. It is reproducible, holds only `src/`, `public/`, `registry/`, `content/` and
   `package.json`, and refuses an invalid registry:

   ```
   node scripts/build-deploy-zip.mjs
   ```

   Then deploy it. These flags were checked against the
   [`az webapp deploy` reference](https://learn.microsoft.com/en-us/cli/azure/webapp?view=azure-cli-latest#az-webapp-deploy)
   on 2026-12-01 (`--type zip` is allowed):

   ```
   az webapp deploy --resource-group rg-fli-hub-uks --name <app-name> --src-path test-output/hub.zip --type zip
   ```

8. Run the step-9 manual checks (AC1, AC2, AC4, AC8) and record them in `docs/evidence/`.

## Undo

- Remove the custom domain: redeploy with `hubHost` empty does **not** delete the binding (deployments are
  incremental). Delete it in the portal (app > Custom domains) or with `az webapp config hostname delete`
  (not verified this session).
- Remove everything the template created: delete the web app, the identity `id-fli-hub`, the managed
  certificate and, if this template created it, the plan. Deleting the identity breaks sign-in until the
  change list's federated credential is pointed at a new identity.

## Sources checked (2026-12-01)

- [Configure Microsoft Entra authentication](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-provider-aad),
  section "Use a managed identity instead of a secret" (updated 2026-11-25).
- [authsettingsV2 template reference](https://learn.microsoft.com/en-us/azure/templates/microsoft.web/sites/config-authsettingsv2).
- [hostNameBindings template reference](https://learn.microsoft.com/en-us/azure/templates/microsoft.web/sites/hostnamebindings)
  and [certificates template reference](https://learn.microsoft.com/en-us/azure/templates/microsoft.web/certificates).
- [Set up an existing custom domain](https://learn.microsoft.com/en-us/azure/app-service/app-service-web-tutorial-custom-domain)
  (CNAME + `asuid.<subdomain>` TXT, updated 2026-11-25).
- [Install a TLS/SSL certificate](https://learn.microsoft.com/en-us/azure/app-service/configure-ssl-certificate)
  (free managed certificate prerequisites, updated 2026-11-25).
- [Configure Node.js apps](https://learn.microsoft.com/en-us/azure/app-service/configure-language-nodejs)
  (`PORT`, startup command, updated 2026-11-25).
- [az deployment group](https://learn.microsoft.com/en-us/cli/azure/deployment/group?view=azure-cli-latest)
  (`create`, `what-if`, `show`, `--parameters @file` and `KEY=VALUE`).

**Verified 2026-12-01:** `az bicep build` and lint are clean, the what-if passes apart from the quota, and
the runtime string format is right.
**Not verified:**
- the SNI re-bind module (`modules/sni-binding.bicep`): it compiles, but it runs only on the second deploy;
- the `customDomainVerificationId` output: the what-if didn't evaluate outputs;
- the `az webapp config hostname delete` flags.
