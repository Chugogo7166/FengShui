import type { Route } from '../screens/router'

export const scenarioRoutes = {
  title:'title',category:'category',list:'levelList',level:'level',openings:'level',failed:'level',
  complete:'level',completeCoins:'level',completeAgain:'level',completeLast:'level',english:'level',completeEnglish:'level',
  notes:'level',notePage:'level',pause:'level',howto:'level',settings:'level',credits:'title',
  community:'community',editor:'editor',
} as const satisfies Record<string,Route>
export type Scenario = keyof typeof scenarioRoutes
export const scenarios = Object.keys(scenarioRoutes) as Scenario[]
export const routeScenarios = {
  title:'title',category:'category',levelList:'list',level:'level',community:'community',editor:'editor',
} as const satisfies Record<Route,Scenario>

/** The window a scenario is about, where it is about one. */
export const sceneDialogs: Partial<Record<Scenario,string>> = {
  failed:'S04.review',complete:'S04.complete',completeCoins:'S04.complete',completeAgain:'S04.complete',completeLast:'S04.complete',completeEnglish:'S04.complete',
  notes:'S05',notePage:'S05',pause:'S06',howto:'S07',settings:'S08',credits:'S09',
}
export function readScenario(value: string | null): Scenario {
  return scenarios.find(id=>id===value)??'title'
}

export function layoutEntry(stage: HTMLElement, route: Route, category: string) {
  const dialogs = [...stage.querySelectorAll<HTMLDialogElement>('dialog[open][data-layout-surface]')]
  const notebook = dialogs.find(dialog=>dialog.dataset.layoutSurface==='S05')
    ?.querySelector<HTMLElement>('[data-layout-rule]')
  const playing = stage.querySelector<HTMLElement>('.level-screen:not(.editor-screen, .cheat-slide *)')
  const drawing = stage.querySelector<HTMLElement>('.editor-screen')
  const base = playing ? 'level' : routeScenarios[route]
  const openings = Boolean(stage.querySelector('.opening-mode[aria-pressed="true"]'))
  const next = Boolean(stage.querySelector('[data-layout-id="result.next"]'))
  const complete = stage.querySelector('.complete-gain.coins') ? 'completeCoins' : stage.querySelector('.complete-content.again') ? 'completeAgain' : 'complete'
  const modalScenarios: Record<string,Scenario> = {
    S05:notebook?.dataset.layoutRule?'notePage':'notes',
    S06:'pause',S07:'howto',S08:'settings',S09:'credits',
    'S04.review':'failed','S04.complete':next||complete==='completeCoins'?complete:'completeLast',
  }
  const scene = [...dialogs].reverse().map(dialog=>modalScenarios[dialog.dataset.layoutSurface!]).find(Boolean)
    ?? (openings?'openings':base)
  const params = new URLSearchParams({layout:'','layout-scene':scene,'layout-route':base})
  if (base==='level'||base==='list') params.set('layout-category',category)
  if (playing?.dataset.layoutLevel) params.set('layout-level',playing.dataset.layoutLevel)
  if (playing?.dataset.layoutPractice) params.set('layout-practice','1')
  if (playing?.dataset.layoutPost) params.set('layout-post',playing.dataset.layoutPost)
  if (drawing?.dataset.layoutDraft) params.set('layout-draft',drawing.dataset.layoutDraft)
  if (drawing?.dataset.step) params.set('layout-step',drawing.dataset.step)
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
