import {useChatColors} from '@/components/Messages/chatTheme'
import {ThemedText as Text} from '@/components/ThemedText'
import config from '@/config'
import {useAccount} from '@/hooks/useAccount'
import {useHideTabBar} from '@/hooks/useHideTabBar'
import Ionicons from '@expo/vector-icons/Ionicons'
import {useLocalSearchParams, useRouter} from 'expo-router'
import React, {useEffect, useRef, useState} from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native'

type SearchedPlayer = {
  id: number
  nickname?: string | null
  profile_picture?: string | null
}

function profileUri(pic?: string | null): string | null {
  if (!pic) return null
  if (/^https?:\/\//i.test(pic)) return pic
  return config.profileUrl + pic
}

function playerDisplayName(player: SearchedPlayer): string {
  return (player.nickname || '').trim() || 'Player'
}

export default function NewGroupScreen() {
  const account = useAccount()
  const accountRef = useRef(account)
  accountRef.current = account
  const router = useRouter()
  const params = useLocalSearchParams<{mode?: string}>()
  const colors = useChatColors()
  useHideTabBar()

  const [mode, setMode] = useState<'chat' | 'group'>(
    params.mode === 'group' ? 'group' : 'chat',
  )
  const [title, setTitle] = useState('')
  const [query, setQuery] = useState('')
  const [people, setPeople] = useState<SearchedPlayer[]>([])
  const [searching, setSearching] = useState(false)
  const [picked, setPicked] = useState<Array<{id: number; label: string}>>([])
  const [busy, setBusy] = useState(false)
  const [openingPlayerId, setOpeningPlayerId] = useState<number | null>(null)
  const searchSeqRef = useRef(0)

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      searchSeqRef.current += 1
      setPeople([])
      setSearching(false)
      return
    }
    const seq = ++searchSeqRef.current
    setSearching(true)
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const res = await accountRef.current.SearchChatPlayers(trimmed)
          if (searchSeqRef.current !== seq) return
          if (res?.status === 'ok' && Array.isArray(res.data)) {
            setPeople(res.data)
          } else {
            setPeople([])
          }
        } catch {
          if (searchSeqRef.current === seq) setPeople([])
        } finally {
          if (searchSeqRef.current === seq) setSearching(false)
        }
      })()
    }, 220)
    return () => clearTimeout(timer)
  }, [query])

  async function startDirectChat(player: SearchedPlayer) {
    if (openingPlayerId != null || busy) return
    setOpeningPlayerId(player.id)
    try {
      const res = await account.EnsureDirectConversation(player.id)
      const conversationId = Number(res?.data?.id)
      if (res?.status === 'ok' && conversationId > 0) {
        router.replace(`/messages/c/${conversationId}` as any)
        return
      }
      router.replace({
        pathname: `/messages/${player.id}` as any,
        params: {from: playerDisplayName(player)},
      })
    } catch {
      Alert.alert('Error', 'Could not open chat')
    } finally {
      setOpeningPlayerId(null)
    }
  }

  async function createGroup() {
    if (!title.trim() || busy) return
    setBusy(true)
    try {
      const res = await account.CreateGroupConversation(
        title.trim(),
        picked.map(p => p.id),
      )
      if (res?.status === 'ok' && res.data?.id) {
        router.replace(`/messages/c/${res.data.id}` as any)
      } else {
        Alert.alert('Error', 'Could not create group')
      }
    } catch {
      Alert.alert('Error', 'Could not create group')
    } finally {
      setBusy(false)
    }
  }

  function togglePicked(player: SearchedPlayer) {
    const label = playerDisplayName(player)
    setPicked(current =>
      current.some(item => item.id === player.id)
        ? current.filter(item => item.id !== player.id)
        : [...current, {id: player.id, label}],
    )
  }

  const trimmedQuery = query.trim()

  return (
    <View style={{flex: 1, backgroundColor: colors.page}}>
      <View
        style={{
          flexDirection: 'row',
          padding: 12,
          gap: 8,
          backgroundColor: colors.card,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
        }}>
        {(
          [
            ['chat', 'New chat', 'chatbubble-outline'],
            ['group', 'New group', 'people-outline'],
          ] as const
        ).map(([id, label, icon]) => {
          const active = mode === id
          return (
            <Pressable
              key={id}
              onPress={() => setMode(id)}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                height: 36,
                borderRadius: 8,
                backgroundColor: active ? colors.accent : colors.page,
                borderWidth: 1,
                borderColor: active ? colors.accent : colors.line,
              }}>
              <Ionicons
                name={icon}
                size={16}
                color={active ? '#fff' : colors.muted}
              />
              <Text
                className="text-sm font-semibold"
                style={{color: active ? '#fff' : colors.ink}}>
                {label}
              </Text>
            </Pressable>
          )
        })}
      </View>

      {mode === 'group' ? (
        <View
          style={{
            padding: 12,
            gap: 10,
            borderBottomWidth: 1,
            borderBottomColor: colors.line,
            backgroundColor: colors.card,
          }}>
          <View style={{flexDirection: 'row', gap: 8}}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Group name"
              placeholderTextColor={colors.muted}
              maxLength={50}
              style={{
                flex: 1,
                height: 40,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 8,
                paddingHorizontal: 12,
                color: colors.ink,
              }}
            />
            <Pressable
              onPress={() => void createGroup()}
              disabled={!title.trim() || busy}
              style={{
                backgroundColor: colors.accent,
                borderRadius: 8,
                paddingHorizontal: 14,
                justifyContent: 'center',
                opacity: !title.trim() || busy ? 0.5 : 1,
              }}>
              {busy ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text className="font-semibold" style={{color: '#fff'}}>
                  Create
                </Text>
              )}
            </Pressable>
          </View>
          {picked.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{gap: 6}}>
              {picked.map(item => (
                <Pressable
                  key={item.id}
                  onPress={() =>
                    setPicked(current =>
                      current.filter(member => member.id !== item.id),
                    )
                  }
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 16,
                    backgroundColor: colors.mine,
                  }}>
                  <Text className="text-xs" style={{color: colors.ink}}>
                    {item.label}
                  </Text>
                  <Ionicons name="close" size={14} color={colors.muted} />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
        </View>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          margin: 12,
          height: 40,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 8,
          paddingHorizontal: 10,
          gap: 8,
          backgroundColor: colors.card,
        }}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by nickname"
          placeholderTextColor={colors.muted}
          autoFocus={mode === 'chat'}
          autoCorrect={false}
          returnKeyType="search"
          style={{
            flex: 1,
            height: '100%',
            color: colors.ink,
          }}
        />
        {searching ? (
          <ActivityIndicator size="small" color={colors.muted} />
        ) : query.length > 0 ? (
          <Pressable
            accessibilityLabel="Clear search"
            onPress={() => setQuery('')}
            hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={trimmedQuery.length < 2 ? [] : people}
        keyExtractor={item => String(item.id)}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={20}
        maxToRenderPerBatch={20}
        windowSize={10}
        ListEmptyComponent={
          trimmedQuery.length < 2 ? (
            <View
              style={{
                paddingHorizontal: 16,
                paddingVertical: 24,
                alignItems: 'center',
              }}>
              <Text
                className="text-sm"
                style={{color: colors.muted, textAlign: 'center'}}>
                {mode === 'chat'
                  ? 'Type at least 2 characters to find a player and start a chat.'
                  : 'Type at least 2 characters to find players to add to the group.'}
              </Text>
            </View>
          ) : !searching ? (
            <View
              style={{
                paddingHorizontal: 16,
                paddingVertical: 24,
                alignItems: 'center',
              }}>
              <Text
                className="text-sm"
                style={{color: colors.muted, textAlign: 'center'}}>
                No players found
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({item: player}) => {
          const displayName = playerDisplayName(player)
          const avatar = profileUri(player.profile_picture)
          const initial = (displayName.trim()[0] || '?').toUpperCase()
          const on =
            mode === 'group' && picked.some(item => item.id === player.id)
          const opening = openingPlayerId === player.id
          return (
            <Pressable
              onPress={() =>
                mode === 'chat'
                  ? void startDirectChat(player)
                  : togglePicked(player)
              }
              disabled={openingPlayerId != null}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 16,
                paddingVertical: 10,
                gap: 12,
                backgroundColor: on ? colors.mine : colors.card,
                borderBottomWidth: 1,
                borderBottomColor: colors.line,
              }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  flex: 1,
                }}>
                {avatar ? (
                  <Image
                    source={{uri: avatar}}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: colors.line,
                    }}
                  />
                ) : (
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: colors.mine,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text
                      className="font-semibold"
                      style={{color: colors.accent}}>
                      {initial}
                    </Text>
                  </View>
                )}
                <View style={{flex: 1}}>
                  <Text
                    className="text-base font-medium"
                    numberOfLines={1}
                    style={{color: colors.ink}}>
                    {displayName}
                  </Text>
                </View>
              </View>

              {mode === 'chat' ? (
                opening ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={20}
                    color={colors.accent}
                  />
                )
              ) : (
                <Text
                  className="text-sm font-semibold"
                  style={{color: colors.accent}}>
                  {on ? 'Added' : 'Add'}
                </Text>
              )}
            </Pressable>
          )
        }}
      />
    </View>
  )
}
