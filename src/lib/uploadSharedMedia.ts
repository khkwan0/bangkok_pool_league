import config from '@/config'
import {leagueRequestHeaders} from '@/lib/leagueRequest'
import AsyncStorage from '@react-native-async-storage/async-storage'
import {File, Paths} from 'expo-file-system'
import {manipulateAsync, SaveFormat} from 'expo-image-manipulator'
import {createVideoPlayer} from 'expo-video'
import {Platform} from 'react-native'

export type SharedUploadItem = {
  contentUri: string
  contentType: 'image' | 'video'
  shareType?: string | null
  mimeType?: string | null
  contentMimeType?: string | null
  originalName?: string | null
  contentSize?: number | null
}

export type SharedUploadResult =
  | {ok: true}
  | {ok: false; unauthorized?: boolean; error?: string}

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|heic|heif|avif)$/i
const VIDEO_EXT = /\.(mp4|mov|m4v|webm|3gp|3gpp)$/i

async function apiBase(): Promise<string> {
  let apiDomain = (config.apiUrl || '').replace(/\/$/, '')
  try {
    const saved = await AsyncStorage.getItem('api_url')
    if (saved?.trim()) apiDomain = saved.replace(/\/$/, '')
  } catch {
    // Keep the compiled API URL.
  }
  return apiDomain
}

function uploadName(item: SharedUploadItem, index: number): string {
  const fallback = item.contentType === 'video' ? 'video.mp4' : 'photo.jpg'
  const raw = (item.originalName || fallback).split(/[/\\]/).pop() || fallback
  const cleaned = raw.replace(/[^\w.\- ()]/g, '_').slice(0, 80) || fallback
  const named = IMAGE_EXT.test(cleaned) || VIDEO_EXT.test(cleaned) ? cleaned : `${cleaned}.${item.contentType === 'video' ? 'mp4' : 'jpg'}`
  return `${Date.now()}-${index}-${named}`
}

function copyForUpload(uri: string, name: string): File {
  const source = new File(uri)
  try {
    const dest = new File(Paths.cache, name)
    if (dest.exists) dest.delete()
    source.copySync(dest)
    return dest
  } catch {
    return source
  }
}

function fileBytes(file: File, fallback: number | null | undefined): number | null {
  try {
    const size = file.info().size
    if (typeof size === 'number' && size >= 0) return size
  } catch {
    // The share URI can be unreadable until it is copied.
  }
  return typeof fallback === 'number' && fallback >= 0 ? fallback : null
}

async function prepareUploadFile(
  item: SharedUploadItem,
  index: number,
): Promise<{file: File; width: number | null; height: number | null}> {
  const copied = copyForUpload(item.contentUri, uploadName(item, index))
  if (item.contentType !== 'image') {
    return {file: copied, width: null, height: null}
  }
  try {
    const jpeg = await manipulateAsync(copied.uri, [], {
      compress: 0.9,
      format: SaveFormat.JPEG,
    })
    return {
      file: new File(jpeg.uri),
      width: jpeg.width ?? null,
      height: jpeg.height ?? null,
    }
  } catch (error) {
    console.warn('shared image jpeg conversion failed', error)
    return {file: copied, width: null, height: null}
  }
}

async function videoFacts(uri: string): Promise<{
  width: number | null
  height: number | null
  durationMs: number | null
  mimeType: string | null
}> {
  const empty = {width: null, height: null, durationMs: null, mimeType: null}
  if (Platform.OS === 'web') return empty
  const player = createVideoPlayer(uri)
  try {
    const started = Date.now()
    while (Date.now() - started < 2000) {
      const ready = player.status === 'readyToPlay' || player.duration > 0
      if (ready || player.status === 'error') break
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    const size = player.videoTrack?.size
    return {
      width: size?.width ?? null,
      height: size?.height ?? null,
      durationMs: player.duration > 0 ? Math.round(player.duration * 1000) : null,
      mimeType: player.videoTrack?.mimeType ?? null,
    }
  } catch {
    return empty
  } finally {
    player.release()
  }
}

export function newShareBatchId(): string {
  return `share_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

export async function uploadSharedMedia(
  item: SharedUploadItem,
  index: number,
  token: string,
  batchId: string,
  caption?: string,
): Promise<SharedUploadResult> {
  const prepared = await prepareUploadFile(item, index)
  const file = prepared.file
  const video = item.contentType === 'video' ? await videoFacts(file.uri) : null
  const metadata = {
    shareType: item.shareType || item.contentType,
    declaredMime: item.contentType === 'image' ? 'image/jpeg' : item.mimeType || null,
    contentMimeType: item.contentMimeType || video?.mimeType || null,
    contentType: item.contentType,
    originalName: file.name || item.originalName || null,
    clientContentSize: fileBytes(file, item.contentSize),
    width: prepared.width ?? video?.width ?? null,
    height: prepared.height ?? video?.height ?? null,
    durationMs: video?.durationMs ?? null,
  }
  const body = new FormData()
  body.append('file', file)
  body.append('metadata', JSON.stringify(metadata))
  body.append('batchId', batchId)
  if (caption?.trim()) body.append('caption', caption.trim())
  const response = await fetch(`${await apiBase()}/shared-media`, {
    method: 'POST',
    body,
    headers: {
      ...leagueRequestHeaders(),
      Authorization: `Bearer ${token}`,
    },
  })
  const json = (await response.json().catch(() => null)) as {
    status?: string
    error?: string
  } | null
  if (!response.ok || json?.status !== 'ok') {
    console.warn('shared-media upload failed', response.status, json)
  }
  if (response.status === 401) {
    return {ok: false, unauthorized: true, error: json?.error}
  }
  if (!response.ok || json?.status !== 'ok') {
    return {ok: false, error: json?.error}
  }
  return {ok: true}
}

export async function saveShareCaption(
  batchId: string,
  caption: string,
  token: string,
  mentions: number[] = [],
  teamMentions: number[] = [],
): Promise<boolean> {
  const response = await fetch(
    `${await apiBase()}/gallery/${encodeURIComponent(batchId)}/caption`,
    {
      method: 'PUT',
      headers: {
        ...leagueRequestHeaders(),
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({body: caption, mentions, teamMentions}),
    },
  )
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    console.warn('shared caption failed', response.status, detail)
    return false
  }
  const json = (await response.json().catch(() => null)) as {status?: string} | null
  return json?.status === 'ok'
}
