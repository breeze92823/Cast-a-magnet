// The player's own display stands: walk up to one and press E (or tap the prompt) to put a
// treasure from the bag on it, where it earns money, or to take it back into the bag.
import { DOCKS } from '../config.js'
import { onKey } from '../input.js'
import { player } from '../player.js'
import { home, onHome } from '../home.js'
import { sfx } from '../fishing/audio.js'
import { ICONS } from '../fishing/icons.js'
import { ITEM_BY_ID, RARITIES, formatKg } from '../fishing/items.js'
import { thumbnail } from '../fishing/hud.js'
import * as save from '../fishing/save.js'
import { onEconomy } from '../economy.js'
import * as prog from '../progression.js'
import { buildDisplays, disposeDisplays, formatPay, standSpot } from '../displays.js'
import { btn, createFrame, el, esc, ot } from '../ui/frame.js'
import { modal } from './modal.js'
import './shop.css'

const payOf = (c) => prog.displayPay(c) * prog.payoutMult()

let target = 0 // the stand the picker places on
let shownBag = ''
let grid = null

const picker = createFrame('display', {
  title: 'PLACE TREASURE',
  icon: ICONS.bag,
  theme: 'blue',
  size: 'mid',
  build(body) {
    grid = el('div', 'uw-grid tgrid')
    body.append(el('div', 'uw-note', 'Pick a treasure to put on this stand. It earns money until you take it back.'), grid)
  },
  render() {
    const items = [...save.getBag()].sort((a, b) => b.value - a.value)
    const sig = `${prog.payoutMult()}|${items.map((c) => c.uid).join()}`
    if (sig === shownBag) return
    shownBag = sig
    grid.textContent = ''
    for (const c of items) {
      const r = RARITIES[c.rarity]
      const card = btn('tcard', '', () => {
        if (!prog.placeDisplay(target, c.uid)) return sfx.error()
        sfx.coins(5)
        picker.close()
      })
      card.style.setProperty('--rc', r.color)
      card.style.setProperty('--rd', r.dark)
      const img = new Image()
      img.alt = ''
      img.draggable = false
      img.src = thumbnail(c.id, c.mutation)
      card.append(
        el('span', 'tc-name', esc(c.name)),
        img,
        el('span', 'tc-kg uo', `${formatKg(c.kg)} KG`),
        el('span', 'tc-val uo', formatPay(payOf(c))),
        el('span', 'rpill', ot(r.label)),
      )
      grid.append(card)
    }
  },
  onOpen() {
    shownBag = ''
  },
})

// docks: buildDocks' result; board: the dock upgrade prompt (it wins where they overlap).
export function createDisplayStands(scene, docks, board, toast = () => {}) {
  const prompt = document.createElement('button')
  prompt.type = 'button'
  prompt.className = 'ms-prompt ms-hide'
  prompt.innerHTML = '<span class="ms-key">E</span><span class="ms-ptext"><small></small><b></b></span>'
  const small = prompt.querySelector('small')
  const line = prompt.querySelector('b')
  document.body.append(prompt)

  let group = null
  let drawn = ''
  let near = -1 // stand index in reach, -1 = none
  let shown = ''

  function sync() {
    const list = prog.displays()
    const sig = `${home.dock}|${prog.payoutMult()}|${list.map((d) => `${d.s}:${d.id}:${d.mutation}:${d.value}`).join()}`
    if (sig === drawn) return
    drawn = sig
    disposeDisplays(scene, group)
    group = buildDisplays(scene, home.dock, list, payOf)
  }
  onEconomy(sync) // placing, taking, loads from the server
  onHome(sync)

  // The own-dock stand within reach on the floor the player is on.
  function standInReach() {
    const p = player.position
    if (modal.current || player.locked || board.near || docks.spots[home.dock].onMat(p.x, p.z)) return -1
    let best = -1
    let bestDist = DOCKS.display.promptRange
    for (let s = 0; s < prog.displaySlots(); s++) {
      const at = standSpot(home.dock, s).position
      const up = p.y - (at.y - 1.44) // height over that floor
      if (up < -0.5 || up > 4) continue
      const dist = Math.hypot(p.x - at.x, p.z - at.z)
      if (dist < bestDist) {
        best = s
        bestDist = dist
      }
    }
    return best
  }

  function use() {
    if (near < 0) return
    const d = prog.displayAt(near)
    if (d) {
      if (prog.takeDisplay(near) === 'full') {
        sfx.error()
        toast('Your bag is full. Sell something first.')
      } else sfx.pop()
    } else if (!save.getBag().length) {
      sfx.error()
      toast('Your bag is empty. Fish some treasure first!')
    } else {
      target = near
      picker.open()
    }
  }

  prompt.addEventListener('click', use)
  onKey('KeyE', () => {
    if (near < 0 || modal.current) return false
    use()
    return true
  })

  return {
    update() {
      near = standInReach()
      let text = ''
      if (near >= 0) {
        const d = prog.displayAt(near)
        text = d
          ? `TAKE BACK · ${formatPay(payOf(d))}|${ITEM_BY_ID[d.id].name}`
          : `DISPLAY STAND|${save.getBag().length ? 'Place treasure' : 'Fish treasure to place'}`
      }
      if (text === shown) return
      shown = text
      prompt.classList.toggle('ms-hide', !text)
      if (!text) return
      const [top, bottom] = text.split('|')
      small.textContent = top
      line.textContent = bottom
    },
  }
}
