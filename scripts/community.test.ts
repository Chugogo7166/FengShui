import { beforeEach, expect, test, vi } from 'vitest'
import type { Source } from '../src/screens/community/source'

const saved = new Map<string,string>()
let refuse = false
vi.stubGlobal('localStorage',{ getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { if (refuse) throw new Error('full'); saved.set(key,value) } })
const { pin, source, unpaid, withPasted } = await import('../src/screens/community/source')
const { admit, pack, unpack } = await import('../src/editor/code')
const bringIn = async (text: string, replaced?: string) => pin(await unpack(text),replaced)
const { levels } = await import('../src/data/loader')
const { works } = await import('../src/state/works')
const { amendDraft, findDraft, storeDraft } = await import('../src/editor/drafts')

const every = { text: '', sort: 'newest' as const, saved: false }
const remote = (count: number): Source => ({
  perPage: 5,
  list: async ({ page }) => ({ total: count, posts: Array.from({ length: count },(_,i) => ({ id: 'steam-'+i, title: 'Steam '+i, author: 'someone', description: '', plays: i, saved: false, mine: false })).slice((page-1)*5,page*5) }),
  fetch: async () => undefined, save: async () => {}, started() {}, left() {},
})
const paste = async (id: string, brief = levels['home-001'].brief!) => bringIn(await pack({ id, title: 'Pasted '+id, author: 'a friend', description: '', level: { ...levels['home-001'], id, brief } }))
const code = (title: string, source: string, author = '') => pack({ id: 'work-a', title, author, description: '', level: { ...levels[source], id: 'work-a' } })
beforeEach(() => saved.clear())

test('levels brought in with a code stay on the Steam board, and no Steam level goes missing',async () => {
  for (const id of ['work-a','work-b','work-c']) await paste(id)
  const board = withPasted(remote(12)), pages = await Promise.all([1,2,3].map(page => board.list({ ...every, page })))
  const ids = pages.flatMap(page => page.posts.map(post => post.id))
  expect(pages.map(page => page.posts.length)).toEqual([5,5,5])
  expect(new Set(ids.slice(0,3))).toEqual(new Set(['work-a','work-b','work-c']))
  expect(ids.slice(3)).toEqual(Array.from({ length: 12 },(_,i) => 'steam-'+i))
  expect(pages[0].total).toBe(15)
  expect(await board.fetch(pages[0].posts[0])).toMatchObject({ rules: levels['home-001'].rules })
})
test('a pasted letter is cut to the length the editor allows',async () => {
  const { post } = await paste('work-long',{ client: 'x'.repeat(500), text: 'y'.repeat(9000) })
  expect(post.level?.brief).toEqual({ client: 'x'.repeat(28), text: 'y'.repeat(120) })
})
test('the pasted levels stay when Steam cannot be reached',async () => {
  await paste('work-a')
  const board = withPasted({ ...remote(3), list: () => Promise.reject(new Error('offline')) })
  expect(await board.list({ ...every, page: 1 })).toMatchObject({ posts: [{ id: 'work-a' }], total: 1, partial: true })
  saved.clear()
  await expect(board.list({ ...every, page: 1 })).rejects.toThrow()
})
test('a search and the saved tab cover pasted levels as well',async () => {
  for (const id of ['work-a','work-b']) await paste(id)
  const board = withPasted(remote(0)), [first] = (await board.list({ ...every, page: 1 })).posts
  await board.save(first,true)
  expect((await board.list({ ...every, saved: true, page: 1 })).posts.map(post => post.id)).toEqual([first.id])
  expect((await board.list({ ...every, text: 'pasted work-b', page: 1 })).posts.map(post => post.id)).toEqual(['work-b'])
})
test('a code that cannot be saved is not reported as pinned',async () => {
  const code = await pack({ id: 'work-a', title: 'A', author: '', description: '', level: { ...levels['home-001'], id: 'work-a' } })
  refuse = true
  expect((await bringIn(code)).problem).toBe('unsaved')
  refuse = false
  expect((await bringIn(code)).problem).toBeUndefined()
  expect((await bringIn(code)).problem).toBeUndefined()
})
test('another version of a level on the board replaces it only when asked twice',async () => {
  await bringIn(await code('First','home-001'))
  const second = await code('Second','home-002')
  const { problem, known } = await bringIn(second)
  expect(problem).toBe('older')
  expect((await bringIn(await code('First','home-001','someone else'))).problem).toBe('older')
  expect(works()).toMatchObject([{ title: 'First', author: '' }])
  expect((await bringIn(second,known)).problem).toBeUndefined()
  expect(works().map(work => work.title)).toEqual(['Second'])
  expect((await bringIn(await code('Third','home-003'),known)).problem).toBe('older')
})
test('what Steam answered is not lost while the draft cannot be written',() => {
  const draft = { id: 'draft-full-disk', title: 'Mine', author: '', description: '', updated: 1, level: { ...levels['home-001'], id: 'draft-full-disk' } }
  storeDraft(draft)
  refuse = true
  expect(amendDraft(draft.id,{ steamId: '42', steamPublished: true })).toBe(false)
  refuse = false
  expect(findDraft(draft.id)).toMatchObject({ steamId: '42', steamPublished: true })
  storeDraft({ ...findDraft(draft.id)!, title: 'Later' })
  expect(saved.get('fengshui:drafts')).toContain('"steamId":"42"')
})
test('coins come from the work of other players, not from the samples or the maker\'s own levels',async () => {
  const { posts } = await source.list({ ...every, page: 1 })
  expect(posts.map(post => post.id).sort()).toEqual([1,2,3,4,5,6].map(n => 'sample-00'+n))
  expect(posts.map(post => unpaid(post))).toEqual(posts.map(() => 'result.sample'))
  expect(unpaid((await paste('work-friend')).post)).toBeUndefined()
  storeDraft({ id: 'draft-own', title: 'Mine', author: '', description: '', updated: 1, level: { ...levels['home-001'], id: 'draft-own' } })
  expect(unpaid((await paste('draft-own')).post)).toBe('result.own')
})
test('starting a level from an old card does not bring the old level back',async () => {
  const { post } = await bringIn(await code('First','home-001'))
  const { known } = await bringIn(await code('Second','home-002'))
  await bringIn(await code('Second','home-002'),known)
  source.started(post)
  expect(works().map(({ title, plays }) => [title,plays])).toEqual([['Second',1]])
})
test('a level that calls itself one of the game\'s own gets another id',() => {
  expect(admit(levels['home-001']).id).toBe('work-home-001')
})
