import { enableAudio } from './effects/audio'
import type { Session } from './state/session'
import './style.css'
import './design-skin.css'
import { mountStage } from './board/stage'
import { campaigns, levels } from './data/loader'
import { applyLocale } from './i18n'
import { platform } from './platform'
import { el } from './screens/dom'
import { LevelScreen } from './screens/level'
import { category, howto, levelList, quit, settings, title, unlocked } from './screens/menu'
import { Router, type Route } from './screens/router'
import { communityScreen, editorScreen } from './screens/community'

const stage=el('div','stage')
const root=el('div','screen-root')
stage.append(root)
document.querySelector('#app')!.append(stage)
mountStage(stage)
applyLocale()
let categoryId='home'
let levelId='home-001'
let carry:Session|undefined
document.addEventListener('pointerdown',enableAudio,{once:true})
document.addEventListener('keydown',enableAudio,{once:true})
const nav={
  stage,
  go:(route:Route)=>router.go(route),
  category:(id:string)=>{categoryId=id;router.go('levelList')},
  level:(id:string)=>{levelId=id;router.go('level')},
  quit:()=>{platform.quit();quit(nav)},
}
const router:Router=new Router(root,route=>{
  if(route==='title')return title(nav)
  if(route==='category')return category(nav)
  if(route==='levelList')return levelList(nav,categoryId)
  if(route==='level'){
    const cat=campaigns.categories.find(c=>c.id===categoryId)
    const index=cat?.levels.indexOf(levelId)??-1
    const level=levels[levelId]
    if(!level||index<0||!unlocked(categoryId,index))return levelList(nav,categoryId)
    const next=cat?.levels[index+1]
    const prior=carry
    carry=undefined
    return new LevelScreen(stage,level,{
      list:()=>nav.go('levelList'),title:()=>nav.go('title'),quit:nav.quit,
      next:next?()=>nav.level(next):undefined,howto:()=>howto(stage),settings:()=>settings(stage),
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
router.go('title')
