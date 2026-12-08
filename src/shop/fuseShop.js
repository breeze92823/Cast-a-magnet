// The Fuse Machine: 3 identical pets (or crew) become one of the next size.
import { SIZES, SUMMON } from '../config.js'
import { sfx } from '../fishing/audio.js'
import * as prog from '../progression.js'
import { unitIcon } from '../creatures.js'
import { createWindow } from './window.js'
import { FX_ICONS } from './featureIcons.js'
import { powerText, sorted, unitCard } from './inventory.js'
import { button, el, replay } from './dom.js'

const N = SUMMON.fuseCount
const NAMES = { pet: 'Pets', crew: 'Crew' }
let kind = 'pet'
let slots = [] // chosen units
let result = null // the last fused unit, shown until the next pick
let picking = false
let ui = null

export const fuseCount = () => slots.length

// The first group of N identical, fusable units (weakest first, so equipped ones go last).
function bestSet() {
  const groups = new Map()
  for (const u of sorted(kind).reverse()) {
    if (!prog.canFuse(u)) continue
    const k = prog.fuseKey(u)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(u)
    if (groups.get(k).length === N) return groups.get(k)
  }
  return null
}

function setKind(k) {
  kind = k
  slots = []
  result = null
  picking = false
  sfx.click()
  fuseWindow.refresh()
}

export const fuseWindow = createWindow('fuse', {
  title: 'FUSE MACHINE',
  icon: FX_ICONS.loop,
  cls: 'fx-fuse',
  wallet: false,
  build(body) {
    const top = el('div', 'fu-top')
    const tabs = ['pet', 'crew'].map((k) => {
      const b = button('fu-tab', `<i>${k === 'pet' ? FX_ICONS.dog : FX_ICONS.crew}</i><span>${k === 'pet' ? 'PETS' : 'CREW'}</span>`, () => setKind(k))
      return { k, b }
    })
    const info = el('div', 'fu-info')
    top.append(tabs[0].b, info, tabs[1].b)

    const machine = el('div', 'fu-machine')
    const row = el('div', 'fu-slots')
    const cells = Array.from({ length: N }, (_, i) => {
      const cell = button('fu-slot', '', () => {
        sfx.click()
        result = null
        if (slots[i]) slots.splice(i, 1)
        else picking = true
        fuseWindow.refresh()
      })
      row.append(cell)
      return cell
    })
    const pipes = el('div', 'fu-pipes', '<svg viewBox="0 0 300 40" preserveAspectRatio="none"><path d="M50 0v14l60 20M150 0v40M250 0v14l-60 20"/></svg>')
    const out = el('div', 'fu-out')
    machine.append(row, pipes, out)

    const foot = el('div', 'fu-foot')
    const go = button('fu-go', '', () => {
      const made = slots.length === N && prog.fuse(kind, slots)
      if (!made) {
        sfx.error()
        replay(go, 'ms-shake')
        return
      }
      slots = []
      result = made
      sfx.win(3)
      fuseWindow.refresh()
      replay(out, 'ms-bought')
    })
    const auto = button('fx-btn blue fu-auto', 'AUTO', () => {
      const set = bestSet()
      if (!set) {
        sfx.error()
        replay(auto, 'ms-shake')
        return
      }
      sfx.click()
      slots = [...set]
      result = null
      picking = false
      fuseWindow.refresh()
    })
    foot.append(go, auto)

    const picker = el('div', 'fu-picker')
    const pickHead = el('div', 'fu-pickhead', '<span></span>')
    pickHead.append(
      button('fx-btn blue', 'DONE', () => {
        picking = false
        sfx.click()
        fuseWindow.refresh()
      }),
    )
    const pickGrid = el('div', 'inv-grid')
    picker.append(pickHead, pickGrid)

    body.append(top, machine, foot, picker)
    ui = { tabs, info, cells, out, go, picker, pickTitle: pickHead.firstChild, pickGrid }
  },
  render() {
    const owned = prog.owned(kind)
    slots = slots.filter((u) => owned.includes(u))
    if (result && !owned.includes(result)) result = null
    for (const t of ui.tabs) t.b.classList.toggle('on', t.k === kind)
    ui.info.innerHTML = `<div>Bring <b>${N}</b> same ${NAMES[kind]} to Fuse</div><small><em>Bigger ${NAMES[kind].toLowerCase()}</em> ${kind === 'pet' ? 'give more <em>Luck</em> 🍀!' : 'earn more <em>money</em> 💵!'}</small>`
    ui.cells.forEach((cell, i) => {
      const u = slots[i]
      const html = u
        ? `<span>${prog.unitName(kind, u)}</span><img alt="" src="${unitIcon(kind, prog.unitDef(kind, u), prog.variantOf(u))}">`
        : '<span>Empty</span><b>+</b>'
      if (cell.dataset.html !== html) {
        cell.innerHTML = html
        cell.dataset.html = html
      }
      cell.classList.toggle('full', !!u)
    })
    // The output: the next size of what is in the slots, as a silhouette.
    const first = slots[0]
    if (result || first) {
      const u = result || { ...first, tier: prog.tierOf(prog.sizeOf(first) + 1, prog.variantOf(first)) }
      ui.out.innerHTML = `<img class="${result ? '' : 'shadow'}" alt="" src="${unitIcon(kind, prog.unitDef(kind, u), prog.variantOf(u))}"><span>${result ? prog.unitName(kind, u) : `${SIZES[prog.sizeOf(u)].label} • ${powerText(kind, u)}`}</span>`
    } else ui.out.innerHTML = '<b>?</b>'
    const left = N - slots.length
    ui.go.textContent = left ? `${left} ${NAMES[kind]} Left` : 'FUSE!'
    ui.go.classList.toggle('dim', left > 0)

    ui.picker.hidden = !picking
    if (!picking) return
    const key = first && prog.fuseKey(first)
    const options = sorted(kind).filter((u) => prog.canFuse(u) && !slots.includes(u) && (!key || prog.fuseKey(u) === key))
    ui.pickTitle.textContent = `Pick ${NAMES[kind]} (${slots.length}/${N})`
    ui.pickGrid.textContent = ''
    if (!options.length) ui.pickGrid.append(el('div', 'inv-empty', first ? 'No more of that one.' : 'Nothing to fuse yet. Locked ones are left out.'))
    for (const u of options) {
      ui.pickGrid.append(
        unitCard(kind, u, () => {
          if (slots.length >= N) return
          sfx.click()
          slots.push(u)
          if (slots.length === N) picking = false
          fuseWindow.refresh()
        }),
      )
    }
  },
  onClose() {
    slots = []
    result = null
    picking = false
  },
})
