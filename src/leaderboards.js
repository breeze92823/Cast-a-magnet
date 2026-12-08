// The in-game leaderboards: one standing board per LEADERBOARDS entry in the free corner of the
// plaza, showing the server's `leaderboard` message (backend leaderboard.ts: top signed-in players,
// highlighted when it is you). Boxity's own boards are separate (bloxity.js define, backend
// platform.ts).
import { BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import { LEADERBOARDS, PLAZA_BOARDS } from './config.js'
import { net, onServer } from './net.js'
import { fontReady, put, solidBox, std } from './propkit.js'
import { paintLeaderboard } from './textures.js'
import { formatBig } from './shop/magnetShop.js'

export function createLeaderboards(scene) {
  const B = PLAZA_BOARDS
  const wood = std(B.wood)
  const woodDark = std(B.woodDark)
  const root = new Group()
  root.position.set(B.x, 0, B.z)
  root.rotation.y = B.yaw // front (+Z local) toward the plaza centre
  scene.add(root)
  const cos = Math.cos(B.yaw)
  const sin = Math.sin(B.yaw)

  let data = null // the last message
  const boards = LEADERBOARDS.map((def, i) => {
    const x = (i - (LEADERBOARDS.length - 1) / 2) * (B.width + B.gap)
    const midY = B.lift + B.height / 2
    for (const sx of [-1, 1]) put(root, new BoxGeometry(0.22, B.lift + 0.3, 0.22), woodDark, x + sx * (B.width / 2 - 0.3), (B.lift + 0.3) / 2, -0.05)
    put(root, new BoxGeometry(B.width + 0.24, B.height + 0.24, 0.24), wood, x, midY, -0.05)

    const tex = new CanvasTexture(document.createElement('canvas'))
    tex.colorSpace = SRGBColorSpace
    tex.anisotropy = 8
    const face = new Mesh(new PlaneGeometry(B.width, B.height), new MeshBasicMaterial({ map: tex }))
    face.position.set(x, midY, 0.08)
    root.add(face)
    solidBox((B.width + 0.24) / 2, midY / 2 + B.height / 4, 0.2, B.x + x * cos, midY / 2 + B.height / 4, B.z - x * sin, B.yaw)

    const paint = () => {
      const rows = (data?.[def.id] ?? []).map((r) => ({
        name: r.name,
        value: `${def.id === 'money' ? '$' : ''}${formatBig(r.value)}`,
        me: !!r.sid && r.sid === net.sessionId,
      }))
      paintLeaderboard(tex.image, { title: def.label, accent: B.accents[def.id], rows, empty: data ? 'No scores yet' : 'Connecting...' })
      tex.needsUpdate = true
    }
    paint()
    return paint
  })

  const repaint = () => boards.forEach((paint) => paint())
  onServer('leaderboard', (msg) => {
    data = msg
    repaint()
  })
  fontReady.then(repaint)
}
