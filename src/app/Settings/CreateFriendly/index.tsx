import Button from '@/components/Button'
import {ThemedText as Text} from '@/components/ThemedText'
import {ThemedView as View} from '@/components/ThemedView'
import {Colors} from '@/constants/Colors'
import {useLeagueContext} from '@/context/LeagueContext'
import {useNetwork} from '@/hooks/useNetwork'
import {formatBangkokWeekdayDate} from '@/lib/bangkokTime'
import MCI from '@expo/vector-icons/MaterialCommunityIcons'
import {Stack, useFocusEffect, useRouter} from 'expo-router'
import React, {useCallback, useState} from 'react'
import {useTranslation} from 'react-i18next'
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  useColorScheme,
  View as RNView,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

type FriendlyRow = {
  id: number
  date: string
  status_id: number
  home_team_name: string
  away_team_name: string
  venue_name?: string | null
  in_progress?: boolean
}

export default function FriendliesScreen() {
  const {t} = useTranslation()
  const router = useRouter()
  const colorScheme = useColorScheme() ?? 'light'
  const colors = Colors[colorScheme]
  const isDark = colorScheme === 'dark'
  const insets = useSafeAreaInsets()
  const {Get, Delete} = useNetwork()
  const {state, RefreshUpcoming} = useLeagueContext()
  const loggedIn = Boolean(state.user?.id)
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<FriendlyRow[]>([])
  const [busyId, setBusyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    if (!loggedIn) {
      setRows([])
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      const res = await Get('/matches/friendly')
      setRows(Array.isArray(res?.matches) ? res.matches : [])
    } catch (e) {
      console.error('Friendlies load error:', e)
    } finally {
      setLoading(false)
    }
    // Get is recreated each render; reload on focus, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn])

  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const remove = (row: FriendlyRow) => {
    Alert.alert(t('friendly_delete_match'), t('friendly_delete_match_confirm'), [
      {text: t('cancel'), style: 'cancel'},
      {
        text: t('friendly_delete_match'),
        style: 'destructive',
        onPress: async () => {
          try {
            setBusyId(row.id)
            const res = await Delete(`/matches/friendly?id=${row.id}`)
            if (res?.status !== 'ok') {
              Alert.alert(
                t('error'),
                res?.error === 'friendly_in_progress'
                  ? t('friendly_in_progress_warning')
                  : res?.error === 'friendly_completed'
                    ? t('friendly_completed_locked')
                    : t('friendly_create_failed'),
              )
              return
            }
            await RefreshUpcoming()
            await load()
          } finally {
            setBusyId(null)
          }
        },
      },
    ])
  }

  const clearLive = (row: FriendlyRow) => {
    Alert.alert(t('friendly_clear_live'), t('friendly_clear_live_confirm'), [
      {text: t('cancel'), style: 'cancel'},
      {
        text: t('friendly_clear_live'),
        style: 'destructive',
        onPress: async () => {
          try {
            setBusyId(row.id)
            const res = await Delete(`/matches/friendly?id=${row.id}&live=1`)
            if (res?.status !== 'ok') {
              Alert.alert(t('error'), t('friendly_create_failed'))
              return
            }
            Alert.alert(t('friendly_clear_live_done'))
            await load()
          } finally {
            setBusyId(null)
          }
        },
      },
    ])
  }

  return (
    <View className="flex-1">
      <Stack.Screen
        options={{
          title: t('friendlies'),
          headerBackTitle: t('back'),
        }}
      />
      {!loggedIn ? (
        <RNView className="flex-1 items-center justify-center px-6">
          <MCI name="account-lock-outline" size={48} color={colors.icon} />
          <Text className="mt-3 text-center text-base font-semibold">
            {t('friendly_login_required')}
          </Text>
          <RNView className="mt-4 w-full max-w-xs">
            <Button onPress={() => router.push('/Auth')}>{t('login')}</Button>
          </RNView>
        </RNView>
      ) : loading ? (
        <RNView className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </RNView>
      ) : (
        <ScrollView
          contentContainerStyle={{
            padding: 16,
            paddingBottom: insets.bottom + 24,
            gap: 12,
          }}>
          <Button
            onPress={() => router.push('/Settings/CreateFriendly/Form' as any)}>
            {t('friendly_new')}
          </Button>
          {rows.length === 0 ? (
            <Text className="mt-4 text-center text-sm">{t('friendly_empty')}</Text>
          ) : (
            rows.map(row => {
              const completed = Number(row.status_id) === 3
              const locked = Boolean(row.in_progress) && !completed
              return (
                <RNView
                  key={row.id}
                  style={{
                    borderWidth: 1,
                    borderColor: isDark ? '#334155' : '#e2e8f0',
                    borderRadius: 12,
                    padding: 12,
                    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
                    gap: 8,
                  }}>
                  <Text className="text-xs" style={{color: colors.icon}}>
                    {formatBangkokWeekdayDate(row.date)} · #{row.id}
                  </Text>
                  <Text className="text-base font-semibold">
                    {row.home_team_name} vs {row.away_team_name}
                  </Text>
                  {row.venue_name ? (
                    <Text className="text-xs">{row.venue_name}</Text>
                  ) : null}
                  {locked ? (
                    <Text className="text-xs" style={{color: '#b45309'}}>
                      {t('friendly_in_progress_warning')}
                    </Text>
                  ) : null}
                  {completed ? (
                    <Text className="text-xs">{t('friendly_completed_locked')}</Text>
                  ) : null}
                  <RNView className="flex-row flex-wrap gap-2">
                    {locked ? (
                      <Pressable
                        disabled={busyId === row.id}
                        onPress={() => clearLive(row)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: 8,
                          backgroundColor: '#b45309',
                        }}>
                        <Text style={{color: '#fff', fontWeight: '700'}}>
                          {t('friendly_clear_live')}
                        </Text>
                      </Pressable>
                    ) : completed ? null : (
                      <>
                        <Pressable
                          disabled={busyId === row.id}
                          onPress={() =>
                            router.push(
                              `/Settings/CreateFriendly/Form?matchId=${row.id}` as any,
                            )
                          }
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderRadius: 8,
                            backgroundColor: '#0a7ea4',
                          }}>
                          <Text style={{color: '#fff', fontWeight: '700'}}>
                            {t('friendly_edit_match')}
                          </Text>
                        </Pressable>
                        <Pressable
                          disabled={busyId === row.id}
                          onPress={() => remove(row)}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderRadius: 8,
                            backgroundColor: '#b91c1c',
                          }}>
                          <Text style={{color: '#fff', fontWeight: '700'}}>
                            {t('friendly_delete_match')}
                          </Text>
                        </Pressable>
                      </>
                    )}
                  </RNView>
                </RNView>
              )
            })
          )}
        </ScrollView>
      )}
    </View>
  )
}
