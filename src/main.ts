import { enableAudio, tapSound } from './effects/audio'
import type { Session } from './state/session'
import './fonts.css'
import './style.css'
import './design-skin.css'
import './layout/runtime.css'
import { mountStage } from './board/stage'
import { campaigns, furniture, levels, rules } from './data/loader'
import { applyLocale, t } from './i18n'
import { platform } from './platform'
import { el } from './screens/dom'
import { completeImages, LevelScreen } from './screens/level'
import { category, credits, howto, levelList, menuImages, quit, settings, title, unlocked } from './screens/menu'
import { confirmation, Router, unpublishConfirmation, type Route } from './screens/router'
import { communityImages, communityScreen, editorScreen } from './screens/community'
import { editorBatch } from './editor/screen'
import { boardAssets } from './board/assets'
import { spriteImages } from './board/sprites'
import { preload } from './screens/preload'
import { splash } from './screens/splash'
import { layoutImages, observeLayout, previewLayout } from './layout/runtime'
import { mountLayoutShortcut } from './layout/shortcut'
import { layoutEntry, readScenario, scenarioRoutes } from './layout/scenarios'
import { languages, preferences, progress } from './state/progress'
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
const scenario = import.meta.env.DEV && params.has('layout-preview') ? readScenario(params.get('layout-preview')) : null
const entryRoute=scenario&&params.has('layout-route')?scenarioRoutes[readScenario(params.get('layout-route'))]:undefined
const entryLevel=entryRoute==='level'?params.get('layout-level'):null
const entryCategory=campaigns.categories.find(category=>entryLevel
  ?category.levels.includes(entryLevel)
  :category.id===params.get('layout-category'))
