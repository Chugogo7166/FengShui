import type { Route } from '../screens/router'

export const scenarioRoutes = {
  title:'title',category:'category',list:'levelList',level:'level',openings:'level',failed:'level',
  complete:'level',completeCoins:'level',completeDog:'level',completeCatRight:'level',completeAgain:'level',completeLast:'level',english:'level',completeEnglish:'level',
  notes:'level',notePage:'level',pause:'level',howto:'level',settings:'level',credits:'title',
  community:'community',browse:'browse',detail:'ugcDetail',workshop:'workshop',editor:'editor',
} as const satisfies Record<string,Route>
export type Scenario = keyof typeof scenarioRoutes
export const scenarios = Object.keys(scenarioRoutes) as Scenario[]
export const routeScenarios = {
  title:'title',category:'category',levelList:'list',level:'level',community:'community',
  browse:'browse',ugcDetail:'detail',workshop:'workshop',editor:'editor',
} as const satisfies Record<Route,Scenario>

export function readScenario(value: string | null): Scenario {
  return scenarios.find(id=>id===value)??'title'
}

export function layoutEntry(stage: HTMLElement, route: Route, category: string) {
  const dialogs = [...stage.querySelectorAll<HTMLDialogElement>('dialog[open][data-layout-surface]')]
  const notebook = dialogs.find(dialog=>dialog.dataset.layoutSurface==='S05')
    ?.querySelector<HTMLElement>('[data-layout-rule]')
  const playing = stage.querySelector<HTMLElement>('.level-screen')
  const base = playing ? 'level' : routeScenarios[route]
  const openings = Boolean(stage.querySelector('.opening-mode[aria-pressed="true"]'))
  const next = Boolean(stage.querySelector('[data-layout-id="result.next"]'))
  const pet = stage.querySelector('[data-layout-id="result.dog"]') ? 'completeDog'
    : stage.querySelector('[data-layout-id="result.catRight"]') ? 'completeCatRight'
    : stage.querySelector('[data-layout-id="result.coins"]') ? 'completeCoins' : 'complete'
  const modalScenarios: Record<string,Scenario> = {
    S05:notebook?.dataset.layoutRule?'notePage':'notes',
    S06:'pause',S07:'howto',S08:'settings',S09:'credits',
    'S04.review':'failed','S04.complete':next?pet:'completeLast',
  }
  const scene = [...dialogs].reverse().map(dialog=>modalScenarios[dialog.dataset.layoutSurface!]).find(Boolean)
    ?? (openings?'openings':base)
  const params = new URLSearchParams({layout:'','layout-scene':scene,'layout-route':base})
  if (base==='level'||base==='list') params.set('layout-category',category)
  if (playing?.dataset.layoutLevel) params.set('layout-level',playing.dataset.layoutLevel)
  if (playing?.dataset.layoutPractice) params.set('layout-practice','1')
  if (openings) params.set('layout-openings','1')
  const page = stage.querySelector('.list-tabs .active')
  if (page?.parentElement) params.set('layout-page',String([...page.parentElement.children].indexOf(page)))
  if (dialogs.length) params.set('layout-dialogs',dialogs.map(dialog=>dialog.dataset.layoutSurface).join(','))
  if (notebook?.dataset.layoutRule) params.set('layout-rule',notebook.dataset.layoutRule)
  if (notebook?.dataset.layoutTab) params.set('layout-tab',notebook.dataset.layoutTab)
  const memo = dialogs.at(-1)?.dataset.layoutMemo
  if (memo) params.set('layout-memo',memo)
  return '?'+params
}
