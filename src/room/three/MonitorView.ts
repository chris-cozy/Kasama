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

export function dragMonitor(look: MonitorLook, dx: number, dy: number, frame: Frame, zoom: boolean) {
  // Grab the image. At the optical centre one radian spans one focal length.
  const degrees = 180 / (Math.PI * focalLength(frame, Number(zoom)))
  return turnMonitor(look, -dx * degrees, dy * degrees)
}

export function roomCameras(meta: Manifest) {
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

  return (frame: Frame, pose: Pose, hip: T.Vector3, screen: boolean, zoom: boolean, dt: number, look = forward) => {
    const { width, height, x, y, w, h } = frame
    const snap = !dt || lastScreen !== screen
    lastScreen = screen
    const approach = (a: number, b: number) =>
      snap || Math.abs(a - b) < .001 ? b : damp(a, b, 12, dt)
    close = approach(close, Number(zoom))
    if (screen) {
      // At the CRT glass, forward is +X, right is +Z and up is +Y.
      // The projection shifts only for UI panels. No pose moves the lens.
      monitor.rotation.set(degToRad(look.pitch), -Math.PI / 2 - degToRad(look.yaw), 0, 'YXZ')
      monitor.zoom = 2 * focalLength(frame, close) / height
      monitor.setViewOffset(width, height, (width - w) / 2 - x, (height - h) / 2 - y, width, height)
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
