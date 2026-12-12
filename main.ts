import {
  createIcons,
  Undo2,
  Redo2,
  RotateCcw,
  Sun,
  Moon,
  Sunset,
  Scan,
  Camera,
  Volume2,
  VolumeX,
  ArrowUpRight,
  X,
  CircleHelp,
  MousePointer2,
  MoveHorizontal,
  ZoomIn,
} from 'lucide'
import {
  draw,
  renderer,
  pick,
  hide,
  rotate,
  magnify,
  home,
  lighting,
} from './scene'
import { initial, edit, type City, type Kind } from './city'
import { icons } from './tools'

const button = (id: string, title: string, icon: string) =>
  `<button id="${id}" title="${title}" aria-label="${title}"><i data-lucide="${icon}"></i></button>`
document.body.insertAdjacentHTML(
  'beforeend',
  `
<nav>
<button id="about">About me <i data-lucide="arrow-up-right"></i></button>
${button('sound', 'Turn sound on', 'volume-x')}
${button('help', 'How to play', 'circle-help')}
</nav>
<div id="hint"><span><i data-lucide="mouse-pointer-2"></i>Click to build</span><span><i data-lucide="move-horizontal"></i>Drag to rotate</span><span><i data-lucide="zoom-in"></i>Scroll to zoom</span></div>
<div class="panel" id="palette" role="group" aria-label="Building tools">${Object.entries(
    icons,
  )
    .map(
      ([tool, svg], i) =>
        `<button aria-pressed="${!i}" data-tool="${tool}"><svg aria-hidden="true" viewBox="0 0 48 48">${svg}</svg>${tool}</button>`,
    )
    .join('')}</div>
<div class="panel" id="history">${button('undo', 'Undo', 'undo-2')}${button('redo', 'Redo', 'redo-2')}<b></b>${button('reset', 'Restore starting city', 'rotate-ccw')}</div>
<div class="panel" id="view">${button('center', 'Return to starting view', 'scan')}${button('light', 'Switch to sunset', 'sun')}<b></b>${button('photo', 'Download city as PNG', 'camera')}</div>
<div role="status" id="toast"></div>
<dialog aria-labelledby="title">${button('close', 'Close', 'x')}<article></article></dialog>`,
)
const $ = (id: string) => document.getElementById(id)!
const refresh = () =>
  createIcons({
    icons: {
      Undo2,
      Redo2,
      RotateCcw,
      Sun,
      Moon,
      Sunset,
      Scan,
      Camera,
      Volume2,
      VolumeX,
      ArrowUpRight,
      X,
      CircleHelp,
      MousePointer2,
      MoveHorizontal,
      ZoomIn,
    },
  })
refresh()
const canvas = renderer.domElement
canvas.setAttribute(
  'aria-label',
  'Interactive coastal city. Open How to play for controls.',
)
const storage = 'pranav.coast.v1'
let city = initial(),
  tool: Kind = 'House',
  phase = 0,
  sound = false,
  audio: AudioContext | undefined
let timer = 0
function toast(message: string) {
  $('toast').textContent = message
  $('toast').classList.add('show')
  clearTimeout(timer)
  timer = window.setTimeout(() => $('toast').classList.remove('show'), 2000)
}
try {
  const saved = localStorage.getItem(storage)
  if (saved) city = JSON.parse(saved)
  draw(city)
} catch {
  city = initial()
  draw(city)
}
const past: City[] = [],
  future: City[] = []
const undo = $('undo') as HTMLButtonElement,
  redo = $('redo') as HTMLButtonElement
