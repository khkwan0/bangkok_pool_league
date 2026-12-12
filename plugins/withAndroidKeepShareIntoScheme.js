const {withDangerousMod} = require('expo/config-plugins')
const fs = require('fs')
const path = require('path')

/**
 * Release builds enable shrinkResources. expo-sharing looks up
 * `share_into_scheme` dynamically via Resources.getIdentifier(), so the
 * resource shrinker marks it unreachable and strips it, breaking incoming
 * Android share intents. Keep it explicitly.
 */
const KEEP_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools"
    tools:keep="@string/share_into_scheme" />
`

function withAndroidKeepShareIntoScheme(config) {
  return withDangerousMod(config, [
    'android',
    async config => {
      const resRaw = path.join(
        config.modRequest.platformProjectRoot,
        'app/src/main/res/raw',
      )
      fs.mkdirSync(resRaw, {recursive: true})
      fs.writeFileSync(path.join(resRaw, 'keep_share_into_scheme.xml'), KEEP_XML)
      return config
    },
  ])
}

module.exports = withAndroidKeepShareIntoScheme
