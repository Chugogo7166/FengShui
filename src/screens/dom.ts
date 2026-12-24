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

const glyphs = {
  close: 'M5 6Q16 17 28 28M28 5Q17 17 5 28',
  next: 'M2 17Q20 15.500 39 17M29 8L40 17L28 26',
  prev: 'M41 17Q22 15.500 4 17M14 8L3 17L15 26',
  check: 'M5 18L14 28Q22 14 33 5',
  spark: 'M23 3L28 12M12 13L20 19M4 27L15 28',
}
/** Small hand-drawn marks, coloured by the text around them. */
export function glyph(name: keyof typeof glyphs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg','svg')
  node.setAttribute('viewBox',name === 'next' || name === 'prev' ? '0 0 44 34' : '0 0 34 34')
  node.setAttribute('class','glyph glyph-' + name)
  node.setAttribute('aria-hidden','true')
  const path = document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d',glyphs[name])
  node.append(path)
  return node
}
/** A letter is stored in lines; on paper it runs on, with spaces only where the words need them. */
export const letterText = (key: string) => t(key).replace(/([\w.,!?'’])\|/g,'$1 ').replaceAll('|','')
/** Text where [square brackets] mark the words painted over with a highlighter. */
export function highlighted(text: string) {
  return text.split(/(\[[^\]]*\])/).filter(Boolean).map(part => part.startsWith('[') ? el('mark','pen',[part.slice(1,-1)]) : part)
}
/** Redraws `host` and hands the keyboard focus to the control that took over from the focused one, or else to the first that matches `next`. */
export function keepFocus(host: HTMLElement, draw: () => void, next?: string) {
  const focused = document.activeElement, name = (node: Element) => node.getAttribute('aria-label') ?? node.textContent
  const held = focused && host.contains(focused) ? name(focused) : undefined
  draw()
  if (held === undefined) return
  const controls = [...host.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
  ;(controls.find(control => name(control) === held) ?? controls.find(control => next && control.matches(next)))?.focus({ preventScroll: true })
}
export function stamp(good: boolean, className = '') {
  return el('strong','stamp ' + (good ? 'good ' : 'bad ') + className,[t(good ? 'status.good' : 'status.bad')])
}
