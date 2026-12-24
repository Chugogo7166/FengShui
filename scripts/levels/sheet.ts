import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import sharp from 'sharp'
import type { Level } from '../../src/data/schemas'
import { furniture, levels, rules } from '../../src/data/loader'
import { solutionBoard } from '../../src/data/validation'
import { BoardIndex, initialBoard, type Board } from '../../src/engine/board'
import { evaluate } from '../../src/engine/checks'
import { edgeKey, edgeLine, openingEdges, rect, sides } from '../../src/engine/geometry'
import messages from '../../data/i18n/zh-Hant.json'

/** Draws every level's opening and reference solution side by side, to look over a whole chapter at once. */
const U = 26, text = messages as Record<string,string>
const sprites = new Map<string,string>()
for (const { sprite } of Object.values(furniture)) {
  const file = ['assets/raw/','assets/reference/'].map(folder => folder+sprite+'.png').find(existsSync)
  if (file) sprites.set(sprite,'data:image/png;base64,'+(await sharp(await readFile(file)).resize({ width: 120, height: 120, fit: 'inside' }).png().toBuffer()).toString('base64'))
}
function plan(level: Level, state: Board, x: number, y: number) {
  const board = new BoardIndex(level,state,furniture), { cols, rows } = level.grid, out: string[] = []
  const line = (points: readonly number[], colour: string, width: number) => { const [a,b,c,d] = points.map(value => value*U); out.push(`<path d="M${a} ${b}L${c} ${d}" stroke="${colour}" stroke-width="${width}"/>`) }
  for (const cell of rect(0,0,cols,rows)) {
    const key = cell.join(',')
    out.push(`<rect x="${cell[0]*U}" y="${cell[1]*U}" width="${U}" height="${U}" stroke="#ddd" fill="${!board.room(cell) ? '#d9cfc0' : board.beams.has(key) ? '#f4c4bd' : board.clearance.has(key) ? '#fbe6cd' : '#fff'}"/>`)
  }
  const drawn = new Set<string>()
  for (const [cx,cy] of rect(0,0,cols,rows)) for (const side of sides) {
    const edge = [cx,cy,side] as const, key = edgeKey([...edge])
    if (drawn.has(key) || !board.solid([...edge]) || !board.room([cx,cy])) continue
    drawn.add(key); line(edgeLine([...edge],1),'#33291f',4)
  }
  for (const opening of board.apertures) for (const edge of openingEdges(opening)) line(edgeLine(edge,1),opening.kind === 'window' ? '#36b7b0' : opening.kind === 'entry' ? '#d23b2f' : '#e59a4a',opening.kind === 'window' ? 5 : 3)
  for (const { def, pose } of [...board.items].sort((a,b) => Number(a.def.layer === 'overhead')-Number(b.def.layer === 'overhead'))) {
    const w = def.cells[0].length*U, h = def.cells.length*U, [across,down] = pose.r%2 ? [h,w] : [w,h], cx = pose.x*U+across/2, cy = pose.y*U+down/2
    out.push(`<image href="${sprites.get(def.sprite) ?? ''}" x="${cx-w/2}" y="${cy-h/2}" width="${w}" height="${h}" preserveAspectRatio="none" transform="rotate(${pose.r*90} ${cx} ${cy})" opacity="${def.layer === 'overhead' ? .75 : 1}"/>`)
  }
  return `<g transform="translate(${x} ${y})">${out.join('')}</g>`
}
const [from,to] = (process.argv.find(arg => /^\d+-\d+$/.test(arg)) ?? '1-10').split('-').map(Number)
const chosen = Object.values(levels).filter(level => level.id.startsWith('home-') && Number(level.id.slice(5)) >= from && Number(level.id.slice(5)) <= to)
const W = 760, H = 300, across = 2
const cells = chosen.map((level,i) => {
  const x = i%across*W+10, y = Math.floor(i/across)*H+34, start = initialBoard(level), results = evaluate(new BoardIndex(level,start,furniture),rules)
  const list = level.rules.map(id => `<tspan fill="${results[id].pass ? '#1f6f5f' : '#c0392b'}">${text['rule.'+id+'.label'] ?? id} </tspan>`).join('')
  const loose = level.tray.filter(item => !item.start).map(item => text['furniture.'+item.furniture]).join('、')
  return `<text x="${x}" y="${y-8}" font-size="17" font-family="Microsoft JhengHei">${level.id.slice(5)} ${text[level.title] ?? ''}　${list}<tspan fill="#777" font-size="13">${loose && '未放 '+loose}</tspan></text>`+plan(level,start,x,y)+plan(level,solutionBoard(level),x+370,y)
})
await mkdir('.audit/sheets',{ recursive: true })
const height = Math.ceil(chosen.length/across)*H+10
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W*across}" height="${height}"><rect width="100%" height="100%" fill="#fdf8ef"/>${cells.join('')}</svg>`)).png().toFile('.audit/sheets/'+from+'-'+to+'.png')
