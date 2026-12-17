export type CaptionPart = {
  text: string
  tag: string | null
}

const TAG_MAX = 40

function isTagChar(char: string): boolean {
  return /[0-9A-Za-z_\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(char)
}

function isTagLetter(char: string): boolean {
  return /[A-Za-z\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(char)
}

function normalizeHashtag(raw: string): string | null {
  const tag = raw.normalize('NFC').toLowerCase()
  if (tag.length < 1 || tag.length > TAG_MAX) return null
  const chars = [...tag]
  if (!chars.every(isTagChar)) return null
  if (!chars.some(isTagLetter)) return null
  return tag
}

/** Split a caption into plain text and pressable hashtags. Matches gallery-hashtags.ts. */
export function captionParts(caption: string): CaptionPart[] {
  const text = caption.normalize('NFC')
  const parts: CaptionPart[] = []
  let plainStart = 0
  let i = 0
  while (i < text.length) {
    const boundary = i === 0 || !isTagChar(text[i - 1] || '')
    if (text[i] === '#' && boundary) {
      let end = i + 1
      while (end < text.length && isTagChar(text[end] || '')) end += 1
      const tag = normalizeHashtag(text.slice(i + 1, end))
      if (tag) {
        if (i > plainStart) parts.push({text: text.slice(plainStart, i), tag: null})
        parts.push({text: text.slice(i, end), tag})
        plainStart = end
        i = end
        continue
      }
    }
    i += 1
  }
  if (plainStart < text.length) parts.push({text: text.slice(plainStart), tag: null})
  return parts
}
