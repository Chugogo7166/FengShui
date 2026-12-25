// What happens when answers come late, dialogs open mid-drag, or the player leaves before something is done.
// Steam is played by a stand-in whose replies each test holds back and releases.
import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const base = process.env.FENGSHUI_TEST_URL ?? 'http://127.0.0.1:5173/'
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const executablePath = process.env.FENGSHUI_CHROME ?? (await access(chrome).then(() => chrome, () => undefined))
const browser = await chromium.launch({
  executablePath,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
let failures = 0

async function check(name, run) {
  if (process.argv.length > 2 && !name.includes(process.argv[2])) return
  const page = await browser.newPage({ locale: 'zh-TW', viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(7500)
  await page.route(url => url.pathname.startsWith('/__'), route =>
    route.request().method() === 'GET' ? route.continue() : route.abort())
  try {
    await run(page)
    console.log('ok', name)
  } catch (error) {
    failures++
    console.error('FAIL', name, error)
  } finally {
    await page.close()
  }
}

async function visible(page, selector) {
  await page.locator(selector).first().waitFor({ state: 'visible' })
  await page.waitForFunction(() => !document.querySelector('.screen-root > .screen-entering, dialog[open].screen-entering'))
}

async function level(page) {
  await page.goto(base + '?layout-preview=level')
  await visible(page, '.board-surface canvas')
}

const fridge = '.board-controls [data-furniture="fridge"]'
const logical = (x, y) => [x * 2 / 3, y * 2 / 3]

async function startDrag(page, selector, destination) {
  const bounds = await page.locator(selector).first().boundingBox()
  assert.ok(bounds, 'the piece is visible before dragging')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.down()
  await page.mouse.move(...logical(...destination), { steps: 8 })
  await page.locator('.held-item').waitFor()
  await page.waitForTimeout(130)
}

async function boardFixture(page) {
  await page.addInitScript(() => {
    const saved = new Map()
    const pending = new Map()
    window.testPublishes = []
    window.testObservers = new Set()
    window.ResizeObserver = class extends ResizeObserver {
      observe(node, ...args) {
        if (node === document.documentElement) window.testObservers.add(this)
        return super.observe(node, ...args)
      }
      disconnect() {
        window.testObservers.delete(this)
        return super.disconnect()
      }
    }
    window.testLoads = pending
    window.testTracking = []
    window.fengShuiDesktop = {
      info: () => ({ language: 'zh-Hant', steam: true }),
      read: key => saved.get(key) ?? null,
      write: (key, data) => { saved.set(key, data); return true },
      workshop: async (op, data) => {
        if (op === 'list') return {
          total: 2,
          items: ['101', '102'].map(id => ({
            id, title: '別人的作品 ' + id, description: '', author: '1234',
            plays: 0, subscribed: false, mine: false,
          })),
        }
        if (op === 'publish') return new Promise(resolve => window.testPublishes.push({ data, resolve }))
        if (op === 'load') return new Promise(resolve => pending.set(data.id, resolve))
        if (op === 'trackStart' || op === 'trackStop') window.testTracking.push([op, data.id])
        return true
      },
    }
  })
  await page.goto(base)
  await visible(page, '[data-layout-id="S01.community"]')
  await page.locator('[data-layout-id="S01.community"]').click()
  await visible(page, '.pin-card')
}

async function take(page, id) {
  await page.locator('.pin-card').filter({ hasText: '別人的作品 ' + id }).click()
  await visible(page, 'dialog.post[open]')
  await page.locator('dialog.post[open] .post-actions button').first().click()
  await page.waitForFunction(id => window.testLoads.has(id), id)
}

async function deliver(page, id) {
  await page.evaluate(async id => {
    const { levels } = await import('/src/data/loader.ts')
    window.testLoads.get(id)({ level: { ...levels['home-001'], id: 'draft-workshop-' + id } })
  }, id)
}

try {
  await check('pause opened during a furniture drag freezes the board', async page => {
    await level(page)
    await startDrag(page, fridge, [380, 700])
    await page.keyboard.press('m')
    await visible(page, 'dialog.pause[open]')
    await page.mouse.up()
    await page.keyboard.press('Escape')
    await page.locator('dialog.pause[open]').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.loose-item[data-furniture="fridge"]').count(), 0,
      'releasing while the menu is open must not move the fridge to the desk')
  })

  await check('a menu opened and closed again during a drag still calls the drag off', async page => {
    await level(page)
    await startDrag(page, fridge, [380, 700])
    await page.keyboard.press('m')
    await visible(page, 'dialog.pause[open]')
    await page.keyboard.press('Escape')
    await page.locator('dialog.pause').waitFor({ state: 'detached' })
    await page.mouse.up()
    assert.equal(await page.locator('.held-item').count(), 0)
    assert.equal(await page.locator('.loose-item[data-furniture="fridge"]').count(), 0)
  })

  await check('submit while holding and pointercancel preserve the last committed board', async page => {
    await level(page)
    await page.locator(fridge).first().click()
    await page.locator(fridge).first().click()
    await page.locator('.held-item').waitFor()
    await page.locator('.send').click()
    assert.match(await page.locator('.level-screen [role=status]').first().textContent(), /先把手上的家具放下/)
    assert.equal(await page.locator('dialog[open]').count(), 0)
    await page.keyboard.press('Escape')
    await page.locator('.held-item').waitFor({ state: 'detached' })
    await startDrag(page, fridge, [380, 700])
    const target = page.locator(fridge + '.lifted-away').first()
    await target.dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', isPrimary: true })
    await page.mouse.up()
    assert.equal(await page.locator('.held-item').count(), 0)
    assert.equal(await page.locator('.loose-item[data-furniture="fridge"]').count(), 0)
    assert.ok(await page.locator(fridge).count())
  })

  await check('undo and redo while holding restore the committed furniture position', async page => {
    await level(page)
    await startDrag(page, fridge, [380, 700])
    await page.mouse.up()
    const loose = page.locator('.loose-item[data-furniture="fridge"]')
    await loose.waitFor()
    await loose.click()
    await page.locator('.held-item').waitFor()
    await page.keyboard.press('Control+z')
    await page.locator(fridge).first().waitFor()
    await page.locator(fridge).first().click()
    await page.locator(fridge).first().click()
    await page.locator('.held-item').waitFor()
    await page.keyboard.press('Control+y')
    await loose.waitFor()
    assert.equal(await page.locator('.held-item').count(), 0)
  })

  await check('a slower Workshop reply cannot replace the newest trial or leave its listeners behind', async page => {
    await boardFixture(page)
    await take(page, '101')
    await take(page, '102')
    await deliver(page, '102')
    await visible(page, '.trial canvas')
    assert.equal(await page.locator('.trial .level-screen').getAttribute('data-layout-level'), 'draft-workshop-102')
    await deliver(page, '101')
    await page.waitForFunction(() => window.testTracking.length >= 2, null, { timeout: 1200 }).catch(() => {})
    const actual = await page.locator('.trial .level-screen').getAttribute('data-layout-level')
    await visible(page, '.trial canvas')
    const observers = await page.evaluate(() => window.testObservers.size)
    const tracked = await page.evaluate(() => window.testTracking)
    assert.deepEqual({ actual, tracked, observers }, {
      actual: 'draft-workshop-102',
      tracked: [['trackStart', '102']],
      observers: 1,
    })
  })

  await check('pending Workshop load does not open a trial after leaving the board', async page => {
    await boardFixture(page)
    await take(page, '101')
    await page.locator('[data-layout-id="S10.back"]').click()
    await visible(page, '[data-layout-id="S01.community"]')
    await deliver(page, '101')
    await page.waitForTimeout(100)
    assert.equal(await page.locator('.trial').count(), 0)
    assert.deepEqual(await page.evaluate(() => window.testTracking), [])
  })
  await check('late Workshop publication does not overwrite newer draft edits', async page => {
    await boardFixture(page)
    await page.evaluate(async () => {
      const { levels } = await import('/src/data/loader.ts')
      const { storeDraft } = await import('/src/editor/drafts.ts')
      const level = { ...levels['home-001'], id: 'draft-publish-test', title: '舊稿' }
      storeDraft({ id: level.id, title: level.title, author: '', description: '', level, updated: 1 })
    })
    await page.getByRole('button', { name: '我的作品', exact: true }).click()
    await page.locator('.pin-card').filter({ hasText: '舊稿' }).click()
    await visible(page, 'dialog.post[open]')
    await page.getByRole('button', { name: '發布委託', exact: true }).click()
    await visible(page, 'dialog.publish[open]')
    await page.getByRole('button', { name: '發布到 Steam', exact: true }).click()
    await page.waitForFunction(() => window.testPublishes.length === 1)
    await page.keyboard.press('Escape')
    await page.locator('.pin-card').filter({ hasText: '舊稿' }).click()
    await visible(page, 'dialog.post[open]')
    await page.getByRole('button', { name: '繼續製作', exact: true }).click()
    await visible(page, '.editor-screen .title-input')
    await page.locator('.title-input').fill('新稿')
    await page.locator('.title-input').press('Tab')

    const getDraft = () => page.evaluate(async () => {
      const { drafts } = await import('/src/editor/drafts.ts')
      return drafts().find(draft => draft.id === 'draft-publish-test')
    })
    assert.equal((await getDraft()).title, '新稿')
    await page.evaluate(() => window.testPublishes[0].resolve({ id: '314', agreement: false, published: true }))
    await page.waitForFunction(async () => {
      const { drafts } = await import('/src/editor/drafts.ts')
      return drafts().some(draft => draft.steamId === '314')
    })
    const saved = await getDraft()
    assert.deepEqual({ editable: saved.title, public: saved.published.title },
      { editable: '新稿', public: '舊稿' })
  })

  await check('publishing again before Steam answers joins the first upload, and deleting waits for it', async page => {
    await boardFixture(page)
    await page.evaluate(async () => {
      const { levels } = await import('/src/data/loader.ts')
      const { storeDraft } = await import('/src/editor/drafts.ts')
      const level = { ...levels['home-001'], id: 'draft-twice', title: '發兩次' }
      storeDraft({ id: level.id, title: level.title, author: '', description: '', level, updated: 1 })
    })
    const card = page.locator('.pin-card').filter({ hasText: '發兩次' })
    const press = name => page.getByRole('button', { name, exact: true }).click()
    await press('我的作品')
    for (const first of [true, false]) {
      await card.click()
      await visible(page, 'dialog.post[open]')
      await press('發布委託')
      await visible(page, 'dialog.publish[open]')
      if (first) await press('發布到 Steam')
      await page.waitForFunction(() => window.testPublishes.length > 0)
      await page.keyboard.press('Escape')
      await page.locator('dialog.publish').waitFor({ state: 'detached' })
    }
    assert.equal(await page.evaluate(() => window.testPublishes.length), 1)
    await card.click()
    await visible(page, 'dialog.post[open]')
    await page.locator('dialog.post[open] .post-actions .danger').click()
    await visible(page, 'dialog.confirm[open]')
    await page.locator('dialog.confirm[open] .danger').click()
    await page.waitForTimeout(200)
    assert.equal(await card.count(), 1, 'nothing is deleted while Steam has yet to answer')
    await page.evaluate(() => window.testPublishes[0].resolve({ id: '271', agreement: false, published: true }))
    await visible(page, 'dialog.confirm[open]')
    assert.equal(await page.locator('dialog.confirm[open] .danger').count(), 2, 'it asks what to do with the Workshop item')
  })

  await check('an upload of an older version does not pass for the current one', async page => {
    await boardFixture(page)
    const keep = (title, updated) => page.evaluate(async ([title, updated]) => {
      const { levels } = await import('/src/data/loader.ts')
      const { findDraft, storeDraft } = await import('/src/editor/drafts.ts')
      const level = { ...levels['home-001'], id: 'draft-older', title }
      storeDraft({ author: '', description: '', ...findDraft(level.id), id: level.id, title, level, updated })
    }, [title, updated])
    const press = name => page.getByRole('button', { name, exact: true }).click()
    const open = async () => {
      await page.locator('.pin-card').filter({ hasText: '改到一半' }).click()
      await visible(page, 'dialog.post[open]')
      await press('發布委託')
      await visible(page, 'dialog.publish[open]')
    }
    await keep('改到一半', 1)
    await press('我的作品')
    await open()
    await press('發布到 Steam')
    await page.waitForFunction(() => window.testPublishes.length === 1)
    await page.keyboard.press('Escape')
    await page.locator('dialog.publish').waitFor({ state: 'detached' })
    await keep('改好了', 2)
    await open()
    await page.evaluate(() => window.testPublishes[0].resolve({ id: '272', agreement: false, published: true }))
    await page.waitForFunction(() => document.querySelector('.publish .publish-status')?.textContent.includes('修改前的版本'))
    await page.locator('dialog.publish .primary').first().click()
    await page.waitForFunction(() => window.testPublishes.length === 2)
    assert.deepEqual(await page.evaluate(() => [window.testPublishes[1].data.id, window.testPublishes[1].data.title]), ['272', '改好了'])
  })

  await check('notebook page turn retains focus and Escape returns it to the cover', async page => {
    await level(page)
    const cover = page.locator('.notebook-cover')
    await cover.click()
    await visible(page, 'dialog.notebook-modal[open]')
    const next = page.locator('dialog[open] .page-nav.next')
    await next.focus()
    await page.keyboard.press('Enter')
    assert.equal(await next.evaluate(node => node === document.activeElement), true)
    await page.keyboard.press('Escape')
    await page.locator('dialog.notebook-modal').waitFor({ state: 'detached' })
    assert.equal(await cover.evaluate(node => node === document.activeElement), true)
  })
  await check('a file still being read gives way to a code pasted after it', async page => {
    await boardFixture(page)
    await page.evaluate(() => {
      const read = File.prototype.text
      File.prototype.text = async function () { await new Promise(resolve => { window.testReadFile = resolve }); return read.call(this) }
    })
    await page.getByRole('button', { name: '輸入關卡碼', exact: true }).click()
    await visible(page, 'dialog.code-modal[open]')
    await page.locator('dialog.code-modal input[type=file]').setInputFiles({ name: 'level.txt', mimeType: 'text/plain', buffer: Buffer.from('from the file') })
    await page.waitForFunction(() => !!window.testReadFile)
    await page.locator('dialog.code-modal textarea').fill('pasted later')
    await page.evaluate(() => window.testReadFile())
    await page.waitForTimeout(100)
    assert.equal(await page.locator('dialog.code-modal textarea').inputValue(), 'pasted later')
  })
  await check('a code check dismissed with Escape does not open a dialog on the title', async page => {
    await boardFixture(page)
    const code = await page.evaluate(async () => {
      const { pack } = await import('/src/editor/code.ts')
      const { levels } = await import('/src/data/loader.ts')
      const level = { ...levels['home-001'], id: 'draft-dismissed-code' }
      const code = await pack({ id: level.id, title: '離開前輸入', author: '', description: '', level })
      const Native = window.DecompressionStream
      window.DecompressionStream = class {
        constructor(format) {
          const decoder = new Native(format)
          const gate = new Promise(resolve => { window.testResumeCode = resolve })
          const delayed = new TransformStream({ async transform(chunk, ctl) { await gate; ctl.enqueue(chunk) } })
          return { writable: decoder.writable, readable: decoder.readable.pipeThrough(delayed) }
        }
      }
      return code
    })
    await page.getByRole('button', { name: '輸入關卡碼', exact: true }).click()
    await visible(page, 'dialog.code-modal[open]')
    await page.locator('dialog.code-modal textarea').fill(code)
    await page.locator('dialog.code-modal .dialog-actions button').last().click()
    await page.waitForFunction(() => !!window.testResumeCode)
    await page.keyboard.press('Escape')
    await page.locator('dialog.code-modal').waitFor({ state: 'detached' })
    await page.locator('[data-layout-id="S10.back"]').click()
    await visible(page, '[data-layout-id="S01.community"]')
    await page.evaluate(() => window.testResumeCode())
    await page.waitForFunction(async () => {
      const { works } = await import('/src/state/works.ts')
      return works().some(work => work.id === 'draft-dismissed-code')
    }, null, { timeout: 1000 }).catch(() => {})
    assert.equal(await page.locator('dialog.post[open]').count(), 0,
      'the dismissed board must not open a post dialog on the title')
    assert.equal(await page.evaluate(async () => (await import('/src/state/works.ts')).works().length), 0,
      'closing the dialog calls the code off')
  })

  await check('saving a post restores keyboard focus to its replacement on the board', async page => {
    await boardFixture(page)
    const card = page.locator('.pin-card').filter({ hasText: '別人的作品 101' })
    await card.focus()
    await page.keyboard.press('Enter')
    await visible(page, 'dialog.post[open]')
    await page.locator('dialog.post[open] .post-actions button').nth(1).focus()
    await page.keyboard.press('Enter')
    await page.locator('dialog.post').waitFor({ state: 'detached' })
    await page.waitForTimeout(100)
    assert.equal(await card.evaluate(node => node === document.activeElement), true)
  })
} finally {
  await browser.close()
}
process.exitCode = Number(failures > 0)
