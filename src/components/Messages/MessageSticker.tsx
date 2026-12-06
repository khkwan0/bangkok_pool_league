import {Image} from 'expo-image'
import React from 'react'
import {Pressable, StyleProp, ViewStyle} from 'react-native'

export type MessageStickerProps = {
  uri: string
  label?: string
  animated?: boolean
  size?: number
  headers?: Record<string, string>
  onPress?: () => void
  style?: StyleProp<ViewStyle>
}

/**
 * Chat sticker image. Uses expo-image so GIF/WebP stickers animate.
 * LINE-like: transparent host, fixed square, no bubble chrome.
 */
export default function MessageSticker({
  uri,
  label,
  animated = false,
  size = 120,
  headers,
  onPress,
  style,
}: MessageStickerProps) {
  const image = (
    <Image
      source={{uri, headers}}
      style={{width: size, height: size}}
      contentFit="contain"
      accessibilityLabel={label || 'Sticker'}
      // Animated stickers loop; stills stay quiet.
      autoplay={animated}
      recyclingKey={uri}
    />
  )
  if (!onPress) return image
  return (
    <Pressable onPress={onPress} style={style} accessibilityRole="button">
      {image}
    </Pressable>
  )
}
