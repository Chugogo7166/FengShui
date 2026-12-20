import { editor, setDraft, type CommunityNavigation } from '../../editor/screen'
import { drafts, removeDraft, storeDraft, type Draft } from '../../editor/drafts'
import { levels } from '../../data/loader'
import { layoutItem } from '../../layout/runtime'
import { steam, type WorkshopItem } from '../../platform/steam'
import { publish } from '../../platform/steam/workshop'
import { steamBrowse } from './steam'
import { t } from '../../i18n'
import { button, el } from '../dom'
import { LevelScreen } from '../level'
import { howto, settings } from '../menu'
import { confirmation, modal, screenIds, type Route, type Screen } from '../router'

export const editorScreen=editor
let selected:string|undefined
export function communityScreen(nav:CommunityNavigation,route:Route):Screen {
  if(steam && (route==='browse'||route==='ugcDetail'))return steamBrowse(nav,route==='ugcDetail')
  const root=el('main','app-page')
  const screen=screenIds[route]
  const content=layoutItem(screen+'.content',el('section','app-content'))
  const previewLevel=levels['home-002']
  const previewDraft: Draft|undefined=nav.preview?{
    id:'layout-preview',title:t(previewLevel.title),author:t('game.title'),description:'',goal:'',
    level:previewLevel,publicCopy:previewLevel,updated:0,plays:0,subscribed:false,
  }:undefined
  let query=''
  const notices=el('p','notice')
  let busy=false
  const upload=async(draft:ReturnType<typeof drafts>[number])=>{
    if(busy)return
    if(!draft.level.solution){notices.textContent=t('community.noSolved');return}
    busy=true
    notices.textContent=t('community.loading')
    try{
      const result=await publish(draft)
      if(result){
        storeDraft({...draft,steamId:result.id,steamPublished:result.published||draft.steamPublished})
        notices.textContent=t(result.agreement?'community.agreement':result.published?'community.published':'community.error')
        if(result.agreement)await steam?.('open',{id:result.id})
      }
    }catch{notices.textContent=t('community.error')}finally{busy=false;render()}
  }
  const hide=async(draft:ReturnType<typeof drafts>[number])=>{
    if(!draft.steamId||busy)return
    busy=true
    try{await steam?.('unpublish',{id:draft.steamId});storeDraft({...draft,steamPublished:false});notices.textContent=t('community.unpublished')}
    catch{notices.textContent=t('community.error')}finally{busy=false;render()}
  }
  let sort='newest'
  let subscribed=false
  let play:LevelScreen|undefined
  const open=()=>{setDraft(undefined);nav.go('editor')}
  const render=()=>{
    if(route==='ugcDetail'){
      const draft=previewDraft??drafts().find(d=>d.id===selected&&d.publicCopy)
      if(!draft?.publicCopy)content.replaceChildren(el('p','',[t('community.empty')]))
      else{
        const level=draft.publicCopy
        content.replaceChildren(el('article','community-card paper',[
          el('h2','',[draft.title]),el('p','',[t('community.author'),'　',draft.author||t('ui.none')]),
          el('p','',[t('community.description'),'　',draft.description||t('ui.none')]),el('p','',[t('community.goal'),'　',draft.goal||t('ui.none')]),
          el('div','action-row',[button('community.play',()=>{
            if(!nav.preview&&!storeDraft({...draft,plays:draft.plays+1}))return
            play=new LevelScreen(nav.stage,level,{name:draft.title,list:()=>nav.go('browse'),title:()=>nav.go('title'),quit:nav.quit,
              howto:()=>howto(nav.stage),settings:()=>settings(nav.stage),solution:()=>{}})
            root.replaceChildren(play.render())
          },'primary'),button('community.subscribed',()=>{
            if(nav.preview)draft.subscribed=!draft.subscribed
            else storeDraft({...draft,subscribed:!draft.subscribed})
            render()
          },draft.subscribed?'active':'')]),
        ]))
      }
    }else if(route==='workshop'){
      const cards=drafts().sort((a,b)=>b.updated-a.updated).map(draft=>el('article','community-card paper',[
        el('h2','',[draft.title]),el('p','',[t(draft.publicCopy?'community.shared':'community.drafts'),' · ',t('community.plays'),' ',String(draft.plays)]),
        el('div','action-row',[
          button('community.open',()=>{setDraft(draft);nav.go('editor')}),
          ...(steam?[button(draft.steamPublished?'community.steamUpdate':'community.steamPublish',()=>void upload(draft)),
            ...(draft.steamPublished?[button('community.steamHide',()=>void hide(draft))]:[])]:[button(draft.publicCopy?'community.republish':'community.publish',()=>{
            if(!draft.level.solution)return
            storeDraft({...draft,publicCopy:draft.level});render()
          }),
          ...(draft.publicCopy?[button('community.unpublish',()=>{storeDraft({...draft,publicCopy:undefined,subscribed:false});render()})]:[])]),
          button('community.delete',()=>confirmation(nav.stage,'delete',()=>{
            if(draft.steamPublished&&draft.steamId){
              const keep=button('confirm.delete.local',()=>{choice.close();removeDraft(draft.id);render()},'danger')
              const all=button('confirm.unpublish.action',()=>{choice.close();void hide(draft).then(()=>{if(!drafts().find(d=>d.id===draft.id)?.steamPublished){removeDraft(draft.id);render()}})},'danger')
              const cancel=button('ui.cancel',()=>choice.close(),'primary')
              const choice=modal(nav.stage,'confirm.unpublish.title',el('div','',[el('p','',[t('confirm.unpublish.body')]),el('footer','dialog-actions',[keep,all,cancel])]),'confirm')
              cancel.focus()
            }
            else {removeDraft(draft.id);render()}
          }),'danger'),
        ]),
      ]))
      content.replaceChildren(el('p','',[t(steam?'community.workshop':'community.offline')]),notices,button('community.create',open,'primary'),...cards)
      if(steam)for(const draft of drafts())if(draft.steamId)void steam<WorkshopItem>('detail',{id:draft.steamId}).then(item=>{
        const i=drafts().sort((a,b)=>b.updated-a.updated).findIndex(d=>d.id===draft.id)
        const p=cards[i]?.querySelector('p')
        if(p&&item)p.textContent=t(draft.steamPublished?'community.published':'community.unpublished')+' · '+t('community.plays')+' '+item.plays
      }).catch(()=>{})
    }else{
      const title=route==='community'?el('p','',[t(steam?'community.available':'community.offline')]):null
      const search=el('input')
      search.placeholder=t('community.search')
      search.setAttribute('aria-label',search.placeholder)
      search.value=query
      const ordering=el('select')
      ordering.setAttribute('aria-label',t('community.newest'))
      for(const mode of ['newest','popular','plays']){
        const option=el('option','',[t('community.'+mode)])
        option.value=mode;option.selected=sort===mode;ordering.append(option)
      }
      const cards=el('div','app-content')
      const filter=()=>{
        const filtered=drafts().filter(d=>d.publicCopy&&(!subscribed||d.subscribed)&&
          (d.title+' '+d.author).toLocaleLowerCase().includes(query.toLocaleLowerCase())).sort((a,b)=>
          sort==='plays'?b.plays-a.plays:sort==='popular'?Number(b.subscribed)-Number(a.subscribed)||b.plays-a.plays:b.updated-a.updated)
        cards.replaceChildren(...(filtered.length?filtered.map(d=>el('article','community-card paper',[
          el('h2','',[d.title]),el('p','',[d.author||t('ui.none'),' · ',t('community.plays'),' ',String(d.plays)]),
          button('community.play',()=>{selected=d.id;nav.go('ugcDetail')}),
        ])):[el('p','',[t('community.empty')])]))
      }
      search.oninput=()=>{query=search.value;filter()}
      ordering.onchange=()=>{sort=ordering.value;filter()}
      filter()
      const toggle=button('community.subscribed',()=>{
        subscribed=!subscribed
        toggle.classList.toggle('active',subscribed)
        toggle.setAttribute('aria-pressed',String(subscribed))
        filter()
      },subscribed?'active':'')
      toggle.setAttribute('aria-pressed',String(subscribed))
      content.replaceChildren(...(title?[title]:[]),el('div','action-row',[button('community.browse',()=>nav.go('browse'),route!=='community'?'active':''),button('community.workshop',()=>nav.go('workshop')),button('community.create',open,'primary')]),
        el('div','action-row',[search,ordering,toggle]),cards)
    }
    root.replaceChildren(layoutItem(screen+'.header',el('header','page-bar',[button('ui.back',()=>nav.go(route==='ugcDetail'?'browse':route==='community'?'title':'community')),
      el('h1','',[t(route==='workshop'?'community.workshop':route==='ugcDetail'?'community.shared':route==='browse'?'community.browse':'community.title')])])),content)
    content.querySelectorAll<HTMLElement>(':scope > .action-row').forEach((row,index)=>layoutItem(screen+'.commands'+(index+1),row))
    return root
  }
  return { render,dispose:()=>play?.dispose() }
}
