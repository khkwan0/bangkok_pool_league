/* eslint-disable react-hooks/exhaustive-deps */
import Row from '@/components/Row'
import config from '@/config'
import {RankingScoreInfoButton} from '@/components/Statistics/RankingScoreInfo'
import StatsScopeChips from '@/components/Statistics/StatsScopeChips'
import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import {MiniSeasonChips} from '@/components/mini-leagues/MiniSeasonChips'
import {useStatsScope} from '@/context/StatsScopeContext'
import {useRouter} from 'expo-router'
import {useLeagueSeasonSelection} from '@/hooks/useLeagueSeasonSelection'
import {useNetwork} from '@/hooks/useNetwork'
import {useTabListContentContainerStyle} from '@/hooks/useTabListContentContainerStyle'
import {useTheme} from 'expo-router/react-navigation'
import React, {useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  TouchableHighlight,
  useColorScheme,
} from 'react-native'

type PlayerRanking = {
  playerId: number
  nickname: string
  profile_picture?: string
  played: number
  won: number
  points: number
  win_percentage?: number
  winRatio?: number
  winRatioDisp?: string
  score?: number
  scoreDisp?: string
  rank?: number
}

type DivisionPlayerRankings = {
  division_id: number
  division_name: string
  players: PlayerRanking[]
}

