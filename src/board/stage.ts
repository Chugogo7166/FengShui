export const WIDTH = 1920
export const HEIGHT = 1080
export const CELL = 68
export function mountStage(stage: HTMLElement) {
  const update = () => {
    // The root's client size is the screen the page actually gets. On phones, innerWidth grows to
    // whatever the page overflows to, which would scale the stage past the screen's edges.
    const root = document.documentElement
    const scale = Math.min(root.clientWidth/WIDTH,root.clientHeight/HEIGHT)
    stage.style.setProperty('--scale',String(scale))
    stage.dispatchEvent(new Event('stage-resize'))
  }
  window.addEventListener('resize',update)
  update()
}
export function toLogical(stage: HTMLElement, event: Pick<MouseEvent,'clientX' | 'clientY'>): [number,number] {
  const rect = stage.getBoundingClientRect()
  return [(event.clientX-rect.left)*WIDTH/rect.width,(event.clientY-rect.top)*HEIGHT/rect.height]
}
