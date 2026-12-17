import {CaptionText} from '@/components/community/CaptionText'
import {useFeedPalette} from '@/components/community/feedPalette'
import config from '@/config'
import {useNetwork} from '@/hooks/useNetwork'
import {
  applyReactionToggle,
  formatMediaDuration,
  formatSharedAt,
  frameRatio,
  GALLERY_HEART,
  GALLERY_REACTIONS,
  isGalleryReaction,
  type GalleryMedia,
  type GalleryPost,
  type GalleryReaction,
} from '@/lib/communityGallery'
import MCI from '@expo/vector-icons/MaterialCommunityIcons'
import {Image} from 'expo-image'
import {router} from 'expo-router'
import {useEvent} from 'expo'
import {createVideoPlayer, useVideoPlayer, VideoView, type VideoThumbnail} from 'expo-video'
import {memo, useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  Alert,
  Animated,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import {Gesture, GestureDetector, GestureHandlerRootView} from 'react-native-gesture-handler'
import Reanimated, {
  clamp,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

const MIN_SCALE = 1
const MAX_SCALE = 4

type MediaAuth = {
  base: string
  headers: Record<string, string>
}

type Props = {
  post: GalleryPost
  width: number
  media: MediaAuth
  userId: number | null
  onPatch: (batchId: string, patch: (post: GalleryPost) => GalleryPost) => void
  onRemove: (batchId: string) => void
  onOpenComments: (batchId: string) => void
}

function profileUri(pic: string | null | undefined): string | null {
  if (!pic) return null
  if (pic.startsWith('http')) return pic
  return config.profileUrl + pic
}

function readReactions(raw: unknown): GalleryReaction[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap(item => {
    if (!item || typeof item !== 'object') return []
    const row = item as Record<string, unknown>
    if (typeof row.emoji !== 'string' || !isGalleryReaction(row.emoji)) return []
    const count = Number(row.count)
    if (!Number.isFinite(count) || count <= 0) return []
    return [{emoji: row.emoji, count, mine: Boolean(row.mine)}]
  })
}

function promptSignIn(message: string, cancel: string, login: string) {
  Alert.alert(message, undefined, [
    {text: cancel, style: 'cancel'},
    {text: login, onPress: () => router.push('/Auth')},
  ])
}

function Avatar({
  name,
  pic,
  size,
  onPress,
}: {
  name: string
  pic: string | null
  size: number
  onPress?: () => void
}) {
  const palette = useFeedPalette()
  const [failed, setFailed] = useState(false)
  const uri = profileUri(pic)
  const letter = name.trim().charAt(0).toUpperCase() || '?'
  const body =
    uri && !failed ? (
      <Image
        source={{uri}}
        style={{width: size, height: size, borderRadius: size / 2}}
        contentFit="cover"
        transition={0}
        onError={() => setFailed(true)}
      />
    ) : (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: palette.hairline,
        }}>
        <Text style={{color: palette.text, fontSize: size * 0.4, fontWeight: '600'}}>
          {letter}
        </Text>
      </View>
    )
  if (!onPress) return body
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {body}
    </Pressable>
  )
}

const MEDIA_INSET = 12
const GRID_GAP = 3
const GRID_CAP = 6

const firstFrames = new Map<number, Promise<VideoThumbnail | null>>()

function firstVideoFrame(
  id: number,
  uri: string,
  headers: Record<string, string>,
): Promise<VideoThumbnail | null> {
  const existing = firstFrames.get(id)
  if (existing) return existing
  const pending = new Promise<VideoThumbnail | null>(resolve => {
    const player = createVideoPlayer({uri, headers})
    player.muted = true
    let settled = false
    let started = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let subscription: {remove: () => void} | null = null
    const finish = (frame: VideoThumbnail | null) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      subscription?.remove()
      try {
        player.release()
      } catch {
        // The player can already be gone if the screen unmounted mid-load.
      }
      resolve(frame)
    }
    const take = () => {
      if (started || settled) return
      started = true
      void player
        .generateThumbnailsAsync(0, {maxWidth: 720, maxHeight: 720})
        .then(frames => finish(frames[0] ?? null))
        .catch(() => finish(null))
    }
    subscription = player.addListener('statusChange', ({status}) => {
      if (status === 'error') finish(null)
      else if (status === 'readyToPlay') take()
    })
    if (!settled) {
      timer = setTimeout(() => finish(null), 20000)
      if (player.status === 'error') finish(null)
      else if (player.status === 'readyToPlay') take()
    }
  })
  firstFrames.set(id, pending)
  void pending.then(frame => {
    if (!frame) firstFrames.delete(id)
  })
  return pending
}

