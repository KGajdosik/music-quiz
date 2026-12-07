import { getApps, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import {
  connectDatabaseEmulator,
  getDatabase,
  type Database,
} from 'firebase/database'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const usingEmulators =
  import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true'

export const firebaseReady = Object.values(config).every(
  (value) => typeof value === 'string' && value.length > 0,
)

const app = firebaseReady
  ? getApps()[0] ?? initializeApp(config)
  : null

export const auth: Auth | null = app ? getAuth(app) : null
export const database: Database | null = app ? getDatabase(app) : null

if (usingEmulators && auth && database) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', {
    disableWarnings: true,
  })
  connectDatabaseEmulator(database, '127.0.0.1', 9000)
}
