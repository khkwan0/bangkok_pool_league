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
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

function profileUri(pic: string | null | undefined): string | null {
  if (!pic) return null
  if (pic.startsWith('http')) return pic
  return config.profileUrl + pic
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
  const [comments, setComments] = useState<GalleryComment[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(false)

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

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.sheet, {backgroundColor: palette.screen}]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
          <ActivityIndicator style={styles.loader} color={palette.text} />
        ) : (
          <FlatList
            ref={listRef}
            data={comments}
            keyExtractor={item => String(item.id)}
            keyboardShouldPersistTaps="handled"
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
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}>
          {sendError ? (
            <Text style={[styles.sendError, {color: palette.heart}]}>{t('community_comment_error')}</Text>
          ) : null}
          {userId ? (
            <View style={styles.composerRow}>
              <TextInput
                value={draft}
                onChangeText={value => {
                  setDraft(value.slice(0, GALLERY_COMMENT_MAX))
                  if (sendError) setSendError(false)
                }}
                placeholder={t('community_add_comment')}
                placeholderTextColor={palette.secondary}
                style={[styles.input, {color: palette.text}]}
                multiline
                maxLength={GALLERY_COMMENT_MAX}
                editable={!sending}
              />
              {sending ? (
                <ActivityIndicator color={palette.text} />
              ) : (
                <Pressable
                  accessibilityRole="button"
                  disabled={draft.trim().length === 0}
                  onPress={() => void send()}
                  hitSlop={8}>
                  <Text
                    style={[
                      styles.send,
                      {color: draft.trim().length > 0 ? palette.text : palette.secondary},
                    ]}>
                    {t('send')}
                  </Text>
                </Pressable>
              )}
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose()
                router.push('/Auth')
              }}>
              <Text style={[styles.signIn, {color: palette.text}]}>{t('community_sign_in_action')}</Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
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
  loader: {marginTop: 32},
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
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  composerRow: {flexDirection: 'row', alignItems: 'flex-end', gap: 12},
  input: {flex: 1, fontSize: 16, maxHeight: 96, paddingVertical: 8},
  send: {fontSize: 16, fontWeight: '600', paddingVertical: 8},
  sendError: {fontSize: 13, marginBottom: 4},
  signIn: {fontSize: 15, fontWeight: '600', paddingVertical: 12},
})
