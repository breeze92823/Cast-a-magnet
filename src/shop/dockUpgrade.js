import { DOCKS } from '../config.js'
import { onKey } from '../input.js'
import { player } from '../player.js'
import { home, onHome } from '../home.js'
import { sfx } from '../fishing/audio.js'
import { formatMoney } from '../fishing/items.js'
import { onEconomy } from '../economy.js'
import { buyFloor, dockFloors, floorBlocker, floorSlots, nextFloor } from '../progression.js'
import { modal } from './modal.js'
import './shop.css'

// Dock floors: the plot upgrade board at the end of the player's own dock (home.js) sells the next
// floor (DOCKS.floors, money only). Walk up to it and press E (or tap the prompt). The floors
// themselves are built by docks.js (setFloors); this keeps them, and the board, in step with
// the save (progression.js: dockFloors / buyFloor).

const U = DOCKS.upgrade

// docks: buildDocks' result; toast(text): the HUD's toast.
export function createDockUpgrade(docks, toast = () => {}) {
  const prompt = document.createElement('button')
  prompt.type = 'button'
  prompt.className = 'ms-prompt ms-hide'
  prompt.innerHTML = '<span class="ms-key">E</span><span class="ms-ptext"><small>UPGRADE DOCK</small><b></b></span>'
  const line = prompt.querySelector('b')
  document.body.append(prompt)

  let near = false
  let shownBoard = ''
  let shownLine = ''

  function sync() {
    docks.setFloors(home.dock, dockFloors())
    const n = nextFloor()
    const why = floorBlocker()
    const info = n
      ? { floor: n.floor, slots: floorSlots(), price: formatMoney(n.price), note: why === 'rebirth' ? `NEEDS REBIRTH ${n.rebirth}` : '' }
      : { maxed: true }
    const key = JSON.stringify(info)
    if (key !== shownBoard) {
      shownBoard = key
      docks.setBoard(home.dock, info)
    }
    const text = !n ? 'Max floors built' : why === 'rebirth' ? `Floor ${n.floor} · Needs Rebirth ${n.rebirth}` : `Buy Floor ${n.floor} · ${formatMoney(n.price)}`
    if (text !== shownLine) {
      shownLine = text
      line.textContent = text
    }
  }

  function buy() {
    const n = nextFloor()
    const why = buyFloor()
    if (why === 'maxed') {
      sfx.error()
      toast('Your dock already has every floor!')
    } else if (why === 'rebirth') {
      sfx.error()
      toast(`Floor ${n.floor} needs Rebirth ${n.rebirth}.`)
    } else if (why === 'money') {
      sfx.error()
      toast(`You need ${formatMoney(n.price)} for Floor ${n.floor}.`)
    } else {
      sfx.coins(10)
      sfx.win(1)
      toast(`Floor ${n.floor} built! +${floorSlots()} display slots. Take the stairs up!`)
    }
    sync()
  }

  prompt.addEventListener('click', buy)
  onKey('KeyE', () => {
    if (!near || modal.current) return false
    buy()
    return true
  })
  onEconomy(sync) // money, rebirths, loads from the server
  onHome((_, previous) => {
    docks.setFloors(previous, 1)
    docks.setBoard(previous, {})
    shownBoard = ''
    sync()
  })

  return {
    get near() {
      return near
    },
    update() {
      const p = player.position
      const anchor = docks.boards[home.dock]
      // Never while fishing (locked) or standing on the fishing mat next to the board.
      const now = !modal.current && !player.locked && p.y < 2 && !docks.spots[home.dock].onMat(p.x, p.z) && Math.hypot(p.x - anchor.x, p.z - anchor.z) < U.promptRange
      if (now !== near) {
        near = now
        prompt.classList.toggle('ms-hide', !near)
      }
    },
  }
}
