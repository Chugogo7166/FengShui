import titleArt from '../../assets/ui/title-background.webp'
import clipboardArt from '../../assets/ui/title-clipboard.png'
import mapArt from '../../assets/ui/category.webp'
import listArt from '../../assets/ui/level-list.webp'
import seal from '../../assets/ui/seal.png'
import { furnitureNode } from '../board/sprites'
import { campaigns, furniture, levels } from '../data/loader'
import { playEffect } from '../effects/audio'
import { t } from '../i18n'
import { preferences, progress, savePreferences } from '../state/progress'
import { applyLocale } from '../i18n'
import { button, buttonText, el, glyph, keepFocus, position } from './dom'
import { confirmation, modal, type Route, type Screen } from './router'
import { layoutItem } from '../layout/runtime'
import { pokeable, toyImages, toys } from './toys'

type Navigation = { stage:HTMLElement; go(route:Route):void; category(id:string):void; level(id:string):void; quit():void; preview?:boolean }
export const menuImages=[titleArt,clipboardArt,mapArt,listArt,seal,...toyImages]
const sealArt=()=>el('i','seal-art')
export const back=(action:()=>void)=>{
  const node=buttonText('',action,'map-back')
  node.append(el('i'),t('ui.back'))
  return node
}
/** What the player has earned so far: a charm for each commission, coins from other players' homes. */
export const purse=(id:string)=>{
  const count=(kind:'charm'|'coins',n:number)=>{
    const node=el('span','purse-'+kind,[el('i'),String(n)])
    node.title=t('result.'+kind)+' '+n
    return node
  }
  const charms=Object.keys(progress.levels).filter(id=>levels[id]&&progress.levels[id].cleared).length
  return layoutItem(id,el('div','purse',[count('charm',charms),count('coins',progress.coins)]))
}
export function title(nav:Navigation):Screen {
  return { render(){
    const root=layoutItem('S01.background',el('main','title-screen'))
    root.style.backgroundImage='url('+titleArt+')'
    const heading=layoutItem('S01.title',position(el('h1','title-ink',[t('game.title'),sealArt()]),327,110,660,150))
    const list=position(el('section','title-list',[
      el('h2','',[t('menu.book')]),
      button('menu.start',()=>nav.go('category')),
      button('menu.community',()=>nav.go('community')),
      button('menu.settings',()=>settings(nav.stage)),
      button('menu.credits',()=>credits(nav.stage)),
      button('menu.quit',()=>confirmation(nav.stage,'quit',nav.quit)),
    ]),92,118,430,570)
    const clipboard=layoutItem('S01.commissionBook',position(el('div','title-clipboard',[list]),1335,165,560,855))
    clipboard.style.backgroundImage='url('+clipboardArt+')'
    for (const [index, id] of ['start','community','settings','credits','quit'].entries())
      layoutItem('S01.'+id,list.querySelectorAll('button')[index])
    root.append(...toys(['chime','dog','cat','leaf','orange','train']),heading,clipboard)
    return root
  } }
}
export function category(nav:Navigation):Screen {
  return { render(){
    const root=layoutItem('S02.background',el('main','map-screen'))
    root.style.backgroundImage='url('+mapArt+')'
    const boxes:Record<string,[number,number,number,number]>={home:[515,981,214,77],office:[1280,764,218,78],site:[855,429,218,76]}
    const buttons=campaigns.categories.map(cat=>layoutItem('S02.'+cat.id,position(button(cat.label,()=>{
      if(cat.comingSoon)modal(nav.stage,'category.soon',el('p','notice',[t(cat.label),' · ',t('category.soon')]))
      else nav.category(cat.id)
    },'map-choice'+(cat.comingSoon?' soon':'')),...boxes[cat.id])))
    buttons.forEach((control,i)=>{if(campaigns.categories[i].comingSoon)control.append(el('small','',[t('category.soon')]))})
    root.append(...toys(['boat','ducks','runners']),layoutItem('S02.back',position(back(()=>nav.go('title')),66,48,190,74)),
      position(purse('S02.purse'),277,45),
      layoutItem('S02.title',position(el('h1','map-title',[t('category.title'),sealArt()]),730,8,480,116)),...buttons)
    return root
  } }
}
export function unlocked(categoryId:string,index:number) {
  const cat=campaigns.categories.find(c=>c.id===categoryId)
  // A level whose data was rejected cannot be cleared, so it must not lock the ones after it.
  const previous=cat?.levels.slice(0,index).filter(id=>levels[id]).at(-1)
  return !!cat&&(!previous||Boolean(progress.levels[previous]?.cleared))
}
export function levelList(nav:Navigation,categoryId:string,initialPage=0):Screen {
  const root=el('main','list-screen'+(categoryId==='home'?' home-list':''))
  if(categoryId==='home')root.style.backgroundImage='url('+listArt+')'
  const cat=campaigns.categories.find(c=>c.id===categoryId)??campaigns.categories[0]
  const pets=categoryId==='home'?toys(['listDog','listCat']):[]
  let page=Math.max(0,Math.min(initialPage,Math.ceil(cat.total/cat.tabSize)-1))
  const render=()=>{keepFocus(root,draw,'.list-tabs .active');return root}
  const draw=()=>{
    const complete=cat.levels.filter(id=>progress.levels[id]?.cleared).length
    const tabs=el('nav','list-tabs',Array.from({length:Math.ceil(cat.total/cat.tabSize)},(_,i)=>button('levelList.range',()=>{page=i;render()},'tab '+(i===page?'active':''),{
      a:String(i*cat.tabSize+1).padStart(2,'0'),b:Math.min(cat.total,(i+1)*cat.tabSize),
    })))
    const entries=Array.from({length:Math.min(cat.tabSize,cat.total-page*cat.tabSize)},(_,index)=>{
      const i=index+page*cat.tabSize,id=cat.levels[i]
      const level=levels[id],live=Boolean(level)&&(nav.preview||unlocked(cat.id,i)),cleared=progress.levels[id]?.cleared
      const no=String(i+1).padStart(2,'0'), name=t(level?.title??'levelList.pending')
      const control=buttonText('',()=>nav.level(id),'level-row '+(cleared?'cleared':live?'current':''))
      control.setAttribute('aria-label',no+' '+name+(cleared?' '+t('status.clear'):live?'':' '+t('status.locked')))
      const mark=el('span','level-mark',live?[el('i','level-charm'),glyph('next')]:[el('i','level-lock')])
      mark.setAttribute('aria-hidden','true')
      control.append(...(live&&!cleared?[glyph('spark')]:[]),el('span','level-row-number',[no]),el('span','level-row-name',[name]),mark)
      control.disabled=!live
      return control
    })
    const half=Math.ceil(cat.tabSize/2)
    root.replaceChildren(...pets,layoutItem('S03.back',back(()=>nav.go('category'))),position(purse('S03.purse'),268,31),layoutItem('S03.heading',el('aside','list-heading',[
      el('h1','',[t('levelList.title',{category:t(cat.label)}),sealArt()]),el('p','',[t('levelList.complete'),el('b','',[String(complete)]),el('span','',['/ '+cat.total])]),
    ])),layoutItem('S03.book',el('div','level-book',[layoutItem('S03.tabs',tabs),el('div','level-pages',[el('section','',[...entries.slice(0,half)]),el('section','',[...entries.slice(half)])])])))
  }
  return {render}
}

