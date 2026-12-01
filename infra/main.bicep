// FLI Hub: Azure App Service hosting (plan docs/plan-fli-hub-mvp.md step 7; spec §6 and §8; D7).
//
// NOT DEPLOYED. Nothing here runs until Lewis approves the spend, the Azure CLI install and the change list
// (plan step 9). Deploy steps: infra/README.md.
//
// Modelled on Digital Twin's infra/main.bicep (federated route), with these differences:
//   - ONE identity only: the user-assigned identity `id-fli-hub`. No system-assigned identity.
//     It is both the federated identity credential (FIC) trusted by the hub's app registration (Easy Auth
//     sign-in) and the identity the hub uses to read the Rapid RAG VM power state (Reader on that VM only,
//     granted by the tenant admin, change list item 7, not by this template).
//   - Linux B1 plan, created only when `existingPlanId` is empty (D7: one shared B1 plan).
//   - Node 22, startup `node src/server.mjs`.
//   - Optional custom domain `hubHost` with a free App Service managed certificate.
//
// Secretless by construction: no @secure() parameter, no *_SECRET app setting, no Key Vault reference.
// Easy Auth's "client secret setting name" points at OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID, whose value is
// the identity's CLIENT ID (an identifier, not a credential).
//
// Checked against Microsoft Learn on 2026-12-01:
//   [L1] https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-provider-aad
//        (updated 2026-11-25), "Use a managed identity instead of a secret": user-assigned identity assigned
//        to the app; app setting OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID = the identity's Client ID, marked
//        slot-sticky; registration.clientSecretSettingName = that setting name; issuer
//        https://login.microsoftonline.com/<tenant-id>/v2.0.
//   [L2] https://learn.microsoft.com/en-us/azure/templates/microsoft.web/sites/config-authsettingsv2
//        property paths platform.enabled, globalValidation.requireAuthentication,
//        globalValidation.unauthenticatedClientAction ('RedirectToLoginPage'), redirectToProvider,
//        httpSettings.requireHttps, identityProviders.azureActiveDirectory.registration.{openIdIssuer,
//        clientId, clientSecretSettingName}, validation.allowedAudiences, login.tokenStore.enabled.
//   [L3] https://learn.microsoft.com/en-us/azure/templates/microsoft.web/sites/hostnamebindings
//        sslState 'Disabled' | 'SniEnabled'; customHostNameDnsRecordType 'CName'; hostNameType 'Verified';
//        thumbprint. API versions list includes 2023-12-01.
//   [L4] https://learn.microsoft.com/en-us/azure/templates/microsoft.web/certificates
//        canonicalName (free managed certificate), serverFarmId. API versions list includes 2023-12-01.
//   [L5] https://learn.microsoft.com/en-us/azure/app-service/configure-ssl-certificate (updated 2026-11-25):
//        free managed certificate needs Basic tier or higher, the custom domain mapped first, and a CNAME
//        pointing DIRECTLY at <app>.azurewebsites.net.
//   [L6] https://learn.microsoft.com/en-us/azure/app-service/configure-language-nodejs (updated 2026-11-25):
//        Linux Node apps listen on process.env.PORT; custom startup command is supported.
//   [L7] https://learn.microsoft.com/en-us/azure/templates/microsoft.web/sites/config-slotconfignames
//        properties.appSettingNames.
//   [L8] https://learn.microsoft.com/en-us/azure/templates/microsoft.managedidentity/userassignedidentities
//        API version 2023-01-31 is a listed GA version.
// NOT VERIFIED (from memory; `az bicep build` and `what-if` are a MANUAL step for Lewis, plan step 7):
//   - the exact runtime string 'NODE|22-lts' (Learn [L6] shows the `NODE:<ver>` CLI form only; run
//     `az webapp list-runtimes --os linux` to confirm before deploying);
//   - the inline nested deployment used for the SNI re-bind (Microsoft.Resources/deployments@2022-09-01).

