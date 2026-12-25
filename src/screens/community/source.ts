import { admit, type Parcel } from '../../editor/code'
import { drafts } from '../../editor/drafts'
import type { Level } from '../../data/schemas'
import { levelSchema } from '../../data/schemas'
import { migrateLevel } from '../../data/validation'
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
  /** A full page of posts, hidden ones included, so that pages stay in step. `partial` means some could not be reached. */
  list(query: Query): Promise<{ posts: Post[]; total: number; partial?: boolean }>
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

/** Whether this player made the level, also when it is met again as a code or on Steam. */
export const own = (id: string) => progress.made.includes(id) || drafts().some(draft => draft.id === id)
export const wanted = (post: Post) => !progress.hidden.includes(post.id)

const samples = Object.values(import.meta.glob<{ id: string; title: string; author: string; description: string; level: unknown }>('../../../data/community/*.json',{ eager: true, import: 'default' }))
  .map(sample => ({ ...sample, level: levelSchema.parse(sample.level) }))
/** Why clearing a level pays no coins: only the work of other players does. */
export const unpaid = (post: Post, level = post.level) => post.mine || own(level?.id ?? post.id) ? 'result.own' as const
  : samples.some(sample => [post.id,level?.id].includes(sample.id)) ? 'result.sample' as const : undefined
/** The levels brought in with a code. */
const pasted = (): Post[] => works().filter(work => !samples.some(sample => sample.id === work.id)).map(work => ({ ...work, mine: own(work.id), removable: true }))
function matching(posts: Post[], { text, sort, saved }: Query) {
  const added = new Map(works().map(work => [work.id,work.added])), words = text.toLocaleLowerCase()
  return posts.filter(wanted).filter(post => (!saved || post.saved) && (post.title + ' ' + post.author).toLocaleLowerCase().includes(words))
    .sort((a,b) => sort === 'newest' ? (added.get(b.id) ?? 0) - (added.get(a.id) ?? 0) : b.plays - a.plays)
}
const local: Source = {
  perPage: 6,
  async list(query) {
    const known = new Map(works().map(work => [work.id,work]))
    const posts = matching([...pasted(),...samples.map(sample => ({ ...sample, title: t(sample.title), author: t(sample.author), description: t(sample.description), mine: false,
      plays: known.get(sample.id)?.plays ?? 0, saved: known.get(sample.id)?.saved ?? false }))],query)
    return { posts: posts.slice((query.page - 1) * 6,query.page * 6), total: posts.length }
  },
  fetch: async post => post.level,
  save: async (post,saved) => { keep(post,{ saved }) },
  started: post => { keep(post,{ plays: post.plays + 1 }) },
  left() {},
  remove: post => { removeWork(post.id) },
}
/** Only what changes is taken from the card: its level may have been replaced since the card was drawn. */
function keep({ id, title, author, description, level, plays, saved }: Post, change: { saved?: boolean; plays?: number }) {
  if (!level) return
  const known = works().find(work => work.id === id) ?? { id, title, author, description, level, plays, saved, added: 0 }
  storeWork({ ...known, ...change })
}
const contents = ({ title, author, description, level }: Parcel) => JSON.stringify([title,author,description,migrateLevel(level)])
/**
 * Pins a level from another player's code or file on the board. When the board already has another version of it,
 * nothing changes and that version is returned as `known`. Passing it back as `replaced` lets the new one take its place.
 */
export function pin(parcel: Parcel, replaced?: string): { post: Post; problem?: 'older' | 'unsaved'; known?: string } {
  const known = works().find(work => work.id === parcel.id), { plays, saved } = known ?? { plays: 0, saved: false }
  const post = { ...parcel, plays, saved, mine: own(parcel.id), removable: true }
  if (known && ![contents(parcel),replaced].includes(contents(known))) return { post, problem: 'older', known: contents(known) }
  return storeWork({ ...parcel, plays, saved, added: Date.now() }) ? { post } : { post, problem: 'unsaved' }
}

const workshop = (service: NonNullable<typeof steam>): Source => {
  const tracking = new Map<string,Promise<boolean>>()
  const post = (item: WorkshopItem): Post => ({ ...item, id: item.id, saved: item.subscribed, author: /^\d+$/.test(item.author) ? t('community.player',{ n: item.author.slice(-4) }) : item.author })
  return {
    perPage: 50,
    async list({ text, sort, saved, page }) {
      const { items, total } = await service<WorkshopList>('list',{ query: text, sort, subscribed: saved, page })
      return { posts: items.map(post), total }
    },
    async fetch({ id }) {
      const data = await service<{ level?: unknown } | null>('load',{ id })
      return data ? admit(data.level ?? data) : undefined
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
/** Puts the levels brought in with a code in front of those of `remote`. */
export function withPasted(remote: Source): Source {
  const home = (post: Post) => post.removable ? local : remote
  return {
    ...remote,
    async list(query) {
      const mine = matching(pasted(),query), size = remote.perPage, start = (query.page - 1) * size
      const from = Math.max(0,start - mine.length), to = start + size - mine.length, first = Math.floor(from / size)
      const pages = to > from ? Array.from({ length: Math.floor((to - 1) / size) - first + 1 },(_,i) => first + i + 1) : [1]
      const parts = await Promise.all(pages.map(page => remote.list({ ...query, page }))).catch(() => undefined)
      if (!parts && !mine.length) throw new Error('The board cannot be reached')
      if (!parts) return { posts: mine.slice(start,start + size), total: mine.length, partial: true }
      return { posts: [...mine.slice(start,start + size),...(to > from ? parts.flatMap(part => part.posts).slice(from - first * size,to - first * size) : [])], total: mine.length + parts[0].total }
    },
    fetch: post => home(post).fetch(post),
    save: (post,saved) => home(post).save(post,saved),
    started: post => home(post).started(post),
    left: post => home(post).left(post),
    remove: local.remove,
  }
}
export const source = steam ? withPasted(workshop(steam)) : local
/** Looks a post up by its id, through the whole board. */
export async function findPost(id: string) {
  for (let page = 1; ; page++) {
    const { posts, total } = await source.list({ text: '', sort: 'newest', saved: false, page })
    const post = posts.find(post => post.id === id)
    if (post || !posts.length || page * source.perPage >= total) return post
  }
}