export function settings(stage:HTMLElement) {
  const makeRange=(key:'music'|'sound'|'textSize',min:number,max:number)=>{
    const input=el('input');input.type='range';input.min=String(min);input.max=String(max);input.step='.05';input.value=String(preferences[key])
    const shown=el('output')
    const fill=()=>{input.style.setProperty('--filled',(Number(input.value)-min)/(max-min)*100+'%');shown.textContent=Math.round(Number(input.value)*100)+'%'}
    input.addEventListener('input',()=>{preferences[key]=Number(input.value);fill();savePreferences();applyLocale()})
    // The new loudness is heard as soon as the slider is let go.
    if(key==='sound')input.addEventListener('change',()=>playEffect('good'))
    fill()
    return el('label','settings-row',[t('settings.'+key),el('span','slider',[input,shown])])
  }
  const langs=el('div','settings-choice',(['zh-Hant','zh-Hans','en'] as const).map(name=>{
    const control=button('language.'+name,()=>{
      if(name===preferences.language)return
      preferences.language=name
      savePreferences()
      applyLocale()
      dialog.close()
      stage.dispatchEvent(new Event('locale-changed'))
      settings(stage)
    },name===preferences.language?'chosen':'')
    control.setAttribute('aria-pressed',String(name===preferences.language))
    return control
  }))
  const view=button(document.fullscreenElement?'settings.window':'settings.fullscreen',async()=>{
    try { if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen() }
    catch { view.textContent=t('settings.unavailable');return }
    view.textContent=t(document.fullscreenElement?'settings.window':'settings.fullscreen')
  })
  const dialog=modal(stage,'menu.settings',el('div','settings-form',[
    makeRange('music',0,1),makeRange('sound',0,1),makeRange('textSize',1,1.4),el('div','settings-row',[t('settings.language'),langs]),
    el('div','settings-row',[t('level.display'),drawingToggles(stage)]),el('div','settings-row',[t('settings.display'),view]),
  ]),'settings')
}
/** What the floor plan shows. The level listens for `drawing-changed`. */
function drawingToggles(stage:HTMLElement) {
  const list=el('div','settings-toggles')
  const update=()=>list.replaceChildren(...(Object.keys(preferences.drawing) as Array<keyof typeof preferences.drawing>).map(key=>{
    const control=button('display.'+key,()=>{
      preferences.drawing[key]=!preferences.drawing[key]
      savePreferences();stage.dispatchEvent(new Event('drawing-changed'));update()
      list.querySelector<HTMLElement>('[data-shows='+key+']')?.focus()
    })
    control.dataset.shows=key
    control.prepend(el('i','rule-box',preferences.drawing[key]?[glyph('check')]:[]))
    control.setAttribute('aria-pressed',String(preferences.drawing[key]))
    return control
  }))
  update()
  return list
}
export function displayOptions(stage:HTMLElement) {
  modal(stage,'level.display',drawingToggles(stage),'settings')
}
export function howto(stage:HTMLElement) {
  modal(stage,'pause.howto',el('ol','howto',['card','yard','turn','notes','stamp-it'].map((art,i)=>
    el('li','',[el('i','howto-art '+art,art==='card'?[furnitureNode(furniture.sofa_small,0,30)]:[]),t('howto.step'+(i+1))]))),'manual')
}
export function credits(stage:HTMLElement) {
  modal(stage,'menu.credits',el('div','credits',[el('h3','',[t('credits.production')]),
    el('p','',[t('credits.project')]),el('h3','',[t('credits.fonts')]),el('p','',[t('credits.fontNames')]),pokeable(el('i','credits-dog'))]))
}
export function quit(nav:Navigation) {
  nav.go('title')
  modal(nav.stage,'confirm.quit.action',el('p','notice',[t('menu.safeToClose')]))
}