targetScope = 'resourceGroup'

@description('Azure region. D7: UK South. Defaults to the resource group location.')
param location string = resourceGroup().location

@description('Web app name (globally unique; becomes <appName>.azurewebsites.net).')
param appName string

@description('Resource ID of an existing App Service plan to share (D7). Empty = create a Linux B1 plan.')
param existingPlanId string = ''

@description('Name of the plan created when existingPlanId is empty.')
param planName string = '${appName}-plan'

@description('Name of the user-assigned managed identity (change list item 1).')
param identityName string = 'id-fli-hub'

@description('Entra tenant ID. Single tenant: only this tenant\'s accounts can sign in. An ID, not a credential.')
param tenantId string = subscription().tenantId

@description('Application (client) ID of the "FLI Hub" app registration (change list item 2). An ID, not a credential.')
param entraClientId string

@description('Resource ID of the Rapid RAG VM, read by the hub for AC4 health. Passed as RAG_VM_RESOURCE_ID.')
param ragVmResourceId string = ''

@description('Optional custom host name (D1, e.g. a subdomain of the company domain). Empty = no custom domain. The CNAME and asuid TXT records must exist BEFORE deploying with this set (change list item 8).')
param hubHost string = ''

var createPlan = empty(existingPlanId)
var hasHost = !empty(hubHost)
var ficSettingName = 'OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID'

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = if (createPlan) {
  name: planName
  location: location
  kind: 'linux'
  sku: {
    name: 'B1'
    capacity: 1
  }
  properties: {
    reserved: true // required for Linux plans
  }
}

var planId = createPlan ? plan.id : existingPlanId

// The only identity. Its object (principal) ID is the FIC subject (change list item 3); its client ID goes
// into OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID and AZURE_CLIENT_ID.
resource hubIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: identityName
  location: location
}

resource site 'Microsoft.Web/sites@2023-12-01' = {
  name: appName
  location: location
  kind: 'app,linux'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${hubIdentity.id}': {}
    }
  }
  properties: {
    serverFarmId: planId
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|22-lts'
      appCommandLine: 'node src/server.mjs'
      alwaysOn: true
      minTlsVersion: '1.2'
      ftpsState: 'Disabled'
      http20Enabled: true
      appSettings: [
        {
          // [L1] The identity's CLIENT ID (not the app registration's, not the object ID).
          name: ficSettingName
          value: hubIdentity.properties.clientId
        }
        {
          // The hub's ARM token request passes client_id for the user-assigned identity (plan step 3).
          name: 'AZURE_CLIENT_ID'
          value: hubIdentity.properties.clientId
        }
        {
          name: 'RAG_VM_RESOURCE_ID'
          value: ragVmResourceId
        }
        {
          name: 'NODE_ENV'
          value: 'production'
        }
        {
          // No npm dependencies (plan Constraints), so no build step on deploy.
          name: 'SCM_DO_BUILD_DURING_DEPLOYMENT'
          value: 'false'
        }
      ]
    }
  }
}

// [L1] "mark this application setting as slot-sticky". [L7]
resource stickySettings 'Microsoft.Web/sites/config@2023-12-01' = {
  parent: site
  name: 'slotConfigNames'
  properties: {
    appSettingNames: [
      ficSettingName
    ]
  }
}

// Basic-auth publishing credentials off: deployment uses Entra-authenticated zip deploy (as Digital Twin).
resource scmBasic 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2023-12-01' = {
  parent: site
  name: 'scm'
  properties: {
    allow: false
  }
}

resource ftpBasic 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2023-12-01' = {
  parent: site
  name: 'ftp'
  properties: {
    allow: false
  }
}

