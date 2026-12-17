export type ActiveMention = {
  start: number
  query: string
}

export type MentionTarget = {
  kind: 'player' | 'team'
  id: number
  name: string
  image: string | null
  /** First name and the first letter of the last name, such as "Somchai S." */
  detail?: string | null
}

function playerNameDetail(first: unknown, last: unknown): string | null {
  const given = typeof first === 'string' ? first.trim() : ''
  const family = typeof last === 'string' ? last.trim() : ''
  const initial = family ? [...family][0].toLocaleUpperCase() : ''
  if (given && initial) return `${given} ${initial}.`
  if (given) return given
  if (initial) return `${initial}.`
  return null
}

/** @ plus the characters typed so far. Bare "@" is not a search yet. */
const ACTIVE_MENTION_RE = /(?:^|\s)@([^\s@]{1,40})$/

/**
 * The mention being typed at the cursor.
 * Listing starts on the second character: "@" alone returns null, "@a" does not.
 */
export function activeMentionQuery(
  text: string,
  cursor: number,
): ActiveMention | null {
  const end = Math.max(0, Math.min(Number.isFinite(cursor) ? cursor : 0, text.length))
  const before = text.slice(0, end)
  const match = ACTIVE_MENTION_RE.exec(before)
  if (!match?.[1]) return null
  const at = before.lastIndexOf('@')
  if (at < 0) return null
  return {start: at, query: match[1]}
}

function continuesNickname(char: string): boolean {
  return /[0-9A-Za-z\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(char)
}

export function captionIncludesMention(caption: string, nickname: string): boolean {
  const name = nickname.normalize('NFC').trim()
  if (!name) return false
  const text = caption.normalize('NFC').toLowerCase()
  const needle = `@${name.toLowerCase()}`
  let from = 0
  while (from < text.length) {
    const at = text.indexOf(needle, from)
    if (at < 0) return false
    const before = at === 0 ? '' : text[at - 1] || ''
    const after = text[at + needle.length] || ''
    const boundaryBefore = before === '' || !continuesNickname(before)
    const boundaryAfter = after === '' || !continuesNickname(after)
    if (boundaryBefore && boundaryAfter) return true
    from = at + needle.length
  }
  return false
}

export function mentionsStillInCaption(
  caption: string,
  picked: MentionTarget[],
): {playerIds: number[]; teamIds: number[]} {
  const playerIds: number[] = []
  const teamIds: number[] = []
  const seenPlayers = new Set<number>()
  const seenTeams = new Set<number>()
  for (const mention of picked) {
    const id = Number(mention.id)
    if (!Number.isFinite(id) || id <= 0) continue
    if (!captionIncludesMention(caption, mention.name)) continue
    if (mention.kind === 'team') {
      if (seenTeams.has(id)) continue
      seenTeams.add(id)
      teamIds.push(id)
      continue
    }
    if (seenPlayers.has(id)) continue
    seenPlayers.add(id)
    playerIds.push(id)
  }
  return {playerIds, teamIds}
}

export function mentionIdsStillInCaption(
  caption: string,
  picked: Array<{id: number; nickname: string}>,
): number[] {
  const seen = new Set<number>()
  const ids: number[] = []
  for (const mention of picked) {
    const id = Number(mention.id)
    if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue
    if (!captionIncludesMention(caption, mention.nickname)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

export function insertMention(
  text: string,
  cursor: number,
  nickname: string,
  maxLength: number,
): {text: string; cursor: number} | null {
  const active = activeMentionQuery(text, cursor)
  const name = nickname.normalize('NFC').trim()
  if (!active || !name) return null
  const insertion = `@${name} `
  const next = text.slice(0, active.start) + insertion + text.slice(cursor)
  if (next.length > maxLength) return null
  return {text: next, cursor: active.start + insertion.length}
}

export function parseMentionTargets(json: unknown): MentionTarget[] {
  if (!json || typeof json !== 'object') return []
  const body = json as {status?: string; data?: unknown}
  if (body.status !== 'ok' || !Array.isArray(body.data)) return []
  return body.data.flatMap(row => {
    if (!row || typeof row !== 'object') return []
    const item = row as {
      kind?: unknown
      id?: unknown
      nickname?: unknown
      name?: unknown
      profile_picture?: unknown
      logo?: unknown
      firstname?: unknown
      lastname?: unknown
    }
    const id = Number(item.id)
    if (!Number.isFinite(id) || id <= 0) return []
    if (item.kind === 'team') {
      const name = typeof item.name === 'string' ? item.name.trim() : ''
      if (!name) return []
      return [
        {
          kind: 'team' as const,
          id,
          name,
          image: typeof item.logo === 'string' ? item.logo : null,
        },
      ]
    }
    const name = typeof item.nickname === 'string' ? item.nickname.trim() : ''
    if (!name) return []
    return [
      {
        kind: 'player' as const,
        id,
        name,
        image: typeof item.profile_picture === 'string' ? item.profile_picture : null,
        detail: playerNameDetail(item.firstname, item.lastname),
      },
    ]
  })
}
