import { migrateLevel } from '../data/validation'
import type { Parcel } from '../editor/code'
import { records, replaceRecord } from './records'

/** A level by another player that was brought in with a level code. */
export type Work = Parcel & { added: number; plays: number; saved: boolean }
export const works = (): Work[] => records('works').flatMap(record => {
  const work = record as Work
  try { return [{ ...work, level: migrateLevel(work.level) }] } catch { return [] }
})
export const storeWork = (work: Work) => replaceRecord('works',work.id,work)
export const removeWork = (id: string) => replaceRecord('works',id)
