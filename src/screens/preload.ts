const images=new Map<string,Promise<unknown>>()
const urls=(value:string)=>[...value.matchAll(/url\("([^"]+)"\)/g)].map(match=>match[1]).filter(url=>!url.startsWith('data:'))

/** Loads and decodes an image once. Failures resolve too: a missing picture must never block the game. */
function image(url:string) {
  const href=new URL(url,document.baseURI).href
  let loaded=images.get(href)
  if(!loaded){
    const node=new Image()
    node.src=href
    // Resolving with the node keeps it referenced, so the browser reuses it instead of reading the file again.
    loaded=node.decode().then(()=>node,()=>console.warn('Image unavailable: '+href))
    images.set(href,loaded)
  }
  return loaded
}
let fonts:Promise<unknown>|undefined
const loadFonts=()=>fonts??=Promise.allSettled([...document.fonts].map(font=>font.load()))

/** Every picture the attached node actually shows, including layout editor overrides. */
function shownImages(root:HTMLElement) {
  const found=new Set<string>()
  for(const node of [root,...root.querySelectorAll('*')])for(const pseudo of [null,'::before','::after']){
    const style=getComputedStyle(node,pseudo)
    for(const url of urls(style.backgroundImage+style.maskImage))found.add(url)
  }
  return found
}
const limit=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))

/** Resolves once an attached node can be shown complete, or after five seconds at most. */
export async function settled(node:HTMLElement,ready?:()=>Promise<unknown>|undefined) {
  // Layout overrides are applied by a mutation observer, which runs before this continues.
  await null
  await Promise.race([Promise.all([loadFonts(),ready?.(),...[...shownImages(node)].map(image)]),limit(5000)])
}

/** Every picture named in the stylesheets, so art added in CSS needs no list of its own. */
function stylesheetImages() {
  return [...document.styleSheets].flatMap(sheet=>{
    const base=sheet.href??document.baseURI
    const visit=(rules:CSSRuleList):string[]=>[...rules].flatMap(rule=>
      rule instanceof CSSStyleRule?urls(rule.cssText).map(url=>new URL(url,base).href):
      rule instanceof CSSGroupingRule?visit(rule.cssRules):[])
    try{return visit(sheet.cssRules)}catch{return []}
  })
}
/** Reads fonts, every picture and `others`, reporting how far along it is. Gives up waiting after eight seconds. */
export async function preload(pictures:string[],others:Promise<unknown>[],progress:(done:number)=>void) {
  const files=new Set([...pictures,...stylesheetImages()].map(url=>new URL(url,document.baseURI).href))
  const work=[loadFonts(),...others,...[...files].map(image)]
  let finished=0
  await Promise.race([Promise.all(work.map(item=>item.then(()=>progress(++finished/work.length)))),limit(8000)])
}
