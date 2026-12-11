import {Thread} from '@/components/Messages/types'
import config from '@/config'
import {useLeagueContext} from '@/context/LeagueContext'
import {useAccount} from '@/hooks/useAccount'
import {Ionicons} from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {Image} from 'expo-image'
import {useFocusEffect, useRouter} from 'expo-router'
import {
  type ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import Svg, {Path} from 'react-native-svg'

type SearchedPlayer = {
  id: number
  nickname?: string | null
  firstname?: string | null
  lastname?: string | null
  profile_picture?: string | null
}

function profileUri(pic?: string | null): string | null {
  if (!pic) return null
  if (/^https?:\/\//i.test(pic)) return pic
  return config.profileUrl + pic
}

function inboxAvatarSource(
  item: Thread,
  apiBase: string,
  token: string,
): {uri: string; headers?: Record<string, string>} | null {
  if (item.kind === 'group') {
    const photo = item.photo
    if (!photo) return null
    if (/^https?:\/\//i.test(photo)) return {uri: photo}
    if (photo.startsWith('/')) {
      const base = apiBase.replace(/\/$/, '')
      return {
        uri: `${base}${photo}`,
        headers: token ? {Authorization: `Bearer ${token}`} : undefined,
      }
    }
    return {uri: config.profileUrl + photo}
  }
  const uri = profileUri(item.other_player_profile_picture)
  return uri ? {uri} : null
}

function threadDisplayName(item: Thread): string {
  const full = [item.other_player_firstname, item.other_player_lastname]
    .filter(Boolean)
    .join(' ')
    .trim()
  return (
    item.title ||
    item.other_player_nickname ||
    full ||
    item.participant_name ||
    item.participant_nickname ||
    item.sender_nickname ||
    'Player'
  )
}

function formatCompactAge(iso?: string | null): string {
  if (!iso) return ''
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (diffSec < 60) return 'now'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`
  const weeks = Math.floor(days / 7)
  return `${weeks}w`
}

function ComposeIcon() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M11 4H6.8C5.12 4 4.28 4 3.64 4.33a3 3 0 0 0-1.31 1.31C2 6.28 2 7.12 2 8.8v8.4c0 1.68 0 2.52.33 3.16a3 3 0 0 0 1.31 1.31C4.28 22 5.12 22 6.8 22h8.4c1.68 0 2.52 0 3.16-.33a3 3 0 0 0 1.31-1.31C20 19.72 20 18.88 20 17.2V13"
        stroke="#FFFFFF"
        strokeWidth={1.9}
        strokeLinecap="round"
      />
      <Path
        d="M18.38 2.88a2.12 2.12 0 0 1 3 3L12.5 14.76l-4 1 1-4 8.88-8.88Z"
        stroke="#FFFFFF"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
    </Svg>
  )
}

function AvatarCircle({
  source,
  name,
  size,
}: {
  source: {uri: string; headers?: Record<string, string>} | null
  name: string
  size: number
}) {
  const [failed, setFailed] = useState(false)
  const initial = (name.trim().charAt(0) || '?').toUpperCase()
  if (source && !failed) {
    return (
      <Image
        source={source}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: '#1E2228',
        }}
        contentFit="cover"
        transition={0}
        onError={() => setFailed(true)}
      />
    )
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: '#1E2228',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text
        style={{
          color: '#FFFFFF',
          fontSize: Math.round(size * 0.36),
          fontWeight: '600',
        }}>
        {initial}
      </Text>
    </View>
  )
}

export default function CommunityMessagesScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const {state, dispatch} = useLeagueContext()
  const account = useAccount()
  const accountRef = useRef(account)
  const dispatchRef = useRef(dispatch)
  accountRef.current = account
  dispatchRef.current = dispatch
  const searchInputRef = useRef<ComponentRef<typeof TextInput>>(null)
  const [query, setQuery] = useState('')
  const [threads, setThreads] = useState<Thread[]>(
    () => state.messageThreads ?? [],
  )
  const [searchedPlayers, setSearchedPlayers] = useState<SearchedPlayer[]>([])
  const [searchingPlayers, setSearchingPlayers] = useState(false)
  const [openingChat, setOpeningChat] = useState(false)
  const [token, setToken] = useState('')
  const [apiBase, setApiBase] = useState(config.apiUrl || '')

  useEffect(() => {
    void (async () => {
      const jwt = (await AsyncStorage.getItem('jwt')) || ''
      setToken(jwt)
      try {
        const saved = await AsyncStorage.getItem('api_url')
        if (saved?.trim()) setApiBase(saved.trim())
      } catch {
        // Keep default apiUrl.
      }
    })()
  }, [])

  useEffect(() => {
    if (state.messageThreads?.length > 0) {
      setThreads(state.messageThreads)
    }
  }, [state.messageThreads])

  useFocusEffect(
    useCallback(() => {
      if (!state.user?.id) return
      let cancelled = false
      void (async () => {
        try {
          const res = await accountRef.current.GetMessageThreads()
          if (!cancelled && res.status === 'ok' && Array.isArray(res.data)) {
            setThreads(res.data)
            dispatchRef.current({type: 'SET_MESSAGE_THREADS', payload: res.data})
          }
        } catch {
          // Keep cached threads.
        }
      })()
      return () => {
        cancelled = true
      }
    }, [state.user?.id]),
  )

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2 || !state.user?.id) {
      setSearchedPlayers(prev => (prev.length === 0 ? prev : []))
      setSearchingPlayers(prev => (prev ? false : prev))
      return
    }
    let cancelled = false
    setSearchingPlayers(true)
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const res = await accountRef.current.SearchChatPlayers(trimmed)
          if (!cancelled && res?.status === 'ok' && Array.isArray(res.data)) {
            setSearchedPlayers(res.data)
          }
        } catch {
          // Ignore search error.
        } finally {
          if (!cancelled) setSearchingPlayers(false)
        }
      })()
    }, 220)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, state.user?.id])

  const filteredThreads = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return threads.filter(t => !t.archived)
    return threads.filter(t => {
      const name = threadDisplayName(t).toLowerCase()
      const body = (
        t.last_message_preview ||
        t.last_message ||
        ''
      ).toLowerCase()
      return name.includes(q) || body.includes(q)
    })
  }, [query, threads])

  const extraPlayers = useMemo(() => {
    if (!query.trim()) return []
    const existingIds = new Set(
      filteredThreads
        .map(t => t.other_player_id)
        .filter((id): id is number => typeof id === 'number'),
    )
    return searchedPlayers.filter(
      p => p.id !== state.user?.id && !existingIds.has(p.id),
    )
  }, [filteredThreads, query, searchedPlayers, state.user?.id])

  const navigateToMessagesTabConversation = (conversationId: number) => {
    router.push(`/community/c/${conversationId}` as any)
  }

  const navigateToMessagesTabPlayer = (playerId: number, from: string) => {
    router.push({
      pathname: '/community/p/[playerId]',
      params: {playerId: String(playerId), from},
    } as any)
  }

  const startPrivateChatWithPlayer = async (
    playerId: number,
    displayName: string,
  ) => {
    if (openingChat) return
    setOpeningChat(true)
    try {
      const res = await account.EnsureDirectConversation(playerId)
      const conversationId = Number(res?.data?.id)
      if (res?.status === 'ok' && conversationId > 0) {
        navigateToMessagesTabConversation(conversationId)
        return
      }
      navigateToMessagesTabPlayer(playerId, displayName)
    } catch {
      Alert.alert('Error', 'Could not open chat')
    } finally {
      setOpeningChat(false)
    }
  }

  const openThread = (thread: Thread) => {
    const conversationId = thread.conversation_id || thread.id
    if (conversationId) {
      navigateToMessagesTabConversation(conversationId)
      return
    }
    if (thread.other_player_id) {
      void startPrivateChatWithPlayer(
        thread.other_player_id,
        threadDisplayName(thread),
      )
    }
  }

  const username =
    state.user?.nickname ||
    state.user?.first_name ||
    state.user?.firstname ||
    'Messages'
  const myAvatarUri = profileUri(state.user?.profile_picture)
  const myAvatarSource = myAvatarUri ? {uri: myAvatarUri} : null
  const isSearching = query.trim().length > 0

  type RowItem =
    | {type: 'thread'; key: string; thread: Thread}
    | {type: 'player'; key: string; player: SearchedPlayer}

  const rows = useMemo<RowItem[]>(() => {
    const threadRows: RowItem[] = filteredThreads.map((thread, idx) => ({
      type: 'thread',
      key: `t-${thread.conversation_id || thread.id || thread.other_player_id || idx}`,
      thread,
    }))
    const playerRows: RowItem[] = extraPlayers.map(player => ({
      type: 'player',
      key: `p-${player.id}`,
      player,
    }))
    return [...threadRows, ...playerRows]
  }, [extraPlayers, filteredThreads])

  return (
    <View style={[styles.screen, {paddingTop: insets.top}]}>
      <View style={styles.header}>
        <View style={styles.headerSideLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={12}
            onPress={() => router.back()}
            style={styles.backBtn}>
            <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
          </Pressable>
        </View>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {username}
          </Text>
          <Ionicons
            name="chevron-down"
            size={16}
            color="#FFFFFF"
            style={styles.headerChevron}
          />
        </View>
        <View style={styles.headerSideRight}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="New message"
            hitSlop={12}
            onPress={() => searchInputRef.current?.focus()}>
            <ComposeIcon />
          </Pressable>
        </View>
      </View>

      <FlatList
        data={rows}
        keyExtractor={item => item.key}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 16) + 88,
        }}
        ListHeaderComponent={
          <View>
            <View style={styles.searchPill}>
              <Ionicons name="search" size={19} color="#8E959E" />
              <TextInput
                ref={searchInputRef}
                value={query}
                onChangeText={setQuery}
                placeholder="Search"
                placeholderTextColor="#8E959E"
                style={styles.searchInput}
                returnKeyType="search"
                autoCorrect={false}
              />
              {query.length > 0 ? (
                <Pressable
                  hitSlop={8}
                  onPress={() => setQuery('')}
                  accessibilityLabel="Clear search">
                  <Ionicons name="close-circle" size={18} color="#8E959E" />
                </Pressable>
              ) : null}
            </View>

            {!isSearching ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.notesRow}>
                <Pressable
                  onPress={() => searchInputRef.current?.focus()}
                  style={styles.noteItem}>
                  <View style={styles.noteAvatarWrap}>
                    <AvatarCircle
                      source={myAvatarSource}
                      name={username}
                      size={78}
                    />
                    <View style={styles.noteBubbleWrap}>
                      <View style={styles.noteBubble}>
                        <Text style={styles.noteBubbleText} numberOfLines={2}>
                          Note...
                        </Text>
                      </View>
                      <View style={styles.noteTailDotLg} />
                      <View style={styles.noteTailDotSm} />
                    </View>
                  </View>
                  <Text style={styles.noteLabelMuted} numberOfLines={1}>
                    Your note
                  </Text>
                </Pressable>

                {threads
                  .filter(t => !t.archived)
                  .slice(0, 10)
                  .map((t, idx) => {
                    const name = threadDisplayName(t)
                    const avatarSrc = inboxAvatarSource(t, apiBase, token)
                    return (
                      <Pressable
                        key={String(
                          t.conversation_id ||
                            t.id ||
                            t.other_player_id ||
                            idx,
                        )}
                        onPress={() => openThread(t)}
                        style={styles.noteItem}>
                        <View style={styles.noteAvatarWrap}>
                          <AvatarCircle
                            source={avatarSrc}
                            name={name}
                            size={78}
                          />
                          <View style={styles.onlineDot} />
                        </View>
                        <Text style={styles.noteLabel} numberOfLines={1}>
                          {name}
                        </Text>
                      </Pressable>
                    )
                  })}
              </ScrollView>
            ) : null}

            <View
              style={[
                styles.sectionHeader,
                isSearching && styles.sectionHeaderSearching,
              ]}>
              <Text style={styles.sectionTitle}>Messages</Text>
              {!isSearching ? (
                <Pressable
                  hitSlop={8}
                  onPress={() => router.navigate('/messages' as any)}>
                  <Text style={styles.sectionAction}>Requests</Text>
                </Pressable>
              ) : searchingPlayers ? (
                <ActivityIndicator size="small" color="#8E959E" />
              ) : null}
            </View>
          </View>
        }
        renderItem={({item}) => {
          if (item.type === 'player') {
            const p = item.player
            const full = [p.firstname, p.lastname]
              .filter(Boolean)
              .join(' ')
              .trim()
            const name = p.nickname || full || 'Player'
            const uri = profileUri(p.profile_picture)
            return (
              <Pressable
                onPress={() => void startPrivateChatWithPlayer(p.id, name)}
                style={({pressed}) => (pressed ? styles.rowPressed : undefined)}>
                <View style={styles.threadRow}>
                  <AvatarCircle
                    source={uri ? {uri} : null}
                    name={name}
                    size={56}
                  />
                  <View style={styles.threadBody}>
                    <Text style={styles.threadName} numberOfLines={1}>
                      {name}
                    </Text>
                    <Text style={styles.threadPreview} numberOfLines={1}>
                      Start a chat
                    </Text>
                  </View>
                </View>
              </Pressable>
            )
          }

          const thread = item.thread
          const name = threadDisplayName(thread)
          const avatarSrc = inboxAvatarSource(thread, apiBase, token)
          const rawPreview = (
            thread.last_message_preview ||
            thread.last_message ||
            ''
          ).trim()
          const age = formatCompactAge(
            thread.last_message_at || thread.created_at,
          )
          const subtitle =
            rawPreview && age
              ? `${rawPreview} · ${age}`
              : rawPreview || (age ? `Active ${age} ago` : 'Sent')
          const unread = Boolean(
            thread.unread_count && thread.unread_count > 0,
          )

          return (
            <Pressable
              onPress={() => openThread(thread)}
              style={({pressed}) => (pressed ? styles.rowPressed : undefined)}>
              <View style={styles.threadRow}>
                <AvatarCircle source={avatarSrc} name={name} size={56} />
                <View style={styles.threadBody}>
                  <Text
                    style={[
                      styles.threadName,
                      unread && styles.threadNameUnread,
                    ]}
                    numberOfLines={1}>
                    {name}
                  </Text>
                  <Text
                    style={[
                      styles.threadPreview,
                      unread && styles.threadPreviewUnread,
                    ]}
                    numberOfLines={1}>
                    {subtitle}
                  </Text>
                </View>
                {unread ? <View style={styles.unreadDot} /> : null}
              </View>
            </Pressable>
          )
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {isSearching ? 'No users found' : 'No messages yet'}
            </Text>
          </View>
        }
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0B0E13',
  },
  header: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  headerSideLeft: {
    width: 52,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerSideRight: {
    width: 52,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  backBtn: {
    marginLeft: -5,
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  headerChevron: {
    marginTop: 2,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#25282E',
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 22,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
    paddingVertical: 0,
  },
  notesRow: {
    paddingHorizontal: 20,
    paddingTop: 32,
    paddingBottom: 4,
    gap: 20,
  },
  noteItem: {
    width: 84,
    alignItems: 'center',
  },
  noteAvatarWrap: {
    width: 78,
    height: 78,
    position: 'relative',
  },
  noteBubbleWrap: {
    position: 'absolute',
    top: -22,
    left: -4,
    alignItems: 'flex-start',
  },
  noteBubble: {
    backgroundColor: '#2B3038',
    borderRadius: 15,
    paddingHorizontal: 11,
    paddingVertical: 6,
    maxWidth: 86,
  },
  noteBubbleText: {
    color: '#A8B0BA',
    fontSize: 11.5,
    lineHeight: 14,
    textAlign: 'center',
  },
  noteTailDotLg: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2B3038',
    marginLeft: 14,
    marginTop: -2,
  },
  noteTailDotSm: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: '#2B3038',
    marginLeft: 19,
    marginTop: 1,
  },
  onlineDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#31C454',
    borderWidth: 3,
    borderColor: '#0B0E13',
  },
  noteLabel: {
    marginTop: 7,
    color: '#E5E7EB',
    fontSize: 12,
    textAlign: 'center',
    width: '100%',
  },
  noteLabelMuted: {
    marginTop: 7,
    color: '#A8B0BA',
    fontSize: 12,
    textAlign: 'center',
    width: '100%',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 18,
    marginBottom: 10,
  },
  sectionHeaderSearching: {
    marginTop: 16,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionAction: {
    color: '#9EA5AE',
    fontSize: 15.5,
    fontWeight: '600',
  },
  threadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  rowPressed: {
    opacity: 0.72,
  },
  threadBody: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
    gap: 3,
  },
  threadName: {
    color: '#F5F5F5',
    fontSize: 15.5,
    lineHeight: 20,
    fontWeight: '500',
  },
  threadNameUnread: {
    fontWeight: '700',
    color: '#FFFFFF',
  },
  threadPreview: {
    color: '#8E959E',
    fontSize: 14,
    lineHeight: 18,
  },
  threadPreviewUnread: {
    color: '#F5F5F5',
    fontWeight: '600',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0A84FF',
    marginLeft: 10,
  },
  empty: {
    paddingTop: 56,
    alignItems: 'center',
  },
  emptyText: {
    color: '#8E959E',
    fontSize: 15,
  },
})
