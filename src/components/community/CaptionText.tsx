import {captionParts} from '@/lib/hashtags'
import {router} from 'expo-router'
import {Text, type TextStyle} from 'react-native'

export function CaptionText({
  text,
  style,
  tagStyle,
}: {
  text: string
  style?: TextStyle
  tagStyle?: TextStyle
}) {
  const parts = captionParts(text)
  return (
    <>
      {parts.map((part, index) =>
        part.tag ? (
          <Text
            key={`${part.tag}-${index}`}
            style={[style, tagStyle, {fontWeight: '600'}]}
            onPress={() =>
              router.push({pathname: '/community/tag/[tag]', params: {tag: part.tag}} as any)
            }>
            {part.text}
          </Text>
        ) : (
          <Text key={index} style={style}>
            {part.text}
          </Text>
        ),
      )}
    </>
  )
}
