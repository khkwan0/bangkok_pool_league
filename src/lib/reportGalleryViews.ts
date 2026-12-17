import config from '@/config'
import {leagueRequestHeaders} from '@/lib/leagueRequest'
import AsyncStorage from '@react-native-async-storage/async-storage'

const VIEWER_STORAGE = 'gallery_viewer_id'
const ANON_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const done = new Set<string>()
const queued = new Set<string>()
let timer: ReturnType<typeof setTimeout> | null = null
let waiters: Array<(counts: Record<string, number>) => void> = []

function randomId(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const n = Math.floor(Math.random() * 16)
    const value = char === 'x' ? n : (n & 0x3) | 0x8
    return value.toString(16)
  })
}

async function viewerId(): Promise<string> {
  const saved = await AsyncStorage.getItem(VIEWER_STORAGE)
  if (saved && ANON_ID.test(saved)) return saved
  const id = randomId()
  await AsyncStorage.setItem(VIEWER_STORAGE, id)
  return id
}

async function apiBase(): Promise<string> {
  let base = (config.apiUrl || '').replace(/\/$/, '')
  try {
    const saved = await AsyncStorage.getItem('api_url')
    if (saved?.trim()) base = saved.replace(/\/$/, '')
  } catch {
    // Keep the compiled API URL.
  }
  return base
}

function readCounts(json: unknown): {counts: Record<string, number>; viewerId: string | null} {
  if (!json || typeof json !== 'object') return {counts: {}, viewerId: null}
  const data = (json as {data?: {counts?: unknown; viewerId?: unknown}}).data
  const counts: Record<string, number> = {}
  if (data?.counts && typeof data.counts === 'object') {
    for (const [batchId, value] of Object.entries(data.counts)) {
      const count = Number(value)
      if (Number.isFinite(count) && count >= 0) counts[batchId] = count
    }
  }
  const id = typeof data?.viewerId === 'string' && ANON_ID.test(data.viewerId) ? data.viewerId : null
  return {counts, viewerId: id}
}

async function send(ids: string[]): Promise<Record<string, number>> {
  const token = await AsyncStorage.getItem('jwt')
  const anon = token ? null : await viewerId()
  const headers: Record<string, string> = {
    ...leagueRequestHeaders(),
    'Content-Type': 'application/json',
  }
  if (token) headers.Authorization = `Bearer ${token}`
  if (anon) headers['x-gallery-viewer'] = anon
  const response = await fetch(`${await apiBase()}/gallery/views`, {
    method: 'POST',
    headers,
    body: JSON.stringify({batchIds: ids}),
  })
  const json = await response.json().catch(() => null)
  if (!response.ok) throw new Error('views')
  const parsed = readCounts(json)
  if (parsed.viewerId) await AsyncStorage.setItem(VIEWER_STORAGE, parsed.viewerId)
  return parsed.counts
}

async function flush() {
  timer = null
  const ids = [...queued]
  queued.clear()
  const pending = waiters
  waiters = []
  if (ids.length === 0) {
    pending.forEach(resolve => resolve({}))
    return
  }
  try {
    const counts = await send(ids)
    for (const id of ids) done.add(id)
    pending.forEach(resolve => resolve(counts))
  } catch {
    pending.forEach(resolve => resolve({}))
  }
}

/** Count these posts once for this device. Safe to call again. */
export function reportGalleryViews(
  batchIds: string[],
): Promise<Record<string, number>> {
  const fresh = batchIds.filter(id => id && !done.has(id) && !queued.has(id))
  if (fresh.length === 0 && queued.size === 0) return Promise.resolve({})
  for (const id of fresh) queued.add(id)
  return new Promise(resolve => {
    waiters.push(resolve)
    if (timer) return
    timer = setTimeout(() => {
      void flush()
    }, 350)
  })
}
