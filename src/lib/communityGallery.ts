export const GALLERY_REACTIONS = ['❤️', '🔥', '👏', '😂', '😮', '😢', '😍'] as const

export const GALLERY_HEART = '❤️'

export const GALLERY_COMMENT_MAX = 500

const REACTION_SET = new Set<string>(GALLERY_REACTIONS)

export type GalleryReaction = {
  emoji: string
  count: number
  mine: boolean
}

export type GalleryComment = {
  id: number
  playerId: number
  body: string
  createdAt: string
  nickname: string | null
  profilePicture: string | null
  canDelete: boolean
}

export type GalleryMedia = {
  id: number
  kind: 'image' | 'video'
  width: number | null
  height: number | null
  durationMs: number | null
}

export type GalleryPost = {
  batchId: string
  playerId: number
  nickname: string | null
  profilePicture: string | null
  sharedAt: string
  items: GalleryMedia[]
  reactions: GalleryReaction[]
  commentCount: number
  previewComments: GalleryComment[]
  caption: string | null
  viewCount: number
}

export function isGalleryReaction(value: string): boolean {
  return REACTION_SET.has(value)
}

function numberOrNull(value: unknown): number | null {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function frameRatio(width: number | null, height: number | null): number {
  if (!width || !height || width <= 0 || height <= 0) return 4 / 5
  return Math.min(1.91, Math.max(0.8, width / height))
}

export function formatMediaDuration(durationMs: number | null): string | null {
  if (durationMs == null || !Number.isFinite(durationMs) || durationMs < 0) return null
  const total = Math.round(durationMs / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function formatSharedAt(iso: string, locale: string, justNow: string): string {
  const then = new Date(iso).getTime()
  if (!Number.isFinite(then)) return ''
  const delta = Date.now() - then
  if (delta < 45_000) return justNow
  // Hermes does not ship Intl.RelativeTimeFormat. Compact units match the feed
  // and do not need that constructor.
  const minutes = Math.round(delta / 60_000)
  if (minutes < 60) return `${Math.max(minutes, 1)}m`
  const hours = Math.round(delta / 3_600_000)
  if (hours < 24) return `${Math.max(hours, 1)}h`
  const days = Math.round(delta / 86_400_000)
  if (days < 7) return `${Math.max(days, 1)}d`
  const date = new Date(iso)
  const withYear = date.getFullYear() !== new Date().getFullYear()
  const tag = locale === 'zh' ? 'zh-CN' : locale === 'cockney' ? 'en' : locale
  try {
    return date.toLocaleDateString(tag, {
      month: 'short',
      day: 'numeric',
      year: withYear ? 'numeric' : undefined,
    })
  } catch {
    const month = date.getMonth() + 1
    const day = date.getDate()
    return withYear ? `${date.getFullYear()}-${month}-${day}` : `${month}/${day}`
  }
}

/** One reaction per person. Choosing the active emoji clears it. */
export function applyReactionToggle(
  reactions: GalleryReaction[],
  emoji: string,
): GalleryReaction[] {
  if (!isGalleryReaction(emoji)) return reactions
  const mine = reactions.find(reaction => reaction.mine)
  const cleared = reactions
    .map(reaction =>
      reaction.mine ? {...reaction, count: reaction.count - 1, mine: false} : reaction,
    )
    .filter(reaction => reaction.count > 0)
  if (mine?.emoji === emoji) return orderReactions(cleared)
  const next = cleared.map(reaction => ({...reaction}))
  const existing = next.find(reaction => reaction.emoji === emoji)
  if (existing) {
    existing.count += 1
    existing.mine = true
  } else {
    next.push({emoji, count: 1, mine: true})
  }
  return orderReactions(next)
}

function orderReactions(reactions: GalleryReaction[]): GalleryReaction[] {
  return GALLERY_REACTIONS.filter(emoji =>
    reactions.some(reaction => reaction.emoji === emoji),
  ).map(emoji => reactions.find(reaction => reaction.emoji === emoji)!)
}

export function normalizeComment(raw: unknown): GalleryComment | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const id = Number(row.id)
  const playerId = Number(row.playerId)
  if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(playerId)) return null
  if (typeof row.body !== 'string') return null
  return {
    id,
    playerId,
    body: row.body,
    createdAt: typeof row.createdAt === 'string' ? row.createdAt : '',
    nickname: typeof row.nickname === 'string' ? row.nickname : null,
    profilePicture: typeof row.profilePicture === 'string' ? row.profilePicture : null,
    canDelete: Boolean(row.canDelete),
  }
}

function normalizeMedia(raw: unknown): GalleryMedia | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const id = Number(row.id)
  if (!Number.isFinite(id) || id <= 0) return null
  return {
    id,
    kind: row.kind === 'video' ? 'video' : 'image',
    width: numberOrNull(row.width),
    height: numberOrNull(row.height),
    durationMs: numberOrNull(row.durationMs),
  }
}

export function normalizePost(raw: unknown): GalleryPost | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  if (typeof row.batchId !== 'string' || row.batchId.length === 0) return null
  const reactions = Array.isArray(row.reactions)
    ? orderReactions(
        row.reactions
          .map(item => {
            if (!item || typeof item !== 'object') return null
            const reaction = item as Record<string, unknown>
            if (typeof reaction.emoji !== 'string' || !isGalleryReaction(reaction.emoji)) {
              return null
            }
            const count = Number(reaction.count)
            if (!Number.isFinite(count) || count <= 0) return null
            return {
              emoji: reaction.emoji,
              count,
              mine: Boolean(reaction.mine),
            }
          })
          .filter((item): item is GalleryReaction => item != null),
      )
    : []
  return {
    batchId: row.batchId,
    playerId: Number(row.playerId) || 0,
    nickname: typeof row.nickname === 'string' ? row.nickname : null,
    profilePicture: typeof row.profilePicture === 'string' ? row.profilePicture : null,
    sharedAt: typeof row.sharedAt === 'string' ? row.sharedAt : '',
    items: Array.isArray(row.items)
      ? row.items.map(normalizeMedia).filter((item): item is GalleryMedia => item != null)
      : [],
    reactions,
    commentCount: Number(row.commentCount) || 0,
    viewCount: Math.max(0, Number(row.viewCount) || 0),
    previewComments: Array.isArray(row.previewComments)
      ? row.previewComments
          .map(normalizeComment)
          .filter((item): item is GalleryComment => item != null)
      : [],
    caption: typeof row.caption === 'string' ? row.caption : null,
  }
}

export function parseGalleryPage(json: unknown): {
  posts: GalleryPost[]
  nextCursor: string | null
} | null {
  if (!json || typeof json !== 'object') return null
  const body = json as Record<string, unknown>
  if (body.status !== 'ok' || !body.data || typeof body.data !== 'object') return null
  const data = body.data as Record<string, unknown>
  if (!Array.isArray(data.posts)) return null
  return {
    posts: data.posts
      .map(normalizePost)
      .filter((post): post is GalleryPost => post != null),
    nextCursor: typeof data.nextCursor === 'string' ? data.nextCursor : null,
  }
}
