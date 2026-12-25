import { Assets, type Spritesheet, type Texture } from 'pixi.js'

type Manifest = { scales:Record<string,{atlases:string[]}> }
let loaded:Promise<Record<string,Texture>>|undefined
export const boardAssets=()=>loaded??=load()

async function load():Promise<Record<string,Texture>> {
  const prefix=new URL(import.meta.env.BASE_URL+'art/',document.baseURI).href
  try{
    const source=await fetch(prefix+'manifest.json')
    if(!source.ok)return {}
    const manifest:Manifest=await source.json()
    const atlases=await Promise.all(manifest.scales['1'].atlases.map(file=>Assets.load<Spritesheet>(prefix+file)))
    const textures:Record<string,Texture>=Object.assign({},...atlases.map(sheet=>sheet.textures))
    for(const texture of Object.values(textures)) {
      texture.source.autoGenerateMipmaps=true
      texture.source.updateMipmaps()
    }
    return textures
  }catch{return {}}
}
