import type { Level } from '../data/schemas'
import { migrateLevel } from '../data/validation'
import { records, replaceRecord } from '../state/records'

/** A level its maker is still working on. `published` is the copy others get until it is published again. */
export type Draft = {
  id: string; title: string; author: string; description: string; level: Level; updated: number;
  published?: Level; steamId?: string; steamPublished?: boolean
}
export const drafts = (): Draft[] => records('drafts').flatMap(record => {
  const draft = record as Draft
  if (typeof draft.title !== 'string') return []
  try { return [{ ...draft, level: migrateLevel(draft.level), published: draft.published ? migrateLevel(draft.published) : undefined }] }
  catch { return [] }
}).sort((a,b) => b.updated - a.updated)
export const storeDraft = (draft: Draft) => replaceRecord('drafts',draft.id,draft)
export const removeDraft = (id: string) => replaceRecord('drafts',id)
