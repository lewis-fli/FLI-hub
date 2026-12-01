# Research: how separate internal tools are usually combined into one platform

Checked 2026-11-30 against current vendor docs (the Microsoft Learn pages carry 2025 to 2026 update dates).
Each claim cites a source listed at the end. Anything that could not be checked is marked **not verified**.
This file is the evidence behind [spec-fli-platform.md](spec-fli-platform.md).

## 1. The four usual patterns

| Pattern | What it is | Fit for a small team |
|---|---|---|
| **(a) Portal / launcher with SSO** | A thin home app links to tools that keep their own code, data and deployment. Entra ID's own My Apps portal works this way: it shows the apps a user is assigned as tiles, groups them into collections, and opens each one at its home URL [S1]. | **Best fit.** It costs the least and carries the least risk, and the live apps stay as they are. |
| **(b) Micro-frontends** | "Independently deliverable frontend applications composed into a greater whole", joined at build time, at run time in JavaScript, with iframes or with Web Components [S2]. Module Federation is the usual way to load JavaScript from separately deployed apps into one page [S3]. | Too heavy for us. It pays off when many teams work on one product [S2]. Borrow only a shared header script. |
| **(c) Modular-monolith rewrite** | All the tools are rebuilt as one codebase. Microsoft's Strangler Fig pattern puts a façade (proxy) in front, which sends each request to the old system or to new code, so the move happens piece by piece [S4]. | Avoid a big-bang rewrite. Use strangler fig later, one feature at a time. |
| **(d) Internal developer portal (Backstage)** | A framework built around a software catalogue, project templates, documentation and plugins, aimed at engineers who build software [S5]. One vendor says self-hosting needs at least 3 dedicated engineers and 6 to 12 months to adopt; that vendor sells managed Backstage [S6]. | No. It is the wrong audience, and too much to run. |

## 2. Identity (Microsoft Entra ID)

- **App registrations and roles.** Each tool has its own app registration, and all of them sign in through the
  same tenant with OIDC, so users sign in once and are signed in to every tool. App roles are defined on each
  registration and reach the app in the token's `roles` claim. Users or groups are assigned to them under
  Enterprise apps → Users and groups [S7].
- **Roles rather than group claims.** Microsoft prefers app roles to group claims [S7]. Group claims have
  limits: a token holds at most 200 groups for JWT/OIDC and 150 for SAML. Above that, the app has to call Graph
  instead [S8].
- **Assigning groups to an app.** This needs Entra ID P1 or P2, and nested groups do not pass through [S9].
  **Not verified:** whether FLI's M365 plan includes P1.
- **App Service "Easy Auth".** It signs users in, validates and refreshes tokens, and passes the user's identity
  to the app in request headers, with no code changes [S10].
  - It only authenticates. Deciding what each user may do is left to the app [S10].
  - Behind Front Door, set `forwardProxy` to `Standard` and do not cache the sign-in flow [S10].
  - Configure a client secret, or it falls back to the implicit flow [S10].
  - **Correction, 2026-11-30:** a client secret is *not* the only option. Easy Auth can use a user-assigned
    managed identity as a federated identity credential by setting the client secret setting name to
    `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID`. This is a confidential client with no secret
    ([Configure Microsoft Entra authentication, "Use a managed identity instead of a secret"](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-provider-aad)).
    Digital Twin's `infra/main.bicep` is already set up this way. This matters because FLI's tenant policy
    blocks creating client secrets.
- **Static Web Apps.** The built-in Entra provider lets *any* Microsoft account sign in. Limiting sign-in to our
  tenant needs a custom provider [S11].
- **Kimai.** Its official docs support SAML, tested with MS Azure accounts. Roles are mapped from a SAML
  attribute (`roles.mapping`, `resetOnLogin`) [S12]. **No OIDC support was found in Kimai's own docs** [S13
  is a third-party package], so the PM platform signs in through an Entra Enterprise App over SAML.

## 3. One domain: routing and hosting

- **Azure Front Door Standard/Premium.** It routes by domain, then by path, to groups of back ends, and the
  most specific match wins [S14]. Front Door (classic) retires on 31 March 2027, so we should not start on it
  [S14].
- **Application Gateway.** It also routes by path, but it forwards the full path. An app that expects to sit at
  `/` therefore needs a rewrite [S15].
- **Subdomains or paths.** Subdomains (for example `pm.<domain>`) avoid rewriting the paths of apps we did not
  build ourselves, such as Kimai, and SSO still works through Entra. This is a design judgement drawn from
  [S14][S15]; the docs do not say it directly.
