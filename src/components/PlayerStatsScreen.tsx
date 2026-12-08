import PlayerStatistics from '@/components/PlayerStatistics'
import {useLeague} from '@/hooks/useLeague'
import {useNavigation} from 'expo-router'
import React from 'react'
import {ActivityIndicator, View} from 'react-native'

interface PlayerInfo {
  player_id: number
  name?: string
  firstname?: string
  lastname?: string
  nationality?: {en: string}
  flag?: string
  profile_picture?: string
  gender?: string
  pic?: string | null
}

export default function PlayerStatsScreen({playerId}: {playerId: number}) {
  const league = useLeague()
  const [playerInfo, setPlayerInfo] = React.useState<PlayerInfo | null>(null)
  const [isLoading, setIsLoading] = React.useState(false)
  const navigation = useNavigation()

  React.useEffect(() => {
    navigation.setOptions({
      headerTitle: playerInfo?.name,
    })
  }, [playerInfo, navigation])

  React.useEffect(() => {
    async function getPlayerInfo(id: number) {
      try {
        setIsLoading(true)
        const info = await league.GetPlayerStatsInfo(id)
        setPlayerInfo(info)
      } catch (e) {
        console.error(e)
      } finally {
        setIsLoading(false)
      }
    }

    if (playerId) {
      getPlayerInfo(playerId)
    }
  }, [playerId])

  if (isLoading) {
    return (
      <View className="flex-1 justify-center items-center">
        <ActivityIndicator size="large" />
      </View>
    )
  }

  if (playerInfo) {
    return <PlayerStatistics playerInfo={playerInfo} />
  }

  return null
}
