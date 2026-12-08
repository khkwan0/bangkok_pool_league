import PlayerStatsScreen from '@/components/PlayerStatsScreen'
import {useLocalSearchParams} from 'expo-router'
import React from 'react'

export default function PlayerStatsRoute() {
  const {id} = useLocalSearchParams<{id: string}>()
  const playerId = Number(id)

  return <PlayerStatsScreen playerId={playerId} />
}