const entryPage=entryRoute==='levelList'?Number(params.get('layout-page')):0
const practice=Boolean(scenario)&&params.get('layout-practice')==='1'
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
let categoryId=entryRoute?entryCategory?.id??'home':'home'
let levelId=entryLevel&&entryCategory?entryLevel:scenario?'home-002':'home-001'
let listPage=Number.isInteger(entryPage)?entryPage:0
let carry:Session|undefined
document.addEventListener('pointerdown',enableAudio,{once:true})
document.addEventListener('keydown',enableAudio,{once:true})
document.addEventListener('click',tapSound)
const nav={
  stage,
  preview: Boolean(scenario),
  go:(route:Route)=>router.go(route),
  category:(id:string)=>{categoryId=id;listPage=0;router.go('levelList')},
  level:(id:string)=>{levelId=id;router.go('level')},
  quit:()=>{if(!scenario)platform.quit();quit(nav)},
}
const router:Router=new Router(root,route=>{
  if(route==='title')return title(nav)
  if(route==='category')return category(nav)
  if(route==='levelList')return levelList(nav,categoryId,listPage)
  if(route==='level'){
    const cat=campaigns.categories.find(c=>c.id===categoryId)
    const index=cat?.levels.indexOf(levelId)??-1
    const level=levels[levelId]
    if(!level||index<0||(!scenario&&!unlocked(categoryId,index)))return levelList(nav,categoryId)
    const others=scenario==='completeCoins'||practice
    const next=scenario==='completeLast'||others?undefined:cat?.levels.slice(index+1).find(id=>levels[id])
    const solved=scenario?.startsWith('complete')
    const saved=entryLevel===levelId?progress.levels[levelId]:undefined
    const prior=carry??(scenario?new PreviewSession(level,furniture,rules,saved??(solved?{
      board:solutionBoard(level),cleared:false,memos:[],
    }:undefined)):undefined)
    carry=undefined
    return new LevelScreen(stage,level,{
      list:()=>nav.go('levelList'),title:()=>nav.go('title'),quit:nav.quit,
      next:next?()=>nav.level(next):undefined,graduate:next||others?undefined:()=>nav.go('community'),howto:()=>howto(stage),settings:()=>settings(stage),preview:Boolean(scenario),
      completePreview:scenario?{again:scenario==='completeAgain'}:undefined,
      community:scenario==='completeCoins'?{id:'layout-preview',author:'',paid:true}:undefined,
      name:englishScenario?t('layout.scenario.longName'):undefined,
      solution:practice?()=>{}:undefined,
    },prior)
  }
  if(route==='editor')return editorScreen(nav)
  return communityScreen(nav)
})
stage.addEventListener('locale-changed',()=>{
  if(router.route==='level'&&router.current instanceof LevelScreen){
    if(!router.current.session.level.id.startsWith('draft-'))carry=router.current.session
    router.go('level')
  }else router.go(router.route)
})
async function start() {
  const opening=splash()
  root.append(opening.node)
  await preload([...menuImages,...communityImages,...completeImages,...layoutImages(),...spriteImages],[boardAssets(devicePixelRatio||1)],opening.progress)
  router.go('title')
}
if (scenario) {
  router.go(entryRoute??scenarioRoutes[scenario])
  const level=router.current instanceof LevelScreen?router.current:undefined
  if (scenario==='openings'||params.has('layout-openings')) level?.previewState('openings')
  const previewDialogs: Partial<Record<typeof scenario,string>> = {
    failed:'S04.review',complete:'S04.complete',completeCoins:'S04.complete',completeAgain:'S04.complete',completeLast:'S04.complete',completeEnglish:'S04.complete',
    notes:'S05',notePage:'S05',pause:'S06',howto:'S07',settings:'S08',credits:'S09',
  }
  const confirmationControls: Record<string,string> = {
    'confirm.reset.title':'[data-layout-id="S06.restart"], [data-layout-id="result.restart"]',
    'confirm.title.title':'[data-layout-id="S06.mainMenu"], [data-layout-id="result.mainMenu"]',
    'confirm.quit.title':'[data-layout-id="S06.quit"], [data-layout-id="S01.quit"]',
  }
  const dialogs=params.get('layout-dialogs')??previewDialogs[scenario]??''
  for (const id of dialogs.split(',')) {
    if (id==='S04.review'||id==='S04.complete') level?.previewState('review')
    else if (id==='S05') level?.previewState(scenario==='notePage'?'notePage':'notes',
      params.get('layout-rule')??undefined,params.get('layout-tab')??undefined)
    else if (id==='S06') level?.previewState('pause')
    else if (id==='S07') howto(stage)
    else if (id==='S08') settings(stage)
    else if (id==='S09') credits(stage)
    else if (id==='level.display') level?.previewState('display')
    else if (id==='notebook.move') level?.previewState('moveMemo',params.get('layout-memo')??undefined)
    else if (id==='editor.batch') editorBatch(stage)
    else if (id==='category.soon') stage.querySelector<HTMLButtonElement>('[data-layout-id="S02.site"]')?.click()
    else if (id==='confirm.quit.action') quit(nav)
    else if (id==='confirm.unpublish.title') unpublishConfirmation(stage,()=>{},()=>{})
    else {
      const type=(['quit','reset','title','delete'] as const).find(type=>id==='confirm.'+type+'.title')
      if (!type) continue
      const selector=confirmationControls[id]
      const top=[...stage.querySelectorAll('dialog[open]')].at(-1)??stage
      const source=selector?top.querySelector<HTMLButtonElement>(selector):null
      if (source) source.click()
      else confirmation(stage,type,()=>{})
    }
  }
  window.addEventListener('layout-preview',event=>{
    const {layout,assets}=(event as CustomEvent<{layout:Layout;assets:Record<string,string>}>).detail
    previewLayout(layout,assets)
  })
} else if (import.meta.env.DEV) {
  if(params.has('layout')) {
    const { mountLayoutPanel } = await import('./layout/panel')
    stage.remove()
    mountLayoutPanel(document.querySelector('#app')!, params)
  } else {
    void start()
    mountLayoutShortcut(stage,()=>layoutEntry(stage,router.route,categoryId))
  }
} else void start()
