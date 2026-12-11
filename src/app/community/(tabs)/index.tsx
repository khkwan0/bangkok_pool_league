import CommunityFeed from '@/components/community/CommunityFeed'
import {useLocalSearchParams} from 'expo-router'

export default function CommunityScreen() {
  const {posted} = useLocalSearchParams<{posted?: string}>()
  const postedBatch = Array.isArray(posted) ? posted[0] : posted
  return <CommunityFeed postedBatch={postedBatch} />
}
