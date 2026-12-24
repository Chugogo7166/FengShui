import type { Level } from '../data/schemas'
import { migrateLevel } from '../data/validation'
import { platform } from '../platform'

/** A level its maker is still working on. `published` is the copy others get until it is published again. */
export type Draft = {
  id: string; title: string; author: string; description: string; level: Level; updated: number;
  published?: Level; steamId?: string; steamPublished?: boolean
}
export function drafts(): Draft[] {
  try {
    const records: unknown = JSON.parse(platform.read('drafts') ?? '[]')
    if (!Array.isArray(records)) return []
    return records.flatMap((record: unknown) => {
      if (!record || typeof record !== 'object') return []
      const draft = record as Draft
      if (typeof draft.id !== 'string' || typeof draft.title !== 'string') return []
      try { return [{ ...draft, level: migrateLevel(draft.level), published: draft.published ? migrateLevel(draft.published) : undefined }] }
      catch { return [] }
    }).sort((a,b) => b.updated - a.updated)
  } catch { return [] }
}
export const storeDraft = (draft: Draft) => platform.write('drafts',JSON.stringify([...drafts().filter(other => other.id !== draft.id),draft]))
export const removeDraft = (id: string) => platform.write('drafts',JSON.stringify(drafts().filter(draft => draft.id !== id)))
