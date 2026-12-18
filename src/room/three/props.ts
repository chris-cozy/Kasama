import * as T from 'three'
import type { Manifest } from './layout'

// The replacement has fingers and a two-handed grip baked in the action.
// Keep the cover centred in the palms throughout the seated crossfade.
export function bookGrip(book: T.Object3D, left: T.Object3D, right: T.Object3D, meta: Manifest) {
  book.scale.x = .30 / .36
  const point = new T.Vector3()
  const offset = new T.Vector3(0, .0463, .14)
  return {
    restore() { /* The wrists follow the baked clip. */ },
    place(holding: boolean, yaw: number) {
      if (!holding) {
        book.position.fromArray(meta.book_rest)
        book.rotation.set(0, meta.chair.facing, 0)
        return
      }
      book.rotation.set(-.73, yaw, 0, 'YXZ')
      left.getWorldPosition(book.position)
      book.position.lerp(right.getWorldPosition(point), .5)
      book.position.add(point.copy(offset).applyQuaternion(book.quaternion))
    }
  }
}

// Both objects already move between the desk and the hands. Keep the
// endpoint on release so that lowering a wrist cannot drag a prop through
// a forearm. Reversing an interrupted move retraces the same path.
export function transfer(object: T.Object3D, rest: number[], yaw: number, type: 'cube' | 'book') {
  const base = new T.Vector3().fromArray(rest)
  const parked = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, 0))
  const end = new T.Vector3(), rotation = parked.clone()
  const cube = type === 'cube'
  let progress = 0, initialized = false

  // The caller has just placed the object at its current live target.
  return (active: boolean, dt: number, immediate: boolean) => {
    const previous = T.MathUtils.smoothstep(progress, 0, 1)
    if (!initialized || immediate) progress = Number(active)
    else progress = T.MathUtils.clamp(progress + (active ? dt : -dt) / (cube ? .9 : active ? .68 : .45), 0, 1)
    initialized = true
    if (active) {
      const follow = previous ? Math.min(1, dt * 24 + T.MathUtils.smoothstep(progress, .6, .9)) : 1
      end.lerp(object.position, follow)
    }
    if (!progress) {
      object.position.copy(base)
      rotation.copy(parked)
      object.quaternion.copy(parked)
      return 0
    }
    if (progress === 1) {
      rotation.copy(object.quaternion)
      return 1
    }

    const t = T.MathUtils.smoothstep(progress, 0, 1)
    const lift = t * (1 - t)
    const p = object.position
    p.lerpVectors(base, end, t)
    if (cube) {
      // Round the CRT on the keyboard side before climbing over the palm.
      p.x += lift * (.58 - 1.56 * t)
      const crossing = base.y + .145
      p.y = T.MathUtils.lerp(base.y, crossing, 1 - (1 - t) ** 5)
        + (end.y - crossing) * T.MathUtils.smoothstep(t, .82, 1)
      p.z -= lift * .46
    } else {
      p.x -= lift * .33
      p.y += lift * .72
      p.z += lift * .29
    }
    // Use the remaining arc to avoid a half-turn when the moving dial
    // crosses the shortest-rotation boundary during a resumed play loop.
    if (active) rotation.slerp(object.quaternion, (t - previous) / (1 - previous))
    else rotation.slerp(parked, (previous - t) / previous)
    object.quaternion.copy(rotation)
    return t
  }
}
