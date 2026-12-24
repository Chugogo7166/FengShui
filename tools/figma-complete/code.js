// Draws the S04 commission-complete frames on a new page. Layer names are the element IDs the game uses.
// Positions match src/layout/runtime.css; existing pages are never touched.
const art = {
  'result.paper': ['complete-paper.png', 328, 242, 1235, 789],
  'result.confetti': ['complete-confetti.png', 421, 31, 887, 192],
  'result.catTop': ['complete-cat-top.png', 624, 30, 613, 246],
  'result.dog': ['complete-dog.png', 167, 494, 231, 286],
  'result.catRight': ['complete-cat-right.png', 1501, 424, 223, 376],
  'result.stamp': ['complete-stamp.png', 1211, 362, 138, 138],
  // The game shows one of these two as `result.prize`.
  charm: ['complete-charm.png', 776, 592, 113, 152],
  coins: ['complete-coins.png', 764, 594, 136, 148],
}
const button = 'complete-button.png', primary = 'complete-button-primary.png', label = 'complete-label.png'
const required = Object.values(art).map(item => item[0]).concat(button, primary, label)
// Each frame matches one preview scenario of the layout editor, so it can be overlaid there.
const states = [
  { name: 'S04 委託完成－有下一關', next: true, prize: 'charm', gain: '+1', held: '持有 4 → 5', reward: '首次通關獎勵' },
  { name: 'S04 委託完成－無下一關', next: false, prize: 'charm', gain: '+1', held: '持有 99 → 100', reward: '首次通關獎勵' },
  { name: 'S04 委託完成－再次通關', next: true, prize: 'charm', gain: '已經領過', held: '持有 5', reward: '再次通關' },
  { name: 'S04 委託完成－社群關卡', next: false, prize: 'coins', gain: '+100', held: '持有 360 → 460', reward: '首次通關獎勵' },
]
const notes = [
  '元件 ID｜文字 key｜什麼時候顯示｜按下去會怎樣',
  '_ref.S04｜無｜只供參考，不匯出；遊戲會顯示真正的關卡畫面加深色遮罩｜無',
  'result.paper（底圖）、result.confetti、result.stamp｜無｜一定顯示｜無',
  'result.catTop、result.dog、result.catRight｜無｜一定顯示｜無',
  'result.level｜result.levelCaption｜一定顯示，類別、編號和關名由遊戲填入｜無',
  'result.title｜result.complete｜一定顯示｜無',
  'result.reward｜result.rewardFirst／result.rewardAgain｜第一次通關／再次通關｜無',
  'result.prize｜無｜一定顯示；官方關卡是玉珮，社群關卡是銅錢｜無',
  'result.gain、result.held｜result.gain、result.held｜一定顯示；再次通關改成 result.already、result.heldSame｜無',
  'result.mainMenu｜pause.titleReturn｜一定顯示｜開啟返回主選單確認',
  'result.restart｜pause.reset｜一定顯示｜開啟重新開始確認',
  'result.next｜result.next｜有下一關才顯示；沒有時其餘按鈕置中｜進入下一關',
  'S04.complete.close｜ui.close｜一定顯示，共用彈窗關閉鈕｜關閉並回到盤面',
].join('\n\n')

const hex = value => ({ r: parseInt(value.slice(1, 3), 16) / 255, g: parseInt(value.slice(3, 5), 16) / 255, b: parseInt(value.slice(5, 7), 16) / 255 })
const paint = (value, opacity = 1) => [{ type: 'SOLID', color: hex(value), opacity }]

async function handFont() {
  const fonts = await figma.listAvailableFontsAsync()
  const found = fonts.find(font => /ChenYuluoyan|辰宇落雁/i.test(font.fontName.family))
  const name = found ? found.fontName : { family: 'Inter', style: 'Regular' }
  await figma.loadFontAsync(name)
  return { name, fallback: !found }
}

