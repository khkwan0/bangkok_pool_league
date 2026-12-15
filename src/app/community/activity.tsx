import {useFeedPalette} from '@/components/community/feedPalette'
import {useLeagueContext} from '@/context/LeagueContext'
import {useNetwork} from '@/hooks/useNetwork'
import config from '@/config'
import {parseGalleryPage} from '@/lib/communityGallery'
import {Ionicons} from '@expo/vector-icons'
import {Image} from 'expo-image'
import {useRouter} from 'expo-router'
import {useCallback, useEffect, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

type Counts = {posts: number; images: number; videos: number}

function profileUri(pic: string | null | undefined): string | null {
  if (!pic) return null
  if (pic.startsWith('http')) return pic
  return config.profileUrl + pic
}

export default function CommunityActivityScreen() {
  const {t} = useTranslation()
  const router = useRouter()
  const palette = useFeedPalette()
  const insets = useSafeAreaInsets()
  const {state} = useLeagueContext()
  const {Get} = useNetwork()
  const userId = state.user?.id ? Number(state.user.id) : null
  const name = state.user?.nickname?.trim() || t('community_player')
  const avatar = profileUri(state.user?.profile_picture)
  const [counts, setCounts] = useState<Counts | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    setError(false)
    const totals: Counts = {posts: 0, images: 0, videos: 0}
    let before: string | null = null
    try {
      for (let page = 0; page < 80; page += 1) {
        const path = before
          ? `gallery?limit=20&player=${userId}&before=${encodeURIComponent(before)}`
          : `gallery?limit=20&player=${userId}`
        const parsed = parseGalleryPage(await Get(path))
        if (!parsed) throw new Error('gallery')
        for (const post of parsed.posts) {
          totals.posts += 1
          for (const item of post.items) {
            if (item.kind === 'video') totals.videos += 1
            else totals.images += 1
          }
        }
        if (!parsed.nextCursor) break
        before = parsed.nextCursor
      }
      setCounts(totals)
    } catch {
      setCounts(null)
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [Get, userId])

  useEffect(() => {
    void load()
  }, [load])

  const stats: {key: string; value: number; label: string}[] = counts
    ? [
        {key: 'posts', value: counts.posts, label: t('community_stat_posts')},
        {key: 'photos', value: counts.images, label: t('community_stat_photos')},
        {key: 'videos', value: counts.videos, label: t('community_stat_videos')},
      ]
    : []

  return (
    <View style={[styles.screen, {backgroundColor: palette.screen, paddingTop: insets.top}]}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          hitSlop={8}
          onPress={() => router.back()}
          style={styles.back}>
          <Ionicons name="chevron-back" size={26} color={palette.text} />
        </Pressable>
        <Text style={[styles.title, {color: palette.text}]}>{t('community_activity')}</Text>
      </View>

      {!userId ? (
        <View style={styles.center}>
          <Text style={[styles.message, {color: palette.secondary}]}>
            {t('community_activity_sign_in')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/Auth')}
            style={[styles.signIn, {backgroundColor: palette.text}]}>
            <Text style={[styles.signInLabel, {color: palette.screen}]}>{t('login')}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.body}>
          <View style={styles.identity}>
            {avatar ? (
              <Image source={{uri: avatar}} style={styles.avatar} contentFit="cover" />
            ) : (
              <View style={[styles.avatar, styles.letter, {backgroundColor: palette.hairline}]}>
                <Text style={[styles.letterText, {color: palette.text}]}>
                  {name.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            <Text style={[styles.name, {color: palette.text}]} numberOfLines={1}>
              {name}
            </Text>
          </View>

          {loading && !counts ? (
            <ActivityIndicator color={palette.secondary} style={styles.spinner} />
          ) : error ? (
            <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.center}>
              <Text style={[styles.message, {color: palette.secondary}]}>{t('community_error')}</Text>
            </Pressable>
          ) : counts ? (
            <View>
              <View style={[styles.row, {borderColor: palette.hairline}]}>
                {stats.map((stat, index) => (
                  <View
                    key={stat.key}
                    style={[
                      styles.stat,
                      index > 0 && {borderLeftWidth: StyleSheet.hairlineWidth, borderColor: palette.hairline},
                    ]}>
                    <Text style={[styles.figure, {color: palette.text}]}>{stat.value}</Text>
                    <Text style={[styles.label, {color: palette.secondary}]}>{stat.label}</Text>
                  </View>
                ))}
              </View>
              {counts.posts === 0 ? (
                <Text style={[styles.empty, {color: palette.secondary}]}>
                  {t('community_activity_empty')}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  bar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  back: {width: 40, height: 40, alignItems: 'center', justifyContent: 'center'},
  title: {fontSize: 17, fontWeight: '600', marginLeft: 4},
  body: {paddingTop: 28, paddingHorizontal: 24},
  identity: {flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 28},
  avatar: {width: 72, height: 72, borderRadius: 36},
  letter: {alignItems: 'center', justifyContent: 'center'},
  letterText: {fontSize: 28, fontWeight: '600'},
  name: {flex: 1, fontSize: 22, fontWeight: '600'},
  row: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 18,
  },
  stat: {flex: 1, alignItems: 'center', gap: 4},
  figure: {fontSize: 28, fontWeight: '600', fontVariant: ['tabular-nums']},
  label: {fontSize: 13},
  empty: {marginTop: 20, fontSize: 15, lineHeight: 21},
  center: {paddingHorizontal: 32, paddingTop: 48, alignItems: 'flex-start', gap: 16},
  message: {fontSize: 16, lineHeight: 22},
  signIn: {paddingHorizontal: 18, paddingVertical: 10, borderRadius: 8},
  signInLabel: {fontSize: 16, fontWeight: '600'},
  spinner: {marginTop: 24},
})
