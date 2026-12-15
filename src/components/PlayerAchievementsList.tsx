import React from 'react'
import {Modal, Pressable, ScrollView, Text as RNText, useColorScheme, View as RNView} from 'react-native'
import {ThemedText as Text} from '@/components/ThemedText'
import MCI from '@expo/vector-icons/MaterialCommunityIcons'
import {useTranslation} from 'react-i18next'
import {
  formatUnlockPercent,
  groupAchievements,
  type AchievementGroup,
  type AchievementItem,
  type PlayerAchievements,
} from '@/types/achievements'

const TIER_COLOR: Record<string, string> = {
  bronze: '#B45309',
  silver: '#94A3B8',
  gold: '#EAB308',
  platinum: '#22D3EE',
}

function pickLocalized(
  labels: {en: string; th: string},
  lang: string,
): string {
  return lang.startsWith('th') ? labels.th : labels.en
}

function AchievementRow({
  item,
  lang,
  locked,
  times,
  awardedAt,
  onPress,
  mutedColor,
  textColor,
}: {
  item: AchievementItem
  lang: string
  locked: boolean
  times: number
  awardedAt?: string | null
  onPress: () => void
  mutedColor?: string
  textColor?: string
}) {
  const {t} = useTranslation()
  const color = TIER_COLOR[item.tier] ?? TIER_COLOR.bronze
  const name = pickLocalized(item.name, lang)
  const icon = (item.icon ||
    (item.kind === 'trophy' ? 'trophy' : 'medal')) as React.ComponentProps<
    typeof MCI
  >['name']
  const muted = mutedColor ?? '#94A3B8'
  const text = textColor ?? undefined
  const percent = formatUnlockPercent(
    item.unlockedPlayers ?? 0,
    item.playerCount ?? 0,
  )
  const multiple = !locked && times > 1
  const singleDate =
    !locked && times === 1 && awardedAt
      ? new Date(awardedAt).toLocaleDateString()
      : null
  const Wrapper = multiple ? Pressable : RNView

  return (
    <Wrapper
      onPress={multiple ? onPress : undefined}
      style={{
        marginBottom: 8,
        overflow: 'hidden',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: locked ? 'rgba(100,116,139,0.35)' : `${color}66`,
        backgroundColor: locked ? 'rgba(148,163,184,0.06)' : `${color}14`,
        opacity: locked ? 0.75 : 1,
        paddingHorizontal: 12,
        paddingVertical: 12,
      }}>
      <RNView style={{flexDirection: 'row', alignItems: 'center'}}>
        <RNView
          style={{
            marginRight: 12,
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: locked ? 'rgba(100,116,139,0.2)' : `${color}22`,
          }}>
          <MCI
            name={locked ? 'lock-outline' : icon}
            size={22}
            color={locked ? muted : color}
          />
        </RNView>
        <RNView style={{flex: 1, minWidth: 0}}>
          <Text
            style={text ? {color: text, fontWeight: '700'} : {fontWeight: '700'}}
            numberOfLines={1}>
            {name}
            {!locked && times > 1 ? ` ×${times}` : ''}
          </Text>
          <Text
            style={{marginTop: 2, fontSize: 12, lineHeight: 16, color: muted}}
            numberOfLines={3}>
            {pickLocalized(item.description, lang)}
          </Text>
          <Text
            style={{
              marginTop: 2,
              fontSize: 11,
              color: muted,
              textTransform: 'capitalize',
            }}>
            {item.kind === 'trophy'
              ? t('achievement_trophy')
              : t('achievement_badge')}
            {' · '}
            {item.tier}
            {item.silly ? ` · ${t('achievement_fun')}` : ''}
          </Text>
          {singleDate ? (
            <Text style={{marginTop: 2, fontSize: 11, color: muted}}>
              {singleDate}
            </Text>
          ) : null}
          <Text style={{marginTop: 2, fontSize: 11, color: muted}}>
            {t('achievements_percent', {
              percent,
              interpolation: {escapeValue: false},
            })}
          </Text>
        </RNView>
        {multiple ? <MCI name="chevron-right" size={20} color={muted} /> : null}
      </RNView>
    </Wrapper>
  )
}

