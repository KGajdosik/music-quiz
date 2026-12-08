import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const bucket = 'quiz-audio'
const maxAudioBytes = 10_000_000
const formats: Record<string, string> = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg' }
let client: SupabaseClient | undefined

export function audioStorageClient() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !key?.startsWith('sb_publishable_')) throw new Error('Chýba platná verejná konfigurácia úložiska.')
  client ??= createClient(url, key)
  return client
}

export async function uploadQuizAudio(client: SupabaseClient, file: File) {
  const extension = /\.(mp3|wav|m4a|ogg)$/i.exec(file.name)?.[1].toLowerCase()
  if (!extension || (file.type && !file.type.startsWith('audio/') && file.type !== 'application/ogg')) {
    throw new Error('Vyber zvukový súbor MP3, WAV, M4A alebo OGG.')
  }
  if (!file.size || file.size > maxAudioBytes) throw new Error('Súbor musí byť neprázdny a mať najviac 10 MB.')
  const storage = client.storage.from(bucket)
  const path = `${crypto.randomUUID()}.${extension}`
  const { error } = await storage.upload(path, file, { contentType: formats[extension], upsert: false })
  if (error) throw new Error('Nahrávanie zlyhalo. Skontroluj pripojenie a oprávnenie hostiteľa v Supabase.')
  return storage.getPublicUrl(path).data.publicUrl
}
