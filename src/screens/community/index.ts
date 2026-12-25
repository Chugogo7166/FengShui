import './community.css'
import boardArt from '../../../assets/ui/community.webp'
import { levelPicture } from '../../board/picture'
import { drafts, findDraft, removeDraft, type Draft } from '../../editor/drafts'
import { unpack } from '../../editor/code'
import { pending, publishDialog, takeDown } from '../../editor/publish'
import { editor, setDraft, type CommunityNavigation } from '../../editor/screen'
import { furniture, rules } from '../../data/loader'
import type { Level } from '../../data/schemas'
import { chores } from '../../engine/edit'
import { t } from '../../i18n'
import { layoutItem } from '../../layout/runtime'
import { steam } from '../../platform/steam'
import { coinPrize, hideLevel, progress, showHidden } from '../../state/progress'
import { button, buttonText, el, glyph, keepFocus, letterText, position } from '../dom'
import { LevelScreen } from '../level'
import { back, howto, purse, settings } from '../menu'
import { confirmation, modal, unpublishConfirmation, type Screen } from '../router'
import { toys } from '../toys'
import { paid, pin, source, unpaid, wanted, type Post, type Sort } from './source'

export const editorScreen = editor
export const communityImages = [boardArt]
const views = ['all','saved','mine'] as const
type View = typeof views[number]
const cardsPerBoard = 6
/** Whether nothing on the editor's publishing list is still open. */
const finished = (draft: Draft) => Object.values(chores(draft.level,furniture,rules)).every(Boolean)
/** How much there is to think about: every tip counts, and every two pieces count as one more. */
function difficulty(level: Level) {
  const weight = level.rules.length + level.tray.length / 2
  return weight < 6 ? 'easy' : weight < 10 ? 'medium' : 'hard'
}
/** Where the player left the board; coming back from a level returns there. */
const place: { view: View; sort: Sort; text: string; page: number } = { view: 'all', sort: 'newest', text: '', page: 0 }

