import type { Level } from '../data/schemas'
import { migrateLevel } from '../data/validation'
import { platform } from '../platform'
import type { Parcel } from '../editor/code'

/** A level by another player that was brought in with a level code. */
export type Work = Parcel & { added: number; plays: number; saved: boolean }
export function works(): Work[] {
  try {
    const records: unknown = JSON.parse(platform.read('works') ?? '[]')
    if (!Array.isArray(records)) return []
    return records.flatMap((record: Work) => {
      try { return [{ ...record, level: migrateLevel(record.level) as Level }] } catch { return [] }
    })
  } catch { return [] }
}
const write = (list: Work[]) => platform.write('works',JSON.stringify(list))
export const storeWork = (work: Work) => write([...works().filter(other => other.id !== work.id),work])
export const removeWork = (id: string) => write(works().filter(work => work.id !== id))
