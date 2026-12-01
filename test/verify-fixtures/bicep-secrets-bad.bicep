// NEGATIVE FIXTURE for `node scripts/verify.mjs bicep-secrets <this file>`. It must FAIL.
// Faults on purpose: two secret params (one @secure(), one by name), a *_SECRET app setting, a Key Vault
// reference, and Easy Auth pointed at the *_SECRET setting instead of the managed-identity override.
// Not a deployable template; never deploy it.

param appName string

@secure()
param signInKey string

param clientSecret string = ''

resource site 'Microsoft.Web/sites@2023-12-01' = {
  name: appName
  location: 'uksouth'
  properties: {
    siteConfig: {
      appSettings: [
        {
          name: 'MICROSOFT_PROVIDER_AUTHENTICATION_SECRET'
          value: clientSecret
        }
        {
          name: 'OTHER_SETTING'
          value: '@Microsoft.KeyVault(VaultName=example;SecretName=example)'
        }
      ]
    }
  }
}

resource auth 'Microsoft.Web/sites/config@2023-12-01' = {
  parent: site
  name: 'authsettingsV2'
  properties: {
    identityProviders: {
      azureActiveDirectory: {
        registration: {
          clientId: signInKey
          clientSecretSettingName: 'MICROSOFT_PROVIDER_AUTHENTICATION_SECRET'
        }
      }
    }
  }
}
