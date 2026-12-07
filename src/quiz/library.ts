import type { Quiz } from './model'

function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('song-club', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('quizzes', { keyPath: 'id' })
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Knižnica je otvorená na inej karte.'))
  })
}

export async function listQuizzes(): Promise<Quiz[]> {
  const db = await openLibrary()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('quizzes').objectStore('quizzes').getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export async function saveQuiz(quiz: Quiz): Promise<void> {
  const db = await openLibrary()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('quizzes', 'readwrite')
      transaction.objectStore('quizzes').put(quiz)
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}
