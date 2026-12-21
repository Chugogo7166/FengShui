import { Assets, type Spritesheet, type Texture } from 'pixi.js'

type Manifest = { scales:Record<string,{atlases:string[];backgrounds:Record<string,string>}> }
const variants=new Map<number,Promise<Record<string,Texture>>>()
export function boardAssets(scale:number) {
  const resolution = scale>1 ? 2 : 1
  let loaded=variants.get(resolution)
  if(!loaded){
    const prefix=new URL(import.meta.env.BASE_URL+'art/',document.baseURI).href
    loaded=(async()=>{
      try{
        const source=await fetch(prefix+'manifest.json')
        if(!source.ok)return {}
        const manifest:Manifest=await source.json()
        // Art ships at 1× only; a sharper set, if one is ever built, is used above 1080p.
        const variant=manifest.scales[String(resolution)]??manifest.scales['1']
        if(!variant)return {}
        if(variant.backgrounds.bg_desk)
          document.documentElement.style.setProperty('--desk-art','url("'+prefix+variant.backgrounds.bg_desk+'")')
        const atlases=await Promise.all(variant.atlases.map(file=>Assets.load<Spritesheet>(prefix+file)))
        const textures:Record<string,Texture>=Object.assign({},...atlases.map(sheet=>sheet.textures))
        for(const texture of Object.values(textures)) {
          texture.source.autoGenerateMipmaps=true
          texture.source.updateMipmaps()
        }
        return textures
      }catch{return {}}
    })()
    variants.set(resolution,loaded)
  }
  return loaded
}
