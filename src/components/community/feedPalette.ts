import {useColorScheme} from 'react-native'

export type FeedPalette = {
  dark: boolean
  screen: string
  text: string
  secondary: string
  hairline: string
  heart: string
  icon: string
  dot: string
  dotOn: string
}

export function useFeedPalette(): FeedPalette {
  const dark = useColorScheme() === 'dark'
  return {
    dark,
    screen: dark ? '#000000' : '#FFFFFF',
    text: dark ? '#FAFAFA' : '#111111',
    secondary: dark ? '#A8A8A8' : '#737373',
    hairline: dark ? '#262626' : '#EFEFEF',
    heart: '#ED4956',
    icon: dark ? '#FAFAFA' : '#262626',
    dot: dark ? '#555555' : '#C7C7C7',
    dotOn: dark ? '#FAFAFA' : '#262626',
  }
}
