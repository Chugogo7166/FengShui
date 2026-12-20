import { desktop, desktopLanguage } from './steam'

export interface Platform {
  read(key: string): string | null
  write(key: string, value: string): boolean
  language(): string
  quit(): void
  achievement?(key:string):void
}

export const localPlatform: Platform = {
  read(key) {
    try { return localStorage.getItem('fengshui:' + key) } catch { return null }
  },
  write(key,value) {
    try { localStorage.setItem('fengshui:' + key,value); return true } catch { return false }
  },
  language: () => navigator.language,
  quit: () => window.close(),
}

const bridge=desktop
const preview=import.meta.env.DEV&&typeof window!=='undefined'&&new URLSearchParams(window.location.search).has('layout-preview')
const memory=new Map<string,string>()
export const platform:Platform = preview ? {
  read:key=>memory.get(key)??null,write:(key,value)=>{memory.set(key,value);return true},
  language:()=>navigator.language,quit:()=>{},
} : bridge ? {
  read:key=>bridge.read(key), write:(key,value)=>bridge.write(key,value),
  language:()=>desktopLanguage??navigator.language, quit:()=>bridge.quit(),
  achievement:key=>bridge.achievement(key),
} : localPlatform

