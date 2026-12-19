export function pointerDrag(
  handle: HTMLElement,
  handlers: { start(event: PointerEvent): void; move(event: PointerEvent): void; end(event: PointerEvent, moved: boolean): void; cancel(): void },
  allowControls=false,
) {
  handle.addEventListener('pointerdown', down => {
    if (!down.isPrimary || down.button !== 0) return
    const control = down.target instanceof Element ? down.target.closest('button,input,select,textarea') : null
    if (!allowControls && control && control !== handle) return
    const target = handle
    const id = down.pointerId
    let moved = false
    target.setPointerCapture(id)
    handlers.start(down)
    const move = (event: PointerEvent) => {
      if(event.pointerId!==id)return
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
      clear()
      handlers.end(event,moved)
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
