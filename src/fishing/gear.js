// The held magnet and the rod on a character's right hand, for the local player (fishing.js)
// and the other players (remotePlayers.js).
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three'
import { buildMagnetModel } from './items.js'

const ROD_LEN = 1.7

export function createGear() {
  const handMagnet = buildMagnetModel(0.42)
  handMagnet.rotation.set(Math.PI / 2, 0, 0)
  handMagnet.position.set(0, -0.12, 0.12)
  handMagnet.visible = false
  const rod = new Group()
  const rodMat = new MeshStandardMaterial({ color: '#1e2027', roughness: 0.5 })
  const rodMesh = new Mesh(new CylinderGeometry(0.018, 0.034, ROD_LEN, 8).translate(0, ROD_LEN / 2, 0), rodMat)
  rodMesh.castShadow = true
  rod.add(rodMesh)
  const reelMesh = new Mesh(new CylinderGeometry(0.07, 0.07, 0.08, 12).rotateZ(Math.PI / 2), new MeshStandardMaterial({ color: '#c8d2dc', metalness: 0.8, roughness: 0.3 }))
  reelMesh.position.y = 0.2
  rod.add(reelMesh)
  const rodTip = new Object3D()
  rodTip.position.y = ROD_LEN
  rod.add(rodTip)
  rod.rotation.x = (50 * Math.PI) / 180 // up and forward from the fist (with the arm raised to hold it)
  rod.visible = false
  let hand = null

  // Hand anchor, re-made for every avatar (while it is in its bind pose).
  function onAvatar(avatar) {
    hand?.parent?.remove(hand)
    hand = null
    const arm1 = avatar?.nodes?.ArmR1
    const bone = avatar?.nodes?.ArmR2 || arm1
    if (!bone) return
    avatar.updateMatrixWorld(true)
    const shoulder = avatar.worldToLocal(arm1.getWorldPosition(new Vector3()))
    const handLocal = shoulder.add(new Vector3(0, -2.3, -0.25)) // rig units, down the hanging arm
    const handWorld = avatar.localToWorld(handLocal)
    hand = new Object3D()
    bone.add(hand)
    hand.position.copy(bone.worldToLocal(handWorld.clone()))
    const boneQ = bone.getWorldQuaternion(new Quaternion())
    const rootQ = avatar.getWorldQuaternion(new Quaternion())
    hand.quaternion.copy(boneQ.invert().multiply(rootQ))
    const s = bone.getWorldScale(new Vector3())
    hand.scale.set(1 / s.x, 1 / s.y, 1 / s.z)
    hand.add(handMagnet, rod)
  }

  return {
    handMagnet,
    rod,
    rodTip,
    onAvatar,
    get hand() {
      return hand
    },
  }
}
