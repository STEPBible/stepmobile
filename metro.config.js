const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)

// bundled SQLite databases (see src/Constants.ts)
config.resolver.assetExts.push('db')

const fileMigrationProviderShim = path.resolve(__dirname, 'shims/kysely-file-migration-provider.js')
const defaultResolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    moduleName.endsWith('file-migration-provider.js') &&
    context.originModulePath.includes(`${path.sep}kysely${path.sep}`)
  ) {
    return { type: 'sourceFile', filePath: fileMigrationProviderShim }
  }
  return (defaultResolveRequest || context.resolveRequest)(context, moduleName, platform)
}

module.exports = config
