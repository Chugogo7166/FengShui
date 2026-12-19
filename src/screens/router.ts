import { el, icon, button } from './dom'
import { t } from '../i18n'

export type Route = 'title'|'category'|'levelList'|'level'|'community'|'editor'|'browse'|'workshop'|'ugcDetail'
export interface Screen { render(): HTMLElement; dispose?(): void }
export class Router {
  route: Route = 'title'
  current?: Screen
  constructor(readonly root: HTMLElement, private build: (route: Route) => Screen) {}
  go(route: Route) {
    closeDialogs()
    this.current?.dispose?.()
    this.route = route
    this.current = this.build(route)
    this.root.replaceChildren(this.current.render())
  }
}

export function closeDialogs() {
  document.querySelectorAll('dialog').forEach(dialog => dialog.close())
}
export function modal(stage: HTMLElement, title: string, content: HTMLElement, className = '', close?:()=>void) {
  const active = document.activeElement
  const dialog = el('dialog','modal '+className)
  const header = el('header','modal-heading',[el('h2','',[t(title),className==='pause'?el('span','seal',[t('game.seal')]):null]),icon('×','ui.close',()=>dialog.close())])
  dialog.setAttribute('aria-label',t(title))
  dialog.append(header,content)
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