// Easy Auth v2 [L1][L2]: Entra single tenant, sign-in required, unauthenticated -> login redirect.
resource auth 'Microsoft.Web/sites/config@2023-12-01' = {
  parent: site
  name: 'authsettingsV2'
  properties: {
    platform: {
      enabled: true
    }
    globalValidation: {
      requireAuthentication: true
      unauthenticatedClientAction: 'RedirectToLoginPage'
      redirectToProvider: 'azureactivedirectory'
    }
    httpSettings: {
      requireHttps: true
    }
    login: {
      tokenStore: {
        enabled: false // the hub reads X-MS-CLIENT-PRINCIPAL only; it calls no API as the user
      }
    }
    identityProviders: {
      azureActiveDirectory: {
        enabled: true
        registration: {
          openIdIssuer: '${environment().authentication.loginEndpoint}${tenantId}/v2.0'
          clientId: entraClientId
          clientSecretSettingName: ficSettingName
        }
        validation: {
          allowedAudiences: [
            entraClientId
            'api://${entraClientId}'
          ]
        }
      }
    }
  }
  dependsOn: [
    stickySettings
  ]
}

// ---- Optional custom domain + free managed certificate (only when hubHost is set) ----
// Order required by App Service [L5]: (1) bind the host name without TLS, (2) create the managed
// certificate for it, (3) re-bind with SNI and the certificate thumbprint. A Bicep file cannot declare the
// same binding twice, so step 3 is an inline nested deployment (NOT VERIFIED, see header).

resource hostBinding 'Microsoft.Web/sites/hostNameBindings@2023-12-01' = if (hasHost) {
  parent: site
  name: hasHost ? hubHost : 'unused.invalid'
  properties: {
    siteName: site.name
    hostNameType: 'Verified'
    customHostNameDnsRecordType: 'CName'
    sslState: 'Disabled'
  }
}

resource managedCert 'Microsoft.Web/certificates@2023-12-01' = if (hasHost) {
  name: hasHost ? '${appName}-${replace(hubHost, '.', '-')}' : 'unused'
  location: location
  properties: {
    canonicalName: hubHost
    serverFarmId: planId
  }
  dependsOn: [
    hostBinding
  ]
}

resource sniBinding 'Microsoft.Resources/deployments@2022-09-01' = if (hasHost) {
  name: '${appName}-sni-binding'
  properties: {
    mode: 'Incremental'
    expressionEvaluationOptions: {
      scope: 'inner'
    }
    parameters: {
      siteName: {
        value: site.name
      }
      hostName: {
        value: hubHost
      }
      thumbprint: {
        value: hasHost ? managedCert.properties.thumbprint : ''
      }
    }
    template: {
      '$schema': 'https://schema.management.azure.com/schemas/2019-04-01/deploymentTemplate.json#'
      contentVersion: '1.0.0.0'
      parameters: {
        siteName: {
          type: 'string'
        }
        hostName: {
          type: 'string'
        }
        thumbprint: {
          type: 'string'
        }
      }
      resources: [
        {
          type: 'Microsoft.Web/sites/hostNameBindings'
          apiVersion: '2023-12-01'
          name: '[format(\'{0}/{1}\', parameters(\'siteName\'), parameters(\'hostName\'))]'
          properties: {
            siteName: '[parameters(\'siteName\')]'
            hostNameType: 'Verified'
            customHostNameDnsRecordType: 'CName'
            sslState: 'SniEnabled'
            thumbprint: '[parameters(\'thumbprint\')]'
          }
        }
      ]
    }
  }
}

output appUrl string = 'https://${site.properties.defaultHostName}'
output defaultHostName string = site.properties.defaultHostName
output redirectUriDefault string = 'https://${site.properties.defaultHostName}/.auth/login/aad/callback'
output redirectUriCustom string = hasHost ? 'https://${hubHost}/.auth/login/aad/callback' : ''
output customDomainVerificationId string = site.properties.customDomainVerificationId
output identityClientId string = hubIdentity.properties.clientId
output identityPrincipalId string = hubIdentity.properties.principalId
output planResourceId string = planId
