import {Asset} from 'expo-asset'
import {Image} from 'expo-image'
import React, {useEffect, useMemo, useState} from 'react'
import {Pressable, StyleProp, ViewStyle} from 'react-native'

import {resolveBundledSticker} from '@/components/Messages/bundledStickers'

/** Bump when League sticker art changes so expo-image drops stale frames. */
export const STICKER_PACK_VERSION = 'safari-v2'

export type MessageStickerProps = {
  /** Remote URL fallback when the sticker is not in the bundled League pack. */
  uri?: string
  /** Stable art key from the API (e.g. nice_f). */
  stickerKey?: string | null
  label?: string
  animated?: boolean
  size?: number
  headers?: Record<string, string>
  onPress?: () => void
  style?: StyleProp<ViewStyle>
}

/**
 * Chat sticker image. Uses expo-image so GIF/WebP stickers animate.
 * Prefers the bundled League pack (local GIFs) so art updates ship with the
 * JS bundle; falls back to the remote URL for custom / unknown stickers.
 */
export default function MessageSticker({
  uri,
  stickerKey,
  label,
  animated = true,
  size = 120,
  headers,
  onPress,
  style,
}: MessageStickerProps) {
  const bundled = useMemo(
    () => resolveBundledSticker({key: stickerKey, label}),
    [stickerKey, label],
  )
  const [source, setSource] = useState<
    number | {uri: string; headers?: Record<string, string>} | undefined
  >(bundled ?? (uri ? {uri, headers} : undefined))

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (bundled != null) {
        try {
          const asset = Asset.fromModule(bundled)
          await asset.downloadAsync()
          const local = asset.localUri || asset.uri
          if (!cancelled) {
            setSource(
              local ? {uri: `${local}?v=${STICKER_PACK_VERSION}`} : bundled,
            )
          }
        } catch {
          if (!cancelled) setSource(bundled)
        }
        return
      }
      if (uri) {
        if (!cancelled) {
          setSource({
            uri: `${uri}${uri.includes('?') ? '&' : '?'}v=${STICKER_PACK_VERSION}`,
            headers,
          })
        }
        return
      }
      if (!cancelled) setSource(undefined)
    })()
    return () => {
      cancelled = true
    }
  }, [bundled, uri, headers])

  if (!source) return null

  const recyclingKey =
    bundled != null
      ? `bundled-${STICKER_PACK_VERSION}-${stickerKey || label || bundled}`
      : `remote-${STICKER_PACK_VERSION}-${uri || 'sticker'}`

  const shouldAnimate = animated || bundled != null

  const image = (
    <Image
      source={source}
      style={{width: size, height: size}}
      contentFit="contain"
      accessibilityLabel={label || 'Sticker'}
      autoplay={shouldAnimate}
      recyclingKey={recyclingKey}
      cachePolicy="none"
    />
  )
  if (!onPress) return image
  return (
    <Pressable onPress={onPress} style={style} accessibilityRole="button">
      {image}
    </Pressable>
  )
}
