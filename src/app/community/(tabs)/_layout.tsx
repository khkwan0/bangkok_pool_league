import {BlurView} from 'expo-blur'
import {Tabs, usePathname, useRouter} from 'expo-router'
import {Platform, Pressable, StyleSheet, View} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {useTranslation} from 'react-i18next'
import Svg, {Path, Rect} from 'react-native-svg'

function HomeIcon({active}: {active: boolean}) {
  if (active) {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Path
          d="M11.35 2.82a1 1 0 0 1 1.3 0l8 6.86A1 1 0 0 1 21 10.44V20a1.5 1.5 0 0 1-1.5 1.5h-4.75a.75.75 0 0 1-.75-.75V15.5a2 2 0 0 0-4 0v5.25a.75.75 0 0 1-.75.75H4.5A1.5 1.5 0 0 1 3 20v-9.56a1 1 0 0 1 .35-.76l8-6.86Z"
          fill="#FFFFFF"
        />
      </Svg>
    )
  }
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M11.35 2.82a1 1 0 0 1 1.3 0l8 6.86A1 1 0 0 1 21 10.44V20a1.5 1.5 0 0 1-1.5 1.5h-4.75a.75.75 0 0 1-.75-.75V15.5a2 2 0 0 0-4 0v5.25a.75.75 0 0 1-.75.75H4.5A1.5 1.5 0 0 1 3 20v-9.56a1 1 0 0 1 .35-.76l8-6.86Z"
        stroke="#FFFFFF"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
    </Svg>
  )
}

function ReelsIcon({active}: {active: boolean}) {
  if (active) {
    return (
      <Svg width={23} height={23} viewBox="0 0 24 24" fill="none">
        <Rect x={3} y={3} width={18} height={18} rx={5.5} fill="#FFFFFF" />
        <Path
          d="M10.1 8.85a.65.65 0 0 1 1-.54l4.55 3.15a.65.65 0 0 1 0 1.08l-4.55 3.15a.65.65 0 0 1-1-.54v-6.3Z"
          fill="#121418"
        />
      </Svg>
    )
  }
  return (
    <Svg width={23} height={23} viewBox="0 0 24 24" fill="none">
      <Rect
        x={3}
        y={3}
        width={18}
        height={18}
        rx={5.5}
        stroke="#FFFFFF"
        strokeWidth={1.9}
      />
      <Path
        d="M10.1 8.85a.65.65 0 0 1 1-.54l4.55 3.15a.65.65 0 0 1 0 1.08l-4.55 3.15a.65.65 0 0 1-1-.54v-6.3Z"
        fill="#FFFFFF"
      />
    </Svg>
  )
}

function DirectIcon({active}: {active: boolean}) {
  if (active) {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Path
          d="M21.44 3.47a1.1 1.1 0 0 0-1.15-.22L3.2 9.88a1.05 1.05 0 0 0-.08 1.93l6.58 3.01 8.2-6.64a.55.55 0 0 1 .74.8l-6.63 8.2 3.01 6.58a1.05 1.05 0 0 0 1.93-.08l6.63-17.09a1.1 1.1 0 0 0-.14-1.12Z"
          fill="#FFFFFF"
        />
      </Svg>
    )
  }
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21.2 3.55 3.45 10.3a.75.75 0 0 0-.05 1.38l6.75 3.12 3.12 6.75a.75.75 0 0 0 1.38-.05L21.4 3.75a.2.2 0 0 0-.2-.2Z"
        stroke="#FFFFFF"
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
      <Path
        d="M10.15 14.8 21.1 3.7"
        stroke="#FFFFFF"
        strokeWidth={1.9}
        strokeLinecap="round"
      />
    </Svg>
  )
}

function ProfileIcon({active}: {active: boolean}) {
  if (active) {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 12.2a3.35 3.35 0 1 0 0-6.7 3.35 3.35 0 0 0 0 6.7Z"
          fill="#FFFFFF"
        />
        <Path
          d="M5.2 19.35c.4-3.15 2.55-5.05 6.8-5.05s6.4 1.9 6.8 5.05"
          stroke="#FFFFFF"
          strokeWidth={1.9}
          strokeLinecap="round"
        />
      </Svg>
    )
  }
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 12.2a3.35 3.35 0 1 0 0-6.7 3.35 3.35 0 0 0 0 6.7Z"
        stroke="#FFFFFF"
        strokeWidth={1.9}
      />
      <Path
        d="M5.2 19.1a6.9 6.9 0 0 1 13.6 0"
        stroke="#FFFFFF"
        strokeWidth={1.9}
        strokeLinecap="round"
      />
    </Svg>
  )
}

function CommunityTabBar() {
  const {t} = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const insets = useSafeAreaInsets()
  const isMessages = pathname?.endsWith('/messages')
  const isReels = pathname?.endsWith('/reels')
  const isProfile = pathname?.endsWith('/activity')
  const isHome = !isMessages && !isReels && !isProfile
  const bottomOffset = Math.max(insets.bottom - 18, 12)

  const content = (
    <View style={styles.tabBarInner}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{selected: isHome}}
        accessibilityLabel="Home"
        onPress={() => router.replace('/community')}
        style={[styles.tabItem, isHome && styles.tabItemActive]}>
        <HomeIcon active={isHome} />
      </Pressable>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{selected: isReels}}
        accessibilityLabel="Reels"
        onPress={() => router.replace('/community/reels')}
        style={[styles.tabItem, isReels && styles.tabItemActive]}>
        <ReelsIcon active={isReels} />
      </Pressable>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{selected: isMessages}}
        accessibilityLabel="Messages"
        onPress={() => router.replace('/community/messages')}
        style={[styles.tabItem, isMessages && styles.tabItemActive]}>
        <DirectIcon active={isMessages} />
      </Pressable>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{selected: isProfile}}
        accessibilityLabel={t('community_activity')}
        onPress={() => router.replace('/community/activity')}
        style={[styles.tabItem, isProfile && styles.tabItemActive]}>
        <ProfileIcon active={isProfile} />
      </Pressable>
    </View>
  )

  return (
    <View
      pointerEvents="box-none"
      style={[styles.tabBarWrap, {bottom: bottomOffset}]}>
      {Platform.OS === 'ios' ? (
        <BlurView intensity={48} tint="dark" style={styles.tabBarOuter}>
          {content}
        </BlurView>
      ) : (
        <View style={[styles.tabBarOuter, styles.tabBarOuterAndroid]}>
          {content}
        </View>
      )}
    </View>
  )
}

export default function CommunityLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
      }}
      tabBar={() => <CommunityTabBar />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="reels" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="activity" />
    </Tabs>
  )
}

const styles = StyleSheet.create({
  tabBarWrap: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  tabBarOuter: {
    width: '100%',
    maxWidth: 420,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.13)',
    backgroundColor: 'rgba(14, 17, 22, 0.72)',
  },
  tabBarOuterAndroid: {
    backgroundColor: 'rgba(18, 21, 26, 0.96)',
  },
  tabBarInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
  },
  tabItem: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabItemActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
})
