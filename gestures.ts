import { world } from './motion'
import { Neighborhood, fillHouse } from './neighborhood'
import {
  edit,
  levelLimits,
  Stroke,
  type City,
  type Kind,
  type Point,
} from './city'
import {
  draw,
  showLevel,
  showRoadTip,
  pick,
  beginPicking,
  endPicking,
  sampleStep,
  hide,
  renderer,
  rotate,
  magnify,
} from './scene'

type Settings = { city: City; tool: Kind | 'Hand'; size: number }
type Mode = 'idle' | 'waiting' | 'painting' | 'rotate' | 'multi'

export function attachGestures(
  settings: () => Settings,
  commit: (city: City, id?: string) => void,
  toast: (text: string) => void,
) {
  const canvas = renderer.domElement
  const indicator = document.getElementById('hold')!
  const guide = document.getElementById('build-guide')!
  const pointers = new Map<number, Point>()
  let mode: Mode = 'idle'
  let space = false,
    slop = 5,
    holdTimer = 0
  let stroke: Stroke | Neighborhood | undefined
  let start: Point = [0, 0],
    last: Point = start
  let size = 0,
    pending = 0
  let rendered: City | undefined
  let lastHit: string | undefined
  let pressed: ReturnType<typeof pick>

  function setMode(next: Mode) {
    mode = next
    const paused = mode === 'rotate' || mode === 'multi'
    world.setPaused(paused, performance.now())
  }
  function stopHold() {
    window.clearTimeout(holdTimer)
    indicator.className = ''
    guide.hidden = true
  }
  function release() {
    stopHold()
    if (pending) cancelAnimationFrame(pending)
    pending = 0
    rendered = stroke = undefined
    endPicking()
  }
  function cancel() {
    if (rendered && rendered !== settings().city) draw(settings().city)
    release()
  }
  function clear() {
    cancel()
    pointers.clear()
    setMode('idle')
    space = false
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
        false,
        mode === 'painting',
      )
      if (hit) {
        if (stroke instanceof Neighborhood) {
          stroke.extend(hit.point, to === start ? pressed?.spot : undefined)
          lastHit = stroke.lastBuilt
        } else {
          stroke.stamp(hit.id, hit.point)
          lastHit = hit.id
        }
      }
    }
    last = to
  }
  function preview() {
    pending = 0
    if (!stroke) return
    if (stroke.draft !== rendered) {
      draw(
        stroke.draft,
        lastHit,
        stroke.tool === 'Land' ||
          stroke.tool === 'Water' ||
          stroke instanceof Neighborhood,
      )
      rendered = stroke.draft
    }
    pick(...last, stroke.tool, size, true, true)
    if (stroke instanceof Neighborhood) {
      const tip = stroke.tip()
      if (tip) showRoadTip(tip)
      guide.hidden = !!stroke.lastBuilt && !(stroke.resuming && last === start)
      if (!guide.hidden) {
        const sameRoof =
          last === start &&
          pressed &&
          !pressed.gap &&
          settings().city[pressed.id]?.[0] === stroke.tool
        guide.textContent = stroke.resuming
          ? 'Drag to extend this road'
          : sameRoof
            ? 'Release to change height'
            : stroke.needsTowerSpace
              ? 'Drag farther from the other tower'
              : 'Drag to open land or water'
        const half = guide.offsetWidth / 2 + 8
        guide.style.left =
          Math.max(half, Math.min(innerWidth - half, last[0])) + 'px'
        guide.style.top = (last[1] < 82 ? last[1] + 59 : last[1] - 59) + 'px'
      }
    }
  }
  function armHold(touch: boolean) {
    if (!stroke || stroke.tool === 'Bridge') return
    const delay = 270
    indicator.style.left = start[0] + 'px'
    indicator.style.top = start[1] + 'px'
    indicator.style.setProperty('--delay', delay + 'ms')
    indicator.className = touch ? 'waiting touch' : 'waiting'
    holdTimer = window.setTimeout(() => {
      if (mode !== 'waiting' || !stroke) return
      setMode('painting')
      indicator.classList.replace('waiting', 'ready')
      if (stroke.tool === 'House' || stroke.tool === 'Tower') {
        stroke = new Neighborhood(stroke.draft, stroke.tool)
        // A tall roof can project over open water behind it. Never start
        // a new island back there while the user is holding the roof.
        const tile = pressed && stroke.draft[pressed.id]
        if (!tile || tile[0] === 'Land' || pressed?.road || pressed?.spot)
          trace(start)
      } else trace(start)
      preview()
    }, delay)
  }
  function finish(to: Point) {
    if (!stroke) return
    // Jitter inside the tap threshold should always affect just the original point.
    const tap = mode === 'waiting' || (last === start && !moved(to))
    const { tool } = stroke
    const planted = stroke instanceof Neighborhood && stroke.lastBuilt
    // Releasing a blocked hold mustn't replace the lot under the prompt.
    if (
      tap &&
      stroke instanceof Neighborhood &&
      !planted &&
      (!pressed || pressed.gap || stroke.draft[pressed.id]?.[0] !== tool)
    ) {
      release()
      return
    }
    const building = tap && levelLimits[tool] && !planted
    if (building) {
      // A stationary hold still targets the roof, even after the ring fills.
      const hit = pressed
      lastHit = hit?.spot?.id ?? hit?.id
      if (hit?.gap) {
        if (!hit.spot) {
          release()
          toast(
            hit.road
              ? 'Hold and drag to extend this road'
              : 'No room for a house here. Try adding land.',
          )
          return
        }
        stroke.draft = fillHouse(hit.spot)
      } else if (hit)
        stroke.draft =
          edit(stroke.draft, hit.id, tool, hit.point) ?? stroke.draft
    } else if (mode === 'waiting') trace(start)
    else if (!tap) {
      trace(to)
      if (stroke instanceof Neighborhood) stroke.finish()
    }
    const { draft } = stroke
    release()
    if (draft !== settings().city) {
      if (!tap && levelLimits[tool]) document.body.classList.add('exploring')
      commit(draft, lastHit)
      if (building && lastHit) showLevel(lastHit)
    } else if (tap && !planted)
      toast(
        !lastHit
          ? 'Build closer to the island'
          : tool === 'Bridge'
            ? 'Tap a gap of 1–5 water tiles between shores'
            : tool === 'Water' || tool === 'Erase'
              ? 'Choose a built tile'
              : tool === 'Trees'
                ? 'Plant on open ground or water'
                : tool === 'Land'
                  ? 'Paint over open water to extend the shore'
                  : settings().city[lastHit]?.[3] &&
                      !settings().city[lastHit][3]?.site
                    ? 'Paint a little more land for a foundation'
                    : 'Maximum height',
      )
  }
  function moved(to: Point) {
    return Math.hypot(to[0] - start[0], to[1] - start[1]) >= slop
  }
  function turn(from: Point, to: Point, factor = 1) {
    document.body.classList.add('exploring')
    rotate((to[0] - from[0]) * factor, (to[1] - from[1]) * factor)
  }
  // Whichever happens first locks the gesture until release. A pause in the
  // middle of a camera drag cannot arm a paint stroke.
  function beginRotation(to: Point) {
    release()
    setMode('rotate')
    canvas.style.cursor = 'grabbing'
    turn(start, to)
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 && e.button !== 2) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    hide()
    if (pointers.size > 1) {
      cancel()
      setMode('multi')
      return
    }
    const config = settings()
    if (e.button === 2 || space || config.tool === 'Hand') {
      setMode('rotate')
      canvas.style.cursor = 'grabbing'
      return
    }
    setMode('waiting')
    size = config.size
    slop = e.pointerType === 'touch' ? 10 : 5
    start = last = [e.clientX, e.clientY]
    lastHit = undefined
    rendered = config.city
    stroke = new Stroke(config.city, config.tool, size)
    beginPicking()
    armHold(e.pointerType === 'touch')
    pressed = pick(...start, stroke.tool, size, true)
  }
  canvas.onpointermove = (e) => {
    const from = pointers.get(e.pointerId)
    if (!from) {
      if (!pointers.size && !space && e.pointerType !== 'touch') {
        const { tool, size } = settings()
        if (tool !== 'Hand') pick(e.clientX, e.clientY, tool, size, true)
      }
      return
    }
    const to: Point = [e.clientX, e.clientY]
    const before = pointers.size === 2 ? distance() : 0
    pointers.set(e.pointerId, to)
    switch (mode) {
      case 'waiting':
        if (moved(to)) beginRotation(to)
        break
      case 'rotate':
        turn(from, to)
        break
      case 'multi':
        if (pointers.size === 2) {
          turn(from, to, 0.5)
          if (before) magnify(distance() / before)
        }
        break
      case 'painting':
        if (last === start && !moved(to)) return
        trace(to)
        if (!pending) pending = requestAnimationFrame(preview)
    }
  }
  canvas.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return
    const to: Point = [e.clientX, e.clientY]
    if (mode === 'waiting' && moved(to)) beginRotation(to)
    else if (mode === 'waiting' || mode === 'painting') finish(to)
    if (mode === 'multi' && pointers.size === 1) setMode('rotate')
    if (!pointers.size) {
      setMode('idle')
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
      if (mode !== 'rotate') canvas.style.cursor = ''
    }
  })
  return clear
}
