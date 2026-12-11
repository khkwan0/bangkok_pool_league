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
import {useVideoPlayer, VideoView} from 'expo-video'
import {memo, useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  Alert,
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'

type MediaAuth = {
  base: string
  headers: Record<string, string>
}

type Props = {
  post: GalleryPost
  width: number
  inView: boolean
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

function PlayGlyph() {
  return (
    <View style={styles.playButton}>
      <MCI name="play" size={28} color="#FFFFFF" style={{marginLeft: 3}} />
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

function MediaSlide({
  item,
  width,
  height,
  active,
  media,
  label,
  onDoubleTap,
}: {
  item: GalleryMedia
  width: number
  height: number
  active: boolean
  media: MediaAuth
  label: string
  onDoubleTap: () => void
}) {
  const {t} = useTranslation()
  const [failed, setFailed] = useState(false)
  const lastTap = useRef(0)
  const duration = item.kind === 'video' ? formatMediaDuration(item.durationMs) : null
  const source =
    media.base.length > 0
      ? {uri: `${media.base}/shared-media/${item.id}`, headers: media.headers}
      : null

  function onImagePress() {
    const now = Date.now()
    if (now - lastTap.current < 280) {
      lastTap.current = 0
      onDoubleTap()
      return
    }
    lastTap.current = now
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
        <View style={styles.playOverlay}>
          <PlayGlyph />
        </View>
      ) : (
        <Pressable accessibilityRole="image" accessibilityLabel={label} onPress={onImagePress}>
          <Image
            source={source}
            style={{width, height}}
            contentFit="cover"
            transition={0}
            recyclingKey={String(item.id)}
            onError={() => setFailed(true)}
          />
        </Pressable>
      )}
      {duration ? <Text style={styles.duration}>{duration}</Text> : null}
    </View>
  )
}

function MediaCarousel({
  post,
  width,
  inView,
  media,
  onDoubleTap,
}: {
  post: GalleryPost
  width: number
  inView: boolean
  media: MediaAuth
  onDoubleTap: () => boolean
}) {
  const {t} = useTranslation()
  const palette = useFeedPalette()
  const [index, setIndex] = useState(0)
  const burst = useRef(new Animated.Value(0)).current
  const first = post.items[0]
  if (!first) return null
  const height = Math.round(width / frameRatio(first.width, first.height))
  const many = post.items.length > 1

  function showBurst() {
    burst.setValue(0.2)
    Animated.sequence([
      Animated.spring(burst, {toValue: 1, useNativeDriver: true, friction: 4}),
      Animated.timing(burst, {toValue: 0, duration: 180, useNativeDriver: true}),
    ]).start()
  }

  function liked() {
    if (onDoubleTap()) showBurst()
  }

  return (
    <View>
      <FlatList
        data={post.items}
        horizontal
        pagingEnabled
        nestedScrollEnabled
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        extraData={`${index}:${inView}`}
        keyExtractor={item => String(item.id)}
        getItemLayout={(_, itemIndex) => ({
          length: width,
          offset: width * itemIndex,
          index: itemIndex,
        })}
        onMomentumScrollEnd={event => {
          const next = Math.round(event.nativeEvent.contentOffset.x / Math.max(width, 1))
          setIndex(Math.max(0, Math.min(post.items.length - 1, next)))
        }}
        renderItem={({item, index: itemIndex}) => (
          <MediaSlide
            item={item}
            width={width}
            height={height}
            active={inView && itemIndex === index}
            media={media}
            label={
              item.kind === 'video'
                ? t('community_play')
                : t('community_photo', {index: itemIndex + 1, total: post.items.length})
            }
            onDoubleTap={liked}
          />
        )}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.burst, {opacity: burst, transform: [{scale: burst}]}]}>
        <View>
          <MCI name="heart" size={96} color="rgba(0,0,0,0.35)" style={styles.burstShadow} />
          <MCI name="heart" size={88} color="#FFFFFF" />
        </View>
      </Animated.View>
      {many && post.items.length <= 8 ? (
        <View style={styles.dots}>
          {post.items.map((item, itemIndex) => (
            <View
              key={item.id}
              style={[
                styles.dot,
                {backgroundColor: itemIndex === index ? palette.dotOn : palette.dot},
              ]}
            />
          ))}
        </View>
      ) : null}
      {many && post.items.length > 8 ? (
        <View style={styles.counter}>
          <Text style={styles.counterText}>
            {index + 1}/{post.items.length}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

function CommunityPostInner({
  post,
  width,
  inView,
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
        <MediaCarousel
          post={post}
          width={width}
          inView={inView}
          media={media}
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
          <Text
            style={[styles.caption, {color: palette.text}]}
            numberOfLines={captionOpen || !longCaption ? undefined : 2}>
            <Text style={styles.name}>{name} </Text>
            {post.caption}
          </Text>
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
  more: {fontSize: 14, marginTop: 2},
  time: {fontSize: 11, marginTop: 6},
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    paddingTop: 8,
  },
  dot: {width: 6, height: 6, borderRadius: 3},
  counter: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  counterText: {color: '#FFFFFF', fontSize: 12, fontWeight: '600'},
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
    width: 56,
    height: 56,
    borderRadius: 28,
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
