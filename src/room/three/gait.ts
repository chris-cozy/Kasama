import * as T from 'three'
import type { poseAt } from './layout'

type Step = Exclude<ReturnType<typeof poseAt>['walk'], false>
const up = new T.Vector3(0, 1, 0)

// Use the authored Walk for the limb timing, lift and weight shift. In a turn
// the root changes heading beneath a planted boot. Re-aim only the two leg
// segments to hold that contact and let the free foot step around it.
export function footTargets(agent: T.Object3D) {
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  const axis = new T.Vector3(), pole = new T.Vector3()
  const old = new T.Vector3(), next = new T.Vector3()
  const orientation = new T.Quaternion(), rotation = new T.Quaternion(), parent = new T.Quaternion()
  const owner = new T.Quaternion()
  function local(node: T.Object3D, world: T.Quaternion) {
    node.parent!.getWorldQuaternion(parent)
    node.quaternion.copy(parent.invert().multiply(world))
  }
  function aim(node: T.Object3D, from: T.Vector3, to: T.Vector3) {
    node.getWorldQuaternion(owner)
    local(node, rotation.setFromUnitVectors(from.normalize(), to.normalize()).multiply(owner))
  }
  function leg(name: string) {
    const foot = agent.getObjectByName('mixamorig' + name + 'Foot')!
    const knee = foot.parent!, thigh = knee.parent!
    const stance = foot.getWorldPosition(new T.Vector3())
    const goal = new T.Vector3()
    function prepare(step: Step['left']) {
      thigh.getWorldPosition(a)
      knee.getWorldPosition(b)
      foot.getWorldPosition(c)
      // During a blend, interpolating bent knees can put the sole below the carpet.
      goal.set(stance.x, Math.max(c.y, stance.y + .003), stance.z).applyAxisAngle(up, step.yaw)
      goal.x += step.x
      goal.z += step.z
      const top = b.distanceTo(a), bottom = c.distanceTo(b)
      // How much must the pelvis settle to leave some flex in the knee?
      // Prepare both ankles before lowering it so neither boot is dragged.
      const reach = top + bottom - .011
      const horizontal = (goal.x-a.x)**2 + (goal.z-a.z)**2
      return a.y - goal.y - Math.sqrt(Math.max(0, reach * reach - horizontal))
    }
    function apply(step: Step['left'], yaw: number) {
      thigh.getWorldPosition(a)
      knee.getWorldPosition(b)
      foot.getWorldPosition(c)
      foot.getWorldQuaternion(orientation)
      const top = b.distanceTo(a), bottom = c.distanceTo(b)
      axis.subVectors(goal, a)
      const distance = axis.length()
      axis.normalize()
      const along = (top * top + distance * distance - bottom * bottom) / (2 * distance)
      pole.set(Math.sin(yaw), 0, Math.cos(yaw))
      pole.addScaledVector(axis, -pole.dot(axis)).normalize()
      next.copy(axis).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, top * top - along * along)))
      aim(thigh, old.subVectors(b, a), next)
      knee.getWorldPosition(b)
      foot.getWorldPosition(c)
      aim(knee, old.subVectors(c, b), next.subVectors(goal, b))
      local(foot, rotation.setFromAxisAngle(up, step.yaw - yaw).multiply(orientation))
    }
    return { prepare, apply }
  }
  const left = leg('Left'), right = leg('Right')
  const hips = agent.getObjectByName('mixamorigHips')!
  const point = new T.Vector3()
  return (step: Step, weight: number) => {
    const l = left.prepare(step.left), r = right.prepare(step.right)
    // Smooth the handoff between load-bearing legs near full extension.
    const soften = .008
    const drop = soften * Math.log1p(Math.exp(l / soften) + Math.exp(r / soften))
    hips.getWorldPosition(point)
    point.y -= weight * drop
    hips.position.copy(hips.parent!.worldToLocal(point))
    left.apply(step.left, step.yaw)
    right.apply(step.right, step.yaw)
  }
}

// Ease from the shared Idle contact frame on approach to each route end.
// Never depend on the distance travelled since this renderer was opened.
export function walkBlend(agent: T.Object3D) {
  const plant = footTargets(agent)
  const legs = ['Left', 'Right'].flatMap(side => ['UpLeg', 'Leg', 'Foot'].map(part => ({
    joint: agent.getObjectByName('mixamorig' + side + part)!,
    original: new T.Quaternion()
  })))
  const hips = agent.getObjectByName('mixamorigHips')!
  const position = new T.Vector3()
  let applied = false

  return {
    // The mixer skips unchanged tracks. Undo IK before it samples another
    // frame, especially when the same paused snapshot renders repeatedly.
    restore() {
      if (applied) {
        hips.position.copy(position)
        for (const { joint, original } of legs) joint.quaternion.copy(original)
      }
      applied = false
    },
    mix(walk: T.AnimationAction, idle: T.AnimationAction, progress: number, priorIdle = 0) {
      const weight = T.MathUtils.smoothstep(Math.min(progress, 1 - progress), 0, .055)
      walk.setEffectiveWeight(weight)
      idle.time = progress < .055 ? priorIdle : 0
      idle.paused = true
      idle.setEffectiveWeight(1 - weight).play()
    },
    apply(step: Step, progress: number) {
      for (const { joint, original } of legs) original.copy(joint.quaternion)
      position.copy(hips.position)
      // The pole solver gives a slightly different knee bend at rest.
      const edge = Math.min(progress, 1 - progress)
      plant(step, T.MathUtils.smoothstep(edge, .02, .061))
      const rest = 1 - T.MathUtils.smoothstep(edge, 0, .014)
      if (rest) for (const { joint, original } of legs) joint.quaternion.slerp(original, rest)
      applied = true
    }
  }
}