function VideoFirstFrame({
  id,
  uri,
  headers,
  width,
  height,
  contentFit,
}: {
  id: number
  uri: string
  headers: Record<string, string>
  width: number
  height: number
  contentFit: 'cover' | 'contain'
}) {
  const [frame, setFrame] = useState<VideoThumbnail | null>(null)

  useEffect(() => {
    let cancelled = false
    void firstVideoFrame(id, uri, headers).then(next => {
      if (!cancelled) setFrame(next)
    })
    return () => {
      cancelled = true
    }
  }, [id, uri, headers])

  if (!frame) return null
  return (
    <Image
      source={frame}
      style={{position: 'absolute', width, height}}
      contentFit={contentFit}
      transition={0}
    />
  )
}

function gridShape(total: number): {shown: number; hidden: number; columns: number} {
  const shown = Math.min(total, GRID_CAP)
  const hidden = Math.max(0, total - shown)
  const columns = shown === 2 || shown === 4 ? 2 : 3
  return {shown, hidden, columns}
}

function PlayGlyph({compact}: {compact?: boolean}) {
  const size = compact ? 40 : 56
  return (
    <View style={[styles.playButton, {width: size, height: size, borderRadius: size / 2}]}>
      <MCI name="play" size={compact ? 20 : 28} color="#FFFFFF" style={{marginLeft: 3}} />
    </View>
  )
}

function ActiveVideo({
  uri,
  headers,
  width,
  height,
  label,
  onDoubleTap,
}: {
  uri: string
  headers: Record<string, string>
  width: number
  height: number
  label: string
  onDoubleTap: () => void
}) {
  const player = useVideoPlayer({uri, headers}, p => {
    p.loop = true
  })
  const {isPlaying} = useEvent(player, 'playingChange', {isPlaying: player.playing})
  const lastTap = useRef(0)
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (pending.current) clearTimeout(pending.current)
    }
  }, [])

  function onPress() {
    const now = Date.now()
    if (now - lastTap.current < 280) {
      if (pending.current) clearTimeout(pending.current)
      lastTap.current = 0
      onDoubleTap()
      return
    }
    lastTap.current = now
    pending.current = setTimeout(() => {
      if (player.playing) player.pause()
      else player.play()
    }, 280)
  }

  return (
    <View style={{width, height, backgroundColor: '#000'}}>
      <VideoView
        style={{width, height}}
        player={player}
        nativeControls
        contentFit="contain"
        fullscreenOptions={{enable: true}}
        playsInline
      />
      {!isPlaying ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPress}
          style={[styles.playOverlay, {width, height}]}>
          <PlayGlyph />
        </Pressable>
      ) : null}
    </View>
  )
}

