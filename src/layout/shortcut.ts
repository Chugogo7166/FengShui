import { t } from '../i18n'
import { button } from '../screens/dom'

export function mountLayoutShortcut(stage: HTMLElement, entry: () => string) {
  const positionKey = 'fengshui.layoutShortcutPosition'
  let drag: { pointerId: number; x: number; y: number; left: number; top: number } | undefined
  let dragged = false
  const open = button('layout.open', () => location.assign(entry()), 'layout-open')
  open.popover = 'manual'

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

  function keepOnTop() {
    // A modal makes everything outside it inert, including other top-layer elements.
    const host = [...stage.querySelectorAll('dialog[open]')].at(-1) ?? document.body
    if (open.parentElement === host && open.matches(':popover-open')) return
    if (open.matches(':popover-open')) open.hidePopover()
    host.append(open)
    open.showPopover()
  }
  keepOnTop()
  new MutationObserver(records => {
    if (records.some(record => record.target === stage || record.target instanceof HTMLDialogElement)) keepOnTop()
  }).observe(stage, { childList: true, attributes: true, attributeFilter: ['open'], subtree: true })
  document.addEventListener('fullscreenchange', keepOnTop)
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
