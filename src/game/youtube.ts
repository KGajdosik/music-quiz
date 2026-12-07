type VideoRange = { videoId: string; startSeconds: number; endSeconds: number }

export type YouTubePlayer = {
  cueVideoById: (range: VideoRange) => void
  loadVideoById: (range: VideoRange) => void
  getCurrentTime: () => number
  pauseVideo: () => void
  destroy: () => void
}

type PlayerEvent = { target: YouTubePlayer }
type YouTubeApi = {
  Player: new (element: HTMLIFrameElement, options: {
    events: {
      onReady: (event: PlayerEvent) => void
      onStateChange: (event: PlayerEvent & { data: number }) => void
      onError: () => void
      onAutoplayBlocked: () => void
    }
  }) => YouTubePlayer
}

const browser = window as Window & { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void }
let loading: Promise<YouTubeApi> | undefined

export function loadYouTube(): Promise<YouTubeApi> {
  if (browser.YT?.Player) return Promise.resolve(browser.YT)
  if (loading) return loading
  loading = new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement('script')
    const clean = () => {
      window.clearTimeout(timeout)
      delete browser.onYouTubeIframeAPIReady
    }
    const fail = () => {
      clean()
      script.remove()
      reject(new Error('Prehrávač YouTube sa nepodarilo načítať.'))
    }
    const timeout = window.setTimeout(fail, 12000)
    browser.onYouTubeIframeAPIReady = () => {
      if (!browser.YT?.Player) return fail()
      clean()
      resolve(browser.YT)
    }
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = fail
    document.head.append(script)
  }).catch((error: unknown) => {
    loading = undefined
    throw error
  })
  return loading
}
