import type { resolveExpression } from '../../companion/expression'
import type { poseAt } from './layout'

type Expression = ReturnType<typeof resolveExpression>
type Activity = Pick<ReturnType<typeof poseAt>, 'clip' | 'clipProgress' | 'work'>
const clamp = (x: number, min=0, max=1) => Math.max(min, Math.min(max, x))
function smooth(x: number, low: number, high: number) {
  const t = clamp((x - low) / (high - low))
  return t * t * (3 - 2 * t)
}

// A critically damped step. Preserve both position and velocity when an
// expression changes halfway through the previous one.
function channel(rate: number) {
  let x = 0, speed = 0
  return (goal: number, dt: number, snap: boolean) => {
    if (snap) {
      speed = 0
      return x = goal
    }
    if (dt === 0) return x
    const offset = x - goal, v = speed + rate * offset, fall = Math.exp(-rate * dt)
    speed = (speed - rate * v * dt) * fall
    return x = goal + (offset + dt * v) * fall
  }
}

// The brow leads the mouth, then the cheek and colour settle a little later.
// Longer holds separate the quick changes of fixation. All times are seconds.
const blinks = [1.82, 5.53, 8.74, 9.05, 14.3, 18.63, 22.4, 27.82, 31.6, 35.15, 35.46, 39.94]
const fixations = [
  [0,0,0], [1.76,.004,-.002], [2.37,-.001,0], [4.51,.002,.002],
  [5.46,-.006,-.004], [6.28,0,0], [8.28,.002,-.001], [10.22,-.002,.001],
  [12.13,0,0], [14.24,.005,.002], [15.39,.001,0], [16.07,0,0],
]

export function faceMotion() {
  const brow = channel(21), arch = channel(17), uneven = channel(17), lid = channel(19)
  const smile = channel(13), skew = channel(12), part = channel(16), purse = channel(13)
  const cheek = channel(11), flush = channel(6), shine = channel(12), tears = channel(7)
  const gazeX = channel(38), gazeY = channel(34)
  const tilt = channel(7.8), pitch = channel(8.6), turn = channel(8.8)
  const frame = {
    x:0, y:0, blink:0, brow:0, arch:0, uneven:0, lid:0, smile:0, skew:0,
    part:0, purse:0, cheek:0, blush:0, shine:0, tears:0, tilt:0, pitch:0, turn:0,
  }
  let time = 0, initial = true, previousStill = false
  let last: Expression['pose'] | undefined, since = 0
  return (activity: Activity, expression: Expression, dt: number, still: boolean) => {
    const snap = still || initial || previousStill
    const step = still ? 0 : clamp(dt, 0, .1)
    initial = false
    previousStill = still
    time = still ? 0 : time + step
    const {pose, intensity} = expression
    if (snap) since = 10
    else if (last !== pose) since = 0
    else since += step
    last = pose
    const accent = .08 * smooth(since,0,.18) * (1-smooth(since,.19,.94))
    const {clip, clipProgress, work} = activity
    const asleep = clip === 'LyingIdle' ? 1
      : clip === 'LieDown' ? smooth(clipProgress,.81,.94)
      : clip === 'GetUp' ? 1-smooth(clipProgress,.03,.15) : 0
    const awake = 1 - asleep
    const reading = clip === 'ReadLoop', thinking = clip === 'ReflectLoop' || work === 'thinking'
    const play = clip === 'TelekinesisLoop'
    const interested = work === 'conversation'
    const strength = clamp(intensity + accent, .7, 1.2)
    let blink = 0
    if (!still) {
      const cycle = time % 43.12
      for (const start of blinks) {
        const t = cycle - start
        if (t >= 0 && t < .198) blink = smooth(t,0,.061) * (1-smooth(t,.086,.198))
      }
    }
    frame.blink = Math.max(asleep, blink)
    const smileTarget = pose.smile ?? (play ? .35 : thinking ? -.12 : interested ? .18 : .07)
    const warmth = pose.cheek ?? Math.max(0,smileTarget) * .55
    frame.smile = clamp(smile(smileTarget*strength,step,snap),-1,1) * awake
    frame.skew = skew(pose.skew ?? (play ? .17 : 0),step,snap) * awake
    frame.part = clamp(part((pose.part ?? 0)*strength,step,snap)) * awake
    frame.purse = clamp(purse(pose.purse ?? (thinking ? .29 : 0),step,snap)) * awake
    frame.cheek = clamp(cheek(warmth*strength,step,snap)) * awake
    frame.blush = clamp(flush((pose.blush ?? (play ? .19 : 0))*strength,step,snap)) * awake
    frame.shine = clamp(shine((pose.shine ?? 0)*strength,step,snap)) * awake
    frame.tears = clamp(tears(pose.tears ?? 0,step,snap)) * awake
    frame.brow = clamp(brow((pose.brow ?? (thinking ? -6 : 0))*strength/32,step,snap),-1,1) * awake
    frame.arch = clamp(arch((pose.arch ?? (interested ? 4 : play ? 5 : 0))*strength/30,step,snap),0,1) * awake
    frame.uneven = clamp(uneven(pose.asymmetry ?? (thinking ? .32 : play ? .18 : 0),step,snap),-1,1) * awake
    frame.lid = clamp(lid((pose.lid ?? (reading ? .16 : thinking ? .12 : 0))*strength,step,snap),-.42,.87) * awake

    let x = 0, y = 0
    if (!still) {
      const t = time % 17.15
      for (const [at, dx, dy] of fixations) {
        if (at > t) break
        x = dx
        y = dy
      }
      if (interested) { x *= .5; y *= .5 }
    }
    if (reading) {
      const line = (time/1.84)%1
      const sweep = smooth(line,.04,.22) + smooth(line,.31,.46) + smooth(line,.60,.76)
      x = still ? 0 : .009 - .006*sweep + .018*smooth(line,.9,1)
      y = -.015
    } else if (play) {
      x = -.011 + x*.3
      y = .004 + y*.24
    } else if (thinking) {
      x += .006
      y += .005
    }
    if (!reading && !play) {
      x -= (pose.x ?? 0) * .00093
      y -= (pose.y ?? 0) * .0013
    }
    frame.x = gazeX(clamp(x,-.014,.014),step,snap) * awake
    frame.y = gazeY(clamp(y,-.017,.011),step,snap) * awake

    // A small head response follows the eyes. Keep the authored focus on the
    // page or toy. Fade out completely before making contact with the bed.
    const address = clip === 'Idle' || clip === 'SeatedIdle' ? 1
      : clip === 'ReflectLoop' ? .43 : reading || play ? .17 : 0
    const free = clip === 'LieDown' ? 1-smooth(clipProgress,0,.3)
      : clip === 'GetUp' ? smooth(clipProgress,.75,1)
      : clip === 'LyingIdle' ? 0 : 1
    frame.tilt = tilt((pose.tilt ?? 0)*.0098*address*strength, step, snap) * free
    frame.pitch = pitch((pose.drop ?? 0)*.0032*address*strength, step, snap) * free
    frame.turn = turn((pose.x ?? 0)*.0039*address, step, snap) * free
    return frame
  }
}
