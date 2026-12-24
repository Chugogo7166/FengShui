import { furniture, levels, rules } from '../data/loader'
import type { Level } from '../data/schemas'
import { migrateLevel, verifyLevel } from '../data/validation'

/** A level packed into one line of text, so players without the Workshop can hand levels to each other. */
export type Parcel = { id: string; title: string; author: string; description: string; level: Level }
const mark = 'FS1-'

async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())
}
export async function pack({ id, title, author, description, level }: Parcel) {
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify({ id, title, author, description, level })),new CompressionStream('deflate-raw'))
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return mark + btoa(text).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
/** Reads a level code or an exported file. Throws when it is not a level that can be finished. */
export async function unpack(text: string): Promise<Parcel> {
  const clean = text.replace(/\s/g,'')
  let raw: unknown
  if (clean.startsWith(mark)) {
    const bytes = Uint8Array.from(atob(clean.slice(mark.length).replace(/-/g,'+').replace(/_/g,'/')),char => char.charCodeAt(0))
    raw = JSON.parse(new TextDecoder().decode(await pipe(bytes,new DecompressionStream('deflate-raw'))))
  } else raw = JSON.parse(text)
  if (!raw || typeof raw !== 'object') throw new Error('Not a level')
  const parcel = raw as Partial<Parcel>, level = migrateLevel(parcel.level ?? raw)
  const problems = verifyLevel(level,furniture,rules,true)
  if (problems.length) throw new Error(problems.join('; '))
  const words = (value: unknown, most: number) => typeof value === 'string' ? value.slice(0,most) : ''
  // The same lengths as the letter form of the editor.
  if (level.brief) level.brief = { ...level.brief, client: words(level.brief.client,14), text: words(level.brief.text,60) }
  // A copy of one of the game's own levels must not share its saved progress.
  if (levels[level.id]) level.id = 'work-' + level.id
  return { id: level.id, title: words(parcel.title,40) || level.title, author: words(parcel.author,30), description: words(parcel.description,300), level }
}
