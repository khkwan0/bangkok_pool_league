/**
 * League starter pack — bundled so the sticker picker and bubbles do not
 * wait on authenticated network fetches for every GIF frame.
 *
 * Keys match backend `stickerKeyFromStorage` (mascot8_<key>.gif).
 * Every emotion has `_f` (female monkey) and `_m` (male elephant).
 * Assets live under src/assets/stickers so Metro always picks up changes.
 */
export const BUNDLED_STICKER_BY_KEY: Record<string, number> = {
  // New League webp sticker sets: _monkey (female) and _tiger (male).
  bow_monkey: require('../../../assets/stickers/bow_monkey.webp'),
  bow_tiger: require('../../../assets/stickers/bow_tiger.webp'),
  dance_monkey: require('../../../assets/stickers/dance_monkey.webp'),
  dance_tiger: require('../../../assets/stickers/dance_tiger.webp'),
  wave_monkey: require('../../../assets/stickers/wave_monkey.webp'),
  wave_tiger: require('../../../assets/stickers/wave_tiger.webp'),
  wai_monkey: require('../../../assets/stickers/wai_monkey.webp'),
  wai_tiger: require('../../../assets/stickers/wai_tiger.webp'),
  ok_monkey: require('../../../assets/stickers/ok_monkey.webp'),
  ok_tiger: require('../../../assets/stickers/ok_tiger.webp'),

  // Legacy starter pack (kept so older messages still render from bundle).
  nice_f: require('../../assets/stickers/mascot8_nice_f.gif'),
  nice_m: require('../../assets/stickers/mascot8_nice_m.gif'),
  good_luck_f: require('../../assets/stickers/mascot8_good_luck_f.gif'),
  good_luck_m: require('../../assets/stickers/mascot8_good_luck_m.gif'),
  thanks_f: require('../../assets/stickers/mascot8_thanks_f.gif'),
  thanks_m: require('../../assets/stickers/mascot8_thanks_m.gif'),
  laugh_f: require('../../assets/stickers/mascot8_laugh_f.gif'),
  laugh_m: require('../../assets/stickers/mascot8_laugh_m.gif'),
  cue_f: require('../../assets/stickers/mascot8_cue_f.gif'),
  cue_m: require('../../assets/stickers/mascot8_cue_m.gif'),
  eight_f: require('../../assets/stickers/mascot8_eight_f.gif'),
  eight_m: require('../../assets/stickers/mascot8_eight_m.gif'),
  cheers_f: require('../../assets/stickers/mascot8_cheers_f.gif'),
  cheers_m: require('../../assets/stickers/mascot8_cheers_m.gif'),
  wow_f: require('../../assets/stickers/mascot8_wow_f.gif'),
  wow_m: require('../../assets/stickers/mascot8_wow_m.gif'),
  sorry_f: require('../../assets/stickers/mascot8_sorry_f.gif'),
  sorry_m: require('../../assets/stickers/mascot8_sorry_m.gif'),
  ok_f: require('../../assets/stickers/mascot8_ok_f.gif'),
  ok_m: require('../../assets/stickers/mascot8_ok_m.gif'),
  night_f: require('../../assets/stickers/mascot8_night_f.gif'),
  night_m: require('../../assets/stickers/mascot8_night_m.gif'),
  fight_f: require('../../assets/stickers/mascot8_fight_f.gif'),
  fight_m: require('../../assets/stickers/mascot8_fight_m.gif'),
}

/** Fallback for older messages that only have a label (prefer female art). */
const BUNDLED_STICKER_BY_LABEL: Record<string, number> = {
  Bow: BUNDLED_STICKER_BY_KEY.bow_monkey,
  Dance: BUNDLED_STICKER_BY_KEY.dance_monkey,
  Wave: BUNDLED_STICKER_BY_KEY.wave_monkey,
  Wai: BUNDLED_STICKER_BY_KEY.wai_monkey,
  Nice: BUNDLED_STICKER_BY_KEY.nice_f,
  'Good luck': BUNDLED_STICKER_BY_KEY.good_luck_f,
  Thanks: BUNDLED_STICKER_BY_KEY.thanks_f,
  Laugh: BUNDLED_STICKER_BY_KEY.laugh_f,
  'Nice shot': BUNDLED_STICKER_BY_KEY.cue_f,
  Eight: BUNDLED_STICKER_BY_KEY.eight_f,
  Cheers: BUNDLED_STICKER_BY_KEY.cheers_f,
  Wow: BUNDLED_STICKER_BY_KEY.wow_f,
  Sorry: BUNDLED_STICKER_BY_KEY.sorry_f,
  OK: BUNDLED_STICKER_BY_KEY.ok_f,
  Night: BUNDLED_STICKER_BY_KEY.night_f,
  "Let's go": BUNDLED_STICKER_BY_KEY.fight_f,
}

export function resolveBundledSticker(opts: {
  key?: string | null
  label?: string | null
}): number | null {
  const key = String(opts.key || '')
    .trim()
    .toLowerCase()
  if (key && BUNDLED_STICKER_BY_KEY[key] != null) {
    return BUNDLED_STICKER_BY_KEY[key]
  }
  // Legacy single-gender keys from older packs.
  if (key && BUNDLED_STICKER_BY_KEY[`${key}_f`] != null) {
    return BUNDLED_STICKER_BY_KEY[`${key}_f`]
  }
  const label = String(opts.label || '').trim()
  if (label && BUNDLED_STICKER_BY_LABEL[label] != null) {
    return BUNDLED_STICKER_BY_LABEL[label]
  }
  const labelLower = label.toLowerCase()
  for (const [name, asset] of Object.entries(BUNDLED_STICKER_BY_LABEL)) {
    if (name.toLowerCase() === labelLower) return asset
  }
  return null
}

