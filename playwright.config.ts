import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '*.e2e.ts',
  use: {
    baseURL: 'http://127.0.0.1:5174',
    channel: process.env.QUIZ_TEST_USE_CHROME === '1' ? 'chrome' : undefined,
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 5174 --strictPort',
    url: 'http://127.0.0.1:5174',
    env: {
      VITE_FIREBASE_API_KEY: 'demo-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'demo-family-music-quiz.firebaseapp.com',
      VITE_FIREBASE_DATABASE_URL: 'https://demo-family-music-quiz-default-rtdb.firebaseio.com',
      VITE_FIREBASE_PROJECT_ID: 'demo-family-music-quiz',
      VITE_FIREBASE_APP_ID: 'demo-app-id',
      VITE_USE_FIREBASE_EMULATORS: 'true',
      VITE_SUPABASE_URL: 'https://quiz-audio-test.invalid',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_quiz_test_only',
    },
  },
})
