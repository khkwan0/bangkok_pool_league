import {MentionSuggestions} from '@/components/community/MentionSuggestions'
import {useFeedPalette} from '@/components/community/feedPalette'
import {useNetwork} from '@/hooks/useNetwork'
import {
  insertMention,
  mentionsStillInCaption,
  parseMentionTargets,
  type MentionTarget,
  activeMentionQuery,
} from '@/lib/mentions'
import {
  newShareBatchId,
  saveShareCaption,
  uploadSharedMedia,
  type SharedUploadItem,
} from '@/lib/uploadSharedMedia'
import {Ionicons} from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {Image} from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import {useRouter} from 'expo-router'
import {useVideoPlayer, VideoView} from 'expo-video'
import {useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

const CAPTION_MAX = 2200
const MEDIA_CAP = 10

type DraftMedia = SharedUploadItem & {key: string}

function isVideoAsset(asset: ImagePicker.ImagePickerAsset): boolean {
  if (asset.type === 'video') return true
  if (asset.mimeType?.startsWith('video/')) return true
  const name = (asset.fileName ?? asset.uri).toLowerCase()
  return /\.(mp4|mov|m4v|webm|3gp|3gpp)(\?|#|$)/i.test(name)
}

function LocalVideo({uri, size}: {uri: string; size: number}) {
  const player = useVideoPlayer(uri, draft => {
    draft.muted = true
    draft.loop = false
  })
  return (
    <VideoView
      player={player}
      style={{width: size, height: size, backgroundColor: '#111'}}
      contentFit="cover"
      nativeControls={false}
    />
  )
}

export default function CommunityCreateScreen() {
  const {t} = useTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const palette = useFeedPalette()
  const {Get} = useNetwork()
  const getRef = useRef(Get)
  getRef.current = Get
  const [items, setItems] = useState<DraftMedia[]>([])
  const [caption, setCaption] = useState('')
  const [mentions, setMentions] = useState<MentionTarget[]>([])
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [mentionTargets, setMentionTargets] = useState<MentionTarget[]>([])
  const [mentionLoading, setMentionLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const batchRef = useRef<string | null>(null)
  const uploadedRef = useRef<Set<string>>(new Set())
  const savingRef = useRef(false)
  const cursorRef = useRef(0)
  const captionRef = useRef(caption)
  captionRef.current = caption
  const mentionRequestRef = useRef(0)
  const choosingRef = useRef(false)
  const [selection, setSelection] = useState<
    {start: number; end: number} | undefined
  >(undefined)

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
    const next = insertMention(
      captionRef.current,
      cursorRef.current,
      target.name,
      CAPTION_MAX,
    )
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

  const promptSignIn = () => {
    Alert.alert(t('community_sign_in_post'), undefined, [
      {text: t('cancel'), style: 'cancel'},
      {text: t('login'), onPress: () => router.push('/Auth')},
    ])
  }

  const pickMedia = async () => {
    if (savingRef.current || items.length >= MEDIA_CAP) return
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      Alert.alert(
        t('forums_image_permission_title'),
        t('community_media_permission_body'),
      )
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: MEDIA_CAP - items.length,
      quality: 1,
    })
    if (result.canceled || result.assets.length === 0) return
    setFailed(false)
    setItems(current => {
      const seen = new Set(current.map(item => item.contentUri))
      const added: DraftMedia[] = []
      for (const asset of result.assets) {
        if (
          !asset.uri ||
          seen.has(asset.uri) ||
          current.length + added.length >= MEDIA_CAP
        ) {
          continue
        }
        seen.add(asset.uri)
        const video = isVideoAsset(asset)
        added.push({
          key: `${asset.uri}-${asset.fileName ?? ''}`,
          contentUri: asset.uri,
          contentType: video ? 'video' : 'image',
          mimeType: asset.mimeType,
          contentMimeType: asset.mimeType,
          originalName: asset.fileName,
          contentSize: asset.fileSize,
        })
      }
      return current.concat(added)
    })
  }

  const removeItem = (key: string) => {
    if (savingRef.current) return
    setItems(current => {
      const next = current.filter(item => item.key !== key)
      const removed = current.find(item => item.key === key)
      if (removed) uploadedRef.current.delete(removed.contentUri)
      if (next.length === 0) {
        batchRef.current = null
        uploadedRef.current = new Set()
      }
      return next
    })
  }

  const handleSave = async () => {
    if (savingRef.current || items.length === 0) return
    const token = await AsyncStorage.getItem('jwt')
    if (!token) {
      promptSignIn()
      return
    }
    savingRef.current = true
    setSaving(true)
    setFailed(false)
    const batchId = batchRef.current ?? newShareBatchId()
    batchRef.current = batchId
    const text = caption.trim()
    try {
      for (const [index, item] of items.entries()) {
        if (uploadedRef.current.has(item.contentUri)) continue
        const result = await uploadSharedMedia(item, index, token, batchId, text)
        if (result.ok) {
          uploadedRef.current.add(item.contentUri)
          continue
        }
        if (result.unauthorized) promptSignIn()
        setFailed(true)
        return
      }
      if (text) {
        const tagged = mentionsStillInCaption(text, mentions)
        const saved = await saveShareCaption(
          batchId,
          text,
          token,
          tagged.playerIds,
          tagged.teamIds,
        )
        if (!saved) {
          setFailed(true)
          return
        }
      }
      router.replace({
        pathname: '/community',
        params: {posted: batchId},
      } as any)
    } catch {
      setFailed(true)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const canSave = items.length > 0 && !saving

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[
        styles.screen,
        {backgroundColor: palette.screen, paddingTop: insets.top},
      ]}>
      <View style={[styles.header, {borderBottomColor: palette.hairline}]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          disabled={saving}
          hitSlop={10}
          style={styles.headerBtn}>
          <Text style={[styles.headerAction, {color: palette.secondary}]}>
            {t('cancel')}
          </Text>
        </Pressable>
        <Text style={[styles.headerTitle, {color: palette.text}]}>
          {t('community_new_post', {defaultValue: 'New Post'})}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleSave()}
          disabled={!canSave}
          hitSlop={10}
          style={[styles.headerBtn, styles.headerBtnRight]}>
          {saving ? (
            <ActivityIndicator size="small" color={palette.text} />
          ) : (
            <Text
              style={[
                styles.headerAction,
                styles.saveText,
                {color: canSave ? '#0A84FF' : palette.secondary},
              ]}>
              {t('community_publish', {defaultValue: 'Publish'})}
            </Text>
          )}
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: Math.max(insets.bottom, 20) + 20},
        ]}
        keyboardShouldPersistTaps="handled">
        {items.length === 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void pickMedia()}
            style={[
              styles.pickerEmpty,
              {borderColor: palette.hairline},
            ]}>
            <Ionicons
              name="images-outline"
              size={44}
              color={palette.secondary}
            />
            <Text style={[styles.pickerTitle, {color: palette.text}]}>
              {t('community_choose_media', {
                defaultValue: 'Choose photos or videos',
              })}
            </Text>
            <Text style={[styles.pickerSubtitle, {color: palette.secondary}]}>
              {t('community_choose_media_hint', {
                defaultValue: 'Select up to 10 items from your library',
              })}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.selectedSection}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.thumbRow}>
              {items.map(item => (
                <View key={item.key} style={styles.thumbWrap}>
                  {item.contentType === 'video' ? (
                    <LocalVideo uri={item.contentUri} size={112} />
                  ) : (
                    <Image
                      source={{uri: item.contentUri}}
                      style={styles.thumbImg}
                      contentFit="cover"
                    />
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove"
                    onPress={() => removeItem(item.key)}
                    style={styles.removeBtn}>
                    <Ionicons name="close" size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              ))}
              {items.length < MEDIA_CAP ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void pickMedia()}
                  style={[
                    styles.addMoreBtn,
                    {borderColor: palette.hairline},
                  ]}>
                  <Ionicons name="add" size={28} color={palette.secondary} />
                </Pressable>
              ) : null}
            </ScrollView>

            <TextInput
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
                setFailed(false)
                setCaption(next)
                const cursor = Math.min(
                  next.length,
                  Math.max(0, cursorRef.current + (next.length - captionRef.current.length)),
                )
                syncMention(next, cursor)
              }}
              placeholder={t('community_compose_caption')}
              placeholderTextColor={palette.secondary}
              multiline
              editable={!saving}
              maxLength={CAPTION_MAX}
              textAlignVertical="top"
              style={[
                styles.captionInput,
                {
                  color: palette.text,
                  borderColor: palette.hairline,
                },
              ]}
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
        )}

        {failed ? (
          <Text style={[styles.errorText, {color: palette.heart}]}>
            {t('community_upload_failed', {
              defaultValue: 'Upload failed. Tap Publish to retry.',
            })}
          </Text>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBtn: {
    minWidth: 72,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerBtnRight: {
    alignItems: 'flex-end',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  headerAction: {
    fontSize: 16,
  },
  saveText: {
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
  },
  pickerEmpty: {
    marginTop: 24,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 16,
    paddingVertical: 56,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  pickerTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  pickerSubtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
  selectedSection: {
    gap: 16,
  },
  thumbRow: {
    gap: 10,
  },
  thumbWrap: {
    width: 112,
    height: 112,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  thumbImg: {
    width: 112,
    height: 112,
  },
  removeBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addMoreBtn: {
    width: 112,
    height: 112,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionInput: {
    minHeight: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    lineHeight: 22,
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
  },
})