function formatPoints(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function DivisionJumpChips({
  divisions,
  selectedName,
  onSelect,
}: {
  divisions: DivisionPlayerRankings[]
  selectedName: string | null
  onSelect: (name: string, index: number) => void
}) {
  const {colors} = useTheme()

  if (divisions.length <= 1) return null

  return (
    <View className="mb-1 mt-1">
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {divisions.map((division, index) => {
          const active = division.division_name === selectedName
          return (
            <Pressable
              key={`division-chip-${division.division_name}-${index}`}
              accessibilityRole="button"
              accessibilityState={{selected: active}}
              accessibilityLabel={division.division_name}
              onPress={() => onSelect(division.division_name, index)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 16,
                marginRight: 8,
                backgroundColor: active ? colors.primary : colors.background,
                borderWidth: 1,
                borderColor: active ? colors.primary : '#8884',
              }}>
              <Text
                numberOfLines={1}
                style={{
                  color: active ? '#fff' : colors.text,
                  fontWeight: active ? '700' : '500',
                  fontSize: 13,
                }}>
                {division.division_name}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}

function PlayerRow({
  player,
  index,
  onPress,
}: {
  player: PlayerRanking
  index: number
  onPress: (playerId: number) => void
}) {
  const score =
    player.scoreDisp ??
    player.winRatioDisp ??
    (player.score !== undefined
      ? player.score.toFixed(2)
      : player.winRatio !== undefined
        ? player.winRatio.toFixed(2)
        : '0.00')

  const colorScheme = useColorScheme()
  return (
    <TouchableHighlight
      onPress={() => onPress(player.playerId)}
      underlayColor={colorScheme === 'dark' ? '#4b5563' : '#cbd5e1'}
      className="border-b border-gray-200 dark:border-gray-700">
      <View
        style={{backgroundColor: 'transparent'}}
        className="flex-row items-center py-4 px-4">
      <View style={{flex: 1, backgroundColor: 'transparent'}}>
        <Text className="font-medium">#{index + 1}</Text>
      </View>
      <View
        style={{
          flex: 4,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: 'transparent',
        }}>
        {player.profile_picture ? (
          <Image
            source={{
              uri: player.profile_picture.startsWith('http')
                ? player.profile_picture
                : config.profileUrl + player.profile_picture,
            }}
            style={{width: 28, height: 28, borderRadius: 14}}
          />
        ) : (
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colorScheme === 'dark' ? '#374151' : '#e5e7eb',
            }}>
            <Text className="text-xs font-semibold">
              {player.nickname?.charAt(0)?.toUpperCase() ?? '?'}
            </Text>
          </View>
        )}
        <Text className="font-medium flex-shrink" numberOfLines={1}>
          {player.nickname}
        </Text>
      </View>
      <View style={{flex: 1, backgroundColor: 'transparent'}} className="items-center">
        <Text>{formatPoints(player.played)}</Text>
      </View>
      <View style={{flex: 1, backgroundColor: 'transparent'}} className="items-center">
        <Text>{formatPoints(player.won)}</Text>
      </View>
      <View style={{flex: 1, backgroundColor: 'transparent'}} className="items-center">
        <Text>{score}</Text>
      </View>
      </View>
    </TouchableHighlight>
  )
}

function DivisionHeader({divisionName}: {divisionName: string}) {
  const {t} = useTranslation()

  return (
    <>
      <View className="px-4 py-3 bg-gray-100 dark:bg-gray-800">
        <Text type="title" className="text-lg font-bold">
          {divisionName}
        </Text>
      </View>
      <View className="px-4 py-2 bg-gray-50 dark:bg-gray-900">
        <Row alignItems="center">
          <View style={{flex: 0.5}} />
          <View style={{flex: 4}}>
            <Text className="font-bold text-sm">{t('player')}</Text>
          </View>
          <View style={{flex: 1}} className="items-center">
            <Text className="font-bold text-sm">{t('played')}</Text>
          </View>
          <View style={{flex: 1}} className="items-center">
            <Text className="font-bold text-sm">{t('won')}</Text>
          </View>
          <View style={{flex: 1}} className="items-center">
            <Text className="font-bold text-sm">{t('score')}</Text>
          </View>
        </Row>
      </View>
    </>
  )
}

export default function PlayerRankings({
  season,
  divisionId,
}: {
  season?: number
  divisionId?: number
}) {
  const {t} = useTranslation()
  const {Get} = useNetwork()
  const {scope} = useStatsScope()
  const [rankings, setRankings] = useState<DivisionPlayerRankings[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDivision, setSelectedDivision] = useState<string | null>(null)
  const router = useRouter()
  const openPlayer = React.useCallback(
    (playerId: number) => {
      router.push(`/player/${playerId}` as any)
    },
    [router],
  )
  const [refreshing, setRefreshing] = React.useState(false)
  const [refreshTick, setRefreshTick] = React.useState(0)
  const listRef = React.useRef<
    SectionList<
      PlayerRanking,
      {division_id: number; division_name: string; data: PlayerRanking[]}
    >
  >(null)
  const listContentStyle = useTabListContentContainerStyle({paddingTop: 10})
  const {seasons, seasonId, setSeasonId, pastSeasonId} =
    useLeagueSeasonSelection(season)
  const effectiveSeason = seasons.length > 0 ? pastSeasonId : season

  const visibleDivisions = React.useMemo(
    () => rankings.filter(division => division.players.length > 0),
    [rankings],
  )

  const sections = React.useMemo(() => {
    const active =
      visibleDivisions.find(d => d.division_name === selectedDivision) ??
      visibleDivisions[0]
    if (!active) return []
    return [
      {
        division_id: active.division_id,
        division_name: active.division_name,
        data: active.players,
      },
    ]
  }, [visibleDivisions, selectedDivision])

  React.useEffect(() => {
    setSelectedDivision(visibleDivisions[0]?.division_name ?? null)
  }, [visibleDivisions])

  React.useEffect(() => {
    async function fetchRankings() {
      try {
        setIsLoading(true)
        setError(null)

        const queryParams: string[] = [`scope=${scope}`]
        if (effectiveSeason !== undefined && effectiveSeason !== null) {
          queryParams.push(`season=${effectiveSeason}`)
        }
        if (divisionId !== undefined && divisionId !== null) {
          queryParams.push(`division_id=${divisionId}`)
        }

        const queryString = '?' + queryParams.join('&')
        const endpoint = `/league/0/division/players/stats${queryString}`

        const res = await Get(endpoint)

        if (!res || (typeof res === 'object' && Object.keys(res).length === 0)) {
          console.warn(
            'Empty response from API - endpoint may not exist or returned error',
          )
          setError(
            'No data available. The API endpoint may not be available or returned an error.',
          )
          setRankings([])
          return
        }

        if (res && res.status === 'ok' && res.data) {
          const _rankings = Object.keys(res.data).map(key => ({
            division_name: key,
            players: res.data[key],
          }))
          setRankings(_rankings as DivisionPlayerRankings[])
          if (_rankings.length === 0) {
            setError('No player rankings found for the selected criteria.')
          }
        }
      } catch (e) {
        console.error('Failed to fetch player rankings:', e)
        const errorMessage =
          e instanceof Error ? e.message : 'Failed to load data'
        setError(errorMessage)
        setRankings([])
      } finally {
        setIsLoading(false)
        setRefreshing(false)
      }
    }

    fetchRankings()
  }, [effectiveSeason, divisionId, scope, refreshTick])

  const selectDivision = React.useCallback((name: string) => {
    setSelectedDivision(name)
    listRef.current?.scrollToLocation({
      sectionIndex: 0,
      itemIndex: 0,
      animated: false,
      viewPosition: 0,
    })
  }, [])

  return (
    <View className="flex-1">
      <View className="px-4 py-3 bg-gray-100 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 8,
          }}>
          <View style={{flex: 1}}>
            <StatsScopeChips hideBoth />
            <MiniSeasonChips
              seasons={seasons}
              seasonId={seasonId}
              onSelect={setSeasonId}
            />
            <DivisionJumpChips
              divisions={visibleDivisions}
              selectedName={selectedDivision}
              onSelect={selectDivision}
            />
          </View>
          <RankingScoreInfoButton size={22} />
        </View>
      </View>

      {isLoading ? (
        <View className="flex-1 justify-center items-center">
          <ActivityIndicator size="large" />
          <Text className="mt-4">{t('loading') || 'Loading...'}</Text>
        </View>
      ) : error ? (
        <View className="flex-1 justify-center items-center px-4">
          <Text className="text-red-500 text-center mb-2">{error}</Text>
          <Text className="text-gray-500 text-center text-sm">
            Please check the console for more details.
          </Text>
        </View>
      ) : visibleDivisions.length === 0 ? (
        <View className="flex-1 justify-center items-center px-4">
          <Text className="text-center mb-2">
            {t('no_data_available') || 'No data available'}
          </Text>
          <Text className="text-gray-500 text-center text-sm">
            Try adjusting the season or division filters.
          </Text>
        </View>
      ) : (
        <SectionList
          ref={listRef}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true)
                setRefreshTick(n => n + 1)
              }}
            />
          }
          contentContainerStyle={listContentStyle}
          sections={sections}
          stickySectionHeadersEnabled={false}
          initialNumToRender={20}
          windowSize={7}
          maxToRenderPerBatch={15}
          renderSectionHeader={({section}) => (
            <DivisionHeader divisionName={section.division_name} />
          )}
          renderItem={({item, index}) => (
            <PlayerRow player={item} index={index} onPress={openPlayer} />
          )}
          renderSectionFooter={() => <View className="mb-6" />}
          keyExtractor={(item, index) => `player-${item.playerId}-${index}`}
        />
      )}
    </View>
  )
}
