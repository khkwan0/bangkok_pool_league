import Button from '@/components/Button'
import {MentionSuggestions} from '@/components/community/MentionSuggestions'
import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import TextInput from '@/components/TextInput'
import {useNetwork} from '@/hooks/useNetwork'
import {
  activeMentionQuery,
  insertMention,
  mentionsStillInCaption,
  parseMentionTargets,
  type MentionTarget,
} from '@/lib/mentions'
import {
  newShareBatchId,
  saveShareCaption,
  uploadSharedMedia,
} from '@/lib/uploadSharedMedia'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {Image} from 'expo-image'
import {router} from 'expo-router'
import {useIncomingShare, type ResolvedSharePayload} from 'expo-sharing'
import {useVideoPlayer, VideoView} from 'expo-video'
import {useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  FlatList,
  Text as RNText,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  useWindowDimensions,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

type SharedMedia = ResolvedSharePayload & {
  contentType: 'image' | 'video'
  contentUri: string
}

type Phase =
  | 'checking'
  | 'signed_out'
  | 'empty'
  | 'error'
  | 'compose'
  | 'saving'
  | 'saved'
  | 'save_failed'

const CAPTION_MAX = 2200
const claimedShareKeys = new Set<string>()

function isSharedMedia(item: ResolvedSharePayload): item is SharedMedia {
  return (
    (item.contentType === 'image' || item.contentType === 'video') &&
    typeof item.contentUri === 'string' &&
    item.contentUri.length > 0
  )
}

function VideoFrame({
  uri,
  width,
  height,
  controls,
}: {
  uri: string
  width: number
  height: number
  controls: boolean
}) {
  const player = useVideoPlayer(uri, p => {
    p.loop = false
    p.muted = !controls
  })
  return (
    <VideoView
      style={{width, height, backgroundColor: '#000'}}
      player={player}
      nativeControls={controls}
      contentFit={controls ? 'contain' : 'cover'}
      fullscreenOptions={{enable: controls}}
    />
  )
}

function PreviewTile({
  item,
  width,
  height,
  onPress,
}: {
  item: SharedMedia
  width: number
  height: number
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{width, height, backgroundColor: '#111'}}>
      {item.contentType === 'image' ? (
        <Image
          source={{uri: item.contentUri}}
          style={{width, height}}
          contentFit={width === height ? 'cover' : 'contain'}
        />
      ) : (
        <VideoFrame uri={item.contentUri} width={width} height={height} controls={false} />
      )}
    </Pressable>
  )
}

