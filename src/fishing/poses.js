// Overlay poses (avatar/animator.js `overlay`) for the fishing states, also drawn on other players.
const deg = (d) => (d * Math.PI) / 180

export const POSES = {
  hold: { ArmR1: { x: deg(-28), z: deg(-14) }, ArmR2: { x: deg(30) }, ArmL1: { x: deg(-6), z: deg(8) } },
  windup: {
    ArmR1: { x: deg(80), z: deg(-30) }, ArmR2: { x: deg(40) }, ArmL1: { x: deg(-50), z: deg(18) }, ArmL2: { x: deg(20) },
    Spine1: { x: deg(-6), y: deg(22) }, Neck1: { y: deg(-16) }, LegL1: { x: deg(-18) }, LegR1: { x: deg(14) }, LegL2: { x: deg(10) },
  },
  throw: {
    ArmR1: { x: deg(-150), z: deg(-10) }, ArmR2: { x: deg(10) }, ArmL1: { x: deg(30), z: deg(20) },
    Spine1: { x: deg(16), y: deg(-20) }, LegL1: { x: deg(-26) }, LegR1: { x: deg(20) }, LegR2: { x: deg(24) },
  },
  rod: {
    ArmR1: { x: deg(-62), z: deg(12) }, ArmR2: { x: deg(36) }, ArmL1: { x: deg(-56), z: deg(-24) }, ArmL2: { x: deg(44) },
    Spine1: { x: deg(-6) }, LegL1: { x: deg(-12) }, LegR1: { x: deg(10) },
  },
  reel: {
    ArmR1: { x: deg(-48), z: deg(12) }, ArmR2: { x: deg(70) }, ArmL1: { x: deg(-44), z: deg(-24) }, ArmL2: { x: deg(80) },
    Spine1: { x: deg(-16) }, Neck1: { x: deg(8) }, LegL1: { x: deg(-24) }, LegR1: { x: deg(18) }, LegL2: { x: deg(20) },
  },
  yank: {
    ArmR1: { x: deg(-22), z: deg(12) }, ArmR2: { x: deg(96) }, ArmL1: { x: deg(-18), z: deg(-24) }, ArmL2: { x: deg(100) },
    Spine1: { x: deg(-26) }, Neck1: { x: deg(12) }, LegL1: { x: deg(-30) }, LegR1: { x: deg(24) }, LegL2: { x: deg(28) },
  },
  cheer: {
    ArmR1: { x: deg(-160), z: deg(-22) }, ArmL1: { x: deg(-160), z: deg(22) }, ArmR2: { x: deg(10) }, ArmL2: { x: deg(10) },
    Spine1: { x: deg(-8) }, Neck1: { x: deg(-12) },
  },
  slump: {
    ArmR1: { x: deg(-4), z: deg(-4) }, ArmL1: { x: deg(-4), z: deg(4) }, Spine1: { x: deg(18) }, Neck1: { x: deg(26) },
  },
}
