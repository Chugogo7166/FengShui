import type { Furniture, Pose } from '../data/schemas'
import { el } from '../screens/dom'

const files=(found:Record<string,unknown>)=>Object.fromEntries(Object.entries(found).map(([path,url])=>[path.slice(path.lastIndexOf('/')+1,-4),String(url)]))
/** Finished art in assets/raw wins over the pieces cut from the mockups. */
const urls:Record<string,string>={
  ...files(import.meta.glob('../../assets/reference/*.png',{eager:true,query:'?url',import:'default'})),
  ...files(import.meta.glob('../../assets/raw/*.png',{eager:true,query:'?url',import:'default'})),
}
export const spriteUrl=(id:string)=>urls[id]??urls[id+'_r0']
export const spriteImages=Object.values(urls)

/** A piece of furniture as a page element, `unit` pixels a cell. */
export function furnitureNode(def:Furniture,r:Pose['r'],unit:number) {
  const w=def.cells[0].length*unit,h=def.cells.length*unit,flat=r%2===1
  const picture=el('img')
  picture.alt='';picture.draggable=false;picture.src=spriteUrl(def.sprite)??''
  Object.assign(picture.style,{width:w+'px',height:h+'px',left:((flat?h:w)-w)/2+'px',top:((flat?w:h)-h)/2+'px',rotate:r*90+'deg'})
  const node=el('span','furniture-art',[picture])
  Object.assign(node.style,{width:(flat?h:w)+'px',height:(flat?w:h)+'px'})
  return node
}
