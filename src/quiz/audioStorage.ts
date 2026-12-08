export const audioStorageConfigured =
  !!import.meta.env.VITE_SUPABASE_URL?.trim() && !!import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export async function audioStorage() {
  return (await import('./supabaseAudio')).audioStorageClient()
}

export function isAudioLoginCallback(hash: string) {
  const params = new URLSearchParams(hash.slice(1))
  const type = params.get('type')
  return type === 'magiclink' || type === 'invite' || params.has('error_code')
}
