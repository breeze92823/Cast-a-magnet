// The frame every HUD window in src/ui/ shares (the reference look): a coloured striped header with
// a big icon, outlined title and a red close button over a dark body. One window at a time with the
// shop windows (shop/modal.js); Esc, the backdrop and the close button shut it. render(body) runs on
// open and whenever the economy or the rewards change while it is open (or every second if `tick`).
import { sfx } from '../fishing/audio.js'
import { onEconomy } from '../economy.js'
import { modal } from '../shop/modal.js'
import { onRewards } from './rewards.js'
import './ui.css'

export function el(tag, cls, html) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  return e
}
// A button that answers on click (works for mouse, touch and keyboard) with a click sound.
export function btn(cls, html, onClick, sound = true) {
  const b = el('button', cls, html)
  b.type = 'button'
  b.addEventListener('click', (e) => {
    e.stopPropagation()
    if (sound) sfx.click()
    onClick(e)
  })
  return b
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
// Outlined text (the HUD's chunky style).
export const ot = (text, cls = '') => `<span class="uo ${cls}">${text}</span>`
export function replay(node, cls) {
  node.classList.remove(cls)
  void node.offsetWidth
  node.classList.add(cls)
}
export const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}
export const fmtLong = (s) => {
  s = Math.max(0, Math.ceil(s))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`
}

const all = new Set()
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape') return
  for (const w of all) if (w.isOpen) w.close()
})

// theme: header colour class (orange | purple | red | blue | sky). size: 'big' | 'mid' | 'small'.
export function createFrame(id, { title, icon, theme = 'orange', size = 'big', build, render, onOpen, onClose, tick = false }) {
  let root = null
  let body = null
  let isOpen = false
  let timer = 0

  function create() {
    root = el('div', 'uw-root')
    root.hidden = true
    const win = el('div', `uw uw-${size} uw-${theme} uw-${id}`)
    win.setAttribute('role', 'dialog')
    win.setAttribute('aria-label', title)
    const head = el('div', 'uw-head')
    head.append(el('i', 'uw-icon', icon), el('div', 'uw-title', ot(title)))
    const x = btn('uw-x', '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', () => api.close())
    x.setAttribute('aria-label', 'Close')
    head.append(x)
    body = el('div', 'uw-body')
    win.append(head, body)
    root.append(win)
    root.addEventListener('pointerdown', (e) => {
      if (e.target === root) api.close()
    })
    document.body.append(root)
    build(body, api)
    onEconomy((reason) => reason !== 'init' && api.refresh())
    onRewards((reason) => reason !== 'tick' && api.refresh())
  }

  const api = {
    id,
    get isOpen() {
      return isOpen
    },
    get body() {
      return body
    },
    open(...args) {
      if (isOpen) return true
      if (modal.current) return false
      if (!root) create()
      isOpen = true
      modal.current = id
      root.hidden = false
      document.exitPointerLock?.()
      sfx.pop()
      onOpen?.(body, ...args)
      api.refresh()
      if (tick) timer = setInterval(() => api.refresh(), 1000)
      return true
    },
    close() {
      if (!isOpen) return
      isOpen = false
      if (modal.current === id) modal.current = null
      root.hidden = true
      clearInterval(timer)
      onClose?.()
    },
    toggle() {
      return isOpen ? api.close() : api.open()
    },
    refresh() {
      if (isOpen) render(body, api)
    },
  }
  all.add(api)
  return api
}

// A short pop-up line inside a window (errors, "+$100").
export function flashMsg(host, text, kind = 'info') {
  host.querySelectorAll('.uw-flash').forEach((n) => n.remove())
  const n = el('div', `uw-flash ${kind}`, esc(text))
  host.append(n)
  setTimeout(() => n.remove(), 1800)
}
