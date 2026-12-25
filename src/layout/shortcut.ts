import { t } from '../i18n'
import { button, el } from '../screens/dom'

/** The developers' own buttons, in one small stack that can be dragged out of the way. */
export function mountDevTools(stage: HTMLElement, entry: () => string, cheat: () => void) {
  const positionKey = 'fengshui.layoutShortcutPosition'
  let drag: { pointerId: number; x: number; y: number; left: number; top: number } | undefined
  let dragged = false
  const layout = button('layout.open', () => location.assign(entry()), 'layout-open')
  const cheats = button('cheat.open', cheat, 'cheat-open')
  const open = el('div', 'dev-tools', [layout, cheats])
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
    if (event.button !== 0 || drag || !(event.target instanceof HTMLButtonElement)) return
    const { left, top } = open.getBoundingClientRect()
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left, top }
    dragged = false
    // By the button that was pressed, so that a press without a drag is still a click on it.
    event.target.setPointerCapture(event.pointerId)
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
    if (open.style.left) {
      place(open.offsetLeft, open.offsetTop)
      return
    }
    open.style.removeProperty('top')
    const toolbar = stage.querySelector('.screen-root > :not(.screen-leaving) .top-tools:not(.editor-playing > .top-tools)')
    if (!toolbar) return
    const shortcuts = open.getBoundingClientRect()
    const tools = toolbar.getBoundingClientRect()
    if (shortcuts.left < tools.right && shortcuts.right > tools.left && shortcuts.top < tools.bottom && shortcuts.bottom > tools.top) {
      const limit = document.documentElement.clientHeight - shortcuts.height
      open.style.top = `${Math.max(shortcuts.top, Math.min(tools.bottom + 6, limit))}px`
    }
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
    if (records.some(({target}) => target === stage || target instanceof Element && target.matches('dialog, .screen-root, .screen-root > *, .top-tools'))) {
      keepOnTop()
      keepOnScreen()
    }
  }).observe(stage, { childList: true, attributes: true, attributeFilter: ['open'], subtree: true })
  document.addEventListener('fullscreenchange', keepOnTop)
  const savedPosition = sessionStorage.getItem(positionKey)
  if (savedPosition) {
    const [left, top] = savedPosition.split(',').map(Number)
    if (Number.isFinite(left) && Number.isFinite(top)) place(left, top)
  }
  window.addEventListener('resize', keepOnScreen)
  new ResizeObserver(keepOnScreen).observe(open)
  stage.addEventListener('locale-changed', () => {
    layout.textContent = t('layout.open')
    cheats.textContent = t('cheat.open')
    keepOnScreen()
  })
}
