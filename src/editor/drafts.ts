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
export const findDraft = (id: string) => drafts().find(draft => draft.id === id)
export const storeDraft = (draft: Draft) => replaceRecord('drafts',draft.id,draft)
/** Changes some fields of the draft as it is stored now, which may be newer than the copy at hand. */
export function amendDraft(id: string, change: Partial<Draft>) {
  const draft = findDraft(id)
  return draft ? storeDraft({ ...draft, ...change }) : false
}
/** The draft as it is at hand, with what publishing has stored since. */
export function caughtUp(draft: Draft): Draft {
  const { steamId, steamPublished, published } = findDraft(draft.id) ?? {}
  return { ...draft, steamId: steamId ?? draft.steamId, steamPublished: steamPublished ?? draft.steamPublished, published: published ?? draft.published }
}
export const removeDraft = (id: string) => replaceRecord('drafts',id)
