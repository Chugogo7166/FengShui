import { unpack } from '../../editor/code'
import { drafts } from '../../editor/drafts'
import { furniture, rules } from '../../data/loader'
import type { Level } from '../../data/schemas'
import { levelSchema } from '../../data/schemas'
import { migrateLevel, verifyLevel } from '../../data/validation'
import { t } from '../../i18n'
import { steam, type WorkshopItem, type WorkshopList } from '../../platform/steam'
import { progress } from '../../state/progress'
import { removeWork, storeWork, works } from '../../state/works'

export type Sort = 'newest' | 'popular' | 'plays'
export type Query = { text: string; sort: Sort; saved: boolean; page: number }
/** A level pinned on the board. `level` is there already unless it has to be fetched. */
export type Post = {
  id: string; title: string; author: string; description: string; plays: number; saved: boolean; mine: boolean;
  thumb?: string; level?: Level; removable?: boolean
}
/** Where the board's levels come from: the Steam Workshop, or this computer when Steam is not running. */
export interface Source {
  perPage: number
  list(query: Query): Promise<{ posts: Post[]; total: number }>
  /** The level itself; `undefined` while it is still being downloaded. */
  fetch(post: Post): Promise<Level | undefined>
  save(post: Post, saved: boolean): Promise<void>
  started(post: Post): void
  left(post: Post): void
  /** Opens the level's own page, where there is one. */
  visit?(post: Post): Promise<unknown>
  remove?(post: Post): void
}
export const paid = (post: Post) => progress.visited.includes(post.id)

const own = (id: string) => progress.made.includes(id) || drafts().some(draft => draft.id === id)
const wanted = (post: Post) => !progress.hidden.includes(post.id)

const samples = Object.values(import.meta.glob<{ id: string; title: string; author: string; description: string; level: unknown }>('../../../data/community/*.json',{ eager: true, import: 'default' }))
  .map(sample => ({ ...sample, level: levelSchema.parse(sample.level) }))
const local: Source = {
  perPage: 6,
  async list({ text, sort, saved, page }) {
    const kept = works(), known = new Map(kept.map(work => [work.id,work]))
    const posts: Post[] = [
      ...kept.filter(work => !samples.some(sample => sample.id === work.id)).map(work => ({ ...work, mine: own(work.id), removable: true })),
      ...samples.map(sample => ({ ...sample, title: t(sample.title), author: t(sample.author), description: t(sample.description), mine: false,
        plays: known.get(sample.id)?.plays ?? 0, saved: known.get(sample.id)?.saved ?? false })),
    ].filter(wanted).filter(post => (!saved || post.saved) && (post.title + ' ' + post.author).toLocaleLowerCase().includes(text.toLocaleLowerCase()))
    if (sort === 'newest') posts.sort((a,b) => (known.get(b.id)?.added ?? 0) - (known.get(a.id)?.added ?? 0))
    else posts.sort((a,b) => b.plays - a.plays)
    return { posts: posts.slice((page - 1) * 6,page * 6), total: posts.length }
  },
  fetch: async post => post.level,
  save: async (post,saved) => { keep(post,{ saved }) },
  started: post => { keep(post,{ plays: post.plays + 1 }) },
  left() {},
  remove: post => { removeWork(post.id) },
}
function keep({ id, title, author, description, level, plays, saved }: Post, change: { saved?: boolean; plays?: number }) {
  if (!level) return
  const added = works().find(work => work.id === id)?.added ?? 0
  storeWork({ id, title, author, description, level, plays, saved, added, ...change })
}
/** Brings in a level from another player's code or file and pins it on the board. */
export async function bringIn(text: string): Promise<Post> {
  const parcel = await unpack(text), { plays, saved } = works().find(work => work.id === parcel.id) ?? { plays: 0, saved: false }
  storeWork({ ...parcel, plays, saved, added: Date.now() })
  return { ...parcel, plays, saved, mine: own(parcel.id), removable: true }
}

const workshop = (service: NonNullable<typeof steam>): Source => {
  const tracking = new Map<string,Promise<boolean>>()
  const post = (item: WorkshopItem): Post => ({ ...item, id: item.id, saved: item.subscribed, author: /^\d+$/.test(item.author) ? t('community.player',{ n: item.author.slice(-4) }) : item.author })
  return {
    perPage: 50,
    async list({ text, sort, saved, page }) {
      const { items, total } = await service<WorkshopList>('list',{ query: text, sort, subscribed: saved, page })
      return { posts: items.map(post).filter(wanted), total }
    },
    async fetch({ id }) {
      const data = await service<{ level?: unknown } | null>('load',{ id })
      if (!data) return
      const level = migrateLevel(data.level ?? data), problems = verifyLevel(level,furniture,rules,true)
      if (problems.length) throw new Error(problems.join('; '))
      return level
    },
    async save({ id }, saved) { await service(saved ? 'subscribe' : 'unsubscribe',{ id }) },
    started({ id }) { tracking.set(id,service<boolean>('trackStart',{ id }).catch(() => false)) },
    left({ id }) {
      void tracking.get(id)?.then(started => started ? service('trackStop',{ id }) : undefined).catch(() => {})
      tracking.delete(id)
    },
    visit: ({ id }) => service('open',{ id }),
  }
}
export const source = steam ? workshop(steam) : local
