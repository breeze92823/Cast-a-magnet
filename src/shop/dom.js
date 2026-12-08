export function el(tag, cls, html) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  return e
}
export function button(cls, html, onClick) {
  const b = el('button', cls, html)
  b.type = 'button'
  if (onClick) b.addEventListener('click', onClick)
  return b
}
// Restarts a one-shot CSS animation class.
export function replay(node, cls) {
  node.classList.remove(cls)
  void node.offsetWidth
  node.classList.add(cls)
}
