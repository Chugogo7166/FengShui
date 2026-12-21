import { t } from '../i18n'

// 16×16 line icons drawn with the current text colour. Each entry is a list of SVG path commands.
const paths = {
  alignLeft: ['M2 1v14', 'M5 4h8v3H5z', 'M5 9h5v3H5z'],
  alignCenterX: ['M8 1v14', 'M3 4h10v3H3z', 'M5 9h6v3H5z'],
  alignRight: ['M14 1v14', 'M3 4h8v3H3z', 'M6 9h5v3H6z'],
  alignTop: ['M1 2h14', 'M4 5v8h3V5z', 'M9 5v5h3V5z'],
  alignCenterY: ['M1 8h14', 'M4 3v10h3V3z', 'M9 5v6h3V5z'],
  alignBottom: ['M1 14h14', 'M4 3v8h3V3z', 'M9 6v5h3V6z'],
  spaceX: ['M1 1v14', 'M15 1v14', 'M6 4h4v8H6z'],
  spaceY: ['M1 1h14', 'M1 15h14', 'M4 6h8v4H4z'],
  matchWidth: ['M2 5h12v6H2z', 'M4 8h8', 'M10 6.5 12 8l-2 1.5', 'M6 6.5 4 8l2 1.5'],
  matchHeight: ['M5 2h6v12H5z', 'M8 4v8', 'M6.5 10 8 12l1.5-2', 'M6.5 6 8 4l1.5 2'],
  matchSize: ['M2 2h12v12H2z', 'M5 5l6 6', 'M8 11h3V8', 'M8 5H5v3'],
  imageRatio: ['M2 3h12v10H2z', 'M2 11l4-4 3 3 2-2 3 3', 'M10.5 6.5h.01'],
  bringFront: ['M5 5h9v9H5z', 'M2 11V2h9', 'M9.5 7.5v4', 'M7.5 9.5h4'],
  bringForward: ['M3 3h7v7H3z', 'M6 13h7V6'],
  sendBackward: ['M6 6h7v7H6z', 'M3 10V3h7'],
  sendBack: ['M2 2h9v9H2z', 'M5 14h9V5', 'M4.5 6.5h4'],
  left: ['M13 8H3', 'M7 4 3 8l4 4'],
  right: ['M3 8h10', 'M9 4l4 4-4 4'],
  up: ['M8 13V3', 'M4 7l4-4 4 4'],
  down: ['M8 3v10', 'M4 9l4 4 4-4'],
  eye: ['M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z', 'M8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  eyeOff: ['M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z', 'M2 14 14 2'],
  solo: ['M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2z', 'M8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  link: ['M6.5 9.5l3-3', 'M7 4.5l1.2-1.2a2.5 2.5 0 0 1 3.5 3.5L10.5 8', 'M9 11.5l-1.2 1.2a2.5 2.5 0 0 1-3.5-3.5L5.5 8'],
  unlink: ['M7 4.5l1.2-1.2a2.5 2.5 0 0 1 3.5 3.5L10.5 8', 'M9 11.5l-1.2 1.2a2.5 2.5 0 0 1-3.5-3.5L5.5 8', 'M2 2l12 12'],
  flipX: ['M8 1v14', 'M6 4 2 12h4z', 'M10 4l4 8h-4z'],
  flipY: ['M1 8h14', 'M4 6l8-4v4z', 'M4 10l8 4v-4z'],
  zoomIn: ['M7 2a5 5 0 1 0 0 10A5 5 0 0 0 7 2z', 'M14 14l-3.5-3.5', 'M7 5v4', 'M5 7h4'],
  zoomOut: ['M7 2a5 5 0 1 0 0 10A5 5 0 0 0 7 2z', 'M14 14l-3.5-3.5', 'M5 7h4'],
  frame: ['M2 5V2h3', 'M11 2h3v3', 'M14 11v3h-3', 'M5 14H2v-3', 'M6 6h4v4H6z'],
  fit: ['M2 5V2h3', 'M11 2h3v3', 'M14 11v3h-3', 'M5 14H2v-3'],
  image: ['M2 3h12v10H2z', 'M2 11l4-4 3 3 2-2 3 3'],
} as const
export type IconName = keyof typeof paths

export function svgIcon(name: IconName) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('layout-svg')
  for (const d of paths[name]) {
    const path = document.createElementNS(ns, 'path')
    path.setAttribute('d', d)
    svg.append(path)
  }
  return svg
}

/** Icon-only button whose accessible name and tooltip come from a string key, with an optional shortcut hint. */
export function tool(key: string, name: IconName, action: () => void, shortcut = '') {
  const node = document.createElement('button')
  node.type = 'button'
  node.className = 'layout-tool'
  node.onclick = action
  node.append(svgIcon(name))
  node.setAttribute('aria-label', t(key))
  node.title = shortcut ? `${t(key)} (${shortcut})` : t(key)
  if (shortcut) node.setAttribute('aria-keyshortcuts', shortcut)
  return node
}
