// The portal's "Show FPS" setting: a small counter in the bottom-right corner.
export function createFpsMeter() {
  const el = document.createElement('div')
  el.style.cssText = 'position:fixed;right:calc(6px + env(safe-area-inset-right));bottom:calc(4px + env(safe-area-inset-bottom));z-index:40;font:600 12px Fredoka,sans-serif;color:#fff;text-shadow:0 1px 3px #000;pointer-events:none;display:none'
  document.body.appendChild(el)
  let frames = 0
  let time = 0
  return {
    show(on) {
      el.style.display = on ? 'block' : 'none'
    },
    update(dt) {
      frames++
      time += dt
      if (time < 0.5) return
      el.textContent = `${Math.round(frames / time)} FPS`
      frames = time = 0
    },
  }
}
