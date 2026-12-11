const { withXcodeProject } = require('expo/config-plugins')

/**
 * Propagate ios.appleTeamId to all native targets (including app extensions
 * such as expo-sharing-extension, whose plugin omits DEVELOPMENT_TEAM).
 */
module.exports = function withIosDevelopmentTeam(config) {
  const teamId = config.ios?.appleTeamId
  if (!teamId) {
    return config
  }

  return withXcodeProject(config, (config) => {
    const configurations = config.modResults.pbxXCBuildConfigurationSection()

    for (const key of Object.keys(configurations)) {
      const buildSettings = configurations[key]?.buildSettings
      if (!buildSettings?.PRODUCT_BUNDLE_IDENTIFIER) continue
      buildSettings.DEVELOPMENT_TEAM = teamId
    }

    return config
  })
}
