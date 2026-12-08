// The window frame shared by the plaza's shops (the Magnet shop's .ms-* look): header with icon,
// title, wallet and close; one window open at a time (modal.js); Esc, the backdrop and walking
// away from the stall that opened it close it.
import { STALLS } from '../config.js'
import { player } from '../player.js'
import { sfx } from '../fishing/audio.js'
import { ICONS } from '../fishing/icons.js'
import { formatMoney } from '../fishing/items.js'
import { getMoney, onEconomy } from '../economy.js'
import { modal } from './modal.js'
import { button, el } from './dom.js'
import './shop.css'
import './features.css'

const opened = new Set()

// build(body) runs once; render(body) on every open and on every economy change while open.
export function createWindow(id, { title, icon, cls = '', wallet = true, build, render, onClose }) {
  let root = null
  let body = null
  let money = null
  let anchor = null
  let isOpen = false

  function create() {
    root = el('div', 'ms-root')
    root.hidden = true
    const win = el('div', `ms-win fx-win ${cls}`)
    const head = el('div', 'ms-head')
    head.append(el('i', 'ms-head-icon', icon), el('div', 'ms-title', title))
    if (wallet) {
      const w = el('div', 'ms-wallet', `<i>${ICONS.cash}</i>`)
      money = el('span')
      w.append(money)
      head.append(w)
    }
    const x = button('ms-close', '✕', () => api.close())
    x.setAttribute('aria-label', 'Close')
    if (!wallet) x.style.marginLeft = 'auto'
    head.append(x)
    body = el('div', 'fx-body')
    win.append(head, body)
    root.append(win)
    root.addEventListener('pointerdown', (e) => {
      if (e.target === root) api.close()
    })
    document.body.append(root)
    build(body)
    onEconomy((reason) => {
      if (reason !== 'init') api.refresh()
    })
  }

  const api = {
    id,
    get isOpen() {
      return isOpen
    },
    // at: the stall's front when opened there (walking away closes it).
    open(at = null) {
      if (isOpen || modal.current) return false
      if (!root) create()
      isOpen = true
      anchor = at
      modal.current = id
      opened.add(api)
      root.hidden = false
      document.exitPointerLock?.()
      sfx.pop()
      api.refresh()
      return true
    },
    close() {
      if (!isOpen) return
      isOpen = false
      opened.delete(api)
      modal.current = null
      root.hidden = true
      onClose?.()
    },
    refresh() {
      if (!isOpen) return
      if (money) money.textContent = formatMoney(getMoney())
      render(body)
    },
    check() {
      if (anchor && Math.hypot(player.position.x - anchor.x, player.position.z - anchor.z) > STALLS.promptRange * 1.9) api.close()
    },
  }
  return api
}

export function updateWindows() {
  for (const w of opened) w.check()
}
export function closeWindows() {
  for (const w of [...opened]) w.close()
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') closeWindows()
})
