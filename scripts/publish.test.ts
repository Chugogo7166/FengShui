import { beforeEach, expect, test, vi } from 'vitest'
import type { Draft } from '../src/editor/drafts'

const saved = new Map<string,string>(), steam = vi.fn()
let refuse = false
vi.stubGlobal('localStorage',{ getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { if (refuse) throw new Error('full'); saved.set(key,value) } })
vi.mock('../src/platform/steam',() => ({ desktop: undefined, steam: (...args: unknown[]) => steam(...args) }))
vi.mock('../src/board/picture',() => ({ levelPicture: () => ({ canvas: { toDataURL: () => 'data:image/png;base64,AAAA' }, done: Promise.resolve() }) }))
const { takeDown, upload } = await import('../src/editor/publish')
const { findDraft, removeDraft, storeDraft } = await import('../src/editor/drafts')
const { own } = await import('../src/screens/community/source')
const { levels } = await import('../src/data/loader')

let count = 0
const draft = (change: Partial<Draft> = {}): Draft => {
  const id = 'draft-' + ++count
  return { id, title: 'Mine', author: '', description: '', updated: 1, level: { ...levels['home-001'], id }, ...change }
}
/** Steam answers only when told to, so that a test decides what is still open when the next thing is asked. */
function slow() {
  const calls: { op: string; answer: (value: unknown) => void }[] = []
  steam.mockImplementation((op: string) => new Promise(answer => calls.push({ op, answer })))
  let answered = 0
  const next = async (value: unknown) => {
    await vi.waitFor(() => expect(calls.length).toBeGreaterThan(answered))
    calls[answered++].answer(value)
  }
  return { calls, next }
}
const live = { id: '42', published: true, agreement: false }
beforeEach(() => { saved.clear(); refuse = false; steam.mockReset() })

test('what is asked of Steam for one draft happens in the order it was asked',async () => {
  const mine = draft({ steamId: '42', steamPublished: true })
  storeDraft(mine)
  const { calls, next } = slow(), hidden = [takeDown(mine.id),takeDown(mine.id)], sent = upload(mine)
  await next(true); await next(live)
  await Promise.all([...hidden,sent])
  expect(calls.map(call => call.op)).toEqual(['unpublish','publish'])
  expect(findDraft(mine.id)?.steamPublished).toBe(true)
})
test('a draft that is being deleted cannot be published again behind its back',async () => {
  const mine = draft({ steamId: '42', steamPublished: true })
  storeDraft(mine)
  const { calls, next } = slow(), gone = takeDown(mine.id,true), sent = upload(mine).catch(() => 'refused')
  await next(true)
  expect(await gone).toBe(true)
  expect(await sent).toBe('refused')
  expect(calls.map(call => call.op)).toEqual(['unpublish'])
  expect(findDraft(mine.id)).toBeUndefined()
  // Saved again from an editor that still had it open, it can be published like any other.
  storeDraft(mine)
  const again = upload(mine)
  await next(live)
  expect(await again).toMatchObject({ published: true, saved: true })
})
test('an update that fails after hiding does not call the level public',async () => {
  const mine = draft({ steamId: '42', steamPublished: true })
  storeDraft(mine)
  const { next } = slow(), hidden = takeDown(mine.id), sent = upload(mine)
  await next(true); await next({ ...live, published: false })
  await Promise.all([hidden,sent])
  expect(findDraft(mine.id)?.steamPublished).toBe(false)
})
test('no Workshop item is made while its number could not be kept',async () => {
  const mine = draft()
  storeDraft(mine)
  steam.mockResolvedValue(live)
  refuse = true
  expect(await upload(mine)).toBe('unsaved')
  expect(steam).not.toHaveBeenCalled()
  refuse = false
  await upload(mine)
  expect(findDraft(mine.id)?.steamId).toBe('42')
})
test('a deleted draft is still known as the maker\'s own',() => {
  const mine = draft()
  storeDraft(mine)
  removeDraft(mine.id)
  expect(own(mine.id)).toBe(true)
  expect(JSON.parse(saved.get('fengshui:progress')!).made).toContain(mine.id)
})
