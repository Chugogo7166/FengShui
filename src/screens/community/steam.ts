import { furniture, rules } from '../../data/loader'
import { migrateLevel, verifyLevel } from '../../data/validation'
import { t } from '../../i18n'
import { steam, type WorkshopItem, type WorkshopList } from '../../platform/steam'
import { button, el } from '../dom'
import { LevelScreen } from '../level'
import { howto, settings } from '../menu'
import type { CommunityNavigation } from '../../editor/screen'
import type { Screen } from '../router'

let current:WorkshopItem|undefined

export function steamBrowse(nav:CommunityNavigation,detail:boolean):Screen {
  const service=steam!
  const root=el('main','app-page')
  const content=el('div','app-content')
  let game:LevelScreen|undefined
  let track:Promise<boolean>|undefined
  let trackingId:string|undefined
  let disposed=false
  let serial=0
  let page=1
  let query=''
  let mode='newest'
  let subscribed=false
  const status=el('p','notice')
  status.setAttribute('role','status')
  const report=(key:string)=>{status.textContent=t(key)}
  const stop=()=>{
    const id=trackingId
    trackingId=undefined
    if(id)void track?.then(started=>started?service('trackStop',{id}):undefined).catch(()=>{})
  }
  async function play(item:WorkshopItem) {
    report('community.loading')
    try {
      const data=await service<{level?:unknown;goal?:string}|null>('load',{id:item.id})
      if(disposed)return
      if(!data){report('community.download');return}
      const level=migrateLevel(data.level??data)
      if(verifyLevel(level,furniture,rules,true).length){report('community.invalid');return}
      const exit=()=>nav.go('ugcDetail')
      game=new LevelScreen(nav.stage,level,{list:exit,title:exit,quit:nav.quit,settings:()=>settings(nav.stage),howto:()=>howto(nav.stage),solution:()=>{},name:item.title})
      trackingId=item.id
      track=service<boolean>('trackStart',{id:item.id}).catch(()=>false)
      root.classList.add('editor-playing')
      root.replaceChildren(game.render(),el('div','editor-play-nav',[button('ui.back',exit)]))
    }catch{report('community.error')}
  }
  function details(item:WorkshopItem) {
    const refresh=async()=>{
      try{
        const updated=await service<WorkshopItem|null>('detail',{id:item.id})
        if(!disposed&&updated){current=updated;details(updated)}
      }catch{report('community.error')}
    }
    content.replaceChildren(el('article','community-card paper',[el('h2','',[item.title]),el('p','',[t('community.author'),'　',item.author]),
      el('p','',[item.description]),el('p','',[t('community.plays'),'　',String(item.plays)]),
      el('div','action-row',[
        button('community.play',()=>void play(item),'primary'),
        button(item.subscribed?'community.unsubscribe':'community.subscribe',async()=>{
          try {await service(item.subscribed?'unsubscribe':'subscribe',{id:item.id});await refresh()}catch{report('community.error')}
        }),
        button('community.steam',async()=>{try{await service('open',{id:item.id})}catch{report('community.error')}}),
      ]),status]))
  }
  function list() {
    const cards=el('div','workshop-cards'),pagination=el('div','action-row')
    const search=el('input')
    search.value=query;search.placeholder=t('community.search');search.setAttribute('aria-label',search.placeholder)
    const sorter=el('select')
    for(const id of ['newest','popular','plays']){
      const opt=el('option','',[t('community.'+id)]);opt.value=id;opt.selected=id===mode;sorter.append(opt)
    }
    const filter=button('community.subscribed',()=>{
      subscribed=!subscribed;filter.classList.toggle('active',subscribed);page=1;void load()
    },subscribed?'active':'')
    search.onkeydown=event=>{if(event.key==='Enter'){query=search.value;page=1;void load()}}
    sorter.onchange=()=>{mode=sorter.value;page=1;void load()}
    const open=(item:WorkshopItem)=>{current=item;nav.go('ugcDetail')}
    async function load() {
      const request=++serial
      report('community.loading')
      cards.replaceChildren();pagination.replaceChildren()
      try{
        const result=await service<WorkshopList>('list',{query,sort:mode,subscribed,page})
        if(request!==serial||disposed)return
        status.textContent=''
        for(const item of result.items){
          const image=el('img','workshop-thumb')
          const source=item.thumb
          if(source&&/^https:\/\/[^\s]+$/i.test(source)){image.src=source;image.alt='';image.loading='lazy'}
          cards.append(el('article','community-card paper',[source?image:null,el('h2','',[item.title]),
            el('p','',[item.author,' · ',t('community.plays'),' ',String(item.plays)]),button('community.details',()=>open(item))]))
        }
        if(!result.items.length)report('community.empty')
        const back=button('notebook.prev',()=>{page--;void load()}),next=button('notebook.next',()=>{page++;void load()})
        back.disabled=page<=1;next.disabled=page*50>=result.total
        pagination.append(back,String(page),next)
      }catch{if(request===serial&&!disposed)report('community.error')}
    }
    content.replaceChildren(el('div','action-row',[search,button('community.search',()=>{query=search.value;page=1;void load()}),sorter,filter]),status,cards,pagination)
    void load()
  }
  return {
    render:()=>{
      root.replaceChildren(el('header','page-bar',[button('ui.back',()=>nav.go(detail?'browse':'community')),el('h1','',[t(detail?'community.details':'community.browse')])]),content)
      if(detail&&current)details(current)
      else list()
      return root
    },
    dispose:()=>{disposed=true;game?.dispose();stop()},
  }
}
