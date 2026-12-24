import { execFile } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { inspect, promisify } from 'node:util'
import type { Plugin } from 'vite'
import { campaignsSchema, levelSchema, type Level } from '../src/data/schemas'
import { tidy } from './levels/tidy'

const folder = resolve('data/levels'), texts = resolve('data/source/levels.tsv'), campaigns = resolve('data/campaigns.json'), drawn = resolve('data/drawn.json')
const run = promisify(execFile)

/** Moves the words typed in the editor into the text table and leaves their keys in the level. */
async function wording(level: Level): Promise<Level> {
  const rows = (await readFile(texts,'utf8')).replace(/\r/g,'').trimEnd().split('\n').map(line => line.split('\t'))
  const keep = (name: string, note: string, text: string) => {
    const key = 'level.' + level.id + '.' + name, row = rows.find(row => row[0] === key), clean = text.replace(/[\t\r\n]/g,' ')
    if (text === key) return key
    if (!row) rows.push([key,note,clean,'',''])
    else if (row[2] !== clean) row.splice(2,3,clean,'','')
    return key
  }
  const next = { ...level, title: keep('title','關卡名',level.title),
    ...(level.brief ? { brief: { client: keep('client','委託人',level.brief.client), text: keep('brief','委託信',level.brief.text) } } : {}) }
  await writeFile(texts,rows.map(row => row.join('\t')).join('\n') + '\n')
  await run(process.execPath,['scripts/export-text.mjs'],{ windowsHide: true })
  return next
}
async function store(raw: unknown) {
  const level = levelSchema.parse(raw), [, category] = /^([a-z]+)-\d{3}$/.exec(level.id) ?? []
  const data = campaignsSchema.parse(JSON.parse((await readFile(campaigns,'utf8')).replace(/^\uFEFF/,'')))
  const home = data.categories.find(entry => entry.id === category)
  if (!home) throw new Error('Unknown category in ' + level.id)
  await writeFile(resolve(folder,category,level.id + '.json'),tidy(await wording(level)))
  // Keeps the level generator from replacing what was made by hand.
  const byHand = JSON.parse(await readFile(drawn,'utf8')) as string[]
  if (!byHand.includes(level.id)) await writeFile(drawn,JSON.stringify([...byHand,level.id].sort(),null,1) + '\n')
  if (home.levels.includes(level.id)) return
  home.levels.push(level.id)
  home.total = Math.max(home.total,home.levels.length)
  await writeFile(campaigns,JSON.stringify(data,null,2) + '\n')
}
/** Lets the level editor of the development build save straight into the game's own levels. */
export function levelServer(): Plugin {
  let queue = Promise.resolve(), stored = 0
  return {
    name: 'fengshui-levels',
    apply: 'serve',
    // The editor already shows what it saved, so storing a level must not reload it.
    handleHotUpdate({ file }) { if (Date.now() - stored < 2000 || resolve(file).startsWith(folder + sep)) return [] },
    configureServer(server) {
      server.middlewares.use('/__levels',(request,response) => {
        const reply = (status: number) => { response.writeHead(status).end() }
        if (request.method !== 'PUT') { reply(405); return }
        if (request.headers.origin !== 'http://' + request.headers.host || !request.headers['content-type']?.startsWith('application/json')) { reply(403); return }
        const chunks: Buffer[] = []
        let size = 0
        request.on('data',(chunk: Buffer) => { size += chunk.length; if (size > 500_000) request.destroy(); else chunks.push(chunk) })
        request.on('end',() => {
          stored = Infinity
          queue = queue.then(() => store(JSON.parse(Buffer.concat(chunks).toString('utf8')))).then(() => reply(200),error => {
            server.config.logger.error('[levels] ' + inspect(error))
            reply(400)
          }).then(() => { stored = Date.now() })
        })
      })
    },
  }
}
