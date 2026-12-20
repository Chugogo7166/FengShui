import { el, icon, button } from './dom'
import { t } from '../i18n'
import { layoutItem, layoutSurface } from '../layout/runtime'

export type Route = 'title'|'category'|'levelList'|'level'|'community'|'editor'|'browse'|'workshop'|'ugcDetail'
export interface Screen { render(): HTMLElement; dispose?(): void }
export const screenIds: Record<Route,string> = {title:'S01',category:'S02',levelList:'S03',level:'S04',community:'S10',browse:'S11',ugcDetail:'S12',workshop:'S13',editor:'S14'}
export class Router {
  route: Route = 'title'
  current?: Screen
  constructor(readonly root: HTMLElement, private build: (route: Route) => Screen) {}
  go(route: Route) {
    closeDialogs()
    this.current?.dispose?.()
    this.route = route
    this.current = this.build(route)
    this.root.replaceChildren(layoutSurface(screenIds[route],this.current.render()))
  }
}

export function closeDialogs() {
  document.querySelectorAll('dialog').forEach(dialog => dialog.close())
}
const modalIds: Record<string,string> = {
  'notebook.title':'S05','pause.title':'S06','pause.howto':'S07','menu.howto':'S07',
  'menu.settings':'S08','menu.credits':'S09','result.title':'S04.review','result.complete':'S04.complete',
}
export function modal(stage: HTMLElement, title: string, content: HTMLElement, className = '', close?:()=>void) {
  const active = document.activeElement
  const id = modalIds[title] ?? title
  const dialog = layoutSurface(id,el('dialog','modal '+className))
  const closeButton = layoutItem(id+'.close',icon('×','ui.close',()=>dialog.close()))
  const header = layoutItem(id+'.heading',el('header','modal-heading',[el('h2','',[t(title),className==='pause'?el('span','seal',[t('game.seal')]):null]),closeButton]))
  dialog.setAttribute('aria-label',t(title))
  dialog.append(header,layoutItem(content.dataset.layoutId ?? id+'.content',content))
  stage.append(dialog)
  dialog.addEventListener('close',()=>{ dialog.remove(); if (active instanceof HTMLElement && active.isConnected) active.focus(); close?.() },{once:true})
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return
    const bounds=dialog.getBoundingClientRect()
    if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close()
  })
  dialog.showModal()
  return dialog
}
export function confirmation(stage: HTMLElement, type: 'quit'|'reset'|'title'|'delete'|'unpublish', action: ()=>void) {
  const safe = button(type==='quit'?'confirm.continue':'ui.cancel',()=>dialog.close(),'primary')
  safe.autofocus = true
  const accept = button('confirm.'+type+'.action',()=>{dialog.close(); action()},'danger')
  const content = el('div','confirm-content',[el('p','',[t('confirm.'+type+'.body')]),el('footer','dialog-actions',[accept,safe])])
  const dialog = modal(stage,'confirm.'+type+'.title',content,'confirm')
  safe.focus()
  return dialog
}

export function unpublishConfirmation(stage: HTMLElement, removeLocal:()=>void, removePublished:()=>void) {
  const keep=button('confirm.delete.local',()=>{dialog.close();removeLocal()},'danger')
  const all=button('confirm.unpublish.action',()=>{dialog.close();removePublished()},'danger')
  const cancel=button('ui.cancel',()=>dialog.close(),'primary')
  const content=el('div','',[el('p','',[t('confirm.unpublish.body')]),el('footer','dialog-actions',[keep,all,cancel])])
  const dialog=modal(stage,'confirm.unpublish.title',content,'confirm')
  cancel.focus()
  return dialog
}
