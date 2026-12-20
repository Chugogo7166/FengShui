import { t } from '../i18n'
import { button } from '../screens/dom'

export function mountLayoutShortcut(stage: HTMLElement) {
  const positionKey = 'fengshui.layoutShortcutPosition'
  let drag: { pointerId: number; x: number; y: number; left: number; top: number } | undefined
  let dragged = false
  const open = button('layout.open', () => location.assign('?layout'), 'layout-open')

  open.addEventListener('click', event => {
    if (dragged && event.detail !== 0) event.stopImmediatePropagation()
  }, { capture: true })

  function place(left: number, top: number) {
    const { width, height } = open.getBoundingClientRect()
    open.style.right = 'auto'
    open.style.left = `${Math.max(0, Math.min(left, window.innerWidth - width))}px`
    open.style.top = `${Math.max(0, Math.min(top, window.innerHeight - height))}px`
  }

  open.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return
    const { left, top } = open.getBoundingClientRect()
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left, top }
    dragged = false
    open.setPointerCapture(event.pointerId)
  })
  open.addEventListener('pointermove', event => {
    if (drag?.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!dragged && Math.hypot(dx, dy) < 5) return
    dragged = true
    place(drag.left + dx, drag.top + dy)
  })
  open.addEventListener('lostpointercapture', event => {
    if (drag?.pointerId !== event.pointerId) return
    drag = undefined
    if (dragged) sessionStorage.setItem(positionKey, `${open.offsetLeft},${open.offsetTop}`)
  })

  function keepOnScreen() {
    if (open.style.left) place(open.offsetLeft, open.offsetTop)
  }

  document.body.append(open)
  const savedPosition = sessionStorage.getItem(positionKey)
  if (savedPosition) {
    const [left, top] = savedPosition.split(',').map(Number)
    if (Number.isFinite(left) && Number.isFinite(top)) place(left, top)
  }
  window.addEventListener('resize', keepOnScreen)
  stage.addEventListener('locale-changed', () => {
    open.textContent = t('layout.open')
    keepOnScreen()
  })
}
