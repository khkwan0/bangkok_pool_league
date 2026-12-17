import {CommentsSheet} from '@/components/community/CommentsSheet'
import {CommunityPost} from '@/components/community/CommunityPost'
import {useFeedPalette} from '@/components/community/feedPalette'
import {useLeagueContext} from '@/context/LeagueContext'
import {useNetwork} from '@/hooks/useNetwork'
import {parseGalleryPage, type GalleryPost} from '@/lib/communityGallery'
import {reportGalleryViews} from '@/lib/reportGalleryViews'
import {leagueRequestHeaders} from '@/lib/leagueRequest'
import {Ionicons} from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {useFocusEffect, useLocalSearchParams, useRouter} from 'expo-router'
import {useCallback, useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

const COLUMN_MAX = 480

type MediaAuth = {base: string; headers: Record<string, string>}

export default function CommunityPostScreen() {
  const {batchId} = useLocalSearchParams<{batchId?: string}>()
  const id = (Array.isArray(batchId) ? batchId[0] : batchId) || ''
  const {t} = useTranslation()
  const router = useRouter()
  const palette = useFeedPalette()
  const insets = useSafeAreaInsets()
  const {width: windowWidth} = useWindowDimensions()
  const column = Math.min(windowWidth, COLUMN_MAX)
  const {state, apiUrl} = useLeagueContext()
  const {Get} = useNetwork()
  const getRef = useRef(Get)
  getRef.current = Get
  const userId = state.user?.id ? Number(state.user.id) : null
  const [post, setPost] = useState<GalleryPost | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const loadedRef = useRef(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [media, setMedia] = useState<MediaAuth>({base: '', headers: {}})

  const leave = useCallback(() => {
    if (router.canGoBack()) {
      router.back()
      return
    }
    router.replace('/(tabs)' as any)
  }, [router])

  useFocusEffect(
    useCallback(() => {
      let cancelled = false
      void (async () => {
        let base = (apiUrl || '').replace(/\/$/, '')
        try {
          const saved = await AsyncStorage.getItem('api_url')
          if (saved?.trim()) base = saved.replace(/\/$/, '')
        } catch {
          // Keep the league context URL.
        }
        const token = await AsyncStorage.getItem('jwt')
        if (cancelled) return
        const headers: Record<string, string> = {...leagueRequestHeaders()}
        if (token) headers.Authorization = `Bearer ${token}`
        setMedia({base, headers})
      })()
      return () => {
        cancelled = true
      }
    }, [apiUrl]),
  )

  useFocusEffect(
    useCallback(() => {
      if (!id) {
        setMissing(true)
        setLoading(false)
        return
      }
      let cancelled = false
      if (!loadedRef.current) setLoading(true)
      void (async () => {
        const json = await getRef.current(
          `gallery?batch=${encodeURIComponent(id)}&limit=1`,
        )
        if (cancelled) return
        const page = parseGalleryPage(json)
        const found = page?.posts.find(item => item.batchId === id) ?? null
        loadedRef.current = true
        setPost(found)
        setMissing(!found)
        setLoading(false)
      })()
      return () => {
        cancelled = true
      }
    }, [id]),
  )

  useEffect(() => {
    if (!post) return
    const batchId = post.batchId
    void reportGalleryViews([batchId]).then(counts => {
      const count = counts[batchId]
      if (count == null) return
      setPost(current =>
        current && current.batchId === batchId && current.viewCount !== count
          ? {...current, viewCount: count}
          : current,
      )
    })
  }, [post?.batchId])

  const patchPost = useCallback(
    (_batchId: string, patch: (current: GalleryPost) => GalleryPost) => {
      setPost(current => (current ? patch(current) : current))
    },
    [],
  )

  return (
    <View style={[styles.screen, {backgroundColor: palette.screen, paddingTop: insets.top}]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          hitSlop={12}
          onPress={leave}
          style={styles.backBtn}>
          <Ionicons name="chevron-back" size={26} color={palette.text} />
        </Pressable>
        <Text style={[styles.headerTitle, {color: palette.text}]} numberOfLines={1}>
          {t('community_post')}
        </Text>
        <View style={styles.headerSpacer} />
      </View>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.text} />
        </View>
      ) : missing || !post ? (
        <View style={styles.center}>
          <Text style={[styles.missing, {color: palette.secondary}]}>
            {t('community_post_unavailable')}
          </Text>
        </View>
      ) : (
        <ScrollView
          style={{flex: 1, width: '100%'}}
          contentContainerStyle={{
            alignItems: 'center',
            paddingBottom: Math.max(insets.bottom, 12) + 24,
          }}>
          <CommunityPost
            post={post}
            width={column}
            media={media}
            userId={userId}
            onPatch={patchPost}
            onRemove={leave}
            onOpenComments={() => setCommentsOpen(true)}
          />
        </ScrollView>
      )}
      {commentsOpen && post ? (
        <CommentsSheet
          post={post}
          userId={userId}
          onClose={() => setCommentsOpen(false)}
          onPatch={patchPost}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  header: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
  },
  headerSpacer: {width: 44},
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  missing: {fontSize: 15, textAlign: 'center', lineHeight: 21},
})
