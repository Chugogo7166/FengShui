import { t } from '../i18n'

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', content: (Node | string | null | undefined)[] = []): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  for (const piece of content) if (piece != null) node.append(piece)
  return node
}
export const label = (key: string, params?: Record<string,string|number>) => t(key,params)
export function button(key: string, action: () => void, className = '', params?: Record<string,string|number>) {
  return buttonText(t(key,params),action,className)
}
export function buttonText(text: string, action: () => void, className = '') {
  const node = el('button',className,[text])
  node.type = 'button'
  node.onclick = action
  return node
}
export function icon(symbol: string, key: string, action: () => void) {
  const node = buttonText(symbol,action,'icon')
  node.setAttribute('aria-label',t(key))
  node.title = t(key)
  return node
}
export function position(node: HTMLElement, x: number, y: number, w?:number, h?:number) {
  Object.assign(node.style,{ left: x+'px', top: y+'px', ...(w == null ? {} : { width:w+'px' }), ...(h == null ? {} : {height:h+'px'}) })
  return node
}
