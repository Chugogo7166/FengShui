import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { runInNewContext } from 'node:vm'
import { expect, test } from 'vitest'

const filename = path.resolve('desktop/main.cjs')
const source = readFileSync(filename, 'utf8')

function bridge(local?: string, cloud?: string) {
  const handlers = new Map<string, (...args: unknown[]) => void>()
  const files = new Map<string, string>()
  if (local) files.set(path.join('profile', 'saves', 'progress.json'), local)
  const webContents = { on() {}, setWindowOpenHandler() {} }
  const electron = {
    app: { getPath: () => 'profile', whenReady: () => ({ then: (ready: () => void) => ready() }), on() {} },
    BrowserWindow: class { webContents = webContents; loadURL() {} },
    ipcMain: { on: (name: string, handler: (...args: unknown[]) => void) => handlers.set(name, handler), handle() {} },
    session: { defaultSession: { setPermissionRequestHandler() {} } },
    protocol: { registerSchemesAsPrivileged() {}, handle() {} },
  }
  const dependencies: Record<string, unknown> = {
    electron,
    'node:path': path,
    'node:url': {},
    'node:fs': {
      readFileSync: (file: string) => files.get(file),
      mkdirSync() {},
      writeFileSync: (file: string, value: string) => files.set(file, value),
      renameSync: (from: string, to: string) => { files.set(to, files.get(from)!); files.delete(from) },
    },
    './steam.cjs': { connect: () => ({ readCloud: () => cloud }) },
  }
  runInNewContext(source, { require: (id: string) => dependencies[id], __dirname: path.dirname(filename), process: { env: {} } }, { filename })
  return (method: string, ...args: string[]) => {
    const event = { sender: webContents, senderFrame: { url: 'fengshui://game/index.html' }, returnValue: undefined }
    handlers.get(method)!(event, ...args)
    return event.returnValue
  }
}

test('the desktop save bridge persists pasted works, favorites and play counts', () => {
  const desktop = bridge()
  const value = JSON.stringify([{ id: 'draft-shared', saved: true, plays: 2 }])
  expect(desktop('game:write', 'works', value)).toBe(true)
  expect(desktop('game:read', 'works')).toBe(value)
})

test.each(['{', '{}', 'null', '[]', '{"version":1,"levels":[]}'])('a newer cloud save holding %s cannot hide a readable local save', broken => {
  const good = JSON.stringify({ version: 1, levels: { 'home-001': { cleared: true, board: { items: {}, openings: {} }, memos: [] } } })
  const desktop = bridge(JSON.stringify({ updated: 1, value: good }), JSON.stringify({ updated: 2, value: broken }))
  expect(desktop('game:read', 'progress')).toBe(good)
})

test('every key the game saves under is allowed by the desktop bridge', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.ts'))
  const used = new Set(files.flatMap(file => [...readFileSync(path.join('src', file), 'utf8').matchAll(/(?:platform\.write|replaceRecord)\('(\w+)'/g)].map(match => match[1])))
  expect([...used].sort()).toEqual(['drafts', 'progress', 'settings', 'works'])
  const desktop = bridge()
  for (const key of used) expect(desktop('game:write', key, '[]'), key).toBe(true)
})
