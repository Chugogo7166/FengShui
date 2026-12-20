import { enableAudio } from './effects/audio'
import type { Session } from './state/session'
import './style.css'
import './design-skin.css'
import './layout/runtime.css'
import { mountStage } from './board/stage'
import { campaigns, furniture, levels, rules } from './data/loader'
import { applyLocale, t } from './i18n'
import { platform } from './platform'
import { el } from './screens/dom'
import { LevelScreen } from './screens/level'
import { category, howto, levelList, quit, settings, title, unlocked } from './screens/menu'
import { Router, type Route } from './screens/router'
import { communityScreen, editorScreen } from './screens/community'
import { observeLayout, previewLayout } from './layout/runtime'
import { mountLayoutShortcut } from './layout/shortcut'
import { languages, preferences } from './state/progress'
import { Session as PreviewSession } from './state/session'
import { solutionBoard } from './data/validation'
import type { Layout } from './layout/schema'

const stage=el('div','stage')
const root=el('div','screen-root')
stage.append(root)
document.querySelector('#app')!.append(stage)
mountStage(stage)
observeLayout(stage)
const params = new URLSearchParams(location.search)
const scenario = import.meta.env.DEV ? params.get('layout-preview') : null
const englishScenario = scenario === 'english' || scenario === 'completeEnglish'
if (englishScenario) {
  preferences.language='en'
  preferences.textSize=1.4
}
if (scenario) {
  const requestedLanguage=params.get('layout-language')
  const previewLanguage=languages.find(language=>language===requestedLanguage)
  if(previewLanguage)preferences.language=previewLanguage
}
applyLocale()
let categoryId='home'
let levelId=scenario ? 'home-002' : 'home-001'
let carry:Session|undefined
document.addEventListener('pointerdown',enableAudio,{once:true})
document.addEventListener('keydown',enableAudio,{once:true})
const nav={
  stage,
  preview: Boolean(scenario),
  go:(route:Route)=>router.go(route),
  category:(id:string)=>{categoryId=id;router.go('levelList')},
  level:(id:string)=>{levelId=id;router.go('level')},
  quit:()=>{if(!scenario)platform.quit();quit(nav)},
}
const router:Router=new Router(root,route=>{
  if(route==='title')return title(nav)
  if(route==='category')return category(nav)
  if(route==='levelList')return levelList(nav,categoryId)
  if(route==='level'){
    const cat=campaigns.categories.find(c=>c.id===categoryId)
    const index=cat?.levels.indexOf(levelId)??-1
    const level=levels[levelId]
    if(!level||index<0||(!scenario&&!unlocked(categoryId,index)))return levelList(nav,categoryId)
    const next=scenario==='completeLast'?undefined:cat?.levels[index+1]
    const solved=scenario?.startsWith('complete')
    const prior=carry??(scenario?new PreviewSession(level,furniture,rules,solved?{
      board:solutionBoard(level),cleared:false,memos:[],
    }:undefined):undefined)
    carry=undefined
    return new LevelScreen(stage,level,{
      list:()=>nav.go('levelList'),title:()=>nav.go('title'),quit:nav.quit,
      next:next?()=>nav.level(next):undefined,howto:()=>howto(stage),settings:()=>settings(stage),preview:Boolean(scenario),
      name:englishScenario?t('layout.scenario.longName'):undefined,
    },prior)
  }
  if(route==='editor')return editorScreen(nav)
  return communityScreen(nav,route)
})
stage.addEventListener('locale-changed',()=>{
  if(router.route==='level'&&router.current instanceof LevelScreen){
    if(!router.current.session.level.id.startsWith('draft-'))carry=router.current.session
    router.go('level')
  }else router.go(router.route)
})
if (scenario) {
  const routes: Record<string,Route> = {
    title:'title',category:'category',list:'levelList',level:'level',openings:'level',failed:'level',
    complete:'level',completeLast:'level',english:'level',completeEnglish:'level',
    notes:'level',notePage:'level',pause:'level',howto:'level',settings:'level',credits:'title',
    community:'community',browse:'browse',detail:'ugcDetail',workshop:'workshop',editor:'editor',
  }
  router.go(routes[scenario]??'title')
  if (router.current instanceof LevelScreen) {
    if (scenario==='openings') router.current.previewState('openings')
    if (scenario==='failed'||scenario.startsWith('complete')) router.current.previewState('review')
    if (scenario==='notes'||scenario==='notePage'||scenario==='pause'||scenario==='howto'||scenario==='settings')
      router.current.previewState(scenario)
  }
  if (scenario==='credits') stage.querySelector<HTMLButtonElement>('[data-layout-id="S01.credits"]')?.click()
  window.addEventListener('layout-preview',event=>{
    const {layout,assets}=(event as CustomEvent<{layout:Layout;assets:Record<string,string>}>).detail
    previewLayout(layout,assets)
  })
} else if (import.meta.env.DEV) {
  if(params.has('layout')) {
    const { mountLayoutPanel } = await import('./layout/panel')
    stage.remove()
    mountLayoutPanel(document.querySelector('#app')!)
  } else {
    router.go('title')
    mountLayoutShortcut(stage)
  }
} else router.go('title')
