import * as T from 'three'
import type { Manifest, poseAt } from './layout'

type Pose = ReturnType<typeof poseAt>
type Frame = { width:number, height:number, x:number, y:number, w:number, h:number }

// The monitor stage occupies the unused part of the layout, even when its
// canvas extends behind the messenger. Measure it for both split and stacked
// windows instead of duplicating desktop panel widths and CSS breakpoints.
export function measureFrame(host: HTMLElement, stage: HTMLElement): Frame {
  const area = host.getBoundingClientRect()
  const safe = stage.getBoundingClientRect()
  const width = host.clientWidth, height = host.clientHeight
  if (!safe.width || !safe.height) return { width, height, x:0, y:0, w:width, h:height }
  return { width, height, x:safe.x - area.x, y:safe.y - area.y, w:safe.width, h:safe.height }
}

const { lerp, damp, clamp, degToRad } = T.MathUtils
export const forward = { yaw:0, pitch:0 }
export type MonitorLook = typeof forward

// Angles are degrees from the screen normal. Clamp each incremental step so
// reversing a drag at the edge responds immediately.
export function turnMonitor(look: MonitorLook, right: number, up: number): MonitorLook {
  return { yaw:clamp(look.yaw + right, -25, 25), pitch:clamp(look.pitch + up, -18, 14) }
}

function focalLength(frame: Frame, zoom: number) {
  return Math.max(1, Math.min(.52 * frame.h, .59 * frame.w)) * lerp(1, 1.72, zoom)
}

export function dragMonitor(look: MonitorLook, dx: number, dy: number, frame: Frame, zoom: boolean,
                            focal = focalLength(frame, Number(zoom))) {
  // Grab the image. At the optical centre one radian spans one focal length.
  const degrees = 180 / (Math.PI * focal)
  return turnMonitor(look, -dx * degrees, dy * degrees)
}

export function roomCameras(meta: Manifest, clips?: Record<string, T.AnimationAction>) {
  function weight(action: string, active: boolean) {
    const clip = clips?.[action]
    if (!clip) return active ? 1 : 0
    return clip.isScheduled() ? clip.getEffectiveWeight() : 0
  }
  const monitor = new T.PerspectiveCamera(90, 1, .014, 20)
  monitor.position.fromArray(meta.monitor.eye)
  const iso = new T.OrthographicCamera(-4, 4, 4, -4, .1, 40)
  const pivot = new T.Vector3().fromArray(meta.chair.pivot)
  const subject = new T.Vector3(), center = new T.Vector3()
  const tracked = new T.Vector3()
  const overview = new T.Vector3(6, 5, 6)
  const side = new T.Vector3(2, 4.6, 7)
  let lastScreen: boolean | undefined
  let close = 0, seated = 0, resting = 0
  let play = 0, book = 0

  return (frame: Frame, pose: Pose, hip: T.Vector3, screen: boolean, zoom: boolean, dt: number, look = forward) => {
    const { width, height, x, y, w, h } = frame
    const snap = !dt || lastScreen !== screen
    lastScreen = screen
    const approach = (a: number, b: number) =>
      snap || Math.abs(a - b) < .001 ? b : damp(a, b, 12, dt)
    close = approach(close, Number(zoom))
    if (screen) {
      // At the CRT glass, forward is +X, right is +Z and up is +Y.
      // Reframe the image inside the space beside chat. The glass and
      // viewing direction stay fixed. Hold the crop during manual aiming.
      if (!look.pitch && !look.yaw) {
        // Follow the existing eased crossfade, including interrupted reaches.
        const reach = weight('TelekinesisLoop', pose.playing)
        // Leave space just ahead of the reach and ease out on interruption.
        play = approach(play, reach * (2 - reach))
        book = approach(book, weight('ReadLoop', pose.clip === 'ReadLoop')
          + weight('ReflectLoop', pose.clip === 'ReflectLoop'))
      }
      // Measured at the glass, the playing hand reaches 1.49 focal lengths
      // right of centre. The resting hand reaches 1.50 down, book hand 1.12.
      const normal = focalLength(frame, 0)
      const wide = Math.min(normal, .45 * w, .46 * h)
      const amount = play * (1 - close)
      const focal = lerp(lerp(normal, wide, play), focalLength(frame, 1), close)
      const left = amount * Math.max(0, 1.51 * wide - .46 * w)
      const up = amount * Math.max(0, 1.52 * wide - .46 * h)
        + Math.min(book, 1 - play) * (1 - close) * Math.max(0, 1.14 * normal - .46 * h)
      monitor.rotation.set(degToRad(look.pitch), -Math.PI / 2 - degToRad(look.yaw), 0, 'YXZ')
      monitor.zoom = 2 * focal / height
      monitor.setViewOffset(width, height, (width - w) / 2 - x + left, (height - h) / 2 - y + up, width, height)
      monitor.updateMatrixWorld()
      return monitor
    }

    seated = approach(seated, pose.seated ? 1
      : pose.clip === 'SitDown' ? pose.clipProgress : pose.clip === 'StandUp' ? 1 - pose.clipProgress : 0)
    resting = approach(resting, pose.lying ? 1
      : pose.clip === 'LieDown' ? pose.clipProgress : pose.clip === 'GetUp' ? 1 - pose.clipProgress : 0)
    subject.set(pose.x, .93, pose.z)
    if (pose.atBed) subject.lerp(hip, resting)
    subject.lerp(pivot, seated)
    subject.y = 1.03 - .13 * seated - .21 * resting
    if (snap) tracked.copy(subject)
    else tracked.lerp(subject, 1 - Math.exp(-12 * dt))

    const aspect = width / height
    const wide = Math.max(3.35, 3.99 / aspect)
    const radius = lerp(wide, Math.max(1.08, 1.35 / aspect), close)
    center.set(0, 1.35, 0).lerp(tracked, close)
    iso.position.copy(overview).lerp(side, seated * close).add(center)
    iso.lookAt(center)
    iso.left = -(iso.right = aspect * radius)
    iso.bottom = -(iso.top = radius)
    iso.updateProjectionMatrix()
    return iso
  }
}