function useMediaZoom({
  width,
  height,
  active,
  onDoubleTap,
  onZoomedChange,
  onSingleTap,
}: {
  width: number
  height: number
  active: boolean
  onDoubleTap: () => void
  onZoomedChange: (zoomed: boolean) => void
  onSingleTap?: () => void
}) {
  const scale = useSharedValue(1)
  const savedScale = useSharedValue(1)
  const translateX = useSharedValue(0)
  const translateY = useSharedValue(0)
  const savedTranslateX = useSharedValue(0)
  const savedTranslateY = useSharedValue(0)

  const resetTransform = () => {
    'worklet'
    scale.value = withTiming(1)
    savedScale.value = 1
    translateX.value = withTiming(0)
    translateY.value = withTiming(0)
    savedTranslateX.value = 0
    savedTranslateY.value = 0
    runOnJS(onZoomedChange)(false)
  }

  useEffect(() => {
    if (active) return
    scale.value = 1
    savedScale.value = 1
    translateX.value = 0
    translateY.value = 0
    savedTranslateX.value = 0
    savedTranslateY.value = 0
    onZoomedChange(false)
  }, [
    active,
    onZoomedChange,
    savedScale,
    savedTranslateX,
    savedTranslateY,
    scale,
    translateX,
    translateY,
  ])

  const pinch = Gesture.Pinch()
    .onBegin(() => {
      savedScale.value = scale.value
      savedTranslateX.value = translateX.value
      savedTranslateY.value = translateY.value
      runOnJS(onZoomedChange)(true)
    })
    .onUpdate(event => {
      const nextScale = clamp(savedScale.value * event.scale, MIN_SCALE, MAX_SCALE)
      scale.value = nextScale
      const originX = event.focalX - width / 2
      const originY = event.focalY - height / 2
      const nextX = savedTranslateX.value + originX * (1 - event.scale)
      const nextY = savedTranslateY.value + originY * (1 - event.scale)
      const maxX = (width * (nextScale - 1)) / 2
      const maxY = (height * (nextScale - 1)) / 2
      translateX.value = clamp(nextX, -maxX, maxX)
      translateY.value = clamp(nextY, -maxY, maxY)
    })
    .onFinalize(() => {
      if (scale.value <= MIN_SCALE) {
        resetTransform()
        return
      }
      savedScale.value = scale.value
      savedTranslateX.value = translateX.value
      savedTranslateY.value = translateY.value
      runOnJS(onZoomedChange)(true)
    })

  const pan = Gesture.Pan()
    .manualActivation(true)
    .onTouchesMove((_event, state) => {
      if (scale.value > MIN_SCALE) state.activate()
      else state.fail()
    })
    .onBegin(() => {
      savedTranslateX.value = translateX.value
      savedTranslateY.value = translateY.value
    })
    .onUpdate(event => {
      if (scale.value <= MIN_SCALE) return
      const maxX = (width * (scale.value - 1)) / 2
      const maxY = (height * (scale.value - 1)) / 2
      translateX.value = clamp(savedTranslateX.value + event.translationX, -maxX, maxX)
      translateY.value = clamp(savedTranslateY.value + event.translationY, -maxY, maxY)
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value
      savedTranslateY.value = translateY.value
    })

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(280)
    .onEnd(() => {
      runOnJS(onDoubleTap)()
    })

  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    .maxDuration(280)
    .onEnd(() => {
      if (onSingleTap) runOnJS(onSingleTap)()
    })

  const taps = onSingleTap ? Gesture.Exclusive(doubleTap, singleTap) : doubleTap
  const gesture = Gesture.Simultaneous(pinch, pan, taps)
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: translateX.value},
      {translateY: translateY.value},
      {scale: scale.value},
    ],
  }))

  return {gesture, animatedStyle}
}

function ZoomablePhoto({
  source,
  width,
  height,
  label,
  active,
  recyclingKey,
  onError,
  onDoubleTap,
  onZoomedChange,
}: {
  source: {uri: string; headers: Record<string, string>}
  width: number
  height: number
  label: string
  active: boolean
  recyclingKey: string
  onError: () => void
  onDoubleTap: () => void
  onZoomedChange: (zoomed: boolean) => void
}) {
  const {gesture, animatedStyle} = useMediaZoom({
    width,
    height,
    active,
    onDoubleTap,
    onZoomedChange,
  })

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View style={[{width, height}, animatedStyle]}>
        <Image
          source={source}
          style={{width, height}}
          contentFit="contain"
          transition={0}
          recyclingKey={recyclingKey}
          onError={onError}
          accessibilityLabel={label}
        />
      </Reanimated.View>
    </GestureDetector>
  )
}

