import type { Rule } from '../../data/schemas'
import { t } from '../../i18n'
import { button, buttonText, el } from '../dom'
import { modal } from '../router'
import { pointerDrag } from '../../board/pointer'
import { layoutItem } from '../../layout/runtime'

const tabs=['entryway','living','bedroom','kitchen','bathroom','study']
const symbols:Record<string,[string,string]> = {
  beam:['▨','▰'],water_fire:['♨','◈'],stove_entry:['▱','♨'],bed_door:['▱','▰'],sofa:['▥','▰'],
  wealth:['◈','♧'],bed_window:['▥','▰'],mirror:['◒','▰'],desk_backdoor:['▱','▣'],draft:['▱','▥'],
  door_door:['▱','▱'],center:['▦','▣'],kitchen_bath:['♨','◈'],bath_center:['▦','◈'],
  window_block:['▥','▣'],shoe_entry:['▱','▣'],bed_noise:['▰','▣'],one_side:['▥','▣'],
}
export function diagram(rule:Rule) {
  const [left,right] = symbols[rule.id]??['▦','▣']
  const illustrated=rule.id==='water_fire'||rule.id==='beam'
  const pane = (good:boolean) => el('div',good?'example good':'example bad',[
    el('div','example-grid'+(illustrated?' illustrated '+rule.id:''),illustrated?[]:[el('b','example-symbol first',[left]),el('b','example-symbol second',[right])]),
    el('strong','stamp',[t(good?'status.good':'status.bad')]),t(good?rule.good.name:rule.bad.name),
  ])
  return el('div','diagram',[pane(false),el('span','diagram-arrow',['→']),pane(true)])
}
export function notebook(stage:HTMLElement, rules:Rule[], current:string[], start:string|undefined,
  pin:(id:string,event?:PointerEvent)=>void, focus:(id:string)=>void, initialTab='all') {
  const order=[...rules].sort((a,b)=>a.notebook.order-b.notebook.order)
  let chosen=start
  let tab=tabs.includes(initialTab)?initialTab:'all'
  const tipArt=stage.querySelector('.tips')?.cloneNode(true) as HTMLElement|undefined
  if(tipArt){
    delete tipArt.dataset.layoutId
    tipArt.classList.add('book-tip-strip')
    tipArt.setAttribute('aria-hidden','true')
    tipArt.inert=true
  }
  const body=el('div','book-content')
  const update = () => {
    const rule=order.find(r=>r.id===chosen)
    body.dataset.layoutRule=rule?.id??''
    body.dataset.layoutTab=tab
    const select=(id:string)=>{chosen=id;focus(id);update()}
    const view=tab==='all'?order:order.filter(r=>r.room===tab)
    const side=layoutItem('S05.tabs',el('nav','book-tabs',[button('notebook.index',()=>{tab='all';chosen=undefined;update()},'tab')]))
    for(const id of tabs){
      const control=button('room.'+id,()=>{tab=id;chosen=undefined;update()},'tab '+(tab===id?'active':''))
      if(order.some(r=>r.room===id&&current.includes(r.id)))control.append(el('i','new-dot'))
      side.append(control)
    }
    const pages=layoutItem('S05.pages',el('div','book-spread'))
    if(rule){
      const position=order.indexOf(rule)
      const card=el('div','diagram-card',[el('h3','',[t(rule.bad.name)]),diagram(rule),el('p','',[t(rule.notebook.ok)])])
      const pinButton=layoutItem('S05.pin',button('notebook.pin',()=>{dialog.close();pin(rule.id)},'primary'))
      card.append(pinButton)
      pointerDrag(card,{
        start:()=>{},move:()=>card.classList.add('pin-drag'),
        end:(event,moved)=>{card.classList.remove('pin-drag');if(moved){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom){dialog.close();pin(rule.id,event)}}},
        cancel:()=>card.classList.remove('pin-drag'),
      })
      const prev=button('notebook.prev',()=>select(order[position-1].id),'page-nav')
      const next=button('notebook.next',()=>select(order[position+1].id),'page-nav')
      prev.disabled=position===0
      next.disabled=position===order.length-1
      pages.append(el('section','book-page',[el('h3','',[t('notebook.title'),el('span','seal',[t('game.seal')])]),card,prev]),
        el('section','book-page',[el('h3','',[t('notebook.omen')]),el('div','omens',[
          el('span','bad',[el('strong','stamp',[t('status.bad')]),t(rule.bad.omen),el('small','',[t(rule.bad.name)])]),
          el('b','',['→']),el('span','good',[el('strong','stamp',[t('status.good')]),t(rule.good.omen),el('small','',[t(rule.good.name)])]),
        ]),
          ...(['where','how','ok'] as const).flatMap(key=>[el('h4','',[t('notebook.'+key)]),el('p','',[t(rule.notebook[key])])]),
          el('p','master',[t('notebook.master'),'　',t(rule.notebook.master)]),next]))
    } else {
      const split=Math.ceil(view.length/2)
      const list=(part:Rule[])=>part.map(r=>{
        const row=buttonText('',()=>select(r.id),'index-row '+(current.includes(r.id)?'in-play':''))
        row.append(el('span','index-number',[String(r.notebook.order).padStart(2,'0')]),el('span','index-bad'+(t(r.bad.name).length>=10?' long':''),[t(r.bad.name)]),el('span','',['→']),el('span','index-good',[t(r.good.name)]))
        return row
      })
      const heads=()=>el('div','notebook-index-head',[el('strong','stamp bad',[t('status.bad')]),el('strong','stamp good',[t('status.good')])])
      pages.append(el('section','book-page index-left',[el('h3','',[t(tab==='all'?'notebook.contents':'room.'+tab)]),heads(),...list(view.slice(0,split))]),
        el('section','book-page index-right',[heads(),...list(view.slice(split)),view[0]?button('notebook.next',()=>select(view[0].id),'page-nav'):el('p','',[t('notebook.empty')])]))
    }
    body.replaceChildren(...(tipArt?[tipArt]:[]),pages,side)
  }
  update()
  const dialog=modal(stage,'notebook.title',body,'notebook-modal')
  return dialog
}
