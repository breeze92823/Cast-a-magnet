// The account bar for the game OUTSIDE the Boxity page (its own host): Log in / out, Friends,
// Invite and Avatar. Inside bloxity.io Boxity draws all four itself and its publish rules forbid a
// second set, so none of this is created there (bloxity.standalone()).
//
// The wardrobe lists only what the player already owns. The SDK's ready-made customizer is not
// used: it sells items for Gems, which this game never does.
import { GAME_SLUG } from '../config.js'
import * as bloxity from '../bloxity.js'
import { net } from '../net.js'
import { modal } from '../shop/modal.js'
import { btn, createFrame, el, esc, flashMsg, ot } from './frame.js'
import './social.css'

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`
const ICON = {
  login: svg('M11 4h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-7M4 12h10m-4-4 4 4-4 4'),
  logout: svg('M13 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7M10 12h10m-4-4 4 4-4 4'),
  friends: svg('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.5 2.7-6 6-6s6 2.5 6 6M16 11a3 3 0 1 0 0-6m2 9c2 .7 3 2.8 3 5'),
  invite: svg('M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7L12 17'),
  avatar: svg('M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4Z'),
}

const signedIn = () => !!bloxity.authState.user
const STATUS = { 'in-game': 'In a game', online: 'Online', away: 'Away', offline: 'Offline' }
const RANK = { 'in-game': 0, online: 1, away: 2, offline: 3 }

// An <img> that quietly disappears when the picture can't load.
function picture(url, cls = 'so-pfp') {
  const img = el('img', cls)
  img.alt = ''
  img.loading = 'lazy'
  img.addEventListener('error', () => (img.style.visibility = 'hidden'))
  if (url) img.src = url
  else img.style.visibility = 'hidden'
  return img
}

function row(name, sub, pfp, ...actions) {
  const r = el('div', 'so-row')
  const text = el('div', 'so-text', `<b>${esc(name)}</b><small>${esc(sub)}</small>`)
  r.append(picture(pfp), text, ...actions)
  return r
}

const loginPrompt = (text) => {
  const box = el('div', 'so-empty', `<p>${esc(text)}</p>`)
  box.append(btn('ubtn green', ot('Log in'), () => bloxity.login()))
  return box
}

// --- Friends ---------------------------------------------------------------------------
let friends = null // null = loading
const asked = new Set() // user ids a request was sent to
const invited = new Set()

function joinRoom(roomId) {
  const url = new URL(location.href)
  url.searchParams.set('roomId', roomId)
  location.assign(url)
}

// Signed-in players in this server who are not friends yet.
function strangers() {
  const mine = new Set((friends ?? []).map((f) => String(f._id)))
  const out = []
  net.players?.forEach((p, id) => {
    if (id !== net.sessionId && p.signedIn && p.bid && !mine.has(p.bid)) out.push({ id: p.bid, name: p.username, pfp: p.pfp })
  })
  return out
}

function friendRow(f, body) {
  const presence = f.presence ?? { status: 'offline' }
  const here = presence.currentRoom && presence.gameSlug === GAME_SLUG
  const actions = []
  if (here && presence.currentRoom !== net.room?.roomId) actions.push(btn('ubtn blue', ot('Join'), () => joinRoom(presence.currentRoom)))
  const invite = btn('ubtn green', ot(invited.has(f._id) ? 'Sent' : 'Invite'), async () => {
    if (invited.has(f._id)) return
    if (await bloxity.inviteToRoom(f._id)) {
      invited.add(f._id)
      invite.innerHTML = ot('Sent')
    } else flashMsg(body, 'The invite could not be sent.', 'bad')
  })
  actions.push(invite)
  const sub = presence.gameName && presence.status === 'in-game' ? `Playing ${presence.gameName}` : STATUS[presence.status] ?? 'Offline'
  return row(f.displayName || f.username, sub, bloxity.assetUrl(f.pfp), ...actions)
}

let friendsShown = ''
const friendsWin = createFrame('friends', {
  title: 'FRIENDS',
  icon: ICON.friends,
  theme: 'blue',
  size: 'mid',
  tick: true, // others join and leave the server while it is open
  build() {},
  render(body) {
    const others = signedIn() ? strangers() : []
    const key = JSON.stringify([signedIn(), friends, others, [...asked], net.room?.roomId])
    if (key === friendsShown) return
    friendsShown = key
    body.textContent = ''
    if (!signedIn()) return body.append(loginPrompt('Log in to see your friends and invite them.'))
    const list = el('div', 'so-list')
    if (others.length) {
      list.append(el('h3', 'so-head', 'In this server'))
      for (const p of others) {
        const add = btn('ubtn blue', ot(asked.has(p.id) ? 'Sent' : 'Add friend'), async () => {
          if (asked.has(p.id)) return
          if (await bloxity.addFriend(p.id)) {
            asked.add(p.id)
            add.innerHTML = ot('Sent')
          } else flashMsg(body, 'The request could not be sent.', 'bad')
        })
        list.append(row(p.name, 'Playing now', p.pfp, add))
      }
    }
    list.append(el('h3', 'so-head', 'Your friends'))
    if (!friends) list.append(el('p', 'so-note', 'Loading...'))
    else if (!friends.length) list.append(el('p', 'so-note', 'No friends yet. Use Invite to share a link to this server.'))
    else for (const f of [...friends].sort((a, b) => (RANK[a.presence?.status] ?? 3) - (RANK[b.presence?.status] ?? 3))) list.append(friendRow(f, body))
    body.append(list)
  },
  onOpen() {
    friends = null
    friendsShown = ''
    if (!signedIn()) return
    bloxity.getFriends().then((list) => {
      friends = list
      friendsWin.refresh()
    })
  },
})

// --- Wardrobe (owned items only) ---------------------------------------------------------
let wardrobe = null // null = loading
let wardrobeShown = ''
let busy = false

function load() {
  return bloxity.getInventory().then((inv) => {
    wardrobe = inv.items.filter((i) => i.owned)
    wardrobeWin.refresh()
  })
}

const wardrobeWin = createFrame('wardrobe', {
  title: 'MY AVATAR',
  icon: ICON.avatar,
  theme: 'purple',
  size: 'big',
  build() {},
  render(body) {
    const key = JSON.stringify([signedIn(), wardrobe?.map((i) => [i.id, i.equipped]) ?? null])
    if (key === wardrobeShown) return
    wardrobeShown = key
    body.textContent = ''
    if (!signedIn()) return body.append(loginPrompt('Log in to dress your avatar with the items you own.'))
    if (!wardrobe) return body.append(el('p', 'so-note', 'Loading...'))
    if (!wardrobe.length) return body.append(el('p', 'so-note', "You don't own any avatar items yet."))
    const grid = el('div', 'so-grid')
    for (const item of [...wardrobe].sort((a, b) => b.equipped - a.equipped || String(a.type).localeCompare(String(b.type)))) {
      const card = btn(`so-item${item.equipped ? ' on' : ''}`, `<span>${esc(item.name)}</span><small>${item.equipped ? 'WEARING' : esc(item.type)}</small>`, async () => {
        if (busy) return
        busy = true
        if (!(await bloxity.toggleItem(item.id))) flashMsg(body, "That item can't be changed right now.", 'bad')
        await load()
        busy = false
      })
      card.prepend(picture(item.iconUrl, 'so-icon'))
      card.setAttribute('aria-pressed', String(!!item.equipped))
      grid.append(card)
    }
    body.append(grid)
  },
  onOpen() {
    wardrobe = null
    wardrobeShown = ''
    if (signedIn()) load()
  },
})

// --- The bar -----------------------------------------------------------------------------
// toast(text): the HUD's. Returns { update(visible) }; null inside the Boxity page.
export function createSocialBar(toast) {
  if (!bloxity.standalone()) return null
  const bar = el('nav', 'so-bar')
  const button = (icon, label, onClick) => {
    const b = btn('so-btn', `${icon}<span>${label}</span>`, onClick)
    b.setAttribute('aria-label', label)
    bar.append(b)
    return b
  }

  // The popup must open straight from the click, so nothing is awaited first.
  const account = button(ICON.login, 'Log in', () => (signedIn() ? bloxity.logout() : bloxity.login()))
  button(ICON.friends, 'Friends', () => friendsWin.toggle())
  button(ICON.invite, 'Invite', async () => {
    const link = bloxity.inviteLink()
    if (!link) return toast('Not connected to a server yet.')
    try {
      await navigator.clipboard.writeText(link)
      toast('Invite link copied!')
    } catch {
      window.prompt('Copy this invite link:', link)
    }
  })
  button(ICON.avatar, 'Avatar', () => wardrobeWin.toggle())
  document.body.append(bar)

  bloxity.subscribeAuth(() => {
    const label = signedIn() ? 'Log out' : 'Log in'
    account.innerHTML = `${signedIn() ? ICON.logout : ICON.login}<span>${label}</span>`
    account.setAttribute('aria-label', label)
    // An open window shows the old account's list: close it.
    friendsWin.close()
    wardrobeWin.close()
  })

  let shown = true
  return {
    update(visible) {
      const next = visible && !modal.current
      if (next === shown) return
      shown = next
      bar.hidden = !next
    },
  }
}
