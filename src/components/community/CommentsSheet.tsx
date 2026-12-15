import {useFeedPalette} from '@/components/community/feedPalette'
import config from '@/config'
import {useNetwork} from '@/hooks/useNetwork'
import {
  formatSharedAt,
  GALLERY_COMMENT_MAX,
  normalizeComment,
  type GalleryComment,
  type GalleryPost,
} from '@/lib/communityGallery'
import {Image} from 'expo-image'
import {router} from 'expo-router'
import {useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardEvent,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

const SEND_COLOR = '#0A84FF'

function profileUri(pic: string | null | undefined): string | null {
  if (!pic) return null
  if (pic.startsWith('http')) return pic
  return config.profileUrl + pic
}

function keyboardHeight(event: KeyboardEvent): number {
  const height = event.endCoordinates.height
  return Number.isFinite(height) ? Math.max(0, height) : 0
}

export function CommentsSheet({
  post,
  userId,
  onClose,
  onPatch,
}: {
  post: GalleryPost
  userId: number | null
  onClose: () => void
  onPatch: (batchId: string, patch: (post: GalleryPost) => GalleryPost) => void
}) {
  const {t, i18n} = useTranslation()
  const palette = useFeedPalette()
  const insets = useSafeAreaInsets()
  const {Get, Post, Delete} = useNetwork()
  const getRef = useRef(Get)
  getRef.current = Get
  const listRef = useRef<FlatList<GalleryComment>>(null)
  const keyboardInsetRef = useRef(0)
  const [comments, setComments] = useState<GalleryComment[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(false)
  const [keyboardInset, setKeyboardInset] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setFailed(false)
    void getRef.current(`gallery/${encodeURIComponent(post.batchId)}/comments`).then(json => {
      if (cancelled) return
      const rows: unknown[] | null = Array.isArray(json?.data) ? json.data : null
      if (json?.status !== 'ok' || !rows) {
        setFailed(true)
        setLoading(false)
        return
      }
      const next = rows
        .map(item => normalizeComment(item))
        .filter((item): item is GalleryComment => item != null)
      setComments(next)
      setLoading(false)
      requestAnimationFrame(() => listRef.current?.scrollToEnd({animated: false}))
    })
    return () => {
      cancelled = true
    }
  }, [post.batchId])

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const frameEvent = Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : null

    const apply = (event: KeyboardEvent) => {
      // Page sheets and Android modals do not shrink for the keyboard, so
      // KeyboardAvoidingView leaves the field underneath it.
      const next = keyboardHeight(event)
      const opening = next > keyboardInsetRef.current + 1
      keyboardInsetRef.current = next
      setKeyboardInset(next)
      if (!opening) return
      requestAnimationFrame(() => listRef.current?.scrollToEnd({animated: true}))
    }
    const showSub = Keyboard.addListener(showEvent, apply)
    const frameSub = frameEvent ? Keyboard.addListener(frameEvent, apply) : null
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardInsetRef.current = 0
      setKeyboardInset(0)
    })
    return () => {
      showSub.remove()
      frameSub?.remove()
      hideSub.remove()
    }
  }, [])

  async function send() {
    const text = draft.trim()
    if (!text || sending || !userId) return
    setSending(true)
    setSendError(false)
    const json = await Post(`gallery/${encodeURIComponent(post.batchId)}/comments`, {body: text})
    const created = normalizeComment(json?.data)
    if (json?.status !== 'ok' || !created) {
      setSending(false)
      setSendError(true)
      if (json?.error === 'unauthorized') {
        onClose()
        router.push('/Auth')
      }
      return
    }
    const next = [...comments, created]
    setComments(next)
    setDraft('')
    setSending(false)
    onPatch(post.batchId, current => ({
      ...current,
      commentCount: current.commentCount + 1,
      previewComments: next.slice(-2),
    }))
    requestAnimationFrame(() => listRef.current?.scrollToEnd({animated: true}))
  }

  async function remove(comment: GalleryComment) {
    const json = await Delete(`gallery/comments/${comment.id}`)
    if (json?.status !== 'ok') {
      Alert.alert(t('community_comment_error'))
      return
    }
    const next = comments.filter(item => item.id !== comment.id)
    setComments(next)
    onPatch(post.batchId, current => ({
      ...current,
      commentCount: Math.max(0, current.commentCount - 1),
      previewComments: next.slice(-2),
    }))
  }

  const atLimit = draft.length >= GALLERY_COMMENT_MAX
  const canSend = draft.trim().length > 0 && !sending
  const fieldColor = palette.dark ? '#1C1C1C' : '#F3F3F3'
  const composerPad = keyboardInset > 0 ? 10 : Math.max(insets.bottom, 12)

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <View
        style={[
          styles.sheet,
          {backgroundColor: palette.screen, paddingBottom: keyboardInset},
        ]}>
        <View style={[styles.header, {borderBottomColor: palette.hairline}]}>
          <View style={styles.headerSide} />
          <Text style={[styles.title, {color: palette.text}]}>{t('community_comments')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={styles.headerSide}
            hitSlop={8}>
            <Text style={[styles.close, {color: palette.text}]}>{t('close')}</Text>
          </Pressable>
        </View>
        {loading ? (
          <View style={styles.loader}>
            <ActivityIndicator color={palette.text} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            style={styles.listFlex}
            data={comments}
            keyExtractor={item => String(item.id)}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            contentContainerStyle={comments.length === 0 ? styles.emptyList : styles.list}
            ListEmptyComponent={
              <Text style={[styles.empty, {color: palette.secondary}]}>
                {failed ? t('community_comment_error') : t('community_no_comments')}
              </Text>
            }
            renderItem={({item}) => {
              const name = item.nickname || t('community_player')
              const uri = profileUri(item.profilePicture)
              return (
                <View style={styles.row}>
                  {uri ? (
                    <Image
                      source={{uri}}
                      style={styles.avatar}
                      contentFit="cover"
                      transition={0}
                    />
                  ) : (
                    <View style={[styles.avatar, {backgroundColor: palette.hairline}]}>
                      <Text style={{color: palette.text, fontWeight: '600'}}>
                        {name.trim().charAt(0).toUpperCase() || '?'}
                      </Text>
                    </View>
                  )}
                  <View style={styles.rowBody}>
                    <Text style={[styles.meta, {color: palette.secondary}]}>
                      <Text style={[styles.name, {color: palette.text}]}>{name}</Text>
                      {'  '}
                      {formatSharedAt(item.createdAt, i18n.language, t('community_just_now'))}
                    </Text>
                    <Text style={[styles.body, {color: palette.text}]}>{item.body}</Text>
                    {item.canDelete ? (
                      <Pressable accessibilityRole="button" onPress={() => void remove(item)}>
                        <Text style={[styles.delete, {color: palette.secondary}]}>{t('delete')}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              )
            }}
          />
        )}
        <View
          style={[
            styles.composer,
            {
              borderTopColor: palette.hairline,
              backgroundColor: palette.screen,
              paddingBottom: composerPad,
            },
          ]}>
          {sendError ? (
            <Text style={[styles.sendError, {color: palette.heart}]}>{t('community_comment_error')}</Text>
          ) : null}
          {userId ? (
            <View style={styles.composerBody}>
              <View style={styles.composerRow}>
                <TextInput
                  value={draft}
                  onChangeText={value => {
                    setDraft(value.slice(0, GALLERY_COMMENT_MAX))
                    if (sendError) setSendError(false)
                  }}
                  onFocus={() => {
                    requestAnimationFrame(() => listRef.current?.scrollToEnd({animated: true}))
                  }}
                  placeholder={t('community_add_comment')}
                  placeholderTextColor={palette.secondary}
                  style={[styles.input, {color: palette.text, backgroundColor: fieldColor}]}
                  multiline
                  maxLength={GALLERY_COMMENT_MAX}
                  editable={!sending}
                  textAlignVertical="top"
                  scrollEnabled
                />
                {sending ? (
                  <ActivityIndicator color={palette.text} style={styles.sendSpinner} />
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{disabled: !canSend}}
                    disabled={!canSend}
                    onPress={() => void send()}
                    hitSlop={8}
                    style={({pressed}) => [styles.sendHit, {opacity: pressed && canSend ? 0.6 : 1}]}>
                    <Text style={[styles.send, {color: canSend ? SEND_COLOR : palette.secondary}]}>
                      {t('send')}
                    </Text>
                  </Pressable>
                )}
              </View>
              <Text
                style={[styles.count, {color: atLimit ? palette.heart : palette.secondary}]}
                accessibilityLiveRegion="polite">
                {`${draft.length} / ${GALLERY_COMMENT_MAX}`}
              </Text>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose()
                router.push('/Auth')
              }}
              style={[styles.signInHit, {backgroundColor: fieldColor}]}>
              <Text style={[styles.signIn, {color: palette.text}]}>{t('community_sign_in_action')}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  sheet: {flex: 1},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 8,
  },
  headerSide: {width: 72, alignItems: 'flex-end'},
  title: {flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600'},
  close: {fontSize: 16},
  loader: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  listFlex: {flex: 1},
  list: {paddingVertical: 12, paddingHorizontal: 16},
  emptyList: {flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  empty: {fontSize: 15, textAlign: 'center'},
  row: {flexDirection: 'row', gap: 10, marginBottom: 16},
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {flex: 1, gap: 2},
  meta: {fontSize: 12},
  name: {fontSize: 14, fontWeight: '600'},
  body: {fontSize: 15, lineHeight: 20},
  delete: {fontSize: 12, marginTop: 2},
  composer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  composerBody: {gap: 6},
  composerRow: {flexDirection: 'row', alignItems: 'flex-end', gap: 8},
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: 16,
    lineHeight: 21,
  },
  count: {fontSize: 12, fontVariant: ['tabular-nums'], paddingLeft: 14},
  sendHit: {minHeight: 44, justifyContent: 'center', paddingHorizontal: 6},
  sendSpinner: {minHeight: 44, minWidth: 44},
  send: {fontSize: 16, fontWeight: '600'},
  sendError: {fontSize: 13, marginBottom: 8, paddingHorizontal: 4},
  signInHit: {borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12},
  signIn: {fontSize: 15, fontWeight: '600', textAlign: 'center'},
})
