import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const bucket = 'quiz-audio'
const maxMediaBytes = 10_000_000
const formats: Record<string, string> = {
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg',
  mp4: 'video/mp4', webm: 'video/webm',
}
let client: SupabaseClient | undefined

export function audioStorageClient() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !key?.startsWith('sb_publishable_')) throw new Error('Chýba platná verejná konfigurácia úložiska.')
  client ??= createClient(url, key)
  return client
}

export async function uploadQuizMedia(client: SupabaseClient, file: File, kind: 'audio' | 'video') {
  const extension = (kind === 'video' ? /\.(mp4|webm)$/i : /\.(mp3|wav|m4a|ogg)$/i).exec(file.name)?.[1].toLowerCase()
  if (!extension || (file.type && (kind === 'video'
    ? file.type !== formats[extension]
    : !file.type.startsWith('audio/') && file.type !== 'application/ogg'))) {
    throw new Error(kind === 'video' ? 'Vyber video vo formáte MP4 alebo WebM.' : 'Vyber zvukový súbor MP3, WAV, M4A alebo OGG.')
  }
  if (!file.size || file.size > maxMediaBytes) throw new Error('Súbor musí byť neprázdny a mať najviac 10 MB.')
  const storage = client.storage.from(bucket)
  const path = `${crypto.randomUUID()}.${extension}`
  const { error } = await storage.upload(path, file, { contentType: formats[extension], upsert: false })
  if (error) throw new Error(kind === 'video'
    ? 'Nahrávanie videa zlyhalo. Skontroluj pripojenie, oprávnenie hostiteľa a povolenie MP4/WebM v Supabase.'
    : 'Nahrávanie zlyhalo. Skontroluj pripojenie a oprávnenie hostiteľa v Supabase.')
  return storage.getPublicUrl(path).data.publicUrl
}
