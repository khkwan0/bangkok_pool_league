import CommunityFeed from '@/components/community/CommunityFeed'
import {useLocalSearchParams} from 'expo-router'

export default function GalleryTagScreen() {
  const {tag} = useLocalSearchParams<{tag?: string}>()
  const value = (Array.isArray(tag) ? tag[0] : tag) || ''
  return <CommunityFeed tag={value} />
}
