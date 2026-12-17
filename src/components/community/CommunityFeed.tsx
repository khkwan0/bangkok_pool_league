import {CommentsSheet} from '@/components/community/CommentsSheet'
import {CommunityPost} from '@/components/community/CommunityPost'
import {Ionicons} from '@expo/vector-icons'
import {useFeedPalette} from '@/components/community/feedPalette'
import {useLeagueContext} from '@/context/LeagueContext'
import {useNetwork} from '@/hooks/useNetwork'
import {parseGalleryPage, type GalleryPost} from '@/lib/communityGallery'
import {reportGalleryViews} from '@/lib/reportGalleryViews'
import {leagueRequestHeaders} from '@/lib/leagueRequest'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {useFocusEffect, useRouter} from 'expo-router'
import {useCallback, useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

const COLUMN_MAX = 480
const VIEWABILITY_CONFIG = {itemVisiblePercentThreshold: 60}

type MediaAuth = {base: string; headers: Record<string, string>}

export default function CommunityFeed({
  postedBatch,
  tag,
}: {
  postedBatch?: string
  tag?: string
}) {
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
  const listRef = useRef<FlatList<GalleryPost>>(null)
  const postsRef = useRef<GalleryPost[]>([])
  const cursorRef = useRef<string | null>(null)
  const doneRef = useRef(false)
  const errorRef = useRef(false)
  const loadingRef = useRef(false)
  const genRef = useRef(0)
  const loadRef = useRef<(reset: boolean) => Promise<void>>(async () => {})
  const layoutHeight = useRef(0)
  const contentHeight = useRef(0)
  const [posts, setPosts] = useState<GalleryPost[]>([])
  const [initialLoading, setInitialLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(false)
  const [done, setDone] = useState(false)
  const [commentsBatchId, setCommentsBatchId] = useState<string | null>(null)
  const [media, setMedia] = useState<MediaAuth>({base: '', headers: {}})
  const onViewableItemsChanged = useRef(
    ({viewableItems}: {viewableItems: Array<{item?: GalleryPost; isViewable?: boolean}>}) => {
      const ids = viewableItems
        .filter(entry => entry.isViewable && entry.item?.batchId)
        .map(entry => entry.item!.batchId)
      if (ids.length === 0) return
      void reportGalleryViews(ids).then(counts => {
        const updates = Object.keys(counts)
        if (updates.length === 0) return
        setPosts(current => {
          let changed = false
          const next = current.map(post => {
            const count = counts[post.batchId]
            if (count == null || count === post.viewCount) return post
            changed = true
            return {...post, viewCount: count}
          })
          if (!changed) return current
          postsRef.current = next
          return next
        })
      })
    },
  ).current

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

  useEffect(() => {
    loadRef.current = async (reset: boolean) => {
      if (!reset && (loadingRef.current || doneRef.current || errorRef.current)) return
      const token = reset ? ++genRef.current : genRef.current
      if (reset) {
        doneRef.current = false
        errorRef.current = false
        setError(false)
        if (postsRef.current.length === 0) setInitialLoading(true)
        else setRefreshing(true)
      } else {
        setLoadingMore(true)
      }
      loadingRef.current = true
      try {
        const before = reset ? null : cursorRef.current
        const params = new URLSearchParams({limit: '8'})
        if (before) params.set('before', before)
        if (tag) params.set('tag', tag)
        const endpoint = `gallery?${params}`
        const json = await getRef.current(endpoint)
        if (token !== genRef.current) return
        const page = parseGalleryPage(json)
        if (!page) {
          errorRef.current = true
          setError(true)
          return
        }
        errorRef.current = false
        setError(false)
        setPosts(current => {
          const base = reset ? [] : current
          const seen = new Set(base.map(post => post.batchId))
          const next = base.concat(page.posts.filter(post => !seen.has(post.batchId)))
          postsRef.current = next
          return next
        })
        cursorRef.current = page.nextCursor
        const finished = !page.nextCursor || page.nextCursor === before || page.posts.length === 0
        doneRef.current = finished
        setDone(finished)
      } finally {
        if (token === genRef.current) {
          loadingRef.current = false
          setRefreshing(false)
          setLoadingMore(false)
          setInitialLoading(false)
        }
      }
    }
  })

  useEffect(() => {
    let cancelled = false
    void (async () => {
      if (postedBatch) {
        listRef.current?.scrollToOffset({offset: 0, animated: false})
      }
      await loadRef.current(true)
      if (cancelled) return
      if (!postedBatch) return
      requestAnimationFrame(() => {
        listRef.current?.scrollToOffset({offset: 0, animated: false})
      })
      if (postsRef.current.some(post => post.batchId === postedBatch)) return
      await new Promise(resolve => setTimeout(resolve, 800))
      if (cancelled) return
      await loadRef.current(true)
      listRef.current?.scrollToOffset({offset: 0, animated: false})
    })()
    return () => {
      cancelled = true
    }
  }, [postedBatch, tag])

  const patchPost = useCallback(
    (batchId: string, patch: (post: GalleryPost) => GalleryPost) => {
      setPosts(current => {
        const next = current.map(post => (post.batchId === batchId ? patch(post) : post))
        postsRef.current = next
        return next
      })
    },
    [],
  )

  const removePost = useCallback((batchId: string) => {
    setPosts(current => {
      const next = current.filter(post => post.batchId !== batchId)
      postsRef.current = next
      return next
    })
    setCommentsBatchId(current => (current === batchId ? null : current))
  }, [])

  const openComments = useCallback((batchId: string) => {
    setCommentsBatchId(batchId)
  }, [])

  function fillIfShort() {
    if (layoutHeight.current <= 0 || contentHeight.current <= 0) return
    if (contentHeight.current > layoutHeight.current + 240) return
    void loadRef.current(false)
  }

  const openPost = commentsBatchId
    ? posts.find(post => post.batchId === commentsBatchId) ?? null
    : null

  return (
    <View style={[styles.screen, {backgroundColor: palette.screen, paddingTop: insets.top}]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('back')}
            hitSlop={12}
            onPress={() => {
              if (router.canGoBack()) router.back()
              else router.replace('/(tabs)' as any)
            }}
            style={styles.backBtn}>
            <Ionicons name="chevron-back" size={26} color={palette.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create post"
            hitSlop={12}
            onPress={() => router.push('/community/create' as any)}>
            <Ionicons name="add" size={28} color={palette.text} />
          </Pressable>
        </View>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, {color: palette.text}]} numberOfLines={1}>
            {tag ? `#${tag}` : t('community')}
          </Text>
        </View>
        <View style={styles.headerRight} />
      </View>
      <FlatList
        ref={listRef}
        style={{flex: 1, width: '100%'}}
        data={posts}
        keyExtractor={item => item.batchId}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        viewabilityConfig={VIEWABILITY_CONFIG}
        onViewableItemsChanged={onViewableItemsChanged}
        onEndReachedThreshold={1.2}
        onEndReached={() => {
          if (postsRef.current.length === 0) return
          void loadRef.current(false)
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadRef.current(true)}
            tintColor={palette.text}
            colors={[palette.text]}
          />
        }
        onLayout={event => {
          layoutHeight.current = event.nativeEvent.layout.height
          fillIfShort()
        }}
        onContentSizeChange={(_width, height) => {
          contentHeight.current = height
          fillIfShort()
        }}
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 12) + 80,
          flexGrow: posts.length === 0 ? 1 : undefined,
          alignItems: posts.length === 0 ? 'stretch' : 'center',
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            {initialLoading ? (
              <ActivityIndicator color={palette.text} />
            ) : error ? (
              <>
                <Text style={[styles.emptyText, {color: palette.secondary}]}>
                  {t('community_error')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    errorRef.current = false
                    void loadRef.current(true)
                  }}>
                  <Text style={[styles.retry, {color: palette.text}]}>{t('community_retry')}</Text>
                </Pressable>
              </>
            ) : (
              <Text style={[styles.emptyText, {color: palette.secondary}]}>
                {tag ? t('community_tag_empty', {tag}) : t('community_empty')}
              </Text>
            )}
          </View>
        }
        ListFooterComponent={
          posts.length === 0 ? undefined : (
            <View style={styles.footer}>
              {loadingMore ? <ActivityIndicator color={palette.text} /> : null}
              {error ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    errorRef.current = false
                    void loadRef.current(false)
                  }}>
                  <Text style={[styles.retry, {color: palette.text}]}>{t('community_retry')}</Text>
                </Pressable>
              ) : null}
              {done && !error ? (
                <Text style={[styles.end, {color: palette.secondary}]}>{t('community_end')}</Text>
              ) : null}
            </View>
          )
        }
        renderItem={({item}) => (
          <CommunityPost
            post={item}
            width={column}
            media={media}
            userId={userId}
            onPatch={patchPost}
            onRemove={removePost}
            onOpenComments={openComments}
          />
        )}
      />
      {openPost ? (
        <CommentsSheet
          post={openPost}
          userId={userId}
          onClose={() => setCommentsBatchId(null)}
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  headerLeft: {
    width: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    marginLeft: -5,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: {
    width: 84,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  empty: {
    flex: 1,
    minHeight: 280,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  emptyText: {fontSize: 15, textAlign: 'center', lineHeight: 21},
  retry: {fontSize: 15, fontWeight: '600'},
  footer: {alignItems: 'center', paddingVertical: 20, gap: 8},
  end: {fontSize: 13},
})
