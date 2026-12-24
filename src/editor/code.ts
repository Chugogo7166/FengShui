import { furniture, levels, rules } from '../data/loader'
import type { Level } from '../data/schemas'
import { migrateLevel, verifyLevel } from '../data/validation'

/** How much a maker may write. A Chinese character counts as two, a letter as one. */
export const limits = { title: 24, author: 28, description: 240, client: 28, brief: 120 }
export function clip(text: string, most: number) {
  let used = 0, end = 0
  for (const char of text) {
    used += char.charCodeAt(0) > 0x2e7f ? 2 : 1
    if (used > most) break
    end += char.length
  }
  return text.slice(0,end)
}
/** Checks a level made by someone else. Throws when it cannot be finished. */
export function admit(raw: unknown): Level {
  const level = migrateLevel(raw), problems = verifyLevel(level,furniture,rules,true)
  if (problems.length) throw new Error(problems.join('; '))
  level.title = clip(level.title,limits.title)
  if (level.brief) level.brief = { ...level.brief, client: clip(level.brief.client,limits.client), text: clip(level.brief.text,limits.brief) }
  // A copy of one of the game's own levels must not share its saved progress.
  if (levels[level.id]) level.id = 'work-' + level.id
  return level
}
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
  const parcel = raw as Partial<Parcel>, level = admit(parcel.level ?? raw)
  const words = (value: unknown, most: number) => typeof value === 'string' ? clip(value,most) : ''
  return { id: level.id, title: words(parcel.title,limits.title) || level.title, author: words(parcel.author,limits.author), description: words(parcel.description,limits.description), level }
}
