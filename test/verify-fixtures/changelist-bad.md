# NEGATIVE FIXTURE for `node scripts/verify.mjs changelist <this file>`. It must FAIL.

Faults on purpose: only 8 items; item 3 has no audience; item 5 has no Undo paragraph; one line asks for a
client secret without negating it.

## 1. Identity

**What.** A user-assigned managed identity.
**Exact value.** `id-fli-hub`.
**Why.** Sign-in.
**Undo.** Delete it.

## 2. App registration

**What.** An app registration.
**Exact value.** `FLI Hub`. Create a client secret and paste it into the app settings.
**Why.** Sign-in.
**Undo.** Delete it.

## 3. Federated credential

**What.** A federated credential.
**Exact value.** Issuer `https://login.microsoftonline.com/<tenantID>/v2.0`; subject = the identity's object (principal) ID.
**Why.** Sign-in.
**Undo.** Delete it.

## 4. App setting

**What.** `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID`.
**Exact value.** The identity's client ID.
**Why.** Sign-in.
**Undo.** Delete it.

## 5. App roles

**What.** App roles.
**Exact value.** `Hub.Admin` and one per tool.
**Why.** Tiles.

## 6. Groups

**What.** Groups.
**Exact value.** `FLI-Tool-<Tool>-Users`.
**Why.** Access.
**Undo.** Delete them.

## 7. Reader

**What.** Reader on the RAG VM.
**Exact value.** Scope: the VM.
**Why.** Health.
**Undo.** Remove it.

## 8. DNS

**What.** CNAME and TXT.
**Exact value.** `<HUB_HOST>`.
**Why.** Custom domain.
**Undo.** Delete them.
