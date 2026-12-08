import { expect, test } from '@playwright/test'

test('links an approved host session and attaches an uploaded clip without exposing its filename', async ({ page, context }) => {
  const supabase = 'https://quiz-audio-test.invalid'
  const uid = '00000000-0000-4000-8000-000000000001'
  const payload = Buffer.from(JSON.stringify({ sub: uid, role: 'authenticated' })).toString('base64url')
  const token = `eyJhbGciOiJIUzI1NiJ9.${payload}.test`
  const user = { id: uid, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  let objectPath = ''
  await context.route(`${supabase}/**`, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/auth/v1/otp') {
      expect(request.postDataJSON()).toMatchObject({ email: 'host@example.invalid', create_user: false })
      return route.fulfill({ json: {} })
    }
    if (path === '/auth/v1/user') return route.fulfill({ json: user })
    if (path.startsWith('/storage/v1/object/quiz-audio/')) {
      expect(request.method()).toBe('POST')
      expect(request.headers().authorization).toBe(`Bearer ${token}`)
      expect(request.headers()['x-upsert']).toBe('false')
      objectPath = path.split('/').at(-1) ?? ''
      expect(objectPath).toMatch(/^[a-f0-9-]{36}\.mp3$/)
      return route.fulfill({ json: { Key: `quiz-audio/${objectPath}`, Id: uid } })
    }
    return route.fulfill({ status: 404, json: { message: 'Unexpected test request' } })
  })

  await page.goto('/#host')
  await page.getByRole('button', { name: 'Vytvoriť kvíz ručne' }).click()
  await page.getByText('Nahrať zvukový súbor', { exact: true }).click()
  await page.getByLabel('Schválený e-mail hostiteľa').fill('host@example.invalid')
  await page.getByRole('button', { name: 'Poslať prihlasovací odkaz' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'prihlasovací odkaz' })).toBeVisible()

  const callback = await context.newPage()
  await callback.goto(`/#access_token=${token}&refresh_token=test-only&expires_in=3600&token_type=bearer&type=magiclink`)
  await expect(callback.getByRole('status').filter({ hasText: 'Si prihlásený do úložiska' })).toBeVisible()
  await expect(callback).not.toHaveURL(/access_token/)
  await page.getByLabel('Zvukový súbor (MP3, WAV, M4A alebo OGG, max. 10 MB)').setInputFiles({
    name: 'original-title.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from([1, 2, 3]),
  })
  await expect(page.getByRole('status').filter({ hasText: 'Zvuk je nahratý' })).toBeVisible()
  await expect(page.getByLabel('Priamy odkaz na klip')).toHaveValue(`${supabase}/storage/v1/object/public/quiz-audio/${objectPath}`)
  await expect(page.getByRole('combobox', { name: 'Spôsob prehrávania', exact: true })).toHaveValue('audio')
  await page.getByRole('button', { name: 'Pridať ukážku po odhalení' }).click()
  await expect(page.getByLabel('Odkaz na klip po odhalení')).toHaveValue(`${supabase}/storage/v1/object/public/quiz-audio/${objectPath}`)
})
