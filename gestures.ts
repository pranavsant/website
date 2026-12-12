import { Stroke, type City, type Kind, type Point } from './city'
import {
  draw,
  pick,
  beginPicking,
  endPicking,
  sampleStep,
  hide,
  renderer,
  rotate,
  magnify,
} from './scene'

type Settings = { city: City; tool: Kind; size: number }

export function attachGestures(
  settings: () => Settings,
  commit: (city: City, id?: string) => void,
  toast: (text: string) => void,
) {
  const canvas = renderer.domElement
  const pointers = new Map<number, Point>()
  let space = false,
    orbit = false,
    multi = false
  let stroke: Stroke | undefined
  let start: Point = [0, 0],
    last: Point = start
  let dragged = false,
    size = 0,
    pending = 0
  let rendered: City | undefined
  let lastHit: string | undefined

  function cancel() {
    if (pending) cancelAnimationFrame(pending)
    pending = 0
    if (rendered && rendered !== settings().city) draw(settings().city)
    rendered = stroke = undefined
    endPicking()
  }
  function clear() {
    cancel()
    pointers.clear()
    space = orbit = multi = false
    canvas.style.cursor = ''
  }
  function distance() {
    const [a, b] = pointers.values()
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  function trace(to: Point) {
    if (!stroke) return
    const dx = to[0] - last[0],
      dy = to[1] - last[1]
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / sampleStep()))
    for (let i = 1; i <= count; i++) {
      const hit = pick(
        last[0] + (dx * i) / count,
        last[1] + (dy * i) / count,
        stroke.tool,
        size,
      )
      if (hit) {
        stroke.stamp(hit.id, hit.point)
        lastHit = hit.id
      }
    }
    last = to
  }
  function preview() {
    pending = 0
    if (!stroke) return
    if (stroke.draft !== rendered) {
      draw(stroke.draft, lastHit)
      rendered = stroke.draft
    }
    pick(...last, stroke.tool, size, true)
  }
  function paint(to: Point) {
    if (!stroke) return
    if (stroke.tool === 'Bridge') {
      pick(...to, stroke.tool, size, true)
      return
    }
    if (!dragged) {
      if (Math.hypot(to[0] - start[0], to[1] - start[1]) < 4) return
      dragged = true
      trace(start)
    }
    trace(to)
    if (!pending) pending = requestAnimationFrame(preview)
  }
  function finish(to: Point) {
    if (!stroke) return
    if (pending) cancelAnimationFrame(pending)
    pending = 0
    const { tool } = stroke
    if (tool === 'Bridge') last = to
    else if (!dragged && Math.hypot(to[0] - start[0], to[1] - start[1]) >= 4)
      trace(start)
    trace(to)
    const { draft } = stroke
    stroke = rendered = undefined
    endPicking()
    if (draft !== settings().city) commit(draft, lastHit)
    else if (!dragged)
      toast(
        !lastHit
          ? 'Build closer to the island'
          : tool === 'Bridge'
            ? 'Tap a gap of 1–5 water tiles between shores'
            : tool === 'Water' || tool === 'Erase'
              ? 'Choose a built tile'
              : tool === 'Trees'
                ? 'Plant on open ground or water'
                : 'Maximum height',
      )
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 && e.button !== 2) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    hide()
    if (pointers.size > 1) {
      // A second finger turns even an in-progress stroke into a camera gesture.
      cancel()
      multi = true
      return
    }
    orbit = e.button === 2 || space
    if (orbit) {
      canvas.style.cursor = 'grabbing'
      return
    }
    const config = settings()
    size = config.size
    start = last = [e.clientX, e.clientY]
    lastHit = undefined
    dragged = false
    rendered = config.city
    stroke = new Stroke(config.city, config.tool, size)
    beginPicking()
    pick(...start, stroke.tool, size, true)
  }
  canvas.onpointermove = (e) => {
    const from = pointers.get(e.pointerId)
    if (!from) {
      if (!pointers.size && !space && e.pointerType !== 'touch') {
        const { tool, size } = settings()
        pick(e.clientX, e.clientY, tool, size, true)
      }
      return
    }
    const to: Point = [e.clientX, e.clientY]
    const before = pointers.size === 2 ? distance() : 0
    pointers.set(e.pointerId, to)
    if (multi || orbit) {
      if (multi && pointers.size !== 2) return
      document.body.classList.add('exploring')
      const factor = multi ? 0.5 : 1
      rotate((to[0] - from[0]) * factor, (to[1] - from[1]) * factor)
      if (before) magnify(distance() / before)
    } else paint(to)
  }
  canvas.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return
    if (!multi && !orbit) finish([e.clientX, e.clientY])
    if (!pointers.size) {
      multi = orbit = false
      canvas.style.cursor = space ? 'grab' : ''
    }
  }
  canvas.onpointercancel = clear
  canvas.onlostpointercapture = (e) => {
    if (pointers.has(e.pointerId)) clear()
  }
  canvas.onpointerleave = () => {
    if (!pointers.size) hide()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    if (pointers.size) return
    hide()
    document.body.classList.add('exploring')
    magnify(Math.exp(-e.deltaY * 0.001))
  }
  window.addEventListener('blur', clear)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && stroke) {
      clear()
      return
    }
    if (
      e.code === 'Space' &&
      !document.querySelector('dialog[open]') &&
      (canvas.matches(':hover') ||
        !document.activeElement?.matches('button,input'))
    ) {
      e.preventDefault()
      space = true
      if (!pointers.size) {
        hide()
        canvas.style.cursor = 'grab'
      }
    }
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      space = false
      if (!orbit) canvas.style.cursor = ''
    }
  })
  return clear
}
