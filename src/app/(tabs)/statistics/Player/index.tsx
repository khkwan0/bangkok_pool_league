import PlayerStatsScreen from '@/components/PlayerStatsScreen'
import {useLocalSearchParams} from 'expo-router'
import React from 'react'

export default function PlayerStats() {
  const {params} = useLocalSearchParams()
  const {playerId} = JSON.parse(params as string)

  return <PlayerStatsScreen playerId={playerId} />
}
