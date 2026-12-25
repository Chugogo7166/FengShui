import { campaigns, furniture, levels, rules } from '../data/loader'
import type { Level } from '../data/schemas'
import { findDraft, type Draft } from '../editor/drafts'
import { findPost, type Post } from '../screens/community/source'
import type { Route } from '../screens/router'
import { unlocked } from '../state/access'
import { progress } from '../state/progress'
import { Session } from '../state/session'
import { readScenario, sceneDialogs, scenarioRoutes } from './scenarios'

/** Somewhere in the game itself. A level is one of the master's, a `post` from the community board, or a trial of a `draft`. */
export type Place = { route: Route; category: string; page: number; dialogs: string[]; openings: boolean; level?: string; post?: Post; draft?: Draft }

const solves = (level: Level) => {
  const saved = progress.levels[level.id]
  return Boolean(saved && new Session(level,furniture,rules,saved).submit().pass)
}
/**
 * The place in the game that shows what the layout editor was showing, or nothing when the player cannot be there:
 * the level is still locked, its result is not the one shown, or the scenario exists in the editor alone.
 */
export async function findPlace(params: URLSearchParams): Promise<Place | undefined> {
  const scene = readScenario(params.get('layout-scene')), page = Number(params.get('layout-page'))
  const route = scenarioRoutes[params.has('layout-route') ? readScenario(params.get('layout-route')) : scene]
  const category = campaigns.categories.find(({ id }) => id === (params.get('layout-category') ?? 'home'))
  const dialogs = (params.get('layout-dialogs') ?? sceneDialogs[scene] ?? '').split(',').filter(Boolean)
  const place: Place = { route, category: category?.id ?? 'home', page: Number.isInteger(page) ? page : 0, dialogs, openings: scene === 'openings' || params.has('layout-openings') }
  if (route === 'editor') return { ...place, draft: findDraft(params.get('layout-draft') ?? '') }
  if (route === 'levelList') return category && !category.comingSoon ? place : undefined
  if (route !== 'level') return place

  const post = params.has('layout-post') ? await findPost(params.get('layout-post')!) : undefined
  const draft = params.has('layout-practice') ? findDraft(params.get('layout-draft') ?? '') : undefined
  const id = params.get('layout-level') ?? 'home-002', index = category?.levels.indexOf(id) ?? -1
  const level = post?.level ?? draft?.level ?? (category && index >= 0 && unlocked(category.id,index) ? levels[id] : undefined)
  if (!level) return
  const last = category?.levels.filter(id => levels[id]).at(-1) === id
  if (scene === 'english' || scene === 'completeEnglish' || scene === 'completeCoins' && !post || scene === 'completeLast' && !last) return
  if (dialogs.includes('S04.complete') && (draft || !progress.levels[level.id]?.cleared || !solves(level))) return
  if (dialogs.includes('S04.review') && !draft && solves(level)) return
  return { ...place, level: id, post, draft }
}