undo.disabled = redo.disabled = true
function apply(next: City, id?: string) {
  city = next
  draw(next, id)
  undo.disabled = !past.length
  redo.disabled = !future.length
  try {
    localStorage.setItem(storage, JSON.stringify(city))
  } catch {
    toast('Storage unavailable. Changes last until reload.')
  }
}
function commit(next: City, id?: string) {
  past.push(city)
  if (past.length > 100) past.shift()
  future.length = 0
  apply(next, id)
}
function chime(n = 0) {
  if (!sound || !audio) return
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime
  o.frequency.value = [392, 523, 659, 784, 880][n % 5]
  g.gain.setValueAtTime(0.075, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36)
  o.connect(g).connect(audio.destination)
  o.start()
  o.stop(t + 0.4)
}
undo.onclick = () => {
  if (past.length) {
    future.push(city)
    apply(past.pop()!)
  }
}
redo.onclick = () => {
  if (future.length) {
    past.push(city)
    apply(future.pop()!)
  }
}
$('reset').onclick = () => {
  commit(initial())
  recenter()
  toast('Starting city restored · Undo to go back')
}
function toggle(id: string, label: string, icon: string) {
  const b = $(id)
  b.title = label
  b.setAttribute('aria-label', label)
  b.innerHTML = '<i data-lucide="' + icon + '"></i>'
  refresh()
}
function recenter() {
  document.body.classList.remove('exploring')
  hide()
  home()
}
$('center').onclick = recenter
const times = ['day', 'sunset', 'night'] as const
$('light').onclick = () => {
  phase = (phase + 1) % times.length
  lighting(times[phase])
  document.body.classList.toggle('night', times[phase] === 'night')
  document.body.classList.toggle('sunset', times[phase] === 'sunset')
  toggle(
    'light',
    'Switch to ' + times[(phase + 1) % times.length],
    ['sun', 'sunset', 'moon'][phase],
  )
}
$('sound').onclick = () => {
  sound = !sound
  if (sound) {
    audio ??= new AudioContext()
    audio.resume()
    chime()
  }
  toggle(
    'sound',
    sound ? 'Mute sound' : 'Turn sound on',
    sound ? 'volume-2' : 'volume-x',
  )
}
$('photo').onclick = () => {
  hide()
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const link = document.createElement('a')
      link.download = 'my-coastal-city.png'
      link.href = canvas.toDataURL()
      link.click()
    }),
  )
}
const dialog = document.querySelector('dialog')!
function modal(title: string, copy: string) {
  dialog.querySelector('article')!.innerHTML =
    '<h2 id="title">' + title + '</h2>' + copy
  dialog.showModal()
}
$('about').onclick = () =>
  modal(
    'Hi, I’m Pranav.',
    `<p>I’m a software engineer. I love the part of building software where a tiny detail changes how the whole thing feels.</p><p>This little city is my playground for that. Try adding a few houses along the water, then switch on the lights at night.</p><p>Your city stays in this browser. You can take a picture of it any time.</p>`,
  )
$('help').onclick = () =>
  modal(
    'Build your coast',
    `<p>Choose a tool, then tap the sea to grow your island. Tap a house or clocktower again to add a floor.</p><p><strong>Trees</strong> plants a garden. <strong>Erase</strong> removes one level at a time, leaving a paved square. <strong>Water</strong> clears a whole tile.</p><p>Choose <strong>Bridge</strong> and tap water between two shores, up to five tiles apart.</p><p>Drag to turn or tilt the view. Pinch or scroll to zoom. Tap the sun to cycle through sunset, night and day.</p><p>Use 1–6 to pick a tool, Z to undo, Y to redo, and H to return to the starting view.</p>`,
  )
$('close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-tool]')]
buttons.forEach(
  (b) =>
    (b.onclick = () => {
      tool = b.dataset.tool as Kind
      buttons.forEach((el) => el.setAttribute('aria-pressed', String(el === b)))
    }),
)
window.addEventListener('keydown', (e) => {
  if (dialog.open || e.altKey) return
  const k = e.key.toLowerCase()
  if (k === 'z' || k === 'y') {
    e.preventDefault()
    ;(k === 'y' || e.shiftKey ? redo : undo).click()
  } else if (!e.metaKey && !e.ctrlKey) {
    if (k === 'h') recenter()
    buttons[+k - 1]?.click()
  }
})
const pointers = new Map<number, [number, number]>()
let start = [0, 0],
  drag = false
function distance() {
  const [a, b] = [...pointers.values()]
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, [e.clientX, e.clientY])
  start = [e.clientX, e.clientY]
  drag = pointers.size > 1
  hide()
}
canvas.onpointermove = (e) => {
  const x = e.clientX,
    y = e.clientY,
    p = pointers.get(e.pointerId)
  if (!p) {
    if (!pointers.size && e.pointerType === 'mouse')
      pick(x, y, true, tool === 'Bridge')
    return
  }
  const before = pointers.size === 2 ? distance() : 0
  if (Math.hypot(x - start[0], y - start[1]) > 5) drag = true
  pointers.set(e.pointerId, [x, y])
  if (drag) document.body.classList.add('exploring')
  if (before) magnify(distance() / before)
  else if (drag) rotate(x - p[0], y - p[1])
}
canvas.onpointerup = (e) => {
  if (!pointers.delete(e.pointerId) || drag) return
  const id = pick(e.clientX, e.clientY, false, tool === 'Bridge')
  if (!id) {
    toast('Build closer to the island')
    return
  }
  const next = edit(city, id, tool)
  if (next) {
    commit(next, id)
    chime(next[id]?.[1])
  } else
    toast(
      tool === 'Bridge'
        ? 'Tap a gap of 1–5 water tiles between shores'
        : tool === 'Water' || tool === 'Erase'
          ? 'Choose a built tile'
          : tool === 'Trees'
            ? 'Already planted'
            : 'Maximum height',
    )
}
canvas.onpointercancel = (e) => {
  pointers.delete(e.pointerId)
  drag = true
}
canvas.onpointerleave = hide
canvas.onwheel = (e) => {
  e.preventDefault()
  hide()
  document.body.classList.add('exploring')
  magnify(Math.exp(-e.deltaY * 0.001))
}
