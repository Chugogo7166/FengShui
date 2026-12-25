import type { Level } from '../data/schemas'
import { migrateLevel } from '../data/validation'
import { claimLevel } from '../state/progress'
import { records, replaceRecord } from '../state/records'

/** A level its maker is still working on. `published` is the copy others get until it is published again. */
export type Draft = {
  id: string; title: string; author: string; description: string; level: Level; updated: number;
  published?: Level; steamId?: string; steamPublished?: boolean
}
/** Changes that could not be written down yet. They count from now on, and go in with the next write. */
const unwritten = new Map<string,Partial<Draft>>()
/** Drafts deleted since the game started. One that is saved again is back. */
const gone = new Set<string>()
export const removed = (id: string) => gone.has(id)
export const drafts = (): Draft[] => records('drafts').flatMap(record => {
  const draft = { ...record as Draft, ...unwritten.get((record as Draft).id) }
  if (typeof draft.title !== 'string') return []
  try { return [{ ...draft, level: migrateLevel(draft.level), published: draft.published ? migrateLevel(draft.published) : undefined }] }
  catch { return [] }
}).sort((a,b) => b.updated - a.updated)
export const findDraft = (id: string) => drafts().find(draft => draft.id === id)
export function storeDraft(draft: Draft) {
  const stored = replaceRecord('drafts',draft.id,draft)
  if (stored) { unwritten.delete(draft.id); gone.delete(draft.id) }
  return stored
}
/** Changes some fields of the draft as it is stored now, which may be newer than the copy at hand. */
export function amendDraft(id: string, change: Partial<Draft>) {
  const draft = findDraft(id)
  if (!draft) return false
  const stored = storeDraft({ ...draft, ...change })
  if (!stored) unwritten.set(id,{ ...unwritten.get(id),...change })
  return stored
}
/** The draft as it is at hand, with what publishing has stored since. */
export function caughtUp(draft: Draft): Draft {
  const { steamId, steamPublished, published } = findDraft(draft.id) ?? {}
  return { ...draft, steamId: steamId ?? draft.steamId, steamPublished: steamPublished ?? draft.steamPublished, published: published ?? draft.published }
}
/** The level stays known as the maker's own, so that a copy of it that comes back pays no coins. */
export function removeDraft(id: string) {
  claimLevel(id)
  if (!replaceRecord('drafts',id)) return false
  unwritten.delete(id)
  gone.add(id)
  return true
}
