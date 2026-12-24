import type { Box } from '../board/toss'
import { calm } from '../board/toss'
import { el } from '../screens/dom'

function show(host: HTMLElement, name: string, marks: HTMLElement[]) {
  if (calm()) return
  const node = el('div','ink-marks '+name,marks)
  node.setAttribute('aria-hidden','true')
  host.append(node)
  void Promise.allSettled(node.getAnimations({subtree:true}).map(animation => animation.finished)).then(() => node.remove())
}
/** Short pen strokes jump out from under a piece as it touches down. */
export function landing(host: HTMLElement, { x, y, w, h }: Box) {
  const corners = [[x,y,-135],[x+w,y,-45],[x,y+h,135],[x+w,y+h,45]]
  show(host,'landing',corners.flatMap(([left,top,angle]) => [-26,0,26].map(spread => {
    const stroke = el('i')
    stroke.style.cssText = `left:${left}px;top:${top}px;--a:${angle+spread}deg;--l:${spread ? 15 : 23}px`
    return stroke
  })))
}
/** Drawn banknotes flutter down over the plan when the wealth corner comes right. */
export function windfall(host: HTMLElement) {
  show(host,'windfall',Array.from({length:14},(_,i) => {
    const note = el('i')
    note.style.cssText = `left:${430+i*76+(i*37)%50}px;--d:${(i*7%14)*55}ms;--s:${i%2 ? -1 : 1};--t:${(i*53)%40-20}deg`
    return note
  }))
}
