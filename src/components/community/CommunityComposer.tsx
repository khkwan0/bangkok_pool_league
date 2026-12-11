import {useFeedPalette} from '@/components/community/feedPalette'
import config from '@/config'
import {useLeagueContext} from '@/context/LeagueContext'
import {
  newShareBatchId,
  saveShareCaption,
  uploadSharedMedia,
  type SharedUploadItem,
} from '@/lib/uploadSharedMedia'
import MCI from '@expo/vector-icons/MaterialCommunityIcons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {Image} from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import {router} from 'expo-router'
import {useVideoPlayer, VideoView} from 'expo-video'
import {useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'

const CAPTION_MAX = 2200
const MEDIA_CAP = 10
const THUMB = 72

type DraftMedia = SharedUploadItem & {key: string}

function isVideoAsset(asset: ImagePicker.ImagePickerAsset): boolean {
  if (asset.type === 'video') return true
  if (asset.mimeType?.startsWith('video/')) return true
  const name = (asset.fileName ?? asset.uri).toLowerCase()
  return /\.(mp4|mov|m4v|webm|3gp|3gpp)(\?|#|$)/i.test(name)
}

function profileUri(pic: string | null | undefined): string | null {
  if (!pic) return null
  if (pic.startsWith('http')) return pic
  return config.profileUrl + pic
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

export function CommunityComposer({
  width,
  onPosted,
  onCaptionFocus,
}: {
  width: number
  onPosted: (batchId: string) => void
  onCaptionFocus?: () => void
}) {
  const {t} = useTranslation()
  const palette = useFeedPalette()
  const {state} = useLeagueContext()
  const user = state.user
  const name =
    user?.nickname ||
    [user?.firstname || user?.first_name, user?.lastname || user?.last_name]
      .filter(Boolean)
      .join(' ') ||
    t('community_player')
  const [caption, setCaption] = useState('')
  const [items, setItems] = useState<DraftMedia[]>([])
  const [posting, setPosting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const batchRef = useRef<string | null>(null)
  const uploadedRef = useRef<Set<string>>(new Set())
  const postingRef = useRef(false)
  const pic = profileUri(user?.profile_picture)
  const letter = name.trim().charAt(0).toUpperCase() || '?'

  function promptSignIn() {
    Alert.alert(t('community_sign_in_post'), undefined, [
      {text: t('cancel'), style: 'cancel'},
      {text: t('login'), onPress: () => router.push('/Auth')},
    ])
  }

  function resetBatchIfEmpty(next: DraftMedia[]) {
    if (next.length > 0) return
    batchRef.current = null
    uploadedRef.current = new Set()
  }

  async function pickMedia() {
    if (postingRef.current || items.length >= MEDIA_CAP) return
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      Alert.alert(t('forums_image_permission_title'), t('community_media_permission_body'))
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
        if (!asset.uri || seen.has(asset.uri) || current.length + added.length >= MEDIA_CAP) {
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

  function removeItem(key: string) {
    if (postingRef.current) return
    setItems(current => {
      const next = current.filter(item => item.key !== key)
      const removed = current.find(item => item.key === key)
      if (removed) uploadedRef.current.delete(removed.contentUri)
      resetBatchIfEmpty(next)
      return next
    })
  }

  async function publish() {
    if (postingRef.current || items.length === 0) return
    const token = await AsyncStorage.getItem('jwt')
    if (!token) {
      promptSignIn()
      return
    }
    postingRef.current = true
    setPosting(true)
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
        const saved = await saveShareCaption(batchId, text, token)
        if (!saved) {
          setFailed(true)
          return
        }
      }
      setCaption('')
      setItems([])
      batchRef.current = null
      uploadedRef.current = new Set()
      onPosted(batchId)
    } catch {
      setFailed(true)
    } finally {
      postingRef.current = false
      setPosting(false)
    }
  }

  const canPost = items.length > 0 && !posting

  return (
    <View
      style={[
        styles.wrap,
        {
          width,
          backgroundColor: palette.screen,
          borderBottomColor: palette.hairline,
        },
      ]}>
      <View style={styles.row}>
        {pic && !avatarFailed ? (
          <Image
            source={{uri: pic}}
            style={styles.avatar}
            contentFit="cover"
            onError={() => setAvatarFailed(true)}
          />
        ) : (
          <View style={[styles.avatar, styles.letter, {backgroundColor: palette.hairline}]}>
            <Text style={[styles.letterText, {color: palette.text}]}>{letter}</Text>
          </View>
        )}
        <TextInput
          value={caption}
          onChangeText={value => {
            setFailed(false)
            setCaption(value.slice(0, CAPTION_MAX))
          }}
          placeholder={t('community_compose_caption')}
          placeholderTextColor={palette.secondary}
          multiline
          editable={!posting}
          maxLength={CAPTION_MAX}
          textAlignVertical="top"
          onFocus={onCaptionFocus}
          style={[styles.caption, {color: palette.text}]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={posting ? t('community_posting') : t('community_post')}
          disabled={!canPost}
          onPress={() => void publish()}
          hitSlop={8}
          style={styles.post}>
          {posting ? (
            <ActivityIndicator color={palette.text} />
          ) : (
            <Text
              style={[
                styles.postLabel,
                {color: canPost ? palette.text : palette.secondary},
              ]}>
              {t('community_post')}
            </Text>
          )}
        </Pressable>
      </View>
      {items.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.thumbs}>
          {items.map(item => (
            <View key={item.key} style={styles.thumb}>
              {item.contentType === 'image' ? (
                <Image
                  source={{uri: item.contentUri}}
                  style={styles.thumbMedia}
                  contentFit="cover"
                />
              ) : (
                <>
                  <LocalVideo uri={item.contentUri} size={THUMB} />
                  <View pointerEvents="none" style={styles.play}>
                    <MCI name="play" size={18} color="#fff" />
                  </View>
                </>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('community_remove_media')}
                disabled={posting}
                onPress={() => removeItem(item.key)}
                hitSlop={6}
                style={styles.remove}>
                <MCI name="close" size={14} color="#fff" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('community_add_media')}
        disabled={posting || items.length >= MEDIA_CAP}
        onPress={() => void pickMedia()}
        style={[styles.add, (posting || items.length >= MEDIA_CAP) && styles.addDisabled]}>
        <MCI name="image-plus-outline" size={22} color={palette.icon} />
        <Text style={[styles.addLabel, {color: palette.text}]}>{t('community_add_media')}</Text>
      </Pressable>
      {failed ? (
        <Text style={[styles.error, {color: palette.heart}]}>{t('community_post_failed')}</Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 10,
  },
  row: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  avatar: {width: 36, height: 36, borderRadius: 18},
  letter: {alignItems: 'center', justifyContent: 'center'},
  letterText: {fontSize: 15, fontWeight: '600'},
  caption: {
    flex: 1,
    minHeight: 36,
    maxHeight: 120,
    fontSize: 16,
    lineHeight: 22,
    paddingTop: 6,
    paddingBottom: 6,
  },
  post: {minWidth: 44, minHeight: 36, alignItems: 'center', justifyContent: 'center'},
  postLabel: {fontSize: 16, fontWeight: '700'},
  thumbs: {gap: 8, paddingRight: 4},
  thumb: {width: THUMB, height: THUMB, backgroundColor: '#111'},
  thumbMedia: {width: THUMB, height: THUMB},
  play: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  add: {flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start'},
  addDisabled: {opacity: 0.4},
  addLabel: {fontSize: 15},
  error: {fontSize: 13, lineHeight: 18},
})
