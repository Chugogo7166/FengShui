import type { Rule } from '../../data/schemas'
import { t } from '../../i18n'
import { button, buttonText, el, glyph, keepFocus, position, stamp } from '../dom'
import { modal } from '../router'
import { pointerDrag } from '../../board/pointer'
import { toLogical } from '../../board/stage'
import type { Velocity } from '../../board/toss'
import { layoutItem } from '../../layout/runtime'
import { preferences, savePreferences } from '../../state/progress'
import { diagramStyle, drawPane } from './diagrams'

/** Entries on one spread of the contents. */
const spread=18
const tabs=['entryway','living','bedroom','kitchen','bathroom','study']
const pictures:Record<string,string>={'kit-01':'water-fire'}
const text=(rule:Rule,field:string)=>t('rule.'+rule.id+'.'+field)
/** What a rule is called when broken. Several share a name in the rule table; next to each other they also carry the word on their tip. */
export function badName(rule:Rule,among:Rule[]) {
  const name=text(rule,'bad')
  return among.some(other=>other.id!==rule.id&&text(other,'bad')===name)?name+'・'+text(rule,'label'):name
}
/** The yellow note: the same card on the notebook page and on the desk. */
export function noteCard(rule:Rule) {
  const pane=(good:boolean)=>el('figure','note-pane',[
    drawPane(rule,good),
    el('figcaption',good?'good':'bad',[stamp(good),el('span','',[text(rule,good?'good_caption':'bad_caption')])]),
  ])
  const arrow=el('span','note-arrow',[glyph('next')])
  return el('article','note-card '+diagramStyle(rule),[
    el('header','note-title',[pictures[rule.id]?el('i','note-picture '+pictures[rule.id]):null,el('h3','',[text(rule,'bad')])]),
    el('div','note-panes',[pane(false),arrow,pane(true)]),
    el('p','note-tip',[el('mark','pen',[text(rule,'tip')])]),
  ])
}
export type PinPlace={ x:number; y:number; velocity:Velocity }
/** `pin` puts a note on the desk; without a desk there is nothing to peel off the page. */
export function notebook(stage:HTMLElement, rules:Rule[], current:string[], start:string|undefined,
  pin:((id:string,place?:PinPlace)=>void)|undefined, focus:(id?:string)=>void, initialTab='all') {
  const order=[...rules].sort((a,b)=>a.order-b.order)
  let chosen=start
  let sheet=0
  let tab=tabs.includes(initialTab)?initialTab:'all'
  const body=el('div','book-content')
  const select=(id?:string)=>{chosen=id;focus(id);update()}
  // The tip strip stays lit above the book; its copy turns the pages.
  const tipStrip=()=>{
    const strip=stage.querySelector('.level-screen .tips')?.cloneNode(true)
    if(!(strip instanceof HTMLElement))return
    delete strip.dataset.layoutId
    strip.removeAttribute('style')
    strip.classList.add('book-tip-strip')
    strip.querySelectorAll('button').forEach((control,i)=>{
      control.classList.toggle('marked',Boolean(chosen)&&current[i]===chosen)
      control.onclick=()=>select(current[i])
    })
    return strip
  }
  const lines=(text:string)=>text.split('|').map(text=>el('p','',[text]))
  const turner=(next:boolean,action:()=>void)=>{
    const control=buttonText('',action,'page-nav '+(next?'next':'prev'))
    control.append(...(next?[t('notebook.next'),glyph('next')]:[glyph('prev'),t('notebook.prev')]))
    return control
  }
  const update=()=>keepFocus(body,draw,'.note-peel,.page-nav,.index-row')
  const draw=()=>{
    const rule=order.find(r=>r.id===chosen)
    if(rule&&!preferences.seen.includes(rule.id)){preferences.seen.push(rule.id);savePreferences()}
    body.dataset.layoutRule=rule?.id??''
    body.dataset.layoutTab=tab
    const view=tab==='all'?order:order.filter(r=>r.room===tab)
    const side=layoutItem('S05.tabs',el('nav','book-tabs',[button('notebook.index',()=>{tab='all';sheet=0;select()},'tab '+(tab==='all'&&!rule?'active':''))]))
    for(const id of tabs){
      const control=button(id==='living'?'notebook.room.living':'room.'+id,()=>{tab=id;sheet=0;select()},'tab '+(id===(rule?.room??tab)?'active':''))
      if(order.some(r=>r.room===id&&current.includes(r.id)&&!preferences.seen.includes(r.id))){control.append(el('i','new-dot'));control.title=t('notebook.unread')}
      side.append(control)
    }
    const pages=layoutItem('S05.pages',el('div','book-spread'))
    if(rule){
      const place=order.indexOf(rule)
      const holder=el('div','page-note',[noteCard(rule)])
      if(pin){
        const peel=layoutItem('S05.pin',button('notebook.pin',()=>{dialog.close();pin(rule.id)},'note-peel'))
        peel.title=t('notebook.dragOut')
        holder.append(peel)
        dragOut(holder,rule,pin)
      }
      const prev=turner(false,()=>select(order[place-1].id)),next=turner(true,()=>select(order[place+1].id))
      prev.disabled=place===0
      next.disabled=place===order.length-1
      pages.append(
        el('section','book-page note-page',[el('h3','',[t('notebook.title'),el('i','seal-art')]),holder,
          el('p','note-source',[el('b','',[t('notebook.concept')]),text(rule,'concept')]),el('p','note-subtitle',lines(text(rule,'subtitle'))),prev]),
        el('section','book-page lesson',[
          el('h3','',[el('span','',[t('notebook.omen')])]),
          el('div','omens',[
            el('span','bad',[el('b','pen',[stamp(false),el('span','',[text(rule,'bad_omen')])]),el('small','',[text(rule,'bad')])]),
            glyph('next'),
            el('span','good',[el('b','pen',[stamp(true),el('span','',[text(rule,'good_omen')])]),el('small','',[text(rule,'good')])]),
          ]),
          ...(['where','why','how'] as const).map((key,i)=>el('div','question '+key,[
            el('h4','',[el('i','',[String(i+1)]),el('span','pen',[t('notebook.'+key)])]),...lines(text(rule,key)),
          ])),
          el('p','master pen',[el('b','',[t('notebook.master')]),el('span','',[text(rule,'master')])]),
          next,
        ]))
    } else {
      const from=sheet*spread,shown=view.slice(from,from+spread),split=spread/2
      const list=(part:Rule[])=>part.map(r=>{
        const row=buttonText('',()=>select(r.id),'index-row'+(current.includes(r.id)?' current':''))
        if(current.includes(r.id))row.title=t('notebook.current')
        row.append(el('span','index-number',[String(r.order).padStart(2,'0')]),el('span','index-bad',[badName(r,view)]),glyph('next'),el('span','index-good',[text(r,'good')]))
        return row
      })
      const key=()=>el('small','index-key',[el('i','new-dot'),t('notebook.keyUnread'),el('i','index-flag'),t('notebook.keyCurrent')])
      const heads=()=>el('div','index-head',[stamp(false),stamp(true)])
      pages.append(el('section','book-page index',[el('h3','',[t(tab==='all'?'notebook.contents':tab==='living'?'notebook.room.living':'room.'+tab)]),heads(),...list(shown.slice(0,split)),
        ...(sheet?[turner(false,()=>{sheet--;update()})]:[])]),
        el('section','book-page index',[el('h3','',[key()]),...(shown.length>split?[heads(),...list(shown.slice(split))]:[]),
          ...(view.length>spread?[el('span','index-sheet',[sheet+1+' / '+Math.ceil(view.length/spread)])]:[]),
          ...(from+spread<view.length?[turner(true,()=>{sheet++;update()})]:[])]))
    }
    const strip=tipStrip()
    body.replaceChildren(...(strip?[strip]:[]),pages,side)
  }
  /** Lifts the note off the page: the book fades so the whole desk is there to drop it on. */
  function dragOut(holder:HTMLElement,rule:Rule,pin:(id:string,place?:PinPlace)=>void) {
    let ghost:HTMLElement|undefined,grab:[number,number]=[0,0],home:DOMRect|undefined
    const put=(event:PointerEvent)=>{
      const [x,y]=toLogical(stage,event),box=dialog.getBoundingClientRect(),origin=stage.getBoundingClientRect(),scale=origin.width/1920
      if(ghost)position(ghost,x-grab[0]-(box.left-origin.left)/scale,y-grab[1]-(box.top-origin.top)/scale)
      return [x-grab[0],y-grab[1]] as const
    }
    const stop=()=>{ghost?.remove();ghost=undefined;dialog.classList.remove('peeking')}
    pointerDrag(holder,{
      start:event=>{
        home=holder.getBoundingClientRect()
        // The note on the desk is three quarters of its size on the page.
        const scale=stage.getBoundingClientRect().width/1920
        grab=[(event.clientX-home.left)/scale*.75,(event.clientY-home.top)/scale*.75]
      },
      move:event=>{
        if(!ghost){ghost=el('div','memo lifted',[noteCard(rule)]);dialog.append(ghost);dialog.classList.add('peeking')}
        put(event)
      },
      end:(event,moved,velocity)=>{
        if(!moved||!ghost)return
        const [x,y]=put(event)
        stop()
        const moveAway=home&&(event.clientX<home.left||event.clientX>home.right||event.clientY<home.top||event.clientY>home.bottom)
        if(!moveAway)return
        const scale=stage.getBoundingClientRect().width/1920
        dialog.close()
        pin(rule.id,{x,y,velocity:[velocity[0]/scale,velocity[1]/scale]})
      },
      cancel:stop,
    })
  }
  update()
  const dialog=modal(stage,'notebook.title',body,'notebook-modal')
  return dialog
}