function ZoomableActiveVideo({
  uri,
  headers,
  width,
  height,
  active,
  onDoubleTap,
  onZoomedChange,
}: {
  uri: string
  headers: Record<string, string>
  width: number
  height: number
  active: boolean
  onDoubleTap: () => void
  onZoomedChange: (zoomed: boolean) => void
}) {
  const player = useVideoPlayer({uri, headers}, p => {
    p.loop = true
  })
  const {isPlaying} = useEvent(player, 'playingChange', {isPlaying: player.playing})
  const togglePlayback = () => {
    if (player.playing) player.pause()
    else player.play()
  }
  const {gesture, animatedStyle} = useMediaZoom({
    width,
    height,
    active,
    onDoubleTap,
    onZoomedChange,
    onSingleTap: togglePlayback,
  })

  return (
    <View style={{width, height, backgroundColor: '#000'}}>
      <GestureDetector gesture={gesture}>
        <Reanimated.View style={[{width, height}, animatedStyle]}>
          <VideoView
            style={{width, height}}
            player={player}
            nativeControls={false}
            surfaceType="textureView"
            contentFit="contain"
            fullscreenOptions={{enable: false}}
            playsInline
          />
        </Reanimated.View>
      </GestureDetector>
      {!isPlaying ? (
        <View pointerEvents="none" style={styles.playOverlay}>
          <PlayGlyph />
        </View>
      ) : null}
    </View>
  )
}

function MediaSlide({
  item,
  width,
  height,
  active,
  media,
  label,
  fit = 'cover',
  zoomable = false,
  onZoomedChange,
  onPress,
  onDoubleTap,
}: {
  item: GalleryMedia
  width: number
  height: number
  active: boolean
  media: MediaAuth
  label: string
  fit?: 'cover' | 'contain'
  zoomable?: boolean
  onZoomedChange?: (zoomed: boolean) => void
  onPress?: () => void
  onDoubleTap: () => void
}) {
  const {t} = useTranslation()
  const [failed, setFailed] = useState(false)
  const lastTap = useRef(0)
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)
  const duration = item.kind === 'video' ? formatMediaDuration(item.durationMs) : null
  const source =
    media.base.length > 0
      ? {uri: `${media.base}/shared-media/${item.id}`, headers: media.headers}
      : null

  useEffect(() => {
    return () => {
      if (pending.current) clearTimeout(pending.current)
    }
  }, [])

  function onImagePress() {
    const now = Date.now()
    if (now - lastTap.current < 280) {
      if (pending.current) clearTimeout(pending.current)
      lastTap.current = 0
      onDoubleTap()
      return
    }
    lastTap.current = now
    if (!onPress) return
    pending.current = setTimeout(() => onPress(), 280)
  }

  if (!source) {
    return <View style={{width, height, backgroundColor: '#000'}} />
  }

  return (
    <View style={{width, height, backgroundColor: '#000'}}>
      {failed ? (
        <View style={styles.unavailable}>
          <Text style={styles.unavailableText}>{t('community_unavailable')}</Text>
        </View>
      ) : item.kind === 'video' && active && zoomable && onZoomedChange ? (
        <ZoomableActiveVideo
          uri={source.uri}
          headers={media.headers}
          width={width}
          height={height}
          active={active}
          onDoubleTap={onDoubleTap}
          onZoomedChange={onZoomedChange}
        />
      ) : item.kind === 'video' && active ? (
        <ActiveVideo
          uri={source.uri}
          headers={media.headers}
          width={width}
          height={height}
          label={label}
          onDoubleTap={onDoubleTap}
        />
      ) : item.kind === 'video' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onImagePress}
          style={StyleSheet.absoluteFill}>
          <VideoFirstFrame
            id={item.id}
            uri={source.uri}
            headers={media.headers}
            width={width}
            height={height}
            contentFit={fit}
          />
          <View pointerEvents="none" style={styles.playOverlay}>
            <PlayGlyph />
          </View>
        </Pressable>
      ) : (
        zoomable && onZoomedChange ? (
          <ZoomablePhoto
            source={source}
            width={width}
            height={height}
            label={label}
            active={active}
            recyclingKey={String(item.id)}
            onError={() => setFailed(true)}
            onDoubleTap={onDoubleTap}
            onZoomedChange={onZoomedChange}
          />
        ) : (
          <Pressable accessibilityRole="image" accessibilityLabel={label} onPress={onImagePress}>
            <Image
              source={source}
              style={{width, height}}
              contentFit={fit}
              transition={0}
              recyclingKey={String(item.id)}
              onError={() => setFailed(true)}
            />
          </Pressable>
        )
      )}
      {duration ? <Text style={styles.duration}>{duration}</Text> : null}
    </View>
  )
}