function MediaViewer({
  items,
  index,
  onClose,
}: {
  items: SharedMedia[]
  index: number
  onClose: () => void
}) {
  const {t} = useTranslation()
  const {width, height} = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const frameHeight = Math.max(height - insets.top - insets.bottom - 64, 240)

  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={onClose}>
      <View style={{flex: 1, backgroundColor: '#000'}}>
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={{
            paddingTop: insets.top + 8,
            paddingHorizontal: 16,
            paddingBottom: 8,
            alignSelf: 'flex-end',
          }}>
          <RNText style={{color: '#fff', fontSize: 17}}>{t('close')}</RNText>
        </Pressable>
        <FlatList
          style={{flex: 1}}
          data={items}
          horizontal
          pagingEnabled
          initialScrollIndex={index}
          onScrollToIndexFailed={() => undefined}
          getItemLayout={(_, itemIndex) => ({
            length: width,
            offset: width * itemIndex,
            index: itemIndex,
          })}
          keyExtractor={(item, itemIndex) => `${item.contentUri}-${itemIndex}`}
          renderItem={({item}) => (
            <View
              style={{
                width,
                height: frameHeight,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              {item.contentType === 'image' ? (
                <Image
                  source={{uri: item.contentUri}}
                  style={{width, height: frameHeight}}
                  contentFit="contain"
                />
              ) : (
                <VideoFrame
                  uri={item.contentUri}
                  width={width}
                  height={frameHeight}
                  controls
                />
              )}
            </View>
          )}
        />
      </View>
    </Modal>
  )
}

export default function SharedMediaScreen() {
  const {t} = useTranslation()
  const {Get} = useNetwork()
  const getRef = useRef(Get)
  getRef.current = Get
  const {width: windowWidth} = useWindowDimensions()
  const {resolvedSharedPayloads, isResolving, error, clearSharedPayloads} =
    useIncomingShare()
  const media = resolvedSharedPayloads.filter(isSharedMedia)
  const [phase, setPhase] = useState<Phase>('checking')
  const [draft, setDraft] = useState<SharedMedia[]>([])
  const [failed, setFailed] = useState<SharedMedia[]>([])
  const [caption, setCaption] = useState('')
  const [mentions, setMentions] = useState<MentionTarget[]>([])
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [mentionTargets, setMentionTargets] = useState<MentionTarget[]>([])
  const [mentionLoading, setMentionLoading] = useState(false)
  const cursorRef = useRef(0)
  const captionRef = useRef(caption)
  captionRef.current = caption
  const mentionRequestRef = useRef(0)
  const choosingRef = useRef(false)
  const [selection, setSelection] = useState<{start: number; end: number} | undefined>(
    undefined,
  )
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const saving = useRef(false)
  const uploaded = useRef(false)
  const batchIdRef = useRef('')
  const scrollRef = useRef<ScrollView>(null)
  const captionY = useRef(0)
  const [keyboardHeight, setKeyboardHeight] = useState(0)
  const mediaKey = media.map(item => item.contentUri).join('|')
  const previewWidth = Math.max(windowWidth - 32, 200)

  function leave(releaseClaim = false) {
    if (releaseClaim && mediaKey) claimedShareKeys.delete(mediaKey)
    clearSharedPayloads()
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  async function upload(
    items: SharedMedia[],
    batchId: string,
    captionText: string,
  ): Promise<'uploaded' | 'signed_out' | 'failed'> {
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
        const result = await uploadSharedMedia(
          item,
          index,
          token,
          batchId,
          captionText,
        )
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
      return 'uploaded'
    } catch {
      setFailed(items)
      setPhase('save_failed')
      return 'failed'
    } finally {
      saving.current = false
    }
  }

  async function publish(items: SharedMedia[]) {
    const batchId = batchIdRef.current || newShareBatchId()
    batchIdRef.current = batchId
    const text = caption.trim()
    if (!uploaded.current) {
      const outcome = await upload(items, batchId, text)
      if (outcome === 'signed_out') {
        claimedShareKeys.delete(mediaKey)
        return
      }
      if (outcome !== 'uploaded') return
      uploaded.current = true
    }
    if (text) {
      const token = await AsyncStorage.getItem('jwt')
      if (!token) {
        setPhase('signed_out')
        return
      }
      setPhase('saving')
      const tagged = mentionsStillInCaption(text, mentions)
      const savedCaption = await saveShareCaption(
        batchId,
        text,
        token,
        tagged.playerIds,
        tagged.teamIds,
      )
      if (!savedCaption) {
        setPhase('save_failed')
        return
      }
    }
    clearSharedPayloads()
    router.replace({
      pathname: '/community',
      params: {posted: batchId},
    })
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
      setDraft(items)
      setPhase('compose')
    })()
  }, [clearSharedPayloads, error, isResolving, mediaKey, resolvedSharedPayloads])

  useEffect(() => {
    if (isResolving || mediaKey || claimedShareKeys.size > 0) return
    void AsyncStorage.getItem('jwt').then(token => {
      if (claimedShareKeys.size > 0) return
      setPhase(token ? 'empty' : 'signed_out')
    })
  }, [isResolving, mediaKey])

  useEffect(() => {
    // Edge-to-edge Android does not resize the screen for the keyboard, and the
    // iOS stack header eats the usual avoiding-view offset. Pad and scroll instead.
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const showSub = Keyboard.addListener(showEvent, event => {
      setKeyboardHeight(event.endCoordinates.height)
    })
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0))
    return () => {
      showSub.remove()
      hideSub.remove()
    }
  }, [])

  useEffect(() => {
    if (!mentionQuery) {
      setMentionTargets([])
      setMentionLoading(false)
      return
    }
    const requestId = ++mentionRequestRef.current
    setMentionLoading(true)
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const json = await getRef.current(
            `gallery/mentions?q=${encodeURIComponent(mentionQuery)}`,
          )
          if (requestId !== mentionRequestRef.current) return
          setMentionTargets(parseMentionTargets(json))
        } catch {
          if (requestId === mentionRequestRef.current) setMentionTargets([])
        } finally {
          if (requestId === mentionRequestRef.current) setMentionLoading(false)
        }
      })()
    }, 180)
    return () => clearTimeout(timer)
  }, [mentionQuery])

  function syncMention(value: string, cursor: number) {
    cursorRef.current = cursor
    if (choosingRef.current) return
    setMentionQuery(activeMentionQuery(value, cursor)?.query ?? null)
  }

  function chooseMention(target: MentionTarget) {
    const next = insertMention(captionRef.current, cursorRef.current, target.name, CAPTION_MAX)
    if (!next) return
    choosingRef.current = true
    setCaption(next.text)
    setMentions(current =>
      current.some(item => item.kind === target.kind && item.id === target.id)
        ? current
        : [...current, target],
    )
    setMentionQuery(null)
    setMentionTargets([])
    cursorRef.current = next.cursor
    setSelection({start: next.cursor, end: next.cursor})
    setTimeout(() => {
      choosingRef.current = false
    }, 120)
  }

  useEffect(() => {
    if (keyboardHeight <= 0 && !mentionQuery) return
    const frame = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(captionY.current + (mentionQuery ? 72 : -12), 0),
        animated: true,
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [keyboardHeight, mentionQuery])

  const items = draft.length > 0 ? draft : failed
  const pending = failed.length > 0 ? failed : draft
  const many = items.length > 1
  const columns = !many ? 1 : items.length === 2 || items.length === 4 ? 2 : 3
  const gap = 4
  const tile = many
    ? Math.floor((previewWidth - gap * (columns - 1)) / columns)
    : previewWidth
  const tileHeight = many ? tile : Math.min(Math.round(previewWidth * 1.05), 480)
  const composing = phase === 'compose' || phase === 'saving' || phase === 'save_failed'

  return (
    <View style={{flex: 1}}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          padding: 16,
          gap: 16,
          paddingBottom: 16 + keyboardHeight,
        }}>
          {phase === 'checking' || isResolving ? <ActivityIndicator /> : null}
          {phase === 'signed_out' ? <Text>{t('shared_media_sign_in')}</Text> : null}
          {phase === 'empty' ? <Text>{t('shared_media_empty')}</Text> : null}
          {phase === 'error' ? <Text>{t('shared_media_error')}</Text> : null}
          {phase === 'saved' ? <Text>{t('shared_media_saved')}</Text> : null}
          {phase === 'saving' ? <Text>{t('shared_media_saving')}</Text> : null}
          {phase === 'save_failed' ? <Text>{t('shared_media_save_failed')}</Text> : null}
          {composing && items.length > 0 ? (
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap}}>
              {items.map((item, index) => (
                <PreviewTile
                  key={`${item.contentUri}-${index}`}
                  item={item}
                  width={tile}
                  height={tileHeight}
                  onPress={() => setViewerIndex(index)}
                />
              ))}
            </View>
          ) : null}
          {phase === 'compose' || phase === 'save_failed' ? (
            <View
              onLayout={event => {
                captionY.current = event.nativeEvent.layout.y
              }}>
              <TextInput
                placeholder={t('shared_media_caption')}
                value={caption}
                selection={selection}
                onSelectionChange={event => {
                  const next = event.nativeEvent.selection
                  syncMention(captionRef.current, next.end)
                  if (
                    selection &&
                    next.start === selection.start &&
                    next.end === selection.end
                  ) {
                    setSelection(undefined)
                  }
                }}
                onChangeText={value => {
                  const next = value.slice(0, CAPTION_MAX)
                  setCaption(next)
                  const cursor = Math.min(
                    next.length,
                    Math.max(0, cursorRef.current + (next.length - captionRef.current.length)),
                  )
                  syncMention(next, cursor)
                }}
                multiline
                editable
                onFocus={() => {
                  requestAnimationFrame(() => {
                    scrollRef.current?.scrollTo({
                      y: Math.max(captionY.current - 12, 0),
                      animated: true,
                    })
                  })
                }}
                textAlignVertical="top"
                style={{minHeight: 96}}
              />
              <MentionSuggestions
                targets={mentionTargets}
                query={mentionQuery}
                loading={mentionLoading}
                label={t('community_tag_players')}
                teamLabel={t('community_mention_team')}
                searchingLabel={t('community_mention_searching')}
                emptyLabel={t('community_mention_none')}
                onSelect={chooseMention}
              />
            </View>
          ) : null}
          {phase === 'compose' || phase === 'saving' || phase === 'save_failed' ? (
            <View style={{flexDirection: 'row', gap: 12}}>
              <Button
                type="outline"
                disabled={phase === 'saving'}
                onPress={() => leave(true)}
                style={{flex: 1}}>
                {t('cancel')}
              </Button>
              <Button
                disabled={phase === 'saving' || pending.length === 0}
                onPress={() => void publish(pending)}
                style={{flex: 1}}>
                {phase === 'saving' ? t('shared_media_saving') : t('share')}
              </Button>
            </View>
          ) : null}
          {phase === 'signed_out' || phase === 'saved' || phase === 'empty' || phase === 'error' ? (
            <Button type="outline" onPress={() => leave()}>
              {t('close')}
            </Button>
          ) : null}
      </ScrollView>
      {viewerIndex != null && items.length > 0 ? (
        <MediaViewer
          items={items}
          index={Math.min(viewerIndex, items.length - 1)}
          onClose={() => setViewerIndex(null)}
        />
      ) : null}
    </View>
  )
}
