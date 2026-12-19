import traditional from '../../data/i18n/zh-Hant.json'
import simplified from '../../data/i18n/zh-Hans.json'
import english from '../../data/i18n/en.json'
import { preferences } from '../state/progress'

const dictionaries: Record<string,Record<string,string>> = { 'zh-Hant': traditional, 'zh-Hans': simplified, en: english }
export const fonts = { 'zh-Hant': 'Chen, serif', 'zh-Hans': 'Chen, serif', en: 'Patrick, Chen, serif' }
export function t(key: string, params: Record<string,string|number> = {}) {
  const template = dictionaries[preferences.language][key] ?? dictionaries['zh-Hant'][key] ?? key
  return template.replace(/\{(\w+)\}/g, (token,name: string) => String(params[name] ?? token))
}
export function applyLocale() {
  document.documentElement.lang = preferences.language
  document.documentElement.style.setProperty('--hand',fonts[preferences.language])
  document.documentElement.style.setProperty('--type-scale',String(preferences.textSize))
  document.title = t('game.title')
}