function showHeartBurst(burst: Animated.Value) {
  burst.setValue(0.2)
  Animated.sequence([
    Animated.spring(burst, {toValue: 1, useNativeDriver: true, friction: 4}),
    Animated.timing(burst, {toValue: 0, duration: 180, useNativeDriver: true}),
  ]).start()
}

function HeartBurst({burst, style}: {burst: Animated.Value; style?: StyleProp<ViewStyle>}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.burst, style, {opacity: burst, transform: [{scale: burst}]}]}>
      <View>
        <MCI name="heart" size={96} color="rgba(0,0,0,0.35)" style={styles.burstShadow} />
        <MCI name="heart" size={88} color="#FFFFFF" />
      </View>
    </Animated.View>
  )
}

function PreviewCell({
  item,
  size,
  media,
  label,
  overlay,
  onPress,
}: {
  item: GalleryMedia
  size: number
  media: MediaAuth
  label: string
  overlay: string | null
  onPress: () => void
}) {
  const {t} = useTranslation()
  const [failed, setFailed] = useState(false)
  const duration = item.kind === 'video' ? formatMediaDuration(item.durationMs) : null
  const source =
    media.base.length > 0
      ? {uri: `${media.base}/shared-media/${item.id}`, headers: media.headers}
      : null

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{width: size, height: size, backgroundColor: '#111'}}>
      {!source || failed ? (
        <View style={styles.unavailable}>
          <Text style={styles.unavailableText}>{t('community_unavailable')}</Text>
        </View>
      ) : item.kind === 'video' ? (
        <>
          <VideoFirstFrame
            id={item.id}
            uri={source.uri}
            headers={media.headers}
            width={size}
            height={size}
            contentFit="cover"
          />
          <View pointerEvents="none" style={styles.playOverlay}>
            <PlayGlyph compact />
          </View>
        </>
      ) : (
        <Image
          source={source}
          style={{width: size, height: size}}
          contentFit="cover"
          transition={0}
          recyclingKey={String(item.id)}
          onError={() => setFailed(true)}
        />
      )}
      {duration && !overlay ? <Text style={styles.duration}>{duration}</Text> : null}
      {overlay ? (
        <View style={styles.moreOverlay}>
          <Text style={styles.moreOverlayText}>{overlay}</Text>
        </View>
      ) : null}
    </Pressable>
  )
}

function PostMedia({
  post,
  width,
  media,
  onDoubleTap,
  onOpen,
}: {
  post: GalleryPost
  width: number
  media: MediaAuth
  onDoubleTap: () => boolean
  onOpen: (index: number) => void
}) {
  const {t} = useTranslation()
  const burst = useRef(new Animated.Value(0)).current
  const first = post.items[0]
  if (!first) return null
  const frameWidth = Math.max(width - MEDIA_INSET * 2, 120)

  function liked() {
    if (onDoubleTap()) showHeartBurst(burst)
  }

  if (post.items.length === 1) {
    const height = Math.round(frameWidth / frameRatio(first.width, first.height))
    return (
      <View style={{marginHorizontal: MEDIA_INSET}}>
        <MediaSlide
          item={first}
          width={frameWidth}
          height={height}
          active={false}
          media={media}
          fit="cover"
          label={
            first.kind === 'video'
              ? t('community_play')
              : t('community_photo', {index: 1, total: 1})
          }
          onPress={() => onOpen(0)}
          onDoubleTap={liked}
        />
        <HeartBurst burst={burst} style={{bottom: 0}} />
      </View>
    )
  }

  const {shown, hidden, columns} = gridShape(post.items.length)
  const tile = Math.floor((frameWidth - GRID_GAP * (columns - 1)) / columns)
  const preview = post.items.slice(0, shown)

  return (
    <View style={[styles.grid, {marginHorizontal: MEDIA_INSET, width: frameWidth}]}>
      {preview.map((item, index) => (
        <PreviewCell
          key={item.id}
          item={item}
          size={tile}
          media={media}
          overlay={hidden > 0 && index === preview.length - 1 ? `+${hidden}` : null}
          label={
            item.kind === 'video'
              ? t('community_play')
              : t('community_photo', {index: index + 1, total: post.items.length})
          }
          onPress={() => onOpen(index)}
        />
      ))}
    </View>
  )
}

