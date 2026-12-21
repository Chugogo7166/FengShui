import { describe, expect, it } from 'vitest'
import { distribute, encloses, fromCorners, isFitted, normalizeAngle, previewFit, zoomAround } from '../src/layout/editing'

const box = (x:number, width:number) => ({ x, y:0, width, height:10 })

describe('layout editing helpers', () => {
  it('spreads boxes with equal gaps inside their span', () => {
    expect(distribute([box(0,10),box(15,20),box(90,10)],'x')).toEqual([0,40,90])
  })
  it('lays boxes out with a fixed gap from the first one', () => {
    expect(distribute([box(5,10),box(100,20),box(300,10)],'x',8)).toEqual([5,23,51])
  })
  it('selects only boxes fully inside a marquee', () => {
    const area = fromCorners(100,100,0,0)
    expect(area).toEqual({ x:0, y:0, width:100, height:100 })
    expect(encloses(area,{ x:10, y:10, width:20, height:20 })).toBe(true)
    expect(encloses(area,{ x:90, y:10, width:20, height:20 })).toBe(false)
  })
  it('keeps the point under the pointer while zooming', () => {
    const view = zoomAround({ zoom:1, x:0, y:0 },2,100,50)
    expect(view).toEqual({ zoom:2, x:-100, y:-50 })
    expect(100*view.zoom+view.x).toBe(100)
    expect(zoomAround(view,100,0,0).zoom).toBe(8)
    expect(isFitted({ zoom:1, x:0.2, y:0 })).toBe(true)
  })
  it('normalizes and snaps rotation', () => {
    expect(normalizeAngle(190)).toBe(-170)
    expect(normalizeAngle(-181)).toBe(179)
    expect(normalizeAngle(22,15)).toBe(15)
    expect(normalizeAngle(23,15)).toBe(30)
  })
})

describe('resolution preview', () => {
  it('lays a 4K screen out at its physical size and scales it into the viewport', () => {
    expect(previewFit([3840,2160],960,1)).toEqual({ width:3840, height:2160, scale:.25 })
    expect(previewFit([3840,2160],960,2)).toEqual({ width:1920, height:1080, scale:.5 })
  })
  it('lets a scaled-down screen zoom past the usual limit', () => {
    expect(zoomAround({ zoom:1, x:0, y:0 },100,0,0,16).zoom).toBe(16)
  })
})
