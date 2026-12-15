export type AchievementKind = 'badge' | 'trophy'
export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum'

export type LocalizedText = {
  en: string
  th: string
}

export type AchievementItem = {
  code: string
  sport: 'pool' | 'darts' | 'shared'
  kind: AchievementKind
  tier: AchievementTier
  icon: string
  name: LocalizedText
  description: LocalizedText
  silly: boolean
  /** True when this code can be earned more than once. */
  repeatable?: boolean
  /** 1-based occurrence for this unlock row. */
  count?: number
  awardedAt?: string
  meta?: Record<string, unknown> | null
  /** Players with merged_with_id = 0 who have earned this code. */
  unlockedPlayers?: number
  /** Players with merged_with_id = 0 used as the earn-rate denominator. */
  playerCount?: number
}

export type AchievementGroup = {
  key: string
  item: AchievementItem
  awardedAts: string[]
}

export function formatUnlockPercent(unlocked: number, playerCount: number): string {
  const unlockedCount = Math.max(0, Math.trunc(unlocked) || 0)
  const players = Math.max(0, Math.trunc(playerCount) || 0)
  if (players <= 0 || unlockedCount <= 0) return '0'
  if (unlockedCount >= players) return '100'
  const pct = (unlockedCount / players) * 100
  if (pct < 1) return '<1'
  if (pct > 99) return '>99'
  return String(Math.round(pct))
}

/** One card per achievement code. Dates are newest first. */
export function groupAchievements(items: AchievementItem[]): AchievementGroup[] {
  const order: string[] = []
  const groups = new Map<string, AchievementGroup>()
  for (const item of items) {
    const existing = groups.get(item.code)
    if (!existing) {
      order.push(item.code)
      groups.set(item.code, {
        key: item.code,
        item,
        awardedAts: item.awardedAt ? [item.awardedAt] : [],
      })
      continue
    }
    if (item.awardedAt) existing.awardedAts.push(item.awardedAt)
    if ((item.count ?? 0) > (existing.item.count ?? 0)) existing.item = item
  }
  return order.map(code => {
    const group = groups.get(code)!
    group.awardedAts.sort(
      (a, b) => new Date(b).getTime() - new Date(a).getTime(),
    )
    return group
  })
}

export type PlayerAchievements = {
  playerId: number
  leagueId: number
  sport: 'pool' | 'darts'
  unlocked: AchievementItem[]
  locked: AchievementItem[]
  counts: {
    badges: number
    trophies: number
    total: number
    available: number
  }
}

export type RecentAchievementUnlock = {
  id: number
  playerId: number
  playerNickname: string
  achievementCode: string
  achievementName: LocalizedText
  kind: AchievementKind | null
  tier: AchievementTier | null
  icon: string | null
  silly: boolean
  sport: 'pool' | 'darts' | 'shared'
  awardedAt: string
}

export type RecentAchievementsFeed = {
  leagueId: number
  sport: 'pool' | 'darts'
  unlocks: RecentAchievementUnlock[]
}
