import { bounds, framing } from './framing.ts'
import { chromium } from 'playwright'
import { Neighborhood } from './neighborhood.ts'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const server = process.argv.includes('--production')
  ? await (
      await import('vite')
    ).preview({ preview: { port: 0, host: '127.0.0.1' } })
  : undefined
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(server?.resolvedUrls.local[0] ?? 'http://localhost:5173/')
  await page.waitForSelector('#palette')
  await page.waitForTimeout(800)
  const screenshot = (name) =>
    page.screenshot({ path: '/tmp/' + name + '.png' })
  await screenshot('coast')
  // Hover is a preview. It must not switch the active tool.
  await page.locator('[data-tool=Tower]').hover()
  assert.equal(
    await page.locator('#palette [aria-pressed=true]').innerText(),
    'House',
  )
  assert.equal(await page.locator('#hint kbd').innerText(), '2')
  assert.match(
    await page.locator('#paint-hint').innerText(),
    /road with towers/,
  )
  await page.locator('[data-tool=Bridge]').hover()
  assert.equal(await page.locator('#paint').isVisible(), false)
  await page.mouse.move(10, 10)
  assert.match(await page.locator('#click-hint').innerText(), /house/)
  if (process.argv.includes('--fallback')) {
    const { writeFile } = await import('node:fs/promises')
    const data = await page
      .locator('canvas')
      .evaluate((c) => c.toDataURL('image/webp', 0.92))
    await writeFile(
      'public/coast.webp',
      Buffer.from(data.split(',')[1], 'base64'),
    )
  }

  const read = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('pranav.coast.v1')))
  const click = (id) => page.locator('#' + id).click()
  await page.mouse.click(170, 560)
  const added = await read()
  assert.ok(added)
  await click('undo')
  const start = await read()
  const id = Object.keys(added).find((k) => !start[k])
  assert.deepEqual(added[id], ['House', 1])
  await click('redo')
  assert.deepEqual(await read(), added)
  await page.reload()
  await page.waitForSelector('#palette')
  // Follow the same world locations as the camera fits each new coastline.
  async function settle(city) {
    await page.waitForTimeout(700)
    const { x, y, z, span } = framing(bounds(city), 1280, 800)
    const c = Math.cos(0.59),
      s = Math.sin(0.59)
    const lift =
      (y - 0.3079) * Math.cos(0.515) - (x * s + z * c) * Math.sin(0.515)
    return (u, v) => [
      640 + ((u - 640) * 9.65 - (x * c - z * s) * 800) / span,
      400 + ((v - 400) * 9.65 + lift * 800) / span,
    ]
  }
  let view = await settle(added)
  const [ax, az] = id.split(',').map(Number)
  const house = view(
    640 + ((ax * Math.cos(0.59) - az * Math.sin(0.59)) * 800) / 9.65,
    400 +
      (((ax * Math.sin(0.59) + az * Math.cos(0.59)) * Math.sin(0.515) - 0.1) *
        800) /
        9.65,
  )
  await page.mouse.click(...house)
  assert.deepEqual((await read())[id], ['House', 2])
  await page.keyboard.press('6')
  await page.mouse.click(...house)
  assert.deepEqual(await read(), added)
  await page.keyboard.press('4')
  await page.mouse.click(...house)
  assert.deepEqual(await read(), start)
  view = await settle(start)
  // Cut a round pond through multiple original lots without clearing a square.
  await page.keyboard.press(']')
  await page.keyboard.press(']')
  await page.mouse.move(...view(618, 471))
  await page.mouse.down()
  await page.waitForSelector('#hold.ready', {
    state: 'attached',
    timeout: 2500,
  })
  await page.mouse.up()
  const pond = await read()
  assert.ok(
    Object.values(pond).some((t) =>
      t[3]?.rows.some((row) => row > 0 && row < 65535),
    ),
  )
  await settle(pond)
  await page.locator('#light').hover()
  await screenshot('pond')
  await click('undo')
  assert.deepEqual(await read(), start)
  await settle(start)
  await page.keyboard.press('[')
  await page.keyboard.press('[')
  // At the default view the lighthouse has a two-tile crossing.
  await page.mouse.click(...view(686, 535))
  await page.mouse.click(...view(753, 558))
  const gap = await read()
  assert.equal(gap['2,2'], undefined)
  assert.equal(gap['3,2'], undefined)
  await page.locator('[data-tool=Bridge]').click()
  await page.mouse.click(...view(686, 535))
  assert.deepEqual(await read(), start)
  await click('undo')
  assert.deepEqual(await read(), gap)
  await click('redo')
  assert.deepEqual(await read(), start)
  const hold = async () => {
    await page.mouse.down()
    await page.waitForSelector('#hold.ready', {
      state: 'attached',
      timeout: 2500,
    })
  }
  await page.locator('[data-tool=Land]').click()
  await page.keyboard.press(']')
  await page.mouse.move(...view(170, 315))
  await hold()
  await page.mouse.move(...view(180, 410))
  await page.mouse.move(...view(300, 535))
  await page.mouse.up()
  const peninsula = await read()
  assert.ok(Object.values(peninsula).filter((t) => t[0] === 'Land').length > 8)
  view = await settle(peninsula)
  await page.keyboard.press('4')
  await page.mouse.click(...view(181, 420))
  const pool = await read()
  assert.notDeepEqual(pool, peninsula)
  await page.locator('#light').hover()
  await settle(pool)
  await screenshot('pool')
  await click('undo')
  assert.deepEqual(await read(), peninsula)
  await settle(peninsula)
  await page.mouse.move(...view(25, 360))
  await hold()
  await page.mouse.move(...view(130, 365))
  await page.mouse.move(...view(190, 391))
  await page.mouse.move(...view(300, 386))
  await page.mouse.up()
  const river = await read()
  assert.notDeepEqual(river, peninsula)
  view = await settle(river)
  await screenshot('river')
  await page.keyboard.press('5')
  await page.mouse.click(...view(165, 380))
  const crossing = await read()
  assert.ok(Object.values(crossing).some((t) => t[3]?.link))
  await click('undo')
  assert.deepEqual(await read(), river)
  await click('redo')
  view = await settle(crossing)
  await page.keyboard.press('1')
  await page.mouse.move(...view(110, 324))
  await hold()
  await page.mouse.move(...view(228, 340))
  await page.mouse.up()
  const village = await read()
  assert.ok(Object.values(village).some((t) => t[3]?.site))
  view = await settle(village)
  await page.mouse.move(...view(115, 415))
  await hold()
  await page.mouse.move(...view(193, 441))
  await page.mouse.move(...view(263, 503))
  await page.mouse.up()
  view = await settle(await read())
  await page.keyboard.press('3')
  await page.mouse.move(...view(204, 527))
  await hold()
  await page.mouse.move(...view(310, 566))
  await page.mouse.move(...view(390, 540))
  await page.mouse.up()
  await page.waitForTimeout(540)
  await screenshot('village')
  await click('undo')
  await click('undo')
  await click('undo')
  assert.deepEqual(await read(), crossing)
  await click('undo')
  assert.deepEqual(await read(), river)
  await click('undo')
  assert.deepEqual(await read(), peninsula)
  await click('undo')
  assert.deepEqual(await read(), start)
  await page.keyboard.press('8')
  await page.mouse.click(1100, 300)
  const savedIsland = await read()
  assert.ok(Object.values(savedIsland).some((tile) => tile[3]?.rows))
  await page.reload()
  await page.waitForSelector('#palette')
  assert.deepEqual(await read(), savedIsland)
  await click('reset')
  assert.deepEqual(await read(), start)
  // Compare the actual rendered scene, including the water shader. Returning
  // to the same view within one drag must reproduce the same instant.
  const snapshot = async () => {
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    return page.locator('canvas').evaluate((c) => c.toDataURL())
  }
  await click('sound')
  assert.equal(await page.locator('#sound').getAttribute('title'), 'Mute sound')
  // An immediate drag locks into camera control, even after a long pause.
  await page.keyboard.press('1')
  await page.mouse.move(90, 260)
  await page.mouse.down()
  await page.mouse.move(240, 260)
  const paused = await snapshot()
  await page.waitForTimeout(320)
  assert.ok(
    paused === (await snapshot()),
    'the scene drifted during a held drag',
  )
  await page.mouse.move(290, 240)
  assert.ok(paused !== (await snapshot()), 'the camera must still rotate')
  await page.mouse.move(240, 260)
  assert.ok(paused === (await snapshot()), 'the scene advanced while rotating')
  await page.mouse.up()
  await page.waitForTimeout(280)
  assert.ok(paused !== (await snapshot()), 'motion did not resume on release')
  await click('sound')
  assert.deepEqual(await read(), start)
  assert.ok(await page.locator('#center').isVisible())
  await click('center')
  await page.locator('[data-tool=Hand]').click()
  await page.mouse.click(130, 280)
  await page.mouse.move(240, 260)
  await page.mouse.down()
  await page.waitForTimeout(320)
  assert.equal(await page.locator('#hold').isVisible(), false)
  await page.mouse.move(520, 350)
  await page.mouse.up()
  assert.deepEqual(await read(), start)
  await click('center')
  await page.keyboard.press('3')
  // A canceled hold should not commit or leave a delayed stamp.
  await page.mouse.move(140, 245)
  await hold()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await read(), start)
  await page.keyboard.press(']')
  await page.mouse.move(90, 450)
  await hold()
  await page.mouse.move(375, 580)
  await page.mouse.move(465, 610)
  await page.mouse.up()
  const forest = await read()
  const plants = Object.values(forest).flatMap((t) => t[2]?.points ?? [])
  assert.ok(plants.length > 12)
  await page.waitForTimeout(520)
  await screenshot('paint')
  await click('undo')
  assert.deepEqual(await read(), start)
  await click('redo')
  assert.deepEqual(await read(), forest)
  await page.keyboard.press('6')
  view = await settle(forest)
  await page.locator('[aria-label="Large brush"]').click()
  await page.mouse.move(...view(90, 450))
  await hold()
  await page.mouse.move(...view(375, 580))
  await page.mouse.move(...view(90, 450))
  await page.mouse.up()
  assert.ok(
    Object.values(await read()).flatMap((t) => t[2]?.points ?? []).length <
      plants.length / 2,
  )
  await click('undo')
  assert.deepEqual(await read(), forest)
  await click('undo')
  assert.deepEqual(await read(), start)
  await page.keyboard.press('1')
  // Completing a hold produces a draft without needing a pointermove.
  // Releasing commits that exact lot once. A blocked hold edits nothing.
  await settle(start)
  await page.mouse.move(140, 310)
  await hold()
  assert.deepEqual(await read(), start)
  await screenshot('hold')
  await page.mouse.up()
  const held = Object.values(await read()).filter((t) => t[3]?.site)
  assert.equal(held.length, 1)
  assert.equal(held[0][1], 1)
  const island = await read()
  const [hx, hz] = held[0][3].site.lane
  const fit = framing(bounds(island), 1280, 800)
  const project = (x, z) => [
    640 +
      (((x - fit.x) * Math.cos(0.59) - (z - fit.z) * Math.sin(0.59)) * 800) /
        fit.span,
    400 +
      ((((x - fit.x) * Math.sin(0.59) + (z - fit.z) * Math.cos(0.59)) *
        Math.sin(0.515) +
        (fit.y - 0.015) * Math.cos(0.515)) *
        800) /
        fit.span,
  ]
  await settle(island)
  await page.mouse.move(...project(hx, hz))
  await hold()
  assert.equal(
    await page.locator('#build-guide').innerText(),
    'Drag to extend this road',
  )
  await page.mouse.move(...project(hx + 0.7, hz))
  await page.mouse.up()
  const extended = Object.values(await read()).find((t) => t[3]?.site)?.[3].site
  assert.ok(extended.end[0] > hx + 0.6)
  await click('undo')
  assert.deepEqual(await read(), island)
  await click('undo')
  await settle(start)
  await page.mouse.move(620, 350)
  await hold()
  assert.ok(await page.locator('#build-guide').isVisible())
  await page.mouse.up()
  assert.deepEqual(await read(), start)
  await page.mouse.move(90, 260)
  await hold()
  await page.mouse.move(320, 210)
  await page.mouse.move(90, 260)
  await page.mouse.up()
  const street = await read()
  const lots = Object.values(street).filter((t) => t[3]?.site?.lane)
  const houses = lots.filter((t) => t[0] === 'House')
  assert.equal(houses.length, 2)
  assert.deepEqual(houses.map((t) => t[1]).sort(), [1, 2])
  assert.ok(lots.some((t) => t[0] === 'Fountain' || t[0] === 'Square'))
  assert.ok(Object.values(street).some((t) => t[2]?.points.length))
  for (const id in start) assert.deepEqual(street[id], start[id])
  await settle(street)
  await screenshot('street')
  await click('undo')
  assert.deepEqual(await read(), start)
  await click('redo')
  await page.reload()
  await page.waitForSelector('#palette')
  assert.deepEqual(await read(), street)
  await click('reset')
  await settle(start)
  await page.keyboard.press('2')
  await page.mouse.move(80, 270)
  await hold()
  await page.mouse.move(255, 355)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(await read(), start)
  await page.mouse.move(80, 270)
  await hold()
  await page.mouse.move(255, 355)
  await page.mouse.move(300, 560)
  await page.mouse.up()
  const promenade = Object.values(await read()).filter((t) => t[3]?.site?.lane)
  assert.equal(promenade.filter((t) => t[0] === 'Tower').length, 1)
  assert.ok(promenade.some((t) => t[0] === 'Fountain'))
  assert.ok(!promenade.some((t) => t[0] === 'House'))
  await settle(await read())
  await screenshot('tower-road')
  await click('undo')
  assert.deepEqual(await read(), start)
  await page.keyboard.press('1')
  await page.mouse.move(456, 380)
  await page.keyboard.down('Space')
  await page.mouse.down()
  await page.mouse.move(700, 400)
  await page.mouse.up()
  await page.keyboard.up('Space')
  assert.deepEqual(await read(), start)
  await click('center')
  await page.mouse.move(450, 380)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(742, 430, { steps: 4 })
  await page.mouse.up({ button: 'right' })
  await page.mouse.move(10, 10)
  assert.ok(await page.locator('#center').isVisible())
  await page.waitForTimeout(420)
  await screenshot('reverse')
  assert.deepEqual(await read(), start)
  await click('center')
  assert.deepEqual(await read(), start)
  await click('light')
  await page.waitForTimeout(1500)
  await screenshot('sunset')
  assert.equal(
    await page.locator('#light').getAttribute('title'),
    'Switch to night',
  )
  await click('light')
  await page.waitForTimeout(1500)
  await screenshot('night')
  const download = page.waitForEvent('download')
  await click('photo')
  assert.match((await download).suggestedFilename(), /png$/)
  await click('about')
  await page.keyboard.press('Escape')
  await click('light')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(1300)
  await page.locator('[data-tool=Tower]').tap()
  assert.match(
    await page.locator('#hint').getAttribute('data-mobile'),
    /clock tower/,
  )
  await page.locator('[data-tool=House]').tap()
  await screenshot('phone')
  const client = await page.context().newCDPSession(page)
  const touch = (type, ...points) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })),
    })
  await touch('touchStart', [80, 230])
  await page.waitForSelector('#hold.ready', {
    state: 'attached',
    timeout: 2500,
  })
  await touch('touchMove', [300, 245])
  await touch('touchEnd')
  const lane = await read()
  assert.ok(Object.values(lane).some((t) => t[3]?.site?.lane))
  await click('undo')
  assert.deepEqual(await read(), start)
  await settle(start)
  await page.locator('[data-tool=Trees]').tap()
  await page.keyboard.press('[')
  assert.match(await page.locator('#brush span').innerText(), /grove/)
  await screenshot('brush-phone')
  await page.touchscreen.tap(140, 250)
  assert.equal(
    Object.values(await read()).filter(([k]) => k === 'Trees').length,
    Object.values(start).filter(([k]) => k === 'Trees').length + 1,
  )
  await click('undo')
  assert.deepEqual(await read(), start)
  await touch('touchStart', [90, 240])
  await touch('touchMove', [220, 260])
  const touched = await snapshot()
  await page.waitForTimeout(240)
  assert.ok(
    touched === (await snapshot()),
    'touch rotation should freeze motion',
  )
  await touch('touchEnd')
  await page.waitForTimeout(240)
  assert.ok(
    touched !== (await snapshot()),
    'touch release should resume motion',
  )
  assert.deepEqual(await read(), start)
  assert.ok(await page.locator('#center').isVisible())
  await click('center')
  await touch('touchStart', [90, 240])
  await page.waitForSelector('#hold.ready', {
    state: 'attached',
    timeout: 2500,
  })
  await touch('touchMove', [290, 255])
  await touch('touchEnd')
  assert.ok(Object.keys(await read()).length > Object.keys(start).length + 2)
  await click('undo')
  assert.deepEqual(await read(), start)
  await touch('touchStart', [90, 240])
  await page.waitForSelector('#hold.ready', {
    state: 'attached',
    timeout: 2500,
  })
  await touch('touchMove', [155, 255])
  await touch('touchStart', [155, 255], [235, 280])
  await touch('touchMove', [100, 255], [295, 280])
  await touch('touchEnd')
  assert.deepEqual(await read(), start)
  assert.ok(await page.locator('#center').isVisible())
  await page.locator('[data-tool=Hand]').tap()
  await page.touchscreen.tap(120, 240)
  assert.deepEqual(await read(), start)
  await click('reset')
  assert.deepEqual(await read(), start)
  // A deliberately tight waterfront gap and a tap just over the parcel
  // boundary beside an existing roof. Both are visible at the default angle.
  const row = new Neighborhood({}, 'House')
  row.extend([0, 0])
  row.extend([10, 0])
  row.finish()
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.evaluate(
    (city) => localStorage.setItem('pranav.coast.v1', JSON.stringify(city)),
    row.draft,
  )
  await page.reload()
  await page.waitForSelector('#palette')
  const originalRow = await read()
  await page.mouse.click(504, 313)
  const filled = await read()
  assert.equal(filled['2,-1'][0], 'House')
  assert.ok(filled['2,-1'][3].site.scale < 1)
  await click('undo')
  assert.deepEqual(await read(), originalRow)
  await settle(originalRow)
  await page.mouse.move(504, 313)
  await hold()
  await page.mouse.up()
  assert.deepEqual(await read(), filled)
  await click('undo')
  await settle(originalRow)
  await page.touchscreen.tap(716, 488)
  const snapped = await read()
  assert.equal(snapped['6,1'][0], 'House')
  assert.deepEqual(snapped['7,1'], originalRow['7,1'])
  await click('undo')
  assert.deepEqual(await read(), originalRow)

  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.reload()
  await page.waitForSelector('#fallback img')
  assert.ok(
    await page
      .locator('#fallback img')
      .evaluate((img) => img.complete && img.naturalWidth > 0),
  )
  assert.deepEqual(errors, [])
  console.log(
    'Edits, crossings, undo/redo, reload, camera, lighting, download, dialog, touch, reset and fallback passed.',
  )
} finally {
  await browser.close()
  await server?.close()
}