- **Which Azure service hosts what.**
  - App Service is the general web-app option [S16].
  - Container Apps suits containerised services that should scale to zero [S16]. It is a good home for the RAG
    back end.
  - Static Web Apps suits a static shell [S11].

## 4. What the shared shell needs

- **Navigation.** In 2018 Atlassian moved all its products onto one navigation, and it "felt disjointed" once
  the products grew apart. The 2025 redesign keeps one consistent sidebar and top bar and lets each app keep
  the navigation it needs [S17][S18].
- **Tool registry.** A manifest lists each tool's name, icon, URL, required role, health-check URL and status.
  Adding a tool is then a config change plus an Entra assignment, which is the same model My Apps uses [S1].
  This is a common design pattern, with no single authoritative source.
- **Search.** Azure AI Search, now branded **Foundry IQ (Azure AI Search)**, does full-text, vector and hybrid
  search, has connectors for SharePoint and Blob storage, and filters results by document-level permissions
  [S19]. If each tool's records go into it, the RAG assistant becomes the platform's search.
- **Notifications.** Graph can post Teams activity-feed notifications that link back into a tool [S20]. That is
  better than building our own inbox.
- **Design system.** Fluent 2 matches M365 [S21]. FLI's own brand system (`fli-design-bundle`) is the other
  option.

## 5. Real-world examples

- **Autodesk Construction Cloud.** One login through Autodesk ID across a "unified platform", with permissions
  set per tool [S22]. In 2026 it was folded into Autodesk Forma; this comes from a search snippet only, as the
  page fetch was blocked [S23].
- **Bentley Infrastructure Cloud Connect** (October 2025). Described as "the new entry point" and "a unified web
  experience" that opens into ProjectWise and AssetWise [S24]. This is the same home-plus-launcher pattern.
- **Atlassian Home.** A shared app switcher, sidebar and top bar across Jira and Confluence [S17][S18].
- **What these home pages typically show.** Tool tiles filtered by role, global search, recent or assigned items
  from each tool, notifications and announcements.

## 6. Pitfalls

- **Big-bang rewrite** [S4].
- **Mixed identity models.** Examples are the Static Web Apps default provider admitting any Microsoft account,
  and the implicit-flow fallback [S10][S11].
- **Group-claim overage** [S8].
- **Design drift** [S17].
- **Shared databases between tools.** Join tools through APIs or the search index instead [S4].
- **Redirect URIs and path rewrites behind a proxy** [S10][S15].

## Sources

- S1 https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/myapps-overview
- S2 https://martinfowler.com/articles/micro-frontends.html
- S3 https://module-federation.io/guide/start/index.html
- S4 https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig
- S5 https://backstage.io/docs/overview/what-is-backstage
- S6 https://roadie.io/blog/the-true-cost-of-self-hosting-backstage/ (vendor source)
- S7 https://learn.microsoft.com/en-us/entra/identity-platform/howto-add-app-roles-in-apps
- S8 https://learn.microsoft.com/en-us/security/zero-trust/develop/configure-tokens-group-claims-app-roles
- S9 https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/assign-user-or-group-access-portal
- S10 https://learn.microsoft.com/en-us/azure/app-service/overview-authentication-authorization
- S11 https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-authorization
- S12 https://www.kimai.org/documentation/saml.html
- S13 https://pypi.org/project/kimai-mcp/2.14.0/ (third party)
- S14 https://learn.microsoft.com/en-us/azure/frontdoor/front-door-route-matching
- S15 https://learn.microsoft.com/en-us/azure/application-gateway/url-route-overview
- S16 https://learn.microsoft.com/en-us/azure/container-apps/compare-options
- S17 https://www.atlassian.com/blog/announcements/introducing-new-navigation
- S18 https://support.atlassian.com/navigation/docs/navigation-reference-guide/
- S19 https://learn.microsoft.com/en-us/azure/search/search-what-is-azure-search
- S20 https://learn.microsoft.com/en-us/graph/teams-send-activityfeednotifications
- S21 https://fluent2.microsoft.design/
- S22 https://www.construction.autodesk.com/tools/construction-team-and-user-permissions/
- S23 https://www.autodesk.com/blogs/construction/autodesk-construction-cloud-is-now-forma (snippet only)
- S24 https://www.bentley.com/en/news/bentley-systems-announces-bentley-infrastructure-cloud-connect/
