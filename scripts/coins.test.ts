import { expect, test, vi } from 'vitest'
import { furniture, levels, rules } from '../src/data/loader'
import { solutionBoard } from '../src/data/validation'
import { Session } from '../src/state/session'

const level = { ...levels['home-001'], id: 'draft-two-channels' }
const records = new Map<string, string>()
vi.stubGlobal('window', {
  location: { search: '' },
  fengShuiDesktop: {
    info: () => ({ language: 'zh-Hant', steam: true }),
    read: (key: string) => records.get(key) ?? null,
    write: (key: string, value: string) => { records.set(key, value); return true },
    workshop: async (operation: string) => {
      if (operation === 'load') return { level }
      return { items: [{ id: '123', title: level.title, author: '100', mine: false, subscribed: false, plays: 0, description: '' }], total: 1 }
    },
  },
})
const { pin, source } = await import('../src/screens/community/source')
const { pack, unpack } = await import('../src/editor/code')
const { earnCoins, progress } = await import('../src/state/progress')

test('one level pays once, also when it comes from Steam and as a code', async () => {
  const code = await pack({ id: level.id, title: level.title, author: 'Author', description: '', level })
  pin(await unpack(code))
  const { posts } = await source.list({ text: '', sort: 'newest', saved: false, page: 1 })
  expect(posts).toHaveLength(2)
  for (const post of posts) {
    expect(post.mine).toBe(false)
    const played = (await source.fetch(post))!
    const session = new Session(played, furniture, rules, { board: solutionBoard(played), cleared: false, memos: [] })
    expect(session.submit().pass).toBe(true)
    earnCoins(post.id, played.id)
  }
  expect(progress.coins).toBe(100)
})

test('another name of a level that has paid is remembered, so that name alone pays nothing later', () => {
  const paid = progress.coins
  expect(earnCoins('work-a').to).toBe(paid + 100)
  expect(earnCoins('456', 'work-a').to).toBe(paid + 100)
  expect(earnCoins('456', 'work-renamed').to).toBe(paid + 100)
})
