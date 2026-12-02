// FLI Hub: re-bind the custom host name with SNI and the managed certificate's thumbprint (step 3 of the
// custom-domain order in main.bicep). A module, not an inline Microsoft.Resources/deployments resource, per the
// Bicep linter rule no-deployments-resources. Deployed only when main.bicep's hubHost is set.
// Secretless: a certificate thumbprint is a public identifier, not a credential.

targetScope = 'resourceGroup'

@description('Name of the existing web app.')
param siteName string

@description('The custom host name already bound (SSL disabled) by main.bicep.')
param hostName string

@description('Thumbprint of the free App Service managed certificate for hostName.')
param thumbprint string

resource site 'Microsoft.Web/sites@2023-12-01' existing = {
  name: siteName
}

resource sniBinding 'Microsoft.Web/sites/hostNameBindings@2023-12-01' = {
  parent: site
  name: hostName
  properties: {
    siteName: siteName
    hostNameType: 'Verified'
    customHostNameDnsRecordType: 'CName'
    sslState: 'SniEnabled'
    thumbprint: thumbprint
  }
}