function PostGallery({
  items,
  startIndex,
  media,
  onClose,
  onDoubleTap,
}: {
  items: GalleryMedia[]
  startIndex: number
  media: MediaAuth
  onClose: () => void
  onDoubleTap: () => boolean
}) {
  const {t} = useTranslation()
  const {width, height} = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const burst = useRef(new Animated.Value(0)).current
  const listRef = useRef<FlatList<GalleryMedia>>(null)
  const [page, setPage] = useState(startIndex)
  const [paging, setPaging] = useState(true)
  const frameHeight = Math.max(height - insets.top - insets.bottom - 72, 240)

  function liked() {
    if (onDoubleTap()) showHeartBurst(burst)
  }

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.gallery}>
        <View style={[styles.galleryBar, {paddingTop: insets.top + 8}]}>
          <Text style={styles.counterText}>
            {page + 1}/{items.length}
          </Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}>
            <Text style={styles.galleryClose}>{t('close')}</Text>
          </Pressable>
        </View>
        <FlatList
          ref={listRef}
          style={{flex: 1}}
          data={items}
          extraData={page}
          horizontal
          pagingEnabled={paging}
          scrollEnabled={paging}
          initialScrollIndex={Math.min(startIndex, items.length - 1)}
          onScrollToIndexFailed={info => {
            listRef.current?.scrollToOffset({
              offset: width * info.index,
              animated: false,
            })
          }}
          getItemLayout={(_, itemIndex) => ({
            length: width,
            offset: width * itemIndex,
            index: itemIndex,
          })}
          keyExtractor={item => String(item.id)}
          onMomentumScrollEnd={event => {
            const next = Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1))
            setPage(Math.max(0, Math.min(items.length - 1, next)))
          }}
          renderItem={({item, index}) => (
            <View style={{width, height: frameHeight, justifyContent: 'center'}}>
              <MediaSlide
                item={item}
                width={width}
                height={frameHeight}
                active={index === page}
                media={media}
                fit="contain"
                zoomable
                onZoomedChange={zoomed => {
                  if (index === page) setPaging(!zoomed)
                }}
                label={
                  item.kind === 'video'
                    ? t('community_play')
                    : t('community_photo', {index: index + 1, total: items.length})
                }
                onDoubleTap={liked}
              />
            </View>
          )}
        />
        <HeartBurst burst={burst} style={{bottom: insets.bottom}} />
      </GestureHandlerRootView>
    </Modal>
  )
}

