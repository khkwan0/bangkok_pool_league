const {withDangerousMod} = require('expo/config-plugins')
const fs = require('fs')
const path = require('path')
const plist = require('@expo/plist').default

const SHARE_EXTENSION = 'expo-sharing-extension'

/**
 * Photos evaluates a predicate string, so a custom activation rule is enough
 * for the gallery. Facebook, Instagram, and other apps only read the
 * predefined NSExtensionActivation* keys, and they often attach a post URL
 * beside the photo. Dictionary version 1 hides an extension unless it accepts
 * every offered type. Version 2 shows it when at least one item is a photo or
 * video. expo-sharing cannot emit that version key.
 *
 * List this plugin before expo-sharing. Dangerous iOS mods run in reverse
 * plugin order, so the earlier entry runs after expo-sharing writes Info.plist.
 */
function withIosShareActivation(config) {
  return withDangerousMod(config, [
    'ios',
    async config => {
      const infoPlistPath = path.join(
        config.modRequest.platformProjectRoot,
        SHARE_EXTENSION,
        'Info.plist',
      )
      if (!fs.existsSync(infoPlistPath)) {
        throw new Error(
          `expo-sharing extension Info.plist was not written at ${infoPlistPath}. List withIosShareActivation before the expo-sharing plugin.`,
        )
      }

      const info = plist.parse(fs.readFileSync(infoPlistPath, 'utf8'))
      const rule = info?.NSExtension?.NSExtensionAttributes?.NSExtensionActivationRule
      if (!rule || typeof rule !== 'object') {
        throw new Error(
          'Share extension activation rule must be a dictionary of NSExtensionActivation* keys so other apps can offer this share target.',
        )
      }

      rule.NSExtensionActivationDictionaryVersion = 2
      fs.writeFileSync(infoPlistPath, plist.build(info))
      return config
    },
  ])
}

module.exports = withIosShareActivation
