import { beforeEach, expect, test, vi } from 'vitest'
import type { Source } from '../src/screens/community/source'

const saved = new Map<string,string>()
vi.stubGlobal('localStorage',{ getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { saved.set(key,value) } })
const { bringIn, withPasted } = await import('../src/screens/community/source')
const { admit, pack } = await import('../src/editor/code')
const { levels } = await import('../src/data/loader')

const every = { text: '', sort: 'newest' as const, saved: false }
const remote = (count: number): Source => ({
  perPage: 5,
  list: async ({ page }) => ({ total: count, posts: Array.from({ length: count },(_,i) => ({ id: 'steam-'+i, title: 'Steam '+i, author: 'someone', description: '', plays: i, saved: false, mine: false })).slice((page-1)*5,page*5) }),
  fetch: async () => undefined, save: async () => {}, started() {}, left() {},
})
const paste = async (id: string, brief = levels['home-001'].brief!) => bringIn(await pack({ id, title: 'Pasted '+id, author: 'a friend', description: '', level: { ...levels['home-001'], id, brief } }))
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
  const post = await paste('work-long',{ client: 'x'.repeat(500), text: 'y'.repeat(9000) })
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
test('a level that calls itself one of the game\'s own gets another id',() => {
  expect(admit(levels['home-001']).id).toBe('work-home-001')
})
