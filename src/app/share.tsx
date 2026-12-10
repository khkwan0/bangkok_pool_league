import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import {uploadSharedMedia} from '@/lib/uploadSharedMedia'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {Image} from 'expo-image'
import {useIncomingShare, type ResolvedSharePayload} from 'expo-sharing'
import {useVideoPlayer, VideoView} from 'expo-video'
import {useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {ActivityIndicator, Pressable, ScrollView, useWindowDimensions} from 'react-native'

type SharedMedia = ResolvedSharePayload & {
  contentType: 'image' | 'video'
  contentUri: string
}

type Phase = 'checking' | 'signed_out' | 'empty' | 'error' | 'saving' | 'saved' | 'save_failed'

const claimedShareKeys = new Set<string>()

function isSharedMedia(item: ResolvedSharePayload): item is SharedMedia {
  return (
    (item.contentType === 'image' || item.contentType === 'video') &&
    typeof item.contentUri === 'string' &&
    item.contentUri.length > 0
  )
}

function SharedVideo({uri, width}: {uri: string; width: number}) {
  const height = Math.round((width * 9) / 16)
  const player = useVideoPlayer(uri, p => {
    p.loop = false
  })

  return (
    <VideoView
      style={{width, height, backgroundColor: '#000'}}
      player={player}
      nativeControls
      contentFit="contain"
      fullscreenOptions={{enable: true}}
    />
  )
}

export default function SharedMediaScreen() {
  const {t} = useTranslation()
  const {width: windowWidth} = useWindowDimensions()
  const mediaWidth = Math.max(windowWidth - 32, 200)
  const {resolvedSharedPayloads, isResolving, error, clearSharedPayloads} =
    useIncomingShare()
  const media = resolvedSharedPayloads.filter(isSharedMedia)
  const [phase, setPhase] = useState<Phase>('checking')
  const [failed, setFailed] = useState<SharedMedia[]>([])
  const saving = useRef(false)
  const mediaKey = media.map(item => item.contentUri).join('|')

  async function save(items: SharedMedia[]): Promise<'saved' | 'signed_out' | 'failed'> {
    if (saving.current || items.length === 0) return 'failed'
    saving.current = true
    setPhase('saving')
    setFailed([])
    try {
      const token = await AsyncStorage.getItem('jwt')
      if (!token) {
        setPhase('signed_out')
        clearSharedPayloads()
        return 'signed_out'
      }
      const rejected: SharedMedia[] = []
      for (const [index, item] of items.entries()) {
        const result = await uploadSharedMedia(item, index, token)
        if (result.ok) continue
        if (result.unauthorized) {
          setPhase('signed_out')
          clearSharedPayloads()
          return 'signed_out'
        }
        rejected.push(item)
      }
      if (rejected.length > 0) {
        setFailed(rejected)
        setPhase('save_failed')
        return 'failed'
      }
      setPhase('saved')
      clearSharedPayloads()
      return 'saved'
    } catch {
      setFailed(items)
      setPhase('save_failed')
      return 'failed'
    } finally {
      saving.current = false
    }
  }

  useEffect(() => {
    if (isResolving || !mediaKey || claimedShareKeys.has(mediaKey)) return
    claimedShareKeys.add(mediaKey)
    const items = resolvedSharedPayloads.filter(isSharedMedia)
    void (async () => {
      const token = await AsyncStorage.getItem('jwt')
      if (!token) {
        claimedShareKeys.delete(mediaKey)
        setPhase('signed_out')
        clearSharedPayloads()
        return
      }
      if (error) {
        setPhase('error')
        return
      }
      if (items.length === 0) {
        setPhase('empty')
        return
      }
      const outcome = await save(items)
      if (outcome === 'signed_out') claimedShareKeys.delete(mediaKey)
    })()
  }, [clearSharedPayloads, error, isResolving, mediaKey, resolvedSharedPayloads])

  useEffect(() => {
    if (isResolving || mediaKey || claimedShareKeys.size > 0) return
    void AsyncStorage.getItem('jwt').then(token => {
      if (claimedShareKeys.size > 0) return
      setPhase(token ? 'empty' : 'signed_out')
    })
  }, [isResolving, mediaKey])

  const showMedia = phase === 'saving' || phase === 'save_failed'

  return (
    <View style={{flex: 1}}>
      <ScrollView contentContainerStyle={{padding: 16, gap: 16}}>
        {phase === 'checking' || phase === 'saving' || isResolving ? (
          <ActivityIndicator />
        ) : null}
        {phase === 'saving' ? <Text>{t('shared_media_saving')}</Text> : null}
        {phase === 'signed_out' ? <Text>{t('shared_media_sign_in')}</Text> : null}
        {phase === 'empty' ? <Text>{t('shared_media_empty')}</Text> : null}
        {phase === 'error' ? <Text>{t('shared_media_error')}</Text> : null}
        {phase === 'saved' ? <Text>{t('shared_media_saved')}</Text> : null}
        {phase === 'save_failed' ? <Text>{t('shared_media_save_failed')}</Text> : null}
        {showMedia
          ? (phase === 'save_failed' ? failed : media).map((item, index) =>
              item.contentType === 'image' ? (
                <Image
                  key={`${item.contentUri}-${index}`}
                  source={{uri: item.contentUri}}
                  style={{width: mediaWidth, height: mediaWidth}}
                  contentFit="contain"
                />
              ) : (
                <SharedVideo
                  key={`${item.contentUri}-${index}`}
                  uri={item.contentUri}
                  width={mediaWidth}
                />
              ),
            )
          : null}
        {phase === 'save_failed' && failed.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void save(failed)}
            style={{alignSelf: 'flex-start', paddingVertical: 8}}>
            <Text type="link">{t('shared_media_retry')}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  )
}
