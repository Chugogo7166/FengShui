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
import { category, credits, howto, levelList, menuImages, quit, settings, title } from './screens/menu'
import { confirmation, Router, unpublishConfirmation, type Route } from './screens/router'
import { communityImages, communityScreen, editorScreen } from './screens/community'
import { editorBatch, EditorScreen, setDraft, steps } from './editor/screen'
import { boardAssets } from './board/assets'
import { spriteImages } from './board/sprites'
import { preload } from './screens/preload'
import { splash } from './screens/splash'
import { layoutImages, observeLayout, previewLayout } from './layout/runtime'
import { mountDevTools } from './layout/shortcut'
import { layoutEntry, readScenario, sceneDialogs, scenarioRoutes } from './layout/scenarios'
import { findPlace, type Place } from './layout/place'
import { unlocked } from './state/access'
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
/** The community level the board opens on, once. */
let board:Parameters<typeof communityScreen>[1]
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
      community:scenario==='completeCoins'?{id:'layout-preview',author:''}:undefined,
      name:englishScenario?t('layout.scenario.longName'):undefined,
      solution:practice?()=>{}:undefined,
    },prior)
  }
  if(route==='editor')return editorScreen(nav)
  const start=board
  board=undefined
  return communityScreen(nav,start)
})
stage.addEventListener('locale-changed',()=>{
  if(router.route==='level'&&router.current instanceof LevelScreen){
    if(!router.current.session.level.id.startsWith('draft-'))carry=router.current.session
    router.go('level')
  }else router.go(router.route)
})
async function start(enter=()=>router.go('title')) {
  const opening=splash()
  root.append(opening.node)
  await preload([...menuImages,...communityImages,...completeImages,...layoutImages(),...spriteImages],[boardAssets(devicePixelRatio||1)],opening.progress)
  enter()
}
/** Opens the windows of the layout editor's address, one over the other. In the game only those the player could open. */
function reopen(dialogs:string[],openings:boolean,level?:LevelScreen) {
  if (openings) level?.openState('openings')
  const confirmationControls: Record<string,string> = {
    'confirm.reset.title':'[data-layout-id="S06.restart"], [data-layout-id="result.restart"]',
    'confirm.title.title':'[data-layout-id="S06.mainMenu"], [data-layout-id="result.mainMenu"]',
    'confirm.quit.title':'[data-layout-id="S06.quit"], [data-layout-id="S01.quit"]',
  }
  for (const id of dialogs) {
    if (id==='S04.review'||id==='S04.complete') level?.openState('review')
    else if (id==='S05') level?.openState(readScenario(params.get('layout-scene')??params.get('layout-preview'))==='notePage'?'notePage':'notes',
      params.get('layout-rule')??undefined,params.get('layout-tab')??undefined)
    else if (id==='S06') level?.openState('pause')
    else if (id==='S07') howto(stage)
    else if (id==='S08') settings(stage)
    else if (id==='S09') credits(stage)
    else if (id==='level.display') level?.openState('display')
    else if (id==='notebook.move') level?.openState('moveMemo',params.get('layout-memo')??undefined)
    else if (id==='editor.batch') editorBatch(stage)
    else if (id==='category.soon') stage.querySelector<HTMLButtonElement>('[data-layout-id="S02.site"]')?.click()
    else if (id==='confirm.quit.action') quit(nav)
    else if (id==='confirm.unpublish.title') { if (scenario) unpublishConfirmation(stage,()=>{},()=>{}) }
    else {
      const type=(['quit','reset','title','delete'] as const).find(type=>id==='confirm.'+type+'.title')
      if (!type) continue
      const selector=confirmationControls[id]
      const top=[...stage.querySelectorAll('dialog[open]')].at(-1)??stage
      const source=selector?top.querySelector<HTMLButtonElement>(selector):null
      if (source) source.click()
      else if (scenario) confirmation(stage,type,()=>{})
    }
  }
}
const shownLevel=()=>router.current instanceof LevelScreen?router.current:undefined
/** Back from the layout editor, to the place in the game it was showing. */
function enter({route,category,page,dialogs,openings,level,post,draft}:Place) {
  categoryId=category
  if (post) {
    board={post,ready:game=>reopen(dialogs,openings,game)}
    router.go('community')
  } else if (draft||route==='editor') {
    setDraft(draft,steps.find(step=>step===params.get('layout-step')))
    router.go('editor')
    reopen(dialogs,openings,route==='level'&&router.current instanceof EditorScreen?router.current.test():undefined)
  } else {
    levelId=level??levelId
    listPage=page
    router.go(route)
    reopen(dialogs,openings,shownLevel())
  }
}
/** What is on the screen now, as an address for the layout editor. */
const shown=()=>layoutEntry(stage,router.route,categoryId)
if (scenario) {
  router.go(entryRoute??scenarioRoutes[scenario])
  reopen((params.get('layout-dialogs')??sceneDialogs[scenario]??'').split(','),scenario==='openings'||params.has('layout-openings'),shownLevel())
  // The preview draws a sample where the player's own drafts and other players' levels would be; the editor still has to know which.
  Object.assign(window,{layoutPlace:()=>{
    const place=new URLSearchParams(shown())
    const same=place.get('layout-route')===params.get('layout-route')&&(place.get('layout-level')??'home-002')==='home-002'
    if (same) for (const key of ['layout-level','layout-post','layout-draft','layout-step','layout-practice']) {
      const value=params.get(key)
      if (value!==null) place.set(key,value)
    }
    return String(place)
  }})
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
    const place=params.has('layout-resume')?await findPlace(params).catch(()=>undefined):undefined
    if(params.has('layout-resume'))history.replaceState(null,'',location.pathname)
    void start(place&&(()=>enter(place)))
    mountDevTools(stage,shown,async()=>{
      const { toggleCheats }=await import('./cheats')
      toggleCheats(stage,{
        enter:(category,id)=>{categoryId=category;nav.level(id)},
        changed:()=>{if(router.route==='levelList')router.current?.render()},
      })
    })
  }
} else void start()
