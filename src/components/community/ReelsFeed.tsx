import {CommentsSheet} from '@/components/community/CommentsSheet'
import {ReelItem, type MediaAuth, type ReelEntry} from '@/components/community/ReelItem'
import {useLeagueContext} from '@/context/LeagueContext'
import {useNetwork} from '@/hooks/useNetwork'
import {parseGalleryPage, type GalleryPost} from '@/lib/communityGallery'
import {reportGalleryViews} from '@/lib/reportGalleryViews'
import {leagueRequestHeaders} from '@/lib/leagueRequest'
import {Ionicons} from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {useFocusEffect, useRouter} from 'expo-router'
import {StatusBar} from 'expo-status-bar'
import {useCallback, useEffect, useMemo, useRef, useState, type ComponentProps} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 60,
}

function extractReels(posts: GalleryPost[]): ReelEntry[] {
  const entries: ReelEntry[] = []
  for (const post of posts) {
    for (const mediaItem of post.items) {
      if (mediaItem.kind === 'video') {
        entries.push({
          key: `${post.batchId}:${mediaItem.id}`,
          post,
          mediaItem,
        })
      }
    }
  }
  return entries
}

export default function ReelsFeed() {
  const {t} = useTranslation()
  const router = useRouter()
  const [isFocused, setIsFocused] = useState(true)
  const insets = useSafeAreaInsets()
  const {width: windowWidth, height: windowHeight} = useWindowDimensions()
  const {state, apiUrl} = useLeagueContext()
  const {Get} = useNetwork()
  const getRef = useRef(Get)

  useEffect(() => {
    getRef.current = Get
  }, [Get])

  const userId = state.user?.id ? Number(state.user.id) : null
  const [pageHeight, setPageHeight] = useState(windowHeight)
  const [posts, setPosts] = useState<GalleryPost[]>([])
  const [initialLoading, setInitialLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [muted, setMuted] = useState(true)
  const [commentsBatchId, setCommentsBatchId] = useState<string | null>(null)
  const [mediaAuth, setMediaAuth] = useState<MediaAuth>({base: '', headers: {}})

  const postsRef = useRef<GalleryPost[]>([])
  const cursorRef = useRef<string | null>(null)
  const doneRef = useRef(false)
  const errorRef = useRef(false)
  const loadingRef = useRef(false)
  const genRef = useRef(0)
  const loadRef = useRef<(reset: boolean) => Promise<void>>(async () => {})

  const bottomTabInset = Math.max(insets.bottom - 18, 12) + 64

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true)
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
        setMediaAuth({base, headers})
      })()
      return () => {
        cancelled = true
        setIsFocused(false)
      }
    }, [apiUrl]),
  )

  useEffect(() => {
    loadRef.current = async (reset: boolean) => {
      if (!reset && (loadingRef.current || doneRef.current || errorRef.current)) return
      const token = reset ? ++genRef.current : genRef.current
      if (reset) {
        doneRef.current = false
        errorRef.current = false
        setError(false)
        if (postsRef.current.length === 0) setInitialLoading(true)
      } else {
        setLoadingMore(true)
      }
      loadingRef.current = true

      try {
        let localPosts = reset ? [] : postsRef.current
        let before = reset ? null : cursorRef.current
        let pagesFetched = 0
        let videosFoundInBatch = 0

        // Fetch until we find video items or exhaust a small page budget.
        while (pagesFetched < 4) {
          const endpoint = before
            ? `gallery?limit=12&before=${encodeURIComponent(before)}`
            : 'gallery?limit=12'
          const json = await getRef.current(endpoint)
          if (token !== genRef.current) return
          const page = parseGalleryPage(json)
          if (!page) {
            errorRef.current = true
            setError(true)
            return
          }

          const seen = new Set(localPosts.map(p => p.batchId))
          const added = page.posts.filter(p => !seen.has(p.batchId))
          localPosts = localPosts.concat(added)
          videosFoundInBatch += extractReels(added).length
          before = page.nextCursor
          pagesFetched += 1

          const finished =
            !page.nextCursor || page.nextCursor === cursorRef.current || page.posts.length === 0
          cursorRef.current = page.nextCursor
          if (finished) {
            doneRef.current = true
            break
          }
          if (videosFoundInBatch >= 3) break
        }

        errorRef.current = false
        setError(false)
        postsRef.current = localPosts
        setPosts(localPosts)
        if (reset) setActiveIndex(0)
      } catch {
        if (token !== genRef.current) return
        errorRef.current = true
        setError(true)
      } finally {
        if (token === genRef.current) {
          loadingRef.current = false
          setInitialLoading(false)
          setLoadingMore(false)
        }
      }
    }
  }, [])

  useEffect(() => {
    void loadRef.current(true)
  }, [])

  const reels = useMemo(() => extractReels(posts), [posts])

  useEffect(() => {
    if (reels.length > 0 && activeIndex >= reels.length - 2 && !doneRef.current) {
      void loadRef.current(false)
    }
  }, [activeIndex, reels.length])

  const patchPost = useCallback(
    (batchId: string, patch: (post: GalleryPost) => GalleryPost) => {
      setPosts(current => {
        const next = current.map(p => (p.batchId === batchId ? patch(p) : p))
        postsRef.current = next
        return next
      })
    },
    [],
  )

  useEffect(() => {
    const reel = reels[activeIndex]
    if (!reel) return
    const batchId = reel.post.batchId
    void reportGalleryViews([batchId]).then(counts => {
      const count = counts[batchId]
      if (count == null) return
      patchPost(batchId, current =>
        current.viewCount === count ? current : {...current, viewCount: count},
      )
    })
  }, [activeIndex, patchPost, reels])

  const removePost = useCallback((batchId: string) => {
    setPosts(current => {
      const next = current.filter(p => p.batchId !== batchId)
      postsRef.current = next
      return next
    })
  }, [])

  const toggleMute = useCallback(() => {
    setMuted(prev => !prev)
  }, [])

  const onViewableItemsChanged = useCallback(
    ({
      viewableItems,
    }: Parameters<
      NonNullable<ComponentProps<typeof FlatList<ReelEntry>>['onViewableItemsChanged']>
    >[0]) => {
      const firstVisible = viewableItems.find(v => v.isViewable && v.index != null)
      if (firstVisible?.index != null) {
        setActiveIndex(firstVisible.index)
      }
    },
    [],
  )

  const commentPost = useMemo(
    () => (commentsBatchId ? posts.find(p => p.batchId === commentsBatchId) ?? null : null),
    [commentsBatchId, posts],
  )

  return (
    <View
      style={styles.root}
      onLayout={e => {
        const h = e.nativeEvent.layout.height
        if (h > 0 && Math.abs(h - pageHeight) > 1) {
          setPageHeight(h)
        }
      }}>
      <StatusBar style="light" />

      {initialLoading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color="#FFFFFF" />
        </View>
      ) : error && reels.length === 0 ? (
        <View style={styles.centerState}>
          <Ionicons name="cloud-offline-outline" size={42} color="rgba(255,255,255,0.6)" />
          <Text style={styles.stateText}>{t('community_error')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void loadRef.current(true)}
            style={styles.retryButton}>
            <Text style={styles.retryText}>{t('community_retry')}</Text>
          </Pressable>
        </View>
      ) : reels.length === 0 ? (
        <View style={styles.centerState}>
          <Ionicons name="videocam-outline" size={44} color="rgba(255,255,255,0.6)" />
          <Text style={styles.stateText}>{t('community_empty')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/community/create')}
            style={styles.retryButton}>
            <Text style={styles.retryText}>{t('community_add_media')}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={reels}
          keyExtractor={item => item.key}
          renderItem={({item, index}) => (
            <ReelItem
              reel={item}
              width={windowWidth}
              height={pageHeight}
              active={isFocused && index === activeIndex && !commentsBatchId}
              muted={muted}
              onToggleMute={toggleMute}
              mediaAuth={mediaAuth}
              userId={userId}
              bottomTabInset={bottomTabInset}
              onPatch={patchPost}
              onRemove={removePost}
              onOpenComments={setCommentsBatchId}
            />
          )}
          pagingEnabled
          snapToInterval={pageHeight}
          snapToAlignment="start"
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          disableIntervalMomentum
          getItemLayout={(_, index) => ({
            length: pageHeight,
            offset: pageHeight * index,
            index,
          })}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY_CONFIG}
          windowSize={3}
          maxToRenderPerBatch={2}
          initialNumToRender={1}
          removeClippedSubviews={Platform.OS === 'android'}
          ListFooterComponent={
            loadingMore ? (
              <View style={[styles.footerLoader, {height: 60}]}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : undefined
          }
        />
      )}

      {commentPost ? (
        <CommentsSheet
          post={commentPost}
          userId={userId}
          onClose={() => setCommentsBatchId(null)}
          onPatch={patchPost}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 14,
  },
  stateText: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 15,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  footerLoader: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
})
