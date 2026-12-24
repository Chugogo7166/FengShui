import { platform } from '../platform'

type Entry = { id: string }
/** The entries kept under a save key, unchecked. Whoever reads them skips what it cannot use. */
export function records(key: string): Entry[] {
  try {
    const list: unknown = JSON.parse(platform.read(key) ?? '[]')
    return Array.isArray(list) ? list.filter((entry): entry is Entry => typeof entry?.id === 'string') : []
  } catch { return [] }
}
/** Replaces or removes one entry. The others are written back as they were, also those this version cannot read. */
export const replaceRecord = (key: string, id: string, entry?: Entry) =>
  platform.write(key,JSON.stringify([...records(key).filter(other => other.id !== id),...(entry ? [entry] : [])]))
