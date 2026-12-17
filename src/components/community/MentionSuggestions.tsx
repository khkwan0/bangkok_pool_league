import {useFeedPalette} from '@/components/community/feedPalette'
import config from '@/config'
import type {MentionTarget} from '@/lib/mentions'
import {Image} from 'expo-image'
import {useState} from 'react'
import {Modal, Pressable, StyleSheet, Text, View} from 'react-native'

function mediaUri(value: string | null, base: string): string | null {
  if (!value) return null
  if (value.startsWith('http')) return value
  return base + value.replace(/^\//, '').replace(/^(logos|profile_pictures)\//i, '')
}

function Avatar({name, uri, rounded}: {name: string; uri: string | null; rounded: number}) {
  const palette = useFeedPalette()
  const [failed, setFailed] = useState(false)
  const letter = name.trim().charAt(0).toUpperCase() || '?'
  if (uri && !failed) {
    return (
      <Image
        source={{uri}}
        style={[styles.avatar, {borderRadius: rounded}]}
        contentFit={rounded >= 16 ? 'cover' : 'contain'}
        onError={() => setFailed(true)}
      />
    )
  }
  return (
    <View
      style={[
        styles.avatar,
        styles.fallback,
        {borderRadius: rounded, backgroundColor: palette.hairline},
      ]}>
      <Text style={[styles.letter, {color: palette.text}]}>{letter}</Text>
    </View>
  )
}

export function MentionSuggestions({
  targets,
  query,
  loading,
  label,
  teamLabel,
  searchingLabel,
  emptyLabel,
  onSelect,
}: {
  targets: MentionTarget[]
  query: string | null
  loading: boolean
  label: string
  teamLabel: string
  searchingLabel: string
  emptyLabel: string
  onSelect: (target: MentionTarget) => void
}) {
  const palette = useFeedPalette()
  const [preview, setPreview] = useState<MentionTarget | null>(null)
  if (!query) return null
  const previewUri = preview
    ? mediaUri(preview.image, preview.kind === 'team' ? config.logoUrl : config.profileUrl)
    : null
  return (
    <View
      accessibilityLabel={label}
      style={[styles.list, {borderColor: palette.hairline, backgroundColor: palette.screen}]}>
      {targets.length === 0 ? (
        <Text style={[styles.status, {color: palette.secondary}]}>
          {loading ? searchingLabel : emptyLabel}
        </Text>
      ) : null}
      {targets.map(target => {
        const uri = mediaUri(
          target.image,
          target.kind === 'team' ? config.logoUrl : config.profileUrl,
        )
        return (
          <View key={`${target.kind}-${target.id}`} style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={target.name}
              hitSlop={6}
              onPress={() => setPreview(target)}>
              <Avatar name={target.name} uri={uri} rounded={target.kind === 'team' ? 8 : 18} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                target.detail ? `${target.name}, ${target.detail}` : target.name
              }
              onPress={() => onSelect(target)}
              style={styles.namePress}>
              <Text style={[styles.name, {color: palette.text}]} numberOfLines={1}>
                {target.name}
              </Text>
              {target.kind === 'player' && target.detail ? (
                <Text style={[styles.detail, {color: palette.secondary}]} numberOfLines={1}>
                  {target.detail}
                </Text>
              ) : null}
              {target.kind === 'team' ? (
                <Text style={[styles.kind, {color: palette.secondary}]}>{teamLabel}</Text>
              ) : null}
            </Pressable>
          </View>
        )
      })}
      <Modal
        visible={preview != null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreview(null)}>
        <Pressable style={styles.previewBackdrop} onPress={() => setPreview(null)}>
          {previewUri ? (
            <Image
              source={{uri: previewUri}}
              style={[
                styles.previewImage,
                preview?.kind === 'team' ? styles.previewLogo : null,
              ]}
              contentFit={preview?.kind === 'team' ? 'contain' : 'cover'}
            />
          ) : (
            <View style={[styles.previewImage, styles.previewFallback]}>
              <Text style={styles.previewLetter}>
                {preview?.name.trim().charAt(0).toUpperCase() || '?'}
              </Text>
            </View>
          )}
          <Text style={styles.previewName}>{preview?.name}</Text>
          {preview?.detail ? <Text style={styles.previewDetail}>{preview.detail}</Text> : null}
        </Pressable>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  list: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    overflow: 'hidden',
  },
  status: {
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  avatar: {
    width: 36,
    height: 36,
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    fontSize: 14,
    fontWeight: '600',
  },
  namePress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  name: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '600',
  },
  detail: {
    flexShrink: 1,
    fontSize: 14,
  },
  kind: {
    fontSize: 13,
  },
  previewBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    padding: 24,
    gap: 12,
  },
  previewImage: {
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: '#FFFFFF',
  },
  previewLogo: {
    borderRadius: 16,
  },
  previewFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E5E5E5',
  },
  previewLetter: {
    fontSize: 72,
    fontWeight: '600',
    color: '#404040',
  },
  previewName: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
  },
  previewDetail: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 16,
  },
})
