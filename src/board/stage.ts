export const WIDTH = 1920
export const HEIGHT = 1080
export const CELL = 68
export function mountStage(stage: HTMLElement) {
  const update = () => {
    const scale = Math.min(window.innerWidth/WIDTH,window.innerHeight/HEIGHT)
    stage.style.setProperty('--scale',String(scale))
    stage.dispatchEvent(new Event('stage-resize'))
  }
  window.addEventListener('resize',update)
  update()
}
export function toLogical(stage: HTMLElement, event: MouseEvent): [number,number] {
  const rect = stage.getBoundingClientRect()
  return [(event.clientX-rect.left)*WIDTH/rect.width,(event.clientY-rect.top)*HEIGHT/rect.height]
}
