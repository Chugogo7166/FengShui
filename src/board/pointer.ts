import type { Point } from '../data/schemas'

/** The arrow keys, in tiles. */
export const arrows: Record<string,Point> = { ArrowLeft: [-1,0], ArrowUp: [0,-1], ArrowDown: [0,1], ArrowRight: [1,0] }
/** Presses a drag has already taken, so a handle inside another handle keeps its own. */
const taken = new WeakSet<Event>()
export function pointerDrag(
  handle: HTMLElement,
  handlers: { start(event: PointerEvent): void; move(event: PointerEvent): void; end(event: PointerEvent, moved: boolean, velocity: [number,number]): void; cancel(): void },
  allowControls=false,
) {
  handle.addEventListener('pointerdown', down => {
    if (!down.isPrimary || down.button !== 0 || taken.has(down)) return
    const control = down.target instanceof Element ? down.target.closest('button,input,select,textarea') : null
    if (!allowControls && control && control !== handle) return
    taken.add(down)
    const target = handle
    const id = down.pointerId
    let moved = false
    // Recent positions; their spread is the speed of a throw, in client pixels per millisecond.
    let trail = [{ x: down.clientX, y: down.clientY, t: down.timeStamp }]
    const speed = (up: PointerEvent): [number,number] => {
      const last = trail[trail.length-1]
      if (up.clientX !== last.x || up.clientY !== last.y) trail.push({ x: up.clientX, y: up.clientY, t: up.timeStamp })
      const recent = trail.filter(p => up.timeStamp - p.t < 90)
      if (!recent.length) return [0,0]
      // Browsers merge quick moves, so a flick may leave a single recent point; measure it from the one before.
      const from = recent.length > 1 ? recent[0] : trail[trail.length-2], to = trail[trail.length-1]
      if (!from) return [0,0]
      const time = Math.max(16,up.timeStamp - from.t)
      return [(to.x-from.x)/time,(to.y-from.y)/time]
    }
    target.setPointerCapture(id)
    handlers.start(down)
    // A dialog opened from the keyboard while something is in hand calls the drag off.
    const covered = () => Boolean(document.querySelector('dialog[open]')) && !target.closest('dialog')
    const move = (event: PointerEvent) => {
      if(event.pointerId!==id)return
      if(covered()){cancel(event);return}
      trail = [...trail.slice(-11),{ x: event.clientX, y: event.clientY, t: event.timeStamp }]
      moved ||= Math.hypot(event.clientX-down.clientX,event.clientY-down.clientY)>4
      if(moved)handlers.move(event)
    }
    const clear = () => {
      target.removeEventListener('pointermove',move)
      target.removeEventListener('pointerup',up)
      target.removeEventListener('lostpointercapture',cancel)
      target.removeEventListener('pointercancel',cancel)
    }
    const up = (event: PointerEvent) => {
      if(event.pointerId!==id)return
      if(covered()){cancel(event);return}
      clear()
      if (!moved && Math.hypot(event.clientX-down.clientX,event.clientY-down.clientY) > 4) { moved = true; handlers.move(event) }
      handlers.end(event,moved,speed(event))
      if(moved) {
        const suppress = (event: MouseEvent) => { event.preventDefault(); event.stopImmediatePropagation() }
        target.addEventListener('click',suppress,{capture:true,once:true})
        window.setTimeout(()=>target.removeEventListener('click',suppress,true),0)
      }
    }
    const cancel = (event: PointerEvent) => {
      if(event.pointerId!==id)return
      clear()
      handlers.cancel()
    }
    target.addEventListener('pointermove',move)
    target.addEventListener('pointerup',up)
    target.addEventListener('lostpointercapture',cancel)
    target.addEventListener('pointercancel',cancel)
  })
}
