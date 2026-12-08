import { expect, test, type Locator } from '@playwright/test'

function silentWav() {
  const length = 32000
  const bytes = Buffer.alloc(44 + length, 128)
  bytes.write('RIFF', 0)
  bytes.writeUInt32LE(36 + length, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(8000, 24)
  bytes.writeUInt32LE(8000, 28)
  bytes.writeUInt16LE(1, 32)
  bytes.writeUInt16LE(8, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(length, 40)
  return bytes
}

async function clipState(media: Locator) {
  return media.evaluate((element) => ({
    paused: 'paused' in element && element.paused,
    time: 'currentTime' in element ? Number(element.currentTime) : -1,
  }))
}

test('Song Club returns to the overview and the new room button opens setup on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#host')
  const home = page.getByRole('link', { name: 'Hudobný kvíz – domov' })
  const overview = page.getByRole('heading', { name: /Večery, na ktoré/ })
  await page.getByRole('button', { name: 'Vytvoriť kvíz ručne' }).click()
  await expect(page.getByRole('heading', { name: 'Editor kvízu' })).toBeVisible()
  await home.click()
  await expect(overview).toBeVisible()

  await page.getByRole('button', { name: 'Nová miestnosť' }).click()
  await expect(page.getByRole('heading', { name: 'Nová miestnosť' })).toBeVisible()
  await page.getByRole('link', { name: 'Pripojiť sa' }).click()
  await expect(page.getByRole('heading', { name: /Máš pozvánku/ })).toBeVisible()
  await home.click()
  await expect(overview).toBeVisible()
  await expect(page).toHaveURL(/#host$/)
})

test('host and two players finish a game and keep identities and answers after reload', async ({ page: host, browser, baseURL }) => {
  const [alice, boris] = await Promise.all([
    browser.newContext({ viewport: { width: 390, height: 844 } }),
    browser.newContext({ viewport: { width: 375, height: 812 } }),
  ])
  try {
    await host.goto('/#host')
    await host.getByRole('button', { name: 'Vytvoriť kvíz ručne' }).click()
    await host.getByLabel('Názov kvízu').fill('Test živého kvízu')
    await host.getByLabel('Text otázky').fill('Ktorá odpoveď je správna?')
    await host.getByRole('textbox', { name: 'Možnosť 1', exact: true }).fill('Prvá')
    await host.getByRole('textbox', { name: 'Možnosť 2', exact: true }).fill('Druhá')
    await host.getByRole('checkbox', { name: 'Správna: možnosť 2' }).check()
    await host.getByRole('textbox', { name: 'Kolo', exact: true }).fill('1')
    await host.getByLabel('Poznámka pre hostiteľa').fill('Poznámka až po odhalení')
    await host.getByLabel('Priamy odkaz na klip').fill(`${baseURL}/test-clip.wav`)
    await host.getByLabel(/Začiatok/).fill('1.25')
    await host.getByLabel(/Koniec/).fill('2.25')
    await host.getByLabel('Spôsob prehrávania').selectOption('audio')
    await host.getByRole('button', { name: 'Pridať ukážku po odhalení' }).click()
    await expect(host.getByLabel('Odkaz na klip po odhalení')).toHaveValue(`${baseURL}/test-clip.wav`)
    await host.getByLabel('Odkaz na klip po odhalení').fill(`${baseURL}/bonus-clip.wav`)
    await host.getByLabel('Začiatok klipu po odhalení', { exact: false }).fill('0.5')
    await host.getByLabel('Koniec klipu po odhalení', { exact: false }).fill('1.25')
    await host.getByRole('button', { name: 'Pridať otázku' }).click()
    await host.getByLabel('Text otázky').fill('Otázka z druhého kola')
    await host.getByRole('textbox', { name: 'Možnosť 1', exact: true }).fill('Áno')
    await host.getByRole('textbox', { name: 'Možnosť 2', exact: true }).fill('Nie')
    for (let index = 3; index <= 8; index++) {
      await host.getByRole('button', { name: 'Pridať možnosť' }).click()
      await host.getByRole('textbox', { name: `Možnosť ${index}`, exact: true }).fill(`Odpoveď ${index}`)
    }
    await host.getByRole('checkbox', { name: 'Správna: možnosť 1' }).check()
    await host.getByRole('checkbox', { name: 'Správna: možnosť 3' }).check()
    await host.getByRole('textbox', { name: 'Kolo', exact: true }).fill('2')
    await host.getByLabel('Priamy odkaz na klip').fill(`${baseURL}/test-clip.wav`)
    await host.getByLabel(/Začiatok/).fill('1')
    await host.getByLabel(/Koniec/).fill('2')
    await host.getByRole('button', { name: 'Pridať ukážku po odhalení' }).click()
    await host.getByLabel('Odkaz na klip po odhalení').fill(`${baseURL}/reveal-clip.wav`)
    await host.getByRole('button', { name: 'Pridať otázku' }).click()
    await host.getByLabel('Text otázky').fill('Otázka na záver')
    await host.getByRole('textbox', { name: 'Možnosť 1', exact: true }).fill('Klavír')
    await host.getByRole('textbox', { name: 'Možnosť 2', exact: true }).fill('Gitara')
    await host.getByRole('checkbox', { name: 'Správna: možnosť 1' }).check()
    await host.getByRole('button', { name: 'Uložiť kvíz' }).click()
    await host.getByRole('status').filter({ hasText: 'je uložený' }).waitFor()
    await host.getByRole('button', { name: 'Späť na prehľad' }).click()
    await host.getByRole('button', { name: 'Nová miestnosť' }).click()
    await host.getByRole('button', { name: 'Vytvoriť miestnosť' }).click()
    const invite = host.getByRole('textbox', { name: 'Odkaz pre hráčov' })
    await expect(invite).toHaveValue(/#join=[A-Z2-9]{8}$/)
    const inviteLink = await invite.inputValue()
    const code = new URL(inviteLink).hash.split('=')[1]
    const qr = host.getByRole('img', { name: 'QR kód na pripojenie k hre' })
    await expect(qr).toBeVisible()

    const playerA = await alice.newPage()
    const playerB = await boris.newPage()
    await playerA.addInitScript(`
      const play = HTMLMediaElement.prototype.play;
      let blocked = false;
      HTMLMediaElement.prototype.play = function () {
        if (!blocked && this.src.includes('test-clip.wav')) {
          blocked = true;
          return Promise.reject(new DOMException('Autoplay blocked in this test', 'NotAllowedError'));
        }
        return play.call(this);
      };
    `)
    const wav = silentWav()
    for (const page of [host, playerA]) await page.route('**/*-clip.wav', (route) => {
      const match = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '')
      if (!match) return route.fulfill({ contentType: 'audio/wav', headers: { 'accept-ranges': 'bytes' }, body: wav })
      const start = Number(match[1])
      const end = match[2] ? Math.min(wav.length - 1, Number(match[2])) : wav.length - 1
      return route.fulfill({
        status: 206, contentType: 'audio/wav',
        headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${wav.length}` },
        body: wav.subarray(start, end + 1),
      })
    })
    await playerA.goto(inviteLink)
    await playerB.goto(`${baseURL}/#join`)
    await playerB.getByRole('textbox', { name: 'KÓD MIESTNOSTI', exact: true }).fill(code)
    await playerB.getByRole('button', { name: 'Nájsť miestnosť' }).click()
    for (const [page, name] of [[playerA, 'Alica'], [playerB, 'Boris']] as const) {
      await page.getByLabel('Prezývka').fill(name)
      await page.getByRole('button', { name: 'Pripojiť sa k hre' }).click()
      await expect(page.getByText(`Hráš ako ${name}.`)).toBeVisible()
    }
    await expect(host.getByText('Hráči (2 online / 2)')).toBeVisible()
    await playerA.getByRole('checkbox', { name: /Skúsiť automaticky prehrať ukážky/ }).check()
    await host.getByRole('button', { name: 'Spustiť kvíz' }).click()
    await expect(qr).toHaveCount(0)
    for (const player of [playerA, playerB]) {
      await expect(player.getByText('Otázka a možnosti sa zobrazia, keď hostiteľ spustí časovač.')).toBeVisible()
      await expect(player.getByText('Ktorá odpoveď je správna?', { exact: true })).toHaveCount(0)
      await expect(player.getByRole('group', { name: 'Možnosti odpovede' })).toHaveCount(0)
    }
    await expect(host.getByText('Ktorá odpoveď je správna?', { exact: true })).toHaveCount(0)
    await expect(host.getByText('Druhá', { exact: true })).toHaveCount(0)
    const latePlayer = await browser.newPage()
    try {
      await latePlayer.goto(inviteLink)
      await latePlayer.getByLabel('Prezývka').fill('Neskorý hráč')
      await latePlayer.getByRole('button', { name: 'Pripojiť sa k hre' }).click()
      await expect(latePlayer.getByRole('alert')).toContainText('Pripojenie neprešlo.')
    } finally {
      await latePlayer.close()
    }
    await expect(playerA.getByText('Poznámka až po odhalení')).toHaveCount(0)
    const clip = playerA.getByRole('region', { name: 'Hudobná ukážka' })
    const audio = clip.locator('audio')
    const hostClip = host.getByRole('region', { name: 'Ukážka na tomto zariadení' })
    const hostAudio = hostClip.locator('audio')
    await expect(host.getByText(/✓ správne/)).toHaveCount(0)
    await expect(host.getByText('Poznámka až po odhalení')).toHaveCount(0)
    await hostClip.getByRole('button', { name: 'Prehrať ukážku' }).click()
    await expect.poll(() => clipState(hostAudio)).toEqual({ paused: false, time: expect.closeTo(1.25, 0) })
    await expect(clip).toHaveCount(0)
    await expect.poll(() => clipState(hostAudio)).toEqual({ paused: true, time: expect.closeTo(2.25, 1) })
    await host.getByRole('combobox', { name: /Čo uvidia hráči/ }).selectOption('audio')
    await host.getByRole('button', { name: 'Spustiť časovač a pustiť hráčom' }).click()
    await expect(playerA.getByText(/Zostáva:/)).toBeVisible()
    await expect(host.getByRole('heading', { name: 'Ktorá odpoveď je správna?' })).toBeVisible()
    await expect(playerA.getByRole('heading', { name: 'Ktorá odpoveď je správna?' })).toBeVisible()
    await expect(playerA.getByRole('button', { name: 'Druhá', exact: true })).toBeEnabled()
    await expect(hostAudio).toHaveJSProperty('paused', true)
    await expect(clip.getByRole('alert')).toContainText('Prehliadač prehrávanie zablokoval.')
    await expect(audio).toHaveJSProperty('paused', true)
    await clip.getByRole('button', { name: 'Prehrať ukážku' }).click()
    await expect.poll(() => clipState(audio)).toEqual({ paused: false, time: expect.closeTo(1.25, 0) })
    await expect.poll(() => clipState(audio)).toEqual({ paused: true, time: expect.closeTo(2.25, 1) })
    await clip.getByRole('button', { name: 'Prehrať ukážku' }).click()
    await expect.poll(() => clipState(audio)).toEqual({ paused: false, time: expect.closeTo(1.25, 0) })
    await host.getByRole('button', { name: 'Zastaviť u hráčov' }).click()
    await expect(clip).toHaveCount(0)
    await expect(playerA.getByRole('button', { name: 'Odoslať odpoveď' })).toHaveCount(0)
    await playerA.getByRole('button', { name: 'Druhá', exact: true }).click()
    await expect(playerA.getByRole('button', { name: 'Druhá', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(playerA.getByText(/Odpoveď je uložená/)).toBeVisible()
    await expect(playerA.getByRole('button', { name: 'Prvá', exact: true })).toBeDisabled()
    await playerB.getByRole('button', { name: 'Prvá', exact: true }).click()
    await expect(host.getByText('Prijaté odpovede: 2 / 2')).toBeVisible()
    await playerA.reload()
    await expect(playerA.getByText('Hráš ako Alica.')).toBeVisible()
    await expect(playerA.getByText('Odpoveď je uložená.', { exact: false })).toBeVisible()
    await expect(playerA.getByRole('button', { name: 'Druhá', exact: true })).toBeDisabled()
    await host.reload()
    await expect(host.getByText('Prijaté odpovede: 2 / 2')).toBeVisible()
    await host.getByRole('checkbox', { name: 'Zobraziť poznámku hráčom po odhalení' }).check()
    await host.getByRole('button', { name: 'Odhaliť odpoveď' }).click()
    await expect(clip).toHaveCount(0)
    await expect(playerA.getByText('Správna odpoveď!', { exact: true })).toBeVisible()
    await expect(playerA.getByRole('button', { name: 'Druhá ✓ správne', exact: true })).toBeDisabled()
    await expect(host.getByText('Druhá ✓ správne', { exact: true })).toBeVisible()
    await expect(host.getByText('Poznámka až po odhalení')).toBeVisible()
    await expect(hostAudio).toHaveAttribute('src', /bonus-clip\.wav#t=0\.5,1\.25$/)
    await hostClip.getByRole('button', { name: 'Prehrať ukážku' }).click()
    await expect.poll(() => clipState(hostAudio)).toEqual({ paused: false, time: expect.closeTo(0.5, 0) })
    await expect(clip).toHaveCount(0)
    await host.getByRole('button', { name: 'Pustiť hráčom' }).click()
    await expect(clip.locator('audio')).toHaveAttribute('src', /bonus-clip\.wav#t=0\.5,1\.25$/)
    await expect(playerB.getByText('Nesprávna odpoveď.', { exact: true })).toBeVisible()
    await expect(playerA.getByText('Poznámka až po odhalení')).toBeVisible()
    await expect(playerA.getByText('Tvoje body: 1000')).toBeVisible()
    await expect(playerB.getByText('Tvoje body: 0')).toBeVisible()
    await host.getByRole('button', { name: 'Poradie po kole' }).click()
    await expect(playerA.getByRole('heading', { name: 'Poradie', exact: true })).toBeVisible()
    await host.getByRole('button', { name: 'Pripraviť ďalšiu otázku' }).click()
    await expect(playerA.getByText('Otázka a možnosti sa zobrazia, keď hostiteľ spustí časovač.')).toBeVisible()
    await expect(clip).toHaveCount(0)
    await host.getByRole('button', { name: 'Pustiť hráčom', exact: true }).click()
    await expect(clip).toBeVisible()
    await expect(playerA.getByText('Otázka z druhého kola', { exact: true })).toHaveCount(0)
    await expect(playerA.getByRole('group', { name: 'Možnosti odpovede' })).toHaveCount(0)
    await expect(host.getByText('Otázka z druhého kola', { exact: true })).toHaveCount(0)
    await host.getByRole('button', { name: 'Zastaviť u hráčov' }).click()
    await hostClip.getByRole('button', { name: 'Spustiť časovač a prehrať tu' }).click()
    await expect.poll(() => clipState(hostClip.locator('video'))).toEqual({ paused: false, time: expect.closeTo(1, 0) })
    await expect(playerA.getByText(/Zostáva:/)).toBeVisible()
    await expect(playerA.getByRole('heading', { name: 'Otázka z druhého kola' })).toBeVisible()
    await expect(host.getByRole('heading', { name: 'Otázka z druhého kola' })).toBeVisible()
    await expect(clip).toHaveCount(0)
    const options = playerA.getByRole('group', { name: 'Možnosti odpovede' }).getByRole('button')
    await expect(options).toHaveCount(8)
    const colors = [[185, 28, 56], [36, 84, 184], [149, 96, 0], [38, 116, 55],
      [115, 57, 166], [8, 112, 111], [162, 70, 22], [78, 86, 123]]
    for (const [index, color] of colors.entries()) {
      await expect(options.nth(index)).toHaveCSS('background-color', `rgb(${color.join(', ')})`)
      await expect(options.nth(index)).toHaveCSS('color', 'rgb(255, 255, 255)')
      const [r, g, b] = color.map((value) => {
        const channel = value / 255
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
      })
      expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)).toBeGreaterThanOrEqual(4.5)
    }
    await playerB.getByRole('button', { name: 'Áno', exact: true }).click()
    await expect(host.getByText('Prijaté odpovede: 0 / 2')).toBeVisible()
    await playerB.getByRole('button', { name: 'Odpoveď 3', exact: true }).click()
    await playerB.getByRole('button', { name: 'Odoslať odpoveď' }).click()
    await expect(host.getByText('Prijaté odpovede: 1 / 2')).toBeVisible()
    await host.getByRole('button', { name: 'Uzavrieť odpovede' }).click()
    await expect(playerA.getByText('Čas na odpoveď sa skončil.', { exact: false })).toBeVisible()
    await expect(host.getByText(/✓ správne/)).toHaveCount(0)
    await expect(hostClip).toHaveCount(0)
    await host.getByRole('button', { name: 'Odhaliť odpoveď' }).click()
    await expect(clip).toHaveCount(0)
    await playerA.getByRole('checkbox', { name: /Skúsiť automaticky prehrať ukážky/ }).check()
    await host.getByRole('combobox', { name: /Čo uvidia hráči/ }).selectOption('video')
    await host.getByRole('button', { name: 'Pustiť hráčom' }).click()
    await expect(clip.getByText('Od 1 s do 2 s')).toBeVisible()
    const video = clip.locator('video')
    await expect.poll(() => clipState(video)).toEqual({ paused: false, time: expect.closeTo(1, 0) })
    await expect.poll(() => clipState(video)).toEqual({ paused: true, time: expect.closeTo(2, 1) })
    await expect(playerA.getByText('Bez odpovede.')).toBeVisible()
    await expect(playerB.getByText('Správna odpoveď!', { exact: true })).toBeVisible()
    await host.getByRole('button', { name: 'Ďalšia otázka a časovač' }).click()
    await expect(host.getByRole('heading', { name: 'Otázka na záver' })).toBeVisible()
    await expect(playerA.getByRole('heading', { name: 'Otázka na záver' })).toBeVisible()
    await expect(playerA.getByText(/Zostáva:/)).toBeVisible()
    await expect(playerA.getByRole('button', { name: 'Klavír', exact: true })).toBeEnabled()
    await host.getByRole('button', { name: 'Ukončiť hru' }).click()
    await expect(playerB.getByRole('heading', { name: 'Konečné poradie' })).toBeVisible()
    await expect(playerA.getByText('Tvoje body: 1000')).toBeVisible()
    await host.getByRole('button', { name: 'Zatvoriť a vymazať miestnosť' }).click()
    await host.getByRole('button', { name: 'Áno, vymazať miestnosť' }).click()
    await expect(playerA.getByRole('heading', { name: 'Miestnosť je zatvorená' })).toBeVisible()
  } finally {
    await Promise.all([alice.close(), boris.close()])
  }
})
