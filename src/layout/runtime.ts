import defaults from './layout.json'
import { layoutSchema, type Layout, type Placement } from './schema'

let layout = layoutSchema.parse(defaults)
let drafts: Record<string, string> = {}
const editedProperties = ['translate','rotate','scale','opacity','width','height','z-index','background-image','background-size','background-repeat']
const original = new WeakMap<HTMLElement, Array<{name:string;value:string;priority:string}>>()
const pendingAssets = new Set<string>()
let root: HTMLElement

export function layoutItem<T extends HTMLElement>(id: string, node: T): T {
  node.dataset.layoutId = id
  return node
}

export function layoutSurface<T extends HTMLElement>(id: string, node: T): T {
  node.dataset.layoutSurface = id
  return node
}

function assetUrl(name: string) {
  return drafts[name] ?? new URL(import.meta.env.BASE_URL + 'layout-art/' + name, document.baseURI).href
}

export const layoutImages = () => [...Object.values(layout.elements), ...Object.values(layout.decorations).flat()]
  .flatMap(value => value.image ? [assetUrl(value.image)] : [])

function place(node: HTMLElement, value: Placement) {
  node.style.translate = `${value.x}px ${value.y}px`
  if (value.width != null) node.style.width = value.width + 'px'
  if (value.height != null) node.style.height = value.height + 'px'
  if (value.order != null) node.style.zIndex = String(value.order)
  if (value.rotation) node.style.rotate = value.rotation + 'deg'
  const scale = (value.scale ?? 100) / 100
  if (value.scale != null || value.flipX || value.flipY)
    node.style.scale = `${value.flipX ? -scale : scale} ${value.flipY ? -scale : scale}`
  if (value.opacity != null) node.style.opacity = String(value.opacity / 100)
  if (value.image) {
    node.style.setProperty('background-image', `url("${assetUrl(value.image)}")`, 'important')
    node.style.setProperty('background-size', '100% 100%', 'important')
    node.style.setProperty('background-repeat', 'no-repeat', 'important')
  }
}

function refresh() {
  for (const node of root.querySelectorAll<HTMLElement>('[data-layout-id]')) {
    const value = layout.elements[node.dataset.layoutId!]
    const before=original.get(node)
    if (!before && !value) continue
    if (!before) original.set(node,editedProperties.map(name=>({
      name,value:node.style.getPropertyValue(name),priority:node.style.getPropertyPriority(name),
    })))
    else {
      for(const {name,value,priority} of before)node.style.setProperty(name,value,priority)
      if(!value)original.delete(node)
    }
    if (value) place(node, value)
  }
  for (const surface of root.querySelectorAll<HTMLElement>('[data-layout-surface]')) {
    const decorations = layout.decorations[surface.dataset.layoutSurface!] ?? []
    const layer = surface.querySelector<HTMLElement>(':scope > .layout-decorations')
    if (!layer && !decorations.length) continue
    const target = layer ?? document.createElement('div')
    if (!layer) { target.className = 'layout-decorations'; surface.append(target) }
    const signature = JSON.stringify(decorations)
    if (target.dataset.signature === signature && !decorations.some(item => pendingAssets.has(item.image))) continue
    target.dataset.signature = signature
    target.replaceChildren(...decorations.map(item => {
      const node = document.createElement('div')
      node.dataset.layoutDecoration = item.id
      place(node, item)
      return node
    }))
  }
  pendingAssets.clear()
}

export function observeLayout(stage: HTMLElement) {
  root = stage
  new MutationObserver(records => {
    if (records.some(record => !(record.target instanceof Element && record.target.closest('.layout-decorations')))) refresh()
  }).observe(stage, { childList: true, subtree: true })
}

export function previewLayout(next: Layout, assets: Record<string, string>) {
  for (const [name, value] of Object.entries(assets)) if (drafts[name] !== value) pendingAssets.add(name)
  drafts = assets
  layout = next
  refresh()
}
