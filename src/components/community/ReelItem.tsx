import {CaptionText} from '@/components/community/CaptionText'
import config from '@/config'
import {useNetwork} from '@/hooks/useNetwork'
import {
  applyReactionToggle,
  formatSharedAt,
  GALLERY_HEART,
  isGalleryReaction,
  type GalleryMedia,
  type GalleryPost,
  type GalleryReaction,
} from '@/lib/communityGallery'
import {Ionicons} from '@expo/vector-icons'
import {useEvent} from 'expo'
import {Image} from 'expo-image'
import {LinearGradient} from 'expo-linear-gradient'
import {router} from 'expo-router'
import {useVideoPlayer, VideoView, type VideoPlayer} from 'expo-video'
import {memo, useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  Alert,
  Animated,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

export type ReelEntry = {
  key: string
  post: GalleryPost
  mediaItem: GalleryMedia
}

export type MediaAuth = {
  base: string
  headers: Record<string, string>
}

type Props = {
  reel: ReelEntry
  width: number
  height: number
  active: boolean
  muted: boolean
  onToggleMute: () => void
  mediaAuth: MediaAuth
  userId: number | null
  bottomTabInset: number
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

function ReelAvatar({name, pic}: {name: string; pic: string | null}) {
  const [failed, setFailed] = useState(false)
  const uri = profileUri(pic)
  const letter = name.trim().charAt(0).toUpperCase() || '?'

  if (uri && !failed) {
    return (
      <Image
        source={{uri}}
        style={styles.avatar}
        contentFit="cover"
        transition={0}
        onError={() => setFailed(true)}
      />
    )
  }

  return (
    <View style={[styles.avatar, styles.avatarFallback]}>
      <Text style={styles.avatarLetter}>{letter}</Text>
    </View>
  )
}

function syncPlayerMuted(player: VideoPlayer, muted: boolean) {
  player.muted = muted
}

function resetPlayerTime(player: VideoPlayer) {
  if (player.currentTime > 0) {
    player.currentTime = 0
  }
}

function ReelItemComponent({
  reel,
  width,
  height,
  active,
  muted,
  onToggleMute,
  mediaAuth,
  userId,
  bottomTabInset,
  onPatch,
  onRemove,
  onOpenComments,
}: Props) {
  const {t, i18n} = useTranslation()
  const insets = useSafeAreaInsets()
  const {Post, Delete} = useNetwork()
  const {post, mediaItem} = reel

  const [pausedByUser, setPausedByUser] = useState(false)
  const [captionExpanded, setCaptionExpanded] = useState(false)
  const [captionOverflow, setCaptionOverflow] = useState(false)
  const busyRef = useRef(false)
  const lastTapRef = useRef(0)
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [heartScale] = useState(() => new Animated.Value(0))
  const [heartOpacity] = useState(() => new Animated.Value(0))

  const source =
    mediaAuth.base.length > 0
      ? {uri: `${mediaAuth.base}/shared-media/${mediaItem.id}`, headers: mediaAuth.headers}
      : null

  const player = useVideoPlayer(source, p => {
    p.loop = true
    p.timeUpdateEventInterval = 0.2
    p.muted = muted
  })

  const {isPlaying} = useEvent(player, 'playingChange', {isPlaying: player.playing})
  const {currentTime} = useEvent(player, 'timeUpdate', {
    currentTime: player.currentTime,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
    bufferedPosition: 0,
  })

  useEffect(() => {
    syncPlayerMuted(player, muted)
  }, [player, muted])

  useEffect(() => {
    if (active) {
      player.play()
    } else {
      player.pause()
      resetPlayerTime(player)
    }
  }, [active, player])

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current)
    }
  }, [])

  const durationSec =
    player.duration > 0
      ? player.duration
      : mediaItem.durationMs && mediaItem.durationMs > 0
        ? mediaItem.durationMs / 1000
        : 0
  const progress =
    durationSec > 0 ? Math.min(1, Math.max(0, currentTime / durationSec)) : 0

  const name = post.nickname?.trim() || t('community_player')
  const timeLabel = formatSharedAt(post.sharedAt, i18n.language, t('community_just_now'))
  const totalReactions = post.reactions.reduce((sum, r) => sum + r.count, 0)
  const likedByMe = post.reactions.some(r => r.mine && r.emoji === GALLERY_HEART)

  function showHeartBurst() {
    heartScale.setValue(0.4)
    heartOpacity.setValue(1)
    Animated.parallel([
      Animated.spring(heartScale, {
        toValue: 1.15,
        friction: 4,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(220),
        Animated.timing(heartOpacity, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }),
      ]),
    ]).start()
  }

  function requireSignIn(): boolean {
    if (userId) return true
    promptSignIn(t('community_sign_in_action'), t('cancel'), t('login'))
    return false
  }

  async function toggleReaction(emoji: string) {
    if (!requireSignIn() || busyRef.current) return
    const previous = post.reactions
    busyRef.current = true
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
      busyRef.current = false
    }
  }

  function handleDoubleTapLike() {
    showHeartBurst()
    if (!userId) {
      promptSignIn(t('community_sign_in_action'), t('cancel'), t('login'))
      return
    }
    if (!likedByMe) {
      void toggleReaction(GALLERY_HEART)
    }
  }

  function handleVideoPress() {
    const now = Date.now()
    if (now - lastTapRef.current < 260) {
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current)
      lastTapRef.current = 0
      handleDoubleTapLike()
      return
    }
    lastTapRef.current = now
    tapTimerRef.current = setTimeout(() => {
      if (player.playing) {
        player.pause()
        setPausedByUser(true)
      } else {
        player.play()
        setPausedByUser(false)
      }
    }, 260)
  }

  function openPlayer() {
    if (post.playerId > 0) router.push(`/player/${post.playerId}`)
  }

  async function handleShare() {
    const message = post.caption ? `${name}: ${post.caption}` : name
    try {
      await Share.share({message})
    } catch {
      // User dismissed share sheet.
    }
  }

  function handleMore() {
    const buttons: {
      text: string
      style?: 'default' | 'cancel' | 'destructive'
      onPress?: () => void
    }[] = []

    if (post.playerId > 0) {
      buttons.push({
        text: name,
        onPress: openPlayer,
      })
    }

    if (userId && post.playerId === userId) {
      buttons.push({
        text: t('community_delete_post'),
        style: 'destructive',
        onPress: () => {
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
        },
      })
    }

    buttons.push({text: t('cancel'), style: 'cancel'})
    Alert.alert(name, undefined, buttons)
  }

  const overlayBottom = bottomTabInset + 18

  return (
    <View style={[styles.container, {width, height}]}>
      <VideoView
        style={StyleSheet.absoluteFill}
        player={player}
        nativeControls={false}
        contentFit="cover"
        playsInline
      />

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0.48)', 'transparent']}
        style={[styles.topGradient, {height: insets.top + 64}]}
      />

      <LinearGradient
        pointerEvents="none"
        colors={['transparent', 'rgba(0,0,0,0.72)']}
        style={[styles.bottomGradient, {height: 220 + bottomTabInset}]}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('community_play')}
        onPress={handleVideoPress}
        style={StyleSheet.absoluteFill}>
        {active && pausedByUser && !isPlaying ? (
          <View style={styles.centerOverlay} pointerEvents="none">
            <View style={styles.pauseCircle}>
              <Ionicons name="play" size={34} color="#FFFFFF" style={{marginLeft: 3}} />
            </View>
          </View>
        ) : null}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.centerOverlay,
            {
              opacity: heartOpacity,
              transform: [{scale: heartScale}],
            },
          ]}>
          <Ionicons name="heart" size={88} color="#FF3040" />
        </Animated.View>
      </Pressable>

      {/* Right-side vertical action rail */}
      <View style={[styles.actionRail, {bottom: overlayBottom + 6}]}>
        <View style={styles.likeCluster}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('community_like')}
            onPress={() => void toggleReaction(GALLERY_HEART)}
            style={styles.actionButton}>
            <Ionicons
              name={likedByMe ? 'heart' : 'heart-outline'}
              size={30}
              color={likedByMe ? '#FF3040' : '#FFFFFF'}
            />
            <Text style={styles.actionCount}>{totalReactions}</Text>
          </Pressable>
          <Text style={[styles.actionCount, styles.viewCount]}>
            {(post.viewCount ?? 0) === 1
              ? t('community_views_one')
              : t('community_views_other', {count: post.viewCount ?? 0})}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('community_comment')}
          onPress={() => onOpenComments(post.batchId)}
          style={styles.actionButton}>
          <Ionicons name="chatbubble-outline" size={27} color="#FFFFFF" />
          <Text style={styles.actionCount}>{post.commentCount}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share"
          onPress={() => void handleShare()}
          style={styles.actionButton}>
          <Ionicons name="paper-plane-outline" size={26} color="#FFFFFF" />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={muted ? 'Unmute' : 'Mute'}
          onPress={onToggleMute}
          style={styles.actionButton}>
          <Ionicons
            name={muted ? 'volume-mute-outline' : 'volume-high-outline'}
            size={25}
            color="#FFFFFF"
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More"
          onPress={handleMore}
          style={styles.actionButton}>
          <Ionicons name="ellipsis-horizontal" size={24} color="#FFFFFF" />
        </Pressable>
      </View>

      {/* Bottom-left author + caption */}
      <View style={[styles.bottomMeta, {bottom: overlayBottom + 6}]}>
        <Pressable
          accessibilityRole="button"
          onPress={openPlayer}
          style={styles.authorRow}>
          <ReelAvatar name={name} pic={post.profilePicture} />
          <Text style={styles.authorName} numberOfLines={1}>
            {name}
          </Text>
          {timeLabel ? <Text style={styles.timeLabel}>{timeLabel}</Text> : null}
        </Pressable>

        {post.caption ? (
          <View style={styles.captionWrap}>
            <View style={captionExpanded ? null : styles.captionClip}>
              <Text
                style={styles.captionText}
                onTextLayout={event => {
                  const overflow = event.nativeEvent.lines.length > 2
                  setCaptionOverflow(current => (current === overflow ? current : overflow))
                }}>
                <CaptionText text={post.caption} />
              </Text>
            </View>
            {captionOverflow && !captionExpanded ? (
              <Text style={styles.timeLabel} onPress={() => setCaptionExpanded(true)}>
                {t('more')}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Thin playback progress bar above floating tab bar */}
      <View
        pointerEvents="none"
        style={[styles.progressTrack, {bottom: bottomTabInset + 6}]}>
        <View style={[styles.progressFill, {width: `${progress * 100}%`}]} />
      </View>
    </View>
  )
}

export const ReelItem = memo(ReelItemComponent)

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  topGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  bottomGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  centerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRail: {
    position: 'absolute',
    right: 12,
    alignItems: 'center',
    gap: 18,
  },
  actionButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    gap: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: {width: 0, height: 1},
  },
  likeCluster: {
    alignItems: 'center',
    gap: 4,
  },
  actionCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowOffset: {width: 0, height: 1},
    textShadowRadius: 3,
  },
  viewCount: {
    maxWidth: 72,
    textAlign: 'center',
  },
  bottomMeta: {
    position: 'absolute',
    left: 14,
    right: 76,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
  },
  avatarFallback: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  authorName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowOffset: {width: 0, height: 1},
    textShadowRadius: 3,
  },
  timeLabel: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 12,
    fontWeight: '500',
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowOffset: {width: 0, height: 1},
    textShadowRadius: 3,
  },
  captionWrap: {
    marginTop: 8,
  },
  captionClip: {
    maxHeight: 38,
    overflow: 'hidden',
  },
  captionText: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 19,
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowOffset: {width: 0, height: 1},
    textShadowRadius: 3,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
})
