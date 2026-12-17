import {
  MessageSocketDot,
  MessageSocketProvider,
} from '@/components/Messages/MessageSocketStatus'
import {useStackContentSafeStyle} from '@/hooks/useStackContentSafeStyle'
import {Stack} from 'expo-router'
import {useTranslation} from 'react-i18next'

export default function CommunityLayout() {
  const {t} = useTranslation()
  const contentStyle = useStackContentSafeStyle()

  return (
    <MessageSocketProvider>
      <Stack screenOptions={{contentStyle}}>
        <Stack.Screen name="(tabs)" options={{headerShown: false}} />
        <Stack.Screen name="create" options={{headerShown: false}} />
        <Stack.Screen name="post/[batchId]" options={{headerShown: false}} />
        <Stack.Screen name="tag/[tag]" options={{headerShown: false}} />
        <Stack.Screen
          name="c/[conversationId]"
          options={{
            headerShown: true,
            title: t('messages'),
            headerBackTitle: t('back'),
            headerRight: () => <MessageSocketDot />,
          }}
        />
        <Stack.Screen
          name="p/[playerId]"
          options={{
            headerShown: true,
            title: t('messages'),
            headerBackTitle: t('back'),
          }}
        />
      </Stack>
    </MessageSocketProvider>
  )
}
