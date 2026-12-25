import { campaigns, levels } from '../data/loader'
import { progress } from './progress'

const key = 'fengshui.cheatUnlocked'
/** For developers: opens every level, in this tab only, without marking any of them as cleared. Always off in a build. */
export const cheats = { unlocked: import.meta.env.DEV && globalThis.sessionStorage?.getItem(key) === '1' }
export function setUnlocked(on: boolean) {
  cheats.unlocked = import.meta.env.DEV && on
  sessionStorage.setItem(key,cheats.unlocked ? '1' : '')
}
/** Whether the player may enter the level at this place in its category. */
export function unlocked(categoryId: string, index: number) {
  const cat = campaigns.categories.find(category => category.id === categoryId)
  // A level whose data was rejected cannot be cleared, so it must not lock the ones after it.
  const previous = cat?.levels.slice(0,index).filter(id => levels[id]).at(-1)
  return Boolean(cat && (cheats.unlocked || !previous || progress.levels[previous]?.cleared))
}