export type BundledStickerDef = {
  key: string
  label: string
  gender: 'female' | 'male'
  character: 'monkey' | 'tiger'
  animated: boolean
  keywords: {
    en: string[]
    th: string[]
  }
}

const ACTION_DEFS: Array<{
  action: string
  label: string
  en: string[]
  th: string[]
}> = [
  {
    action: 'bow',
    label: 'Bow',
    en: [
      'bow',
      'thanks',
      'thank you',
      'ty',
      'thx',
      'sorry',
      'apologies',
      'please',
      'respect',
      'welcome',
    ],
    th: ['โค้ง', 'ขอบคุณ', 'ขอโทษ', 'ยินดี'],
  },
  {
    action: 'dance',
    label: 'Dance',
    en: [
      'dance',
      'party',
      'celebrate',
      'happy',
      'yay',
      'woohoo',
      'lets go',
      "let's go",
      'win',
      'won',
      'fun',
      'groove',
      'vibe',
    ],
    th: ['เต้น', 'ฉลอง', 'ดีใจ', 'สนุก', 'เย้', 'ชนะ'],
  },
  {
    action: 'wave',
    label: 'Wave',
    en: [
      'wave',
      'hi',
      'hello',
      'hey',
      'bye',
      'goodbye',
      'see you',
      'cya',
      'morning',
      'night',
      'later',
      'yo',
      'sup',
    ],
    th: ['โบกมือ', 'หวัดดี', 'สวัสดี', 'บาย', 'บ๊ายบาย', 'ทัก'],
  },
  {
    action: 'wai',
    label: 'Wai',
    en: [
      'wai',
      'sawasdee',
      'sawadee',
      'sawasdi',
      'greet',
      'namaste',
      'khob khun',
      'krap',
      'ka',
      'bless',
      'respect',
    ],
    th: ['ไหว้', 'สวัสดี', 'สาธุ', 'ขอบคุณ', 'ครับ', 'ค่ะ'],
  },
  {
    action: 'ok',
    label: 'OK',
    en: ['ok', 'okay', 'yes', 'yep', 'sure', 'agree', 'alright', 'got it'],
    th: ['โอเค', 'ได้', 'ตกลง', 'ครับ', 'ค่ะ'],
  },
]

export const BUNDLED_STICKER_PACK: BundledStickerDef[] = ACTION_DEFS.flatMap(
  def => [
    {
      key: `${def.action}_monkey`,
      label: def.label,
      gender: 'female' as const,
      character: 'monkey' as const,
      animated: true,
      keywords: {en: def.en, th: def.th},
    },
    {
      key: `${def.action}_tiger`,
      label: def.label,
      gender: 'male' as const,
      character: 'tiger' as const,
      animated: true,
      keywords: {en: def.en, th: def.th},
    },
  ],
)

const MALE_HINTS = new Set(['tiger', 'male', 'boy', 'man', 'guy', 'เสือ'])
const FEMALE_HINTS = new Set(['monkey', 'female', 'girl', 'woman', 'ลิง'])

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Matches typed chat text against the bundled sticker keywords.
 * Supports exact phrase, last word, and 2+ char prefix matching, plus
 * optional male/tiger or female/monkey hints.
 */
export function matchBundledStickers(
  query: string,
  lang = 'en',
): BundledStickerDef[] {
  const phrase = normalizeQuery(query).slice(0, 80)
  if (phrase.length < 2) return []
  const words = phrase.split(' ')
  const lastWord = words[words.length - 1] || phrase
  const preferThai = lang.toLowerCase().startsWith('th')
  const wantsMale = words.some(w => MALE_HINTS.has(w))
  const wantsFemale = words.some(w => FEMALE_HINTS.has(w))

  const scored: Array<{sticker: BundledStickerDef; score: number}> = []
  for (const sticker of BUNDLED_STICKER_PACK) {
    let best = 0
    const lists: Array<[string[], number]> = preferThai
      ? [
          [sticker.keywords.th, 5],
          [sticker.keywords.en, 0],
        ]
      : [
          [sticker.keywords.en, 5],
          [sticker.keywords.th, 0],
        ]

    for (const [keywords, langBonus] of lists) {
      for (const raw of keywords) {
        const kw = raw.toLowerCase()
        let score = 0
        if (kw === phrase) score = 100
        else if (kw === lastWord) score = 60
        else if (words.includes(kw)) score = 45
        else if (lastWord.length >= 2 && kw.startsWith(lastWord)) score = 20
        else if (phrase.length >= 2 && kw.startsWith(phrase)) score = 15
        if (score > 0) {
          best = Math.max(best, score + langBonus)
        }
      }
    }

    if (best === 0) {
      if (wantsMale && sticker.gender === 'male') best = 30
      else if (wantsFemale && sticker.gender === 'female') best = 30
    } else {
      if (wantsMale && sticker.gender === 'male') best += 15
      if (wantsFemale && sticker.gender === 'female') best += 15
    }

    if (best > 0) {
      scored.push({sticker, score: best})
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .map(entry => entry.sticker)
}