async function build(images) {
  const missing = required.filter(name => !images[name])
  if (missing.length) return '還缺這些圖：\n' + missing.join('\n')
  const hashes = {}
  for (const name of Object.keys(images)) hashes[name] = figma.createImage(images[name]).hash
  const backdrop = Object.keys(images).find(name => /^S04/i.test(name))
  const font = await handFont()
  // The free plan caps the number of pages; past it, draw to the right of what is already on this page.
  let page = figma.currentPage, left = 0, fresh = true
  try {
    page = figma.createPage()
    page.name = 'S04 委託完成'
    await figma.setCurrentPageAsync(page)
  } catch (error) {
    page = figma.currentPage
    fresh = false
    left = page.children.reduce((edge, node) => Math.max(edge, node.x + node.width + 200), 0)
  }
  const made = []

  const picture = (parent, name, file, x, y, width, height, exported = true) => {
    const node = figma.createRectangle()
    node.name = name
    node.resize(width, height)
    node.fills = [{ type: 'IMAGE', scaleMode: 'FILL', imageHash: hashes[file] }]
    if (exported) node.exportSettings = [{ format: 'PNG', suffix: '', constraint: { type: 'SCALE', value: 1 } }]
    parent.appendChild(node)
    node.x = x; node.y = y
    return node
  }
  const text = (parent, name, value, x, y, width, height, size, color) => {
    const node = figma.createText()
    node.name = name
    node.fontName = font.name
    node.fontSize = size
    node.characters = value
    node.fills = paint(color)
    node.textAlignHorizontal = 'CENTER'
    node.textAlignVertical = 'CENTER'
    node.textAutoResize = 'NONE'
    node.resize(width, height)
    parent.appendChild(node)
    node.x = x; node.y = y
    return node
  }
  const line = (parent, name, x, y, width, height) => {
    const node = figma.createRectangle()
    node.name = name
    node.resize(width, height)
    node.fills = paint('#a58a6d')
    parent.appendChild(node)
    node.x = x; node.y = y
  }
  // A frame groups artwork and its text layer under one element ID.
  const holder = (parent, name, x, y, width, height) => {
    const node = figma.createFrame()
    node.name = name
    node.resize(width, height)
    node.fills = []
    node.clipsContent = false
    parent.appendChild(node)
    node.x = x; node.y = y
    return node
  }

  states.forEach((state, index) => {
    const frame = holder(page, state.name, left + index % 3 * 2070, Math.floor(index / 3) * 1230, 1920, 1080)
    made.push(frame)
    frame.exportSettings = [{ format: 'PNG', suffix: '', constraint: { type: 'SCALE', value: 1 } }]
    frame.clipsContent = true
    frame.fills = paint('#fadcc5')
    if (backdrop) picture(frame, '_ref.S04', backdrop, 0, 0, 1920, 1080, false).locked = true
    const shade = figma.createRectangle()
    shade.name = '_ref.shade'
    shade.resize(1920, 1080)
    shade.fills = paint('#521a00', 0.58)
    frame.appendChild(shade)
    shade.locked = true

    for (const id of ['result.paper', 'result.confetti', 'result.catTop', 'result.dog', 'result.catRight']) picture(frame, id, ...art[id])
    text(frame, 'result.level', '居家委託 05 · 明鏡安放', 700, 324, 520, 46, 40, '#674730')
    line(frame, '_line.left', 618, 346, 118, 2)
    line(frame, '_line.right', 1184, 346, 118, 2)
    text(frame, 'result.title', '委託完成', 660, 380, 600, 102, 97, '#372c24')
    picture(frame, 'result.stamp', ...art['result.stamp'])

    const reward = holder(frame, 'result.reward', 833, 509, 255, 46)
    picture(reward, 'result.reward.art', label, 0, 0, 255, 46)
    text(reward, 'result.reward.text', state.reward, 0, 0, 255, 46, 40, '#53301d')

    picture(frame, 'result.prize', ...art[state.prize])
    text(frame, 'result.gain', state.gain, 923, 606, 240, 57, 52, state.prize === 'coins' ? '#b0480f' : '#b3261e')
    text(frame, 'result.held', state.held, 908, 688, 270, 42, 38, '#674730')

    const controls = [['result.mainMenu', '返回主選單'], ['result.restart', '重新開始']].concat(state.next ? [['result.next', '下一關']] : [])
    const total = controls.length * 280 + (controls.length - 1) * 42
    controls.forEach(([id, value], at) => {
      const control = holder(frame, id, 960 - total / 2 + at * 322, 819, 280, 90)
      picture(control, id + '.art', id === 'result.next' ? primary : button, 0, 0, 280, 90)
      text(control, id + '.text', value, id === 'result.next' ? 20 : 0, 0, id === 'result.next' ? 196 : 280, 90, 43, '#372c24')
    })
    text(frame, 'S04.complete.close', '×', 1384, 290, 62, 62, 48, '#372c24')
  })

  const note = text(page, '交付註記', notes, left + 4140, 1230, 1100, 1080, 24, '#372c24')
  note.textAlignHorizontal = 'LEFT'
  note.textAlignVertical = 'TOP'
  note.textAutoResize = 'HEIGHT'
  figma.viewport.scrollAndZoomIntoView(made.concat(note))
  return '完成。' + (fresh ? '新分頁「S04 委託完成」' : '分頁數已達上限，目前這一頁的右側') + '有 4 張畫框和 1 份交付註記。' +
    (font.fallback ? '\n找不到辰宇落雁體，文字先用 Inter；安裝字型並重開 Figma 後可再建一次。' : '')
}

figma.showUI(__html__, { width: 380, height: 300 })
figma.ui.onmessage = async message => {
  try { figma.ui.postMessage(await build(message.images)) }
  catch (error) { figma.ui.postMessage('建立失敗：' + error.message) }
}
