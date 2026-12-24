export type WorkshopItem = { id:string; title:string; description:string; author:string; mine:boolean; plays:number; thumb?:string; subscribed:boolean }
export type WorkshopList = { items:WorkshopItem[]; total:number }
export type Publication = { id:string; agreement:boolean; published:boolean }
export interface DesktopBridge {
  info(): { language:string; steam:boolean } | null
  read(key:string):string|null
  write(key:string,value:string):boolean
  quit():void
  achievement(key:string):void
  workshop<T>(operation:string,data?:object):Promise<T>
}
declare global { interface Window { fengShuiDesktop?:DesktopBridge } }
export const desktop=typeof window==='undefined'?undefined:window.fengShuiDesktop
const info=desktop?.info()
export const desktopLanguage=info?.language
export const steam=info?.steam&&desktop?desktop.workshop.bind(desktop):undefined