function CommunityPostInner({
  post,
  width,
  media,
  userId,
  onPatch,
  onRemove,
  onOpenComments,
}: Props) {
  const {t, i18n} = useTranslation()
  const palette = useFeedPalette()
  const {Post, Delete} = useNetwork()
  const busy = useRef(false)
  const [picker, setPicker] = useState(false)
  const [captionOpen, setCaptionOpen] = useState(false)
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null)
  const name = post.nickname || t('community_player')
  const heart = post.reactions.find(reaction => reaction.emoji === GALLERY_HEART)
  const liked = Boolean(heart?.mine)
  const likeCount = heart?.count ?? 0
  const others = post.reactions.filter(reaction => reaction.emoji !== GALLERY_HEART)
  const longCaption = (post.caption?.length ?? 0) > 90
  const isOwner = userId != null && userId === post.playerId

  function openPlayer() {
    if (post.playerId > 0) router.push(`/player/${post.playerId}`)
  }

  function requireSignIn(): boolean {
    if (userId) return true
    promptSignIn(t('community_sign_in_action'), t('cancel'), t('login'))
    return false
  }

  async function react(emoji: string) {
    if (!requireSignIn() || busy.current) return
    const previous = post.reactions
    busy.current = true
    onPatch(post.batchId, current => ({
      ...current,
      reactions: applyReactionToggle(current.reactions, emoji),
    }))
    try {
      const json = await Post(`gallery/${encodeURIComponent(post.batchId)}/reactions`, {emoji})
      const reactions = readReactions(json?.data?.reactions)
      if (json?.status !== 'ok' || !Array.isArray(json?.data?.reactions)) {
        onPatch(post.batchId, current => ({...current, reactions: previous}))
        if (json?.error === 'unauthorized') {
          promptSignIn(t('community_sign_in_action'), t('cancel'), t('login'))
        }
        return
      }
      onPatch(post.batchId, current => ({...current, reactions}))
    } catch {
      onPatch(post.batchId, current => ({...current, reactions: previous}))
    } finally {
      busy.current = false
    }
  }

  function likeOnly(): boolean {
    if (!requireSignIn()) return false
    if (!post.reactions.some(reaction => reaction.mine && reaction.emoji === GALLERY_HEART)) {
      void react(GALLERY_HEART)
    }
    return true
  }

  function confirmDelete() {
    Alert.alert(t('community_delete_post'), t('community_delete_confirm'), [
      {text: t('cancel'), style: 'cancel'},
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const json = await Delete(`gallery/${encodeURIComponent(post.batchId)}`)
            if (json?.status === 'ok') onRemove(post.batchId)
            else Alert.alert(t('community_delete_error'))
          })()
        },
      },
    ])
  }

  return (
    <View style={{width, backgroundColor: palette.screen, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.hairline}}>
      <View style={styles.header}>
        <Avatar name={name} pic={post.profilePicture} size={32} onPress={openPlayer} />
        <Pressable accessibilityRole="button" onPress={openPlayer} style={styles.headerText}>
          <Text style={[styles.name, {color: palette.text}]} numberOfLines={1}>
            {name}
          </Text>
        </Pressable>
        {isOwner ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('community_delete_post')}
            hitSlop={8}
            onPress={confirmDelete}>
            <MCI name="dots-horizontal" size={22} color={palette.icon} />
          </Pressable>
        ) : null}
      </View>

      {post.items.length > 0 ? (
        <PostMedia
          post={post}
          width={width}
          media={media}
          onDoubleTap={likeOnly}
          onOpen={setGalleryIndex}
        />
      ) : null}
      {galleryIndex != null && post.items.length > 0 ? (
        <PostGallery
          items={post.items}
          startIndex={Math.min(galleryIndex, post.items.length - 1)}
          media={media}
          onClose={() => setGalleryIndex(null)}
          onDoubleTap={likeOnly}
        />
      ) : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('community_like')}
          accessibilityState={{selected: liked}}
          hitSlop={8}
          onPress={() => void react(GALLERY_HEART)}
          onLongPress={() => setPicker(open => !open)}
          style={styles.action}>
          <MCI
            name={liked ? 'heart' : 'heart-outline'}
            size={26}
            color={liked ? palette.heart : palette.icon}
          />
        </Pressable>
        <Text
          accessibilityLabel={
            (post.viewCount ?? 0) === 1
              ? t('community_views_one')
              : t('community_views_other', {count: post.viewCount ?? 0})
          }
          style={{color: palette.secondary, fontSize: 13, fontVariant: ['tabular-nums']}}>
          {(post.viewCount ?? 0) === 1
            ? t('community_views_one')
            : t('community_views_other', {count: post.viewCount ?? 0})}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('community_comment')}
          hitSlop={8}
          onPress={() => onOpenComments(post.batchId)}
          style={styles.action}>
          <MCI name="comment-outline" size={24} color={palette.icon} />
        </Pressable>
      </View>

      {picker ? (
        <View style={styles.picker}>
          {GALLERY_REACTIONS.map(emoji => {
            const mine = post.reactions.some(
              reaction => reaction.mine && reaction.emoji === emoji,
            )
            return (
              <Pressable
                key={emoji}
                accessibilityRole="button"
                accessibilityState={{selected: mine}}
                onPress={() => {
                  setPicker(false)
                  void react(emoji)
                }}
                style={[
                  styles.pickerEmoji,
                  {borderBottomColor: mine ? palette.text : 'transparent'},
                ]}>
                <Text style={styles.pickerText}>{emoji}</Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}

      <View style={styles.copy}>
        {likeCount > 0 ? (
          <Text style={[styles.likes, {color: palette.text}]}>
            {likeCount === 1
              ? t('community_likes_one')
              : t('community_likes_other', {count: likeCount})}
          </Text>
        ) : null}
        {others.length > 0 ? (
          <Text style={[styles.otherReactions, {color: palette.secondary}]}>
            {others.map(reaction => `${reaction.emoji} ${reaction.count}`).join('  ')}
          </Text>
        ) : null}
        {post.caption ? (
          <View style={captionOpen || !longCaption ? null : styles.captionClip}>
            <Text style={[styles.caption, {color: palette.text}]}>
              <Text style={styles.name}>{name} </Text>
              <CaptionText text={post.caption} />
            </Text>
          </View>
        ) : null}
        {longCaption && !captionOpen ? (
          <Text
            style={[styles.more, {color: palette.secondary}]}
            onPress={() => setCaptionOpen(true)}>
            {t('more')}
          </Text>
        ) : null}
        {post.previewComments.map(comment => (
          <Text
            key={comment.id}
            style={[styles.caption, {color: palette.text}]}
            numberOfLines={2}>
            <Text style={styles.name}>{comment.nickname || t('community_player')} </Text>
            {comment.body}
          </Text>
        ))}
        {post.commentCount > post.previewComments.length ? (
          <Text
            style={[styles.more, {color: palette.secondary}]}
            onPress={() => onOpenComments(post.batchId)}>
            {t('community_view_comments', {count: post.commentCount})}
          </Text>
        ) : null}
        <Text style={[styles.time, {color: palette.secondary}]}>
          {formatSharedAt(post.sharedAt, i18n.language, t('community_just_now'))}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  headerText: {flex: 1},
  name: {fontSize: 14, fontWeight: '600'},
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  action: {paddingVertical: 2},
  copy: {paddingHorizontal: 12, paddingBottom: 12, gap: 4},
  likes: {fontSize: 14, fontWeight: '600', marginTop: 4},
  otherReactions: {fontSize: 13, marginTop: 2},
  caption: {fontSize: 14, lineHeight: 19, marginTop: 2},
  captionClip: {maxHeight: 38, overflow: 'hidden'},
  more: {fontSize: 14, marginTop: 2},
  time: {fontSize: 11, marginTop: 6},
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  moreOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  moreOverlayText: {color: '#FFFFFF', fontSize: 22, fontWeight: '600'},
  gallery: {flex: 1, backgroundColor: '#000'},
  galleryBar: {
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  galleryClose: {color: '#FFFFFF', fontSize: 17},
  counterText: {color: '#FFFFFF', fontSize: 15, fontWeight: '600'},
  burst: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  burstShadow: {position: 'absolute', top: 3, left: 3},
  playOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  duration: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.65)',
    overflow: 'hidden',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  unavailable: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  unavailableText: {color: '#D4D4D4', fontSize: 14, textAlign: 'center'},
  picker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  pickerEmoji: {borderBottomWidth: 2, paddingHorizontal: 4, paddingBottom: 2},
  pickerText: {fontSize: 22},
})

export const CommunityPost = memo(CommunityPostInner)