/** Full earned + locked achievement list for a player. */
export default function PlayerAchievementsList({
  data,
  mutedColor,
  textColor,
  showHeader = true,
}: {
  data: PlayerAchievements | null
  mutedColor?: string
  textColor?: string
  /** When false, omit the top title/count row (e.g. page already has a section title). */
  showHeader?: boolean
}) {
  const {t, i18n} = useTranslation()
  const [selected, setSelected] = React.useState<AchievementGroup | null>(null)
  const [sortMode, setSortMode] = React.useState<'default' | 'newest' | 'rarest'>(
    'newest',
  )
  const lang = i18n.language || 'en'
  const isDark = useColorScheme() === 'dark'
  const sortLabelColor = textColor ?? (isDark ? '#F8FAFC' : '#0F172A')

  const unlockedSorted = React.useMemo(() => {
    if (!data) return []
    const groups = groupAchievements(data.unlocked)
    if (sortMode === 'default') return groups
    if (sortMode === 'rarest') {
      const rate = (group: AchievementGroup) => {
        const players = group.item.playerCount || 0
        if (players <= 0) return 1
        return (group.item.unlockedPlayers ?? 0) / players
      }
      return [...groups].sort((a, b) => rate(a) - rate(b))
    }
    return [...groups].sort((a, b) => {
      const aTime = a.awardedAts[0] ? new Date(a.awardedAts[0]).getTime() : 0
      const bTime = b.awardedAts[0] ? new Date(b.awardedAts[0]).getTime() : 0
      return bTime - aTime
    })
  }, [data, sortMode])

  if (!data) return null

  return (
    <RNView>
      {showHeader ? (
        <RNView
          style={{
            marginBottom: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          <RNView style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
            <MCI name="trophy-variant" size={20} color="#EAB308" />
            <Text
              style={
                textColor
                  ? {color: textColor, fontWeight: '700', fontSize: 16}
                  : {fontWeight: '700', fontSize: 16}
              }>
              {t('achievements')}
            </Text>
          </RNView>
          <Text
            style={
              textColor
                ? {color: textColor, fontWeight: '700'}
                : {fontWeight: '700'}
            }>
            {data.counts.total}/{data.counts.available}
          </Text>
        </RNView>
      ) : null}
      <Text
        style={{
          marginBottom: 12,
          fontSize: 13,
          color: mutedColor ?? '#94A3B8',
        }}>
        {t('achievements_progress', {
          badges: data.counts.badges,
          trophies: data.counts.trophies,
        })}
      </Text>

      {data.unlocked.length > 0 ? (
        <>
          <RNView
            style={{
              marginBottom: 8,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.6,
                textTransform: 'uppercase',
                color: mutedColor ?? '#94A3B8',
              }}>
              {t('achievements_earned')}
            </Text>
            <RNView
              style={{
                flexDirection: 'row',
                overflow: 'hidden',
                borderRadius: 8,
                borderWidth: 1,
                borderColor: 'rgba(148,163,184,0.35)',
              }}>
              {(
                [
                  ['newest', t('achievements_sort_newest')],
                  ['rarest', t('achievements_sort_rarest')],
                  ['default', t('achievements_sort_default')],
                ] as const
              ).map(([mode, label]) => {
                const active = sortMode === mode
                return (
                  <Pressable
                    key={mode}
                    onPress={() => setSortMode(mode)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      backgroundColor: active
                        ? 'rgba(234,179,8,0.2)'
                        : 'transparent',
                    }}>
                    <RNText
                      style={{
                        fontSize: 11,
                        fontWeight: '600',
                        color: active ? (isDark ? '#FDE68A' : '#854D0E') : sortLabelColor,
                        opacity: active ? 1 : isDark ? 0.85 : 0.7,
                      }}>
                      {label}
                    </RNText>
                  </Pressable>
                )
              })}
            </RNView>
          </RNView>
          {unlockedSorted.map(group => (
            <AchievementRow
              key={group.key}
              item={group.item}
              lang={lang}
              locked={false}
              times={group.awardedAts.length}
              awardedAt={group.awardedAts[0] ?? null}
              onPress={() => setSelected(group)}
              mutedColor={mutedColor}
              textColor={textColor}
            />
          ))}
        </>
      ) : (
        <Text
          style={{
            marginBottom: 12,
            fontSize: 13,
            color: mutedColor ?? '#94A3B8',
          }}>
          {t('achievements_empty')}
        </Text>
      )}

      {data.locked.length > 0 ? (
        <>
          <Text
            style={{
              marginTop: 8,
              marginBottom: 8,
              fontSize: 11,
              fontWeight: '700',
              letterSpacing: 0.6,
              textTransform: 'uppercase',
              color: mutedColor ?? '#94A3B8',
            }}>
            {t('achievements_locked')}
          </Text>
          {data.locked.map(item => (
            <AchievementRow
              key={item.code}
              item={item}
              lang={lang}
              locked
              times={0}
              onPress={() =>
                setSelected({key: item.code, item, awardedAts: []})
              }
              mutedColor={mutedColor}
              textColor={textColor}
            />
          ))}
        </>
      ) : null}

      <Modal
        visible={!!selected}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}>
        <Pressable
          onPress={() => setSelected(null)}
          style={{
            flex: 1,
            justifyContent: 'center',
            backgroundColor: 'rgba(2,6,23,0.72)',
            padding: 20,
          }}>
          <Pressable
            onPress={() => {}}
            style={{
              maxHeight: '80%',
              borderRadius: 16,
              backgroundColor: '#0F172A',
              padding: 18,
            }}>
            {selected ? (
              <ScrollView>
                <Text style={{color: '#F8FAFC', fontSize: 18, fontWeight: '700'}}>
                  {pickLocalized(selected.item.name, lang)}
                  {selected.awardedAts.length > 1
                    ? ` ×${selected.awardedAts.length}`
                    : ''}
                </Text>
                <Text style={{marginTop: 6, color: '#CBD5E1', fontSize: 14}}>
                  {pickLocalized(selected.item.description, lang)}
                </Text>
                {selected.awardedAts.length > 0 ? (
                  <RNView style={{marginTop: 14}}>
                    <Text
                      style={{
                        color: '#94A3B8',
                        fontSize: 11,
                        fontWeight: '700',
                        letterSpacing: 0.6,
                        textTransform: 'uppercase',
                      }}>
                      {t('achievements_earned_on')}
                    </Text>
                    {selected.awardedAts.map((iso, index) => (
                      <Text
                        key={`${iso}:${index}`}
                        style={{marginTop: 6, color: '#E2E8F0', fontSize: 14}}>
                        {new Date(iso).toLocaleDateString()}
                      </Text>
                    ))}
                  </RNView>
                ) : (
                  <Text style={{marginTop: 14, color: '#94A3B8'}}>
                    {t('achievements_locked')}
                  </Text>
                )}
                <Pressable
                  onPress={() => setSelected(null)}
                  style={{
                    marginTop: 18,
                    borderRadius: 10,
                    backgroundColor: '#F8FAFC',
                    paddingVertical: 10,
                    alignItems: 'center',
                  }}>
                  <Text style={{color: '#0F172A', fontWeight: '700'}}>
                    {t('close')}
                  </Text>
                </Pressable>
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </RNView>
  )
}
