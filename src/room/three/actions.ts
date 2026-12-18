import * as T from 'three'

// Timestamps in the Blend start at frame one. Normalize each track on its
// own buffer so shared glTF accessors cannot be shifted twice.
export function roomActions(mixer: T.AnimationMixer, animations: T.AnimationClip[]) {
  const clips = Object.fromEntries(animations.map(clip => {
    const start = Math.min(...clip.tracks.map(track => track.times[0]))
    for (const track of clip.tracks) {
      track.times = track.times.slice()
      track.shift(-start)
    }
    clip.resetDuration()
    return [clip.name, mixer.clipAction(clip)]
  }))
  const actions = Object.values(clips)
  let layers: { action: T.AnimationAction, weight: number }[] = []
  let remaining = 0, duration = 0
  return {
    clips,
    change(target: T.AnimationAction, seconds: number) {
      // Read the current weights, including any interrupted crossfade.
      // Blending in a fresh set of full-weight actions can snap the wrists.
      layers = seconds ? actions.filter(a => a.isScheduled() && a.enabled)
        .map(action => ({ action, weight: action.getEffectiveWeight() })) : []
      if (!layers.length) {
        mixer.stopAllAction()
        target.reset().setEffectiveWeight(1).play()
        remaining = 0
        return
      }
      if (!layers.some(layer => layer.action === target)) {
        target.reset().setEffectiveWeight(0).play()
        layers.push({ action: target, weight: 0 })
      }
      duration = remaining = seconds
    },
    blend(target: T.AnimationAction, dt: number) {
      if (!remaining) return
      remaining = Math.max(0, remaining - dt)
      const previous = T.MathUtils.smootherstep(remaining, 0, duration)
      for (const { action, weight } of layers) {
        action.setEffectiveWeight(weight * previous + (action === target ? 1 - previous : 0))
        if (!remaining && action !== target) action.stop()
      }
      if (!remaining) layers = []
    }
  }
}

// Keep the fingertips above the desk as the palm turns over. Drive the
// arc from the two action weights so mid-gesture reversals are continuous.
export function reachOverDesk(hand: T.Object3D) {
  const forearm = hand.parent!
  const elbow = forearm.parent!
  const bind = new T.Quaternion(), parent = new T.Quaternion()
  const turn = new T.Quaternion(), axis = new T.Vector3(0,0,1)
  let raised = false
  return {
    restore() {
      if (raised) forearm.quaternion.copy(bind)
      raised = false
    },
    apply(seated: T.AnimationAction, playing: T.AnimationAction) {
      if (!seated.isScheduled() || !playing.isScheduled()) return
      const factor = 4 * seated.getEffectiveWeight() * playing.getEffectiveWeight()
      if (factor <= 0) return
      raised = true
      bind.copy(forearm.quaternion)
      elbow.getWorldQuaternion(parent)
      turn.setFromAxisAngle(axis, -.43 * factor)
      forearm.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.invert())
    }
  }
}