/** With `start` the board opens straight on that level, and `ready` is called with it. */
export function communityScreen(nav: CommunityNavigation, start?: { post: Post; ready(game: LevelScreen): void }): Screen {
  const root = layoutItem('S10.background',el('main','board-screen'))
  root.style.backgroundImage = 'url(' + boardArt + ')'
  const wall = layoutItem('S10.board',el('section','pin-board')), menu = layoutItem('S10.menu',el('nav','board-menu'))
  const status = el('p','board-status'), bar = el('header','board-filters'), cardsHost = el('div','pin-cards'), footer = el('footer','board-pages')
  wall.append(bar,cardsHost,footer)
  status.setAttribute('role','status')
  const say = (key: string) => { status.textContent = key && t(key) }
  let game: LevelScreen | undefined, serial = 0, chosen = 0, gone = false
  let leave = () => {}

  const picture = (level: Level, width: number, height: number) => levelPicture(level,{ width: width * 2, height: height * 2, pad: 16 }).canvas
  function show(view: View) { place.view = view; place.page = 0; refresh() }
  function refresh() {
    keepFocus(menu,() => menu.replaceChildren(...views.map(view => {
      const tab = button('community.view.' + view,() => show(view),'board-tab' + (view === place.view ? ' active' : ''))
      if (view === place.view) tab.setAttribute('aria-current','page')
      return tab
    }),button('community.create',() => { setDraft(undefined); nav.go('editor') },'board-create'),button('community.enterCode',enterCode,'board-code')))
    drawFilters()
    void fill()
  }
  async function fill() {
    const request = ++serial, own = place.view === 'mine'
    say('community.loading')
    let cards: HTMLElement[] = [], total = 0, partial = false
    try {
      if (own) {
        const list = drafts()
        total = list.length
        cards = list.slice(place.page * cardsPerBoard,(place.page + 1) * cardsPerBoard).map(draftCard)
      } else {
        // The Workshop answers fifty at a time; the board shows six of them.
        const first = place.page * cardsPerBoard, page = Math.floor(first / source.perPage)
        const parts = await Promise.all([page,...((first + cardsPerBoard - 1) / source.perPage >= page + 1 ? [page + 1] : [])]
          .map(page => source.list({ text: place.text, sort: place.sort, saved: place.view === 'saved', page: page + 1 })))
        total = parts[0].total
        partial = parts.some(part => part.partial)
        cards = parts.flatMap(part => part.posts).slice(first - page * source.perPage,first - page * source.perPage + cardsPerBoard).filter(wanted).map(postCard)
      }
      if (request !== serial || gone) return
      say(partial ? 'community.error' : '')
    } catch {
      if (request !== serial || gone) return
      say('community.error')
    }
    const pages = Math.max(1,Math.ceil(total / cardsPerBoard))
    if (place.page >= pages) { place.page = pages - 1; void fill(); return }
    const turn = (step: number, key: string) => {
      const control = buttonText('',() => { place.page += step; void fill() },'board-turn')
      control.setAttribute('aria-label',t(key)); control.append(glyph(step > 0 ? 'next' : 'prev'))
      control.disabled = place.page + step < 0 || place.page + step >= pages
      return control
    }
    cardsHost.classList.toggle('own',own)
    const at = cardsHost.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined
    cardsHost.replaceChildren(...(cards.length ? cards : [emptyNote()]))
    if (at) (cards.find(card => card.dataset.id === at) ?? cardsHost.querySelector('button'))?.focus()
    keepFocus(footer,() => footer.replaceChildren(...(pages > 1 ? [turn(-1,'notebook.prev'),el('span','',[place.page + 1 + ' / ' + pages]),turn(1,'notebook.next')] : []),
      ...(progress.hidden.length && !own ? [button('community.showHidden',() => { showHidden(); void fill() },'board-hidden',{ n: progress.hidden.length })] : [])),'.board-turn')
  }
  function emptyNote() {
    const own = place.view === 'mine'
    return el('article','pin-card empty-note',[el('p','',[t(own ? 'community.noDrafts' : place.view === 'saved' ? 'community.noSaved' : 'community.empty')]),
      ...(own ? [button('community.create',() => { setDraft(undefined); nav.go('editor') })] : [])])
  }
  function drawFilters() {
    bar.hidden = place.view === 'mine'
    let typing: number | undefined
    const search = el('input')
    search.type = 'search'; search.value = place.text; search.placeholder = t('community.search')
    search.setAttribute('aria-label',search.placeholder)
    search.oninput = () => {
      window.clearTimeout(typing)
      typing = window.setTimeout(() => { place.text = search.value.trim(); place.page = 0; void fill() },260)
    }
    keepFocus(bar,() => bar.replaceChildren(search,...(['newest','popular','plays'] as const).map(sort => {
      const control = button('community.' + sort,() => { place.sort = sort; place.page = 0; drawFilters(); void fill() },sort === place.sort ? 'active' : '')
      control.setAttribute('aria-pressed',String(sort === place.sort))
      return control
    })))
  }
  function pinned(id: string, title: string, note: string, open: () => void, face: Node, ...marks: Node[]) {
    const card = buttonText('',open,'pin-card')
    card.dataset.id = id
    card.append(el('i','pin'),el('span','pin-picture',[face]),el('strong',title.length > 10 ? 'long' : '',[title]),el('small','',[note]),...marks)
    card.setAttribute('aria-label',title + ' ' + note)
    return card
  }
  function face(post: Post) {
    if (post.level) return picture(post.level,320,190)
    const image = el('img')
    if (post.thumb && /^https:\/\/\S+$/i.test(post.thumb)) image.src = post.thumb
    image.alt = ''
    return image
  }
  const postCard = (post: Post) => pinned(post.id,post.title,[post.author || t('editor.someone'),...(post.level ? [t('community.ruleCount',{ n: post.level.rules.length })] : []),t('community.playCount',{ n: post.plays })].join(' · '),() => details(post),face(post),
    ...(unpaid(post) ? [] : [el('b','pin-coins' + (paid(post) ? ' paid' : ''),[el('i'),paid(post) ? t('community.got') : t('community.prize',{ n: coinPrize })])]),
    ...(post.level ? [levelMark(post.level)] : []))
  const levelMark = (level: Level) => el('em','pin-level ' + difficulty(level),[t('community.level.' + difficulty(level))])
  const draftCard = (draft: Draft) => pinned(draft.id,draft.title,t(draft.steamPublished ? 'community.published' : draft.published ? 'community.shared' : finished(draft) ? 'community.ready' : 'community.unfinished'),
    () => draftDetails(draft),picture(draft.level,320,190))

  function sheet(title: string, author: string, level: Level | undefined, about: string, art: Node, actions: Node[], reward: Node | null = null) {
    const brief = level?.brief
    return modal(nav.stage,'community.details',el('div','post-sheet',[
      el('figure','publish-picture',[art]),
      el('section','',[el('h3','marker pen',[title]),el('p','post-author',[t('community.by',{ name: author || t('editor.someone') })]),
        ...(brief ? [el('blockquote','',[letterText(brief.text),el('cite','',['— ' + t(brief.client)])])] : []),
        about ? el('p','post-about',[about]) : null,
        level ? el('p','post-size',[levelMark(level),t('community.size',{ pieces: level.tray.length, rules: level.rules.length })]) : null,
        reward,
        el('footer','post-actions',actions)]),
    ]),'post')
  }
  function details(post: Post) {
    const dialog = sheet(post.title,post.author,post.level,post.description,post.level ? picture(post.level,310,230) : face(post),[
      button('community.play',() => { dialog.close(); void play(post) },'primary'),
      button(post.saved ? 'community.unsave' : 'community.save',() => { dialog.close(); void source.save(post,!post.saved).catch(() => say('community.error')).then(fill) }),
      ...(source.visit && !post.removable ? [button('community.steam',() => { void source.visit?.(post).catch(() => say('community.error')) })] : []),
      ...(post.removable && source.remove ? [button('community.takeDown',() => { dialog.close(); source.remove?.(post); void fill() },'danger')]
        : post.mine ? [] : [button('community.hide',() => { dialog.close(); hideLevel(post.id); void fill() })]),
    ],post.mine ? null : el('p','post-prize',[el('i'),t(unpaid(post) ?? (paid(post) ? 'community.prizeTaken' : 'community.prizeAbout'),{ n: coinPrize })]))
  }
  function draftDetails(draft: Draft) {
    // This sheet may have been opened before Steam answered an upload, so every action starts from what is stored by then.
    const latest = async () => {
      while (pending(draft.id)) { say('community.loading'); await pending(draft.id)?.turn.catch(() => {}); say('') }
      return findDraft(draft.id)
    }
    const hide = async (remove = false) => {
      say('community.loading')
      const hidden = await takeDown(draft.id,remove).catch(() => false)
      void fill()
      say(hidden ? 'community.unpublished' : 'community.error')
    }
    const forget = () => { removeDraft(draft.id); void fill() }
    const discard = async () => {
      dialog.close()
      const { steamId, steamPublished } = await latest() ?? {}
      if (gone) return
      // An item whose first upload broke off is on Steam as well; only one that was hidden can be left there without asking.
      if (steamId && steamPublished !== false) unpublishConfirmation(nav.stage,forget,() => { void hide(true) })
      else forget()
    }
    const dialog = sheet(draft.title,draft.author,draft.level,draft.description,picture(draft.level,310,230),[
      button('community.open',() => { dialog.close(); setDraft(findDraft(draft.id) ?? draft); nav.go('editor') },'primary'),
      ...(finished(draft) ? [button(draft.published ? 'community.steamUpdate' : 'editor.publish',() => { dialog.close(); publishDialog(nav,findDraft(draft.id) ?? draft,() => { void fill() }) })] : []),
      ...(draft.steamPublished ? [button('community.steamHide',() => { dialog.close(); void hide() })] : []),
      button('community.delete',() => confirmation(nav.stage,'delete',() => { void discard() }),'danger'),
    ])
  }
  async function play(post: Post) {
    const turn = ++chosen
    say('community.loading')
    try {
      const level = await source.fetch(post)
      if (gone || turn !== chosen) return
      if (!level) { say('community.download'); return }
      say('')
      source.started(post)
      leave = () => { source.left(post); leave = () => {} }
      const exit = () => nav.go('community')
      game = new LevelScreen(nav.stage,level,{ name: post.title, list: exit, title: () => nav.go('title'), quit: nav.quit,
        howto: () => howto(nav.stage), settings: () => settings(nav.stage), community: { id: post.id, author: post.author, unpaid: unpaid(post,level) } })
      root.replaceChildren(el('div','trial',[game.render()]))
    } catch { if (turn === chosen) say('community.invalid') }
  }
  function enterCode() {
    const input = el('textarea','level-code'), problem = el('p','publish-status')
    // The code that would replace a level already on the board, and the version it would replace. Pinning it a second time does so.
    let offered: { text: string; known?: string } | undefined, turn = 0
    // Whatever goes into the box last counts: a file still being read or a code still being checked gives way to it.
    input.oninput = () => { turn++ }
    input.setAttribute('aria-label',t('editor.code')); input.placeholder = t('community.codeHint')
    problem.setAttribute('role','status')
    const file = el('input')
    file.type = 'file'; file.accept = '.json,.txt'; file.hidden = true
    file.onchange = async () => {
      const chosen = file.files?.[0], asked = ++turn
      offered = undefined
      input.value = problem.textContent = ''
      try {
        const text = await chosen?.text() ?? ''
        if (asked === turn) input.value = text
      } catch { if (asked === turn) problem.textContent = t('community.unreadable') }
    }
    const pinUp = button('community.pinUp',async () => {
      pinUp.disabled = true
      problem.textContent = t('community.checking')
      try {
        const text = input.value, asked = turn, parcel = await unpack(text)
        // Closing the dialog, or putting another code in, while this one was being read calls it off.
        if (!dialog.open || asked !== turn) { problem.textContent = ''; return }
        const { post, problem: snag, known } = pin(parcel,offered?.text === text ? offered.known : undefined)
        if (snag) { offered = snag === 'older' ? { text, known } : undefined; problem.textContent = t('community.' + snag); return }
        dialog.close(); show('all'); details(post)
      } catch { problem.textContent = t('community.invalid') } finally { pinUp.disabled = false }
    },'primary')
    const dialog = modal(nav.stage,'community.enterCode',el('div','code-entry',[el('p','',[t('community.codeAbout')]),input,file,problem,el('footer','dialog-actions',[
      button('community.fromFile',() => file.click()),
      pinUp,
    ])]),'code-modal')
    input.focus()
  }
  return {
    render() {
      root.append(...toys(['boardDog','boardCat']),layoutItem('S10.back',position(back(() => nav.go('title')),66,48,190,74)),position(purse('S10.purse'),277,45),
        layoutItem('S10.heading',el('h1','board-title',[t('community.title'),el('i','seal-art')])),menu,wall,status)
      refresh()
      if (start) void play(start.post).then(() => { if (game) start.ready(game) })
      return root
    },
    dispose() { gone = true; game?.dispose(); leave() },
  }
}
