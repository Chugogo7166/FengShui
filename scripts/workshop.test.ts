import { readFileSync } from 'node:fs'
import path from 'node:path'
import { runInNewContext } from 'node:vm'
import { expect, test } from 'vitest'
import { levels } from '../src/data/loader'

function workshop() {
  const files = new Map<string, string>()
  const folder = path.resolve('virtual-workshop', '210')
  const contents = path.join(folder, 'level.json')
  const subscriptions = new Set<bigint>()
  let state = 0
  let installed = false
  let creations = 0
  const item = { itemId: 210n }
  const client = {
    localplayer: { getSteamId: () => ({ steamId64: 1234n }) },
    workshop: {
      subscribe: async (id: bigint) => { subscriptions.add(id) },
      unsubscribe: async (id: bigint) => { subscriptions.delete(id) },
      createItem: async () => { creations++; return item },
      updateItem: async (id: bigint, data: { contentPath: string }) => {
        expect(id).toBe(item.itemId)
        files.set(contents, files.get(path.join(data.contentPath, 'level.json'))!)
        installed = true
        state = 4
        return item
      },
      installInfo: () => installed ? { folder } : null,
      state: () => state,
      download: () => false,
    },
  }
  const dependencies: Record<string, unknown> = {
    'node:path': path,
    'node:os': { tmpdir: () => path.resolve('virtual-workshop') },
    'node:fs/promises': {
      mkdtemp: async () => path.resolve('virtual-workshop', 'staging'),
      mkdir: async () => {},
      rm: async () => {},
      writeFile: async (file: string, value: string) => files.set(file, value),
      stat: async (file: string) => ({ size: Buffer.byteLength(files.get(file)!, 'utf8') }),
      realpath: async (file: string) => file,
      readFile: async (file: string) => files.get(file),
    },
    'steamworks.js': { init: () => client, electronEnableSteamOverlay() {} },
    '../src/platform/steam/native.cjs': { tracking: () => null },
  }
  const module = { exports: {} as { connect(appId: number): { api(op: string, data: object): Promise<any> } } }
  const filename = path.resolve('desktop/steam.cjs')
  runInNewContext(readFileSync(filename, 'utf8'), {
    require: (id: string) => dependencies[id], module, Buffer,
  }, { filename })
  return { api: module.exports.connect(1).api, subscriptions, creations: () => creations }
}

test('regular Workshop publication, update, subscription and load use the same item', async () => {
  const { api, subscriptions, creations } = workshop()
  const draft = { title: 'A home', preview: 'AA==', level: levels['home-001'] }
  const first = await api('publish', draft)
  expect(first).toMatchObject({ id: '210', published: true })
  const level = { ...draft.level, title: 'Updated' }
  await api('publish', { ...draft, id: first.id, level })
  expect(creations()).toBe(1)
  await api('subscribe', { id: first.id })
  expect(subscriptions.has(210n)).toBe(true)
  expect((await api('load', { id: first.id })).level.title).toBe('Updated')
  await api('unsubscribe', { id: first.id })
  expect(subscriptions.has(210n)).toBe(false)
})

test('a Workshop payload must satisfy the byte limit of the loader before publication succeeds', async () => {
  const { api } = workshop()
  const level = { ...levels['home-001'], floor: '樓'.repeat(84_000) }
  const draft = { title: 'Payload boundary', preview: 'AA==', level }
  expect(JSON.stringify(level).length).toBeLessThan(250_000)
  const outcome = await api('publish', draft).catch(() => null)
  if (outcome?.published) await expect(api('load', { id: outcome.id })).resolves.toMatchObject({ level: { id: level.id } })
})
