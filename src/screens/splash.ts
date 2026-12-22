import { t } from '../i18n'
import { el } from './dom'

/** The opening view: the game's name and a progress bar while everything is read from disk. */
export function splash() {
  const bar=el('progress')
  bar.value=0
  bar.setAttribute('aria-label',t('ui.loading'))
  return {
    node:el('main','splash',[el('h1','title-ink',[t('game.title'),el('span','seal',[t('game.seal')])]),bar]),
    progress:(done:number)=>{bar.value=done},
  }
}
